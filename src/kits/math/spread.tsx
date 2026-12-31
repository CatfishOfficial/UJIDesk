import type { Markup } from '../../math/markup';
import type { Rational } from '../../math/rational';
import { parseNumberList } from '../../math/surd';
import { askNum, askPick, choiceOf, eqn, fail, int, khan, n, np, stepList, text, type Inputs, type KitDef, type KitField, type KitOk } from '../kit';
import { niceStep } from '../../components/tools/figures';
import { tick } from '../figures';
import { R, neatR, plain } from './geo';
import { dataList, meanAndSD } from '../../links/sets';
import type { Thing } from '../../links/things';
import { bestFitMode } from './bestFit';

/** How spread out data is: the five-number summary, box plots, outliers and standard deviation. And the line through points (bestFit.tsx). */

const LIST: KitField = { kind: 'expr', key: 'list', label: 'Your data', placeholder: '12, 15, 11, 20, 18, 14, 35', wants: 'list' };
function data(i: Inputs, least = 4): Rational[] {
  const p = parseNumberList(text(i, 'list', 'Type some numbers, separated by commas.'));
  if (!p.ok) return fail(p.error, 'list');
  if (p.values.length < least) fail(`UJI needs at least ${least} numbers for this.`, 'list');
  if (p.values.length > 500) fail('Up to 500 numbers at a time.', 'list');
  return p.values;
}
/** The numbers, and what they come down to. */
const shares = (v: Rational[], sample = true): Thing[] => {
  const x = v.map((q) => q.toNumber());
  const mean = x.reduce((a, b) => a + b, 0) / x.length;
  return [dataList('data', 'The data', [['The data', x]]), meanAndSD(mean, Math.sqrt(x.reduce((a, b) => a + (b - mean) ** 2, 0) / (sample ? x.length - 1 : x.length)), x.length, sample)];
};
const sorted = (v: Rational[]) => [...v].sort((a, b) => a.sub(b).sign());
const show = (v: Rational[]): Markup => (v.length <= 16 ? v.map(neatR).join(', ') : `${v.slice(0, 7).map(neatR).join(', ')}, …, ${v.slice(-4).map(neatR).join(', ')}`);
const mid = (v: Rational[]) => (v.length % 2 ? v[(v.length - 1) / 2] : v[v.length / 2 - 1].add(v[v.length / 2]).div(R(2)));

export function fiveNumbers(values: Rational[]) {
  const s = sorted(values);
  const h = Math.floor(s.length / 2);
  // The middle value belongs to neither half (what US textbooks and the TI-84 do).
  return { s, low: s.slice(0, h), high: s.slice(s.length - h), min: s[0], q1: mid(s.slice(0, h)), med: mid(s), q3: mid(s.slice(s.length - h)), max: s[s.length - 1] };
}

function BoxPlot({ f, out, fences }: { f: ReturnType<typeof fiveNumbers>; out: Rational[]; fences: [number, number] }) {
  const W = 340;
  const [lo, hi] = [f.min.toNumber(), f.max.toNumber()];
  const pad = (hi - lo || 2) * 0.08;
  const X = (v: number) => 14 + ((v - lo + pad) / (hi - lo + 2 * pad || 1)) * (W - 28);
  const inside = f.s.map((v) => v.toNumber()).filter((v) => v >= fences[0] && v <= fences[1]);
  const [a, b] = [Math.min(...inside), Math.max(...inside)];
  const [q1, m, q3] = [f.q1, f.med, f.q3].map((v) => v.toNumber());
  const step = niceStep((hi - lo + 2 * pad) / 7) || 1;
  const ticks: number[] = [];
  for (let t = Math.ceil((lo - pad) / step) * step; t <= hi + pad && ticks.length < 60; t += step) ticks.push(Math.round(t / step) * step);
  const lab = (v: number, t: string, up: boolean, key: string) => <text key={key} x={X(v)} y={up ? 20 : 84} textAnchor="middle" className="fig-label kit-point-label">{t}</text>;
  const close = X(q3) - X(m) < 26 || X(m) - X(q1) < 26;
  return (
    <svg className="fig kit-numline" viewBox={`0 0 ${W} 122`} role="img" aria-label={`Box plot from ${np(lo)} to ${np(hi)}`}>
      <line x1={8} x2={W - 8} y1={100} y2={100} className="fig-axis" />
      {ticks.map((t) => <g key={t}><line x1={X(t)} x2={X(t)} y1={100} y2={104} className="fig-axis" /><text x={X(t)} y={115} textAnchor="middle" className="fig-tick">{tick(t, step)}</text></g>)}
      <path d={`M${X(a)},48 H${X(q1)} M${X(q3)},48 H${X(b)} M${X(a)},38 V58 M${X(b)},38 V58`} className="fig-line" />
      <rect x={X(q1)} y={30} width={Math.max(1, X(q3) - X(q1))} height={36} rx={3} className="fig-shape" />
      <line x1={X(m)} x2={X(m)} y1={30} y2={66} className="fig-median" />
      {out.map((v, j) => <circle key={j} cx={X(v.toNumber())} cy={48} r={4} className="kit-dot is-open" data-tone="coral" />)}
      {lab(q1, np(q1), true, 'q1')}
      {lab(m, np(m), !close, 'm')}
      {lab(q3, np(q3), true, 'q3')}
    </svg>
  );
}

function box(i: Inputs): KitOk {
  const v = data(i);
  const f = fiveNumbers(v);
  const iqr = f.q3.sub(f.q1);
  const k = iqr.mul(R(3, 2));
  const [lf, uf] = [f.q1.sub(k), f.q3.add(k)];
  const out = f.s.filter((x) => x.sub(lf).isNegative() || x.sub(uf).sign() > 0);
  const { steps, add } = stepList();
  add('Put them in order', show(f.s), `${v.length} numbers.`);
  add('Median: the middle', `"median" = ${neatR(f.med)}`, v.length % 2 ? undefined : 'Two in the middle, so take their average.', 'med');
  add('Q1: the middle of the lower half', `${show(f.low)}  →  ${neatR(f.q1)}`, v.length % 2 ? 'The median itself is left out of both halves.' : undefined, 'q1');
  add('Q3: the middle of the upper half', `${show(f.high)}  →  ${neatR(f.q3)}`, undefined, 'q3');
  add('IQR: how wide the middle half is', `${neatR(f.q3)} - ${neatR(f.q1)} = ${neatR(iqr)}`, undefined, 'iqr');
  add('Outliers: more than 1.5 IQRs past the box', `${neatR(f.q1)} - 1.5 · ${neatR(iqr)} = ${n(lf.toNumber())},   ${neatR(f.q3)} + 1.5 · ${neatR(iqr)} = ${n(uf.toNumber())}`, out.length ? `Outside that: ${out.map((o) => plain(neatR(o))).join(', ')}.` : 'Nothing falls outside, so no outliers.', 'out');
  const answer = [f.min, f.q1, f.med, f.q3, f.max].map(neatR).join(',  ');
  const outText = out.length ? out.map((o) => plain(neatR(o))).join(', ') : 'none';
  return {
    ok: true, answer, answerPlain: plain(answer).replace(/\s+/g, ' '), answerSize: 'lg', steps, label: `Five-number summary of ${v.length} numbers`,
    caption: 'Smallest, Q1, median, Q3, biggest.',
    details: [{ label: 'IQR', value: neatR(iqr) }, { label: 'Range', value: neatR(f.max.sub(f.min)) }, { label: 'Outliers', value: `"${outText}"` }],
    figure: <BoxPlot f={f} out={out} fences={[lf.toNumber(), uf.toNumber()]} />,
    things: shares(v),
    quantities: [{ key: 'min', label: 'Smallest', value: f.min.toNumber() }, { key: 'max', label: 'Biggest', value: f.max.toNumber() }, { key: 'q1', label: 'Q1', symbol: 'Q₁', value: f.q1.toNumber() }, { key: 'med', label: 'Median', symbol: 'M', value: f.med.toNumber() }, { key: 'q3', label: 'Q3', symbol: 'Q₃', value: f.q3.toNumber() }, { key: 'iqr', label: 'IQR', symbol: 'IQR', value: iqr.toNumber() }],
    asks: [
      askNum({ id: 'med', teach: 'Line the numbers up smallest to biggest. The **median** is the one in the middle; with an even count, halfway between the middle two.', prompt: 'What’s the median?', context: show(f.s), answer: f.med.toNumber(), why: v.length % 2 ? `It’s number ${(v.length + 1) / 2} of ${v.length}.` : `Halfway between numbers ${v.length / 2} and ${v.length / 2 + 1}.`, after: `"median" = ${neatR(f.med)}` }),
      askNum({ id: 'q1', teach: `The median cuts the list in two. **Q1** is the median of the lower half.${v.length % 2 ? ' Leave the middle number out of both halves.' : ''}`, prompt: 'What’s Q1?', context: show(f.low), answer: f.q1.toNumber(), why: 'A quarter of the data is below it.', after: `"Q1" = ${neatR(f.q1)}` }),
      askNum({ id: 'q3', teach: '**Q3** is the median of the upper half.', prompt: 'What’s Q3?', context: show(f.high), answer: f.q3.toNumber(), why: 'Three quarters of the data is below it.', after: `"Q3" = ${neatR(f.q3)}` }),
      askNum({ id: 'iqr', teach: 'The **IQR** (interquartile range) is how wide the box is: the middle half of the data.', prompt: 'What’s the IQR?', answer: iqr.toNumber(), why: 'Q3 − Q1.', after: `"IQR" = ${neatR(iqr)}` }),
      askPick({ id: 'out', teach: `Anything more than 1.5 × IQR past the box is an **outlier**: below ${np(lf.toNumber())} or above ${np(uf.toNumber())}.`, prompt: 'Are there any outliers?', options: out.length ? [`Yes: ${outText}`, 'No'] : ['No', `Yes: ${plain(neatR(f.max))}`], why: out.length ? 'It’s drawn as a dot, past the whisker.' : 'So the whiskers go all the way to the smallest and biggest.', after: `"outliers": "${outText}"` }),
    ],
    guide: { goal: 'Sum the data up in five numbers and draw its box plot.', idea: 'The median splits the data in half, and the **quartiles** split it in quarters. The box holds the middle half; the whiskers reach out to the rest.', plan: ['Sort the numbers.', 'Find the median.', 'Find the median of each half.', 'Check for outliers with 1.5 × IQR.'], watch: ['Sort first!', 'Some calculators and spreadsheets include the middle number in both halves and get slightly different quartiles.'], check: 'About a quarter of the numbers should be in each section.' },
  };
}

const KIND: Extract<KitField, { kind: 'choice' }> = { kind: 'choice', key: 'c_sd', label: 'The data is', options: [{ id: 's', label: 'A sample', title: 'Divide by n − 1' }, { id: 'p', label: 'Everyone', title: 'The whole population: divide by n' }] };
function deviation(i: Inputs): KitOk {
  const sample = choiceOf(KIND, i) === 's';
  const v = data(i, 2);
  const N = v.length;
  const sum = v.reduce((a, b) => a.add(b));
  const mean = sum.div(R(N));
  const sq = v.map((x) => { const d = x.sub(mean); return d.mul(d); });
  const ss = sq.reduce((a, b) => a.add(b));
  const by = sample ? N - 1 : N;
  const vr = ss.toNumber() / by;
  const sd = Math.sqrt(vr);
  const { steps, add } = stepList();
  const letter = sample ? 's' : 'σ';
  add('Find the mean', `{${neatR(sum).replace(/[{}]/g, '')}/${N}} ${eqn(mean.toNumber())}`, undefined, 'mean');
  add('How far is each from the mean, squared?', v.length <= 8 ? v.map((x, j) => `(${neatR(x)} - ${n(mean.toNumber()).startsWith('-') ? `(${n(mean.toNumber())})` : n(mean.toNumber())})^2 ${eqn(sq[j].toNumber())}`).join(',  ') : `${sq.slice(0, 6).map((q) => n(q.toNumber())).join(', ')}, …`, 'Squaring makes them all positive, and makes far ones count more.', 'ss');
  add('Add them up', `${eqn(ss.toNumber()).slice(2)}`, undefined, 'ss');
  add(sample ? 'Divide by one less than how many (n − 1)' : 'Divide by how many', `{${n(ss.toNumber())}/${by}} ${eqn(vr)}`, sample ? 'A sample tends to look a bit less spread out than everyone does; n − 1 makes up for it. This is the variance.' : 'This is the variance.', 'var');
  add('Take the square root', `${letter} = √{${n(vr)}} ${eqn(sd)}`, undefined, 'sd');
  const m = mean.toNumber();
  const within = v.filter((x) => Math.abs(x.toNumber() - m) <= sd + 1e-12).length;
  const answer = `${letter} ${eqn(sd)}`;
  const xs = v.map((x) => x.toNumber());
  const [lo, hi] = [Math.min(...xs, m - sd), Math.max(...xs, m + sd)];
  const X = (q: number) => 18 + ((q - lo) / (hi - lo || 1)) * 284;
  const stack = new Map<number, number>();
  return {
    ok: true, answer, answerPlain: plain(answer), steps, label: `Standard deviation of ${N} numbers`,
    caption: `A typical number is about ${np(Number(sd.toPrecision(3)))} away from the mean.`,
    details: [{ label: 'Mean', value: n(m) }, { label: 'Variance', value: n(vr) }, { label: 'Within one SD', value: `${within} "of" ${N}` }, { label: sample ? 'If it were everyone (σ)' : 'If it were a sample (s)', value: n(Math.sqrt(ss.toNumber() / (sample ? N : Math.max(1, N - 1)))) }],
    figure: (
      <svg className="fig kit-numline" viewBox="0 0 320 96" role="img" aria-label="The data with the mean and one standard deviation each side">
        <rect x={X(m - sd)} y={8} width={X(m + sd) - X(m - sd)} height={60} rx={4} className="kit-area" data-tone="accent" />
        <line x1={10} x2={310} y1={68} y2={68} className="fig-axis" />
        <line x1={X(m)} x2={X(m)} y1={8} y2={74} className="kit-guide" data-tone="coral" />
        {xs.map((q, j) => { const c = stack.get(q) ?? 0; stack.set(q, c + 1); return <circle key={j} cx={X(q)} cy={62 - c * 9} r={4} className="fig-dot" />; })}
        <text x={X(m)} y={88} textAnchor="middle" className="fig-label">{np(Number(m.toPrecision(4)))}</text>
        {X(m) - X(m - sd) > 34 && <><text x={X(m - sd)} y={88} textAnchor="middle" className="fig-tick">{np(Number((m - sd).toPrecision(4)))}</text><text x={X(m + sd)} y={88} textAnchor="middle" className="fig-tick">{np(Number((m + sd).toPrecision(4)))}</text></>}
      </svg>
    ),
    things: shares(v, sample),
    quantities: [{ key: 'sd', label: 'Standard deviation', symbol: letter, value: sd }, { key: 'mean', label: 'Mean', symbol: 'x̄', value: m }, { key: 'var', label: 'Variance', symbol: `${letter}²`, value: vr }],
    asks: [
      askNum({ id: 'mean', teach: 'Spread is measured from the middle, so start with the **mean**.', prompt: 'What’s the mean?', answer: m, places: 2, why: `${np(sum.toNumber())} ÷ ${N}.`, after: `"mean" ${eqn(m)}` }),
      askNum({ id: 'ss', teach: 'Take the mean from each number and square it, so being below doesn’t cancel being above. Then add them all.', prompt: 'What do the squared distances add to?', answer: ss.toNumber(), places: 1, why: `${v.slice(0, 3).map((x, j) => `(${np(x.toNumber())} − ${np(m)})² = ${np(sq[j].toNumber())}`).join(', ')}${v.length > 3 ? ', and so on' : ''}.`, after: `${eqn(ss.toNumber()).slice(2)}` }),
      askNum({ id: 'var', teach: sample ? 'Average them, but divide by **n − 1**, because a sample looks a little less spread out than the whole group.' : 'Average them: that’s the **variance**.', prompt: 'What’s the variance?', answer: vr, places: 2, slip: [[ss.toNumber() / (sample ? N : Math.max(1, N - 1)), sample ? 'For a sample, divide by n − 1.' : 'For everyone, divide by n.']], why: `${np(ss.toNumber())} ÷ ${by}.`, after: `${letter}^2 ${eqn(vr)}` }),
      askNum({ id: 'sd', teach: 'The variance is in squared units. The square root brings it back.', prompt: 'What’s the standard deviation?', answer: sd, places: 2, why: `√${np(vr)}.`, after: answer }),
    ],
    guide: { goal: 'Measure how spread out the numbers are.', idea: '**Standard deviation** is roughly how far a typical number is from the mean. Small means bunched up; big means scattered.', plan: ['Find the mean.', 'Square each distance from it.', 'Average those (÷ n, or ÷ (n − 1) for a sample).', 'Take the square root.'], watch: ['Sample or everyone? That decides n − 1 or n.', 'Most calculators show both: Sx is the sample, σx is everyone.'], check: 'Most of the numbers should be within one SD of the mean.' },
  };
}

const kit: KitDef = {
  modes: [
    { id: 'box', label: 'Box plot', title: 'Quartiles, IQR and outliers', fields: [LIST], solve: box, examples: [{ list: '12, 15, 11, 20, 18, 14, 35' }, { list: '3, 7, 8, 5, 12, 14, 21, 13, 18, 14' }], make: (r) => ({ list: Array.from({ length: int(r, 7, 12) }, (_, k) => int(r, 5, 40) + (k === 3 && r() < 0.4 ? 45 : 0)).join(', ') }) },
    { id: 'sd', label: 'Standard deviation', title: 'How far a typical number is from the mean', fields: [KIND, LIST], solve: deviation, examples: [{ c_sd: 's', list: '4, 8, 6, 5, 3, 7' }, { c_sd: 'p', list: '2, 4, 4, 4, 5, 5, 7, 9' }], make: (r, cur): Inputs => ({ c_sd: cur.c_sd || 's', list: Array.from({ length: int(r, 5, 8) }, () => int(r, 2, 20)).join(', ') }) },
    bestFitMode,
  ],
  khan: [khan('unit', 'Summarizing quantitative data', 'https://www.khanacademy.org/math/statistics-probability/summarizing-quantitative-data')],
};
export default kit;
