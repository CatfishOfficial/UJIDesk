import type { Ctx, Inputs, PMode, TopicOk } from '../../physics/topic';
import { list, U } from '../../physics/topics/units';
import { PhysicsStage } from '../../components/tools/physics/PhysicsStage';
import { khan, type TopicKit } from '../kit';
import { Arrow } from '../figures';
import { box, eng, finite, keyOf, notZero, Scene, T } from './sci';

/** Waves: speed, a wave on a string, and standing waves on strings and in pipes. */

const LAM = ['m', 'cm', 'mm', 'nm', 'km'];
const F = [...list(U.freq), 'GHz'];
const LEN = ['m', 'cm'];
const pipe = (i: Inputs) => i.c_in === 'open' || i.c_in === 'closed';
const closed = (c: Ctx) => c.choice('c_in') === 'closed';
const ORD = (n: number) => `${n}${n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`;

const modes: PMode[] = [
  {
    id: 'wave', label: 'Wave speed', title: 'Speed, frequency and wavelength',
    fields: [box('v', 'Speed v', ['m/s', 'km/s']), box('f', 'Frequency f', F), box('lam', 'Wavelength λ', LAM, { name: 'λ' })],
    finds: ['v', 'f', 'lam'],
    want: ['T'], out: { T: 's' }, labels: { T: 'Period T' },
    equations: ['v = f*λ', 'T = 1/f'],
    check: notZero(['v', 'The speed'], ['f', 'The frequency'], ['lam', 'The wavelength']),
    verdict: (s) => (Math.abs(s.v / 3e8 - 1) < 0.01 ? (s.λ > 3.8e-7 && s.λ < 7.5e-7 ? `That’s light you can see: ${s.λ < 4.5e-7 ? 'violet' : s.λ < 4.95e-7 ? 'blue' : s.λ < 5.7e-7 ? 'green' : s.λ < 5.9e-7 ? 'yellow' : s.λ < 6.2e-7 ? 'orange' : 'red'}.` : 'That’s the speed of light.') : s.v > 330 && s.v < 350 ? (s.f < 20 ? 'Too low to hear.' : s.f > 2e4 ? 'Too high to hear: ultrasound.' : 'About the speed of sound in air, and you could hear it.') : null),
    assumptions: () => ['The speed depends on what the wave travels through, not on the frequency.', 'Sound in air is about 343 m/s, and light is 3.00 × 10⁸ m/s.'],
    teach: { v: { teach: 'Each second, **f** waves go past, and each is **λ** long. So the wave moves $f λ$ metres a second.', why: '$v = f λ$.' }, T: { teach: 'The period is the time for one wave: 1 over the frequency.', why: '$T = 1 / f$.' } },
    guide: () => ({ goal: 'Link how fast, how often and how long.', idea: 'Think of train cars passing: how many a second × how long each one is = how fast the train goes. $v = f λ$.', plan: ['Use m, Hz and m/s.', 'Multiply or divide.'], watch: ['kHz is thousands, MHz is millions, nm is billionths of a metre.', 'Raising the pitch shortens the wave. It doesn’t speed it up.'], check: 'Hz × m = m/s.' }),
  },
  {
    id: 'string', label: 'On a string', title: 'How fast a wave runs along a string',
    fields: [box('v', 'Speed v', ['m/s', 'km/s']), box('FT', 'Tension F', ['N'], { name: 'F' }), box('m', 'Mass of the string m', ['g', 'kg']), box('L', 'Its length L', LEN)],
    finds: ['v', 'FT', 'm'],
    want: ['μ'], out: { μ: 'g/m' }, labels: { μ: 'Mass per metre μ' }, main: (c) => [c.find === 'v' ? 'v' : c.find === 'm' ? 'm' : 'F'],
    equations: ['μ = m/L', 'v = sqrt(F/μ)'],
    check: notZero(['v', 'The speed'], ['FT', 'The tension'], ['m', 'The mass'], ['L', 'The length']),
    assumptions: () => ['The string is even all along, and thin.'],
    teach: { μ: { teach: 'What matters is how heavy the string is for each metre: **mass ÷ length**.', why: 'A thick string is slower.' }, v: { teach: 'Tighter means faster. Heavier means slower. Then a square root.', why: '$v = √{F / μ}$.' } },
    guide: () => ({ goal: 'Find how fast a wave runs along a string.', idea: 'Tension pulls each bit back into line, and mass makes it slow to react. $v = √{F / μ}$, where μ is the mass of one metre.', plan: ['μ = mass ÷ length, in kg/m.', 'Tension ÷ μ.', 'Square root.'], watch: ['Grams to kilograms.', 'Four times the tension is only twice the speed.'], check: 'Guitar strings run at a few hundred m/s.' }),
  },
  {
    id: 'stand', label: 'Standing waves', title: 'Notes a string or pipe can play',
    choices: [{ key: 'c_in', label: 'In a', options: [{ id: 'string', label: 'String' }, { id: 'open', label: 'Open pipe', title: 'Open at both ends' }, { id: 'closed', label: 'Closed pipe', title: 'Shut at one end' }] }],
    fields: [box('fn', 'Frequency f', list(U.freq), { name: 'f' }), box('L', 'Length L', LEN), box('n', 'Harmonic n', '', { blankMeans: '1', placeholder: '1' }), box('vs', 'Wave speed v', ['m/s'], { name: 'v', when: (i) => !pipe(i) }), box('va', 'Speed of sound v', ['m/s'], { name: 'v', blankMeans: '343', placeholder: '343', when: pipe })],
    finds: ['fn', 'L', 'vs'],
    want: ['λ', 'f_1'], out: { λ: 'm', f_1: 'Hz' }, labels: { λ: 'Wavelength λ', f_1: 'Lowest note f₁' }, main: (c) => [c.find === 'fn' ? 'f' : c.find === 'L' ? 'L' : 'v'],
    equations: (c) => (closed(c) ? ['λ = 4*L/n', 'f = v/λ', 'f_1 = v/(4*L)'] : ['λ = 2*L/n', 'f = v/λ', 'f_1 = v/(2*L)']),
    check: (c) => {
      const n = c.si('n') ?? 1;
      return !Number.isInteger(n) || n < 1 ? { error: 'The harmonic is a whole number: 1, 2, 3…', field: 'n' } : closed(c) && n % 2 === 0 ? { error: 'A pipe shut at one end only has odd harmonics: 1, 3, 5…', field: 'n' } : notZero(['L', 'The length'], ['fn', 'The frequency'], ['vs', 'The speed'])(c);
    },
    verdict: (s, c) => (s.n === 1 ? 'This is the lowest note it can play: the fundamental.' : `The ${ORD(s.n)} harmonic, ${s.n} times the lowest note.${closed(c) ? '' : ` It has ${s.n + (c.choice('c_in') === 'string' ? 1 : 0)} still points${c.choice('c_in') === 'string' ? ', counting the ends' : ''}.`}`),
    assumptions: (c) => [c.choice('c_in') === 'string' ? 'Both ends are held still.' : closed(c) ? 'Air is still at the shut end and moves most at the open end.' : 'Air moves most at both open ends.'],
    teach: { λ: { teach: 'Only certain waves fit. With both ends the same, a whole number of **half** waves fits in the length. With one end shut, it’s an odd number of **quarter** waves.', why: 'Count the loops in the picture.' }, f: { teach: 'Now it’s just $f = v / λ$.', why: 'Shorter waves, higher note.' }, f_1: { teach: 'The lowest note is the longest wave that fits: n = 1.', why: 'Every other note is a multiple of it.' } },
    guide: (r) => ({ goal: 'Find the notes it can play.', idea: 'A wave bouncing back and forth only builds up when it **fits**. That’s why a string plays one note and its harmonics, not every note.', plan: ['How much wave fits in the length?', r.inputs.c_in === 'closed' ? 'λ = 4L ÷ n, with n odd.' : 'λ = 2L ÷ n.', 'f = v ÷ λ.'], watch: ['A closed pipe skips the even harmonics.', 'For a pipe, v is the speed of sound.'], check: 'Half the length should be double the frequency (an octave up).' }),
  },
];

const W = 300;
const sine = (f: (u: number) => number, x0 = 10, x1 = 290, n = 120) => `M${Array.from({ length: n + 1 }, (_, k) => { const u = k / n; return `${(x0 + (x1 - x0) * u).toFixed(1)},${f(u).toFixed(2)}`; }).join(' L')}`;
function Figure({ r }: { r: TopicOk }) {
  const s = r.si;
  const id = r.mode.id;
  if (id === 'stand') {
    if (!finite(s.f, s.L, s.n, s.λ)) return null;
    const kind = r.inputs.c_in;
    const n = Math.min(s.n, 12);
    // Shape along the length: still at a held (or shut) end, moving most at an open one.
    const shape = (u: number) => (kind === 'open' ? Math.cos(n * Math.PI * u) : kind === 'closed' ? Math.sin((n * Math.PI * u) / 2) : Math.sin(n * Math.PI * u));
    const period = 1 / s.f;
    const still = Array.from({ length: n + 1 }, (_, k) => (kind === 'open' ? (k + 0.5) / n : kind === 'closed' ? (2 * k) / n : k / n)).filter((u) => u <= 1.0001);
    return (
      <PhysicsStage duration={period} loop label="The standing wave" replayKey={keyOf(r)}>
        {(t) => {
          const a = Math.cos((2 * Math.PI * t) / period) * 38;
          return (
            <Scene label={`Harmonic ${s.n} standing still in place`} h={140}>
              {kind === 'open' || kind === 'closed' ? <path className="sci-line" d={kind === 'closed' ? 'M290,16 H20 V104 H290' : 'M20,16 H290 M20,104 H290'} /> : <><rect x={12} y={34} width={8} height={52} rx={3} className="sci-body" /><rect x={290} y={34} width={8} height={52} rx={3} className="sci-body" /></>}
              {[1, -1].map((k) => <path key={k} className="sci-line is-faint is-dash" d={sine((u) => 60 - k * 38 * shape(u), 20, 290)} />)}
              <path className="sci-line" data-tone="accent" d={sine((u) => 60 - a * shape(u), 20, 290)} strokeWidth={2.6} />
              {still.map((u) => <circle key={u} cx={20 + 270 * u} cy={60} r={3.6} className="sci-fill-solid" data-tone="coral" />)}
              <T x={155} y={130}>{`${eng(s.L, 'm')}, ${eng(s.f, 'Hz')}`}</T>
            </Scene>
          );
        }}
      </PhysicsStage>
    );
  }
  const f = id === 'wave' ? s.f : null;
  if (id === 'wave' && !finite(s.f, s.λ, s.v)) return null;
  if (id === 'string' && !finite(s.v)) return null;
  const period = f ? 1 / f : 2;
  const lam = 112;
  return (
    <PhysicsStage duration={period} loop label="The wave moving" replayKey={keyOf(r)}>
      {(t) => {
        const y = (u: number) => 62 - 32 * Math.sin((2 * Math.PI * (u * 280)) / lam - (2 * Math.PI * t) / period);
        const peak = (10 + lam * (0.25 + t / period) - 10) % lam;
        const x0 = 10 + (peak < 0 ? peak + lam : peak);
        return (
          <Scene label="A wave travelling to the right" h={140} w={W}>
            <path className="sci-line is-faint" d="M10,62 H290" />
            <path className="sci-line" data-tone="accent" d={sine(y)} strokeWidth={2.6} />
            <circle cx={150} cy={y(0.5)} r={5} className="sci-fill-solid" data-tone="coral" />
            {f ? (
              <>
                <path className="sci-line is-faint" d={`M${x0},22 v-8 M${x0 + lam},22 v-8 M${x0},18 H${x0 + lam}`} />
                <T x={x0 + lam / 2} y={12}>{`λ = ${eng(s.λ, 'm')}`}</T>
              </>
            ) : null}
            <Arrow x1={110} y1={118} x2={190} y2={118} tone="green" />
            <T x={150} y={136}>{eng(s.v, 'm/s')}</T>
          </Scene>
        );
      }}
    </PhysicsStage>
  );
}

const kit: TopicKit = {
  topic: { id: 'waves', title: 'Waves', khan: [khan('unit', 'Mechanical waves and sound', 'https://www.khanacademy.org/science/physics/mechanical-waves-and-sound')], modes },
  examples: [
    { mode: 'wave', find: 'lam', v: '343', f: '440', lamU: 'm' },
    { mode: 'wave', find: 'f', v: '300000', vU: 'km/s', lam: '550', lamU: 'nm' },
    { mode: 'wave', find: 'v', f: '2.5', lam: '1.2' },
    { mode: 'string', find: 'v', FT: '80', m: '5', L: '1.2' },
    { mode: 'string', find: 'FT', v: '200', m: '3', L: '0.65' },
    { mode: 'stand', find: 'fn', L: '0.65', n: '3', vs: '290', c_in: 'string' },
    { mode: 'stand', find: 'fn', L: '0.5', n: '', va: '', c_in: 'open' },
    { mode: 'stand', find: 'L', fn: '256', n: '1', va: '343', c_in: 'closed' },
  ],
  figure: (r) => <Figure r={r} />,
  series: (r) => {
    const s = r.si;
    if (r.mode.id === 'string' || !finite(s.f)) return undefined;
    return [{ key: 'y', label: 'One point on the wave', symbol: 'y', expr: `sin(2*pi*${s.f}*t)`, tmin: 0, tmax: 3 / s.f, first: true, range: [-1, 1] }];
  },
};
export default kit;
