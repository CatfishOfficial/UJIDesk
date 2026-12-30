import type { Ctx, PMode, TopicOk } from '../../physics/topic';
import { khan, type TopicKit } from '../kit';
import { Arrow, Plot } from '../figures';
import { box, CONST, eng, finite, notZero, Scene, T } from './sci';

/** Gases doing work: the first law, PV work, engines, entropy and how fast molecules move. */

const E = ['J', 'kJ', 'cal'];
const P = ['kPa', 'Pa', 'atm'];
const V = ['L', 'm^3', 'cm^3'];
const TEMP = ['°C', 'K', '°F'];
const GAS = [{ id: 'n2', label: 'Nitrogen', M: 28.01 }, { id: 'o2', label: 'Oxygen', M: 32 }, { id: 'he', label: 'Helium', M: 4.003 }, { id: 'h2', label: 'Hydrogen', M: 2.016 }, { id: 'co2', label: 'Carbon dioxide', M: 44.01 }, { id: 'air', label: 'Air', M: 28.97 }, { id: 'other', label: 'Something else', M: 0 }];
const steady = (c: Ctx) => c.choice('c_how') !== 'iso';
const hot = (c: Ctx, ...keys: string[]) => { for (const k of keys) if (c.find !== k && c.si(k) !== null && c.si(k)! <= 0) return { error: 'It has to be warmer than absolute zero (−273.15 °C).', field: k }; return null; };

const modes: PMode[] = [
  {
    id: 'first', label: 'First law', title: 'Energy in, work out: ΔU = Q − W',
    fields: [box('dU', 'Change in energy ΔU', E, { name: 'ΔU', signed: true }), box('Q', 'Heat added Q', E, { signed: true }), box('W', 'Work the gas does W', E, { signed: true })],
    finds: ['dU', 'Q', 'W'],
    equations: ['ΔU = Q - W'],
    verdict: (s) => `${s.ΔU > 0 ? 'It ends up with more energy, so it’s hotter.' : s.ΔU < 0 ? 'It ends up with less energy, so it’s cooler.' : 'Its energy stays the same, so its temperature does too.'}`,
    assumptions: () => ['W is the work done **by** the gas: positive when it pushes out.'.replace(/\*/g, ''), 'Some books use the work done on the gas instead, and write ΔU = Q + W.'],
    teach: { ΔU: { teach: 'Energy can’t vanish. What the gas keeps is the heat it got, minus the work it did.', why: '$ΔU = Q - W$.' } },
    guide: () => ({ goal: 'Keep track of a gas’s energy.', idea: 'Think of a wallet: **heat** is money coming in, **work** is money spent, **ΔU** is how the balance changed.', plan: ['Heat in is +, heat out is −.', 'Gas pushing out: W is +. Gas squashed: W is −.', '$ΔU = Q - W$.'], watch: ['Read the words: “work done **on** the gas” flips the sign.'], check: 'Squash a gas quickly and it should get hotter.' }),
  },
  {
    id: 'work', label: 'Work', title: 'Work done by a gas as it grows',
    choices: [{ key: 'c_how', label: 'While', options: [{ id: 'iso_p', label: 'Pressure stays the same' }, { id: 'iso', label: 'Temperature stays the same' }] }],
    fields: [box('W', 'Work W', E, { signed: true }), box('P', 'Pressure P', P, { when: (i) => i.c_how !== 'iso' }), box('n', 'Moles n', ['mol'], { when: (i) => i.c_how === 'iso' }), box('T', 'Temperature T', TEMP, { signed: true, when: (i) => i.c_how === 'iso' }), box('V1', 'Volume at first V₁', V, { name: 'V_1' }), box('V2', 'Volume after V₂', V, { name: 'V_2' })],
    finds: ['W', 'V2', 'P'],
    consts: (c) => (steady(c) ? [] : [CONST.R]),
    equations: (c) => [steady(c) ? 'W = P*(V_2 - V_1)' : 'W = n*R*T*ln(V_2/V_1)'],
    check: (c) => hot(c, 'T') ?? notZero(['V1', 'The volume'], ['V2', 'The volume'], ['P', 'The pressure'], ['n', 'The amount'])(c) ?? (c.find === 'P' && ((c.si('V2') ?? 0) - (c.si('V1') ?? 0)) * (c.si('W') ?? 1) <= 0 ? { error: 'Growing means positive work, shrinking means negative. Check the sign of W.', field: 'W' } : c.find === 'V2' && steady(c) && (c.si('V1') ?? 0) + (c.si('W') ?? 0) / (c.si('P') ?? 1) <= 0 ? { error: 'That much squashing would leave no volume at all.', field: 'W' } : null),
    verdict: (s) => (s.W > 0 ? 'It pushes out, so it does work.' : s.W < 0 ? 'It’s being squashed, so work is done on it.' : 'The volume doesn’t change, so no work is done.'),
    assumptions: (c) => [steady(c) ? 'The pressure stays the same the whole way.' : 'An ideal gas, changing slowly enough to stay at one temperature.'],
    teach: { W: { teach: 'Work is the **area under the curve** on a pressure–volume graph.', why: 'Flat pressure gives a rectangle, $P ΔV$. A steady temperature gives $n R T ln(V_2/V_1)$.' } },
    guide: () => ({ goal: 'Find the work a gas does.', idea: 'A gas pushing a piston is a force moving something: that’s work. On a **PV graph** it’s the area underneath.', plan: ['Litres to m³, kPa to Pa.', 'Same pressure: $P ΔV$.', 'Same temperature: $n R T ln(V_2/V_1)$.'], watch: ['kPa × L is already joules.', 'Temperature in kelvin.'], check: 'Bigger volume at the end means positive work.' }),
  },
  {
    id: 'engine', label: 'Engines', title: 'How much heat turns into work',
    fields: [box('eff', 'Efficiency e', ['%', ''], { name: 'e' }), box('Qh', 'Heat in Q_h', ['J', 'kJ'], { name: 'Q_h' }), box('Wo', 'Work out W', ['J', 'kJ'], { name: 'W' }), box('Th', 'Hot side T_h', TEMP, { name: 'T_h', signed: true, optional: true, placeholder: 'optional' }), box('Tc', 'Cold side T_c', TEMP, { name: 'T_c', signed: true, optional: true, placeholder: 'optional' })],
    finds: ['eff', 'Wo', 'Qh'],
    want: (c) => ['Q_c', ...(c.si('Th') !== null && c.si('Tc') !== null ? ['e_max'] : [])], out: { Q_c: 'Qh', e_max: '%' }, labels: { Q_c: 'Heat wasted', e_max: 'Best it could ever be' }, main: (c) => [{ eff: 'e', Wo: 'W', Qh: 'Q_h' }[c.find ?? 'eff']!],
    equations: (c) => ['e = W/Q_h', 'Q_c = Q_h - W', ...(c.si('Th') !== null && c.si('Tc') !== null ? ['e_max = 1 - T_c/T_h'] : [])],
    check: (c) => {
      const bad = hot(c, 'Th', 'Tc') ?? notZero(['Qh', 'The heat in'], ['eff', 'The efficiency'], ['Wo', 'The work'])(c);
      if (bad) return bad;
      if ((c.si('eff') ?? 0) >= 1) return { error: 'No engine can be 100% efficient. Some heat always has to be dumped.', field: 'eff' };
      if (c.find === 'eff' && (c.si('Wo') ?? 0) >= (c.si('Qh') ?? 1)) return { error: 'It can’t give out as much work as the heat it takes in.', field: 'Wo' };
      return c.si('Th') !== null && c.si('Tc') !== null && c.si('Tc')! >= c.si('Th')! ? { error: 'The hot side has to be hotter than the cold side.', field: 'Tc' } : null;
    },
    verdict: (s) => (s.e_max === undefined ? null : s.e > s.e_max * 1.0001 ? 'That beats the best possible between those temperatures, so this engine can’t exist.' : `It reaches ${Math.round((100 * s.e) / s.e_max)}% of the best possible.`),
    assumptions: () => ['One full cycle, back to where it started.'],
    teach: { e: { teach: '**Efficiency** is what you get ÷ what you pay: work out over heat in.', why: '$e = W / Q_h$.' }, Q_c: { teach: 'Whatever isn’t work gets dumped on the cold side.', why: 'Energy in = energy out.' }, e_max: { teach: 'Carnot showed the best any engine can do depends only on its two temperatures, **in kelvin**.', why: '$1 - T_c / T_h$.' } },
    guide: () => ({ goal: 'Find how good an engine is.', idea: 'Heat flows from hot to cold, and an engine skims off some of it as work. It can **never** take it all: that’s the second law.', plan: ['e = work ÷ heat in.', 'Wasted heat = heat in − work.', 'Best possible: $1 - T_c / T_h$.'], watch: ['Kelvin for the temperatures, always.', 'Divide by the heat in, not the wasted heat.'], check: 'Real car engines manage about 25 to 40%.' }),
  },
  {
    id: 'entropy', label: 'Entropy', title: 'Heat moving at a steady temperature: ΔS = Q/T',
    fields: [box('dS', 'Change in entropy ΔS', ['J/K', 'kJ/K'], { name: 'ΔS', signed: true }), box('Qe', 'Heat in Q', ['kJ', 'J'], { name: 'Q', signed: true }), box('T', 'Temperature T', TEMP, { signed: true })],
    finds: ['dS', 'Qe', 'T'],
    equations: ['ΔS = Q/T'],
    check: (c) => hot(c, 'T') ?? (c.find === 'T' && (c.si('dS') ?? 1) * (c.si('Qe') ?? 1) <= 0 ? { error: 'Entropy goes up when heat goes in, and down when it comes out, so they need the same sign.', field: 'dS' } : null),
    verdict: (s) => (s.ΔS > 0 ? 'Its entropy goes up: more spread out.' : s.ΔS < 0 ? 'Its entropy goes down. Something else’s must go up by at least as much.' : null),
    assumptions: () => ['The temperature stays the same, like during melting or boiling.'],
    teach: { ΔS: { teach: '**Entropy** measures how spread out energy is. The same heat matters more when it’s cold.', why: 'Divide by the temperature in kelvin.' } },
    guide: () => ({ goal: 'Find the change in entropy.', idea: 'A cough is rude in a silent library and unnoticed in a stadium. Heat is the same: it stirs things up more when it’s **cold**. That’s why you divide by T.', plan: ['Temperature in kelvin.', '$ΔS = Q / T$.'], watch: ['Never use °C here.'], check: 'Heat going hot → cold always raises the total.' }),
  },
  {
    id: 'speed', label: 'Molecules', title: 'How fast molecules fly around',
    choices: [{ key: 'c_gas', label: 'Gas', options: GAS.map(({ id, label }) => ({ id, label })) }],
    fields: [box('v', 'Typical speed v', ['m/s', 'km/h']), box('T', 'Temperature T', TEMP, { signed: true }), box('M', 'Molar mass M', ['g/mol'], { when: (i) => i.c_gas === 'other' })],
    finds: ['v', 'T', 'M'],
    consts: (c) => { const g = GAS.find((x) => x.id === c.choice('c_gas')); return [CONST.R, CONST.kB, ...(g && g.M ? [{ name: 'M', value: `${g.M} g/mol` }] : [])]; },
    want: ['K'], out: { K: 'J' }, labels: { K: 'Average energy of one' }, main: (c) => [c.find ?? 'v'],
    equations: ['v = sqrt(3*R*T/M)', 'K = 3/2*k_B*T'],
    check: (c) => hot(c, 'T') ?? notZero(['v', 'The speed'], ['M', 'The molar mass'])(c),
    verdict: (s) => (s.v > 340 ? 'Faster than sound. They just keep bumping into each other, so they don’t get far.' : null),
    assumptions: () => ['An ideal gas. This is the rms speed: the square root of the average v².'],
    teach: { v: { teach: 'Temperature **is** how hard molecules are moving. Hotter is faster, heavier is slower.', why: '$v = √{3 R T / M}$, with M in kg/mol.' }, K: { teach: 'Every gas at the same temperature has the same average energy per molecule.', why: '$K = 3/2 k_B T$.' } },
    guide: () => ({ goal: 'Find how fast gas molecules move.', idea: 'Heat is motion. At one temperature every molecule has about the same **energy**, so the light ones have to move faster.', plan: ['Kelvin for T, kg/mol for M.', '$3 R T / M$.', 'Square root.'], watch: ['28 g/mol is 0.028 kg/mol.', 'Doubling the speed takes 4 times the temperature.'], check: 'Air molecules in a room do about 500 m/s.' }),
  },
];

function Figure({ r }: { r: TopicOk }) {
  const s = r.si;
  const id = r.mode.id;
  if (id === 'first') {
    if (!finite(s.Q, s.W, s.ΔU)) return null;
    const big = Math.max(Math.abs(s.Q), Math.abs(s.W), 1e-12);
    const L = (v: number) => 26 + 40 * (Math.abs(v) / big);
    const side = (v: number, x: number, inward: 1 | -1, name: string) => {
      const go = v >= 0 ? inward : -inward;
      const [a, b] = inward === 1 ? [x - L(v), x] : [x, x + L(v)];
      const at = inward === 1 ? (go > 0 ? [a, b] : [b, a]) : go > 0 ? [a, b] : [b, a];
      return v === 0 ? null : (<><Arrow x1={at[0]} y1={66} x2={at[1]} y2={66} tone={name === 'heat' ? 'coral' : 'accent'} /><T x={(a + b) / 2} y={50}>{eng(Math.abs(v), 'J')}</T><T x={(a + b) / 2} y={90} small>{name}</T></>);
    };
    return (
      <Scene label="Heat and work going in and out of a gas" h={130}>
        <rect x={104} y={24} width={92} height={84} rx={12} className="sci-body" />
        <T x={150} y={62} small>energy</T>
        <T x={150} y={80}>{`${s.ΔU > 0 ? '+' : ''}${eng(s.ΔU, 'J')}`}</T>
        {side(s.Q, 98, 1, 'heat')}
        {side(-s.W, 202, -1, 'work')}
      </Scene>
    );
  }
  if (id === 'work') {
    if (!finite(s.V_1, s.V_2, s.W)) return null;
    const [a, b] = [s.V_1 * 1000, s.V_2 * 1000];
    const iso = r.inputs.c_how === 'iso';
    const f = iso ? (v: number) => (s.n * s.R * s.T) / (v / 1000) / 1000 : () => s.P / 1000;
    const [lo, hi] = [Math.min(a, b), Math.max(a, b)];
    if (!(hi > lo)) return null;
    const top = f(lo);
    return <Plot label="Pressure against volume: the work is the area" x={[-hi * 0.06, hi * 1.2]} y={[-top * 0.12, top * 1.3]} curves={[{ f, from: iso ? lo * 0.75 : 0, faint: true }, { f, from: lo, to: hi }]} shade={[{ f, from: lo, to: hi }]} points={[{ x: a, y: f(a), label: 'start' }, { x: b, y: f(b), label: 'end' }]} xName="L" yName="kPa" />;
  }
  if (id === 'engine') {
    if (!finite(s.Q_h, s.W, s.Q_c)) return null;
    const w = (v: number) => Math.max(3, (v / s.Q_h) * 52);
    const [ww, wc] = [w(s.W), w(s.Q_c)];
    return (
      <Scene label="Heat coming in and splitting into work and waste" h={176}>
        <rect x={60} y={4} width={120} height={24} rx={7} className="sci-fill" data-tone="coral" />
        <rect x={60} y={148} width={120} height={24} rx={7} className="sci-fill" data-tone="accent" />
        <path className="sci-fill" data-tone="coral" d={`M94,28 V148 H${94 + wc} V${96} Q${94 + wc},${70 + ww} ${132 + wc * 0.2},${70 + ww} H232 V70 H158 Q146,70 146,56 V28 Z`} />
        <path className="sci-fill" data-tone="green" d={`M226,${70 - 8} L252,${70 + ww / 2} L226,${70 + ww + 8} Z`} />
        <T x={120} y={21} small>hot side</T>
        <T x={120} y={164} small>cold side</T>
        <T x={86} y={52} anchor="end">{eng(s.Q_h, 'J')}</T>
        <T x={86} y={132} anchor="end">{eng(s.Q_c, 'J')}</T>
        <T x={256} y={66 + ww / 2} anchor="start">work</T>
        <T x={256} y={82 + ww / 2} anchor="start" small>{eng(s.W, 'J')}</T>
      </Scene>
    );
  }
  if (id === 'speed') {
    if (!finite(s.v)) return null;
    // Maxwell–Boltzmann: the spread of speeds around the rms.
    const a2 = s.v ** 2 / 3;
    const f = (v: number) => (v * v * Math.exp(-(v * v) / (2 * a2))) / (2 * a2 * Math.exp(-1));
    return <Plot label="How many molecules have each speed" x={[0, s.v * 2.3]} y={[-0.12, 1.25]} yAxis={false} curves={[{ f, from: 0 }]} shade={[{ f, from: 0, to: s.v * 2.3 }]} points={[{ x: s.v, y: f(s.v), label: eng(s.v, 'm/s') }]} xName="m/s" />;
  }
  return null;
}

const kit: TopicKit = {
  topic: { id: 'thermo', title: 'Thermodynamics', khan: [khan('unit', 'Thermodynamics', 'https://www.khanacademy.org/science/physics/thermodynamics')], modes },
  examples: [
    { mode: 'first', find: 'dU', Q: '500', W: '200' },
    { mode: 'first', find: 'Q', dU: '-150', W: '400' },
    { mode: 'work', find: 'W', P: '100', V1: '2', V2: '5', c_how: 'iso_p' },
    { mode: 'work', find: 'W', n: '2', T: '27', V1: '10', V2: '25', c_how: 'iso' },
    { mode: 'engine', find: 'eff', Qh: '1200', Wo: '360', Th: '300', Tc: '25' },
    { mode: 'engine', find: 'Wo', eff: '35', Qh: '2000' },
    { mode: 'entropy', find: 'dS', Qe: '33.4', T: '0' },
    { mode: 'speed', find: 'v', T: '20', c_gas: 'n2' },
    { mode: 'speed', find: 'T', v: '1500', c_gas: 'he' },
  ],
  figure: (r) => <Figure r={r} />,
};
export default kit;
