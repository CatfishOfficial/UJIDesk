import type { Element } from '../elements';
import { commonCharge } from '../bohr';
import { enOf, isMetal, valenceElectrons } from './atoms';
import { anionName, cationName } from './names';
import { formulaOf, subscript } from './formula';

/**
 * Ionic bonding between a metal and a nonmetal: the metal gives its valence
 * electrons away and the nonmetal takes them, until both have full shells.
 * The ions' charges must cancel, which is where the formula comes from.
 */

/** Charges a transition (or post-transition) metal commonly has, most common first. */
const METAL_CHARGES: Record<string, number[]> = {
  Fe: [3, 2], Cu: [2, 1], Co: [2, 3], Ni: [2], Mn: [2, 4, 3], Cr: [3, 2, 6], Zn: [2], Ag: [1], Au: [3, 1], Hg: [2, 1],
  Pb: [2, 4], Sn: [2, 4], Ti: [4, 3], V: [3, 5], Cd: [2], Pt: [2, 4], Sc: [3], Y: [3], Zr: [4], Mo: [6, 4], W: [6], Pd: [2], Bi: [3], Tl: [1, 3],
};

/** The charges a metal can have here: its group's one, or a few common ones. */
export function metalCharges(el: Element): number[] {
  const c = commonCharge(el);
  if (c !== null && c > 0) return [c];
  return METAL_CHARGES[el.symbol] ?? (el.category === 'lanthanide' || el.category === 'actinide' ? [3] : [2, 3]);
}

/** A nonmetal's charge as an anion: −3, −2 or −1 from its group (hydrogen −1 next to a metal: a hydride). */
export function anionCharge(el: Element): number | null {
  if (el.z === 1) return -1;
  const c = commonCharge(el);
  return c !== null && c < 0 ? c : null;
}

export const isIonicPair = (a: Element, b: Element) => isMetal(a) !== isMetal(b);

export interface IonicResult {
  cation: Element;
  anion: Element;
  /** e.g. +3 and −2 for Al₂O₃. */
  cationCharge: number;
  anionCharge: number;
  cationCount: number;
  anionCount: number;
  /** Charges the student can choose between (transition metals), when there's more than one. */
  choices: number[];
  formula: string;
  /** With subscripts: Al₂O₃. */
  pretty: string;
  name: string;
  deltaEN: number | null;
  /** Valence electrons each atom starts with (the metal's are what it gives away). */
  metalValence: number;
  nonmetalValence: number;
  steps: string[];
}

const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);
const plus = (c: number) => (c > 0 ? `+${c}` : `−${-c}`);
const times = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

/**
 * The ionic compound of a metal and a nonmetal. `charge` picks the metal's
 * charge when it has several; `counts` (from a typed formula like FeCl3)
 * works the metal's charge out instead.
 */
export function ionicCompound(a: Element, b: Element, opts: { charge?: number; counts?: [number, number] } = {}): IonicResult | { error: string } {
  if (!isIonicPair(a, b)) return { error: 'Ionic bonds form between a metal and a nonmetal.' };
  const metal = isMetal(a) ? a : b;
  const nonmetal = metal === a ? b : a;
  const q = anionCharge(nonmetal);
  if (q === null) return { error: `${nonmetal.name} doesn’t usually form a simple ion, so this isn’t a simple ionic compound.` };
  const choices = metalCharges(metal);
  let p = opts.charge && choices.includes(opts.charge) ? opts.charge : choices[0];
  if (opts.counts) {
    // FeCl3: three chloride ions (−1 each) need iron to be +3.
    const [mCount, nCount] = metal === a ? opts.counts : [opts.counts[1], opts.counts[0]];
    const need = (-q * nCount) / mCount;
    if (!Number.isInteger(need) || need < 1 || need > 7) return { error: `The charges in that formula don’t balance: ${nCount} ${nonmetal.symbol} at ${plus(q)} each would need ${metal.symbol} at ${plus(Math.round(need * 100) / 100)}.` };
    if (!choices.includes(need) && metalCharges(metal).length === 1) return { error: `${metal.name} is always ${plus(choices[0])}, so the formula would be different.` };
    p = need;
  }
  const g = gcd(p, -q);
  const cationCount = -q / g;
  const anionCount = p / g;
  const formula = formulaOf([
    [metal, cationCount],
    [nonmetal, anionCount],
  ]);
  const enM = enOf(metal);
  const enN = enOf(nonmetal);
  const mv = valenceElectrons(metal) ?? p;
  const nv = valenceElectrons(nonmetal) ?? 8 + q;
  const ion = (el: Element, c: number) => `${el.symbol}${c === 1 ? '⁺' : c === -1 ? '⁻' : `${Math.abs(c)}${c > 0 ? '⁺' : '⁻'}`.replace(/\d/g, (d) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[Number(d)])}`;
  const steps = [
    `${metal.name} is a metal: it gives away ${times(p, 'electron')} to become ${ion(metal, p)}.`,
    `${nonmetal.name} is a nonmetal with ${nv} valence electrons: it takes ${times(-q, 'electron')} to fill its shell, becoming ${ion(nonmetal, q)}.`,
    cationCount === 1 && anionCount === 1
      ? `The charges cancel one to one (${plus(p)} and ${plus(q)}), so it’s ${formula}.`
      : `Cross the charges over: ${cationCount} ${metal.symbol} (${plus(p * cationCount)} in all) balance ${anionCount} ${nonmetal.symbol} (${plus(q * anionCount)} in all), so it’s ${formula}.`,
  ];
  return {
    cation: metal,
    anion: nonmetal,
    cationCharge: p,
    anionCharge: q,
    cationCount,
    anionCount,
    choices: choices.length > 1 ? choices : [],
    formula,
    pretty: subscript(formula),
    name: `${cationName(metal, p)} ${anionName(nonmetal)}`,
    deltaEN: enM !== null && enN !== null ? Math.round((enN - enM) * 100) / 100 : null,
    metalValence: mv,
    nonmetalValence: nv,
    steps,
  };
}
