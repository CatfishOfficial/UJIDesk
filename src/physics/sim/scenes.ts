import { between, measurePeriod, peak, wideSwingFactor, type After, type Check, type Params, type Run, type Scene, type SimState } from './engine';

/**
 * The simulation's scenes. Each one is a Scene (engine.ts): its numbers,
 * where things start, the acceleration at any moment, and what to fix up
 * after a step. They're worked out step by step, never from the formulas;
 * the checks then put the formula's answer beside what was measured.
 *
 * Angles are typed in degrees and turned into radians here.
 */

const rad = (deg: number) => (deg * Math.PI) / 180;
const deg = (r: number) => (r * 180) / Math.PI;
const last = (run: Run) => run.samples[run.samples.length - 1];

// ─── Projectile ──────────────────────────────────────────────────────

/** x across, y up, from the launch point on the ground below it. */
export const projectile: Scene = {
  id: 'projectile',
  label: 'Projectile',
  title: 'A ball thrown or launched',
  params: [
    { key: 'v0', label: 'Launch speed', symbol: 'v₀', unit: 'm/s', min: 0, max: 80, step: 0.5, def: 15 },
    { key: 'angle', label: 'Launch angle', symbol: 'θ', unit: '°', min: -90, max: 90, step: 1, def: 40 },
    { key: 'h', label: 'Launch height', symbol: 'h', unit: 'm', min: 0, max: 200, step: 0.5, def: 0 },
    { key: 'g', label: 'Gravity', symbol: 'g', unit: 'm/s²', min: 0.5, max: 30, step: 0.1, def: 9.8 },
    { key: 'm', label: 'Mass', symbol: 'm', unit: 'kg', min: 0.01, max: 50, step: 0.05, def: 0.5 },
    { key: 'drag', label: 'Air drag', symbol: 'k', unit: '1/m', min: 0, max: 0.2, step: 0.002, def: 0 },
  ],
  init: (p) => ({ q: [0, p.h], v: [p.v0 * Math.cos(rad(p.angle)), p.v0 * Math.sin(rad(p.angle))] }),
  // Air pushes back along the velocity, harder the faster it goes: a = −k |v| v.
  accel: (_q, v, p) => {
    const speed = Math.hypot(v[0], v[1]);
    return [-p.drag * speed * v[0], -p.g - p.drag * speed * v[1]];
  },
  after: (prev, next): After => {
    if (next.q[1] >= 0 || next.v[1] >= 0) return { state: next };
    // It went through the ground during this step: stop exactly where it touched.
    const f = prev.q[1] <= 0 ? 0 : prev.q[1] / (prev.q[1] - next.q[1]);
    const hit = between(prev, next, f);
    hit.q[1] = 0;
    return { state: hit, stop: 'landed' };
  },
  tmax: (p) => {
    const vy = p.v0 * Math.sin(rad(p.angle));
    return 1.5 * ((vy + Math.sqrt(Math.max(0, vy * vy + 2 * p.g * p.h))) / p.g) + 1;
  },
  channels: [
    { key: 'x', label: 'Across x', symbol: 'x', unit: 'm', of: (s) => s.q[0] },
    { key: 'y', label: 'Height y', symbol: 'y', unit: 'm', of: (s) => s.q[1], first: true },
    { key: 'vx', label: 'Sideways velocity', symbol: 'vₓ', unit: 'm/s', of: (s) => s.v[0] },
    { key: 'vy', label: 'Upward velocity', symbol: 'v_y', unit: 'm/s', of: (s) => s.v[1], first: true },
    { key: 'speed', label: 'Speed', symbol: 'v', unit: 'm/s', of: (s) => Math.hypot(s.v[0], s.v[1]) },
    { key: 'KE', label: 'Kinetic energy', symbol: 'KE', unit: 'J', of: (s, p) => 0.5 * p.m * (s.v[0] ** 2 + s.v[1] ** 2) },
    { key: 'PE', label: 'Potential energy', symbol: 'PE', unit: 'J', of: (s, p) => p.m * p.g * s.q[1] },
  ],
  checks: (run, p) => {
    const vx = p.v0 * Math.cos(rad(p.angle));
    const vy = p.v0 * Math.sin(rad(p.angle));
    const T = (vy + Math.sqrt(vy * vy + 2 * p.g * p.h)) / p.g;
    const landed = run.reason === 'landed';
    const end = last(run);
    const note = p.drag > 0 ? 'The formula leaves out air.' : undefined;
    return [
      { key: 'T', label: 'Time in the air', symbol: 'T', unit: 's', measured: landed ? run.end : null, formula: T, note },
      { key: 'R', label: 'Range', symbol: 'R', unit: 'm', measured: landed ? end.q[0] : null, formula: vx * T, note },
      { key: 'H', label: 'Highest point', symbol: 'H', unit: 'm', measured: peak(run, (s) => s.q[1]), formula: p.h + (vy > 0 ? (vy * vy) / (2 * p.g) : 0), note },
      { key: 'vf', label: 'Landing speed', symbol: 'v_f', unit: 'm/s', measured: landed ? Math.hypot(end.v[0], end.v[1]) : null, formula: Math.sqrt(p.v0 * p.v0 + 2 * p.g * p.h), note },
    ];
  },
  ending: (reason, run) => (reason === 'time' ? `Still in the air after ${Math.round(run.end)} s, so the run stops there.` : null),
};

// ─── Block on a ramp ─────────────────────────────────────────────────

/** s is how far down the ramp the block is, from the top; it only ever slides down. */
const holds = (p: Params) => Math.tan(rad(p.angle)) <= p.mu;
const rampAccel = (p: Params) => p.g * (Math.sin(rad(p.angle)) - p.mu * Math.cos(rad(p.angle)));

export const ramp: Scene = {
  id: 'ramp',
  label: 'Ramp',
  title: 'A block sliding down a ramp',
  params: [
    { key: 'angle', label: 'Ramp angle', symbol: 'θ', unit: '°', min: 1, max: 85, step: 1, def: 30 },
    { key: 'mu', label: 'Friction', symbol: 'μ', unit: '', min: 0, max: 1.5, step: 0.01, def: 0.2 },
    { key: 'L', label: 'Ramp length', symbol: 'L', unit: 'm', min: 0.5, max: 50, step: 0.5, def: 4 },
    { key: 's0', label: 'Start point',  symbol: 's₀', unit: 'm', min: 0, max: 49, step: 0.1, def: 0 },
    { key: 'u', label: 'Starting speed', symbol: 'u', unit: 'm/s', min: 0, max: 20, step: 0.1, def: 0 },
    { key: 'm', label: 'Mass', symbol: 'm', unit: 'kg', min: 0.1, max: 100, step: 0.1, def: 2 },
    { key: 'g', label: 'Gravity', symbol: 'g', unit: 'm/s²', min: 0.5, max: 30, step: 0.1, def: 9.8 },
  ],
  init: (p) => ({ q: [Math.min(p.s0, p.L - 0.01)], v: [p.u] }),
  accel: (_q, v, p) => {
    // Sliding: kinetic friction up the ramp. Still: friction holds it if it can.
    if (v[0] > 1e-12) return [rampAccel(p)];
    return [holds(p) ? 0 : rampAccel(p)];
  },
  after: (prev, next, p): After => {
    // Friction slowed it to a stop during this step: stop it where its speed hit 0.
    if (prev.v[0] > 0 && next.v[0] <= 0) {
      const f = prev.v[0] / (prev.v[0] - next.v[0]);
      const still = between(prev, next, f);
      still.v[0] = 0;
      if (holds(p)) return { state: still, stop: 'rest' };
      return { state: still };
    }
    if (prev.v[0] <= 0 && next.v[0] <= 0 && holds(p)) return { state: { ...next, q: [...prev.q], v: [0] }, stop: 'rest' };
    if (next.q[0] >= p.L) {
      const f = (p.L - prev.q[0]) / (next.q[0] - prev.q[0]);
      const end = between(prev, next, f);
      end.q[0] = p.L;
      return { state: end, stop: 'bottom' };
    }
    return { state: next };
  },
  tmax: () => 60,
  channels: [
    { key: 's', label: 'Down the ramp', symbol: 's', unit: 'm', of: (s) => s.q[0], first: true },
    { key: 'v', label: 'Speed', symbol: 'v', unit: 'm/s', of: (s) => s.v[0], first: true },
    { key: 'h', label: 'Height', symbol: 'h', unit: 'm', of: (s, p) => (p.L - s.q[0]) * Math.sin(rad(p.angle)) },
    { key: 'KE', label: 'Kinetic energy', symbol: 'KE', unit: 'J', of: (s, p) => 0.5 * p.m * s.v[0] ** 2 },
    { key: 'PE', label: 'Potential energy', symbol: 'PE', unit: 'J', of: (s, p) => p.m * p.g * (p.L - s.q[0]) * Math.sin(rad(p.angle)) },
    { key: 'heat', label: 'Friction heat', symbol: 'Q', unit: 'J', of: (s, p) => p.mu * p.m * p.g * Math.cos(rad(p.angle)) * (s.q[0] - Math.min(p.s0, p.L - 0.01)) },
  ],
  checks: (run, p) => {
    const a = rampAccel(p);
    const d = p.L - Math.min(p.s0, p.L - 0.01);
    const end = last(run);
    const stuck = p.u === 0 && holds(p);
    // Where the formulas say it ends up: the bottom, or stopped by friction on the way.
    const reaches = a >= 0 || p.u * p.u >= 2 * -a * d;
    const tBottom = !reaches || stuck ? null : Math.abs(a) < 1e-12 ? d / p.u : (-p.u + Math.sqrt(Math.max(0, p.u * p.u + 2 * a * d))) / a;
    const out: Check[] = [
      { key: 'a', label: 'Acceleration', symbol: 'a', unit: 'm/s²', measured: run.end > 0 && !stuck ? (end.v[0] - p.u) / run.end : 0, formula: stuck ? 0 : a },
      { key: 't', label: 'Time to the bottom', symbol: 't', unit: 's', measured: run.reason === 'bottom' ? run.end : null, formula: tBottom },
      { key: 'v', label: 'Speed at the bottom', symbol: 'v', unit: 'm/s', measured: run.reason === 'bottom' ? end.v[0] : null, formula: tBottom === null ? null : Math.sqrt(Math.max(0, p.u * p.u + 2 * a * d)) },
    ];
    if (!reaches && p.u > 0) out.push({ key: 'd', label: 'Slides before stopping', symbol: 'd', unit: 'm', measured: run.reason === 'rest' ? end.q[0] - Math.min(p.s0, p.L - 0.01) : null, formula: (p.u * p.u) / (2 * -a) });
    return out;
  },
  ending: (reason, run, p) => {
    if (reason === 'bottom') return null;
    if (reason === 'rest') return run.end < 0.01 ? `Friction holds it still: tan ${p.angle}° is no more than μ = ${p.mu}.` : 'Friction stopped it on the ramp.';
    return null;
  },
};

// ─── Spring ──────────────────────────────────────────────────────────

/** x is the stretch from where the spring is relaxed, on a smooth floor. */
const springPeriod = (p: Params) => 2 * Math.PI * Math.sqrt(p.m / p.k);

export const spring: Scene = {
  id: 'spring',
  label: 'Spring',
  title: 'A mass bouncing on a spring',
  params: [
    { key: 'm', label: 'Mass', symbol: 'm', unit: 'kg', min: 0.05, max: 20, step: 0.05, def: 1 },
    { key: 'k', label: 'Spring constant', symbol: 'k', unit: 'N/m', min: 1, max: 500, step: 1, def: 20 },
    { key: 'A', label: 'Pulled out by', symbol: 'A', unit: 'm', min: -1, max: 1, step: 0.01, def: 0.3 },
    { key: 'b', label: 'Damping', symbol: 'b', unit: 'kg/s', min: 0, max: 10, step: 0.05, def: 0 },
  ],
  init: (p) => ({ q: [p.A], v: [0] }),
  accel: (q, v, p) => [(-p.k * q[0] - p.b * v[0]) / p.m],
  tmax: (p) => 3 * springPeriod(p) + 0.05,
  channels: [
    { key: 'x', label: 'Stretch x', symbol: 'x', unit: 'm', of: (s) => s.q[0], first: true },
    { key: 'v', label: 'Velocity v', symbol: 'v', unit: 'm/s', of: (s) => s.v[0] },
    { key: 'a', label: 'Acceleration a', symbol: 'a', unit: 'm/s²', of: (s, p) => (-p.k * s.q[0] - p.b * s.v[0]) / p.m },
    { key: 'KE', label: 'Kinetic energy', symbol: 'KE', unit: 'J', of: (s, p) => 0.5 * p.m * s.v[0] ** 2 },
    { key: 'PE', label: 'Spring energy', symbol: 'PE', unit: 'J', of: (s, p) => 0.5 * p.k * s.q[0] ** 2 },
  ],
  checks: (run, p) => {
    const note = p.b > 0 ? 'Damping drains energy; the formula has none.' : undefined;
    return [
      { key: 'T', label: 'Period', symbol: 'T', unit: 's', measured: measurePeriod(run, (s) => s.q[0]), formula: springPeriod(p), note },
      { key: 'v_max', label: 'Top speed', symbol: 'v_max', unit: 'm/s', measured: peak(run, (s) => Math.abs(s.v[0])), formula: Math.abs(p.A) * Math.sqrt(p.k / p.m), note },
      { key: 'E', label: 'Total energy at the start', symbol: 'E', unit: 'J', measured: 0.5 * p.k * p.A * p.A, formula: 0.5 * p.k * p.A * p.A },
    ];
  },
};

// ─── Pendulum ────────────────────────────────────────────────────────

/** θ is the string's angle from straight down, + to the right. */
const smallPeriod = (p: Params) => 2 * Math.PI * Math.sqrt(p.L / p.g);

export const pendulum: Scene = {
  id: 'pendulum',
  label: 'Pendulum',
  title: 'A pendulum swinging',
  params: [
    { key: 'L', label: 'String length', symbol: 'L', unit: 'm', min: 0.1, max: 20, step: 0.05, def: 1 },
    { key: 'angle', label: 'Pulled back to', symbol: 'θ₀', unit: '°', min: -170, max: 170, step: 1, def: 20 },
    { key: 'g', label: 'Gravity', symbol: 'g', unit: 'm/s²', min: 0.5, max: 30, step: 0.1, def: 9.8 },
    { key: 'm', label: 'Mass', symbol: 'm', unit: 'kg', min: 0.01, max: 20, step: 0.05, def: 1 },
    { key: 'b', label: 'Damping', symbol: 'b', unit: '1/s', min: 0, max: 2, step: 0.01, def: 0 },
  ],
  init: (p) => ({ q: [rad(p.angle)], v: [0] }),
  accel: (q, v, p) => [-(p.g / p.L) * Math.sin(q[0]) - p.b * v[0]],
  tmax: (p) => 3 * smallPeriod(p) * wideSwingFactor(rad(p.angle)) + 0.05,
  channels: [
    { key: 'theta', label: 'Angle θ', symbol: 'θ', unit: '°', of: (s) => deg(s.q[0]), first: true },
    { key: 'x', label: 'Sideways x', symbol: 'x', unit: 'm', of: (s, p) => p.L * Math.sin(s.q[0]) },
    { key: 'h', label: 'Height', symbol: 'h', unit: 'm', of: (s, p) => p.L * (1 - Math.cos(s.q[0])) },
    { key: 'speed', label: 'Speed', symbol: 'v', unit: 'm/s', of: (s, p) => p.L * Math.abs(s.v[0]) },
    { key: 'KE', label: 'Kinetic energy', symbol: 'KE', unit: 'J', of: (s, p) => 0.5 * p.m * (p.L * s.v[0]) ** 2 },
    { key: 'PE', label: 'Potential energy', symbol: 'PE', unit: 'J', of: (s, p) => p.m * p.g * p.L * (1 - Math.cos(s.q[0])) },
  ],
  checks: (run, p) => {
    const wide = Math.abs(p.angle) > 15;
    return [
      {
        key: 'T',
        label: 'Period',
        symbol: 'T',
        unit: 's',
        measured: measurePeriod(run, (s) => s.q[0]),
        formula: smallPeriod(p),
        note: p.b > 0 ? 'Damping slows it; the formula has none.' : wide ? 'Wide swings take longer than the small-swing formula says.' : undefined,
      },
      { key: 'v_max', label: 'Top speed', symbol: 'v_max', unit: 'm/s', measured: peak(run, (s: SimState) => p.L * Math.abs(s.v[0])), formula: Math.sqrt(2 * p.g * p.L * (1 - Math.cos(rad(p.angle)))), note: p.b > 0 ? 'Damping drains energy; the formula has none.' : undefined },
    ];
  },
};

export const SCENES = { projectile, ramp, spring, pendulum } as const;
export type SceneId = keyof typeof SCENES;
export const SCENE_IDS = Object.keys(SCENES) as SceneId[];
export const isSceneId = (s: unknown): s is SceneId => typeof s === 'string' && s in SCENES;
