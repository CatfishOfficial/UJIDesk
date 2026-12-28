import { describe, expect, it } from 'vitest';
import { rollColumns } from './RollingNumber';
import { rubber } from './Slider';
import { FIRST_DELAY, tipDelay, WARM_MS } from '../Tooltips';

describe('rollColumns', () => {
  it('keys columns from the right, so digits keep their place as the number grows', () => {
    expect(rollColumns(7).map((c) => c.key)).toEqual(['p1']);
    expect(rollColumns(187).map((c) => c.key)).toEqual(['p3', 'p2', 'p1']);
    expect(rollColumns('5:00')).toEqual([
      { key: 'p4', ch: '5' },
      { key: 'p3', ch: ':' },
      { key: 'p2', ch: '0' },
      { key: 'p1', ch: '0' },
    ]);
  });
});

describe('rubber', () => {
  it('gives less the further you pull, and never past its limit', () => {
    expect(rubber(0)).toBe(0);
    expect(rubber(10)).toBeGreaterThan(0);
    expect(rubber(-10)).toBeLessThan(0);
    expect(rubber(40) - rubber(20)).toBeLessThan(rubber(20) - rubber(0));
    expect(rubber(10_000)).toBeLessThanOrEqual(14);
  });
});

describe('tipDelay', () => {
  it('waits for the first tip, then shows neighbours at once while warm', () => {
    expect(tipDelay(10_000, 0)).toBe(FIRST_DELAY);
    expect(tipDelay(10_000, 10_000 - WARM_MS + 50)).toBe(0);
    expect(tipDelay(10_000, 10_000 - WARM_MS - 50)).toBe(FIRST_DELAY);
  });
});
