import { describe, expect, it } from 'vitest';
import { rollParts } from './Smooth';

describe('rollParts', () => {
  it('splits a value into the number that rolls and its unit', () => {
    expect(rollParts('8.06 m/s')).toEqual({ negative: false, value: 8.06, decimals: 2, unit: 'm/s' });
    expect(rollParts('16 m')).toEqual({ negative: false, value: 16, decimals: 0, unit: 'm' });
    expect(rollParts('−8.06 m/s')).toEqual({ negative: true, value: 8.06, decimals: 2, unit: 'm/s' });
    expect(rollParts('36.9°')).toEqual({ negative: false, value: 36.9, decimals: 1, unit: '°' });
    expect(rollParts('0.0500 km')).toEqual({ negative: false, value: 0.05, decimals: 4, unit: 'km' });
    expect(rollParts('9.80 m/s^2')?.unit).toBe('m/s^2');
    expect(rollParts('3')).toEqual({ negative: false, value: 3, decimals: 0, unit: '' });
  });
  it('leaves scientific notation and odd text alone', () => {
    expect(rollParts('1.60 × 10^3 m')).toBeNull();
    expect(rollParts('3e8 m/s')).toBeNull();
    expect(rollParts('about 5')).toBeNull();
  });
});
