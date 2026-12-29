import { describe, expect, it } from 'vitest';
import { calcModelOf, guideKeys } from './guide';

describe('lesson key guides', () => {
  it('maps guides onto each model', () => {
    const e = guideKeys('(−5)² − 4 × 1 × 6', 'scientific');
    expect(e.ok && e.keys.map((k) => k.id)).toEqual(['lparen', 'sub', '5', 'rparen', 'sq', 'sub', '4', 'mul', '1', 'mul', '6', 'eq']);
    const s = guideKeys('tan⁻¹(3 ÷ 4)', 'scientific');
    expect(s.ok && s.keys[0].id).toBe('atan');
    expect(guideKeys('10 × sin(35)', 'basic').ok).toBe(false);
  });
});

describe('retired models', () => {
  it('opens old graphing and exam calculators as Scientific', () => {
    expect(calcModelOf('graphing')).toBe('scientific');
    expect(calcModelOf('exam')).toBe('scientific');
    expect(calcModelOf('scientific')).toBe('scientific');
    expect(calcModelOf(undefined)).toBe('basic');
    expect(calcModelOf('nonsense')).toBe('basic');
  });
});
