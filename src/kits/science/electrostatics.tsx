import { vector } from '../../links/sets';
import type { Ctx, PMode, TopicOk } from '../../physics/topic';
import { list, U } from '../../physics/topics/units';
import { khan, type TopicKit } from '../kit';
import { Arrow } from '../figures';
import { box, Charge, CONST, eng, finite, notZero, Scene, T } from './sci';

/** Charges at rest: the force between two, the field around one, and two pulling on the same point. */

const Q = list(U.charge);
const LEN = ['m', 'cm', 'mm'];
const FIELD = ['N/C', 'kV/m', 'V/m'];
const sizeOf = (c: Ctx, key: string, name: string) => (c.find === key ? name : `abs(${name})`);
const SIZES = 'Forces and fields here are sizes. Which way they point comes from the signs: alike repel, opposite attract.';

const modes: PMode[] = [
  {
    id: 'force', label: 'Force', title: 'Coulomb’s law: the push or pull between two charges',
    fields: [
      box('F', 'Force F', ['N', 'mN', 'µN']),
      box('q1', 'First charge q₁', Q, { name: 'q_1', signed: true }),
      box('q2', 'Second charge q₂', Q, { name: 'q_2', signed: true }),
      box('r', 'Distance apart r', LEN),
    ],
    finds: ['F', 'r', 'q1'],
    consts: [CONST.k],
    equations: (c) => [`F = k*${sizeOf(c, 'q1', 'q_1')}*abs(q_2)/r^2`],
    constraints: (c) => (c.find === 'r' ? ['r > 0'] : []),
    check: notZero(['r', 'The distance'], ['q1', 'The charge'], ['q2', 'The charge'], ['F', 'The force']),
    verdict: (s, c) => (c.find === 'q1' ? 'That’s the size of the charge. The force alone doesn’t say if it’s + or −.' : s.q_1 * s.q_2 < 0 ? 'Opposite signs: they pull together.' : 'Same signs: they push apart.'),
    assumptions: () => ['The charges are small next to the distance between them.', SIZES],
    teach: { F: { teach: '**Coulomb’s law**: multiply the two charges and k, then divide by the distance **squared**.', why: 'Use the sizes of the charges. The signs only tell you push or pull.' }, r: { teach: 'Swap F and r² in Coulomb’s law, then take the square root at the end.', why: '$r = √{k q_1 q_2 / F}$.' } },
    guide: () => ({ goal: 'Work out how hard two charges push or pull on each other.', idea: 'Coulomb’s law looks just like gravity: $F = k q_1 q_2 / r^2$. Twice as far is a **quarter** of the force. Both charges feel the same size of force, even when one is much bigger.', plan: ['Turn µC into C (× 10⁻⁶) and cm into m.', 'Multiply k by both charges.', 'Divide by the distance squared.', 'Use the signs for the direction.'], watch: ['Square the distance, not the whole thing.', 'Leave minus signs out of the formula.'], check: 'Two 1 µC charges 10 cm apart push with about 0.9 N. Compare yours to that.' }),
  },
  {
    id: 'field', label: 'Field', title: 'The electric field around one charge',
    fields: [
      box('E', 'Field strength E', FIELD),
      box('Q', 'Charge making it Q', Q, { signed: true }),
      box('r', 'Distance from it r', LEN),
      box('q', 'Charge put there q', Q, { signed: true, optional: true, placeholder: 'optional' }),
    ],
    finds: ['E', 'r', 'Q'],
    consts: [CONST.k],
    want: (c) => (c.si('q') !== null ? ['F'] : []),
    out: { F: 'N' }, labels: { F: 'Force on it F' },
    equations: (c) => [`E = k*${sizeOf(c, 'Q', 'Q')}/r^2`, ...(c.si('q') !== null ? ['F = abs(q)*E'] : [])],
    constraints: (c) => (c.find === 'r' ? ['r > 0'] : []),
    check: notZero(['r', 'The distance'], ['Q', 'The charge'], ['E', 'The field']),
    verdict: (s, c) => (c.find === 'Q' ? 'That’s the size of the charge. Field pointing away means +, pointing in means −.' : s.Q < 0 ? 'The field points in, toward the negative charge.' : 'The field points out, away from the positive charge.'),
    assumptions: () => ['The charge is a point, or a ball seen from outside.', SIZES],
    teach: { E: { teach: 'The field is the force each coulomb **would** feel there. It’s Coulomb’s law with one charge left out.', why: '$E = k Q / r^2$.' }, F: { teach: 'Put a charge in the field and it feels $F = qE$.', why: 'Field is force per coulomb, so times coulombs gives force.' } },
    guide: () => ({ goal: 'Work out how strong the field is at a spot.', idea: 'A charge changes the space around it. The **field** says what a coulomb would feel at each point, before you put anything there. It points the way a + charge would be pushed.', plan: ['Convert to C and m.', '$E = k Q / r^2$.', 'If a charge sits there: $F = qE$.'], watch: ['Use the charge that **makes** the field, not the one that feels it.', 'A negative charge is pushed against the field arrows.'], check: 'N/C and V/m are the same unit with two names.' }),
  },
  {
    id: 'two', label: 'Two charges', title: 'The total field from two charges on a line',
    fields: [
      box('q1', 'Left charge q₁', Q, { name: 'q_1', signed: true }),
      box('q2', 'Right charge q₂', Q, { name: 'q_2', signed: true }),
      box('d', 'Distance apart d', LEN),
      box('x', 'Point, from the left charge x', LEN, { signed: true }),
      box('q', 'Charge put there q', Q, { signed: true, optional: true, placeholder: 'optional' }),
    ],
    want: (c) => ['E_1', 'E_2', 'E', ...(c.si('q') !== null ? ['F'] : [])],
    main: (c) => (c.si('q') !== null ? ['F'] : ['E']),
    consts: [CONST.k],
    out: { E_1: 'N/C', E_2: 'N/C', E: 'N/C', F: 'N' },
    labels: { E_1: 'Field from the left one E₁', E_2: 'Field from the right one E₂', E: 'Total field E', F: 'Force on it F' },
    equations: (c) => ['E_1 = k*q_1*x/abs(x)^3', 'E_2 = k*q_2*(x - d)/abs(x - d)^3', 'E = E_1 + E_2', ...(c.si('q') !== null ? ['F = q*E'] : [])],
    check: (c) => notZero(['d', 'The distance'], ['q1', 'The charge'], ['q2', 'The charge'])(c) ?? (c.si('x') === 0 || Math.abs((c.si('x') ?? 0) - (c.si('d') ?? 1)) < 1e-12 ? { error: 'That point is right on top of a charge, where the field has no limit. Move it a little.', field: 'x' } : null),
    verdict: (s) => {
      const top = Math.max(Math.abs(s.E_1), Math.abs(s.E_2));
      const [a, b] = [Math.sqrt(Math.abs(s.q_1)), Math.sqrt(Math.abs(s.q_2))];
      const zero = s.q_1 * s.q_2 > 0 ? (s.d * a) / (a + b) : Math.abs(a - b) < 1e-9 * a ? null : (s.d * a) / (a - b);
      const spot = zero === null ? 'With equal and opposite charges, the field is never 0 on this line.' : `The field is 0 at x = ${eng(zero, 'm')}.`;
      return Math.abs(s.E) < 1e-9 * top ? 'They cancel exactly here.' : `It points ${s.E > 0 ? 'right' : 'left'}. ${spot}`;
    },
    assumptions: () => ['Right is positive: a minus sign means it points left.', 'The point is on the line through both charges. A negative x is to the left of both.'],
    teach: {
      E_1: { teach: 'Take one charge at a time. Its field has size $k q / x^2$, pointing away from + and toward −.', why: 'Pretend the other charge isn’t there.' },
      E_2: { teach: 'Same again for the right charge. The distance to it is $x - d$.', why: 'Check which way it points: away from +, toward −.' },
      E: { teach: 'Now add them, with their signs. Fields pointing opposite ways partly cancel.', why: 'This is called **superposition**: each charge acts as if it were alone.' },
      F: { teach: 'The force on a charge there is $F = qE$. A negative charge goes against the field.', why: 'Times the charge, sign and all.' },
    },
    guide: () => ({ goal: 'Find the total field (or force) at a point with two charges around.', idea: 'Charges don’t get in each other’s way. Work out each field **alone**, give it a direction, then add. That’s **superposition**.', plan: ['Field from the left charge: size, then direction.', 'Same for the right one.', 'Add, with right as positive.', 'Times q, if there’s a charge there.'], watch: ['Use each charge’s own distance to the point.', 'Between two + charges the fields fight. Between + and − they team up.'], check: 'Is the total pointing the way the closer or bigger charge wants?' }),
  },
  {
    id: 'uniform', label: 'In a field', title: 'A charge in an even field: force and acceleration',
    fields: [
      box('F', 'Force F', ['N', 'mN', 'µN']),
      box('q', 'Charge q', Q, { signed: true }),
      box('E', 'Field strength E', FIELD),
      box('m', 'Its mass m', ['g', 'mg', 'kg'], { optional: true, placeholder: 'optional' }),
    ],
    finds: ['F', 'E', 'q'],
    want: (c) => (c.si('m') !== null ? ['a'] : []),
    out: { a: 'm/s^2' }, labels: { a: 'Acceleration a' },
    equations: (c) => [c.find === 'F' ? 'F = abs(q)*E' : c.find === 'E' ? 'F = abs(q)*E' : 'F = q*E', ...(c.si('m') !== null ? ['a = F/m'] : [])],
    check: notZero(['q', 'The charge'], ['E', 'The field'], ['m', 'The mass']),
    verdict: (s, c) => (c.find === 'q' ? null : s.q < 0 ? 'It’s negative, so it’s pushed against the field.' : 'It’s positive, so it’s pushed along the field.'),
    assumptions: () => ['The field is the same everywhere, like between two flat plates.', 'Gravity is left out.'],
    guide: () => ({ goal: 'Find the push on a charge in a steady field.', idea: 'Field is force per coulomb: $F = qE$. From there it’s ordinary mechanics, with $F = ma$.', plan: ['Convert the charge to coulombs.', '$F = qE$.', 'Divide by the mass for the acceleration.'], watch: ['A negative charge goes the opposite way to the field.'], check: 'Turn it round: force ÷ charge should give the field back.' }),
  },
];

/** Field arrows on a grid, for charges in picture coordinates. */
function FieldMap({ at, w = 300, h = 170, step = 25 }: { at: { x: number; y: number; q: number }[]; w?: number; h?: number; step?: number }) {
  const out = [];
  for (let y = step / 2 + 3; y < h; y += step)
    for (let x = step / 2; x < w; x += step) {
      let [ex, ey] = [0, 0];
      for (const c of at) { const [dx, dy] = [x - c.x, y - c.y]; const r = Math.hypot(dx, dy); ex += (c.q * dx) / r ** 3; ey += (c.q * dy) / r ** 3; }
      const m = Math.hypot(ex, ey);
      if (m < 1e-12 || at.some((c) => Math.hypot(x - c.x, y - c.y) < 18)) continue;
      const [ux, uy] = [(ex / m) * 7, (ey / m) * 7];
      out.push(<Arrow key={`${x},${y}`} x1={x - ux} y1={y - uy} x2={x + ux} y2={y + uy} tone="ink" thin />);
    }
  return <g opacity={0.6}>{out}</g>;
}
function Figure({ r }: { r: TopicOk }) {
  const s = r.si;
  const id = r.mode.id;
  if (id === 'force') {
    if (!finite(s.q_1, s.q_2, s.r, s.F)) return null;
    const pull = s.q_1 * s.q_2 < 0;
    const [a, b] = [80, 220];
    return (
      <Scene label={pull ? 'Two opposite charges pulling together' : 'Two like charges pushing apart'} h={120}>
        {[[a, pull ? 1 : -1], [b, pull ? -1 : 1]].map(([x, d]) => <Arrow key={x} x1={x + d * 14} y1={52} x2={x + d * 54} y2={52} tone="green" label="F" />)}
        <Charge x={a} y={52} q={s.q_1} r={13} label={eng(s.q_1, 'C')} />
        <Charge x={b} y={52} q={s.q_2} r={13} label={eng(s.q_2, 'C')} />
        <path className="sci-line is-faint" d={`M${a},78 v10 M${b},78 v10 M${a},83 H${b}`} />
        <T x={150} y={102}>{eng(s.r, 'm')}</T>
      </Scene>
    );
  }
  if (id === 'field') {
    if (!finite(s.Q, s.E, s.r)) return null;
    const d = s.Q < 0 ? -1 : 1;
    return (
      <Scene label="The field around the charge">
        <FieldMap at={[{ x: 100, y: 88, q: s.Q }]} />
        <line className="sci-line is-faint is-dash" x1={113} y1={88} x2={200} y2={88} />
        <Arrow x1={200} y1={88} x2={200 + d * 45} y2={88} tone="green" />
        <circle cx={200} cy={88} r={4} className="sci-charge" />
        <Charge x={100} y={88} q={s.Q} r={13} label={eng(s.Q, 'C')} />
        <T x={200} y={112}>{`${eng(s.E, 'N/C')} at ${eng(s.r, 'm')}`}</T>
      </Scene>
    );
  }
  if (id === 'two') {
    if (!finite(s.q_1, s.q_2, s.d, s.x, s.E)) return null;
    const [lo, hi] = [Math.min(0, s.x), Math.max(s.d, s.x)];
    const X = (v: number) => 45 + ((v - lo) / (hi - lo)) * 210;
    const q = Math.max(Math.abs(s.q_1), Math.abs(s.q_2));
    const at = [{ x: X(0), y: 80, q: s.q_1 / q }, { x: X(s.d), y: 80, q: s.q_2 / q }];
    const dir = Math.sign(s.E);
    return (
      <Scene label="The field of both charges, and the total at the point">
        <FieldMap at={at} />
        {dir !== 0 && <Arrow x1={X(s.x)} y1={80} x2={X(s.x) + dir * 34} y2={80} tone="green" />}
        <circle cx={X(s.x)} cy={80} r={4.5} className="sci-charge" />
        <Charge x={at[0].x} y={80} q={s.q_1} label={eng(s.q_1, 'C')} />
        <Charge x={at[1].x} y={80} q={s.q_2} label={eng(s.q_2, 'C')} />
        <T x={X(s.x)} y={104}>{eng(Math.abs(s.E), 'N/C')}</T>
      </Scene>
    );
  }
  if (!finite(s.q, s.E, s.F)) return null;
  const d = s.q < 0 ? -1 : 1;
  return (
    <Scene label="A charge between two plates" h={140}>
      <rect className="sci-fill" data-tone="coral" x={30} y={14} width={9} height={112} rx={3} />
      <rect className="sci-fill" data-tone="accent" x={261} y={14} width={9} height={112} rx={3} />
      {[26, 48, 92, 114].map((y) => <Arrow key={y} x1={48} y1={y} x2={252} y2={y} tone="ink" thin />)}
      <Arrow x1={150 + d * 14} y1={70} x2={150 + d * 66} y2={70} tone="green" label="F" />
      <Charge x={150} y={70} q={s.q} r={13} />
      <T x={236} y={20} small>E</T>
    </Scene>
  );
}

const kit: TopicKit = {
  topic: { id: 'electrostatics', title: 'Electric charges', khan: [khan('unit', 'Electric charge, field, and potential', 'https://www.khanacademy.org/science/physics/electric-charge-electric-force-and-voltage')], modes },
  examples: [
    { mode: 'force', find: 'F', q1: '3', q2: '-5', r: '20', rU: 'cm' },
    { mode: 'force', find: 'r', F: '0.5', q1: '2', q2: '2' },
    { mode: 'field', find: 'E', Q: '4', r: '30', rU: 'cm' },
    { mode: 'field', find: 'E', Q: '-6', r: '0.5', q: '2', qU: 'nC' },
    { mode: 'two', q1: '4', q2: '4', d: '30', dU: 'cm', x: '10', xU: 'cm' },
    { mode: 'two', q1: '5', q2: '-3', d: '0.4', x: '0.6', q: '1' },
    { mode: 'uniform', find: 'F', q: '-2', E: '5000', m: '0.5' },
  ],
  figure: (r) => <Figure r={r} />,
  // Everything here is on one line: right is positive.
  things: ({ mode, si }) => (mode.id === 'two' ? [vector('E1', 'E₁', si.E_1, 0, 'N/C', true), vector('E2', 'E₂', si.E_2, 0, 'N/C', true), vector('E', 'Total field', si.E, 0, 'N/C')] : []),
};
export default kit;
