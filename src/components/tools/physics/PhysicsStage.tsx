import { createContext, useContext, useEffect, useRef, useState, type PointerEvent as RPointerEvent, type ReactNode, type RefObject } from 'react';
import { Pause, Play, RotateCcw } from 'lucide-react';
import { useSmooth } from '../../ui/Smooth';
import { useOnScreen } from '../../ui/onScreen';
import { Select } from '../../ui/controls/Select';
import { useFeed } from '../../../links/feed';
import { useSolver } from '../problem/solverContext';

/**
 * A physics figure that moves: a clock with play, pause, a time slider and a
 * speed, and readouts that follow the clock. The figure is drawn for any
 * moment t by `children(t)`, so pausing or scrubbing shows exactly that moment.
 *
 * Where the clock is goes to linked windows (a dot rides along each value on a
 * linked graph). On Lite or with reduced motion nothing plays by itself: the
 * figure starts at the end, and the slider moves through time by hand.
 */

export interface Readout {
  label: ReactNode;
  value: string;
}

/** Speeds a student can pick, as multiples of real time. */
const SPEEDS = [0.1, 0.25, 0.5, 1, 2, 5, 10, 20, 50, 100, 200, 500, 1000];

/** A speed that plays the whole motion in about 2–3 seconds, so slow things don't drag and fast ones can be seen. */
export function naturalSpeed(duration: number): number {
  const want = duration / 2.5;
  // Far outside everyday times (a proton's lap, a planet's year): the nearest power of ten.
  if (want < 0.03 || want > 3000) return 10 ** Math.round(Math.log10(want));
  return SPEEDS.reduce((best, s) => (Math.abs(Math.log(s / want)) < Math.abs(Math.log(best / want)) ? s : best), 1);
}

/** Lets a drag handle hold the clock at the end while it's being dragged. */
const HoldContext = createContext<(on: boolean) => void>(() => {});

const big = (v: number) => {
  const n = Math.round(v);
  for (const [f, w] of [[1e12, 'trillion'], [1e9, 'billion'], [1e6, 'million']] as const) if (n >= f) return `${Number((n / f).toPrecision(3)).toLocaleString('en-US')} ${w}`;
  return n.toLocaleString('en-US');
};
const speedLabel = (s: number) => (s < 0.09 ? `${big(1 / s)}× slower` : s > 1001 ? `${big(s)}× faster` : s === 1 ? 'Real time' : s < 1 ? `${s === 0.5 ? '½' : s === 0.25 ? '¼' : s}× slow` : `${s}× fast`);

export const fmtTime = (t: number) => {
  if (t > 0 && t < 1e-3) for (const [f, u] of [[1e-6, 'µs'], [1e-9, 'ns'], [1e-12, 'ps'], [1e-15, 'fs']] as const) if (t >= f) return `${Number((t / f).toPrecision(3))} ${u}`;
  return `${Number(t.toPrecision(t < 10 ? 3 : 4))} s`;
};

export function PhysicsStage({
  duration,
  label,
  replayKey,
  readouts,
  children,
  className = '',
  loop = false,
}: {
  /** How long the motion lasts, in seconds. */
  duration: number;
  label: string;
  /** Changes when the problem changes: the motion plays again from the start. */
  replayKey?: string;
  readouts?: (t: number) => Readout[];
  children: (t: number) => ReactNode;
  className?: string;
  /** Motion that repeats (a circle, a spring): keeps going round until paused, instead of stopping at the end. */
  loop?: boolean;
}) {
  const smooth = useSmooth();
  const solver = useSolver();
  const end = Math.max(duration, 1e-18);
  const [t, setT] = useState(smooth ? 0 : end);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(() => naturalSpeed(end));
  const [holding, setHolding] = useState(false);
  const tRef = useRef(t);
  tRef.current = t;
  const root = useRef<HTMLDivElement>(null);
  const seen = useOnScreen(root);

  // A new problem: speed to suit it, and play it through once (when motion is on).
  useEffect(() => {
    setSpeed(naturalSpeed(end));
    // While a handle is dragged, show the whole motion as it changes; play it when let go.
    if (!smooth || holding) {
      setPlaying(false);
      setT(end);
      return;
    }
    setT(0);
    const id = window.setTimeout(() => setPlaying(true), 350);
    return () => window.clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [replayKey, end, smooth, holding, solver?.replay]);

  // The clock. It waits while nobody can see it (a minimized window, or scrolled away).
  useEffect(() => {
    if (!playing || !seen) return;
    let last = performance.now();
    let frame = requestAnimationFrame(function tick(now) {
      const raw = tRef.current + ((now - last) / 1000) * speed;
      last = now;
      if (loop) {
        setT(raw % end);
        frame = requestAnimationFrame(tick);
        return;
      }
      const next = Math.min(end, raw);
      setT(next);
      if (next >= end) setPlaying(false);
      else frame = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(frame);
  }, [playing, seen, speed, end, loop]);

  // Tell linked windows where the clock is.
  const win = solver?.winId;
  useEffect(() => {
    if (win) useFeed.getState().setCursor(win, Math.min(t, end));
  }, [win, t, end]);
  useEffect(() => () => void (win && useFeed.getState().setCursor(win, null)), [win]);

  const toggle = () => {
    if (playing) return setPlaying(false);
    if (t >= end * (1 - 1e-6)) setT(0);
    setPlaying(true);
  };

  const natural = naturalSpeed(end);
  const options = [...(SPEEDS.includes(natural) ? [] : [natural / 10, natural, natural * 10]), ...SPEEDS].filter((s) => {
    const secs = end / s;
    return (secs >= 0.4 && secs <= 90) || (s === 1 && SPEEDS.includes(natural)) || s === natural;
  }).map((s) => ({ id: String(s), label: speedLabel(s) }));
  const now = Math.min(t, end);
  const list = readouts?.(now) ?? [];
  const atEnd = now >= end * (1 - 1e-6);

  return (
    <div ref={root} className={`pstage ${className}`} role="group" aria-label={label}>
      <HoldContext.Provider value={setHolding}>{children(now)}</HoldContext.Provider>
      <div className="pstage-bar">
        <button type="button" className="btn btn-quiet btn-sm btn-icon" onClick={toggle} aria-label={playing ? 'Pause' : atEnd ? 'Play again' : 'Play'} title={playing ? 'Pause' : atEnd ? 'Play again' : 'Play'}>
          {playing ? <Pause size={14} /> : atEnd ? <RotateCcw size={14} /> : <Play size={14} />}
        </button>
        <input
          type="range"
          className="pstage-scrub"
          min={0}
          max={end}
          step={end / 400}
          value={now}
          onChange={(e) => {
            setPlaying(false);
            setT(Number(e.target.value));
          }}
          aria-label="Time"
          aria-valuetext={fmtTime(now)}
          style={{ '--p': `${(now / end) * 100}%` } as React.CSSProperties}
        />
        <span className="pstage-time">
          <i>t</i> = {fmtTime(now)}
        </span>
        <Select className="pstage-speed" label="Playback speed" value={String(speed)} options={options} onChange={(v) => setSpeed(Number(v))} />
      </div>
      {list.length > 0 && (
        <dl className="pstage-readouts">
          {list.map((r, i) => (
            <div key={i} className="pstage-readout">
              <dt>{r.label}</dt>
              <dd>{r.value}</dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  );
}

/** A point in an SVG's own coordinates, from a pointer event. */
export function svgPoint(svg: SVGSVGElement, e: { clientX: number; clientY: number }): { x: number; y: number } {
  const m = svg.getScreenCTM();
  if (!m) return { x: 0, y: 0 };
  const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse());
  return { x: p.x, y: p.y };
}

/**
 * A round handle on a figure that can be dragged (or nudged with arrow keys);
 * `onDrag` gets the pointer in the SVG's coordinates.
 */
export function DragHandle({
  svg,
  x,
  y,
  label,
  onDrag,
  onKey,
}: {
  svg: RefObject<SVGSVGElement>;
  x: number;
  y: number;
  label: string;
  onDrag: (p: { x: number; y: number }) => void;
  /** Arrow keys: -1 or +1 (Shift for bigger steps is up to the caller). */
  onKey?: (dir: -1 | 1, big: boolean) => void;
}) {
  const [active, setActiveState] = useState(false);
  const hold = useContext(HoldContext);
  const setActive = (on: boolean) => {
    setActiveState(on);
    hold(on);
  };
  const move = (e: RPointerEvent<SVGCircleElement>) => {
    if (!active || !svg.current) return;
    onDrag(svgPoint(svg.current, e));
  };
  return (
    <g className={`pstage-handle ${active ? 'is-active' : ''}`}>
      <circle cx={x} cy={y} r={11} className="pstage-handle-halo" />
      <circle
        cx={x}
        cy={y}
        r={6}
        className="pstage-handle-dot"
        tabIndex={0}
        role="slider"
        aria-label={label}
        onPointerDown={(e) => {
          e.stopPropagation();
          e.currentTarget.setPointerCapture(e.pointerId);
          setActive(true);
        }}
        onPointerMove={move}
        onPointerUp={() => setActive(false)}
        onPointerCancel={() => setActive(false)}
        onKeyDown={(e) => {
          if (!onKey) return;
          const dir = e.key === 'ArrowUp' || e.key === 'ArrowRight' ? 1 : e.key === 'ArrowDown' || e.key === 'ArrowLeft' ? -1 : 0;
          if (!dir) return;
          e.preventDefault();
          onKey(dir, e.shiftKey);
        }}
      />
    </g>
  );
}

/** Arrowheads for vectors, one set per figure (ids must be unique on the page). */
export function ArrowDefs({ id }: { id: string }) {
  return (
    <defs>
      {['v', 'vx', 'vy', 'a'].map((k) => (
        <marker key={k} id={`${id}-${k}`} viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
          <path d="M0,0 L10,5 L0,10 z" className={`pstage-head is-${k}`} />
        </marker>
      ))}
    </defs>
  );
}

/** A vector arrow from (x, y), `dx`/`dy` long in figure units; skipped when too short to see. */
export function Vec({ id, kind, x, y, dx, dy, dash }: { id: string; kind: 'v' | 'vx' | 'vy' | 'a'; x: number; y: number; dx: number; dy: number; dash?: boolean }) {
  if (Math.hypot(dx, dy) < 3) return null;
  return <line x1={x} y1={y} x2={x + dx} y2={y + dy} className={`pstage-vec is-${kind} ${dash ? 'is-dash' : ''}`} markerEnd={`url(#${id}-${kind})`} />;
}
