import { pixelRects, type Palette } from './pixel';
import { BOWL_H, BOWL_W, insideBowl } from './bowlShape';

/**
 * The Big Fish in its bowl: the usual chunky 20×15 pixel fish, drawn four
 * times bigger so it fills the bowl's 80×60 grid exactly. It's too big to fit,
 * so it's pressed into the glass. Its face is flat on the right glass with its
 * lips squashed, its tail is crumpled against the left, its back is up against
 * the surface and its belly is on the gravel. Where it touches the glass there's
 * no outline: it goes paler instead (P, Q and p), and the glass cuts it off.
 *
 * Uses the fish's palette (o body, b belly, f fins, w and e the eye, K outline)
 * plus its own pressed and lip colours.
 */
export const BIG_SCALE = 4;

/* 20×15, facing right. Only rows 4–11 are in the water; the edge cells are trimmed by the glass. */
export const BIG_FISH_ROWS = [
  '....................',
  '....................',
  '....................',
  '....................',
  '..K...KKffffKKKKKK..',
  '.pfK.KooooooooooooP.',
  '.pfKKooooooooooweoP.',
  '..KfKooooooooooooLL.',
  '..KfKbbbKffKbbbbbKK.',
  '.pfKKbbbbKfKbbbbbLL.',
  '.pfK.KbbbbKbbbbbbQ..',
  '..K...KKKKKKKKKKKK..',
  '....................',
  '....................',
  '....................',
];

/** Breathing in: it squeezes harder into the glass, so the pale squashed patches spread. Drawn over the fish. */
const SQUEEZE = [
  '....................',
  '....................',
  '....................',
  '....................',
  '....................',
  '..p..............P..',
  '..p..............P..',
  '................L...',
  '....................',
  '..p.............L...',
  '..p.............Q...',
  '....................',
  '....................',
  '....................',
  '....................',
];

const EYE_AT = { x: 15, y: 6 };

/** Glass glare over the fish, one bowl pixel wide, so it reads as behind the glass. */
const GLARE = (() => {
  const fishAt = (x: number, y: number) => BIG_FISH_ROWS[Math.floor(y / BIG_SCALE)]?.[Math.floor(x / BIG_SCALE)] !== '.';
  return Array.from({ length: BOWL_H }, (_, y) =>
    Array.from({ length: BOWL_W }, (_, x) => {
      if (!fishAt(x, y)) return '.';
      const left = y >= 18 && y < 34 && x === [...Array(BOWL_W).keys()].find((gx) => insideBowl(gx, y))! + 2;
      const streak = (y >= 17 && y <= 22 && x === 68 - (y - 17)) || (y >= 18 && y <= 21 && x === 71 - (y - 18));
      return left || streak ? 'h' : '.';
    }).join(''),
  );
})();

const PRESSED: Palette = { P: '#7aa3dc', Q: '#d6e6f8', p: '#4c75b4', L: '#e9a7b4', h: 'rgba(255,255,255,0.5)' };

export function BigFishArt({ palette }: { palette: Palette }) {
  const pal = { ...PRESSED, ...palette };
  return (
    <g shapeRendering="crispEdges">
      <g transform={`scale(${BIG_SCALE})`}>
        <g>{pixelRects(BIG_FISH_ROWS, pal, 0, 0, 'bf')}</g>
        <g className="bowl-big-breathe">{pixelRects(SQUEEZE, pal, 0, 0, 'bfs')}</g>
        <g className="fish-blink">{pixelRects(['KK'], pal, EYE_AT.x, EYE_AT.y, 'bfl')}</g>
      </g>
      <g>{pixelRects(GLARE, pal, 0, 0, 'bfg')}</g>
    </g>
  );
}
