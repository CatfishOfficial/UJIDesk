import { solveLinear } from './regression';
import { snap } from './analyze';

/**
 * Recognizes a second-degree curve from its implicit function by sampling:
 * fits g(x, y) = Ax² + Bxy + Cy² + Dx + Ey + F, checks the fit holds
 * everywhere it was not fitted, then names the curve and its features.
 */

export interface Quadric {
  A: number;
  B: number;
  C: number;
  D: number;
  E: number;
  F: number;
}

export type Conic =
  | { kind: 'circle'; h: number; k: number; r: number }
  | { kind: 'ellipse'; h: number; k: number; a: number; b: number; tilted: boolean }
  | { kind: 'parabola'; opens: 'up' | 'down' | 'left' | 'right' | 'tilted'; h: number; k: number }
  | { kind: 'hyperbola'; h: number; k: number; opens: 'sideways' | 'up and down' | 'tilted'; a?: number; b?: number }
  | { kind: 'line' }
  | { kind: 'empty' };

const FIT = [
  [-2.7, -1.9], [-1.6, 2.3], [-0.8, -0.4], [0.3, 1.7], [1.1, -2.6], [1.9, 0.6],
  [2.8, 2.2], [-2.2, 0.9], [0.7, -1.3], [-1.3, -2.8], [2.4, -0.7], [0.1, 0.2],
];
const CHECK = [[3.7, -4.1], [-4.4, 3.3], [5.2, 5.6], [-0.35, 4.9], [4.1, 0.05]];

export function fitQuadric(g: (x: number, y: number) => number): Quadric | null {
  const rows: number[][] = [];
  const rhs: number[] = [];
  for (const [x, y] of FIT) {
    const v = g(x, y);
    if (!Number.isFinite(v)) return null;
    rows.push([x * x, x * y, y * y, x, y, 1]);
    rhs.push(v);
  }
  const AtA = Array.from({ length: 6 }, (_, i) => Array.from({ length: 6 }, (_, j) => rows.reduce((s, r) => s + r[i] * r[j], 0)));
  const Atb = Array.from({ length: 6 }, (_, i) => rows.reduce((s, r, k) => s + r[i] * rhs[k], 0));
  const c = solveLinear(AtA, Atb);
  if (!c) return null;
  const [A, B, C, D, E, F] = c;
  const scale = Math.max(...c.map(Math.abs), 1e-300);
  for (const [x, y] of [...FIT, ...CHECK]) {
    const v = g(x, y);
    const fit = A * x * x + B * x * y + C * y * y + D * x + E * y + F;
    if (!Number.isFinite(v) || Math.abs(v - fit) > 1e-7 * scale * (1 + x * x + y * y)) return null;
  }
  // Scale so the biggest squared-term coefficient is 1; tidy the rest.
  const lead = [A, B, C].reduce((m, v) => (Math.abs(v) > Math.abs(m) ? v : m), 0) || [D, E].reduce((m, v) => (Math.abs(v) > Math.abs(m) ? v : m), 0) || 1;
  const t = (v: number) => {
    const s = v / lead;
    return Math.abs(s) < 1e-10 ? 0 : snap(s);
  };
  return { A: t(A), B: t(B), C: t(C), D: t(D), E: t(E), F: t(F) };
}

const near = (a: number, b: number) => Math.abs(a - b) < 1e-9 * Math.max(1, Math.abs(a), Math.abs(b));

export function classifyConic(q: Quadric): Conic {
  const { A, B, C, D, E, F } = q;
  if (A === 0 && B === 0 && C === 0) return { kind: 'line' };
  const disc = B * B - 4 * A * C;
  // Centre, where the gradient is zero (for ellipses and hyperbolas).
  const centre = () => {
    const s = solveLinear(
      [
        [2 * A, B],
        [B, 2 * C],
      ],
      [-D, -E],
    );
    return s ? { h: snap(s[0]), k: snap(s[1]) } : null;
  };
  if (Math.abs(disc) < 1e-12) {
    // Parabola: one squared term.
    if (B === 0 && C === 0 && E !== 0) {
      const h = -D / (2 * A);
      const k = -(A * h * h + D * h + F) / E;
      return { kind: 'parabola', opens: -A / E > 0 ? 'up' : 'down', h: snap(h), k: snap(k) };
    }
    if (B === 0 && A === 0 && D !== 0) {
      const k = -E / (2 * C);
      const h = -(C * k * k + E * k + F) / D;
      return { kind: 'parabola', opens: -C / D > 0 ? 'right' : 'left', h: snap(h), k: snap(k) };
    }
    if (B !== 0) return { kind: 'parabola', opens: 'tilted', h: NaN, k: NaN };
    return { kind: 'line' }; // two parallel lines, or one
  }
  const c = centre();
  if (!c) return { kind: 'empty' };
  const { h, k } = c;
  // Value of the quadratic part at the centre: Ax² + … + F = 0 becomes A(x−h)² + … = K.
  const K = -(A * h * h + B * h * k + C * k * k + D * h + E * k + F);
  if (disc < 0) {
    if (K / A <= 0) return { kind: 'empty' };
    if (B === 0 && near(A, C)) return { kind: 'circle', h, k, r: snap(Math.sqrt(K / A)) };
    if (B === 0) return { kind: 'ellipse', h, k, a: snap(Math.sqrt(K / A)), b: snap(Math.sqrt(K / C)), tilted: false };
    return { kind: 'ellipse', h, k, a: NaN, b: NaN, tilted: true };
  }
  if (Math.abs(K) < 1e-12) return { kind: 'line' }; // crossing lines
  if (B !== 0) return { kind: 'hyperbola', h, k, opens: 'tilted' };
  const sideways = K / A > 0;
  return { kind: 'hyperbola', h, k, opens: sideways ? 'sideways' : 'up and down', a: snap(Math.sqrt(Math.abs(K / A))), b: snap(Math.sqrt(Math.abs(K / C))) };
}
