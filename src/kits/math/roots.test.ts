import { describe, expect, it } from 'vitest';
import { parsePoly } from '../../math/poly';
import { toPlain } from '../../math/markup';
import { loadKit } from '../load';
import { kitEmpty, runKit, type KitDef } from '../kit';
import type { KitType } from '../meta';
import { numericRoots, realRoots, rootIs } from './roots';

const poly = (s: string) => { const p = parsePoly(s); if (!p.ok) throw new Error(p.error); return p.value.poly; };
const say = (s: string) => realRoots(poly(s)).map((r) => toPlain(rootIs(r)) + (r.times > 1 ? ` ×${r.times}` : ''));
const ask = async (type: KitType, inputs: Record<string, string>) => {
  const kit = (await loadKit(type)) as KitDef;
  const r = runKit(kit, { ...kitEmpty(kit), ...inputs });
  return r?.ok ? r.answerPlain : `✗ ${r?.error}`;
};

describe('roots', () => {
  it('stay exact when a quartic splits into two quadratics', () => {
    expect(say('x^4 - 5x^2 + 6')).toEqual(['x = -√3', 'x = -√2', 'x = √2', 'x = √3']);
    expect(say('x^4 - 4x^2 + 4')).toEqual(['x = -√2 ×2', 'x = √2 ×2']);
    expect(say('x^4 + 4')).toEqual([]);
  });
  it('say ≈ when they’re rounded, even to something short', async () => {
    expect(await ask('rational', { mode: 'solve', eq: '3/(x-1) + 3/x = x' })).toBe('x ≈ −2.2534 or x ≈ 0.48 or x ≈ 2.7734');
  });
  it('finds roots right next to each other, and ones far apart', () => {
    // (x − 1)(x − 1.001)(x − 1000)
    const near = numericRoots(poly('x^3 - 1002.001x^2 + 2002.001x - 1001'));
    expect(near.map((r) => r.v)).toEqual([expect.closeTo(1, 6), expect.closeTo(1.001, 6), expect.closeTo(1000, 6)]);
  });
});

describe('absolute values, a stretch at a time', () => {
  it.each([
    ['|x − 1| + |x + 2| = 5', 'x = −3 or x = 2'],
    ['|x − 1| + |x + 2| = 3', '−2 ≤ x ≤ 1'],
    ['|x − 1| + |x + 2| < 5', '−3 < x < 2'],
    ['|x − 1| > |x + 3|', 'x < −1'],
    ['2|x + 8| + 3 = |4x|', 'x = −19/6 or x = 19/2'],
    ['-2|x − 1| = |x + 3|', 'No solution'],
    ['|x + 6| = -x - 6', 'x ≤ −6'],
  ])('%s', async (abs, want) => expect(await ask('absValue', { mode: 'abs', abs })).toBe(want));
});

describe('equations that used to be refused', () => {
  it.each<[KitType, Record<string, string>, string]>([
    ['logs', { mode: 'inlog', leq: 'ln(x) + ln(x − 3) = 2' }, 'x = (3 + √(4e² + 9))/2'],
    ['logs', { mode: 'inlog', leq: 'ln(x + 2) − ln(x − 1) = 2' }, 'x = (e² + 2)/(e² − 1)'],
    ['logs', { mode: 'inlog', leq: 'log₂x = 5' }, 'x = 32'],
    ['logs', { mode: 'inlog', leq: 'log_2 3x = 4' }, 'x = 16/3'],
    ['radicalEq', { mode: 'solve', eq: '(x + 5)^(2/3) = 0' }, 'x = −5'],
    ['trigEq', { mode: 'solve', eq: 'cos x = cos x' }, 'True for every x'],
    ['trigEq', { mode: 'solve', c_unit: 'rad', eq: '2cos^2 x + cosx − 1 = 0' }, 'x = π/3, π, 5π/3'],
    ['trigEq', { mode: 'solve', c_unit: 'rad', eq: '3tan 2x = 3' }, 'x = π/8, 5π/8, 9π/8, 13π/8'],
    ['derivatives', { mode: 'tangent', f: 'ln 2x', a: '1' }, 'y = x − 1 + ln(2)'],
    ['derivatives', { mode: 'tangent', f: 'sin x', a: 'π/4' }, 'y = √2/2 · x − √2π/8 + √2/2'],
  ])('%s %o', async (type, inputs, want) => expect(await ask(type, inputs)).toBe(want));
});
