import { describe, expect, it } from 'vitest';
import { rng } from '../math/challenge';
import { DUCK_COLORS, DUCK_ODDS, duckLineup, duckPayout, lineupFromFinish, runDuckRace } from './casino';
import { FINISH_X, LANES, RIVER_H, RIVER_W, START_X, drawRace, duckX, finishOrder, isSnagged, paintRiver, raceScript } from './duckRace';

describe('the odds follow the last race', () => {
  it('the winner is the next favourite, and the last duck home the long shot', () => {
    const s = raceScript(3, 77);
    const order = finishOrder(s);
    expect(order[0]).toBe(3);
    expect([...order].sort()).toEqual([0, 1, 2, 3, 4]);
    for (let k = 1; k < order.length; k++) expect(s.finish[order[k]]).toBeGreaterThan(s.finish[order[k - 1]]);
    const next = lineupFromFinish(order);
    expect(next.map((d) => d.color)).toEqual([...DUCK_COLORS]);
    order.forEach((lane, place) => expect(next[lane].pays).toBe(DUCK_ODDS[place].pays));
    expect(next[3]).toMatchObject({ color: 'green', pays: 1.2, chance: 0.8 });
  });
});

describe('duck race odds', () => {
  it('the five places add up to one race, and each pays back 96%', () => {
    expect(DUCK_ODDS.reduce((a, o) => a + o.chance, 0)).toBeCloseTo(1, 9);
    for (const o of DUCK_ODDS) expect(o.chance * o.pays).toBeCloseTo(0.96, 9);
  });

  it('shuffles the odds across the ducks, using every place once', () => {
    const r = rng(4);
    const favourite = Object.fromEntries(DUCK_COLORS.map((c) => [c, 0]));
    const N = 20_000;
    for (let i = 0; i < N; i++) {
      const line = duckLineup(r);
      expect(line.map((d) => d.color)).toEqual([...DUCK_COLORS]);
      expect([...line.map((d) => d.pays)].sort((a, b) => a - b)).toEqual(DUCK_ODDS.map((o) => o.pays));
      favourite[line.find((d) => d.pays === 1.2)!.color]++;
    }
    // Any colour can be the favourite, about equally often.
    for (const c of DUCK_COLORS) expect(Math.abs(favourite[c] / N - 0.2)).toBeLessThan(0.02);
  });

  it('pays back about 96% whichever duck you back', () => {
    const r = rng(9);
    const N = 200_000;
    for (let place = 0; place < DUCK_ODDS.length; place++) {
      let back = 0;
      for (let i = 0; i < N; i++) {
        const line = duckLineup(r);
        const mine = line.findIndex((d) => d.pays === DUCK_ODDS[place].pays);
        if (runDuckRace(line, r) === mine) back += line[mine].pays;
      }
      expect(Math.abs(back / N - 0.96), `place ${place}`).toBeLessThan(place < 3 ? 0.03 : 0.06);
    }
  });

  it('pays in whole tokens, rounded down', () => {
    expect(duckPayout(50, 1.2)).toBe(60);
    expect(duckPayout(5, 1.2)).toBe(6);
    expect(duckPayout(1, 1.2)).toBe(1);
    expect(duckPayout(10, 48)).toBe(480);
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
});
