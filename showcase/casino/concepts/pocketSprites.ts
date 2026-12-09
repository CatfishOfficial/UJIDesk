import { Grid } from '../../../src/game/casinoPixels';

/**
 * Sprites for Pocket Cabinet's felt: a chip seen side-on, so a pile of them
 * shows every edge.
 */

/* ── Chip, side-on: 16×8. The top face, then two pixels of striped edge. ── */

export const CHIP_W = 16;
export const CHIP_H = 8;
/** Each chip in a stack sits this many sprite pixels above the one below. */
export const CHIP_STEP = 2;

export const CHIP_SIDE = (() => {
  const g = new Grid(CHIP_W, CHIP_H);
  const rx = 7.6;
  const ry = 3;
  const top = (x: number, y: number) => ((x + 0.5 - 8) / rx) ** 2 + ((y + 0.5 - 3) / ry) ** 2 <= 1;
  const low = (x: number, y: number) => ((x + 0.5 - 8) / rx) ** 2 + ((y + 0.5 - 5) / ry) ** 2 <= 1;
  const between = (x: number, y: number) => y >= 3 && y <= 5 && Math.abs(x + 0.5 - 8) <= rx;
  const filled = (x: number, y: number) => x >= 0 && y >= 0 && x < CHIP_W && y < CHIP_H && (top(x, y) || low(x, y) || between(x, y));
  for (let y = 0; y < CHIP_H; y++)
    for (let x = 0; x < CHIP_W; x++) {
      if (!filled(x, y)) continue;
      const edge = !filled(x - 1, y) || !filled(x + 1, y) || !filled(x, y - 1) || !filled(x, y + 1);
      if (edge) g.set(x, y, '@');
      else if (top(x, y)) {
        const dx = x + 0.5 - 8;
        const dy = y + 0.5 - 3;
        const inner = (dx / 4.6) ** 2 + (dy / 1.6) ** 2 <= 1;
        // Rim inserts by angle around the face.
        const a = Math.floor((((Math.atan2(dy * 2.4, dx) + Math.PI) / (2 * Math.PI)) * 8 + 0.5) % 8);
        g.set(x, y, inner ? 'm' : a % 2 ? 's' : 'p');
        if (!top(x, y + 1)) g.set(x, y, 'q');
      } else g.set(x, y, Math.floor(x / 3) % 2 ? 'S' : 'q');
    }
  return g.rows();
})();

/* ── The betting circle: the card table's gold ring with BET printed in it, seen at a slant ── */

export const RING_W = 24;
export const RING_H = 11;
/** The bottom chip of a pile sits this many sprite pixels above the ring's bottom edge. */
export const RING_SEAT = 2;

export const BET_RING = (() => {
  const g = new Grid(RING_W, RING_H);
  const cx = RING_W / 2;
  const cy = RING_H / 2;
  const inside = (x: number, y: number) => x >= 0 && y >= 0 && x < RING_W && y < RING_H && ((x + 0.5 - cx) / (cx - 0.2)) ** 2 + ((y + 0.5 - cy) / (cy - 0.2)) ** 2 <= 1;
  for (let y = 0; y < RING_H; y++) for (let x = 0; x < RING_W; x++) if (inside(x, y) && (!inside(x - 1, y) || !inside(x + 1, y) || !inside(x, y - 1) || !inside(x, y + 1))) g.set(x, y, 'g');
  g.text('BET', 7, 3, 'g');
  return g.rows();
})();
export const RING_PAL = { g: '#c9963a' };
