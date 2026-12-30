import type { Ctx, PMode, TopicOk } from '../../physics/topic';
import { khan, np, type TopicKit } from '../kit';
import { Plot, Row } from '../figures';
import { Liquid } from '../toys';
import { box, finite, notZero } from './sci';

/** Heat: warming things up, melting and boiling, mixing hot with cold, and the whole heating curve. */

const Q = ['kJ', 'J', 'cal', 'kcal'];
const M = ['kg', 'g'];
const TEMP = ['°C', '°F', 'K'];
/** Specific heats, J/(kg·K). */
const STUFF = [{ id: 'water', label: 'Water', c: 4186 }, { id: 'ice', label: 'Ice', c: 2090 }, { id: 'steam', label: 'Steam', c: 2010 }, { id: 'aluminium', label: 'Aluminum', c: 897 }, { id: 'iron', label: 'Iron', c: 449 }, { id: 'copper', label: 'Copper', c: 385 }, { id: 'lead', label: 'Lead', c: 129 }, { id: 'sand', label: 'Sand', c: 835 }, { id: 'other', label: 'Something else', c: 0 }];
const pickOf = (first: string) => [...STUFF].sort((a, b) => Number(b.id === first) - Number(a.id === first)).map(({ id, label }) => ({ id, label }));
const spec = (c: Ctx, choice: string, name: string) => { const s = STUFF.find((x) => x.id === c.choice(choice)); return s && s.c ? [{ name, value: `${s.c} J/(kg K)` }] : []; };
const C = ['J/(kg K)', 'J/(g K)', 'cal/(g K)'];
const CHANGES = [
  { id: 'melt', label: 'Ice melting', L: 334 }, { id: 'boil', label: 'Water boiling', L: 2260 }, { id: 'lead', label: 'Lead melting', L: 23 }, { id: 'alcohol', label: 'Alcohol evaporating', L: 846 }, { id: 'other', label: 'Something else', L: 0 },
];
const abs0 = (c: Ctx, ...keys: string[]) => { for (const k of keys) if (c.find !== k && (c.si(k) ?? 1) < 0) return { error: 'That’s colder than absolute zero (−273.15 °C), which is as cold as anything can get.', field: k }; return null; };
const [MELT, BOIL] = [273.15, 373.15];
/** The parts of warming water from T1 to T2: slopes within a phase, flats at 0 and 100 °C. */
function legs(t1: number, t2: number): { kind: 'ice' | 'melt' | 'water' | 'boil' | 'steam'; a: number; b: number }[] {
  const [lo, hi] = [Math.min(t1, t2), Math.max(t1, t2)];
  const out: ReturnType<typeof legs> = [];
  if (lo < MELT) out.push({ kind: 'ice', a: lo, b: Math.min(hi, MELT) });
  if (lo < MELT && hi > MELT) out.push({ kind: 'melt', a: MELT, b: MELT });
  if (hi > MELT && lo < BOIL) out.push({ kind: 'water', a: Math.max(lo, MELT), b: Math.min(hi, BOIL) });
  if (lo < BOIL && hi > BOIL) out.push({ kind: 'boil', a: BOIL, b: BOIL });
  if (hi > BOIL) out.push({ kind: 'steam', a: Math.max(lo, BOIL), b: hi });
  return t2 < t1 ? out.reverse().map((l) => ({ ...l, a: l.b, b: l.a })) : out;
}
const PER: Record<string, number> = { ice: 2090, water: 4186, steam: 2010, melt: 334e3, boil: 2.26e6 };
const heatOf = (l: { kind: string; a: number; b: number }, m: number, dir: number) => (l.kind === 'melt' || l.kind === 'boil' ? dir * m * PER[l.kind] : m * PER[l.kind] * (l.b - l.a));
const NAME: Record<string, string> = { ice: 'warm the ice', melt: 'melt it', water: 'warm the water', boil: 'boil it', steam: 'heat the steam' };
const COLD: Record<string, string> = { ice: 'cool the ice', melt: 'freeze it', water: 'cool the water', boil: 'condense it', steam: 'cool the steam' };

const modes: PMode[] = [
  {
    id: 'warm', label: 'Warming', title: 'Heat to change a temperature: Q = mcΔT',
    choices: [{ key: 'c_of', label: 'Made of', options: pickOf('water') }],
    fields: [box('Q', 'Heat Q', Q, { signed: true }), box('m', 'Mass m', M), box('T1', 'Starts at T₁', TEMP, { name: 'T_1', signed: true }), box('T2', 'Ends at T₂', TEMP, { name: 'T_2', signed: true }), box('c', 'Specific heat c', C, { when: (i) => i.c_of === 'other' })],
    finds: ['Q', 'T2', 'm', 'c'],
    consts: (c) => spec(c, 'c_of', 'c'),
    want: ['ΔT'], out: { ΔT: 'K' }, labels: { ΔT: 'Change in temperature' }, main: (c) => [{ Q: 'Q', T2: 'T_2', m: 'm', c: 'c' }[c.find ?? 'Q']!],
    equations: (c) => (c.find === 'T2' ? ['ΔT = Q/(m*c)', 'T_2 = T_1 + ΔT'] : ['ΔT = T_2 - T_1', 'Q = m*c*ΔT']),
    check: (c) => abs0(c, 'T1', 'T2') ?? notZero(['m', 'The mass'], ['c', 'The specific heat'])(c) ?? (c.find !== 'Q' && c.find !== 'T2' && c.si('T1') === c.si('T2') ? { error: 'The temperature doesn’t change, so no heat moved.', field: 'T2' } : (c.find === 'm' || c.find === 'c') && (c.si('Q') ?? 1) * ((c.si('T2') ?? 0) - (c.si('T1') ?? 0)) <= 0 ? { error: 'Heat going in is positive and warms it. Heat coming out is negative and cools it. Check the sign of Q.', field: 'Q' } : null),
    verdict: (s, c) => {
      if (!Number.isFinite(s.T_2)) return null;
      const w = c.choice('c_of') === 'water';
      const over = w && (Math.max(s.T_1, s.T_2) > BOIL + 1e-6 || Math.min(s.T_1, s.T_2) < MELT - 1e-6);
      return over ? 'Water would freeze or boil on the way. The Heating curve tab handles that.' : s.Q < 0 ? 'Negative: heat comes out as it cools.' : null;
    },
    assumptions: () => ['Nothing melts, freezes or boils on the way.', 'A change of 1 °C is the same as a change of 1 K.'],
    teach: { ΔT: { teach: 'It’s the **change** in temperature that matters: end minus start.', why: 'Cooling down makes it negative.' }, Q: { teach: 'More stuff, a bigger change, or a stubborn material all need more heat: $Q = m c ΔT$.', why: 'c is the heat for 1 kg to go up 1 °C.' } },
    guide: () => ({ goal: 'Find the heat that goes with a change in temperature.', idea: 'Some things warm up easily (metal), others fight it (water). The **specific heat** c says how much heat 1 kg needs to go up by 1 °C.', plan: ['ΔT = end − start.', '$Q = m c ΔT$.'], watch: ['Match the units of m to the units of c.', 'Negative Q means it gave heat away.'], check: 'Heating 1 kg of water by 1 °C takes about 4.2 kJ.' }),
  },
  {
    id: 'phase', label: 'Melt or boil', title: 'Heat to change state: Q = mL',
    choices: [{ key: 'c_ch', label: 'It’s', options: CHANGES.map(({ id, label }) => ({ id, label })) }],
    fields: [box('Q', 'Heat Q', Q, { signed: true }), box('m', 'Mass m', M), box('L', 'Latent heat L', ['kJ/kg', 'J/g', 'J/kg'], { when: (i) => i.c_ch === 'other' })],
    finds: ['Q', 'm', 'L'],
    consts: (c) => { const s = CHANGES.find((x) => x.id === c.choice('c_ch')); return s && s.L ? [{ name: 'L', value: `${s.L} kJ/kg` }] : []; },
    equations: ['Q = m*L'],
    check: (c) => notZero(['m', 'The mass'], ['Q', 'The heat'], ['L', 'The latent heat'])(c) ?? ((c.si('Q') ?? 1) < 0 ? { error: 'Give the size of the heat, without a minus sign.', field: 'Q' } : null),
    verdict: () => 'The temperature stays the same the whole time. All the heat goes into pulling the particles apart.',
    assumptions: () => ['It’s already at its melting or boiling point.', 'Going the other way (freezing, condensing) gives the same heat back.'],
    teach: { Q: { teach: 'While something melts or boils, its temperature **doesn’t change**. The heat needed is just mass × **latent heat**.', why: '$Q = m L$, with no ΔT.' } },
    guide: () => ({ goal: 'Find the heat to melt or boil something.', idea: 'Ice water stays at 0 °C until the last bit of ice is gone. The heat goes into **breaking the particles free**, not into making them faster.', plan: ['Is it melting or boiling? That picks L.', '$Q = m L$.'], watch: ['Boiling takes about 7 times as much as melting, for water.'], check: 'Melting 1 kg of ice takes 334 kJ.' }),
  },
  {
    id: 'mix', label: 'Mixing', title: 'Hot meets cold: where they end up',
    choices: [{ key: 'c_a', label: 'First', options: pickOf('iron').filter((o) => o.id !== 'other') }, { key: 'c_b', label: 'Second', options: pickOf('water').filter((o) => o.id !== 'other') }],
    fields: [box('ma', 'First mass m₁', M, { name: 'm_1' }), box('Ta', 'Its temperature T₁', TEMP, { name: 'T_1', signed: true }), box('mb', 'Second mass m₂', M, { name: 'm_2' }), box('Tb', 'Its temperature T₂', TEMP, { name: 'T_2', signed: true })],
    consts: (c) => [...spec(c, 'c_a', 'c_1'), ...spec(c, 'c_b', 'c_2')],
    want: ['T', 'Q'], main: ['T'], out: { T: 'Ta', Q: 'kJ' }, labels: { T: 'Ends up at T', Q: 'Heat that moved' },
    equations: ['T = (m_1*c_1*T_1 + m_2*c_2*T_2)/(m_1*c_1 + m_2*c_2)', 'Q = m_1*c_1*abs(T_1 - T)'],
    check: (c) => abs0(c, 'Ta', 'Tb') ?? notZero(['ma', 'The mass'], ['mb', 'The mass'])(c),
    verdict: (s, c) => {
      for (const [k, t] of [['c_a', s.T_1], ['c_b', s.T_2]] as const) if (c.choice(k) === 'water' && ((s.T < MELT && t > MELT) || (s.T > BOIL && t < BOIL))) return 'Some of the water would freeze or boil, so the real answer is different.';
      if ((c.choice('c_a') === 'ice' || c.choice('c_b') === 'ice') && s.T > MELT + 1e-6) return 'Ice would melt, and that takes a lot of extra heat, so the real mix ends up colder.';
      return Math.abs(s.T_1 - s.T_2) < 1e-9 ? 'They start at the same temperature, so nothing happens.' : 'The hot one’s loss is the cold one’s gain.';
    },
    assumptions: () => ['No heat escapes to the cup or the air.', 'Nothing melts or boils.'],
    teach: { T: { teach: 'Heat lost by the hot one = heat gained by the cold one: $m_1 c_1(T_1 - T) = m_2 c_2(T - T_2)$. Solve for T.', why: 'It’s an average, weighted by m × c.' }, Q: { teach: 'Put T back into either side.', why: '$Q = m c ΔT$.' } },
    guide: () => ({ goal: 'Find the temperature two things settle at.', idea: 'Heat flows from hot to cold until they match. What one **loses**, the other **gains**.', plan: ['Heat lost = heat gained.', 'Get T on its own.'], watch: ['The answer has to land between the two starting temperatures.', 'Water has a big c, so it barely changes.'], check: 'Work out Q for both: they should be equal.' }),
  },
  {
    id: 'curve', label: 'Heating curve', title: 'Ice to water to steam, all the way',
    fields: [box('m', 'Mass of water m', M), box('T1', 'Starts at T₁', TEMP, { name: 'T_1', signed: true }), box('T2', 'Ends at T₂', TEMP, { name: 'T_2', signed: true })],
    consts: (c) => { const k = new Set(legs(c.si('T1') ?? 0, c.si('T2') ?? 0).map((l) => l.kind)); return [...(k.has('melt') && (k.has('ice') || k.has('water')) ? [{ name: 'T_m', value: '0 °C' }] : []), ...(k.has('boil') && (k.has('steam') || k.has('water')) ? [{ name: 'T_b', value: '100 °C' }] : []), ...(k.has('ice') ? [{ name: 'c_ice', value: '2090 J/(kg K)' }] : []), ...(k.has('water') ? [{ name: 'c_w', value: '4186 J/(kg K)' }] : []), ...(k.has('steam') ? [{ name: 'c_st', value: '2010 J/(kg K)' }] : []), ...(k.has('melt') ? [{ name: 'L_f', value: '334 kJ/kg' }] : []), ...(k.has('boil') ? [{ name: 'L_v', value: '2260 kJ/kg' }] : [])]; },
    want: (c) => [...legs(c.si('T1') ?? 0, c.si('T2') ?? 0).map((_, j) => `Q_${j + 1}`), 'Q'], main: ['Q'],
    out: { Q: 'kJ', Q_1: 'kJ', Q_2: 'kJ', Q_3: 'kJ', Q_4: 'kJ', Q_5: 'kJ' }, labels: { Q: 'Total heat', Q_1: 'Part 1', Q_2: 'Part 2', Q_3: 'Part 3', Q_4: 'Part 4', Q_5: 'Part 5' },
    equations: (c) => {
      const [t1, t2] = [c.si('T1') ?? 0, c.si('T2') ?? 0];
      const l = legs(t1, t2);
      const sym: Record<string, string> = { ice: 'c_ice', water: 'c_w', steam: 'c_st' };
      const sgn = t2 < t1 ? '-' : '';
      const at = (v: number, j: number, end: boolean) => (!end && j === 0 ? 'T_1' : end && j === l.length - 1 ? 'T_2' : Math.abs(v - MELT) < 1e-6 ? 'T_m' : 'T_b');
      return [...l.map((x, j) => (x.kind === 'melt' ? `Q_${j + 1} = ${sgn}m*L_f` : x.kind === 'boil' ? `Q_${j + 1} = ${sgn}m*L_v` : `ΔT_${j + 1} = ${at(x.b, j, true)} - ${at(x.a, j, false)}`)).flatMap((e, j) => (e.startsWith('ΔT') ? [e, `Q_${j + 1} = m*${sym[l[j].kind]}*ΔT_${j + 1}`] : [e])), `Q = ${l.map((_, j) => `Q_${j + 1}`).join(' + ')}`];
    },
    check: (c) => abs0(c, 'T1', 'T2') ?? notZero(['m', 'The mass'])(c) ?? (c.si('T1') === c.si('T2') ? { error: 'It starts and ends at the same temperature, so no heat moves.', field: 'T2' } : null),
    verdict: (s) => { const down = s.T_2 < s.T_1; const l = legs(s.T_1, s.T_2); return `${l.length === 1 ? 'Just one part' : `${l.length} parts`}: ${l.map((x) => (down ? COLD : NAME)[x.kind]).join(', ')}.${down ? ' Negative means the heat comes out.' : ''}`; },
    assumptions: () => ['Water at everyday air pressure: it melts at 0 °C and boils at 100 °C.'],
    teach: Object.fromEntries([1, 2, 3, 4, 5].map((k) => [`Q_${k}`, { teach: 'On a **slope** the temperature changes: use $m c ΔT$. On a **flat** part it’s melting or boiling: use $m L$.', why: 'Each stretch of the curve gets its own sum.' }])),
    guide: () => ({ goal: 'Add up all the heat from start to finish.', idea: 'Follow the curve: slopes for warming, flat parts for melting and boiling. Each has its own formula, so take it **one piece at a time**.', plan: ['Mark 0 °C and 100 °C if you cross them.', 'Slopes: $m c ΔT$, with the right c.', 'Flats: $m L$.', 'Add them all.'], watch: ['Don’t use water’s c for ice or steam: theirs is about half.', 'The flats are usually the biggest part.'], check: 'Boiling should cost far more than everything else.' }),
  },
];

const warmth = (k: number) => { const t = Math.min(1, Math.max(0, (k - MELT) / 100)); return `color-mix(in oklab, var(--coral) ${Math.round(t * 100)}%, var(--accent))`; };
const C0 = (k: number) => Number((k - 273.15).toFixed(1));
function Curve({ s }: { s: Record<string, number> }) {
  const l = legs(s.T_1, s.T_2);
  const dir = s.T_2 < s.T_1 ? -1 : 1;
  const pts: [number, number][] = [[0, C0(s.T_1)]];
  for (const x of l) pts.push([pts[pts.length - 1][0] + Math.abs(heatOf(x, s.m, dir)) / 1000, C0(x.b)]);
  const end = pts[pts.length - 1][0];
  const at = (q: number) => { for (let j = 1; j < pts.length; j++) if (q <= pts[j][0] || j === pts.length - 1) { const [a, b] = [pts[j - 1], pts[j]]; return a[1] + ((b[1] - a[1]) * (q - a[0])) / (b[0] - a[0] || 1); } return pts[0][1]; };
  const [lo, hi] = [Math.min(...pts.map((p) => p[1])), Math.max(...pts.map((p) => p[1]))];
  const pad = Math.max(8, (hi - lo) * 0.16);
  return <Plot label="Temperature as heat goes in" x={[-end * 0.09, end * 1.07]} y={[Math.min(lo - pad, 0), hi + pad]} curves={[{ f: at, from: 0, to: end }]} points={pts.map(([x, y], j) => ({ x, y, label: j === 0 || j === pts.length - 1 ? `${np(y)}°` : '' }))} xName="kJ" yName="°C" />;
}
function Figure({ r }: { r: TopicOk }) {
  const s = r.si;
  if (r.mode.id === 'curve' || (r.mode.id === 'warm' && r.inputs.c_of === 'water' && finite(s.T_1, s.T_2, s.m) && s.T_1 !== s.T_2 && Math.min(s.T_1, s.T_2) >= MELT && Math.max(s.T_1, s.T_2) <= BOIL)) return finite(s.T_1, s.T_2, s.m) ? <Curve s={s} /> : null;
  if (r.mode.id === 'mix') {
    if (!finite(s.T, s.T_1, s.T_2)) return null;
    // How full: the temperature, on a scale that fits all three.
    const all = [s.T_1, s.T_2, s.T].map(C0);
    const [lo, hi] = [Math.min(0, ...all), Math.max(...all, 1)];
    const tube = (k: number, label: string) => (
      <figure className="sci-tube" key={label}>
        <Liquid label={`${label}: ${np(C0(k))} °C`} value={8 + (88 * (C0(k) - lo)) / (hi - lo)} color={warmth(k)} width={56} height={120} unit="" />
        <figcaption>{label}<b>{`${np(C0(k))} °C`}</b></figcaption>
      </figure>
    );
    return <Row>{[tube(s.T_1, 'First'), tube(s.T, 'Together'), tube(s.T_2, 'Second')]}</Row>;
  }
  return null;
}

const kit: TopicKit = {
  topic: { id: 'heat', title: 'Heat', khan: [khan('unit', 'Thermodynamics', 'https://www.khanacademy.org/science/physics/thermodynamics')], modes },
  examples: [
    { mode: 'warm', find: 'Q', m: '0.5', T1: '20', T2: '80', c_of: 'water' },
    { mode: 'warm', find: 'T2', Q: '9', m: '200', mU: 'g', T1: '25', c_of: 'aluminium' },
    { mode: 'warm', find: 'c', Q: '1.8', m: '150', mU: 'g', T1: '20', T2: '51', c_of: 'other' },
    { mode: 'phase', find: 'Q', m: '0.25', c_ch: 'melt' },
    { mode: 'phase', find: 'm', Q: '500', c_ch: 'boil' },
    { mode: 'mix', ma: '0.3', Ta: '200', mb: '1', Tb: '20', c_a: 'iron', c_b: 'water' },
    { mode: 'mix', ma: '0.2', Ta: '90', mb: '0.3', Tb: '15', c_a: 'water', c_b: 'water' },
    { mode: 'curve', m: '0.1', T1: '-20', T2: '120' },
    { mode: 'curve', m: '0.5', T1: '60', T2: '-10' },
  ],
  figure: (r) => <Figure r={r} />,
};
export default kit;
