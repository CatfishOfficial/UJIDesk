import { KHAN } from '../../data/khan';
import type { TopicDef } from '../topic';
import { U, list } from './units';

/** Circular motion and gravity: centripetal force, banked curves, loops, Newton's gravity and orbits. */

const G = { name: 'G', value: '6.674e-11 N m^2/kg^2' };

export const CIRCULAR: TopicDef = {
  id: 'circular',
  title: 'Circular motion',
  khan: KHAN.circular,
  modes: [
    {
      id: 'centripetal',
      label: 'Centripetal',
      title: 'Moving in a circle at a steady speed',
      fields: [
        { key: 'F', name: 'F_c', label: 'Centripetal force F_c', units: list(U.force) },
        { key: 'm', name: 'm', label: 'Mass m', units: list(U.mass) },
        { key: 'v', name: 'v', label: 'Speed v', units: list(U.speed) },
        { key: 'r', name: 'r', label: 'Radius r', units: list(U.radius) },
      ],
      finds: ['F', 'v', 'r'],
      equations: ['F_c = m v^2 / r', 'a_c = v^2 / r', 'T = 2 π r / v'],
      want: ['a_c', 'T'],
      constraints: ['v >= 0'],
      out: { a_c: 'm/s^2', T: 's' },
      labels: { a_c: 'Centripetal acceleration', T: 'Time for one lap' },
      assumptions: () => ['A steady speed around a circle. The centripetal force is the net force toward the center (from a string, friction, gravity…).'],
      teach: {
        F_c: { teach: 'To keep turning, something must pull toward the center: $F_c = m v^2 / r$.', why: 'Faster or tighter turns need more force.' },
        a_c: { teach: 'The velocity keeps changing direction, so it accelerates toward the center.', why: '$a_c = v^2 / r$.' },
        T: { teach: 'One lap is the circumference: $2πr$.', why: '$T = 2 π r / v$.' },
      },
      guide: () => ({
        goal: 'Connect the force, speed and radius of a circular motion.',
        idea: 'Going around a circle at a steady speed is still **accelerating**, because the direction keeps changing. The acceleration points to the center: $a_c = v^2 / r$. Something has to supply the force $m v^2 / r$.',
        plan: ['$F_c = m v^2 / r$, rearranged for what you want.', 'One lap: $T = 2 π r / v$.'],
        watch: ['Centripetal force isn’t a new force: it’s whatever pulls toward the center.'],
        check: 'Twice the speed needs four times the force.',
      }),
    },
    {
      id: 'banked',
      label: 'Banked curve',
      title: 'The speed for a banked curve with no friction needed',
      fields: [
        { key: 'v', name: 'v', label: 'Speed v', units: list(U.speed) },
        { key: 'r', name: 'r', label: 'Radius r', units: list(U.radius) },
        { key: 'angle', name: 'θ', label: 'Bank angle θ', units: list(U.angle) },
      ],
      finds: ['v', 'angle', 'r'],
      usesG: true,
      equations: ['tan(θ) = v^2 / (r g)'],
      constraints: ['v >= 0'],
      assumptions: (c) => [`No friction needed: the tilted road's push supplies the turn. g = ${c.g} m/s².`],
      teach: { v: { teach: 'The normal force tilts with the road; its sideways part turns the car, its upward part holds the car up.', why: '$tan θ = v^2 / (r g)$.' } },
      guide: () => ({
        goal: 'Find the speed (or angle) where a banked curve needs no friction.',
        idea: 'On a tilted road the road’s push leans inward. Its **sideways part** provides the centripetal force, its **upward part** balances gravity. Dividing them: $tan θ = v^2 / (r g)$.',
        plan: ['Up: $N cos θ = m g$.', 'Inward: $N sin θ = m v^2 / r$.', 'Divide: $tan θ = v^2 / (r g)$.'],
        watch: ['Calculator in degrees.'],
        check: 'A steeper bank suits a faster speed.',
      }),
    },
    {
      id: 'loop',
      label: 'Loop',
      title: 'The slowest a cart can go over the top of a loop',
      fields: [{ key: 'r', name: 'r', label: 'Loop radius r', units: list(U.radius) }],
      usesG: true,
      equations: ['v_top = sqrt(g r)', 'h = 5/2 r', 'v_bot = sqrt(5 g r)'],
      want: ['v_top', 'h', 'v_bot'],
      main: ['v_top', 'h'],
      out: { v_top: 'm/s', h: 'r', v_bot: 'm/s' },
      labels: { v_top: 'Slowest speed at the top', h: 'Lowest start height (from rest)', v_bot: 'Speed needed at the bottom' },
      assumptions: (c) => [`No friction. At the slowest, gravity alone gives the turn at the top. g = ${c.g} m/s².`],
      teach: {
        v_top: { teach: 'At the slowest, the track stops pushing at the top: gravity alone gives the turn, $m g = m v^2 / r$.', why: '$v = √{g r}$.' },
        h: { teach: 'Energy from the start height must cover the climb to the top ($2r$) and still leave that speed.', why: '$m g h = m g (2r) + ½ m (g r)$, so $h = 2.5 r$.' },
      },
      guide: () => ({
        goal: 'Find how fast it must go over the top, and how high to start.',
        idea: 'At the top of a loop, gravity points to the center. Too slow and gravity pulls it off the track. The **slowest** speed is when gravity alone supplies the centripetal force.',
        plan: ['Top: $m g = m v^2 / r$, so $v = √{g r}$.', 'Energy: start height $h = 2.5 r$ from rest.'],
        check: 'The start height is always 2.5 times the radius, for any mass.',
      }),
    },
    {
      id: 'gravity',
      label: 'Gravity',
      title: "Newton's law of gravity between two masses",
      fields: [
        { key: 'F', name: 'F', label: 'Gravity force F', units: list(U.force) },
        { key: 'm1', name: 'm_1', label: 'Mass 1 m₁', units: list(U.bigMass) },
        { key: 'm2', name: 'm_2', label: 'Mass 2 m₂', units: list(U.bigMass) },
        { key: 'r', name: 'r', label: 'Distance between centers r', units: list(U.radius) },
      ],
      finds: ['F', 'r'],
      consts: [G],
      equations: ['F = G m_1 m_2 / r^2'],
      constraints: ['r >= 0'],
      assumptions: () => ['G = 6.674 × 10⁻¹¹ N·m²/kg². r is from center to center.'],
      teach: { F: { teach: 'Gravity grows with both masses and fades with the **square** of the distance.', why: '$F = G m_1 m_2 / r^2$.' } },
      guide: () => ({
        goal: 'Find the pull of gravity between two masses.',
        idea: 'Every mass pulls every other: $F = G m_1 m_2 / r^2$. Twice as far apart, a quarter of the pull.',
        plan: ['Distances from center to center, in meters.', '$F = G m_1 m_2 / r^2$.'],
        watch: ['For a planet, r is from its center: add the planet’s radius to a height above the surface.', 'Type big numbers like 5.97e24.'],
        check: 'Two people a meter apart pull with less than a millionth of a newton.',
      }),
    },
    {
      id: 'orbit',
      label: 'Orbit',
      title: 'A circular orbit: speed and period',
      fields: [
        { key: 'M', name: 'M', label: 'Mass of the planet or star M', units: list(U.bigMass), placeholder: '5.97e24 (Earth)' },
        { key: 'rOrbit', name: 'r', label: 'Orbit radius r (from the center)', units: ['km', 'm'], placeholder: '6771 (400 km up)' },
      ],
      consts: [G],
      equations: ['v = sqrt(G M / r)', 'T = 2 π r / v'],
      want: ['v', 'T'],
      main: ['v', 'T'],
      out: { v: 'km/s', T: 'h' },
      labels: { v: 'Orbital speed', T: 'Time for one orbit' },
      assumptions: () => ['A circular orbit, and the orbiting thing is much lighter than what it circles.'],
      teach: {
        v: { teach: 'Gravity is the centripetal force: $G M m / r^2 = m v^2 / r$. The orbiting mass cancels.', why: '$v = √{G M / r}$.' },
        T: { teach: 'One orbit is a circumference.', why: '$T = 2 π r / v$ (that’s Kepler’s third law: $T^2 ∝ r^3$).' },
      },
      guide: () => ({
        goal: 'Find how fast it orbits, and how long one orbit takes.',
        idea: 'In orbit, **gravity is the centripetal force**. Setting them equal gives the speed, $v = √{G M / r}$, the same for any satellite at that radius.',
        plan: ['$G M m / r^2 = m v^2 / r$.', '$v = √{G M / r}$.', '$T = 2 π r / v$.'],
        watch: ['r is from the planet’s center, not the height above the ground.'],
        check: 'Low Earth orbit is about 7.7 km/s and 90 minutes per lap.',
      }),
    },
  ],
};
