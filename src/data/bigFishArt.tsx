import { pixelRects, type Palette } from './pixel';
import { BOWL_H, BOWL_W, WATER_TOP, insideBowl, isGlass } from './bowlShape';

/**
 * The Big Fish in its bowl, drawn on the bowl's own grid: too big to fit, so
 * it's pressed into the glass. Its face is flat on the right side, its tail is
 * crumpled against the left, its back is up against the surface and its belly
 * is on the gravel. Where it touches the glass it goes paler (P, Q and p).
 *
 * Uses the fish's palette (o body, b belly, f fins, w and e the eye, K outline)
 * plus its own pressed and lip colours.
 */
const TOP = WATER_TOP;
const BOTTOM = 46;
const MID = 30.5;
/** Where the body ends and the tail starts. */
const TAIL_X = 17;
const EYE = { x: 63, y: 21, w: 6, h: 4 };

const inWater = (x: number, y: number) => y >= TOP && y <= BOTTOM && insideBowl(x, y) && !isGlass(x, y);

function inFish(x: number, y: number): boolean {
  if (!inWater(x, y)) return false;
  const dy = Math.abs(y + 0.5 - MID);
  // The body, rounded at the back.
  if (x >= TAIL_X + 7 * ((y + 0.5 - MID) / (BOTTOM - MID)) ** 2) return true;
  // The narrow bit before the tail.
  if (x >= 12 && dy < 5) return true;
  // The tail fans out to the left until the glass stops it, forked in the middle.
  if (x < 13) {
    const fan = 4 + (13 - x) * 1.5;
    const notch = x < 9 ? (9 - x) * 0.8 : 0;
    return dy < fan && dy >= notch;
  }
  return false;
}

const isTail = (x: number, y: number) => x < TAIL_X - 1 + (Math.abs(y + 0.5 - MID) < 5 ? 0 : 3);

/** The lower part is belly colour. */
const belly = (x: number, y: number) => y >= 36 - Math.max(0, (x - 40) / 8);

/** Stamped on top, at its top-left corner. */
const STAMPS: { at: [number, number]; rows: string[] }[] = [
  // The fin on its back, folded flat by the surface.
  { at: [27, 16], rows: ['ffffffffffffffffffff', 'KKKKffffffffffffffff', '....KKKKKffffffffffK', '.........KKKKKKKKKK.'] },
  // The side fin, splayed against the front glass.
  { at: [43, 35], rows: ['.........KKKK', '......KKKffK.', '...KKKffffK..', 'KKKffffffK...', '.KKKKKKKK....'] },
  // The eye, squashed.
  { at: [EYE.x - 1, EYE.y - 1], rows: ['.KKKKKK.', 'KwwwwwwK', 'KwwwweeK', 'KwwwweeK', 'KwwwwwwK', '.KKKKKK.'] },
  // A worried eyebrow.
  { at: [EYE.x - 1, EYE.y - 3], rows: ['KK....', '..KKK.'] },
];

/** The gill line, a curve behind the eye. */
const gill = (x: number, y: number) => y >= 19 && y <= 40 && x === Math.round(58 - 3.5 * ((y - 29.5) / 10) ** 2);

/** The mouth: lips pushed flat against the right glass. */
function lips(x: number, y: number): string | null {
  if (y < 30 || y > 36) return null;
  const glassX = [...Array(BOWL_W).keys()].reverse().find((gx) => inWater(gx, y));
  if (glassX === undefined || x > glassX || x < glassX - 2) return null;
  if (y === 33 && x >= glassX - 1) return 'K';
  return y === 30 || y === 36 ? (x === glassX ? 'L' : null) : 'L';
}

/** Scales: small arcs in a staggered grid on the upper body. */
function scale(x: number, y: number): boolean {
  if (x < 22 || x > 54 || y < 20 || belly(x, y)) return false;
  const row = Math.floor((y - 20) / 4);
  const sx = (x - 22 + (row % 2) * 3) % 6;
  const sy = (y - 20) % 4;
  return (sy === 2 && (sx === 0 || sx === 2)) || (sy === 3 && sx === 1);
}

function build(): string[] {
  const g: string[][] = Array.from({ length: BOWL_H }, (_, y) => Array.from({ length: BOWL_W }, (_, x) => (inFish(x, y) ? '?' : '.')));
  const filled = (x: number, y: number) => g[y]?.[x] !== undefined && g[y][x] !== '.';
  const nearGlass = (x: number, y: number, r: number) => {
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) if (isGlass(x + dx, y + dy)) return true;
    return false;
  };
  for (let y = 0; y < BOWL_H; y++) {
    for (let x = 0; x < BOWL_W; x++) {
      if (g[y][x] !== '?') continue;
      const tail = isTail(x, y);
      const edge = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => !filled(x + dx, y + dy) && !isGlass(x + dx, y + dy));
      let c: string;
      if (edge) c = 'K';
      else if (nearGlass(x, y, 2)) c = tail ? 'p' : belly(x, y) ? 'Q' : 'P';
      else if (tail) c = (x + Math.round(y / 3)) % 3 === 0 && x < 12 ? 'F' : 'f';
      else if (x >= TAIL_X - 1 && x <= TAIL_X + 1 && Math.abs(y + 0.5 - MID) < 5) c = 'f';
      else if (gill(x, y)) c = 'K';
      else if (scale(x, y)) c = 'O';
      else c = belly(x, y) ? 'b' : 'o';
      g[y][x] = c;
    }
  }
  for (const { at, rows } of STAMPS) {
    rows.forEach((row, dy) =>
      [...row].forEach((c, dx) => {
        const x = at[0] + dx;
        const y = at[1] + dy;
        if (c !== '.' && filled(x, y)) g[y][x] = c;
      }),
    );
  }
  for (let y = 0; y < BOWL_H; y++) for (let x = 0; x < BOWL_W; x++) {
    const l = filled(x, y) ? lips(x, y) : null;
    if (l) g[y][x] = l;
  }
  return g.map((r) => r.join(''));
}

export const BIG_FISH_ROWS = build();

/** Closed eye, for the blink. */
const LID = Array.from({ length: BOWL_H }, (_, y) =>
  Array.from({ length: BOWL_W }, (_, x) => {
    if (x < EYE.x || x >= EYE.x + EYE.w || y < EYE.y || y >= EYE.y + EYE.h) return '.';
    return y === EYE.y + EYE.h - 1 ? 'K' : 'o';
  }).join(''),
);

/** Glass glare over the fish, so it reads as behind the glass. */
const GLARE = Array.from({ length: BOWL_H }, (_, y) =>
  Array.from({ length: BOWL_W }, (_, x) => {
    if (BIG_FISH_ROWS[y][x] === '.') return '.';
    const left = y >= 16 && y < 34 && x === 1 + [...Array(BOWL_W).keys()].find((gx) => insideBowl(gx, y))! + 1;
    const streak = (y >= 17 && y <= 22 && x === 68 - (y - 17)) || (y >= 18 && y <= 21 && x === 71 - (y - 18));
    return left || streak ? 'h' : '.';
  }).join(''),
);

const PRESSED: Palette = { P: '#7aa3dc', Q: '#d6e6f8', p: '#4c75b4', F: '#24406f', O: '#3766a8', L: '#e9a7b4', h: 'rgba(255,255,255,0.5)' };

export function BigFishArt({ palette }: { palette: Palette }) {
  const pal = { ...PRESSED, ...palette };
  return (
    <g shapeRendering="crispEdges">
      <g>{pixelRects(BIG_FISH_ROWS, pal, 0, 0, 'bf')}</g>
      <g className="fish-blink">{pixelRects(LID, pal, 0, 0, 'bfl')}</g>
      <g>{pixelRects(GLARE, pal, 0, 0, 'bfg')}</g>
    </g>
  );
}
