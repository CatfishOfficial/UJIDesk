import { describe, expect, it } from 'vitest';
import { Rational, plainMath, squash } from './rational';
import { convertAmount, plainDecimal, plainInputs, plainNumber } from './typed';
import { readNumber } from './surd';
import { parsePoly } from './poly';
import { parseLinearEquation } from './linear';

/** Numbers the way people type them: one meaning, one reading. */
describe('typed numbers', () => {
  it.each([
    ['1 1/2', '3/2'],
    ['-2 3/4', '-11/4'],
    ['1½', '3/2'],
    ['½', '1/2'],
    ['3/4', '3/4'],
    ['1.5e3', '1500'],
    ['3x10^8', '300000000'],
    ['1.6 × 10^-2', '2/125'],
    ['2·10³', '2000'],
    ['10 000', '10000'],
  ])('%s is %s', (typed, want) => {
    expect(Rational.parse(typed)?.toString()).toBe(want);
    expect(readNumber(typed)?.value).toBeCloseTo(Rational.parse(want)!.toNumber(), 12);
  });

  it('never glues two numbers together', () => {
    for (const s of ['3 4', '5 2', '1 2 3', '3,5', '1,2']) {
      expect(Rational.parse(s), s).toBeNull();
      expect(readNumber(s)?.value, s).not.toBe(Number(s.replace(/\D/g, '')));
    }
    expect(squash('5*2')).toBe('10');
    expect(squash('5 2')).not.toBe('52');
    expect(squash('3 √ 2')).toBe('3√2');
  });

  it('reads them inside algebra too', () => {
    const p = parsePoly('1 1/2 x + 2½');
    expect(p.ok && p.value.poly.map(String)).toEqual(['5/2', '3/2']);
    expect(parseLinearEquation('1 1/2 x + y = 3').ok).toBe(true);
    // An x that is a letter stays one.
    expect(plainMath('2x + 10')).toBe('2x + 10');
    expect(plainMath('x^2 1/2')).toBe('x^2 1/2');
  });

  it('takes names, money, arithmetic and units off a number box', () => {
    expect(plainNumber('m = 5')).toBe('5');
    expect(plainNumber('$20')).toBe('20');
    expect(plainNumber('-$3.50')).toBe('-3.50');
    expect(plainNumber('1,250,000')).toBe('1250000');
    expect(plainNumber('(3 + 1)*2')).toBe('8');
    expect(plainNumber('500 g', 'kg')).toBe('0.5');
    expect(plainNumber('72 km/h', 'm/s')).toBe('20');
    expect(plainNumber('77 °F', '°C')).toBe('25');
    expect(plainNumber('90 degrees', '°')).toBe('90');
    // The wrong kind of unit isn't quietly dropped.
    expect(plainNumber('5 kg', 'm')).toBe('5 kg');
    expect(plainDecimal('1 1/2 m', 'm')).toBe('1.5');
    expect(plainDecimal('√16')).toBe('4');
    expect(convertAmount('1', 's', 'm')).toBeNull();
  });

  it('keeps lists and equations as they are, and works out units for shapes', () => {
    expect(plainInputs('stats', { list: '4 1/2 8' })).toEqual({ list: '4 1/2 8' });
    expect(plainInputs('linearEq', { eq: 'x = 5' })).toEqual({ eq: 'x = 5' });
    expect(plainInputs('pythag', { mode: 'one', a: '3 cm', b: '4cm', c: '' })).toMatchObject({ a: '3', b: '4', c: '' });
    expect(plainInputs('pythag', { mode: 'one', a: '3 cm', b: '4 m', c: '' })).toMatchObject({ a: '3 cm', b: '4 m' });
    expect(plainInputs('area', { shape: 'square', unit: 'in', s: '5 cm' })).toMatchObject({ s: '5', unit: 'cm' });
  });
});
