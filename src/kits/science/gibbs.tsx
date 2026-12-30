import type { Markup } from '../../math/markup';
import { askNum, askPick, choiceOf, eqn, fail, has, int, khan, n, np, num, pick, pn, stepList, type Inputs, type KitDef, type KitField, type KitOk } from '../kit';
import { Plot, Stack } from '../figures';
import { plain } from '../math/geo';
import { KELVIN, kelvin, shareReaction, steam, unitBox } from './chem';
import { readFormula, show, write, type Species } from './reaction';
import { formation, keyOf, reaction } from './thermochem';
import { readEquation } from './reaction';

/** Will it happen by itself? ΔG from ΔH and ΔS, from tables, and its link to K. */

const q = (s: string): Markup => `"${s}"`;
const s4 = (v: number) => Number(v.toPrecision(4));
/** Kelvin to two places: 298.15. */
const K2 = (v: number) => Number(v.toFixed(2));
const R = 0.008314;

/** Standard entropies at 25 °C, J/(mol·K). */
const S0: Record<string, number> = {
  H2: 130.7, N2: 191.6, O2: 205.1, O3: 238.9, Cl2: 223.1, F2: 202.8, Br2: 152.2, I2: 116.1, C: 5.7, S: 32.1, Fe: 27.3, Al: 28.3, Mg: 32.7, Na: 51.3, K: 64.7, Ca: 41.6, Cu: 33.2, Zn: 41.6, Ag: 42.6, Si: 18.8, Pb: 64.8,
  'H2O(g)': 188.8, 'H2O(l)': 69.9, H2O2: 109.6, CO: 197.7, CO2: 213.7, CH4: 186.3, C2H6: 229.6, C3H8: 269.9, C4H10: 310.2, C8H18: 361.1, C2H4: 219.6, C2H2: 200.9, C6H6: 172.8, CH4O: 126.8, C2H6O: 160.7, C6H12O6: 212, NH3: 192.5, NO: 210.8, NO2: 240.1, N2O: 219.9, N2O4: 304.3, SO2: 248.2, SO3: 256.8, H2S: 205.8, HCl: 186.9, HF: 173.8, HBr: 198.7, HI: 206.6,
  NaCl: 72.1, NaOH: 64.5, KCl: 82.6, KClO3: 143.1, CaCO3: 92.9, CaO: 39.7, 'Ca(OH)2': 83.4, Fe2O3: 87.4, Fe3O4: 146.4, Al2O3: 50.9, MgO: 26.9, CuO: 42.6, ZnO: 43.7, SiO2: 41.8, NaHCO3: 101.7, Na2CO3: 135, NH4Cl: 94.6, NH4NO3: 151.1, AgCl: 96.2,
};
const TABLE = new Map(Object.entries(S0).map(([f, v]) => [`${keyOf(readFormula(f.replace(/\((l|g)\)$/, '')))}${/\(g\)$/.test(f) ? 'g' : ''}`, v]));
const entropy = (x: Species, gasWater: boolean): number | null => {
  const k = keyOf(x);
  return TABLE.get(k === 'H2,O1' && (x.state === 'g' || (x.state !== 'l' && gasWater)) ? 'H2,O1g' : k) ?? null;
};

const verdict = (dG: number) => (Math.abs(dG) < 1e-6 ? 'It’s at equilibrium: no push either way.' : dG < 0 ? 'It’s negative, so it can happen by itself.' : 'It’s positive, so it won’t happen by itself.');
/** ΔG against temperature, with the side where it runs by itself shaded. */
function Line({ dH, dS, T }: { dH: number; dS: number; T?: number }) {
  const f = (t: number) => dH - (t * dS) / 1000;
  const flip = dS !== 0 ? (1000 * dH) / dS : -1;
  const end = Math.max((T ?? 298) * 1.6, flip > 0 && flip < 6000 ? flip * 1.5 : 0, 500);
  return <Plot label="Free energy as it gets hotter" x={[-end * 0.04, end]} curves={[{ f, from: 0 }]} hlines={[{ y: 0 }]} shade={flip > 0 && flip < end ? [dH > 0 ? { f, from: flip, to: end, tone: 'green' } : { f, from: 0, to: flip, tone: 'green' }] : f(end / 2) < 0 ? [{ f, from: 0, to: end, tone: 'green' }] : []} points={[...(flip > 0 && flip < end ? [{ x: flip, y: 0, open: true, label: `${np(s4(flip))} K` }] : []), ...(T !== undefined ? [{ x: T, y: f(T), tone: 'coral' as const, label: `${np(Number(f(T).toPrecision(3)))}` }] : [])]} xName="kelvin" yName="ΔG (kJ)" />;
}
/** The four sign cases, with this one lit. */
function Signs({ dH, dS }: { dH: number; dS: number }) {
  const at = `${dH < 0 ? '-' : '+'}${dS < 0 ? '-' : '+'}`;
  return (
    <div className="gibbs-signs" role="img" aria-label="When a reaction runs by itself, for each pair of signs">
      <span /><b>ΔS +</b><b>ΔS −</b>
      {[['ΔH −', ['-+', 'always'], ['--', 'when it’s cold']], ['ΔH +', ['++', 'when it’s hot'], ['+-', 'never']]].map(([side, ...cells]) => [<b key={side as string}>{side as string}</b>, ...(cells as string[][]).map(([id, w]) => <span key={id} className={id === at ? 'is-lit' : ''}>{w}</span>)])}
    </div>
  );
}
const when = (dH: number, dS: number) => (dH < 0 && dS > 0 ? 'at every temperature' : dH > 0 && dS < 0 ? 'at no temperature' : dH > 0 ? 'above that temperature' : 'below that temperature');

function main(i: Inputs): KitOk {
  const gaps = ['dG', 'dH', 'dS', 'T'].filter((k) => !has(i, k));
  if (gaps.length !== 1) fail(gaps.length ? 'Fill in three of the four, and UJI finds the last one.' : 'Leave one box empty, and UJI will find it.', gaps[0] ?? 'dG');
  const w = gaps[0];
  const g = (k: string, what: string) => (k === w ? NaN : num(i, k, what));
  let [dG, dH, dS] = [g('dG', 'ΔG'), g('dH', 'ΔH'), g('dS', 'ΔS')];
  let T = w === 'T' ? NaN : kelvin(i, 'T', 'the temperature')!;
  const { steps, add } = stepList();
  if (w !== 'T' && (i.TU ?? '°C') !== 'K') add('Kelvin first', `T = ${n(K2(T))} "K"`, 'Add 273.15 to °C.');
  if (w !== 'dS') add('Match the units', `"ΔS" = ${n(dS)} "J/K" = ${n(dS / 1000)} "kJ/K"`, 'ΔH is in kJ and ΔS is in J, so divide ΔS by 1000.', 'u');
  add('Gibbs free energy', '"ΔG" = "ΔH" - T"ΔS"');
  let answer: Markup; let val: number;
  if (w === 'dG') { val = dG = dH - (T * dS) / 1000; add('Put it in', `"ΔG" = ${n(dH)} - ${n(K2(T))} · ${pn(dS / 1000)} ${eqn(s4(dG))} "kJ"`, verdict(dG), 'x'); answer = `"ΔG" ${eqn(s4(dG))} "kJ"`; }
  else if (w === 'dH') { val = dH = dG + (T * dS) / 1000; add('Turn it around', `"ΔH" = ${n(dG)} + ${n(K2(T))} · ${pn(dS / 1000)} ${eqn(s4(dH))} "kJ"`, undefined, 'x'); answer = `"ΔH" ${eqn(s4(dH))} "kJ"`; }
  else if (w === 'dS') { val = dS = (1000 * (dH - dG)) / T; add('Turn it around', `"ΔS" = {${n(dH)} - ${pn(dG)}/${n(K2(T))}} ${eqn((dH - dG) / T)} "kJ/K"`, undefined, 'x'); add('Back to J/K', `${n(s4(dS))} "J/K"`); answer = `"ΔS" ${eqn(s4(dS))} "J/K"`; }
  else {
    if (dS === 0) fail('With ΔS = 0, temperature makes no difference.', 'dS');
    val = T = (1000 * (dH - dG)) / dS;
    if (T <= 0) fail(dG === 0 ? `It never flips: with these signs it runs ${when(dH, dS)}.` : 'No temperature gives that. Check the signs.', 'dS');
    add(dG === 0 ? 'It flips where ΔG = 0' : 'Turn it around', `T = {${n(dH)}${dG ? ` - ${pn(dG)}` : ''}/${n(dS / 1000)}} ${eqn(s4(T))} "K"`, undefined, 'x'); answer = `T ${eqn(s4(T))} "K"`;
  }
  const flip = dS ? (1000 * dH) / dS : -1;
  return {
    ok: true, answer, answerPlain: plain(answer), answerSize: 'xl', steps, label: `ΔG from ΔH = ${np(s4(dH))} and ΔS = ${np(s4(dS))}`, caption: w === 'T' && dG === 0 ? `It runs by itself ${when(dH, dS)}.` : verdict(dG),
    details: [...(flip > 0 && !(w === 'T' && dG === 0) ? [{ label: 'It flips at', value: `${n(s4(flip))} "K"  "(${np(Number((flip - 273.15).toPrecision(4)))} °C)"` }] : []), ...(w === 'T' ? [{ label: 'In °C', value: `${n(Number((T - 273.15).toFixed(1)))} "°C"` }] : []), { label: 'Runs by itself', value: q(flip > 0 ? when(dH, dS).replace('that temperature', `${np(s4(flip))} K`) : when(dH, dS)) }],
    figure: <Stack><Signs dH={dH} dS={dS} /><Line dH={dH} dS={dS} T={T} /></Stack>,
    quantities: [{ key: 'dG', label: 'Free energy', symbol: 'ΔG', value: dG, unit: 'kJ' }, { key: 'T', label: 'Temperature', symbol: 'T', value: T, unit: 'K' }],
    asks: [
      ...(w !== 'dS' ? [askNum({ id: 'u', teach: 'Watch the units: ΔH comes in **kJ**, but ΔS comes in **J/K**.', prompt: 'What’s ΔS in kJ/K?', answer: dS / 1000, slip: [[dS * 1000, 'Divide by 1000, don’t multiply.']], why: 'Divide by 1000.', after: `"ΔS" = ${n(dS / 1000)} "kJ/K"` })] : []),
      askNum({ id: 'x', teach: w === 'T' && dG === 0 ? 'It flips from “no” to “yes” where **ΔG = 0**, which means ΔH = TΔS.' : '**ΔG = ΔH − TΔS**, with T in kelvin. Put in what you have.', prompt: `What’s ${plain(answer).split(/ [=≈]/)[0]}?`, answer: val!, slip: w === 'dG' ? [[dH - T * dS, 'Turn ΔS into kJ/K first.'], [dH + (T * dS) / 1000, 'It’s minus TΔS.']] : [], why: 'Work out TΔS first.', after: answer }),
      askPick({ id: 'v', teach: '**Negative** ΔG means it can happen by itself. Positive means it needs a push.', prompt: `With ΔH ${dH < 0 ? 'negative' : 'positive'} and ΔS ${dS < 0 ? 'negative' : 'positive'}, when does it run by itself?`, options: [...new Set([flip > 0 ? (dH > 0 ? 'When it’s hot' : 'When it’s cold') : dH < 0 ? 'Always' : 'Never', 'Always', 'Never', 'When it’s hot'])].slice(0, 3), why: flip > 0 ? `TΔS grows with temperature, and here that ${dS > 0 ? 'helps' : 'hurts'}.` : 'Both signs push the same way.', after: answer }),
    ],
    guide: { goal: 'See if a reaction can happen by itself.', idea: 'Nature likes two things: **giving out heat** (ΔH negative) and **getting messier** (ΔS positive). ΔG weighs them up, and heat makes messiness count for more.', plan: ['T in kelvin, ΔS in kJ/K.', 'ΔG = ΔH − TΔS.', 'Negative: yes. Positive: no.'], watch: ['ΔS is nearly always given in **J**, not kJ.', '“By itself” doesn’t mean fast. Rust is slow.'], check: 'Match the signs to the little table.' },
  };
}

function fromTable(i: Inputs): KitOk {
  const rx = reaction(i);
  const gas = choiceOf(WATER, i) === 'g';
  const T = has(i, 'T') ? kelvin(i, 'T', 'the temperature')! : 298.15;
  const H = rx.all.map((x) => formation(x, gas)); const S = rx.all.map((x) => entropy(x, gas));
  const miss = rx.all.find((_, j) => H[j] === null || S[j] === null);
  if (miss) fail(`UJI doesn’t have ${show(miss)} in its table. If you know ΔH and ΔS, use the first tab.`, 'eq');
  const L = rx.e.left.length;
  const sum = (v: (number | null)[], a: number, b: number) => rx.c.slice(a, b).reduce((t, c, j) => t + c * v[a + j]!, 0);
  const [Hr, Hp, Sr, Sp] = [sum(H, 0, L), sum(H, L, rx.all.length), sum(S, 0, L), sum(S, L, rx.all.length)];
  const [dH, dS] = [Number((Hp - Hr).toFixed(1)), Number((Sp - Sr).toFixed(1))];
  const dG = Number((dH - (T * dS) / 1000).toFixed(1));
  const { steps, add } = stepList();
  add('Look up ΔH°f and S°', rx.all.map((x, j) => `${q(`${show(x)}:`)} ${n(H[j]!)}, ${n(S[j]!)}`).join(';  '), 'ΔH°f in kJ/mol, S° in J/(mol·K). Elements have ΔH°f = 0, but their S° isn’t 0.', 'S');
  add('ΔH: products minus reactants', `${n(Number(Hp.toFixed(1)))} - ${pn(Number(Hr.toFixed(1)))} = ${n(dH)} "kJ"`, 'Each one times its number in front.', 'S');
  add('ΔS: products minus reactants', `${n(Number(Sp.toFixed(1)))} - ${n(Number(Sr.toFixed(1)))} = ${n(dS)} "J/K"`, dS > 0 ? 'It gets messier: usually more gas than before.' : 'It gets tidier: usually less gas than before.', 'S');
  add('ΔG = ΔH − TΔS', `${n(dH)} - ${n(K2(T))} · ${pn(dS / 1000)} ≈ ${n(dG)} "kJ"`, verdict(dG), 'x');
  const answer = `"ΔG" ≈ ${n(dG)} "kJ"`;
  const flip = (1000 * dH) / dS;
  return {
    ok: true, answer, answerPlain: `ΔG ≈ ${np(dG)} kJ`, answerSize: 'xl', steps, label: `ΔG of ${rx.line}`, caption: verdict(dG), details: [{ label: 'ΔH', value: `${n(dH)} "kJ"` }, { label: 'ΔS', value: `${n(dS)} "J/K"` }, ...(flip > 0 ? [{ label: 'It flips at', value: `"about" ${n(Number(flip.toPrecision(3)))} "K"` }] : []), { label: 'Balanced', value: q(rx.line) }],
    figure: <Stack><Signs dH={dH} dS={dS} /><Line dH={dH} dS={dS} T={T} /></Stack>, quantities: [{ key: 'dG', label: 'Free energy', symbol: 'ΔG', value: dG, unit: 'kJ' }, { key: 'dS', label: 'Entropy change', symbol: 'ΔS', value: dS, unit: 'J/K' }], things: [shareReaction(steam(rx.e, gas), rx.c)],
    asks: [askNum({ id: 'S', teach: 'Entropy works like enthalpy: **products minus reactants**, each times its number in front.', prompt: 'What’s ΔS, in J/K?', context: `${n(Number(Sp.toFixed(1)))} - ${n(Number(Sr.toFixed(1)))}`, answer: dS, places: 1, why: 'Products minus reactants.', after: `"ΔS" = ${n(dS)} "J/K",  "ΔH" = ${n(dH)} "kJ"` }), askNum({ id: 'x', teach: 'Now **ΔG = ΔH − TΔS**, with ΔS in kJ/K.', prompt: 'What’s ΔG, in kJ?', answer: dG, places: 0, slip: [[dH - T * dS, 'Divide ΔS by 1000 first.']], why: `${np(dH)} − ${np(K2(T))} × ${np(dS / 1000)}.`, after: answer })],
    guide: { goal: 'Get ΔG from tables.', idea: 'Work out the heat (ΔH) and the messiness (ΔS) from tables, then weigh them up.', plan: ['Balance the reaction.', 'ΔH and ΔS: products − reactants.', 'ΔG = ΔH − TΔS.'], watch: ['An element’s ΔH°f is 0, but its **S° isn’t**.', 'Count moles of gas to guess the sign of ΔS.'], check: 'More gas on the right should make ΔS positive.' },
  };
}

function withK(i: Inputs): KitOk {
  const T = has(i, 'T') ? kelvin(i, 'T', 'the temperature')! : 298.15;
  const toK = has(i, 'G');
  if (toK === has(i, 'K')) fail(toK ? 'Leave ΔG° or K empty, and UJI will find it.' : 'Type ΔG° or K.', toK ? 'K' : 'G');
  const RT = R * T;
  const { steps, add } = stepList();
  add('How they’re linked', '"ΔG°" = -RT ln K', 'R is 0.008314 kJ/(mol·K).', 'v');
  add('RT', `0.008314 · ${n(K2(T))} ${eqn(RT)} "kJ/mol"`, undefined, 'x');
  let answer: Markup; let G: number; let K: number; let L: number;
  if (toK) {
    G = num(i, 'G', 'ΔG°'); L = -G / RT; K = Math.exp(L);
    add('Get ln K alone', `ln K = -{${G < 0 ? `(${n(G)})` : n(G)}/${n(RT)}} ${eqn(L)}`, undefined, 'x');
    const big = Math.abs(L) > 690;
    add('Undo the ln', big ? `K = 10^{${Math.round(L / Math.LN10)}}` : `K = e^{${n(L)}} ≈ ${n(Number(K.toPrecision(3)), 4, 0)}`, undefined, 'x');
    answer = big ? `K ≈ 10^{${Math.round(L / Math.LN10)}}` : `K ≈ ${n(Number(K.toPrecision(3)), 4, 0)}`;
  } else {
    K = num(i, 'K', 'K', { above: 0 }); L = Math.log(K); G = -RT * L || 0;
    add('Take ln K', `ln ${n(K, 4, 0)} ${eqn(L)}`, undefined, 'x');
    add('Put it in', `"ΔG°" = -${n(RT)} · ${pn(L)} ${eqn(s4(G))} "kJ/mol"`, undefined, 'x');
    answer = `"ΔG°" ≈ ${n(s4(G))} "kJ/mol"`;
  }
  const hasQ = has(i, 'Q'); let dG = G;
  if (hasQ) { const Q = num(i, 'Q', 'Q', { above: 0 }); dG = G + RT * Math.log(Q); add('Right now, with this Q', `"ΔG" = "ΔG°" + RT ln Q = ${n(s4(G))} + ${n(RT)} · ${pn(Math.log(Q))} ${eqn(s4(dG))} "kJ/mol"`, `${verdict(dG)} ${Math.log(Q) < L ? 'Q is less than K, so it makes more products.' : 'Q is more than K, so it goes backwards.'}`); }
  return {
    ok: true, answer, answerPlain: plain(answer), answerSize: 'xl', steps, label: toK ? `K from ΔG° = ${np(G)}` : `ΔG° from K = ${np(K)}`, caption: K > 1.0001 ? 'K is more than 1: mostly products.' : K < 0.9999 ? 'K is less than 1: mostly reactants.' : 'K is 1: evenly split.', details: [...(hasQ ? [{ label: 'ΔG right now', value: `${n(s4(dG))} "kJ/mol"` }] : []), { label: 'Temperature', value: `${n(K2(T))} "K"` }],
    figure: <Plot label="ΔG° falls as K grows" x={[Math.min(-6, (L / Math.LN10) * 1.3), Math.max(6, (L / Math.LN10) * 1.3)]} curves={[{ f: (x) => -RT * Math.LN10 * x }]} points={[{ x: L / Math.LN10, y: G, tone: 'coral', label: toK ? `K ≈ ${np(Number(K.toPrecision(3)))}` : `${np(Number(G.toPrecision(3)))} kJ` }]} xName="log K" yName="ΔG° (kJ)" />,
    quantities: [{ key: 'G', label: 'Standard free energy', symbol: 'ΔG', value: G, unit: 'kJ' }, { key: 'K', label: 'Equilibrium constant', symbol: 'K', value: K }],
    asks: [askPick({ id: 'v', teach: 'ΔG° and K say the same thing two ways. **Negative ΔG°** means products win.', prompt: `Here ${toK ? `ΔG° is ${G < 0 ? 'negative' : 'positive'}` : `K is ${K >= 1 ? 'more' : 'less'} than 1`}. So ${toK ? 'K is…' : 'ΔG° is…'}`, options: toK ? (G < 0 ? ['more than 1', 'less than 1'] : ['less than 1', 'more than 1']) : K >= 1 ? ['negative', 'positive'] : ['positive', 'negative'], why: 'Products winning means a big K and a negative ΔG°.', after: '"ΔG°" = -RT ln K' }), askNum({ id: 'x', teach: toK ? 'Get ln K alone, then undo it with e.' : 'Multiply −RT by ln K.', prompt: toK ? 'What’s ln K? (The next step is e to that power.)' : 'What’s ΔG°, in kJ/mol?', answer: toK ? L : G, why: toK ? '−ΔG° ÷ RT.' : '−RT × ln K.', after: answer })],
    guide: { goal: 'Go between ΔG° and K.', idea: 'A big push toward products (ΔG° very negative) means you end up with nearly all products (**K very big**).', plan: ['RT in kJ: 0.008314 × T.', 'ln K = −ΔG° ÷ RT.', 'K = e to that.'], watch: ['ΔG° in kJ needs R in kJ.', '**ΔG°** is for standard conditions. **ΔG** is for right now, and is 0 at equilibrium.'], check: 'Opposite sides of zero: ΔG° negative goes with ln K positive.' },
  };
}

type Choice = Extract<KitField, { kind: 'choice' }>;
const WATER: Choice = { kind: 'choice', key: 'c_w', label: 'Water is a', options: [{ id: 'l', label: 'liquid' }, { id: 'g', label: 'gas' }] };
const N = (key: string, label: string, suffix?: string): KitField => ({ kind: 'num', key, label, optional: true, suffix });
const TU = unitBox('T', 'Temperature', KELVIN, '25');
const reads = (v: string): Markup | null => { try { return q(write(readEquation(v), null, true)); } catch { return null; } };
const RX = ['CaCO3 -> CaO + CO2', 'N2 + H2 -> NH3', 'CH4 + O2 -> CO2 + H2O', 'H2O2 -> H2O + O2', 'SO2 + O2 -> SO3', 'N2O4 -> NO2', 'H2 + O2 -> H2O', 'Fe2O3 + CO -> Fe + CO2', 'KClO3 -> KCl + O2', 'NH3 + HCl -> NH4Cl'];
const kit: KitDef = {
  modes: [
    { id: 'gibbs', label: 'ΔG = ΔH − TΔS', title: 'Will it happen by itself?', solve: main, fields: [N('dH', 'ΔH', 'kJ'), N('dS', 'ΔS', 'J/K'), TU, N('dG', 'ΔG', 'kJ')], examples: [{ dH: '−92.2', dS: '−198.7', T: '25', TU: '°C' }, { dH: '178.3', dS: '160.5', dG: '0' }, { dH: '−890', dS: '−243', T: '298', TU: 'K' }], make: (r): Inputs => { const [dH, dS] = [int(r, 20, 300) * pick(r, [-1, 1]), int(r, 30, 300) * pick(r, [-1, 1])]; return dH / dS > 0 && r() < 0.35 ? { dH: String(dH), dS: String(dS), dG: '0' } : { dH: String(dH), dS: String(dS), T: String(pick(r, [298, 350, 400, 500])), TU: 'K' }; } },
    { id: 'table', label: 'From tables', title: 'ΔG of a reaction', solve: fromTable, fields: [{ kind: 'expr', key: 'eq', label: 'Reaction', placeholder: 'CaCO3 -> CaO + CO2', reads, wants: 'reaction' }, WATER, TU], examples: [{ eq: 'CaCO3 -> CaO + CO2' }, { eq: 'N2 + H2 -> NH3' }, { eq: 'CH4 + O2 -> CO2 + H2O' }], make: (r, c) => ({ eq: pick(r, RX.filter((x) => x !== c.eq)) }) },
    { id: 'K', label: 'ΔG° and K', title: 'Free energy and the balance point', solve: withK, fields: [N('G', 'ΔG°', 'kJ/mol'), N('K', 'K'), TU, N('Q', 'Q right now')], examples: [{ G: '−32.9' }, { K: '1.8e-5' }, { G: '−32.9', Q: '1e8' }], make: (r): Inputs => (r() < 0.5 ? { G: String(pick(r, [-1, 1]) * int(r, 5, 60)) } : { K: pick(r, ['1.8e-5', '2.5e3', '0.04', '150', '6.3e-8', '4.2e10']) }) },
  ],
  khan: [khan('unit', 'AP Chemistry: Thermodynamics', 'https://www.khanacademy.org/science/ap-chemistry-beta/x2eef969c74e0d802:thermodynamics')],
};
export default kit;
