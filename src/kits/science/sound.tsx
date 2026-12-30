import type { PMode, TopicOk } from '../../physics/topic';
import { PhysicsStage } from '../../components/tools/physics/PhysicsStage';
import { khan, type TopicKit } from '../kit';
import { Arrow, Bars, Plot } from '../figures';
import { box, eng, finite, keyOf, notZero, Scene, T } from './sci';

/** Sound: the Doppler effect, loudness in decibels, and beats. */

const F = ['Hz', 'kHz'];
const TO = [{ id: 'toward', label: 'Toward' }, { id: 'away', label: 'Away' }];
const MACH = ['m/s', 'km/h', 'mph'];

const modes: PMode[] = [
  {
    id: 'doppler', label: 'Doppler', title: 'Pitch from something moving',
    choices: [{ key: 'c_src', label: 'The source goes', options: TO }, { key: 'c_obs', label: 'You go', options: TO }],
    fields: [box('fo', 'Heard f', F, { name: 'f' }), box('f0', 'Sent out f₀', F, { name: 'f_0' }), box('vs', 'Source’s speed vₛ', MACH, { name: 'v_s', blankMeans: '0', placeholder: '0' }), box('vo', 'Your speed vₒ', MACH, { name: 'v_o', blankMeans: '0', placeholder: '0' }), box('v', 'Speed of sound v', ['m/s'], { blankMeans: '343', placeholder: '343' })],
    finds: ['fo', 'f0', 'vs'],
    equations: (c) => [`f = f_0*(v ${c.choice('c_obs') === 'away' ? '-' : '+'} v_o)/(v ${c.choice('c_src') === 'away' ? '+' : '-'} v_s)`],
    check: (c) => {
      const v = c.si('v') ?? 343;
      if (c.find !== 'vs' && c.choice('c_src') !== 'away' && (c.si('vs') ?? 0) >= v) return { error: 'It’s as fast as its own sound, so the waves pile up into a sonic boom. This formula needs it slower than that.', field: 'vs' };
      if (c.choice('c_obs') === 'away' && (c.si('vo') ?? 0) >= v) return { error: 'You’re outrunning the sound, so you’d never hear it.', field: 'vo' };
      if (c.find === 'vs') {
        const base = (c.si('f0') ?? 1) * (1 + ((c.choice('c_obs') === 'away' ? -1 : 1) * (c.si('vo') ?? 0)) / v);
        const up = (c.si('fo') ?? 0) > base;
        const same = Math.abs((c.si('fo') ?? 0) - base) < 1e-9 * base;
        if (!same && up !== (c.choice('c_src') !== 'away')) return { error: up ? 'You hear it higher, so it must be coming toward you.' : 'You hear it lower, so it must be going away.', field: 'fo' };
      }
      return notZero(['f0', 'The frequency'], ['fo', 'The frequency'], ['v', 'The speed of sound'])(c);
    },
    verdict: (s) => (Math.abs(s.f / s.f_0 - 1) < 1e-9 ? 'No shift: nothing is closing in or pulling away.' : `You hear it ${s.f > s.f_0 ? 'higher' : 'lower'}: ${Math.abs(12 * Math.log2(s.f / s.f_0)).toFixed(1)} semitones ${s.f > s.f_0 ? 'up' : 'down'}.`),
    assumptions: () => ['Everything moves along one straight line.', 'Speeds are measured against the air.'],
    teach: { f: { teach: 'Coming closer squashes the waves, so the pitch goes **up**. Pick each sign so that “closer” makes f bigger.', why: 'You on top, the source underneath.' } },
    guide: () => ({ goal: 'Find the pitch you hear when something is moving.', idea: 'A siren drives into its own sound waves, bunching them up in front and stretching them behind. That’s the drop you hear as it passes: the **Doppler effect**.', plan: ['Put your speed on the top, the source’s on the bottom.', 'Toward: choose the sign that makes f bigger.', 'Away: the sign that makes it smaller.'], watch: ['Speeds in m/s: 72 km/h is 20 m/s.', 'Toward is + on top, but − underneath.'], check: 'Closer should always mean higher.' }),
  },
  {
    id: 'loud', label: 'Loudness', title: 'Decibels, power and distance',
    fields: [box('β', 'Loudness β', '', { name: 'β', signed: true }), box('I', 'Intensity I', ['W/m^2'], { optional: true, placeholder: 'or P and r' }), box('P', 'Power of the source P', ['W', 'mW'], { optional: true, placeholder: 'optional' }), box('r', 'Your distance r', ['m', 'cm'], { optional: true, placeholder: 'optional' })],
    finds: ['β', 'I'],
    main: (c) => [c.find === 'I' ? 'I' : 'β'],
    consts: [{ name: 'I_0', value: '1e-12 W/m^2' }],
    equations: (c) => [...(c.find === 'β' && c.si('P') !== null && c.si('r') !== null && c.si('I') === null ? ['I = P/(4*pi*r^2)'] : []), c.find === 'I' ? 'I = I_0*10^(β/10)' : 'β = 10*log(I/I_0)'],
    want: (c) => (c.find === 'β' && c.si('I') === null ? ['I'] : []),
    check: (c) => (c.find === 'β' && c.si('I') === null && (c.si('P') === null || c.si('r') === null) ? { error: 'Give the intensity, or the power and your distance.', field: 'I' } : notZero(['I', 'The intensity'], ['P', 'The power'], ['r', 'The distance'])(c)),
    verdict: (s) => `${s.β < 0 ? 'Too quiet for anyone to hear.' : s.β < 25 ? 'Like a whisper or rustling leaves.' : s.β < 45 ? 'Like a quiet library.' : s.β < 65 ? 'Like normal talking.' : s.β < 85 ? 'Like a busy street or a vacuum cleaner.' : s.β < 105 ? 'Like a lawnmower. Long enough of this hurts your hearing.' : s.β < 120 ? 'Like the front row of a concert.' : 'Painful: like a jet taking off.'}`,
    assumptions: () => ['Sound spreads evenly in all directions.', 'Decibels compare with the quietest sound people hear, 10⁻¹² W/m².'],
    teach: { I: { teach: 'Sound spreads over a bigger and bigger ball. **Intensity** is power ÷ the ball’s surface, $4 π r^2$.', why: 'Twice as far is a quarter of the intensity.' }, β: { teach: 'Ears hear in steps of ×10. Divide by the quietest sound, take the **log**, then times 10.', why: '$β = 10 log(I / I_0)$.' } },
    guide: () => ({ goal: 'Turn a sound’s intensity into decibels, or back.', idea: 'The loudest sound you can stand carries a **trillion** times more energy than the quietest. Decibels tame that with a log: every +10 dB is 10 times the intensity.', plan: ['Intensity from the power, if you need it: $P / (4 π r^2)$.', 'Divide by 10⁻¹².', 'Log, then × 10.'], watch: ['Two 60 dB sounds together make 63 dB, not 120.'], check: '10⁻⁶ W/m² is 60 dB, which is normal talking.' }),
  },
  {
    id: 'beats', label: 'Beats', title: 'Two notes that are almost the same',
    fields: [box('f1', 'First note f₁', F, { name: 'f_1' }), box('f2', 'Second note f₂', F, { name: 'f_2' })],
    want: ['f_b', 'f', 'T'], out: { f_b: 'Hz', f: 'Hz', T: 's' }, labels: { f_b: 'Beats a second', f: 'The pitch you hear f', T: 'Time between beats T' }, main: ['f_b'],
    equations: ['f_b = abs(f_1 - f_2)', 'f = (f_1 + f_2)/2', 'T = 1/f_b'],
    check: (c) => (c.si('f1') === c.si('f2') ? { error: 'Exactly the same note: no beats, just louder.', field: 'f2' } : notZero(['f1', 'The frequency'], ['f2', 'The frequency'])(c)),
    verdict: (s) => (s.f_b > 20 ? 'That’s too quick to hear as beats. It sounds like two notes, or a buzz.' : 'You’d hear one note going loud and soft, loud and soft.'),
    assumptions: () => ['Both are about as loud as each other.'],
    teach: { f_b: { teach: 'The notes slip in and out of step. How often? The **difference** between them.', why: 'Just subtract.' }, f: { teach: 'The pitch you hear is halfway between.', why: 'The average.' }, T: { teach: 'Time between beats is 1 over how many a second.', why: '$T = 1 / f_b$.' } },
    guide: () => ({ goal: 'Find how quickly two close notes wobble.', idea: 'Two nearly equal notes drift in and out of step, so together they swell and fade. Musicians tune by listening for the beats to **slow down and stop**.', plan: ['Subtract the two frequencies.', 'That’s the beats per second.'], watch: ['Beats alone don’t tell you which note is higher.'], check: '440 Hz and 443 Hz should beat 3 times a second.' }),
  },
];
function Figure({ r }: { r: TopicOk }) {
  const s = r.si;
  const id = r.mode.id;
  if (id === 'doppler') {
    if (!finite(s.v_s, s.v, s.f, s.f_0)) return null;
    const away = r.inputs.c_src === 'away';
    const M = Math.min(s.v_s / s.v, 0.97) * (away ? -1 : 1);
    // One wave every 0.5 s of picture time, spreading at 60 units a second.
    const c = 60;
    const gap = 0.42;
    return (
      <PhysicsStage duration={3.4} label="Wavefronts bunching up in front of the source" replayKey={keyOf(r)} readouts={() => [{ label: 'Sent out', value: eng(s.f_0, 'Hz') }, { label: 'You hear', value: eng(s.f, 'Hz') }]}>
        {(t) => {
          const at = (q: number) => 130 - M * 90 + M * c * q;
          return (
            <Scene label="Circles of sound spreading from a moving source" h={170}>
              <clipPath id="sci-dop"><rect width={300} height={170} /></clipPath>
              <g clipPath="url(#sci-dop)">
                {Array.from({ length: Math.floor(t / gap) + 1 }, (_, k) => k * gap).map((q) => <circle key={q} cx={at(q)} cy={80} r={(t - q) * c} className="sci-line" data-tone="accent" opacity={Math.max(0.12, 1 - (t - q) / 3.6)} />)}
              </g>
              <circle cx={at(t)} cy={80} r={7} className="sci-fill-solid" data-tone="coral" />
              {Math.abs(M) > 0.001 && <Arrow x1={at(t) + (M > 0 ? 9 : -9)} y1={80} x2={at(t) + (M > 0 ? 34 : -34)} y2={80} tone="coral" />}
              <circle cx={284} cy={80} r={6} className="sci-fill-solid" data-tone="green" />
              <T x={280} y={104} anchor="end">you</T>
            </Scene>
          );
        }}
      </PhysicsStage>
    );
  }
  if (id === 'loud') {
    if (!finite(s.β)) return null;
    return <Bars label="Compared with other sounds, in decibels" unit=" dB" items={[{ label: 'Whisper', value: 20 }, { label: 'Talking', value: 60 }, { label: 'This', value: Math.max(0, Number(s.β.toPrecision(3))), lit: true }, { label: 'Concert', value: 110 }, { label: 'Jet', value: 130 }].sort((a, b) => a.value - b.value)} />;
  }
  if (!finite(s.f_1, s.f_2, s.f_b)) return null;
  const end = 2 / s.f_b;
  // Enough ripples to see the note inside the swell, without a solid block of colour.
  const ripples = Math.min(s.f * end, 26);
  const k = 1000;
  const env = (t: number) => Math.cos(Math.PI * s.f_b * (t / k));
  return <Plot label="The two notes added together: it swells and fades" x={[-end * k * 0.02, end * k]} y={[-1.25, 1.25]} yAxis={false} h={150} curves={[{ f: (t) => env(t) * Math.sin((2 * Math.PI * ripples * t) / (end * k)), from: 0 }, { f: (t) => Math.abs(env(t)), from: 0, tone: 'coral', dash: true }, { f: (t) => -Math.abs(env(t)), from: 0, tone: 'coral', dash: true }]} xName="ms" />;
}

const kit: TopicKit = {
  topic: { id: 'sound', title: 'Sound', khan: [khan('unit', 'Mechanical waves and sound', 'https://www.khanacademy.org/science/physics/mechanical-waves-and-sound')], modes },
  examples: [
    { mode: 'doppler', find: 'fo', f0: '700', vs: '30', vo: '', v: '', c_src: 'toward', c_obs: 'toward' },
    { mode: 'doppler', find: 'fo', f0: '440', vs: '', vo: '15', v: '340', c_src: 'toward', c_obs: 'away' },
    { mode: 'doppler', find: 'vs', fo: '640', f0: '600', v: '343', c_src: 'toward', c_obs: 'toward' },
    { mode: 'loud', find: 'β', I: '0.00002' },
    { mode: 'loud', find: 'β', I: '', P: '10', r: '20' },
    { mode: 'loud', find: 'I', β: '85' },
    { mode: 'beats', f1: '440', f2: '443' },
  ],
  figure: (r) => <Figure r={r} />,
};
export default kit;
