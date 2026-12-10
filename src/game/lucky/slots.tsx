import { useEffect, useRef, useState } from 'react';
import { NO_LUCK, SLOT_LUCK, SLOT_ODDS, SLOT_SYMBOLS, luckAfter, luckAt, pairChance, slotPayout, spinSlots, type SlotLuck, type SlotSymbol } from '../casino';
import { SYMBOL_ART, SYMBOL_NAME, SlotIcon } from '../slotArt';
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
} from '../slotMachine';
import { reducedMotion } from '../../state/motion';
import type { Wallet } from './wallet';

/* The slot machine from LuckyRiver.tsx, lifted out of its window: same canvas,
   same reels, same timing. The hook hands back the machine and a pull(). */

interface Strip {
  cells: SlotSymbol[];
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
export type SlotOutcome = keyof typeof SLOT_ODDS;
export interface SlotResult {
  outcome: SlotOutcome;
  won: number;
  reels: SlotSymbol[];
}

/** Dev builds only: what the local test overlay reads (window.__ujiSlots). */
interface DevSlots {
  state: { misses: number; at: number; playing: number; bet: number; pair: number; jackpot: number; sureAfter: number } | null;
  pulls: { bet: number; outcome: SlotOutcome; won: number; warmth: number }[];
}
function devSlots(): DevSlots {
  const w = window as unknown as { __ujiSlots?: DevSlots };
  return (w.__ujiSlots ??= { state: null, pulls: [] });
}

const easeOut = (t: number) => 1 - (1 - t) ** 3;
const REEL_LEAD = 0.12;
const randomSymbol = () => SLOT_SYMBOLS[Math.floor(Math.random() * SLOT_SYMBOLS.length)];
const restStrip = (cells: SlotSymbol[]): Strip => ({ cells, n: 0 });
function winningReels(reels: SlotSymbol[], outcome: SlotOutcome): boolean[] {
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
/** The cabinet (x 0–81) is what gets centred, not cabinet + lever. */
export const BODY_OFFSET = SM_W / 2 - 41;
/** The machine's footprint in canvas pixels, lever balanced out. */
export const SLOT_FOOT = { w: SM_W + 2 * BODY_OFFSET, h: SM_H };

export function useSlots(wallet: Wallet, bet: number, scale: number) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stripEls = useRef<(HTMLDivElement | null)[]>([]);
  const scaleRef = useRef(scale);
  scaleRef.current = scale;
  const betRef = useRef(bet);
  betRef.current = bet;
  const [strips, setStrips] = useState<Strip[]>(() => [restStrip(['duck', 'clover', 'fish']), restStrip(['shell', 'star', 'bubble']), restStrip(['lily', 'token', 'duck'])]);
  const [result, setResult] = useState<SlotResult | null>(null);
  const [hits, setHits] = useState([false, false, false]);
  const [jolt, setJolt] = useState(false);
  const [busy, setBusy] = useState(false);
  // The machine's hidden warm-up (see SLOT_LUCK). It lasts only while you're at the machine.
  const [luck, setLuck] = useState<SlotLuck>(NO_LUCK);
  const playing = luckAt(luck, bet);
  // Dev builds only: hand the hidden odds to the local test overlay.
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    devSlots().state = { misses: luck.misses, at: luck.bet, playing: playing.misses, bet, pair: pairChance(playing.misses), jackpot: SLOT_ODDS.jackpot.chance, sureAfter: SLOT_LUCK.sureAfter };
  }, [luck, bet]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(
    () => () => {
      if (import.meta.env.DEV) devSlots().state = null;
    },
    [],
  );
  const live = useRef<Live>({ lights: 'idle', lightsUntil: 0, screen: { kind: 'bet' }, pullAt: -1, hover: false, hoverAmt: 0, coins: [], still: false, spin: null });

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

  const canPull = !busy && wallet.tokens >= 1 && bet <= wallet.tokens;
  const pull = () => {
    if (!canPull || !wallet.placeBet(bet)) return;
    setBusy(true);
    setResult(null);
    setHits([false, false, false]);
    setJolt(false);
    const L = live.current;
    const quick = reducedMotion();
    const spun = spinSlots(Math.random, playing.misses);
    const t0 = performance.now();
    L.coins = [];
    L.pullAt = t0;
    L.lights = 'spin';
    L.screen = { kind: 'luck' };
    const tease = spun.reels[0] === spun.reels[1];
    const plans = quick ? [] : [1.3, 1.8, tease ? 3.1 : 2.3].map((s) => reelPlan(s));
    const landed = strips.map((_, i) => [randomSymbol(), spun.reels[i], randomSymbol()]);
    if (quick) setStrips(landed.map(restStrip));
    else
      setStrips(
        strips.map((old, i) => {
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
        setLuck(luckAfter(playing, bet, spun.outcome));
        const won = slotPayout(bet, spun.outcome);
        if (import.meta.env.DEV) devSlots().pulls.push({ bet, outcome: spun.outcome, won, warmth: playing.misses });
        if (won) wallet.payOut(won);
        const jackpot = spun.outcome === 'jackpot';
        const now = performance.now();
        setResult({ outcome: spun.outcome, won, reels: spun.reels });
        setHits(winningReels(spun.reels, spun.outcome));
        L.screen = won ? { kind: 'win', at: now, won, jackpot } : { kind: 'miss', at: now };
        L.lights = jackpot ? 'jackpot' : won ? 'win' : 'idle';
        L.lightsUntil = now + (jackpot ? 5500 : 3200);
        if (won) L.coins = spawnCoins(jackpot ? 16 : 7, L.still);
        if (jackpot && !L.still) setJolt(true);
        setBusy(false);
      },
    };
  };

  const s = scale;
  const box = (x: number, y: number, w: number, h: number) => ({ left: x * s, top: y * s, width: w * s, height: h * s });
  const shade = reelShade(s);
  const showing = result ? result.reels : strips.map((st) => st.cells[st.n + 1]);

  const machine = (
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
        {busy ? 'The reels are spinning.' : `The reels show ${showing.map((r) => SYMBOL_NAME[r]).join(', ')}.`}
      </span>
    </div>
  );

  return {
    machine,
    pull,
    canPull,
    busy,
    result,
    pays: [
      { label: 'A pair', times: SLOT_ODDS.half.pays },
      { label: 'Three alike', times: SLOT_ODDS.jackpot.pays },
    ],
  };
}

export const slotLine = (r: SlotResult) =>
  r.outcome === 'jackpot' ? `Jackpot! You get ${r.won} tokens.` : r.outcome === 'half' ? `A pair: you get ${r.won} tokens.` : 'No match. Maybe next pull.';
