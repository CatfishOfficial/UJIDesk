/**
 * Painting the way the Stars sky does it: small pixels (3 on screen), real light on real shapes, and
 * colours that step from dark to light with a fine checker of dots between the steps. Everything that
 * holds still is painted once, pixel by pixel; a scene then only moves what moves.
 */
import { layer, mix, rgb } from './kit';

/** The size of a painted pixel on screen, the same as Stars and Pixel waves. */
export const UNIT = 3;

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((n) => (n + 0.5) / 16);
export const clamp = (v: number, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
export const smooth = (a: number, b: number, v: number) => { const k = clamp((v - a) / (b - a)); return k * k * (3 - 2 * k); };

export type Noise = (x: number, y: number) => number;

/** Soft random hills and valleys, 0 to 1. */
export function noiseOf(rand: () => number): Noise {
  const N = 256;
  const v = Float32Array.from({ length: N * N }, rand);
  return (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y);
    let fx = x - xi, fy = y - yi;
    fx = fx * fx * (3 - 2 * fx);
    fy = fy * fy * (3 - 2 * fy);
    const x0 = xi & 255, x1 = (xi + 1) & 255, y0 = (yi & 255) * N, y1 = ((yi + 1) & 255) * N;
    const a = v[y0 + x0], b = v[y1 + x0];
    const top = a + (v[y0 + x1] - a) * fx;
    return top + (b + (v[y1 + x1] - b) * fx - top) * fy;
  };
}

/** The same, with finer and finer detail on top. */
export function fbm(n: Noise, x: number, y: number, octaves = 4): number {
  let sum = 0, amp = 0.5, all = 0;
  for (let i = 0; i < octaves; i++) {
    sum += n(x, y) * amp;
    all += amp;
    amp *= 0.5;
    x = x * 2.03 + 17.1;
    y = y * 2.03 + 9.2;
  }
  return sum / all;
}

/** Colours from dark to light, as many steps as asked for. */
export interface Ramp { n: number; r: number[]; g: number[]; b: number[] }
export function ramp(keys: string[], steps = 8): Ramp {
  const cols = keys.map(rgb);
  const out: Ramp = { n: steps, r: [], g: [], b: [] };
  for (let i = 0; i < steps; i++) {
    const at = (i / (steps - 1)) * (cols.length - 1);
    const k = Math.min(cols.length - 2, Math.floor(at));
    const [a, b] = [cols[k], cols[k + 1]];
    out.r.push(Math.round(a[0] + (b[0] - a[0]) * (at - k)));
    out.g.push(Math.round(a[1] + (b[1] - a[1]) * (at - k)));
    out.b.push(Math.round(a[2] + (b[2] - a[2]) * (at - k)));
  }
  return out;
}
/** A ramp seen through air: everything leans toward the sky's colour. */
export const hazy = (keys: string[], air: string, k: number) => keys.map((x) => mix(air, x, k));

/** A picture painted pixel by pixel. */
export class Painting {
  readonly img: ImageData;
  constructor(readonly w: number, readonly h: number) {
    this.img = new ImageData(Math.max(1, w), Math.max(1, h));
  }
  /** One pixel, light v (0 dark, 1 light) on a ramp. The dots between two steps come from where the pixel is. */
  put(x: number, y: number, c: Ramp, v: number, a = 1) {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    const d = BAYER[(y & 3) * 4 + (x & 3)];
    const i = Math.min(c.n - 1, Math.floor(clamp(v) * (c.n - 1) + d));
    const o = (y * this.w + x) * 4;
    const p = this.img.data;
    if (a >= 1 || !p[o + 3]) {
      p[o] = c.r[i]; p[o + 1] = c.g[i]; p[o + 2] = c.b[i];
      p[o + 3] = Math.round(255 * a);
    } else {
      p[o] += (c.r[i] - p[o]) * a; p[o + 1] += (c.g[i] - p[o + 1]) * a; p[o + 2] += (c.b[i] - p[o + 2]) * a;
    }
  }
  /** True for a pixel that should show at strength k, in dots. */
  static dot(x: number, y: number, k: number) { return k > BAYER[(y & 3) * 4 + (x & 3)]; }
  canvas(): HTMLCanvasElement {
    const [c, g] = layer(this.w, this.h);
    g.putImageData(this.img, 0, 0);
    return c;
  }
}

/** A round light, fading out in dots. */
export function glow(p: Painting, cx: number, cy: number, r: number, color: string, strength = 1, flat = 1) {
  const c = ramp([color, color], 2);
  for (let y = Math.max(0, Math.floor(cy - r)); y < Math.min(p.h, cy + r); y++)
    for (let x = Math.max(0, Math.floor(cx - r)); x < Math.min(p.w, cx + r); x++) {
      const k = 1 - Math.hypot(x - cx, (y - cy) * flat) / r;
      if (k <= 0) continue;
      // Four rings of brightness, dotted into each other.
      const v = Math.floor(k * k * strength * 6 + BAYER[(y & 3) * 4 + (x & 3)]) / 6;
      if (v > 0) p.put(x, y, c, 1, Math.min(0.92, v));
    }
}

export interface Puff { x: number; y: number; r: number }
/**
 * Soft round lumps grown together and lit from one side: clouds, and the crowns of trees.
 * `sun` is where the light comes from (x right, y down).
 */
export function puffs(w: number, h: number, list: Puff[], c: Ramp, n: Noise, o: { sun: [number, number]; rough?: number; grain?: number; floor?: number; dark?: number; seed?: number; pad?: number }): HTMLCanvasElement {
  const p = new Painting(w, h);
  const { sun: [sx, sy], rough = 0.35, grain = 0.12, floor = h + 1, dark = 0.3, seed = 0, pad = 0 } = o;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const wob = (fbm(n, (x - pad) * grain + seed, y * grain + seed, 3) - 0.5) * 2;
      let z = 0, nx = 0, ny = 0, all = 0;
      for (const q of list) {
        const dx = (x - q.x) / q.r, dy = (y - q.y) / q.r;
        const d = dx * dx + dy * dy - wob * rough;
        if (d >= 1) continue;
        // Lumps melt into each other: each counts by how much it stands out here.
        const up = (1 - d) * q.r;
        const k = up * up;
        z = Math.max(z, up);
        nx += dx * k;
        ny += dy * k;
        all += k;
      }
      if (z <= 0) continue;
      nx /= all;
      ny /= all;
      // The underside is flat and frays.
      const under = (y - floor + wob * 4) / 5;
      if (under > 1 || (under > 0 && !Painting.dot(x, y, 1 - under))) continue;
      const light = 0.56 + (nx * sx + ny * sy) * 0.52 + wob * 0.2 - dark * smooth(floor - h * 0.55, floor, y);
      p.put(x, y, c, light);
    }
  return p.canvas();
}

/** A fair-weather cloud, w wide. */
export function cumulus(w: number, c: Ramp, n: Noise, rand: () => number, sun: [number, number] = [-0.5, -0.8]): HTMLCanvasElement {
  const h = Math.round(w * 0.46);
  const list: Puff[] = [];
  const peak = 0.35 + rand() * 0.3;
  for (let i = 0; i < 16; i++) {
    const k = 0.1 + (i / 15) * 0.8;
    const tall = Math.max(0.12, 1 - Math.abs(k - peak) / (k < peak ? peak : 1 - peak)) * (0.75 + rand() * 0.25);
    const r = w * (0.055 + tall * 0.085);
    list.push({ x: w * k, y: h * 0.8 - r * 0.5 - tall * h * 0.3 * rand(), r }, { x: w * k + (rand() - 0.5) * r, y: h * 0.8 - r * 0.35, r: r * 0.8 });
  }
  // Room at the sides, so no lump is cut off.
  const pad = Math.ceil(w * 0.08);
  for (const q of list) q.x += pad;
  return puffs(w + pad * 2, h, list, c, n, { sun, pad, floor: h * 0.82, grain: 9 / w + 0.05, rough: 0.55, seed: rand() * 200 });
}

/** Rolling ground: how high it stands at each x, smooth, from a few slow waves [length, height, start]. */
export const rolling = (w: number, base: number, waves: [number, number, number][]): Float32Array =>
  Float32Array.from({ length: w }, (_, x) => base + waves.reduce((s, [len, up, at]) => s + Math.sin((x / len) * Math.PI * 2 + at) * up, 0));

/** Paints ground under a line, lit as if it curved away from you. */
export function ground(p: Painting, top: Float32Array, c: Ramp, light: (x: number, y: number, deep: number, slope: number) => number, until = p.h) {
  for (let x = 0; x < p.w; x++) {
    const slope = (top[Math.min(p.w - 1, x + 3)] - top[Math.max(0, x - 3)]) / 6;
    for (let y = Math.max(0, Math.round(top[x])); y < until; y++) p.put(x, y, c, light(x, y, y - top[x], slope));
  }
}

/** A sky from top to bottom, in dotted steps. */
export function sky(p: Painting, keys: string[], bottom = p.h, steps = keys.length * 3) {
  const c = ramp(keys, steps);
  for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) p.put(x, y, c, y / bottom);
}

/** Stars, most of them faint. */
export function stars(p: Painting, count: number, low: number, rand: () => number, tint = '#ffffff') {
  const c = ramp([tint, tint], 2);
  for (let i = 0; i < count; i++) {
    const x = Math.floor(rand() * p.w), y = Math.floor(rand() ** 1.3 * low);
    const b = rand() ** 3;
    p.put(x, y, c, 1, 0.25 + b * 0.7);
    if (b > 0.72) for (const [a, d] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) p.put(x + a, y + d, c, 1, 0.3);
  }
}

/** A moon with its seas, or a sun. */
export function moon(p: Painting, cx: number, cy: number, r: number, n: Noise, keys = ['#c9c6d8', '#f3eedd', '#fffbea']) {
  const c = ramp(keys, 6);
  for (let y = -r; y <= r; y++)
    for (let x = -r; x <= r; x++) {
      const d = Math.hypot(x, y) / (r + 0.3);
      if (d <= 1) p.put(Math.round(cx) + x, Math.round(cy) + y, c, 0.95 - d * d * 0.25 - smooth(0.5, 0.72, fbm(n, x / r + 40, y / r + 7, 3)) * 0.6);
    }
}

/**
 * A bank of haze to slide across a scene. Its two ends meet, so it can go round for ever.
 * `core` is where it's thickest, from 0 (top) to 1 (bottom).
 */
export function haze(wide: number, h: number, color: string, n: Noise, o: { seed?: number; size?: number; core?: number; strength?: number } = {}): HTMLCanvasElement {
  const { seed = 0, size = 0.011, core = 0.65, strength = 0.7 } = o;
  // Fours, so the checker of dots carries on over the join.
  const w = Math.max(4, Math.round(wide / 4) * 4);
  const p = new Painting(w, h);
  const c = ramp([color, color], 2);
  const seam = w * 0.3;
  const at = (x: number, y: number) => fbm(n, x * size + seed, y * size * 3.2 + seed, 4);
  for (let y = 0; y < h; y++) {
    const v = y / h;
    const thick = smooth(0, core, v) * smooth(1, core, v) * strength;
    for (let x = 0; x < w; x++) {
      const k = smooth(0.28, 0.72, x < seam ? at(x + w, y) + (at(x, y) - at(x + w, y)) * (x / seam) : at(x, y)) * thick;
      const q = Math.floor(k * 8 + (Painting.dot(x, y, (k * 8) % 1) ? 1 : 0)) / 8;
      if (q > 0) p.put(x, y, c, 1, q);
    }
  }
  return p.canvas();
}

/** Draws a bank of haze moved along by `by` dots. */
export function slide(g: CanvasRenderingContext2D, img: HTMLCanvasElement, by: number, y: number) {
  const x = Math.round(((by % img.width) + img.width) % img.width) - img.width;
  for (let i = x; i < g.canvas.width; i += img.width) g.drawImage(img, i, Math.round(y));
}

/** A round light as a picture, to be laid over a scene with 'lighter'. */
export function lamp(r: number, color: string, strength = 1): HTMLCanvasElement {
  const p = new Painting(r * 2 + 1, r * 2 + 1);
  glow(p, r, r, r, color, strength);
  return p.canvas();
}
