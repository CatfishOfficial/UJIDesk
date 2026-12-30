import { runProgram } from './program';

/** Something just drawn that the graph should be looking at: its lines, and the points it marks. */
export interface LookAt {
  look: string[];
  points?: [number, number][];
  /** Shapes: one unit across is as long as one unit up. */
  square?: boolean;
  /** Points that should be in view without being marked. */
  around?: [number, number][];
}
export interface Box {
  xmin: number;
  xmax: number;
  ymin: number;
  ymax: number;
}

const STEPS = 80;

/**
 * Where to look so that new curves can be seen, or null when they already can.
 * A bell curve around 100 is a flat line at 0 on the paper you start with, and
 * y = x(12 − 2x)² goes off the top of it.
 */
export function boxFor({ look, points: marked = [], square, around = [] }: LookAt, now: Box): Box | null {
  const plots = runProgram(look.map((text, i) => ({ id: String(i), text }))).flatMap((r) => r.plots);
  // The corners of a figure count like marked points.
  const points = [...marked, ...around, ...plots.flatMap((p) => (p.type === 'path' ? p.pts : p.type === 'point' ? [[p.x, p.y] as [number, number]] : []))];
  const fs = plots
    .flatMap((p) => (p.type === 'fx' ? [p.f] : []))
    // A level line is only there to be crossed.
    .filter((f) => !flat(f, points));
  const sample = (f: (x: number) => number, a: number, b: number) => Array.from({ length: STEPS + 1 }, (_, k) => f(a + ((b - a) * k) / STEPS)).filter(Number.isFinite);
  const inside = ([x, y]: [number, number]) => x >= now.xmin && x <= now.xmax && y >= now.ymin && y <= now.ymax;
  const seen = (f: (x: number) => number) => {
    const ys = sample(f, now.xmin, now.xmax).filter((y) => y >= now.ymin && y <= now.ymax);
    return ys.length >= STEPS * 0.12 && Math.max(...ys) - Math.min(...ys) > (now.ymax - now.ymin) * 0.06;
  };
  const pts = points.filter((p) => p.every(Number.isFinite));
  // Points all huddled in one spot are as good as off the paper. A shape should fill a fair part of it.
  const wide = (k: 0 | 1, size: number) => Math.max(...pts.map((p) => p[k])) - Math.min(...pts.map((p) => p[k])) > size * (square && !fs.length ? 0.3 : 0.08);
  const huddled = pts.length > (square ? 1 : 2) && !wide(0, now.xmax - now.xmin) && !wide(1, now.ymax - now.ymin);
  if (pts.every(inside) && !huddled && fs.every(seen)) return null;

  if (square && pts.length && !fs.length) {
    // Shapes: just around them, wherever they are, and the origin when it's close.
    const [xs, ys] = [pts.map((p) => p[0]), pts.map((p) => p[1])];
    const size = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)) || 4;
    const near = (lo: number, hi: number): [number, number] => [lo > 0 && lo < size ? 0 : lo, hi < 0 && -hi < size ? 0 : hi];
    const [x0, x1] = near(Math.min(...xs), Math.max(...xs));
    const [y0, y1] = near(Math.min(...ys), Math.max(...ys));
    const pad = size * 0.12;
    return { xmin: x0 - pad, xmax: x1 + pad, ymin: y0 - pad, ymax: y1 + pad };
  }

  let [xmin, xmax] = [-10, 10];
  if (pts.length) {
    const xs = pts.map((p) => p[0]);
    [xmin, xmax] = [Math.min(...xs), Math.max(...xs)];
    // Keep 0 in sight when it's near enough to matter.
    if (xmin > 0 && xmin < (xmax - xmin || xmax) * 2) xmin = 0;
    if (xmax < 0 && -xmax < (xmax - xmin || -xmin) * 2) xmax = 0;
    const pad = (xmax - xmin) * 0.45 || Math.max(1, Math.abs(xmin) * 0.3);
    [xmin, xmax] = [xmin - pad, xmax + pad];
  }
  const ys = [...fs.flatMap((f) => middle(sample(f, xmin, xmax))), ...pts.map((p) => p[1])];
  let [ymin, ymax] = [Math.min(0, ...ys), Math.max(0, ...ys)];
  // With points to look at, a curve that shoots off doesn't get to shrink them to nothing.
  if (pts.length) {
    const py = pts.map((p) => p[1]);
    const reach = Math.max(...py.map(Math.abs), Math.max(...py) - Math.min(...py)) * 1.6;
    if (reach > 0) [ymin, ymax] = [Math.max(ymin, -reach), Math.min(ymax, reach)];
  }
  if (!(ymax - ymin > 1e-12)) [ymin, ymax] = [ymin - 1, ymax + 1];
  return { xmin, xmax, ymin, ymax };
}

/** Without the ends that shoot off (near an asymptote, or a cube's arms). */
function middle(ys: number[]): number[] {
  const s = [...ys].sort((a, b) => a - b);
  return s.length < 10 ? s : [s[Math.floor(s.length * 0.08)], s[Math.ceil(s.length * 0.92) - 1]];
}

function flat(f: (x: number) => number, points: [number, number][]): boolean {
  const at = [-1000, -100, -31, -10, -3.3, -1, 0, 0.7, 2.1, 5, 12, 40, 110, 1000, ...points.map((p) => p[0])].map(f).filter(Number.isFinite);
  return at.length > 0 && Math.max(...at) - Math.min(...at) < 1e-9 * Math.max(1e-6, Math.abs(at[0]));
}
