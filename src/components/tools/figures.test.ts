import { describe, expect, it } from 'vitest';
import { figPlace } from './figures';

describe('inputs typed on a figure', () => {
  it('sit where the label would be drawn, in percent of the drawing', () => {
    expect(figPlace(130, 75, 260, 150, 'middle')).toEqual({ left: '50%', top: '50%', transform: 'translate(-50%, -50%)' });
    expect(figPlace(0, 150, 260, 150, 'start')).toMatchObject({ left: '0%', top: '100%', transform: 'translate(0, -50%)' });
    expect(figPlace(65, 0, 260, 150, 'end')).toMatchObject({ left: '25%', transform: 'translate(-100%, -50%)' });
    // Rounded to hundredths of a percent.
    expect(figPlace(100, 50, 270, 180, 'middle')).toMatchObject({ left: '37.04%', top: '27.78%' });
  });
});
