import { KHAN } from '../../data/khan';
import type { TopicDef } from '../topic';
import { U, list } from './units';

/** Fluids: density, pressure under water, buoyancy, and fluid flowing through pipes. */

const ATM = { name: 'P_atm', value: '101325 Pa' };

export const FLUIDS: TopicDef = {
  id: 'fluids',
  title: 'Fluids',
  khan: KHAN.fluids,
  modes: [
    {
      id: 'density',
      label: 'Density',
      title: 'Density: mass per volume',
      fields: [
        { key: 'rho', name: 'ρ', label: 'Density ρ', units: list(U.density) },
        { key: 'm', name: 'm', label: 'Mass m', units: list(U.mass) },
        { key: 'V', name: 'V', label: 'Volume V', units: list(U.volume) },
      ],
      finds: ['rho', 'm', 'V'],
      equations: ['ρ = m / V'],
      verdict: (si) => (si.ρ ? (si.ρ < 1000 ? 'Less dense than water: it floats.' : si.ρ > 1000 ? 'Denser than water: it sinks.' : 'Exactly as dense as water.') : null),
      assumptions: () => ['The object is the same all the way through (or this is its average density).'],
      guide: () => ({
        goal: 'Connect mass, volume and density.',
        idea: '**Density** is how much mass is packed into each bit of space: $ρ = m / V$. Water is 1000 kg/m³ (1 g/cm³).',
        plan: ['$ρ = m / V$, rearranged for what you want.'],
        watch: ['1 L = 1000 cm³ = 0.001 m³. UJI converts for you.'],
        check: 'Denser than 1 g/cm³ sinks in water; less floats.',
      }),
    },
    {
      id: 'pressure',
      label: 'Pressure',
      title: 'Pressure at a depth under a liquid',
      fields: [
        { key: 'P', name: 'P', label: 'Pressure P', units: list(U.pressure) },
        { key: 'rho', name: 'ρ', label: 'Liquid density ρ', units: list(U.density), blankMeans: '1000', placeholder: '1000 (water)' },
        { key: 'h', name: 'h', label: 'Depth h', units: list(U.length) },
      ],
      finds: ['P', 'h'],
      choices: [{ key: 'kind', label: 'Pressure', options: [{ id: 'gauge', label: 'Gauge', title: 'Just the liquid’s part' }, { id: 'abs', label: 'Absolute', title: 'The liquid plus the air above it' }] }],
      usesG: true,
      consts: [ATM],
      equations: (c) => [c.choice('kind') === 'abs' ? 'P = P_atm + ρ g h' : 'P = ρ g h'],
      assumptions: (c) => [
        c.choice('kind') === 'abs' ? 'Absolute pressure: the liquid’s weight plus 1 atm of air pressing on the surface.' : 'Gauge pressure: just the liquid’s part, as a tire gauge reads it.',
        `g = ${c.g} m/s².`,
      ],
      teach: { P: { teach: 'Every meter down, there’s more liquid stacked above you pressing down.', why: '$P = ρ g h$.' } },
      guide: () => ({
        goal: 'Find the pressure at a depth (or the depth for a pressure).',
        idea: 'Pressure under a liquid comes from the **weight of the liquid above**: $P = ρ g h$. Only the depth matters, not the shape of the container.',
        plan: ['Gauge: $P = ρ g h$.', 'Absolute: add the air on top, $P_{atm} = 101325$ Pa.'],
        watch: ['h is measured down from the surface.'],
        check: 'About 10 m of water adds 1 atm.',
      }),
    },
    {
      id: 'buoyancy',
      label: 'Buoyancy',
      title: 'Buoyancy: does it float, and how much is under?',
      fields: [
        { key: 'V', name: 'V', label: 'Object’s volume V', units: list(U.volume) },
        { key: 'm', name: 'm', label: 'Object’s mass m', units: list(U.mass) },
        { key: 'rhoF', name: 'ρ_f', label: 'Liquid density ρ_f', units: list(U.density), blankMeans: '1000', placeholder: '1000 (water)' },
      ],
      usesG: true,
      equations: ['ρ = m / V', 'W = m g', 'F_b = ρ_f V g'],
      want: ['F_b', 'W', 'ρ'],
      main: ['F_b', 'W'],
      out: { F_b: 'N', W: 'N', ρ: 'kg/m^3' },
      labels: { F_b: 'Buoyant force when fully under', W: 'Weight', ρ: 'Object’s density' },
      verdict: (si) => {
        const { ρ, ρ_f, F_b, W } = si;
        if (!ρ || !ρ_f) return null;
        if (ρ < ρ_f) return `It floats, with ${Math.round((100 * ρ) / ρ_f)}% of it under the surface.`;
        if (ρ > ρ_f) return `It sinks. Under the liquid it seems to weigh ${+(W - F_b).toPrecision(3)} N, ${+F_b.toPrecision(3)} N less than in air.`;
        return 'It hovers: just as dense as the liquid.';
      },
      assumptions: (c) => ['Archimedes: the push up equals the weight of the liquid pushed aside.', `g = ${c.g} m/s².`],
      teach: { F_b: { teach: 'The liquid pushes up with the weight of the liquid the object pushes aside.', why: '$F_b = ρ_f V g$.' } },
      guide: () => ({
        goal: 'Decide whether it floats, and find the forces.',
        idea: '**Archimedes’ principle:** a liquid pushes up with a force equal to the weight of the liquid pushed aside, $F_b = ρ_f V g$. If that beats the object’s weight, it floats. That happens exactly when the object is less dense than the liquid.',
        plan: ['Weight: $W = m g$.', 'Buoyant force fully under: $F_b = ρ_f V g$.', 'Compare densities: a floater sits with $ρ / ρ_f$ of itself under.'],
        check: 'Ice (920 kg/m³) floats with about 92% under water.',
      }),
    },
    {
      id: 'continuity',
      label: 'Flow',
      title: 'Flow through a pipe that narrows',
      fields: [
        { key: 'v1', name: 'v_1', label: 'Speed in the wide part v₁', units: list(U.speed) },
        { key: 'd1', name: 'd_1', label: 'Wide diameter d₁', units: list(U.radius) },
        { key: 'v2', name: 'v_2', label: 'Speed in the narrow part v₂', units: list(U.speed) },
        { key: 'd2', name: 'd_2', label: 'Narrow diameter d₂', units: list(U.radius) },
      ],
      finds: ['v2', 'v1', 'd2', 'd1'],
      equations: ['v_1 d_1^2 = v_2 d_2^2', 'Q = π / 4 d_1^2 v_1'],
      want: ['Q'],
      out: { Q: 'L/s' },
      labels: { Q: 'Flow rate' },
      assumptions: () => ['A liquid that can’t be squeezed, filling the pipe. The same volume passes every point each second.'],
      teach: { v_2: { teach: 'The same volume must squeeze through the narrow part each second, so it speeds up.', why: '$A_1 v_1 = A_2 v_2$, and the area goes as the diameter squared.' } },
      guide: () => ({
        goal: 'Find the speed or size in a narrowing pipe.',
        idea: 'Liquid can’t pile up, so the flow rate $Q = A v$ is the same everywhere: $A_1 v_1 = A_2 v_2$. Half the diameter is a quarter of the area, so four times the speed.',
        plan: ['$A = π d^2 / 4$.', '$v_1 d_1^2 = v_2 d_2^2$.'],
        watch: ['Diameter, not radius. Either works as long as both are the same kind.'],
        check: 'The narrow part is always faster.',
      }),
    },
    {
      id: 'bernoulli',
      label: 'Bernoulli',
      title: 'Bernoulli: pressure, speed and height along a pipe',
      fields: [
        { key: 'P1', name: 'P_1', label: 'Pressure at 1 P₁', units: list(U.pressure) },
        { key: 'v1', name: 'v_1', label: 'Speed at 1 v₁', units: list(U.speed) },
        { key: 'h1', name: 'h_1', label: 'Height at 1 h₁', units: list(U.length), blankMeans: '0', placeholder: '0' },
        { key: 'P2', name: 'P_2', label: 'Pressure at 2 P₂', units: list(U.pressure) },
        { key: 'v2', name: 'v_2', label: 'Speed at 2 v₂', units: list(U.speed) },
        { key: 'h2', name: 'h_2', label: 'Height at 2 h₂', units: list(U.length), blankMeans: '0', placeholder: '0' },
        { key: 'rho', name: 'ρ', label: 'Density ρ', units: list(U.density), blankMeans: '1000', placeholder: '1000 (water)' },
      ],
      finds: ['P2', 'v2', 'P1', 'v1'],
      usesG: true,
      equations: ['P_1 + 1/2 ρ v_1^2 + ρ g h_1 = P_2 + 1/2 ρ v_2^2 + ρ g h_2'],
      constraints: (c) => (c.find === 'v1' || c.find === 'v2' ? [`${c.find === 'v1' ? 'v_1' : 'v_2'} >= 0`] : []),
      assumptions: (c) => ['A smooth, steady flow of a liquid that can’t be squeezed, with no friction.', `g = ${c.g} m/s².`],
      teach: { P_2: { teach: 'Energy per volume is shared between pressure, motion and height. Faster or higher means lower pressure.', why: '$P + ½ρv^2 + ρgh$ stays the same.' } },
      guide: () => ({
        goal: 'Find the pressure or speed at the second point.',
        idea: '**Bernoulli’s equation** is energy conservation for a flowing liquid: $P + ½ρv^2 + ρgh$ is the same all along the pipe. Where it flows faster, the pressure drops.',
        plan: ['Write $P + ½ρv^2 + ρgh$ at both points.', 'Set them equal and solve.'],
        watch: ['Use the same kind of pressure (gauge or absolute) at both points.'],
        check: 'Faster flow at the same height should have lower pressure.',
      }),
    },
  ],
};
