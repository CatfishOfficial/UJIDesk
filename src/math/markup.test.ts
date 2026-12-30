import { describe, expect, it } from 'vitest';
import { parseMarkup, toPlain } from './markup';
import { nameMarkup } from './formula/format';

describe('subscripts', () => {
  it('one character, or a word in braces', () => {
    expect(parseMarkup('x_1')).toMatchObject([{ k: 'sub', sub: '1' }]);
    expect(parseMarkup('v_{bot} = 3')[0]).toMatchObject({ k: 'sub', sub: 'bot' });
    expect(toPlain('v_{bot} = 3')).toBe('v_bot = 3');
  });
  it('names with more than one letter below', () => {
    // Both are drawn as real subscripts, so they sit at the same height.
    expect(nameMarkup('v_top')).toBe('v_{top}');
    expect(nameMarkup('v_bot')).toBe('v_{bot}');
  });
});

describe('a minus that belongs to its number', () => {
  const op = (s: string) => parseMarkup(s).some((x) => x.k === 'op' && 's' in x && x.s === '−');
  it('hugs it after a label, a comma or a bracket', () => {
    for (const s of ['"Al:" -1.66', '"ΔH: " -92', 'x = -3', '(2, -3)', '"at" -5']) expect(op(s), s).toBe(false);
  });
  it('still gets space when it takes something away', () => {
    for (const s of ['5 - 3', 'x - 1', '"rate" - 2', '(a) - b']) expect(op(s), s).toBe(true);
  });
});
