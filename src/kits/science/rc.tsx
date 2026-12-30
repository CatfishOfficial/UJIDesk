import type { Ctx, PMode, TopicOk } from '../../physics/topic';
import { list, U } from '../../physics/topics/units';
import { PhysicsStage } from '../../components/tools/physics/PhysicsStage';
import { khan, type TopicKit } from '../kit';
import { Plot } from '../figures';
import { box, eng, finite, keyOf, notZero, Scene, T } from './sci';

/** A capacitor charging or emptying through a resistor. */
const R = list(U.ohms);
const C = list(U.farads);
const V = ['V', 'mV'];
const up = (c: Ctx) => c.choice('c_way') !== 'down';
const upI = (i: Record<string, string>) => i.c_way !== 'down';
const WAY = { key: 'c_way', label: 'It’s', options: [{ id: 'up', label: 'Charging' }, { id: 'down', label: 'Emptying' }] };

const modes: PMode[] = [
  {
    id: 'time', label: 'Over time', title: 'Voltage on the capacitor at a moment',
    choices: [WAY],
    fields: [
      box('Vc', 'Capacitor voltage V', V, { name: 'V' }),
      box('V0', 'Battery V₀', V, { name: 'V_0' }),
      box('R', 'Resistance R', R),
      box('C', 'Capacitance C', C),
      box('t', 'Time t', ['s', 'ms', 'µs', 'min']),
    ],
    finds: ['Vc', 't', 'R', 'C'],
    want: ['τ', 'I'], out: { τ: 's', I: 'mA' }, labels: { τ: 'Time constant τ', I: 'Current right then I' }, main: (c) => [c.find === 'Vc' ? 'V' : (c.find ?? 'V')],
    equations: (c) => ['τ = R*C', up(c) ? 'V = V_0*(1 - exp(-t/τ))' : 'V = V_0*exp(-t/τ)', up(c) ? 'I = (V_0 - V)/R' : 'I = V/R'],
    check: (c) => notZero(['V0', 'The battery'], ['R', 'The resistance'], ['C', 'The capacitance'])(c) ?? (c.find !== 'Vc' && (c.si('Vc') ?? 0) >= (c.si('V0') ?? Infinity) ? { error: up(c) ? 'It never quite reaches the battery’s voltage, so V has to be less than V₀.' : 'Emptying, it has to be below where it started.', field: 'Vc' } : c.find !== 'Vc' && (c.si('Vc') ?? 1) === 0 ? { error: up(c) ? 'At 0 V it hasn’t started yet.' : 'It never quite gets to 0.', field: 'Vc' } : c.find !== 'Vc' && c.find !== 't' && c.si('t') === 0 ? { error: 'Give it some time: more than 0.', field: 't' } : null),
    verdict: (s, c) => { const k = s.t / s.τ; return `That’s ${Number(k.toPrecision(3))} time constants${k >= 5 ? (up(c) ? ', so it’s as good as full' : ', so it’s as good as empty') : ''}.`; },
    assumptions: (c) => [up(c) ? 'It starts empty.' : 'It starts full, at V₀, with the battery gone.'],
    teach: {
      τ: { teach: 'The **time constant** τ = RC sets the pace. A bigger resistor slows the flow. A bigger capacitor needs more filling.', why: 'Ohms × farads comes out in seconds.' },
      V: { teach: 'Charging, the gap to full shrinks by the same factor each second: $V = V_0(1 - e^{-t/τ})$. Emptying, it’s just $V_0 e^{-t/τ}$.', why: 'After one τ it’s 63% of the way.' },
      t: { teach: 'The time is up in a power. Get $e^{-t/τ}$ alone, then take **ln** of both sides.', why: 'ln undoes e.' },
      I: { teach: 'The resistor gets whatever voltage is left over. Then $I = V / R$.', why: 'Ohm’s law on the resistor.' },
    },
    guide: (r) => ({ goal: `Follow the capacitor while it ${upI(r.inputs) ? 'fills up' : 'empties'}.`, idea: 'It’s quick at first, then slower and slower, because the push gets weaker as it goes. After each **time constant** τ = RC, 63% of what’s left is done.', plan: ['Work out τ = RC in seconds.', 'Find t ÷ τ.', 'Put it in the e formula.'], watch: ['kΩ × µF gives **milliseconds**.', 'The minus sign in the power matters.'], check: '1τ → 63%, 2τ → 86%, 3τ → 95%, 5τ → over 99%.' }),
  },
  {
    id: 'tau', label: 'Time constant', title: 'How quick is it? τ = RC',
    fields: [box('tau', 'Time constant τ', ['s', 'ms', 'µs'], { name: 'τ' }), box('R', 'Resistance R', R), box('C', 'Capacitance C', C)],
    finds: ['tau', 'R', 'C'],
    want: ['t_h', 't_f'], out: { t_h: 'tau', t_f: 'tau' }, labels: { t_h: 'Time to half', t_f: 'Time to 99%' },
    equations: ['τ = R*C', 't_h = τ*ln(2)', 't_f = τ*ln(100)'],
    check: notZero(['tau', 'The time constant'], ['R', 'The resistance'], ['C', 'The capacitance']),
    assumptions: () => ['One resistor and one capacitor. Combine them first if there are more.'],
    teach: { τ: { teach: 'Just multiply: ohms × farads = seconds.', why: '$τ = RC$.' }, t_h: { teach: 'Halfway is when $e^{-t/τ} = 1/2$, so $t = τ ln 2$, about 0.69 τ.', why: 'The same idea as a half-life.' }, t_f: { teach: '99% done means only 1/100 is left: $t = τ ln 100$.', why: 'About 4.6 τ.' } },
    guide: () => ({ goal: 'Find how fast the circuit charges.', idea: 'τ is the time to get **63%** of the way. It doesn’t depend on the battery at all.', plan: ['Change to Ω and F.', 'Multiply.'], watch: ['µF is 10⁻⁶ F.', 'After one τ it isn’t full yet. Give it five.'], check: '10 kΩ and 100 µF make exactly 1 s.' }),
  },
];

const curve = (r: TopicOk) => {
  const s = r.si;
  if (!finite(s.τ) || !(s.τ > 0)) return null;
  const rise = r.mode.id === 'tau' || upI(r.inputs);
  const V0 = r.mode.id === 'tau' ? 100 : s.V_0;
  const end = Math.max(5 * s.τ, r.mode.id === 'time' ? s.t * 1.15 : 0);
  return { rise, V0, end, f: (t: number) => V0 * (rise ? 1 - Math.exp(-t / s.τ) : Math.exp(-t / s.τ)), τ: s.τ, pct: r.mode.id === 'tau' };
};
function Figure({ r }: { r: TopicOk }) {
  const c = curve(r);
  if (!c || !finite(c.V0)) return null;
  const s = r.si;
  const unit = c.end < 1e-3 ? { k: 1e6, n: 'µs' } : c.end < 1 ? { k: 1e3, n: 'ms' } : { k: 1, n: 's' };
  const plot = (t: number) => <Plot label="Voltage on the capacitor over time" h={150} x={[-c.end * unit.k * 0.08, c.end * unit.k * 1.05]} y={[-c.V0 * 0.16, c.V0 * 1.2]} curves={[{ f: (x) => c.f(x / unit.k), from: 0 }]} hlines={c.rise ? [{ y: c.V0, label: '' }] : []} shade={[{ f: (x) => c.f(x / unit.k), from: 0, to: t * unit.k }]} points={[{ x: t * unit.k, y: c.f(t), label: '' }]} xName={unit.n} yName={c.pct ? '%' : 'V'} />;
  return (
    <PhysicsStage duration={c.end} label="The capacitor over time" replayKey={keyOf(r)} readouts={(t) => [{ label: 'Voltage', value: c.pct ? `${c.f(t).toFixed(0)}% of full` : eng(c.f(t), 'V') }, { label: 'Time constants', value: (t / c.τ).toFixed(2) }, ...(finite(s.R) && !c.pct ? [{ label: 'Current', value: eng((c.rise ? c.V0 - c.f(t) : c.f(t)) / s.R, 'A') }] : [])]}>
      {(t) => (
        <div className="kit-stack">
          <Scene label="A capacitor with charge on its plates" h={92}>
            <path className="sci-line" d="M20,46 H92 M208,46 H280" />
            {[0, 1, 2, 3, 4, 5, 6, 7].map((k) => {
              const on = (c.f(t) / c.V0) * 8 - k;
              return (
                <g key={k} opacity={Math.min(1, Math.max(0, on))}>
                  <circle cx={108 + (k % 2) * 13} cy={16 + Math.floor(k / 2) * 20} r={5.5} className="sci-charge" data-sign="+" />
                  <circle cx={192 - (k % 2) * 13} cy={16 + Math.floor(k / 2) * 20} r={5.5} className="sci-charge" data-sign="-" />
                </g>
              );
            })}
            <rect x={92} y={4} width={7} height={84} rx={2} className="sci-fill" data-tone="coral" />
            <rect x={201} y={4} width={7} height={84} rx={2} className="sci-fill" data-tone="accent" />
            <T x={150} y={51}>{c.pct ? `${c.f(t).toFixed(0)}%` : eng(c.f(t), 'V')}</T>
          </Scene>
          {plot(t)}
        </div>
      )}
    </PhysicsStage>
  );
}

const kit: TopicKit = {
  topic: { id: 'rc', title: 'RC circuits', khan: [khan('unit', 'Circuits', 'https://www.khanacademy.org/science/physics/circuits-topic')], modes },
  examples: [
    { mode: 'time', find: 'Vc', V0: '12', R: '10', RU: 'kΩ', C: '100', t: '2', c_way: 'up' },
    { mode: 'time', find: 't', V0: '9', Vc: '3', R: '47', RU: 'kΩ', C: '220', c_way: 'down' },
    { mode: 'time', find: 'R', V0: '5', Vc: '4', C: '10', t: '0.5', c_way: 'up' },
    { mode: 'tau', find: 'tau', R: '10', RU: 'kΩ', C: '100' },
    { mode: 'tau', find: 'C', tau: '2', R: '5', RU: 'kΩ' },
  ],
  figure: (r) => <Figure r={r} />,
  series: (r) => {
    const c = curve(r);
    if (!c) return undefined;
    const s = r.si;
    const e = `e^(-t/${c.τ})`;
    const v = { key: 'V', label: 'Voltage', symbol: 'V', expr: c.rise ? `${c.V0}*(1 - ${e})` : `${c.V0}*${e}`, tmin: 0, tmax: c.end, first: true, range: [0, c.V0] as [number, number] };
    return finite(s.R, s.V_0) ? [v, { key: 'I', label: 'Current', symbol: 'I', expr: `${s.V_0 / s.R}*${e}`, tmin: 0, tmax: c.end, range: [0, s.V_0 / s.R] as [number, number] }] : [v];
  },
};
export default kit;
