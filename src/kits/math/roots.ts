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
    if (degree(p) === 2) {
      const [c, b, a] = [coef(p, 0), coef(p, 1), coef(p, 2)];
      const disc = b.mul(b).sub(a.mul(c).mul(R(4)));
      if (!disc.isNegative()) {
        const s = sqrtRational(disc);
        const two = a.mul(R(2));
        const mid = b.neg().div(two);
        const k = s.c.div(two).abs();
        for (const sign of [-1, 1] as const) out.push({ v: mid.toNumber() + sign * k.toNumber() * Math.sqrt(Number(s.r)), m: surdPair(mid, k, s.r, sign), times: 1 });
      }
    } else if (degree(p) > 2) {
      // Nothing exact left: find where it crosses, by halving.
      const lead = Math.abs(coef(p, degree(p)).toNumber());
      const reach = 1 + Math.max(...p.map((k) => Math.abs(k.toNumber()))) / lead;
      const N = 4000;
      let [a, fa] = [-reach, evalPoly(p, -reach)];
      for (let i = 1; i <= N; i++) {
        const b = -reach + (2 * reach * i) / N;
        const fb = evalPoly(p, b);
        if (fa * fb < 0) {
          let [lo, hi] = [a, b];
          for (let k = 0; k < 80; k++) {
            const mid = (lo + hi) / 2;
            if (evalPoly(p, mid) * fa > 0) lo = mid;
            else hi = mid;
          }
          out.push({ v: (lo + hi) / 2, m: String(Number(((lo + hi) / 2).toFixed(4))), times: 1 });
        }
        [a, fa] = [b, fb];
      }
    }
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
