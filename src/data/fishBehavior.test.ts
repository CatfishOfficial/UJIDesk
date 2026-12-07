import { describe, expect, it } from 'vitest';
import { FISH, FISH_BY_ID, byRarity, fishGrid, fishLayers } from './fish';
import { DECOR_BY_ID, FOOD_BY_ID } from './decor';
import { batteryBars, clock, zoomPalette, feedReaction, jumpSpot, msToWall, outfitFor, quipFor, ramenLeft, swimMs, wornFish, OUTFIT_MS, RAMEN_RUN_MS, SWIM_MS } from './fishBehavior';

describe('fish gimmicks', () => {
  it('swims at its own pace, and a charged battery swims normally', () => {
    expect(swimMs(FISH_BY_ID.speedrun)).toBe(SWIM_MS / 2);
    expect(swimMs(FISH_BY_ID.lowbattery)).toBe(SWIM_MS * 2);
    expect(swimMs(FISH_BY_ID.lowbattery, true)).toBe(SWIM_MS);
    expect(swimMs(FISH_BY_ID.performative)).toBe(SWIM_MS);
  });

  it('says its lines in turn, and plain fish always say their quip', () => {
    const units = FISH_BY_ID.units;
    const lines = units.behavior!.quips!;
    expect(quipFor(units, 0)).toBe(lines[0]);
    expect(quipFor(units, 1)).toBe(lines[1]);
    expect(quipFor(units, lines.length)).toBe(lines[0]);
    expect(quipFor(FISH_BY_ID.performative, 5)).toBe(FISH_BY_ID.performative.quip);
  });

  it('wears one outfit for two minutes, then changes into the next', () => {
    const thrift = FISH_BY_ID.thrift;
    const start = OUTFIT_MS * 14_800_000;
    const now = outfitFor(thrift, new Date(start));
    expect(outfitFor(thrift, new Date(start + OUTFIT_MS - 1))).toBe(now);
    expect(outfitFor(thrift, new Date(start + OUTFIT_MS))).not.toBe(now);
    expect(wornFish(thrift, new Date(start)).accessory).toBe(now);
    // Plain fish keep their own look.
    expect(wornFish(FISH_BY_ID.senior)).toBe(FISH_BY_ID.senior);
  });

  it('changes into the next outfit on each click, coming back round to the first', () => {
    const thrift = FISH_BY_ID.thrift;
    const outfits = thrift.behavior!.outfits!;
    const day = new Date(OUTFIT_MS * 14_800_000);
    const today = outfitFor(thrift, day);
    const seen = outfits.map((_, tries) => outfitFor(thrift, day, tries));
    expect(new Set(seen).size).toBe(outfits.length);
    expect(seen[0]).toBe(today);
    expect(outfitFor(thrift, day, outfits.length)).toBe(today);
    expect(wornFish(thrift, day, 1).accessory).toBe(seen[1]);
    // Clicking a fish with one look changes nothing.
    expect(outfitFor(FISH_BY_ID.senior, day, 3)).toBe(FISH_BY_ID.senior.accessory);
  });

  it('has a colour for every piece of every outfit, and never two things on its head', () => {
    const heads = ['cap', 'fringe', 'goggles', 'beret', 'beanie', 'headset'];
    for (const f of FISH) {
      for (const outfit of [f.accessory, ...(f.behavior?.outfits ?? [])]) {
        const pieces = outfit === undefined ? [] : typeof outfit === 'string' ? [outfit] : outfit;
        expect(pieces.filter((p) => heads.includes(p)).length, `${f.id} ${pieces}`).toBeLessThanOrEqual(1);
        for (const c of new Set(fishGrid({ ...f, accessory: outfit }).join('').replace(/./g, ''))) expect(f.palette[c], `${f.id} ${pieces} '${c}'`).toBeTruthy();
      }
    }
  });

  it('times a speedrun to the next wall', () => {
    expect(msToWall(0, 10_000)).toBe(4600);
    expect(msToWall(4600, 10_000)).toBe(5000);
    expect(msToWall(9700, 10_000)).toBe(4900);
    expect(msToWall(23_000, 10_000)).toBe(1600);
  });

  it('jumps somewhere inside the water', () => {
    for (const v of [0, 0.5, 0.999]) {
      const s = jumpSpot(() => v);
      expect(s.x).toBeGreaterThanOrEqual(8);
      expect(s.x).toBeLessThanOrEqual(52);
      expect(s.y).toBeGreaterThanOrEqual(14);
      expect(s.y).toBeLessThanOrEqual(32);
    }
  });

  it('runs a battery down from full to one bar', () => {
    expect(batteryBars(0, 1000, 30_000)).toBe(1);
    expect(batteryBars(31_000, 1000, 30_000)).toBe(4);
    expect(batteryBars(31_000, 20_000, 30_000)).toBe(2);
    expect(batteryBars(31_000, 31_000, 30_000)).toBe(1);
  });

  it('takes food its own way', () => {
    expect(feedReaction(FISH_BY_ID.performative, 'flakes')).toEqual({ eats: true });
    expect(feedReaction(FISH_BY_ID.noblegas, 'flakes')).toEqual({ eats: false });
    expect(feedReaction(FISH_BY_ID.grumpy, 'flakes')).toEqual({ eats: true, says: 'these flakes used to be bigger' });
    expect(feedReaction(FISH_BY_ID.koi, 'flakes').eats).toBe(false);
    expect(feedReaction(FISH_BY_ID.koi, 'caviar').eats).toBe(true);
  });

  it('only unlocks food and decor that exist, and no fish is a placeholder any more', () => {
    for (const f of FISH) {
      for (const id of f.unlocks?.food ?? []) expect(FOOD_BY_ID[id], `${f.id} food ${id}`).toBeTruthy();
      for (const id of f.unlocks?.decor ?? []) expect(DECOR_BY_ID[id], `${f.id} decor ${id}`).toBeTruthy();
      if (f.behavior?.feed?.only) expect(f.unlocks?.food, `${f.id} unlocks what it eats`).toContain(f.behavior.feed.only);
      expect(f.placeholder, f.id).toBeFalsy();
    }
  });
});

describe('batch 2 gimmicks', () => {
  it('shows minutes and seconds', () => {
    expect(clock(0)).toBe('0:00');
    expect(clock(41)).toBe('0:41');
    expect(clock(180)).toBe('3:00');
    expect(clock(-5)).toBe('0:00');
  });

  it('never lets the ramen get past 0:41', () => {
    expect(ramenLeft(0, RAMEN_RUN_MS)).toBe(180);
    expect(ramenLeft(RAMEN_RUN_MS, RAMEN_RUN_MS)).toBe(41);
    expect(ramenLeft(RAMEN_RUN_MS + 5000, RAMEN_RUN_MS)).toBe(41);
  });

  it('a lab accident still counts as eating', () => {
    expect(feedReaction(FISH_BY_ID.labgoggles, 'flakes')).toEqual({ eats: true, says: 'that was supposed to turn blue' });
  });

  it('the energy drink fish is boosted by the food it unlocks', () => {
    const f = FISH_BY_ID.energydrink;
    expect(f.unlocks?.food).toContain(f.behavior!.feed!.boost);
  });
});

describe('fish lists', () => {
  it('sort common first and wacky last, keeping roster order within a tier', () => {
    const order = ['common', 'uncommon', 'rare', 'legendary', 'wacky'];
    const sorted = byRarity(FISH);
    expect(sorted).toHaveLength(FISH.length);
    for (let i = 1; i < sorted.length; i++) expect(order.indexOf(sorted[i].rarity)).toBeGreaterThanOrEqual(order.indexOf(sorted[i - 1].rarity));
    const commons = FISH.filter((f) => f.rarity === 'common').map((f) => f.id);
    expect(sorted.filter((f) => f.rarity === 'common').map((f) => f.id)).toEqual(commons);
    // A copy: the roster itself stays as it is.
    expect(sorted).not.toBe(FISH);
  });
});

describe('the Fractal Fish', () => {
  it('is drawn as four rings, outside in', () => {
    const f = FISH_BY_ID.fractal;
    const fills = new Set(fishLayers(f).body.map((r) => (r.props as { fill?: string }).fill));
    for (const k of ['1', '2', '3', '4']) expect(fills.has(f.palette[k]), `ring ${k}`).toBe(true);
    // The zoom-only colour isn't drawn until it zooms.
    expect(fills.has(f.palette['5'])).toBe(false);
  });

  it('zooms by moving each ring colour one ring outward per step, and loops', () => {
    const pal = FISH_BY_ID.fractal.palette;
    const next = zoomPalette(pal, 1);
    expect(next['1']).toBe(pal['2']);
    expect(next['4']).toBe(pal['5']);
    expect(next['5']).toBe(pal['1']);
    expect(next.K).toBe(pal.K);
    expect(zoomPalette(pal, 5)).toEqual(pal);
    // Fish without rings are left alone.
    expect(zoomPalette(FISH_BY_ID.koi.palette, 2)).toEqual(FISH_BY_ID.koi.palette);
  });
});
