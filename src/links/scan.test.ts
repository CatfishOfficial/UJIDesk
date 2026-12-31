import { describe, expect, it, vi } from 'vitest';
import { sharedQuantities } from './quantities';
import { catchShell, everyExample } from './testing';
import { boxFor } from '../math/graph/lookAt';
import { runProgram } from '../math/graph/program';
import { canDraw, lookFor } from './sync';
import { asText } from './things';
import { linkUnit, sameAmount } from './units';
import type { Quantity } from './types';

vi.mock('../components/tools/problem/ProblemShell', (real) => catchShell(real));

const all = await everyExample();
const shared = (s: (typeof all)[number]): Quantity[] => sharedQuantities(s.view, s.inputs);

const DIGITS = '⁰¹²³⁴⁵⁶⁷⁸⁹';
/** One plain answer: "x = 3/4", "12.5 cm", "≈ 4.2 × 10⁷ m", "30%". Anything else ("3x² + 1") isn't a number. */
const PLAIN = /^(?:[^=≈<>²³+]{0,24}[=≈]\s*)?\$?([-−]?\d[\d,]*(?:\.\d+)?)(?:\s*×\s*10([⁻⁰¹²³⁴⁵⁶⁷⁸⁹]+)|\/(\d+(?:\.\d+)?))?\s*([^\d\s=][^\d=<>+]*)?$/;
function plainNumber(part: string): { value: number; unit: string; round: number } | null {
  const m = PLAIN.exec(part.trim());
  if (!m) return null;
  const unit = m[4]?.trim() ?? '';
  if (unit && !linkUnit(unit)) return null;
  const p = m[2] ? 10 ** Number([...m[2]].map((c) => (c === '⁻' ? '-' : DIGITS.indexOf(c))).join('')) : 1;
  // Half of its last written digit: how far off rounding can put it.
  const round = (0.5 * 10 ** -(m[1].split('.')[1]?.length ?? 0) * p) / Number(m[3] ?? 1);
  return { value: (Number(m[1].replace(/,/g, '').replace('−', '-')) * p) / Number(m[3] ?? 1), unit, round: /[.⁻]/.test(m[0]) ? round : 0 };
}

const close = (a: number, b: number) => Math.abs(a - b) <= 0.006 * Math.max(Math.abs(a), Math.abs(b)) + 1e-12;
const find = (type: string, mode: string, i = 0) => all.filter((s) => s.type === type && s.mode === mode)[i];
const named = (type: string, mode: string, i = 0) => Object.fromEntries(shared(find(type, mode, i)).map((q) => [q.symbol ?? q.label, Number(q.value.toPrecision(4))]));

const box0 = { xmin: -10, xmax: 10, ymin: -7, ymax: 7 };
describe('what solvers draw on a graph', () => {
  const drawing = all.filter((s) => canDraw(s.view));
  it('reads every line without a mistake, and draws something', () => {
    const wrong: string[] = [];
    for (const s of drawing) {
      const { look } = lookFor(s.view);
      runProgram(look.map((text, i) => ({ id: String(i), text, domain: i === 0 ? s.view.graph?.domain : undefined }))).forEach((r, i) => {
        if (r.status !== 'ok' || !r.plots.length) wrong.push(`${s.type}.${s.mode}: ${look[i].slice(0, 120)} — ${r.error ?? 'draws nothing'}`);
      });
    }
    expect(wrong).toEqual([]);
  });
  it('is all in view', () => {
    const out: string[] = [];
    for (const s of drawing) {
      const to = lookFor(s.view);
      const b = boxFor(to, box0) ?? box0;
      const [w, h] = [(b.xmax - b.xmin) * 0.02, (b.ymax - b.ymin) * 0.02];
      const lost = [...(to.points ?? []), ...(to.around ?? [])].filter(([x, y]) => x < b.xmin - w || x > b.xmax + w || y < b.ymin - h || y > b.ymax + h);
      if (lost.length) out.push(`${s.type}.${s.mode}: ${JSON.stringify(lost[0])} is outside ${JSON.stringify(b)}`);
      if (!Object.values(b).every(Number.isFinite) || b.xmax <= b.xmin || b.ymax <= b.ymin) out.push(`${s.type}.${s.mode}: bad frame ${JSON.stringify(b)}`);
    }
    expect(out).toEqual([]);
  });
  it('gives points a box can read', () => {
    for (const s of all) for (const t of s.view.things ?? []) if ('at' in t) for (const kind of ['point', 'points'] as const) for (const o of asText(t, kind)) {
      const n = [...o.text.matchAll(/\(([−\d.e]+), ([−\d.e]+)\)/g)];
      expect(n.length, `${s.type}.${s.mode}: ${o.text}`).toBe(kind === 'point' ? 1 : t.at.length);
    }
  });
});

describe('what solvers share', () => {
  it('uses units UJI knows', () => {
    const odd = new Set<string>();
    for (const s of all) for (const q of shared(s)) if (q.unit && !linkUnit(q.unit)) odd.add(`${s.type}.${s.mode}: ${q.symbol ?? q.label} in ${q.unit}`);
    expect([...odd]).toEqual([]);
  });

  it('shares every number in the answer', () => {
    const missing: string[] = [];
    let judged = 0;
    for (const s of all) {
      const qs = shared(s);
      for (const part of s.view.answerPlain.split(/,(?!\d{3}(?!\d))\s*|;\s*|\s+and\s+|\s+or\s+/)) {
        const n = plainNumber(part);
        if (!n) continue;
        judged++;
        // Two modes are a list, not a number.
        if (s.type === 'stats' && !/^[a-z]/i.test(part)) continue;
        // "11.19% H" is a percent, and 30% can be shared as the 0.3 it is.
        const said = { value: n.value, unit: /^%/.test(n.unit) ? '%' : n.unit || undefined };
        const heard = (q: Quantity) => sameAmount(q, said) || ((!q.unit || q.unit === said.unit) && Math.abs(q.value - n.value) <= n.round) || (said.unit === '%' && !q.unit && close(q.value, n.value / 100));
        if (!qs.some(heard)) missing.push(`${s.type}.${s.mode}: ${part.trim()} in "${s.view.answerPlain}" — shares ${qs.map((q) => `${q.symbol ?? q.label}=${Number(q.value.toPrecision(4))}${q.unit ?? ''}`).join(', ') || 'nothing'}`);
      }
    }
    expect(judged).toBeGreaterThan(300);
    expect(missing).toEqual([]);
  });

  it('reads answers with roots and π in them', () => {
    expect(named('solids', 'vol')).toMatchObject({ V: 226.2 });
    expect(named('pythag', 'trap')).toMatchObject({ x: 7.211 });
    expect(named('trigEq', 'solve')).toBeTruthy();
  });

  it('makes no numbers out of an expression', () => {
    for (const [type, mode] of [['balance', 'balance'], ['polynomials', 'multiply'], ['inequality', 'linear']]) expect(shared(find(type, mode))).toEqual([]);
  });

  it('names each value once', () => {
    const twice: string[] = [];
    for (const s of all) {
      const keys = shared(s).map((q) => q.key);
      if (new Set(keys).size < keys.length) twice.push(`${s.type}.${s.mode}: ${keys.join(', ')}`);
    }
    expect([...new Set(twice)]).toEqual([]);
  });
});
