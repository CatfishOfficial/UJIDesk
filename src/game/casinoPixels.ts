import type { Palette } from '../data/pixel';

/**
 * Lucky River Casino's pixel kit, shared by the slot machine and the card
 * table: the house colours (red and black, gold trim, dark oak), a tiny
 * painter for canvases, a 3×5 pixel font, and Grid for building sprites as
 * string rows for <Pixel>.
 */

export type RGB = readonly [number, number, number];
export const rgb = (h: string): RGB => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];

export const HEX = {
  line: '#0e0b0c',
  red: '#d42a2a',
  redHi: '#ef5a4a',
  redDeep: '#8e1414',
  black: '#1d181b',
  black2: '#2e272b',
  night: '#0a0809',
  rim: '#e8c271',
  rimShade: '#b8862f',
  gold: '#f6cf4a',
  goldDeep: '#7a5212',
  print: '#c9963a',
  cream: '#fbe8c0',
  card: '#fbf3e2',
  shine: '#fff6d0',
  bulb: '#ffe9a0',
  green: '#4cc85a',
  pink: '#ff8a7a',
  felt: '#a3191f',
  feltDark: '#8a1418',
  oak: '#4a2c18',
  oakDark: '#2e1a0e',
  oakHi: '#5e3a20',
} as const;

export const C = Object.fromEntries(Object.entries(HEX).map(([k, v]) => [k, rgb(v)])) as Record<keyof typeof HEX, RGB>;

/** Dark oak: long, slightly wavy grain lines. */
export const oak = (x: number, y: number): RGB => {
  const g = (y * 5 + Math.round(Math.sin(x * 0.35 + y) * 1.4)) % 7;
  return g === 0 ? C.oakDark : g === 3 && (x + y) % 9 < 5 ? C.oakHi : C.oak;
};
export const goldAbove = (split: number) => (_x: number, y: number) => (y < split ? C.rim : C.rimShade);

/* ── A tiny pixel painter ──────────────────────── */

export type Paint = RGB | ((x: number, y: number) => RGB);

export class Px {
  constructor(
    readonly d: Uint8ClampedArray,
    readonly w: number,
    readonly h: number,
  ) {}
  set(x: number, y: number, c: RGB) {
    x = Math.floor(x);
    y = Math.floor(y);
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    const o = (y * this.w + x) * 4;
    this.d[o] = c[0];
    this.d[o + 1] = c[1];
    this.d[o + 2] = c[2];
    this.d[o + 3] = 255;
  }
  rect(x0: number, y0: number, x1: number, y1: number, c: RGB) {
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) this.set(x, y, c);
  }
  /**
   * A box (inclusive corners) with rounded top and bottom corners, drawn in
   * bands from the outside in: bands[0] is the outermost pixel ring.
   */
  box(x0: number, y0: number, x1: number, y1: number, o: { rt?: number; rb?: number; bands: Paint[]; fill: Paint }) {
    const rt = o.rt ?? 0;
    const rb = o.rb ?? 0;
    const inside = (px: number, py: number, k: number) => {
      const X0 = x0 + k;
      const X1 = x1 + 1 - k;
      const Y0 = y0 + k;
      const Y1 = y1 + 1 - k;
      const cx = px + 0.5;
      const cy = py + 0.5;
      if (cx < X0 || cx > X1 || cy < Y0 || cy > Y1) return false;
      const corner = (r: number, ccy: number, above: boolean) => {
        if (r <= 0 || (above ? cy >= Y0 + r : cy <= Y1 - r)) return true;
        const ccx = cx < X0 + r ? X0 + r : cx > X1 - r ? X1 - r : cx;
        return ccx === cx || Math.hypot(cx - ccx, cy - ccy) <= r;
      };
      return corner(Math.max(0, rt - k), Y0 + Math.max(0, rt - k), true) && corner(Math.max(0, rb - k), Y1 - Math.max(0, rb - k), false);
    };
    const paint = (p: Paint, x: number, y: number) => (typeof p === 'function' ? p(x, y) : p);
    for (let y = y0; y <= y1; y++)
      for (let x = x0; x <= x1; x++) {
        if (!inside(x, y, 0)) continue;
        let k = 1;
        while (k <= o.bands.length && inside(x, y, k)) k++;
        this.set(x, y, paint(k <= o.bands.length ? o.bands[k - 1] : o.fill, x, y));
      }
  }
  /** A ring of pixels whose centres lie between r - width and r from (cx, cy). */
  ring(cx: number, cy: number, r: number, width: number, c: RGB) {
    for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++)
      for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++) {
        const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
        if (d <= r && d > r - width) this.set(x, y, c);
      }
  }
  sprite(rows: string[], palette: Palette, x0: number, y0: number) {
    rows.forEach((row, y) => {
      for (let x = 0; x < row.length; x++) {
        const hex = palette[row[x]];
        if (hex) this.set(x0 + x, y0 + y, rgbCached(hex));
      }
    });
  }
  text(s: string, x0: number, y0: number, c: RGB, scale = 1, shadow?: RGB) {
    if (shadow) this.text(s, x0 + scale, y0 + scale, shadow, scale);
    eachTextPixel(s, (x, y) => this.rect(x0 + x * scale, y0 + y * scale, x0 + x * scale + scale - 1, y0 + y * scale + scale - 1, c));
  }
}

const rgbCache = new Map<string, RGB>();
const rgbCached = (hex: string) => rgbCache.get(hex) ?? (rgbCache.set(hex, rgb(hex)), rgbCache.get(hex)!);

/* ── The 3×5 font ──────────────────────────────── */

/** Width of a line of 3×5 text: four pixels a letter, less the last gap. */
export const textWidth = (s: string, scale = 1) => (s.length * 4 - 1) * scale;

/** Calls back with every lit pixel of a line of text, from its top-left. */
export function eachTextPixel(s: string, at: (x: number, y: number) => void) {
  [...s].forEach((ch, i) => {
    const g = GLYPHS[ch];
    if (!g) return;
    g.forEach((row, y) => {
      for (let x = 0; x < 3; x++) if (row[x] === '#') at(i * 4 + x, y);
    });
  });
}

/** Just the letters the casino says. */
const GLYPHS: Record<string, string[]> = {
  A: ['.#.', '#.#', '###', '#.#', '#.#'],
  B: ['##.', '#.#', '##.', '#.#', '##.'],
  C: ['.##', '#..', '#..', '#..', '.##'],
  D: ['##.', '#.#', '#.#', '#.#', '##.'],
  E: ['###', '#..', '##.', '#..', '###'],
  F: ['###', '#..', '##.', '#..', '#..'],
  G: ['.##', '#..', '#.#', '#.#', '.##'],
  H: ['#.#', '#.#', '###', '#.#', '#.#'],
  I: ['###', '.#.', '.#.', '.#.', '###'],
  J: ['..#', '..#', '..#', '#.#', '.#.'],
  K: ['#.#', '#.#', '##.', '#.#', '#.#'],
  L: ['#..', '#..', '#..', '#..', '###'],
  M: ['#.#', '###', '###', '#.#', '#.#'],
  N: ['##.', '#.#', '#.#', '#.#', '#.#'],
  O: ['.#.', '#.#', '#.#', '#.#', '.#.'],
  P: ['##.', '#.#', '##.', '#..', '#..'],
  Q: ['.#.', '#.#', '#.#', '##.', '.##'],
  R: ['##.', '#.#', '##.', '#.#', '#.#'],
  S: ['.##', '#..', '.#.', '..#', '##.'],
  T: ['###', '.#.', '.#.', '.#.', '.#.'],
  U: ['#.#', '#.#', '#.#', '#.#', '###'],
  V: ['#.#', '#.#', '#.#', '#.#', '.#.'],
  W: ['#.#', '#.#', '###', '###', '#.#'],
  X: ['#.#', '#.#', '.#.', '#.#', '#.#'],
  Y: ['#.#', '#.#', '.#.', '.#.', '.#.'],
  '0': ['###', '#.#', '#.#', '#.#', '###'],
  '1': ['.#.', '##.', '.#.', '.#.', '###'],
  '2': ['##.', '..#', '.#.', '#..', '###'],
  '3': ['##.', '..#', '.#.', '..#', '##.'],
  '4': ['#.#', '#.#', '###', '..#', '..#'],
  '5': ['###', '#..', '##.', '..#', '##.'],
  '6': ['.##', '#..', '###', '#.#', '###'],
  '7': ['###', '..#', '.#.', '.#.', '.#.'],
  '8': ['###', '#.#', '###', '#.#', '###'],
  '9': ['###', '#.#', '###', '..#', '##.'],
  '!': ['.#.', '.#.', '.#.', '...', '.#.'],
  '.': ['...', '...', '...', '...', '.#.'],
  '+': ['...', '.#.', '###', '.#.', '...'],
  ' ': ['...', '...', '...', '...', '...'],
};

/* ── Sprites as rows ───────────────────────────── */

/** A character grid for building a sprite; rows() is what <Pixel> draws ("." is clear). */
export class Grid {
  private cells: string[][];
  constructor(
    readonly w: number,
    readonly h: number,
  ) {
    this.cells = Array.from({ length: h }, () => Array(w).fill('.'));
  }
  set(x: number, y: number, ch: string) {
    if (x >= 0 && y >= 0 && x < this.w && y < this.h) this.cells[y][x] = ch;
  }
  get(x: number, y: number) {
    return this.cells[y]?.[x] ?? '.';
  }
  stamp(rows: string[], x0: number, y0: number, ch?: string) {
    rows.forEach((row, y) => [...row].forEach((c, x) => c !== '.' && this.set(x0 + x, y0 + y, ch ?? c)));
  }
  text(s: string, x0: number, y0: number, ch: string) {
    eachTextPixel(s, (x, y) => this.set(x0 + x, y0 + y, ch));
  }
  rows() {
    return this.cells.map((r) => r.join(''));
  }
}
