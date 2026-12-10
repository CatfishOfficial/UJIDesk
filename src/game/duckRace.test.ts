import { describe, expect, it } from 'vitest';
import { rng } from '../math/challenge';
import { DUCK_COLORS, DUCK_PAYS, DUCK_PAYS_TENTHS, duckPayout, runDuckRace } from './casino';
import { FINISH_X, LANES, RIVER_H, RIVER_W, START_X, drawRace, duckX, finishOrder, isSnagged, laneMid, paintRiver, raceScript } from './duckRace';

describe('duck derby odds', () => {
  it('pays 3x, 1.2x and 0.6x for the top three, 96% back in all', () => {
    expect(DUCK_PAYS).toEqual([3, 1.2, 0.6]);
    // Each place comes up one race in five for any duck.
    expect(DUCK_PAYS_TENTHS.reduce((a, t) => a + t, 0) / 10 / LANES).toBeCloseTo(0.96, 9);
    for (const k of DUCK_PAYS) expect(k).toBeLessThanOrEqual(10);
  });

  it('any duck wins one race in five', () => {
    const r = rng(4);
    const wins = new Array(LANES).fill(0);
    const N = 200_000;
    for (let i = 0; i < N; i++) wins[runDuckRace(r)]++;
    for (const w of wins) expect(Math.abs(w / N - 0.2)).toBeLessThan(0.01);
    // Even an rng at its very top lands in a lane.
    expect(runDuckRace(() => 0.9999999)).toBe(LANES - 1);
    expect(runDuckRace(() => 0)).toBe(0);
  });

  it('your duck comes 1st, 2nd and 3rd one race in five each, and pays back 96%', () => {
    const r = rng(9);
    const N = 40_000;
    const pick = 2;
    const places = new Array(LANES).fill(0);
    let back = 0;
    for (let i = 0; i < N; i++) {
      const s = raceScript(runDuckRace(r), Math.floor(r() * 2 ** 31));
      const place = finishOrder(s).indexOf(pick);
      places[place]++;
      back += duckPayout(100, place);
    }
    for (const p of places) expect(Math.abs(p / N - 0.2), `places ${places}`).toBeLessThan(0.015);
    expect(Math.abs(back / (100 * N) - 0.96)).toBeLessThan(0.03);
  });

  it('pays in whole tokens, rounded down, and nothing for 4th or 5th', () => {
    expect([0, 1, 2, 3, 4].map((place) => duckPayout(50, place))).toEqual([150, 60, 30, 0, 0]);
    expect(duckPayout(5, 1)).toBe(6);
    expect(duckPayout(5, 2)).toBe(3);
    expect(duckPayout(1, 1)).toBe(1);
    expect(duckPayout(1, 2)).toBe(0);
    // No float slips: every bet gets exactly its tenths, rounded down.
    for (let bet = 1; bet <= 5000; bet++) {
      expect(duckPayout(bet, 1)).toBe(Math.floor((bet * 12) / 10));
      expect(duckPayout(bet, 2)).toBe(Math.floor((bet * 6) / 10));
    }
  });
});

describe('the race itself', () => {
  const seeds = Array.from({ length: 300 }, (_, i) => i * 7919 + 1);

  it('the winner always crosses the line first, and everyone finishes', () => {
    for (const seed of seeds) {
      const winner = seed % LANES;
      const s = raceScript(winner, seed);
      expect(s.winner).toBe(winner);
      for (let i = 0; i < LANES; i++) if (i !== winner) expect(s.finish[i]).toBeGreaterThan(s.finish[winner]);
      // Just before the winner's beak crosses, nobody is over the line; at the end, everyone is.
      for (let i = 0; i < LANES; i++) {
        expect(duckX(s, i, s.finish[winner] - 0.01) + 7).toBeLessThan(FINISH_X);
        expect(duckX(s, i, s.end) + 7).toBeGreaterThanOrEqual(FINISH_X);
      }
    }
  });

  it('keeps every duck on the river and never sends one backwards', () => {
    for (const seed of seeds.slice(0, 60)) {
      const s = raceScript(seed % LANES, seed);
      for (let i = 0; i < LANES; i++) {
        let last = -Infinity;
        for (let t = 0; t <= s.end; t += 1 / 60) {
          const x = duckX(s, i, t);
          expect(x).toBeGreaterThanOrEqual(START_X);
          expect(x + 8).toBeLessThanOrEqual(RIVER_W);
          expect(x).toBeGreaterThanOrEqual(last - 1e-9);
          last = x;
        }
      }
    }
  });

  it('a snagged duck sits still on its lily pad', () => {
    let seen = 0;
    for (const seed of seeds) {
      const s = raceScript(seed % LANES, seed);
      s.pads.forEach((pad, i) => {
        if (!pad.snag) return;
        seen++;
        const mid = ((pad.snag[0] + pad.snag[1]) / 2) * s.finish[i];
        expect(isSnagged(s, i, mid)).toBe(true);
        expect(Math.abs(duckX(s, i, mid) - pad.x)).toBeLessThan(2);
        expect(duckX(s, i, mid + 0.05)).toBeCloseTo(duckX(s, i, mid), 6);
      });
    }
    expect(seen).toBeGreaterThan(50);
  });

  it('the lead changes hands in most races', () => {
    let changes = 0;
    for (const seed of seeds) {
      const s = raceScript(seed % LANES, seed);
      const leader = (t: number) => [...Array(LANES).keys()].reduce((a, b) => (duckX(s, b, t) > duckX(s, a, t) ? b : a));
      if (leader(s.finish[s.winner] * 0.4) !== s.winner) changes++;
    }
    expect(changes / seeds.length).toBeGreaterThan(0.5);
  });

  it('the same seed always runs the same race', () => {
    expect(raceScript(2, 1234)).toEqual(raceScript(2, 1234));
  });

  it('draws a frame without trouble, before and during a race', () => {
    const base = paintRiver();
    const d = new Uint8ClampedArray(RIVER_W * RIVER_H * 4);
    const s = raceScript(1, 42);
    for (const t of [null, 0, 1, s.finish[1], s.end + 1]) {
      drawRace(d, base, { now: 1000, t, script: t === null ? null : s, colors: DUCK_COLORS, pick: 3, still: false });
      expect(d.some((v, i) => i % 4 === 3 && v === 255)).toBe(true);
    }
  });

  it('puts a gold 1, a silver 2 and a bronze 3 by the top three ducks', () => {
    const base = paintRiver();
    const d = new Uint8ClampedArray(RIVER_W * RIVER_H * 4);
    const s = raceScript(1, 42);
    const [first, second, third, fourth] = finishOrder(s);
    const at = (x: number, y: number) => [...d.slice((y * RIVER_W + x) * 4, (y * RIVER_W + x) * 4 + 3)];
    const disc = (lane: number) => at(Math.round(duckX(s, lane, s.end)) + 8 + 2 + 1, laneMid(lane) - 2);
    drawRace(d, base, { now: 1000, t: s.end, script: s, colors: DUCK_COLORS, pick: 0, still: true });
    expect(disc(first)).toEqual([0xf6, 0xcf, 0x4a]);
    expect(disc(fourth)).not.toEqual([0xf6, 0xcf, 0x4a]);
    expect(disc(second)).toEqual([0xdf, 0xe4, 0xec]);
    expect(disc(third)).toEqual([0xd9, 0x90, 0x4a]);
    // Not before they're home.
    drawRace(d, base, { now: 1000, t: 0.5, script: s, colors: DUCK_COLORS, pick: 0, still: true });
    expect(disc(second)).not.toEqual([0xdf, 0xe4, 0xec]);
  });
});
