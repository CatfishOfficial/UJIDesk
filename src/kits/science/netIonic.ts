import { ELEMENTS } from '../../science/elements';
import { isMetal } from '../../science/chem/atoms';
import { ionsOf } from '../../science/chem/nomenclature';
import { fail } from '../fail';
import { ARROW, balance, pretty, readEquation, readSpecies, show, type Equation, type Species } from './reaction';

/**
 * What really happens when two solutions meet: the partners swap, whatever
 * doesn't dissolve (or turns into water or a gas) leaves, and the ions that
 * never did anything are crossed out.
 */

export interface Bit { text: string; q: number; n: number }
/** One thing in the beaker: whole, or as the ions it comes apart into. */
export interface Thing { text: string; state: Species['state']; ions: Bit[] | null; why: string }
type Pair = { plus: Bit; minus: Bit };

const STRONG: Record<string, [number, string, number]> = { HCl: [1, 'Cl', -1], HBr: [1, 'Br', -1], HI: [1, 'I', -1], HNO3: [1, 'NO3', -1], HClO4: [1, 'ClO4', -1], HClO3: [1, 'ClO3', -1], H2SO4: [2, 'SO4', -2] };
const WEAK: Record<string, [number, string, number]> = { HF: [1, 'F', -1], HC2H3O2: [1, 'C2H3O2', -1], CH3COOH: [1, 'C2H3O2', -1], C2H4O2: [1, 'C2H3O2', -1], HNO2: [1, 'NO2', -1], HCN: [1, 'CN', -1], H3PO4: [3, 'PO4', -3], H2S: [2, 'S', -2], HClO: [1, 'ClO', -1] };
const GROUP1 = ['Li', 'Na', 'K', 'Rb', 'Cs'];
/** Most eager to be an ion first. */
const ACTIVITY = ['Li', 'K', 'Ba', 'Sr', 'Ca', 'Na', 'Mg', 'Al', 'Mn', 'Zn', 'Cr', 'Fe', 'Cd', 'Co', 'Ni', 'Sn', 'Pb', 'H', 'Cu', 'Ag', 'Hg', 'Pt', 'Au'];
const USUAL: Record<string, number> = { Li: 1, K: 1, Ba: 2, Sr: 2, Ca: 2, Na: 1, Mg: 2, Al: 3, Mn: 2, Zn: 2, Cr: 3, Fe: 2, Cd: 2, Co: 2, Ni: 2, Sn: 2, Pb: 2, Cu: 2, Ag: 1, Hg: 2, Pt: 2, Au: 3 };
const HALOGENS = ['F2', 'Cl2', 'Br2', 'I2'];
const GAS = ['H2', 'O2', 'N2', 'F2', 'Cl2', 'CO2', 'SO2', 'H2S', 'NO', 'NO2', 'CO'];

/** The rules on every chemistry class's sheet: what dissolves, and which line says so. */
export function dissolves(plus: string, minus: string): { yes: boolean; why: string } {
  const p = pretty(plus);
  if (GROUP1.includes(plus)) return { yes: true, why: `${p} is in group 1, and those always dissolve.` };
  if (plus === 'NH4') return { yes: true, why: 'Ammonium compounds always dissolve.' };
  if (minus === 'NO3') return { yes: true, why: 'Nitrates always dissolve.' };
  if (minus === 'C2H3O2') return { yes: true, why: 'Acetates dissolve.' };
  if (/^ClO[34]$/.test(minus)) return { yes: true, why: 'Chlorates and perchlorates dissolve.' };
  if (/^(?:Cl|Br|I)$/.test(minus)) return ['Ag', 'Pb', 'Hg2'].includes(plus) || (plus === 'Hg' && minus === 'I') || (plus === 'Cu' && minus === 'I') ? { yes: false, why: `Chlorides, bromides and iodides dissolve, except with silver, lead and mercury(I)${/^(?:Hg|Cu)$/.test(plus) ? ' (and a few iodides like this one)' : ''}.` } : { yes: true, why: 'Chlorides, bromides and iodides dissolve, except with silver, lead or mercury(I).' };
  if (minus === 'F') return ['Mg', 'Ca', 'Sr', 'Ba', 'Pb'].includes(plus) ? { yes: false, why: 'Fluorides of magnesium, calcium, strontium, barium and lead don’t dissolve.' } : { yes: true, why: 'Most fluorides dissolve.' };
  if (minus === 'SO4') return ['Ba', 'Sr', 'Pb', 'Ca', 'Hg2', 'Ag'].includes(plus) ? { yes: false, why: 'Sulfates dissolve, except with barium, strontium, lead, calcium, silver and mercury(I).' } : { yes: true, why: 'Sulfates dissolve, except with barium, strontium, lead, calcium and silver.' };
  if (minus === 'OH') return ['Ba', 'Sr', 'Ca'].includes(plus) ? { yes: true, why: 'Hydroxides of calcium, strontium and barium dissolve (calcium’s only a little).' } : { yes: false, why: 'Hydroxides don’t dissolve, except with group 1, calcium, strontium and barium.' };
  if (minus === 'S') return ['Mg', 'Ca', 'Sr', 'Ba'].includes(plus) ? { yes: true, why: 'Sulfides of groups 1 and 2 dissolve.' } : { yes: false, why: 'Sulfides don’t dissolve, except with groups 1 and 2 and ammonium.' };
  if (/^(?:HCO3|HSO4|HSO3|H2PO4|MnO4|SCN|NO2|S2O3)$/.test(minus)) return { yes: true, why: 'Compounds of this ion dissolve.' };
  return { yes: false, why: `${{ CO3: 'Carbonates', PO4: 'Phosphates', CrO4: 'Chromates', SO3: 'Sulfites', C2O4: 'Oxalates' }[minus] ?? 'Compounds of this ion'} don’t dissolve, except with group 1 and ammonium.` };
}

const bracket = (f: string, n: number) => (n === 1 ? f : /[A-Z].*[A-Z]/.test(f) ? `(${f})${n}` : `${f}${n}`);
const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);
/** Two ions in the numbers that make the charges cancel. */
export function join(plus: Bit, minus: Bit): string {
  const g = gcd(plus.q, -minus.q);
  return bracket(plus.text, -minus.q / g) + bracket(minus.text, plus.q / g);
}
const saltOf = (text: string): Pair | null => {
  const t = ionsOf(text);
  return t && t.minus.text !== 'O' && t.minus.text !== 'O2' ? { plus: { text: t.plus.text, q: t.plus.q, n: t.plus.n }, minus: { text: t.minus.text, q: t.minus.q, n: t.minus.n } } : null;
};
const acidOf = (text: string) => STRONG[text] ?? WEAK[text] ?? null;
const element = (text: string) => ELEMENTS.find((e) => e.symbol === text) ?? null;

/** What state it's in, and whether it comes apart in water. */
export function look(x: Species, made = false): Thing {
  const { text, state } = x;
  if (text === 'H2O') return { text, state: state || 'l', ions: null, why: 'Water stays whole.' };
  const el = element(text);
  if (el) return { text, state: state || (text === 'Hg' ? 'l' : 's'), ions: null, why: 'An element on its own has no ions.' };
  const strong = STRONG[text];
  if (strong && state !== 'g') return { text, state: 'aq', ions: [{ text: 'H', q: 1, n: strong[0] }, { text: strong[1], q: strong[2], n: 1 }], why: 'A strong acid comes apart all the way.' };
  if (WEAK[text] && !(text === 'H2S' && made)) return { text, state: state || 'aq', ions: null, why: 'A weak acid stays together.' };
  if (GAS.includes(text)) return { text, state: state || 'g', ions: null, why: 'It bubbles off as a gas.' };
  if (/^(?:Br2|I2)$/.test(text)) return { text, state: state || (text === 'I2' ? 's' : 'l'), ions: null, why: 'An element on its own has no ions.' };
  if (text === 'NH3') return { text, state: state || (made ? 'g' : 'aq'), ions: null, why: made ? 'It bubbles off as a gas.' : 'A weak base stays together.' };
  const salt = saltOf(text);
  if (salt) {
    const rule = dissolves(salt.plus.text, salt.minus.text);
    const out = state === 's' || (!state && !rule.yes);
    return { text, state: out ? 's' : 'aq', ions: out ? null : [salt.plus, salt.minus], why: state === 's' && rule.yes ? 'You said it’s a solid, so it stays whole.' : state === 'aq' && !rule.yes ? 'You said it’s dissolved, so it comes apart.' : rule.why };
  }
  const oxide = ionsOf(text);
  if (oxide) return { text, state: state || 's', ions: null, why: 'Metal oxides stay whole.' };
  return fail(`UJI isn’t sure if ${pretty(text)} comes apart in water. This works for salts, acids, bases and metals.`, 'mix');
}

/** Taking an H⁺ makes some things fall apart into water and a gas. */
function withAcid(minus: Bit): string[] {
  if (minus.text === 'OH') return ['H2O'];
  if (/^H?CO3$/.test(minus.text)) return ['H2O', 'CO2'];
  if (/^H?SO3$/.test(minus.text)) return ['H2O', 'SO2'];
  if (minus.text === 'C2H3O2') return ['HC2H3O2'];
  return [join({ text: 'H', q: 1, n: 1 }, minus)];
}
export type How = 'swap' | 'metal' | 'halogen' | 'ammonia' | 'typed';

/** What the two of them make, or null when they just sit there together. */
export function products(a: Species, b: Species): { out: string[]; how: How } | { none: string } {
  const names = `${pretty(a.text)} and ${pretty(b.text)}`;
  // A lone metal pushes a less eager one out.
  const lone = [a, b].find((x) => { const el = element(x.text); return el && isMetal(el); });
  if (lone) {
    const other = lone === a ? b : a;
    const acid = STRONG[other.text] ?? (WEAK[other.text] || null);
    const salt = saltOf(other.text);
    if (!(lone.text in USUAL)) return fail(`UJI doesn’t know how eager ${pretty(lone.text)} is to react.`, 'mix');
    if (other.text === 'HNO3') return fail('Nitric acid does something messier with metals: it makes NO or NO₂, not hydrogen. Type the products too.', 'mix');
    if (!acid && !salt) return fail(`A metal needs a dissolved salt or an acid to react with here, and ${pretty(other.text)} is neither.`, 'mix');
    const against = acid ? 'H' : salt!.plus.text;
    if (salt && !look(other).ions) return { none: `${pretty(other.text)} doesn’t dissolve, so the metal can’t reach its ions.` };
    if (!acid && ['Li', 'K', 'Na', 'Ca', 'Ba', 'Sr'].includes(lone.text)) return fail(`${pretty(lone.text)} is so eager it reacts with the water itself, before it gets to the ${pretty(other.text)}.`, 'mix');
    const [p, q] = [ACTIVITY.indexOf(lone.text), ACTIVITY.indexOf(against)];
    if (q < 0) return fail(`UJI doesn’t know how eager ${against} is to react.`, 'mix');
    if (p === q) return { none: `It’s the same metal on both sides, so nothing swaps.` };
    if (p > q) return { none: `${lone.text} is **less** eager to react than ${against === 'H' ? 'hydrogen' : against}, so it can’t push it out.` };
    const anion = acid ? { text: acid[1], q: acid[2], n: 1 } : salt!.minus;
    return { out: [join({ text: lone.text, q: USUAL[lone.text], n: 1 }, anion), against === 'H' ? 'H2' : against], how: 'metal' };
  }
  const halogen = [a, b].find((x) => HALOGENS.includes(x.text));
  if (halogen) {
    const other = saltOf((halogen === a ? b : a).text);
    const was = other && HALOGENS.indexOf(`${other.minus.text}2`);
    if (!other || was === null || was < 0) return fail('A halogen swaps with a salt of another halogen, like Cl₂ + NaBr.', 'mix');
    if (HALOGENS.indexOf(halogen.text) >= was) return { none: `${pretty(halogen.text)} isn’t eager enough to push out ${pretty(`${other.minus.text}2`)}. Halogens get less eager going down.` };
    return { out: [join(other.plus, { text: halogen.text.slice(0, -1), q: -1, n: 1 }), `${other.minus.text}2`], how: 'halogen' };
  }
  const acids = [a, b].filter((x) => acidOf(x.text));
  if (acids.length === 2) return { none: 'Two acids have nothing to trade.' };
  if (acids.length === 1) {
    const acid = acidOf(acids[0].text)!;
    const other = acids[0] === a ? b : a;
    const anion = { text: acid[1], q: acid[2], n: 1 };
    if (other.text === 'NH3') return { out: [join({ text: 'NH4', q: 1, n: 1 }, anion)], how: 'ammonia' };
    const ox = ionsOf(other.text);
    if (ox && ox.minus.text === 'O') return { out: [join({ text: ox.plus.text, q: ox.plus.q, n: 1 }, anion), 'H2O'], how: 'swap' };
    const salt = saltOf(other.text);
    if (!salt) return fail(`UJI doesn’t know what ${pretty(other.text)} does with an acid. Type the products too.`, 'mix');
    if (salt.minus.text === anion.text) return { none: `They both have ${ion(anion)}, so swapping changes nothing.` };
    const fizz = /^(?:OH|H?CO3|H?SO3)$/.test(salt.minus.text);
    if (WEAK[acids[0].text] && !fizz) return fail(`${pretty(acids[0].text)} is a weak acid, and which way this one goes depends on how strong it is. Type the products too.`, 'mix');
    if (!fizz && salt.minus.text === 'S' && !look(other).ions && ['Cu', 'Ag', 'Hg', 'Pb'].includes(salt.plus.text)) return { none: `${pretty(other.text)} is so hard to dissolve that even an acid leaves it alone.` };
    if (!fizz && !look(other).ions && STRONG[`H${salt.minus.text}`]) return { none: `${pretty(other.text)} doesn’t dissolve, and the acid has nothing to pull out of it.` };
    return { out: [join(salt.plus, anion), ...withAcid(salt.minus)], how: 'swap' };
  }
  const [x, y] = [saltOf(a.text), saltOf(b.text)];
  if (!x || !y) return fail(`UJI can’t tell what ${names} make. This works for salts, acids, bases and metals. You can type the products too.`, 'mix');
  for (const s of [a, b]) if (!look(s).ions) return { none: `${pretty(s.text)} doesn’t dissolve, so its ions aren’t free to swap.` };
  if (x.plus.text === y.plus.text && x.plus.q === y.plus.q) return { none: `They both have ${ion(x.plus)}, so swapping changes nothing.` };
  if (x.minus.text === y.minus.text) return { none: `They both have ${ion(x.minus)}, so swapping changes nothing.` };
  const swapped: [Bit, Bit][] = [[x.plus, y.minus], [y.plus, x.minus]];
  if (swapped.some(([p, m]) => p.q === 3 && /^(?:CO3|S|SO3)$/.test(m.text))) return fail('A 3+ metal with carbonate, sulfite or sulfide falls apart in water instead of making a salt, so UJI leaves this one out. Type the products if your class gave them.', 'mix');
  return { out: swapped.flatMap(([p, m]) => (p.text === 'NH4' && m.text === 'OH' ? ['NH3', 'H2O'] : [join(p, m)])), how: 'swap' };
}
export const ion = (b: Bit): string => show({ text: b.text, charge: b.q } as Species);

export interface Net {
  mol: Equation; c: number[]; things: Thing[]; how: How;
  left: Bit3[]; right: Bit3[]; spectators: Bit3[];
  net: { e: Equation; c: number[] } | null;
}
/** Something in the ionic equation, with how many. */
export interface Bit3 { text: string; q: number; state: Species['state']; n: number }

const same = (a: Bit3, b: Bit3) => a.text === b.text && a.q === b.q && a.state === b.state;
function gather(things: Thing[], c: number[]): Bit3[] {
  const out: Bit3[] = [];
  const put = (b: Bit3) => { const was = out.find((o) => same(o, b)); if (was) was.n += b.n; else out.push(b); };
  things.forEach((t, j) => (t.ions ? t.ions.forEach((x) => put({ text: x.text, q: x.q, state: 'aq', n: x.n * c[j] })) : put({ text: t.text, q: 0, state: t.state, n: c[j] })));
  return out;
}
const asSpecies = (b: Bit3): Species => ({ ...readSpecies(b.text, 'mix'), text: b.text, charge: b.q, state: b.state, coef: null });

/** What was typed: two things, and the products if they were there. */
export function readMix(raw: string): { left: Species[]; right: Species[] | null } {
  // Names people use without the charge, for metals that nearly always have the same one.
  const s = raw.trim().replace(/\b(lead|copper|nickel|cobalt)\s+(?=[a-z])/gi, '$1(II) ').replace(/\bvinegar\b/gi, 'HC2H3O2');
  if (!s) return fail('Type what you’re mixing, like AgNO3 + NaCl.', 'mix');
  const [, after] = s.split(ARROW);
  if (after !== undefined && after.trim() && !/^\?+$/.test(after.trim())) return readEquation(s, 'mix');
  const before = s.split(ARROW)[0];
  return { left: readEquation(`${before} -> H2O`, 'mix').left, right: null };
}

export function netIonic(left: Species[], typed: Species[] | null): Net | { none: string } {
  const plain = (x: Species): Species => ({ ...x, coef: null });
  if ([...left, ...(typed ?? [])].some((x) => x.charge)) return fail('That one already shows its ions. Type the whole compounds, like AgNO3 + NaCl.', 'mix');
  let right: Species[] | null = typed?.map(plain) ?? null;
  let how: How = 'typed';
  if (!right) {
    const got = products(left[0], left[1]);
    if ('none' in got) return got;
    how = got.how;
    right = got.out.map((f) => readSpecies(f, 'mix'));
  }
  const things = [...left.map((x) => look(x)), ...right.map((x) => look(x, true))];
  const named = [...left.map(plain), ...right].map((x, j) => ({ ...x, state: things[j].state }));
  const mol: Equation = { left: named.slice(0, left.length), right: named.slice(left.length) };
  const c = balance(mol, 'mix');
  const [L, R] = [gather(things.slice(0, left.length), c), gather(things.slice(left.length), c.slice(left.length))];
  const spectators = L.flatMap((a) => { const b = R.find((r) => same(a, r)); return b ? [{ ...a, n: Math.min(a.n, b.n) }] : []; });
  const rest = (xs: Bit3[]) => xs.map((a) => ({ ...a, n: a.n - (spectators.find((s) => same(s, a))?.n ?? 0) })).filter((a) => a.n > 0);
  const [l, r] = [rest(L), rest(R)];
  if (!l.length || !r.length) return { mol, c, things, how, left: L, right: R, spectators, net: null };
  const g = [...l, ...r].reduce((k, a) => gcd(k, a.n), 0);
  return { mol, c, things, how, left: L, right: R, spectators, net: { e: { left: l.map(asSpecies), right: r.map(asSpecies) }, c: [...l, ...r].map((a) => a.n / g) } };
}
