import { ELEMENTS, findElement, type Element } from '../elements';
import { wordTable } from '../../state/wordTable';
import { isMetal } from './atoms';
import { subscript } from './formula';
import { metalCharges, anionCharge } from './ionic';
import { anionName, cationName, needsNumeral } from './names';

/**
 * Naming compounds, both ways: "(NH4)2SO4" is ammonium sulfate, and "iron(III)
 * chloride" is FeCl3. The charges decide it each time: they have to cancel, so
 * the counts give a metal's charge and the charges give the counts.
 */

/** The ions with more than one atom that a class asks for. */
export const POLYATOMIC: { f: string; q: number; name: string; also?: string }[] = [
  { f: 'NH4', q: 1, name: 'ammonium' }, { f: 'H3O', q: 1, name: 'hydronium' },
  { f: 'OH', q: -1, name: 'hydroxide' }, { f: 'NO3', q: -1, name: 'nitrate' }, { f: 'NO2', q: -1, name: 'nitrite' },
  { f: 'C2H3O2', q: -1, name: 'acetate', also: 'CH3COO' }, { f: 'CN', q: -1, name: 'cyanide' }, { f: 'SCN', q: -1, name: 'thiocyanate' }, { f: 'MnO4', q: -1, name: 'permanganate' },
  { f: 'ClO', q: -1, name: 'hypochlorite' }, { f: 'ClO2', q: -1, name: 'chlorite' }, { f: 'ClO3', q: -1, name: 'chlorate' }, { f: 'ClO4', q: -1, name: 'perchlorate' },
  { f: 'BrO3', q: -1, name: 'bromate' }, { f: 'IO3', q: -1, name: 'iodate' },
  { f: 'HCO3', q: -1, name: 'bicarbonate' }, { f: 'HSO4', q: -1, name: 'bisulfate' }, { f: 'HSO3', q: -1, name: 'bisulfite' }, { f: 'H2PO4', q: -1, name: 'dihydrogen phosphate' },
  { f: 'CO3', q: -2, name: 'carbonate' }, { f: 'SO4', q: -2, name: 'sulfate' }, { f: 'SO3', q: -2, name: 'sulfite' }, { f: 'S2O3', q: -2, name: 'thiosulfate' }, { f: 'CrO4', q: -2, name: 'chromate' }, { f: 'Cr2O7', q: -2, name: 'dichromate' },
  { f: 'C2O4', q: -2, name: 'oxalate' }, { f: 'SiO3', q: -2, name: 'silicate' }, { f: 'HPO4', q: -2, name: 'hydrogen phosphate' },
  { f: 'PO4', q: -3, name: 'phosphate' }, { f: 'PO3', q: -3, name: 'phosphite' }, { f: 'BO3', q: -3, name: 'borate' }, { f: 'AsO4', q: -3, name: 'arsenate' },
];
const OTHER_NAMES = wordTable<string>({ 'hydrogen carbonate': 'bicarbonate', 'hydrogen sulfate': 'bisulfate', 'hydrogen sulfite': 'bisulfite' });
/** Old names teachers still use: the ending says which charge. */
const LATIN = wordTable<[string, number]>({ ferrous: ['Fe', 2], ferric: ['Fe', 3], cuprous: ['Cu', 1], cupric: ['Cu', 2], stannous: ['Sn', 2], stannic: ['Sn', 4], plumbous: ['Pb', 2], plumbic: ['Pb', 4] });
const ROMAN = ['', 'i', 'ii', 'iii', 'iv', 'v', 'vi', 'vii'];
const COUNT = ['', 'mono', 'di', 'tri', 'tetra', 'penta', 'hexa', 'hepta', 'octa', 'nona', 'deca'];
const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);
const bySymbol = (s: string) => ELEMENTS.find((e) => e.symbol === s) ?? null;

const ACIDS: [string, string][] = [
  ['HF', 'hydrofluoric acid'], ['HCl', 'hydrochloric acid'], ['HBr', 'hydrobromic acid'], ['HI', 'hydroiodic acid'], ['H2S', 'hydrosulfuric acid'], ['HCN', 'hydrocyanic acid'],
  ['HNO3', 'nitric acid'], ['HNO2', 'nitrous acid'], ['H2SO4', 'sulfuric acid'], ['H2SO3', 'sulfurous acid'], ['H3PO4', 'phosphoric acid'], ['H3PO3', 'phosphorous acid'], ['H2CO3', 'carbonic acid'],
  ['HClO', 'hypochlorous acid'], ['HClO2', 'chlorous acid'], ['HClO3', 'chloric acid'], ['HClO4', 'perchloric acid'], ['HBrO3', 'bromic acid'], ['HIO3', 'iodic acid'], ['H2CrO4', 'chromic acid'], ['H2C2O4', 'oxalic acid'], ['HC2H3O2', 'acetic acid'], ['HMnO4', 'permanganic acid'], ['H3BO3', 'boric acid'],
];

interface Ion { text: string; name: string; q: number; group: boolean }
/** One ion and how many, off the end or the start: "(SO4)3", "Cl2", "Fe2". */
function anionOf(s: string): { ion: Ion; n: number }[] {
  const out: { ion: Ion; n: number }[] = [];
  const wrapped = /^\(([A-Za-z\d]+)\)(\d*)$/.exec(s);
  const poly = POLYATOMIC.find((p) => p.q < 0 && (p.f === (wrapped?.[1] ?? s) || p.also === (wrapped?.[1] ?? s)));
  if (poly) out.push({ ion: { text: poly.f, name: poly.name, q: poly.q, group: true }, n: wrapped ? Number(wrapped[2] || 1) : 1 });
  const one = /^([A-Z][a-z]?)(\d*)$/.exec(s);
  const el = one && bySymbol(one[1]);
  const q = el && !isMetal(el) ? anionCharge(el) : null;
  if (one && el && q !== null) out.push({ ion: { text: el.symbol, name: anionName(el), q, group: false }, n: Number(one[2] || 1) });
  if (s === 'O2') out.push({ ion: { text: 'O2', name: 'peroxide', q: -2, group: true }, n: 1 });
  return out;
}

/** A compound of two ions, taken apart: what each one is, its charge, and how many there are. */
export interface Ions { plus: { text: string; name: string; q: number; n: number; metal: Element | null }; minus: { text: string; name: string; q: number; n: number; group: boolean } }
export function ionsOf(salt: string): Ions | null {
  const pair = /^(?:Hg2|\(Hg2\)(\d+))/.exec(salt);
  if (pair) {
    const n = Number(pair[1] ?? 1);
    const got = anionOf(salt.slice(pair[0].length)).find(({ ion, n: k }) => ion.q * k === -2 * n);
    if (got) return { plus: { text: 'Hg2', name: 'mercury(I)', q: 2, n, metal: bySymbol('Hg') }, minus: { ...got.ion, n: got.n } };
  }
  const front = /^(?:\((NH4)\)(\d*)|(NH4)|([A-Z][a-z]?)(\d*))/.exec(salt);
  if (!front) return null;
  const n = Number(front[2] || front[5] || 1);
  const metal = front[4] ? bySymbol(front[4]) : null;
  if (front[4] && (!metal || !isMetal(metal))) return null;
  for (const { ion, n: k } of anionOf(salt.slice(front[0].length))) {
    const q = (-ion.q * k) / n;
    const minus = { ...ion, n: k };
    if (!metal) { if (q === 1) return { plus: { text: 'NH4', name: 'ammonium', q: 1, n, metal: null }, minus }; continue; }
    if (!Number.isInteger(q) || q < 1 || !(needsNumeral(metal) ? q <= 7 : metalCharges(metal).includes(q))) continue;
    return { plus: { text: metal.symbol, name: cationName(metal, q), q, n, metal }, minus };
  }
  return null;
}

/** "calcium phosphate" for Ca3(PO4)2, or null when it isn't a compound of two ions (or an acid) it can name. */
export function nameOf(formula: string): string | null {
  const [salt, water] = formula.replace(/\s/g, '').split(/[·.*]/);
  if (water !== undefined) {
    const m = /^(\d*)H2O$/.exec(water);
    const base = m && nameOf(salt);
    return base ? `${base} ${COUNT[Number(m![1] || 1)] ?? m![1]}hydrate` : null;
  }
  const acid = ACIDS.find(([f]) => f === salt);
  if (acid) return acid[1];
  const ions = ionsOf(salt);
  return ions && `${ions.plus.name} ${ions.minus.name}`;
}

const SUP = '⁰¹²³⁴⁵⁶⁷⁸⁹';
const charged = (text: string, q: number) => `${subscript(text)}${Math.abs(q) > 1 ? SUP[Math.abs(q)] : ''}${q > 0 ? '⁺' : '⁻'}`;
const many = (n: number, what: string) => (n === 1 ? `one ${what}` : `${['', '', 'two', 'three', 'four', 'five', 'six'][n] ?? n} ${what}`);
/** How the formula and the name are put together, a step at a time. Empty when there's nothing to explain. */
export function howNamed(formula: string): string[] {
  const [salt] = formula.replace(/\s/g, '').split(/[·.*]/);
  const ions = ionsOf(salt);
  if (!ions) {
    const two = /^([A-Z][a-z]?)(\d*)([A-Z][a-z]?)(\d*)$/.exec(salt);
    const [a, b] = two ? [bySymbol(two[1]), bySymbol(two[3])] : [];
    if (!two || !a || !b || isMetal(a) || isMetal(b) || a.z === 1 || b.z === 1 || a === b) return [];
    const [n, k] = [Number(two[2] || 1), Number(two[4] || 1)];
    return [`Two nonmetals, so the name counts the atoms: ${n > 1 ? `${COUNT[n]}- is ${n}, and ` : ''}${COUNT[k]}- is ${k}.`, `The second one ends in -ide: ${anionName(b)}.${n === 1 ? ' The first one never gets “mono”.' : ''}`];
  }
  const { plus, minus } = ions;
  const each = [charged(plus.text, plus.q), charged(minus.text, minus.q)];
  return [
    `The two ions are ${each[0]} (${plus.name}) and ${each[1]} (${minus.name}).`,
    plus.n === 1 && minus.n === 1 ? 'Their charges already cancel, so one of each is enough.' : `The charges have to cancel: ${many(plus.n, each[0])} make${plus.n === 1 ? 's' : ''} +${plus.n * plus.q}, and ${many(minus.n, each[1])} make${minus.n === 1 ? 's' : ''} −${-minus.n * minus.q}.`,
    ...(minus.group && minus.n > 1 && minus.text !== 'O2' ? [`${subscript(minus.text)} goes in brackets because there’s more than one of the whole group.`] : []),
    plus.metal && needsNumeral(plus.metal) ? `${plus.metal.name} can have more than one charge, so the name says which: ${plus.name}.` : 'The name is just the two ions, the positive one first. No counting words.',
  ];
}

/** "FeCl3" for "iron(III) chloride", or null when it isn't a name this knows how to build. */
export function formulaFor(raw: string): string | null {
  const s = raw.toLowerCase().replace(/sulph/g, 'sulf').replace(/aluminium/g, 'aluminum').replace(/caesium/g, 'cesium').replace(/\s*\(\s*([ivx]+)\s*\)\s*/g, '($1) ').replace(/\s+/g, ' ').trim();
  const wet = /^(.+?) (\w+)hydrate$/.exec(s);
  if (wet) {
    const base = formulaFor(wet[1]);
    const k = COUNT.indexOf(wet[2]);
    return base && k > 0 ? `${base}·${k > 1 ? k : ''}H2O` : null;
  }
  const acid = ACIDS.find(([, name]) => name === s);
  if (acid) return acid[0];

  const m = /^([a-z]+)(?:\(([ivx]+)\))? (.+)$/.exec(s);
  if (!m) return null;
  const said = OTHER_NAMES[m[3]] ?? m[3];
  const poly = POLYATOMIC.find((p) => p.q < 0 && p.name === said);
  const single = ELEMENTS.find((e) => !isMetal(e) && anionCharge(e) !== null && anionName(e) === said);
  const ion: Ion | null = poly ? { text: poly.f, name: poly.name, q: poly.q, group: true } : said === 'peroxide' ? { text: 'O2', name: said, q: -2, group: true } : single ? { text: single.symbol, name: said, q: anionCharge(single)!, group: false } : null;
  const latin = LATIN[m[1]];
  const metal: Element | null = latin ? bySymbol(latin[0]) : m[1].length > 2 ? findElement(m[1]) : null;
  if (ion && (m[1] === 'ammonium' || (metal && isMetal(metal)))) {
    const known = metal ? metalCharges(metal) : [1];
    // A metal with several charges has to say which: "iron oxide" could be two things.
    const q = latin?.[1] ?? (m[2] ? ROMAN.indexOf(m[2]) : metal && needsNumeral(metal) && known.length > 1 ? 0 : known[0]);
    if (q < 1 || (metal && !needsNumeral(metal) && !known.includes(q))) return null;
    // Mercury(I) comes in pairs, Hg₂²⁺.
    const twin = metal?.symbol === 'Hg' && q === 1;
    if (ion.name === 'peroxide') return q === 1 ? `${metal?.symbol}2O2` : q === 2 ? `${metal?.symbol}O2` : null;
    const each = twin ? 2 : q;
    const g = gcd(each, -ion.q);
    const [a, b] = [-ion.q / g, each / g];
    const cation = twin ? (a > 1 ? `(Hg2)${a}` : 'Hg2') : metal ? metal.symbol + (a > 1 ? a : '') : a > 1 ? `(NH4)${a}` : 'NH4';
    return cation + (b > 1 ? (ion.group ? `(${ion.text})${b}` : ion.text + b) : ion.text);
  }

  // Two nonmetals: the prefixes are the counts.
  const words = /^([a-z]+) ([a-z]+)$/.exec(s);
  if (!words) return null;
  const counted = (w: string, find: (x: string) => Element | null, must: boolean): [Element, number] | null => {
    for (let k = COUNT.length - 1; k >= 1; k--) {
      // "Monoxide" and "tetroxide" drop a letter.
      for (const p of [COUNT[k], COUNT[k].replace(/[ao]$/, '')]) {
        if (!w.startsWith(p)) continue;
        const el = find(w.slice(p.length));
        if (el) return [el, k];
      }
    }
    const el = must ? null : find(w);
    return el ? [el, 1] : null;
  };
  const nonmetal = (x: string) => { const e = x.length > 2 ? findElement(x) : null; return e && !isMetal(e) ? e : null; };
  const ide = (x: string) => ELEMENTS.find((e) => !isMetal(e) && anionName(e) === x && /ide$/.test(x)) ?? null;
  const [a, b] = [counted(words[1], nonmetal, false), counted(words[2], ide, true)];
  return a && b && a[0] !== b[0] ? `${a[0].symbol}${a[1] > 1 ? a[1] : ''}${b[0].symbol}${b[1] > 1 ? b[1] : ''}` : null;
}
