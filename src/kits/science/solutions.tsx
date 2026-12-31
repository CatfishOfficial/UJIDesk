import type { Markup } from '../../math/markup';
import { askNum, askPick, eqn, fail, has, khan, n, np, num, pick, stepList, type Inputs, type KitDef, type KitOk } from '../kit';
import { Row } from '../figures';
import { Liquid } from '../toys';
import { plain } from '../math/geo';
import { formulaBox, fromLitres, gmol, LITRES, M, MOLAR, shareFormula, take, unitBox, unitIn } from './chem';
import { pretty, readFormula } from './reaction';

/** Solutions: molarity, dilution, and what a solute does to freezing and boiling. */

/** Deeper colour, more in it. */
const strength = (c: number) => `color-mix(in oklab, var(--accent) ${Math.round(22 + 70 * Math.min(1, Math.log10(1 + c * 6) / 1.1))}%, var(--surface-2))`;
function Beaker({ level, c, name, value }: { level: number; c: number; name: string; value: string }) {
  return (
    <figure className="sci-tube">
      <Liquid label={`${name}: ${value}`} value={level} color={strength(c)} width={78} height={112} unit="" />
      <figcaption>{name}<b>{value}</b></figcaption>
    </figure>
  );
}

function molarity(i: Inputs): KitOk {
  const f = has(i, 'f') ? readFormula(i.f, 'f') : null;
  const m = f ? M(f) : null;
  const grams = (i.nU ?? 'mol') !== 'mol';
  if (grams && has(i, 'n') && !m) fail('To use grams, say what’s dissolved.', 'f');
  const raw = has(i, 'n') ? num(i, 'n', 'the amount', { above: 0 }) : null;
  const N = raw === null ? null : grams ? raw / m! : raw;
  const V = take(i, 'V', LITRES, 'the volume', { above: 0 });
  const C = take(i, 'C', MOLAR, 'the molarity', { above: 0 });
  const empty = [['C', C], ['V', V], ['n', N]].filter(([, x]) => x === null).map(([k]) => k as string);
  if (!empty.length) fail('Leave the one you’re looking for empty.', 'C');
  if (empty.length > 1) fail('Give two of the three, and leave one empty.', empty[1]);
  const { steps, add } = stepList();
  const asks: KitOk['asks'] = [];
  if (raw !== null && grams) {
    add('Grams to moles', `n = {${n(raw)}/${gmol(m!)}} ${eqn(N!)} "mol"`, `${pretty(f!.text)} is ${gmol(m!)} g/mol.`, 'n');
    asks.push(askNum({ id: 'n', teach: 'Molarity counts **moles** in each liter, so grams have to become moles first.', prompt: `How many moles is ${np(raw)} g of ${pretty(f!.text)}?`, context: `{${n(raw)}/${gmol(m!)}}`, answer: N!, calc: `${raw}/${m}`, why: 'Divide by the molar mass.', after: `${n(N!)} "mol"` }));
  }
  if (V !== null && unitIn(i, 'V', LITRES) !== 'L') add('Into liters', `V = ${n(num(i, 'V', ''))} "${unitIn(i, 'V', LITRES).replace('^3', '³')}" = ${n(V)} "L"`, undefined, 'V');
  const find = empty[0] as 'C' | 'V' | 'n';
  const [rule, sub, value, u]: [Markup, Markup, number, string] = find === 'C' ? ['M = {n/V}', `{${n(N!)} "mol"/${n(V!)} "L"}`, N! / V!, 'M'] : find === 'V' ? ['V = {n/M}', `{${n(N!)}/${n(C!)}}`, N! / C!, 'L'] : ['n = M · V', `${n(C!)} · ${n(V!)}`, C! * V!, 'mol'];
  const s = find === 'C' ? 'M' : find;
  add('Molarity is moles per liter', rule, find === 'C' ? undefined : 'The same rule, turned around.', 'rule');
  add('Put in the numbers', `${s} = ${sub} ${eqn(value)} "${u}"`, undefined, 'out');
  const want = find === 'V' ? unitIn(i, 'V', LITRES) : find === 'C' ? unitIn(i, 'C', MOLAR) : grams && m ? 'g' : m ? 'g' : 'mol';
  const out = want === 'g' ? value * m! : find === 'V' ? fromLitres(value, want) : want === 'mM' ? value * 1000 : value;
  if (want === 'g') { add('Moles to grams', `${n(value)} · ${gmol(m!)} ${eqn(out)} "g"`, 'That’s what to weigh out.', 'g'); }
  else if (want !== u) add(`Into ${want.replace('^3', '³')}`, `${n(value)} "${u}" ${eqn(out)} "${want.replace('^3', '³')}"`);
  asks.push(askPick({ id: 'rule', teach: '**Molarity** (M) is how many moles are in each liter of solution.', prompt: `Which one gives the ${{ C: 'molarity', V: 'volume', n: 'moles' }[find]}?`, options: { C: ['moles ÷ liters', 'liters ÷ moles', 'moles × liters'], V: ['moles ÷ molarity', 'molarity ÷ moles', 'moles × molarity'], n: ['molarity × liters', 'molarity ÷ liters', 'liters ÷ molarity'] }[find], why: 'M means mol/L, so follow the units.', after: rule }));
  asks.push(askNum({ id: 'out', teach: 'Now the numbers, with the volume in liters.', prompt: `What do you get, in ${u}?`, context: sub, answer: value, slip: V !== null ? [[find === 'C' ? value / 1000 : value * 1000, 'Milliliters to liters first: divide by 1000.']] : [], why: 'Liters, not milliliters.', after: `${s} ${eqn(value)} "${u}"` }));
  const c = C ?? value;
  const v = V ?? (find === 'V' ? value : 1);
  const answer = want === 'g' ? `${n(out)} "g ${pretty(f!.text)}"` : `${s} ${eqn(out)} "${want.replace('^3', '³')}"`;
  return {
    ok: true, answer, answerPlain: plain(answer), steps, label: `Molarity: ${plain(answer)}`, caption: f ? `${pretty(f.text)} dissolved in water.` : undefined,
    details: [...(want === 'g' ? [{ label: 'Moles', value: `${n(value)} "mol"` }] : []), ...(find !== 'n' && m ? [{ label: 'Grams dissolved', value: `${n((N ?? c * v) * m)} "g"` }] : [])],
    figure: <Row><Beaker level={72} c={c} name={f ? pretty(f.text) : 'the solution'} value={`${np(Number(c.toPrecision(3)))} M`} /></Row>,
    quantities: [{ key: find, label: { C: 'Molarity', V: 'Volume', n: want === 'g' ? 'Mass' : 'Moles' }[find], symbol: want === 'g' ? 'm' : s, value: out, unit: find === 'C' ? 'M' : want }], asks,
    ...(f ? { things: [shareFormula(f, N ?? value)] } : {}),
    guide: { goal: `Find the ${{ C: 'molarity', V: 'volume', n: 'amount' }[find]}.`, idea: 'Molarity is how **crowded** a solution is. A spoon of sugar in a cup is stronger than the same spoon in a bathtub.', plan: ['Grams → moles.', 'mL → L.', '$M = {n/V}$, turned around if you need n or V.'], watch: ['V is the volume of the whole solution, not just the water you poured.'], check: 'Everyday solutions run from about 0.001 M to 18 M.' },
  };
}

function dilute(i: Inputs): KitOk {
  const [C1, V1, C2, V2] = [take(i, 'C1', MOLAR, 'the first molarity', { above: 0 }), take(i, 'V1', LITRES, 'the first volume', { above: 0 }), take(i, 'C2', MOLAR, 'the second molarity', { above: 0 }), take(i, 'V2', LITRES, 'the second volume', { above: 0 })];
  const v = { C1, V1, C2, V2 };
  const empty = (Object.keys(v) as (keyof typeof v)[]).filter((k) => v[k] === null);
  if (!empty.length) fail('Leave the one you’re looking for empty.', 'V1');
  if (empty.length > 1) fail('Give three of the four, and leave one empty.', empty[1]);
  const k = empty[0];
  const [mate, a, b] = ({ C1: ['V1', 'C2', 'V2'], V1: ['C1', 'C2', 'V2'], C2: ['V2', 'C1', 'V1'], V2: ['C2', 'C1', 'V1'] } as const)[k];
  // Volumes only have to match each other, so work in the one that's typed.
  const volU = unitIn(i, k === 'V1' ? 'V2' : 'V1', LITRES);
  const inU = (key: string, x: number) => (key[0] === 'V' ? fromLitres(x, volU) : x);
  const value = (inU(a, v[a]!) * inU(b, v[b]!)) / inU(mate, v[mate]!);
  const all = { ...v, [k]: k[0] === 'V' ? LITRES[volU](value) : value } as Record<keyof typeof v, number>;
  if (all.C2 > all.C1 * 1.000001) fail('Adding water can only make it weaker, so the second molarity has to be smaller.', k === 'C2' ? 'V2' : 'C2');
  const sym = { C1: 'M_1', V1: 'V_1', C2: 'M_2', V2: 'V_2' };
  const u = k[0] === 'V' ? volU.replace('^3', '³') : 'M';
  const { steps, add } = stepList();
  add('The same moles before and after', 'M_1 V_1 = M_2 V_2', 'You only add water, so nothing dissolved goes anywhere.', 'rule');
  add(`Get ${k[0] === 'C' ? 'M' : 'V'}${k[1] === '1' ? '₁' : '₂'} alone`, `${sym[k]} = {${sym[a]} ${sym[b]}/${sym[mate]}}`, undefined, 'rule');
  add('Put in the numbers', `${sym[k]} = {${n(inU(a, v[a]!))} · ${n(inU(b, v[b]!))}/${n(inU(mate, v[mate]!))}} ${eqn(value)} "${u}"`, k[0] === 'V' || volU !== 'L' ? `Any volume unit works, as long as both are in ${volU.replace('^3', '³')}.` : undefined, 'out');
  const water = fromLitres(all.V2 - all.V1, volU);
  add('How much water to add', `${n(fromLitres(all.V2, volU))} - ${n(fromLitres(all.V1, volU))} ${eqn(water)} "${volU.replace('^3', '³')}"`);
  const answer = `${sym[k]} ${eqn(value)} "${u}"`;
  const top = Math.max(all.V1, all.V2);
  return {
    ok: true, answer, answerPlain: plain(answer), steps, label: `Dilution: ${plain(answer)}`,
    caption: `Take ${np(Number(fromLitres(all.V1, volU).toPrecision(4)))} ${volU.replace('^3', '³')} of the strong one and add water up to ${np(Number(fromLitres(all.V2, volU).toPrecision(4)))} ${volU.replace('^3', '³')}.`,
    details: [{ label: 'Water to add', value: `${n(water)} "${volU.replace('^3', '³')}"` }, { label: 'Times weaker', value: `${n(all.C1 / all.C2)}×` }],
    figure: <Row><Beaker level={Math.max(9, (88 * all.V1) / top)} c={all.C1} name="before" value={`${np(Number(all.C1.toPrecision(3)))} M`} /><Beaker level={Math.max(9, (88 * all.V2) / top)} c={all.C2} name="after" value={`${np(Number(all.C2.toPrecision(3)))} M`} /></Row>,
    quantities: [{ key: k, label: k[0] === 'V' ? 'Volume' : 'Molarity', symbol: sym[k], value, unit: k[0] === 'V' ? volU : 'M' }],
    asks: [
      askPick({ id: 'rule', teach: 'When you add water, the solution gets weaker, but what’s dissolved is still all there. Moles = M × V, so **M × V stays the same**.', prompt: 'What doesn’t change?', options: ['The moles dissolved', 'The molarity', 'The volume'], why: 'You only added water.', after: 'M_1 V_1 = M_2 V_2' }),
      askNum({ id: 'out', teach: 'Put in the three you know and divide.', prompt: `What’s ${plain(sym[k])}, in ${u}?`, context: `{${n(inU(a, v[a]!))} · ${n(inU(b, v[b]!))}/${n(inU(mate, v[mate]!))}}`, answer: value, why: 'Multiply the pair you have, divide by the lone one.', after: answer }),
    ],
    guide: { goal: 'Work out a dilution.', idea: 'It’s like adding water to juice. The **juice** in the glass doesn’t change, only how spread out it is.', plan: ['$M_1 V_1 = M_2 V_2$.', 'Solve for the empty one.', 'Water to add = V₂ − V₁.'], watch: ['V₂ is the final total, not the water you add.', 'For strong acids: acid into water, never water into acid.'], check: `It’s ${np(Number((all.V2 / all.V1).toFixed(2)))} times the volume, so it should be that many times weaker.` },
  };
}

const SOLVENTS = [{ id: 'water', label: 'Water', kf: 1.86, kb: 0.512, fp: 0, bp: 100 }, { id: 'benzene', label: 'Benzene', kf: 5.12, kb: 2.53, fp: 5.5, bp: 80.1 }, { id: 'ethanol', label: 'Ethanol', kf: 1.99, kb: 1.22, fp: -114.6, bp: 78.4 }];
function colligative(i: Inputs): KitOk {
  const f = readFormula(i.f ?? '', 'f');
  const m = M(f);
  const g = num(i, 'g', 'the grams dissolved', { above: 0 });
  const kg = take(i, 'w', { g: (v) => v / 1000, kg: (v) => v }, 'the solvent', { above: 0 }) ?? fail('Give the mass of the solvent too.', 'w');
  const s = SOLVENTS.find((x) => x.id === i.c_in) ?? SOLVENTS[0];
  const ions = has(i, 'i') ? num(i, 'i', 'the number of pieces', { min: 1, max: 10 }) : guessIons(f.text);
  const mol = g / m;
  const b = mol / kg;
  const [df, db] = [ions * s.kf * b, ions * s.kb * b];
  const [fp, bp] = [s.fp - df, s.bp + db];
  const name = pretty(f.text);
  const { steps, add } = stepList();
  add('Grams to moles', `{${n(g)}/${gmol(m)}} ${eqn(mol)} "mol"`, undefined, 'b');
  add('Molality: moles per kilogram of solvent', `m = {${n(mol)}/${n(kg)}} ${eqn(b)} "mol/kg"`, 'Not the same as molarity: this one uses the solvent’s mass.', 'b');
  add('How many pieces does it break into?', `i = ${n(ions)}`, ions > 1 ? `${name} splits into ${np(ions)} ions, and every piece counts.` : `${name} stays in one piece when it dissolves.`, 'i');
  add('Freezing point goes down', `ΔT_f = i K_f m = ${n(ions)} · ${s.kf} · ${n(b)} ${eqn(df)} "°C"`, `${s.label}’s K_f is ${s.kf} °C·kg/mol.`, 'f');
  add('Boiling point goes up', `ΔT_b = i K_b m = ${n(ions)} · ${s.kb} · ${n(b)} ${eqn(db)} "°C"`, `${s.label}’s K_b is ${s.kb} °C·kg/mol.`);
  add('So it freezes and boils at', `${n(s.fp)} - ${n(df)} ${eqn(fp)} "°C",   ${n(s.bp)} + ${n(db)} ${eqn(bp)} "°C"`, undefined, 'f');
  const answer = `"freezes at" ${n(Number(fp.toFixed(2)))} "°C, boils at" ${n(Number(bp.toFixed(2)))} "°C"`;
  return {
    ok: true, answer, answerPlain: plain(answer), answerSize: 'lg', steps, label: `Freezing and boiling with ${np(g)} g ${name}`, caption: `${s.label} normally freezes at ${np(s.fp)} °C and boils at ${np(s.bp)} °C.`,
    details: [{ label: 'Molality', value: `${n(b)} "mol/kg"` }, { label: 'Freezing drops by', value: `${n(df)} "°C"` }, { label: 'Boiling rises by', value: `${n(db)} "°C"` }],
    figure: <Range s={s} fp={fp} bp={bp} />,
    quantities: [{ key: 'fp', label: 'Freezing point', symbol: 'T_f', value: fp, unit: '°C' }, { key: 'bp', label: 'Boiling point', symbol: 'T_b', value: bp, unit: '°C' }], things: [shareFormula(f, mol)],
    asks: [
      askNum({ id: 'b', teach: '**Molality** is moles for each kilogram of solvent. (Molarity uses liters of solution.)', prompt: 'What’s the molality?', context: `{${n(mol)}/${n(kg)}}`, answer: b, why: 'Moles ÷ kilograms.', after: `m ${eqn(b)} "mol/kg"` }),
      askNum({ id: 'i', teach: 'What matters is how many **pieces** are floating around, not what they are. Salts split into ions. Sugars don’t.', prompt: `How many pieces does one ${name} make?`, answer: ions, why: ions > 1 ? 'Count the ions.' : 'It stays whole.', after: `i = ${n(ions)}` }),
      askNum({ id: 'f', teach: 'The freezing point drops by i × K_f × m.', prompt: 'Where does it freeze now, in °C?', context: `${n(s.fp)} - ${n(ions)} · ${s.kf} · ${n(b)}`, answer: fp, places: 1, why: 'Down from where it normally freezes.', after: `${n(Number(fp.toFixed(2)))} "°C"` }),
    ],
    guide: { goal: 'Find the new freezing and boiling points.', idea: 'Dissolved bits get **in the way**. They make it harder to line up into ice, and harder to escape as steam. That’s why salt melts ice on roads.', plan: ['Moles ÷ kg of solvent = molality.', 'Count the pieces, i.', '$ΔT = i K m$.'], watch: ['Freezing goes down, boiling goes up.', 'Real salts act like slightly fewer pieces than you’d count.'], check: 'The freezing change is bigger than the boiling one for water.' },
  };
}
/** How many ions a formula makes in water: NaCl 2, CaCl₂ 3, Al₂(SO₄)₃ 5; 1 for things that stay whole. */
export function guessIons(text: string): number {
  const f = readFormula(text);
  const metal = f.parts[0].el;
  const isSalt = ['alkali', 'alkaline', 'transition', 'post'].includes(metal.category) || text.startsWith('NH4');
  if (!isSalt) return ['HCl', 'HBr', 'HI', 'HNO3', 'HClO4'].includes(text) ? 2 : 1;
  const rest = text.replace(/^NH4/, 'Na').replace(/^\(NH4\)(\d)/, 'Na$1');
  const m = /^([A-Z][a-z]?)(\d*)(.*)$/.exec(rest)!;
  const cations = Number(m[2] || 1);
  const group = /^\((.+)\)(\d+)$/.exec(m[3]);
  const lone = /^(F|Cl|Br|I)(\d*)$/.exec(m[3]);
  return cations + (group ? Number(group[2]) : lone ? Number(lone[2] || 1) : 1);
}
function Range({ s, fp, bp }: { s: (typeof SOLVENTS)[number]; fp: number; bp: number }) {
  const [lo, hi] = [Math.min(fp, s.fp), Math.max(bp, s.bp)];
  const span = hi - lo;
  const X = (t: number) => 24 + ((t - lo) / span) * 252;
  const row = (y: number, a: number, b: number, name: string, tone: string) => (
    <g key={name}>
      <rect x={X(a)} y={y} width={X(b) - X(a)} height={18} rx={9} className="sci-fill" data-tone={tone} />
      <text x={150} y={y + 13} textAnchor="middle" className="fig-tick-label">{name}</text>
      <text x={X(a)} y={y + 32} textAnchor={X(a) < 40 ? 'start' : 'middle'} className="fig-tick-label">{`${np(Number(a.toFixed(2)))}°`}</text>
      <text x={X(b)} y={y + 32} textAnchor={X(b) > 250 ? 'end' : 'middle'} className="fig-tick-label">{`${np(Number(b.toFixed(2)))}°`}</text>
    </g>
  );
  return <svg className="fig sci" viewBox="0 0 300 100" role="img" aria-label="Where it stays liquid, before and after">{row(6, s.fp, s.bp, `just ${s.label.toLowerCase()}: liquid`, 'accent')}{row(54, fp, bp, 'with it dissolved: liquid', 'green')}</svg>;
}

/** Drag the second beaker to add water, and watch it get weaker. */
function Pour({ i, set }: { i: Inputs; set: (p: Inputs) => void }) {
  const [c1, v1] = [Number(i.C1), Number(i.V1)];
  if (!(c1 > 0) || !(v1 > 0) || has(i, 'C2')) return null;
  const v2 = Number(i.V2) > v1 ? Number(i.V2) : v1;
  const top = v1 * 10;
  const u = unitIn(i, 'V1', LITRES);
  return (
    <div className="sci-pour">
      <Liquid label="Add water" value={Math.min(100, (v2 / top) * 100)} color={strength((c1 * v1) / v2)} width={84} height={112} unit="" onChange={(p) => { const next = Math.max(v1, Number(((p / 100) * top).toPrecision(3))); set({ V2: String(next), V2U: u }); }} />
      <p>Drag the level up to add water.<b>{`${np(Number(((c1 * v1) / v2).toPrecision(3)))} M`}</b></p>
    </div>
  );
}

const kit: KitDef = {
  modes: [
    { id: 'molarity', label: 'Molarity', title: 'Moles per liter: leave one empty', solve: molarity, fields: [formulaBox('f', 'What’s dissolved', 'only needed for grams', { optional: true }), { kind: 'unit', key: 'n', label: 'Amount', units: ['mol', 'g'] }, unitBox('V', 'Volume V', LITRES), unitBox('C', 'Molarity M', MOLAR, 'leave one empty')], examples: [{ f: 'NaCl', n: '29.2', nU: 'g', V: '500', VU: 'mL' }, { f: 'NaOH', V: '2', C: '0.25', nU: 'g' }, { n: '0.75', C: '1.5' }], make: (r) => { const f = pick(r, ['NaCl', 'NaOH', 'KNO3', 'CaCl2', 'C6H12O6', 'CuSO4']); return { f, n: (3 + r() * 60).toFixed(1), nU: 'g', V: String(Math.round(1 + r() * 19) * 50), VU: 'mL' }; } },
    { id: 'dilute', label: 'Dilution', title: 'M₁V₁ = M₂V₂: leave one empty', solve: dilute, fields: [unitBox('C1', 'Strong one M₁', MOLAR), unitBox('V1', 'Its volume V₁', LITRES), unitBox('C2', 'Weaker one M₂', MOLAR), unitBox('V2', 'Final volume V₂', LITRES)], examples: [{ C1: '12', C2: '0.5', V2: '250', V2U: 'mL', V1U: 'mL' }, { C1: '6', V1: '50', V1U: 'mL', V2: '300', V2U: 'mL' }], make: (r) => ({ C1: String(pick(r, [2, 3, 6, 12, 18])), C2: (0.1 + r() * 0.9).toFixed(2), V2: String(Math.round(1 + r() * 9) * 100), V2U: 'mL' }), live: (i, set) => <Pour i={i} set={set} /> },
    { id: 'colligative', label: 'Freeze & boil', title: 'What a solute does to freezing and boiling', solve: colligative, fields: [{ kind: 'choice', key: 'c_in', label: 'Dissolved in', options: SOLVENTS.map(({ id, label }) => ({ id, label })) }, formulaBox('f', 'What’s dissolved', 'NaCl'), { kind: 'num', key: 'g', label: 'How much of it', suffix: 'g' }, { kind: 'unit', key: 'w', label: 'How much solvent', units: ['g', 'kg'] }, { kind: 'num', key: 'i', label: 'Pieces it breaks into', optional: true, placeholder: 'UJI counts' }], examples: [{ f: 'NaCl', g: '58.4', w: '1000', c_in: 'water' }, { f: 'C6H12O6', g: '90', w: '500', c_in: 'water' }], make: (r) => ({ f: pick(r, ['NaCl', 'CaCl2', 'C6H12O6', 'KBr', 'C12H22O11']), g: String(Math.round(10 + r() * 90)), w: String(Math.round(2 + r() * 8) * 100) }) },
  ],
  khan: [khan('unit', 'High school chemistry', 'https://www.khanacademy.org/science/hs-chemistry')],
};
export default kit;
