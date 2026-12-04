import { describe, expect, it } from 'vitest';
import { fitTable, MAX_CELL } from './ptLayout';

/** The table's size for a layout: 18 columns; 7 rows, a 0.4-row gap, 2 rows. */
const tableSize = (l: ReturnType<typeof fitTable>) => ({ w: 18 * l.cell + 17 * l.gap, h: 9.4 * l.rowH + 9 * l.gap });

describe('fitTable (the periodic table always fits its window)', () => {
  const sizes: [number, number][] = [
    [520, 380],
    [640, 480],
    [840, 540],
    [600, 900],
    [1400, 500],
    [1280, 720],
    [1600, 1000],
    [2560, 1400],
  ];

  it('never makes the table bigger than the space it has', () => {
    for (const [w, h] of sizes) {
      const body = { w: w - 24, h: h - 90 };
      const l = fitTable({ w, h }, body);
      const t = tableSize(l);
      const room = l.place === 'side' ? { w: body.w - l.panel - 14, h: body.h } : l.place === 'below' ? { w: body.w, h: body.h - l.panel - 10 } : { w: body.w, h: body.h - l.panel - 8 };
      expect(t.w, `${w}×${h} width`).toBeLessThanOrEqual(room.w);
      expect(t.h, `${w}×${h} height`).toBeLessThanOrEqual(room.h);
    }
  });

  it('puts the panel where it leaves the bigger table', () => {
    expect(fitTable({ w: 840, h: 540 }, { w: 816, h: 450 }).place).toBe('side');
    expect(fitTable({ w: 1600, h: 1000 }, { w: 1576, h: 910 }).place).toBe('side');
    // Tall and narrow: beside would squeeze the table, so the panel goes under it.
    expect(fitTable({ w: 600, h: 900 }, { w: 576, h: 810 }).place).toBe('below');
    // …and the panel gets the height the table leaves.
    expect(fitTable({ w: 600, h: 900 }, { w: 576, h: 810 }).panel).toBeGreaterThan(400);
  });

  it('folds the panel into a strip in a small window', () => {
    expect(fitTable({ w: 520, h: 380 }, { w: 496, h: 300 }).place).toBe('compact');
    // Not tiny, but beside would leave 19px tiles where folding gives 31px: it folds.
    expect(fitTable({ w: 640, h: 480 }, { w: 616, h: 380 }).place).toBe('compact');
    expect(fitTable({ w: 640, h: 480 }, { w: 616, h: 380 }).narrow).toBe(true);
  });

  it('scales the text tiers with the tiles, and stops growing at a giant size', () => {
    expect(fitTable({ w: 520, h: 380 }, { w: 496, h: 300 }).tier).toBe('tiny');
    expect(fitTable({ w: 840, h: 540 }, { w: 816, h: 450 }).tier).toBe('small');
    expect(fitTable({ w: 1600, h: 1000 }, { w: 1576, h: 910 }).tier).toBe('full');
    expect(fitTable({ w: 4000, h: 3000 }, { w: 3976, h: 2910 }).cell).toBe(MAX_CELL);
  });
});
