import type { Plot } from '../../../math/graph/program';
import type { Poi } from '../../../math/graph/analyze';
import { formatNumber } from '../../../math/expression';

/**
 * Draws the graph paper and everything on it onto a 2D canvas, in CSS pixels
 * (the caller scales for the device). Returns the drawn polylines so the tool
 * can hit-test curves without re-sampling them.
 */

export interface View {
  cx: number;
  cy: number;
  /** Pixels per unit along x. */
  scale: number;
  /** Pixels per unit along y, when the axes are scaled differently. */
  sy?: number;
}

export interface Frame {
  w: number;
  h: number;
  view: View;
}

export interface Theme {
  bg: string;
  minor: string;
  major: string;
  axis: string;
  label: string;
  font: string;
  poi: string;
}

export type Dash = 'solid' | 'dashed' | 'dotted';

export interface DrawStyle {
  color: string;
  width: number;
  dash: Dash;
  opacity: number;
  fillOpacity: number;
  point: 'filled' | 'open' | 'cross';
  /** Shown beside points. */
  label?: string;
  /** Point coordinates beside each point. */
  coords?: boolean;
}

export interface Layer {
  id: string;
  plots: Plot[];
  style: DrawStyle;
  selected?: boolean;
}

export interface PaperOptions {
  grid: boolean;
  minor: boolean;
  axes: boolean;
  labels: boolean;
  /** Label the x-axis in multiples of π. */
  piLabels: boolean;
  polar: boolean;
}

/** A drawn curve as screen-space points: [x0, y0, x1, y1, …], split at gaps. */
export type Polyline = number[];

export const sx = (v: View) => v.scale;
export const sy = (v: View) => v.sy ?? v.scale;

export function toPx(f: Frame, x: number, y: number): [number, number] {
  return [f.w / 2 + (x - f.view.cx) * sx(f.view), f.h / 2 - (y - f.view.cy) * sy(f.view)];
}
export function toWorld(f: Frame, px: number, py: number): [number, number] {
  return [f.view.cx + (px - f.w / 2) / sx(f.view), f.view.cy - (py - f.h / 2) / sy(f.view)];
}
export function bounds(f: Frame) {
  const [xmin, ymax] = toWorld(f, 0, 0);
  const [xmax, ymin] = toWorld(f, f.w, f.h);
  return { xmin, xmax, ymin, ymax };
}

// ─── Grid ───────────────────────────────────────────────────────────

/** A round step (1, 2 or 5 × 10ⁿ) about `px` pixels apart at this scale. */
export function niceStep(scale: number, px: number): { step: number; sub: number } {
  const target = px / scale;
  const pow = 10 ** Math.floor(Math.log10(target));
  for (const [m, sub] of [
    [1, 5],
    [2, 4],
    [5, 5],
    [10, 5],
  ] as const) {
    if (m * pow >= target) return { step: m * pow, sub };
  }
  return { step: 10 * pow, sub: 5 };
}

/** Steps of π/12, π/6, π/4, π/2, π, 2π… for trig work. */
function piStep(scale: number, px: number): { step: number; sub: number } {
  const target = px / scale;
  for (const [k, sub] of [
    [1 / 12, 2],
    [1 / 6, 2],
    [1 / 4, 2],
    [1 / 2, 2],
    [1, 4],
    [2, 4],
    [4, 4],
    [8, 4],
    [16, 4],
  ] as const) {
    if (k * Math.PI >= target) return { step: k * Math.PI, sub };
  }
  return niceStep(scale, px);
}

function piLabel(v: number): string {
  const q = Math.round((v / Math.PI) * 12);
  if (q === 0) return '0';
  const g = gcd(Math.abs(q), 12);
  const num = q / g;
  const den = 12 / g;
  const n = num === 1 ? '' : num === -1 ? '−' : String(num).replace('-', '−');
  return den === 1 ? `${n}π` : `${n}π/${den}`;
}
const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);

const label = (v: number, step: number) => {
  // Round to the step's precision, so 0.30000000000000004 shows as 0.3.
  const digits = Math.max(0, -Math.floor(Math.log10(step)) + 1);
  return formatNumber(+v.toFixed(Math.min(digits, 12)));
};

export function drawPaper(ctx: CanvasRenderingContext2D, f: Frame, t: Theme, o: PaperOptions) {
  const { w, h, view } = f;
  ctx.fillStyle = t.bg;
  ctx.fillRect(0, 0, w, h);
  const b = bounds(f);
  const xs = o.piLabels ? piStep(sx(view), 90) : niceStep(sx(view), 90);
  const ys = niceStep(sy(view), 90);
  const [ox, oy] = toPx(f, 0, 0);

  if (o.grid && !o.polar) {
    const lines = (step: number, color: string, width: number) => {
      ctx.beginPath();
      for (let x = Math.ceil(b.xmin / step) * step, k = 0; x <= b.xmax && k < 2000; x += step, k++) {
        const px = Math.round(toPx(f, x, 0)[0]) + 0.5;
        ctx.moveTo(px, 0);
        ctx.lineTo(px, h);
      }
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.stroke();
    };
    const linesY = (step: number, color: string, width: number) => {
      ctx.beginPath();
      for (let y = Math.ceil(b.ymin / step) * step, k = 0; y <= b.ymax && k < 2000; y += step, k++) {
        const py = Math.round(toPx(f, 0, y)[1]) + 0.5;
        ctx.moveTo(0, py);
        ctx.lineTo(w, py);
      }
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.stroke();
    };
    if (o.minor) {
      lines(xs.step / xs.sub, t.minor, 1);
      linesY(ys.step / ys.sub, t.minor, 1);
    }
    lines(xs.step, t.major, 1);
    linesY(ys.step, t.major, 1);
  }
  if (o.grid && o.polar) {
    // Circles at round radii, spokes every 15°.
    const rmax = Math.hypot(Math.max(Math.abs(b.xmin), Math.abs(b.xmax)), Math.max(Math.abs(b.ymin), Math.abs(b.ymax)));
    ctx.beginPath();
    for (let r = xs.step; r <= rmax; r += xs.step) {
      ctx.moveTo(ox + r * sx(view), oy);
      ctx.ellipse(ox, oy, r * sx(view), r * sy(view), 0, 0, Math.PI * 2);
    }
    ctx.strokeStyle = t.major;
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.beginPath();
    for (let k = 0; k < 24; k++) {
      const a = (k * Math.PI) / 12;
      ctx.moveTo(ox, oy);
      ctx.lineTo(ox + Math.cos(a) * rmax * sx(view), oy - Math.sin(a) * rmax * sy(view));
    }
    ctx.strokeStyle = t.minor;
    ctx.stroke();
  }
  if (o.axes) {
    ctx.beginPath();
    ctx.moveTo(0, Math.round(oy) + 0.5);
    ctx.lineTo(w, Math.round(oy) + 0.5);
    ctx.moveTo(Math.round(ox) + 0.5, 0);
    ctx.lineTo(Math.round(ox) + 0.5, h);
    ctx.strokeStyle = t.axis;
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }
  if (o.labels) {
    ctx.font = `11px ${t.font}`;
    ctx.fillStyle = t.label;
    ctx.lineJoin = 'round';
    ctx.strokeStyle = t.bg;
    ctx.lineWidth = 3;
    // Labels ride along the axis, or the nearest edge when the axis is off screen.
    const ly = Math.min(Math.max(oy + 14, 12), h - 5);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    for (let x = Math.ceil(b.xmin / xs.step) * xs.step, k = 0; x <= b.xmax && k < 2000; x += xs.step, k++) {
      if (Math.abs(x) < xs.step / 2) continue;
      const px = toPx(f, x, 0)[0];
      const s = o.piLabels ? piLabel(x) : label(x, xs.step);
      ctx.strokeText(s, px, ly);
      ctx.fillText(s, px, ly);
    }
    const lx = Math.min(Math.max(ox - 6, 30), w - 4);
    ctx.textAlign = ox - 6 < 30 ? 'left' : 'right';
    const ax = ox - 6 < 30 ? Math.max(ox + 6, 4) : lx;
    ctx.textBaseline = 'middle';
    for (let y = Math.ceil(b.ymin / ys.step) * ys.step, k = 0; y <= b.ymax && k < 2000; y += ys.step, k++) {
      if (Math.abs(y) < ys.step / 2) continue;
      const py = toPx(f, 0, y)[1];
      const s = label(y, ys.step);
      ctx.strokeText(s, ax, py);
      ctx.fillText(s, ax, py);
    }
    if (ox > 0 && ox < w && oy > 0 && oy < h) {
      ctx.textAlign = 'right';
      ctx.textBaseline = 'alphabetic';
      ctx.strokeText('0', ox - 5, oy + 14);
      ctx.fillText('0', ox - 5, oy + 14);
    }
  }
}

// ─── Sampling ───────────────────────────────────────────────────────

const CLAMP = 1e5;
const clampPx = (v: number) => (v > CLAMP ? CLAMP : v < -CLAMP ? -CLAMP : v);

/**
 * Samples y = f(x) across the screen, adding points where the curve bends and
 * lifting the pen at gaps and asymptotes (so tan x isn't joined top to bottom).
 */
export function sampleFx(f: (x: number) => number, fr: Frame, swap = false): Polyline[] {
  const out: Polyline[] = [];
  let cur: Polyline | null = null;
  const W = swap ? fr.h : fr.w;
  const H = swap ? fr.w : fr.h;
  // Screen coordinate along the sampling axis → world value, and value → screen.
  const along = (p: number) => (swap ? toWorld(fr, 0, p)[1] : toWorld(fr, p, 0)[0]);
  const across = (v: number) => (swap ? toPx(fr, v, 0)[0] : toPx(fr, 0, v)[1]);
  const emit = (p: number, q: number) => {
    const a = swap ? clampPx(q) : p;
    const b = swap ? p : clampPx(q);
    if (!cur) {
      cur = [a, b];
      out.push(cur);
    } else cur.push(a, b);
  };
  const lift = () => (cur = null);
  /** A segment from (p0, q0) to (p1, q1), starting a new piece if the pen was up. */
  const line = (p0: number, q0: number, p1: number, q1: number) => {
    if (!cur) emit(p0, q0);
    emit(p1, q1);
  };
  const val = (p: number) => {
    const y = f(along(p));
    return Number.isFinite(y) ? across(y) : NaN;
  };
  const MAX_DEPTH = 9;
  const seg = (p0: number, q0: number, p1: number, q1: number, depth: number) => {
    const ok0 = !Number.isNaN(q0);
    const ok1 = !Number.isNaN(q1);
    if (!ok0 && !ok1) {
      if (depth >= 3) return lift();
    }
    if (depth >= MAX_DEPTH) {
      if (ok0 && ok1 && Math.abs(q1 - q0) < H * 2) line(p0, q0, p1, q1);
      else {
        lift();
        if (ok1) emit(p1, q1);
      }
      return;
    }
    const pm = (p0 + p1) / 2;
    const qm = val(pm);
    if (ok0 && ok1 && !Number.isNaN(qm)) {
      // Straight enough (or entirely off screen on one side): one line will do.
      const offScreen = (q0 < -H && q1 < -H && qm < -H) || (q0 > 2 * H && q1 > 2 * H && qm > 2 * H);
      if (offScreen || Math.abs(qm - (q0 + q1) / 2) < 0.35) {
        if (offScreen) {
          lift();
          return;
        }
        line(p0, q0, p1, q1);
        return;
      }
    }
    seg(p0, q0, pm, qm, depth + 1);
    seg(pm, qm, p1, q1, depth + 1);
  };
  const step = 3;
  let p0 = -step;
  let q0 = val(p0);
  if (!Number.isNaN(q0)) emit(p0, q0);
  for (let p = 0; p <= W + step; p += step) {
    const q = val(p);
    seg(p0, q0, p, q, 0);
    p0 = p;
    q0 = q;
  }
  return out.filter((l) => l.length >= 4);
}

/** Samples a parametric curve (polar curves too) over [a, b]. */
export function sampleParam(x: (t: number) => number, y: (t: number) => number, a: number, b: number, fr: Frame): Polyline[] {
  const out: Polyline[] = [];
  let cur: Polyline | null = null;
  const pt = (t: number): [number, number] | null => {
    const X = x(t);
    const Y = y(t);
    if (!Number.isFinite(X) || !Number.isFinite(Y)) return null;
    const [px, py] = toPx(fr, X, Y);
    return [clampPx(px), clampPx(py)];
  };
  const emit = (p: [number, number]) => {
    if (!cur) {
      cur = [...p];
      out.push(cur);
    } else cur.push(p[0], p[1]);
  };
  const far = 2 * Math.max(fr.w, fr.h);
  const line = (p0: [number, number], p1: [number, number]) => {
    if (!cur) emit(p0);
    emit(p1);
  };
  const seg = (t0: number, p0: [number, number] | null, t1: number, p1: [number, number] | null, depth: number) => {
    if (depth >= 8) {
      if (p0 && p1 && Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) < far) line(p0, p1);
      else {
        cur = null;
        if (p1) emit(p1);
      }
      return;
    }
    if (p0 && p1) {
      const d = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
      if (d < 2.5) {
        line(p0, p1);
        return;
      }
    }
    const tm = (t0 + t1) / 2;
    const pm = pt(tm);
    if (p0 && p1 && pm) {
      // Mid point on the chord, and a short chord: no need to go further.
      const cx = (p0[0] + p1[0]) / 2;
      const cy = (p0[1] + p1[1]) / 2;
      if (Math.hypot(pm[0] - cx, pm[1] - cy) < 0.3 && Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) < 40) {
        line(p0, p1);
        return;
      }
    }
    seg(t0, p0, tm, pm, depth + 1);
    seg(tm, pm, t1, p1, depth + 1);
  };
  if (!(b > a)) return out;
  const n = 400;
  let t0 = a;
  let p0 = pt(a);
  if (p0) emit(p0);
  for (let i = 1; i <= n; i++) {
    const t1 = a + ((b - a) * i) / n;
    const p1 = pt(t1);
    seg(t0, p0, t1, p1, 0);
    t0 = t1;
    p0 = p1;
  }
  return out.filter((l) => l.length >= 4);
}

/**
 * g(x, y) = 0 by marching squares: a coarse grid finds where g changes sign,
 * finer cells there place the curve. Also builds the fill for g > 0.
 */
export function sampleImplicit(g: (x: number, y: number) => number, fr: Frame, wantFill: boolean): { lines: Polyline[]; fill: Path2D | null } {
  const C = 8; // coarse cell, px
  const S = 4; // sub-cells per coarse cell side
  const cols = Math.ceil(fr.w / C) + 1;
  const rows = Math.ceil(fr.h / C) + 1;
  const [x0, y0] = toWorld(fr, 0, 0);
  const dx = C / sx(fr.view);
  const dy = C / sy(fr.view);
  const G = new Float64Array((cols + 1) * (rows + 1));
  for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) G[j * (cols + 1) + i] = g(x0 + i * dx, y0 - j * dy);
  const at = (i: number, j: number) => G[j * (cols + 1) + i];
  const segs: number[] = [];
  const fill = wantFill ? new Path2D() : null;

  const sub = C / S;
  const sv = new Float64Array((S + 1) * (S + 1));
  for (let j = 0; j < rows; j++) {
    let runStart = -1;
    const flushRun = (end: number) => {
      if (fill && runStart >= 0) fill.rect(runStart * C, j * C, (end - runStart) * C, C);
      runStart = -1;
    };
    for (let i = 0; i < cols; i++) {
      const a = at(i, j);
      const b = at(i + 1, j);
      const c = at(i + 1, j + 1);
      const d = at(i, j + 1);
      const allIn = a > 0 && b > 0 && c > 0 && d > 0;
      const allOut = a <= 0 && b <= 0 && c <= 0 && d <= 0;
      const allNaN = Number.isNaN(a) && Number.isNaN(b) && Number.isNaN(c) && Number.isNaN(d);
      if (allIn) {
        if (runStart < 0) runStart = i;
        continue;
      }
      flushRun(i);
      if (allOut || allNaN) continue;
      // Refine: march the finer grid inside this cell.
      const px0 = i * C;
      const py0 = j * C;
      for (let q = 0; q <= S; q++) for (let p = 0; p <= S; p++) sv[q * (S + 1) + p] = g(x0 + (i + p / S) * dx, y0 - (j + q / S) * dy);
      for (let q = 0; q < S; q++) {
        for (let p = 0; p < S; p++) {
          const v = [sv[q * (S + 1) + p], sv[q * (S + 1) + p + 1], sv[(q + 1) * (S + 1) + p + 1], sv[(q + 1) * (S + 1) + p]];
          const X = px0 + p * sub;
          const Y = py0 + q * sub;
          const corners: [number, number][] = [
            [X, Y],
            [X + sub, Y],
            [X + sub, Y + sub],
            [X, Y + sub],
          ];
          marchCell(v, corners, segs, fill, (mx, my) => {
            const [wx, wy] = toWorld(fr, mx, my);
            return g(wx, wy);
          });
        }
      }
    }
    flushRun(cols);
  }
  return { lines: stitch(segs), fill };
}

/** One marching-squares cell: adds its contour segments and, for fills, its inside polygon. */
function marchCell(v: number[], c: [number, number][], segs: number[], fill: Path2D | null, g: (x: number, y: number) => number) {
  const inside = v.map((x) => x > 0);
  const finite = v.map(Number.isFinite);
  const edge = (k: number): [number, number] | null => {
    const k2 = (k + 1) % 4;
    if (!finite[k] || !finite[k2] || inside[k] === inside[k2]) return null;
    const t = v[k] / (v[k] - v[k2]);
    return [c[k][0] + (c[k2][0] - c[k][0]) * t, c[k][1] + (c[k2][1] - c[k][1]) * t];
  };
  const e = [edge(0), edge(1), edge(2), edge(3)];
  const crossings = e.filter(Boolean) as [number, number][];
  const maxAbs = Math.max(...v.filter(Number.isFinite).map(Math.abs));
  const addSeg = (p: [number, number], q: [number, number]) => {
    // Across a pole g flips sign without passing zero: reject if g is big midway.
    const mid = g((p[0] + q[0]) / 2, (p[1] + q[1]) / 2);
    if (!Number.isFinite(mid) || Math.abs(mid) > maxAbs) return;
    segs.push(p[0], p[1], q[0], q[1]);
  };
  if (crossings.length === 2) addSeg(crossings[0], crossings[1]);
  else if (crossings.length === 4) {
    // Saddle: the centre decides which corners connect.
    const centre = g((c[0][0] + c[2][0]) / 2, (c[0][1] + c[2][1]) / 2);
    if ((centre > 0) === inside[0]) {
      addSeg(e[0]!, e[1]!);
      addSeg(e[2]!, e[3]!);
    } else {
      addSeg(e[3]!, e[0]!);
      addSeg(e[1]!, e[2]!);
    }
  }
  if (fill) {
    const poly: [number, number][] = [];
    for (let k = 0; k < 4; k++) {
      if (inside[k] && finite[k]) poly.push(c[k]);
      if (e[k]) poly.push(e[k]!);
    }
    if (poly.length >= 3) {
      fill.moveTo(poly[0][0], poly[0][1]);
      for (let k = 1; k < poly.length; k++) fill.lineTo(poly[k][0], poly[k][1]);
      fill.closePath();
    }
  }
}

/** Joins loose segments end to end into polylines (dashes then flow, and hit-testing is cheaper). */
function stitch(segs: number[]): Polyline[] {
  const key = (x: number, y: number) => `${Math.round(x * 64)},${Math.round(y * 64)}`;
  const n = segs.length / 4;
  const ends = new Map<string, number[]>();
  for (let s = 0; s < n; s++) {
    for (const k of [key(segs[s * 4], segs[s * 4 + 1]), key(segs[s * 4 + 2], segs[s * 4 + 3])]) {
      const l = ends.get(k);
      if (l) l.push(s);
      else ends.set(k, [s]);
    }
  }
  const used = new Uint8Array(n);
  const out: Polyline[] = [];
  const otherEnd = (s: number, k: string): [number, number] => (key(segs[s * 4], segs[s * 4 + 1]) === k ? [segs[s * 4 + 2], segs[s * 4 + 3]] : [segs[s * 4], segs[s * 4 + 1]]);
  const extend = (line: number[], atEnd: boolean) => {
    for (;;) {
      const x = atEnd ? line[line.length - 2] : line[0];
      const y = atEnd ? line[line.length - 1] : line[1];
      const k = key(x, y);
      const next = ends.get(k)?.find((s) => !used[s]);
      if (next === undefined) return;
      used[next] = 1;
      const [nx, ny] = otherEnd(next, k);
      if (atEnd) line.push(nx, ny);
      else line.unshift(nx, ny);
    }
  };
  for (let s = 0; s < n; s++) {
    if (used[s]) continue;
    used[s] = 1;
    const line = [segs[s * 4], segs[s * 4 + 1], segs[s * 4 + 2], segs[s * 4 + 3]];
    extend(line, true);
    extend(line, false);
    out.push(line);
  }
  return out;
}

// ─── Drawing ────────────────────────────────────────────────────────

const DASHES: Record<Dash, number[]> = { solid: [], dashed: [9, 6], dotted: [1.5, 5] };

function strokeLines(ctx: CanvasRenderingContext2D, lines: Polyline[]) {
  ctx.beginPath();
  for (const l of lines) {
    ctx.moveTo(l[0], l[1]);
    for (let i = 2; i < l.length; i += 2) ctx.lineTo(l[i], l[i + 1]);
  }
  ctx.stroke();
}

function fillUnder(lines: Polyline[], swap: boolean, side: 'above' | 'below', fr: Frame): Path2D {
  const p = new Path2D();
  // For y = f(x): close each piece down to the bottom (or up to the top) of the screen.
  const edge = swap ? (side === 'above' ? fr.w + 2 : -2) : side === 'above' ? -2 : fr.h + 2;
  for (const l of lines) {
    if (swap) {
      p.moveTo(edge, l[1]);
      for (let i = 0; i < l.length; i += 2) p.lineTo(l[i], l[i + 1]);
      p.lineTo(edge, l[l.length - 1]);
    } else {
      p.moveTo(l[0], edge);
      for (let i = 0; i < l.length; i += 2) p.lineTo(l[i], l[i + 1]);
      p.lineTo(l[l.length - 2], edge);
    }
    p.closePath();
  }
  return p;
}

export interface DrawResult {
  /** Drawn curves per layer, for hit-testing. */
  curves: Map<string, { lines: Polyline[]; plot: Plot }[]>;
}

export function drawLayers(ctx: CanvasRenderingContext2D, fr: Frame, layers: Layer[], t: Theme): DrawResult {
  const curves: DrawResult['curves'] = new Map();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  // Fills first, so every curve sits on top of every shaded region.
  const strokes: { lines: Polyline[]; style: DrawStyle; selected?: boolean; dashed?: boolean }[] = [];
  const pointsLater: { layer: Layer; plot: Extract<Plot, { type: 'point' }> }[] = [];
  for (const layer of layers) {
    const { style } = layer;
    const drawn: { lines: Polyline[]; plot: Plot }[] = [];
    for (const plot of layer.plots) {
      let lines: Polyline[] = [];
      let fill: Path2D | null = null;
      let strictEdge = false;
      try {
        switch (plot.type) {
          case 'fx':
          case 'fy': {
            lines = sampleFx(plot.f, fr, plot.type === 'fy');
            if (plot.fill) {
              fill = fillUnder(lines, plot.type === 'fy', plot.fill.side, fr);
              strictEdge = plot.fill.strict;
            }
            break;
          }
          case 'implicit': {
            const r = sampleImplicit(plot.g, fr, !!plot.fill);
            lines = r.lines;
            fill = r.fill;
            strictEdge = !!plot.fill?.strict;
            break;
          }
          case 'polar': {
            const [a, b] = plot.range;
            lines = sampleParam(
              (th) => plot.r(th) * Math.cos(th),
              (th) => plot.r(th) * Math.sin(th),
              a,
              b,
              fr,
            );
            break;
          }
          case 'param':
            lines = sampleParam(plot.x, plot.y, plot.range[0], plot.range[1], fr);
            break;
          case 'area': {
            // The integrand over [from, to], and the region between it and the x-axis.
            const b = bounds(fr);
            const lo = Math.max(plot.from, b.xmin - (b.xmax - b.xmin));
            const hi = Math.min(plot.to, b.xmax + (b.xmax - b.xmin));
            if (lo >= hi) break;
            lines = sampleParam((x) => x, plot.f, lo, hi, fr);
            fill = new Path2D();
            for (const l of lines) {
              if (l.length < 4) continue;
              const [, y0] = toPx(fr, 0, 0);
              fill.moveTo(l[0], y0);
              for (let k = 0; k < l.length; k += 2) fill.lineTo(l[k], l[k + 1]);
              fill.lineTo(l[l.length - 2], y0);
              fill.closePath();
            }
            break;
          }
          case 'path': {
            const px = (plot.closed ? [...plot.pts, plot.pts[0]] : plot.pts).map(([x, y]) => toPx(fr, x, y));
            lines = [px.flat()];
            if (plot.closed) {
              fill = new Path2D();
              px.forEach(([x, y], k) => (k ? fill!.lineTo(x, y) : fill!.moveTo(x, y)));
              fill.closePath();
            }
            if (plot.arrow) {
              // The head: two strokes back from the tip, no longer than the arrow itself.
              const [[ax, ay], [bx, by]] = px;
              const len = Math.hypot(bx - ax, by - ay);
              if (len > 1) {
                const at = Math.atan2(by - ay, bx - ax);
                const r = Math.min(12, len * 0.6);
                const side = (d: number) => [bx - r * Math.cos(at + d), by - r * Math.sin(at + d)];
                lines.push([...side(0.45), bx, by, ...side(-0.45)]);
              }
            }
            break;
          }
          case 'point':
            pointsLater.push({ layer, plot });
            continue;
        }
      } catch {
        continue;
      }
      if (fill) {
        ctx.globalAlpha = style.fillOpacity;
        ctx.fillStyle = style.color;
        ctx.fill(fill);
        ctx.globalAlpha = 1;
      }
      drawn.push({ lines, plot });
      strokes.push({ lines, style, selected: layer.selected, dashed: strictEdge });
    }
    curves.set(layer.id, drawn);
  }
  for (const s of strokes) {
    if (s.selected) {
      ctx.setLineDash([]);
      ctx.globalAlpha = 0.22;
      ctx.strokeStyle = s.style.color;
      ctx.lineWidth = s.style.width + 7;
      strokeLines(ctx, s.lines);
    }
    ctx.globalAlpha = s.style.opacity;
    ctx.strokeStyle = s.style.color;
    ctx.lineWidth = s.style.width;
    ctx.setLineDash(s.dashed && s.style.dash === 'solid' ? DASHES.dashed : DASHES[s.style.dash]);
    strokeLines(ctx, s.lines);
  }
  ctx.setLineDash([]);
  ctx.globalAlpha = 1;
  const shown: { layer: Layer; px: number; py: number; text: string | null }[] = [];
  for (const { layer, plot } of pointsLater) {
    const [px, py] = toPx(fr, plot.x, plot.y);
    if (px < -20 || py < -20 || px > fr.w + 20 || py > fr.h + 20) continue;
    drawPoint(ctx, px, py, layer.style, !!layer.selected, !!plot.drag, t);
    shown.push({ layer, px, py, text: layer.style.label ?? (layer.style.coords ? `${plot.name ? `${plot.name} ` : ''}(${formatNumber(+plot.x.toFixed(4))}, ${formatNumber(+plot.y.toFixed(4))})` : null) });
  }
  // Labels go beside their point wherever they won't cover another label or point; one with no room is left off.
  ctx.font = `600 12px ${t.font}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'bottom';
  ctx.lineWidth = 3;
  const taken = shown.map(({ px, py }) => ({ x: px - 5, y: py - 5, w: 10, h: 10 }));
  const hits = (r: { x: number; y: number; w: number; h: number }) => taken.some((q) => r.x < q.x + q.w && q.x < r.x + r.w && r.y < q.y + q.h && q.y < r.y + r.h);
  for (const { layer, px, py, text } of shown) {
    if (!text) continue;
    const w = ctx.measureText(text).width;
    const h = 14;
    const spots = [
      { x: px + 8, y: py - 6 - h },
      { x: px + 8, y: py + 6 },
      { x: px - 8 - w, y: py - 6 - h },
      { x: px - 8 - w, y: py + 6 },
      { x: px - w / 2, y: py - 10 - h },
      { x: px - w / 2, y: py + 10 },
    ].map((s) => ({ ...s, w, h }));
    // Best: whole, on the paper. A point at the very edge may still have its label cut.
    const whole = (r: { x: number; y: number }) => r.x >= 2 && r.y >= 2 && r.x + w <= fr.w - 2 && r.y + h <= fr.h - 2;
    const at = spots.find((r) => !hits(r) && whole(r)) ?? spots.find((r) => !hits(r));
    if (!at) continue;
    taken.push(at);
    ctx.strokeStyle = t.bg;
    ctx.strokeText(text, at.x, at.y + h);
    ctx.fillStyle = layer.style.color;
    ctx.fillText(text, at.x, at.y + h);
  }
  return { curves };
}

function drawPoint(ctx: CanvasRenderingContext2D, px: number, py: number, s: DrawStyle, selected: boolean, draggable: boolean, t: Theme) {
  const r = draggable ? 6 : 4.5;
  if (selected || draggable) {
    ctx.beginPath();
    ctx.arc(px, py, r + (selected ? 6 : 4), 0, Math.PI * 2);
    ctx.fillStyle = s.color;
    ctx.globalAlpha = selected ? 0.25 : 0.14;
    ctx.fill();
    ctx.globalAlpha = 1;
  }
  ctx.globalAlpha = s.opacity;
  if (s.point === 'cross') {
    ctx.beginPath();
    ctx.moveTo(px - r, py - r);
    ctx.lineTo(px + r, py + r);
    ctx.moveTo(px + r, py - r);
    ctx.lineTo(px - r, py + r);
    ctx.strokeStyle = s.color;
    ctx.lineWidth = 2.5;
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.arc(px, py, r, 0, Math.PI * 2);
    ctx.fillStyle = s.point === 'open' ? t.bg : s.color;
    ctx.fill();
    ctx.strokeStyle = s.color;
    ctx.lineWidth = 2.2;
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

/** Grey dots for a selected curve's points of interest (open circles for holes), and labels for the ones asked about. */
export function drawPois(ctx: CanvasRenderingContext2D, fr: Frame, pois: Poi[], labelled: Set<number>, hover: number | null, t: Theme, fmt: (p: Poi) => string, holeColor?: string) {
  pois.forEach((p, i) => {
    const [px, py] = toPx(fr, p.x, p.y);
    if (px < -10 || py < -10 || px > fr.w + 10 || py > fr.h + 10) return;
    const big = hover === i || labelled.has(i);
    ctx.beginPath();
    if (p.kind === 'hole') {
      // A gap in the curve: paper inside, the curve's colour around.
      ctx.arc(px, py, big ? 6 : 5, 0, Math.PI * 2);
      ctx.fillStyle = t.bg;
      ctx.fill();
      ctx.strokeStyle = holeColor ?? t.label;
      ctx.lineWidth = 2;
      ctx.stroke();
      if (big) drawTag(ctx, px, py, `hole ${fmt(p)}`, t);
      return;
    }
    ctx.arc(px, py, big ? 5.5 : 4.2, 0, Math.PI * 2);
    ctx.fillStyle = big ? t.label : t.poi;
    ctx.fill();
    ctx.strokeStyle = t.bg;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    if (big) drawTag(ctx, px, py, fmt(p), t);
  });
}

export interface Guides {
  /** Vertical asymptotes. */
  xs: number[];
  /** The horizontal or slant asymptote, y = m x + b. */
  line?: { m: number; b: number };
  color: string;
}

/** Dashed asymptotes for the selected curve. */
export function drawGuides(ctx: CanvasRenderingContext2D, fr: Frame, g: Guides) {
  ctx.save();
  ctx.strokeStyle = g.color;
  ctx.globalAlpha = 0.55;
  ctx.lineWidth = 1.5;
  ctx.setLineDash([6, 5]);
  ctx.beginPath();
  for (const x of g.xs) {
    const [px] = toPx(fr, x, 0);
    if (px < -2 || px > fr.w + 2) continue;
    ctx.moveTo(px, 0);
    ctx.lineTo(px, fr.h);
  }
  if (g.line) {
    const b = bounds(fr);
    const [x1, y1] = toPx(fr, b.xmin, g.line.m * b.xmin + g.line.b);
    const [x2, y2] = toPx(fr, b.xmax, g.line.m * b.xmax + g.line.b);
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
  }
  ctx.stroke();
  ctx.restore();
}

/** A small label box beside a point. */
export function drawTag(ctx: CanvasRenderingContext2D, px: number, py: number, text: string, t: Theme, color?: string) {
  ctx.font = `600 12px ${t.font}`;
  const w = ctx.measureText(text).width + 12;
  const h = 20;
  let x = px + 9;
  let y = py - h - 7;
  if (x + w > ctx.canvas.width / (window.devicePixelRatio || 1)) x = px - w - 9;
  if (y < 2) y = py + 7;
  ctx.fillStyle = t.bg;
  ctx.strokeStyle = color ?? t.axis;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 6);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = color ?? t.label;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x + 6, y + h / 2 + 0.5);
}

/** Distance in px from (px, py) to the nearest drawn point of these polylines. */
export function distanceTo(lines: Polyline[], px: number, py: number): { d: number; x: number; y: number } {
  let best = { d: Infinity, x: 0, y: 0 };
  for (const l of lines) {
    for (let i = 0; i + 3 < l.length; i += 2) {
      const ax = l[i];
      const ay = l[i + 1];
      const bx = l[i + 2];
      const by = l[i + 3];
      const vx = bx - ax;
      const vy = by - ay;
      const len = vx * vx + vy * vy;
      const u = len ? Math.max(0, Math.min(1, ((px - ax) * vx + (py - ay) * vy) / len)) : 0;
      const x = ax + u * vx;
      const y = ay + u * vy;
      const d = Math.hypot(px - x, py - y);
      if (d < best.d) best = { d, x, y };
    }
  }
  return best;
}
