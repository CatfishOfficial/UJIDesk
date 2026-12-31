/** Blueprint paper's grid: the size of a square in screen pixels, where the frame starts, and how many squares it holds. */
export interface Sheet { s: number; x: number; y: number; cols: number; rows: number }

/**
 * Picks the size of square that fills the screen best with whole blocks of five, so the heavy lines, the
 * frame and its corners all land on each other. The paper and the ruler share it.
 */
export function sheetOf(w: number, h: number): Sheet {
  const EDGE = 18;
  let best: Sheet | null = null;
  let cost = Infinity;
  for (let s = 20; s <= 29; s++) {
    const cols = Math.max(1, Math.floor((w - EDGE * 2) / (s * 5))) * 5, rows = Math.max(1, Math.floor((h - EDGE * 2) / (s * 5))) * 5;
    const [x, y] = [Math.floor((w - cols * s) / 2), Math.floor((h - rows * s) / 2)];
    const c = x + y + Math.abs(x - y) + Math.abs(s - 24) * 1.5;
    if (c < cost) { cost = c; best = { s, x, y, cols, rows }; }
  }
  return best!;
}
