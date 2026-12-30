import { describe, expect, it } from 'vitest';
import { needsX, rightWithX, type RightNames } from './rightX';
import { similarProblem } from '../../math/similar';

const TRIG: RightNames = { parts: { angle: { key: 'angle', say: 'angle', sym: 'A' }, opp: { key: 'opp', say: 'opposite side', sym: 'opp' }, adj: { key: 'adj', say: 'adjacent side', sym: 'adj' }, hyp: { key: 'hyp', say: 'hypotenuse', sym: 'hyp' } } };
const PYTH: RightNames = { parts: { opp: { key: 'a', say: 'leg a', sym: 'a' }, adj: { key: 'b', say: 'leg b', sym: 'b' }, hyp: { key: 'c', say: 'hypotenuse', sym: 'c' } } };
const get = (i: Record<string, string>, n: RightNames) => { const r = rightWithX(i, n); return r.ok ? r.answerPlain : `error: ${r.error}`; };

describe('right triangles with x', () => {
  it.each([
    [{ a: 'x', b: 'x + 2', c: '10' }, PYTH, /^x = 6, a = 6, b = 8/],
    [{ a: 'x', b: 'x + 7', c: 'x + 8' }, PYTH, /^x = 5, a = 5, b = 12, c = 13/],
    [{ a: '6', b: 'x', c: 'x + 2' }, PYTH, /^x = 8, b = 8, c = 10/],
    [{ a: 'x', b: '4', c: '' }, PYTH, /error.*all three sides/],
    [{ a: '9', b: 'x', c: '9' }, PYTH, /error/],
    [{ angle: '30', opp: 'x + 2', adj: '', hyp: '3x' }, TRIG, /^x = 4, opp = 6, hyp = 12, adj ≈ 10\.39/],
    [{ angle: '2x + 10', opp: '5', adj: '5', hyp: '' }, TRIG, /^x = 17\.5, A = 45°, hyp ≈ 7\.071/],
    [{ angle: 'x', opp: '', adj: 'x', hyp: '60' }, TRIG, /^x ≈ 4\d/],
  ] as const)('%j', (i, names, want) => expect(get(i as Record<string, string>, names)).toMatch(want));
  it('a lone x beside two numbers just marks what to find', () => {
    expect(needsX({ a: '3', b: 'x', c: '5' }, PYTH)).toBe(false);
    expect(needsX({ angle: '35', opp: 'x', adj: '', hyp: '10' }, TRIG)).toBe(false);
    expect(needsX({ a: '3', b: 'x + 1', c: '5' }, PYTH)).toBe(true);
    expect(needsX({ a: 'x', b: 'x', c: '5' }, PYTH)).toBe(true);
  });
  it('makes more like it, and they all solve', () => {
    for (let s = 1; s < 80; s++) {
      const p = similarProblem('pythag', { mode: 'one', a: 'x', b: 'x + 2', c: '10' }, s)!;
      expect(get(p, PYTH), JSON.stringify(p)).toMatch(/^x = \d+, /);
      const t = similarProblem('trig', { angle: '30', opp: 'x + 2', adj: '', hyp: '3x' }, s)!;
      expect(get(t, TRIG), JSON.stringify(t)).toMatch(/^x [=≈] /);
    }
  });
});
