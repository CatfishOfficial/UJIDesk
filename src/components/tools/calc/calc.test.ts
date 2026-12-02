import { describe, expect, it } from 'vitest';
import { calcModelOf, guideKeys } from './guide';
import { answerText, entryMarkup, initialE, pressE, type EState } from './examEngine';

describe('lesson key guides', () => {
  it('maps guides onto each model', () => {
    const e = guideKeys('(−5)² − 4 × 1 × 6', 'exam');
    expect(e.ok && e.keys.map((k) => k.id)).toEqual(['lparen', 'neg', '5', 'rparen', 'sq', 'sub', '4', 'mul', '1', 'mul', '6', 'enter']);
    const t = guideKeys('tan⁻¹(3 ÷ 4)', 'exam');
    expect(t.ok && t.keys.slice(0, 2).map((k) => k.id)).toEqual(['2nd', 'tan']);
    const s = guideKeys('tan⁻¹(3 ÷ 4)', 'scientific');
    expect(s.ok && s.keys[0].id).toBe('atan');
    expect(guideKeys('10 × sin(35)', 'basic').ok).toBe(false);
  });
});

describe('retired graphing model', () => {
  it('opens old graphing calculators as Scientific', () => {
    expect(calcModelOf('graphing')).toBe('scientific');
    expect(calcModelOf('exam')).toBe('exam');
    expect(calcModelOf('scientific')).toBe('scientific');
    expect(calcModelOf(undefined)).toBe('basic');
    expect(calcModelOf('nonsense')).toBe('basic');
  });
});

describe('exam calculator', () => {
  const runE = (keys: string, s: EState = initialE()) => keys.split(' ').filter(Boolean).reduce(pressE, s);
  it('keeps fractions exact until you toggle', () => {
    let s = runE('1 frac 2 add 1 frac 3 enter');
    expect(answerText(s).markup).toBe('{5/6}');
    s = runE('fd', s);
    expect(answerText(s).plain).toBe('0.8333333333');
    expect(entryMarkup(['6', '÷', '1', '⁄', '2'])).toBe('6÷{1/2}');
    expect(runE('6 div 1 frac 2 enter').shown?.v).toBe(12);
  });
  it('degrees by default, (−) vs −, and Ans', () => {
    expect(runE('sin 3 0 rparen enter').shown?.v).toBeCloseTo(0.5);
    expect(runE('2 mul sub 3 enter').err).toBe('SYNTAX');
    expect(runE('2 mul neg 3 enter').shown?.v).toBe(-6);
    expect(runE('5 enter add 1 enter').shown?.v).toBe(6);
    expect(runE('2nd sq 4 9 rparen enter').shown?.v).toBe(7);
  });
});
