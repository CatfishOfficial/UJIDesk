import { useTidyLabels } from '../tidyLabels';
import { useId, type ReactNode } from 'react';
import { tickText, ticksOver } from '../figures';
import { ArrowDefs, DragHandle, PhysicsStage, Vec, fmtTime } from './PhysicsStage';
import { useSolver } from '../problem/solverContext';
import { suvatAll } from '../../../physics/kinematicsFeed';

/**
 * Kinematics figures that move, drawn to scale from the solved numbers (the
 * same scale across and up, so a flat shot looks flat). Each one plays the
 * motion on a PhysicsStage: pause it or drag the time slider to see any moment.
 */

/** Shows a length or speed (given in SI) in the unit the student picked. */
export interface Fmt {
  len: (si: number) => string;
  spd: (si: number) => string;
  /** The length unit, for axis titles. */
  unit: string;
  /** A length in that unit, as a number (for ticks). */
  toUnit: (si: number) => number;
}

const ticksFor = (lo: number, hi: number) => ticksOver(lo, hi, 4);

const finite = (...n: number[]) => n.every(Number.isFinite);
const key = (o: Record<string, number>) => Object.entries(o).map(([k, v]) => `${k}${Number(v.toPrecision(6))}`).join('|');

type Kind = 'v' | 'vx' | 'vy' | 'a';

/** Vector key: what each arrow colour means. */
function VecKey({ id, x, y, items }: { id: string; x: number; y: number; items: { kind: Kind; label: ReactNode }[] }) {
  return (
    <g className="pstage-key" transform={`translate(${x},${y})`}>
      {items.map((it, i) => (
        <g key={it.kind} transform={`translate(0,${i * 13})`}>
          <line x1={0} y1={0} x2={14} y2={0} className={`pstage-vec is-${it.kind}`} markerEnd={`url(#${id}-${it.kind})`} />
          <text x={19} y={3.5} className="fig-tick">
            {it.label}
          </text>
        </g>
      ))}
    </g>
  );
}

// ─── Projectile ────────────────────────────────────────────────────────

/** A ball flying its path, with its velocity and the velocity's parts; drag the launch arrow to change the angle. */
export function ProjectileStage({ si, fmt, range, top }: { si: Record<string, number>; fmt: Fmt; range: string; top: string }) {
  const id = useId().replace(/:/g, '');
  const svg = useTidyLabels(key(si) + fmt.unit);
  const solver = useSolver();
  const { v_x: vx, v_y: vy, g, T } = si;
  const y0 = si.y_0 ?? 0;
  if (!finite(vx, vy, g, T) || T <= 0) return null;

  const at = (t: number) => ({ x: vx * t, y: Math.max(0, y0 + vy * t - 0.5 * g * t * t) });
  const tPeak = Math.min(Math.max(vy / g, 0), T);
  const maxX = Math.max(fmt.toUnit(vx * T), 1e-9);
  const maxY = Math.max(fmt.toUnit(at(tPeak).y), fmt.toUnit(y0), 1e-9);
  const W = 300;
  const left = 34;
  const right = 14;
  const s = Math.min((W - left - right) / maxX, 170 / maxY);
  const plotH = Math.max(maxY * s, 24);
  const top0 = 26;
  const H = top0 + plotH + 34;
  const X = (xSI: number) => left + fmt.toUnit(xSI) * s;
  const Y = (ySI: number) => top0 + plotH - fmt.toUnit(ySI) * s;
  const path = (t1: number, n = 48) =>
    Array.from({ length: n + 1 }, (_, i) => at((t1 * i) / n))
      .map((p, i) => `${i ? 'L' : 'M'}${X(p.x).toFixed(1)},${Y(p.y).toFixed(1)}`)
      .join(' ');
  const full = path(T);
  const peak = at(tPeak);
  const xt = ticksFor(0, maxX);
  const yt = maxY * s > 40 ? ticksFor(0, maxY) : [0];
  const v0 = Math.hypot(vx, vy) || 1;
  const k = 40 / v0;
  const theta = Math.atan2(vy, vx);
  const launch = { x: X(0), y: Y(y0) };
  const tip = { x: launch.x + Math.cos(theta) * 44, y: launch.y - Math.sin(theta) * 44 };
  const setAngle = (deg: number) => solver?.resolve({ angle: String(Math.min(90, Math.max(0, Math.round(deg)))) });
  const deg = Math.round((theta * 180) / Math.PI);

  return (
    <PhysicsStage
      duration={T}
      label="The flight, over time"
      replayKey={key({ vx, vy, g, y0 })}
      readouts={(t) => {
        const p = at(t);
        return [
          { label: 'across x', value: fmt.len(p.x) },
          { label: 'height y', value: fmt.len(p.y) },
          { label: 'vₓ', value: fmt.spd(vx) },
          { label: <>v<sub>y</sub></>, value: fmt.spd(vy - g * t) },
        ];
      }}
    >
      {(t) => {
        const p = at(t);
        const bx = X(p.x);
        const by = Y(p.y);
        const vyt = vy - g * t;
        return (
          <svg ref={svg} className="fig fig-projectile" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Path of the projectile: lands ${range} away, ${top} at the highest point. At ${fmtTime(t)} it is ${fmt.len(p.x)} across and ${fmt.len(p.y)} up.`}>
            <ArrowDefs id={id} />
            <line x1={left} y1={Y(0)} x2={W - right + 6} y2={Y(0)} className="fig-axis" />
            <line x1={left} y1={Y(0)} x2={left} y2={top0 - 6} className="fig-axis" />
            {xt.map((v) => (
              <g key={`x${v}`}>
                <line x1={left + v * s} y1={Y(0)} x2={left + v * s} y2={Y(0) + 4} className="fig-axis" />
                <text x={left + v * s} y={Y(0) + 14} textAnchor="middle" className="fig-tick">
                  {tickText(v, xt)}
                </text>
              </g>
            ))}
            {yt.map((v) => (
              <text key={`y${v}`} x={left - 5} y={top0 + plotH - v * s + 3} textAnchor="end" className="fig-tick">
                {tickText(v, yt)}
              </text>
            ))}
            <text x={W - right + 4} y={H - 4} textAnchor="end" className="fig-tick is-name">
              distance ({fmt.unit})
            </text>
            <text x={4} y={12} className="fig-tick is-name">
              height ({fmt.unit})
            </text>
            <line x1={X(peak.x)} y1={Y(peak.y)} x2={X(peak.x)} y2={Y(0)} className="fig-guide" />
            <path d={full} className="fig-path pstage-future" />
            <path d={path(t, 40)} className="fig-path" />
            <circle cx={launch.x} cy={launch.y} r={3} className="fig-dot" />
            <circle cx={X(vx * T)} cy={Y(0)} r={3} className="fig-dot" />
            {/* Highest right at the start: beside the axis's name, not on it. */}
            <text x={X(peak.x) < 92 && Y(peak.y) < 40 ? 64 : X(peak.x)} y={Math.max(12, Y(peak.y) - (X(peak.x) < 92 ? 12 : 7))} textAnchor={X(peak.x) < 92 && Y(peak.y) < 40 ? 'start' : 'middle'} className="fig-label">
              H = {top}
            </text>
            <text x={Math.min(X(vx * T), W - right)} y={Y(0) - 6} textAnchor="end" className="fig-label">
              R = {range}
            </text>
            {/* Velocity and its parts, at the ball. */}
            <Vec id={id} kind="vx" x={bx} y={by} dx={vx * k} dy={0} dash />
            <Vec id={id} kind="vy" x={bx} y={by} dx={0} dy={-vyt * k} dash />
            <Vec id={id} kind="v" x={bx} y={by} dx={vx * k} dy={-vyt * k} />
            <circle cx={bx} cy={by} r={5} className="fig-ball" />
            <VecKey id={id} x={W - 46} y={8} items={[{ kind: 'v', label: 'v' }, { kind: 'vx', label: 'vₓ' }, { kind: 'vy', label: <>v<tspan baselineShift="sub" fontSize="8">y</tspan></> }]} />
            {solver && (
              <>
                <line x1={launch.x} y1={launch.y} x2={tip.x} y2={tip.y} className="pstage-launch" />
                <text x={tip.x + 9} y={tip.y + 4} className="fig-tick is-name">
                  {deg}°
                </text>
                <DragHandle
                  svg={svg}
                  x={tip.x}
                  y={tip.y}
                  label={`Launch angle, ${deg} degrees. Drag or use arrow keys to change it`}
                  onDrag={(q) => setAngle((Math.atan2(launch.y - q.y, q.x - launch.x) * 180) / Math.PI)}
                  onKey={(dir, big) => setAngle(deg + dir * (big ? 10 : 1))}
                />
              </>
            )}
          </svg>
        );
      }}
    </PhysicsStage>
  );
}

// ─── Constant acceleration on a straight track ─────────────────────────

/** A cart on a track, with ghosts at equal times (the gaps grow when it speeds up), and its v and a. */
export function LineStage({ si, fmt }: { si: Record<string, number>; fmt: Fmt }) {
  const id = useId().replace(/:/g, '');
  const m = suvatAll(si);
  if (!m) return null;
  const { v0, a, t: T } = m;
  const x = (t: number) => v0 * t + 0.5 * a * t * t;
  const v = (t: number) => v0 + a * t;
  const samples = Array.from({ length: 65 }, (_, i) => x((T * i) / 64));
  const lo = Math.min(0, ...samples);
  const hi = Math.max(0, ...samples);
  const W = 300;
  const pad = 22;
  const s = (W - 2 * pad) / (fmt.toUnit(hi - lo) || 1);
  const X = (xSI: number) => pad + fmt.toUnit(xSI - lo) * s;
  const trackY = 62;
  const H = 104;
  const vMax = Math.max(Math.abs(v0), Math.abs(v(T)), 1e-9);
  const kv = 38 / vMax;
  const ticks = ticksFor(fmt.toUnit(lo), fmt.toUnit(hi));
  const ghosts = Array.from({ length: 9 }, (_, i) => (T * i) / 8);
  const accel = Math.abs(a) > 1e-12;
  return (
    <PhysicsStage
      duration={T}
      label="The motion, over time"
      replayKey={key({ v0, a, T })}
      readouts={(t) => [
        { label: 'position x', value: fmt.len(x(t)) },
        { label: 'velocity v', value: fmt.spd(v(t)) },
        { label: 'acceleration a', value: `${Number(a.toPrecision(3))} m/s²`.replace('-', '−') },
      ]}
    >
      {(t) => {
        const cx = X(x(t));
        return (
          <svg className="fig fig-track" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`At ${fmtTime(t)} it is at ${fmt.len(x(t))}, moving at ${fmt.spd(v(t))}.`}>
            <ArrowDefs id={id} />
            <line x1={pad - 10} y1={trackY + 9} x2={W - pad + 10} y2={trackY + 9} className="fig-axis" />
            {ticks.map((v2) => (
              <g key={v2}>
                <line x1={pad + (v2 - fmt.toUnit(lo)) * s} y1={trackY + 9} x2={pad + (v2 - fmt.toUnit(lo)) * s} y2={trackY + 13} className="fig-axis" />
                <text x={pad + (v2 - fmt.toUnit(lo)) * s} y={trackY + 24} textAnchor="middle" className="fig-tick">
                  {tickText(v2, ticks)}
                </text>
              </g>
            ))}
            <text x={W - 4} y={H - 3} textAnchor="end" className="fig-tick">
              position ({fmt.unit})
            </text>
            {ghosts.map((g2, i) => (
              <circle key={i} cx={X(x(g2))} cy={trackY} r={3} className={`pstage-ghost ${g2 <= t + 1e-9 ? 'is-past' : ''}`} />
            ))}
            <rect x={cx - 11} y={trackY - 8} width={22} height={13} rx={4} className="pstage-cart" />
            <circle cx={cx - 6} cy={trackY + 6} r={2.6} className="pstage-wheel" />
            <circle cx={cx + 6} cy={trackY + 6} r={2.6} className="pstage-wheel" />
            <Vec id={id} kind="v" x={cx} y={trackY - 16} dx={v(t) * kv} dy={0} />
            {accel && <Vec id={id} kind="a" x={cx} y={trackY - 28} dx={Math.sign(a) * 22} dy={0} />}
            <VecKey id={id} x={8} y={8} items={accel ? [{ kind: 'v', label: 'velocity' }, { kind: 'a', label: 'acceleration' }] : [{ kind: 'v', label: 'velocity' }]} />
          </svg>
        );
      }}
    </PhysicsStage>
  );
}

// ─── Free fall ─────────────────────────────────────────────────────────

/** A ball dropped from a ledge, ghosts at equal times, a height ruler, and its speed growing. */
export function FallStage({ si, fmt }: { si: Record<string, number>; fmt: Fmt }) {
  const id = useId().replace(/:/g, '');
  const { h, t: T, g } = si;
  const v0 = si.v_0 ?? 0;
  if (!finite(h, T, g) || T <= 0 || h <= 0) return null;
  const height = (t: number) => Math.max(0, h - v0 * t - 0.5 * g * t * t);
  const speed = (t: number) => v0 + g * t;
  const W = 300;
  const top0 = 22;
  const plotH = 150;
  const H = top0 + plotH + 20;
  const s = plotH / fmt.toUnit(h);
  const Y = (ySI: number) => top0 + plotH - fmt.toUnit(ySI) * s;
  const bx = 170;
  const k = 46 / Math.max(speed(T), 1e-9);
  const ticks = ticksFor(0, fmt.toUnit(h));
  const ghosts = Array.from({ length: 7 }, (_, i) => (T * i) / 6);
  return (
    <PhysicsStage
      duration={T}
      label="The fall, over time"
      replayKey={key({ h, v0, g })}
      readouts={(t) => [
        { label: 'height', value: fmt.len(height(t)) },
        { label: 'fallen', value: fmt.len(h - height(t)) },
        { label: 'speed', value: fmt.spd(speed(t)) },
      ]}
    >
      {(t) => (
        <svg className="fig fig-fall" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`At ${fmtTime(t)} it is ${fmt.len(height(t))} above the ground, falling at ${fmt.spd(speed(t))}.`}>
          <ArrowDefs id={id} />
          <line x1={20} y1={Y(0)} x2={W - 20} y2={Y(0)} className="fig-axis" />
          <rect x={bx - 60} y={Y(h) + 6} width={44} height={Math.max(0, Y(0) - Y(h) - 6)} className="pstage-ledge" />
          <line x1={58} y1={Y(0)} x2={58} y2={Y(h)} className="fig-axis" />
          {ticks.map((v2) => (
            <g key={v2}>
              <line x1={54} y1={Y(0) - v2 * s} x2={58} y2={Y(0) - v2 * s} className="fig-axis" />
              <text x={50} y={Y(0) - v2 * s + 3} textAnchor="end" className="fig-tick">
                {tickText(v2, ticks)}
              </text>
            </g>
          ))}
          <text x={8} y={11} className="fig-tick">
            height ({fmt.unit})
          </text>
          {ghosts.map((g2, i) => (
            <circle key={i} cx={bx} cy={Y(height(g2))} r={3} className={`pstage-ghost ${g2 <= t + 1e-9 ? 'is-past' : ''}`} />
          ))}
          <Vec id={id} kind="v" x={bx + 14} y={Y(height(t))} dx={0} dy={speed(t) * k} />
          <circle cx={bx} cy={Y(height(t))} r={6} className="fig-ball" />
          <text x={bx + 22} y={Y(height(t)) + 4} className="fig-label">
            {fmt.len(height(t))}
          </text>
          <VecKey id={id} x={W - 70} y={8} items={[{ kind: 'v', label: 'velocity' }]} />
        </svg>
      )}
    </PhysicsStage>
  );
}

// ─── River crossing ────────────────────────────────────────────────────

/**
 * A boat aimed straight across, carried downstream as it goes. The path it
 * takes is the same shape as its velocity triangle, so the figure shows both.
 */
export function RiverStage({ si, fmt, labels }: { si: Record<string, number>; fmt: Fmt; labels: { across: string; down: string; speed: string; angle: string } }) {
  const id = useId().replace(/:/g, '');
  const { w: width, x: drift, v_b: vb, v_c: vc, t: T } = si;
  if (!finite(width, drift, vb, vc, T) || !(width > 0) || T <= 0) return null;
  const W = 300;
  const s = Math.min(150 / width, 200 / Math.max(drift, 1e-9));
  const h = width * s;
  const top0 = 26;
  const H = top0 + h + 30;
  const x0 = 46;
  const yBank = top0 + h;
  const x1 = x0 + drift * s;
  const kv = 30 / Math.max(vb, vc, 1e-9);
  return (
    <PhysicsStage
      duration={T}
      label="The crossing, over time"
      replayKey={key({ width, vb, vc })}
      readouts={(t) => [
        { label: 'across', value: fmt.len(vb * t) },
        { label: 'downstream', value: fmt.len(vc * t) },
      ]}
    >
      {(t) => {
        const bx = x0 + vc * t * s;
        const by = yBank - vb * t * s;
        return (
          <svg className="fig fig-river" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`River crossing: ${labels.across} across, carried ${labels.down} downstream at ${labels.speed}. At ${fmtTime(t)} the boat is ${fmt.len(vb * t)} across.`}>
            <ArrowDefs id={id} />
            <rect x={8} y={top0} width={W - 16} height={h} className="fig-water" />
            <line x1={8} y1={top0} x2={W - 8} y2={top0} className="fig-axis" />
            <line x1={8} y1={yBank} x2={W - 8} y2={yBank} className="fig-axis" />
            <text x={W - 10} y={top0 + h / 2 + 4} textAnchor="end" className="fig-tick">
              current →
            </text>
            <line x1={x0} y1={yBank} x2={x0} y2={top0} className="fig-guide" />
            <line x1={x0} y1={top0} x2={x1} y2={top0} className="fig-line" />
            <line x1={x0} y1={yBank} x2={x1} y2={top0} className="fig-path pstage-future" />
            <line x1={x0} y1={yBank} x2={bx} y2={by} className="fig-path" />
            <circle cx={x0} cy={yBank} r={3} className="fig-dot" />
            <circle cx={x1} cy={top0} r={3} className="fig-dot" />
            <text x={x0 - 6} y={top0 + h / 2 + 4} textAnchor="end" className="fig-label">
              {labels.across}
            </text>
            <text x={(x0 + x1) / 2} y={top0 - 8} textAnchor="middle" className="fig-label">
              {labels.down}
            </text>
            <text x={(x0 + x1) / 2 + 8} y={top0 + h / 2 + 18} className="fig-label is-unknown">
              {labels.speed}
            </text>
            <text x={x0 + 12} y={yBank - 4} className="fig-tick">
              {labels.angle}
            </text>
            <Vec id={id} kind="vy" x={bx} y={by} dx={0} dy={-vb * kv} dash />
            <Vec id={id} kind="vx" x={bx} y={by} dx={vc * kv} dy={0} dash />
            <Vec id={id} kind="v" x={bx} y={by} dx={vc * kv} dy={-vb * kv} />
            <path d={`M${bx - 5},${by + 4} L${bx + 5},${by + 4} L${bx},${by - 7} z`} className="pstage-boat" />
          </svg>
        );
      }}
    </PhysicsStage>
  );
}
