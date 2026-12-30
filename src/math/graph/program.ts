import { formatNumber } from '../expression';
import { FIGURES, calledFunctions, findFunctionNames, freeVars, GraphSyntaxError, parseExpr, parseStatement, stripRestrictions, type Node, type Rel, type Statement } from './parse';
import { CONSTANTS, compile, compileList, GraphError, inverseValue, limitValue, listLen, newScope, pointParts, rootCtx, type Env, type Fn, type Scope } from './compile';
import { fitLeastSquares, rSquared } from './regression';
import { matchModel, type RegModelId } from './regModels';
import { UJI_LINES, isUjiEgg, ujiSquish } from './ujiEgg';

/**
 * The whole expression list at once: which lines define things (sliders,
 * functions, lists, points), in what order to work them out, and what every
 * other line draws. One pass per change; plotting happens elsewhere.
 */

export interface TableSpec {
  cols: { name: string; cells: string[] }[];
}

export interface LineSpec {
  id: string;
  text: string;
  kind?: 'expr' | 'note' | 'table' | 'folder';
  table?: TableSpec;
  /** Parameter range for parametric and polar curves. */
  domain?: { min?: string; max?: string };
  /** A UJI line someone pressed Enter on: it draws the letters (ujiEgg.ts). */
  egg?: boolean;
}

export type Side = 'above' | 'below';

export type Plot =
  /** y = f(x); with `fill`, y is above or below it. */
  | { type: 'fx'; f: (x: number) => number; fill?: { side: Side; strict: boolean }; node?: Node }
  /** x = f(y); with `fill`, x is right of ('above') or left of it. */
  | { type: 'fy'; f: (y: number) => number; fill?: { side: Side; strict: boolean } }
  /** g(x, y) = 0, or with `fill` the region where g > 0 (≥ 0 unless strict). */
  | { type: 'implicit'; g: (x: number, y: number) => number; fill?: { strict: boolean } }
  | { type: 'polar'; r: (θ: number) => number; range: [number, number] }
  | { type: 'param'; x: (t: number) => number; y: (t: number) => number; range: [number, number] }
  /** A point; `drag` names the sliders its coordinates come from. */
  | { type: 'point'; x: number; y: number; drag?: { x?: string; y?: string }; name?: string }
  /** Straight lines from point to point: a segment, a polygon (closed), or an arrow. */
  | { type: 'path'; pts: [number, number][]; closed?: boolean; arrow?: boolean }
  /** A definite integral's region: between f and the x-axis, from `from` to `to`. */
  | { type: 'area'; f: (x: number) => number; from: number; to: number; value: number; v: string };

export interface LineResult {
  status: 'empty' | 'note' | 'ok' | 'error';
  error?: string;
  /** Letters that aren't defined yet: the list offers sliders for them. */
  missing?: string[];
  /** Letters it uses that come from a linked window (opts.linked). */
  linked?: string[];
  plots: Plot[];
  /** Shown at the end of the line: "= 5". */
  value?: string;
  slider?: { name: string; value: number };
  defines?: string;
  regression?: {
    params: { name: string; value: number }[];
    r2: number;
    /** Signed correlation, for a straight-line model. */
    r?: number;
    /** Which Fit-menu model the line is, when it's one. */
    model?: RegModelId;
    /** The list the model is drawn against (its "x" column), and the residual list's name. */
    xName?: string;
    residualName?: string;
    /** Per data point: x (when there is one list), observed, predicted, and observed − predicted. */
    xs?: number[];
    observed: number[];
    predicted: number[];
    residuals: number[];
  };
  /** A table's computed (formula-header) columns, by column index. */
  computed?: Record<number, number[]>;
  /** Per-cell problems in a table, as "col:row". */
  cellErrors?: Record<string, string>;
}

const RESERVED = new Set(['x', 'y', 'r', 'θ', 'π', 'τ', 'e']);
/** A line that's just "desmos" (or "Desmos", or "DESMOS") gets a reply, not "d, s, m and o aren't defined yet." */
const DESMOS = /^(desmos|Desmos|DESMOS)$/;
const PLOT_VARS = ['x', 'y', 'r', 'θ', 't'] as const;
const TWO_PI = 2 * Math.PI;

class MissingError extends Error {
  constructor(public names: string[]) {
    super(names.length === 1 ? `${names[0]} isn't defined yet.` : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]} aren't defined yet.`);
  }
}

const message = (e: unknown) => (e instanceof GraphSyntaxError || e instanceof GraphError || e instanceof MissingError ? e.message : "Something went wrong reading that.");

/** A value for the end of a line: 5, (1, 2) or [1, 2, 3]. */
export function valueText(n: Node): string {
  if (n.t === 'num') return n.v === Infinity ? '∞' : n.v === -Infinity ? '−∞' : formatNumber(n.v);
  if (n.t === 'tuple') return `(${n.items.map(valueText).join(', ')})`;
  if (n.t === 'list') {
    const shown = n.items.slice(0, 12).map(valueText);
    return `[${shown.join(', ')}${n.items.length > 12 ? ', …' : ''}]`;
  }
  return '';
}

const num = (v: number): Node => ({ t: 'num', v });

/** Replaces every free use of a variable. */
export function substitute(n: Node, name: string, by: Node): Node {
  const s = (m: Node) => substitute(m, name, by);
  switch (n.t) {
    case 'var':
      return n.name === name ? by : n;
    case 'num':
      return n;
    case 'neg':
    case 'fact':
      return { ...n, a: s(n.a) };
    case 'deriv':
      return n.v === name ? n : { ...n, a: s(n.a) };
    case 'member':
      return { ...n, a: s(n.a) };
    case 'bin':
      return { ...n, a: s(n.a), b: s(n.b) };
    case 'call':
      return { ...n, args: n.args.map(s) };
    case 'list':
    case 'tuple':
      return { ...n, items: n.items.map(s) };
    case 'range':
      return { ...n, start: s(n.start), next: n.next && s(n.next), end: s(n.end) };
    case 'piece':
      return { ...n, cases: n.cases.map((c) => ({ cond: s(c.cond), val: s(c.val) })), other: n.other && s(n.other) };
    case 'cmp':
      return { ...n, args: n.args.map(s) };
    case 'bigop':
    case 'int':
      return n.v === name ? { ...n, from: s(n.from), to: s(n.to) } : { ...n, from: s(n.from), to: s(n.to), body: s(n.body) };
    case 'lim':
      return n.v === name ? { ...n, to: s(n.to) } : { ...n, to: s(n.to), body: s(n.body) };
    case 'index':
      return { ...n, a: s(n.a), i: s(n.i) };
  }
}

const flip = (r: Rel): Rel => (r === '<' ? '>' : r === '>' ? '<' : r === '<=' ? '>=' : r === '>=' ? '<=' : r);

/** UJI, drawn: the letters' line segments, squashed a little top to bottom. Worked out once. */
let ujiDrawn: Plot[] | null = null;
const ujiPlots = (): Plot[] =>
  (ujiDrawn ??= runProgram(UJI_LINES.map((text, i) => ({ id: `uji${i}`, text })))
    .flatMap((r) => r.plots)
    .map((p): Plot => (p.type === 'fx' ? { type: 'fx', f: (x: number) => ujiSquish(p.f(x)) } : p)));

/**
 * `linked`: values linked windows share, by graph name (v_0). They work like
 * constants, but anything the student defines with the same name wins.
 */
export function runProgram(lines: LineSpec[], opts: { deg?: boolean; linked?: Record<string, number> } = {}): LineResult[] {
  const results: LineResult[] = lines.map(() => ({ status: 'empty', plots: [] }));
  const kindOf = (l: LineSpec) => l.kind ?? 'expr';
  const fnNames = findFunctionNames(lines.map((l) => (kindOf(l) === 'expr' ? l.text : '')));
  const fail = (i: number, e: unknown) => {
    const r = results[i];
    if (r.status === 'error') return;
    r.status = 'error';
    r.error = message(e);
    if (e instanceof MissingError) r.missing = e.names;
    else if (e instanceof GraphError && e.missing && !fnNames.has(e.missing)) r.missing = [e.missing];
    r.plots = [];
  };

  // ─── Parse ───
  const parsed: (Statement | null)[] = lines.map((l, i) => {
    const kind = kindOf(l);
    if (kind === 'note' || kind === 'folder') {
      results[i].status = 'note';
      return null;
    }
    if (kind === 'table' || !l.text.trim()) return null;
    // Easter egg: asking the grapher for its better-known cousin.
    if (DESMOS.test(l.text.replace(/\s+/g, ''))) {
      fail(i, new GraphError('nuh uh'));
      return null;
    }
    // Easter egg: UJI sits quietly until Enter, then draws the letters.
    if (isUjiEgg(l.text)) {
      if (l.egg) results[i] = { status: 'ok', plots: ujiPlots() };
      return null;
    }
    try {
      return parseStatement(l.text, fnNames);
    } catch (e) {
      fail(i, e);
      return null;
    }
  });

  // ─── Find definitions ───
  type Def =
    | { line: number; kind: 'const'; node: Node; slider: boolean }
    | { line: number; kind: 'fn'; params: string[]; body: Node }
    | { line: number; kind: 'col'; col: number }
    | { line: number; kind: 'reg' };
  const defLines = new Map<string, number[]>();
  const defs = new Map<string, Def>();
  const addDef = (name: string, d: Def) => {
    defLines.set(name, [...(defLines.get(name) ?? []), d.line]);
    defs.set(name, d);
  };
  const isLiteral = (n: Node) => n.t === 'num' || (n.t === 'neg' && n.a.t === 'num');
  const plainName = /^[A-Za-zα-ω](?:_\{?[A-Za-z0-9]+\}?)?$/;

  parsed.forEach((st, i) => {
    if (!st || st.rels.length !== 1 || st.rels[0] !== '=') return;
    const [L, R] = st.parts;
    if (L.t === 'var' && !RESERVED.has(L.name)) addDef(L.name, { line: i, kind: 'const', node: R, slider: isLiteral(R) });
    else if (L.t === 'call' && fnNames.has(L.name) && !L.prime && L.args.every((a) => a.t === 'var')) {
      const params = L.args.map((a) => (a as { name: string }).name);
      if (new Set(params).size !== params.length) fail(i, new GraphError(`${L.name} uses the same input name twice.`));
      else addDef(L.name, { line: i, kind: 'fn', params, body: R });
    }
  });
  lines.forEach((l, i) => {
    if (kindOf(l) !== 'table' || !l.table) return;
    l.table.cols.forEach((c, k) => {
      const h = c.name.replace(/\s+/g, '').replace(/[{}]/g, '');
      if (plainName.test(h) && !RESERVED.has(h)) addDef(h, { line: i, kind: 'col', col: k });
    });
  });
  // Regression parameters: the letters on a ~ line that nothing else defines.
  const regParams = new Map<number, string[]>();
  parsed.forEach((st, i) => {
    if (!st || st.rels[0] !== '~') return;
    const names = new Set<string>();
    for (const p of st.parts) for (const v of freeVars(p)) names.add(v);
    const params = [...names].filter((v) => !defs.has(v) && !(v in CONSTANTS) && !RESERVED.has(v) && v !== 't').sort();
    regParams.set(i, params);
    for (const p of params) addDef(p, { line: i, kind: 'reg' });
  });
  // Each regression's residuals as a list, e_1, e_2…, to plot against its x column, like (x_1, e_1).
  const regResid = new Map<number, string>();
  let nextResid = 1;
  for (const i of regParams.keys()) {
    while (defs.has(`e_${nextResid}`)) nextResid++;
    const name = `e_${nextResid++}`;
    regResid.set(i, name);
    addDef(name, { line: i, kind: 'reg' });
  }
  for (const [name, at] of defLines) {
    if (at.length < 2 || new Set(at).size === 1) continue;
    defs.delete(name);
    for (const i of at) fail(i, new GraphError(`${name} is defined more than once.`));
  }

  // ─── Order them ───
  /** Names a tree uses: variables, plus the functions it calls (and what those use). */
  const deepNames = (n: Node, out = new Set<string>(), seen = new Set<string>()): Set<string> => {
    for (const v of freeVars(n)) out.add(v);
    for (const f of calledFunctions(n)) {
      out.add(f);
      const d = defs.get(f);
      if (d?.kind === 'fn' && !seen.has(f)) {
        seen.add(f);
        const inner = deepNames(d.body, new Set(), seen);
        for (const v of inner) if (!d.params.includes(v)) out.add(v);
      }
    }
    return out;
  };
  const depsOf = (name: string, d: Def): string[] => {
    let names = new Set<string>();
    if (d.kind === 'const') names = deepNames(d.node);
    else if (d.kind === 'fn') {
      for (const v of deepNames(d.body)) if (!d.params.includes(v)) names.add(v);
    } else if (d.kind === 'col') {
      for (const c of lines[d.line].table!.cols[d.col].cells) {
        try {
          if (c.trim()) for (const v of deepNames(parseExpr(c, fnNames))) names.add(v);
        } catch {
          // reported when the cell is evaluated
        }
      }
    } else {
      const st = parsed[d.line]!;
      const own = regParams.get(d.line) ?? [];
      for (const p of st.parts) for (const v of deepNames(p)) if (!own.includes(v)) names.add(v);
    }
    names.delete(name);
    return [...names].filter((v) => defs.has(v));
  };
  const order: string[] = [];
  const state = new Map<string, 1 | 2>();
  const cyclic = new Set<string>();
  const visit = (name: string, stack: string[]) => {
    const st = state.get(name);
    if (st === 2) return;
    if (st === 1) {
      for (const n of stack.slice(stack.indexOf(name))) cyclic.add(n);
      return;
    }
    state.set(name, 1);
    for (const dep of depsOf(name, defs.get(name)!)) visit(dep, [...stack, name]);
    state.set(name, 2);
    order.push(name);
  };
  for (const name of defs.keys()) visit(name, []);
  for (const name of cyclic) {
    const others = [...cyclic].filter((n) => n !== name);
    fail(defs.get(name)!.line, new GraphError(others.length ? `${name} and ${others.join(', ')} are defined using each other.` : `${name} is defined using itself.`));
  }

  // ─── Work them out ───
  const env: Env = { consts: new Map(), fns: new Map(), deg: !!opts.deg };
  const linked = new Map(Object.entries(opts.linked ?? {}).filter(([n, v]) => Number.isFinite(v) && !defs.has(n) && !RESERVED.has(n) && n !== 't' && !(n in CONSTANTS)));
  for (const [n, v] of linked) env.consts.set(n, num(v));
  const broken = new Set<string>(cyclic);
  const scope = newScope();
  const known = (v: string) => defs.has(v) || v in CONSTANTS || linked.has(v);
  const fitted = new Set<number>();

  /** Throws if a tree uses letters nothing defines (besides the plotting letters it's allowed). */
  const need = (nodes: Node[], allowed: string[] = []) => {
    const used = new Set<string>();
    for (const n of nodes) deepNames(n, used);
    const bad = [...used].filter((v) => broken.has(v));
    if (bad.length) throw new GraphError(`${bad[0]} has a problem on its own line.`);
    const missing = [...used].filter((v) => !known(v) && !allowed.includes(v) && !fnNames.has(v));
    if (missing.length) {
      const plotting = missing.filter((v) => (PLOT_VARS as readonly string[]).includes(v));
      if (plotting.length && plotting.length === missing.length) {
        const v = plotting[0];
        throw new GraphError(
          v === 't' ? 't is for curves traced over time, like (cos t, sin t).' : v === 'θ' ? 'θ is for polar curves, like r = 1 + cos θ.' : v === 'r' ? 'r is for polar curves, like r = 2.' : `This can't use ${v} here.`,
        );
      }
      throw new MissingError(missing.filter((v) => !(PLOT_VARS as readonly string[]).includes(v)));
    }
  };

  /** Evaluates a constant expression: a number, a list, or a point. */
  const evalConst = (node: Node): Node => {
    const ctx = rootCtx(env);
    // On its own line, a limit or an inverse says why it has no value.
    if (node.t === 'lim') return num(limitValue(node, ctx, scope));
    if (node.t === 'call' && node.inv) return num(inverseValue(node, ctx, scope));
    const pp = pointParts(node, ctx);
    if (pp) {
      const coord = (c: Node): Node => {
        const len = listLen(c, ctx);
        if (!len) return num(compile(c, ctx)(scope));
        return { t: 'list', items: compileList(c, ctx).map((f) => num(f(scope))) };
      };
      return { t: 'tuple', items: [coord(pp[0]), coord(pp[1])] };
    }
    const len = listLen(node, ctx);
    if (len) return { t: 'list', items: compileList(node, ctx).map((f) => num(f(scope))) };
    return num(compile(node, ctx)(scope));
  };

  const evalCells = (i: number, col: number): number[] => {
    const cells = lines[i].table!.cols[col].cells;
    return cells.map((c, row) => {
      if (!c.trim()) return NaN;
      try {
        const node = parseExpr(c, fnNames);
        need([node]);
        return compile(node, rootCtx(env))(scope);
      } catch (e) {
        (results[i].cellErrors ??= {})[`${col}:${row}`] = message(e);
        return NaN;
      }
    });
  };

  const fitRegression = (i: number) => {
    if (fitted.has(i)) return;
    fitted.add(i);
    const st = parsed[i]!;
    const [L, R] = st.parts;
    const params = regParams.get(i) ?? [];
    if (!params.length) throw new GraphError('Nothing to fit: give the model a letter to find, like y_1 ~ m x_1 + b.');
    const used = new Set<string>();
    deepNames(L, used);
    deepNames(R, used);
    const bad = [...used].filter((v) => broken.has(v) || (!known(v) && !fnNames.has(v)));
    if (bad.length) throw new GraphError(`${bad[0]} has a problem on its own line.`);
    const p = params.map(() => 1);
    const binds = new Map<string, Fn>(params.map((name, k) => [name, () => p[k]]));
    const ctx = { ...rootCtx(env), binds };
    const n = Math.max(listLen(L, ctx), listLen(R, ctx));
    if (!n) throw new GraphError('A regression needs a list on the left, like y_1 ~ m x_1 + b.');
    const Lf = Array.from({ length: n }, (_, k) => compile(L, { ...ctx, idx: k }));
    const Rf = Array.from({ length: n }, (_, k) => compile(R, { ...ctx, idx: k }));
    const obs = Lf.map((f) => f(scope));
    const residuals = (q: number[]) => {
      q.forEach((v, k) => (p[k] = v));
      return Rf.map((f, k) => obs[k] - f(scope));
    };
    // The model's x column: the one list on the right that isn't being fitted.
    const xName = [...freeVars(R)].find((v) => !params.includes(v) && listLen({ t: 'var', name: v }, ctx) > 0);
    const xs = xName ? Array.from({ length: n }, (_, k) => compile({ t: 'var', name: xName }, { ...ctx, idx: k })(scope)) : undefined;
    // A Fit-menu model starts from a guess made from the data; anything else from a few plain starts.
    const starts: number[][] = [];
    const preset = xName ? matchModel(R, params, xName) : null;
    if (preset && xs) {
      const ok = xs.map((x, k) => Number.isFinite(x) && Number.isFinite(obs[k]));
      const px = xs.filter((_, k) => ok[k]);
      const py = obs.filter((_, k) => ok[k]);
      if (px.length < preset.model.min) throw new GraphError(`A ${preset.model.name.toLowerCase()} fit needs at least ${preset.model.min} points.`);
      const g = preset.model.guess(px, py, !!opts.deg);
      if (typeof g === 'string') throw new GraphError(g);
      for (const slotVals of g) starts.push(params.map((name) => slotVals[preset.slots.indexOf(name)] ?? 1));
    }
    starts.push(params.map(() => 1), params.map(() => 0.5), params.map((_, k) => (k % 2 ? -1 : 2)));
    // Try each start; nonlinear models (a·bˣ) care where they begin.
    let best: { params: number[]; sse: number } | null = null;
    for (const start of starts) {
      if (start.some((v) => !Number.isFinite(v))) continue;
      const fit = fitLeastSquares(residuals, start);
      if (fit.ok && (!best || fit.sse < best.sse)) best = fit;
    }
    if (!best || best.params.some((v) => !Number.isFinite(v))) throw new GraphError("That model wouldn't fit this data.");
    const res = residuals(best.params);
    const values = best.params.map((v) => (Math.abs(v - Math.round(v)) < 1e-10 ? Math.round(v) : v));
    params.forEach((name, k) => env.consts.set(name, num(values[k])));
    const resName = regResid.get(i);
    if (resName) env.consts.set(resName, { t: 'list', items: res.map(num) });
    const r2 = rSquared(obs, best.sse);
    // r for a straight line: its sign is the slope's.
    let r: number | undefined;
    if (preset?.model.id === 'linear' && Number.isFinite(r2)) {
      const slope = best.params[params.indexOf(preset.slots[0])];
      r = Math.sign(slope) * Math.sqrt(Math.max(0, r2));
    }
    results[i].regression = {
      params: params.map((name, k) => ({ name, value: values[k] })),
      r2,
      r,
      model: preset?.model.id,
      xName,
      residualName: resName,
      xs,
      observed: obs,
      predicted: obs.map((y, k) => y - res[k]),
      residuals: res,
    };
  };

  for (const name of order) {
    const d = defs.get(name)!;
    if (broken.has(name)) continue;
    const badDep = depsOf(name, d).find((v) => broken.has(v));
    if (badDep) {
      broken.add(name);
      fail(d.line, new GraphError(`${badDep} has a problem on its own line.`));
      continue;
    }
    try {
      if (d.kind === 'fn') {
        need([d.body], [...d.params, 'x', 'y']);
        env.fns.set(name, { params: d.params, body: d.body });
        results[d.line].defines = name;
      } else if (d.kind === 'const') {
        need([d.node], []);
        const v = evalConst(d.node);
        env.consts.set(name, v);
        results[d.line].defines = name;
        if (d.slider && v.t === 'num') results[d.line].slider = { name, value: v.v };
        else if (!((d.node.t === 'tuple' || d.node.t === 'list') && d.node.items.every(isLiteral))) results[d.line].value = valueText(v);
      } else if (d.kind === 'col') {
        env.consts.set(name, { t: 'list', items: evalCells(d.line, d.col).map(num) });
      } else fitRegression(d.line);
    } catch (e) {
      // A plotting letter in a definition: say what to write instead.
      const usesPlotVar = d.kind === 'const' && [...deepNames(d.node)].find((v) => ['x', 'y'].includes(v));
      if (usesPlotVar && d.kind === 'const') e = new GraphError(`${name} can't change with ${usesPlotVar}. To graph it, write y = …; for a function, write ${name}(${usesPlotVar}) = ….`);
      broken.add(name);
      if (d.kind === 'reg') {
        for (const p of regParams.get(d.line) ?? []) broken.add(p);
        const res = regResid.get(d.line);
        if (res) broken.add(res);
      }
      fail(d.line, e);
    }
  }

  // ─── Draw ───
  const ctx0 = rootCtx(env);
  const copies = (nodes: Node[]) => Math.max(1, ...nodes.map((n) => listLen(n, ctx0)));
  const sliderName = (n: Node) => (n.t === 'var' && defs.get(n.name)?.kind === 'const' && (defs.get(n.name) as { slider: boolean }).slider ? n.name : undefined);

  const fx = (e: Node, fill?: { side: Side; strict: boolean }): Plot[] =>
    // y = f⁻¹(x) is f reflected in the line y = x: drawn exactly as x = f(y).
    !fill && e.t === 'call' && e.inv && e.args.length === 1 && e.args[0].t === 'var' && e.args[0].name === 'x' && env.fns.get(e.name)?.params.length === 1
      ? fy({ t: 'call', name: e.name, args: [{ t: 'var', name: 'y' }] })
      : Array.from({ length: copies([e]) }, (_, idx) => {
        const fn = compile(e, rootCtx(env, idx));
        const s = newScope();
        return { type: 'fx', f: (x: number) => ((s.x = x), fn(s)), fill, node: stripRestrictions(e) } as Plot;
      });
  const fy = (e: Node, fill?: { side: Side; strict: boolean }): Plot[] =>
    Array.from({ length: copies([e]) }, (_, idx) => {
      const fn = compile(e, rootCtx(env, idx));
      const s = newScope();
      return { type: 'fy', f: (y: number) => ((s.y = y), fn(s)), fill } as Plot;
    });
  /** A definite integral as a shaded region, when its body only needs its own letter. */
  const area = (e: Extract<Node, { t: 'int' }>): Plot[] => {
    if ([...deepNames(e.body)].some((v) => v !== e.v && !known(v))) return [];
    const s = newScope();
    const a = compile(e.from, ctx0)(s);
    const b = compile(e.to, ctx0)(s);
    if (!Number.isFinite(a) || !Number.isFinite(b) || a === b) return [];
    const cell = { v: 0 };
    const body = compile(e.body, { ...ctx0, binds: new Map([[e.v, () => cell.v]]) });
    const value = compile(e, ctx0)(s);
    return [{ type: 'area', f: (x: number) => ((cell.v = x), body(s)), from: Math.min(a, b), to: Math.max(a, b), value, v: e.v }];
  };
  const setXY = (s: Scope, x: number, y: number) => {
    s.x = x;
    s.y = y;
    s.r = Math.hypot(x, y);
    const th = Math.atan2(y, x);
    s.θ = th < 0 ? th + TWO_PI : th;
  };
  const range = (i: number): [number, number] => {
    const d = lines[i].domain ?? {};
    const read = (src: string | undefined, dflt: number) => {
      if (!src?.trim()) return dflt;
      const node = parseExpr(src, fnNames);
      need([node]);
      const v = compile(node, ctx0)(scope);
      if (!Number.isFinite(v)) throw new GraphError('The range needs to be numbers.');
      return v;
    };
    return [read(d.min, 0), read(d.max, TWO_PI)];
  };
  const points = (pp: [Node, Node], raw?: [Node, Node]): Plot[] => {
    const n = copies(pp);
    const drag = raw ? { x: sliderName(raw[0]), y: sliderName(raw[1]) } : undefined;
    return Array.from({ length: n }, (_, idx) => {
      const ctx = rootCtx(env, idx);
      const x = compile(pp[0], ctx)(scope);
      const y = compile(pp[1], ctx)(scope);
      return { type: 'point', x, y, drag: n === 1 && drag && (drag.x || drag.y) ? drag : undefined } as Plot;
    }).filter((p) => p.type === 'point' && Number.isFinite(p.x) && Number.isFinite(p.y));
  };

  /** segment(A, B), polygon(A, B, C) or vector(A, B): each argument is a point, or a list of them. */
  const figure = (e: Extract<Node, { t: 'call' }>): Plot[] => {
    const say = { segment: 'segment takes two points or more, like segment((0, 0), (3, 4)).', polygon: 'polygon takes three points or more, like polygon((0, 0), (4, 0), (0, 3)).', vector: 'vector takes a start and an end, like vector((0, 0), (3, 4)).' }[e.name]!;
    need(e.args);
    const pts = e.args.flatMap((a): [number, number][] => {
      const pp = pointParts(a, ctx0);
      if (!pp) throw new GraphError(say);
      return Array.from({ length: copies(pp) }, (_, idx) => {
        const ctx = rootCtx(env, idx);
        return [compile(pp[0], ctx)(scope), compile(pp[1], ctx)(scope)];
      });
    });
    if (e.name === 'polygon' ? pts.length < 3 : e.name === 'vector' ? pts.length !== 2 : pts.length < 2) throw new GraphError(say);
    if (!pts.flat().every(Number.isFinite)) return [];
    return [{ type: 'path', pts, closed: e.name === 'polygon' || undefined, arrow: e.name === 'vector' || undefined }];
  };

  /** Region or curve from L rel R, solved for y (or x) when it's linear in it. */
  const implicit = (parts: Node[], rels: Rel[]): Plot[] => {
    const n = copies(parts);
    const out: Plot[] = [];
    for (let idx = 0; idx < n; idx++) {
      const ctx = rootCtx(env, idx);
      const fs = parts.map((p) => compile(p, ctx));
      const s = newScope();
      let g: (x: number, y: number) => number;
      let strict = false;
      if (rels.length === 1 && rels[0] === '=') {
        const [a, b] = fs;
        g = (x, y) => (setXY(s, x, y), a(s) - b(s));
      } else {
        // Each inequality becomes a margin that's positive where it holds; the region is where all are.
        const margins = rels.map((rel, k) => {
          const a = fs[k];
          const b = fs[k + 1];
          return rel === '<' || rel === '<=' ? (sc: Scope) => b(sc) - a(sc) : (sc: Scope) => a(sc) - b(sc);
        });
        strict = rels.every((r) => r === '<' || r === '>');
        g = margins.length === 1 ? (x, y) => (setXY(s, x, y), margins[0](s)) : (x, y) => (setXY(s, x, y), Math.min(margins[0](s), margins[1](s)));
      }
      const isEq = rels.length === 1 && rels[0] === '=';
      const lin = rels.length === 1 ? linearIn(g) : null;
      if (lin?.v === 'y') {
        const { c } = lin;
        const f = (x: number) => -g(x, 0) / c;
        out.push({ type: 'fx', f, fill: isEq ? undefined : { side: c > 0 ? 'above' : 'below', strict } });
      } else if (lin?.v === 'x') {
        const { c } = lin;
        const f = (y: number) => -g(0, y) / c;
        out.push({ type: 'fy', f, fill: isEq ? undefined : { side: c > 0 ? 'above' : 'below', strict } });
      } else out.push({ type: 'implicit', g, fill: isEq ? undefined : { strict } });
    }
    return out;
  };

  const graph = (i: number, st: Statement): Plot[] => {
    const { parts, rels } = st;
    const S = (n: Node) => new Set([...deepNames(n)].filter((v) => (PLOT_VARS as readonly string[]).includes(v) && !defs.has(v)));
    const within = (set: Set<string>, ok: string[]) => [...set].every((v) => ok.includes(v));
    const isVar = (n: Node, name: string) => n.t === 'var' && n.name === name && !defs.has(name);

    if (!rels.length) {
      const e = parts[0];
      if (e.t === 'call' && FIGURES.has(e.name)) return figure(e);
      const pp = pointParts(e, ctx0);
      if (pp) {
        const sv = new Set([...S(pp[0]), ...S(pp[1])]);
        if (sv.has('t')) {
          need(pp, ['t']);
          const rng = range(i);
          return Array.from({ length: copies(pp) }, (_, idx) => {
            const ctx = rootCtx(env, idx);
            const fxn = compile(pp[0], ctx);
            const fyn = compile(pp[1], ctx);
            const s = newScope();
            return { type: 'param', x: (t: number) => ((s.t = t), fxn(s)), y: (t: number) => ((s.t = t), fyn(s)), range: rng } as Plot;
          });
        }
        need(pp);
        const raw = e.t === 'tuple' ? ([e.items[0], e.items[1]] as [Node, Node]) : undefined;
        return points(pp, raw);
      }
      const sv = S(e);
      if (!sv.size) {
        need([e]);
        results[i].value = valueText(evalConst(e));
        return e.t === 'int' ? area(e) : [];
      }
      if (within(sv, ['x'])) {
        need([e], ['x']);
        return fx(e);
      }
      need([e], [...sv]);
      throw new GraphError(sv.has('y') ? 'To graph this, make it an equation, like y = … or x = ….' : 'To graph this, make it an equation, like r = … for polar.');
    }

    if (rels.length === 1) {
      const [L, R] = parts;
      const rel = rels[0];
      const fill = (r: Rel): { side: Side; strict: boolean } | undefined => (r === '=' ? undefined : { side: r === '>' || r === '>=' ? 'above' : 'below', strict: r === '<' || r === '>' });
      const sl = S(L);
      const sr = S(R);
      if (isVar(L, 'y') && within(sr, ['x'])) {
        need([R], ['x']);
        return fx(R, fill(rel));
      }
      if (isVar(R, 'y') && within(sl, ['x'])) {
        need([L], ['x']);
        return fx(L, fill(flip(rel)));
      }
      if (isVar(L, 'x') && within(sr, ['y'])) {
        need([R], ['y']);
        return fy(R, fill(rel));
      }
      if (isVar(R, 'x') && within(sl, ['y'])) {
        need([L], ['y']);
        return fy(L, fill(flip(rel)));
      }
      const polarSide = isVar(L, 'r') && within(sr, ['θ']) ? R : isVar(R, 'r') && within(sl, ['θ']) ? L : null;
      if (polarSide && rel === '=') {
        need([polarSide], ['θ']);
        const rng = range(i);
        return Array.from({ length: copies([polarSide]) }, (_, idx) => {
          const fn = compile(polarSide, rootCtx(env, idx));
          const s = newScope();
          return { type: 'polar', r: (th: number) => ((s.θ = th), fn(s)), range: rng } as Plot;
        });
      }
    }
    const all = new Set<string>();
    for (const p of parts) for (const v of S(p)) all.add(v);
    if (all.has('t')) throw new GraphError('t is for curves traced over time, like (cos t, sin t).');
    need(parts, ['x', 'y', 'r', 'θ']);
    if (!all.size) throw new GraphError("There's no x or y in that, so there's nothing to graph.");
    return implicit(parts, rels);
  };

  lines.forEach((l, i) => {
    const r = results[i];
    if (r.status === 'error' || r.status === 'note') return;
    try {
      if (kindOf(l) === 'table') {
        if (!l.table?.cols.length) return;
        r.status = 'ok';
        r.plots = tablePlots(i, l.table);
        return;
      }
      const st = parsed[i];
      if (!st) return;
      r.status = 'ok';
      if (st.rels[0] === '~') {
        fitRegression(i);
        // Draw the fitted model against x, when it has one list to stand in for.
        const R = st.parts[1];
        const lists = [...freeVars(R)].filter((v) => listLen({ t: 'var', name: v }, ctx0) > 0);
        if (lists.length === 1) r.plots = fx(substitute(R, lists[0], { t: 'var', name: 'x' }));
        return;
      }
      const L = st.parts[0];
      const def = st.rels.length === 1 && st.rels[0] === '=' ? (L.t === 'var' ? defs.get(L.name) : L.t === 'call' ? defs.get(L.name) : undefined) : undefined;
      if (def && def.line === i) {
        if (def.kind === 'fn') {
          if (def.params.length === 1 && def.params[0] === 'x') r.plots = fx(def.body);
          return;
        }
        if (def.kind === 'const') {
          const pp = pointParts(def.node, ctx0);
          if (pp) r.plots = points(pp, def.node.t === 'tuple' ? [def.node.items[0], def.node.items[1]] : undefined);
          else if (def.node.t === 'int') r.plots = area(def.node);
          return;
        }
      }
      r.plots = graph(i, st);
    } catch (e) {
      fail(i, e);
    }
  });

  function tablePlots(i: number, table: TableSpec): Plot[] {
    const cols = table.cols.map((c) => c.name.replace(/\s+/g, '').replace(/[{}]/g, ''));
    const values: number[][] = [];
    const env2: Env = { ...env, consts: new Map(env.consts) };
    cols.forEach((h, k) => {
      if (defs.get(h)?.line === i) {
        values[k] = (env.consts.get(h) as { items: { v: number }[] } | undefined)?.items.map((n) => n.v) ?? [];
        return;
      }
      if (!h || h === 'x' || h === 'y' || plainName.test(h)) {
        values[k] = evalCells(i, k);
        if (k === 0 && h) env2.consts.set(h, { t: 'list', items: values[k].map(num) });
        return;
      }
      if (k === 0) throw new GraphError('The first column needs a name, like x_1.');
      // A formula header, like x_1² or 2x_1 + 1: worked out from the first column.
      const node = parseExpr(h, fnNames);
      const ctx = rootCtx(env2);
      const fs = compileList(node, ctx);
      values[k] = fs.map((f) => f(scope));
      (results[i].computed ??= {})[k] = values[k];
    });
    const plots: Plot[] = [];
    for (let k = 1; k < values.length; k++) {
      values[0].forEach((x, row) => {
        const y = values[k]?.[row];
        if (Number.isFinite(x) && Number.isFinite(y)) plots.push({ type: 'point', x, y });
      });
    }
    return plots;
  }

  // Which linked values each line uses, so the list can say where they came from.
  if (linked.size)
    parsed.forEach((st, i) => {
      if (!st) return;
      const used = new Set<string>();
      for (const p of st.parts) deepNames(p, used);
      const from = [...used].filter((n) => linked.has(n));
      if (from.length) results[i].linked = from;
    });
  return results;
}

/**
 * Whether g(x, y) is c·y + h(x) with a constant c ≠ 0 (or the same in x):
 * then the curve is y = −h(x)/c, which plots, traces and explains far better.
 */
function linearIn(g: (x: number, y: number) => number): { v: 'x' | 'y'; c: number } | null {
  const xs = [-3.1, -1.3, 0.4, 1.7, 2.9, 5.3];
  const vs = [-2.3, 0.6, 1.9, 4.4];
  const test = (h: (a: number, b: number) => number): number | null => {
    const c = h(0.37, 1) - h(0.37, 0);
    if (!Number.isFinite(c) || Math.abs(c) < 1e-12) return null;
    let checked = 0;
    for (const a of xs) {
      const h0 = h(a, 0);
      if (!Number.isFinite(h0)) continue;
      for (const b of vs) {
        const v = h(a, b);
        if (!Number.isFinite(v)) return null;
        if (Math.abs(v - (h0 + c * b)) > 1e-8 * (1 + Math.abs(h0) + Math.abs(c * b))) return null;
      }
      checked++;
    }
    return checked >= 2 ? c : null;
  };
  const cy = test((a, b) => g(a, b));
  if (cy !== null) return { v: 'y', c: cy };
  const cx = test((a, b) => g(b, a));
  if (cx !== null) return { v: 'x', c: cx };
  return null;
}
