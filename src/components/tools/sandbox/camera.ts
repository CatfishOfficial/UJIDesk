/**
 * The sandbox's camera: which part of the world (metres, y up) the stage
 * shows, and how big. The stage draws the world inside one SVG group scaled by
 * the camera (worldTransform), so shapes are written in metres; labels and
 * handles are drawn on top in pixels, through `px`.
 */
import { isBody, platformEnds, rampCorners, toWorld, type El, type Setup, type Vec } from '../../../physics/sandbox/model';

export interface Camera {
  /** The world point at the middle of the stage. */
  cx: number;
  cy: number;
  /** Pixels per metre. */
  scale: number;
}

/** How much of each side of the stage is covered by floating panels (pixels): fitting keeps things in the open part. */
export interface Insets {
  top: number;
  right: number;
  bottom: number;
  left: number;
}
const NONE: Insets = { top: 0, right: 0, bottom: 0, left: 0 };

/** A camera framing [x0, x1] × [y0, y1] at `scale` in the open part of the stage. */
function framed(x0: number, x1: number, y0: number, y1: number, scale: number, ins: Insets): Camera {
  // The open part's middle sits (left − right) / 2 right of the stage's middle, and (top − bottom) / 2 below it.
  return { cx: (x0 + x1) / 2 - (ins.left - ins.right) / 2 / scale, cy: (y0 + y1) / 2 + (ins.top - ins.bottom) / 2 / scale, scale };
}

export const MIN_SCALE = 4;
export const MAX_SCALE = 1200;

export const px = (cam: Camera, w: number, h: number, p: Vec): Vec => ({ x: w / 2 + (p.x - cam.cx) * cam.scale, y: h / 2 - (p.y - cam.cy) * cam.scale });
export const toWorldPt = (cam: Camera, w: number, h: number, p: Vec): Vec => ({ x: cam.cx + (p.x - w / 2) / cam.scale, y: cam.cy - (p.y - h / 2) / cam.scale });

/** The SVG transform that turns metres into the stage's pixels. */
export const worldTransform = (cam: Camera, w: number, h: number) => `translate(${w / 2 - cam.cx * cam.scale} ${h / 2 + cam.cy * cam.scale}) scale(${cam.scale} ${-cam.scale})`;

/** Zooms by `factor`, keeping the world point under `at` (pixels) where it is. */
export function zoomAt(cam: Camera, w: number, h: number, at: Vec, factor: number): Camera {
  const scale = Math.min(MAX_SCALE, Math.max(MIN_SCALE, cam.scale * factor));
  const p = toWorldPt(cam, w, h, at);
  return { scale, cx: p.x - (at.x - w / 2) / scale, cy: p.y + (at.y - h / 2) / scale };
}

/** The points an element covers, for fitting the camera round a setup. */
function extent(el: El, setup: Setup): Vec[] {
  if (isBody(el)) {
    const r = el.kind === 'ball' ? el.r : Math.hypot(el.w, el.h) / 2;
    return [
      { x: el.x - r, y: el.y - r },
      { x: el.x + r, y: el.y + r },
    ];
  }
  switch (el.kind) {
    case 'ramp':
      return rampCorners(el);
    case 'platform':
      return platformEnds(el);
    case 'gate': {
      const a = (el.angle * Math.PI) / 180;
      const d = { x: (Math.cos(a) * el.length) / 2, y: (Math.sin(a) * el.length) / 2 };
      return [
        { x: el.x - d.x, y: el.y - d.y },
        { x: el.x + d.x, y: el.y + d.y },
      ];
    }
    case 'pulley':
      return [
        { x: el.x - el.r, y: el.y - el.r },
        { x: el.x + el.r, y: el.y + el.r },
      ];
    case 'spring':
    case 'rope':
    case 'rod':
      return [el.a, el.b].flatMap((end) => {
        if ('world' in end) return [end.world];
        const b = setup.els.find((x) => x.id === end.body);
        return b && isBody(b) ? [toWorld(b, end.at)] : [];
      });
    default:
      return [];
  }
}

/** A camera that shows the whole setup (and `extra` points, like where things will go), with room round it. */
export function fitCamera(setup: Setup, w: number, h: number, extra: Vec[] = [], ins: Insets = NONE): Camera {
  const ow = Math.max(120, w - ins.left - ins.right);
  const oh = Math.max(120, h - ins.top - ins.bottom);
  const pts = [...setup.els.flatMap((e) => extent(e, setup)), ...extra];
  if (setup.world.ground) pts.push({ x: 0, y: 0 });
  if (!pts.length) pts.push({ x: -2, y: 0 }, { x: 2, y: 2 });
  let x0 = Math.min(...pts.map((p) => p.x));
  let x1 = Math.max(...pts.map((p) => p.x));
  let y0 = Math.min(...pts.map((p) => p.y));
  let y1 = Math.max(...pts.map((p) => p.y));
  // At least 3 m across and 2 m high, so a lone ball doesn't fill the stage.
  const grow = (lo: number, hi: number, min: number) => {
    const c = (lo + hi) / 2;
    const half = Math.max(min, hi - lo) / 2;
    return [c - half, c + half];
  };
  [x0, x1] = grow(x0, x1, 3);
  [y0, y1] = grow(y0, y1, 2);
  // With nothing below the ground, keep the ground low on the stage: a strip of it, not half the view.
  if (setup.world.ground && Math.min(...pts.map((p) => p.y)) >= -0.01) {
    const span = y1 - y0;
    y0 = -0.12 * span;
    y1 = y0 + span;
  }
  const scale = Math.min(MAX_SCALE, Math.max(MIN_SCALE, Math.min((ow * 0.86) / (x1 - x0), (oh * 0.82) / (y1 - y0))));
  return framed(x0, x1, y0, y1, scale, ins);
}

/** The camera, zoomed out only as far as needed to also show `pts` (where things will go). */
export function include(cam: Camera, w: number, h: number, pts: Vec[], ins: Insets = NONE): Camera {
  if (!pts.length) return cam;
  const tl = toWorldPt(cam, w, h, { x: ins.left, y: ins.top });
  const br = toWorldPt(cam, w, h, { x: w - ins.right, y: h - ins.bottom });
  const pad = 30 / cam.scale;
  if (pts.every((p) => p.x > tl.x + pad && p.x < br.x - pad && p.y < tl.y - pad && p.y > br.y + pad)) return cam;
  const x0 = Math.min(tl.x, ...pts.map((p) => p.x));
  const x1 = Math.max(br.x, ...pts.map((p) => p.x));
  const y0 = Math.min(br.y, ...pts.map((p) => p.y));
  const y1 = Math.max(tl.y, ...pts.map((p) => p.y));
  const ow = Math.max(120, w - ins.left - ins.right);
  const oh = Math.max(120, h - ins.top - ins.bottom);
  const scale = Math.max(MIN_SCALE, Math.min((ow * 0.9) / (x1 - x0), (oh * 0.88) / (y1 - y0)));
  return framed(x0, x1, y0, y1, scale, ins);
}

/** A round grid spacing (1, 2 or 5 × a power of ten) with squares about `target` pixels wide. */
export function gridStep(scale: number, target = 48): number {
  const raw = target / scale;
  const p = 10 ** Math.floor(Math.log10(raw));
  const m = raw / p;
  return (m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10) * p;
}
