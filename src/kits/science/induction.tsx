import type { Ctx, PMode, TopicOk } from '../../physics/topic';
import { list, U } from '../../physics/topics/units';
import { PhysicsStage } from '../../components/tools/physics/PhysicsStage';
import { khan, type TopicKit } from '../kit';
import { Arrow } from '../figures';
import { box, eng, finite, keyOf, notZero, Scene, T } from './sci';

/** Changing magnetism makes voltage: flux, Faraday's law, a sliding bar, transformers. */

const B = list(U.tesla);
const AREA = ['cm^2', 'm^2'];
const LEN = ['m', 'cm', 'mm'];
const V = list(U.volts);
const R = box('R', 'Resistance R', list(U.ohms), { optional: true, placeholder: 'optional' });
const hasR = (c: Ctx) => c.si('R') !== null;

const modes: PMode[] = [
  {
    id: 'faraday', label: 'Changing field', title: 'Faraday’s law: a coil in a changing field',
    fields: [box('E', 'Voltage made ε', V, { name: 'ε' }), box('N', 'Turns N', '', { blankMeans: '1', placeholder: '1' }), box('Ar', 'Area of the coil A', AREA, { name: 'A' }), box('B1', 'Field at first B₁', B, { name: 'B_1', signed: true }), box('B2', 'Field after B₂', B, { name: 'B_2', signed: true }), box('t', 'Time it takes Δt', ['s', 'ms'], { name: 'Δt' }), R],
    finds: ['E', 't', 'N'],
    want: (c) => ['ΔΦ', ...(hasR(c) ? ['I'] : [])], out: { ΔΦ: 'Wb', I: 'A' }, labels: { ΔΦ: 'Change in flux ΔΦ', I: 'Current I' }, main: (c) => [c.find === 't' ? 'Δt' : c.find === 'N' ? 'N' : 'ε'],
    equations: (c) => ['ΔΦ = (B_2 - B_1)*A', 'ε = N*abs(ΔΦ)/Δt', ...(hasR(c) ? ['I = ε/R'] : [])],
    check: (c) => notZero(['Ar', 'The area'], ['t', 'The time'], ['N', 'The number of turns'], ['E', 'The voltage'], ['R', 'The resistance'])(c) ?? (c.si('B1') === c.si('B2') ? { error: 'The field doesn’t change, so there’s no voltage. Make B₂ different.', field: 'B2' } : null),
    verdict: (s) => `The flux ${s.ΔΦ > 0 ? 'grows, so the coil’s own field points against it' : 'shrinks, so the coil’s own field tries to keep it up'} (Lenz’s law).`,
    assumptions: () => ['The field goes straight through the coil.', 'It changes at a steady rate. Otherwise this is the average.'],
    teach: { ΔΦ: { teach: '**Flux** is how much field goes through the loop: field × area. Find how much it changes.', why: 'After minus before, times the area.' }, ε: { teach: '**Faraday’s law**: the voltage is how fast the flux changes. Every turn adds its share.', why: '$ε = N ΔΦ / Δt$.' }, I: { teach: 'Then it’s Ohm’s law.', why: '$I = ε / R$.' } },
    guide: () => ({ goal: 'Find the voltage a changing field makes in a coil.', idea: 'A steady magnet does nothing. A **changing** one drives a current. Change it faster, or use more turns, and you get more volts.', plan: ['Area in m².', 'Change in flux: ΔB × A.', 'Divide by the time, times the turns.', 'Lenz: the current fights the change.'], watch: ['1 cm² = 10⁻⁴ m².', 'It’s the change that counts, not how strong the field is.'], check: 'Twice as quick should mean twice the volts.' }),
  },
  {
    id: 'flux', label: 'Flux', title: 'How much field goes through a loop',
    fields: [box('Phi', 'Flux Φ', ['Wb', 'mWb', 'µWb'], { name: 'Φ' }), box('B', 'Field B', B), box('Ar', 'Area A', AREA, { name: 'A' }), box('th', 'Tilt θ', '°', { name: 'θ', blankMeans: '0', placeholder: '0' })],
    finds: ['Phi', 'B', 'Ar'],
    equations: ['Φ = B*A*cos(θ)'],
    check: (c) => notZero(['B', 'The field'], ['Ar', 'The area'])(c) ?? ((c.si('th') ?? 0) > Math.PI / 2 + 1e-9 ? { error: 'Tilt goes from 0° (face on) to 90° (edge on).', field: 'th' } : c.find !== 'Phi' && Math.abs((c.si('th') ?? 0) - Math.PI / 2) < 1e-9 ? { error: 'Edge on, nothing goes through, so this can’t be worked out.', field: 'th' } : null),
    assumptions: () => ['Tilt is 0° when the loop faces the field, 90° when it’s edge on.'],
    teach: { Φ: { teach: 'Picture rain falling through a hoop. Facing up it catches the most, and tilted it catches less. That’s the $cos θ$.', why: '$Φ = B A cos θ$.' } },
    guide: () => ({ goal: 'Work out the flux through a loop.', idea: '**Flux** counts the field lines through the loop, like rain through a hoop. Face on catches everything, edge on catches nothing.', plan: ['Area in m².', 'Field × area.', 'Times cos of the tilt.'], watch: ['The angle is from the loop’s **straight-out** direction, not from its surface.'], check: 'It can’t be more than B × A.' }),
  },
  {
    id: 'bar', label: 'Sliding bar', title: 'Motional EMF: a bar moving through a field',
    fields: [box('Em', 'Voltage made ε', V, { name: 'ε' }), box('B', 'Field B', B), box('L', 'Length of the bar L', LEN), box('v', 'Speed v', ['m/s', 'km/h']), R],
    finds: ['Em', 'v', 'B', 'L'],
    want: (c) => (hasR(c) ? ['I', 'F', 'P'] : []), out: { I: 'A', F: 'N', P: 'W' }, labels: { I: 'Current I', F: 'Force to keep it moving F', P: 'Power P' },
    equations: (c) => ['ε = B*L*v', ...(hasR(c) ? ['I = ε/R', 'F = B*I*L', 'P = F*v'] : [])],
    check: notZero(['B', 'The field'], ['L', 'The length'], ['v', 'The speed'], ['Em', 'The voltage'], ['R', 'The resistance']),
    assumptions: () => ['The bar, its motion and the field are all at right angles.', 'The rails have no resistance.'],
    teach: { ε: { teach: 'As the bar slides, the loop gets bigger, so its flux grows. That makes a voltage of $B L v$.', why: 'Area grows by L × v each second.' }, F: { teach: 'The current makes the field push **back** on the bar. To keep going, you push just as hard.', why: '$F = B I L$.' }, P: { teach: 'Your push × speed is the power you put in. All of it turns into electricity.', why: '$P = F v$, and it equals $I^2 R$.' } },
    guide: () => ({ goal: 'Find the voltage from moving a bar through a field.', idea: 'Slide a bar along rails and the loop grows, so the flux changes, so there’s a voltage. This is a **generator** at its simplest.', plan: ['$ε = B L v$.', 'Current: $I = ε / R$.', 'Force needed: $F = B I L$.'], watch: ['It’s never free: the bar always gets pushed back.'], check: 'F × v should equal I²R. Energy in, energy out.' }),
  },
  {
    id: 'trans', label: 'Transformer', title: 'Changing voltage with two coils',
    fields: [box('Vp', 'Voltage in Vₚ', V, { name: 'V_p' }), box('Np', 'Turns in Nₚ', '', { name: 'N_p' }), box('Ns', 'Turns out Nₛ', '', { name: 'N_s' }), box('Vs', 'Voltage out Vₛ', V, { name: 'V_s' }), box('Ip', 'Current in Iₚ', list(U.amps), { name: 'I_p', optional: true, placeholder: 'optional' })],
    finds: ['Vs', 'Ns', 'Np', 'Vp'],
    want: (c) => (c.si('Ip') !== null ? ['I_s', 'P'] : []), out: { I_s: 'A', P: 'W' }, labels: { I_s: 'Current out', P: 'Power through it P' },
    equations: (c) => ['V_s = V_p*N_s/N_p', ...(c.si('Ip') !== null ? ['I_s = I_p*V_p/V_s', 'P = I_p*V_p'] : [])],
    check: notZero(['Vp', 'The voltage in'], ['Vs', 'The voltage out'], ['Np', 'The turns in'], ['Ns', 'The turns out']),
    verdict: (s) => (Math.abs(s.V_s - s.V_p) < 1e-9 * s.V_p ? 'Same number of turns, same voltage.' : s.V_s > s.V_p ? 'It steps the voltage up, so the current goes down.' : 'It steps the voltage down, so the current goes up.'),
    assumptions: () => ['A perfect transformer: no energy lost.', 'It only works with alternating current.'],
    teach: { V_s: { teach: 'Both coils share the same changing flux, so each **turn** gets the same volts. Twice the turns, twice the voltage.', why: '$V_s / V_p = N_s / N_p$.' }, I_s: { teach: 'Power in equals power out. If the voltage goes up, the current has to come down.', why: '$I_p V_p = I_s V_s$.' } },
    guide: () => ({ goal: 'Find what a transformer does to the voltage.', idea: 'Volts go with turns: $V_s / V_p = N_s / N_p$. Current goes the **other way**, because you can’t get more power out than you put in.', plan: ['Find the turns ratio.', 'Multiply the voltage by it.', 'Divide the current by it.'], watch: ['A battery won’t work: steady current makes no changing flux.'], check: 'V × I should be the same on both sides.' }),
  },
];

const Coil = ({ x, y0, y1, n, side, tone }: { x: number; y0: number; y1: number; n: number; side: -1 | 1; tone: string }) => {
  const h = (y1 - y0) / n;
  return <path className="sci-line" data-tone={tone} d={`M${x + side * 46},${y0} H${x} ${Array.from({ length: n }, () => `c${side * 16},0 ${side * 16},${h} 0,${h}`).join(' ')} H${x + side * 46}`} />;
};
function Figure({ r }: { r: TopicOk }) {
  const s = r.si;
  const id = r.mode.id;
  if (id === 'faraday') {
    if (!finite(s.Δt, s.B_1, s.B_2, s.ε)) return null;
    const max = Math.max(Math.abs(s.B_1), Math.abs(s.B_2), 1e-12);
    return (
      <PhysicsStage duration={s.Δt} label="The field through the coil changing" replayKey={keyOf(r)} readouts={(t) => [{ label: 'Field', value: eng(s.B_1 + ((s.B_2 - s.B_1) * t) / s.Δt, 'T') }, { label: 'Voltage', value: eng(s.ε, 'V') }]}>
        {(t) => {
          const b = (s.B_1 + ((s.B_2 - s.B_1) * t) / s.Δt) / max;
          const len = b * 74;
          // Lenz: the coil's own field opposes the change (up is +).
          const own = s.B_2 > s.B_1 ? -1 : 1;
          return (
            <Scene label="Field arrows through a coil, growing or shrinking">
              {[0, 1, 2].map((k) => <ellipse key={k} cx={135} cy={92 + k * 7} rx={78} ry={20} className="sci-line" data-tone="coral" />)}
              {[90, 120, 150, 180].map((x) => <Arrow key={x} x1={x} y1={98 + len / 2} x2={x} y2={98 - len / 2} />)}
              <Arrow x1={250} y1={98 + own * 26} x2={250} y2={98 - own * 26} tone="green" />
              <T x={250} y={148}>coil’s own</T>
              <T x={135} y={160}>{eng(b * max, 'T')}</T>
            </Scene>
          );
        }}
      </PhysicsStage>
    );
  }
  if (id === 'flux') {
    if (!finite(s.θ, s.Φ)) return null;
    const ry = 58 * Math.cos(s.θ);
    return (
      <Scene label="A loop in the field, tilted" h={160}>
        {[60, 105, 150, 195, 240].map((x) => <Arrow key={x} x1={x} y1={150} x2={x} y2={12} tone="ink" thin />)}
        <g transform={`rotate(${(-s.θ * 180) / Math.PI} 150 84)`}>
          <ellipse cx={150} cy={84} rx={66} ry={14} className="sci-fill" data-tone="accent" />
          <ellipse cx={150} cy={84} rx={66} ry={14} className="sci-line" data-tone="coral" />
          <Arrow x1={150} y1={84} x2={150} y2={30} tone="green" />
        </g>
        <T x={254} y={20} anchor="start">B</T>
        <T x={258} y={150}>{ry > 57.9 ? 'face on' : ry < 0.1 ? 'edge on' : `${Number(((s.θ * 180) / Math.PI).toPrecision(3))}° tilt`}</T>
      </Scene>
    );
  }
  if (id === 'bar') {
    if (!finite(s.v, s.L, s.ε)) return null;
    const dur = (2 * s.L) / s.v;
    return (
      <PhysicsStage duration={dur} label="The bar sliding along the rails" replayKey={keyOf(r)}>
        {(t) => {
          const x = 90 + 150 * (t / dur);
          return (
            <Scene label="A bar sliding on two rails in a field into the page" h={150}>
              <g className="sci-into">{Array.from({ length: 24 }, (_, k) => { const [cx, cy] = [30 + (k % 8) * 34, 40 + Math.floor(k / 8) * 34]; return <path key={k} d={`M${cx - 3},${cy - 3} l6,6 m0,-6 l-6,6`} />; })}</g>
              <rect x={40} y={26} width={x - 40} height={96} className="sci-fill" data-tone="accent" />
              <path className="sci-line" d="M284,26 H40 V122 H284" />
              <rect x={x - 4} y={18} width={8} height={112} rx={4} className="sci-body" />
              <Arrow x1={x + 5} y1={74} x2={x + 44} y2={74} label="v" />
              {s.F !== undefined && <Arrow x1={x - 5} y1={92} x2={x - 40} y2={92} tone="green" label="F" />}
              <T x={24} y={78}>{eng(s.ε, 'V')}</T>
            </Scene>
          );
        }}
      </PhysicsStage>
    );
  }
  if (!finite(s.V_p, s.V_s, s.N_p, s.N_s)) return null;
  const big = Math.max(s.N_p, s.N_s);
  const turns = (v: number) => Math.max(2, Math.round((v / big) * 9));
  return (
    <Scene label="Two coils on one iron core" h={170}>
      <path d="M110,20 H190 V150 H110 Z M130,40 V130 H170 V40 Z" fillRule="evenodd" className="sci-body" />
      <Coil x={106} y0={85 - turns(s.N_p) * 5} y1={85 + turns(s.N_p) * 5} n={turns(s.N_p)} side={-1} tone="coral" />
      <Coil x={194} y0={85 - turns(s.N_s) * 5} y1={85 + turns(s.N_s) * 5} n={turns(s.N_s)} side={1} tone="accent" />
      <T x={30} y={82}>{eng(s.V_p, 'V')}</T>
      <T x={30} y={98} small>{`${Number(s.N_p.toPrecision(4))} turns`}</T>
      <T x={270} y={82}>{eng(s.V_s, 'V')}</T>
      <T x={270} y={98} small>{`${Number(s.N_s.toPrecision(4))} turns`}</T>
    </Scene>
  );
}

const kit: TopicKit = {
  topic: { id: 'induction', title: 'Induction', khan: [khan('unit', 'Magnetic forces and fields', 'https://www.khanacademy.org/science/physics/magnetic-forces-and-magnetic-fields')], modes },
  examples: [
    { mode: 'faraday', find: 'E', N: '200', Ar: '50', B1: '0.1', B2: '0.6', t: '0.25', R: '10' },
    { mode: 'faraday', find: 't', E: '2', N: '100', Ar: '80', B1: '0.5', B2: '0' },
    { mode: 'flux', find: 'Phi', B: '0.4', Ar: '150', th: '60', PhiU: 'mWb' },
    { mode: 'flux', find: 'B', Phi: '0.02', Ar: '0.1', ArU: 'm^2', th: '' },
    { mode: 'bar', find: 'Em', B: '0.5', L: '0.4', v: '6', R: '2' },
    { mode: 'bar', find: 'v', Em: '1.5', B: '0.3', L: '50', LU: 'cm' },
    { mode: 'trans', find: 'Vs', Vp: '120', Np: '500', Ns: '50', Ip: '2' },
    { mode: 'trans', find: 'Ns', Vp: '120', Vs: '3000', Np: '200' },
  ],
  figure: (r) => <Figure r={r} />,
};
export default kit;
