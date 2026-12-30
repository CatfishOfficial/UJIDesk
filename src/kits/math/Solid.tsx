import { useEffect, useRef, useState } from 'react';

/**
 * A solid you can turn: drag it, or use the arrow keys. Most solids here bulge
 * outward everywhere, so faces pointing away are simply not drawn and nothing
 * needs sorting. A `hollow` one (a bowl, a half-swept shape) shows its inside,
 * so both sides of every face are drawn, farthest first.
 */
export type V3 = [number, number, number];
export interface Mesh {
  /** Corners in order, seen from outside. `edge`: draw its outline. */
  faces: { pts: V3[]; edge?: boolean; tone?: 'accent' | 'coral' }[];
  /** Lines with a label halfway: a height, a radius. */
  marks: { from: V3; to: V3; text: string; found?: boolean; dash?: boolean }[];
  hollow?: boolean;
  /** Keeps the size steady while the shape changes: points it always leaves room for. */
  frame?: V3[];
}

const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const LIGHT: V3 = [-0.45, 0.75, 0.5];

export function Solid({ mesh, label }: { mesh: Mesh; label: string }) {
  const [{ yaw, pitch }, turn] = useState({ yaw: -0.6, pitch: 0.38 });
  const drag = useRef<{ x: number; y: number; yaw: number; pitch: number } | null>(null);
  const svg = useRef<SVGSVGElement>(null);
  const limit = (p: number) => Math.max(-1.2, Math.min(1.35, p));
  useEffect(() => {
    const el = svg.current;
    if (!el) return;
    // Turning it with a finger shouldn't scroll the window.
    const stop = (e: TouchEvent) => drag.current && e.preventDefault();
    el.addEventListener('touchmove', stop, { passive: false });
    return () => el.removeEventListener('touchmove', stop);
  }, []);
  const all = [...(mesh.frame ?? mesh.faces.flatMap((f) => f.pts)), ...mesh.marks.flatMap((m) => [m.from, m.to])];
  const [lo, hi] = [0, 1, 2].reduce<[V3, V3]>(([l, h], k) => { l[k] = Math.min(...all.map((p) => p[k])); h[k] = Math.max(...all.map((p) => p[k])); return [l, h]; }, [[0, 0, 0], [0, 0, 0]]);
  const mid: V3 = [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2];
  const reach = Math.max(...all.map((p) => Math.hypot(...sub(p, mid)))) || 1;
  const k = 84 / reach;
  const [cy, sy, cp, sp] = [Math.cos(yaw), Math.sin(yaw), Math.cos(pitch), Math.sin(pitch)];
  // y is up. Turn about the upright axis, then tip towards you.
  const view = (p: V3): V3 => {
    const [x, y, z] = sub(p, mid);
    const [x1, z1] = [x * cy + z * sy, -x * sy + z * cy];
    return [x1 * k, (y * cp - z1 * sp) * k, (y * sp + z1 * cp) * k];
  };
  const at = (v: V3) => `${(130 + v[0]).toFixed(1)},${(100 - v[1]).toFixed(1)}`;
  const len = Math.hypot(...LIGHT);
  return (
    <svg
      ref={svg}
      className="fig kit-solid"
      viewBox="0 0 260 200"
      role="img"
      aria-label={`${label}. Drag or use the arrow keys to turn it.`}
      tabIndex={0}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        drag.current = { x: e.clientX, y: e.clientY, yaw, pitch };
      }}
      onPointerMove={(e) => {
        const d = drag.current;
        if (d) turn({ yaw: d.yaw + (e.clientX - d.x) / 90, pitch: limit(d.pitch + (e.clientY - d.y) / 110) });
      }}
      onPointerUp={() => (drag.current = null)}
      onPointerCancel={() => (drag.current = null)}
      onKeyDown={(e) => {
        const step = { ArrowLeft: [-0.18, 0], ArrowRight: [0.18, 0], ArrowUp: [0, -0.14], ArrowDown: [0, 0.14] }[e.key];
        if (!step) return;
        e.preventDefault();
        turn({ yaw: yaw + step[0], pitch: limit(pitch + step[1]) });
      }}
    >
      {(mesh.hollow ? mesh.faces.map((f) => ({ f, v: f.pts.map(view) })).sort((a, b) => a.v.reduce((s, p) => s + p[2], 0) / a.v.length - b.v.reduce((s, p) => s + p[2], 0) / b.v.length) : mesh.faces.map((f) => ({ f, v: f.pts.map(view) }))).map(({ f, v }, i) => {
        let nrm = cross(sub(v[1], v[0]), sub(v[2], v[0]));
        if (Math.hypot(...nrm) < 1e-6 && v[3]) nrm = cross(sub(v[2], v[0]), sub(v[3], v[0]));
        if (nrm[2] <= 1e-6) { if (!mesh.hollow) return null; nrm = [-nrm[0], -nrm[1], -nrm[2]]; }
        const size = Math.hypot(...nrm) || 1;
        const lit = Math.max(0, (nrm[0] * LIGHT[0] + nrm[1] * LIGHT[1] + nrm[2] * LIGHT[2]) / (size * len));
        const d = `M${v.map(at).join('L')}Z`;
        // The sheet is stroked in its own colour so neighbouring strips leave no seams.
        const fill = `color-mix(in srgb, var(--${f.tone ?? 'accent'}) ${Math.round(52 - lit * 34)}%, var(--surface))`;
        return <path key={i} d={d} fill={fill} stroke={f.edge ? 'var(--ink-2)' : fill} strokeWidth={f.edge ? 1.3 : 0.8} strokeLinejoin="round" />;
      })}
      {mesh.marks.map((m, i) => {
        const [a, b] = [view(m.from), view(m.to)];
        const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
        const d = Math.hypot(dx, dy) || 1;
        const side = Math.abs(dx) > Math.abs(dy) ? -1 : 1;
        return (
          <g key={`m${i}`}>
            <line x1={130 + a[0]} y1={100 - a[1]} x2={130 + b[0]} y2={100 - b[1]} className={`kit-solid-mark ${m.dash ? 'is-dash' : ''} ${m.found ? 'is-found' : ''}`} />
            {d > 6 && (
              <text x={130 + (a[0] + b[0]) / 2 + side * (dy / d) * 11 * (side > 0 ? Math.sign(dy) || 1 : -Math.sign(dy) || 1)} y={100 - (a[1] + b[1]) / 2 + (Math.abs(dx) > Math.abs(dy) ? -6 : 4)} textAnchor={Math.abs(dx) > Math.abs(dy) ? 'middle' : 'start'} className={`fig-label kit-point-label ${m.found ? 'is-found' : ''}`}>
                {m.text}
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
}

// ─── Shapes ────────────────────────────────────────────────────────────

const N = 40;
const ring = (r: number, y: number): V3[] => Array.from({ length: N }, (_, j) => [r * Math.cos((j * 2 * Math.PI) / N), y, -r * Math.sin((j * 2 * Math.PI) / N)]);
/** Strips between two rings, bottom to top. */
const band = (r0: number, y0: number, r1: number, y1: number, tone?: 'accent' | 'coral'): Mesh['faces'] => {
  const [a, b] = [ring(r0, y0), ring(r1, y1)];
  return a.map((p, j) => {
    const q = (j + 1) % N;
    return { pts: r1 < 1e-9 ? [p, a[q], b[j]] : r0 < 1e-9 ? [p, b[q], b[j]] : [p, a[q], b[q], b[j]], tone };
  });
};
const lid = (r: number, y: number, up: boolean, tone?: 'accent' | 'coral'): Mesh['faces'][number] => ({ pts: up ? ring(r, y) : ring(r, y).reverse(), edge: true, tone });

export const cylinder = (r: number, h: number, y = 0, tone?: 'accent' | 'coral', caps = [true, true]) => [...band(r, y, r, y + h, tone), ...(caps[0] ? [lid(r, y, false, tone)] : []), ...(caps[1] ? [lid(r, y + h, true, tone)] : [])];
export const cone = (r: number, h: number, y = 0, tone?: 'accent' | 'coral', base = true, down = false) => (down ? band(0, y - h, r, y, tone) : [...band(r, y, 0, y + h, tone), ...(base ? [lid(r, y, false, tone)] : [])]);
/** All of a ball, or just its top or bottom half. */
export function ball(r: number, y = 0, part: 'all' | 'top' | 'bottom' = 'all', tone?: 'accent' | 'coral'): Mesh['faces'] {
  const out: Mesh['faces'] = [];
  const M = 14;
  const from = part === 'top' ? 0 : -M / 2;
  const to = part === 'bottom' ? 0 : M / 2;
  for (let j = from; j < to; j++) {
    const [a, b] = [(j * Math.PI) / M, ((j + 1) * Math.PI) / M];
    out.push(...band(r * Math.cos(a), y + r * Math.sin(a), r * Math.cos(b), y + r * Math.sin(b), tone));
  }
  return out;
}
export function box(w: number, d: number, h: number, y = 0, tone?: 'accent' | 'coral', top = true): Mesh['faces'] {
  const [x, z] = [w / 2, d / 2];
  const p = (a: number, b: number, c: number): V3 => [a * x, y + b * h, c * z];
  return [
    { pts: [p(-1, 0, 1), p(1, 0, 1), p(1, 1, 1), p(-1, 1, 1)] },
    { pts: [p(1, 0, -1), p(-1, 0, -1), p(-1, 1, -1), p(1, 1, -1)] },
    { pts: [p(1, 0, 1), p(1, 0, -1), p(1, 1, -1), p(1, 1, 1)] },
    { pts: [p(-1, 0, -1), p(-1, 0, 1), p(-1, 1, 1), p(-1, 1, -1)] },
    ...(top ? [{ pts: [p(-1, 1, 1), p(1, 1, 1), p(1, 1, -1), p(-1, 1, -1)] }] : []),
    { pts: [p(-1, 0, -1), p(1, 0, -1), p(1, 0, 1), p(-1, 0, 1)] },
  ].map((f) => ({ ...f, edge: true, tone }));
}
export function pyramid(w: number, d: number, h: number, y = 0, tone?: 'accent' | 'coral', base = true): Mesh['faces'] {
  const [x, z] = [w / 2, d / 2];
  const c: V3[] = [[-x, y, z], [x, y, z], [x, y, -z], [-x, y, -z]];
  const t: V3 = [0, y + h, 0];
  return [...c.map((p, j) => ({ pts: [p, c[(j + 1) % 4], t], edge: true, tone })), ...(base ? [{ pts: [...c].reverse(), edge: true, tone }] : [])];
}
/** A right-triangle prism lying on its long face: legs a (across) and b (up), length l. */
export function wedge(a: number, b: number, l: number): Mesh['faces'] {
  const z = l / 2;
  const A: V3[] = [[0, 0, z], [a, 0, z], [0, b, z]];
  const B: V3[] = A.map(([x, y]) => [x, y, -z]);
  return [{ pts: A }, { pts: [B[1], B[0], B[2]] }, { pts: [A[0], B[0], B[1], A[1]] }, { pts: [A[1], B[1], B[2], A[2]] }, { pts: [A[2], B[2], B[0], A[0]] }].map((f) => ({ ...f, edge: true }));
}
