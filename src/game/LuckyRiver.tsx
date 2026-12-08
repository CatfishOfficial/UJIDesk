import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ArrowLeft } from 'lucide-react';
import { useWindowData, useWorkspace } from '../state/store';
import { reducedMotion } from '../state/motion';
import { Pixel, type Palette } from '../data/pixel';
import { PixelIcon } from '../components/ui/pixel-icons/PixelIcon';
import {
  HILO_ROUNDS,
  RANK_NAME,
  ROULETTE_PAYS,
  SLOT_ODDS,
  SLOT_SYMBOLS,
  WHEEL,
  callHiLo,
  hiLoPayout,
  roulettePayout,
  slotPayout,
  spinSlots,
  spinWheel,
  startHiLo,
  type Card,
  type HiLoCall,
  type HiLoState,
  type SlotSymbol,
  type WheelColor,
} from './casino';

/**
 * Lucky River Casino: roulette, slots and high card / low card, played with
 * tokens. Pretend tokens only, no cash value, nothing to buy or cash out. The
 * odds and payouts live in casino.ts; this draws them, small and calm.
 */

type Game = 'roulette' | 'slots' | 'cards';

interface CasinoData extends Record<string, unknown> {
  phase: 'lobby' | Game;
  /** The last bet, kept between games. */
  bet?: number;
  /** A spin or a hand is in play: its bet is already on the table. */
  busy?: boolean;
}

export function LuckyRiver({ winId }: { winId: string }) {
  const [d, update] = useWindowData<CasinoData>(winId);
  const tokens = useWorkspace((s) => s.progress.tokens);
  const phase = d.phase ?? 'lobby';
  const bet = d.bet ?? 10;
  const setBet = (n: number) => update({ bet: n });
  const setBusy = (busy: boolean) => update({ busy });
  const back = () => update({ phase: 'lobby', busy: false });
  const shared = { bet, setBet, tokens, setBusy, busy: !!d.busy };

  return (
    <div className="casino">
      <div className="casino-top">
        {phase === 'lobby' ? (
          <span className="casino-title">Lucky River Casino</span>
        ) : (
          <button type="button" className="btn btn-quiet btn-sm" onClick={back} disabled={!!d.busy} title={d.busy ? 'Finish this one first' : 'Back to the lobby'}>
            <ArrowLeft size={14} /> Lobby
          </button>
        )}
        <span className="ship-pill" title="Tokens">
          <PixelIcon name="token" size={16} />
          {tokens}
        </span>
      </div>
      {phase === 'lobby' && <Lobby onPick={(g) => update({ phase: g })} />}
      {phase === 'roulette' && <Roulette {...shared} />}
      {phase === 'slots' && <Slots {...shared} />}
      {phase === 'cards' && <HighLow {...shared} />}
    </div>
  );
}

interface GameProps {
  bet: number;
  setBet: (n: number) => void;
  tokens: number;
  busy: boolean;
  setBusy: (b: boolean) => void;
}

/* ── Lobby ─────────────────────────────────────── */

const GAMES: { id: Game; name: string; blurb: string; art: ReactNode }[] = [
  { id: 'roulette', name: 'Roulette', blurb: 'Red, black or green. A gold ball decides.', art: <MiniWheel /> },
  { id: 'slots', name: 'Slots', blurb: 'Three reels, eight friends. Pull and hope.', art: <SlotIcon id="clover" size={36} /> },
  { id: 'cards', name: 'High card, low card', blurb: 'Higher, lower, or the same? Three in a row.', art: <PlayingCard card={{ rank: 1, suit: 'hearts' }} small /> },
];

function Lobby({ onPick }: { onPick: (g: Game) => void }) {
  return (
    <div className="casino-body">
      <div className="casino-river" aria-hidden="true">
        <Pixel size={34} palette={LILY_PAL} rows={SYMBOL_ART.lily.rows} />
        <Pixel size={30} palette={DUCK_PAL} rows={SYMBOL_ART.duck.rows} />
        <Pixel size={26} palette={LILY_PAL} rows={SYMBOL_ART.lily.rows} />
      </div>
      <ul className="casino-games">
        {GAMES.map((g) => (
          <li key={g.id}>
            <button type="button" className="casino-game" onClick={() => onPick(g.id)}>
              <span className="casino-game-art" aria-hidden="true">
                {g.art}
              </span>
              <span>
                <span className="casino-game-name">{g.name}</span>
                <span className="casino-game-blurb">{g.blurb}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>
      <p className="casino-notice">Pretend tokens only: no real money, no cash value, nothing to buy and nothing to cash out.</p>
    </div>
  );
}

/* ── Bets ──────────────────────────────────────── */

const CHIPS = [5, 10, 25, 50];

function BetPicker({ bet, setBet, tokens, busy, pays }: GameProps & { pays: { label: string; times: number }[] }) {
  const clamp = (n: number) => Math.max(1, Math.min(Math.max(1, tokens), Math.floor(n) || 1));
  const [draft, setDraft] = useState(String(bet));
  useEffect(() => setDraft(String(bet)), [bet]);
  return (
    <div className={`casino-bet ${busy ? 'is-busy' : ''}`}>
      <div className="casino-bet-row">
        <span className="casino-label">Bet</span>
        <button type="button" className="casino-step" onClick={() => setBet(clamp(bet - 1))} disabled={busy || bet <= 1} aria-label="One less">
          −
        </button>
        <input
          className="field casino-bet-input"
          inputMode="numeric"
          value={draft}
          disabled={busy}
          aria-label="Bet in tokens"
          onChange={(e) => setDraft(e.target.value.replace(/[^\d]/g, ''))}
          onBlur={() => setBet(clamp(Number(draft)))}
          onKeyDown={(e) => e.key === 'Enter' && setBet(clamp(Number(draft)))}
        />
        <button type="button" className="casino-step" onClick={() => setBet(clamp(bet + 1))} disabled={busy || bet >= tokens} aria-label="One more">
          +
        </button>
      </div>
      <div className="casino-chips">
        {CHIPS.map((c) => (
          <button key={c} type="button" className={`casino-chip ${bet === c ? 'is-on' : ''}`} onClick={() => setBet(c)} disabled={busy || c > tokens}>
            {c}
          </button>
        ))}
        <button type="button" className={`casino-chip is-all ${bet === tokens && tokens > 0 ? 'is-on' : ''}`} onClick={() => setBet(Math.max(1, tokens))} disabled={busy || tokens < 1}>
          All in
        </button>
      </div>
      <p className="casino-pays">
        {pays.map((p, i) => (
          <span key={p.label}>
            {i > 0 && ' · '}
            {p.label} {Math.floor(bet * p.times)}
          </span>
        ))}
      </p>
    </div>
  );
}

/** Takes the bet off the table, or says why it can't. */
function usePlaceBet() {
  const placeBet = useWorkspace((s) => s.placeBet);
  const openWindow = useWorkspace((s) => s.openWindow);
  return { placeBet, earnMore: () => openWindow('challenge') };
}

function Broke({ onEarn }: { onEarn: () => void }) {
  return (
    <p className="casino-result">
      Out of tokens.{' '}
      <button type="button" className="link-btn" onClick={onEarn}>
        Earn some in practice
      </button>
    </p>
  );
}

/* ── Roulette ──────────────────────────────────── */

const WEDGE = 360 / WHEEL.length;
const COLOR: Record<WheelColor, string> = { red: '#de3a55', black: '#2e1026', green: '#4cc85a' };
const easeOut = (t: number) => 1 - (1 - t) ** 3;

/* The wheel is pixel art: drawn one pixel at a time on a 72×72 canvas and scaled
   up crisp. The spin maths works in a 200-unit square, so K maps it to pixels. */
const WHEEL_PX = 72;
const MID = WHEEL_PX / 2;
const K = MID / 100;
type RGB = readonly [number, number, number];
const rgb = (h: string): RGB => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const WP = {
  line: rgb('#2a1420'),
  rim: rgb('#ecc890'),
  rimShade: rgb('#c99a5c'),
  hub: rgb('#fbe3b4'),
  hubRing: rgb('#dcb072'),
  spoke: rgb('#5a3418'),
  knob: rgb('#f2c45a'),
  ball: rgb('#f6cf4a'),
  ballLine: rgb('#a8741a'),
  shine: rgb('#fff8d8'),
};
// Each pocket is two-toned: bright at the outside, deeper towards the hub.
const POCKET: Record<WheelColor, readonly [RGB, RGB]> = {
  red: [rgb('#de3a55'), rgb('#9a1f56')],
  black: [rgb('#2e1026'), rgb('#55193f')],
  green: [rgb('#4cc85a'), rgb('#1f8f62')],
};
const BALL_ROLL = 80;
const BALL_REST = 64;

function wheelPixel(dx: number, dy: number, turn: number): RGB | null {
  const d = Math.hypot(dx, dy);
  if (d > MID - 0.5) return null;
  if (d > MID - 1.5) return WP.line;
  if (d > MID - 3.5) return dx + dy > 6 && d > MID - 2.5 ? WP.rimShade : WP.rim;
  if (d > MID - 4.5) return WP.line;
  // In the wheel's own frame, so pockets and spokes turn with it.
  const t = (turn * Math.PI) / 180;
  const u = dx * Math.cos(t) + dy * Math.sin(t);
  const v = -dx * Math.sin(t) + dy * Math.cos(t);
  if (d > 19.5) {
    const deg = (Math.atan2(u, -v) * 180) / Math.PI;
    const i = (((Math.round(deg / WEDGE) % WHEEL.length) + WHEEL.length) % WHEEL.length);
    return POCKET[WHEEL[i]][d > 25.5 ? 0 : 1];
  }
  if (d > 18.5) return WP.line;
  if (d > 15.5) return WP.hubRing;
  if (d > 14.5) return WP.line;
  // A gold knob in the middle and one at the end of each spoke.
  const knob = (cx: number, cy: number, r: number) => {
    const k = Math.hypot(u - cx, v - cy);
    return k <= r ? (k > r - 0.9 ? WP.line : WP.knob) : null;
  };
  const end = 9;
  const hit = knob(0, 0, 3) ?? knob(end, end, 2.4) ?? knob(-end, end, 2.4) ?? knob(end, -end, 2.4) ?? knob(-end, -end, 2.4);
  if (hit) return hit;
  if (Math.abs(u - v) < 1.6 || Math.abs(u + v) < 1.6) return WP.spoke;
  return WP.hub;
}

function PixelWheel({ turn, ball, label }: { turn: number; ball: { a: number; r: number }; label: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const ctx = ref.current?.getContext('2d');
    if (!ctx) return;
    const img = ctx.createImageData(WHEEL_PX, WHEEL_PX);
    const a = (ball.a * Math.PI) / 180;
    const bx = ball.r * K * Math.sin(a);
    const by = -ball.r * K * Math.cos(a);
    for (let y = 0; y < WHEEL_PX; y++)
      for (let x = 0; x < WHEEL_PX; x++) {
        const dx = x + 0.5 - MID;
        const dy = y + 0.5 - MID;
        let c = wheelPixel(dx, dy, turn);
        const b = Math.hypot(dx - bx, dy - by);
        if (b <= 2.6) c = Math.hypot(dx - bx + 0.9, dy - by + 0.9) < 0.9 ? WP.shine : b > 1.7 ? WP.ballLine : WP.ball;
        if (!c) continue;
        const o = (y * WHEEL_PX + x) * 4;
        img.data[o] = c[0];
        img.data[o + 1] = c[1];
        img.data[o + 2] = c[2];
        img.data[o + 3] = 255;
      }
    ctx.putImageData(img, 0, 0);
  }, [turn, ball]);
  return <canvas ref={ref} className="casino-wheel" width={WHEEL_PX} height={WHEEL_PX} role="img" aria-label={label} />;
}

function Roulette(p: GameProps) {
  const { placeBet, earnMore } = usePlaceBet();
  const payOut = useWorkspace((s) => s.payOut);
  const [pick, setPick] = useState<WheelColor>('red');
  const [wheel, setWheel] = useState(0);
  const [ball, setBall] = useState({ a: 0, r: BALL_ROLL });
  const [result, setResult] = useState<{ landed: WheelColor; won: number } | null>(null);
  const raf = useRef(0);
  useEffect(() => () => cancelAnimationFrame(raf.current), []);

  const spin = () => {
    if (!placeBet(p.bet)) return;
    p.setBusy(true);
    setResult(null);
    const pocket = spinWheel();
    const quick = reducedMotion();
    const ms = quick ? 500 : 2600;
    const w0 = wheel % 360;
    const w1 = w0 + (quick ? 40 : 2 * 360 + 90);
    // Where the pocket ends up on screen, and the ball rolling the other way to meet it.
    const b1 = pocket * WEDGE + w1;
    const b0 = b1 + (quick ? 120 : 3 * 360 + 140);
    const t0 = performance.now();
    const step = (now: number) => {
      const t = Math.min(1, (now - t0) / ms);
      const e = easeOut(t);
      setWheel(w0 + (w1 - w0) * e);
      setBall({ a: b0 + (b1 - b0) * e, r: t < 0.7 ? BALL_ROLL : BALL_ROLL - (BALL_ROLL - BALL_REST) * ((t - 0.7) / 0.3) });
      if (t < 1) raf.current = requestAnimationFrame(step);
      else {
        const landed = WHEEL[pocket];
        const won = roulettePayout(p.bet, pick, landed);
        if (won) payOut(won);
        setResult({ landed, won });
        p.setBusy(false);
      }
    };
    raf.current = requestAnimationFrame(step);
  };

  return (
    <div className="casino-body">
      <PixelWheel turn={wheel} ball={ball} label={result ? `The ball landed on ${result.landed}` : 'A roulette wheel of red, black and one green pocket'} />
      <div className="casino-picks" role="radiogroup" aria-label="Your colour">
        {(['red', 'black', 'green'] as WheelColor[]).map((c) => (
          <button key={c} type="button" role="radio" aria-checked={pick === c} className={`casino-pick is-${c} ${pick === c ? 'is-on' : ''}`} onClick={() => setPick(c)} disabled={p.busy}>
            {c[0].toUpperCase() + c.slice(1)}
          </button>
        ))}
      </div>
      <BetPicker {...p} pays={[{ label: 'Red or black pays', times: ROULETTE_PAYS.red }, { label: 'Green pays', times: ROULETTE_PAYS.green }]} />
      <div className="casino-go">
        <button type="button" className="btn-game is-sun" onClick={spin} disabled={p.busy || p.tokens < 1 || p.bet > p.tokens}>
          Spin
        </button>
      </div>
      {result && (
        <p className={`casino-result ${result.won ? 'is-win' : ''}`}>
          {result.landed[0].toUpperCase() + result.landed.slice(1)}! {result.won ? `You get ${result.won} tokens.` : 'Not this time.'}
        </p>
      )}
      {!p.busy && p.tokens < 1 && <Broke onEarn={earnMore} />}
    </div>
  );
}

function MiniWheel() {
  return (
    <svg width={36} height={36} viewBox="0 0 40 40" aria-hidden="true">
      {Array.from({ length: 10 }, (_, i) => {
        const a1 = ((i * 36 - 90) * Math.PI) / 180;
        const a2 = (((i + 1) * 36 - 90) * Math.PI) / 180;
        return <path key={i} d={`M20 20 L${20 + 18 * Math.cos(a1)} ${20 + 18 * Math.sin(a1)} A18 18 0 0 1 ${20 + 18 * Math.cos(a2)} ${20 + 18 * Math.sin(a2)} Z`} fill={i === 0 ? COLOR.green : i % 2 ? COLOR.red : COLOR.black} />;
      })}
      <circle cx={20} cy={20} r={8} fill="#fbe3b4" stroke="#2a1420" strokeWidth={1} />
      <circle cx={20} cy={6} r={2.6} fill="#f6cf4a" stroke="#c9961a" strokeWidth={0.8} />
    </svg>
  );
}

/* ── Slots ─────────────────────────────────────── */

const LILY_PAL: Palette = { g: '#5cb84a', G: '#2f7f25', p: '#f4a3b5', P: '#e0708a' };
const DUCK_PAL: Palette = { y: '#f6cf4a', Y: '#c9961a', o: '#f39a3c', k: '#2a2932' };
const SYMBOL_ART: Record<SlotSymbol, { palette: Palette; rows: string[] }> = {
  fish: {
    palette: { o: '#f39a3c', O: '#bf6015', k: '#2a2932', w: '#fff3e0' },
    rows: ['........', '..ooo..O', '.oooooOO', 'okwooooO', 'oooooooO', '.oooooOO', '..ooo..O', '........'],
  },
  shell: {
    palette: { P: '#f4a3b5', p: '#fbd3dc', d: '#d9788f' },
    rows: ['........', '...PP...', '..PpPp..', '.PpPpPp.', 'PpPpPpPp', 'dddddddd', '..dddd..', '........'],
  },
  star: {
    palette: { y: '#f6cf4a', Y: '#c9961a' },
    rows: ['...yy...', '...yy...', 'yyyyyyyy', '.yyyyyy.', '..yyyy..', '.yyYYyy.', 'yy....yy', '........'],
  },
  token: {
    palette: { y: '#f6cf4a', Y: '#c9961a', u: '#fff2b0' },
    rows: ['..YYYY..', '.YyyyyY.', 'YyuyyyyY', 'YyuYYyyY', 'YyyYYyyY', 'YyyyyyyY', '.YyyyyY.', '..YYYY..'],
  },
  bubble: {
    palette: { b: '#5b8fe0', l: '#a9c8f5', w: '#ffffff' },
    rows: ['..bbbb..', '.bllllb.', 'blwwlllb', 'blwllllb', 'bllllllb', 'bllllllb', '.bllllb.', '..bbbb..'],
  },
  lily: { palette: LILY_PAL, rows: ['........', '...pp...', '..pPPp..', '...pp...', '.gggggg.', 'gggg.ggg', 'gGGGGGGg', '.gggggg.'] },
  duck: { palette: DUCK_PAL, rows: ['..yyy...', '.yykyoo.', '.yyyy...', '..yyy...', 'yyyyyyy.', 'yyyyyyyy', '.YYYYYY.', '........'] },
  clover: {
    palette: { g: '#5cb84a', G: '#2f7f25' },
    rows: ['.gg..gg.', 'gggggggg', 'gggGgggg', '.gggggg.', 'gggggggg', 'gggGgggg', '.gg..gg.', '....G...'],
  },
};
const SYMBOL_NAME: Record<SlotSymbol, string> = { fish: 'fish', shell: 'shell', star: 'star', token: 'token', bubble: 'bubble', lily: 'lily pad', duck: 'duck', clover: 'clover' };

function SlotIcon({ id, size = 44 }: { id: SlotSymbol; size?: number }) {
  const a = SYMBOL_ART[id];
  return <Pixel size={size} palette={a.palette} rows={a.rows} title={SYMBOL_NAME[id]} />;
}

function Slots(p: GameProps) {
  const { placeBet, earnMore } = usePlaceBet();
  const payOut = useWorkspace((s) => s.payOut);
  const [reels, setReels] = useState<SlotSymbol[]>(['clover', 'star', 'duck']);
  const [spinning, setSpinning] = useState([false, false, false]);
  const [result, setResult] = useState<{ outcome: keyof typeof SLOT_ODDS; won: number } | null>(null);
  const timers = useRef<number[]>([]);
  useEffect(() => () => timers.current.forEach((t) => window.clearTimeout(t)), []);

  const pull = () => {
    if (!placeBet(p.bet)) return;
    p.setBusy(true);
    setResult(null);
    const spun = spinSlots();
    const quick = reducedMotion();
    const stops = quick ? [250, 250, 250] : [650, 950, 1250];
    setSpinning([true, true, true]);
    const started = Date.now();
    // Each reel flicks through symbols until its stop, then shows the real one.
    const tick = () => {
      const t = Date.now() - started;
      setReels((r) => r.map((_, i) => (t >= stops[i] ? spun.reels[i] : SLOT_SYMBOLS[Math.floor(Math.random() * SLOT_SYMBOLS.length)])));
      setSpinning(stops.map((s) => t < s));
      if (t < stops[2]) timers.current.push(window.setTimeout(tick, quick ? 125 : 80));
      else {
        const won = slotPayout(p.bet, spun.outcome);
        if (won) payOut(won);
        setResult({ outcome: spun.outcome, won });
        p.setBusy(false);
      }
    };
    tick();
  };

  return (
    <div className="casino-body">
      <div className="casino-slots" aria-live="polite" aria-label={result ? `The reels show ${reels.map((r) => SYMBOL_NAME[r]).join(', ')}` : undefined}>
        {reels.map((s, i) => (
          <div key={i} className={`casino-reel ${spinning[i] ? 'is-spinning' : ''} ${result?.outcome === 'jackpot' ? 'is-jackpot' : ''}`}>
            <SlotIcon id={s} />
          </div>
        ))}
      </div>
      <BetPicker {...p} pays={[{ label: 'A pair pays', times: SLOT_ODDS.half.pays }, { label: 'Three of a kind pays', times: SLOT_ODDS.jackpot.pays }]} />
      <div className="casino-go">
        <button type="button" className="btn-game is-coral" onClick={pull} disabled={p.busy || p.tokens < 1 || p.bet > p.tokens}>
          Pull
        </button>
      </div>
      {result && (
        <p className={`casino-result ${result.won ? 'is-win' : ''}`}>
          {result.outcome === 'jackpot' ? `Jackpot! You get ${result.won} tokens.` : result.outcome === 'half' ? `A pair: you get ${result.won} tokens.` : 'No match. The duck is sorry.'}
        </p>
      )}
      {!p.busy && p.tokens < 1 && <Broke onEarn={earnMore} />}
    </div>
  );
}

/* ── High card, low card ───────────────────────── */

const SUIT_MARK: Record<Card['suit'], string> = { hearts: '♥', diamonds: '♦', clubs: '♣', spades: '♠' };

function PlayingCard({ card, down, small, flip }: { card: Card; down?: boolean; small?: boolean; flip?: boolean }) {
  const red = card.suit === 'hearts' || card.suit === 'diamonds';
  if (down)
    return (
      <div className={`casino-card is-down ${small ? 'is-small' : ''}`} aria-label="Face down">
        <span aria-hidden="true">✿</span>
      </div>
    );
  return (
    <div className={`casino-card ${red ? 'is-red' : ''} ${small ? 'is-small' : ''} ${flip ? 'is-flip' : ''}`} aria-label={`${RANK_NAME[card.rank]} of ${card.suit}`}>
      <span className="casino-card-rank">{RANK_NAME[card.rank]}</span>
      <span className="casino-card-suit" aria-hidden="true">
        {SUIT_MARK[card.suit]}
      </span>
    </div>
  );
}

const CALL_WORD: Record<HiLoCall, string> = { higher: 'Higher', same: 'Same', lower: 'Lower' };

function HighLow(p: GameProps) {
  const { placeBet, earnMore } = usePlaceBet();
  const payOut = useWorkspace((s) => s.payOut);
  const [game, setGame] = useState<HiLoState | null>(null);
  /** The round just played, both cards up, until "Next card". */
  const [shown, setShown] = useState<{ player: Card; dealer: Card; result: 'right' | 'push' | 'wrong'; call: HiLoCall } | null>(null);

  const deal = () => {
    if (!placeBet(p.bet)) return;
    p.setBusy(true);
    setShown(null);
    setGame(startHiLo(p.bet));
  };
  const call = (c: HiLoCall) => {
    if (!game) return;
    const r = callHiLo(game, c);
    setShown({ ...r.shown, result: r.result, call: c });
    setGame(r.next);
    if (r.next.status === 'won') payOut(r.next.payout);
    if (r.next.status !== 'playing') p.setBusy(false);
  };

  const playing = game?.status === 'playing';
  const over = game && game.status !== 'playing';
  const revealing = !!shown && playing;
  const player = shown ? shown.player : game?.player;
  const dealer = shown ? shown.dealer : game?.dealer;
  const finish = game ? hiLoPayout(game.bet, game.sames) : 0;
  const msg = !shown
    ? null
    : shown.result === 'push'
      ? 'A tie you didn’t call: that one’s a push. New cards, same round.'
      : shown.result === 'wrong'
        ? `It was ${shown.player.rank > shown.dealer.rank ? 'higher' : shown.player.rank < shown.dealer.rank ? 'lower' : 'the same'}. Game over.`
        : game?.status === 'won'
          ? `Three in a row! You get ${game.payout} tokens.`
          : shown.call === 'same'
            ? 'The same! That adds 2× your bet when you finish.'
            : 'Right!';

  return (
    <div className="casino-body">
      <div className="casino-table">
        <div className="casino-hand">
          <span className="casino-label">Dealer</span>
          {dealer ? <PlayingCard card={dealer} down={!shown} flip={!!shown} /> : <div className="casino-card is-empty" />}
        </div>
        <div className="casino-hand">
          <span className="casino-label">You</span>
          {player ? <PlayingCard card={player} /> : <div className="casino-card is-empty" />}
        </div>
      </div>
      <div className="casino-pips" aria-label={game ? `${game.wins} of ${HILO_ROUNDS} right` : undefined}>
        {Array.from({ length: HILO_ROUNDS }, (_, i) => (
          <span key={i} className={`cast-pip ${game && i < game.wins ? 'is-won' : ''}`} />
        ))}
      </div>
      {msg && <p className={`casino-result ${game?.status === 'won' || shown?.result === 'right' ? 'is-win' : ''}`}>{msg}</p>}

      {playing && !revealing && (
        <>
          <p className="casino-hint">Is your card higher, lower, or the same as the dealer’s? Finish now for {finish}.</p>
          <div className="casino-calls">
            {(['higher', 'same', 'lower'] as HiLoCall[]).map((c) => (
              <button key={c} type="button" className={`btn-game ${c === 'same' ? 'is-sun' : ''}`} onClick={() => call(c)}>
                {CALL_WORD[c]}
              </button>
            ))}
          </div>
        </>
      )}
      {revealing && (
        <div className="casino-go">
          <button type="button" className="btn-game" onClick={() => setShown(null)}>
            Next card
          </button>
        </div>
      )}
      {!playing && (
        <>
          <BetPicker {...p} busy={false} pays={[{ label: 'Three right pays', times: 2 }, { label: 'Each right Same adds', times: 2 }]} />
          <div className="casino-go">
            <button type="button" className="btn-game is-coral" onClick={deal} disabled={p.tokens < 1 || p.bet > p.tokens}>
              {over ? 'Deal again' : 'Deal'}
            </button>
          </div>
          {p.tokens < 1 && <Broke onEarn={earnMore} />}
        </>
      )}
    </div>
  );
}
