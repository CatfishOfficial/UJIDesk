import { useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { Pixel } from '../../../src/data/pixel';
import { reducedMotion } from '../../../src/state/motion';
import { CHIPS } from '../engine/chips';
import type { Wallet } from '../engine/wallet';
import { CHIP_SIDE } from './pocketSprites';

/**
 * Where your chips go. When a round starts, the chips on your pile lift off
 * and arc into the game: the wheel, the slot machine's coin slot, the card
 * table's betting circle. When you win, chips pop out of the game and arc up
 * to your token counter. The counter climbs as each one lands.
 *
 * The wallet itself is paid at once, as before: only what the counter shows
 * lags behind (`pending`), so leaving mid-animation never loses anything.
 */

export interface Point {
  x: number;
  y: number;
}
interface Fly {
  id: number;
  value: number;
  home: boolean;
  from: Point;
  to: Point;
  delay: number;
  /** Tokens this chip carries to the counter. */
  share: number;
  size: number;
}
interface Plus {
  id: number;
  n: number;
  at: Point;
  delay: number;
}

const PAL = Object.fromEntries(CHIPS.map((k) => [k.value, k.palette]));
const FACES = [50, 25, 10, 5];

/** A payout as a handful of chips, biggest first. Shares add up to exactly n. */
function chipsFor(n: number, max = 10): { value: number; share: number }[] {
  const out: { value: number; share: number }[] = [];
  let left = n;
  for (const v of FACES)
    while (left >= v && out.length < max) {
      out.push({ value: v, share: v });
      left -= v;
    }
  if (!out.length) return [{ value: 5, share: n }];
  out[out.length - 1].share += left;
  // Small wins still want a little shower.
  while (out.length < 3 && out[0].share >= 10) {
    const big = out.shift()!;
    const half = Math.floor(big.share / 2);
    const v = FACES.find((f) => f <= half) ?? 5;
    out.push({ value: v, share: half }, { value: v, share: big.share - half });
    out.sort((a, b) => b.value - a.value);
  }
  return out;
}

/** A point along a curve from 0 to (dx, dy) that bulges `lift` px upward. */
const curve = (t: number, dx: number, dy: number, lift: number) => {
  const cx = dx * 0.5;
  const cy = Math.min(0, dy) - lift;
  const u = 1 - t;
  return { x: 2 * u * t * cx + t * t * dx, y: 2 * u * t * cy + t * t * dy };
};
const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const easeOut = (t: number) => 1 - (1 - t) ** 3;

function awayFrames(dx: number, dy: number): Keyframe[] {
  const N = 20;
  return Array.from({ length: N + 1 }, (_, i) => {
    const k = i / N;
    const t = easeInOut(k);
    const p = curve(t, dx, dy, 46);
    return { offset: k, transform: `translate(${p.x}px, ${p.y}px) scale(${1 + 0.12 * Math.sin(Math.PI * t) - 0.45 * t * t})`, opacity: k < 0.8 ? 1 : 1 - (k - 0.8) / 0.2 };
  });
}

function homeFrames(dx: number, dy: number): Keyframe[] {
  // A pop where it appears, a beat, then the flight.
  const pop: Keyframe[] = [
    { offset: 0, transform: 'translate(0px, 0px) scale(0)', opacity: 0 },
    { offset: 0.1, transform: 'translate(0px, -12px) scale(1.3)', opacity: 1 },
    { offset: 0.18, transform: 'translate(0px, -8px) scale(1)', opacity: 1 },
  ];
  const N = 18;
  const fly = Array.from({ length: N }, (_, i) => {
    const k = (i + 1) / N;
    const t = easeOut(easeInOut(k) * 0.6 + k * 0.4);
    const p = curve(t, dx, dy + 8, 54);
    return { offset: 0.18 + 0.82 * k, transform: `translate(${p.x}px, ${p.y - 8 * (1 - t)}px) scale(${1 - 0.35 * t})`, opacity: 1 };
  });
  return [...pop, ...fly];
}

function Flyer({ f, onDone }: { f: Fly; onDone: (f: Fly) => void }) {
  const ref = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const dx = f.to.x - f.from.x;
    const dy = f.to.y - f.from.y;
    const a = el.animate(f.home ? homeFrames(dx, dy) : awayFrames(dx, dy), { duration: f.home ? 880 : AWAY_MS, delay: f.delay, fill: 'both', easing: 'linear' });
    a.onfinish = () => onDone(f);
    return () => a.cancel();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <span ref={ref} className={`pc-fx-chip ${f.home ? 'is-home' : ''}`} style={{ left: f.from.x, top: f.from.y }}>
      <Pixel rows={CHIP_SIDE} palette={PAL[f.value]} size={f.size} />
    </span>
  );
}

export interface Fx {
  /** The wallet to hand the game: same tokens, but bets and wins set chips flying. */
  wrap: (w: Wallet) => Wallet;
  /** Tokens already paid that the counter hasn't counted up to yet. */
  pending: number;
  /** Goes up each time a chip lands on the counter. */
  bump: number;
  layer: ReactNode;
}

/** How long one chip takes to fly into the game, and the gap between chips. */
export const AWAY_MS = 620;
export const AWAY_GAP = 55;

export function useFx(room: RefObject<HTMLElement>, house: () => Point | null, chip: number, opts: { payDelay?: number } = {}): Fx {
  const payDelay = opts.payDelay ?? 260;
  const [flyers, setFlyers] = useState<Fly[]>([]);
  const [pluses, setPluses] = useState<Plus[]>([]);
  const [pending, setPending] = useState(0);
  const [bump, setBump] = useState(0);
  const [burst, setBurst] = useState<Point | null>(null);
  const ids = useRef(0);

  const origin = () => room.current?.getBoundingClientRect() ?? null;

  /** Your pile lifts off towards the game. */
  const away = () => {
    const r = origin();
    const to = house();
    if (!r || !to || reducedMotion()) return;
    const chips = [...(room.current?.querySelectorAll<HTMLElement>('.pc-pile-chip') ?? [])];
    const fly = chips.slice(0, 8).map((el, i): Fly => {
      const b = el.getBoundingClientRect();
      return {
        id: ++ids.current,
        value: Number(el.dataset.value) || 5,
        home: false,
        from: { x: b.left - r.left, y: b.top - r.top },
        to: { x: to.x - r.left - b.width / 2 + (i % 2 ? 1 : -1) * Math.min(i, 3), y: to.y - r.top - b.height / 2 - i * 2 },
        delay: i * AWAY_GAP,
        share: 0,
        size: b.width,
      };
    });
    setFlyers((fs) => [...fs, ...fly]);
  };

  /** Winnings pop out of the game and fly up to your counter. */
  const home = (n: number) => {
    const r = origin();
    const from = house();
    const score = room.current?.querySelector('.pc-hud .pc-score')?.getBoundingClientRect();
    if (!r || !from || !score || reducedMotion()) return;
    const size = Math.round(chip * 0.75);
    const to = { x: score.left - r.left + 8, y: score.top - r.top + score.height / 2 - size / 4 };
    const chips = chipsFor(n);
    const fly = chips.map(
      (c, i): Fly => ({
        id: ++ids.current,
        value: c.value,
        home: true,
        from: { x: from.x - r.left - size / 2 + Math.round(Math.sin(i * 2.4) * 22), y: from.y - r.top - size / 4 + Math.round(Math.cos(i * 1.7) * 8) },
        to: { x: to.x + Math.round(Math.sin(i * 1.3) * 3), y: to.y },
        delay: payDelay + i * 95,
        share: c.share,
        size,
      }),
    );
    setPending((p) => p + n);
    setFlyers((fs) => [...fs, ...fly]);
    setPluses((ps) => [...ps, { id: ++ids.current, n, at: { x: score.left - r.left + score.width / 2, y: score.bottom - r.top + 4 }, delay: payDelay + 880 }]);
    setBurst({ x: score.left - r.left + 16, y: score.top - r.top + score.height / 2 });
  };

  const done = (f: Fly) => {
    setFlyers((fs) => fs.filter((x) => x.id !== f.id));
    if (f.home) {
      setPending((p) => Math.max(0, p - f.share));
      setBump((b) => b + 1);
    }
  };

  const wrap = (w: Wallet): Wallet => ({
    ...w,
    placeBet: (n) => {
      // Measure the pile before React re-renders it away.
      const ok = w.placeBet(n);
      if (ok) away();
      return ok;
    },
    payOut: (n) => {
      w.payOut(n);
      if (n > 0) home(n);
    },
  });

  const layer = (
    <div className="pc-fx" aria-hidden="true">
      {flyers.map((f) => (
        <Flyer key={f.id} f={f} onDone={done} />
      ))}
      {burst && bump > 0 && <span key={bump} className="pc-fx-burst" style={{ left: burst.x, top: burst.y }} />}
      {pluses.map((p) => (
        <span
          key={p.id}
          className="pc-fx-plus"
          style={{ left: p.at.x, top: p.at.y, animationDelay: `${p.delay * 0.5}ms` }}
          onAnimationEnd={() => setPluses((ps) => ps.filter((x) => x.id !== p.id))}
        >
          +{p.n.toLocaleString()}
        </span>
      ))}
    </div>
  );

  return { wrap, pending, bump, layer };
}

/** A point on an element, as fractions of its box. */
export function pointOn(el: Element | null | undefined, fx: number, fy: number): Point | null {
  if (!el) return null;
  const b = el.getBoundingClientRect();
  return { x: b.left + b.width * fx, y: b.top + b.height * fy };
}
