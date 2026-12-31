import { describe, expect, it } from 'vitest';
import { tidy } from './detectTidy';

describe('hurried typing, written out', () => {
  it.each([
    ['how many ml in 2.5 liters', 'how many mL in 2.5 liters'],
    ['power of 120v at 2a', 'power of 120V at 2A'],
    ['car goes 0 to 60 mph in 5 s', 'car goes from 0 mph to 60 mph in 5 s'],
    ['3 resistors 2, 3 and 6 ohms in parallel', '3 resistors: 2 ohms, 3 ohms and 6 ohms in parallel'],
    ['balance al + o2 -> al2o3', 'balance Al + O2 -> Al2O3'],
    ['c3h8 + o2 -> co2 + h2o', 'C3H8 + O2 -> CO2 + H2O'],
    ['sin 30 degrees', 'sin(30°)'],
    ['cos of 60 deg', 'cos(60°)'],
    ['log2 of 64', 'log_2(64)'],
    ['sqrt(50) simplified', 'simplify sqrt(50)'],
    ['wind chill 20F 15mph', 'wind chill 20°F 15mph'],
    ['compound interest 1000 at 5% for 10 years', 'compound interest $1000 at 5% for 10 years'],
  ])('%s', (typed, want) => expect(tidy(typed)).toBe(want));

  it('leaves everything else alone, and does nothing the second time', () => {
    for (const t of ['3x + 2y = 8', '12v + 3a = 5', 'log_2(8x^3/y)', 'F = m a, m = 5 kg', 'He runs 3 to 5 miles a day', 'interest at 5% for 3 years', 'x + y -> z', 'no + yes', 'sin(x) + cos(x)', '5 a day', 'the ph of rain', '2, 3 and 4', 'He said "sin"', 'v = 5 m/s']) expect(tidy(t)).toBe(t);
    for (const t of ['power of 120v at 2a', '3 resistors 2, 3 and 6 ohms in parallel', 'car goes 0 to 60 mph in 5 s', 'balance al + o2 -> al2o3', 'compound interest 1000 at 5% for 10 years']) expect(tidy(tidy(t))).toBe(tidy(t));
  });
});
