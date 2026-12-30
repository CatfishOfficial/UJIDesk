import { describe, expect, it } from 'vitest';
import { read, show } from '../math/expr';
import { area, checks, integrate } from './integrate';

const I = (s: string) => { const r = integrate(read(s, 'f')); return r ? show(r.F) : null; };
describe('antiderivatives', () => {
  it.each([
    ['x^2', '{x^{3}/3}'],
    ['3x^2 - 4x + 5', 'x^{3} - 2x^{2} + 5x'],
    ['1/x', 'ln(|x|)'],
    ['cos(x)', 'sin(x)'],
    ['sin(3x)', '-{cos(3x)/3}'],
    ['e^(2x)', '{e^{2x}/2}'],
    ['x e^(x^2)', '{e^{x^{2}}/2}'],
    ['1/(x^2+1)', 'tan^{-1}(x)'],
    ['2x/(x^2+1)', 'ln(x^{2} + 1)'],
    ['7', '7x'],
  ])('∫ %s = %s', (src, want) => expect(I(src)).toBe(want));
  it('finds each of these, and they differentiate back', () => {
    const list = ['x^5', 'sqrt(x)', '1/x^3', '1/sqrt(x)', 'x^(2/3)', '(x+1)^2', '(2x+1)^5', '(2x+1)^10', 'sqrt(3x-2)', '1/(2x+5)', 'x sqrt(x+1)', 'x sqrt(x^2+4)', 'x/(x^2+4)^2', 'x^2 (x^3+1)^4', 'sin(x) cos(x)', 'sin(x)^3 cos(x)', 'cos(x) e^(sin(x))', 'tan(x)', 'tan(2x)', '1/cos(x)^2', '1/cos(3x)^2', 'tan(x)/cos(x)', 'ln(x)/x', '1/(x ln(x))', 'ln(x)', 'x ln(x)', 'x^2 ln(x)', 'x e^x', 'x^2 e^x', 'x^2 e^(-x)', 'x sin(x)', 'x^2 cos(2x)', 'x e^(3x)', '(2x+1) e^x', '2^x', '3^(2x)', 'sin(x)^2', 'cos(x)^2', 'atan(x)', 'asin(x)', '1/sqrt(1-x^2)', '1/sqrt(9-x^2)', '1/(x^2+9)', '1/(4x^2+1)', '(x^2+1)/x', '(x^3-2x)/x^2', '1/(x^2-1)', '(3x+1)/(x^2+x-2)', 'x^2/(x+1)', '(x^2+3x+5)/(x+1)', 'x/(x+1)', 'e^x/(1+e^x)', 'e^(-x/2)', '(x+1)(x-2)', 'x(x^2+1)^3', '4 - 3/x + 2 sin(x)', 'e^x + e^(-x)', 'sin(2x+1)', '5/(3x)', 'π x^2', 'cos(sqrt(x))/sqrt(x)', '1/(x^2+2x+1)', 'x^3/(x^4+1)', 'sqrt(x)(x+1)'];
    const missed = list.filter((s) => { const f = read(s, 'f'); const r = integrate(f); return !r || !checks(r.F, f); });
    expect(missed).toEqual([]);
  });
  it('says so when it can’t', () => {
    for (const s of ['e^(x^2)', 'sin(x)/x', 'e^(-x^2)', '1/ln(x)', 'sin(x^2)']) expect(I(s), s).toBeNull();
  });
  it('adds up areas', () => {
    expect(area((v) => v * v, 0, 3)).toBeCloseTo(9, 9);
    expect(area(Math.sin, 0, Math.PI)).toBeCloseTo(2, 10);
    expect(area(Math.sqrt, 0, 4)).toBeCloseTo(16 / 3, 4);
  });
});
