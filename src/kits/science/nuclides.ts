import { BY_SYMBOL, elementByZ, findElement, type Element } from '../../science/elements';
import { fail } from '../kit';
import { wordTable } from '../../state/wordTable';

/** Atoms by mass number, with the masses nuclear energy is worked out from. */

/** Masses of whole atoms (electrons included), in u. */
const MASS: Record<string, number> = {
  'H-1': 1.007825, 'H-2': 2.014102, 'H-3': 3.016049, 'He-3': 3.016029, 'He-4': 4.002603, 'Li-6': 6.015123, 'Li-7': 7.016003, 'Be-7': 7.016929, 'Be-8': 8.005305, 'Be-9': 9.012183, 'B-10': 10.012937, 'B-11': 11.009305, 'C-12': 12, 'C-13': 13.003355, 'C-14': 14.003242, 'N-13': 13.005739, 'N-14': 14.003074, 'N-15': 15.000109, 'O-15': 15.003066, 'O-16': 15.994915, 'O-17': 16.999132, 'O-18': 17.99916, 'F-18': 18.000937, 'F-19': 18.998403, 'Ne-20': 19.99244, 'Na-22': 21.994437, 'Na-23': 22.989769, 'Mg-24': 23.985042, 'Al-27': 26.981538, 'Si-28': 27.976927, 'P-30': 29.978314, 'P-31': 30.973762, 'P-32': 31.973908, 'S-32': 31.972071, 'Cl-35': 34.968853, 'Cl-37': 36.965903, 'Ar-40': 39.962383, 'K-39': 38.963706, 'K-40': 39.963998, 'Ca-40': 39.962591,
  'Fe-54': 53.939609, 'Fe-56': 55.934936, 'Co-59': 58.933194, 'Co-60': 59.933816, 'Ni-58': 57.935342, 'Ni-60': 59.930785, 'Ni-62': 61.928345, 'Cu-63': 62.929597, 'Cu-65': 64.92779, 'Zn-64': 63.929142, 'Kr-92': 91.926156, 'Sr-88': 87.905612, 'Sr-90': 89.90773, 'Sr-94': 93.915361, 'Ag-107': 106.905092, 'Sn-120': 119.902202, 'I-127': 126.904472, 'I-131': 130.906126, 'Xe-131': 130.905084, 'Xe-140': 139.921646, 'Cs-137': 136.907089, 'Ba-137': 136.905827, 'Ba-141': 140.914403, 'Ba-144': 143.922955,
  'Au-197': 196.96657, 'Pb-206': 205.974466, 'Pb-207': 206.975897, 'Pb-208': 207.976652, 'Bi-209': 208.980399, 'Po-210': 209.982874, 'Po-218': 218.008972, 'Rn-222': 222.017578, 'Ra-226': 226.02541, 'Th-232': 232.038056, 'Th-234': 234.043601, 'U-233': 233.039636, 'U-234': 234.040952, 'U-235': 235.04393, 'U-238': 238.050788, 'Pu-239': 239.052164, 'Am-241': 241.056829, 'Np-237': 237.048174,
};
export const NUCLIDES = Object.entries(MASS).map(([k, m]) => { const [s, a] = k.split('-'); return { el: BY_SYMBOL[s.toLowerCase()], A: Number(a), m }; });
export const [M_N, M_H, M_E] = [1.008665, 1.007825, 0.000549];
/** MeV in one u of mass. */
export const MEV = 931.5;

export interface Nuclide { /** "Fe-56", "n", "β⁻". */ name: string; Z: number; A: number; el: Element | null; mass: number | null }
const SUP = '⁰¹²³⁴⁵⁶⁷⁸⁹';
/** ⁵⁶Fe */
export const isotope = (x: Nuclide) => (x.el ? `${[...String(x.A)].map((d) => SUP[Number(d)]).join('')}${x.el.symbol}` : x.name);
const SPECIAL: [RegExp, Nuclide][] = [
  [/^(?:n|neutrons?|1n|n-?1|0-?1?n)$/i, { name: 'n', Z: 0, A: 1, el: null, mass: M_N }],
  [/^(?:p|protons?|h\+)$/i, { name: 'p', Z: 1, A: 1, el: null, mass: M_H }],
  [/^(?:e-|β-|b-|beta-?|electrons?)$/i, { name: 'β⁻', Z: -1, A: 0, el: null, mass: 0 }],
  // The atoms' masses count their electrons, so a positron has to pay for two.
  [/^(?:e\+|β\+|positrons?)$/i, { name: 'β⁺', Z: 1, A: 0, el: null, mass: 2 * M_E }],
  [/^(?:γ|gamma)$/i, { name: 'γ', Z: 0, A: 0, el: null, mass: 0 }],
];
const NICK = wordTable<string>({ d: 'H-2', t: 'H-3', deuterium: 'H-2', tritium: 'H-3', alpha: 'He-4', α: 'He-4' });

/** "Fe-56", "56Fe", "uranium-235", "⁴He", "n". */
export function readNuclide(raw: string, field?: string): Nuclide {
  let s = raw.trim().replace(/[⁰¹²³⁴-⁹]/g, (c) => String(SUP.indexOf(c))).replace(/[−–—]/g, '-').replace(/⁻/g, '-').replace(/⁺/g, '+').replace(/^\^?\{?(\d+)\}?/, '$1');
  for (const [re, x] of SPECIAL) if (re.test(s)) return x;
  s = NICK[s.toLowerCase()] ?? s;
  const m = /^([A-Za-z]+)[\s-]*(\d+)$/.exec(s) ?? (() => { const r = /^(\d+)[\s-]*([A-Za-z]+)$/.exec(s); return r ? [r[0], r[2], r[1]] : null; })();
  if (!m) return fail(`UJI can’t read “${raw.trim()}”. Write it like Fe-56, or n for a neutron.`, field);
  const el = findElement(m[1]);
  const A = Number(m[2]);
  if (!el) return fail(`UJI doesn’t know an element called “${m[1]}”.`, field);
  if (A < el.z) return fail(`${el.name} has ${el.z} protons, so its mass number can’t be ${A}.`, field);
  if (A > 3 * el.z + 4) return fail(`${el.name}-${A} would have far too many neutrons.`, field);
  return { name: `${el.symbol}-${A}`, Z: el.z, A, el, mass: MASS[`${el.symbol}-${A}`] ?? null };
}
export const elementAt = elementByZ;

export interface NTerm { x: Nuclide; n: number }
export interface NReaction { left: NTerm[]; right: NTerm[] }
/** "U-235 + n -> Ba-141 + Kr-92 + 3 n" */
export function readNuclear(raw: string, field = 'rx'): NReaction {
  const s = raw.trim().replace(/[.?]\s*$/, '');
  if (!s) fail('Type a reaction, like H-2 + H-3 -> He-4 + n.', field);
  const sides = s.split(/\s*(?:-+>|=+>|→|⟶|=)\s*/);
  if (sides.length !== 2 || !sides.every((p) => p.trim())) fail('Put an arrow between the two sides, like H-2 + H-3 -> He-4 + n.', field);
  // Split on a plus with space around it, so "e+" survives.
  const read = (p: string): NTerm[] => p.split(/\s+\+\s+|(?<=\d|n)\+(?=[A-Za-z\d])/).map((t) => {
    // "3 n" and "3n" are three neutrons, but "3H" is hydrogen-3.
    const k = /^(\d+)\s+(?=\S)|^(\d+)(?=n$|p$)/i.exec(t.trim());
    const n = k ? Number(k[1] ?? k[2]) : 1;
    return { n, x: readNuclide(k ? t.trim().slice(k[0].length) : t, field) };
  });
  return { left: read(sides[0]), right: read(sides[1]) };
}
export const sideOf = (xs: NTerm[]) => xs.map((t) => `${t.n > 1 ? `${t.n} ` : ''}${isotope(t.x)}`).join(' + ');
export const sumOf = (xs: NTerm[], f: (x: Nuclide) => number) => xs.reduce((s, t) => s + t.n * f(t.x), 0);
