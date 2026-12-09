import { useEffect, useRef, useState } from 'react';
import { ROULETTE_PAYS, WHEEL, roulettePayout, spinWheel, type WheelColor } from '../../../src/game/casino';
import { Grid, HEX } from '../../../src/game/casinoPixels';
import { Pixel } from '../../../src/data/pixel';
import { reducedMotion } from '../../../src/state/motion';
import type { Wallet } from './wallet';

/* The pixel wheel from LuckyRiver.tsx, unchanged: 72×72 canvas, scaled up crisp. */
const WEDGE = 360 / WHEEL.length;
const easeOut = (t: number) => 1 - (1 - t) ** 3;
export const WHEEL_PX = 72;
const MID = WHEEL_PX / 2;
const K = MID / 100;
type RGB = readonly [number, number, number];
const rgb = (h: string): RGB => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const WP = {
  line: rgb('#0e0b0c'),
  rim: rgb('#e8c271'),
  rimShade: rgb('#b8862f'),
  hub: rgb('#4a2c18'),
  hubRing: rgb('#2e1a0e'),
  spoke: rgb('#c9963a'),
  knob: rgb('#f2c45a'),
  ball: rgb('#f6cf4a'),
  ballLine: rgb('#a8741a'),
  shine: rgb('#fff8d8'),
};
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
  const t = (turn * Math.PI) / 180;
  const u = dx * Math.cos(t) + dy * Math.sin(t);
  const v = -dx * Math.sin(t) + dy * Math.cos(t);
  if (d > 19.5) {
    const deg = (Math.atan2(u, -v) * 180) / Math.PI;
    const i = ((Math.round(deg / WEDGE) % WHEEL.length) + WHEEL.length) % WHEEL.length;
    return POCKET[WHEEL[i]][d > 25.5 ? 0 : 1];
  }
  if (d > 18.5) return WP.line;
  if (d > 15.5) return WP.hubRing;
  if (d > 14.5) return WP.line;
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

export function PixelWheel({ turn, ball, size, label }: { turn: number; ball: { a: number; r: number }; size: number; label: string }) {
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
  return (
    <canvas
      ref={ref}
      width={WHEEL_PX}
      height={WHEEL_PX}
      role="img"
      aria-label={label}
      style={{ width: size, height: size, imageRendering: 'pixelated', display: 'block' }}
    />
  );
}

export interface RouletteResult {
  landed: WheelColor;
  won: number;
}

export function useRoulette(wallet: Wallet, bet: number) {
  const [pick, setPick] = useState<WheelColor>('red');
  const [turn, setTurn] = useState(0);
  const [ball, setBall] = useState({ a: 0, r: BALL_ROLL });
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<RouletteResult | null>(null);
  const raf = useRef(0);
  useEffect(() => () => cancelAnimationFrame(raf.current), []);

  const canSpin = !busy && wallet.tokens >= 1 && bet <= wallet.tokens;
  const spin = () => {
    if (!canSpin || !wallet.placeBet(bet)) return;
    setBusy(true);
    setResult(null);
    const pocket = spinWheel();
    const quick = reducedMotion();
    const ms = quick ? 500 : 2600;
    const w0 = turn % 360;
    const w1 = w0 + (quick ? 40 : 2 * 360 + 90);
    const b1 = pocket * WEDGE + w1;
    const b0 = b1 + (quick ? 120 : 3 * 360 + 140);
    const t0 = performance.now();
    const chosen = pick;
    const step = (now: number) => {
      const t = Math.min(1, (now - t0) / ms);
      const e = easeOut(t);
      setTurn(w0 + (w1 - w0) * e);
      setBall({ a: b0 + (b1 - b0) * e, r: t < 0.7 ? BALL_ROLL : BALL_ROLL - (BALL_ROLL - BALL_REST) * ((t - 0.7) / 0.3) });
      if (t < 1) raf.current = requestAnimationFrame(step);
      else {
        const landed = WHEEL[pocket];
        const won = roulettePayout(bet, chosen, landed);
        if (won) wallet.payOut(won);
        setResult({ landed, won });
        setBusy(false);
      }
    };
    raf.current = requestAnimationFrame(step);
  };

  const label = result ? `The ball landed on ${result.landed}` : 'A roulette wheel of red, black and one green pocket';
  return {
    pick,
    setPick: (c: WheelColor) => !busy && setPick(c),
    spin,
    canSpin,
    busy,
    result,
    wheel: (size: number) => <PixelWheel turn={turn} ball={ball} size={size} label={label} />,
    pays: [
      { label: 'Red or black', times: ROULETTE_PAYS.red },
      { label: 'Green', times: ROULETTE_PAYS.green },
    ],
  };
}

export const rouletteLine = (r: RouletteResult) => `${r.landed[0].toUpperCase() + r.landed.slice(1)}! ${r.won ? `You get ${r.won} tokens.` : 'Not this time.'}`;

/** The lobby's little wheel (18×18), from LuckyRiver.tsx. */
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
        const i = ((Math.round(Math.atan2(dx, -dy) / (Math.PI / 6)) % 12) + 12) % 12;
        const outer = d > 5.3;
        g.set(x, y, i === 0 ? (outer ? 'n' : 'N') : i % 2 ? (outer ? 'r' : 'R') : outer ? 'k' : 'K');
      } else if (d > 2.6) g.set(x, y, '@');
      else g.set(x, y, d < 1.1 ? 'c' : 'o');
    }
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
export function MiniWheel({ size = 36 }: { size?: number }) {
  return <Pixel size={size} palette={MINI_WHEEL_PAL} rows={MINI_WHEEL} />;
}
