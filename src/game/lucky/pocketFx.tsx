import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { reducedMotion } from '../../state/motion';
import { CHIPS } from './chips';
import type { Wallet } from './wallet';
import { CHIP_H, CHIP_SIDE, CHIP_W } from './pocketSprites';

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
  /** How long the flight takes, in ms. */
  dur: number;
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

/** Where a chip is, how big and how solid, `k` of the way (0–1) through its flight. */
export interface Pose {
  x: number;
  y: number;
  scale: number;
  opacity: number;
}

/** Into the game: a lifted arc that shrinks into the slot and fades at the very end. */
export function awayPose(k: number, dx: number, dy: number): Pose {
  const c = Math.min(1, Math.max(0, k));
  const t = easeInOut(c);
  const p = curve(t, dx, dy, 46);
  return { x: p.x, y: p.y, scale: 1 + 0.12 * Math.sin(Math.PI * t) - 0.45 * t * t, opacity: c < 0.8 ? 1 : 1 - (c - 0.8) / 0.2 };
}

/** Out of the game: a pop where it appears, a beat, then the flight up to the counter. */
export function homePose(k: number, dx: number, dy: number): Pose {
  const c = Math.min(1, Math.max(0, k));
  const mix = (a: number, b: number, u: number) => a + (b - a) * u;
  if (c < 0.1) {
    const u = c / 0.1;
    return { x: 0, y: mix(0, -12, u), scale: mix(0, 1.3, u), opacity: u };
  }
  if (c < 0.18) {
    const u = (c - 0.1) / 0.08;
    return { x: 0, y: mix(-12, -8, u), scale: mix(1.3, 1, u), opacity: 1 };
  }
  const f = (c - 0.18) / 0.82;
  const t = easeOut(easeInOut(f) * 0.6 + f * 0.4);
  const p = curve(t, dx, dy + 8, 54);
  return { x: p.x, y: p.y - 8 * (1 - t), scale: 1 - 0.35 * t, opacity: 1 };
}

/** A chip drawn once at sprite size, plus a dark silhouette of it for the shadow. */
interface Sprite {
  chip: HTMLCanvasElement;
  shade: HTMLCanvasElement;
}
const sprites = new Map<number, Sprite>();
function spriteFor(value: number): Sprite | null {
  const hit = sprites.get(value);
  if (hit) return hit;
  const pal = PAL[value] ?? PAL[5];
  const paint = (color?: string) => {
    const c = document.createElement('canvas');
    c.width = CHIP_W;
    c.height = CHIP_H;
    const g = c.getContext('2d');
    if (!g) return null;
    CHIP_SIDE.forEach((row, y) =>
      [...row].forEach((ch, x) => {
        const fill = pal[ch];
        if (!fill || ch === '.') return;
        g.fillStyle = color ?? fill;
        g.fillRect(x, y, 1, 1);
      }),
    );
    return c;
  };
  const chip = paint();
  const shade = paint('#000');
  if (!chip || !shade) return null;
  const s = { chip, shade };
  sprites.set(value, s);
  return s;
}

/** One frame of every chip in the air. The whole canvas is wiped first, so nothing a chip leaves behind can linger. */
function paintFlyers(cv: HTMLCanvasElement, list: (Fly & { start: number })[], now: number) {
  const w = cv.clientWidth;
  const h = cv.clientHeight;
  const dpr = window.devicePixelRatio || 1;
  const bw = Math.round(w * dpr);
  const bh = Math.round(h * dpr);
  if (cv.width !== bw || cv.height !== bh) {
    cv.width = bw;
    cv.height = bh;
  }
  const g = cv.getContext('2d');
  if (!g) return;
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.clearRect(0, 0, bw, bh);
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.imageSmoothingEnabled = false;
  for (const f of list) {
    const k = (now - f.start) / f.dur;
    const dx = f.to.x - f.from.x;
    const dy = f.to.y - f.from.y;
    const p = f.home ? homePose(k, dx, dy) : awayPose(k, dx, dy);
    const sp = spriteFor(f.value);
    if (!sp || p.opacity <= 0 || p.scale <= 0) continue;
    const cw = f.size * p.scale;
    const ch = ((f.size * CHIP_H) / CHIP_W) * p.scale;
    // Scaled about its middle, as the CSS version was.
    const cx = f.from.x + p.x + f.size / 2;
    const cy = f.from.y + p.y + (f.size * CHIP_H) / CHIP_W / 2;
    const x = Math.round(cx - cw / 2);
    const y = Math.round(cy - ch / 2);
    g.globalAlpha = p.opacity;
    if (f.home) {
      // A gold glow, then a short dark drop.
      g.shadowColor = 'rgba(246, 207, 74, 0.75)';
      g.shadowBlur = 5 * dpr;
      g.drawImage(sp.chip, x, y, cw, ch);
      g.shadowColor = 'transparent';
      g.shadowBlur = 0;
      g.globalAlpha = p.opacity * 0.4;
      g.drawImage(sp.shade, x, y + 2, cw, ch);
    } else {
      g.globalAlpha = p.opacity * 0.35;
      g.drawImage(sp.shade, x, y + 3, cw, ch);
    }
    g.globalAlpha = p.opacity;
    g.drawImage(sp.chip, x, y, cw, ch);
  }
  g.globalAlpha = 1;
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
/** How long a winning chip takes to pop out and reach your counter. */
const HOME_MS = 880;

export function useFx(room: RefObject<HTMLElement>, house: () => Point | null, chip: number, opts: { payDelay?: number } = {}): Fx {
  const payDelay = opts.payDelay ?? 260;
  const [pluses, setPluses] = useState<Plus[]>([]);
  const [pending, setPending] = useState(0);
  const [bump, setBump] = useState(0);
  const [burst, setBurst] = useState<Point | null>(null);
  const ids = useRef(0);
  // Chips in the air live outside React: one canvas, one loop, redrawn from scratch each frame.
  const canvas = useRef<HTMLCanvasElement>(null);
  const flying = useRef<(Fly & { start: number })[]>([]);
  const raf = useRef(0);

  const tick = (now: number) => {
    const landed = flying.current.filter((f) => now >= f.start + f.dur);
    flying.current = flying.current.filter((f) => now < f.start + f.dur);
    const cv = canvas.current;
    if (cv) paintFlyers(cv, flying.current, now);
    landed.forEach(done);
    raf.current = flying.current.length ? requestAnimationFrame(tick) : 0;
  };
  const launch = (fly: Fly[]) => {
    const now = performance.now();
    flying.current.push(...fly.map((f) => ({ ...f, start: now + f.delay })));
    if (!raf.current) raf.current = requestAnimationFrame(tick);
  };
  useEffect(() => () => cancelAnimationFrame(raf.current), []);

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
        dur: AWAY_MS,
        share: 0,
        size: b.width,
      };
    });
    launch(fly);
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
        dur: HOME_MS,
        share: c.share,
        size,
      }),
    );
    setPending((p) => p + n);
    launch(fly);
    setPluses((ps) => [...ps, { id: ++ids.current, n, at: { x: score.left - r.left + score.width / 2, y: score.bottom - r.top + 4 }, delay: payDelay + 880 }]);
    setBurst({ x: score.left - r.left + 16, y: score.top - r.top + score.height / 2 });
  };

  function done(f: Fly) {
    if (f.home) {
      setPending((p) => Math.max(0, p - f.share));
      setBump((b) => b + 1);
    }
  }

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
      <canvas ref={canvas} className="pc-fx-canvas" />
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
