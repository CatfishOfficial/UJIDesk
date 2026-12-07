import { describe, expect, it } from 'vitest';
import { FISH, FISH_BY_ID, SHAPE_GRIDS } from './fish';
import { DECOR_BY_ID, FOOD_BY_ID } from './decor';
import { fourDView, REST_ANGLE } from './fourD';
import { BLACKHOLE_FRAMES } from './blackHoleArt';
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

describe('the Black Hole Fish', () => {
  const bh = FISH_BY_ID.blackhole;

  it('is a black hole, not a fish: no tail, no eyes, and it never turns round', () => {
    expect(SHAPE_GRIDS.blackhole).toEqual(BLACKHOLE_FRAMES[0]);
    expect(bh.behavior?.swim).toBe('hover');
  });

  it('keeps the hole and the disk in the same place in every frame, with colours from its palette', () => {
    const shape = (rows: string[]) => rows.map((r) => r.replace(/[^.v]/g, '#'));
    for (const rows of BLACKHOLE_FRAMES) {
      expect(rows).toHaveLength(15);
      for (const r of rows) expect(r.length).toBe(20);
      expect(shape(rows)).toEqual(shape(BLACKHOLE_FRAMES[0]));
      for (const c of new Set(rows.join('').replace(/\./g, ''))) expect(bh.palette[c], c).toBeTruthy();
    }
  });

  it('has a disk that moves: the frames are not all the same', () => {
    expect(new Set(BLACKHOLE_FRAMES.map((f) => f.join('|'))).size).toBeGreaterThan(1);
  });

  it('is bright on the left (spinning towards you) and dimmer on the right', () => {
    const hot = (s: string) => [...s].filter((c) => c === 'W' || c === 'Y').length;
    const row = BLACKHOLE_FRAMES[0][7];
    expect(hot(row.slice(0, 10))).toBeGreaterThan(hot(row.slice(10)));
  });
});

describe('the 4D Fish', () => {
  const span = (pts: [number, number][]) => Math.max(...pts.map((p) => p[0])) - Math.min(...pts.map((p) => p[0]));
  const at = (theta: number, z: number, w: number) => fourDView(theta).copies.find((c) => c.z === z && c.w === w)!;

  it('is a tesseract of fish: four copies, joined along z and along w', () => {
    const v = fourDView(0);
    expect(v.copies).toHaveLength(4);
    expect(v.struts.filter((s) => s.along === 'z')).toHaveLength(10);
    expect(v.struts.filter((s) => s.along === 'w')).toHaveLength(10);
  });

  it('draws the copies "here" along w bigger than the ones over there, facing right', () => {
    for (const z of [1, -1]) {
      expect(span(at(0, z, 1).pts)).toBeGreaterThan(span(at(0, z, -1).pts) * 1.4);
      // Nose (the first point) to the right of the middle.
      expect(at(0, z, 1).pts[0][0]).toBeGreaterThan(10);
    }
  });

  it('turned halfway round in x–w, it has turned inside out: the sizes swap and it faces left', () => {
    for (const z of [1, -1]) {
      expect(span(at(Math.PI, z, 1).pts)).toBeLessThan(span(at(Math.PI, z, -1).pts));
      expect(at(Math.PI, z, 1).pts[0][0]).toBeLessThan(10);
    }
  });

  it('shows its thickness: front and back copies do not line up', () => {
    expect(at(REST_ANGLE, 1, 1).pts[0]).not.toEqual(at(REST_ANGLE, -1, 1).pts[0]);
  });

  it('stays inside its picture all the way round', () => {
    for (let i = 0; i < 48; i++) {
      for (const c of fourDView((i / 48) * Math.PI * 2).copies) {
        for (const [x, y] of [...c.pts, c.eye]) {
          expect(x).toBeGreaterThanOrEqual(0);
          expect(x).toBeLessThanOrEqual(20);
          expect(y).toBeGreaterThanOrEqual(0);
          expect(y).toBeLessThanOrEqual(15);
        }
      }
    }
  });
});
