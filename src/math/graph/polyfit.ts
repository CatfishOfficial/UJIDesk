import { squareFree } from '../surd';
import { solveLinear } from './regression';
import type { Node } from './parse';

/**
 * Polynomials and rational functions read off a curve: exact roots (rational
 * ones by the rational root theorem, the rest numerically), factored forms,
 * and for P(x)/Q(x) the holes, vertical asymptotes and end behaviour.
 *
 * Coefficient arrays run low → high: [c₀, c₁, c₂] is c₀ + c₁x + c₂x².
 */

export type Coeffs = number[];

// ─── Small helpers ──────────────────────────────────────────────────

/** p/q with a small q, when v is (very nearly) one. */
export function fraction(v: number): [number, number] | null {
  if (!Number.isFinite(v)) return null;
  for (let q = 1; q <= 64; q++) {
    const p = Math.round(v * q);
    if (Math.abs(p / q - v) < 1e-9 * Math.max(1, Math.abs(v))) return [p, q];
  }
  return null;
}

export const evalP = (c: Coeffs, x: number) => {
  let s = 0;
  for (let k = c.length - 1; k >= 0; k--) s = s * x + c[k];
  return s;
};

export const derivP = (c: Coeffs): Coeffs => (c.length <= 1 ? [0] : c.slice(1).map((v, k) => v * (k + 1)));

export function trimP(c: Coeffs): Coeffs {
  const t = [...c];
  while (t.length > 1 && t[t.length - 1] === 0) t.pop();
  return t;
}

export const degreeP = (c: Coeffs) => trimP(c).length - 1;

/** Long division: P = quotient·Q + remainder. */
export function divideP(P: Coeffs, Q: Coeffs): { quotient: Coeffs; remainder: Coeffs } {
  const q = trimP(Q);
  const r = [...trimP(P)];
  const dq = q.length - 1;
  if (r.length - 1 < dq) return { quotient: [0], remainder: r };
  const out = new Array(r.length - dq).fill(0);
  for (let k = r.length - 1; k >= dq; k--) {
    const f = r[k] / q[dq];
    out[k - dq] = f;
    for (let j = 0; j <= dq; j++) r[k - dq + j] -= f * q[j];
  }
  return { quotient: out, remainder: trimP(r.slice(0, dq).map((v) => (Math.abs(v) < 1e-12 ? 0 : v))) };
}

const bigAbs = (v: bigint) => (v < 0n ? -v : v);
const gcdB = (a: bigint, b: bigint): bigint => {
  a = bigAbs(a);
  b = bigAbs(b);
  while (b) [a, b] = [b, a % b];
  return a;
};

/** Every coefficient as a whole number (scaled by a common factor), when they're all fractions. */
function toIntegers(c: Coeffs): { I: bigint[]; scale: bigint } | null {
  const fr = c.map(fraction);
  if (fr.some((f) => !f)) return null;
  let L = 1n;
  for (const f of fr) {
    const q = BigInt(f![1]);
    L = (L / gcdB(L, q)) * q;
  }
  return { I: fr.map((f) => (BigInt(f![0]) * L) / BigInt(f![1])), scale: L };
}

function divisors(n: bigint): bigint[] {
  n = bigAbs(n);
  const out: bigint[] = [];
  for (let d = 1n; d * d <= n; d++) {
    if (n % d === 0n) {
      out.push(d);
      if (d * d !== n) out.push(n / d);
    }
  }
  return out;
}

/** Σ aₖ pᵏ q⁽ⁿ⁻ᵏ⁾: zero exactly when p/q is a root. */
function evalAt(I: bigint[], p: bigint, q: bigint): bigint {
  const n = I.length - 1;
  let s = 0n;
  for (let k = 0; k <= n; k++) s += I[k] * p ** BigInt(k) * q ** BigInt(n - k);
  return s;
}

/** I(x) / (qx − p), exactly. */
function divideRoot(I: bigint[], p: bigint, q: bigint): bigint[] | null {
  const n = I.length - 1;
  const s = new Array<bigint>(n).fill(0n);
  let carry = I[n];
  for (let k = n - 1; k >= 0; k--) {
    if (carry % q !== 0n) return null;
    s[k] = carry / q;
    carry = I[k] + p * s[k];
  }
  return carry === 0n ? s : null;
}

// ─── Numeric roots ──────────────────────────────────────────────────

/** All complex roots (Durand–Kerner), as [re, im]. */
function complexRoots(c: Coeffs): [number, number][] {
  const n = c.length - 1;
  if (n < 1) return [];
  const a = c.map((v) => v / c[n]);
  const R = 1 + Math.max(...a.slice(0, n).map(Math.abs));
  const z: [number, number][] = Array.from({ length: n }, (_, k) => {
    const ang = (2 * Math.PI * k) / n + 0.4;
    return [R * Math.cos(ang), R * Math.sin(ang)];
  });
  for (let it = 0; it < 2000; it++) {
    let delta = 0;
    for (let k = 0; k < n; k++) {
      // p(z) by Horner, over the complex numbers.
      let pr = 1;
      let pi = 0;
      for (let j = n - 1; j >= 0; j--) {
        const nr = pr * z[k][0] - pi * z[k][1] + a[j];
        pi = pr * z[k][1] + pi * z[k][0];
        pr = nr;
      }
      let dr = 1;
      let di = 0;
      for (let j = 0; j < n; j++) {
        if (j === k) continue;
        const xr = z[k][0] - z[j][0];
        const xi = z[k][1] - z[j][1];
        const nr = dr * xr - di * xi;
        di = dr * xi + di * xr;
        dr = nr;
      }
      const den = dr * dr + di * di || 1e-300;
      const sr = (pr * dr + pi * di) / den;
      const si = (pi * dr - pr * di) / den;
      z[k] = [z[k][0] - sr, z[k][1] - si];
      delta = Math.max(delta, Math.hypot(sr, si));
    }
    if (delta < 1e-15 * R) break;
  }
  return z;
}

export interface Root {
  x: number;
  mult: number;
  /** Exact value as markup ({1/2}, {3 + √{5}/2}), when known. */
  exact?: string;
}

/** Real roots with multiplicity, found numerically (used for what the exact pass leaves). */
function numericRealRoots(c: Coeffs): Root[] {
  const t = trimP(c);
  if (t.length < 2) return [];
  const reals = complexRoots(t)
    .filter(([re, im]) => Math.abs(im) <= 1e-6 * (1 + Math.abs(re)))
    .map(([re]) => re)
    .sort((p, q) => p - q);
  const out: Root[] = [];
  for (const x of reals) {
    const last = out[out.length - 1];
    if (last && Math.abs(x - last.x) <= 1e-4 * (1 + Math.abs(x))) {
      last.x = (last.x * last.mult + x) / (last.mult + 1);
      last.mult++;
    } else out.push({ x, mult: 1 });
  }
  // Polish each on the derivative that has it as a simple root.
  for (const r of out) {
    let d = t;
    for (let k = 1; k < r.mult; k++) d = derivP(d);
    const dd = derivP(d);
    for (let i = 0; i < 30; i++) {
      const fx = evalP(d, r.x);
      const g = evalP(dd, r.x);
      if (!g) break;
      const step = fx / g;
      r.x -= step;
      if (Math.abs(step) < 1e-15 * (1 + Math.abs(r.x))) break;
    }
    if (Math.abs(r.x) < 1e-12) r.x = 0;
  }
  return out;
}

// ─── Exact factoring ────────────────────────────────────────────────

const fracMarkup = (p: bigint, q: bigint) => (q === 1n ? `${p}` : `${p < 0n ? '-' : ''}{${bigAbs(p)}/${q}}`);

/** a_n xⁿ + … + a₀ as markup. */
export function polyMarkup(c: Coeffs, v = 'x'): string {
  let out = '';
  for (let d = c.length - 1; d >= 0; d--) {
    const a = c[d];
    if (!a) continue;
    const mag = Math.abs(a);
    const f = fraction(mag);
    const num = f ? (f[1] === 1 ? `${f[0]}` : `{${f[0]}/${f[1]}}`) : `${+mag.toPrecision(6)}`;
    const coef = d > 0 && mag === 1 ? '' : num;
    const term = `${coef}${d > 0 ? v : ''}${d > 1 ? `^${d >= 10 ? `{${d}}` : d}` : ''}`;
    out += out ? (a < 0 ? ' - ' : ' + ') + term : (a < 0 ? '-' : '') + term;
  }
  return out || '0';
}

export interface Factoring {
  /** Real roots, left to right, with multiplicity. */
  roots: Root[];
  /** The factored form as markup, when at least one factor came out exactly. */
  factored?: string;
}

/** Real roots (exact where possible) and a factored form of a polynomial. */
export function factorP(c: Coeffs): Factoring {
  const t = trimP(c);
  const n = t.length - 1;
  if (n < 1) return { roots: [] };
  const ints = toIntegers(t);
  if (!ints) return { roots: numericRealRoots(t) };
  let I = ints.I;
  const roots: Root[] = [];
  const factors: string[] = [];
  // x = 0, as many times as it goes.
  let zeros = 0;
  while (I.length > 1 && I[0] === 0n) {
    I = I.slice(1);
    zeros++;
  }
  if (zeros) {
    roots.push({ x: 0, mult: zeros, exact: '0' });
    factors.push(zeros === 1 ? 'x' : `x^${zeros}`);
  }
  // Rational roots p/q: p divides the constant, q the leading coefficient.
  const a0 = I[0];
  const an = I[I.length - 1];
  if (I.length > 1 && bigAbs(a0) <= 10_000_000n && bigAbs(an) <= 10_000_000n) {
    const cands: [bigint, bigint][] = [];
    for (const p of divisors(a0)) for (const q of divisors(an)) if (gcdB(p, q) === 1n) cands.push([p, q], [-p, q]);
    cands.sort((u, w) => Number(u[0]) / Number(u[1]) - Number(w[0]) / Number(w[1]));
    for (const [p, q] of cands) {
      let mult = 0;
      while (I.length > 1 && evalAt(I, p, q) === 0n) {
        const next = divideRoot(I, p, q);
        if (!next) break;
        I = next;
        mult++;
      }
      if (!mult) continue;
      roots.push({ x: Number(p) / Number(q), mult, exact: fracMarkup(p, q) });
      const lin = `(${q === 1n ? '' : q}x ${p > 0n ? '-' : '+'} ${bigAbs(p)})`;
      factors.push(mult === 1 ? lin : `${lin}^${mult}`);
    }
  }
  // What's left has no rational roots.
  const restDeg = I.length - 1;
  if (restDeg === 2) {
    const [cc, b, a] = I;
    const D = b * b - 4n * a * cc;
    if (D > 0n) {
      const { k, r } = squareFree(D);
      const twoA = 2n * a;
      const g = gcdB(gcdB(b, k), twoA);
      const sgn = twoA < 0n ? -1n : 1n;
      const top = (-b / g) * sgn;
      const kk = k / g;
      const den = bigAbs(twoA / g);
      const rad = `${kk === 1n ? '' : kk}√{${r}}`;
      const body = top === 0n ? `±${rad}` : `${top} ± ${rad}`;
      const exact = den === 1n ? body : `{${body}/${den}}`;
      const s = Math.sqrt(Number(D));
      for (const x of [(-Number(b) - s) / Number(twoA), (-Number(b) + s) / Number(twoA)].sort((p, q) => p - q)) roots.push({ x, mult: 1, exact });
    }
  } else if (restDeg >= 1) roots.push(...numericRealRoots(I.map(Number)));
  roots.sort((p, q) => p.x - q.x);

  if (!factors.length) return { roots };
  // Pull the rest's common factor and sign into the constant out front.
  let g = 0n;
  for (const v of I) g = gcdB(g, v);
  if (I[I.length - 1] < 0n) g = -g;
  const rest = I.map((v) => Number(v / g));
  let num = g;
  let den = ints.scale;
  const h = gcdB(num, den);
  num /= h;
  den /= h;
  const lead = den === 1n && bigAbs(num) === 1n ? (num < 0n ? '-' : '') : fracMarkup(num, den);
  const restText = rest.length > 1 ? `(${polyMarkup(rest)})` : '';
  return { roots, factored: `${lead}${factors.join('')}${restText}` };
}

// ─── Rational functions ─────────────────────────────────────────────

const SAMPLE = [0.37, -0.81, 1.53, -1.29, 2.17, -2.61, 0.93, -0.12, 3.07, -3.43, 1.71, -1.77, 2.71, -2.23, 3.61, -3.97, 0.61, -0.47, 1.23, -0.97, 4.13, -4.37];
const CHECK = [0.71, -1.41, 2.47, -3.19, 4.51, -0.29, 5.3, -5.7, 0.19, -2.89];
const close = (a: number, b: number) => Math.abs(a - b) <= 1e-7 * (1 + Math.abs(a) + Math.abs(b));

const tidyAll = (c: Coeffs) =>
  c.map((v) => {
    const f = fraction(v);
    // `|| 0` turns −0 into 0.
    return (f ? f[0] / f[1] : Math.abs(v) < 1e-11 ? 0 : v) || 0;
  });

/**
 * The lowest-degree P(x)/Q(x) (Q's leading coefficient 1) that matches f, by
 * rational interpolation. Lowest degree means common factors have cancelled:
 * a hole leaves no trace here.
 */
export function rationalOf(f: (x: number) => number): { P: Coeffs; Q: Coeffs } | null {
  const pts = SAMPLE.map((x) => [x, f(x)]).filter(([, y]) => Number.isFinite(y));
  const checks = CHECK.map((x) => [x, f(x)]).filter(([, y]) => Number.isFinite(y));
  if (checks.length < 5) return null;
  for (let total = 1; total <= 14; total++) {
    for (let n = 1; n <= Math.min(6, total); n++) {
      const m = total - n;
      if (m > 8) continue;
      const unknowns = m + 1 + n;
      if (pts.length < unknowns) continue;
      // Σ pₖxᵏ − y Σ_{k<n} qₖxᵏ = y xⁿ
      const A = pts.slice(0, unknowns).map(([x, y]) => [...Array.from({ length: m + 1 }, (_, k) => x ** k), ...Array.from({ length: n }, (_, k) => -y * x ** k)]);
      const b = pts.slice(0, unknowns).map(([x, y]) => y * x ** n);
      const sol = solveLinear(A, b);
      if (!sol) continue;
      const P = sol.slice(0, m + 1);
      const Q = [...sol.slice(m + 1), 1];
      const fits = (p: Coeffs, q: Coeffs) => checks.every(([x, y]) => close(y, evalP(p, x) / evalP(q, x)));
      if (!fits(P, Q)) continue;
      const tP = tidyAll(P);
      const tQ = tidyAll(Q);
      return fits(tP, tQ) ? { P: trimP(tP), Q: trimP(tQ) } : { P: trimP(P), Q: trimP(Q) };
    }
  }
  return null;
}

/** A polynomial through f at points away from the integers (so a hole at x = 1 doesn't stop it). */
function polyAvoiding(f: (x: number) => number, maxDeg = 10): Coeffs | null {
  const pts = SAMPLE.map((x) => [x, f(x)]).filter(([, y]) => Number.isFinite(y));
  const checks = CHECK.map((x) => [x, f(x)]).filter(([, y]) => Number.isFinite(y));
  if (checks.length < 5) return null;
  for (let d = 0; d <= maxDeg && d < pts.length; d++) {
    const use = pts.slice(0, d + 1);
    const c = solveLinear(use.map(([x]) => Array.from({ length: d + 1 }, (_, k) => x ** k)), use.map(([, y]) => y));
    if (!c) continue;
    if (checks.every(([x, y]) => close(y, evalP(c, x)))) {
      const t = tidyAll(c);
      return trimP(checks.every(([x, y]) => close(y, evalP(t, x))) ? t : c);
    }
  }
  return null;
}

/** Evaluates a tree that's only numbers, x and + − × ÷ ^; null for anything else (a slider, a function). */
function evalPlain(n: Node, x: number): number | null {
  switch (n.t) {
    case 'num':
      return n.v;
    case 'var':
      return n.name === 'x' ? x : n.name === 'π' ? Math.PI : n.name === 'e' ? Math.E : null;
    case 'neg': {
      const a = evalPlain(n.a, x);
      return a === null ? null : -a;
    }
    case 'bin': {
      const a = evalPlain(n.a, x);
      const b = evalPlain(n.b, x);
      if (a === null || b === null) return null;
      return n.op === '+' ? a + b : n.op === '-' ? a - b : n.op === '*' ? a * b : n.op === '/' ? a / b : a ** b;
    }
    default:
      return null;
  }
}

/** Every denominator in a tree that's a polynomial in x with plain numbers. */
function denominators(n: Node, out: Node[] = []): Node[] {
  if (n.t === 'bin') {
    if (n.op === '/') out.push(n.b);
    denominators(n.a, out);
    denominators(n.b, out);
  } else if (n.t === 'neg') denominators(n.a, out);
  return out;
}

/** Just the holes, for drawing on every curve (selected or not); a curve with no division typed has none. */
export function holesOf(f: (x: number) => number, node?: Node): RationalInfo['holes'] {
  if (!node || !denominators(node).length) return [];
  return analyzeRational(f, node)?.holes ?? [];
}

export interface RationalInfo {
  /** Reduced: top and bottom with no common factor. Q is [1] for a polynomial with holes. */
  P: Coeffs;
  Q: Coeffs;
  poles: Root[];
  holes: { x: number; y: number; exact?: string }[];
  zeros: Root[];
  /** Far out: y = c (horizontal), y = mx + b (slant), or another polynomial. */
  asymptote: { kind: 'horizontal'; y: number } | { kind: 'slant'; m: number; b: number } | { kind: 'curve'; q: Coeffs };
}

/**
 * A rational function's anatomy, or null when f isn't one. Holes need the
 * typed expression (`node`): they're where its own denominator is 0 but the
 * reduced one isn't.
 */
export function analyzeRational(f: (x: number) => number, node?: Node): RationalInfo | null {
  let rat = rationalOf(f);
  if (!rat) {
    const p = polyAvoiding(f);
    if (!p) return null;
    rat = { P: p, Q: [1] };
  }
  const { P, Q } = rat;
  // Holes: zeros of the typed denominators where the reduced function is fine.
  const holes: RationalInfo['holes'] = [];
  for (const den of node ? denominators(node) : []) {
    if (evalPlain(den, 0.5) === null) continue;
    const dc = polyAvoiding((x) => evalPlain(den, x) ?? NaN, 8);
    if (!dc || dc.length < 2) continue;
    for (const r of factorP(dc).roots) {
      if (holes.some((h) => close(h.x, r.x))) continue;
      const q = evalP(Q, r.x);
      if (Math.abs(q) < 1e-9 || Number.isFinite(f(r.x))) continue;
      holes.push({ x: r.x, y: evalP(P, r.x) / q, exact: r.exact });
    }
  }
  if (Q.length < 2 && !holes.length) return null;
  const poles = Q.length > 1 ? factorP(Q).roots : [];
  const zeros = factorP(P).roots.filter((z) => !holes.some((h) => close(h.x, z.x)));
  const { quotient } = divideP(P, Q);
  const qd = trimP(quotient);
  const asymptote: RationalInfo['asymptote'] =
    degreeP(P) < degreeP(Q) ? { kind: 'horizontal', y: 0 } : qd.length === 1 ? { kind: 'horizontal', y: qd[0] } : qd.length === 2 ? { kind: 'slant', m: qd[1], b: qd[0] } : { kind: 'curve', q: qd };
  holes.sort((p, q) => p.x - q.x);
  return { P, Q, poles, holes, zeros, asymptote };
}

/** Top and bottom scaled to whole numbers with no common factor, for showing as a fraction. */
export function wholeFraction(P: Coeffs, Q: Coeffs): { P: Coeffs; Q: Coeffs } {
  const ip = toIntegers(P);
  const iq = toIntegers(Q);
  if (!ip || !iq) return { P, Q };
  let L = ip.scale;
  L = (L / gcdB(L, iq.scale)) * iq.scale;
  const top = ip.I.map((v) => (v * L) / ip.scale);
  const bot = iq.I.map((v) => (v * L) / iq.scale);
  let g = 0n;
  for (const v of [...top, ...bot]) g = gcdB(g, v);
  if (bot[bot.length - 1] < 0n) g = -g;
  return { P: top.map((v) => Number(v / g)), Q: bot.map((v) => Number(v / g)) };
}
