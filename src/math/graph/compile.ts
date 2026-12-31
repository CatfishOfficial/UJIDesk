import { BUILTINS, FIGURES, type Cmp, type Node } from './parse';
import { wordTable } from '../../state/wordTable';

/**
 * Turns a syntax tree into a closure tree: parse once, evaluate thousands of
 * times a frame. Still no eval; each node becomes a small JS function.
 *
 * Lists broadcast: `[1, 2, 3]x` compiles to three functions, one per index
 * (`ctx.idx`), while list functions like mean() take the whole list.
 */

/** The plotting variables, mutated in place while sampling. */
export interface Scope {
  x: number;
  y: number;
  t: number;
  θ: number;
  r: number;
}
export type Fn = (s: Scope) => number;
export type CondFn = (s: Scope) => boolean;

export const newScope = (): Scope => ({ x: 0, y: 0, t: 0, θ: 0, r: 0 });

export interface UserFn {
  params: string[];
  body: Node;
}

export interface Env {
  /** Values already worked out: numbers, lists of numbers, points (tuples of those). */
  consts: Map<string, Node>;
  fns: Map<string, UserFn>;
  deg: boolean;
}

export class GraphError extends Error {
  constructor(
    message: string,
    public missing?: string,
  ) {
    super(message);
  }
}

export const SCOPE_VARS = new Set(['x', 'y', 't', 'θ', 'r']);
export const CONSTANTS = wordTable<number>({ π: Math.PI, τ: 2 * Math.PI, e: Math.E, '∞': Infinity });

interface Ctx {
  env: Env;
  binds: Map<string, Fn>;
  idx: number;
  /** User functions being inlined, to catch f(x) = f(x) + 1. */
  stack: string[];
}

export const rootCtx = (env: Env, idx = 0): Ctx => ({ env, binds: new Map(), idx, stack: [] });

// ─── Numbers ────────────────────────────────────────────────────────

/** Lanczos approximation, so x! works between the integers too (as Γ(x + 1)). */
export function gamma(z: number): number {
  if (Number.isInteger(z) && z <= 0) return NaN;
  if (z < 0.5) return Math.PI / (Math.sin(Math.PI * z) * gamma(1 - z));
  if (Number.isInteger(z) && z <= 171) {
    let r = 1;
    for (let i = 2; i < z; i++) r *= i;
    return r;
  }
  const g = 7;
  const c = [0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7];
  z -= 1;
  let x = c[0];
  for (let i = 1; i < g + 2; i++) x += c[i] / (z + i);
  const t = z + g + 0.5;
  return Math.sqrt(2 * Math.PI) * Math.pow(t, z + 0.5) * Math.exp(-t) * x;
}

/** Real powers, including odd roots of negatives: (−8)^(1/3) = −2. */
export function realPow(a: number, b: number): number {
  if (a >= 0 || Number.isInteger(b)) return Math.pow(a, b);
  for (let q = 3; q <= 15; q += 2) {
    const p = b * q;
    const rp = Math.round(p);
    if (Math.abs(p - rp) < 1e-9) return (rp % 2 === 0 ? 1 : -1) * Math.pow(-a, b);
  }
  return NaN;
}

function powFor(b: number): (a: number) => number {
  if (b === 2) return (a) => a * a;
  if (b === 3) return (a) => a * a * a;
  if (b === 0.5) return Math.sqrt;
  if (Number.isInteger(b)) return (a) => Math.pow(a, b);
  return (a) => realPow(a, b);
}

const gcd2 = (a: number, b: number): number => {
  a = Math.abs(Math.round(a));
  b = Math.abs(Math.round(b));
  while (b) [a, b] = [b, a % b];
  return a;
};

function choose(n: number, k: number): number {
  if (!Number.isInteger(n) || !Number.isInteger(k) || k < 0 || n < 0 || k > n) return k > n && Number.isInteger(n) && n >= 0 ? 0 : NaN;
  k = Math.min(k, n - k);
  let r = 1;
  for (let i = 1; i <= k; i++) r = (r * (n - k + i)) / i;
  return Math.round(r);
}
function perm(n: number, k: number): number {
  if (!Number.isInteger(n) || !Number.isInteger(k) || k < 0 || n < 0) return NaN;
  if (k > n) return 0;
  let r = 1;
  for (let i = 0; i < k; i++) r *= n - i;
  return r;
}

const TRIG_IN = new Set(['sin', 'cos', 'tan', 'sec', 'csc', 'cot']);
const TRIG_OUT = new Set(['arcsin', 'arccos', 'arctan', 'arcsec', 'arccsc', 'arccot']);

const UNARY = wordTable<(v: number) => number>({
  sin: Math.sin,
  cos: Math.cos,
  tan: (v) => {
    const r = Math.tan(v);
    return Math.abs(r) > 1e15 ? NaN : r;
  },
  sec: (v) => 1 / Math.cos(v),
  csc: (v) => 1 / Math.sin(v),
  cot: (v) => Math.cos(v) / Math.sin(v),
  arcsin: Math.asin,
  arccos: Math.acos,
  arctan: Math.atan,
  arcsec: (v) => Math.acos(1 / v),
  arccsc: (v) => Math.asin(1 / v),
  arccot: (v) => (v === 0 ? Math.PI / 2 : Math.atan(1 / v) + (v < 0 ? Math.PI : 0)),
  sinh: Math.sinh,
  cosh: Math.cosh,
  tanh: Math.tanh,
  sech: (v) => 1 / Math.cosh(v),
  csch: (v) => 1 / Math.sinh(v),
  coth: (v) => 1 / Math.tanh(v),
  arcsinh: Math.asinh,
  arccosh: Math.acosh,
  arctanh: Math.atanh,
  sqrt: Math.sqrt,
  cbrt: Math.cbrt,
  abs: Math.abs,
  exp: Math.exp,
  ln: Math.log,
  floor: Math.floor,
  ceil: Math.ceil,
  sign: Math.sign,
});

/** Functions that read a whole list and give one number. */
const LIST_FNS = new Set(['mean', 'median', 'total', 'length', 'stdev']);

function listStat(name: string, v: number[]): number {
  const xs = v.filter((n) => !Number.isNaN(n));
  switch (name) {
    case 'length':
      return v.length;
    case 'total':
      return xs.reduce((a, b) => a + b, 0);
    case 'mean':
      return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : NaN;
    case 'median': {
      if (!xs.length) return NaN;
      const s = [...xs].sort((a, b) => a - b);
      const m = s.length >> 1;
      return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
    }
    case 'stdev': {
      if (xs.length < 2) return NaN;
      const mu = xs.reduce((a, b) => a + b, 0) / xs.length;
      return Math.sqrt(xs.reduce((a, b) => a + (b - mu) ** 2, 0) / (xs.length - 1));
    }
  }
  return NaN;
}

/** Adaptive Simpson's rule, with a budget so a graph of ∫ can't hang the page. */
export function integrate(g: (v: number) => number, a: number, b: number): number {
  if (!Number.isFinite(a) || !Number.isFinite(b)) return NaN;
  if (a === b) return 0;
  let budget = 4000;
  const simpson = (l: number, r: number, fl: number, fm: number, fr: number) => ((r - l) / 6) * (fl + 4 * fm + fr);
  const rec = (l: number, r: number, fl: number, fm: number, fr: number, whole: number, eps: number, depth: number): number => {
    const m = (l + r) / 2;
    const lm = (l + m) / 2;
    const rm = (m + r) / 2;
    const flm = g(lm);
    const frm = g(rm);
    budget -= 2;
    const left = simpson(l, m, fl, flm, fm);
    const right = simpson(m, r, fm, frm, fr);
    const diff = left + right - whole;
    if (depth <= 0 || budget <= 0 || Math.abs(diff) <= 15 * eps) return left + right + diff / 15;
    return rec(l, m, fl, flm, fm, left, eps / 2, depth - 1) + rec(m, r, fm, frm, fr, right, eps / 2, depth - 1);
  };
  const fa = g(a);
  const fb = g(b);
  const fm = g((a + b) / 2);
  return rec(a, b, fa, fm, fb, simpson(a, b, fa, fm, fb), 1e-10, 16);
}

// ─── Lists and points ───────────────────────────────────────────────

/** A variable's value, if it names a worked-out constant (and isn't shadowed by a local). */
export function deref(n: Node, ctx: Ctx): Node {
  let cur = n;
  for (let guard = 0; cur.t === 'var' && !ctx.binds.has(cur.name) && ctx.env.consts.has(cur.name) && guard < 50; guard++) cur = ctx.env.consts.get(cur.name)!;
  return cur;
}

/** The two coordinates of something point-like, or null. */
export function pointParts(n: Node, ctx: Ctx): [Node, Node] | null {
  const d = deref(n, ctx);
  if (d.t === 'tuple' && d.items.length === 2) return [d.items[0], d.items[1]];
  if (d.t === 'call' && d.name === 'midpoint') {
    if (d.args.length !== 2) throw new GraphError('midpoint takes two points, like midpoint(A, B).');
    const a = pointParts(d.args[0], ctx);
    const b = pointParts(d.args[1], ctx);
    if (!a || !b) throw new GraphError('midpoint takes two points, like midpoint((0, 0), (4, 2)).');
    const half = (p: Node, q: Node): Node => ({ t: 'bin', op: '/', a: { t: 'bin', op: '+', a: p, b: q }, b: { t: 'num', v: 2 } });
    return [half(a[0], b[0]), half(a[1], b[1])];
  }
  // A list of points: its x's and y's as two lists.
  if (d.t === 'list' && d.items.length && d.items.every((it) => pointParts(it, ctx))) {
    const ps = d.items.map((it) => pointParts(it, ctx)!);
    return [
      { t: 'list', items: ps.map((p) => p[0]) },
      { t: 'list', items: ps.map((p) => p[1]) },
    ];
  }
  return null;
}

function constNumber(n: Node, ctx: Ctx, what: string): number {
  const fn = compile(n, { ...ctx, idx: 0 });
  const v = fn(newScope());
  if (!Number.isFinite(v)) throw new GraphError(`${what} needs to be a number.`);
  return v;
}

export function rangeValues(n: Extract<Node, { t: 'range' }>, ctx: Ctx): number[] {
  const a = constNumber(n.start, ctx, 'The start of a range');
  const end = constNumber(n.end, ctx, 'The end of a range');
  const step = n.next ? constNumber(n.next, ctx, 'The second value of a range') - a : end >= a ? 1 : -1;
  if (step === 0 || Math.sign(step) !== Math.sign(end - a || step)) throw new GraphError("That range never gets to its end.");
  const count = Math.floor((end - a) / step + 1e-9) + 1;
  if (count > 10000) throw new GraphError('That list is too long (10,000 items at most).');
  return Array.from({ length: count }, (_, i) => +(a + i * step).toPrecision(15));
}

const nz = (a: number, b: number) => (a === 0 ? b : b === 0 ? a : Math.min(a, b));

/** How many copies a list makes this expression (0 for a plain number). */
export function listLen(n: Node, ctx: Ctx): number {
  switch (n.t) {
    case 'num':
      return 0;
    case 'var': {
      if (ctx.binds.has(n.name)) return 0;
      const d = deref(n, ctx);
      return d === n ? 0 : listLen(d, ctx);
    }
    case 'list':
      return n.items.length && !n.items.some((it) => it.t === 'tuple') ? n.items.length : 0;
    case 'range':
      return rangeValues(n, ctx).length;
    case 'call': {
      if (LIST_FNS.has(n.name) || n.name === 'distance') return 0;
      if ((n.name === 'min' || n.name === 'max' || n.name === 'gcd' || n.name === 'lcm') && n.args.length === 1) return 0;
      let len = n.args.reduce((acc, a) => nz(acc, listLen(a, ctx)), 0);
      const f = ctx.env.fns.get(n.name);
      if (f && !ctx.stack.includes(n.name)) {
        const binds = new Map<string, Fn>(f.params.map((p) => [p, () => 0]));
        len = nz(len, listLen(f.body, { ...ctx, binds, stack: [...ctx.stack, n.name] }));
      }
      return len;
    }
    case 'index':
      return 0;
    case 'member': {
      const p = pointParts(n.a, ctx);
      return p ? listLen(p[n.m === 'x' ? 0 : 1], ctx) : 0;
    }
    case 'tuple':
      return 0;
    case 'bigop':
    case 'int':
      return nz(listLen(n.from, ctx), listLen(n.to, ctx));
    case 'lim':
      return listLen(n.to, ctx);
    case 'neg':
    case 'fact':
    case 'deriv':
      return listLen(n.a, ctx);
    case 'bin':
      return nz(listLen(n.a, ctx), listLen(n.b, ctx));
    case 'piece': {
      let len = n.other ? listLen(n.other, ctx) : 0;
      for (const c of n.cases) len = nz(nz(len, listLen(c.cond, ctx)), listLen(c.val, ctx));
      return len;
    }
    case 'cmp':
      return n.args.reduce((acc, a) => nz(acc, listLen(a, ctx)), 0);
  }
}

/** One function per list item (a plain number counts as a one-item list). */
export function compileList(n: Node, ctx: Ctx): Fn[] {
  const len = listLen(n, ctx);
  if (!len) return [compile(n, ctx)];
  return Array.from({ length: len }, (_, i) => compile(n, { ...ctx, idx: i }));
}

// ─── Compile ────────────────────────────────────────────────────────

const NAN: Fn = () => NaN;

function lookup(name: string, ctx: Ctx): Fn {
  const b = ctx.binds.get(name);
  if (b) return b;
  const c = ctx.env.consts.get(name);
  if (c) {
    if (c.t === 'tuple' || (c.t === 'list' && c.items.some((i) => i.t === 'tuple'))) throw new GraphError(`${name} is a point. Use ${name}.x or ${name}.y for a coordinate.`);
    return compile(c, ctx);
  }
  if (SCOPE_VARS.has(name)) {
    const k = name as keyof Scope;
    return (s) => s[k];
  }
  if (name in CONSTANTS) {
    const v = CONSTANTS[name];
    return () => v;
  }
  if (ctx.env.fns.has(name)) throw new GraphError(`${name} is a function. Use it like ${name}(2).`);
  throw new GraphError(`${name} isn't defined yet.`, name);
}

export function compileCond(n: Node, ctx: Ctx): CondFn {
  if (n.t !== 'cmp') {
    const f = compile(n, ctx);
    return (s) => f(s) !== 0 && !Number.isNaN(f(s));
  }
  const fs = n.args.map((a) => compile(a, ctx));
  const tests = n.ops.map((op, i) => cmpTest(op, fs[i], fs[i + 1]));
  if (tests.length === 1) return tests[0];
  return (s) => tests.every((t) => t(s));
}

function cmpTest(op: Cmp, a: Fn, b: Fn): CondFn {
  switch (op) {
    case '<':
      return (s) => a(s) < b(s);
    case '<=':
      return (s) => a(s) <= b(s);
    case '>':
      return (s) => a(s) > b(s);
    case '>=':
      return (s) => a(s) >= b(s);
    case '=':
      return (s) => {
        const x = a(s);
        const y = b(s);
        return Math.abs(x - y) <= 1e-9 * Math.max(1, Math.abs(x), Math.abs(y));
      };
  }
}

/** The step for a central difference at v. */
const stepAt = (v: number) => 1e-4 * Math.max(1, Math.abs(v));

function arity(name: string, args: Node[], ...ok: number[]) {
  if (!ok.includes(args.length)) {
    const want = ok.length === 1 ? (ok[0] === 1 ? 'one value' : `${ok[0]} values`) : `${ok.join(' or ')} values`;
    throw new GraphError(`${name} takes ${want}.`);
  }
}

export function compile(n: Node, ctx: Ctx): Fn {
  switch (n.t) {
    case 'num': {
      const v = n.v;
      return () => v;
    }
    case 'var':
      return lookup(n.name, ctx);
    case 'neg': {
      const a = compile(n.a, ctx);
      return (s) => -a(s);
    }
    case 'fact': {
      const a = compile(n.a, ctx);
      return (s) => gamma(a(s) + 1);
    }
    case 'bin': {
      const a = compile(n.a, ctx);
      if (n.op === '^' && n.b.t === 'num') {
        const p = powFor(n.b.v);
        return (s) => p(a(s));
      }
      const b = compile(n.b, ctx);
      switch (n.op) {
        case '+':
          return (s) => a(s) + b(s);
        case '-':
          return (s) => a(s) - b(s);
        case '*':
          return (s) => a(s) * b(s);
        case '/':
          return (s) => a(s) / b(s);
        case '^':
          return (s) => realPow(a(s), b(s));
      }
      break;
    }
    case 'list': {
      if (!n.items.length) throw new GraphError('That list is empty.');
      const it = n.items[ctx.idx];
      if (!it) return NAN;
      if (it.t === 'tuple') throw new GraphError("A list of points can't go in a calculation. Use .x or .y.");
      return compile(it, ctx);
    }
    case 'range': {
      const v = rangeValues(n, ctx)[ctx.idx];
      return v === undefined ? NAN : () => v;
    }
    case 'tuple':
      throw new GraphError("A point can't go in a calculation. Use (a, b).x or .y for one coordinate.");
    case 'member': {
      const p = pointParts(n.a, ctx);
      if (!p) throw new GraphError(`.${n.m} only works on a point, like A.${n.m}.`);
      return compile(p[n.m === 'x' ? 0 : 1], ctx);
    }
    case 'index': {
      const items = compileList(n.a, ctx);
      const i = compile(n.i, ctx);
      // Lists count from 1, like on paper.
      return (s) => {
        const k = Math.round(i(s));
        const f = items[k - 1];
        return f ? f(s) : NaN;
      };
    }
    case 'piece': {
      const cases = n.cases.map((c) => ({ cond: compileCond(c.cond, ctx), val: compile(c.val, ctx) }));
      const other = n.other ? compile(n.other, ctx) : NAN;
      if (cases.length === 1) {
        const [{ cond, val }] = cases;
        return (s) => (cond(s) ? val(s) : other(s));
      }
      return (s) => {
        for (const c of cases) if (c.cond(s)) return c.val(s);
        return other(s);
      };
    }
    case 'cmp':
      throw new GraphError('A comparison goes inside { }, like {x > 0}.');
    case 'deriv': {
      const base = lookup(n.v, ctx);
      const cell = { v: 0 };
      const binds = new Map(ctx.binds);
      binds.set(n.v, () => cell.v);
      const inner = compile(n.a, { ...ctx, binds });
      return (s) => {
        const v0 = base(s);
        const h = stepAt(v0);
        cell.v = v0 + h;
        const f1 = inner(s);
        cell.v = v0 - h;
        const f2 = inner(s);
        return (f1 - f2) / (2 * h);
      };
    }
    case 'bigop': {
      const from = compile(n.from, ctx);
      const to = compile(n.to, ctx);
      const cell = { v: 0 };
      const binds = new Map(ctx.binds);
      binds.set(n.v, () => cell.v);
      const body = compile(n.body, { ...ctx, binds });
      const isSum = n.op === 'sum';
      return (s) => {
        const a = Math.ceil(from(s) - 1e-9);
        const b = Math.floor(to(s) + 1e-9);
        if (!Number.isFinite(a) || !Number.isFinite(b) || b - a > 100000) return NaN;
        let acc = isSum ? 0 : 1;
        for (let k = a; k <= b; k++) {
          cell.v = k;
          acc = isSum ? acc + body(s) : acc * body(s);
        }
        return acc;
      };
    }
    case 'int': {
      const from = compile(n.from, ctx);
      const to = compile(n.to, ctx);
      const cell = { v: 0 };
      const binds = new Map(ctx.binds);
      binds.set(n.v, () => cell.v);
      const body = compile(n.body, { ...ctx, binds });
      return (s) => {
        const g = (v: number) => {
          cell.v = v;
          return body(s);
        };
        return integrate(g, from(s), to(s));
      };
    }
    case 'lim': {
      const { to, body, cell } = limitParts(n, ctx);
      return (s) => {
        const g = (v: number) => {
          cell.v = v;
          return body(s);
        };
        return limitOf(g, to(s), n.side).value;
      };
    }
    case 'call':
      return compileCall(n, ctx);
  }
  throw new GraphError("I can't work that out.");
}

// ─── Limits ─────────────────────────────────────────────────────────

function limitParts(n: Extract<Node, { t: 'lim' }>, ctx: Ctx) {
  const to = compile(n.to, ctx);
  const cell = { v: 0 };
  const binds = new Map(ctx.binds);
  binds.set(n.v, () => cell.v);
  return { to, body: compile(n.body, { ...ctx, binds }), cell };
}

export interface Limit {
  value: number;
  left: number;
  right: number;
  /** Why there's no value. */
  why?: 'disagree' | 'wild' | 'undefined' | 'leftOnly' | 'rightOnly';
}

const NICE_CONSTANTS = [Math.E, Math.PI, 1 / Math.E, Math.SQRT2, Math.sqrt(3), Math.LN2];

/** A limit's value as the number it surely is: 1/2, e, π, or as computed. */
function snapLimit(v: number): number {
  if (!Number.isFinite(v)) return v;
  if (Math.abs(v) < 1e-9) return 0;
  for (let q = 1; q <= 64; q++) {
    const p = Math.round(v * q);
    if (Math.abs(p / q - v) <= 1e-7 * Math.max(1, Math.abs(v))) return p / q;
  }
  for (const c of NICE_CONSTANTS) for (const k of [1, -1, 2, -2, 0.5, -0.5]) if (Math.abs(v - k * c) <= 1e-7 * Math.abs(v)) return k * c;
  return v;
}

/**
 * Where g heads as its input closes in on a from one side (dir +1 from above),
 * or grows toward ±∞. Steps in by factors of 10 and watches: values that keep
 * growing are infinite, values that settle are extrapolated (Richardson), and
 * anything else jumps around.
 */
function approach(g: (v: number) => number, a: number, dir: 1 | -1): { v: number; kind: 'ok' | 'wild' | 'undefined' } {
  const xs = Number.isFinite(a) ? Array.from({ length: 9 }, (_, k) => a + dir * 10 ** -(k + 1) * Math.max(1, Math.abs(a))) : Array.from({ length: 9 }, (_, k) => Math.sign(a) * 10 ** (k + 1));
  const v = xs.map(g);
  if (v.slice(3).filter((y) => !Number.isNaN(y)).length < 4) return { v: NaN, kind: 'undefined' };
  // Growing without bound, one sign: ±∞ (overflowing to Infinity counts).
  const tail = v.slice(3);
  const sgn = Math.sign(tail[tail.length - 1]);
  if (sgn && tail.every((y) => Math.sign(y) === sgn)) {
    const mags = tail.map(Math.abs);
    const growing = mags.every((m, k) => k === 0 || m > mags[k - 1] || m === Infinity);
    const steps = mags.slice(1).map((m, k) => m - mags[k]);
    const notSlowing = steps.every((d, k) => k === 0 || !Number.isFinite(d) || d >= 0.5 * steps[k - 1]);
    if (growing && notSlowing && mags[mags.length - 1] > 10) return { v: sgn * Infinity, kind: 'ok' };
  }
  // Settling: the first neighbours that agree closely, before rounding error takes over.
  const d = v.map((y, k) => (k === 0 ? NaN : Math.abs(y - v[k - 1])));
  for (let k = 1; k < v.length; k++) {
    const prev = k >= 2 ? d[k - 1] : d[k];
    const L0 = v[k];
    if (!Number.isFinite(d[k]) || !Number.isFinite(prev)) continue;
    if (d[k] > 1e-6 * (1 + Math.abs(L0)) || prev > 1e-2 * (1 + Math.abs(L0))) continue;
    // Error shrinking 10× per step is like h; 100× is like h²: extrapolate it away.
    const r = prev / d[k];
    const delta = v[k] - v[k - 1];
    let L = L0;
    if (r > 5 && r < 20) L = L0 + delta / 9;
    else if (r > 50 && r < 200) L = L0 + delta / 99;
    return { v: snapLimit(L), kind: 'ok' };
  }
  // Settling slowly but steadily (like √x → 0): Aitken's extrapolation, if it holds still.
  const aitken = (k: number) => {
    const d1 = v[k] - v[k - 1];
    const d0 = v[k - 1] - v[k - 2];
    const ratio = d1 / d0;
    if (!Number.isFinite(ratio) || ratio <= 0.01 || ratio >= 0.9) return NaN;
    return v[k] - (d1 * d1) / (d1 - d0);
  };
  for (let k = 4; k < v.length; k++) {
    const A1 = aitken(k);
    const A0 = aitken(k - 1);
    if (Number.isFinite(A1) && Number.isFinite(A0) && Math.abs(A1 - A0) <= 1e-5 * (1 + Math.abs(A1))) return { v: snapLimit(A1), kind: 'ok' };
  }
  return { v: NaN, kind: 'wild' };
}

const sameLimit = (p: number, q: number) => p === q || (Number.isFinite(p) && Number.isFinite(q) && Math.abs(p - q) <= 1e-6 * (1 + Math.abs(p)));

/** lim g(v) as v → a (side +1 from above, −1 from below, 0 both). */
export function limitOf(g: (v: number) => number, a: number, side: -1 | 0 | 1): Limit {
  if (Number.isNaN(a)) return { value: NaN, left: NaN, right: NaN, why: 'undefined' };
  if (!Number.isFinite(a)) {
    const r = approach(g, a, 1);
    return { value: r.v, left: r.v, right: r.v, why: r.kind === 'ok' ? undefined : r.kind };
  }
  const R = side >= 0 ? approach(g, a, 1) : { v: NaN, kind: 'undefined' as const };
  const Lt = side <= 0 ? approach(g, a, -1) : { v: NaN, kind: 'undefined' as const };
  if (side === 1) return { value: R.v, left: NaN, right: R.v, why: R.kind === 'ok' ? undefined : R.kind };
  if (side === -1) return { value: Lt.v, left: Lt.v, right: NaN, why: Lt.kind === 'ok' ? undefined : Lt.kind };
  if (R.kind === 'ok' && Lt.kind === 'ok') return sameLimit(R.v, Lt.v) ? { value: R.v, left: Lt.v, right: R.v } : { value: NaN, left: Lt.v, right: R.v, why: 'disagree' };
  if (R.kind === 'ok' && Lt.kind === 'undefined') return { value: NaN, left: NaN, right: R.v, why: 'rightOnly' };
  if (Lt.kind === 'ok' && R.kind === 'undefined') return { value: NaN, left: Lt.v, right: NaN, why: 'leftOnly' };
  return { value: NaN, left: Lt.v, right: R.v, why: R.kind === 'wild' || Lt.kind === 'wild' ? 'wild' : 'undefined' };
}

const fmtLimit = (v: number) => (v === Infinity ? '∞' : v === -Infinity ? '−∞' : String(+v.toPrecision(10)).replace('-', '−'));

/** A limit on its own line: its value, or why it doesn't have one. */
export function limitValue(n: Extract<Node, { t: 'lim' }>, ctx: Ctx, scope: Scope): number {
  const { to, body, cell } = limitParts(n, ctx);
  const a = to(scope);
  const res = limitOf(
    (v) => {
      cell.v = v;
      return body(scope);
    },
    a,
    n.side,
  );
  if (!Number.isNaN(res.value)) return res.value;
  const at = fmtLimit(a);
  const v = n.v;
  switch (res.why) {
    case 'disagree':
      throw new GraphError(`From the left it heads to ${fmtLimit(res.left)}, but from the right to ${fmtLimit(res.right)}, so the limit doesn't exist. For one side, write ${v}→${at}^+ or ${v}→${at}^-.`);
    case 'rightOnly':
      throw new GraphError(`It's only defined to the right of ${at}. For the right-hand limit, write ${v}→${at}^+.`);
    case 'leftOnly':
      throw new GraphError(`It's only defined to the left of ${at}. For the left-hand limit, write ${v}→${at}^-.`);
    case 'wild':
      throw new GraphError(`It keeps jumping around as ${v} gets close to ${at}, so the limit doesn't exist.`);
    default:
      throw new GraphError(`It isn't defined near ${v} = ${at}.`);
  }
}

// ─── Inverses ───────────────────────────────────────────────────────

/** The inputs where g(v) = target: near 0 first, then further out. */
export function solveFor(g: (v: number) => number, target: number): number[] {
  if (!Number.isFinite(target)) return [];
  const h = (v: number) => g(v) - target;
  for (const [a, b, n] of [
    [-20, 20, 400],
    [-1000, 1000, 2000],
  ]) {
    const roots: number[] = [];
    let x0 = a;
    let y0 = h(a);
    if (y0 === 0) roots.push(a);
    for (let k = 1; k <= n; k++) {
      const x1 = a + ((b - a) * k) / n;
      const y1 = h(x1);
      if (y1 === 0) roots.push(x1);
      else if (Number.isFinite(y0) && Number.isFinite(y1) && y0 !== 0 && Math.sign(y0) !== Math.sign(y1)) {
        let lo = x0;
        let hi = x1;
        let flo = y0;
        for (let i = 0; i < 80; i++) {
          const m = (lo + hi) / 2;
          const fm = h(m);
          if (!Number.isFinite(fm)) break;
          if (Math.sign(fm) === Math.sign(flo)) {
            lo = m;
            flo = fm;
          } else hi = m;
        }
        const r = (lo + hi) / 2;
        // A jump across a pole changes sign too: only keep real crossings.
        if (Math.abs(h(r)) < 1e-6 * (1 + Math.abs(target))) roots.push(Math.abs(r - Math.round(r)) < 1e-10 ? Math.round(r) : r);
      }
      x0 = x1;
      y0 = y1;
    }
    const uniq = roots.filter((r, i) => i === 0 || Math.abs(r - roots[i - 1]) > 1e-9);
    if (uniq.length) return uniq;
  }
  return [];
}

/** f⁻¹(v) on its own line: the one input, or why there isn't exactly one. */
export function inverseValue(n: Extract<Node, { t: 'call' }>, ctx: Ctx, scope: Scope): number {
  const f = ctx.env.fns.get(n.name);
  const v = compile(n, ctx)(scope);
  if (!Number.isNaN(v) || !f || f.params.length !== 1 || n.args.length !== 1) return v;
  const target = compile(n.args[0], ctx)(scope);
  const cellV = { v: 0 };
  const g = compile(f.body, { ...ctx, binds: new Map([[f.params[0], () => cellV.v]]), stack: [...ctx.stack, n.name] });
  const roots = solveFor((x) => {
    cellV.v = x;
    return g(scope);
  }, target);
  const t = fmtLimit(target);
  if (!roots.length) throw new GraphError(`${n.name} never equals ${t}, so ${n.name}⁻¹(${t}) doesn't exist.`);
  throw new GraphError(`${n.name} isn't one-to-one: ${n.name}(${f.params[0]}) = ${t} at ${f.params[0]} = ${roots.slice(0, 3).map(fmtLimit).join(' and ')}${roots.length > 3 ? ' and more' : ''}, so ${n.name}⁻¹(${t}) has more than one answer.`);
}

function compileCall(n: Extract<Node, { t: 'call' }>, ctx: Ctx): Fn {
  const { name, args } = n;
  const user = ctx.env.fns.get(name);
  if (user) return compileUserCall(n, user, ctx);
  if (!BUILTINS.has(name) && name !== 'abs') throw new GraphError(`${name} isn't a function I know.`, name);

  if (LIST_FNS.has(name)) {
    arity(name, args, 1);
    const items = compileList(args[0], ctx);
    return (s) => listStat(name, items.map((f) => f(s)));
  }
  if (name === 'min' || name === 'max' || name === 'gcd' || name === 'lcm') {
    if (!args.length) throw new GraphError(`${name} needs values.`);
    const items = args.length === 1 ? compileList(args[0], ctx) : args.map((a) => compile(a, ctx));
    const op = name === 'min' ? Math.min : name === 'max' ? Math.max : name === 'gcd' ? gcd2 : (a: number, b: number) => (a && b ? Math.abs(Math.round(a) * Math.round(b)) / gcd2(a, b) : 0);
    return (s) => {
      let acc = items[0](s);
      for (let i = 1; i < items.length; i++) acc = op(acc, items[i](s));
      return name === 'gcd' || name === 'lcm' ? Math.abs(Math.round(acc)) : acc;
    };
  }
  if (name === 'distance') {
    arity(name, args, 2);
    const a = pointParts(args[0], ctx);
    const b = pointParts(args[1], ctx);
    if (!a || !b) throw new GraphError('distance takes two points, like distance((0, 0), (3, 4)).');
    const [ax, ay, bx, by] = [a[0], a[1], b[0], b[1]].map((p) => compile(p, ctx));
    return (s) => Math.hypot(ax(s) - bx(s), ay(s) - by(s));
  }
  if (name === 'midpoint') throw new GraphError('midpoint makes a point. Use midpoint(A, B).x for one coordinate.');
  if (FIGURES.has(name)) throw new GraphError(`${name} draws a picture, so it goes on a line of its own.`);

  const fs = args.map((a) => compile(a, ctx));
  switch (name) {
    case 'log': {
      arity('log', args, 1, 2);
      const [a, b] = fs;
      if (!b) return (s) => Math.log10(a(s));
      return (s) => Math.log(a(s)) / Math.log(b(s));
    }
    case 'nthroot': {
      arity('nthroot', args, 2);
      const [a, k] = fs;
      return (s) => realPow(a(s), 1 / k(s));
    }
    case 'mod': {
      arity('mod', args, 2);
      const [a, b] = fs;
      return (s) => {
        const m = b(s);
        return ((a(s) % m) + m) % m;
      };
    }
    case 'round': {
      arity('round', args, 1, 2);
      const [a, d] = fs;
      if (!d) return (s) => Math.round(a(s));
      return (s) => {
        const p = 10 ** Math.round(d(s));
        return Math.round(a(s) * p) / p;
      };
    }
    case 'ncr':
    case 'npr': {
      arity(name === 'ncr' ? 'nCr' : 'nPr', args, 2);
      const [a, b] = fs;
      const op = name === 'ncr' ? choose : perm;
      return (s) => op(a(s), b(s));
    }
  }
  const f = UNARY[name];
  if (!f) throw new GraphError(`${name} isn't a function I know.`);
  arity(name, args, 1);
  const a = fs[0];
  if (ctx.env.deg && TRIG_IN.has(name)) {
    const k = Math.PI / 180;
    return (s) => {
      const r = f(a(s) * k);
      return Math.abs(r) < 1e-12 ? 0 : r;
    };
  }
  if (ctx.env.deg && TRIG_OUT.has(name)) {
    const k = 180 / Math.PI;
    return (s) => f(a(s)) * k;
  }
  return (s) => f(a(s));
}

/** f(…) inlines f's body with its parameters bound to the arguments; f′ differentiates it. */
function compileUserCall(n: Extract<Node, { t: 'call' }>, f: UserFn, ctx: Ctx): Fn {
  if (ctx.stack.includes(n.name)) throw new GraphError(`${n.name} is defined using itself.`);
  if (n.args.length !== f.params.length) {
    throw new GraphError(`${n.name} takes ${f.params.length === 1 ? 'one value' : `${f.params.length} values`}, like ${n.name}(${f.params.join(', ')}).`);
  }
  const args = n.args.map((a) => compile(a, ctx));
  const primes = n.prime ?? 0;
  const inner = (binds: Map<string, Fn>) => compile(f.body, { env: ctx.env, binds, idx: ctx.idx, stack: [...ctx.stack, n.name] });
  if (n.inv) {
    // f⁻¹(v): the one input where f gives v.
    if (f.params.length !== 1) throw new GraphError(`${n.name}⁻¹ only works for a function of one letter, like ${n.name}(x) = ….`);
    const cell = { v: 0 };
    const body = inner(new Map([[f.params[0], () => cell.v]]));
    const a0 = args[0];
    return (s) => {
      const roots = solveFor((v) => {
        cell.v = v;
        return body(s);
      }, a0(s));
      return roots.length === 1 ? roots[0] : NaN;
    };
  }
  if (!primes) return inner(new Map(f.params.map((p, i) => [p, args[i]])));
  if (!f.params.length) throw new GraphError(`${n.name} has nothing to take the derivative over.`);
  // Differentiate with respect to the first parameter.
  const cell = { v: 0 };
  const binds = new Map<string, Fn>(f.params.map((p, i) => [p, i === 0 ? () => cell.v : args[i]]));
  const body = inner(binds);
  let g = (s: Scope, v: number) => {
    cell.v = v;
    return body(s);
  };
  for (let k = 0; k < primes; k++) {
    const prev = g;
    g = (s, v) => {
      const h = stepAt(v);
      return (prev(s, v + h) - prev(s, v - h)) / (2 * h);
    };
  }
  const a0 = args[0];
  return (s) => g(s, a0(s));
}
