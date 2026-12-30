import type { Markup } from '../../math/markup';
import type { Formula } from '../../science/chem/formula';
import { molarMass } from '../../science/chem/formula';
import { knownName, molecularName } from '../../science/chem/compounds';
import type { KitField } from '../kit';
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
