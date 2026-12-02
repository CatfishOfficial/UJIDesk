import { describe, expect, it } from 'vitest';
import { compute } from './calcCompute';

describe('compute (the Calculator window and the terminal’s calc)', () => {
  it('gives a value, and the exact fraction when there is one', () => {
    expect(compute('2 + 3 * 4')).toEqual({ value: '14', exact: null });
    expect(compute('1/3 + 1/6')).toEqual({ value: '0.5', exact: '{1/2}' });
    expect(compute('1/3')).toMatchObject({ exact: '{1/3}' });
  });

  it('uses degrees unless told radians', () => {
    expect(compute('sin(90)')).toMatchObject({ value: '1' });
    expect(compute('sin(π/2)', 'rad')).toMatchObject({ value: '1' });
  });

  it('says what is wrong instead of throwing', () => {
    expect(compute('2 +')).toHaveProperty('error');
    expect(compute('hello')).toHaveProperty('error');
  });
});
