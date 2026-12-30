import { useEffect, useRef, useState } from 'react';
import { Flag, Pause, Play, RotateCcw } from 'lucide-react';
import { useWindowData } from '../../state/store';
import { useUI } from '../../state/ui';
import { lastId, undoEntry } from '../../state/history';
import { SegThumb } from '../ui/controls/SegThumb';
import { RollingNumber } from '../ui/controls/RollingNumber';
import { OfferChips, offersFor, useLinkOffers } from '../../links/offers';
import { useShare } from '../../links/shareWindow';
import { sameKind } from '../../links/units';
import { Grab } from '../../links/Grab';
import type { Quantity } from '../../links/types';
import { fmtTime as fmt, lapTimes } from './timer';

interface TimerData extends Record<string, unknown> {
  mode: 'countdown' | 'stopwatch';
  duration: number;
  /** Countdown: epoch ms when it ends, or null if paused. */
  endAt: number | null;
  remaining: number;
  /** Stopwatch: epoch ms when (re)started, or null if paused. */
  startedAt: number | null;
  elapsed: number;
  rang?: boolean;
  /** Where the stopwatch was at each lap, in seconds. */
  laps?: number[];
}

const PRESETS = [1, 5, 10, 25];
const hundredths = (s: number) => Math.round(s * 100) / 100;

/** A soft two-note chime; no alarms, no modals. */
function chime() {
  try {
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new Ctx();
    [660, 880].forEach((f, i) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.frequency.value = f;
      o.type = 'sine';
      const t = ctx.currentTime + i * 0.18;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.12, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.6);
      o.connect(g).connect(ctx.destination);
      o.start(t);
      o.stop(t + 0.65);
    });
    setTimeout(() => ctx.close(), 1200);
  } catch {
    /* sound is optional */
  }
}

export function TimerTool({ winId }: { winId: string }) {
  const [d, update] = useWindowData<TimerData>(winId);
  const toast = useUI((s) => s.toast);
  const [, tick] = useState(0);
  const [custom, setCustom] = useState('');
  const rangRef = useRef(false);
  const running = d.mode === 'countdown' ? d.endAt != null : d.startedAt != null;

  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => tick((n) => n + 1), 250);
    return () => window.clearInterval(id);
  }, [running]);

  const now = Date.now();
  const remaining = d.endAt != null ? (d.endAt - now) / 1000 : d.remaining ?? d.duration;
  const elapsed = d.startedAt != null ? d.elapsed + (now - d.startedAt) / 1000 : d.elapsed ?? 0;

  useEffect(() => {
    if (d.mode === 'countdown' && d.endAt != null && remaining <= 0 && !rangRef.current) {
      rangRef.current = true;
      chime();
      update({ endAt: null, remaining: 0, rang: true }, { record: false });
    }
  });

  const start = () => {
    rangRef.current = false;
    if (d.mode === 'countdown') {
      const left = (d.remaining ?? d.duration) > 0 ? d.remaining ?? d.duration : d.duration;
      update({ endAt: Date.now() + left * 1000, rang: false }, { record: false });
    } else update({ startedAt: Date.now() }, { record: false });
  };
  // Start and pause aren't undo steps (time keeps going either way); reset and the settings are.
  const pause = () => {
    if (d.mode === 'countdown') update({ endAt: null, remaining: Math.max(0, remaining) }, { record: false });
    else update({ startedAt: null, elapsed }, { record: false });
  };
  const reset = () => {
    // Wiping a long stopwatch run by accident is the one that hurts: say so, with an Undo.
    const lost = d.mode === 'countdown' ? (d.duration ?? 0) - Math.max(0, remaining) : elapsed;
    update(d.mode === 'countdown' ? { endAt: null, remaining: d.duration, rang: false } : { startedAt: null, elapsed: 0, laps: [] }, { merge: false });
    const step = lastId();
    if (lost >= 10 && step != null) toast(d.mode === 'countdown' ? 'Timer reset.' : 'Stopwatch reset.', { label: 'Undo', run: () => undoEntry(step) });
  };
  const setDuration = (sec: number) => update({ duration: sec, remaining: sec, endAt: null, rang: false });

  const lap = () => update({ laps: [...(d.laps ?? []), elapsed] }, { record: false });
  const laps = d.mode === 'stopwatch' ? lapTimes(d.laps ?? []) : [];
  // A running stopwatch has no one time to hand on; its laps do.
  const mine: Quantity[] =
    d.mode === 'countdown'
      ? [{ key: 'time', label: 'Timer', symbol: 't', value: d.duration, unit: 's' }]
      : [
          ...(!running && elapsed > 0 ? [{ key: 'time', label: 'Stopwatch', symbol: 't', value: hundredths(elapsed), unit: 's' }] : []),
          ...laps.map((v, i) => ({ key: `lap${i + 1}`, label: `Lap ${i + 1}`, value: v, unit: 's' })),
        ];
  useShare(winId, 'Timer', mine, laps.length > 1 ? [{ kind: 'list', key: 'laps', label: 'Lap times', cols: [{ name: 'Lap times', values: laps }] }] : []);
  // Times from linked windows, to count down from.
  const offers = useLinkOffers(winId);
  const times = offersFor(offers.filter((o) => sameKind(o.unit, 's')), 's', '', 12).filter((o) => Number(o.text) >= 1 && Number(o.text) <= 86400 && Number(o.text) !== d.duration).slice(0, 3);

  const shown = d.mode === 'countdown' ? remaining : elapsed;
  const progress = d.mode === 'countdown' && d.duration ? 1 - Math.max(0, remaining) / d.duration : 0;

  return (
    <div className="timer">
      <div className="seg seg-sm" role="tablist" aria-label="Timer mode">
        <SegThumb pick={d.mode} />
        <button type="button" role="tab" aria-selected={d.mode === 'countdown'} onClick={() => update({ mode: 'countdown' })}>
          Timer
        </button>
        <button type="button" role="tab" aria-selected={d.mode === 'stopwatch'} onClick={() => update({ mode: 'stopwatch' })}>
          Stopwatch
        </button>
      </div>
      <div className={`timer-face ${d.rang ? 'is-done' : ''}`} style={{ '--p': progress } as React.CSSProperties}>
        <span className="timer-digits" role="timer" aria-live="off">
          <RollingNumber value={d.mode === 'stopwatch' && !running && elapsed > 0 ? fmt(shown, true) : fmt(shown)} />
        </span>
        {d.rang && <span className="hand timer-done">time's up. no rush.</span>}
      </div>
      {d.mode === 'countdown' && !running && (
        <div className="timer-presets seg" role="group" aria-label="Timer length">
          <SegThumb pick={d.duration} />
          {PRESETS.map((m) => (
            <button key={m} type="button" aria-pressed={d.duration === m * 60} onClick={() => setDuration(m * 60)}>
              {m}m
            </button>
          ))}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const n = parseFloat(custom);
              if (n > 0) setDuration(Math.round(n * 60));
              setCustom('');
            }}
          >
            <input className="field timer-custom" value={custom} onChange={(e) => setCustom(e.target.value)} placeholder="min" aria-label="Custom minutes" inputMode="decimal" />
          </form>
        </div>
      )}
      {d.mode === 'countdown' && !running && <OfferChips items={times} onPick={(t) => setDuration(Number(t))} />}
      {laps.length > 0 && (
        <ol className="timer-laps" aria-label="Laps">
          {laps.map((v, i) => (
            <li key={i}>
              <span>Lap {i + 1}</span> <Grab text={`${hundredths(v)} s`} name={`Lap ${i + 1}`}>{fmt(v, true)}</Grab>
            </li>
          )).reverse()}
        </ol>
      )}
      <div className="timer-actions">
        {running ? (
          <button type="button" className="btn" onClick={pause}>
            <Pause size={14} /> Pause
          </button>
        ) : (
          <button type="button" className="btn btn-primary" onClick={start}>
            <Play size={14} /> Start
          </button>
        )}
        {d.mode === 'stopwatch' && running && (
          <button type="button" className="btn" onClick={lap}>
            <Flag size={14} /> Lap
          </button>
        )}
        <button type="button" className="btn btn-quiet" onClick={reset} aria-label="Reset">
          <RotateCcw size={14} />
        </button>
      </div>
    </div>
  );
}
