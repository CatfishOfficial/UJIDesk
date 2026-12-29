import { useRef, type KeyboardEvent, type PointerEvent as RPointerEvent, type ReactNode, type RefObject } from 'react';
import { Vec, svgPoint } from '../physics/PhysicsStage';
import { stateAt, type Params, type Run, type SimState } from '../../../physics/sim/engine';
import type { SceneId } from '../../../physics/sim/scenes';
import { fmt, pad, type Frame, type View } from './frame';

/**
 * What each scene looks like on the stage, drawn for any moment of a run.
 * Bodies can be dragged to set where they start (and the launch arrow, the
 * ramp's top corner), and clicked to measure them.
 */

/** A drag on the stage: the window holds the numbers while it lasts, and keeps them when it ends. */
export interface Drag {
  start: () => void;
  to: (patch: Partial<Params>) => void;
  end: () => void;
  /** An arrow-key nudge: kept straight away. */
  key: (patch: Partial<Params>) => void;
}

export interface FigProps {
  /** For arrowhead ids, unique on the page. */
  id: string;
  p: Params;
  run: Run;
  t: number;
  s: SimState;
  fr: Frame;
  svg: RefObject<SVGSVGElement>;
  /** Pixels per m/s for velocity arrows (held still while dragging). */
  arm: number;
  probe: boolean;
  onProbe: () => void;
  /** Paused: the handles show. */
  handles: boolean;
  drag: Drag;
}

const rad = (d: number) => (d * Math.PI) / 180;
const deg = (r: number) => (r * 180) / Math.PI;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const round = (v: number, step: number) => Math.round(v / step) * step;

/** Something on the stage you can drag (or nudge with the arrow keys), and click. */
function Grab({
  fig,
  label,
  onMove,
  onKey,
  onClick,
  className = '',
  children,
}: {
  fig: FigProps;
  label: string;
  onMove: (w: { x: number; y: number }) => Partial<Params> | null;
  onKey?: (dir: -1 | 1, big: boolean) => Partial<Params> | null;
  onClick?: () => void;
  className?: string;
  children: ReactNode;
}) {
  const st = useRef<{ x: number; y: number; moved: boolean } | null>(null);
  const finish = () => {
    const s = st.current;
    st.current = null;
    if (!s) return;
    if (s.moved) fig.drag.end();
    else onClick?.();
  };
  return (
    <g
      className={`sim-grab ${className}`}
      tabIndex={0}
      role="button"
      aria-label={label}
      onPointerDown={(e: RPointerEvent<SVGGElement>) => {
        if (e.button !== 0) return;
        e.stopPropagation();
        e.currentTarget.setPointerCapture(e.pointerId);
        st.current = { x: e.clientX, y: e.clientY, moved: false };
      }}
      onPointerMove={(e) => {
        const s = st.current;
        if (!s || !fig.svg.current) return;
        if (!s.moved && Math.hypot(e.clientX - s.x, e.clientY - s.y) < 4) return;
        if (!s.moved) {
          s.moved = true;
          fig.drag.start();
        }
        const patch = onMove(fig.fr.world(svgPoint(fig.svg.current, e)));
        if (patch) fig.drag.to(patch);
      }}
      onPointerUp={finish}
      onPointerCancel={finish}
      onKeyDown={(e: KeyboardEvent<SVGGElement>) => {
        if ((e.key === 'Enter' || e.key === ' ') && onClick) {
          e.preventDefault();
          onClick();
          return;
        }
        const dir = e.key === 'ArrowUp' || e.key === 'ArrowRight' ? 1 : e.key === 'ArrowDown' || e.key === 'ArrowLeft' ? -1 : 0;
        if (!dir || !onKey) return;
        e.preventDefault();
        const patch = onKey(dir, e.shiftKey);
        if (patch) fig.drag.key(patch);
      }}
    >
      {children}
    </g>
  );
}

/** Where it's been: a solid line to now, a faint dashed one for what's still to come. */
function Paths({ fig, at }: { fig: FigProps; at: (s: SimState) => [number, number] }) {
  const all = fig.run.samples;
  const pts = (list: SimState[]) => list.map((s) => at(s).map((n) => n.toFixed(1)).join(',')).join(' ');
  const past = all.filter((s) => s.t <= fig.t);
  return (
    <>
      <polyline className="sim-path is-future" points={pts(all)} />
      <polyline className="sim-path" points={pts([...past, fig.s])} />
    </>
  );
}

/** Faint copies of the body at equal times, like a photo taken with a flashing light. */
function Strobe({ fig, at, r = 4, every = 20, keep = Infinity }: { fig: FigProps; at: (s: SimState) => [number, number]; r?: number; every?: number; keep?: number }) {
  const dt = fig.run.end / every;
  if (!(dt > 0)) return null;
  const n = Math.floor(fig.t / dt + 1e-9);
  const out: ReactNode[] = [];
  for (let k = Math.max(0, n - keep); k <= n; k++) {
    const [x, y] = at(stateAt(fig.run, k * dt));
    out.push(<circle key={k} cx={x} cy={y} r={r} className="sim-strobe" />);
  }
  return <>{out}</>;
}

/** A little label beside a measured body. */
function Tag({ x, y, lines }: { x: number; y: number; lines: string[] }) {
  const w = Math.max(...lines.map((l) => l.length)) * 6.4 + 14;
  const h = lines.length * 15 + 8;
  return (
    <g className="sim-tag" transform={`translate(${x.toFixed(1)},${y.toFixed(1)})`} pointerEvents="none">
      <rect x={0} y={-h} width={w} height={h} rx={6} />
      {lines.map((l, i) => (
        <text key={i} x={7} y={-h + 16 + i * 15}>
          {l}
        </text>
      ))}
    </g>
  );
}

/** The ground across the whole stage at height 0. */
function Ground({ fr, y = 0 }: { fr: Frame; y?: number }) {
  const gy = fr.px(0, y)[1];
  return (
    <g className="sim-ground">
      <rect x={0} y={gy} width={fr.w} height={Math.max(0, fr.h - gy)} />
      <line x1={0} y1={gy} x2={fr.w} y2={gy} />
    </g>
  );
}

// ─── Projectile ──────────────────────────────────────────────────────

function ProjectileFig(f: FigProps) {
  const { p, s, fr } = f;
  const at = (x: SimState) => fr.px(x.q[0], x.q[1]);
  const [bx, by] = at(s);
  const [lx, ly] = fr.px(0, p.h);
  const [, gy] = fr.px(0, 0);
  const a = rad(p.angle);
  const tip: [number, number] = [lx + p.v0 * Math.cos(a) * f.arm, ly - p.v0 * Math.sin(a) * f.arm];
  const ledge = fr.px(fr.view.x0, 0)[0];
  const speed = Math.hypot(s.v[0], s.v[1]);
  return (
    <>
      <Ground fr={fr} />
      {p.h > 0 && <rect className="sim-ledge" x={ledge} y={ly} width={Math.max(0, lx - ledge)} height={Math.max(0, gy - ly)} />}
      <Paths fig={f} at={at} />
      <Strobe fig={f} at={at} />
      {f.handles && (
        <>
          <line className="sim-launch" x1={lx} y1={ly} x2={tip[0]} y2={tip[1]} markerEnd={`url(#${f.id}-v)`} />
          <Grab
            fig={f}
            label={`Launch arrow: ${fmt(p.v0, 'm/s')} at ${fmt(p.angle, '°')}. Drag to change, arrow keys for the angle.`}
            className="sim-handle"
            onMove={(w) => {
              const [px, py] = fr.px(w.x, w.y);
              const dx = (px - lx) / f.arm;
              const dy = (ly - py) / f.arm;
              return { v0: clamp(round(Math.hypot(dx, dy), 0.5), 0, 80), angle: clamp(Math.round(deg(Math.atan2(dy, dx))), -90, 90) };
            }}
            onKey={(dir, big) => ({ angle: clamp(p.angle + dir * (big ? 10 : 1), -90, 90) })}
          >
            <circle cx={tip[0]} cy={tip[1]} r={12} className="sim-handle-halo" />
            <circle cx={tip[0]} cy={tip[1]} r={6} className="sim-handle-dot" />
          </Grab>
        </>
      )}
      <Grab
        fig={f}
        label={`The ball. Click to measure it; drag up or down to launch from higher or lower (now ${fmt(p.h, 'm')}).`}
        className={`sim-body ${f.probe ? 'is-probed' : ''}`}
        onMove={(w) => ({ h: clamp(round(w.y, 0.5), 0, 200) })}
        onKey={(dir, big) => ({ h: clamp(p.h + dir * (big ? 5 : 0.5), 0, 200) })}
        onClick={f.onProbe}
      >
        <circle cx={bx} cy={by} r={14} className="sim-hit" />
        <circle cx={bx} cy={by} r={8} className="sim-ball" />
      </Grab>
      {f.probe && (
        <>
          <Vec id={f.id} kind="vx" x={bx} y={by} dx={s.v[0] * f.arm} dy={0} dash />
          <Vec id={f.id} kind="vy" x={bx} y={by} dx={0} dy={-s.v[1] * f.arm} dash />
          <Vec id={f.id} kind="v" x={bx} y={by} dx={s.v[0] * f.arm} dy={-s.v[1] * f.arm} />
          <Tag x={bx + 12} y={by - 12} lines={[`v = ${fmt(speed, 'm/s')}`, `x = ${fmt(s.q[0], 'm')}`, `y = ${fmt(s.q[1], 'm')}`]} />
        </>
      )}
    </>
  );
}

function projectileView(p: Params, run: Run): View {
  let x0 = 0;
  let x1 = 0;
  let y1 = p.h;
  for (const s of run.samples) {
    x0 = Math.min(x0, s.q[0]);
    x1 = Math.max(x1, s.q[0]);
    y1 = Math.max(y1, s.q[1]);
  }
  const v = pad({ x0, x1, y0: 0, y1 }, 0.1, 2);
  // The ground sits at the bottom, with a strip of it showing.
  return { ...v, y0: -(v.y1 - v.y0) * 0.06, y1: v.y1 - v.y0 };
}

// ─── Ramp ────────────────────────────────────────────────────────────

/** Top of the ramp at the left; the bottom corner at (0, 0), where the floor carries on. */
function RampFig(f: FigProps) {
  const { p, s, fr } = f;
  const θ = rad(p.angle);
  const top = { x: -p.L * Math.cos(θ), y: p.L * Math.sin(θ) };
  const along = (d: number) => ({ x: top.x + d * Math.cos(θ), y: top.y - d * Math.sin(θ) });
  const [tx, ty] = fr.px(top.x, top.y);
  const [bx, by] = fr.px(0, 0);
  const [cx] = fr.px(top.x, 0);
  const size = 26;
  const centre = (d: number): [number, number] => {
    const q = along(Math.min(d, p.L));
    const [x, y] = fr.px(q.x, q.y);
    return [x + Math.sin(θ) * (size / 2), y - Math.cos(θ) * (size / 2)];
  };
  const [kx, ky] = centre(s.q[0]);
  const arc = 30;
  const dir = { x: Math.cos(θ), y: Math.sin(θ) };
  return (
    <>
      <Ground fr={fr} />
      <polygon className="sim-ramp" points={`${tx},${ty} ${bx},${by} ${cx},${by}`} />
      <path className="sim-angle" d={`M${bx - arc},${by} A${arc},${arc} 0 0 1 ${bx - arc * Math.cos(θ)},${by - arc * Math.sin(θ)}`} />
      <text className="sim-angle-label" x={bx - arc - 8} y={by - 10} textAnchor="end">
        {fmt(p.angle, '°')}
      </text>
      <Strobe fig={f} at={(x) => centre(x.q[0])} r={3} />
      <g transform={`translate(${kx.toFixed(1)},${ky.toFixed(1)}) rotate(${p.angle})`}>
        <Grab
          fig={f}
          label={`The block. Click to measure it; drag it along the ramp to start it lower (now ${fmt(p.s0, 'm')} down).`}
          className={`sim-body ${f.probe ? 'is-probed' : ''}`}
          onMove={(w) => ({ s0: clamp(round((w.x - top.x) * Math.cos(θ) - (w.y - top.y) * Math.sin(θ), 0.1), 0, Math.max(0, p.L - 0.1)) })}
          onKey={(d, big) => ({ s0: clamp(p.s0 + d * (big ? 1 : 0.1), 0, Math.max(0, p.L - 0.1)) })}
          onClick={f.onProbe}
        >
          <rect x={-size / 2 - 4} y={-size / 2 - 4} width={size + 8} height={size + 8} className="sim-hit" />
          <rect x={-size / 2} y={-size / 2} width={size} height={size} rx={3} className="sim-block" />
        </Grab>
      </g>
      {f.handles && (
        <Grab
          fig={f}
          label={`Ramp angle ${fmt(p.angle, '°')}. Drag the top corner, or use the arrow keys.`}
          className="sim-handle"
          onMove={(w) => ({ angle: clamp(Math.round(deg(Math.atan2(w.y, -w.x))), 1, 85) })}
          onKey={(d, big) => ({ angle: clamp(p.angle + d * (big ? 5 : 1), 1, 85) })}
        >
          <circle cx={tx} cy={ty} r={12} className="sim-handle-halo" />
          <circle cx={tx} cy={ty} r={6} className="sim-handle-dot" />
        </Grab>
      )}
      {f.probe && (
        <>
          <Vec id={f.id} kind="v" x={kx} y={ky} dx={dir.x * s.v[0] * f.arm} dy={dir.y * s.v[0] * f.arm} />
          <Tag x={kx + 16} y={ky - 18} lines={[`v = ${fmt(s.v[0], 'm/s')}`, `down ${fmt(s.q[0] - Math.min(p.s0, p.L - 0.01), 'm')}`]} />
        </>
      )}
    </>
  );
}

function rampView(p: Params): View {
  const θ = rad(p.angle);
  const w = p.L * Math.cos(θ);
  const h = p.L * Math.sin(θ);
  const v = pad({ x0: -w, x1: Math.max(0.3 * p.L, 0.5), y0: 0, y1: h }, 0.1, 1);
  return { ...v, y0: -(v.y1 - v.y0) * 0.06 };
}

// ─── Spring ──────────────────────────────────────────────────────────

/** The wall sits far enough left that the spring never squashes flat. */
const wallAt = (p: Params) => -(Math.max(Math.abs(p.A), 0.2) + 0.45);

function SpringFig(f: FigProps) {
  const { p, s, fr } = f;
  const size = 30;
  const [, gy] = fr.px(0, 0);
  const [wx] = fr.px(wallAt(p), 0);
  const [kx] = fr.px(s.q[0], 0);
  const [zx] = fr.px(0, 0);
  const [ax] = fr.px(p.A, 0);
  const cy = gy - size / 2;
  // The spring: a zigzag from the wall to the block's left side.
  const left = kx - size / 2;
  const coils = 12;
  const pts = [`${wx},${cy}`, `${wx + 8},${cy}`];
  for (let i = 1; i < coils * 2; i++) pts.push(`${(wx + 8 + ((left - 8 - wx - 8) * i) / (coils * 2)).toFixed(1)},${cy + (i % 2 ? -8 : 8)}`);
  pts.push(`${left - 8},${cy}`, `${left},${cy}`);
  const accel = (-p.k * s.q[0] - p.b * s.v[0]) / p.m;
  return (
    <>
      <Ground fr={fr} />
      <rect className="sim-wall" x={wx - 10} y={gy - 70} width={10} height={70} />
      <line className="sim-mark" x1={zx} y1={gy - 56} x2={zx} y2={gy + 14} />
      <text className="sim-mark-label" x={zx + 4} y={gy + 14}>
        x = 0
      </text>
      {Math.abs(p.A) > 0.005 && <line className="sim-mark is-start" x1={ax} y1={gy - 48} x2={ax} y2={gy} />}
      <polyline className="sim-spring" points={pts.join(' ')} />
      <Grab
        fig={f}
        label={`The mass. Click to measure it; drag it sideways to pull the spring out (now ${fmt(p.A, 'm')}).`}
        className={`sim-body ${f.probe ? 'is-probed' : ''}`}
        onMove={(w) => ({ A: clamp(round(w.x, 0.01), -1, 1) })}
        onKey={(d, big) => ({ A: clamp(p.A + d * (big ? 0.1 : 0.01), -1, 1) })}
        onClick={f.onProbe}
      >
        <rect x={kx - size / 2 - 4} y={gy - size - 4} width={size + 8} height={size + 8} className="sim-hit" />
        <rect x={kx - size / 2} y={gy - size} width={size} height={size} rx={4} className="sim-block" />
      </Grab>
      {f.probe && (
        <>
          <Vec id={f.id} kind="v" x={kx} y={gy - size - 8} dx={s.v[0] * f.arm} dy={0} />
          <Vec id={f.id} kind="a" x={kx} y={gy + 10} dx={accel * f.arm * 0.25} dy={0} />
          <Tag x={kx + 18} y={gy - size - 14} lines={[`x = ${fmt(s.q[0], 'm')}`, `v = ${fmt(s.v[0], 'm/s')}`]} />
        </>
      )}
    </>
  );
}

function springView(p: Params): View {
  const v = pad({ x0: wallAt(p) - 0.05, x1: Math.max(Math.abs(p.A), 0.2) + 0.25, y0: 0, y1: 0.3 }, 0.04, 0.5);
  return { ...v, y0: -0.12 * (v.y1 - v.y0) };
}

// ─── Pendulum ────────────────────────────────────────────────────────

function PendulumFig(f: FigProps) {
  const { p, s, fr } = f;
  const at = (x: SimState) => fr.px(p.L * Math.sin(x.q[0]), -p.L * Math.cos(x.q[0]));
  const [ox, oy] = fr.px(0, 0);
  const [bx, by] = at(s);
  const r0 = Math.max(18, Math.min(64, p.L * fr.scale * 0.35));
  const a0 = rad(p.angle);
  const ω = s.v[0];
  const tan = { x: Math.cos(s.q[0]), y: -Math.sin(s.q[0]) };
  return (
    <>
      <line className="sim-ceiling" x1={ox - 34} y1={oy} x2={ox + 34} y2={oy} />
      <line className="sim-mark" x1={ox} y1={oy} x2={ox} y2={oy + p.L * fr.scale + 14} />
      {Math.abs(p.angle) >= 1 && (
        <>
          <path className="sim-angle" d={`M${ox},${oy + r0} A${r0},${r0} 0 ${Math.abs(p.angle) > 180 ? 1 : 0} ${p.angle > 0 ? 0 : 1} ${ox + r0 * Math.sin(a0)},${oy + r0 * Math.cos(a0)}`} />
          <text className="sim-angle-label" x={ox + (r0 + 12) * Math.sin(a0 / 2)} y={oy + (r0 + 12) * Math.cos(a0 / 2) + 4} textAnchor={p.angle > 0 ? 'start' : 'end'}>
            {fmt(p.angle, '°')}
          </text>
        </>
      )}
      <Strobe fig={f} at={at} r={5} every={48} keep={10} />
      <line className="sim-string" x1={ox} y1={oy} x2={bx} y2={by} />
      <circle cx={ox} cy={oy} r={3} className="sim-pivot" />
      <Grab
        fig={f}
        label={`The bob. Click to measure it; drag it to pull it back further (now ${fmt(p.angle, '°')}).`}
        className={`sim-body ${f.probe ? 'is-probed' : ''}`}
        onMove={(w) => ({ angle: clamp(Math.round(deg(Math.atan2(w.x, -w.y))), -170, 170) })}
        onKey={(d, big) => ({ angle: clamp(p.angle + d * (big ? 10 : 1), -170, 170) })}
        onClick={f.onProbe}
      >
        <circle cx={bx} cy={by} r={16} className="sim-hit" />
        <circle cx={bx} cy={by} r={10} className="sim-ball" />
      </Grab>
      {f.probe && (
        <>
          <Vec id={f.id} kind="v" x={bx} y={by} dx={tan.x * ω * p.L * f.arm} dy={tan.y * ω * p.L * f.arm} />
          <Tag x={bx + 14} y={by - 14} lines={[`θ = ${fmt(deg(s.q[0]), '°')}`, `v = ${fmt(Math.abs(ω) * p.L, 'm/s')}`]} />
        </>
      )}
    </>
  );
}

function pendulumView(p: Params): View {
  const up = Math.abs(p.angle) > 90 ? -p.L * Math.cos(rad(p.angle)) : 0;
  return pad({ x0: -p.L, x1: p.L, y0: -p.L, y1: Math.max(up, 0.05 * p.L) }, 0.12, 0.2);
}

export const FIGURES: Record<SceneId, { view: (p: Params, run: Run) => View; Draw: (f: FigProps) => JSX.Element; arm: (p: Params, fr: Frame) => number }> = {
  // The launch arrow is about 70 px long, whatever the speed.
  projectile: { view: projectileView, Draw: ProjectileFig, arm: (p) => 70 / Math.max(p.v0, 2) },
  ramp: { view: (p) => rampView(p), Draw: RampFig, arm: (_p, fr) => clamp(fr.scale * 0.3, 4, 30) },
  spring: { view: (p) => springView(p), Draw: SpringFig, arm: (p) => 60 / Math.max(0.05, Math.abs(p.A) * Math.sqrt(p.k / p.m)) },
  pendulum: { view: (p) => pendulumView(p), Draw: PendulumFig, arm: (p) => 60 / Math.max(0.2, Math.sqrt(2 * p.g * p.L * (1 - Math.cos(rad(p.angle))))) },
};
