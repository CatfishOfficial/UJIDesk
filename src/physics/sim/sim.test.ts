import { describe, expect, it } from 'vitest';
import { measurePeriod, simulate, stateAt, wideSwingFactor, withDefaults } from './engine';
import { pendulum, projectile, ramp, spring, SCENES } from './scenes';
import { paramsFrom, sceneFor, simQuantities, simSeries } from './link';

/** Within a fraction of the expected value. */
const near = (got: number | null | undefined, want: number, frac = 0.003) => {
  expect(got).not.toBeNull();
  expect(Math.abs((got as number) - want)).toBeLessThanOrEqual(Math.abs(want) * frac + 1e-9);
};
const check = (list: { key: string; measured: number | null; formula: number | null }[], key: string) => list.find((c) => c.key === key)!;

describe('projectile', () => {
  it('lands where the range formula says, with no air', () => {
    // 20 m/s at 30°, g = 9.8: T = 2·10/9.8 = 2.0408 s, R = 17.3205·2.0408 = 35.348 m, H = 100/19.6 = 5.102 m.
    const p = { v0: 20, angle: 30, h: 0, g: 9.8 };
    const run = simulate(projectile, p);
    expect(run.reason).toBe('landed');
    near(run.end, 2.0408);
    const c = projectile.checks(run, withDefaults(projectile, p));
    near(check(c, 'R').measured, 35.348);
    near(check(c, 'H').measured, 5.102);
    near(check(c, 'vf').measured, 20);
    near(check(c, 'R').formula, 35.348, 1e-4);
  });

  it('from a height: lands later and faster', () => {
    // Thrown flat at 10 m/s from 20 m: t = √(40/9.8) = 2.0203 s, x = 20.203 m, v = √(100 + 392) = 22.181 m/s.
    const run = simulate(projectile, { v0: 10, angle: 0, h: 20, g: 9.8 });
    const c = projectile.checks(run, withDefaults(projectile, { v0: 10, angle: 0, h: 20, g: 9.8 }));
    near(check(c, 'T').measured, 2.0203);
    near(check(c, 'R').measured, 20.203);
    near(check(c, 'vf').measured, 22.181);
  });

  it('air drag shortens the range, and says the formula leaves air out', () => {
    const still = simulate(projectile, { v0: 30, angle: 45 });
    const air = simulate(projectile, { v0: 30, angle: 45, drag: 0.02 });
    const p = withDefaults(projectile, { v0: 30, angle: 45, drag: 0.02 });
    expect(check(projectile.checks(air, p), 'R').measured!).toBeLessThan(0.8 * stateAt(still, still.end).q[0]);
    expect(projectile.checks(air, p)[0].note).toMatch(/air/);
  });

  it('keeps energy (no air) to well under 1%', () => {
    const p = withDefaults(projectile, { v0: 25, angle: 60, h: 5 });
    const run = simulate(projectile, p);
    const ke = projectile.channels.find((c) => c.key === 'KE')!;
    const pe = projectile.channels.find((c) => c.key === 'PE')!;
    const e0 = ke.of(run.samples[0], p) + pe.of(run.samples[0], p);
    for (const s of run.samples) near(ke.of(s, p) + pe.of(s, p), e0, 0.005);
  });
});

describe('ramp', () => {
  it('slides with a = g(sin θ − μ cos θ) and reaches the bottom on time', () => {
    // 30°, μ = 0.2, L = 4 m: a = 9.8(0.5 − 0.2·0.86603) = 3.2026 m/s², t = √(8/3.2026) = 1.5805 s, v = 5.0617 m/s.
    const p = { angle: 30, mu: 0.2, L: 4, g: 9.8 };
    const run = simulate(ramp, p);
    expect(run.reason).toBe('bottom');
    const c = ramp.checks(run, withDefaults(ramp, p));
    near(check(c, 'a').measured, 3.2026);
    near(check(c, 't').measured, 1.5805);
    near(check(c, 'v').measured, 5.0617);
    near(check(c, 't').formula, 1.5805, 1e-4);
  });

  it('stays put when friction can hold it', () => {
    // tan 20° = 0.364 < 0.5.
    const run = simulate(ramp, { angle: 20, mu: 0.5 });
    expect(run.reason).toBe('rest');
    expect(run.end).toBeLessThan(0.01);
    expect(ramp.ending!('rest', run, withDefaults(ramp, { angle: 20, mu: 0.5 }))).toMatch(/holds it still/);
  });

  it('pushed down a grippy ramp, friction stops it at u²/2|a|', () => {
    // 20°, μ = 0.6, u = 3 m/s: a = 9.8(0.34202 − 0.6·0.93969) = −2.1737 m/s², d = 9/4.3474 = 2.0702 m.
    const p = { angle: 20, mu: 0.6, u: 3, L: 10 };
    const run = simulate(ramp, p);
    expect(run.reason).toBe('rest');
    const c = ramp.checks(run, withDefaults(ramp, p));
    near(check(c, 'd').measured, 2.0702);
    near(check(c, 'd').formula, 2.0702, 1e-4);
  });

  it('energy goes into motion and friction heat, none lost', () => {
    const p = withDefaults(ramp, { angle: 35, mu: 0.3, L: 6, m: 3 });
    const run = simulate(ramp, p);
    const sum = (s: (typeof run.samples)[0]) => ['KE', 'PE', 'heat'].reduce((t, k) => t + ramp.channels.find((c) => c.key === k)!.of(s, p), 0);
    const e0 = sum(run.samples[0]);
    for (const s of run.samples) near(sum(s), e0, 0.005);
  });
});

describe('spring', () => {
  it('bounces with T = 2π√(m/k) and top speed A√(k/m)', () => {
    // m = 2 kg, k = 50 N/m: T = 2π·0.2 = 1.2566 s; A = 0.4 m: v_max = 0.4·5 = 2 m/s.
    const p = { m: 2, k: 50, A: 0.4 };
    const run = simulate(spring, p);
    const c = spring.checks(run, withDefaults(spring, p));
    near(check(c, 'T').measured, 1.2566);
    near(check(c, 'v_max').measured, 2);
  });

  it('damping drains energy and says so', () => {
    const p = withDefaults(spring, { b: 1 });
    const run = simulate(spring, p);
    const pe = spring.channels.find((c) => c.key === 'PE')!;
    const ke = spring.channels.find((c) => c.key === 'KE')!;
    const end = run.samples[run.samples.length - 1];
    expect(pe.of(end, p) + ke.of(end, p)).toBeLessThan(0.5 * pe.of(run.samples[0], p));
    expect(spring.checks(run, p)[0].note).toMatch(/Damping/);
  });
});

describe('pendulum', () => {
  it('small swings: T = 2π√(L/g)', () => {
    // L = 1 m: T = 2.0071 s; at 5° the true period is only 0.05% longer.
    const run = simulate(pendulum, { L: 1, angle: 5, g: 9.8 });
    near(measurePeriod(run, (s) => s.q[0]), 2.0071, 0.002);
  });

  it('wide swings take longer, exactly as the full answer says', () => {
    // At 60°, T/T₀ = 1/AGM(1, cos 30°) = 1.0732.
    expect(wideSwingFactor(Math.PI / 3)).toBeCloseTo(1.0732, 4);
    const p = withDefaults(pendulum, { L: 2, angle: 60 });
    const run = simulate(pendulum, p);
    const c = pendulum.checks(run, p);
    near(check(c, 'T').measured, 2 * Math.PI * Math.sqrt(2 / 9.8) * 1.0732);
    expect(c[0].note).toMatch(/Wide swings/);
    // v_max = √(2gL(1 − cos 60°)) = √19.6 = 4.4272 m/s.
    near(check(c, 'v_max').measured, 4.4272);
  });
});

describe('links', () => {
  it('picks the scene from the solver and its mode', () => {
    expect(sceneFor('kinematics', 'projectile')).toBe('projectile');
    expect(sceneFor('kinematics', 'suvat')).toBeNull();
    expect(sceneFor('forces', 'incline')).toBe('ramp');
    expect(sceneFor('oscillations', 'pendulum')).toBe('pendulum');
    expect(sceneFor('graph', undefined)).toBeNull();
  });

  it('takes Kinematics and Forces numbers, skipping ones out of range', () => {
    const kin = [
      { key: 'v0', label: '', value: 12, unit: 'm/s' },
      { key: 'angle', label: '', value: 35, unit: '°' },
      { key: 'g', label: '', value: 9.81 },
      { key: 'y0', label: '', value: 5000 },
    ];
    expect(paramsFrom('projectile', kin)).toEqual({ v0: 12, angle: 35, g: 9.81 });
    const forces = [
      { key: 'θ', label: '', value: 25 },
      { key: 'μ', label: '', value: 0.15 },
      { key: 'm', label: '', value: 4 },
    ];
    expect(paramsFrom('ramp', forces)).toEqual({ angle: 25, mu: 0.15, m: 4 });
    // Free fall: straight down.
    expect(paramsFrom('projectile', [{ key: 'h', label: '', value: 20 }], 'fall')).toEqual({ h: 20, angle: -90, v0: 0 });
  });

  it('shares its numbers and what it measured, and every value as data points', () => {
    const run = simulate(projectile, { v0: 20, angle: 30 });
    const qs = simQuantities('projectile', { v0: 20, angle: 30 }, run);
    expect(qs.find((q) => q.key === 'v0')?.value).toBe(20);
    expect(qs.find((q) => q.key === 'R')?.label).toMatch(/measured/);
    const series = simSeries('projectile', { v0: 20, angle: 30 }, run);
    expect(series.map((s) => s.key)).toEqual(projectile.channels.map((c) => c.key));
    const y = series.find((s) => s.key === 'y')!;
    expect(y.points!.length).toBe(30);
    expect(y.points![29][0]).toBeCloseTo(run.end, 9);
    expect(y.range![1]).toBeCloseTo(5.102, 1);
  });

  it('every scene runs on its defaults without blowing up', () => {
    for (const scene of Object.values(SCENES)) {
      const run = simulate(scene);
      expect(run.samples.length).toBeGreaterThan(1);
      expect(run.samples.every((s) => s.q.every(Number.isFinite))).toBe(true);
    }
  });
});
