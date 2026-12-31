import type { Markup } from '../../math/markup';
import { composition } from '../../science/chem/formula';
import { askNum, askPick, cap, eqn, fail, has, khan, measure, n, np, num, pick, stepList, type Inputs, type KitDef, type KitField, type KitOk } from '../kit';
import { Arrow, MathGrid } from '../figures';
import { plain } from '../math/geo';
import { AVOGADRO, fm, formulaBox, gmol, M, nameOf, shareFormula } from './chem';
import { pretty, readFormula } from './reaction';
import { Scene, T } from './sci';

/** Moles: grams, particles and litres of gas, molar mass, and density. */

type Way = 'g' | 'mol' | 'part' | 'L';
const WAYS: { id: Way; label: string; unit: string }[] = [
  { id: 'g', label: 'Grams', unit: 'g' },
  { id: 'mol', label: 'Moles', unit: 'mol' },
  { id: 'part', label: 'Particles', unit: 'particles' },
  { id: 'L', label: 'Liters of gas', unit: 'L' },
];
const unitOf = (w: Way) => WAYS.find((x) => x.id === w)!.unit;
const nameWay = (w: Way) => (w === 'L' ? 'Liters' : WAYS.find((x) => x.id === w)!.label);
const FORMULAS = ['H2O', 'CO2', 'NaCl', 'C6H12O6', 'Ca(OH)2', 'NH3', 'Fe2O3', 'CH4', 'H2SO4', 'O2', 'Al2(SO4)3', 'KMnO4'];
const GASES = ['CO2', 'O2', 'NH3', 'CH4', 'N2', 'He', 'SO2', 'H2'];

/** The mole in the middle, with the way you went lit up. */
function MoleMap({ from, to, at }: { from: Way; to: Way; at: Record<Way, string> }) {
  const P: Record<Way, [number, number]> = { mol: [175, 84], g: [50, 84], part: [300, 30], L: [300, 138] };
  const used = (w: Way) => w === from || w === to || w === 'mol';
  const road = (w: Way) => {
    if (w === 'mol') return null;
    const [x, y] = P[w];
    const out = w === to;
    const dx = P.mol[0] - x, dy = P.mol[1] - y, len = Math.hypot(dx, dy);
    // From one box's edge to the other's.
    const edge = Math.min(48 / Math.abs(dx / len), dy ? 23 / Math.abs(dy / len) : Infinity) + 2;
    const [a, b] = [[x + (dx / len) * edge, y + (dy / len) * edge], [P.mol[0] - (dx / len) * edge, P.mol[1] - (dy / len) * edge]];
    const [s, e] = out ? [b, a] : [a, b];
    return used(w) ? <Arrow key={w} x1={s[0]} y1={s[1]} x2={e[0]} y2={e[1]} tone="accent" /> : <path key={w} className="sci-line is-faint is-dash" d={`M${a} L${b}`} />;
  };
  return (
    <Scene label="Mole map" w={350} h={170}>
      {WAYS.map((w) => road(w.id))}
      {WAYS.map(({ id, label }) => {
        const [x, y] = P[id];
        return (
          <g key={id} opacity={used(id) ? 1 : 0.5}>
            <rect x={x - 46} y={y - 21} width={92} height={42} rx={10} className={id === to ? 'sci-fill' : 'sci-body'} data-tone="accent" />
            <T x={x} y={y - 5} small>{id === 'L' ? 'liters' : label.toLowerCase()}</T>
            <T x={x} y={y + 12}>{at[id]}</T>
          </g>
        );
      })}
    </Scene>
  );
}

function map(i: Inputs): KitOk {
  const from = (i.c_from || 'g') as Way;
  const to = (i.c_to || 'mol') as Way;
  const f = readFormula(i.f ?? '', 'f');
  const v = num(i, 'amt', 'the amount', { above: 0 });
  const m = M(f);
  const name = pretty(f.text);
  if (from === to) fail('Those are the same. Pick something else to turn it into.', 'amt');
  const { steps, add } = stepList();
  const asks: KitOk['asks'] = [];
  const K: Record<Way, number> = { g: m, mol: 1, part: AVOGADRO, L: 22.4 };
  const mol = v / K[from];
  const out = mol * K[to];
  const fact: Record<Way, [Markup, string]> = {
    g: [`1 "mol" = ${gmol(m)} "g"`, `The molar mass of ${name}: every atom’s mass added up.`],
    mol: ['', ''],
    part: ['1 "mol" = 6.022 × 10^{23} "particles"', 'Avogadro’s number. A mole is just a count, like a dozen.'],
    L: ['1 "mol" = 22.4 "L"', 'For any gas at STP (0 °C and 1 atm).'],
  };
  if (from === 'g' || to === 'g') {
    add(`Molar mass of ${name}`, `${composition(f).map((c) => `${c.n > 1 ? `${c.n} · ` : ''}${c.el.mass}`).join(' + ')} = ${gmol(m)} "g/mol"`, 'Add up the mass of every atom, from the periodic table.', 'M');
    asks.push(askNum({ id: 'M', teach: 'The **molar mass** is what one mole weighs. Look up each atom and add.', prompt: `What’s the molar mass of ${name}, in g/mol?`, context: fm(f.text), answer: m, places: 1, why: `${composition(f).map((c) => `${c.n} ${c.el.symbol}`).join(', ')} add up to ${gmol(m)}.`, hint: 'Small numbers count the atom in front of them, or the whole bracket.', after: `"M" = ${gmol(m)} "g/mol"` }));
  }
  if (from !== 'mol') {
    add(`${nameWay(from)} to moles: divide`, `{${n(v)} "${unitOf(from)}"/${from === 'g' ? gmol(m) : n(K[from])} "${unitOf(from)}/mol"} ${eqn(mol)} "mol"`, fact[from][1], 'mol');
    asks.push(askNum({ id: 'mol', teach: 'Everything goes **through moles**. To get there, divide by how much one mole is.', prompt: `How many moles is ${np(v)} ${unitOf(from)}?`, context: fact[from][0], answer: mol, calc: `${v}/${K[from]}`, slip: [[v * K[from], 'That’s multiplied. Going to moles, you divide.']], why: fact[from][1], after: `${n(mol)} "mol"` }));
  }
  if (to !== 'mol') {
    add(`Moles to ${nameWay(to).toLowerCase()}: multiply`, `${n(mol)} · ${to === 'g' ? gmol(m) : n(K[to])} ${eqn(out)} "${unitOf(to)}"`, fact[to][1], 'out');
    asks.push(askNum({ id: 'out', teach: 'Leaving moles, **multiply** by how much one mole is.', prompt: `So how many ${unitOf(to)} is that?`, context: fact[to][0], answer: out, calc: `${mol}*${K[to]}`, slip: [[mol / K[to], 'That’s divided. Leaving moles, you multiply.']], why: fact[to][1], after: `${n(out)} "${unitOf(to)}"` }));
  }
  const gasLike = from === 'L' || to === 'L';
  const values = Object.fromEntries(WAYS.map((w) => [w.id, mol * K[w.id]])) as Record<Way, number>;
  const answer = `${n(out)} "${unitOf(to)}"`;
  const atoms = composition(f).reduce((t, c) => t + c.n, 0);
  return {
    ok: true, answer, answerPlain: plain(answer), steps, label: `${np(v)} ${unitOf(from)} of ${name} in ${unitOf(to)}`,
    caption: `${np(v)} ${unitOf(from)} of ${nameOf(f) ?? name}.${gasLike ? ' The liters are for a gas at STP (0 °C, 1 atm).' : ''}`,
    details: [...WAYS.filter((w) => w.id !== to && w.id !== from && (w.id !== 'L' || gasLike)).map((w) => ({ label: w.label, value: `${n(values[w.id])} "${w.unit}"` })), ...(to === 'part' && atoms > 1 ? [{ label: 'Atoms in all of them', value: `${n(out * atoms)}` }] : [])],
    figure: <MoleMap from={from} to={to} at={{ g: `${np(values.g)} g`, mol: `${np(values.mol)} mol`, part: np(values.part), L: gasLike ? `${np(values.L)} L` : 'at STP' }} />,
    quantities: [{ key: 'out', label: cap(unitOf(to)), symbol: to === 'g' ? 'm' : to === 'mol' ? 'n' : to === 'L' ? 'V' : 'N', value: out, ...(to === 'g' ? { unit: 'g' } : to === 'mol' ? { unit: 'mol' } : to === 'L' ? { unit: 'L' } : {}) }], asks,
    things: [{ ...shareFormula(f, mol), ...(gasLike ? { gas: true } : {}) }],
    guide: { goal: `Turn ${np(v)} ${unitOf(from)} of ${name} into ${unitOf(to)}.`, idea: 'A **mole** is a number, like a dozen, but enormous: 6.022 × 10²³. It’s handy because one mole of anything weighs its atomic mass in **grams**. So moles are the middle of the map, and every road goes through them.', plan: ['Get to moles: **divide** by what one mole is.', 'Leave moles: **multiply** by what one mole is.', 'One mole is the molar mass in grams, 6.022 × 10²³ particles, or 22.4 L of gas at STP.'], watch: ['There’s no road straight from grams to particles.', '22.4 L is only for gases, and only at STP.'], check: 'Is it sensible? Everyday amounts are around 0.01 to 100 moles.' },
  };
}

function mass(i: Inputs): KitOk {
  const f = readFormula(i.f ?? '', 'f');
  const rows = composition(f);
  const m = M(f);
  const { steps, add } = stepList();
  add('Count each kind of atom', rows.map((c) => `${c.n} "${c.el.symbol}"`).join(',  '), /[([·.*]/.test(f.text) ? 'A number after a bracket counts everything inside it.' : undefined, 'count');
  add('Times each one’s atomic mass', rows.map((c) => `${c.n} · ${c.el.mass} ${eqn(c.n * c.el.mass)}`).join(',   '), 'From the periodic table.', 'sum');
  add('Add them up', `${rows.map((c) => n(c.n * c.el.mass, 5)).join(' + ')} = ${gmol(m)} "g/mol"`, undefined, 'sum');
  const last = rows[rows.length - 1];
  const answer = `${gmol(m)} "g/mol"`;
  return {
    ok: true, answer, answerPlain: `${gmol(m)} g/mol`, steps, label: `Molar mass of ${pretty(f.text)}`, caption: `${cap(nameOf(f) ?? pretty(f.text))}: one mole weighs ${gmol(m)} grams.`,
    figure: <MathGrid label="Each element’s share of the mass" top={['"atoms"', '"each"', '"together"']} side={rows.map((c) => `"${c.el.symbol}"`)} cells={rows.map((c) => [String(c.n), String(c.el.mass), n(c.n * c.el.mass, 5)])} />,
    quantities: [{ key: 'M', label: 'Molar mass', symbol: 'M', value: m, unit: 'g/mol' }], things: [shareFormula(f)],
    asks: [
      askNum({ id: 'count', teach: 'A small number counts the atom right before it. After a bracket, it counts everything inside.', prompt: `How many ${last.el.symbol} atoms are in ${pretty(f.text)}?`, context: fm(f.text), answer: last.n, why: `There are ${last.n}.`, after: `${last.n} "${last.el.symbol}"` }),
      askNum({ id: 'sum', teach: 'Multiply each count by its atomic mass, then add.', prompt: `What’s the molar mass of ${pretty(f.text)}, in g/mol?`, context: rows.map((c) => `${c.n} · ${c.el.mass}`).join(' + '), answer: m, places: 1, calc: rows.map((c) => `${c.n}*${c.el.mass}`).join('+'), why: 'Every atom counts.', after: answer }),
    ],
    guide: { goal: `Find what one mole of ${pretty(f.text)} weighs.`, idea: 'The numbers on the periodic table do double duty: carbon’s 12.011 is the mass of one atom in tiny units, and also the grams in **one mole** of it.', plan: ['Count each kind of atom.', 'Multiply by its mass from the table.', 'Add.'], watch: ['In Ca(OH)₂, the 2 doubles both the O and the H.'], check: `It should be at least as big as its heaviest atom (${Math.max(...rows.map((c) => c.el.mass))}).` },
  };
}

const DM = ['g', 'kg', 'mg'] as const;
const DV = ['mL', 'cm^3', 'L', 'm^3'] as const;
const DD = ['g/mL', 'g/cm^3', 'kg/m^3'] as const;
const THINGS: [string, number][] = [['ethanol', 0.79], ['ice', 0.92], ['water', 1], ['aluminum', 2.7], ['iron', 7.87], ['copper', 8.96], ['silver', 10.5], ['lead', 11.34], ['mercury', 13.53], ['gold', 19.3], ['platinum', 21.45]];
function density(i: Inputs): KitOk {
  const [m, v, d] = [measure(i, 'm', DM, 'the mass', { above: 0 }), measure(i, 'v', DV, 'the volume', { above: 0 }), measure(i, 'd', DD, 'the density', { above: 0 })];
  const missing = [m, v, d].filter((x) => x === null).length;
  if (missing === 0) fail('Leave the one you’re looking for empty.', 'd');
  if (missing > 1) fail('Give two of the three, and leave the other one empty.', m === null ? 'm' : v === null ? 'v' : 'd');
  const { steps, add } = stepList();
  // In grams and mL, the way it's done in class.
  const [G, L] = [(x: number) => x * 1000, (x: number) => x * 1e6];
  const D = d === null ? null : d / 1000;
  const show = { m: m === null ? '' : n(G(m)), v: v === null ? '' : n(L(v)), d: D === null ? '' : n(D) };
  const given = (key: 'm' | 'v' | 'd', u: string, now: string) => { const mine = i[`${key}U`] || u; if (mine !== u && !(u === 'g/mL' && mine === 'g/cm^3') && !(u === 'mL' && mine === 'cm^3')) add(`Into ${u}`, `${n(num(i, key, ''))} "${mine.replace('^3', '³')}" = ${now} "${u}"`); };
  if (m !== null) given('m', 'g', show.m);
  if (v !== null) given('v', 'mL', show.v);
  if (d !== null) given('d', 'g/mL', show.d);
  let answer: Markup; let value: number; let work: Markup; let rule: Markup; let sym: string; let unit: string;
  if (D === null) { value = G(m!) / L(v!); rule = 'd = {m/V}'; work = `{${show.m} "g"/${show.v} "mL"}`; sym = 'd'; unit = 'g/mL'; } else if (m === null) { value = D * L(v!); rule = 'm = d · V'; work = `${show.d} · ${show.v}`; sym = 'm'; unit = 'g'; } else { value = G(m) / D; rule = 'V = {m/d}'; work = `{${show.m} "g"/${show.d} "g/mL"}`; sym = 'V'; unit = 'mL'; }
  add('Density is mass over volume', rule, sym === 'd' ? undefined : 'The same rule, turned around.', 'rule');
  add('Put in the numbers', `${sym} = ${work} ${eqn(value)} "${unit}"`, undefined, 'out');
  answer = `${sym} ${eqn(value)} "${unit}"`;
  const dens = D ?? value;
  const near = THINGS.reduce((a, b) => (Math.abs(b[1] - dens) < Math.abs(a[1] - dens) ? b : a));
  const same = Math.abs(near[1] - dens) / near[1] < 0.03;
  return {
    ok: true, answer, answerPlain: plain(answer), steps, label: `Density: ${sym} = ${np(value)} ${unit}`,
    caption: `${dens < 0.999 ? 'It floats on water.' : dens > 1.001 ? 'It sinks in water.' : 'The same as water.'}${same && near[0] !== 'water' ? ` That’s about the density of ${near[0]}.` : ''}`,
    figure: <Column d={dens} />,
    quantities: [{ key: sym, label: sym === 'd' ? 'Density' : sym === 'm' ? 'Mass' : 'Volume', symbol: sym === 'd' ? 'ρ' : sym, value, unit }],
    asks: [
      askPick({ id: 'rule', teach: 'Density says how much stuff is packed into each bit of space: **grams per milliliter**. “Per” means divide.', prompt: `Which one finds the ${sym === 'd' ? 'density' : sym === 'm' ? 'mass' : 'volume'}?`, options: sym === 'd' ? ['mass ÷ volume', 'volume ÷ mass', 'mass × volume'] : sym === 'm' ? ['density × volume', 'density ÷ volume', 'volume ÷ density'] : ['mass ÷ density', 'mass × density', 'density ÷ mass'], why: 'Start from d = m/V and get the one you want alone.', after: rule }),
      askNum({ id: 'out', teach: 'Now put the numbers in.', prompt: `What’s ${sym}, in ${unit}?`, context: work, answer: value, why: 'Grams and milliliters go together.', after: answer }),
    ],
    guide: { goal: `Find the ${sym === 'd' ? 'density' : sym === 'm' ? 'mass' : 'volume'}.`, idea: 'Density is how **tightly packed** something is. A big gold bar and a tiny gold ring have the same density, because it doesn’t depend on how much you have.', plan: ['Get grams and milliliters.', '$d = {m/V}$, turned around if you need m or V.'], watch: ['1 mL is exactly 1 cm³.', 'Water dropped by a dipped object: the rise is the object’s volume.'], check: 'Water is 1.00 g/mL. Metals are bigger, wood and oil smaller.' },
  };
}
/** Where it settles, against everyday things. */
function Column({ d }: { d: number }) {
  const X = (v: number) => 16 + (Math.log(Math.min(30, Math.max(0.3, v)) / 0.3) / Math.log(100)) * 268;
  return (
    <Scene label="Its density next to everyday things" h={92}>
      <path className="sci-line" d="M16,46 H284" />
      {THINGS.filter((t) => ['ethanol', 'water', 'aluminum', 'iron', 'gold'].includes(t[0])).map(([name, v]) => <g key={name}><path className="sci-line" d={`M${X(v)},41 V51`} /><T x={X(v) + (name === 'ethanol' ? -14 : name === 'water' ? 10 : 0)} y={66} small>{name}</T></g>)}
      <circle cx={X(d)} cy={46} r={6} className="sci-fill-solid" data-tone="coral" />
      <T x={Math.min(262, Math.max(38, X(d)))} y={30}>{`${np(Number(d.toPrecision(3)))} g/mL`}</T>
    </Scene>
  );
}

const wayBox = (key: 'c_from' | 'c_to', label: string, first: Way): KitField => ({ kind: 'choice', key, label, options: [...WAYS].sort((a, b) => Number(b.id === first) - Number(a.id === first)).map(({ id, label: l }) => ({ id, label: l })) });
const kit: KitDef = {
  modes: [
    {
      id: 'map', label: 'Convert', title: 'Grams, moles, particles and liters', solve: map,
      fields: [formulaBox('f', 'What it is', 'H2O, or water'), { kind: 'num', key: 'amt', label: 'How much', placeholder: '36' }, wayBox('c_from', 'It’s in', 'g'), wayBox('c_to', 'Turn it into', 'mol')],
      examples: [{ f: 'H2O', amt: '36', c_from: 'g', c_to: 'mol' }, { f: 'NaCl', amt: '2.5', c_from: 'mol', c_to: 'g' }, { f: 'CO2', amt: '11', c_from: 'g', c_to: 'L' }, { f: 'O2', amt: '3.01e23', c_from: 'part', c_to: 'mol' }],
      make: (r, c): Inputs => { const gas = c.c_from === 'L' || c.c_to === 'L'; const f = pick(r, gas ? GASES : FORMULAS); const amt = c.c_from === 'part' ? `${(1 + r() * 8.9).toFixed(2)}e23` : c.c_from === 'mol' ? (0.1 + r() * 4).toFixed(2) : (2 + r() * 120).toFixed(1); return { f, amt, ...(c.c_from === c.c_to ? { c_to: c.c_from === 'mol' ? 'g' : 'mol' } : {}) }; },
    },
    { id: 'mass', label: 'Molar mass', title: 'What one mole weighs', solve: mass, fields: [formulaBox('f', 'Formula', 'Ca(OH)2, or glucose')], examples: [{ f: 'Ca(OH)2' }, { f: 'CuSO4·5H2O' }, { f: 'glucose' }], make: (r) => ({ f: pick(r, FORMULAS) }) },
    {
      id: 'density', label: 'Density', title: 'Mass, volume and density: give two', solve: density,
      fields: [{ kind: 'unit', key: 'm', label: 'Mass m', units: [...DM], placeholder: 'leave one empty' }, { kind: 'unit', key: 'v', label: 'Volume V', units: [...DV] }, { kind: 'unit', key: 'd', label: 'Density d', units: [...DD] }],
      examples: [{ m: '54', v: '20' }, { d: '13.53', v: '15' }, { m: '100', d: '0.79' }],
      make: (r, c): Inputs => { const [, d] = pick(r, THINGS); const v = Math.round(5 + r() * 95); const m = (v * d).toFixed(1); return !has(c, 'm') && has(c, 'v') ? { v: String(v), d: String(d) } : !has(c, 'v') && has(c, 'm') ? { m, d: String(d) } : { m, v: String(v) }; },
    },
  ],
  khan: [khan('unit', 'Chemical reactions and stoichiometry', 'https://www.khanacademy.org/science/chemistry/chemical-reactions-stoichiometry')],
};
export default kit;
