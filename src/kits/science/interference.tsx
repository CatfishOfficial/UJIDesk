import { useId } from 'react';
import type { Ctx, PMode, TopicOk } from '../../physics/topic';
import { khan, np, type TopicKit } from '../kit';
import { Plot } from '../figures';
import { box, colorName, finite, lightColor, notZero, Scene, T } from './sci';

/** Light as a wave: two slits, gratings, one slit, thin films. */

const LAM = ['nm', 'µm', 'm'];
const lam = box('lam', 'Wavelength λ', LAM, { name: 'λ' });
const SMALL = ['mm', 'µm', 'm'];
const DIST = ['m', 'cm'];
const DEG = 180 / Math.PI;
const order = (c: Ctx, key = 'm') => { const m = c.si(key); return m !== null && !Number.isInteger(m) ? { error: 'The order is a whole number: 1, 2, 3…', field: key } : null; };
const light = (s: Record<string, number>) => { const nm = s.λ * 1e9; return nm >= 380 && nm <= 750 ? `It’s ${colorName(nm)} light.` : null; };
const over = (c: Ctx, m: number, gap: number | null) => { const l = c.si('lam'); return c.find !== 'lam' && l !== null && gap !== null && (m * l) / gap > 1 ? { error: 'There’s no spot that far out: it would be past 90°. Try a lower order.', field: 'm' } : null; };
const half = (c: Ctx) => (c.choice('c_dark') === 'dark' ? 0.5 : 0);
const BRIGHT = { key: 'c_dark', label: 'Looking for a', options: [{ id: 'bright', label: 'Bright line' }, { id: 'dark', label: 'Dark line' }] };

const modes: PMode[] = [
  {
    id: 'double', label: 'Two slits', title: 'Young’s double slit: where the bright lines land',
    choices: [BRIGHT],
    fields: [box('y', 'Distance from the middle y', ['mm', 'cm', 'm']), lam, box('d', 'Gap between slits d', SMALL), box('L', 'Distance to the screen L', DIST), box('m', 'Order m', '', { blankMeans: '1', placeholder: '1' })],
    finds: ['y', 'lam', 'd'],
    want: ['Δy'], out: { Δy: 'y' }, labels: { Δy: 'Space between lines Δy' }, main: (c) => [c.find === 'y' ? 'y' : c.find === 'd' ? 'd' : 'λ'],
    equations: (c) => [half(c) ? 'y = (m + 1/2)*λ*L/d' : 'y = m*λ*L/d', 'Δy = λ*L/d'],
    check: (c) => order(c) ?? notZero(['lam', 'The wavelength'], ['d', 'The gap'], ['L', 'The distance'], ['y', 'The distance'])(c) ?? (c.find !== 'y' && c.si('m') === 0 && !half(c) ? { error: 'Order 0 is the middle, whatever the wavelength. Use 1 or more.', field: 'm' } : null),
    verdict: (s) => [light(s), s.y / s.L > 0.2 ? 'That’s far off to the side, so this formula is only rough here.' : null].filter(Boolean).join(' ') || null,
    assumptions: (c) => ['The screen is much farther away than the slits are apart.', ...(half(c) ? ['Order 0 is the first dark line.'] : [])],
    teach: { y: { teach: 'One path is a bit longer than the other. If the extra is a **whole number of waves**, they arrive in step: bright. Half a wave off: dark.', why: '$y = m λ L / d$.' }, Δy: { teach: 'The lines are evenly spaced: $λ L / d$ apart.', why: 'One more order, one more wavelength.' } },
    guide: () => ({ goal: 'Find where the bright and dark lines land.', idea: 'Light from two slits overlaps like ripples from two stones. Where they arrive in step it’s **bright**. Where they arrive opposite, they cancel.', plan: ['Everything in meters.', '$λ L / d$ is the spacing.', 'Times the order.'], watch: ['nm is 10⁻⁹ m, mm is 10⁻³ m.', 'Slits closer together spread the pattern **out**.'], check: 'Red spreads wider than blue.' }),
  },
  {
    id: 'grating', label: 'Grating', title: 'Thousands of slits: sharp lines at an angle',
    fields: [box('th', 'Angle θ', '°', { name: 'θ' }), lam, box('N', 'Lines per mm N', '1/mm'), box('m', 'Order m', '', { blankMeans: '1', placeholder: '1' })],
    finds: ['th', 'lam', 'N'],
    want: ['d'], out: { d: 'µm' }, labels: { d: 'Gap between lines d' }, main: (c) => [c.find === 'th' ? 'θ' : c.find === 'N' ? 'N' : 'λ'],
    equations: ['d = 1/N', 'd*sin(θ) = m*λ'],
    check: (c) => order(c) ?? notZero(['lam', 'The wavelength'], ['N', 'The number of lines'], ['m', 'The order'], ['th', 'The angle'])(c) ?? over(c, c.si('m') ?? 1, c.si('N') ? 1 / c.si('N')! : null) ?? ((c.si('th') ?? 0) >= Math.PI / 2 ? { error: 'The angle has to be under 90°.', field: 'th' } : null),
    verdict: (s) => [light(s), `The highest order you could see is ${np(Math.floor(s.d / s.λ + 1e-9))}.`].filter(Boolean).join(' '),
    assumptions: () => ['Light hits the grating straight on.'],
    teach: { d: { teach: 'Lines per mm tells you the gap: 1 mm ÷ the number of lines.', why: '$d = 1 / N$.' }, θ: { teach: 'Neighboring slits must be a whole number of waves apart: $d sin θ = m λ$.', why: 'Divide by d, then sin⁻¹.' } },
    guide: () => ({ goal: 'Find where a grating sends each color.', idea: 'More slits make sharper lines, because every slit has to agree. Each color goes its own way, so a grating splits light into a **spectrum**.', plan: ['Gap d = 1 ÷ lines per meter.', '$sin θ = m λ / d$.', 'sin⁻¹.'], watch: ['500 lines per mm is 500,000 per meter.'], check: 'Violet bends least, red most. (Opposite to a prism!)' }),
  },
  {
    id: 'single', label: 'One slit', title: 'A single narrow slit spreads light out',
    fields: [box('y', 'Dark line from the middle y', ['mm', 'cm', 'm']), lam, box('a', 'Width of the slit a', SMALL), box('L', 'Distance to the screen L', DIST), box('m', 'Order m', '', { blankMeans: '1', placeholder: '1' })],
    finds: ['y', 'lam', 'a'],
    want: ['w'], out: { w: 'y' }, labels: { w: 'Width of the bright middle w' }, main: (c) => [c.find === 'y' ? 'y' : c.find === 'a' ? 'a' : 'λ'],
    equations: ['y = m*λ*L/a', 'w = 2*λ*L/a'],
    check: (c) => order(c) ?? notZero(['lam', 'The wavelength'], ['a', 'The width'], ['L', 'The distance'], ['m', 'The order'], ['y', 'The distance'])(c),
    verdict: light,
    assumptions: () => ['The screen is far away compared with the slit.', 'This finds the **dark** lines: with one slit, whole numbers mean dark.'.replace(/\*/g, '')],
    teach: { y: { teach: 'With one slit, light from its top half cancels light from its bottom half when the paths differ by a whole wave. So here $m λ$ gives **dark** lines.', why: '$y = m λ L / a$.' }, w: { teach: 'The bright middle runs from the first dark line on one side to the first on the other.', why: 'Twice y for m = 1.' } },
    guide: () => ({ goal: 'Find the dark lines, and how wide the middle is.', idea: 'Squeeze light through a narrow gap and it **spreads**. The narrower the gap, the wider the spread.', plan: ['Everything in meters.', '$y = m λ L / a$ for the dark lines.', 'Middle width: twice the first one.'], watch: ['The same-looking formula gives bright lines for two slits and dark lines for one.'], check: 'The middle is twice as wide as the other bright bands.' }),
  },
  {
    id: 'film', label: 'Thin film', title: 'Colors on soap bubbles and oil',
    choices: [{ ...BRIGHT, key: 'c_glow', label: 'You see it', options: [{ id: 'bright', label: 'Bright' }, { id: 'dark', label: 'Dark' }] }, { key: 'c_flip', label: 'Light flips at', options: [{ id: 'one', label: 'One side', title: 'A soap film in air, or oil on water' }, { id: 'same', label: 'Both or neither', title: 'A coating on glass that has a higher index' }] }],
    fields: [box('t', 'Thickness t', ['nm', 'µm']), lam, box('n', 'Index of the film n', '', { blankMeans: '1.33', placeholder: '1.33' }), box('k', 'Order m', '', { name: 'm', blankMeans: '0', placeholder: '0 (thinnest)' })],
    finds: ['t', 'lam'],
    want: ['λ_f'], out: { λ_f: 'nm' }, labels: { λ_f: 'Wavelength inside the film' }, main: (c) => [c.find === 't' ? 't' : 'λ'],
    // Bright with one flip, or dark with none, needs an extra half wave.
    equations: (c) => ['λ_f = λ/n', (c.choice('c_glow') === 'bright') === (c.choice('c_flip') === 'one') ? '2*t = (m + 1/2)*λ_f' : '2*t = (m + 1)*λ_f'],
    check: (c) => order(c, 'k') ?? notZero(['lam', 'The wavelength'], ['t', 'The thickness'])(c) ?? ((c.si('n') ?? 1.33) < 1 ? { error: 'An index is 1 or more.', field: 'n' } : null),
    verdict: light,
    assumptions: () => ['You’re looking straight at it.', 'Light flips when it bounces off something with a higher index.'],
    teach: { λ_f: { teach: 'Light slows down in the film, so its waves are **shorter** in there: λ ÷ n.', why: 'Same frequency, lower speed.' }, t: { teach: 'One ray goes down and back, so it travels **2t** extra. A flip at one side counts as half a wave.', why: 'Match 2t to whole or half waves.' } },
    guide: () => ({ goal: 'Find which thickness lights up (or cancels) a color.', idea: 'Some light bounces off the top of the film and some off the bottom. The second trip is longer by **2t**, so the two can add up or cancel. That’s where bubble colors come from.', plan: ['Wavelength inside: λ ÷ n.', 'Count the flips.', 'Match 2t to whole or half waves.'], watch: ['A flip only happens going to a **higher** index.', 'The path is twice the thickness.'], check: 'An anti-glare coating is a quarter wave thick: λ ÷ (4n).' }),
  },
];

/** The screen: light and dark bands in the light's own colour. */
function Screen({ f, max, unit, color, marks }: { f: (y: number) => number; max: number; unit: string; color: string; marks: { y: number; label: string }[] }) {
  const n = 150;
  const id = useId();
  return (
    <div className="kit-stack">
      <svg className="fig sci sci-screen" viewBox="0 0 300 40" role="img" aria-label="What the screen looks like" preserveAspectRatio="none">
        <rect width={300} height={40} rx={6} fill="#101014" />
        <linearGradient id={id}>
          {Array.from({ length: n + 1 }, (_, k) => <stop key={k} offset={k / n} stopColor={color} stopOpacity={Math.max(0, f((k / n - 0.5) * 2 * max))} />)}
        </linearGradient>
        <rect width={300} height={40} rx={6} fill={`url(#${id})`} />
      </svg>
      <Plot label="How bright it is across the screen" h={130} x={[-max, max]} y={[-0.14, 1.2]} yAxis={false} curves={[{ f }]} shade={[{ f, from: -max, to: max }]} points={marks.map((m) => ({ x: m.y, y: f(m.y), label: m.label }))} xName={unit} />
    </div>
  );
}
const sinc2 = (x: number) => (Math.abs(x) < 1e-9 ? 1 : (Math.sin(x) / x) ** 2);
function Figure({ r }: { r: TopicOk }) {
  const s = r.si;
  if (!finite(s.λ)) return null;
  const color = lightColor(s.λ * 1e9);
  const id = r.mode.id;
  if (id === 'double' && finite(s.Δy, s.y)) {
    const k = s.Δy < 1e-2 ? 1e3 : 1e2;
    const D = s.Δy * k;
    return <Screen color={color} unit={k === 1e3 ? 'mm' : 'cm'} max={Math.max(3.4 * D, s.y * k * 1.2)} f={(y) => Math.cos((Math.PI * y) / D) ** 2} marks={[{ y: s.y * k, label: `m = ${s.m}` }]} />;
  }
  if (id === 'single' && finite(s.w, s.y)) {
    const k = s.w < 2e-2 ? 1e3 : 1e2;
    const Y = (s.w / 2) * k;
    return <Screen color={color} unit={k === 1e3 ? 'mm' : 'cm'} max={Math.max(3.4 * Y, s.y * k * 1.2)} f={(y) => sinc2((Math.PI * y) / Y)} marks={[{ y: s.y * k, label: `m = ${s.m}` }]} />;
  }
  if (id === 'grating' && finite(s.d, s.θ)) {
    const top = Math.floor(s.d / s.λ + 1e-9);
    return (
      <Scene label="Each order leaving the grating at its own angle" h={176}>
        <rect x={52} y={24} width={6} height={128} rx={2} className="sci-body" />
        {[36, 52, 68, 84, 100, 116, 132].map((y) => <path key={y} className="sci-line" d={`M52,${y + 8} h6`} stroke="var(--surface)" />)}
        <path className="sci-ray" style={{ stroke: color }} d="M6,88 H52" />
        {Array.from({ length: 2 * Math.min(top, 6) + 1 }, (_, k) => k - Math.min(top, 6)).map((m) => {
          const a = Math.asin(Math.max(-1, Math.min(1, (m * s.λ) / s.d)));
          const on = Math.abs(m) === s.m;
          const R = 200;
          const cut = Math.min(R, Math.abs(Math.sin(a)) > 0.01 ? 80 / Math.abs(Math.sin(a)) : R);
          return (
            <g key={m} opacity={on || m === 0 ? 1 : 0.35}>
              <path className="sci-ray" style={{ stroke: color }} d={`M58,88 L${58 + cut * Math.cos(a)},${88 - cut * Math.sin(a)}`} />
              <T x={Math.min(290, 66 + cut * Math.cos(a))} y={92 - Math.max(-76, Math.min(78, cut * Math.sin(a)))} anchor="start" small>{String(m).replace('-', '−')}</T>
            </g>
          );
        })}
        <T x={2} y={172} anchor="start">{`θ = ${(s.θ * DEG).toFixed(1)}°`}</T>
      </Scene>
    );
  }
  if (id === 'film' && finite(s.t, s.n))
    return (
      <Scene label="One ray off the top of the film, one off the bottom" h={150}>
        <rect x={20} y={56} width={260} height={50} className="sci-fill" data-tone="accent" />
        <path className="sci-line" d="M20,56 H280 M20,106 H280" />
        <path className="sci-ray" style={{ stroke: color }} d="M84,8 L120,56 L156,8" />
        <path className="sci-ray" style={{ stroke: color }} d="M120,56 L146,106 L172,56 L208,8" />
        <path className="sci-line is-faint" d="M262,58 V104 M258,58 h8 M258,104 h8" />
        <T x={250} y={85} anchor="end">{`t = ${Number((s.t * 1e9).toPrecision(3))} nm`}</T>
        <T x={150} y={134}>{r.inputs.c_glow === 'dark' ? 'They meet opposite, and cancel' : 'They meet in step, and add up'}</T>
      </Scene>
    );
  return null;
}

const kit: TopicKit = {
  topic: { id: 'interference', title: 'Interference', khan: [khan('unit', 'Light waves', 'https://www.khanacademy.org/science/physics/light-waves')], modes },
  examples: [
    { mode: 'double', find: 'y', lam: '633', d: '0.25', L: '2', m: '2', c_dark: 'bright' },
    { mode: 'double', find: 'lam', y: '4.4', d: '0.2', L: '1.6', m: '1', c_dark: 'bright' },
    { mode: 'double', find: 'y', lam: '532', d: '0.3', L: '1.5', m: '0', c_dark: 'dark' },
    { mode: 'grating', find: 'th', lam: '589', N: '500', m: '1' },
    { mode: 'grating', find: 'lam', th: '19.1', N: '600' },
    { mode: 'single', find: 'y', lam: '650', a: '0.1', L: '2' },
    { mode: 'film', find: 't', lam: '550', n: '1.38', k: '0', c_glow: 'dark', c_flip: 'same' },
    { mode: 'film', find: 't', lam: '600', n: '', k: '', c_glow: 'bright', c_flip: 'one' },
    { mode: 'film', find: 'lam', t: '120', n: '1.33', k: '0', c_glow: 'bright', c_flip: 'one' },
  ],
  figure: (r) => <Figure r={r} />,
};
export default kit;
