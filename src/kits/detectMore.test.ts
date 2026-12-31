import { describe, expect, it } from 'vitest';
import { quickRoute } from '../state/quickAnswer';
import { peekAnswer } from '../state/peek';
import { read, at } from './math/expr';
import { rangeOf } from './math/functions';

/** What the line under the type box says. */
async function says(q: string): Promise<string> {
  const r = quickRoute(q);
  if (!r) return 'nothing';
  if (r.kind === 'calc') return r.calc.exact ?? r.calc.value;
  if (r.kind === 'formula') return r.formula.answer ?? '';
  if (r.kind === 'tool') return (await peekAnswer(r.detected.type, r.detected.inputs, q)) ?? `${r.detected.type}?`;
  return r.kind;
}

describe('algebra 2 to statistics, in one line', () => {
  it.each([
    // These used to get a wrong answer, or the right number for another question.
    ['t test mean 52 mu 50 s 5 n 30', /t ≈ 2\.191, p ≈ 0\.0366/],
    ['tangent length from point 13 away radius 5', /b = 12/],
    ['chord length radius 5 distance 3 from center', /chord = 8/],
    ['perimeter of a triangle 3 4 5', /P = 12/],
    ['perimeter of a triangle with sides 5, 6 and 7', /P = 18/],
    ['exterior angle of a regular pentagon', /72°/],
    ['phase shift of y = 2sin(x - pi/4)', /π\/4 right/],
    ['write y = 2x^2 - 12x + 7 in vertex form', /y = 2\(x − 3\)² − 11/],
    // Two radians isn't two degrees.
    ['arc length radius 5 angle 2 radians', /arc = 10, sector = 25/],
    ['sector area radius 4 angle pi/3', /sector = 8π\/3/],
    ['arc length radius 6 angle 60', /arc = 2π/],
    ['how many degrees in a hexagon', /720/],
    ['volume of a cylinder r 3 h 10', /90π/],
    ['slope of 3x - 2y = 12', /^Slope: 3\/2$/],
    ['wavelength of 100 MHz', /3\.00 m|2\.998 m|3 m/],
    ['work 50 n 10 m', /500 J/],
    ['monthly payment on a $250,000 mortgage at 7% for 30 years', /1,?663\.26/],
    ['simple interest 1234 at 4.5% for 3 years', /166\.59/],
    ['simple interest 500 at 4% for 3 years', /I = 60$/],
    ['force mass 5 acceleration 3', /15 N/],
    ['monthly payment 20000 loan 6% 5 years', /386\.6/],
    // 5 is the side here, not the diagonal.
    ['diagonal of a square side 5', /5√2$/],
    ['diagonal of a square with side 5 cm', /5√2$/],
    ['side of a square with diagonal 10', /5√2$/],
    // Earth goes around the sun.
    ['orbital period of earth radius 1.5e11 m', /366\.9 days/],
    ['solve triangle 5 6 7', /44\.4/],
    ['sum of arithmetic series 2 5 8 ... 20 terms', /610/],
    ['efficiency 200 J in 50 J out', /e = 25/],
    ['sqrt(-4)', /= 2i$/],
    ['sqrt(-12)', /i$/],
    ['probability of not rolling a 6', /5\/6/],
    ['probability of rolling a 6', /1\/6/],
    ['line through (1,2) and (3,8)', /y = 3x − 1/],
    ['slope of the line through (1,2) and (3,8)', /m = 3/],
    // The rest got nothing.
    ['product of 6 and 7', /^42$/], ['sum of 12 and 30', /^42$/], ['difference between 50 and 18', /^32$/], ['quotient of 56 and 8', /^7$/],
    ['what is 7 less than 20', /^13$/], ['twice 18', /^36$/], ['square of 13', /^169$/], ['cube of 4', /^64$/],
    ['sales tax 8.25% on 40', /43\.30/], ['discount 20% on 45', /36/],
    ['4th root of 81', /3$/],
    ['5 number summary of 1 2 3 4 5 6 7', /2|4|6/],
    ['half life 10 min how long until 1/8 left', /30/],
    ['probability of rolling a sum of 7', /1\/6/],
    ['probability of rolling a 7 with two dice', /1\/6/],
    ['probability of rolling a sum of 11 with two dice', /1\/18/],
    ['30% of what number is 12', /40/],
    ['what fraction is 15 of 60', /1\/4/],
    ['height of a cylinder volume 100 radius 3', /h = 3\.54/],
    ['radius of a cone with volume 50 and height 6', /r = 2\.82/],
    ['force to stretch spring k 200 by 0.1 m', /20 N/],
    ['stopping distance 20 m/s deceleration 5 m/s^2', /d = 40 m/],
    ['current 10 C in 5 s', /I = 2 A/],
    ['mass of 500 N object', /m = 51 kg|m = 51\.0 kg/],
    ['vertex of y = |x-3| + 2', /\(3, 2\)/],
    ['vertex of y = -2|x+1| - 4', /\(−1, −4\)/],
    ['perpendicular bisector of (0,0) and (4,6)', /y − 3 = −\(2\/3\)\(x − 2\)/],
    ['0.1666... as a fraction', /^1\/6$/],
    ['0.58333... as a fraction', /^7\/12$/],
    ['what is 15% off 80', /68/],
    ['rationalize 5/(sqrt(3)-1)', /\(5 \+ 5√3\)\/2/],
    ['will a 500 g block with volume 600 cm3 float', /5\.88/],
    ['partial fractions (3x+5)/((x+1)(x+2))', /1\/\(x \+ 2\) \+ 2\/\(x \+ 1\)/],
    ['split 1/(x^2-1) into partial fractions', /1\/\(2\(x − 1\)\)/],
    ['convert to standard form: y = 3(x-1)^2 + 4', /3x² − 6x \+ 7/],
    ['find the zeros of f(x) = x^2 - 9', /x = −3 or x = 3/],
    ['quadratic with roots 2 and -3', /x² \+ x − 6/],
    ['polynomial with zeros 1, 2, 3', /x³ − 6x² \+ 11x − 6/],
    ['remainder when x^3 - 2x + 1 is divided by x - 2', /Remainder: 5/],
    ['is x - 2 a factor of x^3 - 8', /Remainder: 0/],
    ['solve by completing the square x^2 + 6x + 5 = 0', /x = −5 or x = −1/],
    ['sum and product of roots of 2x^2 - 5x + 6 = 0', /S = 2\.50?, P = 3/],
    ['equation of a line with slope -2 and y intercept 5', /y = −2x \+ 5/],
    ['equation of the line through (4,1) and (6,5)', /y = 2x − 7/],
    ['binomial expansion (2x+1)^4', /16x⁴ \+ 32x³ \+ 24x² \+ 8x \+ 1/],
    ['coefficient of x^3 in (1+x)^6', /20x³/],
    ['coefficient of x^2 in (2x + 3)^5', /1,?080x²/],
    ['geometric series 1 + 1/2 + 1/4 + ...', /S = 2/],
    ['sum of infinite geometric series a=3 r=1/3', /S = 4\.5/],
    ['arithmetic sequence a1 = 5 d = 3 find a20', /a20 = 62/],
    ['geometric sequence a1=2 r=3 find a5', /a5 = 162/],
    ['f(x) = 2x + 1 find f^-1(7)', /x = 3/],
    ['(f o g)(2) if f(x)=x+1 and g(x)=x^2', /= 5/],
    ['(g o f)(2) if f(x)=x+1 and g(x)=x^2', /= 9/],
    ['slope of tangent to x^3 at x = 2', /f′\(2\) = 12/],
    ['increasing intervals of x^3 - 12x', /max \(−2, 16\)/],
    ['linear approximation of sqrt(x) at x = 4', /\(1\/4\)x \+ 1/],
    ['does 1/n^2 converge', /converges/],
    ['lhopital (e^x - 1)/x as x to 0', /1/],
    ['<2,3> + <4,-1>', /\(6, 2\)/],
    ['<2,3> - <4,-1>', /\(−2, 4\)/],
    ['unit vector of <3,4>', /\(0\.6, 0\.8\)/],
    ['95% confidence interval mean 50 sd 10 n 25', /45\.87/],
    ['margin of error n=400 p=0.5', /0\.049/],
    ['p value for z = 1.96', /0\.05/],
    ['z score for 90th percentile', /1\.28/],
    ['expected value of 1,2,3 with probabilities 0.2,0.5,0.3', /2\.1/],
    ['poisson lambda 3 x 2', /0\.224/],
    ['committee of 3 from 10 people', /120/],
    ['odds of 3 to 2 as probability', /0\.6/],
    ['P(A|B) if P(A and B)=0.2 and P(B)=0.5', /0\.4/],
    ['is a triangle with sides 3 4 8 possible', /No triangle/],
    ['inscribed angle of arc 80', /40°/],
  ])('%s', async (q, want) => {
    expect(await says(q)).toMatch(want);
  });
  it('a theorem or a test is never an average', () => {
    for (const q of ['mean value theorem x^2 on [1,3]', 'z test for mean 3 7 9 12']) {
      const r = quickRoute(q);
      expect(r?.kind === 'tool' && r.detected.type === 'stats', q).toBe(false);
    }
  });
});

describe('range', () => {
  const text = (f: string) => {
    const r = rangeOf(read(f, 'f'));
    return r && r.map((s) => `${s.ao ? '(' : '['}${s.a?.m ?? '-∞'}, ${s.b?.m ?? '∞'}${s.bo ? ')' : ']'}`).join(' ');
  };
  it.each([
    ['x^2 - 4x', '[-4, ∞)'], ['5 - 2(x + 1)^2', '(-∞, 5]'], ['2x + 1', '(-∞, ∞)'], ['x^3 - x', '(-∞, ∞)'], ['sqrt(x - 3) + 2', '[2, ∞)'], ['-sqrt(x)', '(-∞, 0]'],
    ['sqrt(9 - x^2)', '[0, 3]'], ['|x - 1| - 3', '[-3, ∞)'], ['2^x', '(0, ∞)'], ['3 - e^x', '(-∞, 3)'], ['ln(x)', '(-∞, ∞)'], ['3 sin(2x) + 1', '[-2, 4]'],
    ['1/x', '(-∞, 0) (0, ∞)'], ['1/(x - 2) + 3', '(-∞, 3) (3, ∞)'], ['(2x + 1)/(x - 3)', '(-∞, 2) (2, ∞)'], ['1/x^2', '(0, ∞)'], ['4/(x^2 + 1)', '(0, 4]'], ['(x - 1)^4', '[0, ∞)'],
  ])('%s', (f, want) => expect(text(f)).toBe(want));
  it('says nothing when it isn’t sure', () => {
    for (const f of ['x + 1/x', 'x^4 - 3x^2 + x', 'x e^x', '(x^2 - 9)/(x - 3)', 'sqrt(x) + sqrt(4 - x)']) expect(rangeOf(read(f, 'f')), f).toBeNull();
  });
  it('holds every y the graph reaches', () => {
    for (const f of ['x^2 - 4x', 'sqrt(9 - x^2) - 1', '-2|x + 1|', '4/(x^2 + 1)', '(2x + 1)/(x - 3)', '5 - ln(x)', '2 cos(x) - 7', '3 - 2^(-x)']) {
      const node = read(f, 'f');
      const r = rangeOf(node)!;
      for (let x = -12; x <= 12; x += 0.0371) {
        const y = at(node, x);
        if (Number.isFinite(y)) expect(r.some((s) => (!s.a || y > s.a.v - 1e-9) && (!s.b || y < s.b.v + 1e-9)), `${f} at ${x}`).toBe(true);
      }
    }
  });
});
