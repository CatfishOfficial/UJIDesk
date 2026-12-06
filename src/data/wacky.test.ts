import { describe, expect, it } from 'vitest';
import { FISH, FISH_BY_ID, SHAPE_GRIDS } from './fish';
import { DECOR_BY_ID, FOOD_BY_ID } from './decor';
import { fourDView, REST_ANGLE } from './fourD';
import { RARITY, fishPool, rollFish } from '../game/ship';

const WACKY = FISH.filter((f) => f.rarity === 'wacky');

describe('the wacky tier', () => {
  it('is 1 cast in 100, shared by about four fish in each time of day', () => {
    expect(RARITY.wacky.weight).toBe(1);
    for (const time of ['day', 'night'] as const) {
      const n = fishPool(time).filter((f) => f.rarity === 'wacky').length;
      expect(n, time).toBeGreaterThanOrEqual(3);
      expect(n, time).toBeLessThanOrEqual(4);
    }
    // The very top of a roll lands there, and only there.
    expect(rollFish('day', () => 0.995).rarity).toBe('wacky');
    expect(rollFish('night', () => 0.985).rarity).toBe('legendary');
  });

  it('has seven fish, each with its own shape or size and something to do on a click', () => {
    expect(WACKY.map((f) => f.id).sort()).toEqual(['bigfish', 'blackhole', 'crockpot', 'fourd', 'hydra', 'mikoi', 'schoolbus']);
    for (const f of WACKY) {
      expect(f.shape || f.behavior?.big, f.id).toBeTruthy();
      expect(f.behavior?.click, f.id).toBeTruthy();
    }
  });

  it('unlocks real things: the leek and the glowstick, and the leek is its favourite', () => {
    const m = FISH_BY_ID.mikoi;
    for (const id of m.unlocks?.food ?? []) expect(FOOD_BY_ID[id], id).toBeTruthy();
    for (const id of m.unlocks?.decor ?? []) expect(DECOR_BY_ID[id], id).toBeTruthy();
    expect(m.unlocks?.food).toContain(m.behavior?.feed?.fave?.food);
  });
});

describe('fish art', () => {
  it('fits every body on the 20×15 canvas', () => {
    for (const [name, rows] of Object.entries(SHAPE_GRIDS)) {
      expect(rows, name).toHaveLength(15);
      for (const [y, r] of rows.entries()) expect(r.length, `${name} row ${y}`).toBe(20);
    }
  });

  it('has a colour for every pixel each fish draws', () => {
    for (const f of FISH) {
      const grids = [SHAPE_GRIDS[f.shape ?? 'normal'], ...(f.shape === 'crockpot' ? [SHAPE_GRIDS.crockpotOpen] : [])];
      for (const rows of grids) {
        const used = new Set(rows.join('').replace(/\./g, ''));
        for (const c of used) expect(f.palette[c], `${f.id} '${c}'`).toBeTruthy();
      }
    }
  });
});

describe('the 4D Fish', () => {
  const span = (pts: [number, number][]) => Math.max(...pts.map((p) => p[0])) - Math.min(...pts.map((p) => p[0]));

  it('draws one copy nearer (bigger) than the other, facing right', () => {
    const v = fourDView(0);
    expect(span(v.a)).toBeGreaterThan(span(v.b) * 1.4);
    // Nose (the first point) to the right of the middle.
    expect(v.a[0][0]).toBeGreaterThan(10);
    expect(v.struts).toHaveLength(5);
  });

  it('turned halfway round, the copies have swapped sizes and it faces left', () => {
    const v = fourDView(Math.PI);
    expect(span(v.a)).toBeLessThan(span(v.b));
    expect(v.a[0][0]).toBeLessThan(10);
  });

  it('rests at an angle that keeps it inside its picture', () => {
    const v = fourDView(REST_ANGLE);
    for (const [x, y] of [...v.a, ...v.b]) {
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThanOrEqual(20);
      expect(y).toBeGreaterThanOrEqual(0);
      expect(y).toBeLessThanOrEqual(15);
    }
  });
});
