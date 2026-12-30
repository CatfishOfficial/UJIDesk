import { vector } from '../../links/sets';
import type { Thing } from '../../links/things';
import type { Series } from '../../links/types';
import { makeSeries, num, poly } from '../../links/series';
import { topicEmpty, type Inputs, type TopicDef, type TopicOk } from '../topic';
import { FORCES } from './forces';
import { ENERGY } from './energy';
import { MOMENTUM } from './momentum';
import { CIRCULAR } from './circular';
import { ROTATION } from './rotation';
import { OSCILLATIONS } from './oscillations';
import { FLUIDS } from './fluids';

/**
 * The mechanics windows built on the topic framework (../topic.ts), one per
 * subject. Each is a window type of the same name; PhysicsTopicTool draws them all.
 */
export type TopicType = 'forces' | 'energy' | 'momentum' | 'circular' | 'rotation' | 'oscillations' | 'fluids';

export const TOPIC_DEFS: Record<TopicType, TopicDef> = {
  forces: FORCES,
  energy: ENERGY,
  momentum: MOMENTUM,
  circular: CIRCULAR,
  rotation: ROTATION,
  oscillations: OSCILLATIONS,
  fluids: FLUIDS,
};
export const TOPIC_TYPES = Object.keys(TOPIC_DEFS) as TopicType[];
export const isTopicType = (t: string): t is TopicType => t in TOPIC_DEFS;

export const TOPIC_EMPTY: Record<TopicType, Inputs> = Object.fromEntries(TOPIC_TYPES.map((t) => [t, topicEmpty(TOPIC_DEFS[t])])) as Record<TopicType, Inputs>;

/** "Try an example" problems: one or two per mode, all with tidy numbers. */
const EX: Record<TopicType, Inputs[]> = {
  forces: [
    { mode: 'newton', find: 'a', F: '20', m: '4' },
    { mode: 'friction', F: '50', m: '10', mu: '0.3' },
    { mode: 'incline', m: '2', angle: '30', mu: '0.2', L: '4' },
    { mode: 'atwood', m1: '3', m2: '5' },
    { mode: 'elevator', m: '60', a: '2' },
  ],
  energy: [
    { mode: 'ke', find: 'KE', m: '1200', v: '25' },
    { mode: 'pe', find: 'PE', m: '50', h: '12' },
    { mode: 'work', find: 'W', F: '40', d: '10', angle: '30' },
    { mode: 'drop', find: 'v', h: '20', m: '2' },
    { mode: 'spring', find: 'PE', k: '400', x: '0.15' },
    { mode: 'power', find: 'P', W: '3000', t: '12' },
  ],
  momentum: [
    { mode: 'p', find: 'p', m: '0.15', v: '40' },
    { mode: 'impulse', find: 'F', t: '0.01', m: '0.4', v0: '0', v: '25' },
    { mode: 'collision', kind: 'sticky', m1: '2', v1: '3', m2: '1' },
    { mode: 'collision', kind: 'elastic', m1: '1', v1: '4', m2: '3' },
    { mode: 'explosion', m1: '2', v1: '6', m2: '3' },
  ],
  circular: [
    { mode: 'centripetal', find: 'F', m: '1000', v: '20', r: '50' },
    { mode: 'banked', find: 'angle', v: '25', r: '120' },
    { mode: 'loop', r: '8' },
    { mode: 'gravity', find: 'F', m1: '5.97e24', m2: '70', r: '6.371e6' },
    { mode: 'orbit', M: '5.97e24', rOrbit: '6771' },
  ],
  rotation: [
    { mode: 'torque', find: 'tau', F: '30', r: '0.4', angle: '90' },
    { mode: 'seesaw', find: 'd2', m1: '30', d1: '2', m2: '40' },
    { mode: 'inertia', shape: 'disk', m: '2', r: '0.3' },
    { mode: 'spin', find: 'turn', w0: '0', alpha: '2', t: '5' },
    { mode: 'rolling', shape: 'sphere', h: '2' },
  ],
  oscillations: [
    { mode: 'spring', find: 'T', m: '0.5', k: '50', A: '0.1' },
    { mode: 'pendulum', find: 'T', L: '1' },
    { mode: 'pendulum', find: 'L', T: '2' },
  ],
  fluids: [
    { mode: 'density', find: 'rho', m: '0.5', V: '200', VU: 'cm^3' },
    { mode: 'pressure', find: 'P', h: '10' },
    { mode: 'buoyancy', V: '0.001', m: '0.6' },
    { mode: 'buoyancy', V: '0.0005', m: '1.35' },
    { mode: 'continuity', find: 'v2', v1: '2', d1: '10', d1U: 'cm', d2: '5', d2U: 'cm' },
    { mode: 'bernoulli', find: 'P2', P1: '200', P1U: 'kPa', v1: '2', v2: '6', P2U: 'kPa' },
  ],
};
export const topicExamples = (t: TopicType): Inputs[] => EX[t].map((e) => ({ ...TOPIC_EMPTY[t], ...e }));

/** A tidy end time for motions that don't stop on their own. */
const SHOW_FOR = 3;
const ok = (...n: (number | undefined)[]) => n.every((x) => x !== undefined && Number.isFinite(x));

/** The forces on something, as vectors that add to the net force. Right and up are positive; a ramp goes down to the right. */
export function topicThings({ topic, mode, si: s }: TopicOk): Thing[] {
  if (topic !== 'forces' || !ok(s.m, s.g, s.N)) return [];
  const weight = vector('W', 'Weight', 0, -s.m * s.g, 'N', true);
  if (mode.id === 'elevator') return [vector('N', 'Normal force', 0, s.N, 'N', true), weight];
  if (mode.id === 'friction') return [vector('F', 'Push', s.F, 0, 'N', true), vector('f', 'Friction', -(s.f ?? s.F), 0, 'N', true), vector('N', 'Normal force', 0, s.N, 'N', true), weight];
  if (mode.id !== 'incline') return [];
  const [sin, cos] = [Math.sin(s.θ), Math.cos(s.θ)];
  // On a ramp it can't slide down, friction is just as big as gravity's pull along it.
  const f = s.f ?? s.F_par;
  return [weight, vector('N', 'Normal force', s.N * sin, s.N * cos, 'N', true), ...(f ? [vector('f', 'Friction', -f * cos, f * sin, 'N', true)] : [])];
}

/** How things change over the motion, for "Graph over time" on a linked graph. SI throughout. */
export function topicSeries(r: TopicOk): Series[] {
  const s = r.si;
  const id = `${r.topic}.${r.mode.id}`;
  switch (id) {
    case 'forces.newton':
    case 'forces.friction':
    case 'forces.incline':
    case 'forces.atwood': {
      const a = s.a;
      if (!ok(a) || (r.verdict && /stays put/.test(r.verdict))) return [];
      const T = ok(s.t) && s.t > 0 ? s.t : SHOW_FOR;
      return [
        makeSeries({ key: 'x', label: 'Distance moved', expr: poly(0, 0, a / 2), tmin: 0, tmax: T, unit: 'm', first: true }, (t) => (a / 2) * t * t),
        makeSeries({ key: 'v', label: 'Velocity', expr: poly(0, a), tmin: 0, tmax: T, unit: 'm/s', first: true }, (t) => a * t),
        makeSeries({ key: 'a', label: 'Acceleration', expr: num(a), tmin: 0, tmax: T, unit: 'm/s²' }, () => a),
      ];
    }
    case 'energy.drop': {
      const { g, h } = s;
      const v0 = s.v_0 ?? 0;
      if (!ok(g, h, s.v) || g <= 0) return [];
      const T = (s.v - v0) / g;
      if (!(T > 0)) return [];
      const out = [makeSeries({ key: 'y', label: 'Height', expr: poly(h, -v0, -g / 2), tmin: 0, tmax: T, unit: 'm', first: !ok(s.m) }, (t) => h - v0 * t - (g / 2) * t * t)];
      if (ok(s.m)) {
        const m = s.m;
        out.push(
          makeSeries({ key: 'PE', label: 'Potential energy', expr: poly(m * g * h, -m * g * v0, (-m * g * g) / 2), tmin: 0, tmax: T, unit: 'J', first: true }, (t) => m * g * (h - v0 * t - (g / 2) * t * t)),
          makeSeries({ key: 'KE', label: 'Kinetic energy', expr: poly((m * v0 * v0) / 2, m * v0 * g, (m * g * g) / 2), tmin: 0, tmax: T, unit: 'J', first: true }, (t) => (m / 2) * (v0 + g * t) ** 2),
        );
      }
      return out;
    }
    case 'circular.centripetal':
    case 'circular.orbit': {
      const { r: rad, T } = s;
      if (!ok(rad, T) || T <= 0) return [];
      const w = (2 * Math.PI) / T;
      return [
        makeSeries({ key: 'x', label: 'x position', expr: `${num(rad)} cos(${num(w)} t)`, tmin: 0, tmax: T, unit: 'm', first: true }, (t) => rad * Math.cos(w * t)),
        makeSeries({ key: 'y', label: 'y position', expr: `${num(rad)} sin(${num(w)} t)`, tmin: 0, tmax: T, unit: 'm', first: true }, (t) => rad * Math.sin(w * t)),
      ];
    }
    case 'rotation.spin': {
      const w0 = s.ω_0;
      const a = s.α;
      const T = s.t;
      if (!ok(w0, a, T) || T <= 0) return [];
      return [
        makeSeries({ key: 'w', label: 'Spin ω', expr: poly(w0, a), tmin: 0, tmax: T, unit: 'rad/s', first: true }, (t) => w0 + a * t),
        makeSeries({ key: 'turn', label: 'Angle turned θ', expr: poly(0, w0, a / 2), tmin: 0, tmax: T, unit: 'rad', first: true }, (t) => w0 * t + (a / 2) * t * t),
      ];
    }
    case 'oscillations.spring':
    case 'oscillations.pendulum': {
      const T = s.T;
      if (!ok(T) || T <= 0) return [];
      const w = (2 * Math.PI) / T;
      const A = r.mode.id === 'spring' && ok(s.A) ? s.A : null;
      const tmax = 2 * T;
      if (A === null) {
        return [makeSeries({ key: 'x', label: 'Position (fraction of the widest swing)', expr: `cos(${num(w)} t)`, tmin: 0, tmax, first: true }, (t) => Math.cos(w * t))];
      }
      return [
        makeSeries({ key: 'x', label: 'Position x', expr: `${num(A)} cos(${num(w)} t)`, tmin: 0, tmax, unit: 'm', first: true }, (t) => A * Math.cos(w * t)),
        makeSeries({ key: 'v', label: 'Velocity v', expr: `${num(-A * w)} sin(${num(w)} t)`, tmin: 0, tmax, unit: 'm/s', first: true }, (t) => -A * w * Math.sin(w * t)),
        makeSeries({ key: 'a', label: 'Acceleration a', expr: `${num(-A * w * w)} cos(${num(w)} t)`, tmin: 0, tmax, unit: 'm/s²' }, (t) => -A * w * w * Math.cos(w * t)),
      ];
    }
    default:
      return [];
  }
}
