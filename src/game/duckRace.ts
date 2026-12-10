import type { Palette } from '../data/pixel';
import { rng } from '../math/challenge';
import type { DuckColor } from './casino';
import { C, Px, type RGB } from './casinoPixels';

/**
 * Duck Derby's river, drawn as pixel art on a 128×88 canvas and scaled up
 * crisp, like the slot machine. Five lanes of water between a grassy bank and
 * an oak dock, a start rope on the left and a chequered finish on the right.
 *
 * The winner is rolled first (casino.ts); raceScript() then plans a race that
 * shows it: every duck gets its own speed through the race (some start fast
 * and fade, some come from behind), a duck may snag on a lily pad and spin,
 * and the finishing times are set so the winner crosses first, usually only
 * just. Kept apart from React so the races can be tested.
 */

export const RIVER_W = 128;
export const RIVER_H = 88;

/* ── Layout (canvas pixels) ────────────────────── */

export const LANES = 5;
export const LANE_Y0 = 10;
export const LANE_H = 14;
/** A duck's left edge at the start, and the line its beak has to cross. */
export const START_X = 12;
export const FINISH_X = 108;
const DUCK_W = 8;
/** Where a duck's left edge is when its beak touches the finish line. */
const AT_LINE = FINISH_X - DUCK_W + 1;
const DIST = AT_LINE - START_X;

/** The middle of a lane, top to bottom. */
export const laneMid = (i: number) => LANE_Y0 + i * LANE_H + LANE_H / 2;

/* ── The race plan ─────────────────────────────── */

/** Seconds until the winner's beak crosses the line. */
export const RACE_S = 3.6;
const SAMPLES = 120;

export interface RaceScript {
  winner: number;
  /** Seconds until each duck crosses the line. The winner's is the smallest. */
  finish: number[];
  /** Each duck's progress (0 to 1) through its own race, sampled evenly in time. */
  curves: number[][];
  /** Each lane's lily pad (duck x, in canvas pixels), and the stretch of the race spent stuck on it, if any. */
  pads: { x: number; snag: [number, number] | null }[];
  /** When the race is over: everyone home and coasting to a stop. */
  end: number;
}

const lerp = (a: number, b: number, u: number) => a + (b - a) * u;

/** The race for a given winner. The same seed always gives the same race. */
export function raceScript(winner: number, seed: number): RaceScript {
  const r = rng(seed);
  // Finishing times: the winner, then a close second, then the rest strung out
  // behind. The others are shuffled evenly, so 2nd and 3rd (which pay) are fair too.
  const others = Array.from({ length: LANES }, (_, i) => i).filter((i) => i !== winner);
  for (let i = others.length - 1; i > 0; i--) {
    const j = Math.min(i, Math.floor(r() * (i + 1)));
    [others[i], others[j]] = [others[j], others[i]];
  }
  const finish = new Array<number>(LANES);
  finish[winner] = RACE_S;
  let at = RACE_S;
  others.forEach((lane, k) => {
    at += k === 0 ? 0.05 + 0.15 * r() : 0.08 + 0.3 * r();
    finish[lane] = at;
  });

  // One loser leads early and fades; the winner often comes from behind.
  const early = others[Math.floor(r() * others.length)];
  const lateWinner = r() < 0.65;
  let snags = 0;

  const curves: number[][] = [];
  const pads: RaceScript['pads'] = [];
  for (let i = 0; i < LANES; i++) {
    const shape = i === winner && lateWinner ? [0.6, 0.75, 1, 1.25, 1.45] : i === early ? [1.5, 1.3, 1, 0.75, 0.6] : [1, 1, 1, 1, 1];
    const ctrl = shape.map((k) => k * (0.75 + 0.5 * r()));
    const speed = Array.from({ length: SAMPLES }, (_, k) => {
      const u = (k / (SAMPLES - 1)) * (ctrl.length - 1);
      const a = Math.min(ctrl.length - 2, Math.floor(u));
      return Math.max(0.05, lerp(ctrl[a], ctrl[a + 1], u - a));
    });
    // A lily pad in every lane; up to two losers (rarely the winner) get stuck on theirs.
    const padAt = 0.3 + 0.4 * r();
    const stuck = snags < 2 && r() < (i === winner ? 0.15 : 0.35);
    if (stuck) {
      snags++;
      let sum = 0;
      const total = speed.reduce((a, b) => a + b, 0);
      const k = speed.findIndex((v) => (sum += v) >= padAt * total);
      const stall = Math.round(SAMPLES * 0.14);
      speed.splice(k + 1, 0, ...new Array<number>(stall).fill(0));
      const n = speed.length - 1;
      // Progress holds still from sample k to k + stall.
      pads.push({ x: START_X + padAt * DIST, snag: [k / n, (k + stall) / n] });
    } else pads.push({ x: START_X + padAt * DIST, snag: null });
    let sum = 0;
    const cum = [0, ...speed.slice(1).map((v) => (sum += v))];
    curves.push(cum.map((c) => c / sum));
  }
  return { winner, finish, curves, pads, end: Math.max(...finish) + 0.7 };
}

/** How far a duck is, 0 at the start to 1 at the line, t seconds in. */
function progress(s: RaceScript, i: number, t: number): number {
  const u = t / s.finish[i];
  if (u <= 0) return 0;
  if (u >= 1) return 1;
  const c = s.curves[i];
  const f = u * (c.length - 1);
  const a = Math.floor(f);
  return lerp(c[a], c[Math.min(c.length - 1, a + 1)], f - a);
}

/** A duck's left edge t seconds in. Past the line it coasts a few pixels to a stop. */
export function duckX(s: RaceScript, i: number, t: number): number {
  const over = t - s.finish[i];
  if (over > 0) return AT_LINE + 10 * (1 - Math.exp(-over * 2.5));
  return START_X + DIST * progress(s, i, t);
}

/** Is this duck stuck spinning on its lily pad right now? */
export function isSnagged(s: RaceScript, i: number, t: number): boolean {
  const snag = s.pads[i].snag;
  const u = t / s.finish[i];
  return !!snag && u >= snag[0] && u < snag[1];
}

/** Has this duck's beak crossed the line yet? */
export const isHome = (s: RaceScript, i: number, t: number) => t >= s.finish[i];

/** The lanes in the order they crossed the line, winner first. */
export const finishOrder = (s: RaceScript) => [...s.finish.keys()].sort((a, b) => s.finish[a] - s.finish[b]);

/* ── The art ───────────────────────────────────── */

/** The slot reels' duck (slotArt.tsx), in five colours. */
export const DUCK_ROWS = ['..yyy...', '.yykyoo.', '.yyyy...', '..yyy...', 'yyyyyyy.', 'yyyyyyyy', '.YYYYYY.', '........'];
const FLIPPED = DUCK_ROWS.map((row) => [...row].reverse().join(''));
const BEAK = { o: '#f39a3c', k: '#2a2932' };
export const DUCK_PALETTES: Record<DuckColor, Palette> = {
  yellow: { y: '#f6cf4a', Y: '#c9961a', ...BEAK },
  pink: { y: '#ff9cc0', Y: '#d9658f', ...BEAK },
  blue: { y: '#7cb9ff', Y: '#3a73c4', ...BEAK },
  green: { y: '#86dc6e', Y: '#3f9a3a', ...BEAK },
  white: { y: '#fbf3e2', Y: '#b9ad9a', ...BEAK },
};
const PAD = { rows: ['.gggg.', 'ggg.gg', '.GGGG.'], palette: { g: '#5cb84a', G: '#2f7f25' } };

/** The rosettes for 1st, 2nd and 3rd: a little disc with two ribbon tails. */
const ROSETTE = ['.eeeee.', 'efffffe', 'efffffe', 'efffffe', 'efffffe', 'efffffe', '.eeeee.', '..e.e..'];
const ROSETTE_PALETTES: Palette[] = [
  { e: '#b8862f', f: '#f6cf4a' }, // gold
  { e: '#8a93a3', f: '#dfe4ec' }, // silver
  { e: '#8a4f1f', f: '#d9904a' }, // bronze
];

const W = {
  deep: [24, 78, 138] as RGB,
  water: [36, 104, 170] as RGB,
  hi: [110, 170, 226] as RGB,
  foam: [226, 240, 255] as RGB,
  grass: [92, 184, 74] as RGB,
  grassDark: [47, 127, 37] as RGB,
  reed: [140, 110, 52] as RGB,
};

/** Everything that never moves, as RGBA bytes. */
export function paintRiver(): Uint8ClampedArray {
  const d = new Uint8ClampedArray(RIVER_W * RIVER_H * 4);
  const p = new Px(d, RIVER_W, RIVER_H);
  // The far bank: grass, a few reeds, a darker edge where it meets the water.
  p.rect(0, 0, RIVER_W - 1, LANE_Y0 - 1, W.grass);
  for (let x = 0; x < RIVER_W; x++) {
    if ((x * 7) % 11 < 2) p.set(x, (x * 3) % 5, W.grassDark);
    if (x % 9 === 4) p.rect(x, 2, x, 6, W.reed);
  }
  p.rect(0, LANE_Y0 - 1, RIVER_W - 1, LANE_Y0 - 1, W.grassDark);
  // Water, a little deeper at the edges of each lane.
  for (let y = LANE_Y0; y < LANE_Y0 + LANES * LANE_H; y++) {
    const inLane = (y - LANE_Y0) % LANE_H;
    p.rect(0, y, RIVER_W - 1, y, inLane < 2 || inLane > LANE_H - 3 ? W.deep : W.water);
  }
  // Lane rails: gold, with red and white floats along them.
  for (let k = 1; k < LANES; k++) {
    const y = LANE_Y0 + k * LANE_H;
    for (let x = 0; x < RIVER_W; x++) p.set(x, y, x % 8 < 2 ? (x % 16 < 8 ? C.red : C.card) : x % 2 ? C.rimShade : C.rim);
  }
  // The start rope, and the chequered finish.
  for (let y = LANE_Y0; y < LANE_Y0 + LANES * LANE_H; y++) {
    if (y % 3 !== 0) p.set(START_X - 2, y, C.card);
    for (let x = FINISH_X; x < FINISH_X + 4; x++) p.set(x, y, (Math.floor(x / 2) + Math.floor(y / 2)) % 2 ? C.line : C.card);
  }
  // A flag on the far bank, over the finish.
  p.rect(FINISH_X + 1, 0, FINISH_X + 1, LANE_Y0 - 2, C.line);
  for (let y = 0; y < 4; y++) for (let x = FINISH_X + 2; x < FINISH_X + 8; x++) p.set(x, y, (x + y) % 2 ? C.line : C.card);
  // The near bank: an oak dock.
  const dock = LANE_Y0 + LANES * LANE_H;
  for (let y = dock; y < RIVER_H; y++) for (let x = 0; x < RIVER_W; x++) p.set(x, y, y === dock ? C.line : x % 16 === 0 ? C.oakDark : y === dock + 1 ? C.oakHi : C.oak);
  return d;
}

export interface RaceFrame {
  /** ms, for the water and the bobbing. */
  now: number;
  /** Seconds into the race, or null before the first one. */
  t: number | null;
  script: RaceScript | null;
  colors: readonly DuckColor[];
  /** The lane you're backing. */
  pick: number;
  still: boolean;
}

/** Paints a frame over a copy of the river. */
export function drawRace(d: Uint8ClampedArray, base: Uint8ClampedArray, f: RaceFrame) {
  d.set(base);
  const p = new Px(d, RIVER_W, RIVER_H);
  const s = f.script;
  const t = f.t ?? 0;
  const running = !!s && t < s.end;
  const order = s ? finishOrder(s) : null;
  // Ripples drifting downstream.
  if (!f.still)
    for (let i = 0; i < LANES; i++)
      for (let k = 0; k < 3; k++) {
        const x = Math.floor((k * 43 + i * 17 + f.now * 0.012) % (RIVER_W + 8)) - 4;
        const y = laneMid(i) + ((k + i) % 2 ? -4 : 4);
        p.rect(x, y, x + 2, y, W.hi);
      }
  // Your lane: a gold marker on the start rope.
  const my = laneMid(f.pick);
  p.rect(1, my - 2, 2, my + 1, C.gold);
  p.set(3, my - 1, C.gold);
  p.set(3, my, C.gold);
  for (let i = 0; i < LANES; i++) {
    const mid = laneMid(i);
    if (s) p.sprite(PAD.rows, PAD.palette, Math.round(s.pads[i].x), mid + 1);
    const x = Math.round(s ? duckX(s, i, t) : START_X);
    const snag = !!s && running && isSnagged(s, i, t);
    const bob = f.still ? 0 : Math.round(Math.sin(f.now * 0.006 + i * 1.7));
    const y = mid - 5 + bob;
    // A wake behind a duck on the move.
    if (s && running && !snag && !isHome(s, i, t) && !f.still) {
      p.set(x - 1, mid + 1, W.foam);
      p.set(x - 3, mid + 2, W.hi);
    }
    const spin = snag && !f.still && Math.floor(f.now / 110) % 2 === 1;
    p.sprite(spin ? FLIPPED : DUCK_ROWS, DUCK_PALETTES[f.colors[i]], x, y);
    // The winner, home: a little gold crown.
    if (s && i === s.winner && isHome(s, i, t)) {
      const cx = x + 3;
      p.rect(cx - 1, y - 3, cx + 2, y - 3, C.gold);
      p.set(cx - 1, y - 4, C.gold);
      p.set(cx + 2, y - 4, C.gold);
      if (!f.still && Math.floor(f.now / 200) % 2) p.set(cx, y - 5, C.shine);
    }
    // The top three, home: a gold, silver or bronze rosette just past the duck.
    const place = order ? order.indexOf(i) : -1;
    if (s && place >= 0 && place <= 2 && isHome(s, i, t)) {
      const rx = x + DUCK_W + 2;
      p.sprite(ROSETTE, ROSETTE_PALETTES[place], rx, mid - 4);
      p.text(String(place + 1), rx + 2, mid - 3, C.black);
    }
  }
}
