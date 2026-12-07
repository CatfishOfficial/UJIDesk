import { pixelRects, type Palette } from './pixel';
import { BOWL_H, BOWL_W, insideBowl } from './bowlShape';
import { FISH_ROWS, fishLayers } from './fish';

/**
 * The Big Fish in its bowl: the same fish as its icon, drawn four times bigger
 * so it fills the bowl. Its back fin sticks up out of the water, its nose is
 * against the right glass and the glass cuts off the tip of its tail, just as
 * the icon's crop does. FishbowlTool clips it to the inside of the glass.
 */
export const BIG_SCALE = 4;
/** Where the fish's 20×15 canvas sits in the bowl's 80×60 grid, in bowl pixels. */
const AT = { x: 1, y: 2 };

/** Glass glare over the fish, one bowl pixel wide, so it reads as behind the glass. */
const GLARE = (() => {
  const fishAt = (x: number, y: number) => FISH_ROWS[Math.floor((y - AT.y) / BIG_SCALE)]?.[Math.floor((x - AT.x) / BIG_SCALE)] !== '.';
  return Array.from({ length: BOWL_H }, (_, y) =>
    Array.from({ length: BOWL_W }, (_, x) => {
      if (y < AT.y || x < AT.x || !fishAt(x, y)) return '.';
      const left = y >= 18 && y < 34 && x === [...Array(BOWL_W).keys()].find((gx) => insideBowl(gx, y))! + 2;
      const streak = (y >= 17 && y <= 22 && x === 68 - (y - 17)) || (y >= 18 && y <= 21 && x === 71 - (y - 18));
      return left || streak ? 'h' : '.';
    }).join(''),
  );
})();

const GLARE_PALETTE: Palette = { h: 'rgba(255,255,255,0.5)' };

export function BigFishArt({ palette }: { palette: Palette }) {
  const l = fishLayers({ palette });
  return (
    <g shapeRendering="crispEdges">
      <g transform={`translate(${AT.x} ${AT.y}) scale(${BIG_SCALE})`}>
        <g>{l.body}</g>
        <g className="fish-tail-a">{l.tailA}</g>
        <g className="fish-tail-b">{l.tailB}</g>
        <g className="fish-blink">{l.blink}</g>
      </g>
      <g>{pixelRects(GLARE, GLARE_PALETTE, 0, 0, 'bfg')}</g>
    </g>
  );
}
