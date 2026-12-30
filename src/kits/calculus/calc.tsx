import { useState } from 'react';
import { fmtR, type Markup } from '../../math/markup';
import { Rational } from '../../math/rational';
import { at, derive, exact, graphText, polyOf, put, read, shortest, show, simplify, size, sub, uses, type Node } from '../math/expr';
import { area, integrate } from './integrate';
import { eqn, fail, n, np, type Inputs, type KitField } from '../kit';
import { Plot, type PlotProps } from '../figures';
import type { EquationThing, Kind } from '../../links/things';
import { Wave } from '../toys';
import { plain } from '../math/geo';

/** Shared by the calculus subjects. */

export const fnBox = (key: string, label: string, placeholder: string, letter = 'x', more: { optional?: boolean; hint?: string; wants?: Kind } = {}): KitField => ({ kind: 'expr', key, label, placeholder, wants: 'function', ...more, reads: (v) => { try { return show(read(v, key, letter)); } catch { return null; } } });
/** A function other tools can use, under its name: f, f′. */
export const rule = (name: string, label: string, f: Node): EquationThing => ({ kind: 'equation', key: name, label, name, text: graphText(f) });
/** A number box that also takes π/4, √2 or e. */
export function point(i: Inputs, key: string, what: string): Node {
  if (!(i[key] ?? '').trim()) fail(`Give ${what} too.`, key);
  const v = read(i[key], key);
  if (uses(v)) fail('This should be a number, like 2, 1/2 or π/4.', key);
  if (!Number.isFinite(at(v, 0))) fail('That isn’t a real number.', key);
  return simplify(v);
}
export const D = (f: Node, letter = 'x'): Node => shortest(derive(f, [], letter));
export const str = (f: Node) => plain(show(f));

const ROOTS = [2, 3, 5, 6, 7, 10, 11, 13, 14, 15];
/** Spots √3/2, 5π/6 and friends in a decimal, so answers come out exact. */
export function neat(v: number): Markup | null {
  if (!Number.isFinite(v)) return null;
  if (Math.abs(v) < 1e-12) return '0';
  const frac = (x: number): [number, number] | null => { for (let d = 1; d <= 36; d++) { const k = Math.round(x * d); if (k !== 0 && Math.abs(k) < 5000 && Math.abs(x * d - k) < 1e-9 * Math.max(1, Math.abs(x * d))) return [k, d]; } return null; };
  const put1 = ([k, d]: [number, number], what: string): Markup => { const top = `${Math.abs(k) === 1 && what ? '' : Math.abs(k)}${what}`; return `${k < 0 ? '-' : ''}${d === 1 ? top : `{${top}/${d}}`}`; };
  const r = frac(v);
  if (r) return put1(r, '');
  const p = frac(v / Math.PI);
  if (p) return put1(p, 'π');
  for (const q of ROOTS) { const f = frac(v / Math.sqrt(q)); if (f && f[1] <= 12) return put1(f, `√{${q}}`); }
  return null;
}
/** The value of f at a point: exact when it can be, and always with the decimal. */
export function valueAt(f: Node, p: Node): { m: Markup; v: number; exact: boolean } {
  const v = at(f, at(p, 0));
  if (!Number.isFinite(v)) return { m: '"undefined"', v: NaN, exact: true };
  let s: Node | null = null;
  try { s = simplify(put(f, p)); } catch { /* fall through to the decimal */ }
  const r = s && exact(s);
  if (r && r.d < 10000n) return { m: fmtR(r), v, exact: true };
  const m = neat(v) ?? (s && size(s) < 9 ? show(s) : null);
  return m ? { m, v, exact: true } : { m: n(v), v, exact: false };
}
/** "√3/2 ≈ 0.866", or just the value when it's plain. */
export const both = (x: { m: Markup; v: number; exact: boolean }): Markup => (x.exact && /[√πe]|ln|log|sin|cos|tan|\//.test(x.m) ? `${x.m} ${eqn(x.v)}` : x.m);
export const isPlain = (x: { m: Markup }) => /^-?[\d.]+$/.test(x.m);
/** "= 3" or "≈ 0.8415". */
export const eqv = (x: { m: Markup; v: number; exact: boolean }): Markup => (x.exact ? `= ${both(x)}` : eqn(x.v));

/** Where a function is 0 in a stretch: sign changes, then narrowed down. Touching points count too. */
/**
 * Whether a function stays put between two x's, so its area is a number UJI can
 * trust. A blow-up can hide between sample points, and either side of one can
 * cancel out (1/x from −1 to 2), so this also adds up |f| twice, with different
 * slices, and sees if they agree.
 */
export function settles(f: (v: number) => number, A: number, B: number): boolean {
  const [lo, hi] = [Math.min(A, B), Math.max(A, B)];
  if (lo === hi) return true;
  for (let k = 1; k < 600; k++) if (!Number.isFinite(f(lo + ((hi - lo) * k) / 600))) return false;
  const size = (v: number) => Math.abs(f(v));
  const [n1, n2] = [area(size, lo, hi, 300), area(size, lo, hi, 1111)];
  const steep = Math.max(size(lo + (hi - lo) * 1e-9), size(hi - (hi - lo) * 1e-9)) > 1e6;
  const off = Math.abs(n1 - n2);
  return Number.isFinite(n1) && Number.isFinite(n2) && off <= 1e-3 * Math.max(1, n2) && !(steep && off > 1e-7 * n2);
}

export function zeros(f: (v: number) => number, lo: number, hi: number, grid = 2400): number[] {
  const out: number[] = [];
  const h = (hi - lo) / grid;
  const push = (v: number) => { const r = Math.abs(v - Math.round(v * 5040) / 5040) < 1e-9 ? Math.round(v * 5040) / 5040 : v; if (!out.some((o) => Math.abs(o - r) < h / 4)) out.push(r === 0 ? 0 : r); };
  let [px, py] = [lo, f(lo)];
  let ppy = NaN;
  for (let k = 0; k <= grid; k++) {
    const x = lo + k * h;
    const y = f(x);
    const none = (v: number) => Math.abs(v) < 1e-12;
    // A stretch that stays at 0 (a stop, or f = 0) counts where it starts and where it ends, not all along.
    if (none(y)) { if (!k || !none(py)) push(x); }
    else if (k > 1 && none(py) && none(ppy)) push(px);
    else if (k && Number.isFinite(py) && Number.isFinite(y) && py * y < 0) {
      let [a, b, fa] = [px, x, py];
      for (let j = 0; j < 80; j++) { const m = (a + b) / 2; const fm = f(m); if (fa * fm <= 0) b = m; else { a = m; fa = fm; } }
      // A jump across an asymptote isn't a zero.
      if (Math.abs(f((a + b) / 2)) < 1e-6 * Math.max(1, Math.abs(py), Math.abs(y))) push((a + b) / 2);
    } else if (k > 1 && Number.isFinite(ppy) && Math.abs(py) < Math.abs(ppy) && Math.abs(py) < Math.abs(y) && Math.abs(py) < 1e-3) {
      // Touches zero without crossing.
      let [a, b] = [x - 2 * h, x];
      for (let j = 0; j < 90; j++) { const [m1, m2] = [a + (b - a) / 3, b - (b - a) / 3]; if (Math.abs(f(m1)) < Math.abs(f(m2))) b = m2; else a = m1; }
      if (Math.abs(f((a + b) / 2)) < 1e-10) push(Number(((a + b) / 2).toPrecision(8)));
    }
    ppy = py;
    [px, py] = [x, y];
  }
  return out.sort((a, b) => a - b);
}
/** A zero written nicely: exact when it's recognisable. */
export const num1 = (v: number): { m: Markup; v: number; exact: boolean } => { const m = neat(v); return m ? { m, v, exact: true } : { m: n(v), v, exact: false }; };
/** Like num1, and it also spots 8/(9π), which turns up whenever something round fills or grows. */
export const val = (v: number): { m: Markup; v: number; exact: boolean } => {
  const q = num1(v);
  if (q.exact && !/^-?\{\d{3,}/.test(q.m)) return q;
  const near = v !== 0 ? neat(v * Math.PI) : null;
  const m = near && /^(-?)(?:\{(\d+)\/(\d+)\}|(\d+))$/.exec(near);
  return m ? { m: `${m[1]}{${m[2] ?? m[4]}/${m[3] ?? ''}π}`, v, exact: true } : q;
};
export const eqx = (v: number): Markup => { const q = num1(v); return `${q.exact ? '=' : '≈'} ${q.m}`; };

/** A stretch of x worth showing: around the interesting points, or −5 to 5. */
export function windowOf(f: (v: number) => number, marks: number[]): [number, number] {
  const ok = marks.filter(Number.isFinite);
  let [lo, hi] = ok.length ? [Math.min(...ok), Math.max(...ok)] : [-4, 4];
  let pad = Math.max(2, (hi - lo) * 0.45, Math.abs(hi) * 1e-6);
  // A steep curve would squash the interesting part flat, so stop before it runs away.
  const inner = Array.from({ length: 41 }, (_, k) => f(lo + ((hi - lo) * k) / 40)).filter(Number.isFinite);
  const tall = Math.max(4, Math.max(...inner) - Math.min(...inner));
  while (ok.length && inner.length && pad > 0.4 && Math.max(Math.abs(f(lo - pad) - f(lo)) || 0, Math.abs(f(hi + pad) - f(hi)) || 0) > 6 * tall) pad *= 0.8;
  [lo, hi] = [lo - pad, hi + pad];
  // ln x and √x have nothing on the left: don't leave half the picture empty.
  if (!Number.isFinite(f(lo)) && !Number.isFinite(f(lo / 2 - 0.01)) && lo < 0) lo = -0.12 * hi;
  return [lo, hi];
}

/** The curve with a tangent line that slides along it. */
export function Glide({ f, d, start, x, label, normal }: { f: Node; d: Node; start: number; x: [number, number]; label: string; normal?: boolean }) {
  const [v, setV] = useState(start);
  const [F, G] = [(t: number) => at(f, t), (t: number) => at(d, t)];
  const [y, m] = [F(v), G(v)];
  const ok = Number.isFinite(y) && Number.isFinite(m);
  // With a normal line both scales have to match, or the right angle won't look like one.
  const wide = Math.max(2.5, Math.min(6, Math.abs(y) || 0));
  const view: Partial<PlotProps> = normal && ok ? { x: [v - wide, v + wide], y: [y - wide * 0.6, y + wide * 0.6], square: true } : { x };
  const step = Math.max(Number(((x[1] - x[0]) / 80).toPrecision(1)), Math.abs(start) * 1e-9);
  return (
    <div className="kit-live kit-glide">
      <Plot label={label} x={x} {...view} curves={[{ f: F }, ...(ok ? [{ f: (t: number) => y + m * (t - v), tone: 'coral' as const, dash: normal }] : []), ...(ok && normal && Math.abs(m) > 1e-9 ? [{ f: (t: number) => y - (t - v) / m, tone: 'green' as const }] : [])]} vlines={ok && normal && Math.abs(m) <= 1e-9 ? [{ x: v, tone: 'green' }] : []} points={ok ? [{ x: v, y, label: `slope ${np(Number(m.toPrecision(3)))}`, tone: 'coral' }] : []} />
      <Wave label="Slide it along" value={v} min={Math.ceil(x[0] / step) * step} max={Math.floor(x[1] / step) * step} step={step} onChange={(t) => setV(Number(t.toFixed(6)))} format={(t) => `x = ${np(Number(t.toPrecision(4)))}`} tone="coral" />
    </div>
  );
}

/** A nice x to test: a small whole number where both f and what's asked are plain. */
export function niceX(f: Node, prefer: number[] = [2, 1, 3, 0, 4, -1]): number | null {
  for (const v of prefer) { const r = exact(f, Rational.of(v)); if (r && r.d <= 12n && Math.abs(r.toNumber()) < 1000) return v; }
  return null;
}
export const isPoly = (f: Node) => !!polyOf(f);
export { at, exact, polyOf, put, read, show, simplify, uses };
export type { Node };

/** ∫ of f from a to b: exact through an antiderivative when there is one, otherwise added up. */
export function integral(f: Node, a: Node, b: Node): { m: Markup; v: number; exact: boolean; F: Node | null; r: Rational | null } {
  const [A, B] = [at(a, 0), at(b, 0)];
  const v = area((q) => at(f, q), A, B, 1200);
  const r = integrate(f);
  if (r) {
    try {
      const ex = simplify(sub(simplify(put(r.F, b)), simplify(put(r.F, a))));
      const w = at(ex, 0);
      if (Math.abs(w - v) < 1e-4 * Math.max(1, Math.abs(v))) { const q = valueAt(ex, { t: 'num', v: 0, raw: '0' }); return q.exact ? { ...q, F: r.F, r: exact(ex) } : { ...val(w), F: r.F, r: null }; }
    } catch { /* decimals then */ }
  }
  return { ...val(v), F: null, r: null };
}
/** A number found by searching, as an exact expression when it's recognisable. */
export function nodeOf(v: number): Node {
  const m = neat(v);
  if (!m) return { t: 'num', v, raw: String(Number(v.toPrecision(12))) };
  return simplify(read(m.replace(/√\{(\d+)\}/g, 'sqrt($1)').replace(/\{([^/{}]*)\/([^{}]*)\}/g, '(($1)/($2))'), 'f'));
}
