import { useId, useRef, type ReactNode } from 'react';
import { ArrowDefs, DragHandle, PhysicsStage, Vec, fmtTime } from './PhysicsStage';
import { useSolver } from '../problem/solverContext';
import { shapeK } from '../../../physics/topics/rotation';
import type { TopicOk } from '../../../physics/topic';

/**
 * Figures for the mechanics topics (physics/topics), drawn from the solved
 * numbers. Things that move play on a PhysicsStage (pause or scrub to see any
 * moment); the rest are still pictures. Arrow colours match Kinematics: the
 * velocity is the accent colour, and forces each get their own.
 */

const W = 300;
const finite = (...n: (number | undefined)[]) => n.every((x) => x !== undefined && Number.isFinite(x));
const n3 = (x: number) => (Math.abs(x) < 1e-9 ? 0 : Number(x.toPrecision(3)));
const show = (x: number, unit: string) => `${String(n3(x)).replace('-', '−')}${unit ? ` ${unit}` : ''}`;
const key = (o: Record<string, number | string | undefined>) => Object.entries(o).map(([k, v]) => `${k}${typeof v === 'number' ? Number(v.toPrecision(6)) : v}`).join('|');
const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));
const still = (r: TopicOk) => !!r.verdict && /stays put/.test(r.verdict);

/** Arrow lengths for a set of forces: the biggest is `max` px. */
const scaler = (forces: number[], max = 46) => {
  const big = Math.max(...forces.map(Math.abs).filter(Number.isFinite), 1e-9);
  return (f: number) => (f / big) * max;
};

function Label({ x, y, children, anchor = 'start', className = 'fig-tick' }: { x: number; y: number; children: ReactNode; anchor?: 'start' | 'middle' | 'end'; className?: string }) {
  return (
    <text x={x} y={y} textAnchor={anchor} className={className}>
      {children}
    </text>
  );
}

// ─── Forces ────────────────────────────────────────────────────────────

/** A block sliding down a ramp, with its weight, the normal force and friction. Drag the top to change the angle. */
function RampStage({ r }: { r: TopicOk }) {
  const id = useId().replace(/:/g, '');
  const svg = useRef<SVGSVGElement>(null);
  const solver = useSolver();
  const { θ: th, a = 0, N, f = 0, m, g } = r.si;
  if (!finite(th, N, m, g)) return null;
  const moves = !still(r) && a > 0;
  const T = moves ? (finite(r.si.t) && r.si.t > 0 ? r.si.t : 2.5) : 1;
  const H = 200;
  const ground = 168;
  const right = W - 24;
  const B = Math.min(230, 130 / Math.max(Math.tan(th), 1e-6));
  const topPt = { x: right - B, y: ground - B * Math.tan(th) };
  const len = Math.hypot(B, B * Math.tan(th));
  const ux = Math.cos(th);
  const uy = Math.sin(th);
  const k = scaler([m * g, N, f || r.si.f_max || 0]);
  const fr = moves ? f : (r.si.F_par ?? 0);
  const setAngle = (deg: number) => solver?.resolve({ angle: String(clamp(Math.round(deg), 1, 80)) });
  return (
    <PhysicsStage
      duration={T}
      label="The block on the ramp, over time"
      replayKey={key({ th, a, T })}
      readouts={(t) => [
        { label: 'down the ramp', value: show(0.5 * a * t * t * (moves ? 1 : 0), 'm') },
        { label: 'speed', value: show(moves ? a * t : 0, 'm/s') },
        { label: 'a', value: show(moves ? a : 0, 'm/s²') },
      ]}
    >
      {(t) => {
        const frac = moves ? clamp((t / T) ** 2, 0, 1) * 0.82 + 0.06 : 0.35;
        const cx = topPt.x + ux * len * frac;
        const cy = topPt.y + uy * len * frac;
        // The block's centre sits 11 px off the slope, on the side away from the ramp.
        const nx = -Math.sin(th);
        const ny = -Math.cos(th);
        const mx = cx + nx * 11;
        const my = cy + ny * 11;
        return (
          <svg ref={svg} className="fig fig-ramp" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`A ${show((th * 180) / Math.PI, '°')} ramp. ${moves ? `The block slides down with a = ${show(a, 'm/s²')}.` : 'The block stays put.'} At ${fmtTime(t)}.`}>
            <ArrowDefs id={id} />
            <polygon points={`${topPt.x},${topPt.y} ${right},${ground} ${topPt.x},${ground}`} className="pstage-ledge" />
            <line x1={10} y1={ground} x2={W - 6} y2={ground} className="fig-axis" />
            <path d={`M${right - 30},${ground} A30,30 0 0,0 ${right - 30 * Math.cos(th)},${ground - 30 * Math.sin(th)}`} className="fig-arc" />
            <Label x={right - 40} y={ground - 6} anchor="end">
              {show((th * 180) / Math.PI, '°')}
            </Label>
            <g transform={`translate(${mx},${my}) rotate(${(th * 180) / Math.PI})`}>
              <rect x={-14} y={-11} width={28} height={22} rx={3} className="pstage-cart" />
            </g>
            <Vec id={id} kind="vy" x={mx} y={my} dx={0} dy={k(m * g)} />
            <Vec id={id} kind="vx" x={mx} y={my} dx={nx * k(N)} dy={ny * k(N)} />
            <Vec id={id} kind="a" x={mx} y={my} dx={-ux * k(fr)} dy={-uy * k(fr)} />
            {moves && <Vec id={id} kind="v" x={mx} y={my} dx={ux * 40 * (t / T)} dy={uy * 40 * (t / T)} />}
            <g className="pstage-key" transform="translate(12,16)">
              <ForceKey id={id} items={[['vy', 'weight'], ['vx', 'normal'], ['a', 'friction'], ...(moves ? [['v', 'velocity'] as [Kind, string]] : [])]} />
            </g>
            <DragHandle
              svg={svg}
              x={topPt.x}
              y={topPt.y}
              label={`Ramp angle, ${Math.round((th * 180) / Math.PI)}°`}
              onDrag={(p) => setAngle((Math.atan2(ground - p.y, right - p.x) * 180) / Math.PI)}
              onKey={(dir, big) => setAngle((th * 180) / Math.PI + dir * (big ? 5 : 1))}
            />
          </svg>
        );
      }}
    </PhysicsStage>
  );
}

type Kind = 'v' | 'vx' | 'vy' | 'a';
function ForceKey({ id, items }: { id: string; items: [Kind, string][] }) {
  return (
    <>
      {items.map(([kind, label], i) => (
        <g key={kind} transform={`translate(${i * 66},0)`}>
          <line x1={0} y1={0} x2={13} y2={0} className={`pstage-vec is-${kind}`} markerEnd={`url(#${id}-${kind})`} />
          <text x={17} y={3.5} className="fig-tick">
            {label}
          </text>
        </g>
      ))}
    </>
  );
}

/** A box pushed along the floor: the push, friction, and the box speeding up. */
function FloorStage({ r }: { r: TopicOk }) {
  const id = useId().replace(/:/g, '');
  const { a = 0, m } = r.si;
  const F = r.si.F ?? r.si.F_net ?? 0;
  if (!finite(a, m)) return null;
  const moves = !still(r) && Math.abs(a) > 1e-9;
  const T = moves ? 2.5 : 1;
  const H = 120;
  const floor = 86;
  const span = W - 90;
  const dir = a >= 0 ? 1 : -1;
  const startX = dir > 0 ? 40 : W - 40;
  const friction = r.si.f ?? r.si.f_max ?? 0;
  const k = scaler([F, friction]);
  return (
    <PhysicsStage
      duration={T}
      label="The box, over time"
      replayKey={key({ a, F, T })}
      readouts={(t) => [
        { label: 'moved', value: show(moves ? 0.5 * a * t * t : 0, 'm') },
        { label: 'velocity', value: show(moves ? a * t : 0, 'm/s') },
        { label: 'a', value: show(moves ? a : 0, 'm/s²') },
      ]}
    >
      {(t) => {
        const x = startX + dir * span * (moves ? (t / T) ** 2 : 0);
        const y = floor - 13;
        return (
          <svg className="fig fig-floor" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`A ${show(m, 'kg')} box ${moves ? `speeding up at ${show(a, 'm/s²')}` : 'that stays put'}.`}>
            <ArrowDefs id={id} />
            <line x1={8} y1={floor} x2={W - 8} y2={floor} className="fig-axis" />
            {Array.from({ length: 14 }, (_, i) => (
              <line key={i} x1={14 + i * 21} y1={floor} x2={8 + i * 21} y2={floor + 6} className="fig-mark" />
            ))}
            <rect x={x - 16} y={y - 13} width={32} height={26} rx={3} className="pstage-cart" />
            <Label x={x} y={y + 3} anchor="middle" className="pstage-on-cart">
              {show(m, 'kg')}
            </Label>
            <Vec id={id} kind="vx" x={x - dir * 16 - dir * k(F)} y={y} dx={dir * k(F)} dy={0} />
            {friction > 0 && <Vec id={id} kind="a" x={x} y={floor - 2} dx={-dir * k(friction)} dy={0} />}
            {moves && <Vec id={id} kind="v" x={x} y={y - 22} dx={dir * 44 * (t / T)} dy={0} />}
            <g transform="translate(12,16)">
              <ForceKey id={id} items={[['vx', r.mode.id === 'newton' ? 'net force' : 'push'], ...(friction > 0 ? [['a', 'friction'] as [Kind, string]] : []), ...(moves ? [['v', 'velocity'] as [Kind, string]] : [])]} />
            </g>
          </svg>
        );
      }}
    </PhysicsStage>
  );
}

/** Two masses over a pulley: the heavier side goes down. */
function AtwoodStage({ r }: { r: TopicOk }) {
  const id = useId().replace(/:/g, '');
  const { a, m_1, m_2, T: tension } = r.si;
  if (!finite(a, m_1, m_2)) return null;
  const D = 2.5;
  const drop = 0.5 * Math.abs(a) * D * D;
  const px = (d: number) => (drop > 0 ? (d / drop) * 56 : 0);
  const H = 200;
  const cx = W / 2;
  const pr = 22;
  const size = (m: number) => 18 + 16 * Math.sqrt(m / Math.max(m_1, m_2));
  return (
    <PhysicsStage
      duration={D}
      label="The masses, over time"
      replayKey={key({ a, m_1, m_2 })}
      readouts={(t) => [
        { label: 'moved', value: show(0.5 * Math.abs(a) * t * t, 'm') },
        { label: 'speed', value: show(Math.abs(a) * t, 'm/s') },
        { label: 'tension', value: show(tension ?? 0, 'N') },
      ]}
    >
      {(t) => {
        const d = px(0.5 * a * t * t);
        const y1 = 100 - d;
        const y2 = 100 + d;
        const s1 = size(m_1);
        const s2 = size(m_2);
        return (
          <svg className="fig fig-atwood" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${show(m_1, 'kg')} and ${show(m_2, 'kg')} over a pulley. ${r.verdict ?? ''}`}>
            <ArrowDefs id={id} />
            <line x1={cx - 60} y1={12} x2={cx + 60} y2={12} className="fig-axis" />
            <line x1={cx} y1={12} x2={cx} y2={34} className="fig-line" />
            <circle cx={cx} cy={34} r={pr} className="pstage-ledge" />
            <circle cx={cx} cy={34} r={3} className="pstage-wheel" />
            <line x1={cx - pr} y1={34} x2={cx - pr} y2={y1 - s1 / 2} className="fig-line" />
            <line x1={cx + pr} y1={34} x2={cx + pr} y2={y2 - s2 / 2} className="fig-line" />
            <rect x={cx - pr - s1 / 2} y={y1 - s1 / 2} width={s1} height={s1} rx={3} className="pstage-cart" />
            <rect x={cx + pr - s2 / 2} y={y2 - s2 / 2} width={s2} height={s2} rx={3} className="pstage-cart" />
            <Label x={cx - pr} y={y1 + s1 / 2 + 12} anchor="middle">
              {show(m_1, 'kg')}
            </Label>
            <Label x={cx + pr} y={y2 + s2 / 2 + 12} anchor="middle">
              {show(m_2, 'kg')}
            </Label>
            {Math.abs(a) > 1e-9 && (
              <>
                <Vec id={id} kind="v" x={cx - pr - s1 / 2 - 14} y={y1 - 10} dx={0} dy={(a > 0 ? -1 : 1) * 36 * (t / D)} />
                <Vec id={id} kind="v" x={cx + pr + s2 / 2 + 14} y={y2 - 10 - 24} dx={0} dy={(a > 0 ? 1 : -1) * 36 * (t / D)} />
              </>
            )}
          </svg>
        );
      }}
    </PhysicsStage>
  );
}

/** You on a scale in an elevator: the scale reads more when it speeds up going up. */
function ElevatorFigure({ r }: { r: TopicOk }) {
  const id = useId().replace(/:/g, '');
  const { N, m, a = 0, g } = r.si;
  if (!finite(N, m, g)) return null;
  const k = scaler([N, m * g], 50);
  const H = 190;
  const cx = W / 2;
  return (
    <svg className="fig fig-elevator" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`The scale reads ${show(N, 'N')}. ${r.verdict ?? ''}`}>
      <ArrowDefs id={id} />
      <line x1={cx} y1={4} x2={cx} y2={22} className="fig-line" />
      <rect x={cx - 58} y={22} width={116} height={156} rx={6} className="pstage-ledge" />
      <rect x={cx - 26} y={156} width={52} height={10} rx={2} className="pstage-wheel" />
      <Label x={cx} y={176} anchor="middle">
        {show(N, 'N')}
      </Label>
      <rect x={cx - 13} y={100} width={26} height={56} rx={8} className="pstage-cart" />
      <circle cx={cx} cy={88} r={11} className="pstage-cart" />
      <Vec id={id} kind="vx" x={cx + 30} y={150} dx={0} dy={-k(N)} />
      <Vec id={id} kind="vy" x={cx - 30} y={110} dx={0} dy={k(m * g)} />
      <Label x={cx + 36} y={150 - k(N) / 2}>
        N
      </Label>
      <Label x={cx - 36} y={110 + k(m * g) / 2} anchor="end">
        mg
      </Label>
      {Math.abs(a) > 1e-9 && <Vec id={id} kind="a" x={cx + 80} y={100} dx={0} dy={a > 0 ? -34 : 34} />}
      {Math.abs(a) > 1e-9 && (
        <Label x={cx + 86} y={a > 0 ? 80 : 124}>
          a
        </Label>
      )}
    </svg>
  );
}

// ─── Energy ────────────────────────────────────────────────────────────

/** A ball dropping, with bars showing height energy turning into motion energy. */
function DropStage({ r }: { r: TopicOk }) {
  const id = useId().replace(/:/g, '');
  const { h, v, g } = r.si;
  const v0 = r.si.v_0 ?? 0;
  if (!finite(h, v, g) || g <= 0) return null;
  const T = (v - v0) / g;
  if (!(T > 0)) return null;
  const m = r.si.m;
  const perKg = !finite(m);
  const mass = perKg ? 1 : m;
  // A mass of 0 has no energy; the bars stay empty.
  const total = mass * g * h + 0.5 * mass * v0 * v0 || 1;
  const H = 200;
  const top = 18;
  const ground = 176;
  const ballX = 90;
  const unit = perKg ? 'J/kg' : 'J';
  return (
    <PhysicsStage
      duration={T}
      label="The drop, over time"
      replayKey={key({ h, v0, g })}
      readouts={(t) => {
        const y = Math.max(0, h - v0 * t - 0.5 * g * t * t);
        const speed = v0 + g * t;
        return [
          { label: 'height', value: show(y, 'm') },
          { label: 'speed', value: show(speed, 'm/s') },
          { label: perKg ? 'PE per kg' : 'PE', value: show(mass * g * y, unit) },
          { label: perKg ? 'KE per kg' : 'KE', value: show(0.5 * mass * speed * speed, unit) },
        ];
      }}
    >
      {(t) => {
        const y = Math.max(0, h - v0 * t - 0.5 * g * t * t);
        const speed = v0 + g * t;
        const by = ground - (y / h) * (ground - top);
        const pe = (mass * g * y) / total;
        const ke = (0.5 * mass * speed * speed) / total;
        const bar = (x: number, frac: number, cls: string, label: string) => (
          <g>
            <rect x={x} y={ground - 130} width={26} height={130} rx={4} className="pstage-ledge" />
            <rect x={x} y={ground - 130 * clamp(frac, 0, 1)} width={26} height={130 * clamp(frac, 0, 1)} rx={4} className={cls} />
            <Label x={x + 13} y={ground + 14} anchor="middle">
              {label}
            </Label>
          </g>
        );
        return (
          <svg className="fig fig-drop" viewBox={`0 0 ${W} ${H + 12}`} role="img" aria-label={`Dropped from ${show(h, 'm')}; it lands at ${show(v, 'm/s')}. At ${fmtTime(t)}, ${Math.round(pe * 100)}% of the energy is height energy.`}>
            <ArrowDefs id={id} />
            <line x1={20} y1={ground} x2={160} y2={ground} className="fig-axis" />
            <line x1={40} y1={top} x2={40} y2={ground} className="fig-dash" />
            <Label x={36} y={(top + ground) / 2} anchor="end">
              {show(h, 'm')}
            </Label>
            <circle cx={ballX} cy={by - 8} r={8} className="pstage-cart" />
            <Vec id={id} kind="v" x={ballX + 16} y={by - 8} dx={0} dy={(speed / Math.max(v, 1e-9)) * 40} />
            {bar(200, pe, 'energy-pe', 'PE')}
            {bar(244, ke, 'energy-ke', 'KE')}
          </svg>
        );
      }}
    </PhysicsStage>
  );
}

// ─── Momentum ──────────────────────────────────────────────────────────

/** Two carts on a track: they meet at t = 1 s, then move off as the answer says. */
function CollisionStage({ r }: { r: TopicOk }) {
  const id = useId().replace(/:/g, '');
  const s = r.si;
  const explosion = r.mode.id === 'explosion';
  const m1 = s.m_1;
  const m2 = s.m_2;
  const v1 = explosion ? 0 : s.v_1;
  const v2 = explosion ? 0 : (s.v_2 ?? 0);
  const after1 = explosion ? s.v_1 : (s.v_1f ?? s.v_f);
  const after2 = explosion ? s.v_2 : (s.v_2f ?? s.v_f);
  if (!finite(m1, m2, v1, v2, after1, after2)) return null;
  const tc = 1;
  const D = 2.2;
  const w1 = 22 + 14 * Math.sqrt(m1 / Math.max(m1, m2));
  const w2 = 22 + 14 * Math.sqrt(m2 / Math.max(m1, m2));
  // Positions in metres: they touch at x = 0 when t = tc.
  const x1 = (t: number) => (t < tc ? v1 * (t - tc) : after1 * (t - tc));
  const x2 = (t: number) => (t < tc ? v2 * (t - tc) : after2 * (t - tc));
  let lo = 0;
  let hi = 0;
  for (const t of [0, D]) {
    lo = Math.min(lo, x1(t), x2(t));
    hi = Math.max(hi, x1(t), x2(t));
  }
  const span = Math.max(hi - lo, 1e-6);
  const sc = (W - 40 - w1 - w2) / span;
  const X = (x: number) => 20 + w1 + (x - lo) * sc;
  const H = 110;
  const track = 78;
  const vmax = Math.max(Math.abs(v1), Math.abs(v2), Math.abs(after1), Math.abs(after2), 1e-9);
  // Piece 1 starts on the side it flies off to; in a collision cart 1 is always on the left.
  const oneLeft = !explosion || after1 <= after2;
  const cart = (cx: number, w: number, label: string, vel: number) => (
    <g>
      <rect x={cx - w / 2} y={track - 26} width={w} height={20} rx={3} className="pstage-cart" />
      <circle cx={cx - w / 4} cy={track - 4} r={4} className="pstage-wheel" />
      <circle cx={cx + w / 4} cy={track - 4} r={4} className="pstage-wheel" />
      <Label x={cx} y={track - 13} anchor="middle" className="pstage-on-cart">
        {label}
      </Label>
      <Vec id={id} kind="v" x={cx} y={track - 36} dx={(vel / vmax) * 40} dy={0} />
    </g>
  );
  return (
    <PhysicsStage
      duration={D}
      label={explosion ? 'The split, over time' : 'The collision, over time'}
      replayKey={key({ m1, m2, v1, v2, after1, after2 })}
      readouts={(t) => {
        const a = t < tc ? v1 : after1;
        const b = t < tc ? v2 : after2;
        return [
          { label: 'v₁', value: show(a, 'm/s') },
          { label: 'v₂', value: show(b, 'm/s') },
          { label: 'momentum', value: show(m1 * a + m2 * b, 'kg·m/s') },
          { label: 'KE', value: show(0.5 * m1 * a * a + 0.5 * m2 * b * b, 'J') },
        ];
      }}
    >
      {(t) => (
        <svg className="fig fig-collision" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={explosion ? `Two pieces fly apart at ${show(after1, 'm/s')} and ${show(after2, 'm/s')}.` : `Cart 1 at ${show(v1, 'm/s')} meets cart 2 at ${show(v2, 'm/s')}; afterwards ${show(after1, 'm/s')} and ${show(after2, 'm/s')}.`}>
          <ArrowDefs id={id} />
          <line x1={8} y1={track} x2={W - 8} y2={track} className="fig-axis" />
          {cart(X(x1(t)) + (oneLeft ? -w1 / 2 : w1 / 2), w1, show(m1, 'kg'), t < tc ? v1 : after1)}
          {cart(X(x2(t)) + (oneLeft ? w2 / 2 : -w2 / 2), w2, show(m2, 'kg'), t < tc ? v2 : after2)}
          <Label x={12} y={14}>
            {t < tc ? 'Before' : 'After'}
          </Label>
        </svg>
      )}
    </PhysicsStage>
  );
}

// ─── Circular motion ───────────────────────────────────────────────────

/** Something going round a circle, its velocity along the edge and its acceleration toward the centre. */
function CircleStage({ r }: { r: TopicOk }) {
  const id = useId().replace(/:/g, '');
  const { r: rad, T, v } = r.si;
  if (!finite(rad, T, v) || T <= 0) return null;
  const orbit = r.mode.id === 'orbit';
  const H = 210;
  const cx = W / 2 - 30;
  const cy = H / 2;
  const R = 80;
  const ac = (v * v) / rad;
  return (
    <PhysicsStage
      duration={T}
      label="Going around, over time" loop
      replayKey={key({ rad, T })}
      readouts={(t) => [
        { label: 'angle round', value: show(((t / T) * 360) % 360.0001, '°') },
        { label: 'speed', value: orbit ? show(v / 1000, 'km/s') : show(v, 'm/s') },
        { label: 'toward center', value: show(ac, 'm/s²') },
      ]}
    >
      {(t) => {
        const ang = (2 * Math.PI * t) / T;
        const x = cx + R * Math.cos(ang);
        const y = cy - R * Math.sin(ang);
        return (
          <svg className="fig fig-circle" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Round a circle of radius ${orbit ? show(rad / 1000, 'km') : show(rad, 'm')} at ${orbit ? show(v / 1000, 'km/s') : show(v, 'm/s')}, once every ${fmtTime(T)}.`}>
            <ArrowDefs id={id} />
            <circle cx={cx} cy={cy} r={R} className="fig-dash" fill="none" />
            {orbit ? <circle cx={cx} cy={cy} r={26} className="energy-planet" /> : <circle cx={cx} cy={cy} r={2.5} className="pstage-wheel" />}
            <line x1={cx} y1={cy} x2={x} y2={y} className="fig-mark" />
            <circle cx={x} cy={y} r={7} className="pstage-cart" />
            <Vec id={id} kind="v" x={x} y={y} dx={-Math.sin(ang) * 40} dy={-Math.cos(ang) * 40} />
            <Vec id={id} kind="a" x={x} y={y} dx={(cx - x) * 0.42} dy={(cy - y) * 0.42} />
            <g transform={`translate(${W - 80},20)`}>
              <line x1={0} y1={0} x2={13} y2={0} className="pstage-vec is-v" markerEnd={`url(#${id}-v)`} />
              <Label x={17} y={3.5}>
                velocity
              </Label>
              <line x1={0} y1={14} x2={13} y2={14} className="pstage-vec is-a" markerEnd={`url(#${id}-a)`} />
              <Label x={17} y={17.5}>
                acceleration
              </Label>
            </g>
          </svg>
        );
      }}
    </PhysicsStage>
  );
}

/** A banked road, end on: the road's push tilts in to turn the car. */
function BankedFigure({ r }: { r: TopicOk }) {
  const id = useId().replace(/:/g, '');
  const th = r.si.θ;
  if (!finite(th)) return null;
  const H = 150;
  const base = 128;
  const L = 200;
  const x0 = 50;
  const x1 = x0 + L * Math.cos(th);
  const y1 = base - L * Math.sin(th);
  const cx = x0 + (L / 2) * Math.cos(th) - 12 * Math.sin(th);
  const cy = base - (L / 2) * Math.sin(th) - 12 * Math.cos(th);
  const nlen = 56;
  return (
    <svg className="fig fig-banked" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`A road banked at ${show((th * 180) / Math.PI, '°')}.`}>
      <ArrowDefs id={id} />
      <polygon points={`${x0},${base} ${x1},${y1} ${x1},${base}`} className="pstage-ledge" />
      <path d={`M${x0 + 34},${base} A34,34 0 0,0 ${x0 + 34 * Math.cos(th)},${base - 34 * Math.sin(th)}`} className="fig-arc" />
      <Label x={x0 + 40} y={base - 6}>
        {show((th * 180) / Math.PI, '°')}
      </Label>
      <g transform={`translate(${cx},${cy}) rotate(${(-th * 180) / Math.PI})`}>
        <rect x={-18} y={-10} width={36} height={18} rx={4} className="pstage-cart" />
      </g>
      <Vec id={id} kind="vx" x={cx} y={cy} dx={-Math.sin(th) * nlen} dy={-Math.cos(th) * nlen} />
      <Vec id={id} kind="a" x={cx} y={cy} dx={-Math.sin(th) * nlen} dy={0} dash />
      <Vec id={id} kind="vy" x={cx} y={cy} dx={0} dy={Math.cos(th) * nlen} />
      <Label x={cx - Math.sin(th) * nlen - 4} y={cy - Math.cos(th) * nlen - 4} anchor="end">
        N
      </Label>
      <Label x={cx - Math.sin(th) * nlen - 4} y={cy + 12} anchor="end">
        turns it
      </Label>
      <Label x={cx + 6} y={cy + Math.cos(th) * nlen}>
        mg
      </Label>
      <Label x={W - 10} y={16} anchor="end">
        center of the turn ←
      </Label>
    </svg>
  );
}

/** A loop-the-loop: the slowest it can go at the top, and the height to start from. */
function LoopFigure({ r }: { r: TopicOk }) {
  const id = useId().replace(/:/g, '');
  const { r: rad, h, v_top: vt, v_bot: vb } = r.si;
  if (!finite(rad, h, vt, vb)) return null;
  const H = 200;
  const ground = 186;
  const R = 52;
  const cx = 200;
  const hp = R * 2.5;
  return (
    <svg className="fig fig-loop" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`A loop of radius ${show(rad, 'm')}: at least ${show(vt, 'm/s')} at the top; start ${show(h, 'm')} up.`}>
      <ArrowDefs id={id} />
      <line x1={8} y1={ground} x2={W - 8} y2={ground} className="fig-axis" />
      <path d={`M20,${ground - hp} C70,${ground - hp} 90,${ground} ${cx},${ground}`} className="fig-line" fill="none" />
      <circle cx={cx} cy={ground - R} r={R} className="fig-line" fill="none" />
      <line x1={14} y1={ground} x2={14} y2={ground - hp} className="fig-dash" />
      <Label x={18} y={ground - hp / 2}>
        h = {show(h, 'm')}
      </Label>
      <circle cx={cx} cy={ground - 2 * R - 7} r={6} className="pstage-cart" />
      <Vec id={id} kind="v" x={cx} y={ground - 2 * R - 7} dx={-34} dy={0} />
      <Label x={cx - 2} y={ground - 2 * R - 18} anchor="middle">
        {show(vt, 'm/s')}
      </Label>
      <circle cx={cx + 26} cy={ground - 6} r={6} className="pstage-cart" />
      <Vec id={id} kind="v" x={cx + 26} y={ground - 6} dx={52} dy={0} />
      <Label x={W - 4} y={ground - 12} anchor="end">
        {show(vb, 'm/s')}
      </Label>
    </svg>
  );
}

// ─── Rotation ──────────────────────────────────────────────────────────

/** A balanced seesaw. Drag a mass along the board; the other side works itself out again. */
function SeesawFigure({ r }: { r: TopicOk }) {
  const svg = useRef<SVGSVGElement>(null);
  const solver = useSolver();
  const { m_1, d_1, m_2, d_2 } = r.si;
  if (!finite(m_1, d_1, m_2, d_2)) return null;
  const H = 150;
  const cx = W / 2;
  const by = 92;
  const half = 132;
  const sc = half / Math.max(d_1, d_2, 1e-9);
  const size = (m: number) => 16 + 18 * Math.sqrt(m / Math.max(m_1, m_2));
  const s1 = size(m_1);
  const s2 = size(m_2);
  const x1 = cx - d_1 * sc;
  const x2 = cx + d_2 * sc;
  const find = r.find;
  const unit = (k: string) => r.inputs[`${k}U`] || 'm';
  const toBox = (k: string, metres: number) => {
    const u = unit(k);
    const f = u === 'cm' ? 100 : u === 'km' ? 0.001 : u === 'ft' ? 1 / 0.3048 : 1;
    return String(n3(metres * f));
  };
  const drag = (k: 'd1' | 'd2', px: number) => {
    const metres = clamp(Math.abs(px - cx) / sc, 0.05 * Math.max(d_1, d_2), 1.5 * Math.max(d_1, d_2));
    solver?.resolve({ [k]: toBox(k, metres) });
  };
  const handles: ('d1' | 'd2')[] = find === 'd1' ? ['d2'] : find === 'd2' ? ['d1'] : ['d1', 'd2'];
  return (
    <svg ref={svg} className="fig fig-seesaw" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Balanced: ${show(m_1, 'kg')} at ${show(d_1, 'm')} on the left, ${show(m_2, 'kg')} at ${show(d_2, 'm')} on the right.`}>
      <polygon points={`${cx - 16},${by + 34} ${cx + 16},${by + 34} ${cx},${by + 3}`} className="pstage-ledge" />
      <line x1={8} y1={by + 34} x2={W - 8} y2={by + 34} className="fig-axis" />
      <rect x={cx - half - 8} y={by - 3} width={2 * half + 16} height={6} rx={3} className="pstage-wheel" />
      <rect x={x1 - s1 / 2} y={by - 3 - s1} width={s1} height={s1} rx={3} className="pstage-cart" />
      <rect x={x2 - s2 / 2} y={by - 3 - s2} width={s2} height={s2} rx={3} className="pstage-cart" />
      <Label x={x1} y={by - s1 - 9} anchor="middle">
        {show(m_1, 'kg')}
      </Label>
      <Label x={x2} y={by - s2 - 9} anchor="middle">
        {show(m_2, 'kg')}
      </Label>
      <line x1={x1} y1={by + 14} x2={cx} y2={by + 14} className="fig-dash" />
      <line x1={cx} y1={by + 14} x2={x2} y2={by + 14} className="fig-dash" />
      <Label x={(x1 + cx) / 2} y={by + 27} anchor="middle">
        {show(d_1, 'm')}
      </Label>
      <Label x={(x2 + cx) / 2} y={by + 27} anchor="middle">
        {show(d_2, 'm')}
      </Label>
      {handles.map((k) => {
        const x = k === 'd1' ? x1 : x2;
        const d = k === 'd1' ? d_1 : d_2;
        return (
          <DragHandle
            key={k}
            svg={svg}
            x={x}
            y={by}
            label={`${k === 'd1' ? 'Left' : 'Right'} distance, ${show(d, 'm')}`}
            onDrag={(p) => drag(k, p.x)}
            onKey={(dir, big) => drag(k, x + (k === 'd1' ? -dir : dir) * (big ? 12 : 3))}
          />
        );
      })}
    </svg>
  );
}

/** A race down a ramp: the chosen shape against a block sliding with no friction. */
function RollStage({ r }: { r: TopicOk }) {
  const id = useId().replace(/:/g, '');
  const { h, g } = r.si;
  const shape = r.inputs.shape || 'sphere';
  if (!finite(h, g) || h <= 0) return null;
  const th = (20 * Math.PI) / 180;
  const L = h / Math.sin(th);
  const k = shape === 'slide' ? 0 : shapeK(shape).kn;
  const aOf = (kk: number) => (g * Math.sin(th)) / (1 + kk);
  const tOf = (kk: number) => Math.sqrt((2 * L) / aOf(kk));
  const D = tOf(k);
  const H = 150;
  const ground = 132;
  const right = W - 20;
  const B = 250;
  const topPt = { x: right - B, y: ground - B * Math.tan(th) };
  const len = B / Math.cos(th);
  const rad = 10;
  const pos = (kk: number, t: number) => Math.min(1, (0.5 * aOf(kk) * t * t) / L);
  return (
    <PhysicsStage
      duration={D}
      label="The race down the ramp, over time"
      replayKey={key({ h, g, shape })}
      readouts={(t) => [
        { label: 'speed', value: show(aOf(k) * Math.min(t, D), 'm/s') },
        ...(shape !== 'slide' ? [{ label: 'sliding block', value: show(aOf(0) * Math.min(t, tOf(0)), 'm/s') }] : []),
      ]}
    >
      {(t) => {
        const f = pos(k, t);
        const fs = pos(0, t);
        const at = (fr: number, off: number) => ({ x: topPt.x + Math.cos(th) * len * fr - Math.sin(th) * off, y: topPt.y + Math.sin(th) * len * fr - Math.cos(th) * off });
        const p = at(f, rad);
        const q = at(fs, 8);
        const spin = ((0.5 * aOf(k) * t * t) / Math.max(L, 1e-9)) * (len / rad) * (180 / Math.PI);
        return (
          <svg className="fig fig-roll" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`From ${show(h, 'm')} up: it reaches the bottom at ${show(r.si.v, 'm/s')}.`}>
            <ArrowDefs id={id} />
            <polygon points={`${topPt.x},${topPt.y} ${right},${ground} ${topPt.x},${ground}`} className="pstage-ledge" />
            <line x1={8} y1={ground} x2={W - 8} y2={ground} className="fig-axis" />
            {shape !== 'slide' && (
              <g transform={`translate(${q.x},${q.y}) rotate(${(th * 180) / Math.PI})`} opacity={0.45}>
                <rect x={-9} y={-8} width={18} height={16} rx={2} className="pstage-ghost is-past" />
              </g>
            )}
            {shape === 'slide' ? (
              <g transform={`translate(${q.x},${q.y}) rotate(${(th * 180) / Math.PI})`}>
                <rect x={-9} y={-8} width={18} height={16} rx={2} className="pstage-cart" />
              </g>
            ) : (
              <g transform={`translate(${p.x},${p.y}) rotate(${spin})`}>
                <circle r={rad} className={shape === 'hoop' || shape === 'shell' ? 'roll-hoop' : 'pstage-cart'} />
                <line x1={0} y1={0} x2={rad} y2={0} className="roll-spoke" />
              </g>
            )}
            <Label x={topPt.x - 4} y={(topPt.y + ground) / 2} anchor="end">
              {show(h, 'm')}
            </Label>
            {shape !== 'slide' && (
              <Label x={W - 10} y={16} anchor="end">
                faded block: sliding, no friction
              </Label>
            )}
          </svg>
        );
      }}
    </PhysicsStage>
  );
}

/** A wheel spinning up (or down), with a spoke to follow. */
function SpinStage({ r }: { r: TopicOk }) {
  const w0 = r.si.ω_0;
  const al = r.si.α;
  const T = r.si.t;
  if (!finite(w0, al, T) || T <= 0) return null;
  const H = 150;
  const cx = W / 2;
  const cy = 72;
  const R = 56;
  return (
    <PhysicsStage
      duration={T}
      label="The spin, over time"
      replayKey={key({ w0, al, T })}
      readouts={(t) => [
        { label: 'ω', value: show(w0 + al * t, 'rad/s') },
        { label: 'turned', value: show(w0 * t + 0.5 * al * t * t, 'rad') },
        { label: 'turns', value: show((w0 * t + 0.5 * al * t * t) / (2 * Math.PI), 'rev') },
      ]}
    >
      {(t) => {
        const turn = w0 * t + 0.5 * al * t * t;
        return (
          <svg className="fig fig-spin" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`A wheel turning ${show(turn, 'rad')} by ${fmtTime(t)}.`}>
            <circle cx={cx} cy={cy} r={R} className="roll-hoop" />
            <g transform={`rotate(${(-turn * 180) / Math.PI} ${cx} ${cy})`}>
              {[0, 1, 2, 3, 4, 5].map((i) => (
                <line key={i} x1={cx} y1={cy} x2={cx + R * Math.cos((i * Math.PI) / 3)} y2={cy + R * Math.sin((i * Math.PI) / 3)} className="roll-spoke" />
              ))}
              <circle cx={cx + R} cy={cy} r={6} className="pstage-cart" />
            </g>
            <circle cx={cx} cy={cy} r={4} className="pstage-wheel" />
          </svg>
        );
      }}
    </PhysicsStage>
  );
}

/** A wrench: the force, the lever arm, and the angle between them. */
function TorqueFigure({ r }: { r: TopicOk }) {
  const id = useId().replace(/:/g, '');
  const th = r.si.θ;
  const { r: arm, F } = r.si;
  if (!finite(th, arm, F)) return null;
  const H = 150;
  const px = 50;
  const py = 96;
  const L = 180;
  const tip = { x: px + L, y: py };
  const fl = 56;
  return (
    <svg className="fig fig-torque" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`A ${show(F, 'N')} force ${show(arm, 'm')} from the pivot, at ${show((th * 180) / Math.PI, '°')}.`}>
      <ArrowDefs id={id} />
      <circle cx={px} cy={py} r={12} className="pstage-ledge" />
      <circle cx={px} cy={py} r={3} className="pstage-wheel" />
      <rect x={px} y={py - 5} width={L} height={10} rx={5} className="pstage-wheel" />
      <Vec id={id} kind="a" x={tip.x} y={tip.y} dx={Math.cos(th) * fl} dy={-Math.sin(th) * fl} />
      <Label x={tip.x + 6} y={tip.y - Math.sin(th) * fl - 4}>
        F = {show(F, 'N')}
      </Label>
      <line x1={px} y1={py + 22} x2={tip.x} y2={py + 22} className="fig-dash" />
      <Label x={(px + tip.x) / 2} y={py + 36} anchor="middle">
        r = {show(arm, 'm')}
      </Label>
      <path d={`M${tip.x + 22},${tip.y} A22,22 0 0,0 ${tip.x + 22 * Math.cos(th)},${tip.y - 22 * Math.sin(th)}`} className="fig-arc" />
      <Label x={tip.x + 26} y={tip.y + 14}>
        {show((th * 180) / Math.PI, '°')}
      </Label>
      <Label x={px} y={py - 22} anchor="middle">
        pivot
      </Label>
    </svg>
  );
}

// ─── Oscillations ──────────────────────────────────────────────────────

/** A mass bouncing on a spring, or a pendulum swinging, played over two periods. */
function OscillatorStage({ r }: { r: TopicOk }) {
  const id = useId().replace(/:/g, '');
  const T = r.si.T;
  if (!finite(T) || T <= 0) return null;
  const pendulum = r.mode.id === 'pendulum';
  const A = r.si.A;
  const w = (2 * Math.PI) / T;
  const D = 2 * T;
  const H = pendulum ? 170 : 120;
  return (
    <PhysicsStage
      duration={D}
      label={pendulum ? 'The swing, over time' : 'The bounce, over time'} loop
      replayKey={key({ T, A, p: pendulum ? 1 : 0 })}
      readouts={(t) =>
        pendulum
          ? [{ label: 'swing', value: `${Math.round(100 * Math.cos(w * t))}% of the widest` }]
          : finite(A)
            ? [
                { label: 'x', value: show(A * Math.cos(w * t), 'm') },
                { label: 'v', value: show(-A * w * Math.sin(w * t), 'm/s') },
                { label: 'a', value: show(-A * w * w * Math.cos(w * t), 'm/s²') },
              ]
            : [{ label: 'position', value: `${Math.round(100 * Math.cos(w * t))}% of the amplitude` }]
      }
    >
      {(t) => {
        const c = Math.cos(w * t);
        const sv = -Math.sin(w * t);
        if (pendulum) {
          const amp = (15 * Math.PI) / 180;
          const ang = amp * c;
          const px = W / 2;
          const py = 14;
          const L = 130;
          const bx = px + L * Math.sin(ang);
          const by = py + L * Math.cos(ang);
          return (
            <svg className="fig fig-pendulum" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`A pendulum swinging once every ${fmtTime(T)}.`}>
              <ArrowDefs id={id} />
              <line x1={px - 40} y1={py} x2={px + 40} y2={py} className="fig-axis" />
              <line x1={px} y1={py} x2={px} y2={py + L + 12} className="fig-dash" />
              <line x1={px} y1={py} x2={bx} y2={by} className="fig-line" />
              <circle cx={bx} cy={by} r={11} className="pstage-cart" />
              <Vec id={id} kind="v" x={bx} y={by} dx={Math.cos(ang) * 40 * sv} dy={-Math.sin(ang) * 40 * sv} />
            </svg>
          );
        }
        const wallX = 20;
        const rest = 160;
        const swing = 70;
        const x = rest + swing * c;
        const y = 64;
        const coils = 12;
        const pts = Array.from({ length: coils * 2 + 1 }, (_, i) => {
          const xx = wallX + 10 + ((x - 18 - wallX - 10) * i) / (coils * 2);
          const yy = i === 0 || i === coils * 2 ? y : y + (i % 2 ? -8 : 8);
          return `${xx.toFixed(1)},${yy}`;
        });
        return (
          <svg className="fig fig-spring" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`A mass bouncing on a spring, once every ${fmtTime(T)}.`}>
            <ArrowDefs id={id} />
            <rect x={wallX - 8} y={y - 30} width={8} height={56} className="pstage-ledge" />
            <line x1={wallX} y1={y + 18} x2={W - 10} y2={y + 18} className="fig-axis" />
            <polyline points={[`${wallX},${y}`, ...pts].join(' ')} className="fig-line" fill="none" />
            <rect x={x - 18} y={y - 16} width={36} height={34} rx={3} className="pstage-cart" />
            <line x1={rest} y1={y + 22} x2={rest} y2={y + 32} className="fig-mark" />
            <Label x={rest} y={y + 44} anchor="middle">
              middle
            </Label>
            <line x1={rest - swing} y1={y + 26} x2={rest + swing} y2={y + 26} className="fig-dash" />
            <Vec id={id} kind="v" x={x} y={y - 26} dx={sv * 40} dy={0} />
            <Vec id={id} kind="a" x={x} y={y} dx={-c * 34} dy={0} />
          </svg>
        );
      }}
    </PhysicsStage>
  );
}

// ─── Fluids ────────────────────────────────────────────────────────────

/** A tank: how deep, and the pressure there. */
function PressureFigure({ r }: { r: TopicOk }) {
  const { P, h } = r.si;
  if (!finite(P, h)) return null;
  const H = 160;
  const top = 26;
  const bottom = 148;
  const dy = top + 18 + (bottom - top - 30) * 0.75;
  return (
    <svg className="fig fig-tank" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${show(h, 'm')} down, the pressure is ${show(P / 1000, 'kPa')}.`}>
      <rect x={60} y={top + 10} width={180} height={bottom - top - 10} className="fig-water" />
      <path d={`M60,${top} V${bottom} H240 V${top}`} className="fig-line" fill="none" />
      <line x1={60} y1={top + 10} x2={240} y2={top + 10} className="fig-line" strokeDasharray="5 3" />
      <line x1={252} y1={top + 10} x2={252} y2={dy} className="fig-dash" />
      <Label x={256} y={(top + 10 + dy) / 2}>
        {show(h, 'm')}
      </Label>
      <circle cx={150} cy={dy} r={5} className="fig-dot" />
      <Label x={160} y={dy + 4}>
        {show(P / 1000, 'kPa')}
      </Label>
    </svg>
  );
}

/** An object in a tank: floating with part of it under, or resting on the bottom. */
function BuoyancyFigure({ r }: { r: TopicOk }) {
  const id = useId().replace(/:/g, '');
  const { ρ: rho, ρ_f: rf, F_b, W: weight } = r.si;
  if (!finite(rho, rf, F_b, weight)) return null;
  const H = 170;
  const surface = 50;
  const bottom = 156;
  const size = 54;
  const floats = rho < rf;
  const under = floats ? rho / rf : 1;
  const top = floats ? surface - size * (1 - under) : bottom - size;
  const cx = W / 2;
  const k = scaler([floats ? weight : F_b, weight], 48);
  const up = floats ? weight : F_b;
  return (
    <svg className="fig fig-buoy" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={r.verdict ?? ''}>
      <ArrowDefs id={id} />
      <rect x={40} y={surface} width={220} height={bottom - surface} className="fig-water" />
      <path d={`M40,${surface - 24} V${bottom} H260 V${surface - 24}`} className="fig-line" fill="none" />
      <line x1={40} y1={surface} x2={260} y2={surface} className="fig-line" strokeDasharray="5 3" />
      <rect x={cx - size / 2} y={top} width={size} height={size} rx={3} className="pstage-cart" />
      <Vec id={id} kind="vx" x={cx - 12} y={top + size} dx={0} dy={-k(up) - size / 2} />
      <Vec id={id} kind="vy" x={cx + 12} y={top} dx={0} dy={k(weight) + size / 2} />
      <Label x={cx - 18} y={top + size + 12} anchor="end">
        F_b {show(up, 'N')}
      </Label>
      <Label x={cx + 18} y={top - 4}>
        W {show(weight, 'N')}
      </Label>
      {floats && (
        <Label x={cx + size / 2 + 6} y={surface + 14}>
          {Math.round(under * 100)}% under
        </Label>
      )}
    </svg>
  );
}

/** A pipe that narrows: the flow speeds up through the thin part. */
function PipeStage({ r }: { r: TopicOk }) {
  const { v_1: v1, v_2: v2, d_1: d1, d_2: d2 } = r.si;
  if (!finite(v1, v2, d1, d2) || v1 <= 0 || v2 <= 0) return null;
  const H = 120;
  const cy = 58;
  const big = Math.max(d1, d2);
  const h1 = (d1 / big) * 70;
  const h2 = (d2 / big) * 70;
  const mid = W / 2;
  const D = 2;
  // Dots travel at a speed in proportion to the flow, drawn so the faster part reads clearly.
  const pxPerMs = 60 / Math.max(v1, v2);
  const dots = Array.from({ length: 8 }, (_, i) => i / 8);
  return (
    <PhysicsStage duration={D} label="The flow, over time" loop replayKey={key({ v1, v2, d1, d2 })} readouts={() => [{ label: 'wide part', value: show(v1, 'm/s') }, { label: 'narrow part', value: show(v2, 'm/s') }]}>
      {(t) => (
        <svg className="fig fig-pipe" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Flowing at ${show(v1, 'm/s')} in the wide part and ${show(v2, 'm/s')} in the narrow part.`}>
          <path d={`M10,${cy - h1 / 2} H${mid - 20} L${mid + 20},${cy - h2 / 2} H${W - 10} V${cy + h2 / 2} H${mid + 20} L${mid - 20},${cy + h1 / 2} H10 Z`} className="fig-water" />
          <path d={`M10,${cy - h1 / 2} H${mid - 20} L${mid + 20},${cy - h2 / 2} H${W - 10} M10,${cy + h1 / 2} H${mid - 20} L${mid + 20},${cy + h2 / 2} H${W - 10}`} className="fig-line" fill="none" />
          {dots.map((p, i) => {
            const span1 = mid - 10;
            const x1 = 10 + ((p * span1 + v1 * pxPerMs * t) % span1);
            const span2 = W - 10 - mid;
            const x2 = mid + ((p * span2 + v2 * pxPerMs * t) % span2);
            return (
              <g key={i}>
                <circle cx={x1} cy={cy + ((i % 3) - 1) * h1 * 0.25} r={2.5} className="fig-dot" />
                <circle cx={x2} cy={cy + ((i % 3) - 1) * h2 * 0.25} r={2.5} className="fig-dot" />
              </g>
            );
          })}
          <Label x={(10 + mid) / 2} y={cy + h1 / 2 + 14} anchor="middle">
            {show(v1, 'm/s')}
          </Label>
          <Label x={(mid + W) / 2} y={cy + Math.max(h2 / 2, 10) + 14} anchor="middle">
            {show(v2, 'm/s')}
          </Label>
        </svg>
      )}
    </PhysicsStage>
  );
}

// ─── Which figure ──────────────────────────────────────────────────────

export function topicFigure(r: TopicOk): ReactNode {
  switch (`${r.topic}.${r.mode.id}`) {
    case 'forces.incline':
      return <RampStage r={r} />;
    case 'forces.newton':
    case 'forces.friction':
      return <FloorStage r={r} />;
    case 'forces.atwood':
      return <AtwoodStage r={r} />;
    case 'forces.elevator':
      return <ElevatorFigure r={r} />;
    case 'energy.drop':
      return <DropStage r={r} />;
    case 'momentum.collision':
    case 'momentum.explosion':
      return <CollisionStage r={r} />;
    case 'circular.centripetal':
    case 'circular.orbit':
      return <CircleStage r={r} />;
    case 'circular.banked':
      return <BankedFigure r={r} />;
    case 'circular.loop':
      return <LoopFigure r={r} />;
    case 'rotation.seesaw':
      return <SeesawFigure r={r} />;
    case 'rotation.rolling':
      return <RollStage r={r} />;
    case 'rotation.spin':
      return <SpinStage r={r} />;
    case 'rotation.torque':
      return <TorqueFigure r={r} />;
    case 'oscillations.spring':
    case 'oscillations.pendulum':
      return <OscillatorStage r={r} />;
    case 'fluids.pressure':
      return <PressureFigure r={r} />;
    case 'fluids.buoyancy':
      return <BuoyancyFigure r={r} />;
    case 'fluids.continuity':
      return <PipeStage r={r} />;
    default:
      return null;
  }
}
