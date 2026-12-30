import { describe, expect, it } from 'vitest';
import { detectProblem } from '../math/detect';
import { loadKit } from './load';
import { isTopicKit, kitEmpty, runKit } from './kit';
import { solveTopic, topicEmpty } from '../physics/topic';
import { isKitType, type KitType } from './meta';

/** What a student might type, where it should open, and that it solves right away. */
const TYPED: [string, KitType, string?][] = [
  ['3x - 5 < 10', 'inequality', 'linear'],
  ['-3 < 2x + 1 <= 7', 'inequality', 'linear'],
  ['solve 2x + 1 > 5 or x < -3', 'inequality', 'linear'],
  ['x^2 - 5x + 6 > 0', 'inequality', 'quad'],
  ['|2x - 1| = 7', 'absValue'],
  ['|x + 3| < 5', 'absValue'],
  ['(3 + 2i)(1 - 4i)', 'complex', 'arith'],
  ['i^27', 'complex', 'power'],
  ['polar form of 3 + 4i', 'complex', 'polar'],
  ['simplify sqrt(72)', 'exponents', 'root'],
  ['rationalize 6/√3', 'exponents', 'clear'],
  ['3√8 + 5√2 - √18', 'exponents', 'sum'],
  ['(2x^3)^2 * x^4', 'exponents', 'rules'],
  ['expand (x + 3)(x - 5)', 'polynomials', 'multiply'],
  ['divide x^3 - 4x^2 + x + 6 by x - 2', 'polynomials', 'divide'],
  ['zeros of x^3 - 4x^2 + x + 6', 'polynomials', 'roots'],
  ['$1,000 at 5% compounded monthly for 3 years', 'expModels', 'compound'],
  ['$1500 invested at 4.2% interest compounded continuously for 6 years', 'expModels', 'continuous'],
  ['80 g sample with a half-life of 5 days, how much is left after 15 days?', 'expModels', 'half'],
  ['how long to double at 7% growth', 'expModels', 'double'],
  ['log_2(x) + log_2(x - 2) = 3', 'logs', 'inlog'],
  ['ln(2x + 1) = 3', 'logs', 'inlog'],
  ['3*2^x + 5 = 53', 'logs', 'power'],
  ['2e^(0.5x) = 30', 'logs', 'power'],
  ['expand log_2(8x^3/y)', 'logs', 'rules'],
  ['condense 2log(x) + 3log(y)', 'logs', 'rules'],
  ['log_2(8)', 'logs', 'eval'],
  ['f(x) = x^2 - 3x + 2, find f(-4)', 'functions', 'eval'],
  ['f(x) = x^2 + 1 and g(x) = 2x - 3, find f(g(x))', 'functions', 'compose'],
  ['inverse of f(x) = 2x - 5', 'functions', 'inverse'],
  ['domain of sqrt(x - 3)', 'functions', 'domain'],
  ['is (1,2), (2,5), (1,3) a function?', 'functions', 'test'],
  ['[1 2; 3 4] * [5 6; 7 8]', 'matrices', 'ops'],
  ['det [3 8; 4 6]', 'matrices', 'det'],
  ['inverse of [4 7; 2 6]', 'matrices', 'inv'],
  ['150 degrees to radians', 'unitCircle', 'conv'],
  ['5π/6 to degrees', 'unitCircle', 'conv'],
  ['sin(x) = 1/2', 'unitCircle', 'solve'],
  ['reference angle of 210', 'unitCircle', 'at'],
  ['A car worth $24000 depreciates 15% per year. What is it worth after 5 years?', 'expModels', 'growth'],
];

describe('typed problems', () => {
  it.each(TYPED)('%s', async (text, type, mode) => {
    const d = detectProblem(text);
    expect(d?.type).toBe(type);
    if (mode) expect(d?.inputs.mode).toBe(mode);
    const kit = await loadKit(type);
    const r = isTopicKit(kit) ? solveTopic(kit.topic, { ...topicEmpty(kit.topic), ...d!.inputs }) : runKit(kit, { ...kitEmpty(kit), ...d!.inputs });
    expect(r.ok, `${JSON.stringify(d!.inputs)}: ${r.ok ? '' : r.error}`).toBe(true);
  });
  it('leaves everything else alone', () => {
    for (const t of ['y > 2x + 1', 'x > 3', 'y = |x - 2|', 'x^2 - 5x + 6 = 0', 'x^2 - 9', '3x + 4y = 12', '(2, 3) and (4, 7)', 'what is love', '5 + 5', 'sqrt(16)', 'y = x^3 - x', 'F = m*a', 'p*v = n*R*T', 'x^2/9 + y^2/4 = 1', 'hello there', 'y = log(x)', 'y = 2^x', 'E = m*c^2', 'y = sin(x)', 'inverse of love', 'y = e^(-x)', 'A = P*e^(r*t)', 'c = a*b/(d*g)'])
      expect(isKitType(detectProblem(t)?.type ?? ''), t).toBe(false);
  });
});
