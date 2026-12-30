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

  it('knows cubes, factorials, degrees and scientific notation', () => {
    const press = (e: string) => { const g = guideKeys(e, 'scientific'); return g.ok ? g.keys.map((k) => k.id).join(' ') : g.needs; };
    expect(press('3³')).toBe('3 pow 3 eq');
    expect(press('6!')).toBe('6 fact eq');
    expect(press('sin(30°)')).toBe('sin 3 0 rparen eq');
    expect(press('3e23/6.022e+23')).toBe('3 ee 2 3 rparen div lparen 6 . 0 2 2 ee 2 3 rparen rparen eq');
    expect(press('2e-4')).toBe('2 ee sub 4 rparen eq');
    expect(guideKeys('6!', 'basic').ok).toBe(false);
  });
});
