import { Rational } from '../../math/rational';
import { fmtR, type Markup } from '../../math/markup';
import type { NumberLineProps } from '../figures';

/** Solution sets on the number line: a list of stretches, each with open or closed ends. */

export interface End {
  v: number;
  m: Markup;
}
export interface Stretch {
  /** null goes on forever. */
  a: End | null;
  b: End | null;
  /** Whether each end is left out (an open dot). */
  ao: boolean;
  bo: boolean;
}
export type SolutionSet = Stretch[];
export type Op = '<' | '>' | '≤' | '≥';

export const endR = (r: Rational): End => ({ v: r.toNumber(), m: fmtR(r) });
export const ALL: SolutionSet = [{ a: null, b: null, ao: true, bo: true }];
export const NONE: SolutionSet = [];
const EPS = 1e-9;

export const ray = (op: Op, at: End): SolutionSet =>
  op === '<' || op === '≤' ? [{ a: null, b: at, ao: true, bo: op === '<' }] : [{ a: at, b: null, ao: op === '>', bo: true }];

export const flip = (op: Op): Op => (({ '<': '>', '>': '<', '≤': '≥', '≥': '≤' }) as const)[op];
export const holds = (l: number, op: Op, r: number) => (op === '<' ? l < r - EPS : op === '>' ? l > r + EPS : op === '≤' ? l <= r + EPS : l >= r - EPS);

export function both(p: SolutionSet, q: SolutionSet): SolutionSet {
  const out: SolutionSet = [];
  for (const s of p)
    for (const t of q) {
      const [a, ao] = higher(s, t);
      const [b, bo] = lower(s, t);
      if (a && b && (a.v > b.v + EPS || (Math.abs(a.v - b.v) < EPS && (ao || bo)))) continue;
      out.push({ a, b, ao, bo });
    }
  return tidy(out);
}
const higher = (s: Stretch, t: Stretch): [End | null, boolean] => {
  if (!s.a) return [t.a, t.ao];
  if (!t.a) return [s.a, s.ao];
  if (Math.abs(s.a.v - t.a.v) < EPS) return [s.a, s.ao || t.ao];
  return s.a.v > t.a.v ? [s.a, s.ao] : [t.a, t.ao];
};
const lower = (s: Stretch, t: Stretch): [End | null, boolean] => {
  if (!s.b) return [t.b, t.bo];
  if (!t.b) return [s.b, s.bo];
  if (Math.abs(s.b.v - t.b.v) < EPS) return [s.b, s.bo || t.bo];
  return s.b.v < t.b.v ? [s.b, s.bo] : [t.b, t.bo];
};

export const either = (p: SolutionSet, q: SolutionSet): SolutionSet => tidy([...p, ...q]);

/** Sorted, with stretches that touch joined together. */
function tidy(set: SolutionSet): SolutionSet {
  const sorted = [...set].sort((x, y) => (x.a?.v ?? -Infinity) - (y.a?.v ?? -Infinity) || Number(x.ao) - Number(y.ao));
  const out: SolutionSet = [];
  for (const s of sorted) {
    const last = out[out.length - 1];
    const touch = last && (!last.b || !s.a || s.a.v < last.b.v - EPS || (Math.abs(s.a.v - last.b.v) < EPS && !(s.ao && last.bo)));
    if (!touch) out.push({ ...s });
    else if (last.b && (!s.b || s.b.v > last.b.v + EPS)) {
      last.b = s.b;
      last.bo = s.bo;
    } else if (last.b && s.b && Math.abs(s.b.v - last.b.v) < EPS) last.bo = last.bo && s.bo;
  }
  return out;
}

const isPoint = (s: Stretch) => !!s.a && !!s.b && Math.abs(s.a.v - s.b.v) < EPS;

/** "x < 3", "-2 ≤ x < 5", "x < 1  or  x > 4". */
export function asInequality(set: SolutionSet, v: string): Markup {
  if (!set.length) return '"No solution"';
  if (set.length === 1 && !set[0].a && !set[0].b) return '"All real numbers"';
  // Everything but one number reads best as x ≠ 3.
  if (set.length === 2 && !set[0].a && !set[1].b && set[0].b && set[1].a && Math.abs(set[0].b.v - set[1].a.v) < EPS) return `${v} ≠ ${set[0].b.m}`;
  return set
    .map((s) =>
      isPoint(s) ? `${v} = ${s.a!.m}` : s.a && s.b ? `${s.a.m} ${s.ao ? '<' : '≤'} ${v} ${s.bo ? '<' : '≤'} ${s.b.m}` : s.a ? `${v} ${s.ao ? '>' : '≥'} ${s.a.m}` : `${v} ${s.bo ? '<' : '≤'} ${s.b!.m}`,
    )
    .join('  "or"  ');
}

/** Interval notation: (-∞, 3], (1, 4) ∪ [7, ∞). */
export function asIntervals(set: SolutionSet): Markup {
  if (!set.length) return '∅';
  return set.map((s) => (isPoint(s) ? `"{"${s.a!.m}"}"` : `${s.ao ? '(' : '"["'}${s.a ? s.a.m : '-∞'}, ${s.b ? s.b.m : '∞'}${s.bo ? ')' : '"]"'}`)).join(' ∪ ');
}

export function asNumberLine(set: SolutionSet): Pick<NumberLineProps, 'spans' | 'dots'> {
  const dots: NumberLineProps['dots'] = [];
  const add = (e: End | null, open: boolean) => {
    if (!e) return;
    const seen = dots.find((d) => Math.abs(d.x - e.v) < EPS);
    if (seen) seen.open = seen.open && open;
    else dots.push({ x: e.v, open, label: plainEnd(e.m) });
  };
  for (const s of set) {
    add(s.a, s.ao);
    add(s.b, s.bo);
  }
  return { spans: set.map((s) => ({ from: s.a?.v ?? null, to: s.b?.v ?? null })), dots };
}
const plainEnd = (m: Markup) => m.replace(/\{(-?[^{}]+)\/([^{}]+)\}/g, '$1/$2').replace(/√\{([^}]+)\}/g, '√$1').replace(/-/g, '−');

export const contains = (set: SolutionSet, x: number) => set.some((s) => (!s.a || (s.ao ? x > s.a.v + EPS : x >= s.a.v - EPS)) && (!s.b || (s.bo ? x < s.b.v - EPS : x <= s.b.v + EPS)));
