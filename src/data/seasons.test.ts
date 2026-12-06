import { describe, expect, it } from 'vitest';
import { inSeason } from './seasons';
import { FISH, FISH_BY_ID, bitesWhen } from './fish';
import { fishPool, rollFish, seasonalNow } from '../game/ship';
import { isBedtime } from './fishBehavior';

const d = (m: number, day: number, y = 2026) => new Date(y, m - 1, day, 12);

describe('seasons', () => {
  it('runs Winter Break from December 15 to January 5, across New Year', () => {
    expect(inSeason('winterBreak', d(12, 14))).toBe(false);
    expect(inSeason('winterBreak', d(12, 15))).toBe(true);
    expect(inSeason('winterBreak', d(12, 31))).toBe(true);
    expect(inSeason('winterBreak', d(1, 1, 2027))).toBe(true);
    expect(inSeason('winterBreak', d(1, 5, 2027))).toBe(true);
    expect(inSeason('winterBreak', d(1, 6, 2027))).toBe(false);
    expect(inSeason('winterBreak', d(7, 4))).toBe(false);
  });

  it('runs Finals from December 10 to 20 and May 25 to June 15', () => {
    expect(inSeason('finals', d(12, 9))).toBe(false);
    expect(inSeason('finals', d(12, 10))).toBe(true);
    expect(inSeason('finals', d(12, 20))).toBe(true);
    expect(inSeason('finals', d(12, 21))).toBe(false);
    expect(inSeason('finals', d(5, 24))).toBe(false);
    expect(inSeason('finals', d(5, 25))).toBe(true);
    expect(inSeason('finals', d(6, 15))).toBe(true);
    expect(inSeason('finals', d(6, 16))).toBe(false);
  });

  it('puts seasonal fish in the pool only in their season, day and night', () => {
    const has = (id: string, when: Date) => (['day', 'night'] as const).every((t) => fishPool(t, when).some((f) => f.id === id));
    const none = (id: string, when: Date) => (['day', 'night'] as const).every((t) => !fishPool(t, when).some((f) => f.id === id));
    expect(none('finals', d(12, 6)) && none('winterbreak', d(12, 6))).toBe(true);
    expect(has('finals', d(12, 12)) && none('winterbreak', d(12, 12))).toBe(true);
    expect(has('finals', d(12, 17)) && has('winterbreak', d(12, 17))).toBe(true);
    expect(none('finals', d(12, 28)) && has('winterbreak', d(12, 28))).toBe(true);
    expect(has('finals', d(6, 1)) && none('winterbreak', d(6, 1))).toBe(true);
    expect(seasonalNow(d(12, 17)).map((f) => f.id).sort()).toEqual(['finals', 'winterbreak']);
    expect(seasonalNow(d(8, 1))).toEqual([]);
  });

  it('never rolls a seasonal fish out of season', () => {
    for (let i = 0; i < 200; i++) {
      const r = (i + 0.5) / 200;
      expect(rollFish('day', () => r, false, d(8, 1)).season).toBeUndefined();
    }
  });

  it('says when each fish bites', () => {
    expect(bitesWhen(FISH_BY_ID.winterbreak)).toBe('December 15 to January 5');
    expect(bitesWhen(FISH_BY_ID.performative)).toBe('day');
    expect(FISH.filter((f) => f.season).every((f) => !f.secret && f.time === 'any')).toBe(true);
  });
});

describe("the Insomniac Fish's sign", () => {
  it('goes up from 11 PM to 5 AM', () => {
    const at = (h: number) => new Date(2026, 11, 6, h, 15);
    expect(isBedtime(at(22))).toBe(false);
    expect(isBedtime(at(23))).toBe(true);
    expect(isBedtime(at(2))).toBe(true);
    expect(isBedtime(at(4))).toBe(true);
    expect(isBedtime(at(5))).toBe(false);
    expect(isBedtime(at(13))).toBe(false);
  });
});
