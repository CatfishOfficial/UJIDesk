import { describe, expect, it } from 'vitest';
import { at, derive, exact, expand, polyOf, read, show, shortest, simplify } from './expr';
import { Rational } from '../../math/rational';

const S = (s: string) => show(simplify(read(s, 'f')));
const X = (s: string) => show(expand(read(s, 'f')));
const D = (s: string) => show(shortest(derive(read(s, 'f'))));

describe('reading and tidying expressions', () => {
  it.each([
    ['2x + 3x - 4', '5x - 4'],
    ['x*x^2', 'x^{3}'],
    ['f(x) = x^2 - 1 + 1', 'x^{2}'],
    ['sqrt(72)', '6√{2}'],
    ['sqrt(2)*sqrt(2)', '2'],
    ['x/x^3', '{1/x^{2}}'],
    ['3(x+1)', '3(x + 1)'],
    ['(2x-4)/(x-2)', '2'],
    ['e^x*e^x', 'e^{2x}'],
    ['ln(e^(3x))', '3x'],
    ['sqrt(x^2)', '|x|'],
    ['-x+5', '-x + 5'],
    ['0*x', '0'],
    ['cos(-x)', 'cos(x)'],
  ])('%s → %s', (src, want) => expect(S(src)).toBe(want));
  it.each([
    ['(x+1)^2', 'x^{2} + 2x + 1'],
    ['(x-2)(x+3)', 'x^{2} + x - 6'],
    ['2(x+1)-3', '2x - 1'],
  ])('expands %s', (src, want) => expect(X(src)).toBe(want));
  it('tidying never changes the value', () => {
    for (const src of ['(x+1)^2/(x-3)', 'x e^(2x) - 3x', 'sqrt(x+1)/(2x)', '(3x^2-1)(x+4)^3', 'sin(x)^2 + cos(2x)/x', '2^x*x - ln(x)', '|x-4|*3', 'x^(2/3) + 5x^(-1/2)', '1/(1+1/x)'])
      for (const v of [0.37, 1.9, 5.2])
        for (const f of [simplify, expand]) expect(at(f(read(src, 'f')), v), `${src} at ${v}`).toBeCloseTo(at(read(src, 'f'), v), 8);
  });
  it('knows polynomials and exact values', () => {
    expect(polyOf(read('(x+1)(x-2)', 'f'))!.map(String)).toEqual(['-2', '-1', '1']);
    expect(polyOf(read('sin(x)', 'f'))).toBeNull();
    expect(exact(read('x^2/3', 'f'), Rational.of(2))!.toString()).toBe('4/3');
    expect(exact(read('8^(2/3)', 'f'))!.toString()).toBe('4');
  });
});

describe('roots of things that can be negative', () => {
  // √(−x) once turned into √x · √(−1), which isn't a number anywhere.
  it.each([['sqrt(-x)', '√{-x}'], ['sqrt(-4x)', '2√{-x}'], ['sqrt(-2x)', '√{-2x}'], ['sqrt(x^2)', '|x|'], ['sqrt(4x^2)', '2|x|'], ['sqrt(12x)', '2√{3}√{x}']])('%s is %s', (src, want) => expect(S(src)).toBe(want));
  it('stays the same function', () => {
    for (const src of ['sqrt(-x)', 'sqrt(-3x)', 'sqrt(x(x-1))', 'sqrt(x/(x-1))', 'sqrt(-x/2)', '(-x)^(3/2)', '1/sqrt(-x)', 'sqrt(-x^3)', 'sqrt(8x(x-1))', 'sqrt(x^2(x+5))', '(x^(2/3))^(3/2)', 'sqrt(-x*e^x)'])
      for (const v of [-3.3, -0.4, 0.7, 2.6]) {
        const f = read(src, 'f');
        if (Number.isFinite(at(f, v))) for (const g of [simplify(f), expand(f)]) expect(at(g, v), `${src} → ${show(g)} at ${v}`).toBeCloseTo(at(f, v), 8);
      }
  });
});

describe('derivatives', () => {
  it.each([
    ['x^3', '3x^{2}'],
    ['5', '0'],
    ['3x^2 - 4x + 7', '6x - 4'],
    ['sin(x)', 'cos(x)'],
    ['e^x', 'e^{x}'],
    ['ln(x)', '{1/x}'],
    ['e^(2x)', '2e^{2x}'],
    ['sqrt(x)', '{1/2√{x}}'],
    ['x*e^x', 'xe^{x} + e^{x}'],
  ])('d/dx %s = %s', (src, want) => expect(D(src)).toBe(want));
  it('every rule matches a numeric slope', () => {
    const h = 1e-5;
    for (const src of ['x^5 - 2x', '(x^2+1)^4', 'x sin(x)', 'sin(x)/x', 'e^(x^2)', '2^x', 'x^x', 'ln(x^2+1)', 'tan(x)', 'asin(x/4)', 'acos(x/4)', 'atan(3x)', 'sqrt(1+x^2)', 'cbrt(x)', 'log(x)', '|x-3|', '1/(x+1)^2', '(2x+1)/(x-5)', 'cos(3x)^2', 'x^2 e^(-x) ln(x)'])
      for (const v of [0.6, 1.3, 2.2]) {
        const f = read(src, 'f');
        const slope = (at(f, v + h) - at(f, v - h)) / (2 * h);
        for (const d of [derive(f), simplify(derive(f)), shortest(derive(f))]) expect(at(d, v) / slope, `${src} at ${v}`).toBeCloseTo(1, 5);
      }
  });
});
