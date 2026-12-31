import { meanAndSD, yesOutOf } from '../../links/sets';
import type { Thing } from '../../links/things';
import { useState } from 'react';
import type { Markup } from '../../math/markup';
import { askNum, askPick, choiceOf, fail, has, int, khan, n, np, num, stepList, type Inputs, type KitDef, type KitField, type KitOk } from '../kit';
import { Plot } from '../figures';
import { Wave } from '../toys';
import { normCdf, normPdf, tCdf, tPdf } from './dist';
import { P4, pct, welch } from './confidence';
import { plain } from './geo';

/** Hypothesis tests: is a difference real, or just luck? One or two groups, proportions or means. */

type Choice = Extract<KitField, { kind: 'choice' }>;
type Tail = 'ne' | 'gt' | 'lt';
const TAIL: Choice = { kind: 'choice', key: 'c_tail', label: 'You think it’s really', options: [{ id: 'ne', label: 'different (≠)' }, { id: 'gt', label: 'more (>)' }, { id: 'lt', label: 'less (<)' }] };
const ALPHA: KitField = { kind: 'num', key: 'al', label: 'Significance α', placeholder: '0.05', optional: true };
const SIGN = { ne: '≠', gt: '>', lt: '<' } as const;
const S3 = (v: number) => n(Number(v.toFixed(3)));
const pv = (p: number): Markup => (p < 0.0001 ? n(p, 2, 1e-300) : String(Number(p.toFixed(4))));

/** The curve if nothing is going on, with the tail past the result shaded. Slide the result. */
function Tails({ stat, df, tail, al }: { stat: number; df?: number; tail: Tail; al: number }) {
  const [v, set] = useState(stat);
  const [pdf, cdf] = df === undefined ? [normPdf, normCdf] : [(z: number) => tPdf(z, df), (z: number) => tCdf(z, df)];
  const R = Math.max(4, Math.min(8, Math.abs(stat) * 1.15));
  const p = tail === 'gt' ? 1 - cdf(v) : tail === 'lt' ? cdf(v) : 2 * (1 - cdf(Math.abs(v)));
  const a = Math.abs(v);
  const s = df === undefined ? 'z' : 't';
  return (
    <div className="kit-live">
      <Plot label={`The curve, with ${np(Number((p * 100).toFixed(2)))}% shaded`} x={[-R, R]} y={[-0.05, 0.44]} h={160} yAxis={false} curves={[{ f: pdf }]} shade={tail === 'gt' ? [{ f: pdf, from: v, to: R, tone: 'coral' }] : tail === 'lt' ? [{ f: pdf, from: -R, to: v, tone: 'coral' }] : [{ f: pdf, from: -R, to: -a, tone: 'coral' }, { f: pdf, from: a, to: R, tone: 'coral' }]} points={[{ x: Math.max(-R, Math.min(R, v)), y: 0, label: `${s} = ${np(Number(v.toFixed(2)))}`, tone: 'coral' }]} />
      <Wave label="Slide the result" value={v} min={-R} max={R} step={0.05} onChange={(q) => set(Number(q.toFixed(3)))} format={(q) => `${s} = ${np(Number(q.toFixed(2)))}`} tone="coral" />
      <p className="kit-note">{`The shaded part is the p-value: ${plain(pv(p))}. ${p < al ? 'That’s rarer than α, so it’s hard to blame on luck.' : 'That happens by luck often enough.'}`}</p>
    </div>
  );
}

interface Test { things: Thing[]; i: Inputs; h0: Markup; ha: Markup; stat: number; statM: Markup; statF: Markup; se: number; seF: Markup; df?: number; label: string; checks: Markup; checkNote: string; claim: string; none: string; asks0: KitOk['asks']; pre?: (add: ReturnType<typeof stepList>['add']) => void; seNote: string }
function run(o: Test): KitOk {
  const tail = choiceOf(TAIL, o.i) as Tail;
  const al = has(o.i, 'al') ? pct(o.i, 'al', 'α') : 0.05;
  if (al <= 0 || al >= 1) fail('α should be between 0 and 1, like 0.05.', 'al');
  const cdf = (z: number) => (o.df === undefined ? normCdf(z) : tCdf(z, o.df));
  const p = tail === 'gt' ? cdf(-o.stat) : tail === 'lt' ? cdf(o.stat) : 2 * cdf(-Math.abs(o.stat));
  const s = o.df === undefined ? 'z' : 't';
  const yes = p < al;
  const { steps, add } = stepList();
  add('Say what you’re testing', `H_0: ${o.h0},   H_a: ${o.ha}`, 'H₀ says nothing’s going on. Hₐ is what you suspect.', 'hyp');
  add('Is the sample good enough?', o.checks, o.checkNote);
  o.pre?.(add);
  add('Standard error', `SE = ${o.seF} ≈ ${P4(o.se)}`, o.seNote, 'se');
  add('How far off is the result?', `${s} = ${o.statF} ≈ ${S3(o.stat)}`, 'In standard errors. Past about 2 is starting to look odd.', 'stat');
  const side: Markup = tail === 'gt' ? `P(${s} > ${S3(o.stat)})` : tail === 'lt' ? `P(${s} < ${S3(o.stat)})` : `2 · P(${s} > ${S3(Math.abs(o.stat))})`;
  add('p-value', `p = ${side} ≈ ${pv(p)}`, `If nothing’s going on, you’d see something this far off ${p < 0.0001 ? 'almost never' : `about ${np(Number((p * 100).toPrecision(2)))}% of the time`}.`, 'p');
  add('Decide', `${pv(p)} ${yes ? '<' : '≥'} ${n(al)}  →  ${yes ? '"reject" H_0' : '"don’t reject" H_0'}`, yes ? 'Too rare to be luck.' : 'It could easily be luck. That doesn’t prove H₀, it just means there isn’t enough evidence.', 'end');
  const answer: Markup = `${s} ≈ ${S3(o.stat)},  p ≈ ${pv(p)}`;
  return {
    ok: true, answer, answerPlain: plain(answer), answerSize: 'xl', steps, label: o.label, caption: yes ? `Reject H₀. There’s good evidence that ${o.claim}.` : `Don’t reject H₀. There isn’t enough evidence that ${o.claim}.`,
    details: [{ label: 'Decision at α', value: `${yes ? '"reject" H_0' : '"don’t reject" H_0'} "at" ${n(al)}` }, { label: 'Standard error', value: P4(o.se) }, ...(o.df !== undefined ? [{ label: 'Degrees of freedom', value: n(Number(o.df.toFixed(2))) }] : [])],
    figure: <Tails key={`${o.stat}${tail}${o.df}`} stat={o.stat} df={o.df} tail={tail} al={al} />,
    things: o.things,
    quantities: [{ key: 'stat', label: 'Test statistic', symbol: s, value: o.stat }, { key: 'p', label: 'p-value', symbol: 'p', value: p }],
    asks: [
      ...o.asks0,
      askPick({ id: 'hyp', teach: 'Start by assuming **nothing’s going on**. That’s the null hypothesis, H₀. Then see how surprising the data would be.', prompt: 'Which one is H₀?', options: [plain(o.h0), plain(o.ha)], why: 'H₀ always has the equals sign.', after: `H_0: ${o.h0},   H_a: ${o.ha}` }),
      askNum({ id: 'se', teach: 'Results bounce around by luck. The standard error is the usual size of that bounce.', prompt: 'What’s the standard error?', context: `SE = ${o.seF}`, answer: o.se, why: 'Inside of the root first.', after: `SE ≈ ${P4(o.se)}` }),
      askNum({ id: 'stat', teach: 'Now measure how far the result is from H₀, in standard errors.', prompt: `What’s ${s}?`, context: `${s} = ${o.statF}`, answer: o.stat, slip: [[-o.stat, 'Sample minus claim, in that order.']], why: 'Difference divided by the standard error.', after: `${s} ≈ ${S3(o.stat)}` }),
      askNum({ id: 'p', teach: `The **p-value** is the chance of a result at least this far off, if H₀ is true.${tail === 'ne' ? ' “Different” could go either way, so count **both** tails.' : ' You only care about one side, so count **one** tail.'}`, prompt: 'What’s the p-value?', answer: p, noise: 0, zero: true, places: 3, slip: tail === 'ne' ? [[p / 2, 'That’s one tail. “Different” means either side, so double it.']] : [[1 - p, 'That’s the other side of the curve.']], why: `${s === 'z' ? 'normalcdf' : 'tcdf'} from the result out to the end${tail === 'ne' ? ', doubled' : ''}.`, after: `p ≈ ${pv(p)}` }),
      askPick({ id: 'end', teach: `Compare it with α = ${np(al)}. Smaller means it’s too rare to be luck.`, prompt: 'So what do you decide?', options: yes ? ['Reject H₀', 'Don’t reject H₀', 'H₀ is proven'] : ['Don’t reject H₀', 'Reject H₀', 'H₀ is proven'], why: yes ? 'p is below α.' : 'p isn’t below α. You never “prove” H₀.', after: `${pv(p)} ${yes ? '<' : '≥'} ${n(al)}` }),
    ],
    guide: { goal: 'Decide if a difference is real, or just luck.', idea: 'It works like a trial. H₀ is **innocent until proven guilty**. If the evidence would be really unlikely for an innocent H₀, you reject it.', plan: ['Write H₀ and Hₐ.', 'Standard error.', `${s} = difference ÷ SE.`, 'p-value.', 'Compare with α.'], watch: ['A big p-value doesn’t prove H₀. It just doesn’t rule it out.', 'The p-value is **not** the chance that H₀ is true.', `Say it in words at the end: whether ${o.claim}.`], check: 'A result close to H₀ should have a big p-value.' },
  };
}

function oneProp(i: Inputs): KitOk {
  const p0 = pct(i, 'p0', 'the claimed proportion');
  if (p0 <= 0 || p0 >= 1) fail('The claim has to be between 0 and 1.', 'p0');
  const N = num(i, 'n', 'the sample size', { int: true, min: 1 });
  const x = num(i, 'x', 'how many said yes', { int: true, min: 0 });
  if (x > N) fail('That’s more than the whole sample.', 'x');
  const tail = choiceOf(TAIL, i) as Tail;
  const p = x / N;
  const se = Math.sqrt((p0 * (1 - p0)) / N);
  const least = Math.min(N * p0, N * (1 - p0));
  return run({ things: [yesOutOf(x, N)], i, h0: `p = ${n(p0)}`, ha: `p ${SIGN[tail]} ${n(p0)}`, stat: (p - p0) / se, statM: '', statF: `{p̂ - p_0/SE} = {${P4(p)} - ${n(p0)}/${P4(se)}}`, se, seF: `√{{p_0(1 - p_0)/n}} = √{{${n(p0)} · ${n(1 - p0)}/${n(N)}}}`, seNote: 'Use the claimed p here, because we’re pretending H₀ is true.', label: `Testing ${np(x)} out of ${np(N)} against ${np(p0)}`, checks: `np_0 = ${n(N * p0)},   n(1 - p_0) = ${n(N * (1 - p0))}`, checkNote: least >= 10 ? 'Both are at least 10, so the normal curve fits.' : 'One is under 10, so take this as a rough answer.', claim: `the real proportion ${tail === 'ne' ? 'isn’t' : tail === 'gt' ? 'is more than' : 'is less than'} ${np(p0)}`, none: '', pre: (add) => add('The sample’s proportion', `p̂ = {${n(x)}/${n(N)}} ≈ ${P4(p)}`, undefined, 'est'), asks0: [askNum({ id: 'est', teach: 'First, what did the sample actually show?', prompt: 'What’s p̂?', answer: p, why: `${np(x)} ÷ ${np(N)}`, after: `p̂ ≈ ${P4(p)}` })] });
}
const SD: Choice = { kind: 'choice', key: 'c_sd', label: 'The standard deviation is', options: [{ id: 's', label: 'from the sample (t)' }, { id: 'o', label: 'known for everyone (z)' }] };
function oneMean(i: Inputs): KitOk {
  const m0 = num(i, 'm0', 'the claimed mean');
  const [m, s, N] = [num(i, 'm', 'the sample’s mean'), num(i, 's', 'the standard deviation', { above: 0 }), num(i, 'n', 'the sample size', { int: true, min: 2 })];
  const t = choiceOf(SD, i) === 's';
  const tail = choiceOf(TAIL, i) as Tail;
  const se = s / Math.sqrt(N);
  return run({ things: [meanAndSD(m, s, N, t)], i, h0: `μ = ${n(m0)}`, ha: `μ ${SIGN[tail]} ${n(m0)}`, stat: (m - m0) / se, statM: '', statF: `{x̄ - μ_0/SE} = {${n(m)} - ${m0 < 0 ? `(${n(m0)})` : n(m0)}/${P4(se)}}`, se, seF: `{${t ? 's' : 'σ'}/√{n}} = {${n(s)}/√{${n(N)}}}`, seNote: 'Averages bounce around less than single values do.', df: t ? N - 1 : undefined, label: `Testing a mean of ${np(m)} against ${np(m0)}`, checks: `n = ${n(N)}`, checkNote: N >= 30 ? 'At least 30, so the averages follow a bell curve.' : 'Under 30, so the data itself needs to be roughly bell-shaped.', claim: `the real mean ${tail === 'ne' ? 'isn’t' : tail === 'gt' ? 'is more than' : 'is less than'} ${np(m0)}`, none: '', asks0: [] });
}
const KIND: Choice = { kind: 'choice', key: 'c_two', label: 'Compare', options: [{ id: 'p', label: 'two proportions' }, { id: 'm', label: 'two means' }] };
function two(i: Inputs): KitOk {
  const tail = choiceOf(TAIL, i) as Tail;
  const word = tail === 'ne' ? 'the two groups are really different' : tail === 'gt' ? 'the first group is really higher' : 'the first group is really lower';
  if (choiceOf(KIND, i) === 'p') {
    const [x1, n1, x2, n2] = [num(i, 'x1', 'the first count', { int: true, min: 0 }), num(i, 'n1', 'the first sample size', { int: true, min: 1 }), num(i, 'x2', 'the second count', { int: true, min: 0 }), num(i, 'n2', 'the second sample size', { int: true, min: 1 })];
    if (x1 > n1) fail('That’s more than the whole first sample.', 'x1');
    if (x2 > n2) fail('That’s more than the whole second sample.', 'x2');
    const [p, q, c] = [x1 / n1, x2 / n2, (x1 + x2) / (n1 + n2)];
    const se = Math.sqrt(c * (1 - c) * (1 / n1 + 1 / n2));
    if (se === 0) fail('With all or none in both groups, there’s nothing to compare.', 'x1');
    const least = Math.min(n1 * c, n1 * (1 - c), n2 * c, n2 * (1 - c));
    return run({ things: [yesOutOf(x1, n1, 'First group', 'g1'), yesOutOf(x2, n2, 'Second group', 'g2')], i, h0: 'p_1 = p_2', ha: `p_1 ${SIGN[tail]} p_2`, stat: (p - q) / se, statM: '', statF: `{p̂_1 - p̂_2/SE} = {${P4(p)} - ${P4(q)}/${P4(se)}}`, se, seF: `√{${P4(c)} · ${P4(1 - c)}({1/${n(n1)}} + {1/${n(n2)}})}`, seNote: 'H₀ says both groups are the same, so pool them into one proportion.', label: `Comparing ${np(x1)}/${np(n1)} with ${np(x2)}/${np(n2)}`, checks: `"smallest expected count" ${n(Number(least.toFixed(1)))}`, checkNote: least >= 10 ? 'At least 10, so the normal curve fits.' : 'Under 10, so take this as a rough answer.', claim: word, none: '', pre: (add) => { add('Each proportion', `p̂_1 ≈ ${P4(p)},   p̂_2 ≈ ${P4(q)}`); add('Pool them', `p̂ = {${n(x1)} + ${n(x2)}/${n(n1)} + ${n(n2)}} ≈ ${P4(c)}`, 'If H₀ is true there’s really only one proportion, so use everybody.', 'pool'); }, asks0: [askNum({ id: 'pool', teach: 'H₀ says the groups are the same. So mix them together and find **one** proportion.', prompt: 'What’s the pooled proportion?', answer: c, slip: [[(p + q) / 2, 'Don’t average the two. Add the counts, then divide by everybody.']], why: 'All the “yes” over everybody.', after: `p̂ ≈ ${P4(c)}` })] });
  }
  const [m1, s1, n1] = [num(i, 'm1', 'the first mean'), num(i, 's1', 'the first standard deviation', { above: 0 }), num(i, 'n1', 'the first sample size', { int: true, min: 2 })];
  const [m2, s2, n2] = [num(i, 'm2', 'the second mean'), num(i, 's2', 'the second standard deviation', { above: 0 }), num(i, 'n2', 'the second sample size', { int: true, min: 2 })];
  const se = Math.sqrt(s1 ** 2 / n1 + s2 ** 2 / n2);
  return run({ things: [meanAndSD(m1, s1, n1, true, 'First group', 'g1'), meanAndSD(m2, s2, n2, true, 'Second group', 'g2')], i, h0: 'μ_1 = μ_2', ha: `μ_1 ${SIGN[tail]} μ_2`, stat: (m1 - m2) / se, statM: '', statF: `{x̄_1 - x̄_2/SE} = {${n(m1)} - ${m2 < 0 ? `(${n(m2)})` : n(m2)}/${P4(se)}}`, se, seF: `√{{${n(s1)}^2/${n(n1)}} + {${n(s2)}^2/${n(n2)}}}`, seNote: 'Both samples bounce around, so both add to it.', df: welch(s1, n1, s2, n2), label: `Comparing means ${np(m1)} and ${np(m2)}`, checks: `n_1 = ${n(n1)},   n_2 = ${n(n2)}`, checkNote: Math.min(n1, n2) >= 30 ? 'Both are at least 30, so the averages follow a bell curve.' : 'One is under 30, so the data needs to be roughly bell-shaped.', claim: word, none: '', asks0: [] });
}

const kit: KitDef = {
  modes: [
    { id: 'prop', label: 'Proportion', title: 'Is a percent what they say it is?', solve: oneProp, fields: [TAIL, { kind: 'num', key: 'p0', label: 'The claim, p₀' }, { kind: 'num', key: 'x', label: 'How many “yes”' }, { kind: 'num', key: 'n', label: 'Out of' }, ALPHA], examples: [{ p0: '0.5', x: '60', n: '100' }, { p0: '0.3', x: '80', n: '220', c_tail: 'gt' }, { p0: '0.9', x: '170', n: '200', c_tail: 'lt', al: '0.01' }], make: (r) => { const N = 20 * int(r, 4, 20); const p = int(r, 2, 8) / 10; return { p0: String(p), n: String(N), x: String(Math.max(1, Math.min(N - 1, Math.round(N * p + int(r, -3, 3) * Math.sqrt(N * p * (1 - p)) * 0.9)))), al: '0.05' }; } },
    { id: 'mean', label: 'Mean', title: 'Is an average what they say it is?', solve: oneMean, fields: [TAIL, SD, { kind: 'num', key: 'm0', label: 'The claim, μ₀' }, { kind: 'num', key: 'm', label: 'Sample mean' }, { kind: 'num', key: 's', label: 'Standard deviation' }, { kind: 'num', key: 'n', label: 'Sample size' }, ALPHA], examples: [{ m0: '100', m: '104', s: '12', n: '36' }, { m0: '8', m: '7.6', s: '1.1', n: '25', c_tail: 'lt' }, { m0: '500', m: '520', s: '100', n: '100', c_sd: 'o', c_tail: 'gt' }], make: (r) => { const [m, s, N] = [int(r, 50, 150), int(r, 5, 18), int(r, 16, 60)]; return { m0: String(m), m: String(Number((m + (int(r, -30, 30) / 10) * (s / Math.sqrt(N))).toFixed(1))), s: String(s), n: String(N), al: '0.05' }; } },
    { id: 'two', label: 'Two groups', title: 'Are two groups really different?', solve: two, fields: (i) => (choiceOf(KIND, i) === 'p' ? [KIND, TAIL, { kind: 'num', key: 'x1', label: 'First: “yes”' }, { kind: 'num', key: 'n1', label: 'out of' }, { kind: 'num', key: 'x2', label: 'Second: “yes”' }, { kind: 'num', key: 'n2', label: 'out of' }, ALPHA] : [KIND, TAIL, { kind: 'num', key: 'm1', label: 'First mean' }, { kind: 'num', key: 'm2', label: 'Second mean' }, { kind: 'num', key: 's1', label: 'First SD' }, { kind: 'num', key: 's2', label: 'Second SD' }, { kind: 'num', key: 'n1', label: 'First sample size' }, { kind: 'num', key: 'n2', label: 'Second sample size' }, ALPHA]), examples: [{ x1: '90', n1: '150', x2: '70', n2: '140' }, { m1: '82', s1: '9', n1: '32', m2: '77', s2: '11', n2: '35', c_two: 'm' }], make: (r, c): Inputs => (c.c_two === 'm' ? { m1: String(int(r, 70, 90)), s1: String(int(r, 5, 12)), n1: String(int(r, 20, 50)), m2: String(int(r, 68, 88)), s2: String(int(r, 5, 12)), n2: String(int(r, 20, 50)) } : { x1: String(int(r, 40, 90)), n1: String(int(r, 110, 180)), x2: String(int(r, 40, 90)), n2: String(int(r, 110, 180)) }) },
  ],
  khan: [khan('unit', 'AP Statistics: proportions', 'https://www.khanacademy.org/math/ap-statistics/xfb5d8e68:inference-for-categorical-data-proportions'), khan('unit', 'AP Statistics: means', 'https://www.khanacademy.org/math/ap-statistics/xfb5d8e68:inference-for-quantitative-data-means')],
};
export default kit;
