/**
 * How the periodic table fits its window: one cell size from the space's
 * width *and* height, so the table never needs a scrollbar, and where the
 * details panel goes (beside the table, under it, or folded into a strip).
 * Pure, so it's tested without a browser.
 */

/** Tiles are a little taller than wide. */
export const ASPECT = 1.08;
/** 7 rows, a gap of 0.4 of a row above the f-block, and its 2 rows. */
const ROWS = 9.4;
const TRACK_GAPS = 9;
const COLS = 18;
/** Bigger than this and it's just a giant table: it centres instead. */
export const MAX_CELL = 96;
/** The details panel's width beside the table, and its height under it. */
const SIDE = { min: 220, max: 320, share: 0.26, gap: 14 };
const BELOW = { h: 168, gap: 10 };
/** The folded strip in a small window. */
const STRIP = { h: 38, gap: 8 };
/** Below this window size the panel always folds into a strip. */
export const COMPACT = { w: 520, h: 360 };
/** It also folds when that makes the tiles this much bigger (the details are a tap away). */
const FOLD_GAIN = 1.35;
/** Narrower than this, the top bar's choices become menus so it stays one row. */
export const NARROW = 760;

export type PanelPlace = 'side' | 'below' | 'compact';
export type Tier = 'tiny' | 'small' | 'full';

export interface TableLayout {
  place: PanelPlace;
  cell: number;
  rowH: number;
  gap: number;
  /** The panel's width (side) or height (below / compact strip). */
  panel: number;
  /** tiny: symbols only; small: + atomic numbers and trend values; full: + names. */
  tier: Tier;
  /** The top bar folds its choices into menus. */
  narrow: boolean;
}

const gapFor = (cell: number) => (cell >= 60 ? 3 : 2);

/** The biggest cell that fits w × h, gaps included. */
export function cellFor(w: number, h: number): number {
  const fit = (g: number) => Math.min((w - (COLS - 1) * g) / COLS, (h - TRACK_GAPS * g) / (ROWS * ASPECT));
  let cell = fit(2);
  if (cell >= 60) cell = fit(3);
  return Math.max(8, Math.min(MAX_CELL, Math.floor(cell)));
}

export const tierFor = (cell: number): Tier => (cell < 30 ? 'tiny' : cell < 50 ? 'small' : 'full');

/**
 * `win` is the whole tool (fixed by the window, so the choice can't flicker);
 * `body` is the space under its top bar, where the table and panel go.
 */
export function fitTable(win: { w: number; h: number }, body: { w: number; h: number }): TableLayout {
  const narrow = win.w < NARROW;
  const done = (place: PanelPlace, cell: number, panel: number): TableLayout => ({ place, cell, rowH: Math.floor(cell * ASPECT), gap: gapFor(cell), panel, tier: tierFor(cell), narrow });
  const folded = cellFor(body.w, body.h - STRIP.h - STRIP.gap);
  if (win.w < COMPACT.w || win.h < COMPACT.h) return done('compact', folded, STRIP.h);
  const side = Math.round(Math.min(SIDE.max, Math.max(SIDE.min, body.w * SIDE.share)));
  const beside = cellFor(body.w - side - SIDE.gap, body.h);
  const under = cellFor(body.w, body.h - BELOW.h - BELOW.gap);
  // Beside reads better (a short, wide strip under a big table looks stretched), so it wins unless under is clearly bigger.
  // Under the table, the panel takes whatever height the table doesn't need (a narrow window leaves plenty).
  const belowPanel = () => Math.max(BELOW.h, Math.floor(body.h - BELOW.gap - (9.4 * Math.floor(under * ASPECT) + TRACK_GAPS * gapFor(under))));
  const open = beside >= under * 0.88 ? done('side', beside, side) : done('below', under, belowPanel());
  return folded >= open.cell * FOLD_GAIN ? done('compact', folded, STRIP.h) : open;
}
