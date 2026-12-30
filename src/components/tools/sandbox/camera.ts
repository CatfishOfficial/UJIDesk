/**
 * The sandbox's camera: which part of the world (metres, y up) the stage
 * shows, and how big. The stage draws the world inside one SVG group scaled by
 * the camera (worldTransform), so shapes are written in metres; labels and
 * handles are drawn on top in pixels, through `px`.
 */
import { isBody, isRound, platformEnds, rampCorners, toWorld, type El, type Setup, type Vec } from '../../../physics/sandbox/model';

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
export function extent(el: El, setup: Setup): Vec[] {
  if (isBody(el)) {
    const r = isRound(el) ? el.r : Math.hypot(el.w, el.h) / 2;
    return [
      { x: el.x - r, y: el.y - r },
      { x: el.x + r, y: el.y + r },
    ];
  }
  switch (el.kind) {
    case 'ramp':
      return rampCorners(el);
    case 'platform':
    case 'conveyor':
      return platformEnds(el);
    case 'fan':
      return [
        { x: el.x - 0.45, y: el.y - 0.45 },
        { x: el.x + 0.45, y: el.y + 0.45 },
      ];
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
  if (!pts.length) pts.push(...(ow < 500 ? [{ x: -2, y: 0 }, { x: 2, y: 5 }] : ow < 1000 ? [{ x: -3.5, y: 0 }, { x: 3.5, y: 4 }] : [{ x: -6, y: 0 }, { x: 6, y: 5 }]));
  // The ground under them shows too.
  if (setup.world.ground) pts.push({ x: (Math.min(...pts.map((p) => p.x)) + Math.max(...pts.map((p) => p.x))) / 2, y: 0 });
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
  const cam = framed(x0, x1, y0, y1, scale, ins);
  // Wide and low: keep the ground near the bottom, with the room above it.
  if (setup.world.ground && y0 < 0 && y0 > -0.13 * (y1 - y0)) cam.cy = Math.max(cam.cy, (h / 2 - ins.bottom - 20) / scale);
  return cam;
}

/** Whether any of these things is on screen. */
export function anyInView(setup: Setup, cam: Camera, w: number, h: number): boolean {
  return setup.els.some((el) => {
    const pts = extent(el, setup).map((p) => px(cam, w, h, p));
    if (!pts.length) return false;
    const xs = pts.map((p) => p.x);
    const ys = pts.map((p) => p.y);
    return Math.max(...xs) > 0 && Math.min(...xs) < w && Math.max(...ys) > 0 && Math.min(...ys) < h;
  });
}

/** A round grid spacing (1, 2 or 5 × a power of ten) with squares about `target` pixels wide. */
export function gridStep(scale: number, target = 48): number {
  const raw = target / scale;
  const p = 10 ** Math.floor(Math.log10(raw));
  const m = raw / p;
  return (m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10) * p;
}
