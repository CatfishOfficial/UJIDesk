import type { ReactNode } from 'react';
import { Fig, Tag, type Label } from '../components/tools/figures';
import { figEdit } from '../components/tools/problem/fields';
import { readNumber } from '../math/surd';
import type { Inputs, Picture } from './kit';
import { shapeWithX } from './math/triangleX';

/** Triangles you type on: a box on every side and corner, and the shape follows the numbers. */

type Part = 'a' | 'b' | 'c' | 'A' | 'B' | 'C';
type Known = Partial<Record<Part, number>>;
type Pt = [number, number];
const RAD = Math.PI / 180;
/** Slimmer corners than this can't hold their labels. */
const SLIM = 27;

/** A typed number, once it reads as one that's more than 0. */
export const typed = (i: Inputs, key: string): number | undefined => {
  const v = readNumber((i[key] ?? '').replace('°', ''))?.value;
  return v !== undefined && Number.isFinite(v) && v > 0 ? v : undefined;
};

/** Angles A, B and C to draw, from whatever has been typed so far. A sketch until there's enough. */
export function sketch(k: Known): [number, number, number] {
  const usual: [number, number, number] = [62, 48, 70];
  const S = ['a', 'b', 'c'] as const;
  const N = ['A', 'B', 'C'] as const;
  const L = S.map((s) => k[s]);
  const G = N.map((s) => (k[s] !== undefined && k[s]! < 180 ? k[s] : undefined));
  const angle = (opp: number, p: number, q: number) => Math.acos(Math.max(-1, Math.min(1, (p * p + q * q - opp * opp) / (2 * p * q)))) / RAD;
  let out: number[] | undefined;
  const known = [0, 1, 2].filter((j) => G[j] !== undefined);
  if (known.length >= 2 && G[known[0]]! + G[known[1]]! < 180) {
    out = [...usual];
    const [p, q] = known;
    [out[p], out[q], out[3 - p - q]] = [G[p]!, G[q]!, 180 - G[p]! - G[q]!];
  } else if (L.every((v) => v !== undefined)) {
    const [a, b, c] = L as number[];
    if (a < b + c && b < a + c && c < a + b) out = [angle(a, b, c), angle(b, a, c), angle(c, a, b)];
  } else if (known.length === 1) {
    const j = known[0];
    const [p, q] = [0, 1, 2].filter((m) => m !== j);
    const A = G[j]!;
    if (L[p] && L[q]) {
      const opp = Math.sqrt(L[p]! ** 2 + L[q]! ** 2 - 2 * L[p]! * L[q]! * Math.cos(A * RAD));
      out = [];
      [out[j], out[p], out[q]] = [A, angle(L[p]!, opp, L[q]!), angle(L[q]!, opp, L[p]!)];
    } else {
      const s = L[p] ? p : q;
      const sin = L[j] && L[s] ? (L[s]! * Math.sin(A * RAD)) / L[j]! : 2;
      const other = sin <= 1 ? Math.asin(sin) / RAD : 0;
      const at = sin <= 1 && A + other < 180 ? other : (180 - A) * 0.45;
      out = [];
      [out[j], out[s], out[3 - j - s]] = [A, at, 180 - A - at];
    }
  } else {
    const two = [0, 1, 2].filter((j) => L[j] !== undefined);
    if (two.length === 2) {
      const [p, q] = two;
      const [u, v] = [L[p]!, L[q]!];
      const third = Math.sqrt(u * u + v * v - 2 * u * v * Math.cos(usual[3 - p - q] * RAD));
      out = [];
      [out[p], out[q], out[3 - p - q]] = [angle(u, v, third), angle(v, u, third), usual[3 - p - q]];
    }
  }
  if (!out || out.some((v) => !Number.isFinite(v))) return usual;
  const wide = out.map((v) => Math.max(v, SLIM));
  // What the slim corners gained comes off the wide ones.
  const extra = wide.reduce((s, v) => s + v, 0) - 180;
  const room = wide.reduce((s, v) => s + (v - SLIM), 0);
  return wide.map((v) => v - (extra * (v - SLIM)) / (room || 1)) as [number, number, number];
}

const toward = (p: Pt, q: Pt): Pt => {
  const d = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
  return [(q[0] - p[0]) / d, (q[1] - p[1]) / d];
};

/** The drawing: labels on sides a, b, c (c along the bottom), at corners A, B, C, and one in the middle. */
export function TriPicture({ angles, labels, middle, label, size = 1, W = 300, H = 204, className = '' }: { angles: [number, number, number]; labels: Partial<Record<Part, Label>>; middle?: Label; label: string; /** Smaller than 1 to draw it smaller in the same frame. */ size?: number; W?: number; H?: number; className?: string }) {
  const [a, b, c] = angles.map((v) => Math.sin(v * RAD));
  void a;
  const raw: Pt[] = [[0, 0], [c, 0], [b * Math.cos(angles[0] * RAD), b * Math.sin(angles[0] * RAD)]];
  const xs = raw.map((p) => p[0]);
  const [x0, w0, h0] = [Math.min(...xs), Math.max(...xs) - Math.min(...xs), raw[2][1]];
  const corners = !!(labels.A || labels.B || labels.C);
  const padX = corners ? 56 : 48;
  const [top, foot] = [corners ? 26 : 12, 26];
  const k = Math.min((W - 2 * padX) / w0, (H - top - foot) / h0) * size;
  const ox = (W - w0 * k) / 2 - x0 * k;
  const oy = (H + top - foot + h0 * k) / 2;
  const P = raw.map(([x, y]): Pt => [ox + x * k, oy - y * k]);
  const mid: Pt = [(P[0][0] + P[1][0] + P[2][0]) / 3, (P[0][1] + P[1][1] + P[2][1]) / 3];
  // The bottom corners' labels lean in under the base, and move out when it's short and has a label of its own.
  const lean = Math.max(-14, Math.min(18, (c * k - 118) / 3.4));
  const side = (i: number, j: number, m?: Label) => {
    if (!m) return null;
    const [x, y] = [(P[i][0] + P[j][0]) / 2, (P[i][1] + P[j][1]) / 2];
    let [nx, ny] = [P[j][1] - P[i][1], P[i][0] - P[j][0]];
    if (nx * (x - mid[0]) + ny * (y - mid[1]) < 0) [nx, ny] = [-nx, -ny];
    const d = Math.hypot(nx, ny) || 1;
    [nx, ny] = [nx / d, ny / d];
    return <Tag x={x + nx * 9} y={y + ny * 14} anchor={Math.abs(nx) < 0.35 ? 'middle' : nx > 0 ? 'start' : 'end'} label={m} />;
  };
  const corner = (i: number, m?: Label) => {
    if (!m) return null;
    const [p, q, r] = [P[i], P[(i + 1) % 3], P[(i + 2) % 3]];
    const [u, v] = [toward(p, q), toward(p, r)];
    const rad = Math.min(17, Math.hypot(q[0] - p[0], q[1] - p[1]) * 0.3, Math.hypot(r[0] - p[0], r[1] - p[1]) * 0.3);
    const at = (d: Pt, n = rad): Pt => [p[0] + d[0] * n, p[1] + d[1] * n];
    const square = Math.abs(angles[i] - 90) < 0.05;
    const box: Pt = [p[0] + (u[0] + v[0]) * 11, p[1] + (u[1] + v[1]) * 11];
    return (
      <g>
        <path d={square ? `M${at(u, 11)} L${box} L${at(v, 11)}` : `M${at(u)} A${rad},${rad} 0 0 ${u[0] * v[1] - u[1] * v[0] > 0 ? 1 : 0} ${at(v)}`} className={`fig-arc ${m.unknown ? 'is-unknown' : ''}`} />
        <Tag x={p[0] + (i === 0 ? lean : i === 1 ? -lean : 0)} y={i === 2 ? p[1] - 14 : p[1] + 14} anchor={i === 0 ? 'end' : i === 1 ? 'start' : 'middle'} label={m} />
      </g>
    );
  };
  return (
    <Fig W={W} H={H} className={`fig-any ${className}`} label={label}>
      <path d={`M${P[0]} L${P[1]} L${P[2]} Z`} className="fig-shape" />
      {corner(0, labels.A)}
      {corner(1, labels.B)}
      {corner(2, labels.C)}
      {side(1, 2, labels.a)}
      {side(0, 2, labels.b)}
      {side(0, 1, labels.c)}
      {middle && <Tag x={mid[0]} y={mid[1] + 2} label={middle} />}
    </Fig>
  );
}

/** A side or corner as a box: "a = [  ]", "A = [  ]°". */
export const partBox = (p: Picture, key: string, name: string, angle: boolean, first = false): Label => ({
  text: name,
  unknown: !p.inputs[key]?.trim(),
  edit: figEdit(p, key, `${angle ? 'Angle' : 'Side'} ${name}`, { prefix: `${name} =`, suffix: angle ? '°' : undefined, inputRef: first ? p.firstRef : undefined }),
});

/** A picture with the hint that goes under it. */
export function Typed({ children, hint }: { children: ReactNode; hint: ReactNode }) {
  return (
    <div className="geo-inputs">
      {children}
      <p className="muted small geo-hint">{hint}</p>
    </div>
  );
}

const PARTS = [['a', 'a'], ['b', 'b'], ['c', 'c'], ['A', 'aA'], ['B', 'bA'], ['C', 'cA']] as const;
/** The whole triangle with all six parts to type: sides a, b, c and angles aA, bA, cA. */
export function AllSix({ p, hint }: { p: Picture; hint: string }) {
  // With x in it, the shape is only known once x is.
  const real = shapeWithX(p.inputs);
  const angles = sketch(real ? { A: real[0], B: real[1], C: real[2] } : Object.fromEntries(PARTS.map(([part, key]) => [part, typed(p.inputs, key)])));
  return (
    <Typed hint={hint}>
      <TriPicture angles={angles} label="Triangle to type on" labels={Object.fromEntries(PARTS.map(([part, key]) => [part, partBox(p, key, part, part < 'a', part === 'a')]))} />
    </Typed>
  );
}
