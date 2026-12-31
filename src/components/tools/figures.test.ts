import { describe, expect, it } from 'vitest';
import { crossing, figPlace, lineThrough, plotWindow } from './figures';
import { plotLineOf, plotNum, plotPoint } from './problem/fields';
import { tickText, ticksOver } from './figures';

describe('the live graph', () => {
  it('reads what has been typed so far', () => {
    expect(plotNum('−3/4')).toBe(-0.75);
    expect(plotNum('')).toBeNull();
    expect(plotNum('2x')).toBeNull();
    expect(plotPoint('1', '')).toBeNull();
    expect(plotPoint('1', '2')).toEqual([1, 2]);
    expect(plotLineOf('3x + 4y = 12')).toEqual({ A: 3, B: 4, C: 12 });
    expect(plotLineOf('3x + 4y =')).toBeNull();
  });

  it('draws a line through two points and finds where two lines cross', () => {
    const l = lineThrough([2, 3], [4, 7])!;
    // Both points sit on it.
    expect(l.A * 2 + l.B * 3).toBe(l.C);
    expect(l.A * 4 + l.B * 7).toBe(l.C);
    expect(lineThrough([1, 1], [1, 1])).toBeNull();
    expect(crossing({ A: 1, B: 1, C: 10 }, { A: 1, B: -1, C: 4 })).toEqual([7, 3]);
    expect(crossing({ A: 1, B: 1, C: 1 }, { A: 2, B: 2, C: 5 })).toBeNull();
  });

  it('frames the origin and what was typed, at least −5 to 5', () => {
    const w = plotWindow([], []);
    expect(w.x0).toBeLessThan(-5);
    expect(w.x1).toBeGreaterThan(5);
    const far = plotWindow([[40, 30]], []);
    expect(far.x1).toBeGreaterThan(40);
    expect(far.y1).toBeGreaterThan(30);
    // A line's intercepts are in view: 3x + 4y = 60 meets the axes at (20, 0) and (0, 15).
    const l = plotWindow([], [{ A: 3, B: 4, C: 60 }]);
    expect(l.x1).toBeGreaterThan(20);
    expect(l.y1).toBeGreaterThan(15);
  });
});

describe('inputs typed on a figure', () => {
  it('sit where the label would be drawn, in percent of the drawing', () => {
    expect(figPlace(130, 75, 260, 150, 'middle')).toEqual({ left: '50%', top: '50%', transform: 'translate(-50%, -50%)' });
    expect(figPlace(0, 150, 260, 150, 'start')).toMatchObject({ left: '0%', top: '100%', transform: 'translate(0, -50%)' });
    expect(figPlace(65, 0, 260, 150, 'end')).toMatchObject({ left: '25%', transform: 'translate(-100%, -50%)' });
    // Rounded to hundredths of a percent.
    expect(figPlace(100, 50, 270, 180, 'middle')).toMatchObject({ left: '37.04%', top: '27.78%' });
  });
});

describe('ticks on a picture', () => {
  it('are round numbers', () => {
    expect(ticksOver(0, 10, 5)).toEqual([0, 2, 4, 6, 8, 10]);
    expect(ticksOver(-0.3, 0.32, 5)).toEqual([-0.3, -0.2, -0.1, 0, 0.1, 0.2, 0.3]);
  });
  it('are different from each other at any size', () => {
    for (const size of [1e-30, 7e-20, 1e-6, 4e-4, 0.0031, 0.07, 1, 25, 981, 1e6, 1e12, 1e25])
      for (const [lo, hi] of [[0, size], [-size, size], [size, 2 * size]]) {
        const ticks = ticksOver(lo, hi, 4);
        expect(ticks.length, `${lo} to ${hi}`).toBeGreaterThan(2);
        expect(new Set(ticks).size).toBe(ticks.length);
        expect(new Set(ticks.map((t) => tickText(t, ticks))).size, `${lo} to ${hi}`).toBe(ticks.length);
      }
  });
  it('are written the way a student would', () => {
    expect(ticksOver(0, 0.0004, 4).map((t, _, all) => tickText(t, all))).toEqual(['0', '0.0001', '0.0002', '0.0003', '0.0004']);
    expect(tickText(-2e-20, [-2e-20, 0])).toBe('−2×10⁻²⁰');
    expect(tickText(2.5, [2, 2.5])).toBe('2.5');
  });
});
