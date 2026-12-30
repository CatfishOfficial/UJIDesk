import { khan, type TopicKit } from '../kit';
import { Plot } from '../figures';
import type { Ctx, TopicOk } from '../../physics/topic';
import { np } from '../kit';

/** Exponential growth and decay, interest, half-life and doubling time, worked out by the formula engine. */

const PLAIN = [''];
const PCT = ['%', ''];
const grows = (c: Ctx) => c.choice('c_dir') !== 'decay';
const DIR = { key: 'c_dir', label: 'It', options: [{ id: 'growth', label: 'Grows' }, { id: 'decay', label: 'Shrinks' }] };
const pos = (key: string, what: string) => (c: Ctx) => (c.si(key) === 0 ? { error: `${what} can’t be 0.`, field: key } : null);

const EVERY = [
  { id: '1', label: 'Yearly' },
  { id: '2', label: 'Twice a year' },
  { id: '4', label: 'Quarterly' },
  { id: '12', label: 'Monthly' },
  { id: '52', label: 'Weekly' },
  { id: '365', label: 'Daily' },
];

function curveOf(r: TopicOk): { f: (t: number) => number; end: number; start: number; half?: number } | null {
  const s = r.si;
  const end = Math.max(s.t ?? 0, 0) || 1;
  switch (r.mode.id) {
    case 'growth': {
      const b = r.inputs.c_dir === 'decay' ? 1 - s.r : 1 + s.r;
      return { f: (t) => s.a * b ** t, end, start: s.a };
    }
    case 'compound':
      return { f: (t) => s.P * (1 + s.r / s.n) ** (s.n * t), end, start: s.P };
    case 'continuous':
      return { f: (t) => s.P * Math.exp(s.r * t), end, start: s.P };
    case 'half':
      return { f: (t) => s.N_0 * 0.5 ** (t / s.h), end: Math.max(end, s.h * 2), start: s.N_0, half: s.h };
    case 'double': {
      const b = 1 + s.r;
      return { f: (t) => b ** t, end: s.T * 2.2, start: 1, half: s.T };
    }
    default:
      return null;
  }
}

function Curve({ r }: { r: TopicOk }) {
  const c = curveOf(r);
  if (!c || ![c.end, c.start].every(Number.isFinite)) return null;
  const dbl = r.mode.id === 'double';
  const marks = c.half ? [0, 1, 2, 3].map((k) => k * c.half!).filter((t) => t <= c.end * 1.12) : [];
  const t = r.si.t;
  return (
    <Plot
      label="How it changes over time"
      x={[-c.end * 0.06, c.end * 1.15]}
      curves={[{ f: c.f, from: 0 }]}
      shade={[{ f: c.f, from: 0, to: t !== undefined && Number.isFinite(t) ? t : c.end }]}
      points={dbl || (c.half && marks.length > 1) ? marks.map((m, k) => ({ x: m, y: c.f(m), label: dbl ? `×${2 ** k}` : k === 0 ? 'all of it' : k === 1 ? 'half' : k === 2 ? 'a quarter' : 'an eighth' })) : [{ x: 0, y: c.start, label: np(Number(c.start.toPrecision(5))) }, ...(t !== undefined ? [{ x: t, y: c.f(t), label: np(Number(c.f(t).toPrecision(5))) }] : [])]}
      xName="time"
    />
  );
}

const TIME_NOTE = 'Use the same time unit as the rate: years with a yearly rate, months with a monthly one.';
const kit: TopicKit = {
  topic: {
    id: 'expModels',
    title: 'Exponential models',
    khan: [khan('unit', 'Exponential growth & decay', 'https://www.khanacademy.org/math/algebra/x2f8bb11595b61c86:exponential-growth-decay')],
    modes: [
      {
        id: 'growth', label: 'Growth', title: 'Something that changes by the same percent each time',
        fields: [
          { key: 'y', name: 'y', label: 'Final amount y', units: PLAIN },
          { key: 'a', name: 'a', label: 'Starting amount a', units: PLAIN },
          { key: 'r', name: 'r', label: 'Rate r', units: PCT },
          { key: 't', name: 't', label: 'Time t', units: PLAIN },
        ],
        finds: ['y', 't', 'r', 'a'],
        choices: [DIR],
        round: { sigFigs: 5, plain: true },
        equations: (c) => [grows(c) ? 'y = a*(1 + r)^t' : 'y = a*(1 - r)^t'],
        check: (c) => pos('a', 'The starting amount')(c) ?? (!grows(c) && (c.si('r') ?? 0) >= 1 ? { error: 'It can’t shrink by 100% or more each time.', field: 'r' } : c.find === 't' || c.find === 'r' ? (() => { const [a, y] = [c.si('a'), c.si('y')]; return a !== null && y !== null && a !== y && y > a !== grows(c) ? { error: grows(c) ? 'It ends smaller than it starts, so switch to Shrinks.' : 'It ends bigger than it starts, so switch to Grows.', field: 'y' } : null; })() : null),
        verdict: (s, c) => (Number.isFinite(s.r) ? `Each time, it’s multiplied by ${np(grows(c) ? 1 + s.r : 1 - s.r)}.` : null),
        assumptions: () => [TIME_NOTE],
        teach: { y: { teach: 'Growing by 6% means keeping 100% and adding 6%: **multiply by 1.06**. Do that t times.', why: '$a(1 + r)^t$: start, times the multiplier, once per time.' }, t: { teach: 'The time is up in the power. To bring it down, use a **logarithm**.', why: 'Divide by a, take ln of both sides, then divide.' } },
        guide: (r) => ({ goal: 'Work out something that changes by the same percent over and over.', idea: 'Adding the same amount each time gives a line. Changing by the same **percent** each time gives a curve that bends: $y = a(1 + r)^t$ for growth, $y = a(1 - r)^t$ for decay.', plan: ['Turn the percent into a multiplier: 6% growth is ×1.06, 6% decay is ×0.94.', 'Raise it to the number of times it happens.', 'Multiply by the start.'], watch: ['15% off means ×0.85, not ×0.15.', 'Percents don’t add: +10% twice is +21%.'], check: `Do the first step or two by hand: from ${np(r.si.a)}, one step gives ${np(r.si.a * (r.inputs.c_dir === 'decay' ? 1 - r.si.r : 1 + r.si.r))}.` }),
      },
      {
        id: 'compound', label: 'Interest', title: 'Compound interest',
        fields: [
          { key: 'A', name: 'A', label: 'Balance A', units: PLAIN },
          { key: 'P', name: 'P', label: 'Deposit P', units: PLAIN },
          { key: 'r', name: 'r', label: 'Yearly rate r', units: PCT },
          { key: 't', name: 't', label: 'Years t', units: PLAIN },
        ],
        finds: ['A', 'P', 't', 'r'],
        want: (c) => (c.find === 'A' || c.find === 'P' ? ['I'] : []),
        choices: [{ key: 'c_n', label: 'Interest added', options: EVERY }],
        round: { decimals: 2, plain: true },
        labels: { I: 'Interest earned' },
        equations: (c) => [`n = ${c.choice('c_n') || '1'}`, 'A = P*(1 + r/n)^(n*t)', ...(c.find === 'A' || c.find === 'P' ? ['I = A - P'] : [])],
        check: (c) => pos('P', 'The amount put in')(c) ?? pos('r', 'The rate')(c) ?? (['t', 'r'].includes(c.find ?? '') && (c.si('A') ?? 1) <= (c.si('P') ?? 0) ? { error: 'The balance should be more than what was put in.', field: 'A' } : null),
        assumptions: () => ['No money goes in or out along the way.'],
        teach: { A: { teach: 'Each time interest is added, you get a slice of the yearly rate: $r / n$. It happens $n t$ times.', why: 'Every slice earns interest on the slices before it.' } },
        guide: () => ({ goal: 'Work out what savings (or a loan) grow to.', idea: '**Compound** interest earns interest on its own interest. With $n$ payments a year, each adds $r / n$, and there are $n t$ of them: $A = P(1 + r / n)^{nt}$.', plan: ['Write the rate as a decimal.', 'Divide it by how often interest is added.', 'Count the payments: times a year × years.', 'Put it all in.'], watch: ['5% is 0.05, not 5.', 'Monthly means n = 12.'], check: 'Simple interest, P × r × t, should come out a bit less than the interest you got.' }),
      },
      {
        id: 'continuous', label: 'Continuous', title: 'Growth that never stops to be counted: A = Pe^(rt)',
        fields: [
          { key: 'A', name: 'A', label: 'Final amount A', units: PLAIN },
          { key: 'P', name: 'P', label: 'Starting amount P', units: PLAIN },
          { key: 'r', name: 'r', label: 'Rate r', units: PCT, signed: true },
          { key: 't', name: 't', label: 'Time t', units: PLAIN },
        ],
        finds: ['A', 't', 'r', 'P'],
        round: { sigFigs: 5, plain: true },
        equations: ['A = P*exp(r*t)'],
        check: (c) => pos('P', 'The starting amount')(c) ?? pos('r', 'The rate')(c),
        assumptions: () => [TIME_NOTE, 'A negative rate means it shrinks.'],
        teach: { A: { teach: 'Adding interest every instant, instead of every month, turns the multiplier into a power of **e** (about 2.718).', why: '$P e^{rt}$.' } },
        guide: () => ({ goal: 'Work out something that grows (or shrinks) all the time, not in steps.', idea: 'Add interest yearly, monthly, daily, every second… the answer settles down to $A = P e^{rt}$. The number **e** ≈ 2.718 is what 100% growth turns into when it never pauses.', plan: ['Multiply the rate by the time.', 'Raise e to that.', 'Multiply by the start.'], watch: ['The rate goes in as a decimal.', 'To find the time or rate, use ln, which undoes e.'], check: 'Compound daily on the Interest tab: it should be almost the same.' }),
      },
      {
        id: 'half', label: 'Half-life', title: 'Something that halves again and again',
        fields: [
          { key: 'N', name: 'N', label: 'Amount left N', units: PLAIN },
          { key: 'N0', name: 'N_0', label: 'Starting amount N₀', units: PLAIN },
          { key: 'h', name: 'h', label: 'Half-life h', units: PLAIN },
          { key: 't', name: 't', label: 'Time t', units: PLAIN },
        ],
        finds: ['N', 't', 'h', 'N0'],
        round: { sigFigs: 4, plain: true },
        equations: ['N = N_0*(1/2)^(t/h)'],
        check: (c) => pos('h', 'The half-life')(c) ?? pos('N0', 'The starting amount')(c) ?? pos('N', 'The amount left')(c) ?? (['t', 'h'].includes(c.find ?? '') && (c.si('N') ?? 0) >= (c.si('N0') ?? Infinity) ? { error: 'There should be less left than you started with.', field: 'N' } : null),
        verdict: (s) => (s.h && Number.isFinite(s.t) ? `That’s ${np(Number((s.t / s.h).toPrecision(3)))} half-lives.` : null),
        assumptions: () => ['Use the same time unit for the half-life and the time.'],
        teach: { N: { teach: 'Count how many half-lives fit in the time: $t / h$. Cut the amount in half that many times.', why: 'Each half-life multiplies by ½.' } },
        guide: () => ({ goal: 'Work out how much is left, or how long it took.', idea: 'A **half-life** is the time for half to go. After 2 half-lives a quarter is left, after 3 an eighth: $N = N_0(1/2)^{t/h}$.', plan: ['How many half-lives? $t / h$.', 'Halve the start that many times.'], watch: ['After two half-lives there’s a quarter left, not none.', 'Same time unit top and bottom.'], check: 'Count it out by halving: 80, 40, 20, 10…' }),
      },
      {
        id: 'double', label: 'Doubling', title: 'How long it takes to double',
        fields: [
          { key: 'T', name: 'T', label: 'Doubling time T', units: PLAIN },
          { key: 'r', name: 'r', label: 'Growth rate r', units: PCT },
        ],
        finds: ['T', 'r'],
        round: { sigFigs: 4, plain: true },
        equations: ['2 = (1 + r)^T'],
        check: (c) => pos('r', 'The rate')(c) ?? pos('T', 'The doubling time')(c),
        verdict: (s) => `The rule of 70 guesses ${np(Number((70 / (s.r * 100)).toPrecision(3)))}: just 70 ÷ the percent.`,
        assumptions: () => ['The time comes out in the rate’s unit: years for a yearly rate.'],
        teach: { T: { teach: 'Doubling means the multiplier has reached 2: $(1 + r)^T = 2$. Take ln of both sides to bring T down.', why: '$T = ln 2 / ln(1 + r)$. The starting amount doesn’t matter.' } },
        guide: () => ({ goal: 'Find how long something takes to double (or the rate that does it).', idea: 'The starting amount doesn’t matter: 100 → 200 takes as long as 5 → 10. So solve $(1 + r)^T = 2$.', plan: ['Write $(1 + r)^T = 2$.', 'Take ln of both sides.', 'Divide.'], watch: ['The rule of 70 is a good guess for small rates only.'], check: 'Raise (1 + r) to your answer: it should be 2.' }),
      },
    ],
  },
  examples: [
    { mode: 'growth', find: 'y', a: '500', r: '6', t: '10' },
    { mode: 'growth', find: 't', a: '24000', y: '10000', r: '15', c_dir: 'decay' },
    { mode: 'compound', find: 'A', P: '1000', r: '5', t: '3', c_n: '12' },
    { mode: 'compound', find: 't', P: '2000', A: '3000', r: '4', c_n: '4' },
    { mode: 'continuous', find: 'A', P: '1500', r: '4.2', t: '6' },
    { mode: 'half', find: 'N', N0: '80', h: '5', t: '15' },
    { mode: 'half', find: 't', N0: '100', N: '12.5', h: '5730' },
    { mode: 'double', find: 'T', r: '7' },
  ],
  figure: (r) => <Curve r={r} />,
  series: (r) => {
    const c = curveOf(r);
    if (!c) return undefined;
    const s = r.si;
    const base = r.mode.id === 'growth' ? (r.inputs.c_dir === 'decay' ? 1 - s.r : 1 + s.r) : r.mode.id === 'compound' ? (1 + s.r / s.n) ** s.n : r.mode.id === 'continuous' ? Math.exp(s.r) : r.mode.id === 'half' ? 0.5 ** (1 / s.h) : 1 + s.r;
    return [{ key: 'amount', label: 'Amount', symbol: 'y', expr: `${c.start} * ${base}^t`, tmin: 0, tmax: c.end, first: true, range: [Math.min(c.start, c.f(c.end)), Math.max(c.start, c.f(c.end))] }];
  },
};
export default kit;
