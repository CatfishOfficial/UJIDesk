import type { Element } from '../elements';
import { trendValue } from '../trends';

/** Facts about an element that bonding needs. */

const METALS = new Set(['alkali', 'alkaline', 'transition', 'post', 'lanthanide', 'actinide']);

/** Metals give electrons away; nonmetals and metalloids share or take them. */
export const isMetal = (el: Element) => METALS.has(el.category);

/** Pauling electronegativity, or null (helium, neon, argon have none). */
export const enOf = (el: Element): number | null => trendValue('en', el);

/** Valence electrons of a main-group atom: group 1 → 1, … 13 → 3, … 18 → 8 (helium 2). */
export function valenceElectrons(el: Element): number | null {
  const g = el.group;
  if (el.z === 2) return 2;
  if (g === 1 || g === 2) return g;
  if (g !== null && g >= 13) return g - 10;
  return null;
}

/** The number of bonds an atom usually makes: H and halogens 1, O and S 2, N and P 3, C and Si 4, B 3. */
export function usualBonds(el: Element): number {
  const v = valenceElectrons(el);
  if (el.z === 1) return 1;
  if (v === null) return 0;
  if (v <= 4) return v;
  return 8 - v;
}

/** May hold more than 8 electrons around it (period 3 and below: SF₆, PCl₅, XeF₄). */
export const canExpand = (el: Element) => el.period >= 3 && el.group !== null && el.group >= 13;

/** Happy with fewer than 8 (BF₃, BeCl₂): boron, beryllium, aluminium. */
export const fineWithFewer = (el: Element) => ['B', 'Be', 'Al'].includes(el.symbol);

/** Electrons an atom wants around it: 2 for hydrogen (and helium), 8 otherwise. */
export const fullShell = (el: Element) => (el.z <= 2 ? 2 : 8);
