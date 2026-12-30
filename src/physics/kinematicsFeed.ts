import type { Quantity, Series } from '../links/types';
import { makeSeries, num, poly } from '../links/series';
import { screenUnit, type RanProcedure } from '../links/sheet';
import { vector } from '../links/sets';
import type { Thing } from '../links/things';
import type { KinMode } from './kinematics';

/**
 * What Kinematics shares with linked windows: every known and found value
 * (in SI units), and how position and velocity change over the motion, for
 * "Graph over time".
 */

const Q: Record<string, { key: string; label: string; symbol: string; unit: string; dim: string }> = {
  v_0: { key: 'v0', label: 'Starting velocity', symbol: 'v₀', unit: 'm/s', dim: 'velocity' },
  v: { key: 'v', label: 'Final velocity', symbol: 'v', unit: 'm/s', dim: 'velocity' },
  a: { key: 'a', label: 'Acceleration', symbol: 'a', unit: 'm/s^2', dim: 'acceleration' },
  t: { key: 't', label: 'Time', symbol: 't', unit: 's', dim: 'time' },
  T: { key: 't', label: 'Time in the air', symbol: 'T', unit: 's', dim: 'time' },
  d: { key: 'd', label: 'Displacement', symbol: 'd', unit: 'm', dim: 'length' },
  h: { key: 'h', label: 'Height', symbol: 'h', unit: 'm', dim: 'length' },
  R: { key: 'R', label: 'Range', symbol: 'R', unit: 'm', dim: 'length' },
  H: { key: 'H', label: 'Highest point', symbol: 'H', unit: 'm', dim: 'length' },
  x: { key: 'x', label: 'Drift downstream', symbol: 'x', unit: 'm', dim: 'length' },
  w: { key: 'w', label: 'River width', symbol: 'w', unit: 'm', dim: 'length' },
  y_0: { key: 'y0', label: 'Launch height', symbol: 'y₀', unit: 'm', dim: 'length' },
  v_x: { key: 'vx', label: 'Sideways velocity', symbol: 'vₓ', unit: 'm/s', dim: 'velocity' },
  v_y: { key: 'vy', label: 'Upward launch velocity', symbol: 'v_y', unit: 'm/s', dim: 'velocity' },
  v_f: { key: 'vf', label: 'Landing speed', symbol: 'v_f', unit: 'm/s', dim: 'velocity' },
  v_b: { key: 'vb', label: 'Boat speed', symbol: 'v_b', unit: 'm/s', dim: 'velocity' },
  v_c: { key: 'vc', label: 'Current speed', symbol: 'v_c', unit: 'm/s', dim: 'velocity' },
  g: { key: 'g', label: 'Gravity', symbol: 'g', unit: 'm/s^2', dim: 'acceleration' },
};

/** What each letter stands for, in words, for a linked Formula window. */
export function kinematicsMeanings(mode: KinMode): Record<string, string> {
  const out: Record<string, string> = Object.fromEntries(Object.entries(Q).map(([name, q]) => [name, q.label]));
  out.θ = mode === 'river' ? 'Heading' : 'Launch angle';
  if (mode === 'river') {
    out.v = 'Speed over the ground';
    out.t = 'Time to cross';
  }
  return out;
}

export function kinematicsQuantities(mode: KinMode, si: Record<string, number>, run?: RanProcedure): Quantity[] {
  const out: Quantity[] = [];
  for (const [name, value] of Object.entries(si)) {
    if (!Number.isFinite(value)) continue;
    if (name === 'θ') {
      out.push({ key: 'angle', label: mode === 'river' ? 'Heading' : 'Launch angle', symbol: 'θ', value: (value * 180) / Math.PI, unit: '°', dim: 'angle' });
      continue;
    }
    const q = Q[name];
    if (!q) continue;
    // River mode's v is the boat's speed over the ground, not a final velocity.
    const label = mode === 'river' && name === 'v' ? 'Speed over the ground' : mode === 'river' && name === 't' ? 'Time to cross' : q.label;
    const shown = run && screenUnit(run, name);
    out.push({ key: q.key, label, symbol: q.symbol, value, unit: q.unit, ...(shown && shown !== q.unit ? { shown } : {}), dim: q.dim });
  }
  return out;
}

/** Fills in v₀, a and t for constant-acceleration motion from whichever three are known. */
export function suvatAll(si: Record<string, number>): { v0: number; a: number; t: number } | null {
  let { v_0: v0, v, a, t, d } = si;
  const ok = (n: number | undefined): n is number => n !== undefined && Number.isFinite(n);
  for (let pass = 0; pass < 3; pass++) {
    if (!ok(a) && ok(v) && ok(v0) && ok(t) && t !== 0) a = (v - v0) / t;
    if (!ok(a) && ok(v) && ok(v0) && ok(d) && d !== 0) a = (v * v - v0 * v0) / (2 * d);
    if (!ok(v0) && ok(v) && ok(a) && ok(t)) v0 = v - a * t;
    if (!ok(v0) && ok(d) && ok(v) && ok(t) && t !== 0) v0 = (2 * d) / t - v;
    if (!ok(t) && ok(v) && ok(v0) && ok(a) && a !== 0) t = (v - v0) / a;
    if (!ok(t) && ok(d) && ok(v) && ok(v0) && v + v0 !== 0) t = (2 * d) / (v + v0);
  }
  return ok(v0) && ok(a) && ok(t) && t > 0 ? { v0, a, t } : null;
}

export function kinematicsSeries(mode: KinMode, si: Record<string, number>): Series[] {
  if (mode === 'suvat') {
    const m = suvatAll(si);
    if (!m) return [];
    const { v0, a, t } = m;
    return [
      makeSeries({ key: 'x', label: 'Position x', expr: poly(0, v0, a / 2), tmin: 0, tmax: t, unit: 'm', first: true }, (s) => v0 * s + (a / 2) * s * s),
      makeSeries({ key: 'v', label: 'Velocity v', expr: poly(v0, a), tmin: 0, tmax: t, unit: 'm/s', first: true }, (s) => v0 + a * s),
      makeSeries({ key: 'a', label: 'Acceleration a', expr: num(a), tmin: 0, tmax: t, unit: 'm/s²' }, () => a),
    ];
  }
  if (mode === 'fall') {
    const { h, t, g } = si;
    const v0 = si.v_0 ?? 0;
    if (![h, t, g].every(Number.isFinite) || t <= 0) return [];
    return [
      makeSeries({ key: 'y', label: 'Height above the ground', expr: poly(h, -v0, -g / 2), tmin: 0, tmax: t, unit: 'm', first: true }, (s) => h - v0 * s - (g / 2) * s * s),
      makeSeries({ key: 'v', label: 'Speed (down)', expr: poly(v0, g), tmin: 0, tmax: t, unit: 'm/s', first: true }, (s) => v0 + g * s),
    ];
  }
  if (mode === 'projectile') {
    const { v_x: vx, v_y: vy, g, T } = si;
    const y0 = si.y_0 ?? 0;
    if (![vx, vy, g, T].every(Number.isFinite) || T <= 0) return [];
    const vyT = poly(vy, -g);
    return [
      makeSeries({ key: 'x', label: 'Across x', expr: poly(0, vx), tmin: 0, tmax: T, unit: 'm' }, (s) => vx * s),
      makeSeries({ key: 'y', label: 'Height y', expr: poly(y0, vy, -g / 2), tmin: 0, tmax: T, unit: 'm', first: true }, (s) => y0 + vy * s - (g / 2) * s * s),
      makeSeries({ key: 'vx', label: 'Sideways velocity', expr: num(vx), tmin: 0, tmax: T, unit: 'm/s' }, () => vx),
      makeSeries({ key: 'vy', label: 'Upward velocity', expr: vyT, tmin: 0, tmax: T, unit: 'm/s', first: true }, (s) => vy - g * s),
      makeSeries({ key: 'speed', label: 'Speed', expr: `sqrt(${num(vx * vx)} + (${vyT})^2)`, tmin: 0, tmax: T, unit: 'm/s' }, (s) => Math.hypot(vx, vy - g * s)),
    ];
  }
  // River crossing.
  const { v_b: vb, v_c: vc, t } = si;
  if (![vb, vc, t].every(Number.isFinite) || t <= 0) return [];
  return [
    makeSeries({ key: 'across', label: 'Distance across', expr: poly(0, vb), tmin: 0, tmax: t, unit: 'm', first: true }, (s) => vb * s),
    makeSeries({ key: 'down', label: 'Drift downstream', expr: poly(0, vc), tmin: 0, tmax: t, unit: 'm', first: true }, (s) => vc * s),
  ];
}

/** The flight path itself, (x(t), y(t)), for "Graph it": a projectile's arc, with launch, peak and landing marked. */
export function kinematicsPath(mode: KinMode, si: Record<string, number>): { text: string; points: [number, number][]; domain: { min: string; max: string } } | undefined {
  if (mode !== 'projectile') return undefined;
  const { v_x: vx, v_y: vy, g, T } = si;
  const y0 = si.y_0 ?? 0;
  if (![vx, vy, g, T].every(Number.isFinite) || T <= 0) return undefined;
  const r = (n: number) => Number(n.toPrecision(4));
  const tp = Math.max(0, vy / g);
  const points: [number, number][] = [[0, r(y0)], [r(vx * T), 0]];
  if (tp > 0 && tp < T) points.splice(1, 0, [r(vx * tp), r(y0 + vy * tp - (g / 2) * tp * tp)]);
  return { text: `(${poly(0, vx)}, ${poly(y0, vy, -g / 2)})`, points, domain: { min: '0', max: num(T) } };
}

/** Its velocities as vectors: how a projectile leaves and lands, or the boat and the current. */
export function kinematicsThings(mode: KinMode, si: Record<string, number>): Thing[] {
  if (mode === 'projectile') return [vector('launch', 'Launch velocity', si.v_x, si.v_y, 'm/s'), vector('land', 'Landing velocity', si.v_x, si.v_y - si.g * si.T, 'm/s')];
  return mode === 'river' ? [vector('boat', 'Boat', 0, si.v_b, 'm/s', true), vector('current', 'Current', si.v_c, 0, 'm/s', true)] : [];
}
