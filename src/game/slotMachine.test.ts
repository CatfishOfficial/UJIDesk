import { describe, expect, it } from 'vitest';
import { BULBS, CELL, REEL_WIND, SM_H, SM_W, WIN_H, leverAt, paintCabinet, reelPlan, reelPos, shortNumber, spawnCoins, stepCoins, stripY, tinyNumber } from './slotMachine';

describe('the slot machine’s reels', () => {
  it('start still and stop exactly on a whole symbol', () => {
    for (const stop of [1.3, 1.8, 2.3, 3.1]) {
      const plan = reelPlan(stop);
      expect(Number.isInteger(plan.n)).toBe(true);
      expect(plan.n).toBeGreaterThanOrEqual(3);
      expect(reelPos(0, plan)).toBe(0);
      expect(reelPos(plan.end, plan)).toBeCloseTo(plan.n, 9);
      expect(reelPos(plan.end + 5, plan)).toBeCloseTo(plan.n, 9);
    }
  });

  it('nudge back, then only move forward until the little bounce', () => {
    const plan = reelPlan(1.8);
    expect(reelPos(REEL_WIND / 2, plan)).toBeLessThan(0);
    let prev = reelPos(REEL_WIND, plan);
    let peak = prev;
    for (let t = REEL_WIND; t <= plan.end; t += 0.005) {
      const now = reelPos(t, plan);
      if (now < prev) break; // the bounce back onto the symbol
      prev = now;
      peak = now;
    }
    // A small overshoot, never a whole symbol.
    expect(peak).toBeGreaterThan(plan.n);
    expect(peak - plan.n).toBeLessThan(0.5);
  });

  it('keep the same speed from cruising into the settle (no jerk)', () => {
    const plan = reelPlan(2.3);
    const at = REEL_WIND + 0.3 + plan.cruise;
    const dt = 1e-4;
    const before = (reelPos(at, plan) - reelPos(at - dt, plan)) / dt;
    const after = (reelPos(at + dt, plan) - reelPos(at, plan)) / dt;
    expect(after).toBeCloseTo(before, 0);
  });

  it('later stops travel further', () => {
    const [a, b, c] = [1.3, 1.8, 2.3].map((s) => reelPlan(s));
    expect(a.n).toBeLessThan(b.n);
    expect(b.n).toBeLessThan(c.n);
    expect(a.end).toBeLessThan(b.end);
  });

  it('show the landing symbol centred in the window', () => {
    // At pos n, cell 1 sits in the middle of the window.
    const n = 12;
    const top = stripY(n, n) + CELL;
    expect(top).toBe((WIN_H - CELL) / 2);
    // At pos 0, cell n+1 (what was showing before) is in the same place.
    expect(stripY(n, 0) + (n + 1) * CELL).toBe((WIN_H - CELL) / 2);
  });
});

describe('the rest of the machine', () => {
  it('springs the lever back to rest', () => {
    expect(leverAt(-1)).toBe(0);
    expect(leverAt(0.17)).toBe(1);
    expect(leverAt(2)).toBeCloseTo(0, 9);
  });

  it('lands every coin in the tray', () => {
    const coins = spawnCoins(16, false, () => 0.5);
    for (let i = 0; i < 400; i++) stepCoins(coins, 1 / 60);
    for (const c of coins) {
      expect(c.done).toBe(true);
      expect(c.y).toBe(c.rest);
      expect(c.x).toBeGreaterThanOrEqual(13);
      expect(c.x).toBeLessThanOrEqual(63);
    }
  });

  it('fits big numbers on the little screen', () => {
    expect(shortNumber(15)).toBe('15');
    expect(shortNumber(99_999)).toBe('99999');
    expect(shortNumber(250_400)).toBe('250K');
    expect(shortNumber(1_000_000)).toBe('1M');
    expect(shortNumber(1_550_000)).toBe('1.5M');
  });

  it("keeps the felt's bet box to five characters, never rounding up", () => {
    const cases: [number, string][] = [
      [0, '0'],
      [1500, '1500'],
      [9999, '9999'],
      [10_000, '10K'],
      [12_300, '12.3K'],
      [99_999, '99.9K'],
      [250_400, '250K'],
      [999_999, '999K'],
      [1_990_800, '1.9M'],
      [9_999_999, '9.9M'],
      [25_000_000, '25M'],
    ];
    for (const [n, want] of cases) {
      expect(tinyNumber(n)).toBe(want);
      expect(tinyNumber(n).length).toBeLessThanOrEqual(5);
    }
  });

  it('paints the whole cabinet inside the canvas', () => {
    const d = paintCabinet([]);
    expect(d.length).toBe(SM_W * SM_H * 4);
    for (const [x, y] of BULBS) {
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThan(SM_W);
      expect(y).toBeGreaterThanOrEqual(0);
      expect(y).toBeLessThan(SM_H);
    }
  });
});
