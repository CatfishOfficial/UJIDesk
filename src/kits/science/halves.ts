import { oxidation, type Change } from './oxidation';
import { readSpecies } from './reaction';

/** Standard reduction potentials at 25 °C, in volts: what goes in, what comes out, electrons, E°. */
export const HALVES: [id: string, left: string, right: string, e: number, E: number][] = [
  ['f2', 'F2', 'F-', 2, 2.87], ['mno4', 'MnO4-', 'Mn2+', 5, 1.51], ['au', 'Au3+', 'Au', 3, 1.5], ['cl2', 'Cl2', 'Cl-', 2, 1.36], ['cr2o7', 'Cr2O7^2-', 'Cr3+', 6, 1.33], ['o2', 'O2', 'H2O', 4, 1.23], ['br2', 'Br2', 'Br-', 2, 1.07],
  ['ag', 'Ag+', 'Ag', 1, 0.8], ['fe3', 'Fe3+', 'Fe2+', 1, 0.77], ['i2', 'I2', 'I-', 2, 0.54], ['cu1', 'Cu+', 'Cu', 1, 0.52], ['cu', 'Cu2+', 'Cu', 2, 0.34], ['h', 'H+', 'H2', 2, 0], ['pb', 'Pb2+', 'Pb', 2, -0.13], ['sn', 'Sn2+', 'Sn', 2, -0.14], ['ni', 'Ni2+', 'Ni', 2, -0.25], ['co', 'Co2+', 'Co', 2, -0.28], ['cd', 'Cd2+', 'Cd', 2, -0.4], ['fe', 'Fe2+', 'Fe', 2, -0.44], ['cr', 'Cr3+', 'Cr', 3, -0.74], ['zn', 'Zn2+', 'Zn', 2, -0.76], ['mn', 'Mn2+', 'Mn', 2, -1.18], ['al', 'Al3+', 'Al', 3, -1.66], ['mg', 'Mg2+', 'Mg', 2, -2.37], ['na', 'Na+', 'Na', 1, -2.71], ['ca', 'Ca2+', 'Ca', 2, -2.87], ['k', 'K+', 'K', 1, -2.93], ['li', 'Li+', 'Li', 1, -3.05],
];

/** The half in the table where this element makes this change, either way around. */
export function halfOf({ el, from, to }: Pick<Change, 'el' | 'from' | 'to'>): string | null {
  const [high, low] = from > to ? [from, to] : [to, from];
  const at = (text: string) => oxidation(readSpecies(text)).find((o) => o.el === el)?.ox;
  return HALVES.find((h) => h[1].includes(el.symbol) && at(h[1]) === high && at(h[2]) === low)?.[0] ?? null;
}
/** The two halves a redox reaction would make a battery from, or nothing when they aren't in the table. */
export function halvesOf(up: Change, down: Change): [string, string] | undefined {
  const [a, b] = [halfOf(up), halfOf(down)];
  return a && b && a !== b ? [a, b] : undefined;
}
