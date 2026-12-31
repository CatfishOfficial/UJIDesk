import type { Element } from '../elements';
import { parseFormula, type Formula } from './formula';
import { anionName } from './names';

/**
 * Common compounds a high-school student meets: their names, and which ones
 * to suggest when someone picks a set of elements ("reco for compounds").
 */

export interface Known {
  formula: string;
  name: string;
}

/** Most familiar first within each set of elements, so suggestions lead with the one students expect. */
export const COMMON: Known[] = [
  { formula: 'H2O', name: 'water' },
  { formula: 'H2O2', name: 'hydrogen peroxide' },
  { formula: 'CO2', name: 'carbon dioxide' },
  { formula: 'CO', name: 'carbon monoxide' },
  { formula: 'CH4', name: 'methane' },
  { formula: 'C2H6', name: 'ethane' },
  { formula: 'C3H8', name: 'propane' },
  { formula: 'C2H4', name: 'ethene (ethylene)' },
  { formula: 'C2H2', name: 'ethyne (acetylene)' },
  { formula: 'CH4O', name: 'methanol' },
  { formula: 'C2H6O', name: 'ethanol' },
  { formula: 'CH2O', name: 'formaldehyde (methanal)' },
  { formula: 'CH2O2', name: 'formic acid (methanoic acid)' },
  { formula: 'C2H4O2', name: 'acetic acid (ethanoic acid)' },
  { formula: 'C6H12O6', name: 'glucose' },
  { formula: 'H2CO3', name: 'carbonic acid' },
  { formula: 'NH3', name: 'ammonia' },
  { formula: 'N2H4', name: 'hydrazine' },
  { formula: 'HCN', name: 'hydrogen cyanide' },
  { formula: 'CH5N', name: 'methylamine' },
  { formula: 'CH4N2O', name: 'urea' },
  { formula: 'NO2', name: 'nitrogen dioxide' },
  { formula: 'NO', name: 'nitric oxide' },
  { formula: 'N2O', name: 'nitrous oxide (laughing gas)' },
  { formula: 'N2O4', name: 'dinitrogen tetroxide' },
  { formula: 'HNO3', name: 'nitric acid' },
  { formula: 'O3', name: 'ozone' },
  { formula: 'SO2', name: 'sulfur dioxide' },
  { formula: 'SO3', name: 'sulfur trioxide' },
  { formula: 'H2S', name: 'hydrogen sulfide' },
  { formula: 'H2SO4', name: 'sulfuric acid' },
  { formula: 'CS2', name: 'carbon disulfide' },
  { formula: 'HF', name: 'hydrogen fluoride' },
  { formula: 'HCl', name: 'hydrogen chloride' },
  { formula: 'HBr', name: 'hydrogen bromide' },
  { formula: 'HI', name: 'hydrogen iodide' },
  { formula: 'CCl4', name: 'carbon tetrachloride' },
  { formula: 'CH3Cl', name: 'chloromethane' },
  { formula: 'CH2Cl2', name: 'dichloromethane' },
  { formula: 'CHCl3', name: 'chloroform' },
  { formula: 'CF4', name: 'carbon tetrafluoride' },
  { formula: 'PH3', name: 'phosphine' },
  { formula: 'PCl3', name: 'phosphorus trichloride' },
  { formula: 'PCl5', name: 'phosphorus pentachloride' },
  { formula: 'H3PO4', name: 'phosphoric acid' },
  { formula: 'SF6', name: 'sulfur hexafluoride' },
  { formula: 'SF4', name: 'sulfur tetrafluoride' },
  { formula: 'BF3', name: 'boron trifluoride' },
  { formula: 'BCl3', name: 'boron trichloride' },
  { formula: 'SiO2', name: 'silicon dioxide (quartz, a network solid)' },
  { formula: 'SiH4', name: 'silane' },
  { formula: 'XeF4', name: 'xenon tetrafluoride' },
  { formula: 'XeF2', name: 'xenon difluoride' },
  { formula: 'ClF3', name: 'chlorine trifluoride' },
  { formula: 'H2', name: 'hydrogen gas' },
  { formula: 'O2', name: 'oxygen gas' },
  { formula: 'N2', name: 'nitrogen gas' },
  { formula: 'F2', name: 'fluorine gas' },
  { formula: 'Cl2', name: 'chlorine gas' },
  { formula: 'Br2', name: 'bromine' },
  { formula: 'I2', name: 'iodine' },
  { formula: 'NaCl', name: 'sodium chloride (table salt)' },
  { formula: 'KCl', name: 'potassium chloride' },
  { formula: 'NaF', name: 'sodium fluoride' },
  { formula: 'KI', name: 'potassium iodide' },
  { formula: 'LiF', name: 'lithium fluoride' },
  { formula: 'MgO', name: 'magnesium oxide' },
  { formula: 'CaO', name: 'calcium oxide (lime)' },
  { formula: 'MgCl2', name: 'magnesium chloride' },
  { formula: 'CaCl2', name: 'calcium chloride' },
  { formula: 'CaF2', name: 'calcium fluoride' },
  { formula: 'Na2O', name: 'sodium oxide' },
  { formula: 'K2O', name: 'potassium oxide' },
  { formula: 'Na2S', name: 'sodium sulfide' },
  { formula: 'Al2O3', name: 'aluminum oxide' },
  { formula: 'AlCl3', name: 'aluminum chloride' },
  { formula: 'Mg3N2', name: 'magnesium nitride' },
  { formula: 'Li3N', name: 'lithium nitride' },
  { formula: 'Fe2O3', name: 'iron(III) oxide (rust)' },
  { formula: 'FeO', name: 'iron(II) oxide' },
  { formula: 'FeCl3', name: 'iron(III) chloride' },
  { formula: 'CuO', name: 'copper(II) oxide' },
  { formula: 'CuCl2', name: 'copper(II) chloride' },
  { formula: 'ZnO', name: 'zinc oxide' },
  { formula: 'ZnS', name: 'zinc sulfide' },
  { formula: 'AgCl', name: 'silver chloride' },
  { formula: 'NaH', name: 'sodium hydride' },
  { formula: 'NaOH', name: 'sodium hydroxide' },
  { formula: 'KOH', name: 'potassium hydroxide' },
  { formula: 'Ca(OH)2', name: 'calcium hydroxide' },
  { formula: 'CaCO3', name: 'calcium carbonate (chalk)' },
  { formula: 'NaHCO3', name: 'sodium bicarbonate (baking soda)' },
  { formula: 'Na2CO3', name: 'sodium carbonate' },
  { formula: 'NaNO3', name: 'sodium nitrate' },
  { formula: 'KNO3', name: 'potassium nitrate' },
  { formula: 'CuSO4', name: 'copper(II) sulfate' },
  { formula: 'NH4Cl', name: 'ammonium chloride' },
];

/** The same compound however it's written: element counts, order ignored. */
const key = (f: Formula) =>
  f.parts
    .map((p) => `${p.el.symbol}${p.n}`)
    .sort()
    .join('');

const PARSED = COMMON.flatMap((k) => {
  const r = parseFormula(k.formula);
  return r.ok ? [{ ...k, f: r.formula, key: key(r.formula) }] : [];
});

/** Its common name, if it's one of the familiar ones. */
export function knownName(f: Formula): string | null {
  const k = key(f);
  return PARSED.find((p) => p.key === k)?.name ?? null;
}

/** The formula of a familiar compound, by its name or its nickname: "ammonia", "baking soda". */
export function formulaCalled(name: string): string | null {
  const s = name.trim().toLowerCase();
  return COMMON.find((k) => k.name.split(' (')[0] === s || new RegExp(`\\((?:.*, )?${s.replace(/[^a-z ]/g, '')}\\)$`).test(k.name))?.formula ?? null;
}

/** Familiar compounds made of exactly these elements (no others), most familiar first. */
export function suggest(els: Element[]): Known[] {
  const want = new Set(els.map((e) => e.symbol));
  return PARSED.filter((p) => p.f.parts.length === want.size && p.f.parts.every((x) => want.has(x.el.symbol))).map(({ formula, name }) => ({ formula, name }));
}

const PREFIX = ['', 'mono', 'di', 'tri', 'tetra', 'penta', 'hexa', 'hepta', 'octa', 'nona', 'deca'];

/** Two nonmetals, named with prefixes: dinitrogen tetroxide, carbon monoxide (no "mono" on the first). */
export function molecularName(f: Formula): string | null {
  if (f.parts.length !== 2) return null;
  const [a, b] = f.parts;
  if (a.n > 10 || b.n > 10) return null;
  const first = `${a.n > 1 ? PREFIX[a.n] : ''}${a.el.name.toLowerCase()}`;
  const ide = anionName(b.el);
  // "monooxide" → "monoxide", "tetraoxide" → "tetroxide".
  const second = `${PREFIX[b.n]}${ide}`.replace(/[ao]oxide$/, 'oxide');
  return `${first} ${second}`;
}
