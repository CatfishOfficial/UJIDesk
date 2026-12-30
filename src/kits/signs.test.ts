import { expect, it } from 'vitest';
import { many, signs } from './kit';

it('puts brackets round negatives where they matter, and nowhere else', () => {
  expect(signs('√(−9² + −4²)')).toBe('√((−9)² + (−4)²)');
  expect(signs('30 + −1.645 × 11')).toBe('30 + (−1.645) × 11');
  expect(signs('7 × 1 + −4 × 1.')).toBe('7 × 1 + (−4) × 1.');
  for (const ok of ['5 − 3', '9 − 4²', '−x² + 4', 'e^(−0.5)', '√(3² + 4²)', '(−3)² + 2', '10⁻⁴ + 2']) expect(signs(ok)).toBe(ok);
  expect(many(1, 'proton')).toBe('1 proton');
  expect(many(2, 'proton')).toBe('2 protons');
});
