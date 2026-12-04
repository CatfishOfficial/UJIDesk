import type { Element } from '../elements';

/**
 * Names for ions and ionic compounds: a cation keeps its element's name (with
 * a Roman numeral when the element has several charges: iron(III)), an anion
 * takes the root plus "-ide" (chlorine → chloride).
 */

const IDE: Record<string, string> = {
  H: 'hydride',
  N: 'nitride',
  O: 'oxide',
  F: 'fluoride',
  P: 'phosphide',
  S: 'sulfide',
  Cl: 'chloride',
  As: 'arsenide',
  Se: 'selenide',
  Br: 'bromide',
  Te: 'telluride',
  I: 'iodide',
  C: 'carbide',
};

const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII'];

/** "chloride", or the element name with -ide guessed from its root. */
export function anionName(el: Element): string {
  return IDE[el.symbol] ?? `${el.name.toLowerCase().replace(/(ine|ium|ogen|on|en|ur|us|ic)$/, '')}ide`;
}

/** Metals with only one charge need no numeral: zinc chloride, silver nitrate. */
const ONE_CHARGE = new Set(['Zn', 'Ag', 'Cd', 'Sc', 'Y']);

/** Transition metals (and a few others) need the charge in the name: iron(III). */
export const needsNumeral = (el: Element) => !ONE_CHARGE.has(el.symbol) && ((el.group !== null && el.group >= 3 && el.group <= 12) || ['Sn', 'Pb', 'Tl', 'Bi'].includes(el.symbol));

export function cationName(el: Element, charge: number): string {
  const base = el.name.toLowerCase();
  return needsNumeral(el) && ROMAN[charge] ? `${base}(${ROMAN[charge]})` : base;
}

/** "sodium ion", "iron(III) ion", "chloride ion"; just the element for 0. */
export function ionName(el: Element, charge: number): string {
  if (charge > 0) return `${cationName(el, charge)} ion`;
  if (charge < 0) return `${anionName(el)} ion`;
  return el.name.toLowerCase();
}
