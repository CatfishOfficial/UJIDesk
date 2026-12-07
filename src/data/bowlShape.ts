/**
 * The fishbowl's shape on its 80×60 grid: an oval of glass, open above the
 * rim. FishbowlTool draws the bowl from it and the Big Fish is pressed into it.
 */
export const BOWL_W = 80;
export const BOWL_H = 60;
/** The rim's row; the water's surface is at 14, water from 15, gravel from about 46. */
export const BOWL_RIM_Y = 8;
export const WATER_TOP = 15;

const CX = 40;
const CY = 30;
const RX = 37;
const RY = 25.5;

/** Inside the bowl's outline, glass included. */
export function insideBowl(x: number, y: number): boolean {
  return y >= BOWL_RIM_Y && y < BOWL_H && x >= 0 && x < BOWL_W && ((x + 0.5 - CX) / RX) ** 2 + ((y + 0.5 - CY) / RY) ** 2 <= 1;
}

/** One of the glass pixels round the edge. */
export function isGlass(x: number, y: number): boolean {
  return insideBowl(x, y) && (!insideBowl(x - 1, y) || !insideBowl(x + 1, y) || !insideBowl(x, y - 1) || !insideBowl(x, y + 1));
}
