import { KHAN } from '../../data/khan';
import type { TopicDef } from '../topic';
import { U, list } from './units';

/** Momentum: p = mv, impulse, collisions in a line (sticky or bouncy), explosions and the centre of mass. */

const mass = (key: string, name: string, label: string) => ({ key, name, label, units: list(U.mass) });
const vel = (key: string, name: string, label: string, extra = {}) => ({ key, name, label, units: list(U.speed), signed: true, ...extra });

export const MOMENTUM: TopicDef = {
  id: 'momentum',
  title: 'Momentum',
  khan: KHAN.momentum,
  modes: [
    {
      id: 'p',
      label: 'p = mv',
      title: 'Momentum: mass times velocity',
      fields: [{ key: 'p', name: 'p', label: 'Momentum p', units: list(U.momentum), signed: true }, mass('m', 'm', 'Mass m'), vel('v', 'v', 'Velocity v')],
      finds: ['p', 'v', 'm'],
      equations: ['p = m v'],
      assumptions: () => ['Momentum has a direction: a velocity to the left (negative) gives negative momentum.'],
      guide: () => ({
        goal: 'Connect momentum, mass and velocity.',
        idea: '**Momentum** is how hard something is to stop: $p = m v$, in kg·m/s. It points the way it moves.',
        plan: ['$p = m v$, rearranged for what you want.'],
        check: 'A heavier or faster object has more momentum.',
      }),
    },
    {
      id: 'impulse',
      label: 'Impulse',
      title: 'A force for a time changes momentum',
      fields: [
        { key: 'F', name: 'F', label: 'Average force F', units: list(U.force), signed: true },
        { key: 't', name: 't', label: 'Time of contact t', units: list(U.time) },
        mass('m', 'm', 'Mass m'),
        vel('v0', 'v_0', 'Velocity before v₀'),
        vel('v', 'v', 'Velocity after v'),
      ],
      finds: ['F', 'v', 't'],
      equations: ['F t = m (v - v_0)', 'J = m (v - v_0)'],
      want: ['J'],
      out: { J: 'N s' },
      labels: { J: 'Impulse J' },
      assumptions: () => ['Choose one direction as positive; a bounce back is a negative velocity.'],
      teach: { J: { teach: 'Impulse is the change in momentum.', why: '$J = m (v - v_0)$.' } },
      guide: () => ({
        goal: 'Connect a push, how long it lasts, and the change in momentum.',
        idea: 'An **impulse** $F t$ changes momentum by the same amount: $F t = m (v - v_0)$. A longer contact time means a smaller force for the same change (that’s why airbags work).',
        plan: ['Change in momentum: $m (v - v_0)$.', 'Set it equal to $F t$ and solve.'],
        watch: ['A ball that bounces back changes velocity by more than its speed: from +10 to −8 is a change of −18.'],
        check: 'The force points the same way as the change in velocity.',
      }),
    },
    {
      id: 'collision',
      label: 'Collision',
      title: 'Two carts collide in a line',
      fields: [mass('m1', 'm_1', 'Cart 1 mass m₁'), vel('v1', 'v_1', 'Cart 1 velocity v₁'), mass('m2', 'm_2', 'Cart 2 mass m₂'), vel('v2', 'v_2', 'Cart 2 velocity v₂', { blankMeans: '0', placeholder: '0 (at rest)' })],
      choices: [{ key: 'kind', label: 'Kind of collision', options: [{ id: 'sticky', label: 'They stick', title: 'Perfectly inelastic: they move off together' }, { id: 'elastic', label: 'They bounce', title: 'Elastic: no kinetic energy is lost' }] }],
      equations: (c) => [
        ...(c.choice('kind') === 'elastic' ? ['v_1f = ((m_1 - m_2) v_1 + 2 m_2 v_2) / (m_1 + m_2)', 'v_2f = ((m_2 - m_1) v_2 + 2 m_1 v_1) / (m_1 + m_2)'] : ['v_f = (m_1 v_1 + m_2 v_2) / (m_1 + m_2)']),
        'KE_i = 1/2 m_1 v_1^2 + 1/2 m_2 v_2^2',
        c.choice('kind') === 'elastic' ? 'KE_f = 1/2 m_1 v_1f^2 + 1/2 m_2 v_2f^2' : 'KE_f = 1/2 (m_1 + m_2) v_f^2',
      ],
      want: (c) => [...(c.choice('kind') === 'elastic' ? ['v_1f', 'v_2f'] : ['v_f']), 'KE_i', 'KE_f'],
      main: (c) => (c.choice('kind') === 'elastic' ? ['v_1f', 'v_2f'] : ['v_f']),
      out: { v_f: 'v1', v_1f: 'v1', v_2f: 'v1', KE_i: 'J', KE_f: 'J' },
      labels: { v_f: 'Velocity together', v_1f: 'Cart 1 after', v_2f: 'Cart 2 after', KE_i: 'Kinetic energy before', KE_f: 'Kinetic energy after' },
      check: (c) => {
        const v1 = c.si('v1');
        const v2 = c.si('v2') ?? 0;
        return v1 !== null && v1 <= v2 ? { error: 'Cart 1 starts on the left, so it has to be catching up: give v₁ bigger than v₂ (right is positive).', field: 'v1' } : null;
      },
      verdict: (si, c) => (c.choice('kind') === 'elastic' ? 'Bouncy: momentum and kinetic energy are both kept.' : !(si.KE_i > 0) ? 'Sticky: they move off together.' : `Sticky: momentum is kept, but ${Math.round((1 - si.KE_f / si.KE_i) * 100)}% of the kinetic energy turns into heat, sound and dents.`),
      assumptions: () => ['Cart 1 starts on the left; right is positive. No friction from the track.'],
      teach: {
        v_f: { teach: 'Momentum before = momentum after, and afterwards they share one velocity.', why: '$m_1 v_1 + m_2 v_2 = (m_1 + m_2) v_f$.' },
        v_1f: { teach: 'In a bouncy collision both momentum and kinetic energy are kept; solving the two together gives this formula.', why: 'Momentum and energy both balance.' },
        v_2f: { teach: 'Same idea for the second cart.', why: 'Check: the momentum before and after should match.' },
      },
      guide: (r) => ({
        goal: 'Find the velocities after the collision.',
        idea: 'In any collision, **momentum is conserved**: the total before equals the total after. A bouncy (elastic) collision also keeps kinetic energy; a sticky one loses some.',
        plan: r.mode.id === 'collision' && r.inputs.kind === 'elastic' ? ['Momentum before = after.', 'Kinetic energy before = after.', 'Solve the pair (the formulas do it).'] : ['Total momentum before: $m_1 v_1 + m_2 v_2$.', 'After, they move together: $(m_1 + m_2) v_f$.', 'Set equal and solve.'],
        watch: ['Signs: a cart moving left has a negative velocity.'],
        check: 'Add up $m v$ before and after: they should match.',
      }),
    },
    {
      id: 'explosion',
      label: 'Explosion',
      title: 'Something at rest splits in two and flies apart',
      fields: [mass('m1', 'm_1', 'Piece 1 mass m₁'), vel('v1', 'v_1', 'Piece 1 velocity v₁'), mass('m2', 'm_2', 'Piece 2 mass m₂')],
      equations: ['v_2 = -m_1 v_1 / m_2'],
      want: ['v_2'],
      out: { v_2: 'v1' },
      labels: { v_2: 'Piece 2 velocity v₂' },
      assumptions: () => ['It starts at rest, so the total momentum is 0 before and after.'],
      teach: { v_2: { teach: 'Total momentum stays 0: the pieces’ momenta are equal and opposite.', why: '$m_1 v_1 + m_2 v_2 = 0$.' } },
      guide: () => ({
        goal: 'Find how fast the second piece flies off.',
        idea: 'At rest the total momentum is **0**, so after the split the two pieces’ momenta cancel: the lighter piece goes faster, the other way.',
        plan: ['$m_1 v_1 + m_2 v_2 = 0$.', '$v_2 = -m_1 v_1 / m_2$.'],
        check: 'The answer should point the opposite way to $v_1$.',
      }),
    },
    {
      id: 'com',
      label: 'Center of mass',
      title: 'The balance point of two masses on a line',
      fields: [mass('m1', 'm_1', 'Mass 1 m₁'), { key: 'x1', name: 'x_1', label: 'Mass 1 position x₁', units: list(U.length), signed: true }, mass('m2', 'm_2', 'Mass 2 m₂'), { key: 'x2', name: 'x_2', label: 'Mass 2 position x₂', units: list(U.length), signed: true }],
      equations: ['x_cm = (m_1 x_1 + m_2 x_2) / (m_1 + m_2)'],
      want: ['x_cm'],
      out: { x_cm: 'x1' },
      labels: { x_cm: 'Center of mass' },
      assumptions: () => ['Both masses are small enough to treat as points.'],
      guide: () => ({
        goal: 'Find the balance point.',
        idea: 'The **center of mass** is the average position, weighted by mass: it sits closer to the heavier one.',
        plan: ['$x_{cm} = (m_1 x_1 + m_2 x_2) / (m_1 + m_2)$.'],
        check: 'Equal masses: exactly halfway.',
      }),
    },
  ],
};
