import { describe, expect, it } from 'vitest';
import { runSheet } from '../math/formula/sheet';
import { mathSheet } from './mathSheets';
import type { WindowType } from '../state/types';

/** Works the sheet in the Formula engine; every answer is worked out by hand first. */
const work = (type: WindowType, inputs: Record<string, string>) => {
  const sheet = mathSheet(type, inputs);
  if (!sheet) throw new Error('no sheet');
  const run = runSheet({ ...sheet, sigFigs: 3, angle: 'deg' });
  expect(run.problems.map((p) => p.message)).toEqual([]);
  const v = (name: string) => run.result!.values[name].value.v;
  const all = (name: string) => {
    const a = run.result!.answers.find((x) => x.name === name)!;
    return [a.value.v, ...(a.others ?? []).map((o) => Number(o.replace(/−/g, '-').split(' ')[0]))];
  };
  return { sheet, v, all };
};

describe('math solvers share their formulas', () => {
  it('Pythagorean', () => {
    const { v, sheet } = work('pythag', { mode: 'one', a: '2', b: '4', c: '' });
    expect(sheet.lines).toBe('a^2 + b^2 = c^2\nc > 0');
    expect(v('c')).toBeCloseTo(Math.sqrt(20), 9);
    expect(work('pythag', { mode: 'one', a: '', b: '12', c: '13' }).v('a')).toBeCloseTo(5, 9);
    expect(sheet.boxes).toEqual({ a: { key: 'a', units: [''] }, b: { key: 'b', units: [''] } });
  });
  it('right-triangle trig', () => {
    expect(work('trig', { angle: '30', hyp: '10', opp: '', adj: '' }).v('o')).toBeCloseTo(5, 9);
    expect((work('trig', { angle: '', opp: '3', adj: '4', hyp: '' }).v('θ') * 180) / Math.PI).toBeCloseTo((Math.atan(3 / 4) * 180) / Math.PI, 6);
  });
  it('triangle angles', () => {
    expect(work('triangleAngles', { mode: 'sum', ang1: '50', ang2: '60', ang3: '' }).v('C')).toBeCloseTo(70, 9);
    expect(work('triangleAngles', { mode: 'exterior', ang1: '40', ang2: '75', ext: '' }).v('D')).toBeCloseTo(115, 9);
  });
  it('lines', () => {
    const s = work('slopeFromPoints', { x1: '1', y1: '2', x2: '3', y2: '8' });
    expect(s.v('m')).toBeCloseTo(3, 9);
    expect(s.v('b')).toBeCloseTo(-1, 9);
    expect(work('pointSlope', { mode: 'slope', x1: '2', y1: '5', m: '-3' }).v('b')).toBeCloseTo(11, 9);
  });
  it('area and perimeter, with units', () => {
    const r = work('area', { shape: 'rectangle', unit: 'cm', l: '4', w: '3' });
    expect(r.v('A')).toBeCloseTo(12e-4, 12);
    expect(r.v('P')).toBeCloseTo(0.14, 12);
    expect(r.sheet.values.A.unit).toBe('cm^2');
    expect(work('area', { shape: 'circle', unit: '', r: '', d: '10' }).v('A')).toBeCloseTo(25 * Math.PI, 9);
    expect(work('area', { shape: 'trapezoid', unit: '', b1: '3', b2: '5', h: '4' }).v('A')).toBeCloseTo(16, 9);
  });
  it('equations the student typed', () => {
    expect(work('linearEq', { eq: '2(x + 3) = 4x - 2' }).v('x')).toBeCloseTo(4, 9);
    const q = work('quadratic', { eq: 'x^2 - 5x + 6 = 0' });
    expect([q.v('x_1'), q.v('x_2')]).toEqual([3, 2]);
    expect(work('quadratic', { eq: '2x^2 = 3x + 5' }).v('x_1')).toBeCloseTo(2.5, 9);
    expect(mathSheet('quadratic', { eq: 'x^2 + 1 = 0' })).toBeNull();
    // Two unknowns at once is beyond the formula engine for now.
    expect(mathSheet('systems', { eq1: 'x + y = 5', eq2: 'x - y = 1' })).toBeNull();
  });
  it('no sheet rather than a wrong one', () => {
    expect(mathSheet('pythag', { mode: 'one', a: '2√5', b: '4', c: '' })).toBeNull();
    expect(mathSheet('pythag', { mode: 'two', a: '3', b: '4', c: '' })).toBeNull();
    expect(mathSheet('triangleAngles', { mode: 'sum', ang1: 'x + 10', ang2: '60', ang3: '' })).toBeNull();
    expect(mathSheet('factoring', { expr: 'x^2 + 5x + 6' })).toBeNull();
  });
});
