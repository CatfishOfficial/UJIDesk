import type { Markup } from '../../math/markup';
import { askNum, askPick, choiceOf, eqn, fail, has, int, khan, n, np, num, pick, pn, stepList, text, type Inputs, type KitDef, type KitField, type KitOk } from '../kit';
import { Plot } from '../figures';
import { plain } from '../math/geo';
import { formulaBox, gmol, KELVIN, kelvin, M, unitBox } from './chem';
import { combine, oxidation, sideText, type Change } from './oxidation';
import { readFormula, readSpecies, show } from './reaction';
import { Scene, T } from './sci';

/** Batteries and plating: cell potential, the Nernst equation, and Faraday's law. */

type Choice = Extract<KitField, { kind: 'choice' }>;
const q = (s: string): Markup => `"${s}"`;
const F = 96485;
const v2 = (v: number) => Number(v.toFixed(3));

/** Standard reduction potentials at 25 °C, in volts: what goes in, what comes out, electrons, E°. */
export const HALVES: [id: string, left: string, right: string, e: number, E: number][] = [
  ['f2', 'F2', 'F-', 2, 2.87], ['mno4', 'MnO4-', 'Mn2+', 5, 1.51], ['au', 'Au3+', 'Au', 3, 1.5], ['cl2', 'Cl2', 'Cl-', 2, 1.36], ['cr2o7', 'Cr2O7^2-', 'Cr3+', 6, 1.33], ['o2', 'O2', 'H2O', 4, 1.23], ['br2', 'Br2', 'Br-', 2, 1.07],
  ['ag', 'Ag+', 'Ag', 1, 0.8], ['fe3', 'Fe3+', 'Fe2+', 1, 0.77], ['i2', 'I2', 'I-', 2, 0.54], ['cu1', 'Cu+', 'Cu', 1, 0.52], ['cu', 'Cu2+', 'Cu', 2, 0.34], ['h', 'H+', 'H2', 2, 0], ['pb', 'Pb2+', 'Pb', 2, -0.13], ['sn', 'Sn2+', 'Sn', 2, -0.14], ['ni', 'Ni2+', 'Ni', 2, -0.25], ['co', 'Co2+', 'Co', 2, -0.28], ['cd', 'Cd2+', 'Cd', 2, -0.4], ['fe', 'Fe2+', 'Fe', 2, -0.44], ['cr', 'Cr3+', 'Cr', 3, -0.74], ['zn', 'Zn2+', 'Zn', 2, -0.76], ['mn', 'Mn2+', 'Mn', 2, -1.18], ['al', 'Al3+', 'Al', 3, -1.66], ['mg', 'Mg2+', 'Mg', 2, -2.37], ['na', 'Na+', 'Na', 1, -2.71], ['ca', 'Ca2+', 'Ca', 2, -2.87], ['k', 'K+', 'K', 1, -2.93], ['li', 'Li+', 'Li', 1, -3.05],
];
const S = (t: string) => show(readSpecies(t));
const couple = (h: (typeof HALVES)[number]) => `${S(h[1])} / ${S(h[2])}`;
const list = (first: string) => { const at = HALVES.find((h) => h[0] === first)!; return [at, ...HALVES.filter((h) => h !== at)].map((h) => ({ id: h[0], label: `${couple(h)}  ${np(h[4])} V` })); };
const ONE: Choice = { kind: 'choice', key: 'c_a', label: 'One half', options: list('zn') };
const TWO: Choice = { kind: 'choice', key: 'c_b', label: 'The other half', options: list('cu') };
/** The whole reaction of two halves, and how many electrons it moves. */
function pair(an: (typeof HALVES)[number], cat: (typeof HALVES)[number]) {
  const change = (from: string, to: string): Change => {
    const [left, right] = [readSpecies(from), readSpecies(to)];
    const el = (left.parts.find((p) => p.el.symbol !== 'O' && p.el.symbol !== 'H' ) ?? right.parts.find((p) => left.parts.some((y) => y.el === p.el)))!.el;
    const at = (x: typeof left) => oxidation(x).find((o) => o.el === el)!.ox;
    return { el, from: at(left), to: at(right), left, right };
  };
  const r = combine(change(an[2], an[1]), change(cat[1], cat[2]));
  return { line: r.final, e: r.e, ox: r.halves[0], red: r.halves[1] };
}
const isMetalBar = (s: string) => /^[A-Z][a-z]?$/.test(s);

/** Two beakers, a wire with electrons in it, and a salt bridge. */
function Cell({ an, cat, E, forced }: { an: (typeof HALVES)[number]; cat: (typeof HALVES)[number]; E: number; forced?: boolean }) {
  const bar = (h: (typeof HALVES)[number]) => (isMetalBar(h[2]) ? h[2] : 'Pt');
  const pot = (x: number, tone: string, h: (typeof HALVES)[number], name: string) => (
    <g>
      <path className="sci-fill" data-tone={tone} d={`M${x - 46},112 H${x + 46} V162 Q${x + 46},170 ${x + 38},170 H${x - 38} Q${x - 46},170 ${x - 46},162 Z`} />
      <path className="sci-line" d={`M${x - 46},92 V162 Q${x - 46},170 ${x - 38},170 H${x + 38} Q${x + 46},170 ${x + 46},162 V92`} />
      <rect x={x - 9} y={66} width={18} height={82} rx={3} className="sci-fill" data-tone="ink" stroke="var(--ink-3)" />
      <T x={x} y={84} small>{bar(h)}</T>
      <T x={x + (x < 160 ? -27 : 27)} y={140} small>{S(h[1])}</T>
      <T x={x} y={188}>{name}</T>
    </g>
  );
  return (
    <Scene label={`${bar(an)} is the anode and ${bar(cat)} is the cathode. Electrons go through the wire from left to right.`} w={320} h={194}>
      {pot(70, 'coral', an, 'anode (−)')}
      {pot(250, 'accent', cat, 'cathode (+)')}
      <path className="sci-line" d="M94,130 V104 Q94,96 102,96 H218 Q226,96 226,104 V130" strokeWidth={9} style={{ stroke: 'var(--line-strong)' }} />
      <T x={160} y={92} small>salt bridge</T>
      <path className="sci-line is-faint" d="M70,66 V30 H138 M182,30 H250 V66" />
      <path className="sci-flow" d="M70,66 V30 H138 M182,30 H250 V66" />
      <rect x={138} y={15} width={44} height={30} rx={8} className="sci-fill" data-tone={forced ? 'coral' : 'green'} />
      <T x={160} y={35}>{`${np(Number(E.toFixed(2)))} V`}</T>
      <T x={104} y={24} small>e⁻ →</T>
    </Scene>
  );
}
function cell(i: Inputs): KitOk {
  const [a, b] = [ONE, TWO].map((f) => HALVES.find((h) => h[0] === choiceOf(f, i))!);
  if (a === b) fail('Pick two different halves. Two of the same make 0 V.');
  const [cat, an] = a[4] >= b[4] ? [a, b] : [b, a];
  const { line, e, ox, red } = pair(an, cat);
  const E = v2(cat[4] - an[4]);
  if (E === 0) fail('Those two pull equally hard, so there’s no voltage.');
  const dG = (-e * F * E) / 1000;
  const lnK = (e * F * E) / (8.314 * 298.15);
  const logK = lnK / Math.LN10;
  const { steps, add } = stepList();
  add('Who pulls harder?', `${q(`${couple(cat)}:`)} ${n(cat[4])} "V",   ${q(`${couple(an)}:`)} ${n(an[4])} "V"`, `The higher one gets the electrons, so it’s reduced, at the cathode.`, 'cat');
  add('Flip the other one', q(`${sideText(ox.left)} → ${sideText(ox.right)}`), 'It gives up electrons, at the anode.', 'cat');
  add('Cathode minus anode', `E° = ${n(cat[4])} - ${pn(an[4])} = ${n(E)} "V"`, 'Use both numbers straight from the table. Don’t multiply them, even when you multiply the half-reactions.', 'E');
  add('The whole reaction', q(line), `${e} electron${e > 1 ? 's move' : ' moves'}.`, 'n');
  add('Free energy', `"ΔG°" = -nFE° = -${e} · 96485 · ${n(E)} ≈ ${n(Number(dG.toPrecision(4)))} "kJ"`, 'Negative, so it runs by itself.', 'G');
  const answer = `E° = ${n(E)} "V"`;
  return {
    ok: true, answer, answerPlain: `E° = ${np(E)} V`, answerSize: 'xl', steps, label: `Cell: ${couple(an)} and ${couple(cat)}`, caption: `${S(an[2])} is used up at the anode, and electrons flow to the ${S(cat[1])} side.`,
    details: [{ label: 'Reaction', value: q(line) }, { label: 'Short form', value: q(`${isMetalBar(an[2]) ? '' : 'Pt | '}${S(an[2])} | ${S(an[1])} || ${S(cat[1])} | ${S(cat[2])}${isMetalBar(cat[2]) ? '' : ' | Pt'}`) }, { label: 'ΔG°', value: `${n(Number(dG.toPrecision(4)))} "kJ"` }, { label: 'K at 25 °C', value: logK > 300 ? `10^{${Math.round(logK)}}` : n(Number((10 ** logK).toPrecision(2))) }],
    figure: <Cell an={an} cat={cat} E={E} />, quantities: [{ key: 'E', label: 'Cell potential', symbol: 'E', value: E, unit: 'V' }, { key: 'n', label: 'Electrons', symbol: 'n', value: e }],
    asks: [
      askPick({ id: 'cat', teach: 'Both numbers say how badly something **wants electrons**. The higher one wins them, so it’s the **cathode**.', prompt: 'Which half is the cathode?', context: `${q(`${couple(a)}:`)} ${n(a[4])},   ${q(`${couple(b)}:`)} ${n(b[4])}`, options: [couple(cat), couple(an)], why: `${np(cat[4])} is higher than ${np(an[4])}.`, after: `${q(`cathode: ${couple(cat)}`)}` }),
      askNum({ id: 'E', teach: 'The voltage is the **gap** between them: cathode − anode.', prompt: 'What’s the cell’s voltage?', context: `${n(cat[4])} - ${pn(an[4])}`, answer: E, slip: [[cat[4] + an[4], 'Subtract the anode, don’t add it.']], why: 'Minus a negative is a plus.', after: answer }),
      askNum({ id: 'n', teach: 'Match the electrons in the two halves, then add them up.', prompt: 'How many electrons move in the balanced reaction?', context: `${q(`${sideText(ox.left)} → ${sideText(ox.right)}`)};  ${q(`${sideText(red.left)} → ${sideText(red.right)}`)}`, answer: e, why: 'The smallest number both go into.', after: q(line) }),
      askNum({ id: 'G', teach: 'Free energy is **ΔG° = −nFE°**, with F = 96,485 coulombs in a mole of electrons. That gives joules.', prompt: 'What’s ΔG°, in kJ?', calc: `-${e}*96485*${E}/1000`, answer: dG, places: 0, why: 'Divide by 1000 to get kJ.', after: `"ΔG°" ≈ ${n(Number(dG.toPrecision(4)))} "kJ"` }),
    ],
    guide: { goal: 'Find the voltage of a battery.', idea: 'Every half has a number for how hard it pulls on electrons. Join two up, and the electrons run toward the **stronger pull**. The difference is the voltage.', plan: ['The higher E° is the cathode.', 'E° = cathode − anode.', 'Match electrons for the whole reaction.'], watch: ['Never multiply E°, even if you multiply the half-reaction.', 'An ox, red cat: ANode OXidation, REDuction CAThode.'], check: 'A battery’s voltage comes out positive.' },
  };
}

function nernst(i: Inputs): KitOk {
  const E0 = num(i, 'E0', 'E°'); const e = num(i, 'ne', 'the electrons', { above: 0, int: true });
  const back = !has(i, 'Q') && has(i, 'E');
  if (has(i, 'Q') && has(i, 'E')) fail('Leave Q or E empty, and UJI will find it.', 'E');
  if (!has(i, 'Q') && !back) fail('Type Q (products over reactants), or E to work backwards.', 'Q');
  const Tk = has(i, 'T') ? kelvin(i, 'T', 'the temperature')! : 298.15;
  const room = Math.abs(Tk - 298.15) < 0.2;
  const k = room ? 0.0592 : (8.314 * Tk * Math.LN10) / F;
  const { steps, add } = stepList();
  add('The Nernst equation', room ? 'E = E° - {0.0592/n} log Q' : 'E = E° - {RT/nF} ln Q', room ? 'At 25 °C, all the constants come to 0.0592.' : `At ${np(Tk)} K. Written with log, the front is ${np(Number(k.toPrecision(3)))}/n.`, 'set');
  let Q = back ? 0 : num(i, 'Q', 'Q', { above: 0 });
  let E = back ? num(i, 'E', 'E') : 0;
  let L: number;
  if (back) { L = ((E0 - E) * e) / k; Q = 10 ** L; add('Get log Q alone', `log Q = {${n(e)}(${n(E0)} - ${pn(E)})/${n(Number(k.toPrecision(3)))}} ${eqn(L)}`, undefined, 'L'); add('Undo the log', `Q = 10^{${n(L)}} ${eqn(Q)}`, undefined, 'x'); }
  else { L = Math.log10(Q); E = E0 - (k / e) * L; add('Take the log', `log ${n(Q)} ${eqn(L)}`, undefined, 'L'); add('Put it in', `E = ${n(E0)} - {${n(Number(k.toPrecision(3)))}/${n(e)}} · ${pn(L)} ${eqn(E)} "V"`, L > 0 ? 'More products than at the start, so the push is weaker.' : L < 0 ? 'Mostly reactants, so the push is stronger.' : 'Q is 1, so nothing changes.', 'x'); }
  const answer = back ? `Q ${eqn(Q)}` : `E ${eqn(Number(E.toPrecision(4)))} "V"`.replace('=', exactE(E) ? '=' : '≈');
  const span = Math.max(4, Math.abs(L) * 1.3);
  return {
    ok: true, answer, answerPlain: plain(answer), answerSize: 'xl', steps, label: `Nernst: E° = ${np(E0)} V`, caption: E < 0 ? 'E is negative, so it runs the other way.' : Math.abs(E) < 1e-6 ? 'A dead battery: it’s at equilibrium.' : back ? 'Products over reactants, each to its power.' : `${E < E0 ? 'Weaker' : E > E0 ? 'Stronger' : 'The same'} than at standard conditions.`.replace('The same than at', 'The same as at'),
    details: [{ label: 'E − E°', value: `${n(Number((E - E0).toPrecision(3)))} "V"` }, { label: 'Dead when Q is', value: Math.abs((E0 * e) / k) > 300 ? `10^{${Math.round((E0 * e) / k)}}` : n(Number((10 ** ((E0 * e) / k)).toPrecision(2)), 2, 0) }],
    figure: <Plot label="Voltage falling as products build up" x={[-span, span]} curves={[{ f: (x) => E0 - (k / e) * x }]} points={[{ x: 0, y: E0, label: 'E°', open: true }, { x: L, y: E, tone: 'coral', label: `${np(Number(E.toPrecision(3)))} V` }]} xName="log Q" yName="E (V)" />,
    quantities: [{ key: 'E', label: 'Cell potential', symbol: 'E', value: E, unit: 'V' }, { key: 'Q', label: 'Reaction quotient', symbol: 'Q', value: Q }],
    asks: [
      askPick({ id: 'set', teach: 'E° is for everything at 1 M. As the battery runs, **products build up** and reactants run out.', prompt: 'So what happens to the voltage?', options: ['It goes down', 'It goes up', 'It stays the same'], why: 'The push gets weaker until it’s dead, at equilibrium.', after: 'E = E° - {0.0592/n} log Q' }),
      askNum({ id: 'L', teach: back ? 'Work backwards: get log Q by itself.' : '**Q** is products over reactants, right now. The equation wants its log.', prompt: 'What’s log Q?', calc: back ? undefined : `log(${Q})`, answer: L, why: back ? 'n(E° − E) ÷ 0.0592.' : 'The power of 10 that gives Q.', after: `log Q ${eqn(L)}` }),
      askNum({ id: 'x', teach: back ? 'Undo the log with a power of 10.' : 'Now put it all in. Do the fraction first.', prompt: back ? 'What’s Q?' : 'What’s E, in volts?', answer: back ? Q : E, places: back ? undefined : 3, why: back ? '10 to that power.' : 'E° minus the correction.', after: answer }),
    ],
    guide: { goal: 'Find the voltage when things aren’t at 1 M.', idea: 'A fresh battery has lots of reactants pushing. As products pile up, the push fades. **Q** measures how far along it is.', plan: ['Q = products over reactants (leave out solids and water).', 'Take log Q.', 'E = E° − (0.0592/n) log Q.'], watch: ['n is the electrons in the balanced reaction.', '0.0592 is only for 25 °C.'], check: 'Q bigger than 1 should lower the voltage.' },
  };
}
const exactE = (E: number) => Math.abs(E - Number(E.toPrecision(4))) < 1e-9;

const SECS: Record<string, number> = { min: 60, s: 1, h: 3600 };
function faraday(i: Inputs): KitOk {
  const f = readFormula(text(i, 'f', 'Type the metal, like Cu.'), 'f');
  const mm = M(f);
  const e = num(i, 'z', 'the electrons', { above: 0, int: true });
  const u = i.tU in SECS ? i.tU : 'min';
  const gaps = ['I', 't', 'm'].filter((k) => !has(i, k));
  if (gaps.length !== 1) fail(gaps.length ? 'Fill in two of current, time and mass.' : 'Leave one of current, time and mass empty.', gaps[0] ?? 'm');
  const w = gaps[0];
  let I = w === 'I' ? NaN : num(i, 'I', 'the current', { above: 0 });
  let t = w === 't' ? NaN : num(i, 't', 'the time', { above: 0 }) * SECS[u];
  let m = w === 'm' ? NaN : num(i, 'm', 'the mass', { above: 0 });
  const { steps, add } = stepList();
  const asks: KitOk['asks'] = [];
  const name = show({ text: f.text, parts: f.parts, charge: 0, mass: mm, state: '', coef: null });
  let answer: Markup;
  if (w === 'm') {
    const Q = I * t; const mol = Q / F; const pm = mol / e; m = pm * mm;
    add('Charge = current × seconds', `Q = ${n(I)} · ${n(t)} = ${n(Q)} "C"`, u === 's' ? undefined : `${np(t / SECS[u])} ${u} is ${np(t)} s.`, 'Q');
    add('Moles of electrons', `{${n(Q)}/96485} ${eqn(mol)} "mol e⁻"`, 'One mole of electrons is 96,485 coulombs.', 'mol');
    add(`Moles of ${name}`, `{${n(mol)}/${e}} ${eqn(pm)} "mol"`, `Each ${name} takes ${e} electron${e > 1 ? 's' : ''}.`, 'mol');
    add('Grams', `${n(pm)} · ${gmol(mm)} ${eqn(m)} "g"`, undefined, 'x');
    answer = `m ${eqn(m)} "g"`;
    asks.push(askNum({ id: 'Q', teach: 'An amp is one **coulomb each second**. So charge = amps × seconds.', prompt: 'How many coulombs go through?', answer: Q, slip: u === 's' ? [] : [[I * (t / SECS[u]), 'Turn the time into seconds first.']], why: `${np(I)} × ${np(t)}.`, after: `Q = ${n(Q)} "C"` }), askNum({ id: 'mol', teach: 'Turn coulombs into **moles of electrons** by dividing by 96,485.', prompt: 'How many moles of electrons?', calc: `${Q}/96485`, answer: mol, why: 'Divide by F.', after: `${n(mol)} "mol e⁻" → ${n(pm)} ${q(`mol ${name}`)}` }), askNum({ id: 'x', teach: `Share the electrons out, ${e} for each ${name}, then multiply by the molar mass.`, prompt: 'What mass is that, in grams?', calc: `${Number(mol.toPrecision(6))}/${e}*${mm}`, answer: m, slip: [[mol * mm, `Divide by ${e} first: each ${name} needs ${e} electrons.`]], why: `Moles of ${name} × ${gmol(mm)}.`, after: answer }));
  } else {
    const pm = m / mm; const mol = pm * e; const Q = mol * F;
    add(`Moles of ${name}`, `{${n(m)}/${gmol(mm)}} ${eqn(pm)} "mol"`, undefined, 'mol');
    add('Moles of electrons', `${n(pm)} · ${e} ${eqn(mol)} "mol e⁻"`, `Each ${name} takes ${e} electron${e > 1 ? 's' : ''}.`, 'mol');
    add('Charge', `${n(mol)} · 96485 ${eqn(Q)} "C"`, undefined, 'Q');
    if (w === 't') { t = Q / I; add('Time = charge ÷ current', `t = {${n(Q)}/${n(I)}} ${eqn(t)} "s"${u === 's' ? '' : ` ≈ ${n(t / SECS[u])} "${u}"`}`, undefined, 'x'); answer = `t ${eqn(t / SECS[u])} "${u}"`; }
    else { I = Q / t; add('Current = charge ÷ seconds', `I = {${n(Q)}/${n(t)}} ${eqn(I)} "A"`, undefined, 'x'); answer = `I ${eqn(I)} "A"`; }
    asks.push(askNum({ id: 'mol', teach: 'Start from the grams: turn them into moles, then multiply by the electrons each one needs.', prompt: 'How many moles of electrons does it take?', calc: `${m}/${mm}*${e}`, answer: mol, why: `${np(m)} ÷ ${gmol(mm)} × ${e}.`, after: `${n(mol)} "mol e⁻"` }), askNum({ id: 'Q', teach: 'Each mole of electrons is 96,485 coulombs.', prompt: 'How many coulombs is that?', answer: Q, places: 0, why: 'Times F.', after: `Q ${eqn(Q)} "C"` }), askNum({ id: 'x', teach: 'Charge = current × seconds, turned around.', prompt: w === 't' ? `How long does it take, in ${u}?` : 'What current is that, in amps?', answer: w === 't' ? t / SECS[u] : I, why: w === 't' ? 'Charge ÷ current.' : 'Charge ÷ seconds.', after: answer }));
  }
  const rate = I / F / e * mm;
  return {
    ok: true, answer, answerPlain: plain(answer), answerSize: 'xl', steps, label: `Plating ${name}`, caption: w === 'm' ? `${name} made in ${np(t / SECS[u])} ${u} at ${np(I)} A.` : `To make ${np(m)} g of ${name}.`, details: [{ label: 'Charge', value: `${n(Number((I * t).toPrecision(4)))} "C"` }, { label: 'Electrons', value: `${n(Number(((I * t) / F).toPrecision(4)))} "mol"` }],
    figure: <Plot label={`${name} building up over time`} x={[-(t / SECS[u]) * 0.05, (t / SECS[u]) * 1.3]} curves={[{ f: (x) => rate * x * SECS[u], from: 0 }]} points={[{ x: t / SECS[u], y: m, tone: 'coral', label: `${np(Number(m.toPrecision(3)))} g` }]} xName={u} yName="grams" />,
    quantities: [{ key: 'm', label: 'Mass', symbol: 'm', value: m, unit: 'g' }, { key: 'Q', label: 'Charge', symbol: 'Q', value: I * t, unit: 'C' }, { key: 't', label: 'Time', symbol: 't', value: t, unit: 's' }], asks,
    guide: { goal: 'Link electricity to grams.', idea: 'Every atom needs a set number of **electrons** to turn into metal. So count the electrons that go through the wire, and you’ve counted the atoms.', plan: ['Amps × seconds = coulombs.', '÷ 96,485 = moles of electrons.', '÷ electrons for each atom = moles of metal.', '× molar mass = grams.'], watch: ['Time has to be in **seconds**.', 'Cu²⁺ takes 2 electrons, Ag⁺ takes 1.'], check: 'A few amps for a few minutes makes a gram or so.' },
  };
}

const B = (key: string, label: string, optional = false, suffix?: string): KitField => ({ kind: 'num', key, label, optional, suffix });
const METALS: [string, number][] = [['Cu', 2], ['Ag', 1], ['Au', 3], ['Zn', 2], ['Ni', 2], ['Al', 3], ['Cr', 3]];
const kit: KitDef = {
  modes: [
    { id: 'cell', label: 'Cell voltage', title: 'Build a battery from two halves', solve: cell, fields: [ONE, TWO], examples: [{ c_a: 'zn', c_b: 'cu' }, { c_a: 'ag', c_b: 'cu' }, { c_a: 'mg', c_b: 'cl2' }, { c_a: 'al', c_b: 'mno4' }], make: (r) => { const a = pick(r, HALVES); return { c_a: a[0], c_b: pick(r, HALVES.filter((h) => h[4] !== a[4]))[0] }; } },
    { id: 'nernst', label: 'Not at 1 M', title: 'The Nernst equation', solve: nernst, fields: [B('E0', 'E°', false, 'V'), B('ne', 'Electrons moved'), B('Q', 'Q (products ÷ reactants)', true), B('E', 'E', true, 'V'), unitBox('T', 'Temperature', KELVIN, '25')], examples: [{ E0: '1.10', ne: '2', Q: '100' }, { E0: '0.46', ne: '2', Q: '0.001' }, { E0: '1.10', ne: '2', E: '1.14' }], make: (r) => ({ E0: String(pick(r, [0.46, 0.78, 1.1, 1.56, 2])), ne: String(int(r, 1, 3)), Q: String(pick(r, [0.001, 0.01, 0.1, 10, 100, 1000])) }) },
    { id: 'faraday', label: 'Plating', title: 'Current, time and grams of metal', solve: faraday, fields: [formulaBox('f', 'Metal', 'Cu'), B('z', 'Electrons for each atom'), B('I', 'Current', true, 'A'), { kind: 'unit', key: 't', label: 'Time', units: Object.keys(SECS) }, B('m', 'Mass', true, 'g')], examples: [{ f: 'Cu', z: '2', I: '2.5', t: '30' }, { f: 'Ag', z: '1', I: '1.5', m: '10' }, { f: 'Al', z: '3', t: '2', tU: 'h', m: '50' }], make: (r) => { const [f, z] = pick(r, METALS); return { f, z: String(z), I: String(pick(r, [0.5, 1.5, 2, 3, 5, 10])), t: String(5 * int(r, 2, 18)), tU: 'min' }; } },
  ],
  khan: [khan('unit', 'Chemistry: Redox and electrochemistry', 'https://www.khanacademy.org/science/chemistry/oxidation-reduction')],
};
export default kit;
