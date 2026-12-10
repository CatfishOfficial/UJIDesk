import { Grid, HEX } from '../casinoPixels';
import { Pixel, type Palette } from '../../data/pixel';
import { SlotIcon } from '../slotArt';
import { cardFace } from '../cardTable';
import { MiniWheel } from './roulette';

/**
 * A poker chip seen from a little above, 16×16: a rim with six inserts, a dark
 * ring, a plain middle for the number, and the chip's edge showing beneath.
 */
const CHIP_ROWS = (() => {
  const n = 16;
  const g = new Grid(n, n);
  const cx = 7.5;
  const insert = (dx: number, dy: number) => Math.floor((((Math.atan2(dy, dx) + Math.PI) / (2 * Math.PI)) * 12 + 0.5) % 12);
  // The edge, a pixel lower.
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const dx = x - cx;
      const dy = y - 8.3;
      const d = Math.hypot(dx, dy);
      if (d <= 7.3) g.set(x, y, d > 6.5 ? '@' : insert(dx, dy) % 2 ? 'q' : 'S');
    }
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const dx = x - cx;
      const dy = y - 7.3;
      const d = Math.hypot(dx, dy);
      if (d > 7.3) continue;
      if (d > 6.5) g.set(x, y, '@');
      else if (d > 5.4) g.set(x, y, insert(dx, dy) % 2 ? 'p' : 's');
      else if (d > 4.6) g.set(x, y, 'q');
      else g.set(x, y, 'm');
    }
  return g.rows();
})();

export interface ChipKind {
  value: number;
  palette: Palette;
  ink: string;
}

/* House colours: red and white, black and gold, gold and black, cream and red. */
export const CHIPS: ChipKind[] = [
  { value: 5, palette: { '@': HEX.line, p: HEX.red, s: HEX.card, q: HEX.redDeep, S: '#cbbfa6', m: HEX.red }, ink: '#fff6e6' },
  { value: 10, palette: { '@': HEX.line, p: HEX.black2, s: HEX.gold, q: HEX.black, S: HEX.rimShade, m: HEX.black2 }, ink: HEX.gold },
  { value: 25, palette: { '@': HEX.line, p: HEX.gold, s: HEX.black2, q: HEX.rimShade, S: HEX.black, m: HEX.gold }, ink: HEX.oakDark },
  { value: 50, palette: { '@': HEX.line, p: HEX.cream, s: HEX.red, q: '#c9a77a', S: HEX.redDeep, m: HEX.cream }, ink: HEX.redDeep },
];

export function Chip({ kind, size, label }: { kind: ChipKind; size: number; label?: string }) {
  return (
    <span className="px-chip" style={{ width: size, height: size }}>
      <Pixel rows={CHIP_ROWS} palette={kind.palette} size={size} />
      <span className="px-chip-num" style={{ color: kind.ink, fontSize: Math.round(size * 0.25) }}>
        {label ?? kind.value}
      </span>
    </span>
  );
}

export type Game = 'roulette' | 'slots' | 'cards' | 'ducks';
export const GAMES: { id: Game; name: string; short: string; blurb: string }[] = [
  { id: 'roulette', name: 'Roulette', short: 'Wheel', blurb: 'Red, black or green. A gold ball decides.' },
  { id: 'slots', name: 'Slots', short: 'Slots', blurb: 'Three reels, eight friends. Pull and hope.' },
  { id: 'cards', name: 'High card, low card', short: 'Cards', blurb: 'Higher, lower or the same as yours? Three in a row.' },
  { id: 'ducks', name: 'Duck derby', short: 'Ducks', blurb: 'Five ducks, one river. Pick a winner.' },
];

export function GameArt({ id, size }: { id: Game; size: number }) {
  if (id === 'roulette') return <MiniWheel size={size} />;
  if (id === 'slots') return <SlotIcon id="clover" size={size} decorative />;
  if (id === 'ducks') return <SlotIcon id="duck" size={size} decorative />;
  const art = cardFace({ rank: 1, suit: 'hearts' });
  return <Pixel rows={art.rows} palette={art.palette} size={size * 0.8} />;
}

export const NOTICE = 'Pretend tokens only: no real money, no cash value, nothing to buy and nothing to cash out.';
