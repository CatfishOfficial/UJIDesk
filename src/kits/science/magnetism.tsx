import type { Ctx, Inputs, PMode, TopicOk } from '../../physics/topic';
import { list, U } from '../../physics/topics/units';
import { PhysicsStage } from '../../components/tools/physics/PhysicsStage';
import { khan, type TopicKit } from '../kit';
import { Arrow } from '../figures';
import { box, Charge, CONST, eng, finite, keyOf, notZero, Scene, T } from './sci';

/** Magnetic forces and fields: moving charges, circles, wires, coils. */

const B = list(U.tesla);
const I = list(U.amps);
const LEN = ['m', 'cm', 'mm'];
const SPEED = ['m/s', 'km/s'];
const other = (i: Inputs) => i.c_what === 'other';
const WHAT = { key: 'c_what', label: 'It’s', options: [{ id: 'proton', label: 'A proton' }, { id: 'electron', label: 'An electron' }, { id: 'alpha', label: 'An alpha', title: 'A helium nucleus: 2 protons and 2 neutrons' }, { id: 'other', label: 'Something else' }] };
const KNOWN: Record<string, [m: string, q: string]> = { proton: ['1.673e-27 kg', '1.602e-19 C'], electron: ['9.109e-31 kg', '1.602e-19 C'], alpha: ['6.645e-27 kg', '3.204e-19 C'] };
const particle = (c: Ctx) => { const k = KNOWN[c.choice('c_what')]; return k ? [{ name: 'm', value: k[0] }, { name: 'q', value: k[1] }] : []; };
const angle = box('th', 'Angle θ', '°', { name: 'θ', blankMeans: '90', placeholder: '90' });
const flat = (c: Ctx) => (Math.abs(Math.sin(c.si('th') ?? Math.PI / 2)) < 1e-9 ? { error: 'Going straight along the field, there’s no force at all. Try another angle.', field: 'th' } : null);

const modes: PMode[] = [
  {
    id: 'force', label: 'Moving charge', title: 'The force on a charge moving through a field',
    fields: [box('F', 'Force F', ['N', 'mN', 'µN']), box('qs', 'Charge q', list(U.charge), { name: 'q', signed: true }), box('v', 'Speed v', SPEED), box('B', 'Field B', B), angle],
    finds: ['F', 'v', 'B'],
    equations: ['F = abs(q)*v*B*sin(θ)'],
    check: (c) => notZero(['qs', 'The charge'], ['v', 'The speed'], ['B', 'The field'])(c) ?? (c.find !== 'F' ? flat(c) : null),
    verdict: (s) => (Math.abs(s.F) < 1e-30 ? 'Moving along the field, it feels nothing.' : 'The push is sideways: at right angles to both the motion and the field. So it never speeds the charge up.'),
    assumptions: () => ['θ is the angle between the motion and the field.', 'Right hand: fingers along v, curl toward B, thumb shows the push on a + charge. Flip it for −.'],
    teach: { F: { teach: 'A magnet only pushes a charge that’s **moving**, and only the part of the motion that cuts across the field counts. That’s the $sin θ$.', why: '$F = q v B sin θ$.' } },
    guide: () => ({ goal: 'Find the push on a charge flying through a magnetic field.', idea: 'Still charges feel nothing. Moving ones get pushed **sideways**, hardest when they cut straight across: $F = q v B sin θ$.', plan: ['Convert to C, m/s and T.', 'Multiply q, v and B.', 'Times sin θ, unless it’s 90°.', 'Right-hand rule for the direction.'], watch: ['Use the size of the charge. The sign flips the direction.', 'At 90°, sin θ is just 1.'], check: 'Along the field (0°) the force should be 0.' }),
  },
  {
    id: 'circle', label: 'Going in circles', title: 'A charge bent around by a field',
    choices: [WHAT],
    fields: [box('r', 'Radius r', LEN), box('v', 'Speed v', SPEED), box('B', 'Field B', B), box('m', 'Mass m', ['kg', 'g'], { when: other }), box('q', 'Charge q', ['C', 'nC', 'µC'], { when: other })],
    finds: ['r', 'v', 'B'],
    consts: particle,
    want: ['T', 'f'], out: { T: 's', f: 'Hz' }, labels: { T: 'Time for one lap T', f: 'Laps a second f' },
    equations: ['r = m*v/(q*B)', 'T = 2*pi*m/(q*B)', 'f = 1/T'],
    check: notZero(['r', 'The radius'], ['v', 'The speed'], ['B', 'The field'], ['m', 'The mass'], ['q', 'The charge']),
    verdict: (s) => (s.v > 2.998e8 ? 'That’s faster than light, so something’s off. Check the numbers.' : s.v > 3e7 ? 'That’s over a tenth of light speed, so relativity would change it a little.' : null),
    assumptions: () => ['It moves straight across the field.', 'Nothing else pushes on it.'],
    teach: { r: { teach: 'The push is always sideways, so it bends the path into a circle. Set the magnetic force equal to what a circle needs: $q v B = m v^2 / r$.', why: 'One v cancels: $r = m v / (q B)$.' }, T: { teach: 'One lap is $2 π r$ at speed v. The speed cancels, so **fast and slow ones take the same time**.', why: '$T = 2 π m / (q B)$. That’s how a cyclotron works.' }, f: { teach: 'Laps per second is 1 over the time for one.', why: '$f = 1/T$.' } },
    guide: () => ({ goal: 'Find the circle a charge makes in a magnetic field.', idea: 'A sideways push that always stays sideways makes a **circle**. Heavier or faster means a wider circle. A stronger field makes it tighter.', plan: ['Set $q v B = m v^2 / r$.', 'Cancel a v and solve for what you want.', 'One lap: $T = 2π m / (q B)$.'], watch: ['Powers of ten: a proton is about 10⁻²⁷ kg.', 'Positive and negative charges turn opposite ways.'], check: 'Put r back in: does qvB equal mv²/r?' }),
  },
  {
    id: 'wire', label: 'Push on a wire', title: 'The force on a wire carrying current',
    fields: [box('F', 'Force F', ['N', 'mN', 'µN']), box('B', 'Field B', B), box('I', 'Current I', I), box('L', 'Length in the field L', LEN), angle],
    finds: ['F', 'I', 'B', 'L'],
    equations: ['F = B*I*L*sin(θ)'],
    check: (c) => notZero(['B', 'The field'], ['I', 'The current'], ['L', 'The length'])(c) ?? (c.find !== 'F' ? flat(c) : null),
    assumptions: () => ['Only the part of the wire inside the field counts.', 'θ is the angle between the wire and the field.'],
    teach: { F: { teach: 'A current is lots of moving charges, and each gets pushed. Add them up and it’s $F = B I L sin θ$.', why: 'This is what turns every electric motor.' } },
    guide: () => ({ goal: 'Find the push on a wire in a magnetic field.', idea: 'Current is moving charge, so a wire in a field gets pushed **sideways**. Longer wire, more current or a stronger field all push harder.', plan: ['Length in meters, current in amps, field in teslas.', 'Multiply them.', 'Times sin θ if it isn’t at 90°.'], watch: ['A wire lying along the field feels nothing.'], check: '1 A through 1 m in 1 T is exactly 1 N.' }),
  },
  {
    id: 'field', label: 'Field made', title: 'The field around a wire or inside a coil',
    choices: [{ key: 'c_shape', label: 'Made by', options: [{ id: 'wire', label: 'Straight wire' }, { id: 'solenoid', label: 'Long coil', title: 'A solenoid' }, { id: 'loop', label: 'Flat loop' }] }],
    fields: [box('Bm', 'Field B', ['mT', 'µT', 'T'], { name: 'B' }), box('I', 'Current I', I), box('N', 'Turns N', '', { when: (i) => i.c_shape === 'solenoid' || i.c_shape === 'loop', blankMeans: '1', placeholder: '1' }), box('r', 'Distance from it r', LEN, { when: (i) => i.c_shape !== 'solenoid' && i.c_shape !== 'loop' }), box('Lc', 'Length of the coil L', LEN, { name: 'L', when: (i) => i.c_shape === 'solenoid' }), box('Rl', 'Radius of the loop R', LEN, { name: 'R', when: (i) => i.c_shape === 'loop' })],
    finds: ['Bm', 'I'],
    consts: [CONST.mu],
    equations: (c) => [c.choice('c_shape') === 'solenoid' ? 'B = μ_0*N*I/L' : c.choice('c_shape') === 'loop' ? 'B = μ_0*N*I/(2*R)' : 'B = μ_0*I/(2*pi*r)'],
    check: notZero(['r', 'The distance'], ['I', 'The current'], ['N', 'The number of turns'], ['Lc', 'The length'], ['Rl', 'The radius'], ['Bm', 'The field']),
    verdict: (s) => `Earth’s field is about 50 µT, so this is ${s.B > 5e-5 ? `${Number((s.B / 5e-5).toPrecision(2)).toLocaleString('en-US')} times stronger` : s.B > 0 ? `${Number((s.B / 5e-5).toPrecision(2))} times that` : 'nothing'}.`,
    assumptions: (c) => [c.choice('c_shape') === 'solenoid' ? 'Inside, away from the ends, of a coil much longer than it is wide.' : c.choice('c_shape') === 'loop' ? 'Right at the center of the loop.' : 'The wire is long and straight.', 'Right hand: thumb along the current, fingers curl the way the field goes.'],
    teach: { B: { teach: 'Every current makes a field that circles around it. Winding the wire into a coil stacks those fields up.', why: 'Wire: $μ_0 I / (2 π r)$. Long coil: $μ_0 N I / L$. Loop center: $μ_0 N I / (2R)$.' } },
    guide: () => ({ goal: 'Find how strong a field a current makes.', idea: 'Around a straight wire the field runs in **circles** and fades with distance. Wind it into a coil and the inside becomes strong and even: an electromagnet.', plan: ['Pick the shape.', 'Everything in amps and meters.', 'Put it in, with $μ_0 = 4π × 10^{-7}$.'], watch: ['For the long coil, the radius doesn’t matter.', 'Wire: divide by r, not r².'], check: '1 A at 1 m from a wire makes 0.2 µT. Tiny!' }),
  },
  {
    id: 'pair', label: 'Two wires', title: 'Two wires side by side pull or push',
    choices: [{ key: 'c_dir', label: 'Currents run', options: [{ id: 'same', label: 'The same way' }, { id: 'opp', label: 'Opposite ways' }] }],
    fields: [box('F', 'Force F', ['N', 'mN', 'µN']), box('I1', 'First current I₁', I, { name: 'I_1' }), box('I2', 'Second current I₂', I, { name: 'I_2' }), box('d', 'Distance apart d', LEN), box('L', 'Length side by side L', LEN)],
    finds: ['F', 'd', 'I1'],
    consts: [CONST.mu],
    equations: ['F = μ_0*I_1*I_2*L/(2*pi*d)'],
    check: notZero(['F', 'The force'], ['I1', 'The current'], ['I2', 'The current'], ['d', 'The distance'], ['L', 'The length']),
    verdict: (_s, c) => (c.choice('c_dir') === 'opp' ? 'Opposite currents push apart.' : 'Currents going the same way pull together.'),
    assumptions: () => ['Long, straight wires, side by side. The backwards of charges: here, alike attract.'],
    teach: { F: { teach: 'One wire makes a field, and the other wire sits in it. So use $B = μ_0 I_1 / (2πd)$, then $F = B I_2 L$.', why: 'Put together: $F = μ_0 I_1 I_2 L / (2πd)$.' } },
    guide: () => ({ goal: 'Find the force between two wires.', idea: 'It’s two ideas in a row. Wire 1 makes a **field** where wire 2 is. Wire 2 then feels a **push** from that field.', plan: ['Field from wire 1 at distance d.', 'Force on wire 2: $F = B I L$.', 'Same way: pull. Opposite: push.'], watch: ['Both wires feel the same force, even with different currents.'], check: 'It’s usually tiny: 1 A each, 1 m apart, gives 0.2 µN per meter.' }),
  },
];

/** Into the page (×) or out of it (•), on a grid. */
const Into = ({ w = 300, h = 170, out }: { w?: number; h?: number; out?: boolean }) => (
  <g className="sci-into">
    {Array.from({ length: Math.floor(w / 34) * Math.floor(h / 34) }, (_, k) => {
      const c = Math.floor(w / 34);
      const [x, y] = [17 + (w - c * 34) / 2 + (k % c) * 34, 17 + (h - Math.floor(h / 34) * 34) / 2 + Math.floor(k / c) * 34];
      return out ? <circle key={k} cx={x} cy={y} r={1.8} /> : <path key={k} d={`M${x - 3},${y - 3} l6,6 m0,-6 l-6,6`} />;
    })}
  </g>
);
function Figure({ r }: { r: TopicOk }) {
  const s = r.si;
  const id = r.mode.id;
  if (id === 'circle') {
    if (!finite(s.r, s.T, s.v)) return null;
    const minus = r.inputs.c_what === 'electron';
    return (
      <PhysicsStage duration={s.T} loop label="The charge going around" replayKey={keyOf(r)}>
        {(t) => {
          const a = ((minus ? 1 : -1) * 2 * Math.PI * t) / s.T;
          const [x, y] = [150 + 58 * Math.cos(a), 88 + 58 * Math.sin(a)];
          const k = minus ? 1 : -1;
          return (
            <Scene label="A charge circling in a magnetic field that points into the page">
              <Into />
              <circle cx={150} cy={88} r={58} className="sci-line is-faint" />
              <path className="sci-line is-faint is-dash" d={`M150,88 L${x},${y}`} />
              <Arrow x1={x} y1={y} x2={x - k * Math.sin(a) * 40} y2={y + k * Math.cos(a) * 40} label="v" at={1} />
              <Arrow x1={x} y1={y} x2={x - Math.cos(a) * 36} y2={y - Math.sin(a) * 36} tone="green" label="F" at={0.9} />
              <Charge x={x} y={y} q={k * -1} r={9} />
              <T x={246} y={34}>{`r = ${eng(s.r, 'm')}`}</T>
            </Scene>
          );
        }}
      </PhysicsStage>
    );
  }
  if (id === 'force') {
    if (!finite(s.q, s.θ, s.v, s.B)) return null;
    // B points right; v leans up by θ. The push is straight out of (or into) the page.
    const a = s.θ;
    const intoPage = s.q * Math.sin(a) > 0;
    return (
      <Scene label="The charge's motion and the field, with the angle between them" h={150}>
        {[22, 46, 70, 94, 118].map((y) => <Arrow key={y} x1={20} y1={y} x2={284} y2={y} tone="ink" thin />)}
        <Arrow x1={130} y1={92} x2={130 + 78 * Math.cos(a)} y2={92 - 78 * Math.sin(a)} label="v" at={0.9} />
        {Math.abs(Math.sin(a)) > 1e-6 && <path className="sci-line" data-tone="accent" d={`M${130 + 26},92 A26,26 0 0 0 ${130 + 26 * Math.cos(a)},${92 - 26 * Math.sin(a)}`} />}
        <Charge x={130} y={92} q={s.q} />
        <T x={276} y={16}>B</T>
        <T x={150} y={142}>{Math.abs(Math.sin(a)) < 1e-9 ? 'no force' : `F goes ${intoPage ? 'into' : 'out of'} the page ${intoPage ? '⊗' : '⊙'}`}</T>
      </Scene>
    );
  }
  if (id === 'wire') {
    if (!finite(s.F, s.I, s.L)) return null;
    return (
      <Scene label="A wire in a field that points into the page, pushed sideways" h={140}>
        <Into h={102} />
        <rect x={20} y={80} width={260} height={8} rx={4} className="sci-body" />
        <Arrow x1={200} y1={84} x2={262} y2={84} label="I" />
        <Arrow x1={130} y1={78} x2={130} y2={24} tone="green" label={`F = ${eng(s.F, 'N')}`} />
        <path className="sci-line is-faint" d="M20,104 v8 M280,104 v8 M20,108 H280" />
        <T x={150} y={127}>{eng(s.L, 'm')}</T>
      </Scene>
    );
  }
  if (id === 'pair') {
    if (!finite(s.F, s.I_1, s.I_2, s.d)) return null;
    const opp = r.inputs.c_dir === 'opp';
    const k = opp ? -1 : 1;
    return (
      <Scene label={opp ? 'Two wires pushing apart' : 'Two wires pulling together'} h={160}>
        {[110, 190].map((x) => <rect key={x} x={x - 4} y={10} width={8} height={120} rx={4} className="sci-body" />)}
        <Arrow x1={110} y1={112} x2={110} y2={64} label="I₁" at={0.4} />
        <Arrow x1={190} y1={opp ? 30 : 112} x2={190} y2={opp ? 78 : 64} label="I₂" at={0.4} />
        <Arrow x1={110 + k * 6} y1={40} x2={110 + k * 36} y2={40} tone="green" label="F" />
        <Arrow x1={190 - k * 6} y1={40} x2={190 - k * 36} y2={40} tone="green" label="F" />
        <path className="sci-line is-faint" d="M110,138 v8 M190,138 v8 M110,142 H190" />
        <T x={200} y={147} anchor="start">{eng(s.d, 'm')}</T>
      </Scene>
    );
  }
  if (!finite(s.B, s.I)) return null;
  if (r.inputs.c_shape === 'solenoid')
    return (
      <Scene label="A coil with an even field inside" h={150}>
        {[60, 75, 90].map((y) => <Arrow key={y} x1={34} y1={y} x2={268} y2={y} tone="green" thin={y !== 75} />)}
        {Array.from({ length: 11 }, (_, k) => <path key={k} className="sci-line" data-tone="coral" d={`M${58 + k * 18},40 q14,35 0,70`} />)}
        <T x={150} y={136}>{`${eng(s.B, 'T')} inside`}</T>
        <T x={150} y={26} small>{`${Number(s.N.toPrecision(4))} turns`}</T>
      </Scene>
    );
  if (r.inputs.c_shape === 'loop')
    return (
      <Scene label="A flat loop with the field through its center" h={160}>
        <circle cx={150} cy={74} r={56} className="sci-line" data-tone="coral" />
        <Arrow x1={205} y1={82} x2={205} y2={64} tone="coral" label="I" />
        <g className="sci-into">{[[150, 74], [128, 60], [172, 60], [128, 90], [172, 90]].map(([x, y]) => <circle key={`${x},${y}`} cx={x} cy={y} r={2.4} />)}</g>
        <T x={150} y={150}>{`${eng(s.B, 'T')} at the center`}</T>
      </Scene>
    );
  return (
    <Scene label="A wire coming out of the page with circles of field round it">
      {[26, 46, 70].map((q, k) => <circle key={q} cx={130} cy={82} r={q} className="sci-line" data-tone="green" opacity={1 - k * 0.28} />)}
      {[26, 46, 70].map((q) => <Arrow key={q} x1={132} y1={82 - q} x2={125} y2={82 - q} tone="green" />)}
      <circle cx={130} cy={82} r={11} className="sci-body" />
      <circle cx={130} cy={82} r={3} className="sci-charge" />
      <path className="sci-line is-faint is-dash" d="M141,82 H176" />
      <T x={206} y={80} anchor="start">{eng(s.B, 'T')}</T>
      <T x={206} y={98} anchor="start" small>{`at ${eng(s.r, 'm')}`}</T>
    </Scene>
  );
}

const kit: TopicKit = {
  topic: { id: 'magnetism', title: 'Magnetism', khan: [khan('unit', 'Magnetic forces and fields', 'https://www.khanacademy.org/science/physics/magnetic-forces-and-magnetic-fields')], modes },
  examples: [
    { mode: 'force', find: 'F', qs: '2', v: '500', B: '0.4', th: '30' },
    { mode: 'force', find: 'B', F: '0.02', qs: '-5', v: '8000', th: '' },
    { mode: 'circle', find: 'r', v: '2000', vU: 'km/s', B: '0.5', c_what: 'proton' },
    { mode: 'circle', find: 'B', v: '3000', vU: 'km/s', r: '5', rU: 'cm', c_what: 'electron' },
    { mode: 'circle', find: 'v', r: '0.2', B: '0.8', m: '3.2e-26', q: '1.6e-19', c_what: 'other' },
    { mode: 'wire', find: 'F', B: '0.3', I: '5', L: '0.2' },
    { mode: 'wire', find: 'I', F: '0.6', B: '0.5', L: '40', LU: 'cm', th: '45' },
    { mode: 'field', find: 'Bm', I: '10', r: '5', rU: 'cm', c_shape: 'wire', BmU: 'µT' },
    { mode: 'field', find: 'Bm', I: '2', N: '500', Lc: '25', LcU: 'cm', c_shape: 'solenoid' },
    { mode: 'field', find: 'I', Bm: '0.5', N: '20', Rl: '10', RlU: 'cm', c_shape: 'loop' },
    { mode: 'pair', find: 'F', I1: '10', I2: '15', d: '2', dU: 'cm', L: '1', FU: 'mN', c_dir: 'same' },
  ],
  figure: (r) => <Figure r={r} />,
};
export default kit;
