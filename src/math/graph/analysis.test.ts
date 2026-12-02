import { describe, expect, it } from 'vitest';
import { runProgram } from './program';
import { poisFx, meetFx, poiLabel } from './analyze';
import { classifyConic, fitQuadric } from './conics';
import { explainPlot } from './explain';
import { readQuadratic } from '../quadratic';
import { solveFactoring } from '../factoring';

const one = (text: string) => runProgram([{ id: 'a', text }])[0];

describe('points of interest', () => {
  it('finds roots, turning points and the y-intercept', () => {
    const p = poisFx((x) => x * x - 5 * x + 6, -10, 10);
    expect(p.filter((q) => q.kind === 'root').map((q) => q.x)).toEqual([2, 3]);
    expect(p.find((q) => q.kind === 'min')).toMatchObject({ x: 2.5, y: -0.25 });
    expect(p.find((q) => q.kind === 'yint')).toMatchObject({ x: 0, y: 6 });
    const cubic = poisFx((x) => x ** 3 - 3 * x, -5, 5);
    expect(cubic.find((q) => q.kind === 'max')).toMatchObject({ x: -1, y: 2 });
    expect(poisFx((x) => x * x, -5, 5).filter((q) => q.kind === 'root')).toHaveLength(1);
  });
  it('skips poles that only look like roots', () => {
    expect(poisFx(Math.tan, -2, 2).filter((q) => q.kind === 'root').map((q) => q.x)).toEqual([0]);
  });
  it('finds where curves meet', () => {
    expect(meetFx((x) => x * x, (x) => x + 2, -5, 5).map(poiLabel)).toEqual(['(−1, 1)', '(2, 4)']);
  });
});

describe('conics', () => {
  it('names circles, ellipses, parabolas and hyperbolas', () => {
    expect(classifyConic(fitQuadric((x, y) => x * x + y * y - 9)!)).toEqual({ kind: 'circle', h: 0, k: 0, r: 3 });
    expect(classifyConic(fitQuadric((x, y) => (x - 1) ** 2 + (y + 2) ** 2 - 4)!)).toEqual({ kind: 'circle', h: 1, k: -2, r: 2 });
    expect(classifyConic(fitQuadric((x, y) => (x * x) / 4 + (y * y) / 9 - 1)!)).toMatchObject({ kind: 'ellipse', a: 2, b: 3 });
    expect(classifyConic(fitQuadric((x, y) => x * x - y * y - 1)!)).toMatchObject({ kind: 'hyperbola', opens: 'sideways' });
    expect(classifyConic(fitQuadric((x, y) => y - x * x)!)).toMatchObject({ kind: 'parabola', opens: 'up', h: 0, k: 0 });
    expect(fitQuadric((x, y) => Math.sin(x) - y)).toBeNull();
  });
});

describe('explain this curve', () => {
  const explain = (text: string) => explainPlot(one(text).plots[0])!;
  it('explains lines and offers the line tools', () => {
    const e = explain('y = 2x + 1');
    expect(e.title).toBe('Line');
    expect(e.linear).toBe('y = 2x + 1');
    expect(e.solvers.map((s) => s.type)).toEqual(['standardToSlope', 'pointSlope']);
    expect(explain('3x + 4y = 12').title).toBe('Line');
  });
  it('explains parabolas however they are written', () => {
    const e = explain('y = 2(x - 1)^2 + 3');
    expect(e.title).toBe('Parabola');
    expect(e.lines.join(' ')).toContain('$(1, 3)$');
    expect(e.solvers[0]).toMatchObject({ type: 'quadratic', inputs: { eq: '2x² - 4x + 5 = 0' } });
    // What the card sends is what the solvers read.
    expect(readQuadratic(e.solvers[0].inputs.eq).ok).toBe(true);
    const f = explain('y = x^2 - 5x + 6').solvers.find((s) => s.type === 'factoring')!;
    expect(f.inputs.expr).toBe('x² - 5x + 6');
    expect(solveFactoring(f.inputs.expr).kind).not.toBe('error');
    expect(explain('y = x^2 - 5x + 6').lines.join(' ')).toContain('$(2, 0)$ and $(3, 0)$');
  });
  it('explains circles, V shapes, exponentials and waves', () => {
    expect(explain('x^2 + y^2 = 25').lines[0]).toContain('radius $5$');
    expect(explain('y = |x - 2| + 1').lines[0]).toContain('$(2, 1)$');
    expect(explain('y = 3(2)^x').title).toBe('Exponential');
    expect(explain('y = 2sin(x) + 1').lines[0]).toContain('2π');
    expect(explain('x = 4').title).toBe('Vertical line');
  });
});
