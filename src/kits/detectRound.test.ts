import { describe, expect, it } from 'vitest';
import { quickRoute } from '../state/quickAnswer';
import { peekAnswer } from '../state/peek';
import { quickCalc, typedFormula } from '../math/quickRoute';

/** What the line under the type box says. */
async function says(q: string): Promise<string> {
  const r = quickRoute(q);
  if (!r) return 'nothing';
  if (r.kind === 'calc') return r.calc.exact ?? r.calc.value;
  if (r.kind === 'formula') return r.formula.answer ?? '';
  if (r.kind === 'tool') return (await peekAnswer(r.detected.type, r.detected.inputs, q)) ?? `${r.detected.type}?`;
  return r.kind;
}

describe('questions read by eye on the second night', () => {
  it.each([
    // These used to get a wrong answer.
    ['2 1/2 x 1 1/3', /^10\/3 = 3 1\/3$/],
    ['translate (1,2) by (3,-4)', /4, −2/],
    ['torque 10 N at 0.5 m', /5 N·m/],
    ['0.07 as a percent', /^7%$/],
    // And these got nothing.
    ['7 mod 3', /2 remainder 1/],
    ['17 divided by 5 with remainder', /3 remainder 2/],
    ['100 / 7 as a mixed number', /14 2\/7/],
    ['sum from n=1 to 10 of n^2', /385/],
    ['sum of 2^k from k = 0 to 9', /1,?023/],
    ['range of x^2 + 1', /y ≥ 1/],
    ['domain and range of sqrt(x-3)', /x ≥ 3, and y ≥ 0/],
    ['sin x = 1/2 on [0, 2pi]', /π\/6, 5π\/6/],
    ['sqrt(-16)', /4i/],
    ['line of best fit (1,2) (2,4) (3,5) (4,8)', /^y = 1.9x$/],
    ['correlation of (1,2) (2,4) (3,5)', /0\.98/],
    ['integral 0 to 2 of x^2 dx', /8\/3/],
    ['surface area of a cylinder r=3 h=10', /78π/],
    ['complement of 35 degrees', /55/],
    ['supplement of 110', /70/],
    ['third angle of a triangle with 45 and 70', /65/],
    ['what percent of data is within 2 standard deviations', /0\.9545/],
    ['probability of at least one 6 in 4 rolls', /0\.5177/],
    ['atomic mass of iron', /55\.8/],
    ['grams of water from 4 g of H2', /35\.68/],
    ['limiting reactant 10 g H2 and 10 g O2', /O₂/],
    ['cross heterozygous tall with short', /1 T_ : 1 tt/],
    ['how much heat to raise 100 g water from 20 to 50 C', /12\.6 kJ/],
    ['500 bacteria doubling every 20 min after 2 hours', /32,?000/],
    ['tension in rope holding 10 kg', /98 N/],
    ['critical angle n=1.5', /41\.8/],
    ['resistors 2 3 6 in parallel', /1 Ω/],
    ['resistors 2 3 6 in series', /11 Ω/],
    ['spring k=200 stretched 0.1 m force', /20 N/],
    ['mass of 10 mL with density 2.7', /27/],
    ['pressure 10 m underwater', /98/],
    ['gravity between earth and moon', /1\.98 × 10²⁰/],
    ['population density 5000 people 20 km2', /250/],
    ['x^2+5x+6 divided by x+2', /x \+ 3/],
    ['125% as a decimal', /1\.25/],
    ['3:4 = x:20', /15/],
    ['ratio 2:3 total 40', /16.*24/],
    ['if 3 apples cost $2 how much do 12 cost', /8/],
    ['sin A = 3/5 find cos A', /4\/5/],
    ['ladder 10 ft leaning on wall 6 ft from base how high', /8/],
    ['a tree casts a 20 ft shadow angle of elevation 40', /16\.78/],
    ['area of a rhombus diagonals 6 and 8', /24/],
    ['area of a regular hexagon side 4', /41\.6/],
    ['diagonal of a cube side 3', /5\.2|5\.196/],
    ['reflect (3,4) over the x axis', /3, −4/],
    ['rotate (2,5) 90 degrees counterclockwise', /−5, 2/],
    ['rotate (2,5) 90 degrees clockwise', /5, −2/],
    ['dilate (2,3) by 2', /4, 6/],
    ['x^3 = 27', /3/],
  ])('%s', async (q, want) => {
    expect(await says(q)).toMatch(want);
  });
  it('an angle with π in it is in radians', () => {
    expect(Number(quickCalc('sin(pi/6)')!.value)).toBeCloseTo(0.5, 9);
    expect(quickCalc('cos(π)')!.value).toBe('−1');
    expect(quickCalc('sin(pi/6)')!.rad).toBe(true);
    expect(Number(quickCalc('sin(30)')!.value)).toBeCloseTo(0.5, 9);
    expect(quickCalc('sin(30)')!.rad).toBeUndefined();
    // One of each: there's no telling, so it isn't guessed at.
    expect(quickCalc('sin(pi/6) + cos(60)')).toBeNull();
    expect(quickCalc('2pi * 3')!.rad).toBeUndefined();
  });
  it('and in the Formula tool too', () => {
    const v = (f: string) => Number(typedFormula(f)!.answer!.split('=').pop()!.replace('−', '-').replace('°', ''));
    expect(v('y = sin(π / n)\nn = 6')).toBeCloseTo(0.5, 6);
    expect(v('y = sin(a)\na = π/6')).toBeCloseTo(0.5, 6);
    expect(v('y = sin(a)\na = 30')).toBeCloseTo(0.5, 6);
    expect(v('y = sin(a * π / 180)\na = 30')).toBeCloseTo(0.5, 6);
    expect(v('y = sin(a * 180 / π)\na = 0.5235987756')).toBeCloseTo(0.5, 6);
    expect(v('d = asin(x) * 180 / π\nx = 0.5')).toBeCloseTo(30, 6);
    expect(v('y = A sin(2 π f t)\nA = 2\nf = 0.25\nt = 1')).toBeCloseTo(2, 6);
  });
});
