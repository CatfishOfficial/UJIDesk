import { Grid } from '../casinoPixels';
import type { Palette } from '../../data/pixel';
import type { Game } from './chips';
import { DUCK_ROWS } from '../duckRace';

/**
 * Lobby draft A, the casino floor: 160×176, seen from a little above. The
 * four games stand in a two-by-two grid under the Lucky River marquee: the
 * slot bank and the Duck Derby's gold duck at the back, the roulette table and the
 * half-moon card table in front. Each game is its own layer, with a matching gold
 * outline that lights up when you point at it.
 */

export const FLOOR_W = 160;
export const FLOOR_H = 176;

export const FLOOR_PAL: Palette = {
  // Wall and carpet follow the theme (set on .pc in pocket.css): lighter in light mode.
  w: 'var(--fl-wall)',
  W: 'var(--fl-wall-2)',
  x: 'var(--fl-wall-3)',
  // Gold and black
  g: '#e8c271',
  G: '#b8862f',
  y: '#f6cf4a',
  Y: '#c9963a',
  k: '#1d181b',
  o: '#0e0b0c',
  b: '#ffe9a0',
  B: '#7a5212',
  l: '#ffd36a',
  L: '#fff1b8',
  // Wood
  d: '#2e1a0e',
  D: '#4a2c18',
  r: '#6b3f1f',
  R: '#4a2c18',
  h: '#8a5a2e',
  c: 'var(--fl-carpet)',
  C: 'var(--fl-carpet-2)',
  p: 'var(--fl-carpet-dot)',
  X: 'var(--fl-shadow)',
  // Felt, wheel, cards, machines
  f: '#b31f1f',
  F: '#8e1414',
  e: '#d42a2a',
  m: '#151114',
  z: '#2f9a48',
  v: '#fbf3e0',
  s: '#d42a2a',
  S: '#8e1414',
  u: '#a89ca2',
  U: '#6a5f64',
  // Plant
  t: '#3f8f4e',
  T: '#24572f',
  // The gold duck's beak
  j: '#f39a3c',
  // Hover outline
  O: '#ffe9a0',
};

type Box = { x0: number; y0: number; x1: number; y1: number };
export interface FloorObject {
  rows: string[];
  outline: string[];
  /** The part you can click, in floor pixels. */
  box: Box;
  /** Where its name plaque sits (centre, top), in floor pixels. */
  label: { x: number; y: number };
  /** Where to zoom in from when you sit down. */
  focus: { x: number; y: number };
}

const SIGN = { x0: 34, y0: 6, x1: 125, y1: 25 };
const ell = (x: number, y: number, cx: number, cy: number, rx: number, ry: number) => ((x + 0.5 - cx) / rx) ** 2 + ((y + 0.5 - cy) / ry) ** 2 <= 1;

function tools(g: Grid) {
  const fill = (x0: number, y0: number, x1: number, y1: number, ch: string) => {
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) g.set(x, y, ch);
  };
  const frame = (x0: number, y0: number, x1: number, y1: number, ch: string) => {
    for (let x = x0; x <= x1; x++) {
      g.set(x, y0, ch);
      g.set(x, y1, ch);
    }
    for (let y = y0; y <= y1; y++) {
      g.set(x0, y, ch);
      g.set(x1, y, ch);
    }
  };
  return { fill, frame };
}

/* ── The room: wall, sign, carpet, a plant, shadows under the furniture ── */

function base(): string[] {
  const g = new Grid(FLOOR_W, FLOOR_H);
  const { fill, frame } = tools(g);

  // Velvet wallpaper with a thin stripe and a dot between.
  for (let y = 0; y < 54; y++) for (let x = 0; x < FLOOR_W; x++) g.set(x, y, x % 8 === 0 ? 'W' : x % 8 === 4 && y % 8 === 4 ? 'W' : 'w');
  fill(0, 0, FLOOR_W - 1, 0, 'o');
  fill(0, 1, FLOOR_W - 1, 1, 'g');
  fill(0, 2, FLOOR_W - 1, 2, 'G');
  fill(0, 3, FLOOR_W - 1, 3, 'x');
  // Baseboard.
  fill(0, 53, FLOOR_W - 1, 53, 'x');
  fill(0, 54, FLOOR_W - 1, 54, 'g');
  fill(0, 55, FLOOR_W - 1, 56, 'D');
  fill(0, 57, FLOOR_W - 1, 57, 'd');

  // Wall lamps, either side of the sign.
  for (const cx of [17, 142]) {
    fill(cx - 1, 15, cx + 1, 15, 'G');
    fill(cx, 16, cx, 18, 'G');
    fill(cx - 2, 10, cx + 2, 14, 'l');
    fill(cx - 1, 11, cx + 1, 12, 'L');
    fill(cx - 3, 9, cx + 3, 9, 'G');
  }

  // Carpet: a dim diamond lattice with gold dots, like every casino carpet ever.
  for (let y = 58; y < FLOOR_H; y++)
    for (let x = 0; x < FLOOR_W; x++) {
      const u = (((x + y) % 16) + 16) % 16;
      const v = (((x - y) % 16) + 16) % 16;
      g.set(x, y, u === 8 && v === 8 ? 'p' : u === 0 || v === 0 ? 'C' : 'c');
    }

  // The marquee.
  fill(SIGN.x0, SIGN.y0, SIGN.x1, SIGN.y1, 'k');
  frame(SIGN.x0, SIGN.y0, SIGN.x1, SIGN.y1, 'o');
  frame(SIGN.x0 + 1, SIGN.y0 + 1, SIGN.x1 - 1, SIGN.y1 - 1, 'G');
  frame(SIGN.x0 + 2, SIGN.y0 + 2, SIGN.x1 - 2, SIGN.y1 - 2, 'o');
  const word = 'LUCKY RIVER';
  const tw = word.length * 8 - 2;
  const tx = Math.round((SIGN.x0 + SIGN.x1 + 1 - tw) / 2);
  const one = new Grid(word.length * 4, 5);
  one.text(word, 0, 0, 'y');
  const small = one.rows();
  for (let y = 0; y < 5; y++)
    for (let x = 0; x < small[0].length; x++)
      if (small[y][x] === 'y') {
        g.set(tx + x * 2, 11 + y * 2, 'y');
        g.set(tx + x * 2 + 1, 11 + y * 2, 'y');
        g.set(tx + x * 2, 12 + y * 2, 'G');
        g.set(tx + x * 2 + 1, 12 + y * 2, 'G');
      }

  // A potted palm in each corner, one the mirror of the other.
  for (const flip of [false, true]) {
    const X = (x: number) => (flip ? FLOOR_W - 1 - x : x);
    for (let y = 60; y <= 68; y++) for (let x = 146; x <= 156; x++) g.set(X(x), y, y === 60 && x > 146 && x < 156 ? 'h' : 'D');
    for (let y = 69; y <= 70; y++) for (let x = 146; x <= 156; x++) g.set(X(x), y, 'X');
    const leaves: [number, number, number][] = [
      [151, 44, 0], [147, 47, -1], [155, 47, 1], [144, 51, -1], [158, 51, 1], [149, 52, -1], [153, 52, 1],
    ];
    for (const [lx, ly, dir] of leaves)
      for (let i = 0; i < 7; i++) {
        const x = lx + dir * i;
        const y = ly + Math.floor(i * 0.7);
        g.set(X(x), y, i % 3 === 2 ? 'T' : 't');
        g.set(X(x), y + 1, 'T');
      }
    for (let y = 52; y <= 59; y++) g.set(X(151), y, 'T');
  }

  // Shadows under the furniture.
  fill(14, 81, 71, 83, 'X');
  for (let y = 144; y <= 151; y++) for (let x = 6; x <= 79; x++) if (ell(x, y, 42, 144, 36, 7)) g.set(x, y, 'X');
  for (let y = 115; y <= 152; y++) for (let x = 80; x <= 159; x++) if (ell(x, y, 121, 115, 38, 34)) g.set(x, y, 'X');
  return g.rows();
}

/** Bulbs round the sign: frame 0 lights the even ones, frame 1 the odd ones. */
function bulbs(frame: 0 | 1): string[] {
  const g = new Grid(FLOOR_W, FLOOR_H);
  let i = 0;
  const put = (x: number, y: number) => g.set(x, y, i++ % 2 === frame ? 'b' : 'B');
  for (let x = SIGN.x0 + 2; x <= SIGN.x1 - 2; x += 3) put(x, SIGN.y0 + 1);
  for (let y = SIGN.y0 + 4; y <= SIGN.y1 - 2; y += 3) put(SIGN.x1 - 1, y);
  for (let x = SIGN.x1 - 2; x >= SIGN.x0 + 2; x -= 3) put(x, SIGN.y1 - 1);
  for (let y = SIGN.y1 - 4; y >= SIGN.y0 + 2; y -= 3) put(SIGN.x0 + 1, y);
  return g.rows();
}

/* ── The slot bank: three machines against the wall ── */

function slots(): string[] {
  const g = new Grid(FLOOR_W, FLOOR_H);
  const { fill, frame } = tools(g);
  const reels = [
    ['z', 'y', 'e'],
    ['y', 'y', 'y'],
    ['e', 'z', 'z'],
  ];
  [16, 34, 52].forEach((x0, n) => {
    // Out on the carpet, a few steps in front of the wall.
    const y0 = 42;
    // Lit top box.
    fill(x0, y0, x0 + 15, y0 + 8, 'g');
    fill(x0 + 1, y0 + 1, x0 + 14, y0 + 7, 'k');
    for (let x = x0 + 2; x <= x0 + 13; x += 2) g.set(x, y0 + 4, 'y');
    frame(x0, y0, x0 + 15, y0 + 8, 'o');
    // Body.
    fill(x0, y0 + 9, x0 + 15, y0 + 37, 's');
    fill(x0 + 13, y0 + 9, x0 + 15, y0 + 37, 'S');
    fill(x0, y0 + 34, x0 + 15, y0 + 37, 'S');
    // Reel window.
    fill(x0 + 2, y0 + 12, x0 + 13, y0 + 20, 'o');
    fill(x0 + 3, y0 + 13, x0 + 12, y0 + 19, 'v');
    reels[n].forEach((ch, i) => fill(x0 + 4 + i * 3, y0 + 15, x0 + 5 + i * 3, y0 + 17, ch));
    fill(x0 + 3, y0 + 16, x0 + 12, y0 + 16, n === 1 ? 'y' : 'v');
    reels[n].forEach((ch, i) => fill(x0 + 4 + i * 3, y0 + 16, x0 + 5 + i * 3, y0 + 16, ch));
    // Coin slot, tray, feet.
    fill(x0 + 6, y0 + 23, x0 + 9, y0 + 23, 'o');
    fill(x0 + 3, y0 + 27, x0 + 12, y0 + 30, 'k');
    fill(x0 + 4, y0 + 28, x0 + 11, y0 + 29, 'G');
    fill(x0 + 1, y0 + 38, x0 + 14, y0 + 39, 'k');
    frame(x0, y0 + 9, x0 + 15, y0 + 37, 'o');
    // Lever.
    fill(x0 + 16, y0 + 13, x0 + 16, y0 + 22, 'u');
    fill(x0 + 16, y0 + 21, x0 + 17, y0 + 22, 'U');
    fill(x0 + 16, y0 + 10, x0 + 17, y0 + 12, 'e');
  });
  return g.rows();
}

/* ── Duck derby: the race's own little duck, four times the size, in gold ── */

/** Gold, lit gently from the top left: a little shine, mostly gold, a little shade. Lightest to darkest. */
const GOLD_BANDS: [number, string][] = [
  [0.16, 'l'],
  [0.72, 'y'],
  [0.9, 'g'],
  [1.01, 'Y'],
];

function ducks(): string[] {
  const g = new Grid(FLOOR_W, FLOOR_H);
  const k = 4;
  const w = DUCK_ROWS[0].length * k;
  const h = (DUCK_ROWS.length - 1) * k;
  const x0 = 118 - w / 2;
  const y0 = 81 - h;
  const at = (x: number, y: number) => DUCK_ROWS[Math.floor(y / k)]?.[Math.floor(x / k)] ?? '.';
  const solid = (x: number, y: number) => x >= 0 && y >= 0 && x < w && y < h && at(x, y) !== '.';

  // Its shadow on the carpet.
  for (let y = 79; y <= 84; y++) for (let x = x0 - 2; x <= x0 + w + 2; x++) if (ell(x, y, 118, 82, w / 2 + 1, 2.2)) g.set(x, y, 'X');

  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const ch = at(x, y);
      if (ch === '.') continue;
      let c: string;
      if (ch === 'k') c = 'o';
      else if (ch === 'o') c = 'j';
      else if (!solid(x + 1, y) || !solid(x, y + 1)) c = 'G';
      else {
        // How far along the light runs, top left (0) to bottom right (1).
        const t = (x / w) * 0.45 + (y / h) * 0.75 - (ch === 'Y' ? -0.1 : 0);
        c = GOLD_BANDS.find(([edge]) => t < edge)?.[1] ?? 'G';
      }
      g.set(x0 + x, y0 + y, c);
    }
  // A glint in the eye, and a few sparkles in the air.
  const eye = DUCK_ROWS.findIndex((r) => r.includes('k'));
  const ex = DUCK_ROWS[eye].indexOf('k');
  g.set(x0 + ex * k + k - 1, y0 + eye * k, 'L');
  for (const [sx, sy] of [
    [x0 - 4, y0 + 6],
    [x0 + w + 2, y0 + 2],
    [x0 + 8, y0 - 3],
  ]) {
    g.set(sx, sy, 'L');
    g.set(sx - 1, sy, 'b');
    g.set(sx + 1, sy, 'b');
    g.set(sx, sy - 1, 'b');
    g.set(sx, sy + 1, 'b');
  }
  return g.rows();
}

/* ── Roulette: an oak table, the wheel at one end, the layout at the other ── */

function roulette(): string[] {
  const g = new Grid(FLOOR_W, FLOOR_H);
  const { fill } = tools(g);
  const x0 = 86;
  const y0 = 72;
  const x1 = 154;
  const y1 = 104;
  const rr = 7;
  const inRound = (x: number, y: number, a: number, b: number, c: number, d: number, r: number) => {
    if (x < a || x > c || y < b || y > d) return false;
    const cx = Math.min(Math.max(x, a + r), c - r);
    const cy = Math.min(Math.max(y, b + r), d - r);
    return (x - cx) ** 2 + (y - cy) ** 2 <= r * r;
  };
  for (let y = y0; y <= y1 + 2; y++)
    for (let x = x0; x <= x1; x++) {
      if (inRound(x, y, x0, y0, x1, y1 + 2, rr)) g.set(x, y, y > y1 ? 'R' : 'r');
      if (inRound(x, y, x0 + 3, y0 + 3, x1 - 3, y1 - 3, rr - 3)) g.set(x, y, 'f');
    }
  for (let x = x0 + rr; x <= x1 - rr; x++) g.set(x, y0, 'h');
  // The wheel.
  const cx = 104;
  const cy = 88;
  for (let y = cy - 14; y <= cy + 14; y++)
    for (let x = cx - 14; x <= cx + 14; x++) {
      const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
      if (d > 12.6) continue;
      const a = Math.floor(((Math.atan2(y + 0.5 - cy, x + 0.5 - cx) + Math.PI) / (2 * Math.PI)) * 18);
      g.set(x, y, d > 11.4 ? 'o' : d > 10.2 ? 'R' : d > 9.2 ? 'g' : d > 4.2 ? (a === 4 ? 'z' : a % 2 ? 'e' : 'm') : d > 2.4 ? 'r' : 'g');
    }
  g.set(cx + 6, cy - 4, 'v');
  g.set(cx - 1, cy - 1, 'y');
  // The betting layout: a green zero, then red and black.
  fill(119, 79, 148, 97, 'Y');
  fill(120, 80, 122, 96, 'z');
  for (let row = 0; row < 3; row++)
    for (let col = 0; col < 6; col++) {
      const ch = (row + col) % 2 ? 'm' : 'e';
      fill(124 + col * 4, 80 + row * 6, 126 + col * 4, 84 + row * 6, ch);
    }
  // A couple of chips left on it.
  for (const [x, y, ch] of [
    [129, 82, 'v'],
    [141, 88, 'y'],
    [133, 94, 'v'],
  ] as const) {
    fill(x, y, x + 1, y + 1, ch);
    g.set(x, y + 1, 'o');
  }
  // Two stools in front.
  for (const sx of [113, 137]) stool(g, sx, 110);
  return shift(g.rows(), -80, 40);
}

/** The same drawing, moved. */
function shift(rows: string[], dx: number, dy: number): string[] {
  const g = new Grid(FLOOR_W, FLOOR_H);
  g.stamp(rows, dx, dy);
  return g.rows();
}

function stool(g: Grid, cx: number, y: number) {
  for (let x = cx - 3; x <= cx + 3; x++) {
    g.set(x, y, Math.abs(x - cx) === 3 ? 'o' : 'e');
    g.set(x, y + 1, Math.abs(x - cx) === 3 ? 'o' : 'S');
  }
  for (let x = cx - 2; x <= cx + 2; x++) g.set(x, y - 1, 'o');
  for (let x = cx - 2; x <= cx + 2; x++) g.set(x, y + 2, 'o');
  for (let yy = y + 3; yy <= y + 6; yy++) g.set(cx, yy, 'u');
  for (let x = cx - 2; x <= cx + 2; x++) g.set(x, y + 7, 'U');
}

/* ── High card, low card: a half-moon table, the dealer on the flat side ── */

function cards(): string[] {
  const g = new Grid(FLOOR_W, FLOOR_H);
  const { fill, frame } = tools(g);
  const cx = 56;
  const top = 120;
  for (let y = top; y <= top + 36; y++)
    for (let x = cx - 42; x <= cx + 42; x++) {
      if (!ell(x, y, cx, top, 37, 32) && !(y <= top + 1 && Math.abs(x + 0.5 - cx) <= 37)) continue;
      const inner = ell(x, y, cx, top, 33, 28) && y > top + 1;
      g.set(x, y, inner ? 'f' : y <= top + 1 ? 'R' : ell(x, y - 1, cx, top, 37, 32) && !ell(x, y + 1, cx, top, 37, 32) ? 'R' : 'r');
    }
  // Gold printing: an arc and three betting circles.
  for (let y = top + 2; y <= top + 30; y++)
    for (let x = cx - 30; x <= cx + 30; x++) if (ell(x, y, cx, top, 24, 18) && !ell(x, y, cx, top, 23, 17)) g.set(x, y, 'Y');
  for (const [bx, by] of [
    [38, 139],
    [56, 144],
    [74, 139],
  ])
    for (let y = by - 3; y <= by + 3; y++) for (let x = bx - 3; x <= bx + 3; x++) if (ell(x, y, bx, by, 3.2, 2.6) && !ell(x, y, bx, by, 2.2, 1.6)) g.set(x, y, 'Y');
  // The dealer's cards.
  for (const [x, pip] of [
    [49, 'e'],
    [57, 'm'],
  ] as const) {
    fill(x, 124, x + 5, 131, 'v');
    frame(x, 124, x + 5, 131, 'o');
    fill(x + 2, 127, x + 3, 128, pip);
  }
  // The shoe, and a little rack of house chips.
  fill(77, 122, 86, 128, 'R');
  fill(78, 123, 85, 127, 'r');
  fill(79, 124, 84, 126, 'e');
  for (let i = 0; i < 6; i++) fill(28 + i * 3, 122, 29 + i * 3, 126, ['e', 'm', 'y', 'v', 'e', 'm'][i]);
  fill(27, 127, 45, 127, 'o');
  // Stools round the curve.
  for (const [sx, sy] of [
    [33, 150],
    [56, 155],
    [79, 150],
  ])
    stool(g, sx, sy);
  return shift(g.rows(), 64, -8);
}

/** Floor pixels just outside the drawing, for a gold outline. */
function outline(rows: string[]): string[] {
  const filled = (x: number, y: number) => y >= 0 && y < rows.length && x >= 0 && x < rows[0].length && rows[y][x] !== '.';
  const g = new Grid(FLOOR_W, FLOOR_H);
  for (let y = 0; y < FLOOR_H; y++)
    for (let x = 0; x < FLOOR_W; x++) if (!filled(x, y) && (filled(x - 1, y) || filled(x + 1, y) || filled(x, y - 1) || filled(x, y + 1))) g.set(x, y, 'O');
  return g.rows();
}

export const FLOOR_BASE = base();
export const FLOOR_BULBS_A = bulbs(0);
export const FLOOR_BULBS_B = bulbs(1);

const make = (rows: string[], box: Box, label: { x: number; y: number }, focus: { x: number; y: number }): FloorObject => ({ rows, outline: outline(rows), box, label, focus });

export const FLOOR_OBJECTS: Record<Game, FloorObject> = {
  slots: make(slots(), { x0: 14, y0: 40, x1: 72, y1: 84 }, { x: 43, y: 89 }, { x: 43, y: 61 }),
  roulette: make(roulette(), { x0: 3, y0: 110, x1: 77, y1: 158 }, { x: 40, y: 160 }, { x: 40, y: 128 }),
  cards: make(cards(), { x0: 81, y0: 110, x1: 159, y1: 158 }, { x: 120, y: 160 }, { x: 120, y: 126 }),
  ducks: make(ducks(), { x0: 98, y0: 46, x1: 138, y1: 85 }, { x: 118, y: 89 }, { x: 118, y: 66 }),
};
