import { describe, expect, it } from 'vitest';
import { cropRect, fitSize, normalizeBox } from './image';

describe('cutting a photo down to one problem', () => {
  it('a box can be drawn from any corner', () => {
    const box = { x: 0.2, y: 0.1, w: 0.5, h: 0.3 };
    for (const [a, b] of [
      [{ x: 0.2, y: 0.1 }, { x: 0.7, y: 0.4 }],
      [{ x: 0.7, y: 0.4 }, { x: 0.2, y: 0.1 }],
      [{ x: 0.7, y: 0.1 }, { x: 0.2, y: 0.4 }],
    ]) {
      const got = normalizeBox(a, b)!;
      expect(got.x).toBeCloseTo(box.x);
      expect(got.y).toBeCloseTo(box.y);
      expect(got.w).toBeCloseTo(box.w);
      expect(got.h).toBeCloseTo(box.h);
    }
  });

  it('a box dragged past the edge stops at the edge', () => {
    expect(normalizeBox({ x: -0.5, y: 0.5 }, { x: 0.5, y: 1.7 })).toEqual({ x: 0, y: 0.5, w: 0.5, h: 0.5 });
  });

  it('a tap is not a box', () => {
    expect(normalizeBox({ x: 0.5, y: 0.5 }, { x: 0.51, y: 0.9 })).toBeNull();
    expect(normalizeBox({ x: 0.5, y: 0.5 }, { x: 0.5, y: 0.5 })).toBeNull();
    // Off the photo entirely.
    expect(normalizeBox({ x: 1.2, y: 0.2 }, { x: 1.5, y: 0.8 })).toBeNull();
  });

  it('a box covers whole pixels, inside the photo', () => {
    expect(cropRect({ x: 0.25, y: 0.5, w: 0.5, h: 0.5 }, 4000, 3000)).toEqual({ sx: 1000, sy: 1500, sw: 2000, sh: 1500 });
    // Rounding outward never runs past the edge.
    expect(cropRect({ x: 0.333, y: 0.666, w: 0.667, h: 0.334 }, 100, 100)).toEqual({ sx: 33, sy: 66, sw: 67, sh: 34 });
    // The smallest box is still a pixel.
    expect(cropRect({ x: 1, y: 1, w: 0, h: 0 }, 10, 10)).toEqual({ sx: 9, sy: 9, sw: 1, sh: 1 });
  });

  it('a photo shrinks to fit, keeping its shape, and never grows', () => {
    expect(fitSize(4032, 3024, 1024)).toEqual({ w: 1024, h: 768 });
    expect(fitSize(1000, 3000, 1024)).toEqual({ w: 341, h: 1024 });
    expect(fitSize(800, 600, 1024)).toEqual({ w: 800, h: 600 });
    expect(fitSize(0, 0, 1024)).toEqual({ w: 1, h: 1 });
  });
});
