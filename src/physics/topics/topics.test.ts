import { describe, expect, it } from 'vitest';
import { solveTopic, topicEmpty, buildTopicLesson, topicQuantities, type TopicDef, type TopicOk } from '../topic';
import { ENERGY } from './energy';
import { MOMENTUM } from './momentum';
import { CIRCULAR } from './circular';
import { ROTATION } from './rotation';
import { OSCILLATIONS } from './oscillations';
import { FLUIDS } from './fluids';
import { FORCES } from './forces';

/** Every answer here is worked out by hand first, then checked against the engine. */
const runner = (t: TopicDef) => {
  const run = (inputs: Record<string, string>) => solveTopic(t, { ...topicEmpty(t), ...inputs });
  const ok = (inputs: Record<string, string>) => {
    const r = run(inputs);
    if (!r.ok) throw new Error(r.error);
    return r as TopicOk;
  };
  return { run, ok };
};

describe('Energy', () => {
  const { ok } = runner(ENERGY);
  it('kinetic and potential energy', () => {
    expect(ok({ mode: 'ke', find: 'KE', m: '2', v: '3' }).si.KE).toBeCloseTo(9, 9);
    expect(ok({ mode: 'ke', find: 'v', m: '2', KE: '100' }).si.v).toBeCloseTo(10, 9);
    expect(ok({ mode: 'pe', find: 'PE', m: '5', h: '10' }).si.PE).toBeCloseTo(490, 9);
  });
  it('work at an angle', () => {
    // 10 N over 5 m at 60°: 25 J.
    expect(ok({ mode: 'work', find: 'W', F: '10', d: '5', angle: '60' }).si.W).toBeCloseTo(25, 9);
    // The angle blank means straight along: 50 J.
    expect(ok({ mode: 'work', find: 'W', F: '10', d: '5' }).si.W).toBeCloseTo(50, 9);
  });
  it('a drop turns height into speed', () => {
    // From 20 m at rest: v = √(2·9.8·20) = 19.799.
    const r = ok({ mode: 'drop', find: 'v', h: '20' });
    expect(r.si.v).toBeCloseTo(Math.sqrt(392), 6);
    // With a mass, the energies come too: PE = 2·9.8·20 = 392 = KE.
    const m = ok({ mode: 'drop', find: 'v', h: '20', m: '2' });
    expect(m.si.PE).toBeCloseTo(392, 6);
    expect(m.si.KE).toBeCloseTo(392, 6);
  });
  it('spring energy and power', () => {
    expect(ok({ mode: 'spring', find: 'PE', k: '200', x: '0.1' }).si.PE).toBeCloseTo(1, 9);
    expect(ok({ mode: 'power', find: 'P', W: '600', t: '30' }).si.P).toBeCloseTo(20, 9);
  });
});

describe('Momentum', () => {
  const { ok, run } = runner(MOMENTUM);
  it('momentum and impulse', () => {
    expect(ok({ mode: 'p', find: 'p', m: '3', v: '4' }).si.p).toBeCloseTo(12, 9);
    // 0.5 kg from +10 to −8 m/s in 0.02 s: F = 0.5·(−18)/0.02 = −450 N, J = −9.
    const r = ok({ mode: 'impulse', find: 'F', t: '0.02', m: '0.5', v0: '10', v: '-8' });
    expect(r.si.F).toBeCloseTo(-450, 6);
    expect(r.si.J).toBeCloseTo(-9, 6);
  });
  it('a sticky collision', () => {
    // 2 kg at 3 m/s into 1 kg at rest: v_f = 6/3 = 2; KE 9 → 6, a third lost.
    const r = ok({ mode: 'collision', kind: 'sticky', m1: '2', v1: '3', m2: '1' });
    expect(r.si.v_f).toBeCloseTo(2, 9);
    expect(r.si.KE_i).toBeCloseTo(9, 9);
    expect(r.si.KE_f).toBeCloseTo(6, 9);
    expect(r.verdict).toMatch(/33%/);
  });
  it('a bouncy collision', () => {
    // Equal masses swap velocities: 1 kg at 4 into 1 kg at rest → 0 and 4.
    const r = ok({ mode: 'collision', kind: 'elastic', m1: '1', v1: '4', m2: '1' });
    expect(r.si.v_1f).toBeCloseTo(0, 9);
    expect(r.si.v_2f).toBeCloseTo(4, 9);
    expect(r.si.KE_f).toBeCloseTo(r.si.KE_i, 9);
    expect(r.main.map((a) => a.name)).toEqual(['v_1f', 'v_2f']);
  });
  it('refuses carts that never meet', () => {
    expect(run({ mode: 'collision', m1: '1', v1: '1', m2: '1', v2: '3' }).ok).toBe(false);
  });
  it('explosion and centre of mass', () => {
    // 2 kg at +6 from rest, other piece 3 kg: v₂ = −4.
    expect(ok({ mode: 'explosion', m1: '2', v1: '6', m2: '3' }).si.v_2).toBeCloseTo(-4, 9);
    // 1 kg at 0 and 3 kg at 4 m: x_cm = 12/4 = 3.
    expect(ok({ mode: 'com', m1: '1', x1: '0', m2: '3', x2: '4' }).si.x_cm).toBeCloseTo(3, 9);
  });
});

describe('Circular motion', () => {
  const { ok } = runner(CIRCULAR);
  it('centripetal force, acceleration and lap time', () => {
    // 2 kg at 4 m/s on a 2 m circle: F = 16, a = 8, T = π.
    const r = ok({ mode: 'centripetal', find: 'F', m: '2', v: '4', r: '2' });
    expect(r.si.F_c).toBeCloseTo(16, 9);
    expect(r.si.a_c).toBeCloseTo(8, 9);
    expect(r.si.T).toBeCloseTo(Math.PI, 9);
    // Back the other way: the speed from the force.
    expect(ok({ mode: 'centripetal', find: 'v', F: '16', m: '2', r: '2' }).si.v).toBeCloseTo(4, 9);
  });
  it('a banked curve', () => {
    // r = 50 m, 20 m/s: tan θ = 400/490 → θ = 39.2°.
    const r = ok({ mode: 'banked', find: 'angle', v: '20', r: '50' });
    expect((r.si.θ * 180) / Math.PI).toBeCloseTo((Math.atan(400 / 490) * 180) / Math.PI, 6);
  });
  it('a loop', () => {
    // r = 10 m: v_top = √98, h = 25 m, v_bot = √490.
    const r = ok({ mode: 'loop', r: '10' });
    expect(r.si.v_top).toBeCloseTo(Math.sqrt(98), 6);
    expect(r.si.h).toBeCloseTo(25, 9);
    expect(r.si.v_bot).toBeCloseTo(Math.sqrt(490), 6);
  });
  it('gravity and an orbit', () => {
    // Earth and a 70 kg person at 6.371e6 m: about 687 N.
    const g = ok({ mode: 'gravity', find: 'F', m1: '5.97e24', m2: '70', r: '6.371e6' });
    expect(g.si.F).toBeCloseTo((6.674e-11 * 5.97e24 * 70) / 6.371e6 ** 2, 6);
    // 400 km up (r = 6771 km): v = √(GM/r) ≈ 7.67 km/s, T ≈ 1.54 h.
    const o = ok({ mode: 'orbit', M: '5.97e24', rOrbit: '6771' });
    const v = Math.sqrt((6.674e-11 * 5.97e24) / 6.771e6);
    expect(o.si.v).toBeCloseTo(v, 3);
    expect(o.si.T / 3600).toBeCloseTo((2 * Math.PI * 6.771e6) / v / 3600, 6);
    expect(o.main[0].text).toMatch(/km\/s/);
  });
});

describe('Rotation', () => {
  const { ok, run } = runner(ROTATION);
  it('torque', () => {
    expect(ok({ mode: 'torque', find: 'tau', F: '20', r: '0.5' }).si.τ).toBeCloseTo(10, 9);
    expect(ok({ mode: 'torque', find: 'tau', F: '20', r: '0.5', angle: '30' }).si.τ).toBeCloseTo(5, 9);
  });
  it('a seesaw', () => {
    // 30 kg at 2 m balances 40 kg at 1.5 m.
    expect(ok({ mode: 'seesaw', find: 'd2', m1: '30', d1: '2', m2: '40' }).si.d_2).toBeCloseTo(1.5, 9);
  });
  it('moments of inertia', () => {
    expect(ok({ mode: 'inertia', shape: 'disk', m: '2', r: '0.5' }).si.I).toBeCloseTo(0.25, 9);
    expect(ok({ mode: 'inertia', shape: 'rodE', m: '3', r: '2' }).si.I).toBeCloseTo(4, 9);
    expect(ok({ mode: 'inertia', shape: 'sphere', m: '5', r: '1' }).si.I).toBeCloseTo(2, 9);
  });
  it('spinning picks the right equation', () => {
    // From rest, α = 2 rad/s² for 3 s: ω = 6, θ = 9.
    expect(ok({ mode: 'spin', find: 'w', w0: '0', alpha: '2', t: '3' }).si.ω).toBeCloseTo(6, 9);
    expect(ok({ mode: 'spin', find: 'turn', w0: '0', alpha: '2', t: '3' }).si.θ).toBeCloseTo(9, 9);
    // ω² = ω₀² + 2αθ: 0 → 10 rad/s with α = 5 turns 10 rad.
    expect(ok({ mode: 'spin', find: 'turn', w0: '0', w: '10', alpha: '5' }).si.θ).toBeCloseTo(10, 9);
    // 60 rpm is 2π rad/s.
    expect(ok({ mode: 'spin', find: 'w', w0: '60', w0U: 'rpm', alpha: '0', t: '1' }).si.ω).toBeCloseTo(2 * Math.PI, 6);
    expect(run({ mode: 'spin', find: 'w', w0: '1' }).ok).toBe(false);
  });
  it('rolling down a ramp', () => {
    // h = 1 m: sliding √19.6, ball √(19.6/1.4) = √14, hoop √9.8.
    expect(ok({ mode: 'rolling', shape: 'sphere', h: '1' }).si.v).toBeCloseTo(Math.sqrt(14), 6);
    expect(ok({ mode: 'rolling', shape: 'hoop', h: '1' }).si.v).toBeCloseTo(Math.sqrt(9.8), 6);
    expect(ok({ mode: 'rolling', shape: 'slide', h: '1' }).si.v).toBeCloseTo(Math.sqrt(19.6), 6);
  });
});

describe('Oscillations', () => {
  const { ok } = runner(OSCILLATIONS);
  it('a mass on a spring', () => {
    // 0.5 kg on 50 N/m: ω = 10, T = 2π/10, f = 1.59.
    const r = ok({ mode: 'spring', find: 'T', m: '0.5', k: '50' });
    expect(r.si.T).toBeCloseTo((2 * Math.PI) / 10, 9);
    expect(r.si.ω).toBeCloseTo(10, 9);
    expect(r.si.v_max).toBeUndefined();
    // With A = 0.1 m: v_max = 1, a_max = 10, E = 0.25 J.
    const a = ok({ mode: 'spring', find: 'T', m: '0.5', k: '50', A: '0.1' });
    expect(a.si.v_max).toBeCloseTo(1, 9);
    expect(a.si.a_max).toBeCloseTo(10, 9);
    expect(a.si.E).toBeCloseTo(0.25, 9);
    // Back the other way: the spring constant for T = 1 s and 1 kg is 4π².
    expect(ok({ mode: 'spring', find: 'k', T: '1', m: '1' }).si.k).toBeCloseTo(4 * Math.PI ** 2, 6);
  });
  it('a pendulum', () => {
    // 1 m: T = 2π√(1/9.8) = 2.007 s.
    expect(ok({ mode: 'pendulum', find: 'T', L: '1' }).si.T).toBeCloseTo(2 * Math.PI * Math.sqrt(1 / 9.8), 9);
    // A 2 s pendulum is 9.8/π² long.
    expect(ok({ mode: 'pendulum', find: 'L', T: '2' }).si.L).toBeCloseTo(9.8 / Math.PI ** 2, 9);
  });
});

describe('Fluids', () => {
  const { ok } = runner(FLUIDS);
  it('density', () => {
    const r = ok({ mode: 'density', find: 'rho', m: '2', V: '0.004' });
    expect(r.si.ρ).toBeCloseTo(500, 9);
    expect(r.verdict).toMatch(/floats/);
    // 1 L is 0.001 m³.
    expect(ok({ mode: 'density', find: 'm', rho: '1000', V: '2', VU: 'L' }).si.m).toBeCloseTo(2, 9);
  });
  it('pressure at a depth', () => {
    // 10 m of water: gauge 98 000 Pa; absolute adds 101 325.
    expect(ok({ mode: 'pressure', find: 'P', h: '10' }).si.P).toBeCloseTo(98000, 6);
    expect(ok({ mode: 'pressure', find: 'P', h: '10', kind: 'abs' }).si.P).toBeCloseTo(199325, 6);
    expect(ok({ mode: 'pressure', find: 'h', P: '49000' }).si.h).toBeCloseTo(5, 9);
  });
  it('buoyancy', () => {
    // Ice: 0.92 kg in 0.001 m³ floats with 92% under.
    expect(ok({ mode: 'buoyancy', V: '0.001', m: '0.92' }).verdict).toMatch(/floats, with 92%/);
    // A 2 kg rock of 0.001 m³: W = 19.6, F_b = 9.8, seems to weigh 9.8 N.
    const rock = ok({ mode: 'buoyancy', V: '0.001', m: '2' });
    expect(rock.si.W).toBeCloseTo(19.6, 9);
    expect(rock.si.F_b).toBeCloseTo(9.8, 9);
    expect(rock.verdict).toMatch(/sinks.*9\.8 N/);
  });
  it('flow and Bernoulli', () => {
    // Half the diameter: four times the speed.
    expect(ok({ mode: 'continuity', find: 'v2', v1: '2', d1: '0.1', d2: '0.05' }).si.v_2).toBeCloseTo(8, 9);
    // Level pipe, 200 kPa at 2 m/s, then 8 m/s: P₂ = 200000 + ½·1000·(4 − 64) = 170 000 Pa.
    const b = ok({ mode: 'bernoulli', find: 'P2', P1: '200', P1U: 'kPa', v1: '2', v2: '8', P2U: 'kPa' });
    expect(b.si.P_2).toBeCloseTo(170000, 6);
    expect(b.main[0].text).toMatch(/170 kPa/);
  });
});

describe('Boxes shared between modes', () => {
  // A box's unit is stored by its key, so two modes sharing a key share its unit: they must start the same.
  it.each([FORCES, ENERGY, MOMENTUM, CIRCULAR, ROTATION, OSCILLATIONS, FLUIDS])('$id', (t) => {
    const first = new Map<string, string>();
    for (const m of t.modes)
      for (const f of m.fields) {
        const seen = first.get(f.key);
        if (seen === undefined) first.set(f.key, f.units[0]);
        else expect(`${m.id}.${f.key}: ${f.units[0]}`).toBe(`${m.id}.${f.key}: ${seen}`);
      }
  });
});

describe('Lessons and sharing work for every topic', () => {
  const samples: [TopicDef, Record<string, string>][] = [
    [ENERGY, { mode: 'drop', find: 'v', h: '20', m: '2' }],
    [MOMENTUM, { mode: 'collision', m1: '2', v1: '3', m2: '1' }],
    [CIRCULAR, { mode: 'orbit', M: '5.97e24', rOrbit: '6771' }],
    [ROTATION, { mode: 'rolling', h: '1' }],
    [OSCILLATIONS, { mode: 'spring', m: '0.5', k: '50', A: '0.1' }],
    [FLUIDS, { mode: 'buoyancy', V: '0.001', m: '2' }],
  ];
  it.each(samples)('%#', (t, inputs) => {
    const r = runner(t).ok(inputs);
    const lesson = buildTopicLesson(r);
    expect(lesson.length).toBe(r.answers.length);
    for (const d of lesson) expect(d.check?.(d.answer ?? '')).toMatchObject({ ok: true });
    const q = topicQuantities(r);
    expect(q.length).toBeGreaterThan(0);
    expect(q.every((x) => Number.isFinite(x.value))).toBe(true);
  });
});
