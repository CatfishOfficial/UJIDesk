import { describe, expect, it } from 'vitest';
import { detectProblem } from '../math/detect';
import { peekAnswer } from './peek';

const peek = (text: string) => {
  const d = detectProblem(text);
  return d ? peekAnswer(d.type, d.inputs) : null;
};

describe('the answer shown while typing', () => {
  it('is what the window will say', async () => {
    expect(await peek('x² − 5x + 6 = 0')).toMatch(/2.*3|3.*2/);
    expect(await peek('3x + 4y = 12')).toMatch(/^y = /);
    expect(await peek('GCF of 24 and 36')).toContain('12');
    expect(await peek('mean of 3, 7, 9')).toContain('6.33');
    expect(await peek('2x + 3 = 11')).toBe('x = 4');
  });
  it('covers the physics topics and the kits built on the formula engine', async () => {
    expect(await peekAnswer('forces', { mode: 'newton', find: 'F', m: '2', a: '3' })).toMatch(/6/);
    expect(await peekAnswer('circuits', {})).toBeNull();
  });
  it('stays quiet when there’s no answer yet', async () => {
    expect(await peekAnswer('quadratic', { eq: '' })).toBeNull();
    expect(await peekAnswer('graph', {})).toBeNull();
  });
});
