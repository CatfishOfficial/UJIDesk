import { describe, expect, it } from 'vitest';
import { boxFor } from './lookAt';

const START = { xmin: -8, xmax: 8, ymin: -6, ymax: 6 };
describe('framing new curves', () => {
  it('leaves the paper alone when they already show', () => {
    expect(boxFor({ look: ['y = x^2 - 3x + 2'], points: [[1, 0], [2, 0]] }, START)).toBeNull();
    expect(boxFor({ look: ['y = sin(x)', 'y = 0.5'] }, START)).toBeNull();
    expect(boxFor({ look: ['y = 3'] }, START)).toBeNull();
    expect(boxFor({ look: ['(x - 2)^2 + y^2 = 9'] }, START)).toBeNull();
  });
  it('goes to a bell curve far from 0', () => {
    const b = boxFor({ look: ['y = e^(-(x - 100)^2/(2*15^2))/(15*sqrt(2pi))'], points: [[100, 0.0266], [130, 0.0036]] }, START)!;
    expect(b.xmin).toBeLessThan(90);
    expect(b.xmin).toBeGreaterThan(20);
    expect(b.xmax).toBeGreaterThan(130);
    expect(b.ymax).toBeGreaterThan(0.026);
    expect(b.ymax).toBeLessThan(0.06);
  });
  it('makes room for a tall one, without its arms taking over', () => {
    const b = boxFor({ look: ['y = x(12 - 2x)^2'], points: [[2, 128]] }, START)!;
    expect(b.ymax).toBeGreaterThanOrEqual(128);
    expect(b.ymax).toBeLessThan(260);
  });
  it('zooms in on a shape too small to read, and leaves one that fills the paper', () => {
    const unit = { look: ['x^2 + y^2 = 1'], around: [[-1, -1], [1, 1]] as [number, number][], points: [[0, 1]] as [number, number][], square: true };
    expect(boxFor(unit, START)!.xmax).toBeLessThan(2);
    expect(boxFor({ ...unit, around: [[-5, -5], [5, 5]] }, START)).toBeNull();
  });
});
