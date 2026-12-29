import { describe, expect, it } from 'vitest';
import { formulaLines, looksLikeWordProblem, quickCalc, typedFormula } from './quickRoute';

describe('formulaLines', () => {
  it('splits one typed line into pieces', () => {
    expect(formulaLines('F = m a, m = 5 kg, a = 2 m/s^2')).toBe('F = m a\nm = 5 kg\na = 2 m/s^2');
    expect(formulaLines('KE = 1/2 m v^2 with m = 2 kg and v = 3 m/s')).toBe('KE = 1/2 m v^2\nm = 2 kg\nv = 3 m/s');
    expect(formulaLines('P = W / t; W = 500 J; t = 10 s')).toBe('P = W / t\nW = 500 J\nt = 10 s');
    expect(formulaLines('solve 2^x = 32')).toBe('2^x = 32');
  });
  it('leaves commas in numbers alone', () => {
    expect(formulaLines('W = F d, F = 1,000 N, d = 2 m')).toBe('W = F d\nF = 1,000 N\nd = 2 m');
  });
});

describe('typedFormula', () => {
  it('works out formulas no tool takes', () => {
    expect(typedFormula('F = m a, m = 5 kg, a = 2 m/s^2')).toMatchObject({ solved: true, answer: 'F = 10 N' });
    expect(typedFormula('KE = 1/2 m v^2 with m = 2 kg and v = 3 m/s')).toMatchObject({ solved: true, answer: 'KE = 9 J' });
    expect(typedFormula('2^x = 32')).toMatchObject({ solved: true, answer: 'x = 5' });
    expect(typedFormula('x^3 = 27')).toMatchObject({ solved: true, answer: 'x = 3' });
  });
  it('opens a formula that still needs values, to fill in', () => {
    expect(typedFormula('v = d/t')).toMatchObject({ solved: false, answer: null });
  });
  it('turns down things that aren’t formulas', () => {
    expect(typedFormula('hello = world')).toBeNull();
    expect(typedFormula('my answer = what the teacher said')).toBeNull();
    expect(typedFormula('x = (2 +')).toBeNull();
    expect(typedFormula('2 + 3 = 5')).toBeNull();
    expect(typedFormula('just some words')).toBeNull();
  });
});

describe('looksLikeWordProblem', () => {
  it('spots sentences with numbers', () => {
    expect(looksLikeWordProblem('Sam has 3 apples and buys 5 more. How many does he have?')).toBe(true);
    expect(looksLikeWordProblem('A train leaves at 3 pm going 60 mph. When does it arrive 150 miles away?')).toBe(true);
  });
  it('leaves out math and plain questions', () => {
    expect(looksLikeWordProblem('3x + 4y = 12')).toBe(false);
    expect(looksLikeWordProblem('what is a derivative')).toBe(false);
    expect(looksLikeWordProblem('sin 30')).toBe(false);
  });
});

describe('quickCalc', () => {
  it('works out plain arithmetic', () => {
    expect(quickCalc('2+2')).toMatchObject({ expr: '2+2', value: '4' });
    expect(quickCalc('what is 3 × 7?')).toMatchObject({ expr: '3 × 7', value: '21' });
    expect(quickCalc('12 ÷ 4 =')).toMatchObject({ value: '3' });
    expect(quickCalc('2^10')).toMatchObject({ value: '1024' });
    expect(quickCalc('1,000 + 1')).toMatchObject({ value: '1001' });
  });
  it('leaves problems, lists and single numbers to the rest', () => {
    expect(quickCalc('5')).toBeNull();
    expect(quickCalc('3, 7, 11, 15')).toBeNull();
    expect(quickCalc('2x + 3 = 7')).toBeNull();
    expect(quickCalc('1/0')).toBeNull();
  });
});
