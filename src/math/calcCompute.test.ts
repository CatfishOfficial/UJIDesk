import { describe, expect, it } from 'vitest';
import { compute } from './calcCompute';

describe('compute (the Calculator window and the terminal’s calc)', () => {
  it('gives a value, and the exact fraction when there is one', () => {
    expect(compute('2 + 3 * 4')).toEqual({ value: '14', exact: null });
    expect(compute('1/3 + 1/6')).toEqual({ value: '0.5', exact: '{1/2}' });
    expect(compute('1/3')).toMatchObject({ exact: '{1/3}' });
  });

  it('finds the exact form of answers from functions, roots and π', () => {
    expect(compute('sin(30)')).toMatchObject({ value: '0.5', exact: '{1/2}' });
    expect(compute('cos(30)')).toMatchObject({ exact: '{√{3}/2}' });
    expect(compute('√(1/4)')).toMatchObject({ exact: '{1/2}' });
    expect(compute('√8/2')).toMatchObject({ exact: '√{2}' });
    expect(compute('√12')).toMatchObject({ exact: '2√{3}' });
    expect(compute('3!/4')).toMatchObject({ exact: '{3/2}' });
    expect(compute('−sin(45)')).toMatchObject({ exact: '-{√{2}/2}' });
    expect(compute('asin(1/2)', 'rad')).toMatchObject({ exact: '{π/6}' });
    expect(compute('acos(−1)', 'rad')).toMatchObject({ exact: 'π' });
    expect(compute('2π/3')).toMatchObject({ exact: '{2π/3}' });
  });

  it('a long decimal (a previous answer) stands for its simple fraction', () => {
    expect(compute('0.333333333333')).toMatchObject({ exact: '{1/3}' });
    expect(compute('0.333333333333 × 2')).toMatchObject({ exact: '{2/3}' });
  });

  it('has no exact form when there is no neat one', () => {
    expect(compute('asin(7÷12)')).toMatchObject({ exact: null });
    expect(compute('ln(2)')).toMatchObject({ exact: null });
    expect(compute('√2 + 1')).toMatchObject({ exact: null });
    expect(compute('4 × 3')).toMatchObject({ exact: null });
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
