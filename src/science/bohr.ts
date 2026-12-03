import { groundState } from './electrons';
import { elementByZ, type Element } from './elements';

/**
 * The Bohr model's numbers: electrons per shell (from the real ground state,
 * so chromium's 2, 8, 13, 1 comes out right), and the nucleus.
 */

/** Electrons in shell 1, 2, 3… for a neutral atom. */
export function shellCounts(z: number): number[] {
  const out: number[] = [];
  for (const s of groundState(z)) out[s.n - 1] = (out[s.n - 1] ?? 0) + s.e;
  return Array.from({ length: out.length }, (_, k) => out[k] ?? 0);
}

/** Neutrons in the most common (or longest-lived) isotope: mass number − protons. */
export const neutronsOf = (el: Element) => Math.max(0, Math.round(el.mass) - el.z);

export interface AtomFacts {
  el: Element;
  protons: number;
  neutrons: number;
  electrons: number;
  shells: number[];
  /** Electrons in the outermost shell. */
  outer: number;
}

export function atomFacts(z: number): AtomFacts | null {
  const el = elementByZ(z);
  if (!el) return null;
  const shells = shellCounts(z);
  return { el, protons: z, neutrons: neutronsOf(el), electrons: z, shells, outer: shells[shells.length - 1] ?? 0 };
}
