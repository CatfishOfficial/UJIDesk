import { Rational } from '../../math/rational';
import type { Markup } from '../../math/markup';
import { lewisOf } from '../../science/chem/lewis';
import { askNum, askPick, eqn, fail, has, khan, n, np, num, pick, stepList, text, type Inputs, type KitDef, type KitField, type KitOk } from '../kit';
import { formulaBox, gmol, M, shareFormula, shareReaction, steam, take } from './chem';
import { balance, pretty, readEquation, readFormula, show, write, type Equation, type Species } from './reaction';
import { Arrow } from '../figures';
import { Scene, T } from './sci';

/** Heat in reactions: from formation enthalpies, from bond energies, by Hess's law, and from a cup of water. */

const q = (s: string): Markup => `"${s}"`;
const sg = (v: number): Markup => (v < 0 ? `(${n(v)})` : n(v));
const k1 = (v: number) => Number(v.toFixed(1));

/** Standard enthalpies of formation at 25 °C, kJ/mol. */
const HF: Record<string, number> = {
  'H2O(l)': -285.8, 'H2O(g)': -241.8, CO2: -393.5, CO: -110.5, CH4: -74.8, C2H6: -84.7, C3H8: -103.8, C4H10: -125.6, C5H12: -146.4, C8H18: -249.9, C2H4: 52.3, C2H2: 226.7, C6H6: 49, CH4O: -238.7, C2H6O: -277.7, C2H4O2: -484.5, C6H12O6: -1273.3, C12H22O11: -2222.1,
  NH3: -46.1, N2H4: 50.6, NO: 90.3, NO2: 33.2, N2O: 82.1, N2O4: 9.2, HNO3: -174.1, SO2: -296.8, SO3: -395.7, H2S: -20.6, H2SO4: -814, HCl: -92.3, HF: -271.1, HBr: -36.4, HI: 26.5, H2O2: -187.8, O3: 142.7, PCl3: -287, PCl5: -374.9, CCl4: -135.4, CS2: 89.7,
  NaCl: -411.2, NaOH: -425.6, KCl: -436.7, KClO3: -397.7, CaCO3: -1206.9, CaO: -635.1, 'Ca(OH)2': -986.1, CaCl2: -795.8, Fe2O3: -824.2, Fe3O4: -1118.4, FeO: -272, Al2O3: -1675.7, MgO: -601.7, MgCl2: -641.3, CuO: -157.3, CuSO4: -771.4, ZnO: -350.5, SiO2: -910.9, TiO2: -944.7, AgCl: -127.1, NH4Cl: -314.4, NH4NO3: -365.6, Na2CO3: -1130.7, NaHCO3: -950.8, AlCl3: -704.2, P4O10: -2984, NaF: -573.6, KOH: -424.8,
};
export const keyOf = (x: Pick<Species, 'parts'>) => x.parts.map((p) => `${p.el.symbol}${p.n}`).sort().join();
const TABLE = new Map(Object.entries(HF).map(([f, v]) => [keyOf(readFormula(f.replace(/\((l|g)\)$/, ''))) + (/\(g\)$/.test(f) ? 'g' : ''), v]));
const PAIRS = ['H', 'N', 'O', 'F', 'Cl', 'Br', 'I'];
/** ΔH°f for one substance, or null when it isn't in the table. */
export function formation(x: Species, gasWater: boolean): number | null {
  if (x.charge) return null;
  if (x.parts.length === 1) {
    const { el, n: count } = x.parts[0];
    if (PAIRS.includes(el.symbol) ? count === 2 : count === 1 || (el.symbol === 'S' && count === 8) || (el.symbol === 'P' && count === 4)) return 0;
  }
  const k = keyOf(x);
  if (k === 'H2,O1') return TABLE.get(x.state === 'g' || (x.state !== 'l' && gasWater) ? 'H2,O1g' : 'H2,O1')!;
  return TABLE.get(k) ?? null;
}

/** A reaction with the student's own numbers kept if they balance (ΔH goes with them). */
export function reaction(i: Inputs, key = 'eq'): { e: Equation; all: Species[]; c: number[]; line: string } {
  const e = readEquation(i[key] ?? '', key);
  const all = [...e.left, ...e.right];
  const c = balance(e, key);
  const typed = all.map((x) => x.coef ?? 1);
  const mine = all.some((x) => x.coef !== null) && typed.every((v, j) => Math.abs(v / typed[0] - c[j] / c[0]) < 1e-9) ? typed : c;
  return { e, all, c: mine, line: write(e, mine, true) };
}

/** Start and end levels with the change between them. */
function Levels({ from, to, dH, hump = true }: { from: string; to: string; dH: number; hump?: boolean }) {
  const [a, b] = dH <= 0 ? [62, 122] : [122, 62];
  const top = Math.min(a, b) - 42;
  return (
    <Scene label={`Energy goes ${dH < 0 ? 'down' : 'up'} by ${np(k1(Math.abs(dH)))} kJ`} w={320} h={158}>
      <path className="sci-line is-faint" d="M18,8 V146 H306" />
      <T x={24} y={14} anchor="start" small>energy</T>
      {hump && <path className="sci-line" data-tone="accent" d={`M96,${a} C128,${a} 132,${top} 160,${top} S194,${b} 224,${b}`} />}
      <path className="sci-line" data-tone="accent" d={`M30,${a} H96 M224,${b} H294`} strokeWidth={3} />
      <T x={63} y={a + 16} small>{from}</T>
      <T x={259} y={b + 16} small>{to}</T>
      {!hump && <path className="sci-line is-faint is-dash" d={`M96,${a} H224`} />}
      {hump && <path className="sci-line is-faint is-dash" d={`M224,${a} H286`} />}
      <Arrow x1={274} y1={a} x2={274} y2={b + (b > a ? -3 : 3)} tone={dH < 0 ? 'coral' : 'green'} />
      <T x={266} y={(a + b) / 2 + 4} anchor="end">{`${np(k1(dH))} kJ`}</T>
    </Scene>
  );
}
export const heatWord = (dH: number) => (dH < 0 ? 'Exothermic: it gives out heat.' : dH > 0 ? 'Endothermic: it takes in heat.' : 'No heat either way.');

function formationMode(i: Inputs): KitOk {
  const rx = reaction(i);
  const gas = i.c_w === 'g';
  const mine = new Map<string, number>();
  if (has(i, 'own')) for (const part of i.own.split(/[,;]/).map((s) => s.trim()).filter(Boolean)) {
    const m = /^([A-Z(][\w()]*?)(?:\((?:s|l|g|aq)\))?\s*[:=]?\s+([-−–]?\d[\d.]*)$/.exec(part) ?? fail(`UJI can’t read “${part}”. Write it like C8H18 -249.9.`, 'own');
    mine.set(keyOf(readFormula(m[1], 'own')), Number(m[2].replace(/[−–]/, '-')));
  }
  const h = rx.all.map((x) => mine.get(keyOf(x)) ?? formation(x, gas));
  const gap = h.findIndex((v) => v === null);
  if (gap >= 0) fail(`UJI doesn’t have ΔH°f for ${show(rx.all[gap])}. Type it in the last box, like ${rx.all[gap].text} -100.`, 'own');
  const H = h as number[];
  const L = rx.e.left.length;
  const sum = (a: number, b: number) => rx.all.slice(a, b).reduce((t, _, j) => t + rx.c[a + j] * H[a + j], 0);
  const [r, p] = [sum(0, L), sum(L, rx.all.length)];
  const dH = p - r;
  const terms = (a: number, b: number): Markup => rx.all.slice(a, b).map((_, j) => `${rx.c[a + j] > 1 ? `${rx.c[a + j]} · ` : ''}${sg(H[a + j])}`).join(' + ');
  const { steps, add } = stepList();
  add('Look up each one', rx.all.map((x, j) => `${q(`${show(x)}:`)} ${n(H[j])}`).join(',   '), `ΔH°f in kJ/mol. Elements in their normal form are 0.`, 'zero');
  add('Products', `${terms(L, rx.all.length)} ${eqn(k1(p))} "kJ"`, 'Each one times its number in front.', 'p');
  add('Reactants', `${terms(0, L)} ${eqn(k1(r))} "kJ"`, undefined, 'p');
  add('Products minus reactants', `"ΔH" = ${n(k1(p))} - ${sg(k1(r))} = ${n(k1(dH))} "kJ"`, heatWord(dH), 'dH');
  const answer = `"ΔH" = ${n(k1(dH))} "kJ"`;
  const elem = rx.all.find((_, j) => H[j] === 0);
  return {
    ok: true, answer, answerPlain: `ΔH = ${np(k1(dH))} kJ`, steps, label: `ΔH of ${rx.line}`, caption: `${heatWord(dH)} That’s for the reaction as it’s balanced here.`,
    details: [{ label: 'Balanced', value: q(rx.line) }, ...(rx.c[0] > 1 || L === 1 || !rx.e.left[0].coef ? [{ label: `For each mole of ${show(rx.all[0])}`, value: `${n(k1(dH / rx.c[0]))} "kJ"` }] : [])],
    figure: <Levels from="reactants" to="products" dH={dH} />, quantities: [{ key: 'dH', label: 'Heat of reaction', symbol: 'ΔH', value: dH, unit: 'kJ' }], things: [shareReaction(steam(rx.e, gas), rx.c)],
    asks: [
      ...(elem ? [askNum({ id: 'zero', teach: 'ΔH°f is the heat of **making** something from its elements. ', prompt: `So what’s ΔH°f of ${show(elem)}?`, answer: 0, why: 'It’s already an element, so there’s nothing to make.', after: q(`${show(elem)}: 0`) })] : []),
      askNum({ id: 'p', teach: 'Multiply each by its number in front, then add up one side at a time.', prompt: 'What do the products add up to, in kJ?', context: terms(L, rx.all.length), answer: k1(p), places: 1, why: 'Mind the minus signs.', after: `${n(k1(p))} "kJ"` }),
      askNum({ id: 'dH', teach: '**Products minus reactants**, always in that order.', prompt: 'What’s ΔH, in kJ?', context: `${n(k1(p))} - ${sg(k1(r))}`, answer: k1(dH), places: 1, slip: [[k1(-dH), 'That’s reactants minus products. Flip it.']], why: heatWord(dH), after: answer }),
    ],
    guide: { goal: 'Find the heat from formation enthalpies.', idea: 'Pretend you break everything down into elements, then build the products from scratch. The path doesn’t matter, only **where you start and end**.', plan: ['Look up ΔH°f for each one.', 'Times the number in front.', 'Products − reactants.'], watch: ['Elements in their normal form count as 0.', 'Water as a gas and as a liquid have different values.'], check: 'Burning things should always come out negative.' },
  };
}

/** Average bond energies, kJ/mol. C=O is the one in CO₂. */
const BOND: Record<string, number> = { 'H-H': 436, 'C-H': 413, 'H-N': 391, 'H-O': 463, 'F-H': 567, 'Cl-H': 431, 'Br-H': 366, 'H-I': 299, 'H-S': 339, 'C-C': 347, 'C=C': 614, 'C≡C': 839, 'C-N': 305, 'C=N': 615, 'C≡N': 891, 'C-O': 358, 'C=O': 799, 'C≡O': 1072, 'C-F': 485, 'C-Cl': 328, 'Br-C': 276, 'C-I': 240, 'C-S': 259, 'N-N': 163, 'N=N': 418, 'N≡N': 941, 'N-O': 201, 'N=O': 607, 'F-N': 272, 'Cl-N': 200, 'O-O': 146, 'O=O': 495, 'F-O': 190, 'Cl-O': 203, 'F-F': 155, 'Cl-Cl': 242, 'Br-Br': 193, 'I-I': 151, 'Br-Cl': 218, 'S-S': 266, 'O=S': 523 };
/** Every bond in one molecule: { "C-H": 4 }. */
function bondsOf(x: Species, key: string): Map<string, number> {
  const out = new Map<string, number>();
  const [c, h] = ['C', 'H'].map((s) => x.parts.find((p) => p.el.symbol === s)?.n ?? 0);
  // A plain chain, which is too long to try every shape of.
  if (x.parts.length === 2 && c > 5 && h === 2 * c + 2) return new Map([['C-C', c - 1], ['C-H', h]]);
  const l = lewisOf({ text: x.text, parts: x.parts });
  if ('error' in l) return fail(`UJI can’t work out the bonds in ${show(x)}. Bond energies are for small molecules, like CH4 or H2O.`, key);
  if (!l.bonds.length) fail(`${show(x)} has no bonds between atoms like that. Bond energies are for molecules.`, key);
  for (const b of l.bonds) {
    const name = [l.atoms[b.a].el.symbol, l.atoms[b.b].el.symbol].sort().join('-=≡'[b.order - 1] ?? '-');
    if (!(name in BOND)) fail(`UJI doesn’t have a bond energy for ${name.replace('-', '–')} in ${show(x)}.`, key);
    out.set(name, (out.get(name) ?? 0) + 1);
  }
  return out;
}
const bn = (s: string) => s.replace('-', '–');
function bonds(i: Inputs): KitOk {
  const rx = reaction(i);
  const L = rx.e.left.length;
  const tally = (a: number, b: number) => { const t = new Map<string, number>(); rx.all.slice(a, b).forEach((x, j) => bondsOf(x, 'eq').forEach((v, k) => t.set(k, (t.get(k) ?? 0) + v * rx.c[a + j]))); return t; };
  const [broken, made] = [tally(0, L), tally(L, rx.all.length)];
  const cost = (t: Map<string, number>) => [...t].reduce((s, [k, v]) => s + BOND[k] * v, 0);
  const [B, F] = [cost(broken), cost(made)];
  const dH = B - F;
  const list = (t: Map<string, number>): Markup => [...t].map(([k, v]) => `${v} · ${BOND[k]}`).join(' + ');
  const count = (t: Map<string, number>): Markup => [...t].map(([k, v]) => `${v} ${q(bn(k))}`).join(',   ');
  const { steps, add } = stepList();
  add('Bonds that break', count(broken), 'Everything on the left, times the numbers in front.', 'count');
  add('Breaking costs energy', `${list(broken)} = ${n(B)} "kJ"`, undefined, 'B');
  add('Bonds that form', count(made), 'Everything on the right.', 'count');
  add('Forming gives energy back', `${list(made)} = ${n(F)} "kJ"`, undefined, 'F');
  add('Broken minus formed', `"ΔH" = ${n(B)} - ${n(F)} = ${n(dH)} "kJ"`, heatWord(dH), 'dH');
  const answer = `"ΔH" ≈ ${n(dH)} "kJ"`;
  const [bk, bv] = [...broken][0];
  return {
    ok: true, answer, answerPlain: `ΔH ≈ ${np(dH)} kJ`, steps, label: `ΔH from bonds: ${rx.line}`, caption: `${heatWord(dH)} It’s an estimate, because these are average bond energies, with everything as a gas.`,
    details: [{ label: 'Balanced', value: q(rx.line) }, { label: 'To break', value: `${n(B)} "kJ"` }, { label: 'From forming', value: `${n(F)} "kJ"` }],
    figure: <Levels from="reactants" to="products" dH={dH} />, quantities: [{ key: 'dH', label: 'Heat of reaction', symbol: 'ΔH', value: dH, unit: 'kJ' }], things: [shareReaction(rx.e, rx.c)],
    asks: [
      askNum({ id: 'count', teach: 'Draw each molecule and count its bonds. Then multiply by the number in front.', prompt: `How many ${bn(bk)} bonds break?`, context: q(rx.line), answer: bv, why: 'All of them on the left side.', after: count(broken) }),
      askNum({ id: 'B', teach: 'Pulling atoms apart always **costs** energy.', prompt: 'How much does it take to break them all, in kJ?', context: list(broken), answer: B, why: 'Each bond’s energy times how many.', after: `${n(B)} "kJ"` }),
      askNum({ id: 'F', teach: 'Atoms snapping together always **gives** energy back.', prompt: 'How much comes from forming the new ones, in kJ?', context: list(made), answer: F, why: 'The same way, for the right side.', after: `${n(F)} "kJ"` }),
      askNum({ id: 'dH', teach: '**Broken minus formed**. (It’s the other way up from formation enthalpies.)', prompt: 'What’s ΔH, in kJ?', context: `${n(B)} - ${n(F)}`, answer: dH, slip: [[-dH, 'Other way around: broken − formed.']], why: heatWord(dH), after: answer }),
    ],
    guide: { goal: 'Estimate the heat from bonds.', idea: 'Think of magnets: you have to **pull** to separate them, and they **click** together by themselves. A reaction gives out heat when the new bonds are stronger than the old ones.', plan: ['Count the bonds on each side.', 'Add up their energies.', 'Broken − formed.'], watch: ['Breaking bonds never releases energy.', 'Double and triple bonds have their own values.'], check: 'It should be near the real value, but not exact.' },
  };
}

function hess(i: Inputs): KitOk {
  const target = readEquation(text(i, 't', 'Type the reaction you want ΔH for.'), 't');
  const steps0 = [1, 2, 3, 4].filter((k) => has(i, `r${k}`)).map((k) => ({ k, e: readEquation(i[`r${k}`], `r${k}`), h: num(i, `h${k}`, `ΔH for step ${k}`) }));
  if (steps0.length < 2) fail('Give at least two reactions with their ΔH.', steps0.length ? 'r2' : 'r1');
  const id = (x: Species) => `${keyOf(x)}|${x.charge}|${x.state}`;
  const vec = (e: Equation) => { const v = new Map<string, number>(); e.left.forEach((x) => v.set(id(x), (v.get(id(x)) ?? 0) - (x.coef ?? 1))); e.right.forEach((x) => v.set(id(x), (v.get(id(x)) ?? 0) + (x.coef ?? 1))); return v; };
  // The target needs real numbers too: balance it if it isn't.
  const tc = [...target.left, ...target.right];
  if (tc.every((x) => x.coef === null)) { const c = balance(target, 't'); tc.forEach((x, j) => { x.coef = c[j]; }); }
  const [tv, vs] = [vec(target), steps0.map((s) => vec(s.e))];
  const rl = (x: number) => Rational.parse(String(x)) ?? Rational.ZERO;
  const keys = [...new Set([...tv.keys(), ...vs.flatMap((v) => [...v.keys()])])];
  // Solve Σ aₖ · stepₖ = target.
  const rows = keys.map((k) => [...vs.map((v) => rl(v.get(k) ?? 0)), rl(tv.get(k) ?? 0)]);
  const m = vs.length;
  let r = 0;
  const piv: number[] = [];
  for (let c = 0; c < m && r < rows.length; c++) {
    const p = rows.findIndex((row, j) => j >= r && !row[c].isZero());
    if (p < 0) continue;
    [rows[r], rows[p]] = [rows[p], rows[r]];
    const by = rows[r][c];
    rows[r] = rows[r].map((v) => v.div(by));
    rows.forEach((row, j) => { if (j !== r && !row[c].isZero()) { const f = row[c]; rows[j] = row.map((v, z) => v.sub(f.mul(rows[r][z]))); } });
    piv.push(c); r++;
  }
  if (rows.some((row, j) => j >= r && !row[m].isZero())) fail('Those reactions can’t be combined into the one you want. Check for a typo, or a (g) and (l) that don’t match.', 't');
  const a = vs.map((_, c) => { const j = piv.indexOf(c); return j < 0 ? Rational.ZERO : rows[j][m]; });
  const f = (x: Rational): Markup => (x.isInteger() ? String(x.n) : `{${x.n}/${x.d}}`);
  const words = (x: Rational) => { const s = x.abs(); const flip = x.sign() < 0; const by = s.isOne() ? '' : `multiply by ${s.isInteger() ? s.n : `${s.n}/${s.d}`}`; return x.isZero() ? 'leave it out' : flip && by ? `flip it, and ${by}` : flip ? 'flip it' : by || 'keep it as it is'; };
  const line = (e: Equation) => write(e, [...e.left, ...e.right].map((x) => x.coef ?? 1), true);
  const parts = steps0.map((s, j) => ({ ...s, a: a[j], out: a[j].toNumber() * s.h }));
  const dH = parts.reduce((t, p) => t + p.out, 0);
  const { steps, add } = stepList();
  parts.forEach((p, j) => add(`Reaction ${p.k}: ${words(p.a)}`, p.a.isZero() ? q(line(p.e)) : `${f(p.a)} · ${sg(p.h)} ${eqn(k1(p.out))} "kJ"`, `${line(p.e)}${p.a.sign() < 0 ? '. Flipping it flips the sign of ΔH.' : ''}`, j === 0 ? 'one' : undefined));
  const used = parts.filter((p) => !p.a.isZero());
  add('Add them up', `"ΔH" = ${used.map((p) => sg(k1(p.out))).join(' + ')} = ${n(k1(dH))} "kJ"`, 'Everything that isn’t in the one you want cancels.', 'dH');
  const p0 = used[0];
  const answer = `"ΔH" = ${n(k1(dH))} "kJ"`;
  return {
    ok: true, answer, answerPlain: `ΔH = ${np(k1(dH))} kJ`, steps, label: `Hess’s law: ${line(target)}`, caption: `${heatWord(dH)} For ${line(target)}.`, details: used.map((p) => ({ label: `Reaction ${p.k}: ${words(p.a)}`, value: `${n(k1(p.out))} "kJ"` })),
    figure: <Ladder parts={used.map((p) => p.out)} />, quantities: [{ key: 'dH', label: 'Heat of reaction', symbol: 'ΔH', value: dH, unit: 'kJ' }], things: [shareReaction(target, tc.map((x) => x.coef ?? 1))],
    asks: [
      askPick({ id: 'one', teach: 'Line the reactions up so that, added together, they make the one you want. You’re allowed to **flip** them and **multiply** them.', prompt: `What do you do with reaction ${p0.k}?`, context: q(line(p0.e)), options: [...new Set([words(p0.a), 'keep it as it is', 'flip it', 'multiply by 2'])].slice(0, 3), why: `That puts everything on the side ${line(target)} needs.`, after: `${f(p0.a)} · ${sg(p0.h)} = ${n(k1(p0.out))}` }),
      askNum({ id: 'dH', teach: 'Whatever you do to a reaction, do to its ΔH. Then add them.', prompt: 'What’s the total ΔH, in kJ?', context: used.map((p) => sg(k1(p.out))).join(' + '), answer: k1(dH), places: 1, why: 'The path doesn’t matter, only the start and the end.', after: answer }),
    ],
    guide: { goal: 'Build the reaction out of ones you know.', idea: 'Climbing a hill takes you up the same height whichever trail you use. **Hess’s law** says heat works that way too.', plan: ['Find something that’s in only one of the reactions.', 'Flip or multiply so it lands where you need it.', 'Do the same to ΔH.', 'Add, and check that the rest cancels.'], watch: ['Flip the reaction, flip the sign.', 'Double the reaction, double ΔH.'], check: 'Cross out what’s on both sides. Only your reaction should be left.' },
  };
}
/** Each step's ΔH, one after another. */
function Ladder({ parts }: { parts: number[] }) {
  const at = [0]; parts.forEach((p) => at.push(at[at.length - 1] + p));
  const [lo, hi] = [Math.min(...at), Math.max(...at)];
  const Y = (v: number) => 20 + ((hi - v) / (hi - lo || 1)) * 110;
  const W = 250 / parts.length;
  return (
    <Scene label="Each step's heat, adding up" w={320} h={150}>
      {at.map((v, j) => <path key={j} className="sci-line" data-tone={j === 0 || j === at.length - 1 ? 'accent' : 'ink'} d={`M${Math.max(20, 24 + (j - 1) * W)},${Y(v)} H${Math.min(300, 24 + (j + 1) * W)}`} strokeWidth={j === 0 || j === at.length - 1 ? 3 : 1.5} />)}
      {parts.map((p, j) => <g key={j}><Arrow x1={24 + (j + 0.5) * W} y1={Y(at[j])} x2={24 + (j + 0.5) * W} y2={Y(at[j + 1])} tone={p < 0 ? 'coral' : 'green'} /><T x={30 + (j + 0.5) * W} y={(Y(at[j]) + Y(at[j + 1])) / 2 + 4} anchor="start" small>{np(k1(p))}</T></g>)}
    </Scene>
  );
}

const MASS = { g: (v: number) => v, mL: (v: number) => v, kg: (v: number) => v * 1000 };
function cup(i: Inputs): KitOk {
  const m = take(i, 'm', MASS, 'the water', { above: 0 }) ?? fail('Give how much water there is.', 'm');
  const [a, b] = [num(i, 'a', 'the starting temperature'), num(i, 'b', 'the ending temperature')];
  if (a === b) fail('The temperature doesn’t change, so no heat moved.', 'b');
  const f = has(i, 'f') ? readFormula(i.f, 'f') : null;
  const g = has(i, 'g') ? num(i, 'g', 'the grams', { above: 0 }) : null;
  if (f && g === null) fail(`Give how many grams of ${pretty(f.text)} too.`, 'g');
  if (!f && g !== null) fail('Say what it is too, so UJI can count its moles.', 'f');
  const Q = (m * 4.184 * (b - a)) / 1000;
  const { steps, add } = stepList();
  add('How much the temperature changed', `ΔT = ${n(b)} - ${sg(a)} = ${n(b - a)} "°C"`, undefined, 'q');
  add('Heat the water got', `q = m c ΔT = ${n(m)} · 4.184 · ${sg(b - a)} ${eqn(Q * 1000)} "J" ${eqn(Q)} "kJ"`, '4.184 J warms 1 g of water by 1 °C.', 'q');
  add('The reaction is the other side', `"q of reaction" = ${n(-Q)} "kJ"`, Q > 0 ? 'The water warmed up, so the reaction gave that heat out.' : 'The water cooled down, so the reaction took that heat in.', 'sign');
  let answer: Markup = `${n(-Q)} "kJ"`; let plainA = `${np(-Q)} kJ`; let dH = -Q;
  if (f && g !== null) { const mol = g / M(f); dH = -Q / mol; add('Moles', `{${n(g)}/${gmol(M(f))}} ${eqn(mol)} "mol"`, undefined, 'dH'); add('Per mole', `"ΔH" = {${n(-Q)}/${n(mol)}} ${eqn(dH)} "kJ/mol"`, undefined, 'dH'); const r = Number(dH.toPrecision(4)); answer = `"ΔH" ${Math.abs(r - dH) < 1e-9 ? '=' : '≈'} ${n(r)} "kJ/mol"`; plainA = `ΔH ≈ ${np(r)} kJ/mol`; }
  return {
    ok: true, answer, answerPlain: plainA, steps, label: `Calorimetry: ${plainA}`, caption: heatWord(-Q), details: [{ label: 'Heat into the water', value: `${n(Q)} "kJ"` }, ...(f ? [{ label: 'Heat from the reaction', value: `${n(-Q)} "kJ"` }] : [])],
    figure: <Levels from="before" to="after" dH={f ? dH : -Q} hump={false} />, quantities: [{ key: 'dH', label: f ? 'Heat per mole' : 'Heat', symbol: 'ΔH', value: dH, unit: 'kJ' }], ...(f && g !== null ? { things: [shareFormula(f, g / M(f))] } : {}),
    asks: [
      askNum({ id: 'q', teach: 'Water’s temperature tells you how much heat it got: **q = mcΔT**.', prompt: 'How much heat did the water get, in kJ?', context: `${n(m)} · 4.184 · ${sg(b - a)}`, answer: Q, slip: [[Q * 1000, 'That’s in joules. Divide by 1000.']], why: 'Mass × 4.184 × the change, then ÷ 1000.', after: `${n(Q)} "kJ"` }),
      askPick({ id: 'sign', teach: 'Heat the water **gets** is heat the reaction **loses**.', prompt: `The water got ${Q > 0 ? 'warmer' : 'colder'}. So the reaction’s ΔH is…`, options: Q > 0 ? ['negative', 'positive', 'zero'] : ['positive', 'negative', 'zero'], why: Q > 0 ? 'It gave heat out.' : 'It took heat in.', after: `${n(-Q)} "kJ"` }),
      ...(f && g !== null ? [askNum({ id: 'dH', teach: 'Twice as much stuff gives twice the heat, so divide by the moles to compare fairly.', prompt: 'What’s ΔH, in kJ/mol?', context: `{${n(-Q)}/${n(g / M(f))}}`, answer: dH, why: 'Heat ÷ moles.', after: answer })] : []),
    ],
    guide: { goal: 'Find the heat of a reaction from a thermometer.', idea: 'You can’t see heat, but you can catch it in **water** and watch the temperature. A foam cup is enough.', plan: ['q = mcΔT for the water.', 'Flip the sign for the reaction.', '÷ moles for ΔH.'], watch: ['Use the mass of the water (or the whole solution), not of what you dropped in.'], check: 'Water got warmer? ΔH is negative.' },
  };
}

const reads = (v: string) => { try { const e = readEquation(v); return q(write(e, [...e.left, ...e.right].map((x) => x.coef ?? 1), true)); } catch { return null; } };
const readsB = (v: string) => { try { return q(reaction({ eq: v }).line); } catch { return null; } };
const RX = ['CH4 + O2 -> CO2 + H2O', 'C3H8 + O2 -> CO2 + H2O', 'N2 + H2 -> NH3', 'C2H4 + H2 -> C2H6', 'CaCO3 -> CaO + CO2', 'Fe2O3 + CO -> Fe + CO2', 'C2H6O + O2 -> CO2 + H2O', 'NH3 + O2 -> NO + H2O', 'SO2 + O2 -> SO3'];
const BRX = ['CH4 + O2 -> CO2 + H2O', 'H2 + Cl2 -> HCl', 'N2 + H2 -> NH3', 'C2H4 + H2 -> C2H6', 'H2 + O2 -> H2O', 'CH4 + Cl2 -> CH3Cl + HCl', 'C2H2 + H2 -> C2H6', 'H2 + F2 -> HF'];
const row = (k: number): KitField[] => [{ kind: 'expr', key: `r${k}`, label: `Reaction ${k}`, placeholder: ['C(s) + O2(g) -> CO2(g)', 'CO(g) + 1/2 O2(g) -> CO2(g)', '', ''][k - 1] || 'optional', optional: k > 2, reads, wants: 'reaction' }];
const kit: KitDef = {
  modes: [
    { id: 'formation', label: 'Formation', title: 'ΔH from formation enthalpies', solve: formationMode, fields: [{ kind: 'choice', key: 'c_w', label: 'Water is a', options: [{ id: 'l', label: 'liquid' }, { id: 'g', label: 'gas' }] }, { kind: 'expr', key: 'eq', label: 'The reaction', placeholder: 'CH4 + 2O2 -> CO2 + 2H2O', reads: readsB , wants: 'reaction' }, { kind: 'expr', key: 'own', label: 'Your own ΔH°f values', placeholder: 'only if UJI doesn’t have one: C8H18 -249.9', optional: true }], examples: [{ eq: 'CH4 + O2 -> CO2 + H2O', c_w: 'l' }, { eq: 'CaCO3 -> CaO + CO2' }, { eq: 'N2 + 3H2 -> 2NH3' }], make: (r) => ({ eq: pick(r, RX) }) },
    { id: 'bonds', label: 'Bond energies', title: 'ΔH from breaking and forming bonds', solve: bonds, fields: [{ kind: 'expr', key: 'eq', label: 'The reaction', placeholder: 'CH4 + 2O2 -> CO2 + 2H2O', reads: readsB , wants: 'reaction' }], examples: [{ eq: 'CH4 + O2 -> CO2 + H2O' }, { eq: 'H2 + Cl2 -> HCl' }, { eq: 'N2 + H2 -> NH3' }], make: (r) => ({ eq: pick(r, BRX) }) },
    { id: 'hess', label: 'Hess’s law', title: 'Add reactions to get the one you want', solve: hess, fields: [{ kind: 'expr', key: 't', label: 'The one you want', placeholder: '2C(s) + O2(g) -> 2CO(g)', reads, wants: 'reaction' }, ...row(1), ...row(2), ...row(3), { kind: 'num', key: 'h1', label: 'ΔH of 1', suffix: 'kJ' }, { kind: 'num', key: 'h2', label: 'ΔH of 2', suffix: 'kJ' }, { kind: 'num', key: 'h3', label: 'ΔH of 3', suffix: 'kJ', optional: true }], examples: [{ t: '2C(s) + O2(g) -> 2CO(g)', r1: 'C(s) + O2(g) -> CO2(g)', h1: '-393.5', r2: '2CO(g) + O2(g) -> 2CO2(g)', h2: '-566.0' }, { t: 'C(s) + 2H2(g) -> CH4(g)', r1: 'C(s) + O2(g) -> CO2(g)', h1: '-393.5', r2: '2H2(g) + O2(g) -> 2H2O(l)', h2: '-571.6', r3: 'CH4(g) + 2O2(g) -> CO2(g) + 2H2O(l)', h3: '-890.3' }], make: (r) => pick(r, [{ t: 'N2(g) + 2O2(g) -> 2NO2(g)', r1: 'N2(g) + O2(g) -> 2NO(g)', h1: '180.6', r2: '2NO(g) + O2(g) -> 2NO2(g)', h2: '-114.2' }, { t: '2S(s) + 3O2(g) -> 2SO3(g)', r1: 'S(s) + O2(g) -> SO2(g)', h1: '-296.8', r2: '2SO2(g) + O2(g) -> 2SO3(g)', h2: '-197.8' }, { t: 'C2H4(g) + H2(g) -> C2H6(g)', r1: 'C2H4(g) + 3O2(g) -> 2CO2(g) + 2H2O(l)', h1: '-1411', r2: '2H2(g) + O2(g) -> 2H2O(l)', h2: '-571.6', r3: '2C2H6(g) + 7O2(g) -> 4CO2(g) + 6H2O(l)', h3: '-3119.4' }, { t: 'P4(s) + 10Cl2(g) -> 4PCl5(s)', r1: 'P4(s) + 6Cl2(g) -> 4PCl3(l)', h1: '-1280', r2: 'PCl3(l) + Cl2(g) -> PCl5(s)', h2: '-124' }] as Inputs[]) },
    { id: 'cup', label: 'Calorimetry', title: 'From the temperature of some water', solve: cup, fields: [formulaBox('f', 'What reacts or dissolves', 'NH4NO3', { optional: true }), { kind: 'unit', key: 'm', label: 'Water', units: ['g', 'mL', 'kg'] }, { kind: 'num', key: 'a', label: 'Starts at', suffix: '°C' }, { kind: 'num', key: 'b', label: 'Ends at', suffix: '°C' }, { kind: 'num', key: 'g', label: 'How much of it', suffix: 'g', optional: true }], examples: [{ f: 'NH4NO3', g: '8.0', m: '100', a: '22.0', b: '16.1' }, { f: 'NaOH', g: '4.0', m: '200', a: '21.0', b: '26.3' }, { m: '250', a: '20', b: '45' }], make: (r) => { const a = 18 + r() * 6; const up = r() < 0.5; return { f: up ? pick(r, ['NaOH', 'CaCl2', 'KOH']) : pick(r, ['NH4NO3', 'NH4Cl', 'KNO3']), g: (2 + r() * 10).toFixed(1), m: String(Math.round(2 + r() * 8) * 50), a: a.toFixed(1), b: (a + (up ? 1 : -1) * (1.5 + r() * 5)).toFixed(1) }; } },
  ],
  khan: [khan('unit', 'Thermodynamics (AP Chemistry)', 'https://www.khanacademy.org/science/ap-chemistry-beta/x2eef969c74e0d802:thermodynamics')],
};
export default kit;
