import { khan, np, type TopicKit } from '../kit';
import { Plot } from '../figures';
import type { Ctx, TopicOk } from '../../physics/topic';
import { box, finite, notZero, Scene } from './sci';

/** Population growth: how fast it's changing now, exponential and logistic curves, and counting by marking. */

const limited = (c: Ctx) => c.choice('c_lim') === 'k';
const LIMIT = { key: 'c_lim', label: 'Room to grow', options: [{ id: 'none', label: 'no limit' }, { id: 'k', label: 'up to K' }] };
const TIME = 'Use the same time unit for r and t.';

function curve(r: TopicOk): { f: (t: number) => number; end: number; K?: number } | null {
  const s = r.si;
  if (r.mode.id === 'exp' && finite(s.N_0, s.r)) return { f: (t) => s.N_0 * Math.exp(s.r * t), end: s.t || 1 };
  if (r.mode.id === 'logistic' && finite(s.N_0, s.r, s.K)) return { f: (t) => s.K / (1 + ((s.K - s.N_0) / s.N_0) * Math.exp(-s.r * t)), end: Math.max(s.t || 1, 8 / Math.abs(s.r || 1)), K: s.K };
  return null;
}
const sf = (v: number) => np(Number(v.toPrecision(4)));

function Picture({ r }: { r: TopicOk }) {
  const s = r.si;
  if (r.mode.id === 'mark') {
    if (!finite(s.M, s.C, s.R)) return null;
    const dots = 60;
    const [marked, x] = [Math.round((s.R / s.C) * dots), (j: number) => { const k = (j * 23 + 7) % dots; const wob = (q: number) => Math.sin(k * q) * 5; return [24 + (k % 10) * 27.5 + wob(12.9), 18 + Math.floor(k / 10) * 20.5 + wob(78.2)]; }];
    return (
      <Scene label={`About ${sf(s.N)} altogether, ${sf(s.M)} of them marked`} h={140}>
        <rect x={6} y={4} width={288} height={132} rx={14} className="sci-fill" data-tone="green" />
        {Array.from({ length: dots }, (_, k) => { const [cx, cy] = x(k); return <g key={k} className="sci-person" data-kind={k < marked ? 'coral' : 'quiet'}><ellipse cx={cx} cy={cy} rx={6} ry={4} /><path d={`M${cx + 5},${cy} l6,-4 v8 z`} /></g>; })}
      </Scene>
    );
  }
  if (r.mode.id === 'now') {
    if (!finite(s.r, s.N)) return null;
    const K = finite(s.K) ? s.K : null;
    const top = K ? Math.max(K, s.N) * 1.15 : s.N * 2 || 1;
    const f = (N: number) => s.r * N * (K ? (K - N) / K : 1);
    return <Plot label="Growth speed for each population size" x={[-top * 0.06, top]} curves={[{ f, from: 0 }]} points={[{ x: s.N, y: f(s.N), label: 'now' }, ...(K ? [{ x: K, y: 0, label: 'K', tone: 'coral' as const }] : [])]} xName="population" yName="growth" />;
  }
  const c = curve(r);
  if (!c || !Number.isFinite(c.end)) return null;
  const t = s.t;
  return <Plot label="The population over time" x={[-c.end * 0.06, c.end * 1.15]} curves={[{ f: c.f, from: 0 }]} shade={[{ f: c.f, from: 0, to: t }]} hlines={c.K ? [{ y: c.K, label: 'K' }] : []} points={[{ x: 0, y: s.N_0, label: sf(s.N_0) }, ...(finite(t) ? [{ x: t, y: c.f(t), label: sf(c.f(t)) }] : [])]} xName="time" />;
}

const GROW = { key: 'r', name: 'r', label: 'Growth rate r', units: ['%', ''], signed: true };
const kit: TopicKit = {
  topic: {
    id: 'popGrowth',
    title: 'Population growth',
    khan: [khan('video', 'Exponential and logistic growth', 'https://www.khanacademy.org/science/ap-biology/ecology-ap/population-ecology-ap/v/exponential-and-logistic-growth-in-populations')],
    modes: [
      {
        id: 'exp', label: 'No limits', title: 'Exponential growth: N = N₀e^(rt)',
        fields: [box('N', 'Population later N', ''), box('N0', 'Population now N₀', '', { name: 'N_0' }), GROW, box('t', 'Time t', '')],
        finds: ['N', 't', 'r', 'N0'],
        round: { sigFigs: 4, plain: true },
        want: (c) => (c.find === 'r' || (c.si('r') ?? 0) > 0 ? ['T_2'] : []),
        labels: { T_2: 'Time to double' },
        equations: (c) => ['N = N_0*exp(r*t)', ...(c.find === 'r' || (c.si('r') ?? 0) > 0 ? ['T_2 = ln(2)/r'] : [])],
        check: (c) => notZero(['N0', 'The population now'])(c) ?? notZero(['r', 'The growth rate'])(c) ?? notZero(['t', 'The time'])(c) ?? (c.find === 't' && (c.si('N') ?? 0) > 0 && ((c.si('N')! > (c.si('N0') ?? 0)) !== ((c.si('r') ?? 0) > 0)) ? { error: (c.si('r') ?? 0) > 0 ? 'With a positive rate it should end up bigger than it started.' : 'With a negative rate it should end up smaller than it started.', field: 'N' } : null),
        verdict: (s) => (s.r > 0 ? 'The more there are, the faster it grows.' : 'It’s shrinking.'),
        assumptions: () => [TIME, 'Plenty of food and space for everyone.'],
        teach: { N: { teach: 'Every new member adds more members. Growth that feeds on itself like that is a power of **e**.', why: '$N_0 e^{rt}$.' }, t: { teach: 'The time is up in the power. Divide by N₀, then take **ln** to bring it down.', why: '$t = ln(N/N_0) / r$.' }, r: { teach: 'Divide by N₀, take **ln**, then divide by the time.', why: '$r = ln(N/N_0) / t$.' }, T_2: { teach: 'Doubling means $e^{rt} = 2$, so it takes ln 2 ÷ r, however many you start with.', why: 'ln 2 is about 0.693.' } },
        guide: () => ({ goal: 'Work out a population that grows with nothing holding it back.', idea: 'Each rabbit makes more rabbits, and **those** make more rabbits. So the growth speeds up all the time: a J-shaped curve.', plan: ['Multiply the rate by the time.', 'Raise e to that.', 'Multiply by the starting population.'], watch: ['5% is 0.05.', 'r and t need the same time unit.'], check: 'The rule of 70: it doubles about every 70 ÷ (percent) time units.' }),
      },
      {
        id: 'logistic', label: 'With a limit', title: 'Logistic growth, up to a carrying capacity',
        fields: [box('N', 'Population later N', ''), box('N0', 'Population now N₀', '', { name: 'N_0' }), box('K', 'Carrying capacity K', ''), GROW, box('t', 'Time t', '')],
        finds: ['N', 't'],
        round: { sigFigs: 4, plain: true },
        equations: (c) => ['A = (K - N_0)/N_0', c.find === 't' ? 't = ln(A*N/(K - N))/r' : 'N = K/(1 + A*exp(-r*t))'],
        labels: { A: 'How far below K it starts' },
        check: (c) => notZero(['N0', 'The population now'])(c) ?? notZero(['K', 'The carrying capacity'])(c) ?? notZero(['r', 'The growth rate'])(c) ?? (c.find === 't' && ((c.si('N') ?? 0) >= (c.si('K') ?? Infinity) || (c.si('N0') ?? 0) >= (c.si('K') ?? Infinity)) ? { error: 'It gets close to K but never quite reaches it, so keep both populations under K.', field: 'N' } : null),
        verdict: (s) => { const f = s.N / s.K; return !Number.isFinite(f) ? null : f > 1.001 ? 'It’s above K, so it’s falling back.' : f < 0.5 ? 'Under half of K, so growth is still speeding up.' : f < 0.95 ? 'Past half of K, so growth is slowing down.' : 'Almost full: it’s levelling off.'; },
        assumptions: () => [TIME, 'K stays the same the whole time.'],
        teach: { A: { teach: 'First see how much room there is, compared with how many there are now.', why: '$(K - N_0)/N_0$.' }, N: { teach: 'The $e^{-rt}$ part shrinks with time. Once it’s gone, all that’s left is **K**.', why: 'K over one plus the leftover bit.' }, t: { teach: 'Turn the equation round and take **ln** to bring the time down.', why: 'The same equation, solved for t.' } },
        guide: () => ({ goal: 'Work out a population that’s running out of room.', idea: 'It starts out exponential. Then food and space run short, so it slows down and levels off at the **carrying capacity**, K. The curve is an S.', plan: ['Find A = (K − N₀) ÷ N₀.', 'Put it in $N = K / (1 + A e^{-rt})$.'], watch: ['The minus sign in the power matters.', 'Growth is fastest at half of K, not at the start.'], check: 'If it starts under K, the answer should be under K too.' }),
      },
      {
        id: 'now', label: 'Speed now', title: 'How fast it’s growing right now: dN/dt',
        fields: [box('G', 'Growth speed dN/dt', '', { signed: true }), GROW, box('N', 'Population N', ''), box('K', 'Carrying capacity K', '', { when: (i) => i.c_lim === 'k' })],
        finds: ['G', 'r'],
        choices: [LIMIT],
        round: { sigFigs: 4, plain: true },
        equations: (c) => [limited(c) ? (c.find === 'r' ? 'r = G*K/(N*(K - N))' : 'G = r*N*(K - N)/K') : 'G = r*N'],
        check: (c) => notZero(['N', 'The population'])(c) ?? (limited(c) ? notZero(['K', 'The carrying capacity'])(c) : null),
        verdict: (s) => (Number.isFinite(s.G) ? (Math.abs(s.G) < 1e-9 ? 'It’s holding steady.' : s.G > 0 ? `About ${sf(s.G)} more each time unit, for now.` : `About ${sf(-s.G)} fewer each time unit.`) : null),
        assumptions: () => ['Births minus deaths are already in r.'],
        teach: { G: { teach: 'Each member adds r on average, so the whole group adds **r × N**. With a limit, multiply by the share of room that’s left.', why: 'Rate for each one, times how many there are.' } },
        guide: (r) => ({ goal: 'Find how fast the population is changing right now.', idea: 'More animals have more babies, so speed depends on size: $r N$. A limit adds a brake, $(K - N)/K$: the **share of room left**. Empty, it’s 1. Full, it’s 0.', plan: ['r × N.', ...(r.si.K ? ['Then × (K − N) ÷ K.'] : [])], watch: ['This is a speed, not a new population.'], check: 'At N = K, the growth should be 0.' }),
      },
      {
        id: 'births', label: 'Births & deaths', title: 'The growth rate from who comes and goes',
        fields: [box('N', 'Population N', ''), box('B', 'Births B', ''), box('D', 'Deaths D', ''), box('I', 'Moved in I', '', { blankMeans: '0' }), box('E', 'Moved out E', '', { blankMeans: '0' })],
        want: ['G', 'r'],
        main: ['r'],
        round: { sigFigs: 4, plain: true },
        labels: { r: 'Growth rate', G: 'Change' },
        out: { r: '%' },
        equations: ['G = B - D + I - E', 'r = G/N'],
        check: notZero(['N', 'The population']),
        verdict: (s) => (Number.isFinite(s.G) ? `It goes from ${sf(s.N)} to ${sf(s.N + s.G)}.` : null),
        assumptions: () => ['Everything is counted over the same stretch of time.'],
        teach: { G: { teach: 'Births and arrivals add. Deaths and departures take away.', why: 'In minus out.' }, r: { teach: 'The **per capita** rate is the change for each member, so you can compare big and small populations.', why: 'The change, over how many there were.' } },
        guide: () => ({ goal: 'Find how much, and how fast, the population changed.', idea: 'There are only four ways a population changes: **born, die, move in, move out**.', plan: ['Add who came, subtract who went.', 'Divide by the starting population.'], watch: ['Divide by the population at the start.'], check: 'More coming than going means a positive rate.' }),
      },
      {
        id: 'mark', label: 'Mark & recapture', title: 'Counting animals you can’t see all at once',
        fields: [box('N', 'Total population N', ''), box('M', 'Marked the first time M', ''), box('C', 'Caught the second time C', ''), box('R', 'Of those, marked R', '')],
        finds: ['N', 'M', 'R'],
        round: { sigFigs: 4, plain: true },
        equations: (c) => [c.find === 'N' ? 'N = M*C/R' : c.find === 'M' ? 'M = N*R/C' : 'R = M*C/N'],
        check: (c) => (c.find === 'N' ? notZero(['R', 'The number of marked ones you caught'])(c) ?? ((c.si('R') ?? 0) > Math.min(c.si('C') ?? Infinity, c.si('M') ?? Infinity) ? { error: 'You can’t catch more marked ones than you marked, or than you caught.', field: 'R' } : null) : notZero([c.find === 'M' ? 'C' : 'N', 'That number'])(c)),
        verdict: (s) => (Number.isFinite(s.R / s.C) ? `${sf((s.R / s.C) * 100)}% of the second catch had marks, so about that share of everyone does.` : null),
        assumptions: () => ['Nobody moved in or out, and the marks stayed on.', 'The marked ones mixed back in with the rest.'],
        teach: { N: { teach: 'The share with marks in your second catch should match the share in the **whole** population.', why: '$R / C = M / N$, solved for N.' } },
        guide: () => ({ goal: 'Estimate how many there are without counting them all.', idea: 'Mark some, let them mix, then catch another handful. If a tenth of the handful is marked, you marked about a tenth of **everyone**.', plan: ['Set the shares equal: $R / C = M / N$.', 'Solve for N.'], watch: ['C is everything you caught the second time, marked or not.'], check: 'N should be bigger than M and bigger than C.' }),
      },
    ],
  },
  examples: [
    { mode: 'exp', find: 'N', N0: '200', r: '4', t: '10' },
    { mode: 'exp', find: 't', N0: '50', N: '800', r: '12' },
    { mode: 'logistic', find: 'N', N0: '20', K: '500', r: '30', t: '12' },
    { mode: 'logistic', find: 't', N0: '100', N: '900', K: '1000', r: '25' },
    { mode: 'now', find: 'G', N: '150', K: '600', r: '20', c_lim: 'k' },
    { mode: 'births', N: '400', B: '60', D: '28', I: '5', E: '13' },
    { mode: 'mark', find: 'N', M: '50', C: '60', R: '12' },
  ],
  figure: (r) => <Picture r={r} />,
  series: (r) => {
    const c = curve(r);
    if (!c) return undefined;
    const s = r.si;
    const expr = r.mode.id === 'exp' ? `${s.N_0} * ${Math.exp(s.r)}^t` : `${s.K} / (1 + ${(s.K - s.N_0) / s.N_0} * ${Math.exp(-s.r)}^t)`;
    const ys = [c.f(0), c.f(c.end)];
    return [{ key: 'N', label: 'Population', symbol: 'N', expr, tmin: 0, tmax: c.end, first: true, range: [Math.min(...ys), Math.max(...ys)] }];
  },
};
export default kit;
