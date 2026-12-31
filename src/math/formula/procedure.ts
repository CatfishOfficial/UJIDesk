import type { Step } from '../steps.js';
import { FormulaSyntaxError, canonicalName, countVar, normalize, parseExpr, varsOf, LIMITS, type Node } from './parse.js';
import { FormulaError, evaluate, fmt, type AngleMode, type EvalContext, type Op, type Value } from './evaluate.js';
import { rearrange } from './rearrange.js';
import { NONE, UnitError, dimEq, formatDim, isNone, isUnitName, parseUnit, toSI, type Dim, type Unit } from './units.js';
import { naturalUnit } from './natural.js';
import { inUnit, leafOf, nameMarkup, namePlain, roundNumber, sigFigsOf, toMarkup, unitMarkup, valueMarkup, valuePlain, type Markup, type Rounding } from './format.js';

/** A frequency called f comes out in hertz: 4 Hz, not 4 1/s. */
const inHertz = <S extends { unit: string }>(name: string, s: S): S => (s.unit === '1/s' && /^f(?:_|$)/.test(name) ? { ...s, unit: 'Hz' } : s);

/**
 * A procedure is what the AI or a student hands the engine: values that are
 * given, equations, and what to find. The engine does the rest itself:
 * orders the equations, solves each for its one unknown, checks units and
 * domains, and writes down every operation it ran.
 *
 * Two kinds of solving, kept apart in the results:
 * - **rearranged**: the unknown appears once, so it's made the subject
 *   symbolically and worked out exactly as written;
 * - **numerical**: it appears more than once (d = v₀t + ½at² for t), so the
 *   engine scans for every value that makes the equation true. That finds real
 *   roots between 10⁻⁶ and 10⁹ in size (and 0), and can miss a root where the
 *   two sides only touch without crossing.
 */

export interface Procedure {
  /** Values that are known: "5 m/s", "30°", "-9.8 m/s^2", "2". */
  given?: { name: string; value: string }[];
  /** Formulas and equations, one per entry: "v = sqrt(v_0^2 + 2ad)". */
  equations: string[];
  /** What to find. Empty: everything that can be found. */
  find?: string[];
  /** Units to give answers in: { v: 'km/h' }. */
  units?: Record<string, string>;
  /** Conditions answers must meet: "t >= 0". They pick between two answers. */
  constraints?: string[];
  options?: RunOptions;
}

export interface RunOptions {
  /** Significant figures for answers, or 'auto' for the fewest in the given values. Default 3. */
  sigFigs?: number | 'auto';
  /** Decimal places instead of significant figures. */
  decimals?: number;
  /** Plain numbers rather than measurements: no zeros on the end (12, not 12.00), and more digits kept in the working. */
  plain?: boolean;
  /** How plain numbers in trig are read. Default degrees, like the calculator. */
  angle?: AngleMode;
}

export interface Problem {
  message: string;
  kind: FormulaError['kind'];
  /** Which line it's about: 'given:2', 'equation:0', 'constraint:1', 'find'. */
  at?: string;
}

export interface Answer {
  name: string;
  value: Value;
  /** Rounded, with its unit: "7.07 m/s". */
  text: string;
  markup: Markup;
  /** Every digit, in the same unit. */
  full: string;
  method: 'given' | 'evaluated' | 'rearranged' | 'numerical';
  /** The equation it came from. */
  from?: number;
  /** When more than one value fits and nothing picked one. */
  others?: string[];
}

export interface RunResult {
  ok: boolean;
  answers: Answer[];
  /** Every value that's known at the end, given or found, by name. */
  values: Record<string, Answer>;
  steps: Step[];
  problems: Problem[];
  warnings: string[];
  /** What was checked, in plain words. */
  checks: string[];
  rounding: Rounding;
}

/** The engine's reminder, on every result: working it out isn't the same as the formula being right. */
export const SCOPE_NOTE = 'UJI worked out these formulas exactly as given. Whether they are the right formulas for the problem is a separate question.';

interface Eq {
  i: number;
  text: string;
  lhs: Node;
  rhs: Node;
  vars: Set<string>;
}

interface Constraint {
  i: number;
  text: string;
  a: Node;
  op: '<' | '<=' | '>' | '>=' | '!=';
  b: Node;
}

const MAX_STEPS = 400;

/** Reads a given value: "5 m/s", "-9.8 m/s²", "30°", "1.2e3 kg", "3 × 10^8 m/s", "2". */
export function parseGivenValue(raw: string): { v: number; unit: Unit | null; numText: string } {
  const s = normalize(raw.trim()).replace(/\s+/g, ' ');
  const m = /^([-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?)(?:\s*\*\s*10\s*\^\s*\(?([-+]?\d+)\)?)?\s*(.*)$/.exec(s);
  if (!m) throw new FormulaError(`"${raw}" should start with a number, like 5 m/s.`, 'syntax');
  const v = Number(m[1]) * (m[2] ? 10 ** Number(m[2]) : 1);
  if (!Number.isFinite(v)) throw new FormulaError(`"${raw}" is too big a number.`, 'syntax');
  const rest = m[3].trim();
  if (!rest) return { v, unit: null, numText: m[1] };
  try {
    return { v, unit: parseUnit(rest), numText: m[1] };
  } catch (e) {
    if (e instanceof UnitError) throw new FormulaError(e.message, 'units');
    throw e;
  }
}

/** Which typed line (counting from 0) each given, equation, condition and find came from. */
export interface LineSources {
  given: number[];
  equation: number[];
  constraint: number[];
  find: number[];
}

/**
 * The text form of a procedure, one line each:
 *   v_0 = 5 m/s          a given value (a name, =, a number and a unit)
 *   v = sqrt(v_0^2 + 2ad)  an equation
 *   t >= 0               a condition
 *   find v in km/h       what to find, and its unit
 *   # a note             ignored
 */
export function procedureFromText(text: string, options: RunOptions = {}): { procedure: Procedure; warnings: string[]; sources: LineSources } {
  const lines = text
    .split(/\r?\n/)
    .flatMap((raw, row) => raw.split(';').map((l) => ({ line: l.trim(), row })))
    .filter(({ line }) => line && !line.startsWith('#'));
  if (lines.length > LIMITS.lines) throw new FormulaError(`That's more than ${LIMITS.lines} lines.`, 'limit');
  const p: Required<Pick<Procedure, 'given' | 'equations' | 'find' | 'units' | 'constraints'>> & Procedure = { given: [], equations: [], find: [], units: {}, constraints: [], options };
  const warnings: string[] = [];
  const sources: LineSources = { given: [], equation: [], constraint: [], find: [] };
  const findRe = /^(?:find|solve for|\?)\s+(.+)$/i;
  // "f = 1/T" is a formula, not 1 per tesla, when T has a line of its own or it's just 1 over a capital.
  const defined = new Set(lines.map(({ line }) => (line.includes('=') ? canonicalName(line.slice(0, line.indexOf('='))) : null)));
  const overLetter = (rhs: string) => {
    const m = /^[-+]?([\d.]+)\s*\/\s*([A-Za-zµΩ]+)$/.exec(rhs);
    return !!m && (defined.has(m[2]) || (Number(m[1]) === 1 && /^[A-Z]$/.test(m[2])));
  };
  for (const { line, row } of lines) {
    const f = findRe.exec(line);
    if (f) {
      for (const part of f[1].split(/,|\band\b/)) {
        const [name, unit] = part.split(/\s+in\s+/);
        const n = canonicalName(name);
        if (!n) throw new FormulaError(`"${name.trim()}" isn't a name UJI can find.`, 'syntax', undefined);
        p.find.push(n);
        sources.find.push(row);
        if (unit?.trim()) p.units[n] = unit.trim();
      }
      continue;
    }
    if (/(<=|>=|!=|≠|<|>)/.test(normalize(line)) && !/(?<![<>!])=(?!=)/.test(normalize(line).replace(/<=|>=|!=/g, ''))) {
      p.constraints.push(line);
      sources.constraint.push(row);
      continue;
    }
    const eq = line.indexOf('=');
    if (eq > 0) {
      const name = canonicalName(line.slice(0, eq));
      const rhs = line.slice(eq + 1).trim();
      if (name && /^[-+]?(\d|\.\d)/.test(rhs) && !overLetter(rhs)) {
        try {
          parseGivenValue(rhs);
          p.given.push({ name, value: rhs });
          sources.given.push(row);
          continue;
        } catch {
          /* not a plain value, so it's an equation: d = 2a, KE = 1/2 m v^2 */
        }
      }
    }
    p.equations.push(line);
    sources.equation.push(row);
  }
  // "F = 2m" reads as 2 metres; say so when m is also a letter in the formulas.
  const letters = new Set<string>();
  for (const e of p.equations) for (const ch of e.match(/[A-Za-z]+/g) ?? []) letters.add(ch);
  for (const g of p.given) {
    const glued = /^[-+]?[\d.]+([A-Za-zµμΩ]+)$/.exec(g.value.trim());
    if (glued && letters.has(glued[1]) && isUnitName(glued[1])) warnings.push(`Read ${namePlain(g.name)} = ${g.value} as ${glued[1]} the unit. For ${glued[1]} the letter, write a times sign: ${g.value.replace(glued[1], `·${glued[1]}`)}.`);
  }
  return { procedure: p, warnings, sources };
}

/** Every name the procedure uses on its own (givens, left sides, finds), so "KE" stays one name. */
function declaredNames(proc: Procedure): Set<string> {
  const names = new Set<string>();
  const add = (raw: string) => {
    const n = canonicalName(raw);
    if (n) names.add(n);
  };
  for (const g of proc.given ?? []) add(g.name);
  for (const e of proc.equations ?? []) {
    const i = e.indexOf('=');
    if (i > 0) add(e.slice(0, i));
  }
  for (const f of proc.find ?? []) add(f);
  return names;
}

/**
 * The letters in a procedure's equations, in the order they first appear, read
 * the same way a run reads them. Lines that don't parse are skipped: the run
 * itself reports them.
 */
export function procedureVariables(proc: Procedure): string[] {
  const names = declaredNames(proc);
  const out = new Set<string>();
  for (const e of proc.equations ?? []) {
    for (const side of normalize(e).split('=')) {
      try {
        if (side.trim()) for (const v of varsOf(parseExpr(side, names).node)) out.add(v);
      } catch {
        /* reported by the run */
      }
    }
  }
  return [...out];
}

/** Runs a procedure. Never throws: every problem comes back in `problems`. */
export function runProcedure(proc: Procedure): RunResult {
  try {
    return runInner(proc);
  } catch {
    return { ok: false, answers: [], values: {}, steps: [], problems: [{ message: 'Something went wrong working that out.', kind: 'syntax' }], warnings: [], checks: [], rounding: { sig: 3 } };
  }
}

function runInner(proc: Procedure): RunResult {
  const opts = proc.options ?? {};
  const angle: AngleMode = opts.angle ?? 'deg';
  const problems: Problem[] = [];
  const warnings: string[] = [];
  const checks: string[] = [];
  const steps: Step[] = [];
  const values: Record<string, Answer> = {};
  const answers: Answer[] = [];
  const env = new Map<string, Value>();
  const given = new Map<string, { raw: string; unit: Unit | null; numText: string }>();
  const outUnits = new Map<string, Unit>();
  let sid = 0;
  const step = (title: string, eq: Markup, note?: string) => {
    if (steps.length < MAX_STEPS) steps.push({ id: `f${sid++}`, title, eq, ...(note ? { note } : {}) });
  };
  const fail = (e: unknown, at?: string) => {
    if (e instanceof FormulaError) problems.push({ message: e.message, kind: e.kind, at });
    else if (e instanceof FormulaSyntaxError) problems.push({ message: e.message, kind: 'syntax', at });
    else if (e instanceof UnitError) problems.push({ message: e.message, kind: 'units', at });
    else problems.push({ message: 'Something went wrong working that out.', kind: 'syntax', at });
  };

  // Rounding: a fixed number of significant figures, or the fewest in the given values.
  const sigFromGivens = () => {
    const counts = (proc.given ?? []).map((g) => {
      try {
        return sigFigsOf(parseGivenValue(g.value).numText);
      } catch {
        return Infinity;
      }
    });
    const min = Math.min(...counts.filter(Number.isFinite));
    return Number.isFinite(min) ? Math.max(1, min) : 3;
  };
  const sig = opts.sigFigs === 'auto' ? sigFromGivens() : Math.min(12, Math.max(1, Math.round(opts.sigFigs ?? 3)));
  const rounding: Rounding = { sig, ...(opts.decimals !== undefined ? { decimals: Math.min(10, Math.max(0, Math.round(opts.decimals))) } : {}), ...(opts.plain ? { trim: true } : {}) };
  const middle: Rounding = opts.plain ? { sig: Math.max(7, sig + 1), trim: true } : { sig: Math.max(4, sig + 1) };
  const result = (): RunResult => ({ ok: problems.length === 0, answers, values, steps, problems, warnings: [...new Set(warnings)], checks: [...new Set(checks)], rounding });

  if ((proc.equations ?? []).length + (proc.given ?? []).length > LIMITS.lines) {
    fail(new FormulaError(`That's more than ${LIMITS.lines} lines.`, 'limit'));
    return result();
  }
  const totalChars = JSON.stringify(proc).length;
  if (totalChars > LIMITS.chars * 2) {
    fail(new FormulaError('That procedure is too long.', 'limit'));
    return result();
  }

  const names = declaredNames(proc);

  // Given values.
  (proc.given ?? []).forEach((g, i) => {
    const n = canonicalName(g.name);
    if (!n) return fail(new FormulaError(`"${g.name}" isn't a name UJI can use.`, 'syntax'), `given:${i}`);
    if (env.has(n)) return fail(new FormulaError(`${namePlain(n)} is given twice.`, 'syntax'), `given:${i}`);
    try {
      const p = parseGivenValue(g.value);
      env.set(n, { ...(p.unit ? toSI(p.v, p.unit) : { v: p.v, dim: NONE }), bare: !p.unit, ...(!p.unit && /π|pi/i.test(g.value) ? { pi: true } : {}) });
      given.set(n, { raw: g.value, unit: p.unit, numText: p.numText });
      if (p.unit?.offset !== undefined) warnings.push(`${namePlain(n)} is a temperature: UJI reads ${p.unit.label} as an absolute temperature and works in kelvin (°C + 273.15).`);
    } catch (e) {
      fail(e, `given:${i}`);
    }
  });
  for (const [k, u] of Object.entries(proc.units ?? {})) {
    const n = canonicalName(k);
    try {
      if (n) outUnits.set(n, parseUnit(u));
    } catch (e) {
      fail(e, 'find');
    }
  }

  // Equations.
  const eqs: Eq[] = [];
  const parseNotes: string[] = [];
  (proc.equations ?? []).forEach((text, i) => {
    try {
      const parts = normalize(text).split('=');
      if (parts.length !== 2 || !parts[0].trim() || !parts[1].trim()) {
        throw new FormulaError(parts.length > 2 ? 'Only one "=" per line.' : parts.length < 2 ? 'An equation needs an "=" sign.' : 'Something is missing next to "=".', 'syntax');
      }
      const l = parseExpr(parts[0], names);
      const r = parseExpr(parts[1], names);
      parseNotes.push(...l.notes, ...r.notes);
      eqs.push({ i, text, lhs: l.node, rhs: r.node, vars: new Set([...varsOf(l.node), ...varsOf(r.node)]) });
    } catch (e) {
      fail(e, `equation:${i}`);
    }
  });
  warnings.push(...parseNotes);
  const constraints: Constraint[] = [];
  (proc.constraints ?? []).forEach((text, i) => {
    const m = /^(.*?)(<=|>=|!=|≠|<|>)(.*)$/.exec(normalize(text));
    try {
      if (!m) throw new FormulaError(`"${text}" should compare two things, like t >= 0.`, 'syntax');
      const op = (m[2] === '≠' ? '!=' : m[2]) as Constraint['op'];
      constraints.push({ i, text, a: parseExpr(m[1], names).node, op, b: parseExpr(m[3], names).node });
    } catch (e) {
      fail(e, `constraint:${i}`);
    }
  });
  if (problems.length) return result();
  if (!eqs.length) {
    fail(new FormulaError('Add a formula to work out, like v = sqrt(v_0^2 + 2ad).', 'syntax'));
    return result();
  }

  // Givens as steps, converting to SI where they need it.
  for (const [n, g] of given) {
    const q = env.get(n)!;
    const typed = `${nameMarkup(n)} = ${g.raw.replace(/\s+/g, ' ').replace(/(\d)\s*([A-Za-zµμΩ°%])/, '$1 $2')}`;
    const si = inUnit(q, null, angle);
    const needsConvert = !!g.unit && ((!q.angle && Math.abs(g.unit.factor - 1) > 1e-12) || g.unit.offset !== undefined);
    if (needsConvert && g.unit!.label === '%') step(`Write ${namePlain(n)} as a decimal`, `${typedMarkup(typed)} = ${String(Number(q.v.toPrecision(10)))}`, 'A percent is out of 100.');
    else if (needsConvert) step(`Convert ${namePlain(n)} to SI units`, `${typedMarkup(typed)} = ${valueMarkup(si, middle).m}`, `Every value goes into ${formatDim(q.dim) || 'the base unit'} before the formulas use it.`);
    values[n] = answerFor(n, q, 'given', null);
  }

  const show = (node: Node) => {
    const m = toMarkup(node);
    return plainOf(m);
  };
  const ctx = (ops?: Op[]): EvalContext => ({ env, angle, ops, show });

  // Circular definitions: a = b + 1 and b = a × 2, with neither known.
  const definitions = new Map<string, Set<string>>();
  for (const e of eqs) if (e.lhs.t === 'var' && !env.has(e.lhs.name) && !varsOf(e.rhs).has(e.lhs.name)) definitions.set(e.lhs.name, varsOf(e.rhs));
  const cycle = findCycle(definitions, env);
  if (cycle) {
    fail(new FormulaError(`These go in a circle: ${cycle.map(namePlain).join(' needs ')}. Give one of them a value.`, 'circular'));
    return result();
  }

  const unresolved = new Map<string, string[]>(); // letters with two answers, and those answers
  const pending = [...eqs];
  let progress = true;
  while (pending.length && progress && problems.length === 0) {
    progress = false;
    for (let k = 0; k < pending.length; k++) {
      const e = pending[k];
      const unknown = [...e.vars].filter((v) => !env.has(v));
      if (unknown.some((v) => unresolved.has(v))) continue;
      if (unknown.length > 1) continue;
      pending.splice(k, 1);
      k--;
      progress = true;
      const at = `equation:${e.i}`;
      if (unknown.length === 0) {
        // Everything's known: check the equation holds.
        try {
          const l = evaluate(e.lhs, ctx());
          const r = evaluate(e.rhs, ctx());
          if (!dimEq(l.dim, r.dim)) throw new FormulaError(`The two sides of ${e.text} have different units (${formatDim(l.dim) || 'none'} and ${formatDim(r.dim) || 'none'}).`, 'units');
          const scale = Math.max(Math.abs(l.v), Math.abs(r.v), 1e-300);
          if (Math.abs(l.v - r.v) / scale > 1e-6) {
            warnings.push(`${e.text} doesn't hold with these values: the left side is ${fmt(l.v)}${unitTail(l)} and the right side is ${fmt(r.v)}${unitTail(r)}.`);
          } else checks.push(`${e.text} holds with these values.`);
        } catch (err) {
          fail(err, at);
        }
        continue;
      }
      solveOne(e, unknown[0], at);
    }
  }

  function solveOne(e: Eq, u: string, at: string) {
    const formula = `${toMarkup(e.lhs)} = ${toMarkup(e.rhs)}`;
    let roots: { q: Value; ops: Op[]; expr?: Node; label?: string }[] = [];
    let method: Answer['method'];
    const rejected: string[] = [];
    try {
      if ((e.lhs.t === 'var' && e.lhs.name === u && countVar(e.rhs, u) === 0) || (e.rhs.t === 'var' && e.rhs.name === u && countVar(e.lhs, u) === 0)) {
        method = 'evaluated';
        const expr = e.lhs.t === 'var' && e.lhs.name === u ? e.rhs : e.lhs;
        const ops: Op[] = [];
        roots = [{ q: evaluate(expr, ctx(ops)), ops, expr }];
      } else if (countVar(e.lhs, u) + countVar(e.rhs, u) === 1) {
        method = 'rearranged';
        const r = rearrange(e.lhs, e.rhs, u);
        warnings.push(...r.notes);
        for (const b of r.branches) {
          try {
            for (const nn of b.nonNegative) {
              const v = evaluate(nn.node, ctx());
              if (v.v < -1e-12 * Math.max(1, Math.abs(v.v))) throw new FormulaError(`No value of ${namePlain(u)} works here: ${b.label ? `(${b.label}) ` : ''}${nn.why}, but it would have to equal ${fmt(v.v)}.`, 'domain');
            }
            const ops: Op[] = [];
            roots.push({ q: evaluate(b.expr, ctx(ops)), ops, expr: b.expr, label: b.label });
          } catch (err) {
            if (r.branches.length === 1) throw err;
            rejected.push(err instanceof Error ? err.message : String(err));
          }
        }
      } else {
        method = 'numerical';
        roots = numericRoots(e, u).map((q) => ({ q, ops: [] }));
      }
    } catch (err) {
      fail(err, at);
      return;
    }
    // Conditions pick between answers.
    const kept = roots.filter((r) => {
      const why = failsConstraint(u, r.q);
      if (why) rejected.push(`${namePlain(u)} = ${valuePlain(shownFor(u, r.q), rounding)} doesn't meet ${why}.`);
      return !why;
    });
    // Two branches that land on the same number (±0) are one answer.
    const distinct = kept.filter((r, i) => kept.findIndex((o) => Math.abs(o.q.v - r.q.v) <= 1e-9 * Math.max(1, Math.abs(r.q.v))) === i);
    if (!distinct.length) {
      fail(new FormulaError(roots.length ? `No value of ${namePlain(u)} fits: ${rejected.join(' ')}` : `No value of ${namePlain(u)} makes ${e.text} true${method === 'numerical' ? ' (UJI looked between −10⁹ and 10⁹)' : ''}.`, roots.length ? 'domain' : 'unsolvable'), at);
      return;
    }

    // Steps: the formula, how it was rearranged, the values put in, each operation, the answer.
    const title = method === 'evaluated' ? `Work out ${namePlain(u)}` : `Solve for ${namePlain(u)}`;
    const first = distinct[0];
    if (method === 'rearranged' && first.expr) {
      step(title, formula, 'Start from the formula.');
      for (const r of distinct) step(`Make ${namePlain(u)} the subject${r.label ? ` (${r.label})` : ''}`, `${nameMarkup(u)} = ${toMarkup(r.expr!)}`, rearrangeNote(e, u));
    } else if (method === 'numerical') {
      step(title, formula, `${namePlain(u)} appears more than once, so UJI found it by trying values until both sides matched.`);
      step('Put in the values', `${substituted(e.lhs, u)} = ${substituted(e.rhs, u)}`);
      for (const r of distinct) {
        const local = new Map(env);
        local.set(u, r.q);
        const l = evaluate(e.lhs, { env: local, angle, show });
        const rr = evaluate(e.rhs, { env: local, angle, show });
        const shown = valueMarkup(shownFor(u, r.q), middle).m;
        step(`Check ${namePlain(u)} ${relation(r.q, u)} ${valuePlain(shownFor(u, r.q), middle)}`, `${valueMarkup(inUnit(l, null, angle), middle).m}  "and"  ${valueMarkup(inUnit(rr, null, angle), middle).m}`, `With ${namePlain(u)} = ${plainOf(shown)}, both sides come out the same.`);
      }
    }
    for (const r of distinct) {
      if (r.expr && r.ops.length) {
        step(`Put in the values${r.label ? ` (${r.label})` : ''}`, `${nameMarkup(u)} = ${substituted(r.expr)}`);
        for (const line of opLines(r.ops)) step('Work it out', line);
      }
    }
    const answer = answerFor(u, first.q, method, e.i);
    if (distinct.length > 1) {
      answer.others = distinct.slice(1).map((r) => valuePlain(shownFor(u, r.q), rounding));
      unresolved.set(u, [answer.text, ...answer.others]);
      step(`${namePlain(u)} has ${distinct.length} answers`, distinct.map((r) => `${nameMarkup(u)} ${relation(r.q)} ${valueMarkup(shownFor(u, r.q), rounding).m}`).join('  "or"  '), `Add a condition to pick one, like ${namePlain(u)} > 0.`);
      values[u] = answer;
      answers.push(answer);
      return;
    }
    env.set(u, first.q);
    values[u] = answer;
    answers.push(answer);
    for (const msg of rejected) warnings.push(msg);
    step(`So ${namePlain(u)} is`, `${nameMarkup(u)} ${relation(first.q, u)} ${answer.markup}`, rejected.length ? rejected.join(' ') : undefined);
  }

  /** A letter's value in the unit asked for, or in SI when that unit doesn't fit (answerFor reports that). */
  function shownFor(u: string, q: Value) {
    try {
      return inHertz(u, inUnit(q, outUnits.get(u) ?? null, angle));
    } catch {
      return inHertz(u, inUnit(q, null, angle));
    }
  }

  function relation(q: Value, u?: string): string {
    const shown = u ? shownFor(u, q) : inUnit(q, null, angle);
    return roundNumber(shown.num, rounding).exact ? '=' : '≈';
  }

  function failsConstraint(u: string, q: Value): string | null {
    for (const c of constraints) {
      if (!varsOf(c.a).has(u) && !varsOf(c.b).has(u)) continue;
      const local = new Map(env);
      local.set(u, q);
      try {
        const a = evaluate(c.a, { env: local, angle, show });
        const b = evaluate(c.b, { env: local, angle, show });
        // "t > 0" compares t with a plain 0: fine whatever t's unit.
        const ok = c.op === '<' ? a.v < b.v : c.op === '<=' ? a.v <= b.v + 1e-12 : c.op === '>' ? a.v > b.v : c.op === '>=' ? a.v >= b.v - 1e-12 : Math.abs(a.v - b.v) > 1e-12;
        if (!ok) return c.text;
      } catch {
        // A condition that can't be checked yet doesn't rule anything out.
      }
    }
    return null;
  }

  /** The unknown's unit, worked out from the equation's other units. */
  function unknownDim(e: Eq, u: string): Dim {
    type Aff = { c: number[]; k: number };
    const rules: Aff[] = [];
    const walk = (n: Node): Aff => {
      switch (n.t) {
        case 'num':
        case 'const':
          return { c: [...NONE], k: 0 };
        case 'var':
          return n.name === u ? { c: [...NONE], k: 1 } : { c: [...env.get(n.name)!.dim], k: 0 };
        case 'neg':
          return walk(n.a);
        case 'fn': {
          const a = walk(n.a);
          if (n.name === 'sqrt') return { c: a.c.map((x) => x / 2), k: a.k / 2 };
          if (n.name === 'cbrt') return { c: a.c.map((x) => x / 3), k: a.k / 3 };
          if (n.name === 'abs') return a;
          rules.push(a);
          return { c: [...NONE], k: 0 };
        }
        case 'bin': {
          const a = walk(n.a);
          const b = walk(n.b);
          if (n.op === '+' || n.op === '-') {
            rules.push({ c: a.c.map((x, i) => x - b.c[i]), k: a.k - b.k });
            return a.k ? a : b;
          }
          if (n.op === '*') return { c: a.c.map((x, i) => x + b.c[i]), k: a.k + b.k };
          if (n.op === '/') return { c: a.c.map((x, i) => x - b.c[i]), k: a.k - b.k };
          // A power: the exponent is a plain number.
          if (b.k) rules.push(a);
          let p = 1;
          try {
            p = varsOf(n.b).has(u) ? 1 : evaluate(n.b, ctx()).v;
          } catch {
            /* checked when it runs */
          }
          return { c: a.c.map((x) => x * p), k: a.k * p };
        }
      }
    };
    const l = walk(e.lhs);
    const r = walk(e.rhs);
    rules.push({ c: l.c.map((x, i) => x - r.c[i]), k: l.k - r.k });
    const pick = rules.find((x) => Math.abs(x.k) > 1e-12);
    if (!pick) return NONE;
    const D = pick.c.map((x) => Math.round((-x / pick.k) * 1e9) / 1e9);
    for (const rule of rules) {
      if (rule.c.some((x, i) => Math.abs(x + rule.k * D[i]) > 1e-9)) {
        throw new FormulaError(`The units in ${e.text} don't work out for any unit of ${namePlain(u)}.`, 'units');
      }
    }
    return D;
  }

  /** Every real value of u that makes the equation true, found by scanning and halving. */
  function numericRoots(e: Eq, u: string): Value[] {
    const dim = unknownDim(e, u);
    const angleLike = isNone(dim) && (appearsInTrig(e.lhs, u) || appearsInTrig(e.rhs, u));
    const at = (x: number): { f: number; scale: number } | null => {
      const local = new Map(env);
      local.set(u, { v: x, dim, angle: angleLike || undefined });
      try {
        const l = evaluate(e.lhs, { env: local, angle, show });
        const r = evaluate(e.rhs, { env: local, angle, show });
        if (!dimEq(l.dim, r.dim)) throw new FormulaError(`The two sides of ${e.text} have different units.`, 'units');
        return { f: l.v - r.v, scale: Math.max(Math.abs(l.v), Math.abs(r.v)) };
      } catch (err) {
        if (err instanceof FormulaError && err.kind === 'units') throw err;
        return null;
      }
    };
    const xs: number[] = [0];
    for (let p = -6; p <= 9.0001; p += 0.025) {
      xs.push(10 ** p, -(10 ** p));
    }
    xs.sort((a, b) => a - b);
    const roots: number[] = [];
    let prev: { x: number; f: number } | null = null;
    for (const x of xs) {
      const y = at(x);
      if (!y) {
        prev = null;
        continue;
      }
      if (y.f === 0 || Math.abs(y.f) <= 1e-12 * Math.max(1, y.scale)) roots.push(x);
      else if (prev && Math.sign(prev.f) !== Math.sign(y.f) && prev.f !== 0) {
        let lo = prev.x;
        let hi = x;
        let flo = prev.f;
        for (let k = 0; k < 200 && hi - lo > 1e-15 * Math.max(1, Math.abs(lo)); k++) {
          const mid = (lo + hi) / 2;
          const ym = at(mid);
          if (!ym) break;
          if (Math.sign(ym.f) === Math.sign(flo)) {
            lo = mid;
            flo = ym.f;
          } else hi = mid;
        }
        const x0 = (lo + hi) / 2;
        const y0 = at(x0);
        // A real root, not a jump across a pole like 1/x.
        if (y0 && Math.abs(y0.f) <= 1e-7 * Math.max(1e-300, y0.scale)) roots.push(x0);
      }
      prev = { x, f: y.f };
    }
    const unique = roots.filter((r, i) => roots.findIndex((o) => Math.abs(o - r) <= 1e-9 * Math.max(1, Math.abs(r))) === i);
    return unique.map((v) => ({ v: Math.abs(v) < 1e-12 ? 0 : v, dim, angle: angleLike || undefined }));
  }

  /** A known letter's value, the way it goes into a formula. */
  function leafValue(name: string): { m: Markup; prec: number } | null {
    const q = env.get(name);
    if (!q) return null;
    const g = given.get(name);
    // Typed in SI (or with no unit, or as an angle): shown as typed. Anything else was converted first.
    if (g && (!g.unit || q.angle || (Math.abs(g.unit.factor - 1) < 1e-12 && g.unit.offset === undefined))) {
      const unit = g.unit ? unitMarkup(g.unit.label) : '';
      return leafOf(`${powerForm(g.raw, g.numText)}${unit}`, g.numText.startsWith('-'), !!unit && unit !== '°');
    }
    const s = inUnit(q, null, angle);
    return leafOf(valueMarkup(s, middle).m, q.v < 0, !!s.unit && s.unit !== '°');
  }

  function substituted(expr: Node, keep?: string): Markup {
    return toMarkup(expr, (n) => (n.t === 'var' && n.name !== keep ? leafValue(n.name) : null));
  }

  /** Each operation that ran, as "what = result". A product is one line, and arithmetic on bare numbers (½) isn't a step. */
  function opLines(ops: Op[]): Markup[] {
    const shownAs = new Map<Node, Value>();
    // 443 Hz − 440 Hz is 3 Hz, not 3 1/s.
    const hertz = [...given.values()].some((g) => /Hz$/.test(g.unit?.label ?? ''));
    const si = (q: Value) => {
      const s = inUnit(q, null, angle);
      return hertz && s.unit === '1/s' ? { ...s, unit: 'Hz' } : s;
    };
    const lines: Markup[] = [];
    const parentOf = new Map<Node, Node>();
    for (const o of ops) {
      const n = o.node;
      if (n.t === 'bin') {
        parentOf.set(n.a, n);
        parentOf.set(n.b, n);
      } else if (n.t === 'neg' || n.t === 'fn') parentOf.set(n.a, n);
    }
    const literal = (n: Node): boolean => n.t === 'num' || n.t === 'const' || (n.t === 'neg' && literal(n.a)) || (n.t === 'bin' && literal(n.a) && literal(n.b));
    for (const o of ops) {
      const n = o.node;
      const parent = parentOf.get(n);
      const inProduct = n.t === 'bin' && n.op === '*' && parent?.t === 'bin' && parent.op === '*';
      if (inProduct || literal(n) || (n.t === 'neg' && n.a.t === 'var')) continue;
      const left = toMarkup(n, (m) => {
        if (m === n) return null;
        const v = shownAs.get(m);
        if (v) {
          const s = si(v);
          return leafOf(valueMarkup(s, middle).m, v.v < 0, !!s.unit && s.unit !== '°');
        }
        return m.t === 'var' ? leafValue(m.name) : null;
      });
      const r = valueMarkup(si(o.q), middle);
      lines.push(`${left} ${r.exact ? '=' : '≈'} ${r.m}`);
      shownAs.set(n, o.q);
    }
    // Long chains: the last few lines carry the answer.
    return lines.length > 12 ? [...lines.slice(0, 4), `"…${lines.length - 8} more steps…"`, ...lines.slice(-4)] : lines;
  }

  function answerFor(name: string, q: Value, method: Answer['method'], from: number | null): Answer {
    let unit = outUnits.get(name) ?? (given.get(name)?.unit && method === 'given' ? given.get(name)!.unit : null);
    // Nothing asked for: the units the givens were typed in, when they agree (natural.ts).
    if (!unit && method !== 'given') {
      unit = naturalUnit(q.dim, [...given.values()].flatMap((g) => (g.unit ? [g.unit] : [])));
      if (unit) outUnits.set(name, unit);
    }
    let shown = inHertz(name, inUnit(q, null, angle));
    if (unit) {
      try {
        shown = inHertz(name, inUnit(q, unit, angle));
      } catch (e) {
        fail(new FormulaError(`${namePlain(name)} comes out in ${formatDim(q.dim) || 'no unit'}, so it can't be shown in ${unit.label}.`, 'units'), 'find');
      }
    }
    const v = valueMarkup(shown, rounding);
    return {
      name,
      value: q,
      text: valuePlain(shown, rounding),
      markup: v.m,
      full: `${String(Number(shown.num.toPrecision(15))).replace('-', '−')}${shown.unit ? (shown.unit === '°' ? '°' : ` ${shown.unit}`) : ''}`,
      method,
      ...(from !== null ? { from } : {}),
    };
  }

  // What's left: equations that share unknowns, letters with no value, or two answers in the way.
  if (problems.length === 0) {
    const wanted = (proc.find ?? []).map((f) => canonicalName(f)).filter((n): n is string => !!n);
    for (const w of wanted) {
      if (!eqs.some((e) => e.vars.has(w)) && !env.has(w)) fail(new FormulaError(`${namePlain(w)} isn't in any of the formulas.`, 'missing'), 'find');
    }
    const blocked = pending.filter((e) => [...e.vars].some((v) => unresolved.has(v)));
    for (const e of blocked) {
      const v = [...e.vars].find((x) => unresolved.has(x))!;
      fail(new FormulaError(`${namePlain(v)} has more than one answer (${unresolved.get(v)!.join(' or ')}), so ${e.text} can't use it yet. Add a condition like ${namePlain(v)} > 0.`, 'unsolvable'), `equation:${e.i}`);
    }
    const stuck = pending.filter((e) => !blocked.includes(e));
    if (stuck.length) {
      const unknown = [...new Set(stuck.flatMap((e) => [...e.vars].filter((v) => !env.has(v))))];
      const list = unknown.map(namePlain).join(', ');
      if (stuck.length === 1) {
        fail(new FormulaError(`${stuck[0].text} has ${unknown.length} unknowns (${list}). Give a value for all but one of them, or add another formula.`, 'missing'), `equation:${stuck[0].i}`);
      } else if (unknown.length > stuck.length) {
        fail(new FormulaError(`Not enough to go on: ${unknown.length} unknowns (${list}) but only ${stuck.length} formulas that use them. Give one of them a value.`, 'missing'));
      } else {
        fail(new FormulaError(`These formulas share unknowns (${list}): UJI works out one unknown at a time, and can't untangle them together yet.`, 'unsolvable'));
      }
    }
    for (const w of wanted) if (!values[w] && !problems.length) fail(new FormulaError(`UJI couldn't find ${namePlain(w)} from these formulas.`, 'unsolvable'), 'find');
  }

  if (problems.length === 0) {
    checks.push('Every formula has matching units on both sides.');
    if (eqs.some((e) => e.vars.size)) checks.push(SCOPE_NOTE);
  }
  // Only what was asked for, when something was.
  const wanted = new Set((proc.find ?? []).map((f) => canonicalName(f)));
  if (wanted.size) {
    const asked = answers.filter((a) => wanted.has(a.name));
    answers.length = 0;
    answers.push(...asked);
  }
  return result();
}

/** A given's number as it goes into a formula: 8.99e9 and 8.99 * 10^9 both show as 8.99 × 10⁹. */
function powerForm(raw: string, numText: string): Markup {
  const m = /^([-+]?[\d.]+)(?:[eE]\+?(-?\d+)|\s*[*×·x]\s*10\s*\^?\s*\(?\+?(-?\d+)\)?)/.exec(raw.trim().replace(/[⁻⁰¹²³⁴⁵⁶⁷⁸⁹]+/g, (s) => `^${[...s].map((c) => (c === '⁻' ? '-' : '⁰¹²³⁴⁵⁶⁷⁸⁹'.indexOf(c))).join('')}`).replace(/[−–]/g, '-'));
  return m ? `${m[1]} × 10^{${m[2] ?? m[3]}}` : numText;
}

function typedMarkup(s: string): Markup {
  // "v_0 = 36 km/h" → v_0 = 36 "km/h"
  return s.replace(/^(.*?=\s*[-+]?[\d.eE+-]+(?:\s*\*\s*10\^\S+)?)\s*(.+)$/, (_, a: string, u: string) => (u === '°' || u === '%' ? `${a}${u}` : `${a} "${u.replace(/(?<=[A-Za-zµΩ)])\^\(?(-?\d+)\)?/g, (_m, d: string) => [...d].map((c) => (c === '-' ? '⁻' : '⁰¹²³⁴⁵⁶⁷⁸⁹'[Number(c)])).join(''))}"`));
}

function rearrangeNote(e: Eq, u: string): string {
  const side = countVar(e.lhs, u) ? 'left' : 'right';
  return `Undo what's done to ${namePlain(u)} on the ${side} side, one step at a time, doing the same to both sides.`;
}

function unitTail(q: Value): string {
  const u = formatDim(q.dim);
  return u ? (u === '%' ? u : ` ${u}`) : '';
}

/** Markup to plain text, for error messages. */
function plainOf(m: Markup): string {
  return m.replace(/"([^"]*)"/g, '$1').replace(/\{([^{}/]*)\/([^{}]*)\}/g, '($1)/($2)').replace(/√\{([^}]*)\}/g, '√($1)').replace(/\^\{([^}]*)\}/g, '^($1)').replace(/-/g, '−');
}

function appearsInTrig(n: Node, u: string): boolean {
  switch (n.t) {
    case 'fn':
      return (['sin', 'cos', 'tan'].includes(n.name) && countVar(n.a, u) > 0) || appearsInTrig(n.a, u);
    case 'neg':
      return appearsInTrig(n.a, u);
    case 'bin':
      return appearsInTrig(n.a, u) || appearsInTrig(n.b, u);
    default:
      return false;
  }
}

function findCycle(defs: Map<string, Set<string>>, env: Map<string, Value>): string[] | null {
  const state = new Map<string, 'open' | 'done'>();
  const path: string[] = [];
  const visit = (n: string): string[] | null => {
    if (env.has(n)) return null;
    if (state.get(n) === 'open') return [...path.slice(path.indexOf(n)), n];
    if (state.get(n) === 'done' || !defs.has(n)) return null;
    state.set(n, 'open');
    path.push(n);
    for (const m of defs.get(n)!) {
      const c = visit(m);
      if (c) return c;
    }
    path.pop();
    state.set(n, 'done');
    return null;
  };
  for (const n of defs.keys()) {
    const c = visit(n);
    if (c) return c;
  }
  return null;
}

