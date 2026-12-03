import { describe, expect, it } from 'vitest';
import { detectProblem } from '../detect';
import { alreadyFinal, graphInstead } from './quickGraph';

const graphs = (t: string) => graphInstead(t, detectProblem(t));

describe('graphInstead (the backpack graphs what has nothing to solve)', () => {
  it('graphs a line already in slope-intercept form, a horizontal or a vertical line', () => {
    for (const t of ['y=3x+9', 'y = 9 + 3x', 'y = −x', 'y = 1/2x − 3', 'y = 0.5x + 2', 'y = x/2', 'y = 5', 'x = 3']) expect(graphs(t), t).toBe(t.trim().replace(/[−–]/g, '-'));
  });

  it('leaves lines with something to do to the slope-intercept tool', () => {
    for (const t of ['2y = 4x + 6', '3x + 4y = 12', 'y = 2(x + 3)', 'y = 3x + 9 − 2', 'y − 2 = 3(x − 1)', '2x + 3 = 7', 'y = 3x + 2x']) expect(graphs(t), t).toBeNull();
  });

  it('graphs curves and inequalities no solver takes', () => {
    for (const t of ['y = sin(x)', 'x^2 + y^2 = 25', 'y = |x|', 'y = x^2 − 5x + 6', 'y > 2x + 1']) expect(graphs(t), t).not.toBeNull();
  });

  it('leaves everything else alone', () => {
    // Another solver's problem, a number line with no x or y, letters the grapher would make sliders of, and plain text.
    for (const t of ['x^2 − 5x + 6 = 0', '(2, 3) and (4, 7)', 'a = 5', 'y = 3x + c', 'mean of 3, 4, 5', '3 + 4']) expect(graphs(t), t).toBeNull();
  });

  it('knows a finished line when it sees one', () => {
    expect(alreadyFinal('y = -3')).toBe(true);
    expect(alreadyFinal('x = 2/3')).toBe(true);
    expect(alreadyFinal('x = y')).toBe(false);
    expect(alreadyFinal('y = 3x + 9x')).toBe(false);
  });
});
