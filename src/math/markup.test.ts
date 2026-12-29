import { describe, expect, it } from 'vitest';
import { parseMarkup, toPlain } from './markup';
import { nameMarkup } from './formula/format';

describe('subscripts', () => {
  it('one character, or a word in braces', () => {
    expect(parseMarkup('x_1')).toMatchObject([{ k: 'sub', sub: '1' }]);
    expect(parseMarkup('v_{bot} = 3')[0]).toMatchObject({ k: 'sub', sub: 'bot' });
    expect(toPlain('v_{bot} = 3')).toBe('v_bot = 3');
  });
  it('names whose subscript has no small letters to use', () => {
    // ₜₒₚ exist as characters; b doesn't, so "bot" is drawn as a real subscript.
    expect(nameMarkup('v_top')).toBe('v"ₜₒₚ"');
    expect(nameMarkup('v_bot')).toBe('v_{bot}');
  });
});
