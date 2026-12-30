/** Areas under the usual curves (normal, t, chi-square), their inverses, and exact counts. */

const LANCZOS = [676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7];
export function lnGamma(z: number): number {
  if (z < 0.5) return Math.log(Math.PI / Math.abs(Math.sin(Math.PI * z))) - lnGamma(1 - z);
  z -= 1;
  let x = 0.99999999999980993;
  LANCZOS.forEach((g, i) => (x += g / (z + i + 1)));
  const t = z + LANCZOS.length - 0.5;
  return 0.5 * Math.log(2 * Math.PI) + (z + 0.5) * Math.log(t) - t + Math.log(x);
}

/** The lower incomplete gamma function, as a share of the whole. */
export function gammaP(a: number, x: number): number {
  // So far out that nothing's left (and the working below would overflow).
  if (x > 1e6 && x > a * 20) return 1;
  if (x <= 0) return 0;
  const front = Math.exp(-x + a * Math.log(x) - lnGamma(a));
  if (x < a + 1) {
    let sum = 1 / a;
    let term = sum;
    for (let k = 1; k < 1000 && Math.abs(term) > sum * 1e-16; k++) sum += term *= x / (a + k);
    return sum * front;
  }
  // Continued fraction for the upper tail (Lentz).
  let b = x + 1 - a;
  let c = 1e300;
  let d = 1 / b;
  let h = d;
  for (let k = 1; k < 1000; k++) {
    const an = -k * (k - a);
    b += 2;
    d = 1 / (an * d + b || 1e-300);
    c = b + an / c || 1e-300;
    const del = d * c;
    h *= del;
    if (Math.abs(del - 1) < 1e-16) break;
  }
  return 1 - front * h;
}

export const normPdf = (z: number) => Math.exp(-z * z / 2) / Math.sqrt(2 * Math.PI);
/** Area to the left of z. */
export const normCdf = (z: number): number => (z === 0 ? 0.5 : z > 0 ? 0.5 + gammaP(0.5, z * z / 2) / 2 : 0.5 - gammaP(0.5, z * z / 2) / 2);

/** Undoes an increasing function by halving. */
function undo(f: (x: number) => number, p: number, lo: number, hi: number): number {
  for (let k = 0; k < 200 && hi - lo > 1e-13 * Math.max(1, Math.abs(lo)); k++) {
    const mid = (lo + hi) / 2;
    if (f(mid) < p) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}
/** The z with this much area to its left. */
export const normInv = (p: number) => (p <= 0 ? -Infinity : p >= 1 ? Infinity : undo(normCdf, p, -40, 40));

/** The incomplete beta function, as a share of the whole. */
export function betaI(a: number, b: number, x: number): number {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  if (x > (a + 1) / (a + b + 2)) return 1 - betaI(b, a, 1 - x);
  const front = Math.exp(lnGamma(a + b) - lnGamma(a) - lnGamma(b) + a * Math.log(x) + b * Math.log(1 - x)) / a;
  let c = 1;
  let d = 1 - ((a + b) * x) / (a + 1) || 1e-300;
  d = 1 / d;
  let h = d;
  for (let m = 1; m < 1000; m++) {
    let an = (m * (b - m) * x) / ((a + 2 * m - 1) * (a + 2 * m));
    d = 1 / (1 + an * d || 1e-300);
    c = 1 + an / c || 1e-300;
    h *= d * c;
    an = (-(a + m) * (a + b + m) * x) / ((a + 2 * m) * (a + 2 * m + 1));
    d = 1 / (1 + an * d || 1e-300);
    c = 1 + an / c || 1e-300;
    const del = d * c;
    h *= del;
    if (Math.abs(del - 1) < 1e-15) break;
  }
  return front * h;
}
export const tPdf = (t: number, df: number) => Math.exp(lnGamma((df + 1) / 2) - lnGamma(df / 2)) / Math.sqrt(df * Math.PI) * (1 + (t * t) / df) ** (-(df + 1) / 2);
export const tCdf = (t: number, df: number) => { const tail = betaI(df / 2, 0.5, df / (df + t * t)) / 2; return t > 0 ? 1 - tail : tail; };
export const tInv = (p: number, df: number) => (Math.abs(p - 0.5) < 1e-15 ? 0 : undo((t) => tCdf(t, df), p, -2000, 2000));
export const chiCdf = (x: number, df: number) => gammaP(df / 2, x / 2);
export const chiPdf = (x: number, df: number) => (x <= 0 ? 0 : Math.exp((df / 2 - 1) * Math.log(x) - x / 2 - (df / 2) * Math.log(2) - lnGamma(df / 2)));

// ─── Counting ──────────────────────────────────────────────────────────

export const factorial = (n: number): bigint => {
  let out = 1n;
  for (let k = 2n; k <= BigInt(n); k++) out *= k;
  return out;
};
export const choose = (n: number, r: number): bigint => {
  if (r < 0 || r > n) return 0n;
  r = Math.min(r, n - r);
  let out = 1n;
  for (let k = 1; k <= r; k++) out = (out * BigInt(n - r + k)) / BigInt(k);
  return out;
};
/** P(X = k) for n tries, each with chance p. */
export function binomPmf(n: number, k: number, p: number): number {
  if (k < 0 || k > n) return 0;
  if (p === 0) return k === 0 ? 1 : 0;
  if (p === 1) return k === n ? 1 : 0;
  return Math.exp(lnGamma(n + 1) - lnGamma(k + 1) - lnGamma(n - k + 1) + k * Math.log(p) + (n - k) * Math.log(1 - p));
}
/** 1,234,567 with thin spaces, exact. */
export const bigText = (v: bigint) => v.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
