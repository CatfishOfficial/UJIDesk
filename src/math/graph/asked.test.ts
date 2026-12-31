import { describe, expect, it } from 'vitest';
import { askedToGraph } from './quickGraph';
import { quickRoute } from '../../state/quickAnswer';

describe('asked to graph it', () => {
  it.each([
    ['graph y = 2x + 1', 'y = 2x + 1'], ['plot x^2', 'y = x^2'], ['sketch y = sin(x)', 'y = sin(x)'], ['graph of y = x^2 - 4', 'y = x^2 - 4'],
    ['graph the line 2x + 3y = 6', '2x + 3y = 6'], ['draw the circle x^2 + y^2 = 25', 'x^2 + y^2 = 25'], ['graph the inequality 2x + 3y < 6', '2x + 3y < 6'],
    ['graph f(x) = x^2 - 2x', 'f(x) = x^2 - 2x'], ['graph y = x^2 and y = 2x + 1', 'y = x^2\ny = 2x + 1'], ['sketch the graph of y = 1/x', 'y = 1/x'],
    ['draw a triangle', null], ['graph paper', null], ['y = 2x + 1', null], ['solve x + 1 = 2', null], ['graph', null],
  ])('%s', (q, out) => expect(askedToGraph(q)).toBe(out));
  it('graphs it even when a solver could have taken it', () => {
    expect(quickRoute('graph 2x + 3y = 6')).toEqual({ kind: 'graph', eq: '2x + 3y = 6' });
    expect(quickRoute('graph f(x) = x^2 - 5x + 6')).toMatchObject({ kind: 'graph' });
  });
});

describe('four numbers in a row', () => {
  it.each([['2, 4, 8, 16', 'sequences'], ['3, 7, 11, 15', 'sequences'], ['1, 2, 5, -5', 'slopeFromPoints'], ['(1, 2), (3, 4)', 'slopeFromPoints']])('%s', (q, type) => {
    const r = quickRoute(q);
    expect(r?.kind === 'tool' && r.detected.type).toBe(type);
  });
});
