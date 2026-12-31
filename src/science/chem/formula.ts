import { ELEMENTS, type Element } from '../elements';
import { wordTable } from '../../state/wordTable';

/**
 * Chemical formulas: H2O, Ca(OH)2, CuSO4·5H2O. Symbols are case-sensitive
 * (CO is carbon and oxygen, Co is cobalt), as in chemistry.
 */

export interface FormulaPart {
  el: Element;
  n: number;
}

export interface Formula {
  /** Each element once, in the order it first appears. */
  parts: FormulaPart[];
  /** As typed, tidied: "Ca(OH)2". */
  text: string;
}

const BY_EXACT = wordTable<Element>(Object.fromEntries(ELEMENTS.map((e) => [e.symbol, e])));
const SUB_IN: Record<string, string> = { '₀': '0', '₁': '1', '₂': '2', '₃': '3', '₄': '4', '₅': '5', '₆': '6', '₇': '7', '₈': '8', '₉': '9' };
const SUB_OUT = '₀₁₂₃₄₅₆₇₈₉';

/** "H2O" → "H₂O" (and the dot of a hydrate kept). */
export const subscript = (plain: string) => plain.replace(/(?<=[A-Za-z)\]])\d+/g, (d) => [...d].map((c) => SUB_OUT[Number(c)]).join(''));

export function parseFormula(raw: string): { ok: true; formula: Formula } | { ok: false; error: string } {
  const text = raw.replace(/[₀-₉]/g, (c) => SUB_IN[c]).replace(/\s+/g, '');
  if (!text) return { ok: false, error: 'Type a formula, like H2O or NaCl.' };
  if (!/^[A-Za-z0-9()[\]·.*]+$/.test(text)) return { ok: false, error: 'A formula has element symbols, numbers and brackets only, like Ca(OH)2.' };
  const counts = new Map<Element, number>();
  // A hydrate: CuSO4·5H2O is CuSO4 plus five H2O.
  for (const part of text.split(/[·.*]/)) {
    if (!part) return { ok: false, error: 'Something is missing around the dot of that hydrate.' };
    const m = /^(\d+)(.*)$/.exec(part);
    const times = m && part !== text ? Number(m[1]) : 1;
    const body = m && part !== text ? m[2] : part;
    const r = parseGroup(body);
    if ('error' in r) return { ok: false, error: r.error };
    for (const [el, n] of r.counts) counts.set(el, (counts.get(el) ?? 0) + n * times);
  }
  return { ok: true, formula: { parts: [...counts].map(([el, n]) => ({ el, n })), text } };
}

/** One formula without dots, brackets and all. */
function parseGroup(s: string): { counts: Map<Element, number> } | { error: string } {
  const stack: Map<Element, number>[] = [new Map()];
  let i = 0;
  const num = () => {
    const m = /^\d+/.exec(s.slice(i));
    if (!m) return 1;
    i += m[0].length;
    return Number(m[0]);
  };
  const add = (into: Map<Element, number>, el: Element, n: number) => into.set(el, (into.get(el) ?? 0) + n);
  while (i < s.length) {
    const c = s[i];
    if (c === '(' || c === '[') {
      stack.push(new Map());
      i++;
    } else if (c === ')' || c === ']') {
      if (stack.length < 2) return { error: 'There’s a closing bracket without an opening one.' };
      i++;
      const group = stack.pop()!;
      const n = num();
      for (const [el, k] of group) add(stack[stack.length - 1], el, k * n);
    } else if (/[A-Z]/.test(c)) {
      const sym = /^[A-Z][a-z]?/.exec(s.slice(i))![0];
      // Two letters only when that's an element: "Co" is cobalt, but "Cl" then "O"... the longest real symbol wins.
      const el = BY_EXACT[sym] ?? (sym.length === 2 ? BY_EXACT[sym[0]] : undefined);
      if (!el) return { error: `“${sym}” isn’t an element symbol.` };
      i += el.symbol.length;
      add(stack[stack.length - 1], el, num());
    } else if (/[a-z]/.test(c)) {
      const word = /^[a-z]+/.exec(s.slice(i))![0];
      const cap = word.charAt(0).toUpperCase() + word.slice(1);
      return { error: `Element symbols start with a capital letter: did you mean ${BY_EXACT[cap] ? cap : word.toUpperCase()}? (Co is cobalt; CO is carbon and oxygen.)` };
    } else if (/\d/.test(c)) {
      return { error: 'A number goes after the element it counts, like H2O.' };
    } else return { error: `“${c}” doesn’t belong in a formula.` };
  }
  if (stack.length > 1) return { error: 'A bracket is opened but never closed.' };
  if (!stack[0].size) return { error: 'There are no elements in that.' };
  for (const n of stack[0].values()) if (n < 1) return { error: 'Counts are whole numbers from 1 up.' };
  return { counts: stack[0] };
}

/** Grams per mole: the masses of every atom added up. */
export const molarMass = (f: Formula) => f.parts.reduce((t, p) => t + p.el.mass * p.n, 0);

/** Each element's share of the mass, in %. */
export function composition(f: Formula): { el: Element; n: number; grams: number; percent: number }[] {
  const total = molarMass(f);
  return f.parts.map((p) => ({ el: p.el, n: p.n, grams: p.el.mass * p.n, percent: (p.el.mass * p.n * 100) / total }));
}

/** Parts back into a formula: [[C,1],[H,4]] → "CH4". */
export const formulaOf = (parts: [Element, number][]) => parts.map(([el, n]) => `${el.symbol}${n > 1 ? n : ''}`).join('');

/** Atoms in all. */
export const atomCount = (f: Formula) => f.parts.reduce((t, p) => t + p.n, 0);
