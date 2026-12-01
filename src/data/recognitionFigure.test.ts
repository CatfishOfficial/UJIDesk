import { describe, expect, it } from 'vitest';
import { checkGuess, readTier, withFigure } from './recognitionSchema';
import { detectProblem } from '../math/detect';
import { solveMidsegment } from '../math/midsegment';

// The photo that came back with blank angles: the question's words, and a figure holding every number.
const QUESTION =
  'Triangle UVW is formed by connecting the midpoints of the side of triangle RST. The measures of the interior angles of triangle RST are shown. Find the measure of ∠RWU. Figures not necessarily drawn to scale.';
const FIGURE = 'm∠T = 98°. m∠S = 41°. m∠R = 41°. W is on RT. U is on RS. V is on ST.';
const GUESS = { mode: 'angles', tri: 'RST', mid1: 'V', mid2: 'W', mid3: 'U', ang1: '41', ang2: '41', ang3: '98', find: 'RWU' };

describe('figure facts in the reading', () => {
  it('without them, the angles only in the picture are thrown away', () => {
    // What happened: the angles were in the guess but not in the words read, so they looked made up.
    expect(checkGuess('midsegment', GUESS, QUESTION)?.inputs).toMatchObject({ ang1: '', ang2: '', ang3: '', mid2: 'W', find: 'RWU' });
  });

  it('with them, the angles survive and the problem solves', () => {
    const reading = withFigure(QUESTION, FIGURE);
    const g = checkGuess('midsegment', GUESS, reading)!;
    expect(g.inputs).toMatchObject({ ang1: '41', ang2: '41', ang3: '98' });
    const r = solveMidsegment(g.inputs);
    expect(r.kind === 'angle' && r.answerPlain).toBe('∠RWU = 98°');
  });

  it('the plain-text route reads the same reading the same way', () => {
    const d = detectProblem(withFigure(QUESTION, FIGURE));
    expect(d?.type).toBe('midsegment');
    expect(d?.inputs).toMatchObject({ tri: 'RST', mid1: 'V', mid2: 'W', mid3: 'U', ang1: '41', ang2: '41', ang3: '98', find: 'RWU' });
  });

  it('a calculated number is still caught: it is in neither the words nor the figure', () => {
    const reading = withFigure(QUESTION, 'm∠T = 98°. W is on RT. U is on RS. V is on ST.');
    expect(checkGuess('midsegment', GUESS, reading)?.inputs).toMatchObject({ ang3: '98', ang1: '', ang2: '' });
  });

  it('only an explicit request gets the careful (pricier) reader', () => {
    expect(readTier('careful')).toBe('careful');
    for (const other of ['quick', undefined, null, 'CAREFUL', 'gpt-5', 1, {}]) expect(readTier(other)).toBe('quick');
  });

  it('joins neatly and never repeats a fact', () => {
    expect(withFigure('Find DE.', 'BC = 18')).toBe('Find DE. BC = 18.');
    expect(withFigure('Find DE', 'BC = 18.')).toBe('Find DE. BC = 18.');
    expect(withFigure('Triangle ABC, BC = 18. Find DE.', 'BC = 18. D is on AB')).toBe('Triangle ABC, BC = 18. Find DE. D is on AB.');
    expect(withFigure('x^2 - 5x + 6 = 0', '')).toBe('x^2 - 5x + 6 = 0');
    expect(withFigure('', 'm∠T = 98°; W is on RT')).toBe('m∠T = 98°. W is on RT.');
  });
});
