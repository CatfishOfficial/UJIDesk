import { dimEq, parseUnit, type Unit } from '../math/formula/units';

/**
 * Units as linked windows write them. The formula engine doesn't know M
 * (molar), because in a formula M is usually a mass, so it's read here.
 */
const ALSO: Record<string, string> = { M: 'mol/L', mM: 'mmol/L', 'µM': 'µmol/L', 'M⁻¹cm⁻¹': 'L/(mol·cm)', hr: 'h', years: 'yr' };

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
