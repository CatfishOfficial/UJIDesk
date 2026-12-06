import { describe, expect, it } from 'vitest';
import { CASTS_PER_TRIP, OFF_HOURS_TICKET_PRICE, RARITY, RARITY_ORDER, TICKET_PRICE, fishPool, rollDecorDrop, rollFish, ticketPrice, timeOfDay } from './ship';
import { FISH } from '../data/fish';
import { DECOR } from '../data/decor';
import { rng } from '../math/challenge';

const at = (h: number) => new Date(2026, 9, 14, h, 30);
/** Days with no seasonal fish, Finals only, both, Winter Break only, and June finals. */
const SEASON_DAYS = [new Date(2026, 11, 6), new Date(2026, 11, 12), new Date(2026, 11, 17), new Date(2026, 11, 28), new Date(2027, 5, 1)];

describe('da Ship rules', () => {
  it('follows the real clock for day and night', () => {
    expect(timeOfDay(at(5))).toBe('night');
    expect(timeOfDay(at(6))).toBe('day');
    expect(timeOfDay(at(18))).toBe('day');
    expect(timeOfDay(at(19))).toBe('night');
    expect(timeOfDay(at(0))).toBe('night');
  });

  it('charges normal fare for now and more for the other time of day', () => {
    expect(ticketPrice('day', at(10))).toBe(TICKET_PRICE);
    expect(ticketPrice('night', at(10))).toBe(OFF_HOURS_TICKET_PRICE);
    expect(ticketPrice('night', at(22))).toBe(TICKET_PRICE);
    expect(OFF_HOURS_TICKET_PRICE).toBeGreaterThan(TICKET_PRICE);
    expect(CASTS_PER_TRIP).toBeGreaterThan(0);
  });

  it('only catches fish that bite at that time of day, mostly common ones', () => {
    for (const time of ['day', 'night'] as const) {
      const r = rng(time === 'day' ? 1 : 2);
      const counts: Record<string, number> = {};
      for (let i = 0; i < 3000; i++) {
        const f = rollFish(time, r);
        expect(f.time === time || f.time === 'any').toBe(true);
        counts[f.rarity] = (counts[f.rarity] ?? 0) + 1;
      }
      expect(counts.common).toBeGreaterThan(counts.uncommon);
      expect(counts.uncommon).toBeGreaterThan(counts.rare);
      expect(counts.rare).toBeGreaterThan(counts.legendary ?? 0);
      expect(counts.legendary ?? 0).toBeGreaterThan(0);
      expect(fishPool(time).length).toBeGreaterThan(3);
    }
  });

  it('gives rarer fish shorter, but still generous, bite windows', () => {
    expect(RARITY.common.biteWindowMs).toBeGreaterThan(RARITY.legendary.biteWindowMs);
    expect(RARITY.legendary.biteWindowMs).toBeGreaterThanOrEqual(800);
  });

  it('drops only decor you do not have, from the right time of day', () => {
    const r = rng(9);
    const legendary = FISH.find((f) => f.rarity === 'legendary' && f.time === 'day')!;
    for (let i = 0; i < 500; i++) {
      const d = rollDecorDrop(legendary, 'day', ['castle'], r);
      if (!d) continue;
      expect(d.from).toBe('drop');
      expect(d.id).not.toBe('castle');
      expect(d.time === 'day' || d.time === 'any').toBe(true);
    }
    const all = DECOR.filter((d) => d.from === 'drop').map((d) => d.id);
    expect(rollDecorDrop(legendary, 'day', all, () => 0)).toBeNull();
  });

  it('has a sprite-ready palette and unique id for every fish', () => {
    expect(new Set(FISH.map((f) => f.id)).size).toBe(FISH.length);
    for (const f of FISH) expect(f.palette.o && f.palette.b && f.palette.f).toBeTruthy();
  });
});

describe('the fish roster', () => {
  it('has unique ids and names, and every real fish has its joke', () => {
    expect(new Set(FISH.map((f) => f.id)).size).toBe(FISH.length);
    expect(new Set(FISH.map((f) => f.name)).size).toBe(FISH.length);
    for (const f of FISH.filter((x) => !x.placeholder)) {
      expect(f.description, f.id).not.toMatch(/placeholder/i);
      expect(f.quip, f.id).not.toBe('...');
    }
  });

  it('keeps rarer tiers rarer, fish by fish, in each time of day, in and out of season', () => {
    // Tiers share their weight between their fish, so a crowded tier can sink below the next one.
    for (const day of SEASON_DAYS) {
      for (const time of ['day', 'night'] as const) {
        const pool = fishPool(time, day);
        const each = RARITY_ORDER.map((r) => RARITY[r].weight / Math.max(1, pool.filter((f) => f.rarity === r).length));
        for (let k = 1; k < each.length; k++) expect(each[k], `${day.toDateString()} ${time} ${RARITY_ORDER[k]}`).toBeLessThan(each[k - 1]);
      }
    }
  });

  it('gives lucky trips better odds at the rare end, and still keeps rarer tiers rarer', () => {
    const sum = (k: 'weight' | 'luckyWeight') => RARITY_ORDER.reduce((n, r) => n + RARITY[r][k], 0);
    expect(sum('luckyWeight')).toBe(sum('weight'));
    expect(RARITY.rare.luckyWeight).toBeGreaterThan(RARITY.rare.weight);
    expect(RARITY.legendary.luckyWeight).toBeGreaterThan(RARITY.legendary.weight);
    expect(RARITY.common.luckyWeight).toBeLessThan(RARITY.common.weight);
    for (const day of SEASON_DAYS) {
      for (const time of ['day', 'night'] as const) {
        const pool = fishPool(time, day);
        const each = RARITY_ORDER.map((r) => RARITY[r].luckyWeight / Math.max(1, pool.filter((f) => f.rarity === r).length));
        for (let k = 1; k < each.length; k++) expect(each[k], `lucky ${day.toDateString()} ${time} ${RARITY_ORDER[k]}`).toBeLessThan(each[k - 1]);
      }
    }
    // The same roll lands on a rarer tier on a lucky trip.
    expect(rollFish('day', () => 0.55).rarity).toBe('common');
    expect(rollFish('day', () => 0.55, true).rarity).toBe('uncommon');
  });
});
