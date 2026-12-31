import { expect, it } from 'vitest';
import { sheetOf } from './sheet';

it('fills any screen with whole blocks of five squares, close to the edges', () => {
  for (let w = 340; w <= 3840; w += 37)
    for (let h = 480; h <= 2160; h += 41) {
      const { s, x, y, cols, rows } = sheetOf(w, h);
      expect([cols % 5, rows % 5]).toEqual([0, 0]);
      expect(Math.min(x, y)).toBeGreaterThanOrEqual(18);
      expect(x + cols * s).toBeLessThanOrEqual(w - 18);
      expect(y + rows * s).toBeLessThanOrEqual(h - 18);
      expect(Math.max(x, y)).toBeLessThan(75);
    }
});
