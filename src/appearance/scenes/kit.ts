/**
 * The drawn backgrounds (Customize → Background). Each scene is a small painting that moves:
 * setup() paints everything that holds still once, and gives back a function that draws a frame.
 * Pixel scenes are painted small and scaled up, so a whole screen costs about as much as a photo.
 */
export interface SceneColors {
  dark: boolean;
  board: string;
  surface: string;
  ink: string;
  line: string;
  accent: string;
  pop: string;
  tints: string[];
}

/** Where the mouse is, in the scene's own units, or far away. */
export interface Pointer {
  x: number;
  y: number;
}

export type Frame = (g: CanvasRenderingContext2D, t: number, p: Pointer) => void;

export interface Scene {
  /** Screen pixels per painted pixel. 1 is a smooth drawing, 3 or more is pixel art. */
  unit: number;
  fps: number;
  /** The moment to show when nothing may move, in seconds. */
  still?: number;
  setup: (w: number, h: number, c: SceneColors, rand: () => number) => Frame;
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

export const rgb = (hex: string): [number, number, number] => {
  const n = parseInt(hex.slice(1, 7), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
/** a mixed into b. */
export const mix = (a: string, b: string, t: number) => {
  const [x, y] = [rgb(a), rgb(b)];
  return '#' + x.map((v, i) => Math.round(v * t + y[i] * (1 - t)).toString(16).padStart(2, '0')).join('');
};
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

/* ─── Drawings that draw themselves (blueprints, chalk, game plans) ─── */

export type Line = [number, number][];
/** Lines in a 0–100 box, in the order the pen draws them. */
export type Figure = Line[];

export const arc = (cx: number, cy: number, r: number, from = 0, to = 360, ry = r): Line => {
  const n = Math.max(6, Math.ceil(Math.abs(to - from) / 9));
  return Array.from({ length: n + 1 }, (_, i) => {
    const a = ((from + ((to - from) * i) / n) * Math.PI) / 180;
    return [cx + Math.cos(a) * r, cy + Math.sin(a) * ry];
  });
};
export const plot = (f: (x: number) => number, from: number, to: number, n = 40): Line => Array.from({ length: n + 1 }, (_, i) => { const x = from + ((to - from) * i) / n; return [x, f(x)]; });
export const rect = (x: number, y: number, w: number, h: number): Line => [[x, y], [x + w, y], [x + w, y + h], [x, y + h], [x, y]];
/** A line with an arrowhead at its end. */
export const arrow = (path: Line, size = 5): Line[] => {
  const [x, y] = path[path.length - 1];
  const [a, b] = path[path.length - 2];
  const d = Math.atan2(y - b, x - a);
  const wing = (s: number): [number, number] => [x - Math.cos(d + s) * size, y - Math.sin(d + s) * size];
  return [path, [wing(0.5), [x, y], wing(-0.5)]];
};

const lengthOf = (l: Line) => l.slice(1).reduce((s, p, i) => s + Math.hypot(p[0] - l[i][0], p[1] - l[i][1]), 0);
export const inkOf = (f: Figure) => f.reduce((s, l) => s + lengthOf(l), 0);

/** Draws the first `ink` of a figure's length, as a pen would. Gives back where the pen is. */
export function drawFigure(g: CanvasRenderingContext2D, f: Figure, ink: number): [number, number] | null {
  let left = ink;
  let pen: [number, number] | null = null;
  for (const l of f) {
    if (left <= 0) break;
    g.beginPath();
    g.moveTo(l[0][0], l[0][1]);
    for (let i = 1; i < l.length && left > 0; i++) {
      const [a, b] = [l[i - 1], l[i]];
      const d = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const k = d > left ? left / d : 1;
      pen = [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
      g.lineTo(pen[0], pen[1]);
      left -= d;
    }
    g.stroke();
  }
  return pen;
}

/** Spots for drawings, spread over the screen without touching each other. */
export function spots(w: number, h: number, size: number, rand: () => number): { x: number; y: number; s: number; turn: number }[] {
  const cols = Math.max(1, Math.round(w / (size * 1.5)));
  const rows = Math.max(1, Math.round(h / (size * 1.35)));
  const [cw, ch] = [w / cols, h / rows];
  const out = [];
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) {
      const s = Math.min(size, cw * 0.86, ch * 0.86) * (0.8 + rand() * 0.2);
      out.push({ x: c * cw + rand() * Math.max(0, cw - s), y: r * ch + rand() * Math.max(0, ch - s), s, turn: rand() - 0.5 });
    }
  return out;
}

export interface Drawn {
  figures: Figure[];
  size: number;
  /** Seconds for one drawing to come and go. */
  period: number;
  ink: (i: number) => string;
  width: number;
  /** Chalk: crumbly strokes. */
  crumbs?: boolean;
  turn?: number;
  dot?: string;
}

/** Drawings that appear one after another all over the screen, stay a while, and fade. */
export function drawings(w: number, h: number, rand: () => number, o: Drawn): Frame {
  const places = spots(w, h, o.size, rand);
  const order = places.map((_, i) => i).sort(() => rand() - 0.5);
  let grain: HTMLCanvasElement | null = null;
  if (o.crumbs) {
    const [c, g] = layer(128, 128);
    for (let i = 0; i < 5200; i++) {
      g.fillStyle = `rgba(0,0,0,${0.25 + rand() * 0.7})`;
      g.fillRect(rand() * 128, rand() * 128, 1 + rand() * 1.4, 1);
    }
    grain = c;
  }
  const pads = places.map((p, i) => {
    const [c, g] = layer(p.s + 24, p.s + 24);
    g.lineCap = g.lineJoin = 'round';
    return { ...p, c, g, turn: p.turn * (o.turn ?? 0), start: (order[i] / places.length) * o.period, lap: -1, ink: -1, color: '', f: [] as Figure, total: 0 };
  });
  const first = Math.floor(rand() * o.figures.length);
  return (g, t) => {
    pads.forEach((p, i) => {
      const at = t + o.period * 0.62 + p.start;
      const lap = Math.floor(at / o.period);
      const k = (at % o.period) / o.period;
      if (p.lap !== lap) {
        p.lap = lap;
        p.f = o.figures[(first + i * 5 + lap * 3) % o.figures.length];
        p.total = inkOf(p.f);
        p.color = o.ink(i + lap);
        p.ink = -1;
      }
      // Drawn in the first fifth, then it stays, then it fades. A short rest before the next one.
      const drawn = Math.min(1, k / 0.2);
      const fade = k > 0.9 ? Math.max(0, 1 - (k - 0.9) / 0.07) : 1;
      if (fade <= 0) return;
      const ink = drawn * p.total;
      let pen: [number, number] | null = null;
      if (ink !== p.ink) {
        p.ink = ink;
        p.g.setTransform(1, 0, 0, 1, 0, 0);
        p.g.globalCompositeOperation = 'source-over';
        p.g.clearRect(0, 0, p.c.width, p.c.height);
        const z = p.s / 100;
        p.g.setTransform(z, 0, 0, z, 12, 12);
        p.g.strokeStyle = p.color;
        p.g.lineWidth = o.width / z;
        pen = drawFigure(p.g, p.f, ink);
        if (grain) {
          p.g.setTransform(1, 0, 0, 1, 0, 0);
          p.g.globalCompositeOperation = 'destination-out';
          p.g.fillStyle = p.g.createPattern(grain, 'repeat')!;
          p.g.fillRect(0, 0, p.c.width, p.c.height);
        }
      }
      g.globalAlpha = fade;
      if (p.turn) {
        g.save();
        g.translate(p.x + p.s / 2, p.y + p.s / 2);
        g.rotate(p.turn);
        g.drawImage(p.c, -p.s / 2 - 12, -p.s / 2 - 12);
        g.restore();
      } else g.drawImage(p.c, Math.round(p.x) - 12, Math.round(p.y) - 12);
      if (pen && o.dot && drawn < 1 && !p.turn) {
        g.fillStyle = o.dot;
        g.beginPath();
        g.arc(p.x + (pen[0] * p.s) / 100, p.y + (pen[1] * p.s) / 100, o.width * 1.6, 0, 7);
        g.fill();
      }
      g.globalAlpha = 1;
    });
  };
}
