import { evaluate, formatNumber, parseExpression, type AngleMode } from './expression';
import { parseLinearExpression } from './linear';
import { fmtR, type Markup } from './markup';

/**
 * One calculator line: the value, and the exact answer when there is one.
 * Plain arithmetic is worked out exactly (1/3 + 1/6 → 0.5 and "1/2"). Anything
 * else (sin, roots, factorials, powers of π) is checked against the simple
 * exact forms a student would write: a fraction, a fraction under a square
 * root, or a fraction of π (sin(30) → 1/2, cos(30) → √3/2, asin(1/2) in
 * radians → π/6). Shared by the Calculator window and the terminal's `calc`,
 * so both answer the same way.
 */
export function compute(expr: string, angle: AngleMode = 'deg'): { value: string; exact: string | null } | { error: string } {
  try {
    const node = parseExpression(expr);
    const v = evaluate(node, 0, angle);
    let exact: string | null = null;
    const lin = parseLinearExpression(expr.replace(/%/g, '/100'));
    // A huge bottom means a long decimal was typed (often a previous answer, 0.333333333333): look for the simple fraction it stands for instead.
    if (lin.ok && lin.value.x.isZero() && lin.value.y.isZero() && lin.value.c.d <= 1_000_000n) exact = lin.value.c.isInteger() ? null : fmtR(lin.value.c);
    else exact = exactForm(v);
    return { value: formatNumber(v), exact };
  } catch (e) {
    return { error: (e as Error).message };
  }
}

/** The closest fraction p/q (q ≤ maxQ) to a positive x, if it's within tol: continued fractions, like a TI's ►Frac. */
function fractionNear(x: number, maxQ: number, tol: number): [number, number] | null {
  let [h0, h1, k0, k1] = [0, 1, 1, 0];
  let r = x;
  for (let i = 0; i < 40; i++) {
    const a = Math.floor(r);
    const h2 = a * h1 + h0;
    const k2 = a * k1 + k0;
    if (k2 > maxQ) break;
    [h0, h1, k0, k1] = [h1, h2, k1, k2];
    if (Math.abs(x - h1 / k1) <= tol) return [h1, k1];
    const f = r - a;
    if (f < 1e-12) break;
    r = 1 / f;
  }
  return null;
}

const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : Math.abs(a));
/** num/den as markup: stacked unless den is 1. */
const over = (num: string, den: number): Markup => (den === 1 ? num : `{${num}/${den}}`);

/**
 * A simple exact form for a computed value, or null. The bottoms are kept
 * small (and the match tight) so a value that only happens to be close to a
 * fraction isn't passed off as one. Whole numbers need no exact form.
 */
export function exactForm(v: number): Markup | null {
  if (!Number.isFinite(v) || Number.isInteger(v) || Math.abs(v) > 1e6) return null;
  const sign = v < 0 ? '-' : '';
  const x = Math.abs(v);
  const tol = 1e-10 * Math.max(1, x);
  // A fraction: 0.5 → 1/2.
  const fr = fractionNear(x, 1000, tol);
  if (fr) return fr[1] === 1 ? null : `${sign}${over(String(fr[0]), fr[1])}`;
  // A fraction under a root: its square is a fraction. √(p/q) = √(pq)/q, then square factors come out.
  const sq = fractionNear(x * x, 1000, 1e-10 * Math.max(1, x * x));
  if (sq && sq[0] * sq[1] <= 1e7) {
    let m = sq[0] * sq[1];
    let k = 1;
    for (let f = 2; f * f <= m; f++) {
      while (m % (f * f) === 0) {
        m /= f * f;
        k *= f;
      }
    }
    if (m > 1) {
      const g = gcd(k, sq[1]);
      const top = `${k / g === 1 ? '' : k / g}√{${m}}`;
      return `${sign}${over(top, sq[1] / g)}`;
    }
  }
  // A fraction of π: asin(1/2) in radians → π/6.
  const pi = fractionNear(x / Math.PI, 100, tol / Math.PI);
  if (pi && pi[0] <= 1000) return `${sign}${over(`${pi[0] === 1 ? '' : pi[0]}π`, pi[1])}`;
  return null;
}
