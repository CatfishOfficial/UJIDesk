import type { Quantity, Series } from '../../links/types';
import { record, withDefaults, type Params, type Run } from './engine';
import { SCENES, type SceneId } from './scenes';

/**
 * How the Simulation window works with linked solvers.
 *
 * In: a linked Kinematics (projectile or free fall), Forces (incline) or
 * Oscillations (spring or pendulum) window picks the scene, and its numbers
 * fill the scene's. Out: the simulation shares its numbers and what it
 * measured, and records every value over time for a graph.
 */

/** Which scene a solver's mode matches, if any. */
export function sceneFor(type: string, mode: unknown): SceneId | null {
  if (type === 'kinematics') return mode === 'projectile' || mode === 'fall' ? 'projectile' : null;
  if (type === 'forces') return mode === 'incline' ? 'ramp' : null;
  if (type === 'oscillations') return mode === 'spring' ? 'spring' : mode === 'pendulum' ? 'pendulum' : null;
  return null;
}

/** For each scene number, the keys solvers share it under (Kinematics' keys, then the topic solvers' letters). */
const TAKES: Record<SceneId, Record<string, string[]>> = {
  projectile: { v0: ['v0'], angle: ['angle', 'θ'], h: ['y0', 'h'], g: ['g'], m: ['m'] },
  ramp: { angle: ['θ', 'angle'], mu: ['μ', 'mu'], L: ['L'], m: ['m'], g: ['g'] },
  spring: { m: ['m'], k: ['k'], A: ['A'] },
  pendulum: { L: ['L'], g: ['g'], m: ['m'] },
};

/**
 * The scene numbers a solver's quantities give (in the scene's units: SI,
 * angles in degrees, as solvers share them). Numbers the scene can't take
 * (out of range) are left out.
 */
export function paramsFrom(scene: SceneId, quantities: Quantity[], mode?: unknown): Params {
  const out: Params = {};
  const defs = SCENES[scene].params;
  for (const [param, keys] of Object.entries(TAKES[scene])) {
    const q = keys.map((k) => quantities.find((x) => x.key === k)).find((x) => x && Number.isFinite(x.value));
    const d = defs.find((x) => x.key === param);
    if (!q || !d || q.value < d.min || q.value > d.max) continue;
    out[param] = q.value;
  }
  // Free fall is a projectile thrown straight down (or just let go).
  if (scene === 'projectile' && mode === 'fall') {
    out.angle = -90;
    out.v0 = Math.abs(out.v0 ?? 0);
  }
  return out;
}

/** The key a scene number is shared under, so solvers' chips line up with it. */
const SHARE_KEY: Record<string, Record<string, string>> = {
  projectile: { v0: 'v0', angle: 'angle', h: 'y0' },
  ramp: { angle: 'θ', mu: 'μ' },
  pendulum: { angle: 'θ' },
};

const DIMS: Record<string, string> = { m: 'length', 'm/s': 'velocity', 'm/s²': 'acceleration', s: 'time', '°': 'angle', kg: 'mass', J: 'energy', 'N/m': 'spring' };
/** Units as quantities carry them (like the solvers: m/s^2). */
const qUnit = (u: string) => u.replace(/²/g, '^2') || undefined;

/** What the simulation shares: its numbers, then what it measured. */
export function simQuantities(scene: SceneId, params: Partial<Params>, run: Run): Quantity[] {
  const def = SCENES[scene];
  const p = withDefaults(def, params);
  const out: Quantity[] = def.params.map((d) => ({ key: SHARE_KEY[scene]?.[d.key] ?? d.key, label: d.label, symbol: d.symbol, value: p[d.key], unit: qUnit(d.unit), dim: DIMS[d.unit] }));
  for (const c of def.checks(run, p)) {
    if (c.measured === null || !Number.isFinite(c.measured)) continue;
    if (out.some((q) => q.key === c.key)) continue;
    out.push({ key: c.key, label: `${c.label} (measured)`, symbol: c.symbol, value: c.measured, unit: qUnit(c.unit), dim: DIMS[c.unit] });
  }
  return out;
}

/**
 * How many measurements of each value go to a graph: spaced out enough to see
 * each point, like lab data. Things that swing back and forth get more, so
 * each swing still has its shape.
 */
export const POINTS = 30;
const pointsFor = (scene: SceneId) => (scene === 'spring' || scene === 'pendulum' ? 2 * POINTS : POINTS);

/** Every recorded value over time, as data points a graph plots (a table of t and the value). */
export function simSeries(scene: SceneId, params: Partial<Params>, run: Run): Series[] {
  const def = SCENES[scene];
  const p = withDefaults(def, params);
  if (run.end <= 0) return [];
  return def.channels.map((c) => {
    const points = record(run, c, p, pointsFor(scene));
    let lo = Infinity;
    let hi = -Infinity;
    for (const [, v] of points) {
      lo = Math.min(lo, v);
      hi = Math.max(hi, v);
    }
    return { key: c.key, label: c.label, expr: '', points, symbol: c.symbol, tmin: 0, tmax: run.end, unit: c.unit || undefined, first: c.first, range: Number.isFinite(lo) ? [lo, hi] : undefined };
  });
}
