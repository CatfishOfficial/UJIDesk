import { describe, expect, it } from 'vitest';
import { betaI, binomPmf, chiCdf, choose, factorial, normCdf, normInv, tCdf, tInv } from './dist';

/** Against printed tables and exact values. */
describe('areas under curves', () => {
  it('normal', () => {
    for (const [z, p] of [[0, 0.5], [1, 0.8413447461], [-1, 0.1586552539], [1.96, 0.9750021049], [2.575, 0.9949879957], [-3, 0.0013498980], [6, 0.9999999990]]) expect(normCdf(z)).toBeCloseTo(p, 9);
    for (const [p, z] of [[0.975, 1.959963985], [0.9, 1.281551566], [0.005, -2.575829304], [0.5, 0]]) expect(normInv(p)).toBeCloseTo(z, 8);
  });
  it('t', () => {
    expect(tCdf(2.228138852, 10)).toBeCloseTo(0.975, 8);
    expect(tCdf(-1.812461123, 10)).toBeCloseTo(0.05, 8);
    expect(tCdf(1, 1)).toBeCloseTo(0.75, 10); // Cauchy: 1/2 + atan(1)/π
    expect(tInv(0.975, 5)).toBeCloseTo(2.570581836, 7);
    expect(tInv(0.95, 24)).toBeCloseTo(1.710882080, 7);
  });
  it('chi-square', () => {
    expect(chiCdf(3.841458821, 1)).toBeCloseTo(0.95, 8);
    expect(chiCdf(5.991464547, 2)).toBeCloseTo(0.95, 8);
    expect(chiCdf(2, 2)).toBeCloseTo(1 - Math.exp(-1), 12);
    expect(chiCdf(18.30703805, 10)).toBeCloseTo(0.95, 8);
  });
  it('beta, binomial, counting', () => {
    expect(betaI(2, 3, 0.5)).toBeCloseTo(0.6875, 12);
    expect(binomPmf(10, 3, 0.5)).toBeCloseTo(120 / 1024, 12);
    let s = 0;
    for (let k = 0; k <= 40; k++) s += binomPmf(40, k, 0.3);
    expect(s).toBeCloseTo(1, 12);
    expect(choose(52, 5)).toBe(2598960n);
    expect(factorial(20)).toBe(2432902008176640000n);
  });
});
