import { dimEq, parseUnit, type Unit } from '../math/formula/units';
import { wordTable } from '../state/wordTable';

/**
 * Units as linked windows write them. The formula engine doesn't know M
 * (molar), because in a formula M is usually a mass, so it's read here.
 */
const ALSO = wordTable<string>({ M: 'mol/L', mM: 'mmol/L', 'µM': 'µmol/L', 'M⁻¹cm⁻¹': 'L/(mol·cm)', hr: 'h', years: 'yr' });

/** The same unit, as the Formula window writes it. */
export const engineUnit = (text: string) => ALSO[text] ?? text;

const known = new Map<string, Unit | null>();

/** A unit linked values can be matched and converted by, or null when it isn't one ("i", "a²b³"). */
export function linkUnit(text: string): Unit | null {
  const t = text.trim();
  let u = known.get(t);
  if (u === undefined) {
    try {
      u = t ? parseUnit(engineUnit(t)) : null;
    } catch {
      u = null;
    }
    known.set(t, u);
  }
  return u;
}

/** A torque in N·m comes out in the same units as energy, but it isn't any. */
const torque = (t: string) => /^N[ ·*]m$/.test(t.trim());

/** Whether two units measure the same kind of thing. Two plain numbers do too. */
export function sameKind(a?: string | null, b?: string | null): boolean {
  if (!a || !b) return !a && !b;
  const [u, v] = [linkUnit(a), linkUnit(b)];
  return !!u && !!v && dimEq(u.dim, v.dim) && !!u.angle === !!v.angle && torque(a) === torque(b);
}

const inSI = (v: number, unit?: string) => {
  const u = unit ? linkUnit(unit) : null;
  return u ? v * u.factor + (u.offset ?? 0) : v;
};
/**
 * The same amount, give or take the rounding in a written answer. 7.5 cm isn't
 * 7.5 km, and 1% isn't 1 atm. A number written without its unit still counts,
 * and so does a reaction's heat, which is written in kJ and in kJ/mol.
 */
export function sameAmount(a: { value: number; unit?: string }, b: { value: number; unit?: string }): boolean {
  const [u, v] = [a.unit, b.unit].map((t) => t?.replace(/\/mol$/, ''));
  if (u && v && !sameKind(u, v)) return false;
  const [x, y] = u && v ? [inSI(a.value, u), inSI(b.value, v)] : [a.value, b.value];
  // cos 90° is 6e−17 to a computer, and 0 on the page.
  if (x === 0 || y === 0) return Math.abs(x - y) < 1e-12;
  return Math.abs(x - y) <= 0.006 * Math.max(Math.abs(x), Math.abs(y));
}
