import { describe, expect, it } from 'vitest';
import { bracketFns } from './bareFns';
import { evaluate, parseExpression } from './expression';
import { toMarkup } from './formula/format';
import { parseExpr } from './formula/parse';
import { toPlain } from './markup';
import { read, show } from '../kits/math/expr';

/** Functions typed the way they're written on paper, without brackets. "sin 2x" used to be read as sin(2) times x. */
describe('functions without brackets', () => {
  it.each([
    ['2sin2x', '2sin(2x)'],
    ['3 tan 2x', '3 tan(2x)'],
    ['x cos 2x', 'x cos(2x)'],
    ['sin 2πx', 'sin(2πx)'],
    ['ln 2x', 'ln(2x)'],
    ['2sin x cos x', '2sin(x) cos(x)'],
    ['sinxcosx', 'sin(x)cos(x)'],
    ['cos²x', '(cos(x))^2'],
    ['2cos^2 x', '2(cos(x))^2'],
    ['3sin^2(2(x+1))', '3(sin(2(x+1)))^2'],
    ['sin⁻¹x', 'asin(x)'],
    ['sin^-1(x)', 'asin(x)'],
    ['arctan x', 'atan(x)'],
    ['2sec^2x', '2((1/cos(x)))^2'],
    ['log_2 x', '(ln(x)/ln(2))'],
    ['log₂(x)', '(ln(x)/ln(2))'],
    ['log2(x)', '(ln(x)/ln(2))'],
    ['log 2x', 'log(2x)'],
    ['sin x/2', 'sin(x)/2'],
    ['sin 1/2 x', 'sin((1/2)x)'],
    ['ln x / x', 'ln(x) / x'],
    ['sin x^2', 'sin(x^2)'],
    ['ln sin 2x', 'ln(sin(2x))'],
    ['ln √x', 'ln(sqrt(x))'],
    ['sin -x', 'sin(-x)'],
    ['2ln|x|', '2ln(abs(x))'],
    ['Sin x', 'sin(x)'],
    ['sqrt3 x', 'sqrt(3) x'],
    // Already fine, or not finished yet: left as it is.
    ['sin(2x)', 'sin(2x)'],
    ['(sin(x))^2', '(sin(x))^2'],
    ['sin(2x', 'sin(2x'],
    ['sin', 'sin'],
    ['2πx + 3', '2πx + 3'],
  ])('%s is %s', (typed, want) => expect(bracketFns(typed)).toBe(want));

  it.each([
    ['sin 2pi', 0],
    ['cos 2pi', 1],
    ['2sin^2(pi/4)', 1],
    ['ln 1.5e3', Math.log(1500)],
    ['log2(8)', 3],
    ['sec 0', 1],
    ['cos 60°', 0.5],
    ['|3-8|', 5],
    ['sinh 1', Math.sinh(1)],
  ])('the calculator works out %s', (typed, want) => expect(evaluate(parseExpression(typed))).toBeCloseTo(want, 9));

  it.each([
    ['v^2 sin 2θ / g', '(v² · sin(2θ))/g'],
    ['A sin ωt', 'A sin(ωt)'],
    ['A sin 2 π f t', 'A sin(2πft)'],
    ['v cos θ t', 'v cos θ · t'],
    ['vcosθt', 'v cos θ · t'],
    ['cos 2t e^t', 'cos(2t) · e^(t)'],
    ['sin²θ', '(sin θ)²'],
  ])('a formula with %s means %s', (typed, want) => expect(toPlain(toMarkup(parseExpr(typed).node))).toBe(want));

  it('reads θ and a phone’s capital X as x', () => {
    expect(toPlain(show(read('X^2 + 3X', 'f')))).toBe('x² + 3x');
    expect(toPlain(show(read('2sin²θ', 'f')))).toBe('2 sin²(x)');
    expect(toPlain(show(read('tan x/sec x', 'f')))).toBe('tan(x)/(1/cos(x))');
  });
});
