import { useState } from 'react';
import type { Markup } from '../../math/markup';
import { askNum, askPick, choiceOf, eqn, has, khan, n, np, num, pick, stepList, type Inputs, type KitDef, type KitField, type KitOk } from '../kit';
import { Stack } from '../figures';
import { Scrub } from '../toys';
import { Scene, T } from './sci';

/** Water potential: how much water "wants" to move, and which way it goes. */

const R = 0.0831;
const s4 = (v: number) => Number(v.toPrecision(4));
const N = (key: string, label: string, suffix?: string, optional = false, placeholder?: string): KitField => ({ kind: 'num', key, label, suffix, optional, placeholder });
type Choice = Extract<KitField, { kind: 'choice' }>;
const SOLUTE: Choice = { kind: 'choice', key: 'c_i', label: 'Dissolved', options: [{ id: '1', label: 'sugar' }, { id: '2', label: 'salt (NaCl)' }, { id: '3', label: 'CaCl₂' }] };
const CELL: Choice = { kind: 'choice', key: 'c_c', label: 'Cell', options: [{ id: 'plant', label: 'plant' }, { id: 'animal', label: 'animal' }] };
/** Ψ written the way the markup likes it: Ψ_{s}. */
const PSI = 'Ψ', PS = 'Ψ_{s}', PP = 'Ψ_{p}';
const temp = (i: Inputs) => (has(i, 'T') ? num(i, 'T', 'the temperature', { min: -273 }) : 25);
/** −2.5 in brackets, 2.5 bare: for putting after a plus sign. */
const br = (v: number) => (v < 0 ? `(${n(v)})` : n(v));

/** A cell in a beaker: dots for what's dissolved, arrows for the water. */
function Cell({ cell, out, plant }: { cell: number; out: number; plant: boolean }) {
  const [o, setO] = useState(out);
  const d = o - cell; // + → water goes in
  const same = Math.abs(d) < 0.005;
  const k = Math.max(-1, Math.min(1, d / 6));
  const [w, h] = [104, 74];
  const m = plant ? Math.min(0, k) : k;
  const [iw, ih] = plant ? [(w - 10) * (1 + m * 0.42), (h - 10) * (1 + m * 0.42)] : [70 * (1 + m * 0.34), 58 * (1 + m * 0.34)];
  const lo = Math.min(-12, Math.floor(out - 2), Math.floor(cell - 2));
  const word = same ? 'Balanced: as much water goes in as out.' : d > 0 ? (plant ? 'Water goes in. The wall holds it: firm (turgid).' : d > 5 ? 'Water goes in. It swells, and may burst.' : 'Water goes in, so it swells.') : plant ? 'Water goes out. It pulls away from the wall.' : 'Water goes out, so it shrivels.';
  const dots = (count: number, seed: number) => Array.from({ length: count }, (_, j) => [(j * 0.7549 + seed) % 1, (j * 0.5698 + seed * 1.7) % 1]);
  return (
    <Stack>
      <Scene label={word} w={300} h={170}>
        <rect x={20} y={10} width={260} height={130} rx={10} className="sci-fill" data-tone="accent" opacity={0.5} />
        {dots(Math.round(Math.min(46, -o * 5)), 0.13).map(([a, b], j) => { const [x, y] = [28 + a * 244, 18 + b * 114]; return Math.abs(x - 150) < 62 && Math.abs(y - 75) < 47 ? null : <circle key={j} cx={x} cy={y} r={2.4} className="sci-fill-solid" data-tone="coral" />; })}
        {plant && <rect x={150 - w / 2} y={75 - h / 2} width={w} height={h} rx={8} className="osmo-wall" />}
        <g className="osmo-cell"><rect x={150 - iw / 2} y={75 - ih / 2} width={iw} height={ih} rx={plant ? 9 + -m * 14 : ih / 2} className="osmo-in" />{dots(Math.round(Math.min(18, -cell * 1.6)), 0.37).map(([a, b], j) => <circle key={j} cx={150 + (a - 0.5) * iw * 0.74} cy={75 + (b - 0.5) * ih * 0.7} r={2.4} className="sci-fill-solid" data-tone="coral" />)}</g>
        {!same && [-1, 1].map((s) => { const [far, near] = [150 + s * 100, 150 + s * 64]; const [a, b] = d > 0 ? [far, near] : [near, far]; const t = Math.sign(b - a); return <path key={s} className="osmo-arrow" strokeWidth={2 + Math.min(3, Math.abs(d) / 2)} d={`M${a},75 H${b} M${b - t * 8},68 L${b},75 L${b - t * 8},82`} />; })}
        <T x={150} y={160} small>{word}</T>
      </Scene>
      <Scrub label="Outside" min={lo} max={0} step={0.1} suffix="bar" value={o} onChange={setO} />
    </Stack>
  );
}

function solute(i: Inputs): KitOk {
  const C = num(i, 'C', 'the concentration', { min: 0 }); const T0 = temp(i); const ion = Number(choiceOf(SOLUTE, i)); const P = has(i, 'P') ? num(i, 'P', 'the pressure potential') : null;
  const K = T0 + 273; const s = -ion * C * R * K || 0; const total = s + (P ?? 0);
  const { steps, add } = stepList();
  add('Temperature in kelvin', `${n(T0)} + 273 = ${n(K)} "K"`, undefined, 'K');
  add('The solute potential', `${PS} = -"iCRT" = -(${n(ion)})(${n(C)})(0.0831)(${n(K)}) ${eqn(s)} "bar"`, ion === 1 ? 'Sugar stays in one piece, so i = 1.' : `It splits into ${ion} ions, so i = ${ion}.`, 's');
  if (P !== null) add('Add the pressure', `${PSI} = ${PS} + ${PP} = ${n(s4(s))} + ${br(P)} ${eqn(total)} "bar"`, 'Pressure pushes water out; dissolved stuff pulls it in.', 't');
  const answer = P === null ? `${PS} = ${n(s4(s))} "bar"` : `${PSI} = ${n(s4(total))} "bar"`;
  return {
    ok: true, answer, answerPlain: `${P === null ? 'Ψs' : 'Ψ'} = ${np(s4(P === null ? s : total))} bar`, answerSize: 'xl', steps, label: 'Water potential', caption: P === null ? 'In an open beaker there’s no pressure, so this is the whole water potential.' : `From ${np(s4(s))} for what’s dissolved and ${np(P)} for the pressure.`,
    details: [{ label: 'In megapascals', value: `${n(s4((P === null ? s : total) / 10))} "MPa"` }, ...(P === null ? [] : [{ label: 'Solute potential', value: `${n(s4(s))} "bar"` }])],
    quantities: [{ key: 'psi', label: 'Water potential', symbol: 'Ψ', value: total * 1e5, unit: 'Pa' }],
    asks: [
      askPick({ id: 'i', teach: '**i** counts the pieces one bit of it breaks into in water. Sugar stays whole. Salt splits up.', prompt: 'What’s i here?', options: [String(ion), ...['1', '2', '3'].filter((x) => x !== String(ion))], why: ion === 1 ? 'Sugar doesn’t split.' : ion === 2 ? 'Na⁺ and Cl⁻ make 2.' : 'Ca²⁺ and two Cl⁻ make 3.', after: `"i" = ${n(ion)}` }),
      askNum({ id: 'K', teach: 'Temperature goes in as **kelvin**: add 273.', prompt: `What’s ${np(T0)} °C in kelvin?`, answer: K, why: `${np(T0)} + 273.`, after: `${n(K)} "K"` }),
      ...(C ? [askNum({ id: 's', teach: 'Multiply all four and put a **minus** in front. Dissolved stuff always lowers water potential.', prompt: 'What’s the solute potential, in bar?', context: `${PS} = -"iCRT"`, answer: s, slip: [[-s, 'Right size, but it’s negative.']], why: `−${ion} × ${np(C)} × 0.0831 × ${np(K)}.`, after: `${PS} ${eqn(s)}` })] : []),
      ...(P === null ? [] : [askNum({ id: 't', teach: 'Water potential is both parts **added together**.', prompt: 'And the total, in bar?', answer: total, why: `${np(s4(s))} plus ${np(P)}.`, after: answer })]),
    ],
    guide: { goal: 'Find the water potential of a solution.', idea: 'Pure water scores **0**. Dissolving things makes the score negative, because water is busy holding on to them.', plan: ['Count the pieces, i.', 'Kelvin = °C + 273.', 'Ψs = −iCRT, with R = 0.0831.', 'Add the pressure if there is any.'], watch: ['Never forget the minus.', 'An open container has a pressure potential of 0.'], check: 'In an open beaker the answer can’t be above 0.' },
  };
}

function flow(i: Inputs): KitOk {
  const plant = choiceOf(CELL, i) === 'plant';
  const [s, p] = [num(i, 's', 'the cell’s solute potential', { max: 0 }), has(i, 'p') ? num(i, 'p', 'the cell’s pressure potential') : 0];
  const o = num(i, 'o', 'the solution’s water potential', { max: 0 });
  const cell = s + p; const d = o - cell; const same = Math.abs(d) < 1e-9;
  const way = same ? 'no net movement' : d > 0 ? 'water moves in' : 'water moves out';
  const ton = same ? 'isotonic' : d > 0 ? 'hypotonic' : 'hypertonic';
  const { steps, add } = stepList();
  add('The cell', `${PSI} = ${n(s)} + ${br(p)} = ${n(cell)} "bar"`, undefined, 'c');
  add('Compare with outside', `"cell" ${n(cell)} ${same ? '=' : cell > o ? '>' : '<'} "outside" ${n(o)}`, 'Water always moves from the higher number to the lower one.', 'w');
  if (plant && !same) add('Where it settles', `${PP} = ${n(o)} - (${n(s)}) = ${n(o - s)} "bar"`, o - s < 0 ? 'Below zero, so the cell goes limp and shrinks from its wall instead.' : 'Water keeps moving until both sides match. This is the pressure that takes.', 'e');
  return {
    ok: true, answer: `"${way}"`, answerPlain: way, answerSize: 'lg', steps, label: 'Water and a cell', caption: same ? 'Both sides match, so water goes both ways equally.' : `The solution is ${ton}: ${d > 0 ? 'the cell pulls harder on water.' : 'it pulls harder on water than the cell does.'}`,
    details: [{ label: 'Cell', value: `${n(cell)} "bar"` }, { label: 'Outside', value: `${n(o)} "bar"` }, ...(plant && !same && o - s >= 0 ? [{ label: 'Pressure at the end', value: `${n(o - s)} "bar"` }] : [])],
    figure: <Cell key={JSON.stringify(i)} cell={cell} out={o} plant={plant} />, quantities: [{ key: 'psi', label: 'Cell’s water potential', symbol: 'Ψ', value: cell * 1e5, unit: 'Pa' }],
    asks: [
      askNum({ id: 'c', teach: 'A cell’s water potential is its **solute** part plus its **pressure** part.', prompt: 'What’s the cell’s water potential, in bar?', answer: cell, why: `${np(s)} plus ${np(p)}.`, after: `${PSI} = ${n(cell)}` }),
      askPick({ id: 'w', teach: 'Water rolls **downhill**: from the higher number to the lower one. With negatives, −2 is higher than −5.', prompt: `The cell is ${np(cell)} and outside is ${np(o)}. Where does water go?`, options: same ? ['Both ways equally', 'Into the cell', 'Out of the cell'] : d > 0 ? ['Into the cell', 'Out of the cell', 'Both ways equally'] : ['Out of the cell', 'Into the cell', 'Both ways equally'], why: same ? 'They match.' : `${np(Math.max(o, cell))} is higher than ${np(Math.min(o, cell))}.`, after: `"${way}"` }),
      askPick({ id: 't', teach: '**Hyper**tonic: more dissolved outside. **Hypo**tonic: less. **Iso**tonic: the same.', prompt: 'So what do we call the solution?', options: [ton, ...['hypotonic', 'hypertonic', 'isotonic'].filter((x) => x !== ton)], why: same ? 'Equal pull on both sides.' : d > 0 ? 'It makes the cell gain water.' : 'It makes the cell lose water.', after: `"${ton}"` }),
    ],
    guide: { goal: 'Work out which way water moves.', idea: 'Think of water potential as height. Water flows **from high to low**, even when both are negative.', plan: ['Cell = solute part + pressure part.', 'Compare with outside.', 'Water goes to the lower one.'], watch: ['−8 is **lower** than −3.', 'Plant cells have walls, so they get firm. Animal cells can burst.'], check: 'Water goes toward the saltier side, unless pressure stops it.' },
  };
}

function iso(i: Inputs): KitOk {
  const [c1, m1, c2, m2] = [num(i, 'c1', 'the first concentration', { min: 0 }), num(i, 'm1', 'the first mass change'), num(i, 'c2', 'the second concentration', { min: 0 }), num(i, 'm2', 'the second mass change')];
  const T0 = temp(i); const K = T0 + 273;
  if (c1 === c2) return iso({ ...i, c2: String(c1 + 0.2) });
  const slope = (m2 - m1) / (c2 - c1);
  const { steps, add } = stepList();
  const C = c1 - m1 / slope; const s = -C * R * K;
  add('How fast the change drops', `{(${n(m2)}) - (${n(m1)})/${n(c2)} - ${n(c1)}} ${eqn(slope)} "% for each M"`, 'A straight line between your two results.', 'm');
  add('Where it crosses zero', `${n(c1)} - {${n(m1)}/${n(s4(slope))}} ${eqn(C)} "M"`, 'No change in mass means the solution matches the cells.', 'c');
  add('The cells’ water potential', `${PSI} = -"iCRT" = -(1)(${n(s4(C))})(0.0831)(${n(K)}) ${eqn(s)} "bar"`, 'Sugar solution, so i = 1.', 's');
  const answer: Markup = `${n(Number(C.toPrecision(3)))} "M"`;
  return { ok: true, answer, answerPlain: `${np(Number(C.toPrecision(3)))} M`, answerSize: 'xl', steps, label: 'Concentration inside cells', caption: `Sugar this strong matches the cells. Their water potential is about ${np(Number(s.toPrecision(3)))} bar.`, details: [{ label: 'Water potential', value: `${n(s4(s))} "bar"` }], quantities: [{ key: 'C', label: 'Matching concentration', symbol: 'C', value: C * 1000, unit: 'mol/m^3' }],
    asks: [askPick({ id: 'z', teach: 'Put potato in sugar water. If it **gains** mass, water went in. If it **loses** mass, water went out.', prompt: 'What does no change in mass mean?', options: ['The solution matches the cells', 'The cells died', 'There’s no water moving at all'], why: 'Water still moves, just equally both ways.', after: '"change" = 0' }), askNum({ id: 'c', teach: 'Draw a line through the two results and see where it **crosses zero**.', prompt: 'At what concentration, in M, is the change zero?', answer: C, why: 'It’s where the line meets 0%.', after: answer }), askNum({ id: 's', teach: 'Now use **−iCRT** with that concentration. Sugar has i = 1.', prompt: 'What’s the cells’ water potential, in bar?', answer: s, slip: [[-s, 'It’s negative.']], why: `−1 × ${np(s4(C))} × 0.0831 × ${np(K)}.`, after: `${n(s4(s))} "bar"` })],
    guide: { goal: 'Find how concentrated cells are, from a potato-core lab.', idea: 'The right solution makes **no change**. Find it from one that gained and one that lost.', plan: ['Line through both results.', 'Where does it cross 0%?', 'Put that into −iCRT.'], watch: ['Pick the two results on either side of zero.'], check: 'The answer should be between your two concentrations.' } };
}
const kit: KitDef = {
  modes: [
    { id: 'solute', label: 'Potential', title: 'How hard a solution pulls', solve: solute, fields: [N('C', 'Concentration', 'M'), SOLUTE, N('T', 'Temperature', '°C', true, '25'), N('P', 'Pressure potential', 'bar', true, '0')], examples: [{ C: '0.3', T: '27' }, { C: '0.15', c_i: '2', T: '20', P: '3' }], make: (r) => ({ C: String(pick(r, [0.1, 0.2, 0.25, 0.4, 0.5, 1])), T: String(pick(r, [20, 22, 25, 27])) }) },
    { id: 'flow', label: 'Which way?', title: 'Cell in a solution', solve: flow, fields: [N('s', 'Cell: solute', 'bar'), N('p', 'Cell: pressure', 'bar', true, '0'), N('o', 'Outside', 'bar'), CELL], examples: [{ s: '-8', p: '3', o: '-2' }, { s: '-7.5', o: '-12', c_c: 'animal' }, { s: '-6', p: '4', o: '-9' }], make: (r, c): Inputs => ({ s: String(-pick(r, [5, 6, 7, 8, 9])), p: String(choiceOf(CELL, c) === 'plant' ? pick(r, [0, 1, 2, 3, 4]) : 0), o: String(-pick(r, [0, 1, 2, 4, 6, 10, 12])) }) },
    { id: 'iso', label: 'Potato lab', title: 'Where nothing changes', solve: iso, fields: [N('c1', 'Weaker solution', 'M'), N('m1', 'Its mass change', '%'), N('c2', 'Stronger solution', 'M'), N('m2', 'Its mass change', '%'), N('T', 'Temperature', '°C', true, '25')], examples: [{ c1: '0.2', m1: '6', c2: '0.4', m2: '-4', T: '21' }], make: (r) => { const at = pick(r, [0.24, 0.28, 0.3, 0.32, 0.36]); const k = pick(r, [25, 40, 50]); return { c1: '0.2', m1: String(s4((at - 0.2) * k)), c2: '0.4', m2: String(s4((at - 0.4) * k)), T: String(pick(r, [20, 22, 25])) }; } },
  ],
  khan: [khan('video', 'Osmosis', 'https://www.khanacademy.org/science/ap-biology/cell-structure-and-function/mechanisms-of-transport-tonicity-and-osmoregulation/v/osmosis')],
};
export default kit;
