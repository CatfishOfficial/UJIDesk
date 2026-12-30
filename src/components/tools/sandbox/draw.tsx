/**
 * How each sandbox element looks. `WorldShapes` draws inside the camera's
 * group, in metres (strokes keep their pixel width); `Overlay` draws arrows,
 * badges and labels on top in pixels, so they stay crisp at any zoom.
 */
import { endPoint, isBody, platformEnds, rampCorners, PLATFORM_THICK, type BodyEl, type El, type Setup, type Vec } from '../../../physics/sandbox/model';
import { pulleyTangent } from '../../../physics/sandbox/world';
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

function BodyShape({ b, minR }: { b: BodyEl; minR: number }) {
  const style = b.color ? { fill: b.color } : undefined;
  if (b.kind === 'ball') {
    // Zoomed far out, a small ball is still drawn big enough to see.
    const r = Math.max(b.r, minR);
    return (
      <>
        <circle className="sbx-ball" r={r} style={style} />
        {/* A line from the middle shows it turning. */}
        <line className="sbx-spin" x1={0} y1={0} x2={r * 0.85} y2={0} />
      </>
    );
  }
  if (b.kind === 'cart') {
    const wr = Math.min(b.h * 0.32, b.w * 0.16);
    return (
      <>
        <rect className="sbx-cart" x={-b.w / 2} y={-b.h / 2 + wr} width={b.w} height={b.h - wr} rx={Math.min(0.03, b.h * 0.12)} style={style} />
        <circle className="sbx-wheel" cx={-b.w / 2 + wr * 1.4} cy={-b.h / 2 + wr} r={wr} />
        <circle className="sbx-wheel" cx={b.w / 2 - wr * 1.4} cy={-b.h / 2 + wr} r={wr} />
      </>
    );
  }
  return <rect className="sbx-block" x={-b.w / 2} y={-b.h / 2} width={b.w} height={b.h} rx={Math.min(0.02, b.h * 0.08)} style={style} />;
}

/** Everything drawn in metres, bottom to top: surfaces, connectors, bodies, gates. */
/** Each piece carries `data-id`, so the stage finds what was pressed from the event's target. */
export function WorldShapes({ setup, selected, ghost, scale = 100, glow }: { setup: Setup; selected: string | null; ghost?: boolean; scale?: number; glow?: string | null }) {
  const sel = (id: string) => (id === selected ? ' is-selected' : '') + (id === glow ? ' is-glow' : '');
  const grab = (id: string) => (ghost ? {} : { 'data-id': id });
  const order = (e: El) => (e.kind === 'ramp' || e.kind === 'platform' ? 0 : e.kind === 'gate' ? 3 : isBody(e) ? 2 : 1);
  const els = [...setup.els].sort((a, b) => order(a) - order(b));
  return (
    <g className={ghost ? 'sbx-world is-ghost' : 'sbx-world'}>
      {setup.world.ground && (
        <g className="sbx-ground" {...grab('ground')}>
          <rect x={-5000} y={-500} width={10000} height={500} />
          <line x1={-5000} y1={0} x2={5000} y2={0} />
        </g>
      )}
      {els.map((el) => {
        switch (el.kind) {
          case 'ball':
          case 'block':
          case 'cart':
            return (
              <g key={el.id} className={`sbx-el sbx-body${el.fixed ? ' is-fixed' : ''}${sel(el.id)}`} transform={`translate(${el.x} ${el.y}) rotate(${el.angle})`} {...grab(el.id)}>
                <BodyShape b={el} minR={5 / scale} />
              </g>
            );
          case 'ramp':
            return <polygon key={el.id} className={`sbx-el sbx-surface${sel(el.id)}`} points={rampCorners(el).map((p) => `${p.x},${p.y}`).join(' ')} {...grab(el.id)} />;
          case 'platform': {
            const [a, b] = platformEnds(el);
            return (
              <g key={el.id} className={`sbx-el${sel(el.id)}`} transform={`translate(${(a.x + b.x) / 2} ${(a.y + b.y) / 2}) rotate(${el.angle})`} {...grab(el.id)}>
                <rect className="sbx-surface" x={-el.length / 2} y={-PLATFORM_THICK / 2} width={el.length} height={PLATFORM_THICK} />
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

/** Push arrows, starting velocities, probe badges and gate times, in pixels. */
export function Overlay({
  setup,
  cam,
  w,
  h,
  selected,
  showStart,
  gateTimes,
  marker,
  glow,
  lawMarks,
}: {
  setup: Setup;
  cam: Camera;
  w: number;
  h: number;
  selected: string | null;
  /** Lit up from a linked Formula window (its card is hovered). */
  glow?: string | null;
  /** Elements whose law was rewritten ('world' for gravity): each gets a small ƒ. */
  lawMarks?: Set<string>;
  /** Draw each body's starting velocity (in setup, before time runs). */
  showStart: boolean;
  gateTimes: Record<string, string>;
  marker: string;
}) {
  const P = (p: Vec) => px(cam, w, h, p);
  const grab = (id: string) => ({ 'data-id': id });
  const byId = new Map(setup.els.map((e) => [e.id, e]));
  const probeCount = new Map<string, number>();
  /** Where an element's ƒ goes, in pixels. */
  const markAt = (id: string): Vec | null => {
    const el = byId.get(id);
    if (!el) return null;
    if (isBody(el)) {
      const c = P(el);
      const r = (el.kind === 'ball' ? el.r : Math.max(el.w, el.h) / 2) * cam.scale;
      return { x: c.x - r * 0.7 - 16, y: c.y - r * 0.7 - 16 };
    }
    if (el.kind === 'spring') {
      const a = endPoint(setup, el.a);
      const b = endPoint(setup, el.b);
      if (!a || !b) return null;
      const m = P({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
      return { x: m.x + 8, y: m.y - 22 };
    }
    if (el.kind === 'push') {
      const b = byId.get(el.body);
      if (!b || !isBody(b)) return null;
      const c = P(b);
      const len = Math.min(96, 26 + 14 * Math.log2(1 + el.F));
      const a = rad(el.angle);
      return { x: c.x + Math.cos(a) * len - 8, y: c.y - Math.sin(a) * len + 6 };
    }
    return null;
  };
  return (
    <g className="sbx-overlay">
      {lawMarks && [...lawMarks].map((id) => {
        if (id === 'world')
          return (
            <g key="law-world" className="sbx-lawmark is-wide" pointerEvents="none">
              <rect x={10} y={10} width={104} height={18} rx={9} />
              <text x={62} y={22.5} textAnchor="middle">
                ƒ your gravity law
              </text>
            </g>
          );
        const p = markAt(id);
        if (!p) return null;
        return (
          <g key={`law-${id}`} className="sbx-lawmark" pointerEvents="none">
            <rect x={p.x} y={p.y} width={16} height={16} rx={8} />
            <text x={p.x + 8} y={p.y + 12} textAnchor="middle">
              ƒ
            </text>
          </g>
        );
      })}
      {setup.els.map((el) => {
        if (el.kind === 'push') {
          const b = byId.get(el.body);
          if (!b || !isBody(b)) return null;
          const c = P(b);
          const len = Math.min(96, 26 + 14 * Math.log2(1 + el.F));
          const a = rad(el.angle);
          const tip = { x: c.x + Math.cos(a) * len, y: c.y - Math.sin(a) * len };
          return (
            <g key={el.id} className={`sbx-push${el.id === selected ? ' is-selected' : ''}${el.id === glow ? ' is-glow' : ''}`} {...grab(el.id)}>
              <line className="sbx-hit" x1={c.x} y1={c.y} x2={tip.x} y2={tip.y} />
              <line className="sbx-arrow" x1={c.x} y1={c.y} x2={tip.x} y2={tip.y} markerEnd={`url(#${marker}-push)`} />
              <text x={tip.x + 6} y={tip.y - 6}>
                {fmtN(el.F)} N
              </text>
            </g>
          );
        }
        if (el.kind === 'probe') {
          const b = byId.get(el.body);
          if (!b || !isBody(b)) return null;
          const n = probeCount.get(b.id) ?? 0;
          probeCount.set(b.id, n + 1);
          const c = P(b);
          const r = (b.kind === 'ball' ? b.r : Math.max(b.w, b.h) / 2) * cam.scale;
          const x = c.x + r * 0.7 + 4 + n * 30;
          const y = c.y - r * 0.7 - 16;
          return (
            <g key={el.id} className={`sbx-badge${el.id === selected ? ' is-selected' : ''}${el.id === glow ? ' is-glow' : ''}`} {...grab(el.id)}>
              <line x1={c.x} y1={c.y} x2={x + 4} y2={y + 14} />
              <rect x={x} y={y} width={26} height={16} rx={8} />
              <text x={x + 13} y={y + 11.5} textAnchor="middle">
                {labelOf(el, setup.els).replace(/^Probe /, 'P')}
              </text>
            </g>
          );
        }
        if (el.kind === 'gate' && gateTimes[el.id]) {
          const p = P(el);
          return (
            <text key={el.id} className="sbx-gate-time" x={p.x + 8} y={p.y - (el.length / 2) * cam.scale - 6}>
              {gateTimes[el.id]}
            </text>
          );
        }
        if (showStart && isBody(el) && !el.fixed && el.v0 > 0) {
          const c = P(el);
          const len = startLen(el.v0);
          const a = rad(el.v0Angle);
          return <line key={`${el.id}-v0`} className="sbx-v0" x1={c.x} y1={c.y} x2={c.x + Math.cos(a) * len} y2={c.y - Math.sin(a) * len} markerEnd={`url(#${marker}-v)`} pointerEvents="none" />;
        }
        return null;
      })}
    </g>
  );
}

/** How long a starting-velocity arrow is, in pixels, for a speed (and back). */
export const startLen = (v: number) => Math.min(220, 7 * v);
export const lenToSpeed = (len: number) => len / 7;

export const fmtN = (v: number) => String(Number(v.toPrecision(3))).replace('-', '−');
