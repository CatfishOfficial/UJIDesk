import { expect, it } from 'vitest';
import { offersFor } from './offers';
import { shownValue } from './shown';

it('never writes a real, very small amount as 0', () => {
  expect(shownValue({ value: 9.109e-31, unit: 'kg' })).toBe('9.109e−31 kg');
  expect(offersFor([{ key: 'q', label: 'Charge', symbol: 'q', value: 1.602e-19, unit: 'C', from: 'w', title: 'Magnetism' }], 'C', 'q')[0].text).toBe('1.602e-19');
  // What's left over from cos 90° is nothing.
  expect(shownValue({ value: 6.1e-17 })).toBe('0');
  expect(shownValue({ value: 6.1e-16, unit: 'm/s' })).toBe('0 m/s');
});
