import type { Palette } from '../data/pixel';
import { RANK_NAME, type Card } from './casino';
import { C, Grid, HEX, Px, eachTextPixel, oak, textWidth } from './casinoPixels';

/**
 * The high card, low card table, as pixel art: a dark oak rail, red felt with
 * gold printing, a card shoe, a discard pile, win lamps and a betting circle,
 * drawn once on a 128×96 canvas. Cards, chips and lamps are sprites laid over
 * it so they can slide and flip smoothly. Positions are canvas pixels.
 */

export const CT_W = 128;
export const CT_H = 100;
export const CARD_W = 24;
export const CARD_H = 32;

export type Spot = 'shoe' | 'dealer' | 'player' | 'discard';
/** Where a card's top-left sits in each place. */
export const SPOTS: Record<Spot, { x: number; y: number }> = {
  shoe: { x: 91, y: 12 },
  dealer: { x: 52, y: 11 },
  player: { x: 52, y: 55 },
  discard: { x: 12, y: 12 },
};

/** The win lamps' centres, left to right. */
export const LAMPS = [21, 31, 41].map((x) => ({ x, y: 73 }));
export const LAMP_PX = 9;

/** Chip stacks: the bet in the circle and the winnings beside it. 'hand' is off the table towards you, 'house' towards the dealer. */
export type ChipAt = 'hand' | 'spot' | 'house';
export const CHIP_W = 11;
export const CHIP_STACK_H = 21;
export const CHIP_X = { bet: 92, win: 104 } as const;
export const CHIP_Y: Record<ChipAt, number> = { hand: 108, spot: 60, house: 6 };

/** The strip between the two cards, where "Higher!" and friends pop up. */
export const BANNER_Y = 44;

/* ── The table (drawn once) ────────────────────── */

const felt = (x: number, y: number) => ((x * 3 + y * 7) % 11 === 0 ? C.feltDark : C.felt);
const print = C.print;

export function paintTable(): Uint8ClampedArray {
  const d = new Uint8ClampedArray(CT_W * CT_H * 4);
  const p = new Px(d, CT_W, CT_H);
  // Oak rail, a gold trim line, then felt.
  p.box(0, 0, CT_W - 1, CT_H - 1, { rt: 14, rb: 14, bands: [C.line, C.oakHi, oak, oak, oak, C.oakDark, C.line, C.rim, C.line], fill: felt });
  // Printed card boxes: the house's on top, yours below, the discards on the left.
  const outline = (x: number, y: number) => {
    p.rect(x - 1, y - 1, x + CARD_W, y - 1, print);
    p.rect(x - 1, y + CARD_H, x + CARD_W, y + CARD_H, print);
    p.rect(x - 1, y - 1, x - 1, y + CARD_H, print);
    p.rect(x + CARD_W, y - 1, x + CARD_W, y + CARD_H, print);
  };
  outline(SPOTS.dealer.x, SPOTS.dealer.y);
  outline(SPOTS.player.x, SPOTS.player.y);
  outline(SPOTS.discard.x, SPOTS.discard.y);
  const label = (s: string, cx: number, y: number) => p.text(s, cx - Math.floor(textWidth(s) / 2), y, print);
  label('DEALER', SPOTS.dealer.x + CARD_W / 2, SPOTS.dealer.y + 13);
  label('YOU', SPOTS.player.x + CARD_W / 2, SPOTS.player.y + 13);
  label('3 IN A ROW PAYS 2X', CT_W / 2, 47);
  // The shoe: an oak box with the next card waiting in it.
  p.box(SPOTS.shoe.x - 3, SPOTS.shoe.y - 3, SPOTS.shoe.x + CARD_W + 2, SPOTS.shoe.y + CARD_H + 4, { rt: 2, rb: 2, bands: [C.line, C.rim, C.line], fill: oak });
  p.sprite(CARD_BACK.rows, CARD_BACK.palette, SPOTS.shoe.x, SPOTS.shoe.y);
  // Win lamps (unlit), and the betting circle.
  for (const l of LAMPS) p.sprite(lampRows(false), LAMP_PALETTE, l.x - 4, l.y - 4);
  label('WINS', LAMPS[1].x + 1, 81);
  p.ring(103, 72, 12.5, 1, print);
  label('BET', 104, 70);
  return d;
}

/* ── Cards ─────────────────────────────────────── */

const SUIT5: Record<Card['suit'], string[]> = {
  hearts: ['.#.#.', '#####', '#####', '.###.', '..#..'],
  diamonds: ['..#..', '.###.', '#####', '.###.', '..#..'],
  spades: ['..#..', '.###.', '#####', '..#..', '.###.'],
  clubs: ['.###.', '.###.', '#####', '#.#.#', '..#..'],
};
const SUIT7: Record<Card['suit'], string[]> = {
  hearts: ['.##.##.', '#######', '#######', '#######', '.#####.', '..###..', '...#...'],
  diamonds: ['...#...', '..###..', '.#####.', '#######', '.#####.', '..###..', '...#...'],
  spades: ['...#...', '..###..', '.#####.', '#######', '#######', '...#...', '..###..'],
  clubs: ['..###..', '..###..', '##.#.##', '#######', '##.#.##', '...#...', '..###..'],
};

/** A blank card: rounded corners, dark outline, filled with `ch`. */
function cardBlank(ch: string): Grid {
  const g = new Grid(CARD_W, CARD_H);
  const R = CARD_W - 1;
  const B = CARD_H - 1;
  for (let y = 0; y <= B; y++)
    for (let x = 0; x <= R; x++) {
      const corner = (x === 0 || x === R) && (y === 0 || y === B);
      if (corner) continue;
      const edge = x === 0 || x === R || y === 0 || y === B || ((x === 1 || x === R - 1) && (y === 1 || y === B - 1));
      g.set(x, y, edge ? '@' : ch);
    }
  return g;
}

export const isRed = (card: Card) => card.suit === 'hearts' || card.suit === 'diamonds';

const faceCache = new Map<string, { rows: string[]; palette: Palette }>();
/** A card face up: rank and suit in the corners (the bottom one upside down), a big suit in the middle. */
export function cardFace(card: Card): { rows: string[]; palette: Palette } {
  const key = `${card.rank}${card.suit}`;
  const hit = faceCache.get(key);
  if (hit) return hit;
  const g = cardBlank('w');
  const rank = RANK_NAME[card.rank];
  g.text(rank, 2, 2, 'i');
  g.stamp(SUIT5[card.suit], 2, 8, 'i');
  g.stamp(SUIT7[card.suit], 8, 13, 'i');
  eachTextPixel(rank, (x, y) => g.set(CARD_W - 3 - x, CARD_H - 3 - y, 'i'));
  SUIT5[card.suit].forEach((row, y) => [...row].forEach((c, x) => c === '#' && g.set(CARD_W - 3 - x, CARD_H - 9 - y, 'i')));
  const out = { rows: g.rows(), palette: { '@': HEX.line, w: HEX.card, i: isRed(card) ? HEX.red : HEX.black } };
  faceCache.set(key, out);
  return out;
}

/** The back: red with a black lattice inside a cream border, a gold diamond in the middle. */
export const CARD_BACK = (() => {
  const g = cardBlank('b');
  for (let y = 1; y < CARD_H - 1; y++)
    for (let x = 1; x < CARD_W - 1; x++) {
      if (g.get(x, y) === '@') continue;
      const border = x === 1 || y === 1 || x === CARD_W - 2 || y === CARD_H - 2;
      if (border) g.set(x, y, 'c');
      else if ((x + y) % 4 === 0 || (x - y + 64) % 4 === 0) g.set(x, y, 'd');
    }
  g.stamp(SUIT7.diamonds, 8, 12, 'g');
  return { rows: g.rows(), palette: { '@': HEX.line, c: HEX.cream, b: HEX.red, d: HEX.black, g: HEX.gold } as Palette };
})();

/* ── Chips ─────────────────────────────────────── */

function chipRows(): string[] {
  const g = new Grid(CHIP_W, CHIP_W);
  const c = CHIP_W / 2;
  for (let y = 0; y < CHIP_W; y++)
    for (let x = 0; x < CHIP_W; x++) {
      const dx = x + 0.5 - c;
      const dy = y + 0.5 - c;
      const d = Math.hypot(dx, dy);
      if (d > c) continue;
      if (d > c - 0.9) g.set(x, y, '@');
      else if (d > 3.2) g.set(x, y, Math.floor((Math.atan2(dy, dx) + Math.PI) / (Math.PI / 4)) % 2 ? 's' : 'p');
      else if (d > 2.3) g.set(x, y, 'q');
      else g.set(x, y, 'p');
    }
  return g.rows();
}
const CHIP = chipRows();

/** How many chips a stack of this many tokens shows. */
export const chipCount = (tokens: number) => (tokens <= 5 ? 1 : tokens <= 10 ? 2 : tokens <= 25 ? 3 : tokens <= 50 ? 4 : tokens <= 100 ? 5 : 6);

/** A stack, bottom chip first, each one sitting two pixels higher. */
export function chipStack(n: number): string[] {
  const g = new Grid(CHIP_W, CHIP_STACK_H);
  for (let i = 0; i < Math.min(6, Math.max(1, n)); i++) g.stamp(CHIP, 0, CHIP_STACK_H - CHIP_W - i * 2);
  return g.rows();
}
/** Your bet: classic red and white. Winnings: black and gold. */
export const BET_CHIP: Palette = { '@': HEX.line, p: HEX.red, s: HEX.card, q: HEX.redDeep };
export const WIN_CHIP: Palette = { '@': HEX.line, p: HEX.black2, s: HEX.gold, q: HEX.black };

/* ── Lamps ─────────────────────────────────────── */

export function lampRows(on: boolean): string[] {
  const g = new Grid(LAMP_PX, LAMP_PX);
  const c = LAMP_PX / 2;
  for (let y = 0; y < LAMP_PX; y++)
    for (let x = 0; x < LAMP_PX; x++) {
      const d = Math.hypot(x + 0.5 - c, y + 0.5 - c);
      if (d > c) continue;
      if (d > c - 0.9) g.set(x, y, '@');
      else if (on) g.set(x, y, Math.hypot(x + 0.5 - 3.2, y + 0.5 - 3.2) < 1.1 ? 'h' : d > 2.6 ? 'G' : 'g');
      else g.set(x, y, d > 2.2 ? 'o' : 'n');
    }
  return g.rows();
}
export const LAMP_PALETTE: Palette = { '@': HEX.line, o: HEX.goldDeep, n: HEX.night, g: HEX.gold, G: HEX.rimShade, h: HEX.shine };

/* ── The banner ────────────────────────────────── */

export type BannerTone = 'win' | 'push' | 'lose';
/** A little black plate with gold edging and a word on it. */
export function bannerRows(text: string): string[] {
  const w = textWidth(text) + 8;
  const h = 11;
  const g = new Grid(w, h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const corner = (x === 0 || x === w - 1) && (y === 0 || y === h - 1);
      if (corner) continue;
      const edge = x === 0 || y === 0 || x === w - 1 || y === h - 1;
      const trim = x === 1 || y === 1 || x === w - 2 || y === h - 2;
      g.set(x, y, edge ? '@' : trim ? 'g' : 'k');
    }
  g.text(text, 4, 3, 'i');
  return g.rows();
}
export const bannerPalette = (tone: BannerTone): Palette => ({ '@': HEX.line, g: HEX.rimShade, k: HEX.black, i: tone === 'win' ? HEX.gold : tone === 'push' ? HEX.cream : HEX.pink });
