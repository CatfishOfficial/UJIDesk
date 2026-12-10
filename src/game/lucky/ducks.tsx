import { useEffect, useRef, useState } from 'react';
import { duckLineup, duckPayout, lineupFromFinish, runDuckRace, type DuckEntry } from '../casino';
import { RIVER_H, RIVER_W, drawRace, finishOrder, paintRiver, raceScript, type RaceScript } from '../duckRace';
import { reducedMotion } from '../../state/motion';
import type { Wallet } from './wallet';

/* Duck Derby: five ducks, one river. The hook hands back the river (a canvas
   that redraws itself every frame), the lineup with its odds, and race(). */

export interface DuckResult {
  /** The winning lane. */
  winner: number;
  /** The lane you backed. */
  pick: number;
  won: number;
  /** The lineup the race was run with (the next race gets new odds). */
  lineup: DuckEntry[];
}

interface Live {
  script: RaceScript | null;
  /** performance.now() when the race began. */
  t0: number;
  pick: number;
  colors: DuckEntry['color'][];
  onDone: (() => void) | null;
}

export function useDuckRace(wallet: Wallet, bet: number, scale: number) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [lineup, setLineup] = useState<DuckEntry[]>(() => duckLineup());
  const [pick, setPick] = useState(0);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<DuckResult | null>(null);
  // Who won the last race, and how many in a row: a long run tires a duck out.
  const streak = useRef({ lane: -1, wins: 0 });
  const live =useRef<Live>({ script: null, t0: 0, pick: 0, colors: lineup.map((d) => d.color), onDone: null });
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
    const field = lineup;
    const chosen = pick;
    const winner = runDuckRace(field);
    const script = raceScript(winner, Math.floor(Math.random() * 2 ** 31));
    setBusy(true);
    setResult(null);
    // Reduced motion: no race to watch, just the ducks at the finish a moment later.
    L.t0 = performance.now() - (reducedMotion() ? (script.end - 0.4) * 1000 : 0);
    L.script = script;
    L.onDone = () => {
      const won = chosen === winner ? duckPayout(bet, field[chosen].pays) : 0;
      if (won) wallet.payOut(won);
      setResult({ winner, pick: chosen, won, lineup: field });
      // The next race's odds follow this one's finish: the winner is the new
      // favourite, unless that's three in a row and it's tired.
      const s = streak.current;
      streak.current = { lane: winner, wins: s.lane === winner ? s.wins + 1 : 1 };
      setLineup(lineupFromFinish(finishOrder(script), streak.current.wins));
      setBusy(false);
    };
  };

  const label = result ? `The ${result.lineup[result.winner].color} duck won the race.` : 'Five rubber ducks at the start of a river race.';
  const river = (
    <canvas ref={canvasRef} className="duck-river" width={RIVER_W} height={RIVER_H} role="img" aria-label={label} style={{ width: RIVER_W * scale, height: RIVER_H * scale }} />
  );

  return {
    river,
    lineup,
    pick,
    setPick: (lane: number) => !busy && setPick(lane),
    race,
    canRace,
    busy,
    result,
  };
}
