import { gcd, Rational } from '../../math/rational';
import type { Element } from '../../science/elements';
import { ELEMENTS } from '../../science/elements';
import { molarMass, parseFormula, subscript, type Formula } from '../../science/chem/formula';
import { COMMON } from '../../science/chem/compounds';
import { formulaFor } from '../../science/chem/nomenclature';
import { isMetal } from '../../science/chem/atoms';
import { fail } from '../fail';
import { wordTable } from '../../state/wordTable';

/** Chemical equations: reading them however they're typed, balancing them, and saying what kind of reaction it is. */

export interface Species {
  /** "Fe2O3", "SO4", "e" (an electron, with no atoms). */
  text: string;
  parts: Formula['parts'];
  charge: number;
  mass: number;
  /** (s), (l), (g) or (aq), if it was given. */
  state: 's' | 'l' | 'g' | 'aq' | '';
  /** The number typed in front, if there was one. */
  coef: number | null;
}
export interface Equation { left: Species[]; right: Species[] }

const NAMES = wordTable<string>({
  salt: 'NaCl', 'table salt': 'NaCl', 'baking soda': 'NaHCO3', octane: 'C8H18', butane: 'C4H10', pentane: 'C5H12', hexane: 'C6H14', benzene: 'C6H6', sucrose: 'C12H22O11', sugar: 'C12H22O11', rust: 'Fe2O3',
  oxygen: 'O2', hydrogen: 'H2', nitrogen: 'N2', chlorine: 'Cl2', fluorine: 'F2', bromine: 'Br2', iodine: 'I2', 'oxygen gas': 'O2', 'hydrogen gas': 'H2', 'nitrogen gas': 'N2',
  'sodium chloride': 'NaCl', 'sodium hydroxide': 'NaOH', 'potassium hydroxide': 'KOH', 'calcium hydroxide': 'Ca(OH)2', 'calcium carbonate': 'CaCO3', 'calcium chloride': 'CaCl2', 'potassium chloride': 'KCl', 'potassium chlorate': 'KClO3', 'silver nitrate': 'AgNO3', 'silver chloride': 'AgCl', 'copper(ii) sulfate': 'CuSO4', 'magnesium oxide': 'MgO', 'magnesium chloride': 'MgCl2', 'magnesium sulfate': 'MgSO4', 'aluminum oxide': 'Al2O3', 'aluminum sulfate': 'Al2(SO4)3', 'iron(iii) oxide': 'Fe2O3', 'iron(ii) oxide': 'FeO', 'sodium carbonate': 'Na2CO3', 'sodium bicarbonate': 'NaHCO3', 'sodium sulfate': 'Na2SO4', 'potassium nitrate': 'KNO3', 'ammonium nitrate': 'NH4NO3', 'potassium permanganate': 'KMnO4', 'hydrochloric acid': 'HCl', 'phosphoric acid': 'H3PO4', 'acetic acid': 'C2H4O2', ethylene: 'C2H4', acetylene: 'C2H2', 'lead(ii) nitrate': 'Pb(NO3)2', 'potassium iodide': 'KI', 'lead(ii) iodide': 'PbI2', 'barium chloride': 'BaCl2', 'barium sulfate': 'BaSO4', 'zinc chloride': 'ZnCl2', 'dry ice': 'CO2',
});
for (const k of COMMON) NAMES[k.name.replace(/\s*\(.*$/, '')] ??= k.formula;
for (const e of ELEMENTS) NAMES[e.name.toLowerCase()] ??= e.symbol;
export const formulaNamed = (raw: string): string | null => NAMES[raw.trim().toLowerCase()] ?? (/[a-z]{3}.* /i.test(raw.trim()) ? formulaFor(raw) : null);

const SUBS = '₀₁₂₃₄₅₆₇₈₉';
const SUPS = '⁰¹²³⁴⁵⁶⁷⁸⁹';
/** "Fe₂O₃ (s)" → plain characters, one kind of minus. */
const tidy = (s: string) => s.replace(/½/g, '1/2').replace(/[₀-₉]/g, (c) => String(SUBS.indexOf(c))).replace(/[⁰¹²³⁴-⁹⁺⁻]+/g, (m) => `^${[...m].map((c) => (c === '⁺' ? '+' : c === '⁻' ? '-' : SUPS.indexOf(c))).join('')}`).replace(/[−–]/g, '-');

/** A formula or a name (water, propane), as atoms. Words and small letters are fine: "h2o" is water too. */
export function readFormula(raw: string, field?: string): Formula {
  const s = tidy(raw.trim());
  if (!s) return fail('Type a formula, like H2O or Ca(OH)2.', field);
  const named = formulaNamed(s);
  const r = parseFormula(named ?? s);
  if (r.ok) return r.formula;
  const small = COMMON.find((k) => k.formula.toLowerCase() === s.toLowerCase()) ?? Object.values(NAMES).map((formula) => ({ formula })).find((k) => k.formula.toLowerCase() === s.toLowerCase());
  const again = small && parseFormula(small.formula);
  return again && again.ok ? again.formula : fail(/^[a-z ]{4,}$/i.test(s) && !/[A-Z].*[A-Z\d]/.test(s) ? `UJI doesn’t know “${s}” by name. Type its formula, like H2O.` : r.error, field);
}
/** Its formula with small numbers, ready to show: "Ca(OH)₂". */
export const pretty = (text: string) => subscript(text.replace(/[.*]/g, '·'));

export function readSpecies(raw: string, field?: string): Species {
  let s = tidy(raw.trim());
  let state: Species['state'] = '';
  s = s.replace(/\s*\((s|l|g|aq)\)\s*$/i, (_, x: string) => { state = x.toLowerCase() as Species['state']; return ''; });
  if (/^e\s*\^?-$|^electrons?$/.test(s.replace(/^\d+\s*/, ''))) return { text: 'e', parts: [], charge: -1, mass: 0, state: '', coef: Number(/^\d+/.exec(s)?.[0] ?? 0) || null };
  // 2 H2O, and 1/2 O2 for adding reactions up.
  const c = /^(\d+(?:\.\d+)?)(?:\s*\/\s*(\d+))?\s*(?=[A-Za-z([])/.exec(s);
  const coef = c ? Number(c[1]) / Number(c[2] ?? 1) : null;
  if (c) s = s.slice(c[0].length);
  let charge = 0;
  // SO4^2-, Fe3+, NO3-, SO42-.
  const hat = /\^?\{?\(?(\d*)([+-])\)?\}?$/.exec(s);
  if (hat && !formulaNamed(s)) {
    let digits = hat[1];
    let body = s.slice(0, hat.index);
    if (!s.slice(hat.index).startsWith('^') && digits) {
      // No ^ to say where the charge starts: "Fe3+" is a charge of 3, but "NO3-" is three oxygens.
      if (digits.length > 1) { body += digits.slice(0, -1); digits = digits.slice(-1); } else if (!/^[A-Z][a-z]?$/.test(body)) { body += digits; digits = ''; }
    }
    charge = Number(digits || 1) * (hat[2] === '+' ? 1 : -1);
    s = body;
  }
  const f = readFormula(s, field);
  return { text: f.text, parts: f.parts, charge, mass: molarMass(f), state, coef };
}

/** "SO₄²⁻", "Fe₂O₃(s)" as plain text. */
export const show = (x: Species, withState = false) => `${x.text === 'e' ? 'e' : pretty(x.text)}${x.charge ? `${Math.abs(x.charge) > 1 ? [...String(Math.abs(x.charge))].map((d) => SUPS[Number(d)]).join('') : ''}${x.charge > 0 ? '⁺' : '⁻'}` : ''}${withState && x.state ? `(${x.state})` : ''}`;

export const ARROW = /\s*(?:<?\s*[-=–—]+\s*>|→|⟶|⇌|⇄|↔|=|\byields?\b|\bproduces?\b|\bgives?\b|\bforms?\b|\bmakes?\b)\s*/i;
export function readEquation(raw: string, field = 'eq'): Equation {
  const s = raw.trim().replace(/[.?!]+$/, '');
  if (!s) fail('Type a reaction, like Fe + O2 -> Fe2O3.', field);
  const sides = s.split(ARROW);
  if (sides.length < 2) fail('Put an arrow between the two sides, like Fe + O2 -> Fe2O3. (An = works too.)', field);
  if (sides.length > 2) fail('There’s more than one arrow. Do one reaction at a time.', field);
  const side = (t: string, where: string) => {
    // A + joins two things only when another one starts after it: "Na+ + Cl-" is two.
    const bits = t.split(/\+(?=\s*(?:[\d./]+\s*)?[A-Za-z([])|\s+and\s+/).map((x) => x.trim()).filter(Boolean);
    if (!bits.length) fail(`There’s nothing ${where} the arrow.`, field);
    return bits.map((b) => readSpecies(b, field));
  };
  return { left: side(sides[0], 'before'), right: side(sides[1], 'after') };
}

export const elementsIn = (xs: Species[]) => [...new Set(xs.flatMap((x) => x.parts.map((p) => p.el)))];
export const countOf = (x: Species, el: Element | 'charge') => (el === 'charge' ? x.charge : (x.parts.find((p) => p.el === el)?.n ?? 0));
export const totalOf = (xs: Species[], coefs: number[], el: Element | 'charge') => xs.reduce((t, x, j) => t + coefs[j] * countOf(x, el), 0);

/** The smallest whole numbers that balance it, left side then right. Throws a KitError when nothing does. */
export function balance(e: Equation, field = 'eq'): number[] {
  const all = [...e.left, ...e.right];
  const [a, b] = [elementsIn(e.left), elementsIn(e.right)];
  const lost = a.filter((x) => !b.includes(x));
  const made = b.filter((x) => !a.includes(x));
  if (lost.length || made.length) {
    const [x, where] = lost.length ? [lost[0], 'before the arrow but not after it'] : [made[0], 'after the arrow but not before it'];
    fail(`${x.name} is ${where}. Atoms can’t appear or vanish, so something’s missing.`, field);
  }
  const rows = [...a, ...(all.some((x) => x.charge) ? (['charge'] as const) : [])].map((el) => all.map((x, j) => Rational.of(countOf(x, el) * (j < e.left.length ? 1 : -1))));
  // Row-reduce, then read off the one free column.
  const piv: number[] = [];
  let r = 0;
  for (let c = 0; c < all.length && r < rows.length; c++) {
    const p = rows.findIndex((row, j) => j >= r && !row[c].isZero());
    if (p < 0) continue;
    [rows[r], rows[p]] = [rows[p], rows[r]];
    const by = rows[r][c];
    rows[r] = rows[r].map((v) => v.div(by));
    rows.forEach((row, j) => { if (j !== r && !row[c].isZero()) { const k = row[c]; rows[j] = row.map((v, q) => v.sub(k.mul(rows[r][q]))); } });
    piv.push(c);
    r++;
  }
  const free = all.map((_, j) => j).filter((j) => !piv.includes(j));
  if (!free.length) return fail('No numbers can balance this one. Check that every formula is right and nothing is missing.', field);
  if (free.length > 1) return fail('This one can be balanced in more than one way, because it’s really two reactions at once. Split it up, or check for something extra.', field);
  const out = all.map(() => Rational.ONE);
  piv.forEach((c, j) => { out[c] = rows[j][free[0]].neg(); });
  if (out.some((v) => v.sign() <= 0)) return fail('The only way to balance this puts something on the other side of the arrow. Check which side everything is on.', field);
  const den = out.reduce((d, v) => (d * v.d) / gcd(d, v.d), 1n);
  const whole = out.map((v) => (v.n * den) / v.d);
  const g = whole.reduce((x, y) => gcd(x, y));
  return whole.map((v) => Number(v / g));
}

/** A whole equation as text, with its numbers: "4 Fe + 3 O₂ → 2 Fe₂O₃". */
export function write(e: Equation, coefs: number[] | null, states = false): string {
  const side = (xs: Species[], at: number) => xs.map((x, j) => `${coefs && coefs[at + j] !== 1 ? `${coefs[at + j] === 0.5 ? '½' : coefs[at + j]} ` : ''}${show(x, states)}`).join(' + ');
  return `${side(e.left, 0)} → ${side(e.right, e.left.length)}`;
}

export type Kind = 'combustion' | 'synthesis' | 'decomposition' | 'single' | 'double' | 'neutral' | 'ionic' | 'half' | 'other';
export const KIND: Record<Kind, { name: string; why: string }> = {
  combustion: { name: 'Combustion', why: 'Something burns in oxygen and makes carbon dioxide and water.' },
  synthesis: { name: 'Synthesis', why: 'Several things join into one.' },
  decomposition: { name: 'Decomposition', why: 'One thing breaks into several.' },
  single: { name: 'Single replacement', why: 'An element on its own kicks another one out of a compound.' },
  neutral: { name: 'Neutralization', why: 'An acid and a base make water and a salt.' },
  double: { name: 'Double replacement', why: 'Two compounds swap partners.' },
  ionic: { name: 'Ionic equation', why: 'It shows ions on their own, so the charges have to match too.' },
  half: { name: 'Half-reaction', why: 'Just the electrons being lost or gained.' },
  other: { name: 'Another kind', why: 'It doesn’t fit the usual five types.' },
};
export function kindOf(e: Equation): Kind {
  const { left, right } = e;
  if ([...left, ...right].some((x) => x.text === 'e')) return 'half';
  if ([...left, ...right].some((x) => x.charge)) return 'ionic';
  const has = (xs: Species[], f: string) => xs.some((x) => x.text === f);
  const alone = (xs: Species[]) => xs.filter((x) => x.parts.length === 1);
  const syms = (x: Species) => x.parts.map((p) => p.el.symbol);
  if (has(left, 'O2') && has(right, 'CO2') && has(right, 'H2O') && right.length === 2 && left.length === 2) return 'combustion';
  if (left.length > 1 && right.length === 1) return 'synthesis';
  if (left.length === 1 && right.length > 1) return 'decomposition';
  if (left.length === 2 && right.length === 2) {
    if (alone(left).length === 1 && alone(right).length === 1) return 'single';
    if (!alone(left).length && !alone(right).length) {
      const acid = left.some((x) => /^H\d?[^a-z]/.test(x.text) && x.text !== 'H2O');
      const base = left.some((x) => x.text.includes('OH') && isMetal(x.parts[0].el));
      if (has(right, 'H2O') && acid && base) return 'neutral';
      // Partners swapped: each product takes its first element from one side's first elements.
      const firsts = left.map((x) => syms(x)[0]).sort().join();
      if (right.map((x) => syms(x)[0]).sort().join() === firsts) return 'double';
    }
  }
  return 'other';
}

/** How to get there by hand: which element fixes which number, in order, starting from one formula given a 1. */
export interface Move { el: Element | 'charge'; species: number; value: Rational; from: number }
export function inspect(e: Equation, coefs: number[]): { start: number; moves: Move[]; scale: number; done: boolean } {
  const all = [...e.left, ...e.right];
  // Start with the formula that has the most going on.
  const start = all.reduce((best, x, j) => (x.parts.length * 100 + x.parts.reduce((t, p) => t + p.n, 0) > all[best].parts.length * 100 + all[best].parts.reduce((t, p) => t + p.n, 0) ? j : best), 0);
  const known = new Map<number, Rational>([[start, Rational.ONE]]);
  const moves: Move[] = [];
  const order = [...elementsIn(all)].sort((x, y) => rank(x) - rank(y));
  const rows: (Element | 'charge')[] = [...order, ...(all.some((x) => x.charge) ? (['charge'] as const) : [])];
  for (let go = true; go && known.size < all.length; ) {
    go = false;
    for (const el of rows) {
      const open = all.map((_, j) => j).filter((j) => countOf(all[j], el) && !known.has(j));
      if (open.length !== 1) continue;
      const j = open[0];
      const value = Rational.of(coefs[j], coefs[start]);
      // Atoms already on the other side, that this one has to match.
      const from = all.reduce((t, x, k) => t + (known.has(k) ? ((k < e.left.length) !== (j < e.left.length) ? 1 : -1) * known.get(k)!.toNumber() * countOf(x, el) : 0), 0);
      known.set(j, value);
      moves.push({ el, species: j, value, from });
      go = true;
      break;
    }
  }
  return { start, moves, scale: coefs[start], done: known.size === all.length };
}
/** Metals first, then other elements, hydrogen and oxygen last. */
const rank = (el: Element) => (el.symbol === 'O' ? 3 : el.symbol === 'H' ? 2 : isMetal(el) ? 0 : 1);
