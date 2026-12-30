import { Rational } from '../../math/rational';
import { fmtR, toPlain, type Markup } from '../../math/markup';
import { fmtSurd, sqrtRational, surdValue, type Surd } from '../../math/surd';
import { fail, n, frac } from '../kit';

/** Shared by the geometry subjects: exact π and √ values, points, and triangles drawn to scale. */

export const R = Rational.of;
export const plain = (m: Markup) => toPlain(m).replace(/(?<![A-Za-z]{2})-|-(?![A-Za-z]{2})/g, '−').replace(/'/g, '′').replace(/ {2,}/g, ' ');
export const DEG = 180 / Math.PI;

// ─── Exact values ──────────────────────────────────────────────────────

/** r·π as markup: 12π, {5π/6}, π. */
export function piM(r: Rational): Markup {
  if (r.isZero()) return '0';
  const s = r.isNegative() ? '-' : '';
  const a = r.abs();
  const top = a.n === 1n ? 'π' : `${a.n}π`;
  return a.d === 1n ? `${s}${top}` : `${s}{${top}/${a.d}}`;
}
/** Exact while it's short, otherwise the rounded decimal. */
export const neatR = (r: Rational): Markup => (r.d <= 1000n && r.n < 10n ** 9n ? fmtR(r) : n(r.toNumber()));

export const surd = (c: Rational | number, r: bigint | number = 1): Surd => ({ c: typeof c === 'number' ? R(c) : c, r: BigInt(r) });
export function mulSurd(a: Surd, b: Surd): Surd {
  const root = sqrtRational(R(a.r * b.r));
  return { c: a.c.mul(b.c).mul(root.c), r: root.r };
}
/** a ÷ b, with no root left on the bottom. */
export const divSurd = (a: Surd, b: Surd): Surd => mulSurd(a, { c: R(1).div(b.c.mul(R(b.r))), r: b.r });
export { fmtSurd, surdValue };

/** Reads 5, 2.5, 3/4, √3, 5√2 or 5√2/2. */
export function readSurd(raw: string, key: string, what: string): Surd {
  const s = raw.replace(/[−–]/g, '-').replace(/\s|\*|·/g, '').replace(/sqrt/gi, '√');
  const plainNumber = Rational.parse(s);
  if (plainNumber) return surd(plainNumber);
  // 1/√2, 3/2√5
  const under = /^(-?\d+(?:\.\d+)?)\/\(?(\d*)√\(?(\d+)\)*$/.exec(s);
  if (under && Number(under[3]) && under[2] !== '0') return divSurd(surd(frac(under[1])), mulSurd(surd(frac(under[2] || '1')), surd(1, BigInt(under[3]))));
  const m = /^(-?)(\d+(?:\.\d+)?(?:\/\d+)?)?√\(?(\d+)\)?(?:\/(\d+))?$/.exec(s);
  if (!m) return fail(`${what} should be a number, like 12, 3.5 or 5√2.`, key);
  const root = sqrtRational(R(BigInt(m[3])));
  let c = (m[2] ? frac(m[2]) : R(1)).mul(root.c);
  if (m[4]) {
    if (m[4] === '0') fail('Dividing by 0 doesn’t work.', key);
    c = c.div(R(BigInt(m[4])));
  }
  return { c: m[1] ? c.neg() : c, r: root.r };
}

// ─── Points ────────────────────────────────────────────────────────────

export type Pt = [Rational, Rational];
/** Reads one point: (2, −3), 2,-3 or 2 -3. */
export function readPt(raw: string, key: string): Pt {
  const s = raw.replace(/[−–]/g, '-').trim().replace(/^[A-Z]\s*=?\s*(?=\()/i, '').replace(/^\(|\)$/g, '');
  const parts = (s.includes(',') ? s.split(',') : s.split(/\s+/)).map((p) => p.trim());
  const [a, b] = [Rational.parse(parts[0] ?? ''), Rational.parse(parts[1] ?? '')];
  if (parts.length !== 2 || !a || !b) return fail('Type a point like (2, −3).', key);
  return [a, b];
}
/** A circle the way a graph reads it. */
export const circleText = (h: number, k: number, r2: number) => `(x - ${h})^2 + (y - ${k})^2 = ${r2}`.replace(/- -/g, '+ ').replace(/\(([xy]) - 0\)/g, '$1');
export const ptM = ([a, b]: Pt): Markup => `(${fmtR(a)}, ${fmtR(b)})`;
export const nums = ([a, b]: Pt): [number, number] => [a.toNumber(), b.toNumber()];

// ─── Triangles drawn to scale ──────────────────────────────────────────

export interface TriMark { text?: string; found?: boolean }
export interface TriFigProps {
  /** Side lengths: a is across from A, and so on. c lies along the bottom. */
  a: number;
  b: number;
  c: number;
  marks: Partial<Record<'a' | 'b' | 'c' | 'A' | 'B' | 'C', TriMark>>;
  names?: [string, string, string];
  /** A little square instead of an arc at this corner. */
  right?: 'A' | 'B' | 'C';
  /** Longest side this many units wide, for two triangles on one scale. */
  span?: number;
  label: string;
  w?: number;
  h?: number;
}

/** A triangle with its sides and angles labelled; what was worked out is in the accent colour. */
export function TriFig({ a, b, c, marks, names = ['A', 'B', 'C'], right, span, label, w = 260, h = 190 }: TriFigProps) {
  const cosA = Math.max(-1, Math.min(1, (b * b + c * c - a * a) / (2 * b * c)));
  const raw: [number, number][] = [[0, 0], [c, 0], [b * cosA, b * Math.sqrt(1 - cosA * cosA)]];
  const xs = raw.map((p) => p[0]);
  const ys = raw.map((p) => p[1]);
  const [w0, h0] = [Math.max(...xs) - Math.min(...xs), Math.max(...ys)];
  const [padX, padY] = [(names[0] && marks.A?.text) || (names[1] && marks.B?.text) ? 62 : 46, 30];
  const big = span ? span / Math.max(a, b, c) : 1;
  const k = Math.min((w - 2 * padX) / (w0 * big), (h - 2 * padY) / (h0 * big));
  const ox = (w - w0 * k) / 2 - Math.min(...xs) * k;
  const oy = (h + h0 * k) / 2;
  const P = raw.map(([x, y]): [number, number] => [ox + x * k, oy - y * k]);
  const mid: [number, number] = [(P[0][0] + P[1][0] + P[2][0]) / 3, (P[0][1] + P[1][1] + P[2][1]) / 3];
  const side = (i: number, j: number, m?: TriMark) => {
    if (!m?.text) return null;
    const [x, y] = [(P[i][0] + P[j][0]) / 2, (P[i][1] + P[j][1]) / 2];
    // Straight out from the side, away from the middle.
    let [nx, ny] = [P[j][1] - P[i][1], P[i][0] - P[j][0]];
    if (nx * (x - mid[0]) + ny * (y - mid[1]) < 0) [nx, ny] = [-nx, -ny];
    const d = Math.hypot(nx, ny) || 1;
    [nx, ny] = [nx / d, ny / d];
    return (
      <text x={x + nx * 9} y={y + ny * 13 + 4} textAnchor={Math.abs(nx) < 0.35 ? 'middle' : nx > 0 ? 'start' : 'end'} className={`fig-label kit-point-label ${m.found ? 'is-found' : ''}`}>
        {m.text}
      </text>
    );
  };
  const corner = (i: number, name: string, m?: TriMark) => {
    const [p, q, r] = [P[i], P[(i + 1) % 3], P[(i + 2) % 3]];
    const u = unit(p, q);
    const v = unit(p, r);
    const rad = Math.min(17, Math.hypot(q[0] - p[0], q[1] - p[1]) * 0.3, Math.hypot(r[0] - p[0], r[1] - p[1]) * 0.3);
    const s = [p[0] + u[0] * rad, p[1] + u[1] * rad];
    const e = [p[0] + v[0] * rad, p[1] + v[1] * rad];
    const out = unit(mid, p);
    const isRight = right === (['A', 'B', 'C'] as const)[i];
    return (
      <g key={i}>
        <path d={isRight ? `M${s} L${s[0] + v[0] * rad},${s[1] + v[1] * rad} L${e}` : `M${s} A${rad},${rad} 0 0 ${u[0] * v[1] - u[1] * v[0] > 0 ? 1 : 0} ${e}`} className={`fig-arc ${m?.found ? 'is-unknown' : ''}`} />
        <text x={p[0] + (i === 2 ? out[0] * 13 : i === 0 ? -8 : 8)} y={p[1] + out[1] * 13 + 4} textAnchor={i === 0 ? 'end' : i === 1 ? 'start' : out[0] > 0.45 ? 'start' : out[0] < -0.45 ? 'end' : 'middle'} className={`fig-label kit-point-label ${m?.found ? 'is-found' : ''}`}>
          {m?.text ? (name ? `${name} ${m.text}` : m.text) : name}
        </text>
      </g>
    );
  };
  return (
    <svg className="fig kit-tri" viewBox={`0 0 ${w} ${h}`} role="img" aria-label={label}>
      <path d={`M${P[0]} L${P[1]} L${P[2]} Z`} className="fig-shape" />
      {corner(0, names[0], marks.A)}
      {corner(1, names[1], marks.B)}
      {corner(2, names[2], marks.C)}
      {side(1, 2, marks.a)}
      {side(0, 2, marks.b)}
      {side(0, 1, marks.c)}
    </svg>
  );
}
const unit = (p: number[], q: number[]): [number, number] => {
  const d = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
  return [(q[0] - p[0]) / d, (q[1] - p[1]) / d];
};
