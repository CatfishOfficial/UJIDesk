/**
 * The simulation engine: moves a scene forward in small, equal time steps
 * and records what happens. Pure TypeScript, no React, so it can be tested
 * against the formulas.
 *
 * Each step uses semi-implicit Euler: work out the acceleration, update the
 * velocity with it, then update the position with the new velocity. With a
 * step this small (about a millisecond) energy stays put to well under 1%.
 *
 * A scene (scenes.ts) says what moves and why: its starting state, the
 * acceleration at any moment, and what to fix up after each step (a ball
 * hitting the ground, friction holding a block still). The engine knows
 * nothing about balls or ramps.
 */

/** A scene's numbers, by key, in the units its ParamDefs give. */
export type Params = Record<string, number>;

/** One moment: time, positions and velocities (one entry per thing that moves). */
export interface SimState {
  t: number;
  q: number[];
  v: number[];
}

/** A number a student sets, like the launch speed. */
export interface ParamDef {
  key: string;
  label: string;
  /** How it's written in formulas, like 'v₀'. */
  symbol: string;
  unit: string;
  min: number;
  max: number;
  step: number;
  def: number;
}

/** Something recorded at every moment, like height or kinetic energy. */
export interface Channel {
  key: string;
  label: string;
  symbol: string;
  unit: string;
  of: (s: SimState, p: Params) => number;
  /** Drawn first when a graph is linked. */
  first?: boolean;
}

/** What a step's fix-up says: carry on with this state, or stop here and why. */
export type After = { state: SimState; stop?: StopReason };

export type StopReason = 'landed' | 'bottom' | 'top' | 'rest' | 'time';

/** A measured value next to what the formula predicts. */
export interface Check {
  key: string;
  label: string;
  symbol: string;
  unit: string;
  measured: number | null;
  formula: number | null;
  /** Why they differ, when they should (air drag, a wide swing). */
  note?: string;
}

export interface Scene {
  id: string;
  label: string;
  title: string;
  params: ParamDef[];
  init: (p: Params) => { q: number[]; v: number[] };
  /** The acceleration of each moving coordinate at this moment. */
  accel: (q: number[], v: number[], p: Params) => number[];
  /** Runs after every step: catches the ground, the end of a ramp, friction stopping a block. */
  after?: (prev: SimState, next: SimState, p: Params) => After;
  /** The longest the run can go on, in seconds. */
  tmax: (p: Params) => number;
  channels: Channel[];
  checks: (run: Run, p: Params) => Check[];
  /** What the run ending means, in words. */
  ending?: (reason: StopReason, run: Run, p: Params) => string | null;
}

export interface Run {
  /** Recorded every SAMPLE seconds, plus the last moment. */
  samples: SimState[];
  end: number;
  reason: StopReason;
}

/** The step: small enough that the answers match the formulas to about 0.1%. */
export const DT = 1 / 960;
/** How often a moment is kept for playback and graphs: every 8 steps. */
export const SAMPLE = 8 * DT;
/** No run goes on longer than this, whatever the scene asks. */
export const MAX_T = 60;

/** Any number left blank or out of range falls back to the scene's own. */
export function withDefaults(scene: Scene, p: Partial<Params> = {}): Params {
  const out: Params = {};
  for (const d of scene.params) {
    const v = p[d.key];
    out[d.key] = typeof v === 'number' && Number.isFinite(v) ? Math.min(d.max, Math.max(d.min, v)) : d.def;
  }
  return out;
}

const lerp = (a: number, b: number, f: number) => a + (b - a) * f;

/** The state a fraction `f` of the way from a to b. */
export function between(a: SimState, b: SimState, f: number): SimState {
  return { t: lerp(a.t, b.t, f), q: a.q.map((x, i) => lerp(x, b.q[i], f)), v: a.v.map((x, i) => lerp(x, b.v[i], f)) };
}

/** Runs a scene from its start until it stops or time runs out. Never throws. */
export function simulate(scene: Scene, params: Partial<Params> = {}): Run {
  const p = withDefaults(scene, params);
  const start = scene.init(p);
  let s: SimState = { t: 0, q: [...start.q], v: [...start.v] };
  const samples: SimState[] = [s];
  const tmax = Math.min(MAX_T, Math.max(DT, scene.tmax(p)));
  const steps = Math.ceil(tmax / DT);
  let reason: StopReason = 'time';
  for (let i = 1; i <= steps; i++) {
    const a = scene.accel(s.q, s.v, p);
    const v = s.v.map((x, k) => x + a[k] * DT);
    const q = s.q.map((x, k) => x + v[k] * DT);
    let next: SimState = { t: i * DT, q, v };
    if (scene.after) {
      const r = scene.after(s, next, p);
      next = r.state;
      if (r.stop) {
        reason = r.stop;
        samples.push(next);
        s = next;
        break;
      }
    }
    if (!next.q.every(Number.isFinite) || !next.v.every(Number.isFinite)) {
      // Blew up (it shouldn't with sane numbers): stop at the last good moment.
      break;
    }
    s = next;
    if (i % 8 === 0) samples.push(s);
  }
  if (samples[samples.length - 1] !== s) samples.push(s);
  return { samples, end: s.t, reason };
}

/** The state at any time in the run, in between recorded moments. */
export function stateAt(run: Run, t: number): SimState {
  const list = run.samples;
  if (t <= 0 || list.length < 2) return list[0];
  if (t >= run.end) return list[list.length - 1];
  let lo = 0;
  let hi = list.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (list[mid].t <= t) lo = mid;
    else hi = mid;
  }
  const a = list[lo];
  const b = list[hi];
  return between(a, b, b.t > a.t ? (t - a.t) / (b.t - a.t) : 0);
}

/** A channel's value at evenly spaced times, at most `count` of them, ending on the last moment. */
export function record(run: Run, channel: Channel, p: Params, count = 80): [number, number][] {
  const n = Math.max(2, Math.min(count, run.samples.length));
  const out: [number, number][] = [];
  for (let i = 0; i < n; i++) {
    const t = (run.end * i) / (n - 1);
    out.push([t, channel.of(stateAt(run, t), p)]);
  }
  return out;
}

/** The biggest value a channel reaches over the run. */
export function peak(run: Run, channel: (s: SimState) => number): number {
  let best = -Infinity;
  for (const s of run.samples) best = Math.max(best, channel(s));
  return best;
}

/**
 * The period of a back-and-forth motion: the average time between crossings
 * of the middle in the same direction. Null if it didn't cross twice.
 */
export function measurePeriod(run: Run, value: (s: SimState) => number, middle = 0): number | null {
  const ups: number[] = [];
  const list = run.samples;
  for (let i = 1; i < list.length; i++) {
    const a = value(list[i - 1]) - middle;
    const b = value(list[i]) - middle;
    if (a < 0 && b >= 0) ups.push(lerp(list[i - 1].t, list[i].t, a / (a - b)));
  }
  if (ups.length < 2) return null;
  return (ups[ups.length - 1] - ups[0]) / (ups.length - 1);
}

/** Exact period ratio for a pendulum swinging out to θ₀ (radians): T / T_small = 1 / AGM(1, cos(θ₀/2)). */
export function wideSwingFactor(theta0: number): number {
  let a = 1;
  let b = Math.cos(Math.abs(theta0) / 2);
  for (let i = 0; i < 30 && Math.abs(a - b) > 1e-15; i++) [a, b] = [(a + b) / 2, Math.sqrt(a * b)];
  return 1 / a;
}
