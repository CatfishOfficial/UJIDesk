import { describe, expect, it } from 'vitest';
import { answerText, answerUnit, asPercent, wholeAnswer } from './answerText';
import { parseAnswer, roundedOff } from './answers';
import { checkChallenge } from './challenge';
import { checkMeasured, withScale } from '../physics/lesson';
import { Rational } from './rational';
import { checkNumber } from './surd';

describe('the number in a typed answer', () => {
  it.each([
    ['A = 36 ft²', '36'], ['= 36', '36'], ['(36)', '36'], ['36 sq ft', '36'], ['36 square feet', '36'], ['36ft2', '36'], ['≈ 3.46', '3.46'], ['x₁ = −5', '-5'],
    ['mean = 5', '5'], ['m∠J = 92°', '92'], ['105 degrees', '105'], ['$20', '20'], ['12 people', '12'], ['1.093e24 m', '1.093e24'], ['8.95 × 10^2 m/s', '8.95 × 10^2'], ['c² = 25', '25'], ['17/4 nC', '17/4'],
  ])('%s is %s', (typed, want) => expect(answerText(typed)).toBe(want));

  it.each(['2x = 36', 'x - 1 = 5', '5√2', '5 sqrt 2', '25π', '25pi', '2x', '1/2', '-(1/2)', '(1, 2)', 'undefined', ''])('leaves %s alone', (typed) => expect(answerText(typed)).toBe(typed));

  it('knows the unit without its power', () => {
    expect(['36 ft²', '36 sq ft', '36 ft', '36'].map(answerUnit)).toEqual(['ft', 'ft', 'ft', undefined]);
  });

  it('takes % as asked', () => {
    expect(asPercent('30%', 'What percent is that?')).toBe('30');
    expect(asPercent('30%', 'What’s 35% of 80?')).toBe('30%');
  });

  it('reads whole numbers', () => expect(['206', '= 206', '206.0', '2.5', 'x'].map(wholeAnswer)).toEqual([206, 206, 206, NaN, NaN]));
});

describe('checking', () => {
  it('is as strict with tiny numbers as with big ones', () => {
    expect(checkNumber('1.6e-19', 1.6e-19)).toBe('exact');
    for (const wrong of ['1.6e-18', '-1.6e-19', '1e-10', '0']) expect(checkNumber(wrong, 1.6e-19), wrong).not.toMatch(/exact|rounded/);
  });

  it('counts a measured answer in the unit shown or written out in full', () => {
    expect(withScale(3.6, '× 10⁶ N/C')).toEqual([3.6, 3.6e6]);
    for (const right of ['3.6', '3.6e6', '3.6 × 10^6 N/C', '18/5']) expect(checkMeasured(right, withScale(3.6, '× 10⁶ N/C')).ok, right).toBe(true);
    expect(checkMeasured('7/2', [7]).ok).toBe(false);
    expect(checkMeasured('1.2e5', [1.2]).ok).toBe(false);
  });

  it('says when a decimal was rounded', () => {
    expect(roundedOff('0.3333', Rational.of(1, 3))).toMatch(/fraction/);
    expect(roundedOff('0.35', Rational.of(1, 3))).toBeUndefined();
    expect(parseAnswer('(1/3)')).toMatchObject({ kind: 'value' });
  });

  it('takes an area with its unit, but not somebody else’s', () => {
    const p = { id: 'a', topic: 'area', spec: { shape: 'rectangle', unit: 'ft', l: '9', w: '4' } } as unknown as Parameters<typeof checkChallenge>[0];
    for (const right of ['36', '36 ft²', '36 sq ft', 'A = 36 ft^2']) expect(checkChallenge(p, { A: right }).correct, right).toBe(true);
    expect(checkChallenge(p, { A: '36 cm²' }).fields.A.note).toBe('This one is in ft².');
  });
});
