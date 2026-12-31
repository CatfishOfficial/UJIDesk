import { wordTable } from '../../state/wordTable';

/**
 * Units for the formula engine: every quantity is a number in SI base units
 * plus its dimension, the powers of metre, kilogram, second, ampere, kelvin,
 * mole and candela. That lets the engine check that a formula's units agree
 * (you can't add metres to seconds) and convert answers to any unit a student
 * asks for. Pure and import-free, so api/ can run it as a plain ES module.
 *
 * Angles count as dimensionless, as in SI, but values typed in degrees or
 * radians are marked as angles so trig reads them right and answers can be
 * shown back in degrees.
 */

/** Powers of m, kg, s, A, K, mol, cd. Halves are allowed (a square root of m²/s² is m/s). */
export type Dim = readonly number[];

export const BASE_SYMBOLS = ['m', 'kg', 's', 'A', 'K', 'mol', 'cd'] as const;
export const NONE: Dim = [0, 0, 0, 0, 0, 0, 0];

export interface Quantity {
  /** The value in SI base units (radians for angles). */
  v: number;
  dim: Dim;
  /** Typed in (or worked out as) an angle. */
  angle?: boolean;
}

export class UnitError extends Error {}

const dim = (m = 0, kg = 0, s = 0, A = 0, K = 0, mol = 0, cd = 0): Dim => [m, kg, s, A, K, mol, cd];
export const dimMul = (a: Dim, b: Dim): Dim => a.map((x, i) => round(x + b[i]));
export const dimDiv = (a: Dim, b: Dim): Dim => a.map((x, i) => round(x - b[i]));
export const dimPow = (a: Dim, p: number): Dim => a.map((x) => round(x * p));
export const dimEq = (a: Dim, b: Dim) => a.every((x, i) => Math.abs(x - b[i]) < 1e-9);
export const isNone = (a: Dim) => dimEq(a, NONE);
/** Keeps 1/2 + 1/2 from turning into 0.9999999. */
const round = (x: number) => Math.round(x * 1e9) / 1e9;

interface UnitDef {
  factor: number;
  dim: Dim;
  /** For °C and °F: added after scaling, so they only make sense on their own. */
  offset?: number;
  angle?: boolean;
  /** How it's written in answers. */
  label: string;
  /** Takes SI prefixes (km, mN, µA…). */
  prefix?: boolean;
}

const LENGTH = dim(1);
const MASS = dim(0, 1);
const TIME = dim(0, 0, 1);
const FORCE = dim(1, 1, -2);
const ENERGY = dim(2, 1, -2);
const POWER = dim(2, 1, -3);
const CHARGE = dim(0, 0, 1, 1);
const VOLTS = dim(2, 1, -3, -1);

const UNITS = wordTable<UnitDef>({});
const def = (names: string[], u: Omit<UnitDef, 'label'> & { label?: string }) => {
  for (const n of names) UNITS[n] = { ...u, label: u.label ?? names[0] };
};

// Base units, and grams (so kg is k + g).
def(['m', 'meter', 'meters', 'metre', 'metres'], { factor: 1, dim: LENGTH, prefix: true, label: 'm' });
def(['g', 'gram', 'grams'], { factor: 1e-3, dim: MASS, prefix: true, label: 'g' });
def(['s', 'sec', 'secs', 'second', 'seconds'], { factor: 1, dim: TIME, prefix: true, label: 's' });
def(['A', 'amp', 'amps', 'ampere', 'amperes'], { factor: 1, dim: dim(0, 0, 0, 1), prefix: true, label: 'A' });
def(['K', 'kelvin'], { factor: 1, dim: dim(0, 0, 0, 0, 1), label: 'K' });
def(['mol', 'mole', 'moles'], { factor: 1, dim: dim(0, 0, 0, 0, 0, 1), prefix: true, label: 'mol' });
def(['cd', 'candela'], { factor: 1, dim: dim(0, 0, 0, 0, 0, 0, 1), label: 'cd' });
// Named SI units.
def(['N', 'newton', 'newtons'], { factor: 1, dim: FORCE, prefix: true, label: 'N' });
def(['J', 'joule', 'joules'], { factor: 1, dim: ENERGY, prefix: true, label: 'J' });
def(['W', 'watt', 'watts'], { factor: 1, dim: POWER, prefix: true, label: 'W' });
def(['Pa', 'pascal', 'pascals'], { factor: 1, dim: dim(-1, 1, -2), prefix: true, label: 'Pa' });
def(['Hz', 'hertz'], { factor: 1, dim: dim(0, 0, -1), prefix: true, label: 'Hz' });
def(['C', 'coulomb', 'coulombs'], { factor: 1, dim: CHARGE, prefix: true, label: 'C' });
def(['V', 'volt', 'volts'], { factor: 1, dim: VOLTS, prefix: true, label: 'V' });
def(['Ω', 'ohm', 'ohms'], { factor: 1, dim: dim(2, 1, -3, -2), prefix: true, label: 'Ω' });
def(['L', 'l', 'liter', 'liters', 'litre', 'litres'], { factor: 1e-3, dim: dim(3), prefix: true, label: 'L' });
def(['gal', 'gallon', 'gallons'], { factor: 3.785411784e-3, dim: dim(3), label: 'gal' });
def(['qt', 'quart', 'quarts'], { factor: 9.46352946e-4, dim: dim(3), label: 'qt' });
def(['pint', 'pints'], { factor: 4.73176473e-4, dim: dim(3), label: 'pint' });
def(['cup', 'cups'], { factor: 2.365882365e-4, dim: dim(3), label: 'cup' });
def(['eV'], { factor: 1.602176634e-19, dim: ENERGY, prefix: true, label: 'eV' });
// Electricity and magnetism. H (henry) lists its prefixes, so "pH" never reads as picohenry.
const TESLA = dim(0, 1, -2, -1);
const FARAD = dim(-2, -1, 4, 2);
const HENRY = dim(2, 1, -2, -2);
const WEBER = dim(2, 1, -2, -1);
def(['T', 'tesla', 'teslas'], { factor: 1, dim: TESLA, prefix: true, label: 'T' });
def(['F', 'farad', 'farads'], { factor: 1, dim: FARAD, prefix: true, label: 'F' });
def(['Wb', 'weber', 'webers'], { factor: 1, dim: WEBER, prefix: true, label: 'Wb' });
def(['H', 'henry', 'henries', 'henrys'], { factor: 1, dim: HENRY, label: 'H' });
def(['mH'], { factor: 1e-3, dim: HENRY, label: 'mH' });
def(['µH', 'μH', 'uH'], { factor: 1e-6, dim: HENRY, label: 'µH' });
// Everyday units.
def(['min', 'mins', 'minute', 'minutes'], { factor: 60, dim: TIME, label: 'min' });
def(['h', 'hr', 'hrs', 'hour', 'hours'], { factor: 3600, dim: TIME, label: 'h' });
def(['day', 'days'], { factor: 86400, dim: TIME, label: 'day' });
def(['wk', 'week', 'weeks'], { factor: 7 * 86400, dim: TIME, label: 'week' });
def(['yr', 'year', 'years'], { factor: 365.25 * 86400, dim: TIME, label: 'yr' });
def(['in', 'inch', 'inches'], { factor: 0.0254, dim: LENGTH, label: 'in' });
def(['ft', 'foot', 'feet'], { factor: 0.3048, dim: LENGTH, label: 'ft' });
def(['yd', 'yard', 'yards'], { factor: 0.9144, dim: LENGTH, label: 'yd' });
def(['mi', 'mile', 'miles'], { factor: 1609.344, dim: LENGTH, label: 'mi' });
def(['mph'], { factor: 1609.344 / 3600, dim: dim(1, 0, -1), label: 'mph' });
def(['lb', 'lbs', 'pound', 'pounds'], { factor: 0.45359237, dim: MASS, label: 'lb' });
def(['oz', 'ounce', 'ounces'], { factor: 0.028349523125, dim: MASS, label: 'oz' });
def(['lbf'], { factor: 4.4482216152605, dim: FORCE, label: 'lbf' });
def(['atm'], { factor: 101325, dim: dim(-1, 1, -2), label: 'atm' });
def(['bar'], { factor: 1e5, dim: dim(-1, 1, -2), label: 'bar' });
def(['mmHg', 'torr', 'Torr'], { factor: 101325 / 760, dim: dim(-1, 1, -2), label: 'mmHg' });
def(['cal', 'calorie', 'calories'], { factor: 4.184, dim: ENERGY, prefix: true, label: 'cal' });
def(['kWh'], { factor: 3.6e6, dim: ENERGY, label: 'kWh' });
def(['hp', 'horsepower'], { factor: 745.69987158227, dim: POWER, label: 'hp' });
// Angles: dimensionless, kept in radians.
def(['rad', 'radian', 'radians'], { factor: 1, dim: NONE, angle: true, label: 'rad' });
def(['°', 'deg', 'degree', 'degrees'], { factor: Math.PI / 180, dim: NONE, angle: true, label: '°' });
def(['rev', 'revolution', 'revolutions', 'rotation', 'rotations'], { factor: 2 * Math.PI, dim: NONE, angle: true, label: 'rev' });
def(['rpm'], { factor: (2 * Math.PI) / 60, dim: dim(0, 0, -1), label: 'rpm' });
// Temperatures with an offset: only on their own ("20 °C"), never inside another unit.
def(['°C', 'degC', 'celsius'], { factor: 1, offset: 273.15, dim: dim(0, 0, 0, 0, 1), label: '°C' });
def(['°F', 'degF', 'fahrenheit'], { factor: 5 / 9, offset: 273.15 - (32 * 5) / 9, dim: dim(0, 0, 0, 0, 1), label: '°F' });
def(['%', 'percent'], { factor: 0.01, dim: NONE, label: '%' });

const PREFIXES: Record<string, number> = { T: 1e12, G: 1e9, M: 1e6, k: 1e3, h: 1e2, c: 1e-2, m: 1e-3, µ: 1e-6, μ: 1e-6, u: 1e-6, n: 1e-9, p: 1e-12 };

/** One unit name, with an SI prefix if it takes one: km, mA, µF… */
function lookup(name: string): UnitDef | null {
  if (UNITS[name]) return UNITS[name];
  for (const [p, f] of Object.entries(PREFIXES)) {
    if (name.startsWith(p) && name.length > p.length) {
      const base = UNITS[name.slice(p.length)];
      // Only short symbols take prefixes: "km", not "kmeters".
      if (base?.prefix && name.slice(p.length) === base.label) return { ...base, factor: base.factor * f, label: name };
    }
  }
  return null;
}

/** A parsed unit: the factor to SI, its dimension, and how to write it. */
export interface Unit {
  factor: number;
  dim: Dim;
  offset?: number;
  angle?: boolean;
  label: string;
}

const SUPERS: Record<string, string> = { '⁰': '0', '¹': '1', '²': '2', '³': '3', '⁴': '4', '⁵': '5', '⁶': '6', '⁷': '7', '⁸': '8', '⁹': '9', '⁻': '-' };

/** Whether a word is a unit name on its own (m, km, s…), for telling 2m (metres) from 2·m (mass). */
export const isUnitName = (word: string) => lookup(word) !== null;

/**
 * Reads a unit like "m/s^2", "kg·m/s²", "km/h", "N m", "1/s", "kg/(m·s^2)" or
 * "°C". Throws a UnitError with a sentence a student can act on.
 */
export function parseUnit(src: string): Unit {
  const s = src
    .trim()
    .replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹⁻]+/g, (m) => `^${[...m].map((c) => SUPERS[c]).join('')}`)
    .replace(/[·⋅×*]/g, ' ')
    .replace(/\s*\/\s*/g, '/')
    .replace(/\s*\^\s*/g, '^')
    .replace(/\s+/g, ' ');
  if (!s) throw new UnitError('That unit is empty.');
  // Offset temperatures only stand alone.
  const whole = lookup(s.replace(/\s/g, ''));
  if (whole?.offset !== undefined) return { factor: whole.factor, dim: whole.dim, offset: whole.offset, label: whole.label };
  let i = 0;
  const peek = () => s[i];
  const group = (): Unit => {
    let u: Unit = { factor: 1, dim: NONE, label: '' };
    let first = true;
    for (;;) {
      while (peek() === ' ') i++;
      if (i >= s.length || peek() === ')') break;
      let divide = false;
      if (peek() === '/') {
        divide = true;
        i++;
      } else if (!first && s[i - 1] !== ' ' && peek() !== '(') {
        throw new UnitError(`I can't read the unit "${src}".`);
      }
      const f = factor();
      u = divide ? divUnit(u, f) : mulUnit(u, f);
      first = false;
    }
    return u;
  };
  const factor = (): Unit => {
    let base: Unit;
    if (peek() === '(') {
      i++;
      base = group();
      if (peek() !== ')') throw new UnitError(`A bracket in "${src}" is never closed.`);
      i++;
    } else if (peek() === '1' && (s[i + 1] === '/' || i + 1 === s.length)) {
      i++;
      base = { factor: 1, dim: NONE, label: '' };
    } else {
      const m = /^[A-Za-zµμΩ°%]+/.exec(s.slice(i));
      if (!m) throw new UnitError(`I can't read the unit "${src}".`);
      const d = lookup(m[0]);
      if (!d) throw new UnitError(`I don't know the unit "${m[0]}".`);
      if (d.offset !== undefined) throw new UnitError(`${d.label} only works on its own. For a rate, use K (a change of 1 K is a change of 1 °C).`);
      i += m[0].length;
      base = { factor: d.factor, dim: d.dim, angle: d.angle, label: d.label };
    }
    if (peek() === '^') {
      i++;
      const m = /^(?:\((-?\d+(?:\.\d+)?)\)|(-?\d+(?:\.\d+)?))/.exec(s.slice(i));
      if (!m) throw new UnitError(`The power in "${src}" should be a number, like m^2.`);
      i += m[0].length;
      const p = Number(m[1] ?? m[2]);
      base = { factor: base.factor ** p, dim: dimPow(base.dim, p), label: base.label, angle: base.angle && p === 1 };
    }
    return base;
  };
  const u = group();
  if (i < s.length) throw new UnitError(`I can't read the unit "${src}".`);
  // The label as it reads in answers: "m/s²", "kg·m".
  const label = s.replace(/ /g, '·').replace(/\^(?:\((-?\d+)\)|(-?\d+))/g, (_, a?: string, b?: string) => [...(a ?? b)!].map((c) => SUP_OUT[c]).join(''));
  return { ...u, label };
}

const mulUnit = (a: Unit, b: Unit): Unit => ({ factor: a.factor * b.factor, dim: dimMul(a.dim, b.dim), label: '', angle: (a.angle || b.angle) && isNone(dimMul(a.dim, b.dim)) });
const divUnit = (a: Unit, b: Unit): Unit => ({ factor: a.factor / b.factor, dim: dimDiv(a.dim, b.dim), label: '' });

/** A typed value in a unit, as SI. */
export function toSI(value: number, u: Unit): Quantity {
  return { v: value * u.factor + (u.offset ?? 0), dim: u.dim, angle: u.angle };
}

/** An SI quantity in a unit (which must have the same dimension). */
export function fromSI(q: Quantity, u: Unit): number {
  if (!dimEq(q.dim, u.dim)) throw new UnitError(`Can't show ${formatDim(q.dim) || 'a plain number'} in ${u.label}.`);
  return (q.v - (u.offset ?? 0)) / u.factor;
}

/** Names for the dimensions students meet, so answers read N rather than kg·m/s². */
const NAMED: { dim: Dim; label: string }[] = [
  { dim: FORCE, label: 'N' },
  { dim: ENERGY, label: 'J' },
  { dim: POWER, label: 'W' },
  { dim: dim(-1, 1, -2), label: 'Pa' },
  { dim: CHARGE, label: 'C' },
  { dim: VOLTS, label: 'V' },
  { dim: dim(2, 1, -3, -2), label: 'Ω' },
  { dim: TESLA, label: 'T' },
  { dim: FARAD, label: 'F' },
  { dim: HENRY, label: 'H' },
  { dim: WEBER, label: 'Wb' },
  { dim: dim(1, 1, -3, -1), label: 'N/C' },
  // Halfway results in the working, so they don't come out as a pile of base units.
  { dim: dim(3, 1, -2), label: 'N·m²' },
  { dim: dim(0, 1, -3), label: 'W/m²' },
  { dim: dim(3, 1, -4, -2), label: 'N·m²/C²' },
  { dim: dim(-1, -1, 4, 2), label: 'F·m' },
  { dim: dim(-3, -1, 4, 2), label: 'F/m' },
  { dim: dim(3, 1, -3, -1), label: 'V·m' },
  { dim: dim(1, 1, -2, -1), label: 'T·m' },
  { dim: dim(1, 1, -2, -2), label: 'T·m/A' },
  { dim: dim(3, 1, -3, -2), label: 'Ω·m' },
  { dim: dim(0, 1, -2), label: 'N/m' },
  { dim: dim(4, 2, -6, -2), label: 'V²' },
  { dim: dim(0, 0, 2, 2), label: 'C²' },
  { dim: dim(-2, 0, 1, 1), label: 'C/m²' },
  { dim: dim(0, -1, 1, 1), label: 'C/kg' },
  { dim: dim(2, 1, -2, 0, -1), label: 'J/K' },
  { dim: dim(2, 0, -2, 0, -1), label: 'J/(kg·K)' },
  { dim: dim(2, 1, -2, 0, -1, -1), label: 'J/(mol·K)' },
  { dim: dim(2, 1, -2, 0, 0, -1), label: 'J/mol' },
  { dim: dim(1, 1, -3, 0, -1), label: 'W/(m·K)' },
  { dim: dim(2, 1, -3, 0, -1), label: 'W/K' },
  { dim: dim(3, -1, -2), label: 'N·m²/kg²' },
  { dim: dim(1, 0, -1), label: 'm/s' },
  { dim: dim(1, 0, -2), label: 'm/s²' },
  { dim: dim(1, 1, -1), label: 'kg·m/s' },
  { dim: dim(-3, 1), label: 'kg/m³' },
  { dim: dim(0, 0, -1), label: '1/s' },
];

const SUP_OUT: Record<string, string> = { '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹', '-': '⁻', '.': '·' };
const power = (p: number) => (p === 1 ? '' : Number.isInteger(p) ? [...String(p)].map((c) => SUP_OUT[c]).join('') : `^(${p})`);

/** The SI unit for a dimension, as plain text: "N", "m/s²", "kg·m²", "" for none. */
export function formatDim(d: Dim): string {
  const named = NAMED.find((n) => dimEq(n.dim, d));
  if (named) return named.label;
  const top: string[] = [];
  const bottom: string[] = [];
  d.forEach((p, i) => {
    if (p > 0) top.push(`${BASE_SYMBOLS[i]}${power(p)}`);
    if (p < 0) bottom.push(`${BASE_SYMBOLS[i]}${power(-p)}`);
  });
  if (!top.length && !bottom.length) return '';
  const t = top.join('·') || '1';
  return bottom.length ? `${t}/${bottom.length > 1 ? `(${bottom.join('·')})` : bottom[0]}` : t;
}
