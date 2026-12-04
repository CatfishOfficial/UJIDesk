import { groundState, solveElectrons, speciesLabel, type Subshell } from './electrons';
import { blockOf, elementByZ, type Element } from './elements';

/**
 * The Bohr model's numbers: electrons per shell (from the real ground state,
 * so chromium's 2, 8, 13, 1 comes out right), and the nucleus.
 */

/** Electrons in shell 1, 2, 3… for a set of subshells. */
const byShell = (subs: Subshell[]): number[] => {
  const out: number[] = [];
  for (const s of subs) out[s.n - 1] = (out[s.n - 1] ?? 0) + s.e;
  return Array.from({ length: out.length }, (_, k) => out[k] ?? 0);
};

/** Electrons in shell 1, 2, 3… for a neutral atom. */
export const shellCounts = (z: number): number[] => byShell(groundState(z));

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

export interface IonFacts extends AtomFacts {
  charge: number;
  /** "Na⁺", "Cl⁻", "Fe³⁺", or just the symbol when neutral. */
  label: string;
  /** The noble gas it now matches, if any (Na⁺ is like neon). */
  likeNoble: Element | null;
}

/**
 * An atom or ion: a cation loses its outermost electrons first (transition
 * metals lose 4s before 3d), an anion's extra electrons fill its outer shell.
 * Null when the charge can't be (no electrons left, or past ±8).
 */
export function ionFacts(z: number, charge: number): IonFacts | null {
  const base = atomFacts(z);
  if (!base) return null;
  if (!charge) return { ...base, charge: 0, label: base.el.symbol, likeNoble: null };
  const r = solveElectrons(base.el, charge);
  if (r.kind !== 'ok') return null;
  const shells = byShell(r.config);
  return { ...base, electrons: r.electrons, shells, outer: shells[shells.length - 1] ?? 0, charge, label: speciesLabel(base.el, charge), likeNoble: r.isoelectronic };
}

/**
 * Valence electrons, the ones that take part in bonding. Main-group atoms:
 * the outer shell. Transition and inner-transition metals: the outer s
 * electrons (their d electrons can join in too, which is why they have
 * several charges).
 */
export function valenceOf(el: Element): { count: number; note?: string } {
  const shells = shellCounts(el.z);
  const outer = shells[shells.length - 1] ?? 0;
  const block = blockOf(el);
  if (block === 'd' || block === 'f') return { count: outer, note: `in the outer shell; its ${block === 'd' ? 'd' : 'f'} electrons can take part too` };
  return { count: outer };
}

/**
 * The charge an element's ion usually has, from its group: 1 → +1, 2 → +2,
 * 13 → +3, 15 → −3, 16 → −2, 17 → −1, noble gases 0. Transition metals have
 * several, so null (hydrogen too: H⁺ or H⁻). Carbon and silicon rarely form ions.
 */
export function commonCharge(el: Element): number | null {
  if (el.z === 1) return null;
  const g = el.group;
  if (g === 1) return 1;
  if (g === 2) return 2;
  if (g === 13) return el.symbol === 'B' ? null : 3;
  if (g === 15) return el.period <= 3 ? -3 : null;
  if (g === 16) return el.period <= 4 ? -2 : null;
  if (g === 17) return el.period <= 5 ? -1 : null;
  if (g === 18) return 0;
  return null;
}
