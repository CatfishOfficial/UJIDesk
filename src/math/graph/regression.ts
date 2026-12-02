/**
 * Least-squares fitting for `y₁ ~ m x₁ + b` and friends.
 *
 * Levenberg–Marquardt with finite-difference Jacobians: a model that's linear
 * in its parameters (lines, polynomials) lands in one or two steps, and the
 * nonlinear ones (a·bˣ, a·sin(bx)) still get there from a sensible start.
 */

export interface FitResult {
  params: number[];
  sse: number;
  ok: boolean;
}

/** Solves A x = b for a small square system by Gaussian elimination with pivoting. */
export function solveLinear(A: number[][], b: number[]): number[] | null {
  const n = b.length;
  const M = A.map((row, i) => [...row, b[i]]);
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    if (Math.abs(M[p][c]) < 1e-14) return null;
    [M[c], M[p]] = [M[p], M[c]];
    for (let r = 0; r < n; r++) {
      if (r === c) continue;
      const f = M[r][c] / M[c][c];
      for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k];
    }
  }
  return M.map((row, i) => row[n] / row[i]);
}

/**
 * Minimizes Σ residual(p)ᵢ². `residuals` returns one value per data point;
 * non-finite ones are skipped (a blank table cell shouldn't sink the fit).
 */
export function fitLeastSquares(residuals: (p: number[]) => number[], start: number[]): FitResult {
  const m = start.length;
  const sseOf = (r: number[]) => r.reduce((a, v) => (Number.isFinite(v) ? a + v * v : a), 0);
  let p = [...start];
  let r = residuals(p);
  let sse = sseOf(r);
  if (!Number.isFinite(sse)) return { params: p, sse, ok: false };
  let lambda = 1e-3;
  for (let iter = 0; iter < 200; iter++) {
    // Jacobian by forward differences.
    const J: number[][] = r.map(() => new Array(m).fill(0));
    for (let k = 0; k < m; k++) {
      const h = 1e-7 * Math.max(1, Math.abs(p[k]));
      const q = [...p];
      q[k] += h;
      const rq = residuals(q);
      for (let i = 0; i < r.length; i++) J[i][k] = (rq[i] - r[i]) / h;
    }
    const JtJ = Array.from({ length: m }, () => new Array(m).fill(0));
    const Jtr = new Array(m).fill(0);
    for (let i = 0; i < r.length; i++) {
      if (!Number.isFinite(r[i]) || J[i].some((v) => !Number.isFinite(v))) continue;
      for (let a = 0; a < m; a++) {
        Jtr[a] += J[i][a] * r[i];
        for (let b = 0; b < m; b++) JtJ[a][b] += J[i][a] * J[i][b];
      }
    }
    let improved = false;
    for (let tries = 0; tries < 12; tries++) {
      const A = JtJ.map((row, a) => row.map((v, b) => (a === b ? v + lambda * (v || 1e-12) : v)));
      const step = solveLinear(A, Jtr.map((v) => -v));
      if (!step) {
        lambda *= 10;
        continue;
      }
      const q = p.map((v, k) => v + step[k]);
      const rq = residuals(q);
      const s2 = sseOf(rq);
      if (Number.isFinite(s2) && s2 <= sse) {
        const gain = sse - s2;
        p = q;
        r = rq;
        sse = s2;
        lambda = Math.max(lambda / 10, 1e-12);
        improved = true;
        if (gain <= 1e-15 * Math.max(1, sse)) return { params: p, sse, ok: true };
        break;
      }
      lambda *= 10;
    }
    if (!improved) break;
  }
  return { params: p, sse, ok: Number.isFinite(sse) };
}

/** r²: how much of the spread in the data the model explains. */
export function rSquared(observed: number[], sse: number): number {
  const ys = observed.filter(Number.isFinite);
  if (ys.length < 2) return NaN;
  const mean = ys.reduce((a, b) => a + b, 0) / ys.length;
  const sst = ys.reduce((a, y) => a + (y - mean) ** 2, 0);
  return sst === 0 ? (sse === 0 ? 1 : NaN) : 1 - sse / sst;
}
