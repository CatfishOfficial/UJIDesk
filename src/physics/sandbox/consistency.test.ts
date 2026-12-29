/**
 * The sandbox's starters against the solvers they act out: for many inputs,
 * each measured value must read the same as the solver's answer, to every
 * digit the solver shows (Solomon's rule: results always match the solvers).
 * A failure names the inputs.
 */
import { describe, expect, it } from 'vitest';
import * as P from 'planck';
import { FOLLOW_SWING, runStarter, type Params, type StarterId } from './presets';

const grid = (axes: Record<string, number[]>): Params[] =>
  Object.entries(axes).reduce<Params[]>((acc, [k, vs]) => acc.flatMap((p) => vs.map((v) => ({ ...p, [k]: v }))), [{}]);

function expectMatch(id: StarterId, p: Params, opts: { swing?: number } = {}) {
  const r = runStarter(P, id, p, true);
  const where = `${id} ${JSON.stringify(p)}`;
  expect('error' in r.answers ? r.answers.error : null, where).toBeNull();
  expect(r.checks.length, where).toBeGreaterThan(0);
  for (const c of r.checks) {
    expect(c.measuredText, `${where}: ${c.key} wasn't measured`).not.toBeNull();
    if (c.measuredText === c.formulaText) continue;
    // Only the pendulum may differ, and only by what a real swing adds to the small-swing formula (about θ²/16).
    const extra = opts.swing ? ((opts.swing * Math.PI) / 180) ** 2 / 16 + 1e-7 : 0;
    const rel = Math.abs(c.measured! / c.formula! - 1);
    expect(rel, `${where}: ${c.key} measured ${c.measuredText}, solver ${c.formulaText}`).toBeLessThanOrEqual(extra);
  }
}

describe('starters agree with their solvers', () => {
  it('a thrown ball (Kinematics, projectile)', () => {
    for (const p of grid({ v0: [3, 15, 27.5, 60], angle: [5, 30, 45, 63, 85], h: [0, 1.5, 40], g: [9.8, 10] })) expectMatch('projectile', p);
  });

  it('a dropped ball (Kinematics, free fall)', () => {
    for (const p of grid({ h: [0.5, 3, 20, 120], v0: [0, 4, 15], g: [9.8, 9.81, 1.62] })) expectMatch('fall', p);
  });

  it('a block sliding down a ramp (Forces, incline)', () => {
    for (const p of grid({ angle: [10, 30, 45, 60, 80], mu: [0, 0.1, 0.25, 0.5], L: [0.5, 4, 25], m: [0.5, 30], g: [9.8, 10] })) {
      if (Math.tan((p.angle * Math.PI) / 180) <= p.mu * 1.02) continue;
      expectMatch('ramp', p);
    }
  });

  it('a block that friction holds still', () => {
    for (const p of grid({ angle: [5, 15, 25], mu: [0.6, 0.9, 1.2], m: [0.5, 10] })) {
      const r = runStarter(P, 'ramp', p, true);
      expect('values' in r.answers && r.answers.verdict, JSON.stringify(p)).toMatch(/stays put/);
      expect(Math.abs(r.measured.moved ?? 1), JSON.stringify(p)).toBeLessThan(1e-3);
    }
  });

  it('a cart on a spring (Oscillations, spring)', () => {
    for (const p of grid({ m: [0.1, 1, 5], k: [5, 20, 150, 500], A: [0.05, 0.3, 1] })) {
      if (2 * Math.PI * Math.sqrt(p.m / p.k) > 4) continue;
      expectMatch('spring', p);
    }
  });

  it('a pendulum (Oscillations, pendulum), swinging only a little while it follows', () => {
    for (const p of grid({ L: [0.25, 1, 2.5, 9.8], g: [9.8, 9.81, 10, 1.62, 3.71] })) expectMatch('pendulum', p, { swing: FOLLOW_SWING });
  });

  it('two masses over a pulley (Forces, Atwood)', () => {
    for (const p of grid({ m1: [0.5, 1, 3, 12], m2: [0.5, 1, 5, 12], g: [9.8, 10] })) expectMatch('atwood', p);
  });

  it('two carts colliding (Momentum, collision)', () => {
    for (const p of grid({ m1: [0.5, 1, 3], m2: [0.5, 1, 3], v1: [1, 2.5, 6], v2: [-2, 0, 0.5], bounce: [0, 1] })) expectMatch('collision', p);
  });
});
