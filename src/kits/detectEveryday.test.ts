import { describe, expect, it } from 'vitest';
import { quickRoute } from '../state/quickAnswer';

/** Homework the way it's worded, and the tool (and mode) that should open for it. */
const OPENS: [string, string, string?][] = [
  ['1 1/2 + 2 3/4', 'numbers', 'fractions'],
  ['simplify 12/18', 'numbers', 'fractions'],
  ['2/3 ÷ 4/5', 'numbers', 'fractions'],
  ['2/3 of 24', 'numbers', 'fractions'],
  ['write 0.375 as a fraction', 'numbers', 'fractions'],
  ['gcf of 24 and 36', 'numbers', 'factors'],
  ['What is the greatest common factor of 18 and 45?', 'numbers', 'factors'],
  ['prime factorization of 84', 'numbers', 'factors'],
  ['is 91 prime?', 'numbers', 'factors'],
  ['round 2.678 to the nearest tenth', 'numbers', 'round'],
  ['increase 80 by 15%', 'percent', 'chg'],
  ['A meal costs $45. How much is a 20% tip?', 'percent', 'price'],
  ['If 3 apples cost $2.40, how much do 5 apples cost?', 'percent', 'prop'],
  ['momentum of a 3 kg object moving at 4 m/s', 'momentum', 'p'],
  ['kinetic energy of a 2 kg ball moving at 3 m/s', 'energy', 'ke'],
  ['potential energy of a 2 kg book 5 m high', 'energy', 'pe'],
  ['How much work is done by a 50 N force over 4 m?', 'energy', 'work'],
  ['A 5 kg box is pushed with 20 N. What is its acceleration?', 'forces', 'newton'],
  ['What is the weight of a 10 kg object?', 'forces', 'newton'],
  ['A car accelerates from rest at 3 m/s^2 for 5 s. How far does it go?', 'kinematics', 'suvat'],
  ['A car speeds up from 10 m/s to 30 m/s in 4 s. Find the acceleration.', 'kinematics', 'suvat'],
  ['A car going 25 m/s brakes to a stop in 50 m. What was its acceleration?', 'kinematics', 'suvat'],
  ['line parallel to y = 2x + 1 through (3, 4)', 'pointSlope', 'slope'],
  ['write 2x + 3y = 12 in slope intercept form', 'standardToSlope'],
  ['write y = x^2 + 6x + 5 in vertex form', 'conics', 'eq'],
  ['complete the square x^2 + 8x + 3', 'conics', 'eq'],
  ['simplify (2x^2 + 3x) - (x^2 - 5x)', 'polynomials', 'combine'],
  ['(2x - 1)^2', 'polynomials', 'multiply'],
  ['log base 3 of 81', 'logs', 'eval'],
  ['2/3 x = 12', 'linearEq'],
  ['solve the system x + y = 10, x - y = 2', 'systems'],
  ['sum of the first 20 terms of 2, 5, 8, ...', 'sequences'],
  ['range of 5, 12, 3, 20', 'stats'],
  ['determinant of [[1,2],[3,4]]', 'matrices', 'det'],
  ['How many ways can 5 people be arranged in a line?', 'counting', 'pick'],
  ['probability of rolling a 6 on a die', 'probability', 'one'],
  ['A bag has 3 red and 5 blue marbles. What is the probability of picking a red marble?', 'probability', 'one'],
  ['A 10 ft ladder leans against a wall with its base 6 ft from the wall. How high does it reach?', 'pythag', 'one'],
  ['find the third angle of a triangle with angles 35° and 85°', 'triangleAngles', 'sum'],
  ['triangle with sides 5, 6, 7 find the angles', 'anyTriangle', 'any'],
  ['100 F to C', 'sigfigs', 'conv'],
  ['pH of a solution with [H+] = 1e-5', 'acids', 'ph'],
  ['Molarity of 2 mol in 4 L', 'solutions', 'molarity'],
  ['limit of (x^2 - 4)/(x - 2) as x approaches 2', 'limits', 'limit'],
  ['lim x->0 sin(x)/x', 'limits', 'limit'],
  ['lim x→∞ (3x^2+1)/(5x^2-2x)', 'limits', 'limit'],
  ['d/dx (x^2 e^x)', 'derivatives', 'rules'],
];

describe('everyday homework', () => {
  it.each(OPENS)('%s', (typed, type, mode) => {
    const r = quickRoute(typed);
    expect(r?.kind).toBe('tool');
    if (r?.kind !== 'tool') return;
    expect(r.detected.type).toBe(type);
    if (mode) expect(r.detected.inputs?.mode).toBe(mode);
  });

  it('works out simple interest and speeds without a tool of their own', () => {
    const says = (t: string) => { const r = quickRoute(t); return r?.kind === 'formula' ? r.formula.answer : r; };
    expect(says('simple interest on $1000 at 5% for 3 years')).toMatch(/^I = 150/);
    expect(says('A car goes 150 miles in 3 hours. What is its speed?')).toMatch(/50/);
  });

  it('leaves the harder ones to the AI', () => {
    for (const t of ['Two carts of 2 kg and 3 kg collide at 4 m/s. Find the momentum of each after they stick.', 'A bag has 3 red and 5 blue marbles. Two are taken without replacement. What is the probability both are red?', 'A 5 kg box slides down a 30° ramp with friction 0.2. What is its acceleration?']) expect(quickRoute(t)?.kind === 'tool' && ['momentum', 'numbers'].includes((quickRoute(t) as { detected: { type: string } }).detected.type)).toBe(false);
  });
});
