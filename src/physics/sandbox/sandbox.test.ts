import { describe, expect, it } from 'vitest';
import * as P from 'planck';
import { EMPTY_SETUP, makeEl, normalizeSetup, removeEl, restHeight, toLocal, toWorld, type BodyEl, type El, type Setup } from './model';
import { DT_EXACT, SandboxWorld, contactRule, pulleyTangent, pushOn } from './world';
import { Recorder, crossing, gateHits, read } from './probes';
import { STARTERS, likeSolver, paramsFrom, runStarter, setupFromData, starterFor } from './presets';

const setupOf = (els: El[], world: Partial<Setup['world']> = {}): Setup => normalizeSetup({ v: 1, world: { ...EMPTY_SETUP.world, ...world }, els });
const body = (kind: 'ball' | 'block' | 'cart', id: string, extra: Partial<BodyEl>): BodyEl => ({ ...(makeEl(kind, { x: 0, y: 0 }, []) as BodyEl), id, ...extra });

/** The exact period of a pendulum let go from θ₀: the small-swing period over the arithmetic–geometric mean of 1 and cos(θ₀/2). */
function wideSwing(L: number, g: number, deg: number) {
  let a = 1;
  let b = Math.cos((deg * Math.PI) / 360);
  for (let i = 0; i < 30; i++) [a, b] = [(a + b) / 2, Math.sqrt(a * b)];
  return (2 * Math.PI * Math.sqrt(L / g)) / a;
}

describe('the setup', () => {
  it('repairs what it reads: bad numbers held in range, unknown kinds and dangling links dropped', () => {
    const s = normalizeSetup({
      world: { g: -3, air: 'lots' },
      els: [
        { id: 'ball1', kind: 'ball', x: 1, y: 2, r: -5, m: 'heavy', e: 3 },
        { id: 'ghost1', kind: 'ghost' },
        { id: 'spring1', kind: 'spring', a: { body: 'nobody', at: { x: 0, y: 0 } }, b: { world: { x: 0, y: 0 } } },
        { id: 'probe1', kind: 'probe', body: 'ball1' },
        { id: 'ball1', kind: 'ball' },
      ],
    });
    expect(s.world.g).toBe(0);
    expect(s.world.air).toBe(0);
    expect(s.els.map((e) => e.id)).toEqual(['ball1', 'probe1']);
    const b = s.els[0] as BodyEl;
    expect(b.r).toBe(0.02);
    expect(b.m).toBe(1);
    expect(b.e).toBe(1);
    expect(normalizeSetup('nonsense')).toEqual(EMPTY_SETUP);
  });

  it('takes away what was attached to a body along with it', () => {
    const s = setupOf([body('ball', 'ball1', {}), { id: 'probe1', kind: 'probe', body: 'ball1', ref: 'center' }, { id: 'rope1', kind: 'rope', a: { world: { x: 0, y: 2 } }, b: { body: 'ball1', at: { x: 0, y: 0 } }, length: 1 }, makeEl('gate', { x: 1, y: 1 }, [])]);
    expect(removeEl(s, 'ball1').els.map((e) => e.id)).toEqual(['gate1']);
  });

  it('turns points into and out of a body’s own frame', () => {
    const b = { x: 2, y: 1, angle: 90 };
    const p = toWorld(b, { x: 1, y: 0 });
    expect(p.x).toBeCloseTo(2);
    expect(p.y).toBeCloseTo(2);
    const q = toLocal(b, p);
    expect(q.x).toBeCloseTo(1);
    expect(q.y).toBeCloseTo(0);
  });
});

describe('the rules', () => {
  it('uses a surface’s friction against a body, the average between bodies, and none for carts', () => {
    const ball = { role: 'body' as const, id: 'b', mu: 0.4, e: 0.6, cart: false };
    const block = { role: 'body' as const, id: 'k', mu: 0.2, e: 0.2, cart: false };
    const cart = { role: 'body' as const, id: 'c', mu: 0.5, e: 1, cart: true };
    const ramp = { role: 'surface' as const, id: 'r', mu: 0.7 };
    expect(contactRule(ball, ramp)).toEqual({ mu: 0.7, e: 0.6 });
    expect(contactRule(ramp, block)).toEqual({ mu: 0.7, e: 0.2 });
    expect(contactRule(ball, block).mu).toBeCloseTo(0.3);
    expect(contactRule(ball, block).e).toBeCloseTo(0.4);
    expect(contactRule(cart, ramp).mu).toBe(0);
  });

  it('runs a pulley’s rope over the top of its wheel', () => {
    const c = { x: 0, y: 4 };
    const l = pulleyTangent(c, 0.25, { x: -0.25, y: 2 }, true);
    const r = pulleyTangent(c, 0.25, { x: 0.25, y: 2 }, false);
    expect(l.x).toBeCloseTo(-0.25, 1);
    expect(r.x).toBeCloseTo(0.25, 1);
    expect(l.y).toBeCloseTo(4, 1);
  });

  it('times a push: from its start, for its duration (0 is for ever)', () => {
    expect(pushOn({ start: 1, duration: 0.5 }, 0.9, 0.01)).toBe(false);
    expect(pushOn({ start: 1, duration: 0.5 }, 1.2, 0.01)).toBe(true);
    expect(pushOn({ start: 1, duration: 0.5 }, 1.6, 0.01)).toBe(false);
    expect(pushOn({ start: 0, duration: 0 }, 99, 0.01)).toBe(true);
  });
});

describe('the world', () => {
  it('pushes a cart with a steady force: a = F/m, exactly', () => {
    const cart = body('cart', 'cart1', { m: 2, w: 0.5, h: 0.25 });
    cart.y = restHeight(cart);
    const w = new SandboxWorld(P, setupOf([cart, { id: 'push1', kind: 'push', body: 'cart1', F: 5, angle: 0, start: 0, duration: 0 }]), { dt: DT_EXACT });
    w.runTo(1);
    const f = w.frame().bodies.cart1;
    expect(f.vx).toBeCloseTo(2.5, 9);
    expect(f.x).toBeCloseTo(1.25, 9);
  });

  it('keeps momentum and energy in a bouncy crash', () => {
    const r = runStarter(P, 'collision', { m1: 1, v1: 3, m2: 2, v2: 0, bounce: 1 });
    const v1 = r.measured.v_1f!;
    const v2 = r.measured.v_2f!;
    expect(1 * v1 + 2 * v2).toBeCloseTo(3, 9);
    expect(0.5 * v1 * v1 + v2 * v2).toBeCloseTo(4.5, 9);
  });

  it('swings a pendulum let go wide at its true period, not the small-swing one', () => {
    // Planck's rod keeps its length by small corrections, which cost a little more accuracy the wider it swings.
    for (const [deg, within] of [[10, 5e-5], [30, 5e-5], [60, 5e-4]]) {
      const r = runStarter(P, 'pendulum', { L: 1, g: 9.8, angle: deg });
      expect(Math.abs(r.measured.T! / wideSwing(1, 9.8, deg) - 1), `${deg}°`).toBeLessThan(within);
    }
  });

  it('times a photogate: a cart at 2 m/s takes 0.5 s between gates 1 m apart', () => {
    const cart = body('cart', 'cart1', { v0: 2, w: 0.4, h: 0.2 });
    cart.y = restHeight(cart);
    const gate = (id: string, x: number): El => ({ id, kind: 'gate', x, y: 0.3, angle: 90, length: 1 });
    const w = new SandboxWorld(P, setupOf([cart, gate('gate1', 0.3), gate('gate2', 1.3)], { groundMu: 0 }), { dt: 1 / 240 });
    const hits = [];
    for (let i = 0; i < 240; i++) {
      w.step();
      hits.push(...gateHits(w));
    }
    expect(hits.map((h) => h.gate)).toEqual(['gate1', 'gate2']);
    expect(hits[1].t - hits[0].t).toBeCloseTo(0.5, 9);
    expect(hits[0].t).toBeCloseTo(0.15, 9);
    expect(hits[0].speed).toBeCloseTo(2, 9);
  });

  it('lets a ball thrown from the ground fly free, even inside the contact skin', () => {
    const ball = body('ball', 'ball1', { r: 0.1, v0: 1, v0Angle: 60 });
    ball.y = 0.1;
    const w = new SandboxWorld(P, setupOf([ball]), { dt: DT_EXACT });
    let T: number | null = null;
    for (let i = 0; i < 2000 && T === null; i++) {
      w.step();
      const tau = crossing(w, 'ball1', { x: 0, y: 1 }, 0.1, -1);
      if (tau !== null) T = w.t - w.dt + tau;
    }
    expect(T!).toBeCloseTo((2 * Math.sin(Math.PI / 3)) / 9.8, 9);
  });

  it('replays the same run from a snapshot', () => {
    const setup = runStarter(P, 'atwood', {}).setup;
    const w = new SandboxWorld(P, setup);
    w.runTo(0.3);
    const snap = w.snapshot();
    w.runTo(0.6);
    const first = w.frame().bodies.block2;
    w.restore(snap);
    expect(w.t).toBeCloseTo(0.3, 9);
    w.runTo(0.6);
    const again = w.frame().bodies.block2;
    expect(again.y).toBeCloseTo(first.y, 6);
    expect(again.vy).toBeCloseTo(first.vy, 6);
  });

  it('carries on from "this moment" as if nothing happened', () => {
    const setup = STARTERS.projectile.build({ v0: 12, angle: 50, h: 5, g: 9.8, m: 1, drag: 0 }, true);
    const a = new SandboxWorld(P, setup, { dt: DT_EXACT });
    a.runTo(0.4);
    const b = new SandboxWorld(P, a.momentSetup(), { dt: DT_EXACT, t0: a.t });
    a.runTo(0.9);
    b.runTo(0.9);
    expect(b.frame().bodies.ball1.x).toBeCloseTo(a.frame().bodies.ball1.x, 6);
    expect(b.frame().bodies.ball1.y).toBeCloseTo(a.frame().bodies.ball1.y, 6);
  });

  it('uses an edited law: a spring twice as stiff swings √2 times faster', () => {
    const setup = STARTERS.spring.build({ m: 1, k: 20, A: 0.3 }, true);
    const plain = STARTERS.spring.measure(P, setup, { m: 1, k: 20, A: 0.3 }).T!;
    const w = new SandboxWorld(P, setup, { dt: DT_EXACT / 4, laws: { 'spring1:F': (s) => 2 * s.k * (s.x - s.L_0) } });
    const ups: number[] = [];
    for (let i = 0; i < 40000 && ups.length < 3; i++) {
      w.step();
      const tau = crossing(w, 'cart1', { x: 1, y: 0 }, 0, 1);
      if (tau !== null) ups.push(w.t - w.dt + tau);
    }
    expect((ups[2] - ups[0]) / 2).toBeCloseTo(plain / Math.SQRT2, 6);
  });

  it('reads a probe: kinetic and potential energy add up as a ball falls', () => {
    const ball = body('ball', 'ball1', { m: 2, r: 0.1 });
    ball.y = 10;
    const w = new SandboxWorld(P, setupOf([ball]), { dt: DT_EXACT });
    const start = read(w, w.frame(), { body: 'ball1', ref: 'center' })!;
    w.runTo(1);
    const now = read(w, w.frame(), { body: 'ball1', ref: 'center' })!;
    expect(now.KE + now.PE).toBeCloseTo(start.KE + start.PE, 6);
    expect(now.speed).toBeCloseTo(9.8, 9);
    const rec = new Recorder();
    rec.take(w, w.frame(), [{ id: 'probe1', body: 'ball1', ref: 'center' }]);
    expect(rec.series('probe1', 'speed')[0][1]).toBeCloseTo(9.8, 9);
  });
});

describe('starters and solvers', () => {
  it('writes a measured value the way the solver wrote its answer', () => {
    expect(likeSolver('35.3 m', 35.3, 35.2981)).toBe('35.3 m');
    expect(likeSolver('2.00 s', 2, 1.9996)).toBe('2.00 s');
    expect(likeSolver('6 m/s^2', 6, 5.9999)).toBe('6 m/s^2');
    expect(likeSolver('−1.50 m/s', -1.5, -1.4999)).toBe('−1.50 m/s');
    expect(likeSolver('1.23 × 10⁵ J', 123000, 123400)).toBe('1.23 × 10⁵ J');
    expect(likeSolver('40.0 °', Math.PI * (40 / 180), (40.04 * Math.PI) / 180)).toBe('40.0 °');
  });

  it('picks the starter for a solver’s mode and takes its numbers', () => {
    expect(starterFor('kinematics', 'projectile')).toBe('projectile');
    expect(starterFor('forces', 'atwood')).toBe('atwood');
    expect(starterFor('momentum', 'collision')).toBe('collision');
    expect(starterFor('forces', 'elevator')).toBeNull();
    expect(paramsFrom('atwood', [{ key: 'm_1', label: '', value: 2 }, { key: 'm_2', label: '', value: 9999 }])).toEqual({ m1: 2 });
  });

  it('opens an old Simulation window as the matching starter', () => {
    const s = setupFromData({ scene: 'pendulum', params: { L: 2 } });
    expect(s.starter).toEqual({ id: 'pendulum', params: expect.objectContaining({ L: 2 }) });
    expect(s.els.some((e) => e.kind === 'rod')).toBe(true);
    expect(setupFromData({}).els).toEqual([]);
  });
});
