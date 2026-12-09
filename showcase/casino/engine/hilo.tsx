import { useEffect, useRef, useState } from 'react';
import { HILO_ROUNDS, RANK_NAME, callHiLo, hiLoPayout, startHiLo, type Card, type HiLoCall, type HiLoState } from '../../../src/game/casino';
import {
  BANNER_Y,
  BET_CHIP,
  CARD_BACK,
  CARD_H,
  CARD_W,
  CHIP_STACK_H,
  CHIP_W,
  CHIP_X,
  CHIP_Y,
  CT_H,
  CT_W,
  LAMPS,
  LAMP_PALETTE,
  LAMP_PX,
  SPOTS,
  WIN_CHIP,
  bannerPalette,
  bannerRows,
  cardFace,
  chipCount,
  chipStack,
  lampRows,
  paintTable,
  type BannerTone,
  type ChipAt,
  type Spot,
} from '../../../src/game/cardTable';
import { Pixel } from '../../../src/data/pixel';
import { reducedMotion } from '../../../src/state/motion';
import type { Wallet } from './wallet';
import { CHIPS } from './chips';

const CHIP_PAL = Object.fromEntries(CHIPS.map((k) => [k.value, k.palette]));
const ONE_CHIP = chipStack(1);

/* High card, low card from LuckyRiver.tsx, lifted out of its window. */

interface TableCard {
  id: number;
  card: Card;
  at: Spot;
  up: boolean;
  tilt: number;
}
interface ChipStack {
  id: number;
  kind: 'bet' | 'win';
  tokens: number;
  at: ChipAt;
  /** The actual chips you bet, bottom first: drawn in their own colours, landing one by one. */
  values?: number[];
}

/**
 * For a cabinet that flies your own chips onto the table (Pocket Cabinet).
 * `chips` is your pile; `arrive` is when the first of them reaches the
 * betting circle. The table then shows those chips rather than sliding in
 * a stack of its own, and after a win it hands everything back towards you.
 */
export interface HiLoChips {
  chips: number[];
  arrive: number;
  /** Gap between chips landing, to match the flight. */
  gap: number;
}
export type TablePhase = 'idle' | 'dealing' | 'call' | 'reveal' | 'over';
type Step = [number, () => void];

export const TABLE_FOOT = { w: CT_W, h: CT_H };
const TRUTH_WORD: Record<HiLoCall, string> = { higher: 'higher', same: 'the same', lower: 'lower' };
const cardName = (c: Card) =>
  `${RANK_NAME[c.rank] === 'A' ? 'ace' : RANK_NAME[c.rank] === 'J' ? 'jack' : RANK_NAME[c.rank] === 'Q' ? 'queen' : RANK_NAME[c.rank] === 'K' ? 'king' : RANK_NAME[c.rank]} of ${c.suit}`;

export function PixelCard({ card, up = true, size }: { card: Card; up?: boolean; size: number }) {
  const art = up ? cardFace(card) : CARD_BACK;
  return <Pixel rows={art.rows} palette={art.palette} size={size} />;
}

export function useHiLo(wallet: Wallet, bet: number, s: number, flown?: HiLoChips) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [game, setGame] = useState<HiLoState | null>(null);
  const [phase, setPhase] = useState<TablePhase>('idle');
  const [cards, setCards] = useState<TableCard[]>([]);
  const [chips, setChips] = useState<ChipStack[]>([]);
  const [wins, setWins] = useState(0);
  const [banner, setBanner] = useState<{ id: number; text: string; tone: BannerTone } | null>(null);
  const [note, setNote] = useState<{ text: string; short: string; win: boolean; lose: boolean } | null>(null);
  const ids = useRef(0);
  const timers = useRef<number[]>([]);
  useEffect(() => () => timers.current.forEach((t) => window.clearTimeout(t)), []);

  useEffect(() => {
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx) return;
    const img = ctx.createImageData(CT_W, CT_H);
    img.data.set(paintTable());
    ctx.putImageData(img, 0, 0);
  }, []);

  const timeline = (steps: Step[]) => {
    const quick = reducedMotion();
    let t = 0;
    for (const [ms, fn] of steps) {
      t += quick ? Math.min(ms, 60) : ms;
      timers.current.push(window.setTimeout(fn, t));
    }
  };
  const moveCard = (id: number, change: Partial<TableCard>) => setCards((cs) => cs.map((c) => (c.id === id ? { ...c, ...change } : c)));
  const moveChips = (id: number, at: ChipAt) => setChips((cs) => cs.map((c) => (c.id === id ? { ...c, at } : c)));
  const sweep = () =>
    setCards((cs) => {
      const swept = cs.map((c) => (c.at === 'dealer' || c.at === 'player' ? { ...c, at: 'discard' as const, up: false, tilt: Math.round((Math.random() - 0.5) * 16) } : c));
      const discards = swept.filter((c) => c.at === 'discard');
      const drop = new Set(discards.slice(0, Math.max(0, discards.length - 4)).map((c) => c.id));
      return swept.filter((c) => !drop.has(c.id));
    });
  const dealPair = (player: Card, dealer: Card, first: number): Step[] => {
    const d: TableCard = { id: ++ids.current, card: dealer, at: 'shoe', up: false, tilt: 0 };
    const y: TableCard = { id: ++ids.current, card: player, at: 'shoe', up: false, tilt: 0 };
    return [
      [first, () => setCards((cs) => [...cs, d, y])],
      [40, () => moveCard(d.id, { at: 'dealer' })],
      [200, () => moveCard(y.id, { at: 'player' })],
      [440, () => moveCard(y.id, { up: true })],
      [360, () => setPhase('call')],
    ];
  };

  const inPlay = phase === 'dealing' || phase === 'call' || phase === 'reveal';
  const canDeal = !inPlay && wallet.tokens >= 1 && bet <= wallet.tokens;
  const deal = () => {
    if (!canDeal || !wallet.placeBet(bet)) return;
    const g = startHiLo(bet);
    setGame(g);
    setPhase('dealing');
    setWins(0);
    setBanner(null);
    setNote(null);
    if (flown) {
      // Your own chips are already flying to the circle: clear the old ones, then show yours as they land.
      const mine: ChipStack = { id: ++ids.current, kind: 'bet', tokens: bet, at: 'spot', values: flown.chips.slice(0, 6) };
      timeline([
        [
          0,
          () => {
            sweep();
            setChips((cs) => cs.map((c) => ({ ...c, at: c.at === 'house' ? c.at : ('hand' as const) })));
          },
        ],
        [Math.min(flown.arrive, 400), () => setChips([])],
      ]);
      timeline([[flown.arrive, () => setChips((cs) => [...cs, mine])]]);
      timeline(dealPair(g.player, g.dealer, 340));
      return;
    }
    const chip: ChipStack = { id: ++ids.current, kind: 'bet', tokens: bet, at: 'hand' };
    timeline([
      [
        0,
        () => {
          sweep();
          setChips((cs) => [...cs.map((c) => ({ ...c, at: c.at === 'house' ? c.at : ('hand' as const) })), chip]);
        },
      ],
      [40, () => moveChips(chip.id, 'spot')],
      [300, () => setChips((cs) => cs.filter((c) => c.id === chip.id))],
      ...dealPair(g.player, g.dealer, 0),
    ]);
  };

  const call = (c: HiLoCall) => {
    if (!game || phase !== 'call') return;
    const r = callHiLo(game, c);
    setGame(r.next);
    setPhase('reveal');
    const dealerCard = cards.find((x) => x.at === 'dealer');
    const won = r.next.status === 'won';
    const lost = r.next.status === 'lost';
    const winChips: ChipStack | null = won ? { id: ++ids.current, kind: 'win', tokens: r.next.payout, at: 'house' } : null;
    const steps: Step[] = [
      [0, () => dealerCard && moveCard(dealerCard.id, { up: true })],
      [
        480,
        () => {
          const right = r.result === 'right';
          setBanner({
            id: ++ids.current,
            text: r.result === 'push' ? 'PUSH' : r.result === 'wrong' ? 'WRONG' : won ? '3 IN A ROW!' : `${c.toUpperCase()}!`,
            tone: right ? 'win' : r.result === 'push' ? 'push' : 'lose',
          });
          setWins(r.next.wins);
          setNote({
            win: right,
            lose: r.result === 'wrong',
            short:
              r.result === 'push'
                ? 'PUSH · SAME ROUND'
                : r.result === 'wrong'
                  ? `WRONG · IT WAS ${TRUTH_WORD[r.truth].toUpperCase()}`
                  : won
                    ? `3 IN A ROW! +${r.next.payout}`
                    : `${c === 'same' ? 'SAME' : 'RIGHT'}! ${r.next.wins} OF ${HILO_ROUNDS}`,
            text:
              r.result === 'push'
                ? 'A tie you didn’t call: that one’s a push. New cards, same round.'
                : r.result === 'wrong'
                  ? `The dealer’s card was ${TRUTH_WORD[r.truth]}. Game over.`
                  : won
                    ? `Three in a row! You get ${r.next.payout} tokens.`
                    : c === 'same'
                      ? `The same! That adds 2× your bet when you finish. ${r.next.wins} of ${HILO_ROUNDS}.`
                      : `Right! ${r.next.wins} of ${HILO_ROUNDS}.`,
          });
          if (won) {
            wallet.payOut(r.next.payout);
            setChips((cs) => [...cs, winChips!]);
          }
          const betChip = chips.find((x) => x.kind === 'bet' && x.at === 'spot');
          if (lost && betChip) moveChips(betChip.id, 'house');
          if (won || lost) setPhase('over');
        },
      ],
    ];
    if (winChips) steps.push([40, () => moveChips(winChips.id, 'spot')]);
    // The house has paid: your bet and the winnings slide off towards you while the cabinet flies them to your counter.
    if (winChips && flown) steps.push([700, () => setChips((cs) => cs.map((x) => ({ ...x, at: 'hand' as const })))]);
    if (r.next.status === 'playing')
      steps.push(
        [
          1300,
          () => {
            sweep();
            setBanner(null);
          },
        ],
        ...dealPair(r.next.player, r.next.dealer, 380),
      );
    timeline(steps);
  };

  const finish = game ? hiLoPayout(game.bet, game.sames) : hiLoPayout(bet, 0);
  const box = (x: number, y: number) => `translate(${x * s}px, ${y * s}px)`;
  const mine = cards.find((c) => c.at === 'player' && c.up);
  const theirs = cards.find((c) => c.at === 'dealer');
  const bannerRowsNow = banner ? bannerRows(banner.text) : null;

  const table = (
    <div className="hl-table" style={{ width: CT_W * s, height: CT_H * s }}>
      <canvas ref={canvasRef} className="slot-canvas" width={CT_W} height={CT_H} aria-hidden="true" />
      {LAMPS.map((l, i) => (
        <div key={i} className={`hl-lamp ${i < wins ? 'is-on' : ''}`} style={{ transform: box(l.x - 4, l.y - 4) }} aria-hidden="true">
          <Pixel rows={lampRows(true)} palette={LAMP_PALETTE} size={LAMP_PX * s} />
        </div>
      ))}
      {chips.map((c) => (
        <div key={c.id} className={`hl-chips is-${c.at}`} style={{ transform: box(CHIP_X[c.kind], CHIP_Y[c.at]) }} aria-hidden="true">
          {c.values ? (
            <div className="hl-stack" style={{ width: CHIP_W * s, height: CHIP_STACK_H * s }}>
              {c.values.map((v, i) => (
                <div key={i} className="hl-stack-chip" style={{ top: -i * 2 * s, animationDelay: `${i * (flown?.gap ?? 0)}ms` }}>
                  <Pixel rows={ONE_CHIP} palette={CHIP_PAL[v] ?? BET_CHIP} size={CHIP_W * s} />
                </div>
              ))}
            </div>
          ) : (
            <Pixel rows={chipStack(chipCount(c.tokens))} palette={c.kind === 'bet' ? BET_CHIP : WIN_CHIP} size={CHIP_W * s} />
          )}
        </div>
      ))}
      {cards.map((c) => (
        <div
          key={c.id}
          className={`hl-card ${c.up ? 'is-up' : ''}`}
          style={{ width: CARD_W * s, height: CARD_H * s, transform: `${box(SPOTS[c.at].x, SPOTS[c.at].y)} rotate(${c.at === 'discard' ? c.tilt : 0}deg)` }}
          aria-hidden="true"
        >
          <div className="hl-card-inner">
            <div className="hl-face is-back">
              <PixelCard card={c.card} up={false} size={CARD_W * s} />
            </div>
            <div className="hl-face is-front">
              <PixelCard card={c.card} size={CARD_W * s} />
            </div>
          </div>
        </div>
      ))}
      {banner && bannerRowsNow && (
        <div key={banner.id} className="hl-banner" style={{ left: ((CT_W - bannerRowsNow[0].length) / 2) * s, top: BANNER_Y * s }} aria-hidden="true">
          <Pixel rows={bannerRowsNow} palette={bannerPalette(banner.tone)} size={bannerRowsNow[0].length * s} />
        </div>
      )}
      <span className="sr-only" aria-live="polite">
        {mine ? `Your card: ${cardName(mine.card)}. ` : ''}
        {theirs ? (theirs.up ? `The dealer’s card: ${cardName(theirs.card)}. ` : 'The dealer’s card is face down. ') : ''}
        {`${wins} of ${HILO_ROUNDS} right.`}
      </span>
    </div>
  );

  return {
    table,
    deal,
    canDeal,
    call,
    canCall: phase === 'call',
    phase,
    inPlay,
    busy: inPlay,
    wins,
    note,
    finish,
    pays: [
      { label: 'Three right', times: 2 },
      { label: 'Each right Same', times: 2 },
    ],
  };
}
