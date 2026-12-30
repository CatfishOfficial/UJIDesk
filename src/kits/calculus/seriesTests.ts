import { lnGamma } from '../math/dist';
import type { Node } from '../math/expr';

/**
 * Does a series converge? Terms are measured far out (n in the millions) as a
 * sign and a logarithm, so n!/nⁿ or 5ⁿ/(2n)! never overflows. How they shrink
 * there picks the test a textbook would use.
 */

/** A number as its sign and ln|value|, plus the plain value while it still fits (so 1001 stays exactly 1001). */
export interface Big { s: number; l: number; v?: number }
export type Term = (n: number) => Big;
const big = (v: number): Big => ({ s: Math.sign(v), l: Math.log(Math.abs(v)), v });
export const small = (b: Big) => b.v ?? b.s * Math.exp(b.l);
const fits = (b: Big, v: number): Big => (Number.isFinite(v) && (v === 0 ? b.s === 0 : Math.abs(v) > 1e-280 && Math.abs(v) < 1e280) ? { ...b, v } : b);
const both = (a: Big, b: Big, f: (x: number, y: number) => number) => (a.v === undefined || b.v === undefined ? NaN : f(a.v, b.v));
const times = (a: Big, b: Big): Big => ({ s: a.s * b.s, l: a.s && b.s ? a.l + b.l : -Infinity });
function plus(a: Big, b: Big): Big {
  if (!a.s) return b;
  if (!b.s) return a;
  if (a.v !== undefined && b.v !== undefined) return big(a.v + b.v);
  const [p, q] = a.l >= b.l ? [a, b] : [b, a];
  const f = 1 + p.s * q.s * Math.exp(q.l - p.l);
  return f === 0 ? { s: 0, l: -Infinity } : { s: p.s * Math.sign(f), l: p.l + Math.log(Math.abs(f)) };
}
/** `abs` stands for factorial here: series.tsx reads "n!" as abs(n), because the parser has no "!". */
export function term(node: Node): Term {
  const go = (m: Node, n: number): Big => {
    switch (m.t) {
      case 'num': return big(m.v);
      case 'const': return big(m.name === 'e' ? Math.E : Math.PI);
      case 'var': return big(n);
      case 'neg': { const a = go(m.a, n); return fits({ s: -a.s, l: a.l }, -(a.v ?? NaN)); }
      case 'fn': {
        const a = go(m.a, n);
        if (m.name === 'abs') return a.s < 0 ? { s: NaN, l: NaN } : { s: 1, l: lnGamma(small(a) + 1) };
        if (m.name === 'sqrt') return a.s < 0 ? { s: NaN, l: NaN } : { s: a.s, l: a.l / 2 };
        if (m.name === 'cbrt') return { s: a.s, l: a.l / 3 };
        if (m.name === 'exp') return { s: 1, l: small(a) };
        if (m.name === 'ln') return a.s > 0 ? big(a.l) : { s: NaN, l: NaN };
        const f = (Math as unknown as Record<string, (v: number) => number>)[m.name === 'log' ? 'log10' : m.name];
        return f ? big(f(small(a))) : { s: NaN, l: NaN };
      }
      case 'bin': {
        const [a, b] = [go(m.a, n), go(m.b, n)];
        if (m.op === '+') return fits(plus(a, b), both(a, b, (x, y) => x + y));
        if (m.op === '-') return fits(plus(a, fits({ s: -b.s, l: b.l }, -(b.v ?? NaN))), both(a, b, (x, y) => x - y));
        if (m.op === '*') return fits(times(a, b), both(a, b, (x, y) => x * y));
        if (m.op === '/') return b.s ? fits({ s: a.s * b.s, l: a.s ? a.l - b.l : -Infinity }, both(a, b, (x, y) => x / y)) : { s: NaN, l: NaN };
        const e = small(b);
        if (a.s < 0) return Number.isInteger(e) ? fits({ s: e % 2 ? -1 : 1, l: a.l * e }, both(a, b, Math.pow)) : { s: NaN, l: NaN };
        return a.s ? fits({ s: 1, l: a.l * e }, both(a, b, Math.pow)) : e > 0 ? { s: 0, l: -Infinity } : { s: NaN, l: NaN };
      }
      default: return { s: NaN, l: NaN };
    }
  };
  return (n) => go(node, n);
}

export interface Shape {
  signs: 'plus' | 'minus' | 'alternating' | 'mixed';
  /** The limit of |aₙ₊₁/aₙ|: 0, Infinity or a number. */
  ratio: number;
  /** Only when the ratio is 1: terms shrink like 1/(nᵖ (ln n)^q), times c. */
  p: number;
  q: number;
  c: number;
  geometric: boolean;
}
/** 0.33333334 → 1/3: the limit is measured, so it's a hair off. */
function snap(v: number): number {
  for (let d = 1; d <= 60; d++) { const k = Math.round(v * d); if (k && Math.abs(v * d - k) < 1e-6 * k) return k / d; }
  for (const k of [Math.E, 1 / Math.E]) if (Math.abs(v / k - 1) < 1e-6) return k;
  return v;
}
const near = (v: number, step: number, tol: number) => { const r = Math.round(v / step) * step; return Math.abs(r - v) < tol ? Number(r.toPrecision(12)) : v; };
/** What the terms do far out, or null when it can't be told. */
export function shapeOf(t: Term): Shape | null {
  const far = [1000, 1001, 1002, 1003, 1004, 1005].map(t);
  if (far.some((b) => Number.isNaN(b.s))) return null;
  if (far.every((b) => b.s === 0)) return { signs: 'plus', ratio: 0, p: 0, q: 0, c: 0, geometric: false };
  const signs = far.every((b) => b.s > 0) ? 'plus' : far.every((b) => b.s < 0) ? 'minus' : far.every((b, j) => b.s === (j % 2 ? -1 : 1) * far[0].s) ? 'alternating' : 'mixed';
  if (signs === 'mixed') return null;
  const step = (n: number) => t(n + 1).l - t(n).l;
  const [r1, r2] = [step(4000), step(8000)];
  const geometric = [1, 2, 3, 4, 5].every((n) => Math.abs(step(n) - step(3)) < 1e-12);
  if (Math.abs(r2 - r1) > 0.2) return { signs, ratio: r2 < 0 ? 0 : Infinity, p: 0, q: 0, c: 0, geometric: false };
  const l = geometric ? step(3) : 2 * r2 - r1;
  if (Math.abs(l) > 1e-5) return { signs, ratio: geometric ? Math.exp(l) : snap(Math.exp(l)), p: 0, q: 0, c: 0, geometric };
  // ln|aₙ| = ln c − p ln n − q ln ln n, from three very different n.
  const at = [1e4, 1e7, 1e10]; const y = at.map((n) => t(n).l); const [u, v] = [at.map(Math.log), at.map((n) => Math.log(Math.log(n)))];
  const [a1, b1, y1, a2, b2, y2] = [u[1] - u[0], v[1] - v[0], y[0] - y[1], u[2] - u[1], v[2] - v[1], y[1] - y[2]];
  const det = a1 * b2 - a2 * b1;
  const p = near((y1 * b2 - y2 * b1) / det, 1 / 12, 4e-3); const q = near((a1 * y2 - a2 * y1) / det, 0.5, 4e-2);
  return { signs, ratio: 1, p, q, c: Math.exp(y[2] + p * u[2] + q * v[2]), geometric };
}
export const shrinks = (s: Shape) => (s.ratio !== 1 ? s.ratio < 1 : s.p > 0 || (s.p === 0 && s.q > 0));
/** The series of |aₙ|. */
export const absolutely = (s: Shape) => (s.ratio !== 1 ? s.ratio < 1 : s.p > 1 || (s.p === 1 && s.q > 1));
export const converges = (s: Shape) => absolutely(s) || (s.signs === 'alternating' && shrinks(s));

/** About what it adds up to, or null when it's too slow to say. */
export function total(t: Term, s: Shape, from: number): number | null {
  if (!converges(s) || s.q !== 0) return null;
  const N = 20000; let sum = 0; let last = 0;
  for (let n = from; n < from + N; n++) { const v = small(t(n)); if (!Number.isFinite(v)) return null; last = v; sum += v; if (s.ratio < 1 && Math.abs(v) < 1e-17 * Math.abs(sum) && n > from + 20) return sum; }
  if (s.ratio !== 1) { const r = s.signs === 'alternating' ? -s.ratio : s.ratio; return Math.abs(last) < 1e-6 * Math.abs(sum) ? sum + (last * r) / (1 - r) : null; }
  const M = from + N;
  if (s.signs === 'alternating') return sum + small(t(M)) / 2;
  return s.p >= 1.4 ? sum + (Math.sign(last) * s.c * (M - 0.5) ** (1 - s.p)) / (s.p - 1) : null;
}
const KNOWN: [number, string][] = [[Math.PI ** 2 / 6, '{π^{2}/6}'], [Math.PI ** 2 / 12, '{π^{2}/12}'], [Math.PI ** 2 / 8, '{π^{2}/8}'], [Math.PI ** 4 / 90, '{π^{4}/90}'], [Math.PI / 4, '{π/4}'], [Math.E, 'e'], [Math.E - 1, 'e - 1'], [1 / Math.E, '{1/e}'], [1 - 1 / Math.E, '1 - {1/e}'], [Math.LN2, 'ln(2)'], [Math.E ** 2, 'e^{2}']];
export function known(v: number): string | null {
  for (const [k, m] of KNOWN) for (const s of [1, -1]) if (Math.abs(v - s * k) < 2e-8 * k) return s < 0 ? `-${m.includes(' - ') ? `(${m})` : m}` : m;
  for (let d = 1; d <= 60; d++) { const k = Math.round(v * d); if (Math.abs(k) < 2000 && Math.abs(v * d - k) < 1e-7) return d === 1 ? String(k) : `${k < 0 ? '-' : ''}{${Math.abs(k)}/${d}}`; }
  return null;
}
