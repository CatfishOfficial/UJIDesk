import { KHAN } from '../../data/khan';
import type { TopicDef } from '../topic';
import { U, list } from './units';

/** Oscillations: a mass on a spring and a pendulum, bouncing back and forth in simple harmonic motion. */

export const OSCILLATIONS: TopicDef = {
  id: 'oscillations',
  title: 'Oscillations',
  khan: KHAN.oscillations,
  modes: [
    {
      id: 'spring',
      label: 'Spring',
      title: 'A mass bouncing on a spring',
      fields: [
        { key: 'T', name: 'T', label: 'Period T', units: list(U.time) },
        { key: 'm', name: 'm', label: 'Mass m', units: list(U.mass) },
        { key: 'k', name: 'k', label: 'Spring constant k', units: list(U.spring) },
        { key: 'A', name: 'A', label: 'Amplitude A', units: list(U.length), optional: true, placeholder: 'optional' },
      ],
      finds: ['T', 'm', 'k'],
      equations: (c) => [
        'T = 2 π sqrt(m / k)',
        'f = 1 / T',
        'ω = 2 π / T',
        ...(c.si('A') !== null ? ['v_max = A ω', 'a_max = A ω^2', 'E = 1/2 k A^2'] : []),
      ],
      want: (c) => ['f', 'ω', ...(c.si('A') !== null ? ['v_max', 'a_max', 'E'] : [])],
      out: { f: 'Hz', ω: 'rad/s', v_max: 'm/s', a_max: 'm/s^2', E: 'J' },
      labels: { f: 'Frequency f', ω: 'Angular frequency ω', v_max: 'Top speed (passing the middle)', a_max: 'Biggest acceleration (at the ends)', E: 'Total energy' },
      check: (c) => (c.find !== 'm' && c.si('m') === 0 ? { error: 'The mass must be more than 0.', field: 'm' } : null),
      assumptions: () => ['An ideal spring (it obeys F = −kx) with no friction. The period doesn’t depend on the amplitude.'],
      teach: {
        T: { teach: 'A heavier mass swings slower; a stiffer spring swings faster.', why: '$T = 2π √{m/k}$.' },
        v_max: { teach: 'It moves fastest passing through the middle, where the spring is relaxed.', why: '$v_{max} = A ω$.' },
        E: { teach: 'At the ends it stops for an instant: all the energy is in the stretched spring.', why: '$E = ½ k A^2$.' },
      },
      guide: () => ({
        goal: 'Find how fast the mass bounces.',
        idea: 'A mass on a spring moves in **simple harmonic motion**: the further it’s pulled, the harder the spring pulls back. Its period $T = 2π √{m/k}$ is the same however far you pull it.',
        plan: ['$T = 2π √{m/k}$.', 'Frequency $f = 1/T$ is bounces per second.', 'With the amplitude: top speed $A ω$ and energy $½ k A^2$.'],
        watch: ['Amplitude is from the middle to one end, not end to end.'],
        check: 'Four times the mass doubles the period.',
      }),
    },
    {
      id: 'pendulum',
      label: 'Pendulum',
      title: 'A simple pendulum’s swing',
      fields: [
        { key: 'T', name: 'T', label: 'Period T', units: list(U.time) },
        { key: 'L', name: 'L', label: 'Length L', units: list(U.length) },
      ],
      finds: ['T', 'L'],
      usesG: true,
      equations: ['T = 2 π sqrt(L / g)', 'f = 1 / T'],
      want: ['f'],
      out: { f: 'Hz' },
      labels: { f: 'Frequency f' },
      assumptions: (c) => ['Small swings (under about 15°), a light string, and all the mass in the bob.', `g = ${c.g} m/s².`],
      teach: { T: { teach: 'Only the length and gravity matter: not the mass, not (for small swings) how wide it swings.', why: '$T = 2π √{L/g}$.' } },
      guide: () => ({
        goal: 'Find the pendulum’s period or length.',
        idea: 'For small swings a pendulum is simple harmonic too, and its period depends only on its **length** and **gravity**: $T = 2π √{L/g}$.',
        plan: ['$T = 2π √{L/g}$, rearranged if you need L.', '$f = 1/T$.'],
        watch: ['The mass doesn’t appear. A heavier bob swings at the same rate.'],
        check: 'A 1 m pendulum on Earth takes about 2 s per swing.',
      }),
    },
  ],
};
