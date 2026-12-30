import type { Markup } from '../../math/markup';
import type { Formula } from '../../science/chem/formula';
import { molarMass } from '../../science/chem/formula';
import { knownName, molecularName } from '../../science/chem/compounds';
import { eqn, fail, has, n, num, type Inputs, type KitField } from '../kit';
import { pretty, readFormula, show, type Equation } from './reaction';

/** Shared by the chemistry subjects. */

export const AVOGADRO = 6.022e23;
/** A formula in the middle of some math: upright, with small numbers. */
export const fm = (text: string): Markup => `"${pretty(text)}"`;
/** 18.02: molar masses the way textbooks round them. */
export const gmol = (v: number) => v.toFixed(2);
export const M = (f: Formula) => Number(molarMass(f).toFixed(2));
export const nameOf = (f: Formula): string | null => knownName(f) ?? molecularName(f);
/** Reads a formula box for its preview: the pretty formula, or null while it doesn't read. */
export const readsFormula = (v: string): Markup | null => {
  try { const f = readFormula(v); const name = nameOf(f); return `${fm(f.text)}${name ? `"  (${name})"` : ''}`; } catch { return null; }
};
export const formulaBox = (key: string, label: string, placeholder: string, more: { optional?: boolean; hint?: string } = {}): KitField => ({ kind: 'expr', key, label, placeholder, reads: readsFormula, ...more });

/** A reaction in big letters that wraps between its pieces instead of scrolling. */
export function Reaction({ e, c }: { e: Equation; c: number[] }) {
  const all = [...e.left, ...e.right];
  return (
    <span className="sci-rx">
      {all.map((x, j) => (
        <span key={j}>
          {j === e.left.length ? '→ ' : j ? '+ ' : ''}
          {c[j] > 1 && <b>{c[j]} </b>}
          {show(x, true)}
        </span>
      ))}
    </span>
  );
}

// ─── Boxes with chemistry's own units ──────────────────────────────────

/** Each unit and how it turns into the one the working uses (which is the first). */
export type Units = Record<string, (v: number) => number>;
export const PRESSURE: Units = { atm: (v) => v, kPa: (v) => v / 101.325, mmHg: (v) => v / 760, torr: (v) => v / 760, psi: (v) => v / 14.6959 };
export const LITRES: Units = { L: (v) => v, mL: (v) => v / 1000, 'cm^3': (v) => v / 1000, 'm^3': (v) => v * 1000 };
export const KELVIN: Units = { '°C': (v) => v + 273.15, K: (v) => v, '°F': (v) => ((v - 32) * 5) / 9 + 273.15 };
export const MOLAR: Units = { M: (v) => v, mM: (v) => v / 1000 };
export const unitIn = (i: Inputs, key: string, units: Units) => (i[`${key}U`] in units ? i[`${key}U`] : Object.keys(units)[0]);
/** A box in the working's unit, or null when it's empty. */
export function take(i: Inputs, key: string, units: Units, what: string, opts: Parameters<typeof num>[3] = {}): number | null {
  if (!has(i, key)) return null;
  return units[unitIn(i, key, units)](num(i, key, what, opts));
}
export const unitBox = (key: string, label: string, units: Units, placeholder?: string): KitField => ({ kind: 'unit', key, label, units: Object.keys(units), placeholder });
/** Kelvin from a temperature box, refusing anything below absolute zero. */
export function kelvin(i: Inputs, key: string, what: string): number | null {
  const t = take(i, key, KELVIN, what);
  if (t !== null && t <= 0) fail('That’s at or below absolute zero (−273.15 °C), which is as cold as anything can get.', key);
  return t;
}
/** Back from kelvin into the unit the box is set to. */
export const fromKelvin = (t: number, unit: string) => (unit === '°C' ? t - 273.15 : unit === '°F' ? ((t - 273.15) * 9) / 5 + 32 : t);
export const fromAtm = (p: number, unit: string) => p / PRESSURE[unit](1);
export const fromLitres = (v: number, unit: string) => v / LITRES[unit](1);
/** "1.5 kPa → 0.0148 atm" steps for the boxes that aren't in the working's unit already. */
export function converting(add: (title: string, eq: Markup, note?: string, lesson?: string) => void, i: Inputs, list: { key: string; units: Units; to: string; sym: Markup; value: number | null }[]) {
  const moved = list.filter((x) => x.value !== null && unitIn(i, x.key, x.units) !== x.to);
  if (!moved.length) return;
  add('Get the units right', moved.map((x) => `${x.sym} = ${n(Number(i[x.key]) || 0)} "${unitIn(i, x.key, x.units).replace('^3', '³')}" ${eqn(x.value!)} "${x.to}"`).join(',   '), moved.some((x) => x.to === 'K') ? 'Gas laws need kelvin: add 273.15 to °C.' : undefined, 'units');
}
/** Pressure in atm and liters, as chemistry classes use it. */
export const R_ATM = 0.08206;
