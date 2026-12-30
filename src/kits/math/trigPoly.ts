import { fmtR, type Markup } from '../../math/markup';
import { degree, fmtPoly, scalePoly, subPoly, trimPoly, type Poly } from '../../math/poly';
import { Rational } from '../../math/rational';
import { at, exact, uses, type Node } from './expr';

/**
 * Trig expressions as polynomials in s = sin u and c = cos u, kept exact.
 * With sin² + cos² = 1 each one has a single simplest form, so two sides are
 * the same identity exactly when those forms match.
 */

const R = Rational.of;
const ZERO = R(0);
/** "a,b" → the number in front of sinᵃ·cosᵇ. */
export type SC = Map<string, Rational>;
export interface Frac { n: SC; d: SC }

const clean = (m: SC): SC => new Map([...m].filter(([, v]) => !v.isZero()));
export const constSC = (v: Rational): SC => clean(new Map([['0,0', v]]));
const S: SC = new Map([['1,0', R(1)]]);
const C: SC = new Map([['0,1', R(1)]]);
export function addSC(a: SC, b: SC, k = R(1)): SC {
  const out = new Map(a);
  for (const [key, v] of b) out.set(key, (out.get(key) ?? ZERO).add(v.mul(k)));
  return clean(out);
}
export function mulSC(a: SC, b: SC): SC {
  const out: SC = new Map();
  for (const [p, u] of a) for (const [q, v] of b) {
    const [[a1, b1], [a2, b2]] = [p.split(',').map(Number), q.split(',').map(Number)];
    const key = `${a1 + a2},${b1 + b2}`;
    out.set(key, (out.get(key) ?? ZERO).add(u.mul(v)));
  }
  return clean(out);
}
export const isZeroSC = (a: SC) => clean(a).size === 0;
const powSC = (a: SC, k: number) => Array.from({ length: k }).reduce<SC>((m) => mulSC(m, a), constSC(R(1)));
const ONE = constSC(R(1));

/** Swaps cos² for 1 − sin² until there's at most one cos left: A(sin) + B(sin)·cos. */
export function inSin(m: SC): { a: Poly; b: Poly } {
  let out: SC = new Map();
  const swap = addSC(ONE, mulSC(S, S), R(-1));
  for (const [k, v] of m) {
    const [i, j] = k.split(',').map(Number);
    out = addSC(out, mulSC(mulSC(powSC(S, i), powSC(C, j % 2)), powSC(swap, Math.floor(j / 2))), v);
  }
  return split(out, 0);
}
/** The same the other way round: A(cos) + B(cos)·sin. */
export function inCos(m: SC): { a: Poly; b: Poly } {
  let out: SC = new Map();
  const swap = addSC(ONE, mulSC(C, C), R(-1));
  for (const [k, v] of m) {
    const [i, j] = k.split(',').map(Number);
    out = addSC(out, mulSC(mulSC(powSC(C, j), powSC(S, i % 2)), powSC(swap, Math.floor(i / 2))), v);
  }
  return split(out, 1);
}
function split(m: SC, main: 0 | 1): { a: Poly; b: Poly } {
  const [a, b]: [Poly, Poly] = [[ZERO], [ZERO]];
  for (const [k, v] of m) {
    const e = k.split(',').map(Number);
    const to = e[1 - main] ? b : a;
    while (to.length <= e[main]) to.push(ZERO);
    to[e[main]] = v;
  }
  return { a: trimPoly(a), b: trimPoly(b) };
}
export const zeroPoly = (p: Poly) => p.every((c) => c.isZero());

/** Every sin, cos and tan in there, by what's inside: how fast it runs, and its head start. */
export function argsOf(e: Node, out: { name: string; k: number; p: number }[] = []): { name: string; k: number; p: number }[] | null {
  if (e.t === 'fn' && (e.name === 'sin' || e.name === 'cos' || e.name === 'tan') && uses(e.a)) {
    const L = (x: number) => at(e.a, x);
    const [p, q] = [L(0), L(1)];
    if (!Number.isFinite(p) || !Number.isFinite(q) || Math.abs(L(3) - 3 * q + 2 * p) > 1e-9 || Math.abs(q - p) < 1e-12) return null;
    out.push({ name: e.name, k: q - p, p });
    return out;
  }
  if (e.t === 'fn' || e.t === 'neg') return argsOf(e.a, out);
  if (e.t === 'bin') return argsOf(e.a, out) && argsOf(e.b, out);
  return e.t === 'var' ? null : out;
}
/** The slowest angle that all the others are whole-number multiples of: x for sin 2x and cos x. */
export function baseOf(args: { k: number; p: number }[]): { k: number; p: number } | null {
  const slow = args.reduce((a, b) => (Math.abs(b.k) < Math.abs(a.k) ? b : a));
  for (const d of [1, 2, 3]) {
    const u = { k: Math.abs(slow.k) / d, p: (slow.p * Math.sign(slow.k)) / d };
    if (args.every((a) => { const m = a.k / u.k; return Math.abs(m - Math.round(m)) < 1e-9 && Math.abs(m) < 7 && Math.abs(a.p - Math.round(m) * u.p) < 1e-9; })) return u;
  }
  return null;
}

/** An expression in sin u and cos u as one fraction. Null when something in it isn't trig. */
export function toFrac(e: Node, u: { k: number; p: number }): Frac | null {
  const k = uses(e) ? null : exact(e);
  if (k) return { n: constSC(k), d: ONE };
  if (!uses(e)) return null;
  if (e.t === 'neg') { const a = toFrac(e.a, u); return a && { n: addSC(new Map(), a.n, R(-1)), d: a.d }; }
  if (e.t === 'fn') {
    if (!['sin', 'cos', 'tan'].includes(e.name)) return null;
    const m = Math.round((at(e.a, 1) - at(e.a, 0)) / u.k);
    // sin(m·u) and cos(m·u), one u at a time.
    let [s, c]: [SC, SC] = [new Map(), ONE];
    for (let j = 0; j < Math.abs(m); j++) [s, c] = [addSC(mulSC(s, C), mulSC(c, S)), addSC(mulSC(c, C), mulSC(s, S), R(-1))];
    if (m < 0) s = addSC(new Map(), s, R(-1));
    return e.name === 'sin' ? { n: s, d: ONE } : e.name === 'cos' ? { n: c, d: ONE } : { n: s, d: c };
  }
  if (e.t !== 'bin') return null;
  const a = toFrac(e.a, u);
  if (!a) return null;
  if (e.op === '^') {
    const p = exact(e.b);
    if (!p || !p.isInteger() || p.n > 8n || p.n < -8n) return null;
    const j = Math.abs(Number(p.n));
    return p.isNegative() ? { n: powSC(a.d, j), d: powSC(a.n, j) } : { n: powSC(a.n, j), d: powSC(a.d, j) };
  }
  const b = toFrac(e.b, u);
  if (!b) return null;
  if (e.op === '*') return { n: mulSC(a.n, b.n), d: mulSC(a.d, b.d) };
  if (e.op === '/') return isZeroSC(b.n) ? null : { n: mulSC(a.n, b.d), d: mulSC(a.d, b.n) };
  const sign = e.op === '-' ? R(-1) : R(1);
  if (fmtSC(a.d, 'u') === fmtSC(b.d, 'u')) return { n: addSC(a.n, b.n, sign), d: a.d };
  return { n: addSC(mulSC(a.n, b.d), mulSC(b.n, a.d), sign), d: mulSC(a.d, b.d) };
}

/** 2 sin²(x) cos(x) − 1 */
export function fmtSC(m: SC, u: Markup): Markup {
  const terms = [...clean(m)].map(([k, v]) => { const [i, j] = k.split(',').map(Number); return { i, j, v }; }).sort((p, q) => q.i + q.j - p.i - p.j || q.i - p.i);
  if (!terms.length) return '0';
  const part = (name: string, e: number) => (e === 0 ? '' : e === 1 ? `${name}(${u})` : `${name}^${e}(${u})`);
  return terms.map(({ i, j, v }, k) => {
    const body = [part('sin', i), part('cos', j)].filter(Boolean).join(' ');
    const a = v.abs();
    const text = !body ? fmtR(a) : a.isOne() ? body : `${fmtR(a)} ${body}`;
    return k === 0 ? `${v.isNegative() ? '-' : ''}${text}` : `${v.isNegative() ? '-' : '+'} ${text}`;
  }).join(' ');
}

/** p ÷ q over the fractions: [quotient, remainder]. */
export function divPoly(p: Poly, q: Poly): [Poly, Poly] {
  let r = trimPoly(p);
  const out: Poly = [ZERO];
  while (degree(r) >= degree(q) && !zeroPoly(r)) {
    const k = degree(r) - degree(q);
    const c = r[degree(r)].div(q[degree(q)]);
    while (out.length <= k) out.push(ZERO);
    out[k] = c;
    r = trimPoly(subPoly(r, [...Array(k).fill(ZERO), ...scalePoly(q, c)]));
    if (degree(q) === 0) break;
  }
  return [trimPoly(out), zeroPoly(r) ? [ZERO] : r];
}
/** The biggest factor two polynomials share, with 1 in front. */
export function gcdPoly(a: Poly, b: Poly): Poly {
  let [p, q] = [trimPoly(a), trimPoly(b)];
  for (let k = 0; k < 40 && !zeroPoly(q); k++) [p, q] = [q, degree(q) === 0 ? [ZERO] : divPoly(p, q)[1]];
  return zeroPoly(p) ? p : scalePoly(p, p[degree(p)].recip());
}
export const polyIn = (p: Poly, name: 'sin' | 'cos' | 'tan', u: Markup): Markup => {
  // Written with a stand-in letter first, then swapped for sin(u) in one go (u has an x of its own).
  return fmtPoly(p, 'x').replace(/([\d}])?x(?:\^(\{\d+\}|\d))?/g, (_, before: string | undefined, e: string | undefined) => `${before ? `${before} ` : ''}${name}${e ? `^${e}` : ''}(${u})`);
};
