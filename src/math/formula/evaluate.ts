import type { Node } from './parse.js';
import { NONE, dimDiv, dimEq, dimMul, dimPow, formatDim, isNone, type Quantity } from './units.js';
import { varsOf } from './parse.js';

/**
 * Works out an expression with units. Every operation checks its domain and
 * its units and, if asked, records what it did, so the steps a student sees
 * are the calculation that actually ran. Plain numbers in floating point:
 * the solvers' exact fractions stay in their own tools.
 */

export type AngleMode = 'deg' | 'rad';

/** A quantity, plus whether it's a plain number typed without a unit (so trig reads it in the angle mode). */
export interface Value extends Quantity {
  bare?: boolean;
  /** A plain number with a π in it (π/6, 2πft): trig reads those as radians, whatever the angle mode. */
  pi?: boolean;
}

export type FormulaErrorKind = 'domain' | 'units' | 'missing' | 'syntax' | 'circular' | 'unsolvable' | 'limit';

export class FormulaError extends Error {
  constructor(
    message: string,
    public kind: FormulaErrorKind,
    /** The part of the formula it's about. */
    public where?: Node,
  ) {
    super(message);
  }
}

/** One operation that ran, in the order it ran. */
export interface Op {
  node: Node;
  q: Value;
}

export interface EvalContext {
  env: ReadonlyMap<string, Value>;
  angle: AngleMode;
  /** Filled with every operation, in order, when given. */
  ops?: Op[];
  /** Writes a sub-expression for an error message. */
  show?: (n: Node) => string;
}

const TOL = 1e-12;
const plain = (v: number): Value => ({ v, dim: NONE });

export function evaluate(n: Node, ctx: EvalContext): Value {
  const show = ctx.show ?? (() => 'that');
  const out = (q: Value): Value => {
    if (!Number.isFinite(q.v)) throw new FormulaError(`${show(n)} comes out too big to work with.`, 'domain', n);
    ctx.ops?.push({ node: n, q });
    return q;
  };
  switch (n.t) {
    case 'num':
      return { v: n.v, dim: NONE, bare: true };
    case 'const':
      return { v: n.name === 'π' ? Math.PI : Math.E, dim: NONE, bare: true, pi: n.name === 'π' };
    case 'var': {
      const q = ctx.env.get(n.name);
      if (!q) throw new FormulaError(`${n.name} has no value yet.`, 'missing', n);
      return q;
    }
    case 'neg': {
      const a = evaluate(n.a, ctx);
      return out({ ...a, v: -a.v });
    }
    case 'fn':
      return out(applyFn(n, evaluate(n.a, ctx), ctx, show));
    case 'bin': {
      const a = evaluate(n.a, ctx);
      const b = evaluate(n.b, ctx);
      return out(applyBin(n, a, b, ctx, show));
    }
  }
}

/** A plain number in an angle's company is read in the angle mode: θ + 30 is θ + 30° in degrees. */
const asAngle = (q: Value, mode: AngleMode): Value => (q.bare && !q.angle && isNone(q.dim) ? { v: mode === 'deg' && !q.pi ? (q.v * Math.PI) / 180 : q.v, dim: NONE, angle: true } : q);

function unitsOf(q: Value): string {
  return formatDim(q.dim) || 'no unit';
}

function applyBin(n: Extract<Node, { t: 'bin' }>, a: Value, b: Value, ctx: EvalContext, show: (n: Node) => string): Value {
  switch (n.op) {
    case '+':
    case '-': {
      if (a.angle !== b.angle && isNone(a.dim) && isNone(b.dim)) {
        a = asAngle(a, ctx.angle);
        b = asAngle(b, ctx.angle);
      }
      if (!dimEq(a.dim, b.dim)) {
        const bare = isNone(a.dim) ? n.a : isNone(b.dim) ? n.b : null;
        const hint = bare ? ` Give ${show(bare)} a unit too.` : '';
        throw new FormulaError(`Can't ${n.op === '+' ? 'add' : 'subtract'} ${show(n.b)} (${unitsOf(b)}) ${n.op === '+' ? 'to' : 'from'} ${show(n.a)} (${unitsOf(a)}): the units don't match.${hint}`, 'units', n);
      }
      return { v: n.op === '+' ? a.v + b.v : a.v - b.v, dim: a.dim, angle: a.angle && b.angle, bare: a.bare && b.bare, pi: a.pi || b.pi };
    }
    case '*':
      return { v: a.v * b.v, dim: dimMul(a.dim, b.dim), angle: (a.angle && !b.angle && isNone(b.dim)) || (b.angle && !a.angle && isNone(a.dim)), bare: a.bare && b.bare, pi: a.pi || b.pi };
    case '/':
      // Dividing by π turns an angle into a plain number: degrees with 180/π, or turns with 1/2π.
      if (b.v === 0) throw new FormulaError(`Division by zero: ${show(n.b)} is 0.`, 'domain', n);
      return { v: a.v / b.v, dim: dimDiv(a.dim, b.dim), angle: a.angle && !b.angle && isNone(b.dim) && !b.pi, bare: a.bare && b.bare, pi: a.pi && !b.pi };
    case '^': {
      if (!isNone(b.dim)) throw new FormulaError(`A power can't have a unit: ${show(n.b)} is in ${unitsOf(b)}.`, 'units', n);
      if (!isNone(a.dim) && varsOf(n.b).size > 0) throw new FormulaError(`${show(n.a)} has a unit (${unitsOf(a)}), so its power has to be a fixed number, not ${show(n.b)}.`, 'units', n);
      if (a.v === 0 && b.v < 0) throw new FormulaError(`Division by zero: ${show(n.a)} is 0, and a negative power divides by it.`, 'domain', n);
      let v: number;
      if (a.v < 0 && !Number.isInteger(b.v)) {
        // An odd root of a negative is real: (−8)^(1/3) = −2.
        const k = 1 / b.v;
        if (Math.abs(k - Math.round(k)) < 1e-9 && Math.round(k) % 2 !== 0) v = -Math.pow(-a.v, b.v);
        else throw new FormulaError(`${show(n.a)} is negative (${fmt(a.v)}), and a negative number to the power ${fmt(b.v)} isn't a real number.`, 'domain', n);
      } else v = Math.pow(a.v, b.v);
      return { v, dim: dimPow(a.dim, b.v), bare: a.bare && b.bare };
    }
  }
}

function applyFn(n: Extract<Node, { t: 'fn' }>, a: Value, ctx: EvalContext, show: (n: Node) => string): Value {
  const inner = show(n.a);
  const needPlain = () => {
    if (!isNone(a.dim)) throw new FormulaError(`${n.name}() needs a plain number, but ${inner} is in ${unitsOf(a)}.`, 'units', n);
  };
  switch (n.name) {
    case 'sqrt': {
      let v = a.v;
      if (v < 0 && v > -TOL * Math.max(1, Math.abs(v))) v = 0;
      if (v < 0) throw new FormulaError(`Can't take the square root of a negative number: ${inner} is ${fmt(a.v)}.`, 'domain', n);
      return { v: Math.sqrt(v), dim: dimPow(a.dim, 0.5), bare: a.bare };
    }
    case 'cbrt':
      return { v: Math.cbrt(a.v), dim: dimPow(a.dim, 1 / 3), bare: a.bare };
    case 'abs':
      return { ...a, v: Math.abs(a.v) };
    case 'sin':
    case 'cos':
    case 'tan': {
      needPlain();
      const r = asAngle(a, ctx.angle).v;
      if (n.name === 'tan' && Math.abs(Math.cos(r)) < 1e-12) throw new FormulaError(`tan isn't defined at ${inner} (90°, where cos is 0).`, 'domain', n);
      let v = n.name === 'sin' ? Math.sin(r) : n.name === 'cos' ? Math.cos(r) : Math.tan(r);
      // sin 180° is 0, not 1.2e-16.
      if (Math.abs(v) < 1e-12) v = 0;
      return plain(v);
    }
    case 'asin':
    case 'acos': {
      needPlain();
      let x = a.v;
      if (Math.abs(x) > 1 && Math.abs(x) - 1 < 1e-12) x = Math.sign(x);
      if (Math.abs(x) > 1) throw new FormulaError(`${n.name === 'asin' ? 'sin' : 'cos'} is never more than 1 or less than −1, but ${inner} is ${fmt(a.v)}.`, 'domain', n);
      return { v: n.name === 'asin' ? Math.asin(x) : Math.acos(x), dim: NONE, angle: true };
    }
    case 'atan':
      needPlain();
      return { v: Math.atan(a.v), dim: NONE, angle: true };
    case 'ln':
    case 'log':
      needPlain();
      if (a.v <= 0) throw new FormulaError(`${n.name} only works on positive numbers, but ${inner} is ${fmt(a.v)}.`, 'domain', n);
      return plain(n.name === 'ln' ? Math.log(a.v) : Math.log10(a.v));
    case 'exp':
      needPlain();
      return plain(Math.exp(a.v));
  }
}

/** A number for an error message. */
export const fmt = (v: number) => (Math.abs(v) >= 1e6 || (Math.abs(v) < 1e-4 && v !== 0) ? v.toExponential(3) : String(Number(v.toPrecision(6)))).replace('-', '−');
