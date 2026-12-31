import { Rational } from '../../math/rational';
import { fmtR, type Markup } from '../../math/markup';
import { coef, degree, evalPoly, evalPolyExact, lcmDenominators, scalePoly, trimPoly, type Poly } from '../../math/poly';
import { fmtSurd, sqrtRational } from '../../math/surd';
import { both, either, NONE, ray, type End, type Op, type SolutionSet } from './intervals';

/** Real roots of a polynomial and where it's positive or negative, exact whenever they can be. */

export interface Root extends End {
  /** Set when it's a plain fraction or whole number. */
  r?: Rational;
  /** How many times it repeats. */
  times: number;
  /** Found by zooming in, so `m` is rounded: say x ≈, not x =. */
  rough?: true;
}
const R = Rational.of;

function divisors(n: bigint): bigint[] {
  const a = n < 0n ? -n : n;
  if (a > 1_000_000n) return [1n, a];
  const out: bigint[] = [];
  for (let d = 1n; d * d <= a; d++) if (a % d === 0n) out.push(d, a / d);
  return out;
}
/** p ÷ (x − r), when r is a root. */
function peel(p: Poly, r: Rational): Poly {
  const out: Poly = [];
  let carry = Rational.ZERO;
  for (let k = degree(p); k > 0; k--) {
    carry = coef(p, k).add(carry.mul(r));
    out[k - 1] = carry;
  }
  return trimPoly(out);
}

/** (a ± b√r) as markup: 1 + √2, (3 − √5)/2. */
export function surdPair(mid: Rational, c: Rational, r: bigint, sign: 1 | -1): Markup {
  if (r === 1n) return fmtR(sign === 1 ? mid.add(c) : mid.sub(c));
  const s = sign === 1 ? '+' : '-';
  if (mid.isZero()) return `${sign === 1 ? '' : '-'}${fmtSurd({ c, r })}`;
  const d = (mid.d * c.d) / gcd(mid.d, c.d);
  const [m, k] = [mid.mul(R(d)), c.mul(R(d))];
  const top = `${fmtR(m)} ${s} ${fmtSurd({ c: k, r })}`;
  return d === 1n ? top : `{${top}/${d}}`;
}
const gcd = (a: bigint, b: bigint): bigint => (b === 0n ? (a < 0n ? -a : a) : gcd(b, a % b));

/** "x = 1/2", or "x ≈ 0.48" for one that's rounded. */
export const rootIs = (r: { m: Markup; rough?: true }, v = 'x'): Markup => `${v} ${r.rough ? '≈' : '='} ${r.m}`;
/** Four decimals, or more when it's tiny. */
export const rounded = (v: number): Markup => String(Math.abs(v) < 0.1 ? Number(v.toPrecision(4)) : Number(v.toFixed(4)));

/** Two quadratics that multiply to a quartic with whole coefficients, like x⁴ − 5x² + 6 = (x² − 2)(x² − 3). */
export function splitQuartic(p: Poly): [Poly, Poly] | null {
  const k = [0, 1, 2, 3, 4].map((j) => coef(p, j));
  if (!k.every((c) => c.isInteger() && c.abs().toNumber() < 1e6) || k[0].isZero() || k[4].isZero()) return null;
  const [E, D, C, B, A] = k.map((c) => Number(c.n));
  const parts = (n: number) => divisors(BigInt(Math.abs(n))).map(Number);
  const two = (a: number, b: number, c: number, d: number, e: number, f: number): [Poly, Poly] | null => (a * d === A && a * e + b * d === B && a * f + b * e + c * d === C && b * f + c * e === D && c * f === E ? [[R(c), R(b), R(a)], [R(f), R(e), R(d)]] : null);
  for (const a of parts(A)) {
    const d = A / a;
    for (const c0 of parts(E)) for (const c of [c0, -c0]) {
      const f = E / c;
      const det = a * f - d * c;
      // a·e + d·b = B and c·e + f·b = D.
      const bs = det ? [(a * D - c * B) / det] : Array.from({ length: 121 }, (_, j) => j - 60);
      for (const b of bs) {
        const got = Number.isInteger(b) && Number.isInteger((B - d * b) / a) ? two(a, b, c, d, (B - d * b) / a, f) : null;
        if (got) return got;
      }
    }
  }
  return null;
}

/** Real roots by number. Between two turning points a curve crosses once at most, so none are missed however close they are. */
export function numericRoots(p: Poly): { v: number; times: number }[] {
  const k = trimPoly(p).map((c) => c.toNumber());
  const f = (c: number[], x: number) => c.reduceRight((s, v) => s * x + v, 0);
  /** How big the pieces are there, for telling a touch from a near miss. */
  const size = (c: number[], x: number) => c.reduceRight((s, v) => s * Math.abs(x) + Math.abs(v), 0);
  const zero = (c: number[], x: number) => Math.abs(f(c, x)) <= 1e-13 * size(c, x);
  const find = (c: number[]): number[] => {
    const n = c.length - 1;
    if (n < 1) return [];
    if (n === 1) return [-c[0] / c[1]];
    const reach = 1 + Math.max(...c.slice(0, n).map((v) => Math.abs(v / c[n])));
    const turns = find(c.slice(1).map((v, j) => v * (j + 1)));
    const stops = [-reach, ...turns, reach];
    const out = turns.filter((x) => zero(c, x));
    for (let j = 1; j < stops.length; j++) {
      let [lo, hi] = [stops[j - 1], stops[j]];
      const up = f(c, lo);
      if (zero(c, lo) || zero(c, hi) || up * f(c, hi) > 0) continue;
      for (let s = 0; s < 200 && hi - lo > 1e-16 * Math.max(1, Math.abs(lo)); s++) {
        const mid = (lo + hi) / 2;
        if (mid === lo || mid === hi) break;
        if (f(c, mid) * up > 0) lo = mid;
        else hi = mid;
      }
      out.push((lo + hi) / 2);
    }
    return out.sort((x, y) => x - y).filter((x, j, all) => !j || x - all[j - 1] > 1e-12 * Math.max(1, Math.abs(x)));
  };
  return find(k).map((v) => {
    let [times, c] = [1, k];
    while (c.length > 2) {
      c = c.slice(1).map((q, j) => q * (j + 1));
      if (Math.abs(f(c, v)) > 1e-6 * size(c, v)) break;
      times++;
    }
    return { v, times };
  });
}

export function realRoots(poly: Poly): Root[] {
  let p = trimPoly(scalePoly(poly, R(lcmDenominators(poly))));
  const out: Root[] = [];
  const got = (r: Rational) => {
    const was = out.find((o) => o.r?.equals(r));
    if (was) was.times++;
    else out.push({ v: r.toNumber(), m: fmtR(r), r, times: 1 });
  };
  while (degree(p) > 0 && coef(p, 0).isZero()) {
    got(Rational.ZERO);
    p = trimPoly(p.slice(1));
  }
  if (degree(p) === 1) got(coef(p, 0).neg().div(coef(p, 1)));
  else if (degree(p) > 1) {
    const tries: Rational[] = [];
    for (const a of divisors(coef(p, 0).n)) for (const b of divisors(coef(p, degree(p)).n)) tries.push(R(a, b), R(-a, b));
    for (const t of tries) while (degree(p) > 0 && evalPolyExact(p, t).isZero()) {
      got(t);
      p = peel(p, t);
    }
    const quad = (q: Poly) => {
      const [c, b, a] = [coef(q, 0), coef(q, 1), coef(q, 2)];
      const disc = b.mul(b).sub(a.mul(c).mul(R(4)));
      if (disc.isNegative()) return;
      const s = sqrtRational(disc);
      const two = a.mul(R(2));
      const mid = b.neg().div(two);
      const k = s.c.div(two).abs();
      for (const sign of [-1, 1] as const) {
        const v = mid.toNumber() + sign * k.toNumber() * Math.sqrt(Number(s.r));
        const was = out.find((o) => Math.abs(o.v - v) < 1e-12);
        if (was) was.times++;
        else out.push({ v, m: surdPair(mid, k, s.r, sign), times: 1 });
      }
    };
    const halves = degree(p) === 4 ? splitQuartic(p) : null;
    if (degree(p) === 2) quad(p);
    else if (halves) halves.forEach(quad);
    else if (degree(p) > 2) for (const { v, times } of numericRoots(p)) out.push({ v, m: rounded(v), times, rough: true });
  }
  return out.sort((a, b) => a.v - b.v);
}

/** Where p(x) is <, >, ≤ or ≥ 0. */
export function whereSign(p: Poly, op: Op): SolutionSet {
  const roots = realRoots(p);
  const strict = op === '<' || op === '>';
  const want = op === '>' || op === '≥' ? 1 : -1;
  if (!roots.length) return Math.sign(evalPoly(p, 0)) === want || (!strict && evalPoly(p, 0) === 0) ? [{ a: null, b: null, ao: true, bo: true }] : NONE;
  let out: SolutionSet = NONE;
  for (let k = 0; k <= roots.length; k++) {
    const [lo, hi] = [roots[k - 1], roots[k]];
    const probe = !lo ? hi.v - 1 : !hi ? lo.v + 1 : (lo.v + hi.v) / 2;
    if (Math.sign(evalPoly(p, probe)) === want) out = either(out, both(lo ? ray(strict ? '>' : '≥', lo) : [{ a: null, b: null, ao: true, bo: true }], hi ? ray(strict ? '<' : '≤', hi) : [{ a: null, b: null, ao: true, bo: true }]));
  }
  // A root that only touches 0 still counts for ≤ and ≥.
  if (!strict) for (const r of roots) out = either(out, [{ a: r, b: r, ao: false, bo: false }]);
  return out;
}

/** Every number but these. */
export function allBut(points: End[]): SolutionSet {
  let out: SolutionSet = [{ a: null, b: null, ao: true, bo: true }];
  for (const p of points) out = both(out, either(ray('<', p), ray('>', p)));
  return out;
}
