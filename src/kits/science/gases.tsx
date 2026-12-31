import type { Markup } from '../../math/markup';
import { askNum, askPick, eqn, fail, has, khan, n, np, num, pick, stepList, text, type Inputs, type KitDef, type KitOk } from '../kit';
import { Bars, Row } from '../figures';
import { plain } from '../math/geo';
import { converting, formulaBox, fromAtm, fromKelvin, fromLitres, gmol, KELVIN, kelvin, LITRES, M, nameOf, PRESSURE, R_ATM, shareFormula, take, unitBox, unitIn } from './chem';
import { pretty, readFormula } from './reaction';
import { clamp, Scene, T } from './sci';

/** Gas laws the way chemistry class does them: liters, atmospheres, kelvin and R = 0.08206. */

/** A piston with the gas inside: how full, how many dots, how hot. */
function Piston({ v, dots, heat, name, lines }: { v: number; dots: number; heat: number; name: string; lines: string[] }) {
  const top = 118 - 92 * clamp(v, 0.12, 1);
  const col = `color-mix(in oklab, var(--coral) ${Math.round(clamp(heat, 0, 1) * 100)}%, var(--accent))`;
  return (
    <Scene label={`${name}: ${lines.join(', ')}`} w={140} h={176} cls="sci-piston">
      <rect x={31} y={top} width={78} height={118 - top} style={{ fill: col, opacity: 0.16 }} />
      <path className="sci-line" d="M30,14 V119 H110 V14" />
      <rect x={32} y={top - 8} width={76} height={8} rx={2} className="sci-body" />
      <path className="sci-line" d={`M70,${top - 8} V${Math.max(2, top - 30)}`} strokeWidth={4} />
      {Array.from({ length: Math.round(clamp(dots, 3, 26)) }, (_, k) => {
        // Spread evenly, but not in rows.
        const [a, b] = [(k * 0.618034) % 1, (k * 0.754878 + 0.31) % 1];
        return <circle key={k} className="sci-gas" cx={38 + a * 64} cy={top + 6 + b * Math.max(0, 106 - top)} r={2.6} style={{ fill: col, animationDelay: `${-((k * 137) % 900)}ms`, animationDuration: `${Math.round(1300 - 800 * clamp(heat, 0, 1))}ms`, ['--dx' as string]: `${(k % 2 ? 1 : -1) * (3 + (k % 4))}px`, ['--dy' as string]: `${(k % 3 ? 1 : -1) * Math.min(4, (118 - top) / 8)}px` }} />;
      })}
      <T x={70} y={134} small>{name}</T>
      {lines.map((l, j) => <T key={j} x={70} y={149 + j * 14}>{l}</T>)}
    </Scene>
  );
}
const heatOf = (t: number) => (t - 200) / 350;

function ideal(i: Inputs): KitOk {
  const gas = has(i, 'f') ? readFormula(i.f, 'f') : null;
  const m = gas ? M(gas) : null;
  const grams = i.nU === 'g';
  if (grams && has(i, 'n') && !m) fail('To use grams, say which gas it is.', 'f');
  const P = take(i, 'P', PRESSURE, 'the pressure', { above: 0 });
  const V = take(i, 'V', LITRES, 'the volume', { above: 0 });
  const N0 = has(i, 'n') ? num(i, 'n', 'the amount', { above: 0 }) : null;
  const N = N0 === null ? null : grams ? N0 / m! : N0;
  const Tk = kelvin(i, 'T', 'the temperature');
  const empty = [['P', P], ['V', V], ['n', N], ['T', Tk]].filter(([, x]) => x === null).map(([k]) => k as string);
  if (empty.length === 0) fail('Leave the one you’re looking for empty.', 'P');
  if (empty.length > 1) fail('Give three of the four, and leave one empty.', empty[1]);
  const { steps, add } = stepList();
  const asks: KitOk['asks'] = [];
  converting(add, i, [{ key: 'P', units: PRESSURE, to: 'atm', sym: 'P', value: P }, { key: 'V', units: LITRES, to: 'L', sym: 'V', value: V }, { key: 'T', units: KELVIN, to: 'K', sym: 'T', value: Tk }]);
  if (grams && N !== null) add('Grams to moles', `n = {${n(N0!)}/${gmol(m!)}} ${eqn(N)} "mol"`, `${pretty(gas!.text)} is ${gmol(m!)} g/mol.`, 'units');
  const find = empty[0] as 'P' | 'V' | 'n' | 'T';
  const [p, v, k, t] = [P !== null ? n(P) : 'P', V !== null ? n(V) : 'V', N !== null ? n(N) : 'n', Tk !== null ? n(Tk, 4) : 'T'];
  const F: Record<typeof find, [Markup, Markup, number, string]> = {
    P: ['P = {nRT/V}', `{${k} · 0.08206 · ${t}/${v}}`, (N! * R_ATM * Tk!) / V!, 'atm'],
    V: ['V = {nRT/P}', `{${k} · 0.08206 · ${t}/${p}}`, (N! * R_ATM * Tk!) / P!, 'L'],
    n: ['n = {PV/RT}', `{${p} · ${v}/0.08206 · ${t}}`, (P! * V!) / (R_ATM * Tk!), 'mol'],
    T: ['T = {PV/nR}', `{${p} · ${v}/${k} · 0.08206}`, (P! * V!) / (N! * R_ATM), 'K'],
  };
  const [rule, sub, value, u] = F[find];
  add('Ideal gas law, turned around', `PV = nRT "→" ${rule}`, 'R = 0.08206 L·atm/(mol·K), which is why it needs liters, atmospheres and kelvin.', 'rule');
  add('Put in the numbers', `${find} = ${sub} ${eqn(value)} "${u}"`, undefined, 'out');
  // Into the unit the empty box is set to.
  const want = find === 'P' ? unitIn(i, 'P', PRESSURE) : find === 'V' ? unitIn(i, 'V', LITRES) : find === 'T' ? unitIn(i, 'T', KELVIN) : grams && m ? 'g' : 'mol';
  const out = find === 'P' ? fromAtm(value, want) : find === 'V' ? fromLitres(value, want) : find === 'T' ? fromKelvin(value, want) : want === 'g' ? value * m! : value;
  const shownU = want.replace('^3', '³');
  if (want !== u) add(`Into ${shownU}`, `${n(value)} "${u}" ${eqn(out)} "${shownU}"`);
  const all = { P: P ?? value, V: V ?? value, n: N ?? value, T: Tk ?? value };
  const answer = `${find} ${eqn(out)} "${shownU}"`;
  if (Tk !== null && unitIn(i, 'T', KELVIN) !== 'K') asks.push(askNum({ id: 'units', teach: 'Gas laws only work from **absolute zero** up, so temperatures have to be in kelvin.', prompt: `What’s ${np(num(i, 'T', ''))} ${unitIn(i, 'T', KELVIN)} in kelvin?`, answer: Tk, places: 0, why: 'Add 273.15 to a Celsius temperature.', after: `T ≈ ${n(Tk)} "K"` }));
  asks.push(askPick({ id: 'rule', teach: '**PV = nRT** ties together all four: pressure, volume, moles and temperature.', prompt: `Which one gives ${find}?`, options: { P: ['nRT ÷ V', 'nRV ÷ T', 'V ÷ nRT'], V: ['nRT ÷ P', 'P ÷ nRT', 'nRP ÷ T'], n: ['PV ÷ RT', 'RT ÷ PV', 'PVRT'], T: ['PV ÷ nR', 'nR ÷ PV', 'PVn ÷ R'] }[find], why: 'Divide both sides by whatever is in the way.', after: rule }));
  asks.push(askNum({ id: 'out', teach: 'Put them in, with R = 0.08206.', prompt: `What’s ${find}, in ${u}?`, context: sub, answer: value, why: 'Everything is in the units R uses.', after: `${find} ${eqn(value)} "${u}"` }));
  const dens = gas ? (all.n * m!) / all.V : null;
  return {
    ok: true, answer, answerPlain: plain(answer), steps, label: `Ideal gas: ${find} = ${np(out)} ${shownU}`,
    caption: gas ? `${pretty(gas.text)}${nameOf(gas) ? ` (${nameOf(gas)})` : ''}, treated as an ideal gas.` : 'Treated as an ideal gas.',
    details: [...(gas && !(find === 'n' && want === 'g') ? [{ label: 'Mass of the gas', value: `${n(all.n * m!)} "g"` }] : []), ...(want === 'g' && find === 'n' ? [{ label: 'Moles', value: `${n(all.n)} "mol"` }] : []), ...(dens !== null ? [{ label: 'Density', value: `${n(dens)} "g/L"` }] : []), { label: 'The same amount at STP', value: `${n(all.n * 22.4)} "L"` }],
    figure: <Piston v={clamp(0.3 + 0.35 * Math.log10(all.V + 0.3), 0.2, 1)} dots={6 + 9 * Math.log10(1 + all.n * 6)} heat={heatOf(all.T)} name={gas ? pretty(gas.text) : 'the gas'} lines={[`${np(Number(all.P.toPrecision(3)))} atm`, `${np(Number(all.V.toPrecision(3)))} L`]} />,
    quantities: [{ key: find, label: { P: 'Pressure', V: 'Volume', n: 'Moles', T: 'Temperature' }[find], symbol: find, value: out, ...(find === 'n' && want === 'mol' ? { unit: 'mol' } : { unit: want }) }], asks,
    ...(gas ? { things: [{ ...shareFormula(gas, all.n), gas: true }] } : {}),
    guide: { goal: `Find ${{ P: 'the pressure', V: 'the volume', n: 'how much gas there is', T: 'the temperature' }[find]}.`, idea: 'Gas particles fly around and bang on the walls: that’s **pressure**. More of them, hotter, or squeezed smaller, all mean more banging. One equation covers it: $PV = nRT$.', plan: ['Pressure in atm, volume in L, temperature in K.', 'Grams to moles, if you have grams.', 'Get the one you want alone, then put the numbers in.'], watch: ['Celsius gives nonsense here. Always kelvin.', 'R changes with the units: 0.08206 for atm, 8.314 for kPa.'], check: 'One mole at 0 °C and 1 atm takes up 22.4 L. Is yours in line with that?' },
  };
}

const LAW: Record<string, [string, string]> = { PV: ['Boyle’s law', 'Squeeze it and the pressure goes up.'], VT: ['Charles’s law', 'Heat it and it swells.'], PT: ['Gay-Lussac’s law', 'Heat it in a sealed can and the pressure rises.'], PVT: ['The combined gas law', 'All three change at once.'] };
function change(i: Inputs): KitOk {
  const raw = { P1: take(i, 'P1', PRESSURE, 'the first pressure', { above: 0 }), V1: take(i, 'V1', LITRES, 'the first volume', { above: 0 }), T1: kelvin(i, 'T1', 'the first temperature'), P2: take(i, 'P2', PRESSURE, 'the second pressure', { above: 0 }), V2: take(i, 'V2', LITRES, 'the second volume', { above: 0 }), T2: kelvin(i, 'T2', 'the second temperature') };
  type K = 'P' | 'V' | 'T';
  const used = (['P', 'V', 'T'] as K[]).filter((k) => raw[`${k}1`] !== null || raw[`${k}2`] !== null);
  const blanks = used.flatMap((k) => ([1, 2] as const).filter((j) => raw[`${k}${j}`] === null).map((j) => [k, j] as const));
  if (used.length < 2) fail('Give at least two things that change, like pressure and volume.', used.length ? `${used[0] === 'P' ? 'V' : 'P'}1` : 'P1');
  if (!blanks.length) fail('Leave the one you’re looking for empty.', `${used[1]}2`);
  if (blanks.length > 1) fail('Too many are empty. Leave just one to find (and leave both boxes of anything that stays the same).', `${blanks[1][0]}${blanks[1][1]}`);
  const [k, j] = blanks[0];
  const g = (x: K, q: 1 | 2) => raw[`${x}${q}`] ?? 1;
  const o = j === 1 ? 2 : 1;
  // P₁V₁/T₁ = P₂V₂/T₂, with whatever stays the same left out.
  const top = used.filter((x) => x !== 'T');
  const total = (g('P', o) * g('V', o)) / g('T', o);
  const value = k === 'T' ? (g('P', j) * g('V', j)) / total : (total * g('T', j)) / g(k === 'P' ? 'V' : 'P', j);
  const side = (q: 1 | 2) => { const t = top.map((x) => `${x}_${q}`).join(' '); return used.includes('T') ? `{${t}/T_${q}}` : t; };
  const law = LAW[used.join('')];
  const u = { P: 'atm', V: 'L', T: 'K' }[k];
  const { steps, add } = stepList();
  converting(add, i, used.flatMap((x) => ([1, 2] as const).map((q) => ({ key: `${x}${q}`, units: x === 'P' ? PRESSURE : x === 'V' ? LITRES : KELVIN, to: { P: 'atm', V: 'L', T: 'K' }[x], sym: `${x}_${q}`, value: raw[`${x}${q}`] }))));
  add(law[0], `${side(1)} = ${side(2)}`, `${law[1]}${used.length < 3 ? ` The ${{ P: 'pressure', V: 'volume', T: 'temperature' }[(['P', 'V', 'T'] as K[]).find((x) => !used.includes(x))!]} stays the same, so it drops out.` : ''}`, 'rule');
  const v = (x: K, q: 1 | 2) => n(raw[`${x}${q}`]!);
  // The unknown alone, letters then numbers.
  const other = top.find((x) => x !== k);
  const letters = k === 'T' ? [top.map((x) => `${x}_${j}`).concat(`T_${o}`), top.map((x) => `${x}_${o}`)] : [[...top.map((x) => `${x}_${o}`), ...(used.includes('T') ? [`T_${j}`] : [])], [...(other ? [`${other}_${j}`] : []), ...(used.includes('T') ? [`T_${o}`] : [])]];
  const nums = letters.map((l) => l.map((w) => v(w[0] as K, Number(w[2]) as 1 | 2)));
  add(`Get ${k}${j === 1 ? '₁' : '₂'} alone`, `${k}_${j} = {${letters[0].join(' ')}/${letters[1].join(' ')}}`, undefined, 'rule');
  add('Put in the numbers', `${k}_${j} = {${nums[0].join(' · ')}/${nums[1].join(' · ')}} ${eqn(value)} "${u}"`, undefined, 'out');
  const units = k === 'P' ? PRESSURE : k === 'V' ? LITRES : KELVIN;
  const want = has(i, `${k}${o}`) && !(`${k}${j}U` in i && i[`${k}${j}U`]) ? unitIn(i, `${k}${o}`, units) : unitIn(i, `${k}${j}`, units);
  const out = k === 'P' ? fromAtm(value, want) : k === 'V' ? fromLitres(value, want) : fromKelvin(value, want);
  const shownU = want.replace('^3', '³');
  if (want !== u) add(`Into ${shownU}`, `${n(value)} "${u}" ${eqn(out)} "${shownU}"`);
  const answer = `${k}_${j} ${eqn(out)} "${shownU}"`;
  const at = (x: K, q: 1 | 2) => (x === k && q === j ? value : raw[`${x}${q}`]);
  const grew = (x: K) => { const [a, b] = [at(x, 1), at(x, 2)]; return a === null || b === null ? null : b / a; };
  const big = Math.max(at('V', 1) ?? 1, at('V', 2) ?? 1);
  const one = (q: 1 | 2) => <Piston key={q} name={q === 1 ? 'before' : 'after'} v={used.includes('V') ? 0.92 * (at('V', q)! / big) : 0.6} dots={13} heat={used.includes('T') ? heatOf(at('T', q)!) : 0.3} lines={used.map((x) => `${np(Number((x === 'T' ? fromKelvin(at(x, q)!, unitIn(i, 'T1', KELVIN)) : at(x, q)!).toPrecision(4)))} ${x === 'T' ? unitIn(i, 'T1', KELVIN) : { P: 'atm', V: 'L' }[x]}`).slice(0, 2)} />;
  const up = grew(used.find((x) => x !== k)!)!;
  return {
    ok: true, answer, answerPlain: plain(answer), steps, label: `${law[0]}: ${k}${j === 1 ? '₁' : '₂'} = ${np(out)} ${shownU}`, caption: `${law[0]}. ${law[1]}`,
    figure: <Row>{[one(1), one(2)]}</Row>,
    quantities: [{ key: k + j, label: { P: 'Pressure', V: 'Volume', T: 'Temperature' }[k], symbol: `${k}_${j}`, value: out, unit: want }],
    asks: [
      ...(used.includes('T') && unitIn(i, raw.T1 !== null ? 'T1' : 'T2', KELVIN) !== 'K' ? [askNum({ id: 'units', teach: 'Doubling 10 °C doesn’t give 20 °C worth of motion. Only **kelvin** starts from zero motion, so it’s the one that scales.', prompt: `What’s ${np(num(i, raw.T1 !== null ? 'T1' : 'T2', ''))} ${unitIn(i, raw.T1 !== null ? 'T1' : 'T2', KELVIN)} in kelvin?`, answer: raw.T1 ?? raw.T2!, places: 0, why: 'Add 273.15.', after: `${n(raw.T1 ?? raw.T2!)} "K"` })] : []),
      askPick({ id: 'rule', teach: `Only these change: ${used.map((x) => ({ P: 'pressure', V: 'volume', T: 'temperature' })[x]).join(', ')}. Anything steady drops out of the combined law.`, prompt: 'Which law is this?', options: [law[0], ...Object.values(LAW).map((x) => x[0]).filter((x) => x !== law[0])], why: law[1], after: `${side(1)} = ${side(2)}` }),
      askNum({ id: 'out', teach: 'Put in the numbers you have.', prompt: `What’s ${k}${j === 1 ? '₁' : '₂'}, in ${u}?`, context: `{${nums[0].join(' · ')}/${nums[1].join(' · ')}}`, answer: value, why: 'The unknown is the only thing left.', after: `${k}_${j} ${eqn(value)} "${u}"` }),
    ],
    guide: { goal: 'Compare a gas before and after a change.', idea: 'For the same gas, **PV ÷ T never changes**. So whatever you do to one side of it, the others have to make up for.', plan: ['Temperatures in kelvin.', 'Write before = after.', 'Cross out anything that stays the same.', 'Solve for the empty one.'], watch: ['Use the same unit before and after for pressure and volume.'], check: used.length === 2 && j === 2 ? `${{ P: 'Pressure', V: 'Volume', T: 'Temperature' }[used.find((x) => x !== k)!]} went ${up > 1 ? 'up' : 'down'}, so ${{ P: 'pressure', V: 'volume', T: 'temperature' }[k]} should go ${(used.includes('T') ? up > 1 : up < 1) ? 'up' : 'down'}.` : 'Does it go the way you’d expect?' },
  };
}

function readGases(src: string): { name: string; m: number; v: number }[] {
  const out: { name: string; m: number; v: number }[] = [];
  for (const part of src.split(/[,;]|\band\b|\+/).map((s) => s.trim()).filter(Boolean)) {
    const m = /^(\d*\.?\d+(?:e-?\d+)?)\s*(?:mol|moles|atm|kPa|mmHg|torr|g|grams)?\s+(?:of\s+)?([A-Za-z][\w()]*)$/.exec(part) ?? /^([A-Za-z][\w()]*)\s*[:=]?\s*(\d*\.?\d+(?:e-?\d+)?)\s*(?:mol|moles|atm|kPa|mmHg|torr|g|grams)?$/.exec(part);
    if (!m) fail(`UJI can’t read “${part}”. Write each gas with its number, like N2 0.78, O2 0.21.`, 'x');
    const [a, b] = /^[\d.]/.test(m![1]) ? [m![2], m![1]] : [m![1], m![2]];
    const f = readFormula(a, 'x');
    const v = Number(b);
    if (!(v > 0)) fail('Each amount has to be more than 0.', 'x');
    out.push({ name: pretty(f.text), m: M(f), v });
  }
  if (out.length < 2) fail('Give at least two gases, like N2 0.78, O2 0.21.', 'x');
  return out;
}
function dalton(i: Inputs): KitOk {
  const gs = readGases(text(i, 'x', 'Give each gas with its number, like N2 0.78, O2 0.21.'));
  const kind = i.c_is || 'P';
  const { steps, add } = stepList();
  const u = unitIn(i, 'Pt', PRESSURE);
  if (kind === 'P') {
    const sum = gs.reduce((t, x) => t + x.v, 0);
    add('Add the partial pressures', `P = ${gs.map((x) => n(x.v)).join(' + ')} ${eqn(sum)} "${u}"`, 'Each gas pushes as if it had the place to itself.', 'sum');
    return {
      ok: true, answer: `P ${eqn(sum)} "${u}"`, answerPlain: `P = ${np(sum)} ${u}`, steps, label: `Total pressure of ${gs.map((x) => x.name).join(', ')}`,
      caption: 'Dalton’s law: the total is just the sum.', details: gs.map((x) => ({ label: `Share of the particles that are ${x.name}`, value: `${n(Number(((x.v / sum) * 100).toFixed(2)))}%` })),
      figure: <Bars label="Each gas's pressure" unit={` ${u}`} items={gs.map((x, j) => ({ label: x.name, value: x.v, tone: (['accent', 'coral', 'green', 'ink'] as const)[j % 4] }))} />, quantities: [{ key: 'P', label: 'Total pressure', symbol: 'P', value: sum, unit: u }],
      asks: [askNum({ id: 'sum', teach: 'Gases in a mixture ignore each other. Each one adds its own **partial pressure**.', prompt: 'What’s the total pressure?', context: gs.map((x) => n(x.v)).join(' + '), answer: sum, why: 'Just add them.', after: `P ${eqn(sum)} "${u}"` })],
      guide: { goal: 'Find the total pressure.', idea: 'Gas particles are so far apart that each gas acts **alone**. The walls feel all of them together.', plan: ['Same unit for all.', 'Add.'], watch: ['Gas collected over water has water vapor in it too: take that off.'], check: 'The total is bigger than any one of them.' },
    };
  }
  const total = has(i, 'Pt') ? num(i, 'Pt', 'the total pressure', { above: 0 }) : fail('Give the total pressure too.', 'Pt');
  const mol = gs.map((x) => (kind === 'g' ? x.v / x.m : x.v));
  const sum = mol.reduce((a, b) => a + b, 0);
  if (kind === 'g') add('Grams to moles', gs.map((x, j) => `"${x.name}:" {${n(x.v)}/${gmol(x.m)}} ${eqn(mol[j])}`).join(',   '), 'Pressure depends on how many particles, not how heavy they are.', 'mol');
  add('Total moles', `${mol.map((x) => n(x)).join(' + ')} ${eqn(sum)}`, undefined, 'sum');
  gs.forEach((x, j) => add(`${x.name}’s share of the pressure`, `{${n(mol[j])}/${n(sum)}} · ${n(total)} ${eqn((mol[j] / sum) * total)} "${u}"`, j ? undefined : 'Its fraction of the moles (the mole fraction) is its fraction of the pressure.', j ? undefined : 'out'));
  const answer = gs.map((x, j) => `"${x.name}:" ${n((mol[j] / sum) * total)}`).join(',  ') + ` "${u}"`;
  return {
    ok: true, answer, answerPlain: plain(answer), answerSize: 'lg', steps, label: `Partial pressures of ${gs.map((x) => x.name).join(', ')}`, caption: 'Each gas’s share of the pressure is its share of the moles.',
    details: gs.map((x, j) => ({ label: `Mole fraction of ${x.name}`, value: n(mol[j] / sum) })),
    figure: <Bars label="Each gas's partial pressure" unit={` ${u}`} items={gs.map((x, j) => ({ label: x.name, value: Number(((mol[j] / sum) * total).toPrecision(4)), tone: (['accent', 'coral', 'green', 'ink'] as const)[j % 4] }))} />,
    quantities: gs.map((x, j) => ({ key: x.name, label: `Pressure of ${x.name}`, symbol: 'P', value: (mol[j] / sum) * total, unit: u })),
    asks: [
      ...(kind === 'g' ? [askNum({ id: 'mol', teach: 'Pressure comes from **how many** particles hit the wall. So count moles, not grams.', prompt: `How many moles of ${gs[0].name}?`, context: `{${n(gs[0].v)}/${gmol(gs[0].m)}}`, answer: mol[0], why: 'Grams ÷ molar mass.', after: `${n(mol[0])} "mol"` })] : []),
      askNum({ id: 'sum', teach: 'You need the total to find a share of it.', prompt: 'How many moles in all?', context: mol.map((x) => n(x)).join(' + '), answer: sum, why: 'Add them.', after: `${n(sum)} "mol"` }),
      askNum({ id: 'out', teach: 'A gas that’s 20% of the moles makes 20% of the pressure.', prompt: `What’s the pressure of the ${gs[0].name}, in ${u}?`, context: `{${n(mol[0])}/${n(sum)}} · ${n(total)}`, answer: (mol[0] / sum) * total, why: 'Mole fraction × total pressure.', after: `${n((mol[0] / sum) * total)} "${u}"` }),
    ],
    guide: { goal: 'Split the pressure between the gases.', idea: 'Every particle pushes about the same, whatever it is. So the pressure splits up the same way the **moles** do.', plan: ['Everything to moles.', 'Each one ÷ the total.', '× the total pressure.'], watch: ['Heavier gases don’t push harder.'], check: `They add back up to ${np(total)} ${u}.` },
  };
}

function graham(i: Inputs): KitOk {
  const [a, b] = [readFormula(i.fa ?? '', 'fa'), readFormula(i.fb ?? '', 'fb')];
  const [ma, mb] = [M(a), M(b)];
  const ratio = Math.sqrt(mb / ma);
  const [A, B] = [pretty(a.text), pretty(b.text)];
  const quick = ratio >= 1;
  const { steps, add } = stepList();
  add('Molar masses', `"${A}:" ${gmol(ma)},   "${B}:" ${gmol(mb)} "g/mol"`, undefined, 'm');
  add('Graham’s law', `{"rate of ${A}"/"rate of ${B}"} = √{{"M of ${B}"/"M of ${A}"}}`, 'The masses are the other way up: lighter means faster.', 'rule');
  add('Put in the numbers', `√{{${gmol(mb)}/${gmol(ma)}}} ${eqn(ratio)}`, undefined, 'out');
  const [f, s, r] = quick ? [A, B, ratio] : [B, A, 1 / ratio];
  return {
    ok: true, answer: `{"${A}"/"${B}"} ${eqn(ratio)}`, answerPlain: `${A} ÷ ${B} = ${np(ratio)}`, steps, label: `Graham’s law: ${A} and ${B}`, caption: Math.abs(ratio - 1) < 1e-6 ? 'They weigh the same, so they spread at the same speed.' : `${f} spreads ${np(Number(r.toFixed(2)))} times as fast as ${s}.`,
    figure: <Race a={A} b={B} ratio={ratio} />,
    quantities: [{ key: 'r', label: 'Ratio of the rates', symbol: 'r', value: ratio }],
    asks: [
      askPick({ id: 'rule', teach: 'At the same temperature every gas has the same energy. So lighter particles have to move **faster**.', prompt: 'Which one spreads faster?', options: Math.abs(ratio - 1) < 1e-6 ? ['They’re the same', A, B] : [f, s, 'They’re the same'], why: `${f} is lighter.`, after: `"${f} is faster"` }),
      askNum({ id: 'out', teach: 'Divide the heavier molar mass by the lighter one, then take the square root.', prompt: `How many times as fast is ${f}?`, context: `√{{${gmol(Math.max(ma, mb))}/${gmol(Math.min(ma, mb))}}}`, answer: r, slip: [[r * r, 'Don’t forget the square root.']], why: 'Same energy: ½mv² matches, so v goes with 1/√m.', after: `≈ ${n(r)}` }),
    ],
    guide: { goal: `Compare how fast ${A} and ${B} spread.`, idea: 'Same temperature means the same **average energy**, ½mv². A light molecule makes up for its small mass by moving faster.', plan: ['Molar mass of each.', 'Other mass on top.', 'Square root.'], watch: ['The masses go upside down compared with the rates.'], check: 'The lighter one should win.' },
  };
}
/** Two gases let go at the same moment. */
function Race({ a, b, ratio }: { a: string; b: string; ratio: number }) {
  const top = Math.max(1, ratio);
  return (
    <Scene label="How far each gas gets in the same time" h={96}>
      {[[a, ratio / top], [b, 1 / top]].map(([name, d], k) => (
        <g key={k}>
          <T x={34} y={32 + k * 38} anchor="end">{name}</T>
          <rect x={42} y={18 + k * 38} width={240} height={20} rx={10} className="sci-body" />
          <rect x={42} y={18 + k * 38} width={Math.max(20, 240 * (d as number))} height={20} rx={10} className="sci-fill sci-grow" data-tone={k ? 'coral' : 'accent'} />
        </g>
      ))}
    </Scene>
  );
}

const GAS_LIST = ['H2', 'He', 'CH4', 'NH3', 'N2', 'O2', 'CO2', 'SO2', 'Cl2', 'Ar'];
const NMOL = ['mol', 'g'];
const kit: KitDef = {
  modes: [
    {
      id: 'ideal', label: 'Ideal gas', title: 'PV = nRT: leave one empty', solve: ideal,
      fields: [formulaBox('f', 'Which gas', 'only needed for grams', { optional: true, wants: 'gas' }), unitBox('P', 'Pressure P', PRESSURE, 'leave one empty'), unitBox('V', 'Volume V', LITRES), { kind: 'unit', key: 'n', label: 'Amount n', units: NMOL }, unitBox('T', 'Temperature T', KELVIN)],
      examples: [{ P: '1.5', n: '2', T: '27' }, { f: 'O2', V: '5', n: '16', nU: 'g', T: '25' }, { P: '101.3', PU: 'kPa', V: '500', VU: 'mL', T: '20' }],
      make: (r) => { const v = { P: (0.5 + r() * 4).toFixed(2), V: (1 + r() * 30).toFixed(1), n: (0.2 + r() * 3).toFixed(2), T: String(Math.round(r() * 90)) }; const drop = pick(r, ['P', 'V', 'n', 'T'] as const); return { ...v, [drop]: '' }; },
    },
    {
      id: 'change', label: 'Before & after', title: 'Boyle, Charles, Gay-Lussac and combined', solve: change,
      fields: [unitBox('P1', 'Pressure before P₁', PRESSURE, 'empty if it’s steady'), unitBox('P2', 'Pressure after P₂', PRESSURE), unitBox('V1', 'Volume before V₁', LITRES), unitBox('V2', 'Volume after V₂', LITRES), unitBox('T1', 'Temperature before T₁', KELVIN), unitBox('T2', 'Temperature after T₂', KELVIN)],
      examples: [{ P1: '1', V1: '6', P2: '3' }, { V1: '2.5', T1: '20', T2: '100' }, { P1: '2', T1: '25', T2: '300' }, { P1: '1', V1: '4', T1: '27', P2: '2', T2: '127' }],
      make: (r) => { const p = (0.8 + r() * 3).toFixed(1), v = (1 + r() * 9).toFixed(1); return pick(r, [{ P1: p, V1: v, P2: (0.8 + r() * 5).toFixed(1) }, { V1: v, T1: String(Math.round(r() * 40)), T2: String(Math.round(60 + r() * 150)) }, { P1: p, T1: String(Math.round(r() * 40)), T2: String(Math.round(60 + r() * 250)) }, { P1: p, V1: v, T1: '25', P2: (0.8 + r() * 5).toFixed(1), T2: String(Math.round(60 + r() * 150)) }] as Inputs[]); },
    },
    {
      id: 'mix', label: 'Mixtures', title: 'Dalton’s law of partial pressures', solve: dalton,
      fields: (i) => [{ kind: 'choice', key: 'c_is', label: 'The numbers are', options: [{ id: 'P', label: 'pressures' }, { id: 'mol', label: 'moles' }, { id: 'g', label: 'grams' }] }, { kind: 'expr', key: 'x', label: 'Each gas and its number', placeholder: 'N2 0.78, O2 0.21, Ar 0.01' }, ...(i.c_is === 'mol' || i.c_is === 'g' ? [unitBox('Pt', 'Total pressure', PRESSURE)] : [])],
      examples: [{ x: 'N2 0.78, O2 0.21, Ar 0.01', c_is: 'P' }, { x: 'N2 3, O2 1', Pt: '2', c_is: 'mol' }, { x: 'He 8, O2 32', Pt: '1.5', c_is: 'g' }],
      make: (r, c) => { const a = pick(r, GAS_LIST); const b = pick(r, GAS_LIST.filter((x) => x !== a)); const v = () => (0.2 + r() * 4).toFixed(1); return { x: `${a} ${v()}, ${b} ${v()}`, ...(c.c_is === 'mol' || c.c_is === 'g' ? { Pt: (0.8 + r() * 3).toFixed(1) } : {}) }; },
    },
    { id: 'graham', label: 'Spreading', title: 'Graham’s law: which gas is faster?', solve: graham, fields: [formulaBox('fa', 'First gas', 'He', { wants: 'gas' }), formulaBox('fb', 'Second gas', 'N2', { wants: 'gas' })], examples: [{ fa: 'H2', fb: 'O2' }, { fa: 'NH3', fb: 'HCl' }], make: (r) => { const fa = pick(r, GAS_LIST); return { fa, fb: pick(r, GAS_LIST.filter((x) => x !== fa)) }; } },
  ],
  khan: [khan('unit', 'High school chemistry', 'https://www.khanacademy.org/science/hs-chemistry')],
};
export default kit;
