/**
 * How each sandbox element looks. `WorldShapes` draws inside the camera's
 * group, in metres (strokes keep their pixel width); `Overlay` draws arrows,
 * badges and labels on top in pixels, so they stay crisp at any zoom.
 */
import { endPoint, isBody, isRound, platformEnds, rampCorners, FAN_WIDE, PLATFORM_THICK, ROOM, isSurface, type BodyEl, type El, type Setup, type Vec } from '../../../physics/sandbox/model';
import type { GatePass } from '../../../physics/sandbox/session';
import { pulleyTangent, type Frame } from '../../../physics/sandbox/world';
import { px, type Camera } from './camera';
import { labelOf } from './kinds';

const rad = (d: number) => (d * Math.PI) / 180;

/** A zigzag from a to b: a spring, with its end bits straight. */
function zigzag(a: Vec, b: Vec, coils = 9, amp = 0.07): string {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy) || 1e-9;
  const u = { x: dx / len, y: dy / len };
  const n = { x: -u.y, y: u.x };
  const lead = Math.min(0.08, len * 0.12);
  const pts: Vec[] = [a, { x: a.x + u.x * lead, y: a.y + u.y * lead }];
  const body = len - 2 * lead;
  const w = Math.min(amp, Math.max(0.025, len * 0.08));
  for (let i = 0; i < coils * 2; i++) {
    const d = lead + ((i + 0.5) / (coils * 2)) * body;
    const s = i % 2 ? -w : w;
    pts.push({ x: a.x + u.x * d + n.x * s, y: a.y + u.y * d + n.y * s });
  }
  pts.push({ x: b.x - u.x * lead, y: b.y - u.y * lead }, b);
  return pts.map((p, i) => `${i ? 'L' : 'M'}${p.x} ${p.y}`).join(' ');
}

/** A rope from a to b that's `length` long: straight when tight, sagging when slack. */
function ropePath(a: Vec, b: Vec, length: number): string {
  const d = Math.hypot(b.x - a.x, b.y - a.y);
  if (length <= d + 1e-3) return `M${a.x} ${a.y} L${b.x} ${b.y}`;
  const sag = Math.min(length, Math.sqrt(Math.max(0, length * length - d * d)) / 2);
  const mid = { x: (a.x + b.x) / 2, y: Math.min(a.y, b.y) - sag };
  return `M${a.x} ${a.y} Q${mid.x} ${mid.y} ${b.x} ${b.y}`;
}

/** A w by h bar round the middle, drawn `pad` inside its edge (but never thinner than half). */
const bar = (w: number, h: number, pad: number) => {
  const [bw, bh] = [Math.max(w - 2 * pad, w / 2), Math.max(h - 2 * pad, h / 2)];
  return { x: -bw / 2, y: -bh / 2, width: bw, height: bh };
};

/**
 * A body's picture. Its outline is drawn inside its true edge (`pad` is half
 * the line's width, in metres), so the picture is exactly as big as the thing:
 * what rests on the floor touches it, at any zoom.
 */
function BodyShape({ b, pad, size }: { b: BodyEl; pad: number; size: number }) {
  const r = Math.max(size - pad, size / 2);
  const w = Math.max(b.w - 2 * pad, b.w / 2);
  const h = Math.max(b.h - 2 * pad, b.h / 2);
  if (b.kind === 'balloon')
    return (
      <>
        <path className="sbx-knot" d={`M0 ${-b.r * 0.94} L${b.r * 0.16} ${-b.r * 1.2} L${-b.r * 0.16} ${-b.r * 1.2} Z`} />
        <circle className="sbx-balloon" r={r} />
        <path className="sbx-shine" d={`M${-b.r * 0.55} ${b.r * 0.2} A${b.r * 0.6} ${b.r * 0.6} 0 0 0 ${-b.r * 0.1} ${b.r * 0.6}`} />
      </>
    );
  if (b.kind === 'magnet')
    return (
      <>
        <rect className={`sbx-magnet${b.repel ? ' is-repel' : ''}`} x={-w / 2} y={-h / 2} width={w} height={h} />
        <rect className="sbx-pole" x={-w / 2} y={-h / 2} width={w * 0.22} height={h} />
        <rect className="sbx-pole" x={w * 0.28} y={-h / 2} width={w * 0.22} height={h} />
      </>
    );
  const style = b.color ? { fill: b.color } : undefined;
  if (isRound(b))
    return (
      <>
        <circle className="sbx-ball" r={r} style={style} />
        {/* A line from the middle shows it turning. */}
        <line className="sbx-spin" x1={0} y1={0} x2={r * 0.85} y2={0} />
      </>
    );
  if (b.kind === 'cart') {
    const wr = Math.min(b.h * 0.32, b.w * 0.16);
    return (
      <>
        <rect className="sbx-cart" x={-w / 2} y={-b.h / 2 + wr} width={w} height={Math.max(b.h - wr - pad, (b.h - wr) / 2)} rx={Math.min(0.03, b.h * 0.12)} style={style} />
        <circle className="sbx-wheel" cx={-b.w / 2 + wr * 1.4} cy={-b.h / 2 + wr} r={wr} />
        <circle className="sbx-wheel" cx={b.w / 2 - wr * 1.4} cy={-b.h / 2 + wr} r={wr} />
      </>
    );
  }
  return <rect className="sbx-block" x={-w / 2} y={-h / 2} width={w} height={h} rx={Math.min(0.02, b.h * 0.08)} style={style} />;
}

/** Everything drawn in metres, bottom to top: surfaces, connectors, bodies, gates. */
/** Each piece carries `data-id`, so the stage finds what was pressed from the event's target. */
export function WorldShapes({ setup, selected, ghost, scale = 100, t = 0 }: { setup: Setup; selected?: ReadonlySet<string>; ghost?: boolean; scale?: number; t?: number }) {
  const sel = (id: string) => (selected?.has(id) ? ' is-selected' : '');
  const grab = (id: string) => (ghost ? {} : { 'data-id': id });
  /**
   * Zoomed far out, a ball is still drawn big enough to see (3 pixels). It
   * grows up from its lowest point, so it stands on the floor and not in it.
   */
  const seenR = (b: BodyEl) => (isRound(b) ? Math.max(b.r, 3 / scale) : b.r);
  /** Half an outline's width, in metres (see BodyShape), ). */
  const pad = (id: string, fixed = false) => (selected?.has(id) ? 1.25 : fixed ? 1 : 0.6) / scale;
  const order = (e: El) => (isSurface(e) ? 0 : e.kind === 'gate' || e.kind === 'motor' || e.kind === 'thruster' ? 3 : isBody(e) ? 2 : 1);
  const els = [...setup.els].sort((a, b) => order(a) - order(b));
  return (
    <g className={ghost ? 'sbx-world is-ghost' : 'sbx-world'}>
      {setup.world.ground && !ghost && (
        <g className="sbx-ground">
          <rect x={-5000} y={-500} width={10000} height={500} />
          {/* The line's top edge is the floor. */}
          {setup.world.map !== 'room' && <line x1={-5000} y1={-1 / scale} x2={5000} y2={-1 / scale} />}
        </g>
      )}
      {setup.world.map === 'room' && !ghost && (
        <path
          className="sbx-walls"
          fillRule="evenodd"
          d={`M-500 -500 V500 H500 V-500 Z M${-ROOM.half - 1 / scale} ${-1 / scale} H${ROOM.half + 1 / scale} V${ROOM.height + 1 / scale} H${-ROOM.half - 1 / scale} Z`}
        />
      )}
      {els.map((el) => {
        switch (el.kind) {
          case 'ball':
          case 'block':
          case 'cart':
          case 'balloon':
          case 'magnet':
            return (
              <g key={el.id} className={`sbx-el sbx-body${el.fixed ? ' is-fixed' : ''}${el.mat ? ` mat-${el.mat}` : ''}${el.off ? ' is-off' : ''}${sel(el.id)}`} transform={`translate(${el.x} ${el.y + seenR(el) - el.r}) rotate(${el.angle})`} {...grab(el.id)}>
                <BodyShape b={el} pad={pad(el.id, el.fixed)} size={seenR(el)} />
              </g>
            );
          case 'ramp':
            return <polygon key={el.id} className={`sbx-el sbx-surface${sel(el.id)}`} points={rampCorners(el).map((p) => `${p.x},${p.y}`).join(' ')} {...grab(el.id)} />;
          case 'platform': {
            const [a, b] = platformEnds(el);
            return (
              <g key={el.id} className={`sbx-el${sel(el.id)}`} transform={`translate(${(a.x + b.x) / 2} ${(a.y + b.y) / 2}) rotate(${el.angle})`} {...grab(el.id)}>
                <rect className="sbx-surface" {...bar(el.length, PLATFORM_THICK, pad(el.id))} />
              </g>
            );
          }
          case 'conveyor': {
            const n = Math.max(2, Math.round(el.length / 0.5) + 1);
            const R = PLATFORM_THICK / 2;
            return (
              <g key={el.id} className={`sbx-el sbx-conveyor${el.off ? ' is-off' : ''}${sel(el.id)}`} transform={`translate(${el.x} ${el.y}) rotate(${el.angle})`} {...grab(el.id)}>
                <rect className="sbx-surface" {...bar(el.length, 2 * R, pad(el.id))} rx={0.02} />
                {Array.from({ length: n }, (_, i) => (
                  <circle key={i} className="sbx-roller" cx={-el.length / 2 + R + (i * (el.length - 2 * R)) / (n - 1)} cy={0} r={R * 0.5} />
                ))}
                {/* The belt's marks move with it (the dashes are in pixels: strokes don't scale). */}
                <line className="sbx-belt" x1={-el.length / 2 + R} y1={R} x2={el.length / 2 - R} y2={R} strokeDasharray="10 8" strokeDashoffset={el.off ? 0 : -((el.belt ?? 0) * t * scale) % 18} />
              </g>
            );
          }
          case 'fan':
            return (
              <g key={el.id} className={`sbx-el sbx-fan${el.off ? ' is-off' : ''}${sel(el.id)}`} transform={`translate(${el.x} ${el.y}) rotate(${el.angle})`} {...grab(el.id)}>
                {!el.off &&
                  [-0.3, 0, 0.3].map((y, i) => <line key={y} className="sbx-wind" x1={0.12} y1={y} x2={el.reach} y2={y} strokeDasharray="22 26" strokeDashoffset={-((t * 160 + i * 17) % 48)} />)}
                <rect className="sbx-fan-box" x={-0.14} y={-FAN_WIDE / 2} width={0.22} height={FAN_WIDE} rx={0.04} />
                <ellipse className="sbx-blade" cx={0.08} cy={0} rx={0.035} ry={FAN_WIDE * 0.42 * (el.off ? 1 : 0.55 + 0.45 * Math.abs(Math.cos(t * 23)))} />
              </g>
            );
          case 'thruster': {
            const b = setup.els.find((x) => x.id === el.body);
            if (!b || !isBody(b)) return null;
            const p = endPoint(setup, { body: b.id, at: el.at })!;
            const flame = 0.2 + 0.05 * Math.sin(t * 47);
            return (
              <g key={el.id} className={`sbx-el sbx-thruster${el.off ? ' is-off' : ''}${sel(el.id)}`} transform={`translate(${p.x} ${p.y}) rotate(${b.angle + el.angle})`} {...grab(el.id)}>
                {!el.off && <path className="sbx-flame" d={`M-0.14 0.06 L${-0.14 - flame} 0 L-0.14 -0.06 Z`} />}
                <path className="sbx-nozzle" d="M0.08 0.05 L-0.05 0.05 L-0.15 0.09 L-0.15 -0.09 L-0.05 -0.05 L0.08 -0.05 Z" />
              </g>
            );
          }
          case 'motor': {
            const b = setup.els.find((x) => x.id === el.body);
            if (!b || !isBody(b)) return null;
            const p = endPoint(setup, { body: b.id, at: el.at })!;
            return (
              <g key={el.id} className={`sbx-el sbx-motor${el.off ? ' is-off' : ''}${sel(el.id)}`} transform={`translate(${p.x} ${p.y}) rotate(${b.angle})`} {...grab(el.id)}>
                <circle className="sbx-motor-case" r={0.09} />
                <path className="sbx-motor-mark" d="M-0.055 0 H0.055 M0 -0.055 V0.055" />
              </g>
            );
          }
          case 'spring':
          case 'rope':
          case 'rod': {
            const a = endPoint(setup, el.a);
            const b = endPoint(setup, el.b);
            if (!a || !b) return null;
            const d = el.kind === 'spring' ? zigzag(a, b) : el.kind === 'rope' ? ropePath(a, b, el.length) : `M${a.x} ${a.y} L${b.x} ${b.y}`;
            return (
              <g key={el.id} className={`sbx-el sbx-${el.kind}${sel(el.id)}`} {...grab(el.id)}>
                <path className="sbx-hit" d={`M${a.x} ${a.y} L${b.x} ${b.y}`} />
                <path className="sbx-line" d={d} />
                {[el.a, el.b].map((end, i) => ('world' in end ? <circle key={i} className="sbx-anchor" cx={end.world.x} cy={end.world.y} r={0.035} /> : null))}
              </g>
            );
          }
          case 'pulley': {
            const a = endPoint(setup, el.a);
            const b = endPoint(setup, el.b);
            const c = { x: el.x, y: el.y };
            const aLeft = !a || !b || a.x <= b.x;
            const ta = a && pulleyTangent(c, el.r, a, aLeft);
            const tb = b && pulleyTangent(c, el.r, b, !aLeft);
            return (
              <g key={el.id} className={`sbx-el sbx-pulley${sel(el.id)}`} {...grab(el.id)}>
                {a && ta && <line className="sbx-line" x1={ta.x} y1={ta.y} x2={a.x} y2={a.y} />}
                {b && tb && <line className="sbx-line" x1={tb.x} y1={tb.y} x2={b.x} y2={b.y} />}
                <line className="sbx-mount" x1={el.x} y1={el.y} x2={el.x} y2={el.y + el.r * 1.8} />
                <circle className="sbx-wheel-big" cx={el.x} cy={el.y} r={el.r} />
                <circle className="sbx-axle" cx={el.x} cy={el.y} r={el.r * 0.18} />
              </g>
            );
          }
          case 'pin': {
            const b = setup.els.find((x) => x.id === el.body);
            if (!b || !isBody(b)) return null;
            const p = endPoint(setup, { body: b.id, at: el.at })!;
            return (
              <g key={el.id} className={`sbx-el sbx-pin${sel(el.id)}`} {...grab(el.id)}>
                <circle cx={p.x} cy={p.y} r={0.045} />
              </g>
            );
          }
          case 'gate': {
            const u = { x: Math.cos(rad(el.angle)) * (el.length / 2), y: Math.sin(rad(el.angle)) * (el.length / 2) };
            const a = { x: el.x - u.x, y: el.y - u.y };
            const b = { x: el.x + u.x, y: el.y + u.y };
            return (
              <g key={el.id} className={`sbx-el sbx-gate${sel(el.id)}`} {...grab(el.id)}>
                <line className="sbx-hit" x1={a.x} y1={a.y} x2={b.x} y2={b.y} />
                <line className="sbx-beam" x1={a.x} y1={a.y} x2={b.x} y2={b.y} />
                <circle className="sbx-gate-end" cx={a.x} cy={a.y} r={0.04} />
                <circle className="sbx-gate-end" cx={b.x} cy={b.y} r={0.04} />
              </g>
            );
          }
          default:
            return null;
        }
      })}
    </g>
  );
}

/** An arrow from a to b, in pixels, drawn as one shape so it needs no marker. */
function Arrow({ a, b, className }: { a: Vec; b: Vec; className: string }) {
  const len = Math.hypot(b.x - a.x, b.y - a.y);
  if (len < 4) return null;
  const u = { x: (b.x - a.x) / len, y: (b.y - a.y) / len };
  const head = Math.min(10, len * 0.6);
  const neck = { x: b.x - u.x * head, y: b.y - u.y * head };
  const side = head * 0.55;
  return (
    <g className={`sbx-arrow ${className}`}>
      <line x1={a.x} y1={a.y} x2={neck.x} y2={neck.y} />
      <path d={`M${b.x} ${b.y} L${neck.x - u.y * side} ${neck.y + u.x * side} L${neck.x + u.y * side} ${neck.y - u.x * side} Z`} />
    </g>
  );
}

const tip = (c: Vec, len: number, angle: number): Vec => ({ x: c.x + Math.cos(rad(angle)) * len, y: c.y - Math.sin(rad(angle)) * len });

/** Push arrows, gate times, and with `details` every body's velocity, net force and middle, in pixels. */
export function Overlay({ setup, frame, cam, w, h, selected, frozen, details, gates }: { setup: Setup; frame: Frame; cam: Camera; w: number; h: number; selected: ReadonlySet<string>; frozen: boolean; details: boolean; gates: ReadonlyMap<string, GatePass> }) {
  const P = (p: Vec) => px(cam, w, h, p);
  const byId = new Map(setup.els.map((e) => [e.id, e]));
  return (
    <g className="sbx-overlay">
      {setup.els.map((el) => {
        if (el.kind === 'push') {
          const b = byId.get(el.body);
          if (!b || !isBody(b)) return null;
          const c = P(b);
          const t = tip(c, pushLen(el.F), el.angle);
          return (
            <g key={el.id} className={`sbx-push${el.off ? ' is-off' : ''}${selected.has(el.id) ? ' is-selected' : ''}`} data-id={el.id}>
              <line className="sbx-hit" x1={c.x} y1={c.y} x2={t.x} y2={t.y} />
              <Arrow a={c} b={t} className="is-push" />
              <text x={t.x + 6} y={t.y - 6}>
                {el.off ? 'off' : `${fmtN(el.F)} N`}
              </text>
            </g>
          );
        }
        if (el.kind === 'gate') {
          const g = gates.get(el.id);
          if (!g) return null;
          const p = P(el);
          const from = g.since && byId.get(g.since.gate);
          const y = p.y - (Math.abs(Math.sin(rad(el.angle))) * el.length * cam.scale) / 2 - 8;
          return (
            <text key={el.id} className="sbx-gate-time" x={p.x} y={y} textAnchor="middle">
              {g.since && from && (
                <tspan x={p.x} dy={-14}>
                  {fmtN(g.since.dt)} s after {labelOf(from)}
                </tspan>
              )}
              <tspan x={p.x} dy={g.since && from ? 14 : 0}>
                {fmtN(g.speed)} m/s
              </tspan>
            </text>
          );
        }
        if (!isBody(el) || el.fixed) return null;
        const f = frame.bodies[el.id];
        if (!f || !(details || frozen)) return null;
        const c = P(el);
        const v = Math.hypot(f.vx, f.vy);
        const F = el.m * Math.hypot(f.ax, f.ay);
        return (
          <g key={el.id} className="sbx-details" pointerEvents="none">
            {details && F > 0.05 && <Arrow a={c} b={tip(c, pushLen(F), (Math.atan2(f.ay, f.ax) * 180) / Math.PI)} className="is-force" />}
            {v > 0.05 && <Arrow a={c} b={tip(c, speedLen(v), (Math.atan2(f.vy, f.vx) * 180) / Math.PI)} className="is-v" />}
            {details && (
              <>
                <circle className="sbx-com" cx={c.x} cy={c.y} r={2.5} />
                <text x={c.x} y={c.y + ((isRound(el) ? el.r : el.h / 2) * cam.scale + 15)} textAnchor="middle">
                  {fmtN(v < 5e-3 ? 0 : v)} m/s{F > 0.05 ? `, ${fmtN(F)} N` : ''}
                </text>
              </>
            )}
          </g>
        );
      })}
    </g>
  );
}

/** How long a velocity arrow is, in pixels, for a speed (and back). */
export const speedLen = (v: number) => Math.min(240, 14 + 9 * v);
export const lenToSpeed = (len: number) => Math.max(0, (len - 14) / 9);
/** How long a force's arrow is, in pixels (and back: dragging past the longest arrow still pushes harder). */
export const pushLen = (F: number) => Math.min(200, 20 + 8 * F);
export const lenToPush = (len: number) => Math.max(0.5, Math.round(((len - 20) / 8) * 2) / 2);

export const fmtN = (v: number) => String(Number(v.toPrecision(3))).replace('-', '−');
