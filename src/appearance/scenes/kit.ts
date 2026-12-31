/**
 * The drawn backgrounds (Customize → Background). Each scene is a small painting that moves:
 * setup() paints everything that holds still once, and gives back a function that draws a frame.
 * Pixel scenes are painted small and scaled up, so a whole screen costs about as much as a photo.
 */
import { mix, rgb, type SceneColors } from '../colors';

export { mix, rgb, type SceneColors };

/** Where the mouse is, in the scene's own units, or far away. */
export interface Pointer {
  x: number;
  y: number;
  /** A button is down: something is being dragged. */
  held?: boolean;
}

export type Frame = (g: CanvasRenderingContext2D, t: number, p: Pointer) => void;

export interface Scene {
  /** Screen pixels per painted pixel. 1 is a smooth drawing, 3 or more is pixel art. */
  unit: number;
  fps: number;
  /** Drawn at the screen's own sharpness, still in big dots, so slow clouds can glide a screen pixel at a time. */
  glide?: boolean;
  /** The moment to show when nothing may move, in seconds. */
  still?: number;
  /** `extra` is what the desk knows that a colour can't say, like which fish have been caught. */
  setup: (w: number, h: number, c: SceneColors, rand: () => number, extra?: Record<string, unknown>) => Frame;
}

export const NOWHERE: Pointer = { x: -9999, y: -9999 };

/** The same "random" numbers every time, so a scene looks the same after a resize or a reload. */
export function seeded(seed = 7): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function layer(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.ceil(w));
  c.height = Math.max(1, Math.ceil(h));
  return [c, c.getContext('2d')!];
}

export const alpha = (hex: string, a: number) => {
  const [r, g, b] = rgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${a})`;
};

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((n) => (n + 0.5) / 16);

/** A sky in a few flat colours, blended the pixel-art way: with a checker of dots, no in-between shades. */
export function ditherSky(g: CanvasRenderingContext2D, w: number, h: number, stops: string[]) {
  const img = g.createImageData(w, h);
  const cols = stops.map(rgb);
  for (let y = 0; y < h; y++) {
    const at = (y / Math.max(1, h - 1)) * (cols.length - 1);
    const i = Math.min(cols.length - 2, Math.floor(at));
    const f = at - i;
    // Flat for a while, dots only near the change.
    const k = Math.max(0, Math.min(1, (f - 0.25) / 0.5));
    for (let x = 0; x < w; x++) {
      const c = cols[k > BAYER[(y & 3) * 4 + (x & 3)] ? i + 1 : i];
      const o = (y * w + x) * 4;
      img.data[o] = c[0];
      img.data[o + 1] = c[1];
      img.data[o + 2] = c[2];
      img.data[o + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
}

/** A soft round light made of dots, fading outward. */
export function ditherGlow(r: number, color: string, strength = 1): HTMLCanvasElement {
  const [c, g] = layer(r * 2, r * 2);
  g.fillStyle = color;
  for (let y = 0; y < r * 2; y++)
    for (let x = 0; x < r * 2; x++) {
      const d = Math.hypot(x - r + 0.5, y - r + 0.5) / r;
      if (d < 1 && (1 - d) * (1 - d) * strength > BAYER[(y & 3) * 4 + (x & 3)]) g.fillRect(x, y, 1, 1);
    }
  return c;
}

/** Pixel art from text: one letter per pixel, '.' is empty. */
export function sprite(rows: string[], colors: Record<string, string>): HTMLCanvasElement {
  const [c, g] = layer(Math.max(...rows.map((r) => r.length)), rows.length);
  rows.forEach((row, y) =>
    [...row].forEach((k, x) => {
      if (!colors[k]) return;
      g.fillStyle = colors[k];
      g.fillRect(x, y, 1, 1);
    }),
  );
  return c;
}

export function flipped(c: HTMLCanvasElement): HTMLCanvasElement {
  const [o, g] = layer(c.width, c.height);
  g.translate(c.width, 0);
  g.scale(-1, 1);
  g.drawImage(c, 0, 0);
  return o;
}

export const box = (g: CanvasRenderingContext2D, color: string, x: number, y: number, w = 1, h = 1) => {
  g.fillStyle = color;
  g.fillRect(Math.round(x), Math.round(y), w, h);
};

/** A filled pixel disc. */
export function disc(g: CanvasRenderingContext2D, color: string, cx: number, cy: number, r: number) {
  g.fillStyle = color;
  for (let y = -r; y <= r; y++) {
    const half = Math.floor(Math.sqrt(r * r + r * 0.8 - y * y));
    if (half >= 0) g.fillRect(Math.round(cx) - half, Math.round(cy) + y, half * 2 + 1, 1);
  }
}

/** Rolling ground: the height at each x, from a few slow waves. */
export function ridge(w: number, base: number, size: number, rand: () => number, waves = 4): number[] {
  const parts = Array.from({ length: waves }, (_, i) => ({ f: ((i + 1) * (0.7 + rand() * 0.6)) / 120, a: size / (i + 1), o: rand() * 9 }));
  return Array.from({ length: w }, (_, x) => Math.round(base - parts.reduce((s, q) => s + Math.sin(x * q.f + q.o) * q.a * 0.5, 0)));
}

export function fillRidge(g: CanvasRenderingContext2D, tops: number[], h: number, color: string) {
  g.fillStyle = color;
  tops.forEach((y, x) => g.fillRect(x, y, 1, h - y));
}
