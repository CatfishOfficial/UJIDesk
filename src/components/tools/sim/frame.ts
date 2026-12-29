/**
 * Fitting a scene's world (metres, y up) onto the stage (pixels, y down),
 * with the same scale both ways so a 1 m square looks square.
 */

export interface View {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
}

export interface Frame {
  /** Pixels per metre. */
  scale: number;
  w: number;
  h: number;
  view: View;
  px: (x: number, y: number) => [number, number];
  world: (p: { x: number; y: number }) => { x: number; y: number };
}

/** Grows a view by a fraction on every side, and to at least a minimum size. */
export function pad(v: View, frac = 0.08, min = 1): View {
  const cx = (v.x0 + v.x1) / 2;
  const cy = (v.y0 + v.y1) / 2;
  const w = Math.max(min, v.x1 - v.x0) * (1 + 2 * frac);
  const h = Math.max(min / 2, v.y1 - v.y0) * (1 + 2 * frac);
  return { x0: cx - w / 2, x1: cx + w / 2, y0: cy - h / 2, y1: cy + h / 2 };
}

export function makeFrame(view: View, w: number, h: number, margin = 14): Frame {
  const vw = Math.max(1e-6, view.x1 - view.x0);
  const vh = Math.max(1e-6, view.y1 - view.y0);
  const scale = Math.min((w - 2 * margin) / vw, (h - 2 * margin) / vh);
  // Centred, with any spare room split evenly.
  const ox = (w - scale * vw) / 2;
  const oy = (h - scale * vh) / 2;
  return {
    scale,
    w,
    h,
    view,
    px: (x, y) => [ox + (x - view.x0) * scale, h - oy - (y - view.y0) * scale],
    world: (p) => ({ x: view.x0 + (p.x - ox) / scale, y: view.y0 + (h - oy - p.y) / scale }),
  };
}

/** A round step (1, 2 or 5 times a power of ten) giving about `count` steps across a span. */
export function niceStep(span: number, count = 6): number {
  const raw = Math.max(1e-9, span / count);
  const p = 10 ** Math.floor(Math.log10(raw));
  const m = raw / p;
  return (m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10) * p;
}

/** A number for a readout: 3 significant figures, a real minus sign, and its unit. */
export function fmt(v: number | null | undefined, unit = '', sig = 3): string {
  if (v === null || v === undefined || !Number.isFinite(v)) return '–';
  const n = Math.abs(v) < 1e-9 ? 0 : Number(v.toPrecision(sig));
  const s = Math.abs(n) >= 1e6 || (n !== 0 && Math.abs(n) < 1e-3) ? n.toExponential(2) : String(n);
  const u = unit.replace(/\^2/g, '²');
  return `${s.replace('-', '−')}${u ? (u === '°' ? '°' : ` ${u}`) : ''}`;
}
