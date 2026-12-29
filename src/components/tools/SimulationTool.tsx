import { useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent as RPointerEvent } from 'react';
import { Pause, Play, Ruler, SkipBack, SkipForward, RotateCcw, Timer, Link2, X } from 'lucide-react';
import { useWindowData, useWorkspace } from '../../state/store';
import { useSmooth } from '../ui/Smooth';
import { Select } from '../ui/controls/Select';
import { Seg, showUnit } from './problem/fields';
import { ArrowDefs, svgPoint } from './physics/PhysicsStage';
import { simulate, stateAt, withDefaults, type Params } from '../../physics/sim/engine';
import { SCENES, SCENE_IDS, isSceneId, type SceneId } from '../../physics/sim/scenes';
import { paramsFrom, sceneFor, simQuantities, simSeries } from '../../physics/sim/link';
import { useFeed } from '../../links/feed';
import { useLinksOf } from '../../links/links';
import { linkFlow } from '../../links/fx';
import { OverTime } from '../../links/OverTime';
import { FIGURES, type Drag } from './sim/SimFigures';
import { fmt, makeFrame, niceStep, type View } from './sim/frame';

/**
 * The Simulation window: a small physics lab. Pick a scene, set its numbers
 * (or drag things on the stage), and watch it worked out step by step by the
 * engine in physics/sim. Click a body to measure it; the ruler and stopwatch
 * measure the stage. Below, what the run measured sits beside what the
 * formula says.
 *
 * Linked to Kinematics, Forces or Oscillations, it acts out their problem with
 * their numbers. Linked to a graph, its recordings go there as data points.
 */

type SimData = {
  scene?: SceneId;
  /** Each scene's numbers, kept apart so switching scenes doesn't lose them. */
  params?: Partial<Record<SceneId, Partial<Params>>>;
  /** Takes linked solvers' numbers as they solve (on unless the student stops it). */
  follow?: boolean;
};

/** Playback speeds: slow motion up to a little faster than real time. */
const SPEEDS = [0.1, 0.25, 0.5, 1, 2, 4];
const speedLabel = (s: number) => (s === 1 ? 'Real time' : s < 1 ? `${s === 0.5 ? '½' : s === 0.25 ? '¼' : s}× slow` : `${s}× fast`);
/** One press of Step moves this much simulated time. */
const STEP = 0.05;

export function SimulationTool({ winId }: { winId: string }) {
  const [data, update] = useWindowData<SimData>(winId);
  const scene: SceneId = isSceneId(data.scene) ? data.scene : 'projectile';
  const def = SCENES[scene];
  const fig = FIGURES[scene];
  const saved = data.params?.[scene];
  const savedKey = JSON.stringify(saved ?? {});
  const p = useMemo(() => withDefaults(def, saved), [def, savedKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const smooth = useSmooth();

  // While something is dragged, its numbers live here, and the view holds still.
  const [draft, setDraft] = useState<Params | null>(null);
  const frozen = useRef<{ view: View; arm: number } | null>(null);
  const live = draft ?? p;
  const run = useMemo(() => simulate(def, live), [def, live]);
  const end = Math.max(run.end, 1e-6);

  // ─── The clock ───
  const [t, setT] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const tRef = useRef(0);
  tRef.current = t;
  const runKey = `${scene}:${JSON.stringify(live)}`;
  // A new run plays from the start (on its own only when motion is on); while dragging, it holds at the start.
  useEffect(() => {
    if (draft) {
      setPlaying(false);
      setT(0);
      return;
    }
    if (!smooth) {
      setPlaying(false);
      setT(end);
      return;
    }
    setT(0);
    const id = window.setTimeout(() => setPlaying(true), 300);
    return () => window.clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [runKey, !!draft, smooth]);
  useEffect(() => {
    if (!playing) return;
    let last = performance.now();
    let frame = requestAnimationFrame(function tick(now) {
      const next = Math.min(end, tRef.current + ((now - last) / 1000) * speed);
      last = now;
      setT(next);
      if (next >= end) setPlaying(false);
      else frame = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(frame);
  }, [playing, speed, end]);
  const now = Math.min(t, end);
  const atEnd = now >= end - 1e-9;
  const toggle = () => {
    if (playing) return setPlaying(false);
    if (atEnd) setT(0);
    setPlaying(true);
  };
  const step = (dir: 1 | -1) => {
    setPlaying(false);
    setT((x) => Math.min(end, Math.max(0, x + dir * STEP)));
  };

  // Linked graphs put a dot at this moment on each recording.
  useEffect(() => void useFeed.getState().setCursor(winId, now), [winId, now]);
  useEffect(() => () => void useFeed.getState().setCursor(winId, null), [winId]);

  // ─── What it shares ───
  const series = useMemo(() => simSeries(scene, p, draft ? simulate(def, p) : run), [scene, p, run, draft, def]);
  useEffect(() => {
    if (draft) return;
    useFeed.getState().publish(winId, { title: 'Physics Sandbox', quantities: simQuantities(scene, p, run), series });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [winId, series]);
  useEffect(() => () => useFeed.getState().clear(winId), [winId]);

  // ─── Acting out a linked solver ───
  const partners = useLinksOf(winId);
  const follow = data.follow !== false;
  const [source, setSource] = useState<{ id: string; title: string } | null>(null);
  const seen = useRef(new Map<string, number>());
  const feedSig = useFeed((s) => partners.map((id) => `${id}:${s.feeds[id]?.at ?? ''}`).join(','));
  const actable = useWorkspace((s) =>
    partners
      .filter((id) => s.windows[id] && sceneFor(s.windows[id].type, (s.windows[id].data.inputs as { mode?: unknown } | undefined)?.mode))
      .join(','),
  );
  const pull = (id: string, force = false) => {
    const w = useWorkspace.getState().windows[id];
    const f = useFeed.getState().feeds[id];
    const mode = (w?.data.inputs as { mode?: unknown } | undefined)?.mode;
    const to = w && sceneFor(w.type, mode);
    if (!to || !f || f.empty) return false;
    if (!force && seen.current.get(id) === f.at) return false;
    seen.current.set(id, f.at);
    const got = paramsFrom(to, f.quantities, mode);
    if (!Object.keys(got).length) return false;
    update((d) => ({ scene: to, params: { ...d.params, [to]: { ...d.params?.[to], ...got } } }), { record: false });
    setSource({ id, title: f.title });
    linkFlow(id, winId);
    return true;
  };
  useEffect(() => {
    if (!follow) return;
    for (const id of partners) pull(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [feedSig, follow]);
  // A source that's no longer linked stops being one.
  useEffect(() => {
    if (source && !partners.includes(source.id)) setSource(null);
  }, [partners, source]);
  const offer = !follow || !source ? actable.split(',').filter(Boolean)[0] : null;
  const offerTitle = useFeed((s) => (offer ? s.feeds[offer]?.title : undefined));

  // ─── Setting numbers ───
  const setParams = (patch: Partial<Params>, merge?: string) =>
    update((d) => ({ params: { ...d.params, [scene]: { ...d.params?.[scene], ...patch } } }), merge ? { merge } : undefined);

  // ─── The stage ───
  const svg = useRef<SVGSVGElement>(null);
  const [size, setSize] = useState({ w: 560, h: 260 });
  useLayoutEffect(() => {
    const el = svg.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      const w = el.clientWidth;
      const h = el.clientHeight;
      if (w > 0 && h > 0) setSize((s) => (s.w === w && s.h === h ? s : { w, h }));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const view = frozen.current?.view ?? fig.view(live, run);
  const fr = makeFrame(view, size.w, size.h);
  const arm = frozen.current?.arm ?? fig.arm(live, fr);
  const s = stateAt(run, now);
  const [probe, setProbe] = useState(false);
  const [tool, setTool] = useState<'ruler' | null>(null);
  const [ruler, setRuler] = useState<{ a: { x: number; y: number }; b: { x: number; y: number } } | null>(null);
  const measuring = useRef(false);

  const draftRef = useRef<Params | null>(null);
  const drag: Drag = {
    start: () => {
      frozen.current = { view, arm };
      draftRef.current = { ...p };
      setDraft(draftRef.current);
    },
    to: (patch) => {
      const next = { ...(draftRef.current ?? p) } as Params;
      for (const [k, v] of Object.entries(patch)) if (typeof v === 'number') next[k] = v;
      draftRef.current = next;
      setDraft(next);
    },
    end: () => {
      const d = draftRef.current;
      draftRef.current = null;
      frozen.current = null;
      if (d) setParams(d);
      setDraft(null);
    },
    key: (patch) => setParams(patch, `sim-key:${scene}`),
  };

  const rulerDown = (e: RPointerEvent<SVGSVGElement>) => {
    if (tool !== 'ruler' || e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const w = fr.world(svgPoint(e.currentTarget, e));
    measuring.current = true;
    setRuler({ a: w, b: w });
  };
  const rulerMove = (e: RPointerEvent<SVGSVGElement>) => {
    if (!measuring.current) return;
    const w = fr.world(svgPoint(e.currentTarget, e));
    setRuler((r) => (r ? { ...r, b: w } : r));
  };

  // ─── Stopwatch: measures simulated time between two presses ───
  const [watch, setWatch] = useState<{ from: number; to: number | null } | null>(null);
  const watchTime = watch ? (watch.to ?? now) - watch.from : 0;
  const pressWatch = () => {
    if (!watch || watch.to !== null) setWatch(watch?.to !== null && watch ? null : { from: now, to: null });
    else setWatch({ ...watch, to: now });
  };

  const checks = def.checks(run, live);
  const ending = def.ending?.(run.reason, run, live) ?? null;
  const notes = [...new Set(checks.map((c) => c.note).filter(Boolean))] as string[];
  const grid = niceStep(Math.max(view.x1 - view.x0, view.y1 - view.y0), 8);
  const markerId = `sim-${winId}`;
  const options = SPEEDS.map((x) => ({ id: String(x), label: speedLabel(x) }));
  const readouts = def.channels.map((c) => ({ c, v: c.of(s, live) }));

  return (
    <div className="sim">
      <div className="sim-bar">
        <Seg label="Scene" className="seg-grid sim-scenes" value={scene} onChange={(v) => update({ scene: v })} options={SCENE_IDS.map((id) => ({ id, label: SCENES[id].label, title: SCENES[id].title }))} />
        <div className="sim-tools">
          <button type="button" className={`btn btn-quiet btn-sm ${tool === 'ruler' ? 'is-on' : ''}`} aria-pressed={tool === 'ruler'} onClick={() => (setTool(tool === 'ruler' ? null : 'ruler'), setRuler(null))} title="Ruler: drag on the stage to measure">
            <Ruler size={14} />
            <span className="rt-label">Ruler</span>
          </button>
          <button type="button" className={`btn btn-quiet btn-sm sim-watch ${watch ? 'is-on' : ''}`} onClick={pressWatch} title={!watch ? 'Stopwatch: start' : watch.to === null ? 'Stopwatch: stop' : 'Stopwatch: clear'}>
            <Timer size={14} />
            <span className="rt-label">{watch ? fmt(watchTime, 's') : 'Stopwatch'}</span>
          </button>
          <OverTime winId={winId} series={series} />
        </div>
      </div>

      {(source && follow) || offer ? (
        <div className="sim-follow">
          <Link2 size={13} />
          {source && follow ? (
            <>
              <span>
                Acting out <b>{source.title}</b>'s problem.
              </span>
              <button type="button" className="btn btn-quiet btn-sm" onClick={() => update({ follow: false })} title="Keep these numbers and stop following">
                <X size={12} /> Stop
              </button>
            </>
          ) : (
            <>
              <span>
                <b>{offerTitle ?? 'A linked solver'}</b> is linked.
              </span>
              <button
                type="button"
                className="btn btn-quiet btn-sm"
                onClick={() => {
                  update({ follow: true });
                  pull(offer!, true);
                }}
              >
                Act out its problem
              </button>
            </>
          )}
        </div>
      ) : null}

      <svg
        ref={svg}
        className={`sim-stage ${tool === 'ruler' ? 'is-ruler' : ''}`}
        viewBox={`0 0 ${size.w} ${size.h}`}
        role="img"
        aria-label={`${def.title}, at ${fmt(now, 's')}`}
        onPointerDown={rulerDown}
        onPointerMove={rulerMove}
        onPointerUp={() => (measuring.current = false)}
      >
        <ArrowDefs id={markerId} />
        <g className="sim-grid">
          {Array.from({ length: Math.floor(view.x1 / grid) - Math.ceil(view.x0 / grid) + 1 }, (_, i) => {
            const x = fr.px((Math.ceil(view.x0 / grid) + i) * grid, 0)[0];
            return <line key={`x${i}`} x1={x} y1={0} x2={x} y2={size.h} />;
          })}
          {Array.from({ length: Math.floor(view.y1 / grid) - Math.ceil(view.y0 / grid) + 1 }, (_, i) => {
            const y = fr.px(0, (Math.ceil(view.y0 / grid) + i) * grid)[1];
            return <line key={`y${i}`} x1={0} y1={y} x2={size.w} y2={y} />;
          })}
        </g>
        <text className="sim-scale" x={size.w - 8} y={14} textAnchor="end">
          squares: {fmt(grid, 'm')}
        </text>
        <fig.Draw id={markerId} p={live} run={run} t={now} s={s} fr={fr} svg={svg} arm={arm} probe={probe} onProbe={() => setProbe((x) => !x)} handles={!playing && tool !== 'ruler'} drag={drag} />
        {ruler && Math.hypot(ruler.b.x - ruler.a.x, ruler.b.y - ruler.a.y) > 1e-9 && (
          <g className="sim-ruler" pointerEvents="none">
            <line x1={fr.px(ruler.a.x, ruler.a.y)[0]} y1={fr.px(ruler.a.x, ruler.a.y)[1]} x2={fr.px(ruler.b.x, ruler.b.y)[0]} y2={fr.px(ruler.b.x, ruler.b.y)[1]} />
            <circle cx={fr.px(ruler.a.x, ruler.a.y)[0]} cy={fr.px(ruler.a.x, ruler.a.y)[1]} r={3} />
            <circle cx={fr.px(ruler.b.x, ruler.b.y)[0]} cy={fr.px(ruler.b.x, ruler.b.y)[1]} r={3} />
            <text x={fr.px(ruler.b.x, ruler.b.y)[0] + 8} y={fr.px(ruler.b.x, ruler.b.y)[1] - 8}>
              {fmt(Math.hypot(ruler.b.x - ruler.a.x, ruler.b.y - ruler.a.y), 'm')} (across {fmt(Math.abs(ruler.b.x - ruler.a.x), 'm')}, up {fmt(ruler.b.y - ruler.a.y, 'm')})
            </text>
          </g>
        )}
      </svg>

      <div className="pstage-bar sim-transport">
        <button type="button" className="btn btn-quiet btn-sm btn-icon" onClick={toggle} aria-label={playing ? 'Pause' : atEnd ? 'Play again' : 'Play'} title={playing ? 'Pause' : atEnd ? 'Play again' : 'Play'}>
          {playing ? <Pause size={14} /> : atEnd ? <RotateCcw size={14} /> : <Play size={14} />}
        </button>
        <button type="button" className="btn btn-quiet btn-sm btn-icon" onClick={() => step(-1)} disabled={now <= 0} aria-label={`Step back ${STEP} s`} title={`Step back ${STEP} s`}>
          <SkipBack size={14} />
        </button>
        <button type="button" className="btn btn-quiet btn-sm btn-icon" onClick={() => step(1)} disabled={atEnd} aria-label={`Step forward ${STEP} s`} title={`Step forward ${STEP} s`}>
          <SkipForward size={14} />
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
          aria-valuetext={fmt(now, 's')}
          style={{ '--p': `${(now / end) * 100}%` } as React.CSSProperties}
        />
        <span className="pstage-time">
          <i>t</i> = {fmt(now, 's')}
        </span>
        <Select className="pstage-speed" label="Playback speed" value={String(speed)} options={options} onChange={(v) => setSpeed(Number(v))} />
      </div>

      <dl className="pstage-readouts sim-readouts">
        {readouts.map(({ c, v }) => (
          <div key={c.key} className="pstage-readout">
            <dt>{c.label}</dt>
            <dd>{fmt(v, c.unit)}</dd>
          </div>
        ))}
      </dl>

      <div className="sim-lower">
        <section className="sim-params" aria-label="Numbers">
          {def.params.map((d) => (
            <ParamField key={`${scene}:${d.key}`} label={d.label} symbol={d.symbol} unit={d.unit} value={live[d.key]} min={d.min} max={d.max} onCommit={(v) => setParams({ [d.key]: v }, `sim-field:${scene}:${d.key}`)} />
          ))}
          <button type="button" className="btn btn-quiet btn-sm sim-reset" onClick={() => update((d) => ({ params: { ...d.params, [scene]: {} } }))} disabled={!saved || !Object.keys(saved).length}>
            Start numbers again
          </button>
        </section>
        <section className="sim-checks" aria-label="Measured and the formula">
          {ending && <p className="sim-ending">{ending}</p>}
          <table>
            <thead>
              <tr>
                <th />
                <th>Measured</th>
                <th>Formula</th>
              </tr>
            </thead>
            <tbody>
              {checks.map((c) => {
                const off = c.measured !== null && c.formula !== null && Math.abs(c.formula) > 1e-9 ? (c.measured - c.formula) / Math.abs(c.formula) : null;
                return (
                  <tr key={c.key}>
                    <th scope="row">{c.label}</th>
                    <td>{fmt(c.measured, c.unit)}</td>
                    <td>
                      {fmt(c.formula, c.unit)}
                      {off !== null && Math.abs(off) >= 0.005 && <span className="sim-off">{off > 0 ? '+' : '−'}{fmt(Math.abs(off) * 100, '', 2)}%</span>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {notes.map((n) => (
            <p key={n} className="sim-note">
              {n}
            </p>
          ))}
        </section>
      </div>
    </div>
  );
}

/** A number box that keeps what's typed until it reads as a number in range. */
function ParamField({ label, symbol, unit, value, min, max, onCommit }: { label: string; symbol: string; unit: string; value: number; min: number; max: number; onCommit: (v: number) => void }) {
  const shown = String(Number(value.toPrecision(6)));
  const [text, setText] = useState(shown);
  const [focused, setFocused] = useState(false);
  useEffect(() => {
    if (!focused) setText(shown);
  }, [shown, focused]);
  const n = Number(text.replace('−', '-'));
  const bad = text.trim() === '' || !Number.isFinite(n) || n < min || n > max;
  return (
    <label className={`sim-param ${bad && focused ? 'is-bad' : ''}`}>
      <span className="sim-param-label">
        {label} <i>{symbol}</i>
      </span>
      <span className="sim-param-box">
        <input
          type="text"
          inputMode="decimal"
          value={text}
          onFocus={() => setFocused(true)}
          onBlur={() => {
            setFocused(false);
            setText(shown);
          }}
          onChange={(e) => {
            setText(e.target.value);
            const v = Number(e.target.value.replace('−', '-'));
            if (e.target.value.trim() !== '' && Number.isFinite(v) && v >= min && v <= max) onCommit(v);
          }}
          onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
          aria-invalid={bad}
          title={`From ${min} to ${max}${unit ? ` ${showUnit(unit)}` : ''}`}
        />
        {unit && <span className="sim-param-unit">{showUnit(unit)}</span>}
      </span>
    </label>
  );
}
