import type { Vec } from '../chem/vsepr';

/**
 * Turning the 3D molecule: its orientation is a rotation matrix (row-major,
 * model → view; view x right, y up, z toward the viewer), so it can tumble
 * any way a drag pushes it instead of only spinning on a turntable.
 */

export type Mat3 = number[];

const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec, b: Vec): Vec => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const sub = (a: Vec, b: Vec): Vec => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const scale = (a: Vec, k: number): Vec => [a[0] * k, a[1] * k, a[2] * k];
const len = (a: Vec) => Math.hypot(a[0], a[1], a[2]);
const unit = (a: Vec): Vec => scale(a, 1 / (len(a) || 1));

export function applyMat(m: Mat3, p: Vec): Vec {
  return [m[0] * p[0] + m[1] * p[1] + m[2] * p[2], m[3] * p[0] + m[4] * p[1] + m[5] * p[2], m[6] * p[0] + m[7] * p[1] + m[8] * p[2]];
}

export function mulMat(a: Mat3, b: Mat3): Mat3 {
  const out: Mat3 = new Array(9);
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) out[r * 3 + c] = a[r * 3] * b[c] + a[r * 3 + 1] * b[3 + c] + a[r * 3 + 2] * b[6 + c];
  return out;
}

/** A turn of |v| radians about the direction of v (Rodrigues). */
export function turnMat(v: Vec): Mat3 {
  const t = len(v);
  if (t < 1e-12) return [1, 0, 0, 0, 1, 0, 0, 0, 1];
  const [x, y, z] = scale(v, 1 / t);
  const c = Math.cos(t);
  const s = Math.sin(t);
  const C = 1 - c;
  return [c + x * x * C, x * y * C - z * s, x * z * C + y * s, y * x * C + z * s, c + y * y * C, y * z * C - x * s, z * x * C - y * s, z * y * C + x * s, c + z * z * C];
}

/** Turns an orientation by v (a turn about a view-space axis). */
export const turnBy = (m: Mat3, v: Vec): Mat3 => mulMat(turnMat(v), m);

/** The old yaw-then-pitch view as a matrix, so the first look doesn't change. */
export function fromYawPitch(yaw: number, pitch: number): Mat3 {
  return mulMat(turnMat([pitch, 0, 0]), turnMat([0, yaw, 0]));
}

/** The view-space turn for a drag of (dx, dy) screen pixels (y down): the near side follows the pointer. */
export const dragTurn = (dx: number, dy: number, perPixel = 0.01): Vec => [dy * perPixel, dx * perPixel, 0];

/** Puts rounding drift back into a true rotation. */
export function orthonormalize(m: Mat3): Mat3 {
  const r0 = unit([m[0], m[1], m[2]]);
  const r1raw: Vec = [m[3], m[4], m[5]];
  const r1 = unit(sub(r1raw, scale(r0, dot(r1raw, r0))));
  const r2 = cross(r0, r1);
  return [...r0, ...r1, ...r2];
}

/**
 * Which way a double or triple bond's tubes sit side by side: at right angles
 * to the bond, in the plane of a neighbouring atom where there is one (as in
 * a model kit), otherwise any fixed side.
 */
export function sideOf(positions: Vec[], bonds: { a: number; b: number }[], a: number, b: number): Vec {
  const d = unit(sub(positions[b], positions[a]));
  for (const [x, y] of [
    [a, b],
    [b, a],
  ]) {
    for (const bond of bonds) {
      const n = bond.a === x && bond.b !== y ? bond.b : bond.b === x && bond.a !== y ? bond.a : -1;
      if (n < 0) continue;
      const v = sub(positions[n], positions[x]);
      const perp = sub(v, scale(d, dot(v, d)));
      if (len(perp) > 0.05) return unit(perp);
    }
  }
  return unit(cross(d, Math.abs(d[2]) < 0.9 ? [0, 0, 1] : [0, 1, 0]));
}
