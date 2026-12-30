import { BY_SYMBOL, type Element } from '../../science/elements';
import { enOf, isMetal } from '../../science/chem/atoms';
import { anionCharge } from '../../science/chem/ionic';
import { parseFormula } from '../../science/chem/formula';
import { fail } from '../kit';
import { balance, countOf, readSpecies, show, type Equation, type Species } from './reaction';

/** Oxidation numbers, who gains and loses electrons, and balancing by half-reactions. */

/** `ox` can be a fraction: iron in Fe3O4 averages 8/3. `why` is the rule that gave it. */
export interface Ox { el: Element; ox: number; n: number; why: string; /** The ion it's in, when an element shows up twice (NH4NO3). */ ion?: string }

const E = (s: string) => BY_SYMBOL[s.toLowerCase()];
/** Ions that split up formulas with two elements the rules can't settle. Longest first. */
const IONS: [string, number][] = [['Cr2O7', -2], ['C2H3O2', -1], ['CH3COO', -1], ['C2O4', -2], ['S2O3', -2], ['H2PO4', -1], ['HPO4', -2], ['HCO3', -1], ['HSO4', -1], ['MnO4', -1], ['CrO4', -2], ['ClO4', -1], ['ClO3', -1], ['ClO2', -1], ['BrO3', -1], ['IO3', -1], ['SCN', -1], ['OCN', -1], ['CNO', -1], ['NO3', -1], ['NO2', -1], ['SO4', -2], ['SO3', -2], ['CO3', -2], ['PO4', -3], ['ClO', -1], ['NH4', 1], ['CN', -1]];
const FIXED: Record<string, number> = { Al: 3, Zn: 2, Ag: 1, Cd: 2, Sc: 3, Ga: 3 };

export function oxidation(x: Pick<Species, 'text' | 'parts' | 'charge'>): Ox[] {
  const { parts, charge } = x;
  if (parts.length === 1) return [{ el: parts[0].el, n: parts[0].n, ox: charge / parts[0].n, why: charge ? (parts[0].n === 1 ? 'On its own, it’s just the charge.' : 'The charge is shared between them.') : 'An element by itself is 0.' }];
  // Ammonium's nitrogen isn't the same as the one it's paired with.
  if (/NH4/.test(x.text) && x.text !== 'NH4') { const split = byIons(x); if (split) return split; }
  const out = new Map<Element, Ox>();
  const set = (el: Element, ox: number, why: string) => out.set(el, { el, n: parts.find((p) => p.el === el)!.n, ox, why });
  const rest = () => parts.filter((p) => !out.has(p.el));
  const sum = () => [...out.values()].reduce((t, o) => t + o.ox * o.n, 0);
  const allMetal = parts.filter((p) => p.el.symbol !== 'H').every((p) => isMetal(p.el) || p.el.symbol === 'B');
  for (const { el } of parts) {
    if (el.symbol === 'F') set(el, -1, 'Fluorine is always −1.');
    else if (el.group === 1 && el.symbol !== 'H') set(el, 1, 'Group 1 metals are always +1.');
    else if (el.group === 2) set(el, 2, 'Group 2 metals are always +2.');
    else if (el.symbol in FIXED) set(el, FIXED[el.symbol], `${el.name} is always +${FIXED[el.symbol]} in a compound.`);
    else if (el.symbol === 'H') set(el, allMetal ? -1 : 1, allMetal ? 'With a metal, hydrogen is −1.' : 'Hydrogen is +1 with nonmetals.');
  }
  const last = (p: { el: Element; n: number }) => set(p.el, (charge - sum()) / p.n || 0, charge ? `Whatever makes the total ${charge > 0 ? '+' : '−'}${Math.abs(charge)}.` : 'Whatever makes the total 0.');
  if (!rest().length) { if (Math.abs(sum() - charge) > 1e-9) fail(`The rules don’t work for ${show({ ...x, mass: 0, state: '', coef: null })}. Check the formula and its charge.`); return parts.map((p) => out.get(p.el)!); }
  // Oxygen last when it's the only one left: that's how peroxides come out as −1.
  if (rest().length > 1 && rest().some((p) => p.el.symbol === 'O')) set(E('O'), -2, 'Oxygen is −2, except in peroxides.');
  if (rest().length > 1) {
    const split = byIons(x);
    if (split) return split;
    while (rest().length > 1) {
      const top = rest().reduce((a, b) => ((enOf(b.el) ?? 0) > (enOf(a.el) ?? 0) ? b : a));
      const q = anionCharge(top.el);
      if (q === null) fail(`UJI can’t settle the oxidation numbers in ${show({ ...x, mass: 0, state: '', coef: null })} from the rules.`);
      set(top.el, q!, `${top.el.name} pulls hardest on the electrons, so it takes its usual ${q! < 0 ? '−' : '+'}${Math.abs(q!)}.`);
    }
  }
  if (rest().length) last(rest()[0]);
  const O = out.get(E('O'));
  if (O && O.ox === -1) O.why = 'A peroxide: the other rules come first, so oxygen is −1.';
  return parts.map((p) => out.get(p.el)!);
}
/** NH4NO3 → the numbers in NH₄⁺ and in NO₃⁻, or null when it isn't made of ions we know. */
function byIons(x: Pick<Species, 'text' | 'parts' | 'charge'>): Ox[] | null {
  if (IONS.some(([ion]) => ion === x.text)) return null;
  const list = /NH4/.test(x.text) ? [...IONS].sort((a, b) => Number(b[0] === 'NH4') - Number(a[0] === 'NH4')) : IONS;
  for (const [ion, q] of list) {
    const m = new RegExp(`\\(${ion}\\)(\\d*)|${ion}(?![\\da-z])()`).exec(x.text);
    if (!m) continue;
    const k = Number(m[1] || 1);
    const r = parseFormula(ion);
    const left = x.text.slice(0, m.index) + x.text.slice(m.index + m[0].length);
    const o = left && parseFormula(left);
    if (!r.ok || !o || !o.ok) continue;
    const a = oxidation({ text: ion, parts: r.formula.parts, charge: q }).map((v) => ({ ...v, n: v.n * k, ion }));
    const twice = o.formula.parts.some((p) => r.formula.parts.some((y) => y.el === p.el && y.el.symbol !== 'O' && y.el.symbol !== 'H'));
    const b = oxidation({ text: left, parts: o.formula.parts, charge: x.charge - q * k }).map((v) => (twice ? { ...v, ion: left } : v));
    const all = x.text.indexOf(ion) < x.text.indexOf(left) ? [...a, ...b] : [...b, ...a];
    // The same element with the same number twice is one thing to say.
    return all.reduce<Ox[]>((t, v) => { const same = t.find((u) => u.el === v.el && u.ox === v.ox); if (same) same.n += v.n; else t.push({ ...v }); return t; }, []);
  }
  return null;
}
const FR: Record<string, string> = { '0.5': '1/2', '0.3333': '1/3', '0.6667': '2/3', '0.25': '1/4', '0.75': '3/4' };
/** "+7", "−2", "0", "+8/3". */
export function oxText(v: number): string {
  if (Math.abs(v) < 1e-9) return '0';
  const a = Math.abs(v);
  const s = v < 0 ? '−' : '+';
  if (Math.abs(a - Math.round(a)) < 1e-9) return `${s}${Math.round(a)}`;
  for (const d of [2, 3, 4, 5, 6]) if (Math.abs(a * d - Math.round(a * d)) < 1e-9) return `${s}${Math.round(a * d)}/${d}`;
  return `${s}${FR[a.toFixed(4)] ?? a.toFixed(2)}`;
}

export interface Change { el: Element; from: number; to: number; left: Species; right: Species }
/** Every element whose oxidation number is different on the two sides. */
export function changes(e: Equation): Change[] {
  const seen = (xs: Species[], el: Element) => xs.filter((x) => x.text !== 'e').flatMap((x) => oxidation(x).filter((o) => o.el === el).map((o) => ({ x, v: o.ox })));
  const els = [...new Set(e.left.flatMap((x) => x.parts.map((p) => p.el)))];
  const out: Change[] = [];
  const eq = (a: number, b: number) => Math.abs(a - b) < 1e-9;
  for (const el of els) {
    const [L, R] = [seen(e.left, el), seen(e.right, el)];
    if (!R.length) continue;
    let from = L.filter((a) => !R.some((b) => eq(a.v, b.v)));
    let to = R.filter((b) => !L.some((a) => eq(a.v, b.v)));
    if (!from.length && !to.length) continue;
    // Oxygen that comes from nowhere special comes from the water.
    const first = (xs: typeof L) => [xs.find((y) => y.x.text === 'H2O') ?? xs[0]];
    if (!from.length) from = first(L);
    if (!to.length) to = first(R);
    // Oxygen at −2 and hydrogen at +1 are in nearly everything: it's the unusual one that changes.
    const usual = el.symbol === 'O' ? -2 : el.symbol === 'H' ? 1 : null;
    const odd = <X extends { v: number }>(xs: X[]) => (usual !== null && xs.length > 1 && xs.some((y) => !eq(y.v, usual)) ? xs.filter((y) => !eq(y.v, usual)) : xs);
    from = odd(from);
    for (const a of from) for (const b of to) out.push({ el, from: a.v, to: b.v, left: a.x, right: b.x });
  }
  return out;
}

const plainWater = readSpecies('H2O');
const proton = readSpecies('H+');
const hydroxide = readSpecies('OH-');
const electron = readSpecies('e-');
const isAny = (x: Species, ...ys: Species[]) => ys.some((y) => y.text === x.text && y.charge === x.charge);
export interface Side { x: Species; n: number }
/** One half-reaction, and how it looked after each stage. */
export interface Half { gain: boolean; change: Change; left: Side[]; right: Side[]; e: number; stages: { atoms: string; water: string; acid: string; electrons: string }; times: number }
export const sideText = (xs: Side[]) => xs.filter((s) => s.n > 0).map((s) => `${s.n > 1 ? `${s.n} ` : ''}${show(s.x)}`).join(' + ') || '0';
const eqText = (l: Side[], r: Side[]) => `${sideText(l)} → ${sideText(r)}`;
const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);

function halfOf(c: Change): Half {
  const [L0, R0] = [c.el.symbol === 'H' && isAny(c.left, plainWater, hydroxide) ? proton : c.left, c.right];
  const [a, b] = [countOf(L0, c.el), countOf(R0, c.el)];
  const g = gcd(a, b);
  const [m, k] = [b / g, a / g];
  const odd = [...new Set([...L0.parts, ...R0.parts].map((p) => p.el))].find((el) => el.symbol !== 'O' && el.symbol !== 'H' && countOf(L0, el) * m !== countOf(R0, el) * k);
  if (odd) fail(`${odd.name} doesn’t balance between ${show(L0)} and ${show(R0)}. Write the reaction with ions, like MnO4- and Fe2+, and leave out the ones that only watch.`, 'eq');
  const left: Side[] = [{ x: L0, n: m }];
  const right: Side[] = [{ x: R0, n: k }];
  const atoms = eqText(left, right);
  const put = (d: number, x: Species) => { if (d) (d > 0 ? right : left).push({ x, n: Math.abs(d) }); };
  const count = (xs: Side[], s: string) => xs.reduce((t, y) => t + y.n * countOf(y.x, E(s)), 0);
  const q = (xs: Side[]) => xs.reduce((t, y) => t + y.n * y.x.charge, 0);
  const merge = (xs: Side[]) => { for (let j = xs.length - 1; j > 0; j--) { const f = xs.findIndex((y) => isAny(y.x, xs[j].x)); if (f < j) { xs[f].n += xs[j].n; xs.splice(j, 1); } } };
  put(count(left, 'O') - count(right, 'O'), plainWater); merge(left); merge(right);
  const water = eqText(left, right);
  put(count(left, 'H') - count(right, 'H'), proton); merge(left); merge(right);
  const acid = eqText(left, right);
  const e = q(left) - q(right);
  // More positive on the left means electrons are missing there: it gains them.
  if (e > 0) left.push({ x: electron, n: e }); else right.push({ x: electron, n: -e });
  if (!e) fail('No electrons move here, so it isn’t a redox reaction.', 'eq');
  return { gain: e > 0, change: c, left, right, e: Math.abs(e), stages: { atoms, water, acid, electrons: eqText(left, right) }, times: 1 };
}

export interface Redox { halves: [Half, Half]; e: number; acid: string; base?: { add: number; line: string }; final: string; watching: Species[] }
/** The half-reaction method, in acid or base. */
export function halves(input: Equation, basic: boolean): Redox {
  const e: Equation = { left: [...input.left], right: [...input.right] };
  let ch = changes(e);
  // Hydrogen peroxide's or oxygen's other product is water, which people leave out.
  if (ch.length === 1 && e.left.some((x) => ['H2O2', 'O2'].includes(x.text)) && !e.right.some((x) => x.text === 'H2O')) { e.right.push(plainWater); ch = changes(e); }
  const up = ch.filter((c) => c.to > c.from);
  const down = ch.filter((c) => c.to < c.from);
  if (!ch.length) fail('Nothing changes its oxidation number, so this isn’t a redox reaction.', 'eq');
  if (!up.length || !down.length) fail(`Something is ${up.length ? 'oxidized' : 'reduced'}, but nothing is ${up.length ? 'reduced' : 'oxidized'}. Add what’s missing to both sides.`, 'eq');
  if (up.length > 1 || down.length > 1) fail('More than two things change here, so it doesn’t split into two halves. Try one reaction at a time.', 'eq');
  const r = combine(up[0], down[0], basic);
  const used = r.halves.flatMap((h) => [h.change.left, h.change.right]);
  return { ...r, watching: [...e.left, ...e.right].filter((x) => !used.includes(x) && !isAny(x, plainWater, proton, hydroxide, electron)) };
}
/** Two changes, one losing and one gaining, put together so the electrons cancel. */
export function combine(up: Change, down: Change, basic = false): Omit<Redox, 'watching'> {
  const [ox, red] = [halfOf(up), halfOf(down)];
  if (ox.gain === red.gain) fail('UJI couldn’t split this into one half that loses electrons and one that gains them. Check the charges.', 'eq');
  const lcm = (ox.e * red.e) / gcd(ox.e, red.e);
  ox.times = lcm / ox.e; red.times = lcm / red.e;
  const net: { x: Species; n: number }[] = [];
  const pour = (xs: Side[], s: number) => xs.forEach((y) => { const f = net.find((z) => isAny(z.x, y.x)); if (f) f.n += s * y.n; else net.push({ x: y.x, n: s * y.n }); });
  // Left is positive, right is negative; what's on both sides cancels by itself.
  for (const h of [red, ox]) pour(h.left, h.times);
  for (const h of [red, ox]) pour(h.right, -h.times);
  const tidy = () => { const d = net.reduce((g, y) => gcd(g, Math.abs(y.n)), 0) || 1; net.forEach((y) => { y.n /= d; }); };
  const line = () => eqText(net.filter((y) => y.n > 0), net.filter((y) => y.n < 0).map((y) => ({ ...y, n: -y.n })));
  tidy();
  const acid = line();
  let base: Redox['base'];
  if (basic) {
    const h = net.find((y) => isAny(y.x, proton))?.n ?? 0;
    if (h) {
      const add = Math.abs(h);
      const other: Side[] = [{ x: hydroxide, n: add }];
      const L = net.filter((y) => y.n > 0 && !isAny(y.x, proton)).map((y) => ({ ...y }));
      const R = net.filter((y) => y.n < 0 && !isAny(y.x, proton)).map((y) => ({ x: y.x, n: -y.n }));
      const wet: Side[] = [{ x: plainWater, n: add }];
      const [l, r] = h > 0 ? [[...L, ...wet], [...R, ...other]] : [[...L, ...other], [...R, ...wet]];
      base = { add, line: eqText(l, r) };
      pour([{ x: proton, n: 1 }], -h);
      pour(wet, h > 0 ? 1 : -1);
      pour(other, h > 0 ? -1 : 1);
      tidy();
    } else base = { add: 0, line: acid };
  }
  return { halves: [ox, red], e: lcm, acid, base, final: line() };
}

/** Electrons handed over in a balanced reaction, the way its numbers in front count them. */
export function electronsMoved(e: Equation, ch: Change[], c = balance(e)): number {
  const all = [...e.left, ...e.right];
  const atoms = (x: Species, el: Element, v: number) => c[all.indexOf(x)] * oxidation(x).filter((o) => o.el === el && Math.abs(o.ox - v) < 1e-9).reduce((t, o) => t + o.n, 0);
  return ch.filter((k) => k.to > k.from).reduce((t, k) => t + Math.min(atoms(k.left, k.el, k.from), atoms(k.right, k.el, k.to)) * (k.to - k.from), 0);
}
