import { Rational } from '../../math/rational';
import { fmtR, fmtTerms, toPlain, type Markup } from '../../math/markup';
import { parseExpr, FormulaSyntaxError } from '../../math/formula/parse';
import { degree, fmtPoly, mulPoly, scalePoly, subPoly, trimPoly, type Poly } from '../../math/poly';
import { askNum, askPick, choiceOf, eqn, fail, int, khan, n, nz, pick, stepList, text, type Inputs, type KitDef, type KitField, type KitOk, frac } from '../kit';
import { Plot } from '../figures';
import { Face } from '../Face';
import { Flip } from '../toys';
import { at, exact, graphText, polyOf, powR, read, show, simplify, uses, num, type Node } from './expr';
import { realRoots, rootIs } from './roots';
import { count, logExact, plainShow, undo } from './undo';

/** Logarithms: working them out, expanding and condensing, and solving for an x in a power or in a log. */

const R = Rational.of;
const plain = (m: Markup) => toPlain(m).replace(/-/g, '−');

/** What a log is to the base of: a number, or e. */
type Base = Rational | 'e';
const baseV = (b: Base) => (b === 'e' ? Math.E : b.toNumber());
const same = (a: Base, b: Base) => (a === 'e' || b === 'e' ? a === b : a.equals(b));
/** log_2, log, ln */
const nameOf = (b: Base): Markup => (b === 'e' ? 'ln' : b.equals(R(10)) ? 'log' : `log_{${b.toString()}}`);
const baseM = (b: Base): Markup => (b === 'e' ? 'e' : fmtR(b).startsWith('{') ? `(${fmtR(b)})` : fmtR(b));
const logM = (b: Base, arg: Markup) => `${nameOf(b)}(${arg})`;
const nice = (s: string) => s.replace(/[−–]/g, '-').replace(/₀|₁|₂|₃|₄|₅|₆|₇|₈|₉/g, (c) => String('₀₁₂₃₄₅₆₇₈₉'.indexOf(c)));

// ─── Working one out ───────────────────────────────────────────────────

function readBase(i: Inputs): Base {
  const s = nice(i.b ?? '').trim().toLowerCase();
  if (!s) return R(10);
  if (s === 'e') return 'e';
  const b = Rational.parse(s) ?? fail('The base should be a number like 2 or 10, or e.', 'b');
  if (b.sign() <= 0) fail('The base has to be more than 0.', 'b');
  if (b.isOne()) fail('The base can’t be 1: 1 to any power is just 1.', 'b');
  return b;
}
function evaluate(i: Inputs): KitOk {
  const b = readBase(i);
  const src = read(text(i, 'v', 'Type the number inside the log, like 8.'), 'v');
  if (uses(src)) fail('Put a number inside. To solve for x, use the x tabs above.', 'v');
  const v = at(src, 0);
  if (!(v > 0)) fail('You can only take the log of a positive number.', 'v');
  const r = exact(src);
  const { steps, add } = stepList();
  const B = plain(baseM(b));
  const what = logM(b, show(src));
  const label = plain(what);
  const val = Math.log(v) / Math.log(baseV(b));
  const ePow = b === 'e' && src.t === 'bin' && src.op === '^' && src.a.t === 'const' ? exact(src.b) : b === 'e' && src.t === 'const' && src.name === 'e' ? R(1) : null;
  const k = ePow ?? (b !== 'e' && r ? logExact(b, r) : r?.isOne() ? R(0) : null);
  add('Ask it as a question', `${baseM(b)}^{?} = ${show(src)}`, `A log asks: ${B} to what power gives ${plainShow(src)}?`, 'ask');
  if (k) {
    if (b !== 'e' && !k.isInteger()) add('Write both with the same base', `${baseM(b)}^{${k.n}"/"${k.d}} = ${show(src)}`);
    else add('Find the power', `${baseM(b)}^{${k.toString()}} = ${show(src)}`, undefined, 'val');
    add('That power is the log', `${what} = ${fmtR(k)}`);
  } else {
    if (b !== 'e' && !b.equals(R(10))) add('Change the base', `${what} = {ln(${show(src)})/ln(${baseM(b)})}`, 'Calculators only have ln and log, so divide one log by another.', 'change');
    add('Use a calculator', `${what} ≈ ${n(val)}`, undefined, 'val');
  }
  const answer = `${what} ${k ? '=' : '≈'} ${k ? fmtR(k) : n(val)}`;
  const top = Math.max(v * 1.5, baseV(b) * 2, 4);
  return {
    ok: true, answer, answerPlain: plain(answer), steps, label,
    details: k ? [{ label: 'Written as a power', value: `${baseM(b)}^{${k.isInteger() ? k.toString() : `${k.n}"/"${k.d}`}} = ${show(src)}` }] : [{ label: 'Check it', value: `${baseM(b)}^{${n(val)}} ≈ ${n(v)}` }],
    figure: <Plot label="The log curve, with this value marked" x={[-top * 0.05, top]} curves={[{ f: (t) => (t > 0 ? Math.log(t) / Math.log(baseV(b)) : NaN) }]} points={[{ x: v, y: val, label: `(${plain(n(v))}, ${plain(n(val))})` }, { x: 1, y: 0, tone: 'green' }]} />,
    caption: 'Every log curve goes through (1, 0), because anything to the power 0 is 1.',
    graph: { text: b === 'e' ? 'y = ln(x)' : `y = ln(x)/ln(${b.toString()})`, points: [[v, val]] },
    quantities: [{ key: 'log', label: 'Log', symbol: 'log', value: val }],
    asks: [
      askPick({ id: 'ask', teach: 'A **logarithm** is a question about powers. $log_{2}(8)$ asks: 2 to **what power** is 8? (Three, so it’s 3.)', prompt: `What does $${what}$ ask?`, options: [`${B} to what power is ${plainShow(src)}?`, `What’s ${plainShow(src)} divided by ${B}?`, `What’s ${plainShow(src)} to the power ${B}?`], why: 'The base is what gets raised; the log is the power.', after: `${baseM(b)}^{?} = ${show(src)}` }),
      askNum({ id: 'val', teach: k ? 'Try powers of the base until one fits. Negative powers give fractions, and fraction powers give roots.' : b === 'e' ? 'It isn’t a neat power, so use the ln key.' : 'It isn’t a neat power, so change the base: $ln("number") ÷ ln("base")$ on the calculator.', prompt: `So what is $${what}$?`, answer: val, why: k ? `${B} to the power ${k.toString().replace('-', '−')} is ${plainShow(src)}.` : `About ${plain(n(val))}.`, calc: k ? undefined : b === 'e' ? `ln(${n(v)})` : `ln(${n(v)}) ÷ ln(${n(baseV(b))})`, after: answer }),
    ],
    guide: { goal: `Work out ${label}.`, idea: 'A **log** is a power, looked at backwards. $2^3 = 8$ and $log_{2}(8) = 3$ say the same thing.', plan: ['Ask: base to what power gives the number?', 'If it’s a neat power, that’s the answer.', 'If not, use ln(number) ÷ ln(base).'], vocab: [{ term: 'log with no base written', meaning: 'base 10' }, { term: 'ln', meaning: 'base e, about 2.718' }], watch: ['There’s no log of 0 or a negative number.', 'A number between 0 and 1 has a negative log.'], check: 'Raise the base to your answer: you should get the number back.' },
  };
}

// ─── x in the power ────────────────────────────────────────────────────

function split(src: string, field: string): [string, string] {
  const sides = src.split('=');
  if (sides.length !== 2 || !sides[0].trim() || !sides[1].trim()) return fail('Type an equation with one = in it.', field);
  return [sides[0], sides[1]];
}
/** Reads k·b^(ax + c). */
function powerTerm(e: Node): { b: Node; p: Poly } | null {
  if (e.t === 'fn' && e.name === 'exp') return polyOf(e.a) && { b: { t: 'const', name: 'e' }, p: polyOf(e.a)! };
  if (e.t !== 'bin' || e.op !== '^' || uses(e.a) || !uses(e.b)) return null;
  const p = polyOf(e.b);
  return p && trimPoly(p).length === 2 ? { b: e.a, p: trimPoly(p) } : null;
}
function inPower(i: Inputs): KitOk {
  const [ls, rs] = split(text(i, 'eq', 'Type an equation, like 3·2^x = 48.'), 'eq');
  let [l, r] = [read(nice(ls), 'eq'), read(nice(rs), 'eq')];
  if (!uses(l) && uses(r)) [l, r] = [r, l];
  if (!uses(l)) fail('There’s no x to solve for.', 'eq');
  const { steps, add } = stepList();
  const label = `${plain(show(l))} = ${plain(show(r))}`;
  let xs: { m: Markup; v: number; rough?: true }[] = [];
  let sameBase = false;
  let isolated: Markup | null = null;
  if (uses(r)) {
    const [p, q] = [powerTerm(l), powerTerm(r)];
    if (!p || !q) return fail('With x on both sides, UJI needs one power on each: 2^(x+1) = 8^(x−2).', 'eq');
    const [bp, bq] = [exact(p.b), exact(q.b)];
    // The same number underneath? 4 and 8 are both powers of 2.
    let shared: { base: Rational; j: Rational; k: Rational } | null = null;
    if (bp && bq) for (const c of [2, 3, 5, 6, 7, 10, 11, 13]) {
      const [j, k] = [logExact(R(c), bp), logExact(R(c), bq)];
      if (j && k && j.isInteger() && k.isInteger()) shared ??= { base: R(c), j, k };
    }
    if (shared) {
      sameBase = true;
      const [P1, P2] = [scalePoly(p.p, shared.j), scalePoly(q.p, shared.k)];
      if (!shared.j.isOne() || !shared.k.isOne()) add(`Write both as powers of ${shared.base}`, `${fmtR(shared.base)}^{${fmtPoly(P1)}} = ${fmtR(shared.base)}^{${fmtPoly(P2)}}`, `${shared.j.isOne() ? '' : `${bp} = ${shared.base}${sup(shared.j)}`}${!shared.j.isOne() && !shared.k.isOne() ? ' and ' : ''}${shared.k.isOne() ? '' : `${bq} = ${shared.base}${sup(shared.k)}`}.`, 'base');
      add('Same base, so the powers are equal', `${fmtPoly(P1)} = ${fmtPoly(P2)}`, undefined, 'eq');
      isolated = `${fmtPoly(P1)} = ${fmtPoly(P2)}`;
      const d = subPoly(P1, P2);
      if (degree(d) < 1) return fail(d.length && !d[0]?.isZero() ? 'The x’s cancel and leave something false, so there’s no solution.' : 'Both sides are always equal: every x works.', 'eq');
      const root = d[0].neg().div(d[1]);
      add('Solve for x', `x = ${fmtR(root)}`, undefined, 'x');
      xs = [{ m: fmtR(root), v: root.toNumber() }];
    } else {
      const [Lp, Lq] = [`ln(${show(p.b)})`, `ln(${show(q.b)})`];
      add('Take ln of both sides, and bring the powers down', `(${fmtPoly(p.p)}) ${Lp} = (${fmtPoly(q.p)}) ${Lq}`, 'A log turns a power into a multiplier.', 'base');
      isolated = `(${fmtPoly(p.p)}) ${Lp} = (${fmtPoly(q.p)}) ${Lq}`;
      const [lp, lq] = [Math.log(at(p.b, 0)), Math.log(at(q.b, 0))];
      const [a, c, d, e] = [p.p[1], p.p[0], q.p[1], q.p[0]];
      // 2 ln(3) − ln(5): no 1s, no 0s, one sign each.
      const gather = (...ts: [Rational, string][]) => ts.filter(([k]) => !k.isZero()).map(([k, L], j) => `${k.isNegative() ? (j ? ' - ' : '-') : j ? ' + ' : ''}${k.abs().isOne() ? '' : `${fmtR(k.abs())} `}${L}`).join('') || '0';
      add('Gather the x’s and divide', `x = {${gather([e, Lq], [c.neg(), Lp])}/${gather([a, Lp], [d.neg(), Lq])}}`, undefined, 'eq');
      const v = (e.toNumber() * lq - c.toNumber() * lp) / (a.toNumber() * lp - d.toNumber() * lq);
      if (!Number.isFinite(v)) return fail('The x’s cancel out there, so there’s nothing to solve.', 'eq');
      add('Work it out', `x ${eqn(v)}`, undefined, 'x');
      xs = [{ m: n(v), v }];
    }
  } else {
    if (count(l, 'x') !== 1) {
      const quad = hidden(l, r, add);
      if (!quad) return fail('UJI needs x in just one place there, or a hidden quadratic like e^(2x) − 5e^x + 6 = 0.', 'eq');
      xs = quad;
      isolated = null;
    } else {
      const u = undo(l, r, 'x', { both: true });
      if (!u.steps.length && u.values.length) return fail(`That already says ${label}. Type one with x up in a power, like 3·2^x = 48.`, 'eq');
      const firstLog = u.steps.findIndex((s) => s.kind === 'log');
      u.steps.forEach((s, k) => add(s.title, s.eq, s.note, s.kind === 'log' ? 'eq' : firstLog >= 0 && k < firstLog ? 'base' : 'x'));
      if (!u.values.length) return none(steps, label, u.why ?? 'Nothing works.', l, r);
      sameBase = u.steps.some((s) => s.title.startsWith('Same base'));
      isolated = firstLog > 0 ? u.steps[firstLog - 1].eq : null;
      xs = u.values.map((v) => ({ m: show(simplify(v)), v: at(v, 0) }));
      const last = xs[0];
      if (last && !exact(u.values[0])) add('Work it out', xs.map((s) => `x ${eqn(s.v)}`).join('  "or"  '), undefined, 'x');
    }
  }
  const good = xs.filter((s) => Number.isFinite(s.v));
  if (!good.length) return fail('UJI couldn’t find a number that works.', 'eq');
  return solved('eq', steps, label, l, r, good, [
    ...(isolated ? [askPick({ id: 'base', teach: 'The x is up in a power. First get that power by itself (or the same base on both sides), then bring x down.', prompt: 'What do you want before doing anything to the power?', options: ['The power alone on its side', 'x alone right away', 'Both sides multiplied together'], why: 'You can only bring the power down once nothing else is in the way.', after: isolated })] : []),
    askPick({ id: 'eq', teach: 'Two ways to bring x down: write both sides with the **same base** and match the powers, or take a **log** of both sides.', prompt: 'Which one works here?', options: sameBase ? ['Match the powers: the bases can be made the same', 'Only a log will do'] : ['Take a log of both sides', 'Match the powers: the bases are the same'], why: sameBase ? 'Both sides are powers of the same number.' : 'The two sides aren’t neat powers of one number, so use ln.', after: steps.find((s) => s.lesson === 'eq')?.eq ?? steps[steps.length - 1].eq }),
  ], {
    goal: `Find x in ${label}.`, idea: 'x is stuck up in a power. To bring it down, use the fact that **ln(bᵖ) = p · ln b**: a log turns the power into something you can divide by.', plan: ['Get the power alone.', 'Same base on both sides? Match the powers.', 'Otherwise take ln of both sides and bring the power down.', 'Solve for x.'], watch: ['3 · 2^x isn’t 6^x: divide by the 3 first.', 'A positive base never gives 0 or a negative.'], check: 'Put your x back in: both sides should match.',
  });
}
const sup = (k: Rational) => [...k.toString()].map((c) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[Number(c)] ?? '⁻').join('');

/** e^(2x) − 5e^x + 6 = 0: a quadratic wearing a power. */
function hidden(l: Node, r: Node, add: ReturnType<typeof stepList>['add']): { m: Markup; v: number }[] | null {
  // Find the base power, then swap b^x for u.
  let base: Node | null = null;
  const look = (e: Node) => {
    const p = powerTerm(e);
    if (p && p.p.length === 2 && p.p[0].isZero() && p.p[1].isOne()) base ??= p.b;
    if (e.t === 'bin') { look(e.a); look(e.b); }
    if (e.t === 'neg') look(e.a);
  };
  look(l);
  if (!base) return null;
  const B = base as Node;
  const u: Node = { t: 'var', name: 'u' };
  let bad = false;
  const swap = (e: Node): Node => {
    const p = powerTerm(e);
    const bv = exact(B);
    if (p) {
      const k = show(p.b) === show(B) ? R(1) : bv && exact(p.b) ? logExact(bv, exact(p.b)!) : null;
      const m = k && p.p[1].mul(k);
      if (!m || !m.isInteger() || m.sign() <= 0 || !p.p[0].isZero()) bad = true;
      return m ? { t: 'bin', op: '^', a: u, b: num(m) } : e;
    }
    if (e.t === 'bin') return { ...e, a: swap(e.a), b: swap(e.b) };
    if (e.t === 'neg') return { ...e, a: swap(e.a) };
    if (e.t === 'var') bad = true;
    return e;
  };
  const f = swap({ t: 'bin', op: '-', a: l, b: r });
  const p = bad ? null : polyOf(f, 'u');
  if (!p || trimPoly(p).length !== 3) return null;
  const bx = show({ t: 'bin', op: '^', a: B, b: { t: 'var', name: 'x' } });
  add(`Let u stand for ${plain(bx)}`, `${fmtPoly(trimPoly(p), 'u')} = 0`, 'Then it’s an ordinary quadratic.', 'base');
  const roots = realRoots(p);
  if (!roots.length) return [];
  add('Solve for u', roots.map((q) => `u = ${q.m}`).join('  "or"  '));
  const ok = roots.filter((q) => q.v > 0);
  add(`Put ${plain(bx)} back`, roots.map((q) => `${bx} = ${q.m}${q.v > 0 ? '' : ' "(impossible)"'}`).join('  "or"  '), ok.length < roots.length ? 'A positive number to a power is never 0 or negative.' : undefined, 'eq');
  const out = ok.map((q) => {
    const k = q.r && exact(B) ? logExact(exact(B)!, q.r) : q.r?.isOne() ? R(0) : null;
    const isE = B.t === 'const';
    return { m: k ? fmtR(k) : isE ? `ln(${q.m})` : `{ln(${q.m})/ln(${show(B)})}`, v: Math.log(q.v) / Math.log(at(B, 0)) };
  });
  add('Take logs', out.map((o) => `x = ${o.m}`).join('  "or"  '), undefined, 'x');
  return out;
}

function none(steps: KitOk['steps'], label: string, why: string, l: Node, r: Node): KitOk {
  steps.push({ id: `s${steps.length + 1}`, title: 'Nothing works', eq: '"No solution"', note: why });
  return {
    ok: true, answer: '"No solution"', answerPlain: 'No solution', answerSize: 'lg', caption: why, steps, label,
    figure: <Plot label="Both sides as graphs: they never meet" x={[-5, 5]} curves={[{ f: (v) => at(l, v) }, { f: (v) => at(r, v), tone: 'coral' }]} />,
    asks: [askPick({ id: 'none', teach: why, prompt: 'So how many solutions are there?', options: ['None', 'One', 'Two'], why, after: '"No solution"' })],
    guide: { goal: `Find x in ${label}.`, idea: 'Some equations ask for something impossible. Spotting that early saves a lot of work.', plan: ['Get the power or log alone.', 'Ask whether it can ever equal the other side.'], check: 'On the graph, the two sides never meet.' },
  };
}

function solved(_field: string, steps: KitOk['steps'], label: string, l: Node, r: Node, xs: { m: Markup; v: number; rough?: true }[], asks: KitOk['asks'], guide: KitOk['guide']): KitOk {
  const neat = xs.every((s) => n(s.v) === toPlain(s.m) || /^-?(\d+|\{\d+\/\d+\})$/.test(s.m));
  const answer = xs.map((s) => rootIs(s)).join('  "or"  ');
  const vs = xs.map((s) => s.v);
  const [lo, hi] = [Math.min(...vs), Math.max(...vs)];
  const pad = Math.max(2, (hi - lo) * 0.6, Math.abs(hi) * 0.4);
  return {
    ok: true, answer, answerPlain: plain(answer).replace(/\s+/g, ' '), answerSize: 'lg', steps, label,
    details: neat ? undefined : [{ label: 'As a decimal', value: xs.map((s) => `x ≈ ${n(s.v)}`).join(',  ') }],
    figure: <Plot label="Both sides as graphs, meeting at the answer" x={[lo - pad, hi + pad]} y={yRange(l, r, vs, pad)} curves={[{ f: (v) => at(l, v) }, { f: (v) => at(r, v), tone: 'coral' }]} points={xs.map((s) => ({ x: s.v, y: at(r, s.v), label: `x ${plain(eqn(s.v))}` }))} />,
    caption: xs.length > 1 ? 'The answers are where the two sides meet.' : 'The answer is where the two sides meet.',
    graph: { text: `y = ${graphText(l)}`, more: [`y = ${graphText(r)}`], points: xs.map((s): [number, number] => [s.v, at(r, s.v)]) },
    quantities: xs.length === 1 ? [{ key: 'x', label: 'Solution', symbol: 'x', value: xs[0].v }] : undefined,
    asks: [...asks, askNum({ id: 'x', teach: 'Finish it like an ordinary equation.', prompt: xs.length > 1 ? 'What’s the biggest x that works?' : 'So what’s x?', answer: hi, why: `x = ${xs.map((s) => plain(s.m)).join(' or ')}${neat ? '' : `, about ${xs.map((s) => plain(n(s.v))).join(' and ')}`}.`, after: answer })],
    guide,
  };
}
function yRange(l: Node, r: Node, vs: number[], pad: number): [number, number] {
  const ys = vs.flatMap((v) => [at(r, v), at(r, v - pad / 2), at(r, v + pad / 2), at(l, v - pad / 3), 0]).filter(Number.isFinite);
  const [lo, hi] = [Math.min(...ys), Math.max(...ys)];
  const p = Math.max(1, (hi - lo) * 0.5);
  return [lo - p * 0.5, hi + p];
}

// ─── x in the log ──────────────────────────────────────────────────────

interface LogTerm { k: Rational; b: Base; arg: string }
/** Splits "2log_3(x) − log_3(x − 1) + 4" into log terms and plain numbers. */
function readLogs(src: string, field: string): { logs: LogTerm[]; rest: Rational } {
  // log₂x, log2(x) and log_2 8 all say their base.
  const based = src
    .replace(/log\s*([₀-₉]+)/gi, (_, d: string) => `log_{${nice(d)}}`)
    .replace(/log(\d+)(?=\s*\(|\s+[a-z\d])/gi, 'log_{$1}')
    .replace(/log\s*_\s*(\d+)\s+/gi, 'log_{$1}');
  const s = nice(based).replace(/\s+/g, '').replace(/·|×/g, '*');
  const logs: LogTerm[] = [];
  let rest = Rational.ZERO;
  let k = 0;
  while (k < s.length) {
    let sign = 1;
    while (s[k] === '+' || s[k] === '-') if (s[k++] === '-') sign = -sign;
    const head = /^(\(?\d+(?:\.\d+)?(?:\/\d+)?\)?|\.\d+)?\*?(ln|log)(?:_?\{(\w+)\}|_\(?(\d+|e)\)?)?/i.exec(s.slice(k));
    if (head) {
      k += head[0].length;
      let arg: string;
      if (s[k] === '(') {
        let depth = 0;
        let e = k;
        do {
          if (s[e] === '(') depth++;
          if (s[e] === ')') depth--;
          e++;
        } while (e < s.length && depth);
        if (depth) return fail('A bracket is missing its partner.', field);
        arg = s.slice(k + 1, e - 1);
        k = e;
        const over = /^\/(\d+)/.exec(s.slice(k));
        if (over) return fail('Write a log over a number as a fraction in front: (1/2)log(x).', field);
      } else {
        const m = /^[a-z0-9.^/*]+/i.exec(s.slice(k));
        if (!m) return fail('Each log needs something in brackets after it: log(x).', field);
        arg = m[0];
        k += arg.length;
      }
      const given = (head[3] ?? head[4])?.toLowerCase();
      const b: Base = head[2].toLowerCase() === 'ln' || given === 'e' ? 'e' : given ? (Rational.parse(given) ?? fail('A log’s base should be a number.', field)) : R(10);
      if (b !== 'e' && (b.sign() <= 0 || b.isOne())) return fail('A log’s base has to be positive, and not 1.', field);
      const c = head[1] ? Rational.parse(head[1].replace(/[()]/g, ''))! : R(1);
      logs.push({ k: sign < 0 ? c.neg() : c, b, arg });
      continue;
    }
    const m = /^(\d+(?:\.\d+)?(?:\/\d+)?)/.exec(s.slice(k));
    if (!m) return fail(`I can’t read “${s.slice(k)}”. Write logs like log_2(x + 1), log(x) or ln(x).`, field);
    rest = rest.add(frac(m[1]).mul(R(sign)));
    k += m[0].length;
  }
  return { logs, rest };
}
const showLogs = (ts: { k: Rational; b: Base; m: Markup }[], rest = Rational.ZERO): Markup => {
  const out = ts.map(({ k, b, m }, j) => `${j ? (k.isNegative() ? ' - ' : ' + ') : k.isNegative() ? '-' : ''}${k.abs().isOne() ? '' : `${fmtR(k.abs())} `}${logM(b, m)}`).join('');
  return rest.isZero() && out ? out : `${out}${out ? (rest.isNegative() ? ' - ' : ' + ') : rest.isNegative() ? '-' : ''}${fmtR(rest.abs())}`;
};

function inLog(i: Inputs): KitOk {
  const [ls, rs] = split(text(i, 'leq', 'Type an equation, like log_2(x) + log_2(x − 2) = 3.'), 'leq');
  const [L, Rt] = [readLogs(ls, 'leq'), readLogs(rs, 'leq')];
  const all = [...L.logs, ...Rt.logs.map((t) => ({ ...t, k: t.k.neg() }))];
  if (!all.length) fail('There’s no log in that. If x is in a power, use the tab next to this one.', 'leq');
  const c = Rt.rest.sub(L.rest);
  const nodes = all.map((t) => read(t.arg, 'leq'));
  if (!nodes.some((e) => uses(e))) fail('There’s no x to solve for.', 'leq');
  const b = all[0].b;
  if (!all.every((t) => same(t.b, b))) return fail('UJI needs every log to have the same base.', 'leq');
  const terms = all.map((t, j) => ({ ...t, node: nodes[j], m: show(nodes[j]) }));
  const { steps, add } = stepList();
  const side = (ts: typeof L) => showLogs(ts.logs.map((t) => ({ k: t.k, b: t.b, m: show(read(t.arg, 'leq')) })), ts.rest);
  const label = `${plain(side(L))} = ${plain(side(Rt))}`;
  const [l, r] = [toNode(L, 'leq'), toNode(Rt, 'leq')];

  if (terms.length === 1 && !terms[0].k.isZero()) {
    // One log: get it alone, then undo it.
    const t = terms[0];
    const v = c.div(t.k);
    if (!L.rest.isZero() || Rt.logs.length || !t.k.isOne()) add('Get the log alone', `${logM(b, t.m)} = ${fmtR(v)}`, undefined, 'one');
    const p = polyOf(t.node);
    const pow = b === 'e' ? null : v.isInteger() ? powR(b, Number(v.n)) : exact({ t: 'bin', op: '^', a: num(b), b: num(v) });
    const powM = pow ? fmtR(pow) : `${baseM(b)}^{${fmtR(v).replace(/^\{(-?\d+)\/(\d+)\}$/, '$1"/"$2')}}`;
    add('Write it as a power', `${t.m} = ${baseM(b)}^{${fmtR(v).replace(/^\{(-?\d+)\/(\d+)\}$/, '$1"/"$2')}}${pow && !v.isOne() ? ` = ${powM}` : ''}`, `A log is the power on its base.`, 'exp');
    let xs: { m: Markup; v: number; rough?: true }[];
    if (pow && p) {
      const q = subPoly(p, [pow]);
      if (degree(trimPoly(q)) > 1) add('Solve', `${fmtPoly(trimPoly(q))} = 0`);
      xs = realRoots(q);
    } else {
      const u = undo(t.node, { t: 'bin', op: '^', a: b === 'e' ? { t: 'const', name: 'e' } : num(b), b: num(v) }, 'x', { both: true });
      if (!u.values.length) return none(steps, label, u.why ?? 'Nothing works.', l, r);
      xs = u.values.map((w) => ({ m: show(simplify(w)), v: at(w, 0) }));
    }
    if (!xs.length) return none(steps, label, 'No real x makes that true.', l, r);
    add('Solve for x', xs.map((s) => rootIs(s)).join('  "or"  '), undefined, 'x');
    return solved('leq', steps, label, l, r, xs, [
      askPick({ id: 'exp', teach: 'A log and a power say the same thing two ways: $log_{b}(a) = c$ means $b^c = a$.', prompt: `What does $${logM(b, t.m)} = ${fmtR(v)}$ turn into?`, options: [plain(`${t.m} = ${baseM(b)}^{${v.isInteger() ? v.toString() : `(${v})`}}`), plain(`${t.m} = ${v.isInteger() && !v.isNegative() ? v.toString() : `(${v})`}^{${b === 'e' ? 'e' : b.toString()}}`), plain(`${t.m} = ${v.isInteger() ? v.toString() : `(${v})`} · ${baseM(b)}`)], why: 'The base goes under the power.', after: `${t.m} = ${powM}` }),
    ], GUIDE_LOG(label));
  }

  // Several: squash them into one log, then undo it.
  if (!terms.every((t) => t.k.isInteger())) return fail('UJI needs whole numbers in front of the logs there.', 'leq');
  let top: Poly = [R(1)];
  let bottom: Poly = [R(1)];
  const upM: Markup[] = [];
  const downM: Markup[] = [];
  for (const t of terms) {
    const p = polyOf(t.node) ?? fail(`UJI can only solve this when each log holds something simple, not ${plain(t.m)}.`, 'leq');
    const k = Number(t.k.abs().n);
    if (k > 4) fail('That’s too big a number in front of a log for UJI.', 'leq');
    const piece = t.m.length > 1 && p.length > 1 && (k > 1 || terms.length > 1) ? `(${t.m})` : t.m;
    (t.k.isNegative() ? downM : upM).push(k > 1 ? `${piece}^{${k}}` : piece);
    for (let j = 0; j < k; j++) {
      if (t.k.isNegative()) bottom = mulPoly(bottom, p);
      else top = mulPoly(top, p);
    }
  }
  const join = (ms: Markup[]) => (ms.length ? ms.join('').replace(/^(\([^()]*\))$/, (s) => s.slice(1, -1)) : '1');
  let xs: { m: Markup; v: number; rough?: true }[];
  const pow = c.isZero() ? R(1) : b === 'e' ? null : c.isInteger() ? powR(b, Number(c.n)) : null;
  if (c.isZero() && upM.length && downM.length) {
    add('One log on each side', `${logM(b, join(upM))} = ${logM(b, join(downM))}`, 'Adding logs multiplies, subtracting divides, and a number in front becomes a power.', 'one');
    add('Same log, so the insides are equal', `${join(upM)} = ${join(downM)}`, undefined, 'exp');
    xs = realRoots(subPoly(top, bottom));
  } else {
    const arg = downM.length ? `{${join(upM)}/${join(downM)}}` : join(upM);
    add('Squash the logs into one', `${logM(b, arg)} = ${fmtR(c)}`, 'Adding logs multiplies, subtracting divides, and a number in front becomes a power.', 'one');
    // ln keeps an e in it: e² and the like ride along as a number of their own.
    const e = pow ? null : withE(top, bottom, b, c);
    const side = pow ? fmtR(pow) : e!.m;
    add('Write it as a power', `${arg} = ${pow ? `${baseM(b)}^{${c.toString()}} = ` : ''}${side}`, undefined, 'exp');
    if (downM.length) add('Multiply by the bottom', `${join(upM)} = ${pow?.isOne() ? '' : side}${pow?.isOne() ? join(downM) : downM.length === 1 && !/^\(/.test(downM[0]) && /\+|-/.test(downM[0]) ? `(${downM[0]})` : downM.join('')}`);
    if (e?.zero) add('Get 0 on one side', `${e.zero} = 0`);
    xs = pow ? realRoots(subPoly(top, scalePoly(bottom, pow))) : e!.xs;
  }
  const q = trimPoly(subPoly(top, scalePoly(bottom, pow ?? R(1))));
  if (!pow) void q;
  else if (degree(q) < 1) return fail(q.every((k) => k.isZero()) ? 'Both sides are always equal, wherever the logs exist.' : 'The x’s cancel and leave something false: no solution.', 'leq');
  if (pow && degree(q) > 1) add('Get 0 on one side', `${fmtPoly(q[q.length - 1].isNegative() ? scalePoly(q, R(-1)) : q)} = 0`);
  if (!xs.length) return none(steps, label, 'No real x makes that true.', l, r);
  add('Solve for x', xs.map((s) => rootIs(s)).join('  "or"  '), undefined, 'all');
  const ok = xs.filter((s) => terms.every((t) => at(t.node, s.v) > 1e-12));
  const out = xs.filter((s) => !ok.includes(s));
  if (out.length) add('Check: a log needs a positive number', out.map((s) => `x = ${s.m}: ${terms.filter((t) => !(at(t.node, s.v) > 1e-12)).slice(0, 1).map((t) => logM(b, n(at(t.node, s.v)))).join('')} "can’t be done"`).join('   '), `So ${out.map((s) => plain(s.m)).join(' and ')} ${out.length > 1 ? 'are' : 'is'} thrown out.`, 'x');
  else add('Check: every log gets a positive number', xs.map((s) => `x = ${s.m} "works"`).join(',   '), undefined, 'x');
  if (!ok.length) return none(steps, label, 'Every x that came out puts a 0 or a negative into a log, so none of them count.', l, r);
  const bigger = Math.max(...xs.map((s) => s.v));
  return solved('leq', steps, label, l, r, ok, [
    askPick({ id: 'one', teach: 'Rules for logs with the same base: **adding multiplies**, **subtracting divides**, and a number in front becomes a **power**.', prompt: `What does $${logM(b, 'A')} + ${logM(b, 'B')}$ become?`, options: [plain(logM(b, 'AB')), plain(logM(b, 'A + B')), `${plain(logM(b, 'A'))} · ${plain(logM(b, 'B'))}`], why: 'Logs are powers, and multiplying adds the powers.', after: steps[0].eq }),
    ...(xs.length > 1 ? [askNum({ id: 'all', teach: 'Undo the log, then solve what’s left.', prompt: 'What’s the biggest x that comes out (before checking)?', answer: bigger, why: `They’re ${xs.map((s) => plain(s.m)).join(' and ')}.`, after: xs.map((s) => rootIs(s)).join('  "or"  ') })] : []),
    ...(out.length ? [askPick({ id: 'chk', teach: 'Now the important part: a log can only hold a **positive** number. Try each x in the original.', prompt: `Does x = ${plain(out[0].m)} work?`, options: ['No: it puts something that isn’t positive in a log', 'Yes, it works fine'], why: 'It came from the algebra, but it doesn’t fit the original equation. That’s an “extraneous” solution.', after: ok.map((s) => `x = ${s.m}`).join('  "or"  ') })] : []),
  ], GUIDE_LOG(label));
}
/** Solves top = bᶜ · bottom for x when bᶜ isn't a plain number (e², 2^(1/2)): one or two answers with it left inside. */
function withE(top: Poly, bottom: Poly, b: Base, c: Rational): { m: Markup; zero: Markup | null; xs: { m: Markup; v: number; rough?: true }[] } {
  const E: Node = { t: 'bin', op: '^', a: b === 'e' ? { t: 'const', name: 'e' } : num(b), b: num(c) };
  const B = (op: '+' | '-' | '*' | '/', p: Node, q: Node): Node => ({ t: 'bin', op, a: p, b: q });
  const m = show(simplify(E));
  const d = Math.max(degree(trimPoly(top)), degree(trimPoly(bottom)));
  if (d > 2) return fail('That comes out with a power of e and x³ or more in it, which UJI can’t solve exactly. The graph shows where the sides meet.', 'leq');
  // Every coefficient is p + q·E, with p and q ordinary fractions.
  type PQ = [Rational, Rational];
  const k: PQ[] = Array.from({ length: 3 }, (_, j) => [top[j] ?? R(0), (bottom[j] ?? R(0)).neg()]);
  const ev = at(E, 0);
  const val = ([p, q]: PQ) => p.toNumber() + q.toNumber() * ev;
  const whole = (e: PQ) => e.every((v) => v.isInteger());
  // Never "2e + 9": without its spaces that's 2 × 10⁹.
  const say = ([p, q]: PQ): Markup => ((q.isNegative() && p.sign() > 0) || (m === 'e' && !p.isZero() && !q.abs().isOne()) ? `${fmtR(p)} ${q.isNegative() ? '-' : '+'} ${q.abs().isOne() ? '' : fmtR(q.abs())}${m}` : fmtTerms([{ coef: q, v: m }, { coef: p }]));
  const times = (e: PQ, by: Rational): PQ => [e[0].mul(by), e[1].mul(by)];
  const [C, L, Q] = k;
  const flat = (e: PQ) => e.every((v) => v.isZero());
  if (flat(Q)) {
    if (Math.abs(val(L)) < 1e-12) return { m, zero: null, xs: [] };
    const sign = (L[1].isZero() ? L[0] : L[1]).isNegative() ? 1 : -1;
    const [up, down] = [times(C, R(sign)), times(L, R(-sign))];
    if (down[1].isZero()) return { m, zero: null, xs: [{ m: overOne(times(up, down[0].recip()), say), v: val(up) / val(down) }] };
    return { m, zero: null, xs: [{ m: `{${say(up)}/${say(down)}}`, v: val(up) / val(down) }] };
  }
  const zero = [[Q, 'x^2'], [L, 'x'], [C, '']].filter(([e]) => !flat(e as PQ)).map(([e, x]) => { const [p, q] = e as PQ; return x && !q.isZero() ? `(${say([p, q])})${x}` : x ? `${p.isOne() ? '' : p.neg().isOne() ? '-' : fmtR(p)}${x}` : say([p, q]); }).join(' + ').replace(/\+ -/g, '- ');
  const [a, bb, c0] = [val(Q), val(L), val(C)];
  const dv = bb * bb - 4 * a * c0;
  if (dv < -1e-9) return { m, zero, xs: [] };
  if (Q[1].isZero() && L[1].isZero() && whole(Q) && whole(L) && whole(C)) {
    // The quadratic formula, with whole squares taken out from under the root.
    const under: PQ = [L[0].mul(L[0]).sub(R(4).mul(Q[0]).mul(C[0])), R(-4).mul(Q[0]).mul(C[1])];
    let r = 1n;
    for (let s = 2n; s <= 60n; s++) while (under.every((v) => (v.n / (r * r)) % (s * s) === 0n)) r *= s;
    const twoA = Q[0].mul(R(2));
    const g = [L[0], R(Number(r)), twoA].map((v) => (v.n < 0n ? -v.n : v.n)).reduce((x, y) => { while (y) [x, y] = [y, x % y]; return x; });
    const small = R(Number(g)).recip();
    const [l1, r1, d1] = [L[0].mul(small).neg(), R(Number(r)).mul(small), twoA.mul(small)];
    // √(2e⁴) is √2·e².
    const half = b === 'e' && under[0].isZero() && c.isInteger() && c.n % 2n === 0n ? c.div(R(2)) : null;
    const left = times(under, Rational.of(1n, r * r));
    const eOut = half ? `${half.isOne() ? 'e' : `e^{${half.n}}`}` : '';
    const root = half ? `${r1.isOne() ? '' : fmtR(r1)}${eOut}${left[1].isOne() ? '' : `√{${fmtR(left[1])}}`}` : `${r1.isOne() ? '' : fmtR(r1)}√{${say(left)}}`;
    const back = d1.isNegative();
    const one = (s: 1 | -1) => {
      const lead = back ? l1.neg() : l1;
      const top2 = lead.isZero() ? `${s < 0 ? '-' : ''}${root}` : `${fmtR(lead)} ${s < 0 ? '-' : '+'} ${root}`;
      const den = d1.abs();
      return { m: den.isOne() ? top2 : `{${top2}/${fmtR(den)}}`, v: (-bb + (back ? -s : s) * Math.sqrt(dv)) / (2 * a) };
    };
    return { m, zero, xs: [one(-1), one(1)] };
  }
  const node = (e: PQ) => simplify(B('+', num(e[0]), B('*', num(e[1]), E)));
  const root: Node = { t: 'fn', name: 'sqrt', a: simplify(B('-', B('*', node(L), node(L)), B('*', num(R(4)), B('*', node(Q), node(C))))) };
  const one = (op: '+' | '-') => { const e = B('/', B(op, { t: 'neg', a: node(L) }, root), B('*', num(R(2)), node(Q))); return { m: show(simplify(e)), v: at(e, 0) }; };
  return { m, zero, xs: [one('-'), one('+')].sort((p, q) => p.v - q.v) };
}
const overOne = (e: [Rational, Rational], say: (e: [Rational, Rational]) => Markup): Markup => {
  // (e² + 7)/2 reads better than e²/2 + 7/2.
  const [p, q] = e;
  const d = p.isZero() ? q.d : q.isZero() ? p.d : (p.d * q.d) / ((x, y) => { while (y) [x, y] = [y, x % y]; return x; })(p.d, q.d);
  const by = Rational.of(d);
  return d === 1n ? say(e) : `{${say([p.mul(by), q.mul(by)])}/${d}}`;
};
const toNode = (side: { logs: LogTerm[]; rest: Rational }, field: string): Node => {
  let out: Node | null = null;
  for (const t of side.logs) {
    const f: Node = { t: 'bin', op: '/', a: { t: 'fn', name: 'ln', a: read(t.arg, field) }, b: { t: 'fn', name: 'ln', a: t.b === 'e' ? { t: 'const', name: 'e' } : num(t.b) } };
    const k: Node = t.k.isOne() ? f : { t: 'bin', op: '*', a: num(t.k), b: f };
    out = out ? { t: 'bin', op: '+', a: out, b: k } : k;
  }
  return !out ? num(side.rest) : side.rest.isZero() ? out : { t: 'bin', op: '+', a: out, b: num(side.rest) };
};
const GUIDE_LOG = (label: string): KitOk['guide'] => ({ goal: `Find x in ${label}.`, idea: 'x is stuck inside a log. Squash everything into **one log**, then undo it by writing it as a power.', plan: ['Combine the logs into one.', 'Write it as a power: log_b(a) = c means bᶜ = a.', 'Solve for x.', 'Check each answer in the original.'], vocab: [{ term: 'extraneous', meaning: 'comes out of the algebra but doesn’t work in the original' }], watch: ['log(A + B) is not log A + log B.', 'Throw out any x that puts 0 or a negative into a log.'], check: 'Put x back in. Every log must hold a positive number, and both sides must match.' });

// ─── Expanding and condensing ──────────────────────────────────────────

/** Factors with powers: 8x³y/√z → {8:1, x:3, y:1, z:−1/2}. Anything with a + in it stays whole. */
type Factors = { m: Markup; num?: Rational; e: Rational }[];
function factorsOf(e: Node, k: Rational, out: Factors, field: string): Factors {
  const put1 = (m: Markup, p: Rational, v?: Rational) => {
    const was = out.find((f) => f.m === m);
    if (was) was.e = was.e.add(p);
    else out.push({ m, e: p, num: v });
  };
  if (e.t === 'num') put1(e.raw, k, frac(e.raw));
  else if (e.t === 'var' || e.t === 'const') put1(e.name, k);
  else if (e.t === 'fn' && (e.name === 'sqrt' || e.name === 'cbrt')) factorsOf(e.a, k.div(R(e.name === 'sqrt' ? 2 : 3)), out, field);
  else if (e.t === 'bin' && e.op === '*') factorsOf(e.b, k, factorsOf(e.a, k, out, field), field);
  else if (e.t === 'bin' && e.op === '/') factorsOf(e.b, k.neg(), factorsOf(e.a, k, out, field), field);
  else if (e.t === 'bin' && e.op === '^') {
    const p = exact(e.b) ?? fail('Powers should be plain numbers there.', field);
    factorsOf(e.a, k.mul(p), out, field);
  } else if (e.t === 'bin') put1(`(${show(e)})`, k);
  else fail('A log can’t hold a negative number.', field);
  return out;
}
function readMany(src: string, field: string): Node {
  try {
    const letters = new Set((src.replace(/sqrt|cbrt/gi, '').match(/[a-z]/gi) ?? []));
    return parseExpr(nice(src), letters).node;
  } catch (e) {
    if (e instanceof FormulaSyntaxError) return fail(e.message, field);
    throw e;
  }
}
const DIR: Extract<KitField, { kind: 'choice' }> = { kind: 'choice', key: 'c_dir', label: '', options: [{ id: 'expand', label: 'Expand' }, { id: 'condense', label: 'Condense' }] };
const inner = (m: Markup) => m.replace(/^\((.*)\)$/, '$1');

function rewrite(i: Inputs): KitOk {
  const src = text(i, 'ex', 'Type a log, like log_2(8x³/y).');
  const way = choiceOf(DIR, i);
  const { logs, rest } = readLogs(src, 'ex');
  if (!logs.length) fail('There’s no log in that.', 'ex');
  const b = logs[0].b;
  if (!logs.every((t) => same(t.b, b))) return fail('Every log needs the same base.', 'ex');
  const { steps, add } = stepList();
  const nodes = logs.map((t) => readMany(t.arg, 'ex'));
  const start = showLogs(logs.map((t, j) => ({ k: t.k, b: t.b, m: show(nodes[j]) })), rest);
  const label = `${way === 'expand' ? 'Expand' : 'Condense'} ${plain(start)}`;
  const factors: Factors = [];
  logs.forEach((t, j) => factorsOf(nodes[j], t.k, factors, 'ex'));
  const live = factors.filter((f) => !f.e.isZero() && !f.num?.isOne());
  const known = (f: Factors[number]) => (b !== 'e' && f.num ? logExact(b, f.num) : b === 'e' && f.m === 'e' ? R(1) : null);
  const guide: KitOk['guide'] = {
    goal: `${label}.`,
    idea: 'Logs are powers, so they follow the power rules backwards. **Multiplying** inside becomes adding outside, **dividing** becomes subtracting, and a **power** comes down in front.',
    plan: way === 'expand' ? ['Split multiplying into +, dividing into −.', 'Bring each power down in front.', 'Work out any log that’s just a number.'] : ['Move the number in front of each log up as a power.', 'Plus: multiply. Minus: divide.', 'Write it all in one log.'],
    watch: ['log(A + B) doesn’t split: only multiplying and dividing do.'],
    check: 'Pick easy numbers for the letters and work out both versions on a calculator.',
  };
  if (way === 'expand') {
    let c = rest;
    const terms: { k: Rational; b: Base; m: Markup }[] = [];
    add('Multiplying adds, dividing subtracts', showLogs(live.map((f) => ({ k: f.e.isNegative() ? R(-1) : R(1), b, m: f.e.abs().isOne() ? inner(f.m) : `${f.m}^{${powM(f.e.abs())}}` })), rest), undefined, 'split');
    if (live.some((f) => !f.e.abs().isOne())) add('Bring the powers down in front', showLogs(live.map((f) => ({ k: f.e, b, m: inner(f.m) })), rest), 'A square root is the power ½.', 'power');
    for (const f of live) {
      const k = known(f);
      if (k) {
        c = c.add(k.mul(f.e));
        add(`Work out ${plain(logM(b, f.m))}`, `${logM(b, f.m)} = ${fmtR(k)}${f.e.isOne() ? '' : `,   "so" ${fmtR(f.e)} · ${fmtR(k)} = ${fmtR(k.mul(f.e))}`}`, undefined, 'num');
      } else terms.push({ k: f.e, b, m: inner(f.m) });
    }
    const answer = terms.length ? (c.isZero() ? showLogs(terms) : c.isNegative() || terms[0].k.isNegative() ? showLogs(terms, c) : `${fmtR(c)} ${showLogs(terms).startsWith('-') ? '' : '+ '}${showLogs(terms)}`) : fmtR(c);
    add('All together', answer);
    const pw = live.find((f) => !f.e.abs().isOne() && !known(f));
    return {
      ok: true, answer, answerPlain: plain(answer), answerSize: 'lg', steps, label, guide, figure: <Rules />, caption: 'Click a card to turn it over.',
      asks: [
        askPick({ id: 'split', teach: 'A log of things multiplied splits into logs **added** together. Dividing splits with a **minus**.', prompt: `Which is the same as $${logM(b, 'A / B')}$?`, options: [plain(`${logM(b, 'A')} - ${logM(b, 'B')}`), plain(`{${logM(b, 'A')}/${logM(b, 'B')}}`), plain(`${logM(b, 'A')} + ${logM(b, 'B')}`)], why: 'Dividing subtracts the powers, and logs are powers.', after: steps[0].eq }),
        ...(pw ? [askNum({ id: 'power', teach: 'A power inside the log comes down in **front** as a multiplier. A square root counts as the power ½.', prompt: `What number ends up in front of $${logM(b, inner(pw.m))}$ (with its sign)?`, answer: pw.e.toNumber(), why: `${plain(inner(pw.m))} has the power ${plain(fmtR(pw.e.abs()))}${pw.e.isNegative() ? ', on the bottom, so it’s subtracted' : ''}.`, after: answer })] : []),
      ],
    };
  }
  // Condense.
  const up = live.filter((f) => !f.e.isNegative());
  const down = live.filter((f) => f.e.isNegative());
  if (logs.some((t) => !t.k.abs().isOne())) add('Move the numbers in front up as powers', showLogs(logs.map((t, j) => { const m = show(nodes[j]); const k = t.k.abs(); return { k: t.k.isNegative() ? R(-1) : R(1), b, m: k.isOne() ? m : `${/^[a-z\d]$/i.test(m) ? m : `(${m})`}^{${powM(k)}}` }; }), rest), undefined, 'power');
  let extra: Rational | null = null;
  if (!rest.isZero()) {
    extra = b !== 'e' && rest.isInteger() ? powR(b, Number(rest.n)) : null;
    add(`Write ${plain(fmtR(rest))} as a log too`, `${fmtR(rest)} = ${logM(b, extra ? fmtR(extra) : `${baseM(b)}^{${powM(rest)}}`)}`);
  }
  // Numbers multiply together: log 4 + log 25 = log 100.
  let c = extra ?? R(1);
  const letters: Factors = [];
  for (const f of live) {
    const v = f.num && f.e.isInteger() ? powR(f.num, Number(f.e.n)) : null;
    if (v) c = c.mul(v);
    else letters.push(f);
  }
  if (!rest.isZero() && !extra) letters.push({ m: baseM(b), e: rest });
  const piece = (f: Factors[number]) => { const k = f.e.abs(); return k.isOne() ? f.m : k.equals(Rational.of(1, 2)) ? `√{${inner(f.m)}}` : `${f.m}^{${powM(k)}}`; };
  const T = letters.filter((f) => !f.e.isNegative()).map(piece).join('');
  const B = letters.filter((f) => f.e.isNegative()).map(piece).join('');
  const topM = `${c.n === 1n && T ? '' : c.n}${T}` || '1';
  const botM = `${c.d === 1n ? '' : c.d}${B}`;
  const arg = botM ? `{${inner(topM)}/${inner(botM)}}` : inner(topM);
  add('Plus multiplies, minus divides', logM(b, arg), undefined, 'join');
  const total = !T && !B ? (b === 'e' ? (c.isOne() ? R(0) : null) : logExact(b, c)) : null;
  if (total) add('That’s a neat power', `${logM(b, arg)} = ${fmtR(total)}`);
  const answer = total ? fmtR(total) : logM(b, arg);
  const first = logs.find((t) => !t.k.abs().isOne());
  return {
    ok: true, answer, answerPlain: plain(answer), answerSize: 'lg', steps, label, guide, figure: <Rules />, caption: 'Click a card to turn it over.',
    asks: [
      ...(first ? [askPick({ id: 'power', teach: 'First, a number in front of a log moves **up** and becomes a power on the inside.', prompt: `What does $${fmtR(first.k.abs())} ${logM(b, show(nodes[logs.indexOf(first)]))}$ become?`, options: [plain(logM(b, `${wrapPow(show(nodes[logs.indexOf(first)]))}^{${powM(first.k.abs())}}`)), plain(logM(b, `${fmtR(first.k.abs())} · ${show(nodes[logs.indexOf(first)])}`)), plain(logM(b, `${fmtR(first.k.abs())} + ${show(nodes[logs.indexOf(first)])}`))], why: 'It’s the power rule, read right to left.', after: steps[0].eq })] : []),
      askPick({ id: 'join', teach: 'Now join them: **plus** means multiply, **minus** means divide.', prompt: down.length ? 'Where do the logs being subtracted end up?' : 'What happens to the insides of logs that are added?', options: down.length ? ['On the bottom of the fraction', 'On the top', 'Outside the log'] : ['They multiply', 'They add', 'They divide'], why: up.length ? 'Adding logs multiplies; subtracting divides.' : 'Everything is subtracted, so it all goes on the bottom.', after: answer }),
    ],
  };
}
const wrapPow = (m: Markup) => (/^[a-z\d]$/i.test(m) ? m : `(${m})`);
const powM = (r: Rational) => (r.isInteger() ? r.toString() : `${r.n}"/"${r.d}`);

function Rules() {
  const cards: [Markup, Markup, string][] = [
    ['log(AB)', 'log A + log B', 'Multiplying adds'],
    ['log({A/B})', 'log A - log B', 'Dividing subtracts'],
    ['log(A^{n})', 'n log A', 'Powers come down'],
  ];
  return (
    <div className="kit-flips">
      {cards.map(([a, b, c]) => <Flip key={c} width={126} height={74} label={c} front={<Face m={a} cap="turn me over" />} back={<Face m={b} cap={c} />} />)}
    </div>
  );
}

// ─── The kit ───────────────────────────────────────────────────────────

const readsEq = (v: string) => { const [a, b] = v.split('='); return b === undefined ? null : `${show(read(nice(a), 'eq'))} = ${show(read(nice(b), 'eq'))}`; };
const readsLog = (v: string) => v.split('=').map((s) => { const { logs, rest } = readLogs(s, ''); return showLogs(logs.map((t) => ({ k: t.k, b: t.b, m: show(readMany(t.arg, '')) })), rest); }).join(' = ');
const sg = (k: number) => (k === 0 ? '' : ` ${k < 0 ? '−' : '+'} ${Math.abs(k)}`);
const kit: KitDef = {
  modes: [
    { id: 'eval', label: 'Work out', title: 'What is log₂(8)?', fields: [{ kind: 'num', key: 'b', label: 'Base', placeholder: '10', optional: true }, { kind: 'num', key: 'v', label: 'Log of', placeholder: '8' }], solve: evaluate, examples: [{ b: '2', v: '8' }, { b: '9', v: '27' }, { b: '5', v: '40' }, { b: '10', v: '0.001' }, { b: 'e', v: '20' }], make: (r) => { const b = pick(r, [2, 3, 4, 5, 10]); const k = int(r, -3, 4) || 2; return pick(r, [{ b: String(b), v: k < 0 ? `1/${b ** -k}` : String(b ** k) }, { b: String(b), v: String(b ** Math.abs(k)) }, { b: String(b), v: String(int(r, 2, 90)) }]); } },
    { id: 'power', label: 'x in a power', title: 'Solve 3 · 2^x = 48', fields: [{ kind: 'expr', key: 'eq', label: 'Equation', wants: 'equation', placeholder: '3·2^x + 5 = 53', reads: readsEq }], solve: inPower, examples: [{ eq: '3·2^x + 5 = 53' }, { eq: '5^x = 40' }, { eq: '4^(x+1) = 8^(x−1)' }, { eq: '2e^(0.5x) = 30' }, { eq: '3^x = 5^(x−1)' }, { eq: 'e^(2x) − 5e^x + 6 = 0' }], make: (r) => pick(r, [() => { const b = int(r, 2, 5); const k = int(r, 2, 6); const m = int(r, 1, 6); return { eq: `${k}·${b}^x${sg(m)} = ${k * b ** int(r, 2, 4) + m}` }; }, () => ({ eq: `${int(r, 2, 9)}^x = ${int(r, 11, 90)}` }), () => ({ eq: `${int(r, 2, 6)}e^(${pick(r, ['0.5', '2', '0.1', '3'])}x) = ${int(r, 10, 90)}` }), () => ({ eq: `4^(x${sg(nz(r, -4, 4))}) = 8^(x${sg(nz(r, -4, 4))})` })])() },
    { id: 'inlog', label: 'x in a log', title: 'Solve log₂(x) + log₂(x − 2) = 3', fields: [{ kind: 'expr', key: 'leq', label: 'Equation', wants: 'equation', placeholder: 'log_2(x) + log_2(x − 2) = 3', hint: 'log_2 is base 2, log is base 10, ln is base e.', reads: readsLog }], solve: inLog, examples: [{ leq: 'log_2(x) + log_2(x − 2) = 3' }, { leq: '2ln(3x − 1) + 1 = 5' }, { leq: 'log(x + 3) = log(2x − 5)' }, { leq: 'log_3(x + 6) − log_3(x − 2) = 2' }], make: (r) => pick(r, [() => { const b = int(r, 2, 3); const k = int(r, 1, 3); const [p, q] = [int(r, 1, 3), 0]; const want = b ** k; return { leq: `log_${b}(x) + log_${b}(x − ${Math.max(1, want - 1) + p * q}) = ${k}` }; }, () => { const a = int(r, 1, 9); return { leq: `log(x + ${a}) = log(${int(r, 2, 4)}x − ${int(r, 1, 9)})` }; }, () => ({ leq: `${int(r, 2, 4)}ln(x${sg(nz(r, -6, 6))}) = ${int(r, 2, 9)}` }), () => ({ leq: `log_${int(r, 2, 5)}(${int(r, 2, 6)}x${sg(nz(r, -9, 9))}) = ${int(r, 1, 3)}` })])() },
    { id: 'rules', label: 'Rules', title: 'The log rules, both ways', fields: [DIR, { kind: 'expr', key: 'ex', label: 'Expression', placeholder: 'log_2(8x³/y)', hint: 'log_2 is base 2, log is base 10, ln is base e.', reads: readsLog }], solve: rewrite, examples: [{ c_dir: 'expand', ex: 'log_2(8x³/y)' }, { c_dir: 'expand', ex: 'ln(x²√y/z³)' }, { c_dir: 'condense', ex: '2log(x) + 3log(y) − log(z)' }, { c_dir: 'condense', ex: 'log(4) + log(25)' }, { c_dir: 'condense', ex: '(1/2)ln(x) − 4ln(y)' }], make: (r, cur) => (cur.c_dir === 'condense' ? { c_dir: 'condense', ex: `${int(r, 2, 5)}log(x) ${pick(r, ['+', '−'])} ${int(r, 2, 4)}log(y) ${pick(r, ['+', '−'])} log(${pick(r, ['z', '5', '3'])})` } : { c_dir: 'expand', ex: `log_${int(r, 2, 3)}(${pick(r, ['9', '8', '5', '27', '4'])}x^${int(r, 2, 6)}${pick(r, ['/', '*'])}${pick(r, ['y', 'y^2', 'sqrt(y)'])})` }) },
  ],
  khan: [khan('unit', 'Logarithms', 'https://www.khanacademy.org/math/algebra2/x2ec2f6f830c9fb89:logs')],
};
export default kit;
