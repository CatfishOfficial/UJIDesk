import { KHAN } from '../../data/khan';
import type { Ctx, TopicDef } from '../topic';
import { U, list } from './units';

/** Rotation: torque, balancing a seesaw, moments of inertia, spinning with constant angular acceleration, and rolling. */

/** I = k·m·r² for each shape (r is the length for a rod). */
export const SHAPES = [
  { id: 'point', label: 'Point mass', k: '1', kn: 1 },
  { id: 'hoop', label: 'Hoop', k: '1', kn: 1 },
  { id: 'disk', label: 'Solid disk', k: '1/2', kn: 0.5 },
  { id: 'sphere', label: 'Solid ball', k: '2/5', kn: 0.4 },
  { id: 'shell', label: 'Hollow ball', k: '2/3', kn: 2 / 3 },
  { id: 'rodC', label: 'Rod, middle', k: '1/12', kn: 1 / 12 },
  { id: 'rodE', label: 'Rod, end', k: '1/3', kn: 1 / 3 },
] as const;
const ROLLERS = SHAPES.filter((s) => ['hoop', 'disk', 'sphere', 'shell'].includes(s.id));
export const shapeK = (id: string) => SHAPES.find((s) => s.id === id) ?? SHAPES[0];

/** The spinning equations: the constant-acceleration five, turned. Each leaves one out. */
const SPIN = [
  { text: 'ω = ω_0 + α t', skips: 'θ' },
  { text: 'θ = ω_0 t + 1/2 α t^2', skips: 'ω' },
  { text: 'ω^2 = ω_0^2 + 2 α θ', skips: 't' },
  { text: 'θ = 1/2 (ω_0 + ω) t', skips: 'α' },
];
const SPIN_FIELDS = [
  { key: 'w0', optional: true, name: 'ω_0', label: 'Starting spin ω₀', units: list(U.angVel), signed: true },
  { key: 'w', optional: true, name: 'ω', label: 'Final spin ω', units: list(U.angVel), signed: true },
  { key: 'alpha', optional: true, name: 'α', label: 'Angular acceleration α', units: list(U.angAcc), signed: true },
  { key: 't', optional: true, name: 't', label: 'Time t', units: list(U.time) },
  { key: 'turn', optional: true, name: 'θ', label: 'Angle turned θ', units: list(U.turn), signed: true },
];
const spinEquation = (c: Ctx) => {
  const want = SPIN_FIELDS.find((f) => f.key === c.find)!;
  const known = (n: string) => SPIN_FIELDS.some((f) => f.name === n && f.key !== c.find && c.si(f.key) !== null);
  return SPIN.find((e) => {
    const vars = ['ω_0', 'ω', 'α', 't', 'θ'].filter((v) => v !== e.skips);
    return vars.includes(want.name) && vars.every((v) => v === want.name || known(v));
  });
};

export const ROTATION: TopicDef = {
  id: 'rotation',
  title: 'Rotation',
  khan: KHAN.rotation,
  modes: [
    {
      id: 'torque',
      label: 'Torque',
      title: 'Torque: how hard a force twists',
      fields: [
        { key: 'tau', name: 'τ', label: 'Torque τ', units: list(U.torque) },
        { key: 'F', name: 'F', label: 'Force F', units: list(U.force) },
        { key: 'r', name: 'r', label: 'Distance from the pivot r', units: list(U.length) },
        { key: 'angle', name: 'θ', label: 'Angle between r and F θ', units: list(U.angle), blankMeans: '90', placeholder: '90 (straight across)' },
      ],
      finds: ['tau', 'F', 'r'],
      equations: ['τ = r F sin(θ)'],
      assumptions: () => ['θ is the angle between the lever arm and the force; a push straight across the arm is 90°.'],
      teach: { τ: { teach: 'Only the part of the force across the lever twists it: $F sin θ$, times the distance.', why: '$τ = r F sin θ$.' } },
      guide: () => ({
        goal: 'Find the torque (twist) from a force.',
        idea: '**Torque** is a force’s twisting power: $τ = r F sin θ$. A longer wrench or a push straight across it twists harder.',
        plan: ['Distance from the pivot to where the force acts.', 'Angle between the arm and the force.', '$τ = r F sin θ$.'],
        watch: ['A push along the arm (θ = 0) doesn’t twist at all.'],
        check: 'Double the distance, double the torque.',
      }),
    },
    {
      id: 'seesaw',
      label: 'Seesaw',
      title: 'Balance a seesaw: m₁d₁ = m₂d₂',
      fields: [
        { key: 'm1', name: 'm_1', label: 'Left mass m₁', units: list(U.mass) },
        { key: 'd1', name: 'd_1', label: 'Left distance d₁', units: list(U.length) },
        { key: 'm2', name: 'm_2', label: 'Right mass m₂', units: list(U.mass) },
        { key: 'd2', name: 'd_2', label: 'Right distance d₂', units: list(U.length) },
      ],
      finds: ['d2', 'm2', 'd1', 'm1'],
      equations: ['m_1 d_1 = m_2 d_2'],
      assumptions: () => ['Distances from the pivot. The board’s own weight is balanced on the pivot.'],
      teach: { d_2: { teach: 'Balanced means the twists match: each side’s weight times its distance.', why: '$m_1 g d_1 = m_2 g d_2$, and g cancels.' } },
      guide: () => ({
        goal: 'Find what balances the seesaw.',
        idea: 'A seesaw balances when the **torques** on each side are equal: weight × distance. A light child far out can balance a heavy one close in.',
        plan: ['Left torque: $m_1 g d_1$.', 'Right torque: $m_2 g d_2$.', 'Set equal and solve.'],
        check: 'The heavier side should be closer to the pivot.',
      }),
    },
    {
      id: 'inertia',
      label: 'Inertia',
      title: 'Moment of inertia for common shapes',
      fields: [
        { key: 'm', name: 'm', label: 'Mass m', units: list(U.mass) },
        { key: 'r', name: 'r', label: 'Radius r (length for a rod)', units: list(U.radius) },
      ],
      choices: [{ key: 'shape', label: 'Shape', options: SHAPES.map((s) => ({ id: s.id, label: s.label })) }],
      equations: (c) => [`I = ${shapeK(c.choice('shape')).k} m r^2`],
      want: ['I'],
      out: { I: 'kg m^2' },
      labels: { I: 'Moment of inertia I' },
      assumptions: (c) => [`${shapeK(c.choice('shape')).label}, spinning about ${c.choice('shape') === 'rodE' ? 'one end' : 'its centre'}.`],
      guide: () => ({
        goal: 'Find how hard the shape is to spin.',
        idea: 'The **moment of inertia** is rotation’s version of mass. Mass far from the axis counts more: a hoop is harder to spin than a disk of the same mass.',
        plan: ['Pick the shape’s formula: $I = k m r^2$.', 'Put in the mass and radius.'],
        check: 'A hoop ($k = 1$) beats a disk ($k = ½$) beats a ball ($k = ⅖$).',
      }),
    },
    {
      id: 'spin',
      label: 'Spinning',
      title: 'Spinning with a steady angular acceleration',
      fields: SPIN_FIELDS,
      finds: ['w', 'w0', 'alpha', 't', 'turn'],
      equations: (c) => {
        const e = spinEquation(c);
        return e ? [e.text] : [SPIN[0].text];
      },
      check: (c) => {
        const known = SPIN_FIELDS.filter((f) => f.key !== c.find && c.si(f.key) !== null).length;
        if (known < 3) return { error: 'Give any three of the other four.', field: SPIN_FIELDS.find((f) => f.key !== c.find && c.si(f.key) === null)?.key };
        return spinEquation(c) ? null : { error: 'Those three don’t pin it down. Try a different set.' };
      },
      constraints: (c) => (spinEquation(c)?.text.includes('t') ? ['t >= 0'] : []),
      assumptions: () => ['The angular acceleration stays the same. These are the constant-acceleration equations, with ω for v, α for a and θ for d.'],
      guide: () => ({
        goal: 'Find the unknown spin quantity.',
        idea: 'Spinning with a steady angular acceleration works exactly like straight-line motion: swap $v → ω$, $a → α$, $d → θ$.',
        plan: ['List what you know.', 'Pick the equation that leaves out what you don’t need.', 'Solve.'],
        watch: ['rpm to rad/s: multiply by 2π/60. UJI converts for you.'],
        check: 'Put the answer into a different equation and see that it agrees.',
      }),
    },
    {
      id: 'rolling',
      label: 'Rolling',
      title: 'How fast a ball, disk or hoop rolls down a ramp',
      fields: [{ key: 'h', name: 'h', label: 'Height dropped h', units: list(U.length) }],
      choices: [{ key: 'shape', label: 'Shape', options: [...ROLLERS.map((s) => ({ id: s.id, label: s.label })), { id: 'slide', label: 'Sliding block' }] }],
      usesG: true,
      equations: (c) => [`v = sqrt(2 g h / (1 + ${c.choice('shape') === 'slide' ? '0' : shapeK(c.choice('shape')).k}))`],
      want: ['v'],
      out: { v: 'm/s' },
      labels: { v: 'Speed at the bottom' },
      assumptions: (c) => [c.choice('shape') === 'slide' ? 'A block sliding without friction: no energy goes into spinning.' : 'Rolling without slipping, starting from rest; no energy lost.', `g = ${c.g} m/s².`],
      teach: { v: { teach: 'The drop’s energy splits between moving and spinning: $m g h = ½ m v^2 + ½ I ω^2$, with $I = k m r^2$ and $ω = v / r$.', why: '$v = √{2 g h / (1 + k)}$.' } },
      guide: () => ({
        goal: 'Find the speed at the bottom.',
        idea: 'A rolling object spends some of its energy **spinning**, so it reaches the bottom slower than something sliding without friction. Shapes with more mass at the rim spin up more and roll slower.',
        plan: ['Energy: $m g h = ½ m v^2 (1 + k)$.', '$v = √{2 g h / (1 + k)}$.'],
        check: 'A ball beats a disk beats a hoop down the same ramp, whatever their masses.',
      }),
    },
  ],
};
