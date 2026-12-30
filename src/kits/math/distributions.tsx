import { meanAndSD } from '../../links/sets';
import type { Markup } from '../../math/markup';
import { parseNumberList } from '../../math/surd';
import { askNum, askPick, choiceOf, eqn, fail, has, int, khan, n, np, num, pick, pn, stepList, text, type Inputs, type KitDef, type KitField, type KitOk } from '../kit';
import { Bars, Plot } from '../figures';
import { Wave } from '../toys';
import { lnGamma, bigText, binomPmf, choose, normCdf, normInv, normPdf } from './dist';
import { plain } from './geo';

/** The normal curve, the binomial distribution and expected value. */

type Choice = Extract<KitField, { kind: 'choice' }>;
const SIDE: Choice = { kind: 'choice', key: 'c_side', label: 'Find the chance of', options: [{ id: 'below', label: 'Below' }, { id: 'above', label: 'Above' }, { id: 'between', label: 'Between' }, { id: 'out', label: 'Outside' }] };
const M: KitField = { kind: 'num', key: 'm', label: 'Mean', placeholder: '100' };
const S: KitField = { kind: 'num', key: 's', label: 'Standard deviation', placeholder: '15' };
/** A chance with four decimals, like the tables, or in full when it's tiny. */
const P4 = (v: number): Markup => (v !== 0 && v < 0.00005 ? n(v, 3, 0) : Number(v.toFixed(4)).toString());
const pc = (v: number) => `${np(Number((v * 100).toFixed(v < 0.001 ? 4 : 2)))}%`;
const near = (v: number) => (Math.abs(v - Number(v.toFixed(4))) < 1e-9 ? '=' : '≈');

/** The bell curve for the graph window. */
const bellText = (m: number, s: number, marks: number[]) => ({
  text: `y = e^(-(x${m ? ` ${m < 0 ? '+' : '-'} ${Math.abs(m)}` : ''})^2/(2*${s}^2))/(${s}*sqrt(2pi))`,
  points: [m, ...marks.filter((v) => v !== m)].map((v): [number, number] => [v, Math.exp((-(((v - m) / s) ** 2)) / 2) / (s * Math.sqrt(2 * Math.PI))]),
});
function Bell({ m, s, from, to, outside, label }: { m: number; s: number; from: number; to: number; outside?: boolean; label: string }) {
  const f = (x: number) => normPdf((x - m) / s) / s;
  const marks = [from, to].filter((v) => Number.isFinite(v) && Math.abs(v - m) <= 4 * s);
  const L = m - 3.7 * s;
  const H = m + 3.7 * s;
  return <Plot label={label} x={[L, H]} y={[-f(m) * 0.12, f(m) * 1.15]} h={170} yAxis={false} curves={[{ f }]} shade={outside ? [{ f, from: L, to: from }, { f, from: to, to: H }] : [{ f, from: Math.max(from, L), to: Math.min(to, H) }]} vlines={[{ x: m, tone: 'ink' }, ...marks.map((x) => ({ x, tone: 'coral' as const }))]} points={marks.map((x) => ({ x, y: 0, label: np(Number(x.toPrecision(5))), tone: 'coral' as const }))} />;
}
const basics = (i: Inputs) => ({ m: num(i, 'm', 'the mean'), s: num(i, 's', 'the standard deviation', { above: 0 }) });

function area(i: Inputs): KitOk {
  const side = choiceOf(SIDE, i);
  const { m, s } = basics(i);
  const two = side === 'between' || side === 'out';
  let a = num(i, 'x', two ? 'the lower value' : 'the value');
  let b = two ? num(i, 'y', 'the upper value') : 0;
  if (two && a > b) [a, b] = [b, a];
  if (two && a === b) fail('The two values are the same, so there’s nothing between them.', 'y');
  const z = (v: number) => (v - m) / s;
  const { steps, add } = stepList();
  const asks: KitOk['asks'] = [];
  const zs = (v: number, id: string, name = '') => {
    add(`z-score${name}: how many SDs from the mean`, `z = {${n(v)} - ${pn(m)}/${n(s)}} ${eqn(z(v))}`, z(v) < 0 ? 'Negative: below the mean.' : z(v) > 0 ? 'Positive: above the mean.' : 'Right at the mean.', id);
    asks.push(askNum({ id, teach: 'A **z-score** says how many standard deviations a value is from the mean. That puts every normal curve on the same scale.', prompt: `What’s the z-score of ${np(v)}?`, context: 'z = {x - μ/σ}', answer: z(v), places: 2, slip: [[-z(v), 'Value minus mean, in that order.']], why: `(${np(v)} − ${np(m)}) ÷ ${np(s)}.`, after: `z ${eqn(z(v))}` }));
  };
  zs(a, 'z1', two ? ' of the lower one' : '');
  if (two) zs(b, 'z2', ' of the upper one');
  const [A, B] = [normCdf(z(a)), two ? normCdf(z(b)) : 0];
  const val = side === 'below' ? A : side === 'above' ? 1 - A : side === 'between' ? B - A : 1 - (B - A);
  const zt = (v: number) => n(Number(z(v).toFixed(3)));
  add(two ? 'Area to the left of each' : 'Area to the left', two ? `P(z < ${zt(a)}) ${near(A)} ${P4(A)},   P(z < ${zt(b)}) ${near(B)} ${P4(B)}` : `P(z < ${zt(a)}) ${near(A)} ${P4(A)}`, 'From a z-table, or normalcdf on a calculator.', 'area');
  if (side === 'above') add('Above is the rest', `1 - ${P4(A)} ${near(val)} ${P4(val)}`, undefined, 'out');
  if (side === 'between') add('Between: take away the lower piece', `${P4(B)} - ${P4(A)} ${near(val)} ${P4(val)}`, undefined, 'out');
  if (side === 'out') add('Outside is everything but the middle', `1 - (${P4(B)} - ${P4(A)}) ${near(val)} ${P4(val)}`, undefined, 'out');
  asks.push(askNum({ id: 'area', teach: 'The area under the curve to the left is the chance of being lower. A z-table lists it, and calculators call it **normalcdf**.', prompt: `What’s the area to the left of ${np(two ? b : a)}?`, answer: two ? B : A, places: 3, calc: undefined, why: `z = ${np(Number(z(two ? b : a).toFixed(3)))} has ${plain(P4(two ? B : A))} to its left.`, after: `P(z < ${zt(two ? b : a)}) ${near(two ? B : A)} ${P4(two ? B : A)}` }));
  if (side !== 'below') asks.push(askNum({ id: 'out', teach: side === 'above' ? 'The whole area is 1, so what’s **above** is 1 minus what’s below.' : side === 'between' ? `Take the area left of the lower value (${plain(P4(A))}) off the area left of the upper one.` : `Find the middle first (${plain(P4(B))} − ${plain(P4(A))}), then take it from 1.`, prompt: `So what’s the chance of being ${side === 'out' ? 'outside' : side}?`, answer: val, places: 3, why: `${plain(P4(val))}, or ${pc(val)}.`, after: `P ${near(val)} ${P4(val)}` }));
  const what = side === 'below' ? `below ${np(a)}` : side === 'above' ? `above ${np(a)}` : side === 'between' ? `between ${np(a)} and ${np(b)}` : `outside ${np(a)} to ${np(b)}`;
  const answer = `P ${near(val)} ${P4(val)}`;
  return {
    ok: true, answer, answerPlain: plain(answer), steps, label: `Normal (mean ${np(m)}, SD ${np(s)}): ${what}`, caption: `About ${pc(val)} are ${what}.`,
    details: [{ label: two ? 'z-scores' : 'z-score', value: two ? `${n(z(a))},  ${n(z(b))}` : n(z(a)) }, { label: 'Out of 1,000', value: `"about ${np(Math.round(val * 1000))}"` }],
    figure: <Bell m={m} s={s} from={side === 'below' ? -Infinity : a} to={side === 'above' ? Infinity : side === 'below' ? a : b} outside={side === 'out'} label={`Bell curve, shaded ${what}`} />,
    graph: bellText(m, s, two ? [a, b] : [a]),
    things: [meanAndSD(m, s)],
    quantities: [{ key: 'P', label: 'Probability', symbol: 'P', value: val, dim: 'fraction' }, { key: 'z', label: 'z-score', symbol: 'z', value: z(a) }],
    asks,
    guide: { goal: `Find how much of the curve is ${what}.`, idea: 'In a normal curve, distance from the mean is measured in standard deviations. About **68%** is within 1 SD, **95%** within 2 and **99.7%** within 3.', plan: ['Turn the value into a z-score.', 'Look up the area to its left.', ...(side === 'below' ? [] : ['Subtract to get the piece you want.'])], watch: ['Tables give the area to the **left**.', 'Sketch the curve and shade it first.'], check: 'Does the number match the shaded picture: more than half, or less?' },
  };
}
/** Slide the edges along the curve while typing. */
function LiveBell({ i, set }: { i: Inputs; set: (p: Inputs) => void }) {
  const [m, s, x] = ['m', 's', 'x'].map((k) => Number((i[k] ?? '').replace('−', '-')));
  if (!has(i, 'm') || !has(i, 's') || !Number.isFinite(m) || !(s > 0)) return null;
  const at = has(i, 'x') && Number.isFinite(x) ? (x - m) / s : 0;
  return <Wave label="Slide it" value={Number(at.toFixed(2))} min={-3.5} max={3.5} step={0.05} onChange={(z) => set({ x: String(Number((m + z * s).toPrecision(6))) })} format={(z) => `z ${z < 0 ? '−' : ''}${Math.abs(z).toFixed(2)}`} />;
}

const TAIL: Choice = { kind: 'choice', key: 'c_tail', label: 'It’s the', options: [{ id: 'low', label: 'Lowest' }, { id: 'top', label: 'Top' }, { id: 'mid', label: 'Middle' }] };
function inverse(i: Inputs): KitOk {
  const tail = choiceOf(TAIL, i);
  const { m, s } = basics(i);
  const p = num({ ...i, p: (i.p ?? '').replace('%', '') }, 'p', 'the percent', { above: 0 }) / 100;
  if (p >= 1) fail('Use a percent between 0 and 100.', 'p');
  const left = tail === 'low' ? p : tail === 'top' ? 1 - p : (1 + p) / 2;
  const z = normInv(left);
  const x = m + z * s;
  const lo = m - z * s;
  const { steps, add } = stepList();
  if (tail !== 'low') add(tail === 'top' ? 'How much is below it?' : 'How much is below the upper edge?', tail === 'top' ? `1 - ${n(p)} = ${n(left)}` : `${n(p)} + {1 - ${n(p)}/2} = ${n(left)}`, tail === 'top' ? 'Tables count from the left.' : 'The middle, plus the tail underneath it.', 'left');
  add('Find the z with that much to its left', `z ${eqn(z)}`, 'A z-table backwards, or invNorm on a calculator.', 'z');
  add('Turn it back into a value', `x = ${n(m)} ${z < 0 ? '-' : '+'} ${n(Math.abs(z))} · ${n(s)} ${eqn(x)}`, 'Mean plus z standard deviations.', 'x');
  if (tail === 'mid') add('And the same distance below', `${n(m)} - ${n(z)} · ${n(s)} ${eqn(lo)}`);
  const answer = tail === 'mid' ? `${n(lo)} "to" ${n(x)}` : `x ${eqn(x)}`;
  const what = tail === 'low' ? `the lowest ${np(p * 100)}%` : tail === 'top' ? `the top ${np(p * 100)}%` : `the middle ${np(p * 100)}%`;
  return {
    ok: true, answer, answerPlain: plain(answer), steps, label: `Normal (mean ${np(m)}, SD ${np(s)}): ${what}`,
    caption: tail === 'mid' ? `${np(p * 100)}% are between those.` : `${tail === 'top' ? 'Above' : 'Below'} that is ${what}.`,
    figure: <Bell m={m} s={s} from={tail === 'low' ? -Infinity : tail === 'top' ? x : lo} to={tail === 'low' ? x : tail === 'top' ? Infinity : x} label={`Bell curve with ${what} shaded`} />,
    details: [{ label: 'z-score', value: n(z) }, { label: 'Percentile', value: `${n(left * 100)}` }],
    graph: bellText(m, s, tail === 'mid' ? [lo, x] : [x]),
    things: [meanAndSD(m, s)],
    quantities: [{ key: 'x', label: 'Value', symbol: 'x', value: x }, { key: 'z', label: 'z-score', symbol: 'z', value: z }],
    asks: [
      ...(tail !== 'low' ? [askNum({ id: 'left', teach: 'Tables and calculators count from the **left**, so work out how much is below the edge.', prompt: 'What’s the area to the left of the edge, as a decimal?', answer: left, places: 3, why: tail === 'top' ? `1 − ${np(p)}.` : `The middle ${np(p)} plus one tail of ${np((1 - p) / 2)}.`, after: `"left" = ${n(left)}` })] : [askPick({ id: 'left', teach: 'Tables and calculators count from the **left**.', prompt: `The lowest ${np(p * 100)}% is which area?`, options: [`${np(p)} to the left`, `${np(p)} to the right`], why: 'Lowest means the left end.', after: `"left" = ${n(left)}` })]),
      askNum({ id: 'z', teach: 'Look that area up **backwards** to get z. Calculators call it invNorm.', prompt: 'What’s z?', answer: z, places: 2, slip: [[-z, 'Check the side: is it above or below the mean?']], why: `z = ${np(z)} has ${np(left)} to its left.`, after: `z ${eqn(z)}` }),
      askNum({ id: 'x', teach: 'z says how many SDs to go from the mean.', prompt: `What’s the ${tail === 'mid' ? 'upper ' : ''}value?`, answer: x, places: 1, why: `${np(m)} + ${np(z)} × ${np(s)}.`, after: answer }),
    ],
    guide: { goal: `Find the cutoff for ${what}.`, idea: 'This is the normal curve **backwards**: you know the area and want the value.', plan: ['Turn the percent into an area on the left.', 'Find z for that area.', 'x = mean + z × SD.'], watch: ['The top 10% starts where 90% is below.'], check: 'Put your answer in the first tab and see if you get the percent back.' },
  };
}

// ─── Binomial ──────────────────────────────────────────────────────────

const HOW: Choice = { kind: 'choice', key: 'c_how', label: 'How many times it works', options: [{ id: 'eq', label: 'Exactly' }, { id: 'le', label: 'At most' }, { id: 'ge', label: 'At least' }, { id: 'bt', label: 'From … to …' }] };
function binomial(i: Inputs): KitOk {
  const how = choiceOf(HOW, i);
  const N = num(i, 'n', 'the number of tries', { int: true, min: 1, max: 100000 });
  const p = num({ ...i, p: (i.p ?? '').trim().endsWith('%') ? String(Number(i.p.replace('%', '')) / 100) : i.p ?? '' }, 'p', 'the chance each time', { min: 0, max: 1 });
  const k = num(i, 'k', 'how many', { int: true, min: 0, max: N });
  const k2 = how === 'bt' ? num(i, 'k2', 'the top end', { int: true, min: 0, max: N }) : k;
  if (k2 < k) fail('The second number should be the bigger one.', 'k2');
  const [from, to] = how === 'le' ? [0, k] : how === 'ge' ? [k, N] : [k, k2];
  const pm = Array.from({ length: N + 1 }, (_, j) => binomPmf(N, j, p));
  const total = pm.slice(from, to + 1).reduce((a, b) => a + b, 0);
  const [mean, sd] = [N * p, Math.sqrt(N * p * (1 - p))];
  const { steps, add } = stepList();
  // Past a thousand tries the count has hundreds of digits, so only its size is shown.
  const C = N <= 1000 ? choose(N, k) : null;
  const small = C !== null && C < 10n ** 12n;
  const cText = C === null ? `10^{${n(Math.round((lnGamma(N + 1) - lnGamma(k + 1) - lnGamma(N - k + 1)) / Math.LN10))}}` : small ? `"${bigText(C)}"` : n(Number(C));
  const one = `"C"(${N}, ${k}) · ${n(p)}^{${k}} · ${n(1 - p)}^{${N - k}}`;
  add('Ways to choose which tries work', `"C"(${N}, ${k}) ${C === null ? '≈' : '='} ${cText}`, undefined, 'c');
  add(`Chance of exactly ${k}`, `${one} ${near(pm[k])} ${P4(pm[k])}`, `Each way has ${k} working and ${N - k} not.`, 'one');
  const flip = how === 'ge' && k > 0 && k <= N - k;
  if (how !== 'eq') {
    const list = (a: number, b: number) => (b - a < 5 ? pm.slice(a, b + 1).map(P4).join(' + ') : `${pm.slice(a, a + 3).map(P4).join(' + ')} + … + ${P4(pm[b])}`);
    if (flip) add(`At least ${k} is everything but ${k === 1 ? 'none' : `0 to ${k - 1}`}`, `1 - (${list(0, k - 1)}) ${near(total)} ${P4(total)}`, undefined, 'sum');
    else add(`Add the chances from ${from} to ${to}`, `${list(from, to)} ${near(total)} ${P4(total)}`, 'binomcdf does this on a calculator.', 'sum');
  }
  add('On average', `n · p = ${N} · ${n(p)} = ${n(mean)}`, undefined, 'mean');
  const what = { eq: `exactly ${k}`, le: `at most ${k}`, ge: `at least ${k}`, bt: `${k} to ${k2}` }[how]!;
  const answer = `P ${near(total)} ${P4(total)}`;
  const [lo, hi] = [Math.max(0, Math.floor(Math.min(from === 0 ? mean : from, mean - 4 * sd) - 1)), Math.min(N, Math.ceil(Math.max(to === N ? mean : to, mean + 4 * sd) + 1))];
  return {
    ok: true, answer, answerPlain: plain(answer), steps, label: `Binomial: ${what} of ${N}, chance ${np(p)}`, caption: `A ${pc(total)} chance of ${what}.`,
    details: [{ label: 'Mean', value: n(mean) }, { label: 'Standard deviation', value: n(sd) }],
    figure: <Plot label="Chance of each number of successes" x={[lo - 0.7, hi + 0.7]} y={[-Math.max(...pm) * 0.12, Math.max(...pm) * 1.12]} h={170} yAxis={false} bars={pm.slice(lo, hi + 1).map((y, j) => ({ x0: lo + j - 0.42, x1: lo + j + 0.42, y, tone: lo + j >= from && lo + j <= to ? 'accent' as const : 'ink' as const }))} xName="successes" />,
    things: sd > 0 ? [meanAndSD(mean, sd)] : [],
    quantities: [{ key: 'P', label: 'Probability', symbol: 'P', value: total, dim: 'fraction' }, { key: 'mean', label: 'Mean', symbol: 'μ', value: mean }, { key: 'sd', label: 'Standard deviation', symbol: 'σ', value: sd }],
    asks: [
      ...(small ? [askNum({ id: 'c', teach: `${k} of the ${N} tries work, but **which** ones? Count the ways with a combination.`, prompt: `What’s C(${N}, ${k})?`, answer: Number(C), why: `${N} choose ${k}.`, after: `"C"(${N}, ${k}) = ${cText}` })] : []),
      askNum({ id: 'one', teach: `Each of those ways has the same chance: ${np(p)} for every one that works, ${np(1 - p)} for every one that doesn’t.`, prompt: `What’s the chance of exactly ${k}?`, context: one, answer: pm[k], places: 3, calc: small ? `${C} × ${np(p)}^${k} × ${np(1 - p)}^${N - k}` : undefined, why: `${plain(P4(pm[k]))}.`, after: `P(X = ${k}) ${near(pm[k])} ${P4(pm[k])}` }),
      ...(how !== 'eq' ? [askNum({ id: 'sum', teach: flip ? '“At least” is quicker the other way: find what you **don’t** want and take it from 1.' : 'Do the same for every number that counts, and add them up.', prompt: `What’s the chance of ${what}?`, answer: total, places: 3, why: `${plain(P4(total))}.`, after: answer })] : []),
      askNum({ id: 'mean', teach: 'The average number is tries × chance.', prompt: 'How many would you expect on average?', answer: mean, places: 2, why: `${N} × ${np(p)}.`, after: `μ = ${n(mean)}` }),
    ],
    guide: { goal: `Find the chance of ${what} out of ${N}.`, idea: 'The **binomial** fits when there’s a fixed number of tries, each one works or doesn’t, the chance never changes, and tries don’t affect each other.', plan: ['Count the ways: C(n, k).', 'Multiply by the chance of one way.', ...(how === 'eq' ? [] : ['Add up all the numbers that count.'])], watch: ['“At least 3” includes 3. “More than 3” doesn’t.'], check: `The most likely number should be near the mean, ${np(mean)}.` },
  };
}

// ─── Expected value ────────────────────────────────────────────────────

function expected(i: Inputs): KitOk {
  const list = (key: string, what: string) => { const p = parseNumberList(text(i, key, `Type ${what}, separated by commas.`).replace(/[$%]/g, '')); return p.ok ? p.values.map((v) => v.toNumber()) : fail(p.error, key); };
  const xs = list('xs', 'the values');
  let ps = list('ps', 'their chances');
  if (/%/.test(i.ps ?? '')) ps = ps.map((v) => v / 100);
  if (xs.length !== ps.length) fail(`There are ${xs.length} values but ${ps.length} chances. Each value needs one.`, 'ps');
  if (ps.some((p) => p < 0)) fail('A chance can’t be negative.', 'ps');
  const sum = ps.reduce((a, b) => a + b, 0);
  if (Math.abs(sum - 1) > 0.0051) fail(`The chances have to add to 1. Those add to ${np(Number(sum.toPrecision(5)))}.`, 'ps');
  const E = xs.reduce((a, x, j) => a + x * ps[j], 0);
  const V = xs.reduce((a, x, j) => a + (x - E) ** 2 * ps[j], 0);
  const { steps, add } = stepList();
  add('The chances add to 1', `${ps.map((p) => n(p)).join(' + ')} ${Math.abs(sum - 1) < 1e-9 ? '=' : '≈'} 1`, 'So nothing is missing.');
  add('Each value times its chance, added up', `${xs.map((x, j) => `${pn(x)} · ${n(ps[j])}`).join(' + ')} ${eqn(E)}`, undefined, 'e');
  add('Spread: squared distances times the chances', `${xs.map((x, j) => `(${n(x)} - ${pn(Number(E.toPrecision(5)))})^2 · ${n(ps[j])}`).slice(0, 4).join(' + ')}${xs.length > 4 ? ' + …' : ''} ${eqn(V)}`, 'That’s the variance. Its square root is the standard deviation.', 'sd');
  const answer = `"E" ${eqn(E)}`;
  return {
    ok: true, answer, answerPlain: plain(answer), steps, label: `Expected value of ${xs.map(np).join(', ')}`,
    caption: `Over many tries, it averages ${np(Number(E.toPrecision(5)))} each time.${Math.abs(E) < 1e-9 ? ' That’s a fair game.' : ''}`,
    details: [{ label: 'Variance', value: n(V) }, { label: 'Standard deviation', value: n(Math.sqrt(V)) }],
    figure: <Bars label="Each value and its chance" items={xs.slice(0, 10).map((x, j) => ({ label: np(x), value: ps[j], note: np(ps[j]) }))} />,
    things: V > 0 ? [meanAndSD(E, Math.sqrt(V))] : [],
    quantities: [{ key: 'E', label: 'Expected value', symbol: 'E', value: E }, { key: 'sd', label: 'Standard deviation', symbol: 'σ', value: Math.sqrt(V) }],
    asks: [
      askNum({ id: 'first', teach: 'The **expected value** is an average where likely things count more. Multiply each value by its chance.', prompt: `What’s ${np(xs[0])} × ${np(ps[0])}?`, answer: xs[0] * ps[0], places: 3, why: 'Do that for each one.', after: `${pn(xs[0])} · ${n(ps[0])} ${eqn(xs[0] * ps[0])}` }),
      askNum({ id: 'e', teach: 'Then add all of them.', prompt: 'What’s the expected value?', answer: E, places: 2, slip: [[xs.reduce((a, b) => a + b, 0) / xs.length, 'That’s a plain average. Weight each value by its chance.']], why: `${plain(answer)}.`, after: answer }),
      askNum({ id: 'sd', teach: 'For the spread, square each value’s distance from the expected value, weight by the chances, add, and take the root.', prompt: 'What’s the standard deviation?', answer: Math.sqrt(V), places: 1, why: `The variance is ${np(V)}.`, after: `σ ${eqn(Math.sqrt(V))}` }),
    ],
    guide: { goal: 'Find the long-run average.', idea: 'Play the game a thousand times and average your winnings: that’s the **expected value**. It doesn’t have to be something you could actually get in one go.', plan: ['Check the chances add to 1.', 'Multiply each value by its chance.', 'Add.'], watch: ['A cost to play is a negative value (or take it off at the end).'], check: 'It should be between the smallest and biggest values.' },
  };
}

const kit: KitDef = {
  modes: [
    { id: 'area', label: 'Normal', title: 'z-scores and areas under the bell curve', fields: (i) => [SIDE, M, S, ...(['between', 'out'].includes(choiceOf(SIDE, i)) ? ([{ kind: 'num', key: 'x', label: 'From', placeholder: '85' }, { kind: 'num', key: 'y', label: 'To', placeholder: '115' }] as KitField[]) : ([{ kind: 'num', key: 'x', label: 'Value', placeholder: '130' }] as KitField[]))], live: (i, set) => (['between', 'out'].includes(choiceOf(SIDE, i)) ? null : <LiveBell i={i} set={set} />), solve: area, examples: [{ c_side: 'below', m: '100', s: '15', x: '130' }, { c_side: 'between', m: '70', s: '3', x: '67', y: '76' }, { c_side: 'above', m: '500', s: '100', x: '650' }], make: (r, cur): Inputs => { const [m, s] = [int(r, 4, 20) * 5, int(r, 2, 12)]; const z = () => pick(r, [-2, -1.5, -1, -0.5, 0.5, 1, 1.25, 1.5, 2]); const [a, b] = [m + z() * s, m + z() * s]; return { c_side: cur.c_side || 'below', m: String(m), s: String(s), x: String(Math.min(a, b)), ...(['between', 'out'].includes(cur.c_side) ? { y: String(a === b ? Math.max(a, b) + s : Math.max(a, b)) } : {}) }; } },
    { id: 'inv', label: 'Percentiles', title: 'From a percent back to a value', fields: [TAIL, M, S, { kind: 'num', key: 'p', label: 'Percent', placeholder: '10', suffix: '%' }], solve: inverse, examples: [{ c_tail: 'top', m: '500', s: '100', p: '10' }, { c_tail: 'mid', m: '70', s: '3', p: '95' }, { c_tail: 'low', m: '30', s: '4', p: '25' }], make: (r, cur): Inputs => ({ c_tail: cur.c_tail || 'low', m: String(int(r, 4, 30) * 5), s: String(int(r, 2, 15)), p: String(pick(r, [1, 2.5, 5, 10, 15, 20, 25, 30, 40, 80, 90, 95])) }) },
    { id: 'bin', label: 'Binomial', title: 'So many tries, each with the same chance', fields: (i) => [HOW, { kind: 'num', key: 'n', label: 'Tries (n)', placeholder: '10' }, { kind: 'num', key: 'p', label: 'Chance each time (p)', placeholder: '0.3 or 30%' }, { kind: 'num', key: 'k', label: choiceOf(HOW, i) === 'bt' ? 'From' : 'How many (k)', placeholder: '4' }, ...(choiceOf(HOW, i) === 'bt' ? [{ kind: 'num', key: 'k2', label: 'To', placeholder: '6' } as KitField] : [])], solve: binomial, examples: [{ c_how: 'eq', n: '10', p: '0.3', k: '4' }, { c_how: 'ge', n: '20', p: '0.1', k: '1' }, { c_how: 'le', n: '12', p: '50%', k: '5' }], make: (r, cur): Inputs => { const N = int(r, 5, 20); const k = int(r, 1, Math.floor(N / 2)); return { c_how: cur.c_how || 'eq', n: String(N), p: String(int(r, 1, 9) / 10), k: String(k), ...(cur.c_how === 'bt' ? { k2: String(k + int(r, 1, 3)) } : {}) }; } },
    { id: 'ev', label: 'Expected', title: 'The long-run average', fields: [{ kind: 'expr', key: 'xs', label: 'Values', placeholder: '−2, 0, 5' }, { kind: 'expr', key: 'ps', label: 'Their chances', placeholder: '0.5, 0.3, 0.2' }], solve: expected, examples: [{ xs: '−2, 0, 5', ps: '0.5, 0.3, 0.2' }, { xs: '1, 2, 3, 4, 5, 6', ps: '1/6, 1/6, 1/6, 1/6, 1/6, 1/6' }], make: (r): Inputs => { const [a, b] = [int(r, 2, 5), int(r, 1, 4)]; return { xs: [-int(r, 1, 5), int(r, 0, 3), int(r, 4, 20)].join(', '), ps: [a, b, 10 - a - b].map((v) => v / 10).join(', ') }; } },
  ],
  khan: [khan('unit', 'Modeling data distributions', 'https://www.khanacademy.org/math/statistics-probability/modeling-distributions-of-data'), khan('unit', 'Random variables', 'https://www.khanacademy.org/math/statistics-probability/random-variables-stats-library')],
};
export default kit;
