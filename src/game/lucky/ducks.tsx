import { useEffect, useRef, useState } from 'react';
import { DUCK_COLORS, duckPayout, runDuckRace, type DuckColor } from '../casino';
import { RIVER_H, RIVER_W, drawRace, finishOrder, paintRiver, raceScript, type RaceScript } from '../duckRace';
import { reducedMotion } from '../../state/motion';
import type { Wallet } from './wallet';

/* Duck Derby: five ducks, one river. Pick one: 1st, 2nd and 3rd pay. The hook
   hands back the river (a canvas that redraws itself every frame) and race(). */

export interface DuckResult {
  /** The winning lane. */
  winner: number;
  /** The lane you backed. */
  pick: number;
  /** Where your duck finished: 0 is 1st. */
  place: number;
  won: number;
}

interface Live {
  script: RaceScript | null;
  /** performance.now() when the race began. */
  t0: number;
  pick: number;
  colors: DuckColor[];
  onDone: (() => void) | null;
}

export function useDuckRace(wallet: Wallet, bet: number, scale: number) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [pick, setPick] = useState(0);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<DuckResult | null>(null);
  const live = useRef<Live>({ script: null, t0: 0, pick: 0, colors: [...DUCK_COLORS], onDone: null });
  live.current.pick = pick;

  useEffect(() => {
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx) return;
    const river = paintRiver();
    const img = ctx.createImageData(RIVER_W, RIVER_H);
    let raf = 0;
    const frame = (now: number) => {
      const L = live.current;
      const t = L.script ? (now - L.t0) / 1000 : null;
      if (L.script && t !== null && t >= L.script.end && L.onDone) {
        const done = L.onDone;
        L.onDone = null;
        done();
      }
      drawRace(img.data, river, { now, t, script: L.script, colors: L.colors, pick: L.pick, still: reducedMotion() });
      ctx.putImageData(img, 0, 0);
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, []);

  const canRace = !busy && wallet.tokens >= 1 && bet >= 1 && bet <= wallet.tokens;
  const race = () => {
    if (!canRace || !wallet.placeBet(bet)) return;
    const L = live.current;
    const chosen = pick;
    const winner = runDuckRace();
    const script = raceScript(winner, Math.floor(Math.random() * 2 ** 31));
    setBusy(true);
    setResult(null);
    // Reduced motion: no race to watch, just the ducks at the finish a moment later.
    L.t0 = performance.now() - (reducedMotion() ? (script.end - 0.4) * 1000 : 0);
    L.script = script;
    L.onDone = () => {
      // Paid by where your duck crossed the line, exactly as the race showed it.
      const place = finishOrder(script).indexOf(chosen);
      const won = duckPayout(bet, place);
      if (won) wallet.payOut(won);
      setResult({ winner, pick: chosen, place, won });
      setBusy(false);
    };
  };

  const label = result ? `The ${DUCK_COLORS[result.winner]} duck won the race.` : 'Five rubber ducks at the start of a river race.';
  const river = (
    <canvas ref={canvasRef} className="duck-river" width={RIVER_W} height={RIVER_H} role="img" aria-label={label} style={{ width: RIVER_W * scale, height: RIVER_H * scale }} />
  );

  return {
    river,
    pick,
    setPick: (lane: number) => !busy && setPick(lane),
    race,
    canRace,
    busy,
    result,
  };
}
