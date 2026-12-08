import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { ArrowLeft } from 'lucide-react';
import { useWindowData, useWorkspace } from '../state/store';
import { reducedMotion } from '../state/motion';
import { Pixel } from '../data/pixel';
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
import { DUCK_PAL, LILY_PAL, SYMBOL_ART, SYMBOL_NAME, SlotIcon } from './slotArt';
import { Grid, HEX } from './casinoPixels';
import {
  BANNER_Y,
  BET_CHIP,
  CARD_BACK,
  CARD_H,
  CARD_W,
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
} from './cardTable';
import {
  CELL,
  LEVER_HIT,
  PAYLINE,
  REEL_X,
  SM_H,
  SM_W,
  SYMBOL_PX,
  WIN_H,
  WIN_W,
  WIN_Y,
  drawMachine,
  leverAt,
  paintCabinet,
  reelPlan,
  reelPos,
  shortNumber,
  spawnCoins,
  stepCoins,
  stripY,
  type Coin,
  type Lights,
  type MachineFrame,
  type ReelPlan,
} from './slotMachine';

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
  { id: 'cards', name: 'High card, low card', blurb: 'Is the dealer’s card higher, lower, or the same? Three in a row.', art: <PixelCard card={{ rank: 1, suit: 'hearts' }} size={30} /> },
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
const easeOut = (t: number) => 1 - (1 - t) ** 3;

/* The wheel is pixel art: drawn one pixel at a time on a 72×72 canvas and scaled
   up crisp. The spin maths works in a 200-unit square, so K maps it to pixels. */
const WHEEL_PX = 72;
const MID = WHEEL_PX / 2;
const K = MID / 100;
type RGB = readonly [number, number, number];
const rgb = (h: string): RGB => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const WP = {
  line: rgb('#0e0b0c'),
  rim: rgb('#e8c271'),
  rimShade: rgb('#b8862f'),
  // The middle is dark oak with gold spokes.
  hub: rgb('#4a2c18'),
  hubRing: rgb('#2e1a0e'),
  spoke: rgb('#c9963a'),
  knob: rgb('#f2c45a'),
  ball: rgb('#f6cf4a'),
  ballLine: rgb('#a8741a'),
  shine: rgb('#fff8d8'),
};
// Each pocket is two-toned: bright at the outside, deeper towards the hub.
const POCKET: Record<WheelColor, readonly [RGB, RGB]> = {
  red: [rgb('#d42a2a'), rgb('#8e1414')],
  black: [rgb('#262024'), rgb('#151114')],
  green: [rgb('#3fae55'), rgb('#1f7a3e')],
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
        <button type="button" className="btn-game is-casino-gold" onClick={spin} disabled={p.busy || p.tokens < 1 || p.bet > p.tokens}>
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

/** The lobby's roulette icon: the big wheel in miniature, 18×18 pixel art. */
const MINI_WHEEL = (() => {
  const n = 18;
  const c = n / 2;
  const g = new Grid(n, n);
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const dx = x + 0.5 - c;
      const dy = y + 0.5 - c;
      const d = Math.hypot(dx, dy);
      if (d > c) continue;
      if (d > c - 0.9) g.set(x, y, '@');
      else if (d > 6.6) g.set(x, y, dx + dy > 3 ? 'G' : 'g');
      else if (d > 3.4) {
        // Twelve pockets, green at the top, two-toned like the big wheel.
        const i = ((Math.round(Math.atan2(dx, -dy) / (Math.PI / 6)) % 12) + 12) % 12;
        const outer = d > 5.3;
        g.set(x, y, i === 0 ? (outer ? 'n' : 'N') : i % 2 ? (outer ? 'r' : 'R') : outer ? 'k' : 'K');
      } else if (d > 2.6) g.set(x, y, '@');
      else g.set(x, y, d < 1.1 ? 'c' : 'o');
    }
  // The gold ball, sitting in a pocket.
  g.set(12, 4, 'h');
  g.set(13, 4, 'b');
  g.set(12, 5, 'b');
  g.set(13, 5, 'B');
  return g.rows();
})();
const MINI_WHEEL_PAL = {
  '@': HEX.line,
  g: HEX.rim,
  G: HEX.rimShade,
  r: HEX.red,
  R: HEX.redDeep,
  k: HEX.black2,
  K: HEX.black,
  n: '#3fae55',
  N: '#1f7a3e',
  o: HEX.oak,
  c: HEX.gold,
  b: HEX.gold,
  B: HEX.rimShade,
  h: HEX.shine,
};

function MiniWheel() {
  return <Pixel size={36} palette={MINI_WHEEL_PAL} rows={MINI_WHEEL} />;
}

/* ── Slots ─────────────────────────────────────── */

/**
 * A whole slot machine: the cabinet, bulbs, lever, screen and coin tray are
 * pixel art on a canvas (slotMachine.ts); the reels are strips of symbols laid
 * over its three windows, moved every frame so they glide.
 */

interface Strip {
  /** Top to bottom. At rest it's three cells, the middle one on the win line. */
  cells: SlotSymbol[];
  /** How many symbols this strip travels in its spin (0 at rest). */
  n: number;
}

type Screen = { kind: 'bet' } | { kind: 'luck' } | { kind: 'miss'; at: number } | { kind: 'win'; at: number; won: number; jackpot: boolean };

interface Live {
  lights: Lights;
  lightsUntil: number;
  screen: Screen;
  pullAt: number;
  hover: boolean;
  hoverAmt: number;
  coins: Coin[];
  still: boolean;
  spin: { t0: number; plans: ReelPlan[]; until: number; tease: boolean; onDone: () => void } | null;
}

const randomSymbol = () => SLOT_SYMBOLS[Math.floor(Math.random() * SLOT_SYMBOLS.length)];
const restStrip = (cells: SlotSymbol[]): Strip => ({ cells, n: 0 });
/** Which reels lit up: all three for a jackpot, the matching two for a pair. */
function winningReels(reels: SlotSymbol[], outcome: keyof typeof SLOT_ODDS): boolean[] {
  if (outcome === 'jackpot') return [true, true, true];
  if (outcome === 'miss') return [false, false, false];
  const pair = reels[0] === reels[1] || reels[0] === reels[2] ? reels[0] : reels[1];
  return reels.map((r) => r === pair);
}

function screenText(s: Screen, now: number, bet: number, still: boolean): MachineFrame['screen'] {
  const betLine = { text: `BET ${shortNumber(bet)}`, color: 'gold' as const };
  if (s.kind === 'luck') return { text: 'GOOD LUCK', color: 'gold' };
  if (s.kind === 'miss') return now - s.at < 2600 ? { text: 'NO MATCH', color: 'pink' } : betLine;
  if (s.kind === 'win') {
    const since = now - s.at;
    if (since > 5500) return betLine;
    const shown = still ? s.won : Math.floor(s.won * easeOut(Math.min(1, since / 800)));
    if (s.jackpot) return Math.floor(since / 650) % 2 === 0 ? { text: 'JACKPOT!', color: 'gold' } : { text: `+${shortNumber(shown)}`, color: 'green' };
    return { text: `PAIR +${shortNumber(shown)}`, color: 'green' };
  }
  return betLine;
}

/** The biggest machine or table (w0×h0 canvas pixels, plus `reserve` screen pixels of controls) that fits, in quarter steps. */
function useFitScale(ref: RefObject<HTMLDivElement>, w0: number, h0: number, reserve: number) {
  const [scale, setScale] = useState(3);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const fit = () => {
      const cs = getComputedStyle(el);
      const w = el.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
      const h = el.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
      // Room under the machine for the bet, the button and a line of result.
      const s = Math.min(w / w0, (h - reserve) / h0, 4);
      setScale(Math.max(2, Math.floor(s * 4) / 4));
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref, w0, h0, reserve]);
  return scale;
}

/** The reel windows' curve: darker bands at the top and bottom, a glint down the left. */
function reelShade(s: number) {
  const ink = (a: number) => `rgba(10, 8, 9, ${a})`;
  const bands = [
    [0, 1, 0.6],
    [1, 3, 0.32],
    [3, 5, 0.12],
  ];
  const top = bands.map(([a, b, o]) => `${ink(o)} ${a * s}px, ${ink(o)} ${b * s}px`).join(', ');
  const bottom = [...bands]
    .reverse()
    .map(([a, b, o]) => `${ink(o)} calc(100% - ${b * s}px), ${ink(o)} calc(100% - ${a * s}px)`)
    .join(', ');
  return [
    `linear-gradient(to right, transparent ${2 * s}px, rgba(255, 255, 255, 0.35) ${2 * s}px, rgba(255, 255, 255, 0.35) ${3 * s}px, transparent ${3 * s}px)`,
    `linear-gradient(to bottom, ${top}, transparent ${5 * s}px, transparent calc(100% - ${5 * s}px), ${bottom})`,
  ].join(', ');
}

const SLOT_EMBLEMS = [SYMBOL_ART.fish, SYMBOL_ART.duck];
/** The cabinet (x 0–81) is centred, not the cabinet and lever together: this nudges it right by that many canvas pixels. */
const BODY_OFFSET = SM_W / 2 - 41;

function Slots(p: GameProps) {
  const { placeBet, earnMore } = usePlaceBet();
  const payOut = useWorkspace((s) => s.payOut);
  const bodyRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stripEls = useRef<(HTMLDivElement | null)[]>([]);
  const scale = useFitScale(bodyRef, SM_W + 2 * BODY_OFFSET, SM_H, 176);
  const scaleRef = useRef(scale);
  scaleRef.current = scale;
  const betRef = useRef(p.bet);
  betRef.current = p.bet;
  const [strips, setStrips] = useState<Strip[]>(() => [restStrip(['duck', 'clover', 'fish']), restStrip(['shell', 'star', 'bubble']), restStrip(['lily', 'token', 'duck'])]);
  const [result, setResult] = useState<{ outcome: keyof typeof SLOT_ODDS; won: number; reels: SlotSymbol[] } | null>(null);
  const [hits, setHits] = useState([false, false, false]);
  const [jolt, setJolt] = useState(false);
  const live = useRef<Live>({ lights: 'idle', lightsUntil: 0, screen: { kind: 'bet' }, pullAt: -1, hover: false, hoverAmt: 0, coins: [], still: false, spin: null });

  // One loop draws the machine and moves the reels while a spin is on.
  useEffect(() => {
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx) return;
    const cabinet = paintCabinet(SLOT_EMBLEMS);
    const img = ctx.createImageData(SM_W, SM_H);
    let raf = 0;
    let last = performance.now();
    const frame = (now: number) => {
      const L = live.current;
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      L.still = reducedMotion();
      const sp = L.spin;
      let lights = L.lights;
      if (sp) {
        const t = (now - sp.t0) / 1000 - REEL_LEAD;
        sp.plans.forEach((plan, i) => {
          const el = stripEls.current[i];
          if (el) el.style.transform = `translate3d(0, ${stripY(plan.n, reelPos(t, plan)) * scaleRef.current}px, 0)`;
        });
        // Two alike and the last reel still going: the bulbs get excited.
        if (sp.tease && sp.plans[1] && t > sp.plans[1].end) lights = 'tease';
        if (t >= sp.until) {
          L.spin = null;
          sp.onDone();
          lights = L.lights;
        }
      } else if (now > L.lightsUntil && L.lights !== 'idle') L.lights = lights = 'idle';
      stepCoins(L.coins, dt);
      L.hoverAmt += ((L.hover && !sp && !L.still ? 0.07 : 0) - L.hoverAmt) * Math.min(1, dt * 12);
      const pulled = L.pullAt < 0 || L.still ? 0 : leverAt((now - L.pullAt) / 1000);
      drawMachine(img.data, cabinet, {
        t: now,
        lights,
        still: L.still,
        lever: Math.max(pulled, L.hoverAmt),
        coins: L.coins,
        screen: screenText(L.screen, now, betRef.current, L.still),
      });
      ctx.putImageData(img, 0, 0);
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, []);

  const canPull = !p.busy && p.tokens >= 1 && p.bet <= p.tokens;
  const pull = () => {
    if (!canPull || !placeBet(p.bet)) return;
    p.setBusy(true);
    setResult(null);
    setHits([false, false, false]);
    setJolt(false);
    const L = live.current;
    const quick = reducedMotion();
    const bet = p.bet;
    const spun = spinSlots();
    const t0 = performance.now();
    L.coins = [];
    L.pullAt = t0;
    L.lights = 'spin';
    L.screen = { kind: 'luck' };
    // Two alike on the first reels: the third one keeps you waiting.
    const tease = spun.reels[0] === spun.reels[1];
    const plans = quick ? [] : [1.3, 1.8, tease ? 3.1 : 2.3].map((s) => reelPlan(s));
    const landed = strips.map((_, i) => [randomSymbol(), spun.reels[i], randomSymbol()]);
    if (quick) setStrips(landed.map(restStrip));
    else
      setStrips(
        strips.map((old, i) => {
          // The new strip ends with what's showing now and starts with where it lands.
          const showing = old.cells.slice(old.n, old.n + 3);
          const n = plans[i].n;
          const middle = Array.from({ length: n - 3 }, randomSymbol);
          return { cells: [...landed[i], ...middle, ...showing], n };
        }),
      );
    L.spin = {
      t0,
      plans,
      until: quick ? 0.3 : Math.max(...plans.map((pl) => pl.end)) + 0.1,
      tease,
      onDone: () => {
        setStrips(landed.map(restStrip));
        const won = slotPayout(bet, spun.outcome);
        if (won) payOut(won);
        const jackpot = spun.outcome === 'jackpot';
        const now = performance.now();
        setResult({ outcome: spun.outcome, won, reels: spun.reels });
        setHits(winningReels(spun.reels, spun.outcome));
        L.screen = won ? { kind: 'win', at: now, won, jackpot } : { kind: 'miss', at: now };
        L.lights = jackpot ? 'jackpot' : won ? 'win' : 'idle';
        L.lightsUntil = now + (jackpot ? 5500 : 3200);
        if (won) L.coins = spawnCoins(jackpot ? 16 : 7, L.still);
        if (jackpot && !L.still) setJolt(true);
        p.setBusy(false);
      },
    };
  };

  const s = scale;
  const box = (x: number, y: number, w: number, h: number) => ({ left: x * s, top: y * s, width: w * s, height: h * s });
  const shade = reelShade(s);
  const showing = result ? result.reels : strips.map((st) => st.cells[st.n + 1]);

  return (
    <div className="casino-body" ref={bodyRef}>
      <div className={`slot-machine ${jolt ? 'is-jolt' : ''}`} style={{ width: SM_W * s, height: SM_H * s, marginLeft: 2 * BODY_OFFSET * s }} onAnimationEnd={() => setJolt(false)}>
        <canvas ref={canvasRef} className="slot-canvas" width={SM_W} height={SM_H} aria-hidden="true" />
        {REEL_X.map((x, i) => (
          <div key={i} className="slot-window" style={box(x, WIN_Y, WIN_W, WIN_H)} aria-hidden="true">
            <div
              className="slot-strip"
              ref={(el) => {
                stripEls.current[i] = el;
              }}
              style={{ transform: `translate3d(0, ${stripY(strips[i].n, 0) * s}px, 0)` }}
            >
              {strips[i].cells.map((sym, j) => (
                <div key={j} className="slot-cell" style={{ height: CELL * s }}>
                  <SlotIcon id={sym} size={SYMBOL_PX * s} decorative />
                </div>
              ))}
            </div>
            <div className="slot-shade" style={{ background: shade }} />
            {hits[i] && <div className="slot-hit" style={{ boxShadow: `inset 0 0 0 ${s}px #f6cf4a, inset 0 0 ${4 * s}px rgba(246, 207, 74, 0.55)` }} />}
          </div>
        ))}
        {!!result?.won && <div className="slot-payline" style={box(PAYLINE.x, PAYLINE.y, PAYLINE.w, PAYLINE.h)} />}
        <button
          type="button"
          className="slot-lever"
          style={box(LEVER_HIT.x, LEVER_HIT.y, LEVER_HIT.w, LEVER_HIT.h)}
          onClick={pull}
          onPointerEnter={() => (live.current.hover = true)}
          onPointerLeave={() => (live.current.hover = false)}
          disabled={!canPull}
          aria-label="Pull the lever"
          title={canPull ? 'Pull the lever' : undefined}
        />
        <span className="sr-only" aria-live="polite">
          {p.busy ? 'The reels are spinning.' : `The reels show ${showing.map((r) => SYMBOL_NAME[r]).join(', ')}.`}
        </span>
      </div>
      <BetPicker {...p} pays={[{ label: 'A pair pays', times: SLOT_ODDS.half.pays }, { label: 'Three of a kind pays', times: SLOT_ODDS.jackpot.pays }]} />
      <div className="casino-go">
        <button type="button" className="btn-game is-casino-red" onClick={pull} disabled={!canPull}>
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

/** Seconds from the pull to the reels starting: the lever is most of the way down. */
const REEL_LEAD = 0.12;

/* ── High card, low card ───────────────────────── */

/**
 * A card table (cardTable.ts): the dealer deals two cards from the shoe, yours
 * turns up, you call the dealer's, it turns over. A right call lights a lamp;
 * three in a row pays. Cards and chips are sprites that glide between places
 * on the table with CSS transitions, so each deal or call is a short timeline.
 */

interface TableCard {
  id: number;
  card: Card;
  at: Spot;
  up: boolean;
  /** Degrees, once it lands on the discard pile. */
  tilt: number;
}
interface ChipStack {
  id: number;
  kind: 'bet' | 'win';
  tokens: number;
  at: ChipAt;
}
type TablePhase = 'idle' | 'dealing' | 'call' | 'reveal' | 'over';
type Step = [number, () => void];

const CALL_WORD: Record<HiLoCall, string> = { higher: 'Higher', same: 'Same', lower: 'Lower' };
const TRUTH_WORD: Record<HiLoCall, string> = { higher: 'higher', same: 'the same', lower: 'lower' };
const CALL_CLASS: Record<HiLoCall, string> = { higher: 'is-casino-red', same: 'is-casino-gold', lower: 'is-casino-black' };
const cardName = (c: Card) => `${RANK_NAME[c.rank] === 'A' ? 'ace' : RANK_NAME[c.rank] === 'J' ? 'jack' : RANK_NAME[c.rank] === 'Q' ? 'queen' : RANK_NAME[c.rank] === 'K' ? 'king' : RANK_NAME[c.rank]} of ${c.suit}`;

/** A pixel playing card, face up or down (the lobby uses one too). */
function PixelCard({ card, up = true, size }: { card: Card; up?: boolean; size: number }) {
  const art = up ? cardFace(card) : CARD_BACK;
  return <Pixel rows={art.rows} palette={art.palette} size={size} />;
}

function HighLow(p: GameProps) {
  const { placeBet, earnMore } = usePlaceBet();
  const payOut = useWorkspace((s) => s.payOut);
  const bodyRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const s = useFitScale(bodyRef, CT_W, CT_H, 150);
  const [game, setGame] = useState<HiLoState | null>(null);
  const [phase, setPhase] = useState<TablePhase>('idle');
  const [cards, setCards] = useState<TableCard[]>([]);
  const [chips, setChips] = useState<ChipStack[]>([]);
  const [wins, setWins] = useState(0);
  const [banner, setBanner] = useState<{ id: number; text: string; tone: BannerTone } | null>(null);
  const [note, setNote] = useState<{ text: string; win: boolean } | null>(null);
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

  /** Runs the steps in order, each `ms` after the one before (much quicker when motion is reduced). */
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
  /** Cards in play go face down onto the discard pile; it keeps its top four. */
  const sweep = () =>
    setCards((cs) => {
      const swept = cs.map((c) => (c.at === 'dealer' || c.at === 'player' ? { ...c, at: 'discard' as const, up: false, tilt: Math.round((Math.random() - 0.5) * 16) } : c));
      const discards = swept.filter((c) => c.at === 'discard');
      const drop = new Set(discards.slice(0, Math.max(0, discards.length - 4)).map((c) => c.id));
      return swept.filter((c) => !drop.has(c.id));
    });
  /** The dealer's card, then yours, out of the shoe; yours turns up. */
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

  const deal = () => {
    if (p.busy || p.tokens < 1 || p.bet > p.tokens || !placeBet(p.bet)) return;
    p.setBusy(true);
    const g = startHiLo(p.bet);
    setGame(g);
    setPhase('dealing');
    setWins(0);
    setBanner(null);
    setNote(null);
    const bet: ChipStack = { id: ++ids.current, kind: 'bet', tokens: p.bet, at: 'hand' };
    timeline([
      [
        0,
        () => {
          sweep();
          // Last game's chips come back to you; the new bet goes down.
          setChips((cs) => [...cs.map((c) => ({ ...c, at: c.at === 'house' ? c.at : ('hand' as const) })), bet]);
        },
      ],
      [40, () => moveChips(bet.id, 'spot')],
      [300, () => setChips((cs) => cs.filter((c) => c.id === bet.id))],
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
            payOut(r.next.payout);
            setChips((cs) => [...cs, winChips!]);
          }
          const bet = chips.find((x) => x.kind === 'bet' && x.at === 'spot');
          if (lost && bet) moveChips(bet.id, 'house');
          if (won || lost) {
            setPhase('over');
            p.setBusy(false);
          }
        },
      ],
    ];
    if (winChips) steps.push([40, () => moveChips(winChips.id, 'spot')]);
    if (r.next.status === 'playing')
      steps.push(
        [1300, () => {
          sweep();
          setBanner(null);
        }],
        ...dealPair(r.next.player, r.next.dealer, 380),
      );
    timeline(steps);
  };

  const inPlay = phase === 'dealing' || phase === 'call' || phase === 'reveal';
  const finish = game ? hiLoPayout(game.bet, game.sames) : 0;
  const box = (x: number, y: number) => `translate(${x * s}px, ${y * s}px)`;
  const mine = cards.find((c) => c.at === 'player' && c.up);
  const theirs = cards.find((c) => c.at === 'dealer');
  const bannerRowsNow = banner ? bannerRows(banner.text) : null;

  return (
    <div className="casino-body" ref={bodyRef}>
      <div className="hl-table" style={{ width: CT_W * s, height: CT_H * s }}>
        <canvas ref={canvasRef} className="slot-canvas" width={CT_W} height={CT_H} aria-hidden="true" />
        {LAMPS.map((l, i) => (
          <div key={i} className={`hl-lamp ${i < wins ? 'is-on' : ''}`} style={{ transform: box(l.x - 4, l.y - 4) }} aria-hidden="true">
            <Pixel rows={lampRows(true)} palette={LAMP_PALETTE} size={LAMP_PX * s} />
          </div>
        ))}
        {chips.map((c) => (
          <div key={c.id} className={`hl-chips is-${c.at}`} style={{ transform: box(CHIP_X[c.kind], CHIP_Y[c.at]) }} aria-hidden="true">
            <Pixel rows={chipStack(chipCount(c.tokens))} palette={c.kind === 'bet' ? BET_CHIP : WIN_CHIP} size={CHIP_W * s} />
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

      {note && <p className={`casino-result ${note.win ? 'is-win' : ''}`}>{note.text}</p>}

      {inPlay ? (
        <>
          <p className="casino-hint">Is the dealer’s card higher, lower, or the same as yours? Three in a row pays {finish}.</p>
          <div className="casino-calls">
            {(['higher', 'same', 'lower'] as HiLoCall[]).map((c) => (
              <button key={c} type="button" className={`btn-game ${CALL_CLASS[c]}`} onClick={() => call(c)} disabled={phase !== 'call'}>
                {CALL_WORD[c]}
              </button>
            ))}
          </div>
        </>
      ) : (
        <>
          <BetPicker {...p} busy={false} pays={[{ label: 'Three right pays', times: 2 }, { label: 'Each right Same adds', times: 2 }]} />
          <div className="casino-go">
            <button type="button" className="btn-game is-casino-red" onClick={deal} disabled={p.tokens < 1 || p.bet > p.tokens}>
              {phase === 'over' ? 'Deal again' : 'Deal'}
            </button>
          </div>
          {p.tokens < 1 && <Broke onEarn={earnMore} />}
        </>
      )}
    </div>
  );
}
