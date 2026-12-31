import { describe, expect, it } from 'vitest';
import { tick } from './figures';

describe('numbers on an axis', () => {
  it('tell close ones apart', () => {
    expect([499.96, 499.98, 500, 500.02].map((t) => tick(t, 0.02))).toEqual(['499.96', '499.98', '500', '500.02']);
    expect([100.00002, 100.00004].map((t) => tick(t, 0.00002))).toEqual(['100.00002', '100.00004']);
    expect(new Set([1000000, 1000001, 1000002].map((t) => tick(t, 1))).size).toBe(3);
    expect(new Set([12340000, 12350000].map((t) => tick(t, 10000))).size).toBe(2);
  });
  it('stay short when the numbers are ordinary', () => {
    expect([0, 0.5, 20, 1500, -3].map((t) => tick(t, 0.5))).toEqual(['0', '0.5', '20', '1500', '−3']);
  });
  it('aren’t 0 when they’re tiny', () => expect(tick(2e-20, 2e-20)).toBe('2 × 10⁻²⁰'));
});
