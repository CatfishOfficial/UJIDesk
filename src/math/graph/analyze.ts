import { formatNumber } from '../expression';

/**
 * Points of interest: where a curve crosses the axes, turns around, or meets
 * another curve. Found numerically on what's in view: sample, bracket, refine.
 */

export type PoiKind = 'root' | 'max' | 'min' | 'yint' | 'xint' | 'meet' | 'hole';

export interface Poi {
  x: number;
  y: number;
  kind: PoiKind;
}

/** Tidies float noise: 2.9999999999 → 3, 1e-17 → 0. */
export function snap(v: number): number {
  if (!Number.isFinite(v)) return v;
  const r = Math.round(v);
  if (Math.abs(v - r) < 1e-9 * Math.max(1, Math.abs(v))) return r || 0;
  return +v.toPrecision(10) || 0;
}

/** Short coordinates for labels: up to 4 decimals. */
export function fmtCoord(v: number): string {
  const s = snap(v);
  return formatNumber(Math.abs(s) < 1e-12 ? 0 : +s.toFixed(Math.abs(s) >= 1000 ? 1 : 4));
}

export const poiLabel = (p: { x: number; y: number }) => `(${fmtCoord(p.x)}, ${fmtCoord(p.y)})`;

/** Bisection to full precision; f(a) and f(b) must differ in sign. */
export function bisect(f: (x: number) => number, a: number, b: number): number {
  let fa = f(a);
  for (let i = 0; i < 80; i++) {
    const m = (a + b) / 2;
    if (m === a || m === b) break;
    const fm = f(m);
    if (fm === 0) return m;
    if (Math.sign(fm) === Math.sign(fa)) {
      a = m;
      fa = fm;
    } else b = m;
  }
  return (a + b) / 2;
}

/** Golden-section search for the extreme of f on [a, b]. */
export function golden(f: (x: number) => number, a: number, b: number, max: boolean): number {
  const g = (Math.sqrt(5) - 1) / 2;
  const sgn = max ? -1 : 1;
  let c = b - g * (b - a);
  let d = a + g * (b - a);
  let fc = sgn * f(c);
  let fd = sgn * f(d);
  for (let i = 0; i < 80 && Math.abs(b - a) > 1e-13 * Math.max(1, Math.abs(a)); i++) {
    if (fc < fd) {
      b = d;
      d = c;
      fd = fc;
      c = b - g * (b - a);
      fc = sgn * f(c);
    } else {
      a = c;
      c = d;
      fc = fd;
      d = a + g * (b - a);
      fd = sgn * f(d);
    }
  }
  return (a + b) / 2;
}

const MAX_POIS = 30;

/** Roots of f on [a, b], skipping sign flips across poles (like tan x at π/2). */
export function rootsIn(f: (x: number) => number, a: number, b: number, n = 600): number[] {
  const out: number[] = [];
  const dx = (b - a) / n;
  let px = a;
  let py = f(a);
  if (py === 0) out.push(a);
  for (let i = 1; i <= n && out.length < MAX_POIS; i++) {
    const x = a + i * dx;
    const y = f(x);
    if (y === 0) out.push(x);
    else if (Number.isFinite(py) && Number.isFinite(y) && py !== 0 && Math.sign(py) !== Math.sign(y)) {
      const r = bisect(f, px, x);
      const fr = Math.abs(f(r));
      // A pole flips sign too, but the function is huge there, not zero.
      if (fr < 1e-6 * (1 + Math.abs(py) + Math.abs(y))) out.push(r);
    }
    px = x;
    py = y;
  }
  return out;
}

/** Turning points of f on [a, b]: local maxima and minima. */
export function extremaIn(f: (x: number) => number, a: number, b: number, n = 600): { x: number; y: number; kind: 'max' | 'min' }[] {
  const out: { x: number; y: number; kind: 'max' | 'min' }[] = [];
  const dx = (b - a) / n;
  const ys = Array.from({ length: n + 1 }, (_, i) => f(a + i * dx));
  for (let i = 1; i < n && out.length < MAX_POIS; i++) {
    const [y0, y1, y2] = [ys[i - 1], ys[i], ys[i + 1]];
    if (![y0, y1, y2].every(Number.isFinite)) continue;
    const scale = 1e-12 * (1 + Math.abs(y1));
    const up = y1 - y0 > scale;
    const down = y1 - y0 < -scale;
    const nextUp = y2 - y1 > scale;
    const nextDown = y2 - y1 < -scale;
    let kind: 'max' | 'min' | null = null;
    if (up && (nextDown || (Math.abs(y2 - y1) <= scale && ys[i + 2] !== undefined && ys[i + 2] < y1 - scale))) kind = 'max';
    else if (down && (nextUp || (Math.abs(y2 - y1) <= scale && ys[i + 2] !== undefined && ys[i + 2] > y1 + scale))) kind = 'min';
    if (!kind) continue;
    const x = refineExtremum(f, golden(f, a + (i - 1) * dx, a + (i + 1) * dx, kind === 'max'), dx);
    const y = f(x);
    // Corners of |x| count; cusps at a jump (like floor) don't.
    if (Number.isFinite(y) && Math.abs(y - y1) < Math.max(1e-6, Math.abs(y2 - y0) * 4)) out.push({ x, y, kind });
  }
  return out;
}

/**
 * Golden-section search only finds a flat top to about 1e-8; where the slope
 * changes sign cleanly, bisecting the slope gets the rest of the digits.
 */
function refineExtremum(f: (x: number) => number, x0: number, dx: number): number {
  const slope = (x: number) => {
    const h = 1e-6 * Math.max(1, Math.abs(x));
    return (f(x + h) - f(x - h)) / (2 * h);
  };
  const a = x0 - dx / 4;
  const b = x0 + dx / 4;
  const sa = slope(a);
  const sb = slope(b);
  if (!Number.isFinite(sa) || !Number.isFinite(sb) || Math.sign(sa) === Math.sign(sb)) return x0;
  const x = bisect(slope, a, b);
  return Math.abs(x - x0) < dx / 4 ? x : x0;
}

/** Everything interesting about y = f(x) between a and b. */
export function poisFx(f: (x: number) => number, a: number, b: number): Poi[] {
  const out: Poi[] = [];
  for (const x of rootsIn(f, a, b)) out.push({ x, y: 0, kind: 'root' });
  // After the roots, so a curve through the origin calls it a root.
  if (a <= 0 && b >= 0) {
    const y0 = f(0);
    if (Number.isFinite(y0)) out.push({ x: 0, y: y0, kind: 'yint' });
  }
  for (const e of extremaIn(f, a, b)) {
    // A double root (x² at 0) is a turning point on the axis: label it once, as a root.
    if (Math.abs(e.y) < 1e-9) {
      if (!out.some((p) => p.kind === 'root' && Math.abs(p.x - e.x) < 1e-6)) out.push({ x: e.x, y: 0, kind: 'root' });
      continue;
    }
    out.push(e);
  }
  return dedupe(out);
}

/** For x = f(y): the axis crossings. */
export function poisFy(f: (y: number) => number, a: number, b: number): Poi[] {
  const out: Poi[] = [];
  if (a <= 0 && b >= 0) {
    const x0 = f(0);
    if (Number.isFinite(x0)) out.push({ x: x0, y: 0, kind: 'xint' });
  }
  for (const y of rootsIn(f, a, b)) out.push({ x: 0, y, kind: 'yint' });
  return dedupe(out);
}

/** Axis crossings of g(x, y) = 0. */
export function poisImplicit(g: (x: number, y: number) => number, view: { xmin: number; xmax: number; ymin: number; ymax: number }): Poi[] {
  const out: Poi[] = [];
  for (const x of rootsIn((x) => g(x, 0), view.xmin, view.xmax)) out.push({ x, y: 0, kind: 'xint' });
  for (const y of rootsIn((y) => g(0, y), view.ymin, view.ymax)) out.push({ x: 0, y, kind: 'yint' });
  return dedupe(out);
}

/** Where y = f(x) and y = g(x) meet. */
export function meetFx(f: (x: number) => number, g: (x: number) => number, a: number, b: number): Poi[] {
  const h = (x: number) => f(x) - g(x);
  const out: Poi[] = rootsIn(h, a, b).map((x) => ({ x, y: f(x), kind: 'meet' as const }));
  // Tangent meetings (no sign change) show up as turning points of the gap at zero.
  for (const e of extremaIn(h, a, b)) if (Math.abs(e.y) < 1e-9 && !out.some((p) => Math.abs(p.x - e.x) < 1e-6)) out.push({ x: e.x, y: f(e.x), kind: 'meet' });
  return dedupe(out);
}

/** Where y = f(x) meets the vertical line x = c, or x = f(y) meets y = g(x). */
export function meetFxFy(f: (x: number) => number, fy: (y: number) => number, view: { xmin: number; xmax: number; ymin: number; ymax: number }): Poi[] {
  // x = fy(y) and y = f(x) → y = f(fy(y)).
  const h = (y: number) => f(fy(y)) - y;
  return dedupe(rootsIn(h, view.ymin, view.ymax).map((y) => ({ x: fy(y), y, kind: 'meet' as const })));
}

function dedupe(ps: Poi[]): Poi[] {
  const out: Poi[] = [];
  for (const p of ps) {
    if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) continue;
    if (out.some((q) => Math.abs(q.x - p.x) < 1e-7 * Math.max(1, Math.abs(p.x)) && Math.abs(q.y - p.y) < 1e-7 * Math.max(1, Math.abs(p.y)))) continue;
    out.push({ x: snap(p.x), y: snap(p.y), kind: p.kind });
  }
  return out.slice(0, MAX_POIS);
}
