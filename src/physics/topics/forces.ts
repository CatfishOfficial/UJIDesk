import { KHAN } from '../../data/khan';
import type { Ctx, TopicDef } from '../topic';
import { U, list } from './units';

/**
 * Forces: Newton's second law, friction, inclines, a pulley with two masses
 * (an Atwood machine) and the elevator scale. One friction coefficient μ
 * stands for both starting and sliding, as most high school problems do.
 */

const mass = (key = 'm', name = 'm', label = 'Mass m') => ({ key, name, label, units: list(U.mass) });
const mu = { key: 'mu', name: 'μ', label: 'Friction coefficient μ', units: list(U.none), blankMeans: '0', placeholder: '0 (no friction)' };

/** Does a push of F beat the most friction can give? */
const slides = (c: Ctx) => {
  const F = c.si('F');
  const m = c.si('m');
  const μ = c.si('mu') ?? 0;
  return F === null || m === null ? true : F > μ * m * Number(c.g);
};
const slidesDown = (c: Ctx) => {
  const θ = c.si('angle');
  const μ = c.si('mu') ?? 0;
  return θ === null ? true : Math.tan(θ) > μ + 1e-12;
};

export const FORCES: TopicDef = {
  id: 'forces',
  title: 'Forces',
  khan: (mode) => (mode === 'incline' || mode === 'friction' ? KHAN.inclines : KHAN.forces),
  modes: [
    {
      id: 'newton',
      label: 'F = ma',
      title: "Newton's second law: net force, mass and acceleration",
      fields: [
        { key: 'F', name: 'F', label: 'Net force F', units: list(U.force), signed: true },
        mass(),
        { key: 'a', name: 'a', label: 'Acceleration a', units: list(U.accel), signed: true },
      ],
      finds: ['a', 'F', 'm'],
      equations: ['F = m a'],
      check: (c) => (c.si('m') === 0 ? { error: 'The mass has to be more than 0.', field: 'm' } : null),
      assumptions: () => ['F is the net force: every force on it added up, with their directions.'],
      teach: {
        a: { teach: 'A net force makes a mass speed up, slow down or turn. The bigger the mass, the less it accelerates.', why: '$a = F / m$.' },
        F: { teach: 'The net force is what it takes to give this mass this acceleration.', why: '$F = m a$.' },
        m: { teach: 'Mass is how hard something is to accelerate.', why: '$m = F / a$.' },
      },
      guide: () => ({
        goal: 'Connect the net force, the mass and the acceleration.',
        idea: "**Newton's second law**: $F_{net} = m a$. A net force accelerates a mass; twice the force, twice the acceleration; twice the mass, half the acceleration.",
        plan: ['Add up the forces (with directions) to get the net force.', 'Use $F = m a$, rearranged for what you want.'],
        watch: ['Use the net force, not just one of the forces.', 'Mass in kg, force in newtons (1 N = 1 kg·m/s²).'],
        check: 'A bigger force on the same mass should give a bigger acceleration.',
      }),
    },
    {
      id: 'friction',
      label: 'Friction',
      title: 'A push on a box on a level floor, with friction',
      fields: [{ key: 'F', name: 'F', label: 'Push F', units: list(U.force) }, mass(), mu],
      usesG: true,
      equations: (c) => (slides(c) ? ['N = m g', 'f = μ N', 'F_net = F - f', 'a = F_net / m'] : ['N = m g', 'f_max = μ N']),
      want: (c) => (slides(c) ? ['a', 'f', 'N', 'F_net'] : ['f_max', 'N']),
      main: (c) => (slides(c) ? ['a'] : ['f_max']),
      out: { f: 'F', f_max: 'F', N: 'F', F_net: 'F' },
      labels: { N: 'Normal force N', f: 'Friction f', f_max: 'Most friction can give', F_net: 'Net force' },
      verdict: (_si, c) => (slides(c) ? null : 'The push is less than the most friction can give, so the box stays put: a = 0.'),
      check: (c) => (c.si('m') === 0 ? { error: 'The mass has to be more than 0.', field: 'm' } : null),
      assumptions: (c) => ['The floor is level, so the normal force equals the weight.', `One friction coefficient for starting and sliding. g = ${c.g} m/s².`],
      teach: {
        N: { teach: 'On a level floor, the floor pushes up exactly as hard as gravity pulls down.', why: '$N = m g$.' },
        f: { teach: 'Sliding friction is the friction coefficient times the normal force, against the motion.', why: '$f = μ N$.' },
        F_net: { teach: 'The push and friction point opposite ways, so they subtract.', why: '$F_{net} = F - f$.' },
        a: { teach: "Now Newton's second law.", why: '$a = F_{net} / m$.' },
      },
      guide: () => ({
        goal: 'Find how fast the box speeds up, once friction takes its share.',
        idea: 'Friction pushes back against sliding with $f = μ N$. Only what is left of the push, the **net force**, accelerates the box.',
        plan: ['Normal force: $N = m g$.', 'Friction: $f = μ N$.', 'Net force: push minus friction.', '$a = F_{net} / m$.'],
        watch: ['If the push is smaller than the most friction can give, nothing moves.'],
        check: 'With no friction ($μ = 0$) the answer should be just $F / m$.',
      }),
    },
    {
      id: 'incline',
      label: 'Incline',
      title: 'A block sliding down a ramp',
      fields: [mass(), { key: 'angle', name: 'θ', label: 'Ramp angle θ', units: list(U.angle) }, mu, { key: 'L', name: 'L', label: 'Ramp length L', units: list(U.length), optional: true, placeholder: 'optional' }],
      usesG: true,
      equations: (c) => [
        'F_par = m g sin(θ)',
        'N = m g cos(θ)',
        ...(slidesDown(c) ? ['f = μ N', 'a = (F_par - f) / m', ...(c.si('L') !== null ? ['t = sqrt(2 L / a)', 'v = a t'] : [])] : ['f_max = μ N']),
      ],
      want: (c) => (slidesDown(c) ? ['a', 'F_par', 'N', 'f', ...(c.si('L') !== null ? ['t', 'v'] : [])] : ['F_par', 'f_max', 'N']),
      main: (c) => (slidesDown(c) ? ['a'] : ['F_par']),
      out: { F_par: 'N', N: 'N', f: 'N', f_max: 'N', t: 's', v: 'm/s' },
      labels: { F_par: 'Gravity along the ramp', N: 'Normal force N', f: 'Friction f', f_max: 'Most friction can give', t: 'Time to the bottom', v: 'Speed at the bottom' },
      verdict: (_si, c) => (slidesDown(c) ? null : 'Friction can hold it: tan θ is no more than μ, so the block stays put.'),
      check: (c) => {
        const θ = c.si('angle');
        return θ !== null && (θ <= 0 || θ >= Math.PI / 2) ? { error: 'Give a ramp angle between 0° and 90°.', field: 'angle' } : null;
      },
      assumptions: (c) => [`The block starts from rest. One friction coefficient for starting and sliding. g = ${c.g} m/s².`],
      teach: {
        F_par: { teach: 'Tilt your axes with the ramp. The part of gravity along the ramp is $m g sin θ$.', why: 'Steeper ramp, bigger pull down it.' },
        N: { teach: 'The ramp pushes back on the part of gravity into it: $m g cos θ$.', why: 'Steeper ramp, less pressing into it.' },
        f: { teach: 'Friction is $μ N$, up the ramp.', why: '$f = μ N$.' },
        a: { teach: 'Net force along the ramp, divided by the mass.', why: '$a = (F_∥ - f) / m$.' },
      },
      guide: () => ({
        goal: 'Find how fast the block speeds up going down the ramp.',
        idea: 'Split gravity into two parts: **along the ramp** ($m g sin θ$), which pulls it down, and **into the ramp** ($m g cos θ$), which the normal force balances. Friction works against the slide.',
        plan: ['Along the ramp: $m g sin θ$.', 'Into the ramp: $N = m g cos θ$.', 'Friction: $f = μ N$.', '$a = (m g sin θ - f) / m$.'],
        watch: ['Sine goes with "along", cosine with "into": check with θ = 0 (flat: nothing pulls it along).', 'Calculator in degrees.'],
        check: 'With no friction, $a = g sin θ$, and the mass doesn’t matter.',
      }),
    },
    {
      id: 'atwood',
      label: 'Pulley',
      title: 'Two masses hanging over a pulley (an Atwood machine)',
      fields: [mass('m1', 'm_1', 'Left mass m₁'), mass('m2', 'm_2', 'Right mass m₂')],
      usesG: true,
      equations: ['a = (m_2 - m_1) g / (m_1 + m_2)', 'T = 2 m_1 m_2 g / (m_1 + m_2)'],
      want: ['a', 'T'],
      main: ['a', 'T'],
      out: { a: 'm/s^2', T: 'N' },
      labels: { a: 'Acceleration a', T: 'Rope tension T' },
      verdict: (si) => (Math.abs(si.a) < 1e-12 ? 'Balanced: neither side moves.' : si.a > 0 ? 'The right side goes down.' : 'The left side goes down (a is negative: the right side goes up).'),
      check: (c) => ((c.si('m1') ?? 1) + (c.si('m2') ?? 1) <= 0 ? { error: 'Give the two masses.', field: 'm1' } : null),
      assumptions: (c) => [`A light rope and a light pulley with no friction. g = ${c.g} m/s².`],
      teach: {
        a: { teach: 'The difference in weights drives both masses; together they are the mass being moved.', why: '$a = (m_2 - m_1) g / (m_1 + m_2)$.' },
        T: { teach: 'The rope pulls up on each mass. It is less than the heavy one’s weight and more than the light one’s.', why: '$T = 2 m_1 m_2 g / (m_1 + m_2)$.' },
      },
      guide: () => ({
        goal: 'Find how fast the masses accelerate, and how hard the rope pulls.',
        idea: 'Treat the two masses as one system: the **difference in their weights** pulls it, and the **total mass** resists.',
        plan: ['Driving force: $(m_2 - m_1) g$.', 'Mass moved: $m_1 + m_2$.', 'Divide for $a$.', 'Tension from either mass: $T = m_1 (g + a)$.'],
        watch: ['The rope’s tension is the same on both sides.'],
        check: 'Equal masses: $a = 0$ and the tension is just one weight.',
      }),
    },
    {
      id: 'elevator',
      label: 'Elevator',
      title: 'What a scale reads in an elevator that speeds up or slows down',
      fields: [mass(), { key: 'a', name: 'a', label: 'Acceleration a (up is +)', units: list(U.accel), signed: true }],
      usesG: true,
      equations: ['N = m (g + a)', 'm_app = N / g'],
      want: ['N', 'm_app'],
      main: ['N'],
      out: { N: 'N', m_app: 'kg' },
      labels: { N: 'Scale reading N', m_app: 'Feels like (mass)' },
      check: (c) => ((c.si('a') ?? 0) < -Number(c.g) ? { error: 'Faster than free fall downward: the person floats off the scale. Give a smaller downward acceleration.', field: 'a' } : null),
      verdict: (si) => (si.a > 1e-12 ? 'Speeding up going up (or slowing going down): you feel heavier.' : si.a < -1e-12 ? 'Speeding up going down (or slowing going up): you feel lighter.' : 'No acceleration: the scale reads your weight.'),
      assumptions: (c) => [`Up is positive. g = ${c.g} m/s².`],
      teach: {
        N: { teach: 'The scale pushes up with $N$; gravity pulls down with $m g$. Their difference accelerates you.', why: '$N - m g = m a$, so $N = m (g + a)$.' },
      },
      guide: () => ({
        goal: 'Find what the scale reads.',
        idea: 'A scale reads the **normal force**. To accelerate you upward it must push harder than your weight; downward, less.',
        plan: ['Forces: $N$ up, $m g$ down.', '$N - m g = m a$.', '$N = m (g + a)$.'],
        watch: ['Moving at a steady speed (up or down) is $a = 0$.'],
        check: 'At $a = 0$ the scale reads exactly $m g$.',
      }),
    },
  ],
};
