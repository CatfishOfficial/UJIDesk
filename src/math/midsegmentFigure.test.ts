import { describe, expect, it } from 'vitest';
import { detectProblem } from './detect';
import { solveMidsegment } from './midsegment';
import { checkGuess } from '../data/recognitionSchema';

/**
 * A photo of the figure alone (no question, no word "midpoint"). The reader is
 * told to write it as short facts, the way api/recognize.ts shows; these are
 * the readings the router has to turn into the tool's fields.
 */
const FIGURE = 'Triangle RST: m∠T = 98°, m∠S = 41°, m∠R = 41°. W is on RT, U is on RS, V is on ST. WU, UV and VW are drawn.';

describe('a midsegment figure with no question', () => {
  it('opens the tool with the letters and angles, and nothing to find yet', () => {
    const d = detectProblem(FIGURE);
    expect(d?.type).toBe('midsegment');
    expect(d?.inputs).toMatchObject({ mode: 'angles', tri: 'RST', mid1: 'V', mid2: 'W', mid3: 'U', ang1: '41', ang2: '41', ang3: '98', find: '' });
    // The tool then asks which angle, pointing at the Find box.
    const r = solveMidsegment(d!.inputs);
    expect(r.kind === 'error' && r.field).toBe('find');
    const asked = solveMidsegment({ ...d!.inputs, find: 'RWU' });
    expect(asked.kind === 'angle' && asked.answerPlain).toBe('∠RWU = 98°');
  });

  it('reads the points listed together, and lengths on the figure', () => {
    const d = detectProblem('Triangle ABC. D, E and F are on AB, BC and CA. BC = 18. Find DF.');
    expect(d?.type).toBe('midsegment');
    expect(d?.inputs).toMatchObject({ mode: 'lengths', tri: 'ABC', mid3: 'D', mid1: 'E', mid2: 'F', side1: '18', find: 'DF' });
    expect(solveMidsegment(d!.inputs).kind === 'length').toBe(true);
  });

  it('a question with the figure facts after it still works', () => {
    const d = detectProblem(`Find m∠UWV. ${FIGURE}`);
    expect(d?.inputs.find).toBe('UWV');
    const r = solveMidsegment(d!.inputs);
    expect(r.kind === 'angle' && r.answerPlain).toBe('∠UWV = 41°');
  });

  it('one point on one side is not the midsegment figure', () => {
    expect(detectProblem('In triangle ABC, D is on AB, AD = 4 and DB = 6. Find AB.')?.type).not.toBe('midsegment');
    expect(detectProblem('Triangle RST: W is on RT, U is on RS. m∠T = 98°.')?.type).not.toBe('midsegment');
  });

  it('the reader may send the figure with find left empty', () => {
    const g = checkGuess('midsegment', { mode: 'angles', tri: 'RST', mid1: 'V', mid2: 'W', mid3: 'U', ang1: '41', ang2: '41', ang3: '98', find: '' }, FIGURE);
    expect(g?.inputs).toMatchObject({ tri: 'RST', mid2: 'W', ang3: '98', find: '' });
  });
});
