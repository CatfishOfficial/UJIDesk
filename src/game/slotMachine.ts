import type { Palette } from '../data/pixel';
import { SLOT_LUCK } from './casino';
import { C, Px, goldAbove, oak, textWidth, type RGB } from './casinoPixels';

/**
 * The slot machine's cabinet, drawn as pixel art on a 96×112 canvas and scaled
 * up crisp, like the roulette wheel. Classic casino colours: red and black,
 * gold trim. The reels are not drawn here: they're DOM strips laid over the
 * three windows (REEL_X, WIN_Y), so they can glide at any fraction of a pixel.
 *
 * Kept apart from React so the reel timing can be tested.
 */

export const SM_W = 96;
export const SM_H = 112;

/* ── Layout (canvas pixels) ────────────────────── */

/** The three reel windows: left edges, top, size. */
export const REEL_X = [12, 32, 52] as const;
export const WIN_Y = 34;
export const WIN_W = 18;
export const WIN_H = 28;
/** One symbol's slot on a reel (a 16px symbol with a pixel of air above and below). */
export const CELL = 18;
export const SYMBOL_PX = 16;
/** The win line runs across the middle of the windows. */
export const PAYLINE = { x: 12, y: 47, w: 58, h: 2 };
/** Where a click pulls the lever. */
export const LEVER_HIT = { x: 79, y: 10, w: 15, h: 74 };

/** Big numbers, short enough for the little screen: 99999, 250K, 1.5M. */
export const shortNumber = (n: number) => (n < 100_000 ? String(n) : n < 1_000_000 ? `${Math.floor(n / 1000)}K` : `${Math.floor(n / 100_000) / 10}M`);

/* ── The cabinet (drawn once) ──────────────────── */

const bodyShade = (x: number) => (x <= 5 ? C.redHi : x >= 75 ? C.redDeep : C.red);

/** Everything that never moves, as RGBA bytes. Emblems are two symbols' art. */
export function paintCabinet(emblems: { palette: Palette; rows: string[] }[]): Uint8ClampedArray {
  const d = new Uint8ClampedArray(SM_W * SM_H * 4);
  const p = new Px(d, SM_W, SM_H);
  // Dark oak feet and plinth, with a gold band along the top.
  p.box(5, 107, 12, 111, { bands: [C.line], fill: C.oakDark });
  p.box(69, 107, 76, 111, { bands: [C.line], fill: C.oakDark });
  p.box(1, 101, 80, 109, { rt: 1, rb: 1, bands: [C.line], fill: (x, y) => (y <= 102 ? C.rim : y <= 103 ? C.rimShade : oak(x, y)) });
  // The red body, lit from the left.
  p.box(3, 69, 78, 101, { bands: [C.line], fill: bodyShade });
  p.box(3, 24, 78, 67, { bands: [C.line], fill: bodyShade });
  // A gold shelf across the middle.
  p.box(0, 66, 81, 71, { rt: 1, rb: 1, bands: [C.line], fill: (_x, y) => (y <= 67 ? C.shine : y <= 68 ? C.rim : C.rimShade) });
  // The marquee: a black sign with a rounded top, framed in gold for the bulbs.
  const gold = goldAbove(20);
  p.box(5, 0, 76, 27, { rt: 9, bands: [C.line, gold, gold, gold, C.line], fill: (_x, y) => (y >= 19 ? C.black2 : C.black) });
  p.text('LUCKY RIVER', 41 - Math.round(textWidth('LUCKY RIVER') / 2), 6, C.cream);
  p.text('SLOTS', 41 - Math.round(textWidth('SLOTS', 2) / 2), 12, C.gold, 2, C.redDeep);
  // Gold arrows either side of the win line.
  for (let i = 0; i < 3; i++) {
    p.rect(5 + i, 45 + i, 5 + i, 50 - i, C.gold);
    p.rect(76 - i, 45 + i, 76 - i, 50 - i, C.gold);
  }
  // The reel panel: gold frame, black behind the windows.
  const panelGold = goldAbove(48);
  p.box(8, 30, 73, 65, { rt: 2, rb: 2, bands: [C.line, panelGold, panelGold, C.line], fill: C.night });
  // The little screen.
  p.box(13, 73, 68, 84, { rt: 1, rb: 1, bands: [C.line, goldAbove(79), C.line], fill: C.night });
  // The coin chute, between two emblems.
  p.box(35, 86, 46, 90, { rt: 1, rb: 1, bands: [C.line], fill: (_x, y) => (y === 89 ? C.black2 : C.night) });
  if (emblems[0]) p.sprite(emblems[0].rows, emblems[0].palette, 20, 85);
  if (emblems[1]) p.sprite(emblems[1].rows, emblems[1].palette, 54, 85);
  // The back of the coin tray (its front lip goes on after the coins).
  p.box(12, 92, 69, 99, { rt: 2, bands: [C.line], fill: (_x, y) => (y <= 93 ? C.black2 : C.night) });
  // The lever's bracket on the right side.
  p.box(78, 40, 83, 55, { rt: 1, rb: 1, bands: [C.line], fill: goldAbove(48) });
  return d;
}

/* ── The marquee bulbs ─────────────────────────── */

/** Bulb centres along the middle of the marquee's gold band: up the left, over the top, down the right. */
export const BULBS: [number, number][] = (() => {
  const c = 2.5;
  const r = 9 - c;
  const left = 5 + c;
  const right = 77 - c;
  const top = c;
  const cy = 9;
  const cxL = 5 + 9;
  const cxR = 77 - 9;
  const bottom = 23;
  const side = bottom - cy;
  const arc = (Math.PI / 2) * r;
  const across = cxR - cxL;
  const total = side * 2 + arc * 2 + across;
  const at = (s: number): [number, number] => {
    if (s < side) return [left, bottom - s];
    s -= side;
    if (s < arc) {
      const a = Math.PI + s / r;
      return [cxL + r * Math.cos(a), cy + r * Math.sin(a)];
    }
    s -= arc;
    if (s < across) return [cxL + s, top];
    s -= across;
    if (s < arc) {
      const a = 1.5 * Math.PI + s / r;
      return [cxR + r * Math.cos(a), cy + r * Math.sin(a)];
    }
    s -= arc;
    return [right, cy + Math.min(side, s)];
  };
  const n = Math.round(total / 5.2);
  return Array.from({ length: n + 1 }, (_, i) => {
    const [x, y] = at((i * total) / n);
    return [Math.floor(x), Math.floor(y)];
  });
})();

export type Lights = 'idle' | 'spin' | 'tease' | 'win' | 'jackpot';
const JACKPOT_COLORS = [C.bulb, C.pink, C.green, C.shine];

function drawBulbs(p: Px, mode: Lights, t: number, still: boolean) {
  BULBS.forEach(([x, y], i) => {
    let on: boolean;
    let glow: RGB = C.bulb;
    const step = (ms: number) => Math.floor(t / ms);
    if (still) on = mode !== 'idle' || i % 2 === 0;
    else if (mode === 'idle') on = (((i - step(320)) % 4) + 4) % 4 === 0;
    else if (mode === 'spin') on = (((i - step(70)) % 3) + 3) % 3 === 0;
    else if (mode === 'tease') on = (i + step(90)) % 2 === 0;
    else if (mode === 'win') on = (i + step(240)) % 2 === 0;
    else {
      on = true;
      glow = JACKPOT_COLORS[(i + step(90)) % JACKPOT_COLORS.length];
    }
    if (!on) {
      p.set(x, y, C.goldDeep);
      return;
    }
    p.set(x - 1, y, glow);
    p.set(x + 1, y, glow);
    p.set(x, y - 1, glow);
    p.set(x, y + 1, glow);
    p.set(x, y, C.shine);
  });
}

/* ── The lever ─────────────────────────────────── */

const PIVOT = { x: 86, y: 48 };
const ARM = 30;

/**
 * pull: 0 at rest (knob up), 1 pulled all the way (knob down). Seen from the
 * front, so the arm shortens as it swings towards you and the knob grows.
 */
function drawLever(p: Px, pull: number) {
  const phi = pull * Math.PI;
  const tipY = PIVOT.y - ARM * Math.cos(phi);
  const near = Math.sin(phi);
  const y0 = Math.floor(Math.min(PIVOT.y, tipY));
  const y1 = Math.floor(Math.max(PIVOT.y, tipY));
  for (let y = y0; y <= y1; y++) {
    p.set(84, y, C.line);
    p.set(85, y, C.rim);
    p.set(86, y, C.rimShade);
    p.set(87, y, C.line);
  }
  disc(p, PIVOT.x, PIVOT.y, 2.8, (dx, dy, r) => (Math.hypot(dx, dy) > r - 1 ? C.line : dx + dy > 0.5 ? C.rimShade : C.rim));
  const r = 3.6 + 1.4 * near;
  disc(p, PIVOT.x, tipY, r, (dx, dy) => {
    const d = Math.hypot(dx, dy);
    if (d > r - 1) return C.line;
    if (Math.hypot(dx + r * 0.38, dy + r * 0.38) < 1) return C.shine;
    return dx + dy > r * 0.5 ? C.redDeep : C.red;
  });
}

function disc(p: Px, cx: number, cy: number, r: number, paint: (dx: number, dy: number, r: number) => RGB) {
  for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++)
    for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++) {
      const dx = x + 0.5 - cx;
      const dy = y + 0.5 - cy;
      if (Math.hypot(dx, dy) <= r) p.set(x, y, paint(dx, dy, r));
    }
}

/** How far the lever is pulled, s seconds after a pull: down fast, then a springy return. */
export function leverAt(s: number): number {
  if (s < 0) return 0;
  if (s < 0.14) return (s / 0.14) ** 2;
  if (s < 0.2) return 1;
  return 1 - backOut(Math.min(1, (s - 0.2) / 0.55));
}

/* ── Coins ─────────────────────────────────────── */

const COIN = { palette: { Y: '#b8862f', y: '#f6cf4a', u: '#fff6d0' }, rows: ['.YYY.', 'YyuyY', 'YuyyY', 'YyyyY', '.YYY.'] };

export interface Coin {
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Seconds before it pops out of the chute. */
  delay: number;
  /** Where its top comes to rest in the tray. */
  rest: number;
  done: boolean;
}

/** Winnings pop out of the chute and land in the tray; still ones are just there. */
export function spawnCoins(n: number, still: boolean, rand: () => number = Math.random): Coin[] {
  return Array.from({ length: n }, (_, i) => {
    const rest = 93 - (rand() < 0.4 ? 1 : 0);
    if (still) return { x: 14 + rand() * 49, y: rest, vx: 0, vy: 0, delay: 0, rest, done: true };
    return { x: 38 + rand() * 3, y: 86, vx: (rand() - 0.5) * 70, vy: -(55 + rand() * 50), delay: i * 0.06, rest, done: false };
  });
}

export function stepCoins(coins: Coin[], dt: number) {
  for (const c of coins) {
    if (c.done) continue;
    if (c.delay > 0) {
      c.delay -= dt;
      continue;
    }
    c.vy += 340 * dt;
    c.x += c.vx * dt;
    c.y += c.vy * dt;
    if (c.x < 13) {
      c.x = 13;
      c.vx = Math.abs(c.vx) * 0.5;
    }
    if (c.x > 63) {
      c.x = 63;
      c.vx = -Math.abs(c.vx) * 0.5;
    }
    if (c.vy > 0 && c.y >= c.rest) {
      c.y = c.rest;
      if (c.vy > 40) {
        c.vy = -c.vy * 0.35;
        c.vx *= 0.6;
      } else {
        c.vy = 0;
        c.vx = 0;
        c.done = true;
      }
    }
  }
}

/* ── One frame ─────────────────────────────────── */

export type ScreenColor = 'gold' | 'green' | 'pink';
const SCREEN_RGB: Record<ScreenColor, RGB> = { gold: C.gold, green: C.green, pink: C.pink };

export interface MachineFrame {
  /** ms, for the bulbs. */
  t: number;
  lights: Lights;
  still: boolean;
  lever: number;
  coins: Coin[];
  screen: { text: string; color: ScreenColor };
  /** Luck lamps lit on the shelf (0 to LUCK_LAMPS). */
  luck?: number;
}

/* ── Luck lamps ────────────────────────────────── */

/** Lamps set into the gold shelf under the reels, one for each miss in a row. */
export const LUCK_LAMPS = SLOT_LUCK.lamps;
export const LAMP_X = Array.from({ length: LUCK_LAMPS }, (_, i) => 41 + (i - (LUCK_LAMPS - 1) / 2) * 7);
const LAMP_Y = 68;

function drawLuck(p: Px, lit: number, t: number, still: boolean) {
  // All lit: the next pull wins, so the whole row chases.
  const full = lit >= LUCK_LAMPS;
  LAMP_X.forEach((cx, i) => {
    const x = cx - 1;
    p.rect(x - 1, LAMP_Y - 1, x + 3, LAMP_Y + 2, C.line);
    const on = i < lit && (!full || still || (i + Math.floor(t / 160)) % 3 !== 0);
    if (!on) {
      p.rect(x, LAMP_Y, x + 2, LAMP_Y + 1, C.redDeep);
      return;
    }
    p.rect(x, LAMP_Y, x + 2, LAMP_Y + 1, full ? C.green : C.bulb);
    p.set(x + 1, LAMP_Y, C.shine);
  });
}

/** Paints a frame over a copy of the cabinet. */
export function drawMachine(d: Uint8ClampedArray, cabinet: Uint8ClampedArray, f: MachineFrame) {
  d.set(cabinet);
  const p = new Px(d, SM_W, SM_H);
  drawBulbs(p, f.lights, f.t, f.still);
  drawLuck(p, f.luck ?? 0, f.t, f.still);
  p.text(f.screen.text, 41 - Math.round(textWidth(f.screen.text) / 2), 77, SCREEN_RGB[f.screen.color]);
  for (const c of f.coins) if (c.delay <= 0) p.sprite(COIN.rows, COIN.palette, Math.round(c.x), Math.round(c.y));
  // The tray's front lip, over the coins that landed in it.
  p.box(11, 97, 70, 101, { rt: 1, rb: 1, bands: [C.line], fill: (_x, y) => (y <= 98 ? C.rim : C.rimShade) });
  drawLever(p, f.lever);
}

/* ── Reel timing ───────────────────────────────── */

/** Seconds: the reels nudge back first (wind), speed up, cruise, then settle with a little bounce. */
export const REEL_WIND = 0.14;
const ACCEL = 0.3;
const SETTLE = 0.6;
const SPEED = 15;
const OVER = 1.6;
const backOut = (u: number) => 1 + (OVER + 1) * (u - 1) ** 3 + OVER * (u - 1) ** 2;
/** backOut's slope at the start, so the settle picks up at cruising speed. */
const BACK_V0 = 3 * (OVER + 1) - 2 * OVER;

export interface ReelPlan {
  /** Whole symbols it travels: lands exactly on one. */
  n: number;
  /** Cruising speed, symbols a second. */
  v: number;
  cruise: number;
  /** Seconds from the start of the wind to standing still. */
  end: number;
}

/** A reel that stops about `stopAfter` seconds after it starts moving. */
export function reelPlan(stopAfter: number, speed = SPEED): ReelPlan {
  const cruise = Math.max(0, stopAfter - ACCEL - SETTLE);
  const unit = ACCEL / 2 + cruise + SETTLE / BACK_V0;
  const n = Math.max(3, Math.round(speed * unit));
  return { n, v: n / unit, cruise, end: REEL_WIND + ACCEL + cruise + SETTLE };
}

/** How many symbols the reel has moved t seconds in: 0 to n, a touch past n in the bounce. */
export function reelPos(t: number, pl: ReelPlan): number {
  if (t <= 0) return 0;
  if (t < REEL_WIND) return -0.14 * Math.sin((Math.PI * t) / REEL_WIND);
  t -= REEL_WIND;
  if (t < ACCEL) return (pl.v * t * t) / (2 * ACCEL);
  const a = (pl.v * ACCEL) / 2;
  if (t < ACCEL + pl.cruise) return a + pl.v * (t - ACCEL);
  const b = a + pl.v * pl.cruise;
  return b + (pl.n - b) * backOut(Math.min(1, (t - ACCEL - pl.cruise) / SETTLE));
}

/**
 * Where a reel strip sits (canvas pixels from the window's top) when it has
 * moved `pos` symbols. A strip of n+3 symbols starts with cells n..n+2
 * showing and ends with cells 0..2, cell 1 on the win line.
 */
export const stripY = (n: number, pos: number) => (pos - n) * CELL + (WIN_H - CELL) / 2 - CELL;
