import { describe, expect, it, vi } from 'vitest';
import { kitEmpty, runKit } from '../kits/kit';
import literal, { BANK } from '../kits/math/literal';
import { runSheet } from '../math/formula/sheet';
import { linesOf, thingsOf, waysToType } from './equations';
import { planFill } from './fill';
import { sharedQuantities } from './quantities';
import { catchShell, everyExample } from './testing';
import { thingsIn } from './offers';
import type { EquationThing } from './things';
import type { WindowType } from '../state/types';

vi.mock('../components/tools/problem/ProblemShell', (real) => catchShell(real));

const all = await everyExample();
const lines = (s: (typeof all)[number]) => thingsOf(s.view, s.inputs).filter((t): t is EquationThing => t.kind === 'equation');
const solved = (type: WindowType, mode?: string, i = 0) => all.filter((s) => s.type === type && (!mode || s.mode === mode))[i];
const plan = (s: (typeof all)[number], to: WindowType) =>
  planFill(to, 'w1', sharedQuantities(s.view, s.inputs).map((q) => ({ ...q, from: 'w1', title: s.type })), thingsIn({ ...s.view, things: thingsOf(s.view, s.inputs) }), s.type);

describe('lines of math a solver shares', () => {
  it('sends f and f′ from Derivatives, and what was typed in', () => {
    expect(lines(solved('derivatives', 'rules')).map((t) => [t.name, t.text])).toEqual([['f', 'x^3 - 4x^2 + 5x - 2'], ['f′', '3x^2 - 8x + 5']]);
    expect(lines(solved('quadratic')).map((t) => t.text)).toEqual(['x² − 5x + 6 = 0', 'y = x^2 - 5x + 6']);
    expect(lines(solved('literal')).map((t) => t.text)).toEqual(['b = 2A/h − a', 'A = ½h(a + b)']);
  });
  it('leaves out numbers, units, words and chemistry', () => {
    const view = (answerPlain: string) => thingsOf({ answerPlain }, { a: '3.01e23', b: 'Ca(OH)2', c: 'm/s', d: '3 + 2i', e: '12, 15', f: '1s2 2s2', g: '5π/4' });
    for (const a of ['F = 3.4 N', 'E = 4.14 × 10⁻⁴ eV', 'x = 3 or x = 4', 'V = 72π', '26.8 m/s', '11 − 10i', 'x = 5', '(−1, 2) and (4, 7)', 'No solution', 'f(3) = 6']) expect(view(a), a).toEqual([]);
    const units = all.flatMap((s) => lines(s).filter((t) => /(^|= )[-−]?[\d.]+( × 10[^ ]+)? [A-Za-z°µΩ]+(\/\S+)?$/.test(t.text)).map((t) => `${s.type}: ${t.text}`));
    expect(units).toEqual([]);
  });
  it('goes into a box the way that box reads it', () => {
    expect(waysToType('x² − 4', 'equation')).toEqual(['x² − 4 = 0']);
    expect(waysToType('y = x² − 4', 'function')[0]).toBe('x² − 4');
    expect(waysToType('x² − 4 = 0', 'curve')).toEqual(['y = x² − 4']);
    expect(waysToType('y = mx + b', 'equation')[0]).toBe('y = mx + b');
    expect(waysToType('2x + 3 = 7', 'function')).toEqual([]);
    expect(waysToType('3t² − 2t', 'function')).toContain('3x² − 2x');
  });
  it('shares the lines of a graph, but not ones that came from a link', () => {
    expect(linesOf([{ id: '1', text: 'y = x^2' }, { id: '2', text: 'y = 2x', link: {} }, { id: '3', text: '(1, 2)' }, { id: '4', text: 'a = 2' }], 'On the graph').map((t) => t.kind === 'equation' && t.text)).toEqual(['y = x^2']);
  });
});

describe('equations from one tool to the next', () => {
  it('sends the function on, not the answer about it', async () => {
    expect((await plan(solved('derivatives', 'tangent'), 'optimization'))!.inputs.f).toBe('x² − 3x + 1');
    expect((await plan(solved('integrals', 'anti'), 'motionCalc'))!.inputs).toMatchObject({ mode: 'vel', v: '3t² − 4t + 5' });
    expect((await plan(solved('motionCalc', 'pos'), 'integrals'))!.inputs.f).toBe('3x² − 12x + 9');
  });
  it('goes between factoring and the quadratic formula', async () => {
    expect((await plan(solved('factoring'), 'quadratic'))!.inputs.eq).toBe('x² + 5x + 6 = 0');
    expect((await plan(solved('quadratic'), 'factoring'))!.inputs.expr).toBe('x² − 5x + 6');
  });
  it('sends two curves and where they cross to Area & volume', async () => {
    expect((await plan(solved('nonlinear'), 'areaVolume'))!.inputs).toMatchObject({ mode: 'between', f: 'x² − 2x − 1', g: 'x + 3', a: '-1', b: '4' });
  });
  it('sends a curve to Conics, not a crossing point as its center', async () => {
    expect((await plan(solved('nonlinear'), 'conics'))!.inputs).toMatchObject({ mode: 'eq', eq: 'y = x² − 2x − 1' });
  });
  it('sends both equations of a system, or neither', async () => {
    expect((await plan(solved('matrices', 'solve', 1), 'systems') ?? (await plan(solved('matrices', 'solve', 0), 'systems')))!.inputs).toMatchObject({ eq1: '2x + 3y = 12', eq2: 'x − y = 1' });
    expect((await plan(solved('systems'), 'nonlinear'))?.inputs.p ?? '').toBe('');
  });
});

describe('a rearranged formula in the Formula window', () => {
  it('works out to the same thing as the one it came from', () => {
    const wrong: string[] = [];
    for (const [eq, v] of BANK) {
      const r = runKit(literal, { ...kitEmpty(literal), eq, for: v });
      if (!r.ok || !r.sheet) { wrong.push(`${eq}: no sheet`); continue; }
      const names = [...new Set(r.sheet.lines.split('=')[1].replace(/sqrt|asin|acos|atan|ln|pi|\be\b/g, ' ').match(/[A-Za-z](_\w+)?/g) ?? [])];
      const values = Object.fromEntries(names.map((n, i) => [n, { value: String([2.5, 1.5, 3.5, 1.25, 4.5][i % 5]), unit: '' }]));
      const run = runSheet({ ...r.sheet, values, sigFigs: 6, angle: 'rad' });
      const got = run.result?.ok ? run.result.values[v]?.value.v : undefined;
      if (got === undefined) { wrong.push(`${eq} → ${r.sheet.lines}: ${run.problems.map((p) => p.message).join() || JSON.stringify(run.result).slice(0, 150)}`); continue; }
      const [l, rt] = eq.split('=');
      const back = runSheet({ lines: `Z = ${l} - (${rt})`, values: { ...values, [v]: { value: String(got), unit: '' } }, find: ['Z'], sigFigs: 6, angle: 'rad' });
      const z = back.result?.ok ? back.result.values.Z?.value.v : NaN;
      if (!(Math.abs(z!) < 1e-6)) wrong.push(`${eq} → ${r.sheet.lines}: off by ${z} ${back.problems.map((p) => p.message).join()}`);
    }
    expect(wrong).toEqual([]);
  });
});
