import type { Ctx, PMode, TopicOk } from '../../physics/topic';
import { list, U } from '../../physics/topics/units';
import { khan, type TopicKit } from '../kit';
import { Arrow, Plot } from '../figures';
import { box, clamp, CONST, eng, finite, notZero, Scene, T } from './sci';

/** Voltage around a charge, and capacitors: plates, charge and energy, and joining several. */

const Q = list(U.charge);
const CAP = list(U.farads);
const V = list(U.volts);
const LEN = ['m', 'cm', 'mm'];
const NAMES = ['C_1', 'C_2', 'C_3', 'C_4'];
const KEYS = ['C1', 'C2', 'C3', 'C4'];
const have = (c: Ctx) => KEYS.map((k, j) => ({ k, name: NAMES[j] })).filter(({ k }) => c.si(k) !== null);
const series = (c: Ctx) => c.choice('c_join') === 'series';

const modes: PMode[] = [
  {
    id: 'pot', label: 'Voltage', title: 'Electric potential near a charge',
    fields: [box('V', 'Potential V', ['V', 'kV'], { signed: true }), box('Q', 'Charge making it Q', Q, { signed: true }), box('r', 'Distance from it r', LEN), box('q', 'Charge put there q', Q, { signed: true, optional: true, placeholder: 'optional' })],
    finds: ['V', 'r', 'Q'],
    consts: [CONST.k],
    want: (c) => (c.si('q') !== null ? ['U'] : []),
    out: { U: 'J' }, labels: { U: 'Potential energy U' },
    equations: (c) => ['V = k*Q/r', ...(c.si('q') !== null ? ['U = q*V'] : [])],
    check: (c) => notZero(['r', 'The distance'], ['Q', 'The charge'], ['V', 'The potential'])(c) ?? (c.find === 'r' && (c.si('V') ?? 1) * (c.si('Q') ?? 1) < 0 ? { error: 'The potential has the same sign as the charge that makes it.', field: 'V' } : null),
    verdict: (s) => (s.U === undefined ? null : s.U < 0 ? 'Negative energy: they attract, so you’d have to add energy to pull them apart.' : 'Positive energy: they repel, so let go and they fly apart.'),
    assumptions: () => ['Potential is 0 very far away.', 'Keep the signs: potential is a number, not an arrow.'],
    teach: { V: { teach: '**Potential** (voltage) is the energy each coulomb would have there: $V = k Q / r$. Not squared this time.', why: 'Keep the sign of the charge.' }, U: { teach: 'Energy is charge × potential: $U = qV$.', why: 'Volts are joules per coulomb.' } },
    guide: () => ({ goal: 'Find the voltage near a charge.', idea: 'Think of a hill. A + charge makes a hill, a − charge makes a pit, and **potential** is the height. Charges roll downhill or uphill depending on their sign.', plan: ['Convert to C and m.', '$V = k Q / r$.', 'If a charge sits there, $U = qV$.'], watch: ['Divide by r, not r². The field has the square.', 'Signs matter here, unlike in Coulomb’s law.'], check: 'Twice as far should be half the voltage.' }),
  },
  {
    id: 'plates', label: 'Plates', title: 'A capacitor made of two flat plates',
    fields: [box('Cp', 'Capacitance C', ['pF', 'nF', 'µF'], { name: 'C' }), box('A', 'Plate area A', ['cm^2', 'm^2', 'mm^2']), box('d', 'Gap d', ['mm', 'µm', 'cm', 'm']), box('K', 'Filling κ', '', { name: 'κ', blankMeans: '1', placeholder: '1 (air)' }), box('V', 'Voltage V', V, { optional: true, placeholder: 'optional' })],
    finds: ['Cp', 'd', 'A', 'K'],
    consts: [CONST.eps],
    want: (c) => (c.si('V') !== null ? ['Q', 'E'] : []),
    out: { Q: 'nC', E: 'V/m' }, labels: { Q: 'Charge on each plate Q', E: 'Field between them E' },
    equations: (c) => ['C = κ*ε_0*A/d', ...(c.si('V') !== null ? ['Q = C*V', 'E = V/d'] : [])],
    check: (c) => notZero(['A', 'The area'], ['d', 'The gap'], ['Cp', 'The capacitance'])(c) ?? (c.find !== 'K' && (c.si('K') ?? 1) < 1 ? { error: 'κ is 1 for empty space and more for anything else.', field: 'K' } : null),
    verdict: (s, c) => (c.find === 'K' && s.κ < 0.999 ? 'κ below 1 isn’t possible, so check the numbers.' : s.E !== undefined && s.E / 3e6 > 1 && Math.abs(s.κ - 1) < 0.01 ? 'That field is strong enough to spark through air (about 3 million V/m).' : null),
    assumptions: () => ['The gap is small next to the plates, so edges don’t matter.', 'κ is about 1 for air, 3.5 for paper, 5 to 10 for glass, 80 for water.'],
    teach: { C: { teach: 'Bigger plates hold more. Closer plates hold more. Filling the gap multiplies by **κ**.', why: '$C = κ ε_0 A / d$.' } },
    guide: () => ({ goal: 'Work out how much charge two plates can hold for each volt.', idea: '**Capacitance** depends only on the shape and the filling, never on the battery. Charges on facing plates hold each other in place, and that works best up close.', plan: ['Area in m², gap in m.', '$C = κ ε_0 A / d$.', 'With a voltage: Q = CV, and E = V/d.'], watch: ['1 cm² is 10⁻⁴ m², not 10⁻².', 'Real answers are tiny: picofarads are normal.'], check: 'Halve the gap and the capacitance should double.' }),
  },
  {
    id: 'charge', label: 'Charge', title: 'Charge, voltage and stored energy',
    fields: [box('Q', 'Charge Q', Q), box('C', 'Capacitance C', CAP), box('V', 'Voltage V', V)],
    finds: ['Q', 'C', 'V'],
    want: ['U'], out: { U: 'mJ' }, labels: { U: 'Energy stored U' },
    equations: ['Q = C*V', 'U = 1/2*C*V^2'],
    check: notZero(['C', 'The capacitance'], ['V', 'The voltage'], ['Q', 'The charge']),
    assumptions: () => ['It’s fully charged.'],
    teach: { Q: { teach: 'Capacitance is **coulombs per volt**. So charge is $C × V$.', why: 'Farads × volts = coulombs.' }, U: { teach: 'The first charge goes on easily, the last against the full voltage. On average it’s half: $U = 1/2 C V^2$.', why: 'It’s the triangle under the charge–voltage line.' } },
    guide: () => ({ goal: 'Link the charge, the voltage and the energy.', idea: 'A capacitor is a bucket for charge. **C** is how wide the bucket is, **V** is how high it’s filled, **Q** is how much is in it.', plan: ['Convert µF to F.', '$Q = CV$.', '$U = 1/2 C V^2$.'], watch: ['The energy goes with V **squared**: twice the voltage is 4 times the energy.'], check: '½QV should give the same energy.' }),
  },
  {
    id: 'join', label: 'Joining', title: 'Several capacitors as one',
    choices: [{ key: 'c_join', label: 'Joined', options: [{ id: 'series', label: 'Series', title: 'One after another' }, { id: 'parallel', label: 'Parallel', title: 'Side by side' }] }],
    fields: [...KEYS.map((k, j) => box(k, `Capacitor C${'₁₂₃₄'[j]}`, CAP, { name: NAMES[j], ...(j > 1 ? { optional: true, placeholder: 'optional' } : {}) })), box('V', 'Battery V', V, { optional: true, placeholder: 'optional' })],
    want: (c) => ['C', ...(c.si('V') !== null ? ['Q', 'U'] : [])],
    main: ['C'],
    out: { C: 'C1', Q: 'µC', U: 'mJ' }, labels: { C: 'All together C', Q: 'Total charge Q', U: 'Energy stored U' },
    equations: (c) => { const n = have(c).map((h) => h.name); return [series(c) ? `C = 1/(${n.map((x) => `1/${x}`).join(' + ')})` : `C = ${n.join(' + ')}`, ...(c.si('V') !== null ? ['Q = C*V', 'U = 1/2*C*V^2'] : [])]; },
    check: notZero(...KEYS.map((k) => [k, 'A capacitor'] as [string, string])),
    verdict: (s, c) => (series(c) ? `In series they all hold the same charge${s.Q ? `: ${eng(s.Q, 'C')} each` : ''}. The total is smaller than the smallest one.` : 'In parallel they all get the full voltage, and the biggest one holds the most charge.'),
    assumptions: (c) => [series(c) ? 'Capacitors in series work like resistors in parallel, and the other way around.' : 'Side by side is like one capacitor with bigger plates.'],
    teach: { C: { teach: 'In **parallel**, just add. In **series**, add the 1-overs, then flip. (The opposite of resistors!)', why: 'Side by side adds plate area. End to end adds gaps.' } },
    guide: (r) => ({ goal: 'Replace them all with one capacitor that acts the same.', idea: 'Side by side, the plates join into **bigger plates**, so they add. End to end, the gaps add up, so the total gets **smaller**.', plan: r.inputs.c_join === 'parallel' ? ['Add them all up.', 'Q = CV for the total charge.'] : ['Find 1 over each.', 'Add those.', 'Flip the answer: 1 over the total.'], watch: ['It’s backwards from resistors.', 'Don’t forget to flip at the end.'], check: 'Series: less than the smallest. Parallel: more than the biggest.' }),
  },
];

const Cap = ({ x, y, label }: { x: number; y: number; label: string }) => (
  <g>
    <path className="sci-line" data-tone="coral" d={`M${x - 4},${y - 13} v26`} strokeWidth={3} />
    <path className="sci-line" data-tone="accent" d={`M${x + 4},${y - 13} v26`} strokeWidth={3} />
    <T x={x} y={y - 19}>{label}</T>
  </g>
);
function Figure({ r }: { r: TopicOk }) {
  const s = r.si;
  const id = r.mode.id;
  if (id === 'pot') {
    if (!finite(s.Q, s.r, s.V)) return null;
    const f = (x: number) => (8.99e9 * s.Q) / x;
    const top = f(s.r * 0.35);
    return <Plot label="The voltage at each distance" x={[-s.r * 0.12, s.r * 2.6]} y={s.Q > 0 ? [-top * 0.1, top] : [top, -top * 0.1]} curves={[{ f, from: s.r * 0.35 }]} vlines={[{ x: s.r, label: '' }]} points={[{ x: s.r, y: s.V, label: eng(s.V, 'V') }]} xName="r" yAxis={false} />;
  }
  if (id === 'plates') {
    if (!finite(s.C, s.A, s.d)) return null;
    const gap = 60;
    return (
      <Scene label="Two plates with a gap" h={150}>
        <path className="sci-line" d={`M150,8 V${75 - gap / 2 - 8} M150,${75 + gap / 2 + 8} V142`} />
        <rect className="sci-fill" data-tone="green" x={62} y={75 - gap / 2} width={176} height={gap} opacity={clamp((s.κ - 1) / 6, 0, 1)} />
        {[80, 115, 150, 185, 220].map((x) => <Arrow key={x} x1={x} y1={75 - gap / 2 + 5} x2={x} y2={75 + gap / 2 - 5} tone="ink" thin />)}
        <rect className="sci-fill" data-tone="coral" x={60} y={75 - gap / 2 - 9} width={180} height={9} rx={2} />
        <rect className="sci-fill" data-tone="accent" x={60} y={75 + gap / 2} width={180} height={9} rx={2} />
        <path className="sci-line is-faint" d={`M248,${75 - gap / 2} h8 M248,${75 + gap / 2} h8 M252,${75 - gap / 2} V${75 + gap / 2}`} />
        <T x={260} y={79} anchor="start">d</T>
        <T x={54} y={75 - gap / 2} anchor="end">+</T>
        <T x={54} y={75 + gap / 2 + 9} anchor="end">−</T>
      </Scene>
    );
  }
  if (id === 'charge') {
    if (!finite(s.C, s.V, s.Q)) return null;
    return <Plot label="Charge against voltage: the shaded area is the energy" x={[-s.V * 0.1, s.V * 1.3]} y={[-s.Q * 1e6 * 0.12, s.Q * 1e6 * 1.35]} curves={[{ f: (v) => s.C * v * 1e6, from: 0 }]} shade={[{ f: (v) => s.C * v * 1e6, from: 0, to: s.V }]} points={[{ x: s.V, y: s.Q * 1e6, label: eng(s.Q, 'C') }]} xName="V" yName="µC" />;
  }
  const caps = NAMES.filter((n) => s[n] !== undefined);
  const labels = caps.map((n) => eng(s[n], 'F'));
  if (r.inputs.c_join !== 'parallel') {
    const xs = caps.map((_, j) => 150 + (j - (caps.length - 1) / 2) * 62);
    return (
      <Scene label="Capacitors one after another" h={90}>
        <path className="sci-line" d={`M10,52 H${xs[0] - 5} ${xs.slice(1).map((x, j) => `M${xs[j] + 5},52 H${x - 5}`).join(' ')} M${xs[xs.length - 1] + 5},52 H290`} />
        {xs.map((x, j) => <Cap key={x} x={x} y={52} label={labels[j]} />)}
      </Scene>
    );
  }
  const H = caps.length * 46 + 14;
  const ys = caps.map((_, j) => 34 + j * 46);
  return (
    <Scene label="Capacitors side by side" h={H}>
      <path className="sci-line" d={`M20,${H / 2 + 6} H70 M230,${H / 2 + 6} H280 M70,${ys[0]} V${ys[ys.length - 1]} M230,${ys[0]} V${ys[ys.length - 1]} ${ys.map((y) => `M70,${y} H145 M155,${y} H230`).join(' ')}`} />
      {ys.map((y, j) => <Cap key={y} x={150} y={y} label={labels[j]} />)}
    </Scene>
  );
}

const kit: TopicKit = {
  topic: { id: 'capacitors', title: 'Voltage & capacitors', khan: [khan('unit', 'Electric charge, field, and potential', 'https://www.khanacademy.org/science/physics/electric-charge-electric-force-and-voltage'), khan('unit', 'Circuits', 'https://www.khanacademy.org/science/physics/circuits-topic')], modes },
  examples: [
    { mode: 'pot', find: 'V', Q: '5', r: '30', rU: 'cm' },
    { mode: 'pot', find: 'V', Q: '-2', r: '0.1', q: '3', qU: 'nC' },
    { mode: 'plates', find: 'Cp', A: '200', d: '0.5', K: '', V: '12' },
    { mode: 'plates', find: 'd', Cp: '100', A: '50', K: '3.5' },
    { mode: 'charge', find: 'Q', C: '10', V: '12' },
    { mode: 'charge', find: 'V', Q: '60', C: '5' },
    { mode: 'join', C1: '4', C2: '12', c_join: 'series', V: '12' },
    { mode: 'join', C1: '2', C2: '3', C3: '6', c_join: 'parallel' },
  ],
  figure: (r) => <Figure r={r} />,
};
export default kit;
