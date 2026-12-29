import type { FormulaSheet } from './sheet.js';

/**
 * Built-in formulas, ready to open in the Formula window and the physics tools.
 * Each is the formulas as written, what every letter means and its usual unit,
 * an optional starting value (g), and the assumptions behind it, said plainly.
 */
export interface FormulaDef {
  id: string;
  name: string;
  topic: 'Motion' | 'Free fall' | 'Projectiles' | 'Forces' | 'Energy' | 'Momentum' | 'Electricity' | 'Matter';
  equations: string[];
  constraints?: string[];
  vars: Record<string, { meaning: string; unit: string; value?: string }>;
  assumptions: string[];
}

const G = { meaning: 'acceleration due to gravity', unit: 'm/s^2', value: '9.8' };
const CONSTANT_A = 'The acceleration stays the same the whole time.';
const NO_AIR = 'No air resistance.';

export const LIBRARY: FormulaDef[] = [
  {
    id: 'suvat-v-t',
    name: 'Velocity after a time',
    topic: 'Motion',
    equations: ['v = v_0 + a t'],
    vars: { v: { meaning: 'final velocity', unit: 'm/s' }, v_0: { meaning: 'starting velocity', unit: 'm/s' }, a: { meaning: 'acceleration', unit: 'm/s^2' }, t: { meaning: 'time', unit: 's' } },
    assumptions: [CONSTANT_A],
  },
  {
    id: 'suvat-d-t',
    name: 'Distance after a time',
    topic: 'Motion',
    equations: ['d = v_0 t + 1/2 a t^2'],
    constraints: ['t >= 0'],
    vars: { d: { meaning: 'displacement', unit: 'm' }, v_0: { meaning: 'starting velocity', unit: 'm/s' }, t: { meaning: 'time', unit: 's' }, a: { meaning: 'acceleration', unit: 'm/s^2' } },
    assumptions: [CONSTANT_A],
  },
  {
    id: 'suvat-v-d',
    name: 'Velocity without the time',
    topic: 'Motion',
    equations: ['v^2 = v_0^2 + 2 a d'],
    constraints: ['v >= 0'],
    vars: { v: { meaning: 'final velocity', unit: 'm/s' }, v_0: { meaning: 'starting velocity', unit: 'm/s' }, a: { meaning: 'acceleration', unit: 'm/s^2' }, d: { meaning: 'displacement', unit: 'm' } },
    assumptions: [CONSTANT_A, 'v ≥ 0 keeps the forward answer. Delete that line if the object ends up moving backward.'],
  },
  {
    id: 'suvat-average',
    name: 'Distance from average velocity',
    topic: 'Motion',
    equations: ['d = 1/2 (v_0 + v) t'],
    vars: { d: { meaning: 'displacement', unit: 'm' }, v_0: { meaning: 'starting velocity', unit: 'm/s' }, v: { meaning: 'final velocity', unit: 'm/s' }, t: { meaning: 'time', unit: 's' } },
    assumptions: [CONSTANT_A],
  },
  {
    id: 'fall-time',
    name: 'Dropped from a height',
    topic: 'Free fall',
    equations: ['h = 1/2 g t^2', 'v = g t'],
    constraints: ['t >= 0'],
    vars: { h: { meaning: 'height it falls', unit: 'm' }, g: G, t: { meaning: 'time to fall', unit: 's' }, v: { meaning: 'speed when it lands', unit: 'm/s' } },
    assumptions: ['Dropped from rest.', NO_AIR],
  },
  {
    id: 'projectile-level',
    name: 'Launched over level ground',
    topic: 'Projectiles',
    equations: ['v_x = v_0 cos(θ)', 'v_y = v_0 sin(θ)', 'T = 2 v_y / g', 'R = v_x T', 'H = v_y^2 / (2 g)'],
    vars: {
      v_0: { meaning: 'launch speed', unit: 'm/s' },
      θ: { meaning: 'launch angle above level', unit: '°' },
      g: G,
      v_x: { meaning: 'sideways velocity (stays the same)', unit: 'm/s' },
      v_y: { meaning: 'starting upward velocity', unit: 'm/s' },
      T: { meaning: 'time in the air', unit: 's' },
      R: { meaning: 'range (how far it lands)', unit: 'm' },
      H: { meaning: 'highest point', unit: 'm' },
    },
    assumptions: ['It lands at the height it was launched from.', NO_AIR],
  },
  {
    id: 'newton-2',
    name: 'Newton’s second law',
    topic: 'Forces',
    equations: ['F = m a'],
    vars: { F: { meaning: 'net force', unit: 'N' }, m: { meaning: 'mass', unit: 'kg' }, a: { meaning: 'acceleration', unit: 'm/s^2' } },
    assumptions: ['F is the net force: every force on the object added up.'],
  },
  {
    id: 'weight',
    name: 'Weight',
    topic: 'Forces',
    equations: ['F_g = m g'],
    vars: { F_g: { meaning: 'weight (force of gravity)', unit: 'N' }, m: { meaning: 'mass', unit: 'kg' }, g: G },
    assumptions: ['Near Earth’s surface.'],
  },
  {
    id: 'kinetic-energy',
    name: 'Kinetic energy',
    topic: 'Energy',
    equations: ['KE = 1/2 m v^2'],
    constraints: ['v >= 0'],
    vars: { KE: { meaning: 'kinetic energy', unit: 'J' }, m: { meaning: 'mass', unit: 'kg' }, v: { meaning: 'speed', unit: 'm/s' } },
    assumptions: ['Speeds well below the speed of light.'],
  },
  {
    id: 'potential-energy',
    name: 'Gravitational potential energy',
    topic: 'Energy',
    equations: ['PE = m g h'],
    vars: { PE: { meaning: 'potential energy', unit: 'J' }, m: { meaning: 'mass', unit: 'kg' }, g: G, h: { meaning: 'height above the zero level', unit: 'm' } },
    assumptions: ['Near Earth’s surface, so g stays the same.'],
  },
  {
    id: 'work',
    name: 'Work',
    topic: 'Energy',
    equations: ['W = F d cos(θ)'],
    vars: { W: { meaning: 'work done', unit: 'J' }, F: { meaning: 'force', unit: 'N' }, d: { meaning: 'distance moved', unit: 'm' }, θ: { meaning: 'angle between force and motion', unit: '°', value: '0' } },
    assumptions: ['The force stays the same the whole way.'],
  },
  {
    id: 'power',
    name: 'Power',
    topic: 'Energy',
    equations: ['P = W / t'],
    vars: { P: { meaning: 'power', unit: 'W' }, W: { meaning: 'work or energy', unit: 'J' }, t: { meaning: 'time', unit: 's' } },
    assumptions: ['P is the average power over that time.'],
  },
  {
    id: 'momentum',
    name: 'Momentum',
    topic: 'Momentum',
    equations: ['p = m v'],
    vars: { p: { meaning: 'momentum', unit: 'kg*m/s' }, m: { meaning: 'mass', unit: 'kg' }, v: { meaning: 'velocity', unit: 'm/s' } },
    assumptions: [],
  },
  {
    id: 'ohm',
    name: 'Ohm’s law',
    topic: 'Electricity',
    equations: ['V = I R'],
    vars: { V: { meaning: 'voltage', unit: 'V' }, I: { meaning: 'current', unit: 'A' }, R: { meaning: 'resistance', unit: 'Ω' } },
    assumptions: ['The resistance stays the same (an ohmic resistor).'],
  },
  {
    id: 'density',
    name: 'Density',
    topic: 'Matter',
    equations: ['ρ = m / V'],
    vars: { ρ: { meaning: 'density', unit: 'kg/m^3' }, m: { meaning: 'mass', unit: 'kg' }, V: { meaning: 'volume', unit: 'm^3' } },
    assumptions: [],
  },
];

export const libraryDef = (id: string) => LIBRARY.find((d) => d.id === id);

/** A built-in formula as a fresh sheet: its lines, each letter's unit (and g's 9.8), nothing to find yet. */
export function sheetFromDef(def: FormulaDef): FormulaSheet {
  return {
    lines: [...def.equations, ...(def.constraints ?? [])].join('\n'),
    values: Object.fromEntries(Object.entries(def.vars).map(([k, v]) => [k, { value: v.value ?? '', unit: v.unit }])),
    find: [],
    sigFigs: 3,
    angle: 'deg',
    meanings: Object.fromEntries(Object.entries(def.vars).map(([k, v]) => [k, v.meaning])),
  };
}
