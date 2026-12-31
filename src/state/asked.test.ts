import { describe, expect, it } from 'vitest';
import { detectProblem } from '../math/detect';
import { peekAnswer } from './peek';

const says = async (q: string) => { const d = detectProblem(q); return d ? peekAnswer(d.type, d.inputs, q) : null; };

describe('the preview says what was asked for', () => {
  it.each([
    ['vertex of y = x^2 - 4x + 1', 'Vertex: (2, −3)'],
    ['discriminant of x^2 + 2x + 5', 'Discriminant: b² − 4ac = −16'],
    ['pOH if pH is 5', 'pOH: 9'],
    ['valence electrons of oxygen', 'Outer shell: 6 electrons'],
    ['how many protons does gold have', 'Protons: 79'],
    ['x intercept of 2x + 3y = 12', 'Crosses the x-axis: (6, 0)'],
    ['exact value of sin 60', 'sin: √3/2'],
    ['5/8 as a decimal', '0.625'],
    ['range of 4 9 15 2', 'Range: 13'],
    // Nothing further down is named, so it's the headline.
    ['solve x^2 = 49', 'x = −7 or x = 7'],
    ['molar mass of H2O', '18.02 g/mol'],
  ])('%s', async (q, want) => expect(await says(q)).toBe(want));
});
