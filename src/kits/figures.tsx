import { useId, useMemo, type ReactNode, type RefObject } from 'react';
import { niceStep } from '../components/tools/figures';
import { MathView, grouped } from '../components/ui/MathView';
import { useTidyLabels } from '../components/tools/tidyLabels';
import { np, npTo } from './kit';

/** Pictures shared by the kits. Colours come from the theme, so light, dark and every look work. */

export type Tone = 'accent' | 'coral' | 'green' | 'ink';
/** A number on an axis, with enough figures to tell it from the next one, `step` away. */
export const tick = (v: number, step = 0) => {
  const figures = step && v ? Math.min(12, Math.max(4, Math.floor(Math.log10(Math.abs(v)) + 1e-9) - Math.floor(Math.log10(step) + 1e-9) + 1)) : 4;
  return grouped(npTo(Number(v.toPrecision(12)), figures, step ? 0 : undefined));
};

// ─── Number line ───────────────────────────────────────────────────────

export interface NumberLineProps {
  /** Shaded stretches; null means it goes on forever that way. */
  spans: { from: number | null; to: number | null }[];
  dots: { x: number; open?: boolean; label?: string }[];
  label: string;
}

/** A number line with shaded stretches and open or filled dots. */
export function NumberLine({ spans, dots, label }: NumberLineProps) {
  const W = 320;
  const H = 74;
  const xs = [...dots.map((d) => d.x), ...spans.flatMap((s) => [s.from, s.to]).filter((x): x is number => x !== null)];
  let lo = Math.min(...(xs.length ? xs : [0]));
  let hi = Math.max(...(xs.length ? xs : [0]));
  // Next to a huge number a gap of 4 disappears, and ticks that far out would never end.
  const spread = Math.max(hi - lo, 4, Math.max(Math.abs(lo), Math.abs(hi)) * 1e-9);
  lo -= spread * 0.45;
  hi += spread * 0.45;
  if (lo > 0 && lo < spread * 0.6) lo = -spread * 0.1;
  if (hi < 0 && -hi < spread * 0.6) hi = spread * 0.1;
  const X = (x: number) => 18 + ((x - lo) / (hi - lo)) * (W - 36);
  const step = niceStep((hi - lo) / 9);
  const ticks: number[] = [];
  for (let t = Math.ceil(lo / step) * step; t <= hi + 1e-9 && ticks.length < 60; t += step) ticks.push(Math.round(t / step) * step);
  const y = 36;
  return (
    <svg className="fig kit-numline" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label}>
      <line x1={8} y1={y} x2={W - 8} y2={y} className="fig-axis" />
      <path d={`M14,${y - 4} L7,${y} L14,${y + 4} M${W - 14},${y - 4} L${W - 7},${y} L${W - 14},${y + 4}`} className="fig-axis" fill="none" />
      {ticks.map((t) => (
        <g key={t}>
          <line x1={X(t)} y1={y - 4} x2={X(t)} y2={y + 4} className="fig-axis" />
          {!dots.some((d) => Math.abs(X(d.x) - X(t)) < 13 && Math.abs(d.x - t) > 1e-9) && (
            <text x={X(t)} y={y + 19} textAnchor="middle" className="fig-tick-label kit-numline-tick">
              {tick(t, step)}
            </text>
          )}
        </g>
      ))}
      {spans.map((s, i) => {
        const a = s.from === null ? 8 : X(s.from);
        const b = s.to === null ? W - 8 : X(s.to);
        return (
          <g key={i} className="kit-span">
            <line x1={a} y1={y} x2={b} y2={y} pathLength={1} />
            {s.from === null && <path d={`M16,${y - 6} L6,${y} L16,${y + 6}`} />}
            {s.to === null && <path d={`M${W - 16},${y - 6} L${W - 6},${y} L${W - 16},${y + 6}`} />}
          </g>
        );
      })}
      {dots.map((d, i) => (
        <g key={`d${i}`} className="kit-pop">
          <circle cx={X(d.x)} cy={y} r={5.5} className={`kit-dot ${d.open ? 'is-open' : ''}`} />
          <text x={X(d.x)} y={y - 13} textAnchor="middle" className="fig-label">
            {d.label ?? tick(d.x)}
          </text>
        </g>
      ))}
    </svg>
  );
}

// ─── Plot ──────────────────────────────────────────────────────────────

export interface PlotProps {
  label: string;
  /** Off: no numbers along the bottom, for pictures that label their own. */
  numbers?: boolean;
  x: [number, number];
  /** Left out: fitted to the curves and points. */
  y?: [number, number];
  curves?: { f: (x: number) => number; tone?: Tone; dash?: boolean; faint?: boolean; from?: number; to?: number }[];
  /** Curves given as points, joined up. */
  paths?: { pts: [number, number][]; tone?: Tone; dash?: boolean; faint?: boolean; close?: boolean; fill?: boolean }[];
  points?: { x: number; y: number; label?: string; open?: boolean; tone?: Tone }[];
  /** Fill between a curve and the x-axis (or a second curve). */
  shade?: { f: (x: number) => number; g?: (x: number) => number; from: number; to: number; tone?: Tone }[];
  bars?: { x0: number; x1: number; y: number; base?: number; tone?: Tone }[];
  vlines?: { x: number; label?: string; tone?: Tone }[];
  hlines?: { y: number; label?: string; tone?: Tone }[];
  /** False for a distribution, where the heights aren't read off. */
  yAxis?: boolean;
  /** Same scale both ways, so circles look round. */
  square?: boolean;
  w?: number;
  h?: number;
  xName?: string;
  yName?: string;
  arrows?: { from: [number, number]; to: [number, number]; tone?: Tone; label?: string; dash?: boolean }[];
  /** Anything else, drawn in the plot's coordinates. */
  children?: (X: (x: number) => number, Y: (y: number) => number) => ReactNode;
}

const SAMPLES = 220;

/** A graph of curves, points, shaded areas and bars. */
export function Plot({ label, x, y, curves = [], paths = [], points = [], shade = [], bars = [], vlines = [], hlines = [], arrows = [], yAxis = true, numbers = true, square, w = 320, h = 200, xName, yName, children }: PlotProps) {
  // Anything that isn't a real place (1/0) just isn't drawn.
  [points, vlines, hlines] = [points.filter((p) => Number.isFinite(p.x) && Number.isFinite(p.y)), vlines.filter((l) => Number.isFinite(l.x)), hlines.filter((l) => Number.isFinite(l.y))];
  const tidy = useTidyLabels();
  const clip = `kp${useId().replace(/[^\w-]/g, '')}`;
  const P = 10;
  let [x0, x1] = x;
  // Asked for a window too thin to tell its ends apart (a mean of 10³⁰, give or take 1).
  if (!(x1 - x0 > Math.max(Math.abs(x0), Math.abs(x1)) * 1e-12)) [x0, x1] = [x0 - Math.max(1, Math.abs(x0) * 0.2), x0 + Math.max(1, Math.abs(x0) * 0.2)];
  let [y0, y1] = y ?? fitY();
  if (!Number.isFinite(y0) || !Number.isFinite(y1)) [y0, y1] = [-5, 5];
  if (!(y1 - y0 > Math.max(Math.abs(y0), Math.abs(y1)) * 1e-12)) [y0, y1] = [y0 - Math.max(1, Math.abs(y0) * 0.2), y0 + Math.max(1, Math.abs(y0) * 0.2)];
  if (!Number.isFinite(x0) || !Number.isFinite(x1)) [x0, x1] = [-5, 5];

  function fitY(): [number, number] {
    const ys: number[] = [...points.map((p) => p.y), ...paths.flatMap((p) => p.pts.map((q) => q[1])), ...bars.flatMap((b) => [b.y, b.base ?? 0]), ...hlines.map((l) => l.y)];
    const seen: number[] = [];
    for (const c of curves) for (let i = 0; i <= SAMPLES; i++) {
      const at = x0 + ((x1 - x0) * i) / SAMPLES;
      if ((c.from !== undefined && at < c.from) || (c.to !== undefined && at > c.to)) continue;
      const v = c.f(at);
      if (Number.isFinite(v)) seen.push(v);
    }
    seen.sort((a, b) => a - b);
    // A curve shooting off (an asymptote, e^x) doesn't get to squash the rest flat.
    if (seen.length) {
      const q = (k: number) => seen[Math.min(seen.length - 1, Math.max(0, Math.floor(k * (seen.length - 1))))];
      const mid = q(0.9) - q(0.1) || 1;
      ys.push(Math.max(seen[0], q(0.1) - mid * 1.6), Math.min(seen[seen.length - 1], q(0.9) + mid * 1.6));
    }
    if (shade.some((s) => !s.g) || bars.length) ys.push(0);
    let lo = Math.min(...(ys.length ? ys : [-5]));
    let hi = Math.max(...(ys.length ? ys : [5]));
    // Flat (or only rounding dust apart): open it up, by enough to notice at any size.
    const size = Math.max(Math.abs(lo), Math.abs(hi));
    if (hi - lo < 1e-9 || hi - lo < size * 1e-12) {
      lo -= Math.max(1, size * 0.2);
      hi += Math.max(1, size * 0.2);
    }
    const pad = (hi - lo) * 0.12;
    return [lo - (lo === 0 ? pad * 0.35 : pad), hi + pad];
  }

  if (square) {
    const unit = Math.min((w - 2 * P) / (x1 - x0), (h - 2 * P) / (y1 - y0));
    const cx = (x0 + x1) / 2;
    const cy = (y0 + y1) / 2;
    [x0, x1] = [cx - (w - 2 * P) / unit / 2, cx + (w - 2 * P) / unit / 2];
    [y0, y1] = [cy - (h - 2 * P) / unit / 2, cy + (h - 2 * P) / unit / 2];
  }
  const X = (v: number) => P + ((v - x0) / (x1 - x0)) * (w - 2 * P);
  const Y = (v: number) => P + ((y1 - v) / (y1 - y0)) * (h - 2 * P);
  const stepX = niceStep((x1 - x0) / 9) || 1;
  const stepY = square ? stepX : niceStep((y1 - y0) / 6) || 1;
  const ticks = (lo: number, hi: number, step: number) => {
    const out: number[] = [];
    for (let t = Math.ceil(lo / step) * step, k = 0; t <= hi && k < 60; t += step, k++) out.push(Math.round(t / step) * step);
    return out;
  };
  const tx = ticks(x0, x1, stepX);
  const ty = ticks(y0, y1, stepY);
  const axisY = Math.min(Math.max(Y(0), P), h - P);
  const axisX = Math.min(Math.max(X(0), P), w - P);
  const Yc = (v: number) => Math.min(Math.max(Y(v), -3 * h), 4 * h);

  const trace = (f: (v: number) => number, from: number, to: number) => {
    let d = '';
    let pen = false;
    let last = 0;
    const steps = SAMPLES * 2;
    for (let i = 0; i <= steps; i++) {
      const at = from + ((to - from) * i) / steps;
      const v = f(at);
      // Off the graph's end, or a jump across an asymptote: lift the pen.
      if (!Number.isFinite(v) || (pen && Math.abs(v - last) > (y1 - y0) * 1.5 && Math.sign(v) !== Math.sign(last))) {
        pen = false;
        last = v;
        if (!Number.isFinite(v)) continue;
      }
      d += `${pen ? 'L' : 'M'}${X(at).toFixed(2)},${Yc(v).toFixed(2)}`;
      pen = true;
      last = v;
    }
    return d;
  };
  const area = (s: NonNullable<PlotProps['shade']>[number]) => {
    const from = Math.max(s.from, x0);
    const to = Math.min(s.to, x1);
    if (to <= from) return '';
    const top: string[] = [];
    const bottom: string[] = [];
    for (let i = 0; i <= SAMPLES; i++) {
      const at = from + ((to - from) * i) / SAMPLES;
      const a = s.f(at);
      const b = s.g ? s.g(at) : 0;
      if (!Number.isFinite(a) || !Number.isFinite(b)) continue;
      top.push(`${X(at).toFixed(2)},${Yc(a).toFixed(2)}`);
      bottom.unshift(`${X(at).toFixed(2)},${Yc(b).toFixed(2)}`);
    }
    return `M${[...top, ...bottom].join('L')}Z`;
  };
  // Labels go up and to the right of their point, or wherever else they don't land on another one.
  const dots = points.filter((p) => p.x >= x0 && p.x <= x1 && p.y >= y0 && p.y <= y1);
  const taken: [number, number, number, number][] = dots.map((p) => [X(p.x) - 5, Y(p.y) - 5, X(p.x) + 5, Y(p.y) + 5]);
  // Where the lines run, in the figure's own coordinates, so labels can stay off them.
  const ink: [number, number][] = [];
  if (dots.some((p) => p.label)) {
    const run = (pts: [number, number][]) => pts.forEach(([a, b], k) => {
      if (![a, b].every(Number.isFinite)) return;
      const prev = pts[k - 1];
      const n = prev && prev.every(Number.isFinite) && Math.abs(b - prev[1]) < h ? Math.min(60, Math.ceil(Math.hypot(a - prev[0], b - prev[1]) / 3)) : 1;
      for (let q = 1; q <= n; q++) ink.push(prev ? [prev[0] + ((a - prev[0]) * q) / n, prev[1] + ((b - prev[1]) * q) / n] : [a, b]);
    });
    for (const c of curves) { const [a, b] = [Math.max(c.from ?? x0, x0), Math.min(c.to ?? x1, x1)]; if (b > a) run(Array.from({ length: 101 }, (_, k) => { const v = a + ((b - a) * k) / 100; return [X(v), Y(c.f(v))]; })); }
    for (const q of paths) run(q.pts.map(([a, b]) => [X(a), Y(b)]));
    for (const l of vlines) run([[X(l.x), P], [X(l.x), h - P]]);
  }
  if (xName) taken.push([w - 11 - xName.length * 5, axisY - 13, w - 11, axisY - 3]);
  const placed = dots.map((p, i) => {
    const [px, py] = [X(p.x), Y(p.y)];
    const wide = (p.label?.length ?? 0) * 6.4;
    const spots = ([[8, -8, 'start'], [-8, -8, 'end'], [8, 16, 'start'], [-8, 16, 'end'], [0, -10, 'middle'], [0, 19, 'middle']] as const).map(([dx, dy, anchor]) => {
      const left = px + dx - (anchor === 'end' ? wide : anchor === 'middle' ? wide / 2 : 0);
      const box: [number, number, number, number] = [left, py + dy - 11, left + wide, py + dy + 2];
      const off = Math.max(0, 4 - box[0]) + Math.max(0, box[2] - w + 4) + Math.max(0, 4 - box[1]) + Math.max(0, box[3] - h + 2);
      const hits = taken.filter((t, j) => j !== i && box[0] < t[2] && box[2] > t[0] && box[1] < t[3] && box[3] > t[1]).length;
      const crossed = ink.reduce((c, [a, b]) => c + Number(a > box[0] && a < box[2] && b > box[1] + 1 && b < box[3]), 0);
      return { tx: px + dx, ty: py + dy, anchor, box, bad: off * 3 + hits * 40 + (crossed ? 12 + Math.min(20, crossed) : 0) };
    });
    const best = spots.reduce((a, b) => (b.bad < a.bad ? b : a));
    if (p.label) taken.push(best.box);
    return { p, ...best };
  });
  // A tick's number stays off when a point's label is already there.
  const covered = (x: number, y: number, wide: number) => placed.some(({ p, box }) => p.label && x < box[2] && x + wide > box[0] && y < box[3] && y + 9 > box[1]);
  return (
    <svg ref={tidy} className="fig kit-plot" viewBox={`0 0 ${w} ${h}`} role="img" aria-label={label}>
      <defs>
        <clipPath id={clip}>
          <rect x={P} y={P} width={w - 2 * P} height={h - 2 * P} rx={3} />
        </clipPath>
      </defs>
      <g clipPath={`url(#${clip})`}>
        {tx.map((t) => (
          <line key={`x${t}`} x1={X(t)} y1={P} x2={X(t)} y2={h - P} className="fig-grid" />
        ))}
        {ty.map((t) => (
          <line key={`y${t}`} x1={P} y1={Y(t)} x2={w - P} y2={Y(t)} className="fig-grid" />
        ))}
        {bars.map((b, i) => (
          <rect key={`b${i}`} x={X(b.x0)} width={Math.max(0, X(b.x1) - X(b.x0))} y={Math.min(Yc(b.y), Yc(b.base ?? 0))} height={Math.abs(Yc(b.y) - Yc(b.base ?? 0))} className="kit-bar" data-tone={b.tone ?? 'accent'} style={{ animationDelay: `${Math.min(i * 18, 500)}ms` }} />
        ))}
        {shade.map((s, i) => (
          <path key={`s${i}`} d={area(s)} className="kit-area" data-tone={s.tone ?? 'accent'} />
        ))}
        <line x1={P} y1={axisY} x2={w - P} y2={axisY} className="fig-axis" />
        {yAxis && <line x1={axisX} y1={P} x2={axisX} y2={h - P} className="fig-axis" />}
        {vlines.map((l, i) => (
          <line key={`v${i}`} x1={X(l.x)} y1={P} x2={X(l.x)} y2={h - P} className="kit-guide" data-tone={l.tone ?? 'ink'} />
        ))}
        {hlines.map((l, i) => (
          <line key={`h${i}`} x1={P} y1={Y(l.y)} x2={w - P} y2={Y(l.y)} className="kit-guide" data-tone={l.tone ?? 'ink'} />
        ))}
        {paths.map((p, i) => (
          <path key={`p${i}`} d={`M${p.pts.map(([a, b]) => `${X(a).toFixed(2)},${Yc(b).toFixed(2)}`).join('L')}${p.close ? 'Z' : ''}`} className={`kit-curve ${p.dash ? 'is-dash' : ''} ${p.faint ? 'is-faint' : ''} ${p.fill ? 'is-filled' : ''}`} data-tone={p.tone ?? 'accent'} />
        ))}
        {curves.map((c, i) => (
          <path key={`c${i}`} d={trace(c.f, Math.max(c.from ?? x0, x0), Math.min(c.to ?? x1, x1))} pathLength={c.dash ? undefined : 1} className={`kit-curve is-drawn ${c.dash ? 'is-dash' : ''} ${c.faint ? 'is-faint' : ''}`} data-tone={c.tone ?? 'accent'} />
        ))}
        {arrows.map((a, i) => (
          <Arrow key={`a${i}`} x1={X(a.from[0])} y1={Y(a.from[1])} x2={X(a.to[0])} y2={Y(a.to[1])} tone={a.tone} dash={a.dash} label={a.label} />
        ))}
        {children?.(X, Y)}
      </g>
      {tx
        .filter((t) => numbers && (t !== 0 || !yAxis) && (tx.length < 7 || Math.round(t / stepX) % 2 === 0) && X(t) > 16 && X(t) < w - 12 && !covered(X(t) - 9, axisY + 2, 18) && !points.some((p) => p.label && Math.abs(X(p.x) - X(t)) < 14 && Math.abs(Y(p.y) - axisY) < 3))
        .map((t) => (
          <text key={`tx${t}`} x={X(t)} y={Math.min(axisY + 10, h - 1)} textAnchor="middle" className="fig-tick-label">
            {tick(t, stepX)}
          </text>
        ))}
      {ty
        .filter((t) => yAxis && t !== 0 && Y(t) > (yName ? 32 : 12) && Y(t) < h - 8 && !covered(axisX < 34 ? axisX + 4 : axisX - 27, Y(t) - 5, 24) && !points.some((p) => p.label && Math.abs(X(p.x) - axisX) < 44 && Math.abs(Y(p.y) - Y(t)) < 15))
        .map((t) => (
          <text key={`ty${t}`} x={axisX < 34 ? axisX + 4 : axisX - 3} y={Y(t) + 3} textAnchor={axisX < 34 ? 'start' : 'end'} className="fig-tick-label">
            {tick(t, stepY)}
          </text>
        ))}
      {vlines.map((l, i) => l.label && (
        <text key={`vl${i}`} x={Math.min(Math.max(X(l.x) + 4, 12), w - 40)} y={18 + (i % 2) * 11} className="fig-tick-label kit-guide-label">
          {typeof l.label === 'string' ? grouped(l.label) : l.label}
        </text>
      ))}
      {hlines.map((l, i) => l.label && (
        <text key={`hl${i}`} x={w - 12} y={Y(l.y) - 3} textAnchor="end" className="fig-tick-label kit-guide-label">
          {typeof l.label === 'string' ? grouped(l.label) : l.label}
        </text>
      ))}
      {xName && (
        <text x={w - 11} y={axisY - 5} textAnchor="end" className="fig-tick-label kit-axis-name">
          {xName}
        </text>
      )}
      {yName && (
        <text x={axisX + 5} y={18} className="fig-tick-label kit-axis-name">
          {yName}
        </text>
      )}
      {placed.map(({ p, tx, ty, anchor }, i) => (
        <g key={`pt${i}`} className="kit-pop">
          <circle cx={X(p.x)} cy={Y(p.y)} r={4} className={`kit-dot ${p.open ? 'is-open' : ''}`} data-tone={p.tone ?? 'accent'} />
          {p.label && (
            <text x={tx} y={ty} textAnchor={anchor} className="fig-label kit-point-label">
              {typeof p.label === 'string' ? grouped(p.label) : p.label}
            </text>
          )}
        </g>
      ))}
    </svg>
  );
}

/** An arrow in the figure's own coordinates, with its label beside the middle (or the tip). */
export function Arrow({ x1, y1, x2, y2, tone = 'accent', label, dash, at = 0.5, thin }: { x1: number; y1: number; x2: number; y2: number; tone?: Tone; label?: string; dash?: boolean; at?: number; thin?: boolean }) {
  const L = Math.hypot(x2 - x1, y2 - y1);
  if (L < 1) return null;
  const [ux, uy] = [(x2 - x1) / L, (y2 - y1) / L];
  const h = Math.min(thin ? 4 : 8, L * 0.6);
  const [bx, by] = [x2 - ux * h, y2 - uy * h];
  const k = h * 0.5;
  // The label sits off to the side that points up, or right for an upright arrow.
  const side = -uy < -1e-6 || (Math.abs(uy) < 1e-6 && ux < 0) ? -1 : 1;
  const [lx, ly] = [x1 + (x2 - x1) * at + uy * 11 * side, y1 + (y2 - y1) * at - ux * 11 * side];
  return (
    <g className={`kit-arrow ${dash ? 'is-dash' : ''} ${thin ? 'is-thin' : ''}`} data-tone={tone}>
      <line x1={x1} y1={y1} x2={bx} y2={by} />
      <path d={`M${x2},${y2} L${bx - uy * k},${by + ux * k} L${bx + uy * k},${by - ux * k} Z`} />
      {label && (
        <text x={lx} y={ly + 4} textAnchor={Math.abs(uy) > 0.5 ? (uy * side > 0 ? 'start' : 'end') : 'middle'} className="fig-label kit-point-label">
          {label}
        </text>
      )}
    </g>
  );
}

// ─── Bars ──────────────────────────────────────────────────────────────

/** Labelled bars side by side; one can be lit. */
export function Bars({ items, label, unit = '' }: { items: { label: string; value: number; lit?: boolean; tone?: Tone; note?: string }[]; label: string; unit?: string }) {
  const max = Math.max(...items.map((i) => Math.abs(i.value)), 1e-12);
  return (
    <div className="kit-bars" role="img" aria-label={label}>
      {items.map((b, i) => (
        <div key={i} className={`kit-bars-row ${b.lit ? 'is-lit' : ''}`}>
          <span className="kit-bars-label">{b.label}</span>
          <span className="kit-bars-track">
            <i data-tone={b.tone ?? 'accent'} style={{ width: `${(Math.abs(b.value) / max) * 100}%`, animationDelay: `${i * 40}ms` }} />
          </span>
          <span className="kit-bars-value">{b.note ?? grouped(`${np(b.value)}${unit}`)}</span>
        </div>
      ))}
    </div>
  );
}

// ─── Grid of math ──────────────────────────────────────────────────────

/** A table of math with headers down the side and along the top: the box method, matrices, Punnett squares. */
export function MathGrid({ top, side, cells, label, corner = '', tones }: { top?: string[]; side?: string[]; cells: string[][]; label: string; corner?: string; tones?: (Tone | undefined)[][] }) {
  return (
    <div className="kit-grid-wrap">
      <table className="kit-grid" aria-label={label}>
        {top && (
          <thead>
            <tr>
              {side && <th aria-hidden={!corner}>{corner && <MathView m={corner} size="sm" />}</th>}
              {top.map((t, i) => (
                <th key={i} scope="col">
                  <MathView m={t} />
                </th>
              ))}
            </tr>
          </thead>
        )}
        <tbody>
          {cells.map((row, r) => (
            <tr key={r}>
              {side && (
                <th scope="row">
                  <MathView m={side[r]} />
                </th>
              )}
              {row.map((c, k) => (
                <td key={k} data-tone={tones?.[r]?.[k]} style={{ animationDelay: `${(r * row.length + k) * 45}ms` }}>
                  <MathView m={c} />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Two or more columns that sit side by side when there's room. */
export function Row({ children }: { children: ReactNode }) {
  return <div className="kit-row">{children}</div>;
}

/** Pictures one above the other. */
export function Stack({ children, box }: { children: ReactNode; box?: RefObject<HTMLDivElement> }) {
  return <div ref={box} className="kit-stack">{children}</div>;
}

/** Memoised value for a live picture: works out `make` again only when `on` changes. */
export function useStable<T>(make: () => T, on: string): T {
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(make, [on]);
}
