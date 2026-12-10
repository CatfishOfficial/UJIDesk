import { memo, useEffect, useLayoutEffect, useRef, useState, type Dispatch, type ReactNode, type SetStateAction } from 'react';
import { Pixel, pixelRects } from '../../data/pixel';
import { PixelIcon } from '../../components/ui/pixel-icons/PixelIcon';
import { DUCK_COLORS, GRACE_TO, ROULETTE_PAYS, duckPayout, graceTopUp, slotPayout, type HiLoCall, type WheelColor } from '../casino';
import { reducedMotion } from '../../state/motion';
import { tinyNumber } from '../slotMachine';
import { DUCK_PALETTES, DUCK_ROWS, RIVER_H, RIVER_W } from '../duckRace';
import { useDuckRace, type DuckResult } from './ducks';
import { useFitScale, useRolling, type Wallet } from './wallet';
import { useRoulette, WHEEL_PX } from './roulette';
import { useSlots, SLOT_FOOT } from './slots';
import { useHiLo, TABLE_FOOT } from './hilo';
import { CHIPS, NOTICE, type ChipKind, type Game } from './chips';
import { FLOOR_BASE, FLOOR_BULBS_A, FLOOR_BULBS_B, FLOOR_H, FLOOR_OBJECTS, FLOOR_PAL, FLOOR_W } from './lobbyFloor';
import { BET_RING, CHIP_H, CHIP_SIDE, CHIP_STEP, CHIP_W, RING_H, RING_PAL, RING_SEAT, RING_W } from './pocketSprites';
import { AWAY_GAP, AWAY_MS, pointOn, useFx, type Fx } from './pocketFx';
import './stage.css';
import './pocket.css';
import './pocket-parts.css';

/**
 * Pocket Cabinet, the casino's look: red velvet, gold bulbs and an LED ticker
 * at mini-game size. The game sits in a picture up top; underneath is a
 * little felt where chips fly onto your pile and chunky keys start the game.
 * The lobby is the casino floor: click a game to sit down at it.
 */

type Tone = 'idle' | 'win' | 'lose' | 'live';
const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
const KIND: Record<number, ChipKind> = Object.fromEntries(CHIPS.map((k) => [k.value, k]));

interface GameUI {
  wallet: Wallet;
  pile: number[];
  setPile: Dispatch<SetStateAction<number[]>>;
  bet: number;
  onBusy: (b: boolean) => void;
  back: () => void;
  busy: boolean;
  /** The room is fading out on its way back to the lobby. */
  leaving: boolean;
  /** The fade's done: show the lobby. */
  left: () => void;
}

/** A game room: settles in when you sit down, fades out when you leave. */
const roomProps = (ui: GameUI, ref: React.RefObject<HTMLDivElement>) => ({
  ref,
  className: `pc-room is-arriving ${ui.leaving ? 'is-leaving' : ''}`,
  onAnimationEnd: (e: React.AnimationEvent) => e.target === e.currentTarget && ui.leaving && ui.left(),
});

export interface CabinetState {
  game: Game | null;
  /** Chips on your pile, bottom first. */
  pile: number[];
  /** A spin or a hand is in play: its bet is already on the table. */
  busy: boolean;
}

/**
 * The whole casino. `titlebar` sits above it (the showcase draws its own; in
 * the app the window's bar is styled to match). `saved` is where to start, and
 * `onChange` hears where you are, so the window can remember it.
 */
export function PocketCabinet({ wallet, titlebar, saved, onChange }: { wallet: Wallet; titlebar?: ReactNode; saved?: Partial<CabinetState>; onChange?: (s: CabinetState) => void }) {
  const [game, setGame] = useState<Game | null>(saved?.game ?? null);
  // The table you just left, so the lobby can come back out from it.
  const [from, setFrom] = useState<Game | null>(null);
  // Your pile of chips, bottom first. The bet is what's in it; it stays on the felt between games.
  const [pile, setPile] = useState<number[]>(() => (Array.isArray(saved?.pile) ? saved.pile.filter((v) => KIND[v]) : [10]));
  const [busy, setBusy] = useState(false);
  const [leaving, setLeaving] = useState(false);
  // Can't bet more than you have: chips come off the top until it fits.
  useEffect(() => {
    if (busy || sum(pile) <= wallet.tokens) return;
    const next = [...pile];
    while (next.length && sum(next) > wallet.tokens) next.pop();
    setPile(next);
  }, [wallet.tokens, pile, busy]);
  // Gambler's grace: down to 1–4 tokens once the play has settled, the house tops you up to 5.
  // A short wait first, so you see how the last play went before the sign comes up.
  const [graced, setGraced] = useState<{ had: number; now: number } | null>(null);
  const graceFn = useRef(wallet.grace);
  graceFn.current = wallet.grace;
  const owed = !busy && !leaving && !graced && !!wallet.grace && graceTopUp(wallet.tokens, false) > 0;
  useEffect(() => {
    if (!owed) return;
    const t = window.setTimeout(() => {
      const add = graceFn.current?.() ?? 0;
      if (!add) return;
      setGraced({ had: GRACE_TO - add, now: GRACE_TO });
      // Your one more play, ready on the felt: the smallest chip is a 5.
      setPile((p) => (sum(p) ? p : [GRACE_TO]));
    }, 1100);
    return () => window.clearTimeout(t);
  }, [owed]);
  const tell = useRef(onChange);
  tell.current = onChange;
  useEffect(() => tell.current?.({ game, pile, busy }), [game, pile, busy]);
  const ui: GameUI = {
    wallet,
    pile,
    setPile,
    bet: sum(pile),
    onBusy: setBusy,
    back: () => {
      if (leaving) return;
      if (reducedMotion()) return left();
      setLeaving(true);
    },
    busy,
    leaving,
    left: () => left(),
  };
  // If the fade's animationend never arrives (motion switched off in CSS, say), go anyway.
  useEffect(() => {
    if (!leaving) return;
    const t = window.setTimeout(left, 400);
    return () => window.clearTimeout(t);
  }, [leaving]); // eslint-disable-line react-hooks/exhaustive-deps
  function left() {
    setLeaving(false);
    setBusy(false);
    setFrom(game);
    setGame(null);
  }
  return (
    <div className="pc">
      {titlebar}
      {game === null && <FloorLobby wallet={wallet} onPick={setGame} from={from} />}
      {game === 'roulette' && <Roulette {...ui} />}
      {game === 'slots' && <Slots {...ui} />}
      {game === 'cards' && <Cards {...ui} />}
      {game === 'ducks' && <Ducks {...ui} />}
      {graced && <GraceSign had={graced.had} now={graced.now} onClose={() => setGraced(null)} />}
    </div>
  );
}

/** "Gambler's grace": the house tops you back up for one more play. */
function GraceSign({ had, now, onClose }: { had: number; now: number; onClose: () => void }) {
  const ok = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ok.current?.querySelector('button')?.focus();
    const esc = (e: KeyboardEvent) => (e.key === 'Escape' || e.key === 'Enter') && onClose();
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [onClose]);
  return (
    <div className="pc-ask-veil" onClick={onClose}>
      <div className="pc-ask is-grace" role="alertdialog" aria-modal="true" aria-labelledby="pc-grace-title" aria-describedby="pc-grace-text" onClick={(e) => e.stopPropagation()}>
        <span className="pc-grace-coin" aria-hidden="true">
          <PixelIcon name="token" size={32} />
        </span>
        <p className="pc-ask-title" id="pc-grace-title">
          Gambler’s grace
        </p>
        <p className="pc-ask-text" id="pc-grace-text">
          The house takes pity. Your {had} {had === 1 ? 'token is' : 'tokens are'} rounded up to <b>{now}</b>, for one more play.
        </p>
        <div className="pc-ask-keys" ref={ok}>
          <Key label="One more play" kind="gold" onClick={onClose} disabled={false} small />
        </div>
      </div>
    </div>
  );
}

/* ── Bits ──────────────────────────────────────── */

function Tokens({ tokens, bump = 0, gaining = false }: { tokens: number; bump?: number; gaining?: boolean }) {
  const shown = useRolling(tokens);
  return (
    <span className={`pc-score ${gaining ? 'is-gaining' : ''}`} title="Tokens">
      <span key={bump} className={`pc-score-coin ${bump ? 'is-pop' : ''}`}>
        <PixelIcon name="token" size={16} />
      </span>
      {shown.toLocaleString()}
    </span>
  );
}

function Ticker({ text, tone }: { text: string; tone: Tone }) {
  const box = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLSpanElement>(null);
  const [scroll, setScroll] = useState(false);
  useLayoutEffect(() => {
    if (box.current && inner.current) setScroll(inner.current.scrollWidth > box.current.clientWidth - 12);
  }, [text]);
  return (
    <div className={`pc-ticker is-${tone} ${scroll ? 'is-scroll' : ''}`} ref={box} role="status">
      <span ref={inner} key={text}>
        {text}
        {scroll && <span aria-hidden="true"> ✦ {text}</span>}
      </span>
    </div>
  );
}

function Bulbs({ live }: { live: boolean }) {
  return (
    <span className={`pc-bulbs ${live ? 'is-live' : ''}`} aria-hidden="true">
      {Array.from({ length: 34 }, (_, i) => (
        <i key={i} style={{ ['--k' as string]: i % 2 }} />
      ))}
    </span>
  );
}

/** A number that shrinks its type, whole pixels at a time, to fit the box it's in. */
function FitNumber({ text, max = 16, min = 7 }: { text: string; max?: number; min?: number }) {
  const outer = useRef<HTMLSpanElement>(null);
  const inner = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const box = outer.current;
    const el = inner.current;
    if (!box || !el) return;
    const fit = () => {
      el.style.fontSize = `${max}px`;
      const natural = el.offsetWidth;
      const room = box.clientWidth;
      el.style.fontSize = `${natural > room && natural > 0 ? Math.max(min, Math.floor((max * room) / natural)) : max}px`;
    };
    fit();
    // The pixel font may arrive after the first measure, and the box can change size.
    let live = true;
    document.fonts?.ready.then(() => live && fit());
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(fit);
    ro?.observe(box);
    return () => {
      live = false;
      ro?.disconnect();
    };
  }, [text, max, min]);
  return (
    <span className="pc-pile-num" ref={outer}>
      <span ref={inner}>{text}</span>
    </span>
  );
}

function SideChip({ value, size }: { value: number; size: number }) {
  return <Pixel rows={CHIP_SIDE} palette={KIND[value].palette} size={size} />;
}

/** A chunky key that sinks into its base when pressed, and stays down while `held`. */
function Key({ label, kind, onClick, disabled, held, small }: { label: string; kind: 'red' | 'gold' | 'black'; onClick: () => void; disabled: boolean; held?: boolean; small: boolean }) {
  const [down, setDown] = useState(false);
  return (
    <button
      type="button"
      className={`pc-key is-${kind} ${down || held ? 'is-down' : ''} ${small ? 'is-small' : ''}`}
      onClick={onClick}
      disabled={disabled}
      onPointerDown={() => !disabled && setDown(true)}
      onPointerUp={() => setDown(false)}
      onPointerLeave={() => setDown(false)}
    >
      <span className="pc-key-cap">{label}</span>
    </button>
  );
}

/* ── The felt: your chip stacks, your pile, the button ── */

interface Flyer {
  id: number;
  value: number;
  x: number;
  y: number;
  dx: number;
  dy: number;
  delay: number;
  back: boolean;
}
const PILE_CAP = 10;
/** A little sideways wobble so the pile looks stacked by hand. */
const jitter = (i: number) => [0, 1, -1, 2, 0, -2, 1, -1][i % 8];

function Felt({ ui, locked, action, chip }: { ui: GameUI; locked: boolean; action: ReactNode; chip: number }) {
  const { pile, setPile, wallet } = ui;
  const step = (chip / CHIP_W) * CHIP_STEP;
  const chipH = (chip / CHIP_W) * CHIP_H;
  const ring = { w: (chip / CHIP_W) * RING_W, h: (chip / CHIP_W) * RING_H, seat: (chip / CHIP_W) * RING_SEAT };
  const stackW = Math.max(ring.w, chip + 8);
  const chipX = (stackW - chip) / 2;
  const feltRef = useRef<HTMLDivElement>(null);
  const stackRef = useRef<HTMLSpanElement>(null);
  const tops = useRef<Record<number, HTMLElement | null>>({});
  const [flyers, setFlyers] = useState<Flyer[]>([]);
  const ids = useRef(0);
  // After a round your chips drop back onto the ring, ready to go again (and when you sit down).
  const [round, setRound] = useState(0);
  const [drop, setDrop] = useState(pile.length);
  const wasLocked = useRef(locked);
  useEffect(() => {
    if (wasLocked.current && !locked) {
      setRound((r) => r + 1);
      setDrop(pile.length);
    }
    wasLocked.current = locked;
  }, [locked]); // eslint-disable-line react-hooks/exhaustive-deps
  const inFlight = sum(flyers.filter((f) => !f.back).map((f) => f.value));
  const bet = sum(pile);
  const committed = bet + inFlight;
  const landing = pile.length + flyers.filter((f) => !f.back).length;

  const rel = (el: Element) => {
    const f = feltRef.current!.getBoundingClientRect();
    const r = el.getBoundingClientRect();
    return { x: r.left - f.left, y: r.top - f.top, w: r.width, h: r.height };
  };
  /** Where the i-th chip of the pile sits, in felt coordinates. */
  const pileSlot = (i: number) => {
    const p = rel(stackRef.current!);
    const k = Math.min(i, PILE_CAP - 1);
    return { x: p.x + chipX + jitter(i), y: p.y + p.h - ring.seat - chipH - k * step };
  };

  const add = (value: number) => {
    if (locked || committed + value > wallet.tokens) return;
    const top = tops.current[value];
    if (reducedMotion() || !top || !feltRef.current || !stackRef.current) {
      setPile((p) => [...p, value]);
      return;
    }
    const from = rel(top);
    const to = pileSlot(landing);
    setFlyers((fs) => [
      ...fs,
      {
        id: ++ids.current,
        value,
        x: from.x,
        y: from.y,
        dx: to.x - from.x,
        dy: to.y - from.y,
        delay: 0,
        back: false,
      },
    ]);
  };

  const clear = () => {
    if (locked || !pile.length) return;
    if (!reducedMotion() && feltRef.current && stackRef.current) {
      const shown = pile.slice(-8);
      const base = pile.length - shown.length;
      const back: Flyer[] = [];
      shown.forEach((value, j) => {
        const top = tops.current[value];
        if (!top) return;
        const from = pileSlot(base + j);
        const to = rel(top);
        back.push({
          id: ++ids.current,
          value,
          x: from.x,
          y: from.y,
          dx: to.x - from.x,
          dy: to.y - from.y,
          delay: (shown.length - 1 - j) * 45,
          back: true,
        });
      });
      setFlyers((fs) => [...fs, ...back]);
    }
    setDrop(0);
    setPile([]);
  };

  const landed = (f: Flyer) => {
    setFlyers((fs) => fs.filter((x) => x.id !== f.id));
    if (!f.back) setPile((p) => [...p, f.value]);
  };

  const visible = pile.slice(-PILE_CAP);
  const base = pile.length - visible.length;

  return (
    <div className={`pc-felt ${locked ? 'is-locked' : ''}`} ref={feltRef}>
      <div className="pc-trays" role="group" aria-label="Your chips: click one to bet it">
        {CHIPS.map((k) => {
          const can = !locked && committed + k.value <= wallet.tokens;
          return (
            <button key={k.value} type="button" className="pc-tray" onClick={() => add(k.value)} disabled={!can} aria-label={`Bet ${k.value} more`}>
              <span className="pc-tray-stack" style={{ height: chipH + 3 * step, width: chip }}>
                {[0, 1, 2, 3].map((i) => (
                  <span
                    key={i}
                    className="pc-tray-chip"
                    style={{ bottom: i * step }}
                    ref={
                      i === 3
                        ? (el) => {
                            tops.current[k.value] = el;
                          }
                        : undefined
                    }
                  >
                    <SideChip value={k.value} size={chip} />
                  </span>
                ))}
              </span>
              <span className="pc-tray-label">{k.value}</span>
            </button>
          );
        })}
      </div>

      <button
        type="button"
        className={`pc-pile ${pile.length ? '' : 'is-empty'}`}
        onClick={clear}
        disabled={locked}
        aria-label={pile.length ? `Your bet: ${bet} tokens. Click to take your chips back.` : 'Your bet is empty'}
        title={pile.length && !locked ? 'Click to take your chips back' : undefined}
      >
        <span className="pc-pile-stack" ref={stackRef} style={{ width: stackW, height: ring.seat + chipH + (PILE_CAP - 1) * step }}>
          <span className="pc-pile-ring" style={{ left: (stackW - ring.w) / 2 }} aria-hidden="true">
            <Pixel rows={BET_RING} palette={RING_PAL} size={ring.w} />
          </span>
          {visible.map((value, j) => (
            <span
              key={`${round}:${base + j}`}
              className={`pc-pile-chip ${base + j < drop ? 'is-drop' : ''}`}
              data-value={value}
              style={{ bottom: ring.seat + j * step, left: chipX + jitter(base + j), animationDelay: `${300 + j * 45}ms` }}
            >
              <SideChip value={value} size={chip} />
            </span>
          ))}
        </span>
        <span className="pc-pile-total">
          <PixelIcon name="token" size={14} />
          <FitNumber text={tinyNumber(bet)} />
        </span>
      </button>

      <div className="pc-felt-action">{action}</div>

      {flyers.map((f) => (
        <span
          key={f.id}
          className={`pc-flyer ${f.back ? 'is-back' : ''}`}
          style={{
            left: f.x,
            top: f.y,
            ['--dx' as string]: `${f.dx}px`,
            ['--dy' as string]: `${f.dy}px`,
            animationDelay: `${f.delay}ms`,
          }}
          onAnimationEnd={() => landed(f)}
          aria-hidden="true"
        >
          <SideChip value={f.value} size={chip} />
        </span>
      ))}
    </div>
  );
}

/** The bet that's actually on the table: the pile as it was when the round began. */
function useStake(live: boolean, bet: number) {
  const staked = useRef(bet);
  const was = useRef(live);
  if (live && !was.current) staked.current = bet;
  was.current = live;
  return staked;
}

/** Chips and buttons a size down in narrow windows. */
function useCompact() {
  const [compact, setCompact] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setCompact(el.clientWidth < 400));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return { ref, chip: compact ? 32 : 48, small: compact };
}

/* ── Lobby ─────────────────────────────────────── */

const NAME: Record<Game, string> = { slots: 'Slots', roulette: 'Roulette', cards: 'High / low', ducks: 'Duck derby' };
const BLURB: Record<Game, string> = {
  roulette: 'Red, black or green. A gold ball decides.',
  slots: 'Three reels, eight friends. Pull and hope.',
  cards: 'Higher or lower? Three in a row.',
  ducks: 'Five ducks, one river. Pick a winner.',
};
const pct = (n: number, of: number) => `${(n / of) * 100}%`;

function LobbyPanel({ wallet, hint }: { wallet: Wallet; hint: string }) {
  return (
    <div className="pc-panel pc-lobby-panel">
      <p className="pc-line">
        {wallet.tokens < 1 ? (
          <>
            You’re out of tokens. <EarnMore wallet={wallet} /> to play.
          </>
        ) : (
          <>
            You have <Tokens tokens={wallet.tokens} /> {hint}
          </>
        )}
      </p>
      <p className="pc-notice" title={NOTICE}>
        Pretend tokens only: no cash value.
      </p>
    </div>
  );
}

/* ── The lobby: the casino floor. Click a game to sit down at it ── */

const FLOOR_ORDER: Game[] = ['slots', 'ducks', 'roulette', 'cards'];

/**
 * The floor's picture. It's thousands of pixels, far too many to repaint as
 * vector shapes on every frame of the zoom, so the still parts are painted
 * once into canvases (one for the room, one per game so it can lift when you
 * point at it). Only the blinking bulbs and the hover glow stay as SVG.
 */
function PixelLayer({ rows, className }: { rows: string[]; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const theme = useThemeName();
  useLayoutEffect(() => {
    const el = ref.current;
    const ctx = el?.getContext('2d');
    if (!el || !ctx) return;
    const cs = getComputedStyle(el);
    const colour = (c: string) => (c.startsWith('var(') ? cs.getPropertyValue(c.slice(4, -1).split(',')[0].trim()).trim() : c);
    const pal = Object.fromEntries(Object.entries(FLOOR_PAL).map(([k, v]) => [k, colour(v)]));
    ctx.clearRect(0, 0, FLOOR_W, FLOOR_H);
    rows.forEach((row, y) => {
      for (let x = 0; x < row.length; x++) {
        const c = row[x];
        if (c === '.' || !pal[c]) continue;
        let run = 1;
        while (x + run < row.length && row[x + run] === c) run++;
        ctx.fillStyle = pal[c];
        ctx.fillRect(x, y, run, 1);
        x += run - 1;
      }
    });
  }, [rows, theme]);
  return <canvas ref={ref} className={`pc-floor-px ${className ?? ''}`} width={FLOOR_W} height={FLOOR_H} aria-hidden="true" />;
}

/** The page's theme, so canvases can repaint when it flips. */
function useThemeName() {
  const [theme, setTheme] = useState(() => document.documentElement.dataset.theme);
  useEffect(() => {
    const mo = new MutationObserver(() => setTheme(document.documentElement.dataset.theme));
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    return () => mo.disconnect();
  }, []);
  return theme;
}

let bulbRects: { a: JSX.Element[]; b: JSX.Element[]; glow: Record<Game, JSX.Element[]> } | null = null;
const getBulbRects = () =>
  (bulbRects ??= {
    a: pixelRects(FLOOR_BULBS_A, FLOOR_PAL, 0, 0, 'a'),
    b: pixelRects(FLOOR_BULBS_B, FLOOR_PAL, 0, 0, 'c'),
    glow: Object.fromEntries(FLOOR_ORDER.map((id) => [id, pixelRects(FLOOR_OBJECTS[id].outline, FLOOR_PAL, 0, 0, `${id}o`)])) as Record<Game, JSX.Element[]>,
  });

const FloorArt = memo(function FloorArt({ lit }: { lit: Game | null }) {
  const r = getBulbRects();
  const svg = (children: ReactNode, className = '') => (
    <svg className={`pc-floor-px ${className}`} viewBox={`0 0 ${FLOOR_W} ${FLOOR_H}`} shapeRendering="crispEdges" aria-hidden="true">
      {children}
    </svg>
  );
  return (
    <div className="pc-floor-art">
      <PixelLayer rows={FLOOR_BASE} />
      {svg(
        <>
          <g className="pc-bulbs-a">{r.a}</g>
          <g className="pc-bulbs-b">{r.b}</g>
        </>,
      )}
      {FLOOR_ORDER.map((id) => (
        <div key={id} className={`pc-floor-obj ${lit === id ? 'is-hot' : ''}`}>
          {svg(r.glow[id], 'pc-floor-glow')}
          <PixelLayer rows={FLOOR_OBJECTS[id].rows} />
        </div>
      ))}
    </div>
  );
});

function FloorLobby({ wallet, onPick, from }: { wallet: Wallet; onPick: (g: Game) => void; from: Game | null }) {
  const [hot, setHot] = useState<Game | null>(null);
  const [going, setGoing] = useState<Game | null>(null);
  // The zoom out from the table you left. Dropped once it's played: a finished
  // animation still holding the floor's transform stops the next zoom in from
  // animating at all (it would jump straight to the end).
  const [backing, setBacking] = useState(!!from);
  const floorRef = useRef<HTMLDivElement>(null);
  const go = (g: Game) => {
    if (going) return;
    if (reducedMotion()) return onPick(g);
    // Picked while still zooming out: hold the floor where it is, so the zoom in starts from there.
    const el = floorRef.current;
    if (el && backing) {
      const cs = getComputedStyle(el);
      const [transform, opacity] = [cs.transform, cs.opacity];
      el.getAnimations().forEach((a) => a.cancel());
      Object.assign(el.style, { transition: 'none', transform, opacity });
      setBacking(false);
    }
    setGoing(g);
  };
  // Let go of the held spot once the zoom-in class is on, so it animates on from there.
  useLayoutEffect(() => {
    const el = floorRef.current;
    if (!going || !el || !el.style.transform) return;
    void el.offsetWidth;
    Object.assign(el.style, { transition: '', transform: '', opacity: '' });
  }, [going]);
  // In case the zoom's transitionend never comes (a background tab, say), sit down anyway.
  useEffect(() => {
    if (!going) return;
    const t = window.setTimeout(() => onPick(going), 700);
    return () => window.clearTimeout(t);
  }, [going]); // eslint-disable-line react-hooks/exhaustive-deps
  const zoom = going ?? (backing ? from : null);
  const f = zoom ? FLOOR_OBJECTS[zoom].focus : null;
  return (
    <>
      <div className="pc-floor-wrap">
        <div
          ref={floorRef}
          className={`pc-floor ${going ? 'is-going' : backing ? 'is-back' : ''}`}
          onAnimationEnd={(e) => e.target === e.currentTarget && setBacking(false)}
          style={f ? { transformOrigin: `${pct(f.x, FLOOR_W)} ${pct(f.y, FLOOR_H)}` } : undefined}
          onTransitionEnd={(e) => e.target === e.currentTarget && e.propertyName === 'transform' && going && onPick(going)}
        >
          <FloorArt lit={hot ?? going} />
          {FLOOR_ORDER.map((id) => {
            const o = FLOOR_OBJECTS[id];
            return (
              <span key={id}>
                <button
                  type="button"
                  className="pc-floor-hit"
                  style={{ left: pct(o.box.x0, FLOOR_W), top: pct(o.box.y0, FLOOR_H), width: pct(o.box.x1 - o.box.x0 + 1, FLOOR_W), height: pct(o.box.y1 - o.box.y0 + 1, FLOOR_H) }}
                  onClick={() => go(id)}
                  onPointerEnter={() => setHot(id)}
                  onPointerLeave={() => setHot((h) => (h === id ? null : h))}
                  onFocus={() => setHot(id)}
                  onBlur={() => setHot((h) => (h === id ? null : h))}
                  aria-label={`${NAME[id]}: ${BLURB[id]} Sit down.`}
                />
                <span className={`pc-floor-label ${hot === id ? 'is-hot' : ''}`} style={{ left: pct(o.label.x, FLOOR_W), top: pct(o.label.y, FLOOR_H) }} aria-hidden="true">
                  {NAME[id]}
                  <i>▸</i>
                </span>
              </span>
            );
          })}
        </div>
      </div>
      <LobbyPanel wallet={wallet} hint={hot ? `· ${BLURB[hot]}` : 'to play with. Click a table to sit down.'} />
    </>
  );
}

/* ── A game: velvet picture above, the felt below ── */

function Room({
  ui,
  stageRef,
  stage,
  ticker,
  onStage,
  risk,
  onLeave,
  fx,
  children,
}: {
  ui: GameUI;
  fx: Fx;
  stageRef: React.RefObject<HTMLDivElement>;
  stage: ReactNode;
  ticker: { text: string; tone: Tone };
  onStage?: () => void;
  /** Set while leaving would cost you your bet: what to tell you before you go. */
  risk?: string | null;
  /** Runs on a free exit, e.g. to hand back a bet nobody has played yet. */
  onLeave?: () => void;
  children: ReactNode;
}) {
  const [asking, setAsking] = useState(false);
  // The game settled while you were deciding: nothing left to lose, so no need to ask.
  useEffect(() => {
    if (!risk) setAsking(false);
  }, [risk]);
  const leave = () => {
    if (risk) return setAsking(true);
    onLeave?.();
    ui.back();
  };
  return (
    <>
      <div className={`pc-scene is-velvet ${onStage ? 'can-act' : ''}`}>
        <Bulbs live={ticker.tone === 'live' || ticker.tone === 'win'} />
        <div className="pc-stage" ref={stageRef} onClick={onStage}>
          {stage}
        </div>
        <div className="pc-hud">
          <button type="button" className="pc-plaque" onClick={leave} title="Back to the lobby">
            ◀ Lobby
          </button>
          <Tokens tokens={ui.wallet.tokens - fx.pending} bump={fx.bump} gaining={fx.pending > 0} />
        </div>
        <Ticker {...ticker} />
      </div>
      <div className="pc-panel">
        {children}
        <p className="pc-notice" title={NOTICE}>
          Pretend tokens only: no cash value.
        </p>
      </div>
      {fx.layer}
      {asking && risk && <LeaveAsk text={risk} onStay={() => setAsking(false)} onLeave={ui.back} />}
    </>
  );
}

/** "Leave and lose your bet?" A small sign over the room, with Stay first. */
function LeaveAsk({ text, onStay, onLeave }: { text: string; onStay: () => void; onLeave: () => void }) {
  const stay = useRef<HTMLDivElement>(null);
  useEffect(() => {
    stay.current?.querySelector('button')?.focus();
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && onStay();
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [onStay]);
  return (
    <div className="pc-ask-veil" onClick={onStay}>
      <div className="pc-ask" role="alertdialog" aria-modal="true" aria-labelledby="pc-ask-title" aria-describedby="pc-ask-text" onClick={(e) => e.stopPropagation()}>
        <p className="pc-ask-title" id="pc-ask-title">
          Leave the table?
        </p>
        <p className="pc-ask-text" id="pc-ask-text">
          {text}
        </p>
        <div className="pc-ask-keys">
          <div ref={stay}>
            <Key label="Stay" kind="gold" onClick={onStay} disabled={false} small />
          </div>
          <Key label="Leave" kind="red" onClick={onLeave} disabled={false} small />
        </div>
      </div>
    </div>
  );
}

const idle = (ui: GameUI, ask: string): { text: string; tone: Tone } =>
  ui.wallet.tokens < 1 ? { text: 'OUT OF TOKENS · PRACTICE EARNS MORE', tone: 'lose' } : ui.bet < 1 ? { text: 'CLICK YOUR CHIPS TO BET', tone: 'idle' } : { text: ask, tone: 'idle' };

/** Opens Practice, where tokens are earned. */
function EarnMore({ wallet }: { wallet: Wallet }) {
  if (!wallet.earnMore) return <u>Earn more</u>;
  return (
    <button type="button" className="pc-earn" onClick={wallet.earnMore}>
      Earn more
    </button>
  );
}

function Broke({ wallet }: { wallet: Wallet }) {
  return (
    <span className="pc-broke">
      Out of tokens
      <EarnMore wallet={wallet} />
    </span>
  );
}

/* ── Roulette ──────────────────────────────────── */

const PAY = ROULETTE_PAYS;

function Roulette(ui: GameUI) {
  const stageRef = useRef<HTMLDivElement>(null);
  const c = useCompact();
  const fx = useFx(c.ref, () => pointOn(stageRef.current?.querySelector('.pc-wheel'), 0.5, 0.5), c.chip);
  const g = useRoulette(fx.wrap(ui.wallet), ui.bet);
  const s = useFitScale(stageRef, WHEEL_PX, WHEEL_PX, {
    max: 4,
    min: 1,
    step: 0.5,
  });
  useEffect(() => ui.onBusy(g.busy), [g.busy]); // eslint-disable-line react-hooks/exhaustive-deps
  const canSpin = g.canSpin && ui.bet > 0;
  const staked = useStake(g.busy, ui.bet);
  const ticker = g.busy
    ? { text: 'NO MORE BETS…', tone: 'live' as Tone }
    : g.result
      ? g.result.won
        ? {
            text: `${g.result.landed.toUpperCase()}! +${g.result.won}`,
            tone: 'win' as Tone,
          }
        : {
            text: `${g.result.landed.toUpperCase()} · NOT THIS TIME`,
            tone: 'lose' as Tone,
          }
      : idle(ui, `${g.pick.toUpperCase()} PAYS ${Math.floor(ui.bet * PAY[g.pick])} · CLICK THE WHEEL OR SPIN`);
  return (
    <div {...roomProps(ui, c.ref)}>
      <Room
        ui={ui}
        fx={fx}
        stageRef={stageRef}
        stage={<div className={`pc-wheel ${g.result?.won ? 'is-win' : ''}`}>{g.wheel(WHEEL_PX * s)}</div>}
        onStage={canSpin ? g.spin : undefined}
        ticker={ticker}
        risk={g.busy ? `The wheel's still spinning. If you leave now, you lose your ${staked.current} token bet.` : null}
      >
        <div className="pc-spots" role="radiogroup" aria-label="Your colour">
          {(['red', 'black', 'green'] as WheelColor[]).map((col) => (
            <button
              key={col}
              type="button"
              role="radio"
              aria-checked={g.pick === col}
              className={`pc-spot is-${col} ${g.pick === col ? 'is-on' : ''}`}
              onClick={() => g.setPick(col)}
              disabled={g.busy}
            >
              <span>{col}</span>
              <small>×{PAY[col]}</small>
              {g.pick === col && ui.bet > 0 && (
                <span className="pc-spot-chips" aria-hidden="true">
                  {ui.pile.slice(-3).map((v, i) => (
                    <span key={i} style={{ bottom: i * 3 }}>
                      <SideChip value={v} size={20} />
                    </span>
                  ))}
                </span>
              )}
            </button>
          ))}
        </div>
        <Felt ui={ui} locked={g.busy} chip={c.chip} action={ui.wallet.tokens < 1 ? <Broke wallet={ui.wallet} /> : <Key label="Spin" kind="gold" onClick={g.spin} disabled={!canSpin} held={g.busy} small={c.small} />} />
      </Room>
    </div>
  );
}

/* ── Duck derby ────────────────────────────────── */

const PLACE = ['1ST', '2ND', '3RD', '4TH', '5TH'];

/** The ticker after a race: where your duck came, and what it paid. */
function duckNews({ winner, place, won }: DuckResult): { text: string; tone: Tone } {
  const winnerName = DUCK_COLORS[winner].toUpperCase();
  if (place === 0) return { text: `${winnerName} WINS! +${won}`, tone: 'win' };
  if (place > 2) return { text: `${winnerName} WINS · YOURS CAME ${PLACE[place]}`, tone: 'lose' };
  return won > 0 ? { text: `YOUR DUCK CAME ${PLACE[place]}! +${won}`, tone: 'win' } : { text: `YOUR DUCK CAME ${PLACE[place]} · NO TOKENS`, tone: 'lose' };
}

function Ducks(ui: GameUI) {
  const stageRef = useRef<HTMLDivElement>(null);
  const c = useCompact();
  const s = useFitScale(stageRef, RIVER_W, RIVER_H, { max: 4, min: 1, step: 0.5 });
  // Your bet floats off to the finish line, and winnings come back from it.
  const fx = useFx(c.ref, () => pointOn(stageRef.current?.querySelector('.duck-river'), 0.86, 0.5), c.chip);
  const g = useDuckRace(fx.wrap(ui.wallet), ui.bet, s);
  useEffect(() => ui.onBusy(g.busy), [g.busy]); // eslint-disable-line react-hooks/exhaustive-deps
  const staked = useStake(g.busy, ui.bet);
  const ticker = g.busy
    ? { text: 'AND THEY’RE OFF!', tone: 'live' as Tone }
    : g.result
      ? duckNews(g.result)
      : idle(ui, `PICK A DUCK · 1ST PAYS ${duckPayout(ui.bet, 0)} · 2ND ${duckPayout(ui.bet, 1)} · 3RD ${duckPayout(ui.bet, 2)}`);
  return (
    <div {...roomProps(ui, c.ref)}>
      <Room
        ui={ui}
        fx={fx}
        stageRef={stageRef}
        stage={<div className={`duck-stage ${g.result?.won ? 'is-win' : ''}`}>{g.river}</div>}
        onStage={g.canRace ? g.race : undefined}
        ticker={ticker}
        risk={g.busy ? `The ducks are still racing. If you leave now, you lose your ${staked.current} token bet.` : null}
      >
        <div className="pc-spots is-ducks" role="radiogroup" aria-label="Your duck">
          {DUCK_COLORS.map((duck, lane) => (
            <button
              key={duck}
              type="button"
              role="radio"
              aria-checked={g.pick === lane}
              aria-label={`${duck} duck`}
              className={`pc-spot is-duck ${g.pick === lane ? 'is-on' : ''}`}
              onClick={() => g.setPick(lane)}
              disabled={g.busy}
            >
              <Pixel rows={DUCK_ROWS} palette={DUCK_PALETTES[duck]} size={c.small ? 16 : 20} />
              {g.pick === lane && ui.bet > 0 && (
                <span className="pc-spot-chips" aria-hidden="true">
                  {ui.pile.slice(-3).map((v, i) => (
                    <span key={i} style={{ bottom: i * 3 }}>
                      <SideChip value={v} size={20} />
                    </span>
                  ))}
                </span>
              )}
            </button>
          ))}
        </div>
        <Felt ui={ui} locked={g.busy} chip={c.chip} action={ui.wallet.tokens < 1 ? <Broke wallet={ui.wallet} /> : <Key label="Race" kind="gold" onClick={g.race} disabled={!g.canRace} held={g.busy} small={c.small} />} />
      </Room>
    </div>
  );
}

/* ── Slots ─────────────────────────────────────── */

function Slots(ui: GameUI) {
  const stageRef = useRef<HTMLDivElement>(null);
  const s = useFitScale(stageRef, SLOT_FOOT.w, SLOT_FOOT.h, { max: 3, min: 1 });
  const c = useCompact();
  // The coin slot under the reels.
  const fx = useFx(c.ref, () => pointOn(stageRef.current?.querySelector('.slot-machine'), 0.47, 0.79), c.chip);
  const g = useSlots(fx.wrap(ui.wallet), ui.bet, s);
  const staked = useStake(g.busy, ui.bet);
  useEffect(() => ui.onBusy(g.busy), [g.busy]); // eslint-disable-line react-hooks/exhaustive-deps
  const ticker = g.busy
    ? { text: 'GOOD LUCK…', tone: 'live' as Tone }
    : g.result
      ? g.result.outcome === 'jackpot'
        ? { text: `JACKPOT! +${g.result.won}`, tone: 'win' as Tone }
        : g.result.outcome === 'half'
          ? { text: `A PAIR! +${g.result.won}`, tone: 'win' as Tone }
          : { text: 'NO MATCH · MAYBE NEXT PULL', tone: 'lose' as Tone }
      : idle(ui, `PAIR PAYS ${slotPayout(ui.bet, 'half')} · THREE PAY ${slotPayout(ui.bet, 'jackpot')}`);
  return (
    <div {...roomProps(ui, c.ref)}>
      <Room ui={ui} fx={fx} stageRef={stageRef} stage={g.machine} ticker={ticker} risk={g.busy ? `The reels are still spinning. If you leave now, you lose your ${staked.current} token bet.` : null}>
        <Felt
          ui={ui}
          locked={g.busy}
          chip={c.chip}
          action={ui.wallet.tokens < 1 ? <Broke wallet={ui.wallet} /> : <Key label="Pull" kind="red" onClick={g.pull} disabled={!g.canPull || ui.bet < 1} held={g.busy} small={c.small} />}
        />
      </Room>
    </div>
  );
}

/* ── High card, low card ───────────────────────── */

const CALLS: { c: HiLoCall; label: string; kind: 'red' | 'gold' | 'black' }[] = [
  { c: 'higher', label: 'Higher', kind: 'red' },
  { c: 'same', label: 'Same', kind: 'gold' },
  { c: 'lower', label: 'Lower', kind: 'black' },
];

function Cards(ui: GameUI) {
  const stageRef = useRef<HTMLDivElement>(null);
  const s = useFitScale(stageRef, TABLE_FOOT.w, TABLE_FOOT.h, {
    max: 3,
    min: 1,
  });
  const c = useCompact();
  // The betting circle printed on the table.
  // Winnings wait for the table's chips to slide off towards you, then fly to your counter.
  const fx = useFx(c.ref, () => pointOn(stageRef.current?.querySelector('.hl-table'), 103.5 / TABLE_FOOT.w, 72 / TABLE_FOOT.h), c.chip, { payDelay: 760 });
  // Your chips land in the circle about 80% of the way through their flight.
  const g = useHiLo(fx.wrap(ui.wallet), ui.bet, s, reducedMotion() ? undefined : { chips: ui.pile, arrive: Math.round(AWAY_MS * 0.8), gap: AWAY_GAP });
  const [last, setLast] = useState<HiLoCall | null>(null);
  // Have you made a call this hand? Until you do, walking away hands your bet back.
  const [played, setPlayed] = useState(false);
  const staked = useStake(g.inPlay, ui.bet);
  useEffect(() => ui.onBusy(g.inPlay), [g.inPlay]); // eslint-disable-line react-hooks/exhaustive-deps
  const ticker = g.note
    ? {
        text: g.note.short,
        tone: (g.note.win ? 'win' : g.note.lose ? 'lose' : 'idle') as Tone,
      }
    : g.inPlay
      ? {
          text: g.canCall ? 'HIGHER, LOWER OR THE SAME?' : 'DEALING…',
          tone: 'live' as Tone,
        }
      : idle(ui, `THREE IN A ROW PAYS ${ui.bet * 2}`);
  return (
    <div {...roomProps(ui, c.ref)}>
      <Room
        ui={ui}
        fx={fx}
        stageRef={stageRef}
        stage={g.table}
        ticker={ticker}
        risk={g.inPlay && played ? `You've already made a call this hand. If you leave now, you lose your ${staked.current} token bet.` : null}
        onLeave={() => g.inPlay && ui.wallet.payOut(staked.current)}
      >
        {g.inPlay ? (
          <div className="pc-felt is-calls">
            {CALLS.map(({ c: call, label, kind }) => (
              <Key
                key={call}
                label={label}
                kind={kind}
                small={c.small}
                disabled={!g.canCall}
                held={!g.canCall && last === call}
                onClick={() => {
                  setLast(call);
                  setPlayed(true);
                  g.call(call);
                }}
              />
            ))}
          </div>
        ) : (
          <Felt
            ui={ui}
            locked={false}
            chip={c.chip}
            action={
              ui.wallet.tokens < 1 ? (
                <Broke wallet={ui.wallet} />
              ) : (
                <Key
                  label={g.phase === 'over' ? 'Again' : 'Deal'}
                  kind="red"
                  onClick={() => {
                    setPlayed(false);
                    g.deal();
                  }}
                  disabled={!g.canDeal || ui.bet < 1}
                  small={c.small}
                />
              )
            }
          />
        )}
      </Room>
    </div>
  );
}
