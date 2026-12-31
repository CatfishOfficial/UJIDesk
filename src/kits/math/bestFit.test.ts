import { describe, expect, it } from 'vitest';
import { runKit } from '../kit';
import { bestLine } from './bestFit';
import kit from './spread';

const run = (pts: string, at = '') => runKit(kit, { mode: 'line', pts, at });
const good = (pts: string, at = '') => {
  const r = run(pts, at);
  if (!r.ok) throw new Error(r.error);
  return r;
};

describe('the line of best fit', () => {
  it('matches answers worked out by hand', () => {
    // x̄ 2.5, ȳ 4.75, 9.5 over 5.
    expect(good('(1, 2), (2, 4), (3, 5), (4, 8)').answerPlain).toBe('y = 1.9x');
    // Points on a line give that line exactly.
    const r = good('(0, 3), (1, 5), (2, 7), (5, 13)');
    expect(r.answerPlain).toBe('y = 2x + 3');
    expect(r.quantities!.find((q) => q.key === 'r')!.value).toBe(1);
    expect(good('(0, 3), (1, 2), (2, 1)').answerPlain).toBe('y = −x + 3');
  });
  it('reads two rows as well as points', () => {
    expect(good('1, 2, 3, 4; 2, 4, 5, 8').answerPlain).toBe('y = 1.9x');
    expect(good('x: 1 2 3 4; y: 2 4 5 8').answerPlain).toBe('y = 1.9x');
  });
  it('predicts, and warns past the ends', () => {
    const r = good('(1, 2), (2, 4), (3, 5), (4, 8)', '6');
    expect(r.quantities!.find((q) => q.key === 'y')!.value).toBeCloseTo(11.4, 9);
    expect(r.caption).toMatch(/past your points/);
  });
  it('explains what it can’t do', () => {
    for (const [pts, why] of [['(1, 2), (2, 4)', /three points/], ['(3, 1), (3, 2), (3, 5)', /Every x is the same/], ['1, 2, 3; 2, 4', /3 x’s and 2 y’s/], ['hello', /Type points/], ['(1, 2), (2, a), (3, 4)', /isn’t a number/], ['', /Type some points/]] as const) {
      const r = run(pts);
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.error).toMatch(why);
    }
  });
  it('a flat row of points has a slope of 0 and no r', () => {
    const r = good('(1, 4), (2, 4), (3, 4)');
    expect(r.answerPlain).toBe('y = 4');
    expect(r.details!.some((d) => d.label === 'Correlation r')).toBe(false);
  });
  it('no line misses by less', () => {
    const at: [number, number][] = [[1, 3], [2, 1], [4, 6], [5, 5], [7, 11]];
    const miss = (m: number, b: number) => at.reduce((s, [x, y]) => s + (y - m * x - b) ** 2, 0);
    const { m, b } = bestLine(at);
    for (const d of [-0.1, -0.01, 0.01, 0.1]) { expect(miss(m + d, b)).toBeGreaterThan(miss(m, b)); expect(miss(m, b + d)).toBeGreaterThan(miss(m, b)); }
  });
});
