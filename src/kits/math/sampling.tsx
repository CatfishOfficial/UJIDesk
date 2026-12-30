import { meanAndSD } from '../../links/sets';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { Markup } from '../../math/markup';
import { rng } from '../../math/challenge';
import { useSmooth } from '../../components/ui/Smooth';
import { askNum, askPick, choiceOf, eqn, fail, has, khan, n, np, num, pick, stepList, type Inputs, type KitDef, type KitField, type KitOk } from '../kit';
import { Plot } from '../figures';
import { choose, binomPmf, normCdf, normPdf } from './dist';
import { P4, pct } from './confidence';
import { plain } from './geo';

/** Sampling distributions (proportions and means), and coins and dice you can actually roll. */

type Choice = Extract<KitField, { kind: 'choice' }>;
const N = (key: string, label: string, optional = false, placeholder?: string, suffix?: string): KitField => ({ kind: 'num', key, label, optional, placeholder, suffix });
const pc = (v: number, d = 3) => `${np(Number((v * 100).toPrecision(d)))}%`;

/** Takes real samples, one press at a time, and piles up what they gave. */
function Pile({ draw, lo, hi, bins, curve, word, mid }: { draw: (r: () => number) => number; lo: number; hi: number; bins: number; curve?: (x: number) => number; word: (total: number, mean: number) => string; mid: number }) {
  const [counts, setCounts] = useState<number[]>(() => Array(bins).fill(0)); const [stats, setStats] = useState({ n: 0, sum: 0 }); const r = useMemo(() => rng(Math.floor(performance.now() * 1000) % 2147483647), []); const run = useRef(0);
  /** Samples asked for but not taken yet, so pressing again adds to them. */
  const left = useRef(0); const smooth = useSmooth();
  useEffect(() => () => cancelAnimationFrame(run.current), []);
  const w = (hi - lo) / bins;
  /** Keeps throwing until it's told to stop. */
  const [on, setOn] = useState(false); const forever = useRef(false);
  const stop = () => { cancelAnimationFrame(run.current); left.current = 0; forever.current = false; setOn(false); };
  const go = () => {
    // As many as fit in part of a frame, so a million samples pile up without freezing the page.
    const got: number[] = []; const t0 = performance.now(); const pace = !smooth ? Infinity : forever.current ? 2000 : Math.max(1, Math.ceil(left.current / 45));
    while ((forever.current || left.current > 0) && got.length < pace && (got.length % 16 || performance.now() - t0 < 7)) { got.push(draw(r)); if (!forever.current) left.current--; }
    setCounts((c) => { const d = [...c]; for (const v of got) d[Math.min(bins - 1, Math.max(0, Math.floor((v - lo) / w + 1e-9)))]++; return d; });
    let sum = 0; for (const v of got) sum += v; setStats((s) => ({ n: s.n + got.length, sum: s.sum + sum }));
    if (forever.current || left.current > 0) run.current = requestAnimationFrame(go);
  };
  const take = (k: number) => { cancelAnimationFrame(run.current); left.current += k; go(); };
  const keep = () => { if (forever.current) return stop(); cancelAnimationFrame(run.current); left.current = 0; forever.current = true; setOn(true); go(); };
  const peak = Math.max(1, ...counts); const share = stats.n * w; const top = Math.max(peak, curve && stats.n > 20 ? curve(mid) * share : 0) * 1.12;
  return (
    <div className="kit-live">
      <Plot label={`${stats.n} samples so far`} x={[lo, hi]} y={[-top * 0.02, top]} yAxis={false} h={170} bars={counts.map((c, j) => ({ x0: lo + j * w, x1: lo + (j + 1) * w, y: c }))} curves={curve && stats.n > 20 ? [{ f: (v) => curve(v) * share, tone: 'coral' }] : []} />
      <div className="kit-mover-row">{[1, 100, 1000].map((k) => <button key={k} type="button" className="btn btn-sm" onClick={() => take(k)}>{k === 1 ? 'Take 1' : `Take ${k}`}</button>)}<button type="button" className="btn btn-sm" aria-pressed={on} onClick={keep}>{on ? 'Stop' : 'Keep going'}</button>{stats.n > 0 && <button type="button" className="btn btn-sm" onClick={() => { stop(); setCounts(Array(bins).fill(0)); setStats({ n: 0, sum: 0 }); }}>Clear</button>}</div>
      <span className="kit-note">{stats.n ? word(stats.n, stats.sum / stats.n) : 'Press a button to take samples and watch them pile up.'}</span>
    </div>
  );
}
const SIDE: Choice = { kind: 'choice', key: 'c_side', label: 'Chance that it’s', options: [{ id: 'over', label: 'more than' }, { id: 'under', label: 'less than' }, { id: 'between', label: 'between' }] };
const gauss = (r: () => number) => { let u = 0; while (u === 0) u = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * r()); };

function finish(o: { i: Inputs; mean: number; sd: number; sdF: Markup; what: string; hat: Markup; share: boolean; checks: { eq: Markup; note: string; ok: boolean }; pile: KitOk['figure']; plan: string[]; big: number; root: string }): KitOk {
  const { i, mean, sd } = o; const { steps, add } = stepList(); const read1 = (k: string, w: string) => (o.share ? pct(i, k, w) : num(i, k, w)); const show = (v: number) => (o.share ? pc(v) : np(Number(v.toPrecision(5))));
  add('The center', `μ_{${o.hat}} = ${n(mean)}`, 'On average, samples get it right.', 'c'); add('The spread', `σ_{${o.hat}} = ${o.sdF} ${eqn(sd)}`, 'How far a typical sample lands from the truth.', 's'); add('Is it a bell curve?', o.checks.eq, o.checks.note, 'b');
  const side = choiceOf(SIDE, i); const wants = has(i, 'a'); let p = 0; let text = ''; const asks: KitOk['asks'] = [];
  if (wants) { const a = read1('a', 'the value'); const b = side === 'between' ? read1('b', 'the second value') : a; if (side === 'between' && b <= a) fail('The second value should be the bigger one.', 'b'); const [za, zb] = [(a - mean) / sd, (b - mean) / sd]; p = side === 'over' ? 1 - normCdf(za) : side === 'under' ? normCdf(za) : normCdf(zb) - normCdf(za); add('How many spreads away', side === 'between' ? `z = ${n(Number(za.toFixed(2)))} "and" ${n(Number(zb.toFixed(2)))}` : `z = {${n(a)} - ${n(mean)}/${n(Number(sd.toPrecision(4)))}} ≈ ${n(Number(za.toFixed(2)))}`, undefined, 'z'); add('Read the bell curve', `P ≈ ${P4(p)}`, 'From a table, or normalcdf on a calculator.', 'p'); text = side === 'between' ? `between ${show(a)} and ${show(b)}` : `${side === 'over' ? 'above' : 'below'} ${show(a)}`; if (side !== 'between') asks.push(askNum({ id: 'z', teach: 'See how many of those spreads away your value is.', prompt: 'What’s z?', answer: za, why: '(value − center) ÷ spread.', after: `z ≈ ${n(Number(za.toFixed(2)))}` })); asks.push(askPick({ id: 'p', teach: 'Look it up on the normal curve.', prompt: 'So the chance is about…', options: [p, p > 0.5 ? 1 - p : 1 - p, p / 2 + (p < 0.05 ? 0.2 : 0)].map((v) => pc(v)).filter((v, j, l) => l.indexOf(v) === j), why: `z of ${np(Number(za.toFixed(2)))}, on the side you want.`, after: `P ≈ ${P4(p)}` })); }
  const answer: Markup = wants ? `P ≈ ${P4(p)}` : `"mean" ${n(mean)},  "spread" ${n(Number(sd.toPrecision(4)))}`;
  return { ok: true, answer, answerPlain: plain(answer), answerSize: 'lg', steps, label: 'Sampling distribution', caption: wants ? `About ${pc(p)} of samples give a ${o.what} ${text}.` : `Most samples land between ${show(mean - 2 * sd)} and ${show(mean + 2 * sd)}.`, details: [...(wants ? [{ label: 'Center', value: n(mean) }, { label: 'Spread (standard error)', value: n(Number(sd.toPrecision(4))) }] : []), { label: 'Bell curve?', value: o.checks.ok ? '"yes"' : '"not quite"' }], figure: o.pile, things: [{ ...meanAndSD(mean, sd, undefined, false, `Mean and SD of the sample ${o.what}s`), ofSamples: true }], quantities: [{ key: 'se', label: 'Standard error', symbol: 'SE', value: sd }, ...(wants ? [{ key: 'p', label: 'Probability', symbol: 'P', value: p, dim: 'fraction' }] : [])],
    asks: [askPick({ id: 'c', teach: `Every sample gives a slightly different ${o.what}. Picture taking **thousands** of samples and making a graph of what they gave.`, prompt: 'Where would the middle of that graph be?', options: ['At the true value', 'A bit below it', 'Anywhere: it’s random'], why: 'Some land high, some low. They balance.', after: `μ_{${o.hat}} = ${n(mean)}` }), askNum({ id: 's', teach: `Bigger samples wobble less. The spread shrinks with the **square root** of the sample size.`, prompt: 'What’s the spread?', context: `σ_{${o.hat}} = ${o.sdF}`, answer: sd, slip: [[o.big, `Don’t forget to divide by ${o.root}.`]], why: 'Work out the inside, then the root.', after: `σ_{${o.hat}} ${eqn(sd)}` }), ...asks],
    guide: { goal: `Find what samples tend to give, and how much they vary.`, idea: 'One sample is luck. But if you took **thousands**, their answers would pile up in a bell curve around the truth. That curve tells you how far off yours might be.', plan: o.plan, watch: ['This is the spread of **samples**, not of people.', 'Four times the sample only halves the spread.'], check: 'Take 1000 samples in the picture and compare.' } };
}
function prop(i: Inputs): KitOk {
  const [p, k] = [pct(i, 'p', 'the true share'), num(i, 'n', 'the sample size', { int: true, min: 2, max: 1e6 })]; if (p <= 0 || p >= 1) fail('The true share has to be between 0 and 100%.', 'p'); const sd = Math.sqrt((p * (1 - p)) / k); const [y, m] = [k * p, k * (1 - p)]; const ok = y >= 10 && m >= 10; const lo = Math.max(-0.5 / k, p - 4.2 * sd); const hi = Math.min(1 + 0.5 / k, p + 4.2 * sd);
  // One bar for each possible count while they fit, so no bar is left empty by rounding.
  const [first, last] = [Math.ceil(lo * k - 1e-9), Math.floor(hi * k + 1e-9)]; const per = Math.max(1, Math.ceil((last - first + 1) / 34)); const bins = Math.ceil((last - first + 1) / per); const x0 = (first - 0.5) / k; const draw = (r: () => number) => { if (k <= 2000) { let c = 0; for (let j = 0; j < k; j++) if (r() < p) c++; return c / k; } return Math.round((p + sd * gauss(r)) * k) / k; };
  return finish({ i, mean: p, sd, share: true, sdF: `√{{p(1 - p)/n}} = √{{${n(p)} · ${n(1 - p)}/${n(k)}}}`, what: 'share', hat: 'p̂', big: Math.sqrt(p * (1 - p)), root: '√n', checks: { ok, eq: `np = ${n(y)},   n(1 - p) = ${n(m)}`, note: ok ? 'Both are at least 10, so yes.' : 'One of them is under 10, so the curve is lopsided and the chances are rough.' }, plan: ['Center: p.', 'Spread: √(p(1 − p) ÷ n).', 'Both np and n(1 − p) at least 10? Then use the bell curve.'], pile: <Pile key={`${p}|${k}`} draw={draw} lo={x0} hi={x0 + (bins * per) / k} bins={bins} mid={p} curve={(x) => normPdf((x - p) / sd) / sd} word={(t, a) => `${t.toLocaleString('en-US')} sample${t === 1 ? '' : 's'} of ${np(k)}, averaging ${pc(a)}.`} /> });
}
function meanOf(i: Inputs): KitOk {
  const [mu, sg, k] = [num(i, 'mu', 'the true mean'), num(i, 'sg', 'the standard deviation', { above: 0 }), num(i, 'n', 'the sample size', { int: true, min: 1, max: 1e6 })]; const sd = sg / Math.sqrt(k); const ok = k >= 30;
  // Drawn from a lopsided crowd, so the bell curve that comes out isn't cheating.
  const draw = (r: () => number) => { if (k > 1000) return mu + sd * gauss(r); let s = 0; for (let j = 0; j < k; j++) s += -Math.log(1 - r()) - 1; return mu + (sg * s) / k; };
  return finish({ i, mean: mu, sd, share: false, sdF: `{σ/√{n}} = {${n(sg)}/√{${n(k)}}}`, what: 'mean', hat: 'x̄', big: sg, root: '√n', checks: { ok, eq: `n = ${n(k)}`, note: ok ? 'At least 30, so yes, whatever the population looks like. That’s the central limit theorem.' : 'Under 30, so only if the population itself is close to a bell curve.' }, plan: ['Center: μ.', 'Spread: σ ÷ √n.', 'n at least 30? Then use the bell curve.'], pile: <Pile key={`${mu}|${sg}|${k}`} draw={draw} lo={mu - 4.2 * sd} hi={mu + 4.2 * sd} bins={33} mid={mu} curve={(x) => normPdf((x - mu) / sd) / sd} word={(t, a) => `${t.toLocaleString('en-US')} sample${t === 1 ? '' : 's'} of ${np(k)} from a very lopsided crowd, averaging ${np(Number(a.toPrecision(4)))}.`} /> });
}

const THING: Choice = { kind: 'choice', key: 'c_what', label: 'Throw', options: [{ id: 'coin', label: 'coins' }, { id: 'dice', label: 'dice, add them' }, { id: 'six', label: 'dice, count sixes' }] };
/** The chance of exactly v out of k, as a natural log: stays right however big k gets. */
function logBinom(k: number, v: number, p: number): number {
  if (v === 0) return k * Math.log1p(-p);
  if (v === k) return k * Math.log(p);
  const q = v / k; const off = v - k * p;
  const spread = v * Math.log1p(off / (k * p)) + (k - v) * Math.log1p(-off / (k * (1 - p)));
  return -spread - 0.5 * Math.log(2 * Math.PI * k * q * (1 - q)) + (1 / k - 1 / v - 1 / (k - v)) / 12;
}
/** The chance of k dice adding to v, as a natural log (tilt the dice until v is their average, then use the bell curve there). */
function logDice(k: number, v: number): number {
  if (v === k || v === 6 * k) return -k * Math.log(6);
  const m = v / k;
  const at = (t: number) => { const f = [1, 2, 3, 4, 5, 6].map((x) => Math.exp(t * (x - 3.5))); const z = f.reduce((a, b) => a + b, 0); const u = f.reduce((a, b, j) => a + b * (j + 1), 0) / z; return { z, u, s: f.reduce((a, b, j) => a + b * (j + 1 - u) ** 2, 0) / z }; };
  let [lo, hi] = [-60, 60];
  for (let j = 0; j < 90; j++) { const mid = (lo + hi) / 2; if (at(mid).u < m) lo = mid; else hi = mid; }
  const t = (lo + hi) / 2; const { z, s } = at(t);
  return k * (Math.log(z / 6) - t * (m - 3.5)) - 0.5 * Math.log(2 * Math.PI * k * s);
}
/** "P ≈ 0.02", or a power of ten when it's too small to be anything else. */
const prob = (p: number, log: number): Markup => (p < 1e-300 ? `P ≈ 10^{${n(Math.round(log / Math.LN10))}}` : `P ${eqn(p)}`);
function toss(i: Inputs): KitOk {
  const what = choiceOf(THING, i); const k = num(i, 'n', 'how many you throw', { int: true, min: 1 }); const p = what === 'coin' ? 0.5 : 1 / 6; const lo = what === 'dice' ? k : 0; const hi = what === 'dice' ? 6 * k : k; const T0 = has(i, 't') ? num(i, 't', 'the total', { int: true }) : null; if (T0 !== null && (T0 < lo || T0 > hi)) fail(`It can only be from ${lo} to ${hi}.`, 't');
  // Chances of each total, one die at a time.
  const lots = k > (what === 'dice' ? 300 : 1000); let ways = [1]; if (what === 'dice' && !lots) for (let j = 0; j < k; j++) { const w = Array(ways.length + 5).fill(0) as number[]; ways.forEach((v, s) => { for (let f = 0; f < 6; f++) w[s + f] += v / 6; }); ways = w; } const logP = (v: number) => (what === 'dice' ? logDice(k, v) : logBinom(k, v, p)); const P = (v: number) => (lots ? Math.exp(logP(v)) : what === 'dice' ? ways[v - k] ?? 0 : binomPmf(k, v, p)); const mean = what === 'dice' ? 3.5 * k : k * p; const sd = what === 'dice' ? Math.sqrt((35 / 12) * k) : Math.sqrt(k * p * (1 - p)); const name = what === 'coin' ? 'heads' : what === 'dice' ? 'total' : 'sixes'; const { steps, add } = stepList();
  add('On average', what === 'dice' ? `${n(k)} · 3.5 = ${n(mean)}` : `${n(k)} · ${what === 'coin' ? '{1/2}' : '{1/6}'} ${eqn(mean)}`, what === 'dice' ? 'One die averages 3.5: halfway from 1 to 6.' : undefined, 'm'); add('Give or take', what === 'dice' ? `√{${n(k)} · {35/12}} ${eqn(sd)}` : `√{${n(k)} · ${what === 'coin' ? '{1/2} · {1/2}' : '{1/6} · {5/6}'}} ${eqn(sd)}`, 'The standard deviation.', 's');
  if (T0 !== null) add(`Exactly ${T0}`, what === 'dice' ? (k <= 6 ? `{${n(Math.round(P(T0) * 6 ** k))}/${n(6 ** k)}} ${eqn(P(T0))}` : prob(P(T0), logP(T0))) : `C(${k}, ${T0}) · ${what === 'coin' ? `({1/2})^{${k}}` : `({1/6})^{${T0}} · ({5/6})^{${k - T0}}`} ${prob(P(T0), logP(T0)).slice(2)}`, what === 'dice' ? 'Ways to roll it, over all the ways the dice can land.' : `${k <= 40 ? `${choose(k, T0)} ways to pick which ones.` : 'All the ways to pick which ones.'}`, 'p');
  // Too unlikely for a computer's smallest number, but its zeros can still be counted.
  const tiny = T0 !== null && P(T0) < 1e-300; const answer: Markup = tiny ? `P ≈ 10^{${n(Math.round(logP(T0) / Math.LN10))}}` : T0 !== null ? `P ≈ ${P(T0) < 0.0001 ? n(P(T0), 3) : P4(P(T0))}` : `"about" ${n(Number(mean.toPrecision(4)))}`; const a = Math.max(lo, Math.floor(mean - 4.2 * sd)); const b = Math.min(hi, Math.ceil(mean + 4.2 * sd)); const per = Math.max(1, Math.ceil((b - a + 1) / 40)); const bins = Math.ceil((b - a + 1) / per);
  return { ok: true, answer, answerPlain: plain(answer), answerSize: 'xl', steps, label: what === 'coin' ? 'Tossing coins' : 'Rolling dice', caption: T0 !== null ? `The chance of exactly ${T0}${what === 'dice' ? '' : ` ${name}`}${P(T0) > 0 ? `: about 1 in ${np(Number((1 / P(T0)).toPrecision(3)))}` : ''}.` : `${what === 'dice' ? 'The usual total' : `The usual number of ${name}`}, give or take ${np(Number(sd.toPrecision(3)))}.`, details: T0 !== null ? [{ label: 'On average', value: n(Number(mean.toPrecision(4))) }, { label: 'Give or take', value: n(Number(sd.toPrecision(3))) }] : [{ label: 'Give or take', value: n(Number(sd.toPrecision(3))) }],
    figure: <Pile key={`${what}|${k}`} lo={a - 0.5} hi={a - 0.5 + bins * per} bins={bins} mid={mean} draw={(r) => { if (k > 5000) return Math.max(lo, Math.min(hi, Math.round(mean + sd * gauss(r)))); let s = 0; for (let j = 0; j < k; j++) s += what === 'dice' ? 1 + Math.floor(r() * 6) : r() < p ? 1 : 0; return s; }} curve={k >= 10 ? (x) => normPdf((x - mean) / sd) / sd : undefined} word={(t, m) => `${t.toLocaleString('en-US')} throw${t === 1 ? '' : 's'}, averaging ${np(Number(m.toPrecision(4)))}.`} />, things: [meanAndSD(mean, sd)], quantities: [...(T0 !== null && !tiny ? [{ key: 'P', label: 'Probability', symbol: 'P', value: P(T0), dim: 'fraction' }] : []), { key: 'm', label: 'Average', symbol: 'μ', value: mean }, { key: 'sd', label: 'Standard deviation', symbol: 'σ', value: sd }],
    asks: [askNum({ id: 'm', teach: what === 'dice' ? 'One die averages **3.5**. Dice don’t affect each other, so just multiply.' : 'Multiply how many you throw by the chance of each one.', prompt: what === 'dice' ? 'What total do you expect on average?' : `How many ${name} do you expect?`, answer: mean, why: what === 'dice' ? `${k} × 3.5.` : `${k} × ${what === 'coin' ? '½' : '1/6'}.`, after: n(Number(mean.toPrecision(4))) }), askPick({ id: 'l', teach: 'Real throws wobble around that number.', prompt: 'You’ve had 5 heads in a row. What’s the chance the next is heads?'.replace(/heads/g, what === 'coin' ? 'heads' : 'sixes').replace('is sixes', 'is a six'), options: [what === 'coin' ? 'Still 1/2' : 'Still 1/6', 'Less: it’s due to change', 'More: it’s on a streak'], why: 'Coins and dice don’t remember.', after: what === 'coin' ? '{1/2}' : '{1/6}' })],
    guide: { goal: 'See what coins and dice really do.', idea: 'Any one throw is a surprise. But **lots of throws** always make the same shape. Try it: press Take 1000.', plan: ['Expected = how many × chance.', 'Spread = √(n × p × (1 − p)).'], watch: ['The average doesn’t have to be a number you can throw.'], check: 'The pile should be tallest near the average.' } };
}
const kit: KitDef = {
  modes: [
    { id: 'prop', label: 'Shares', title: 'Samples of yes or no', solve: prop, fields: [SIDE, N('p', 'True share', false, '60%'), N('n', 'Sample size'), N('a', 'Value', true, '65%'), N('b', 'And (for between)', true)], examples: [{ p: '60%', n: '150', a: '65%' }, { p: '0.1', n: '40' }, { p: '50%', n: '1000', a: '47%', b: '53%', c_side: 'between' }], make: (r, c) => { const p = pick(r, [40, 50, 60, 75]); return { p: `${p}%`, n: String(pick(r, [50, 100, 150, 400])), a: `${choiceOf(SIDE, c) === 'over' ? p + 5 : p - 5}%`, b: choiceOf(SIDE, c) === 'between' ? `${p + 5}%` : '' }; } },
    { id: 'mean', label: 'Averages', title: 'The central limit theorem', solve: meanOf, fields: [SIDE, N('mu', 'True mean μ'), N('sg', 'Standard deviation σ'), N('n', 'Sample size'), N('a', 'Value', true), N('b', 'And (for between)', true)], examples: [{ mu: '100', sg: '15', n: '36', a: '104' }, { mu: '68', sg: '3', n: '9' }], make: (r, c) => { const mu = pick(r, [50, 100, 500]); const n0 = pick(r, [25, 36, 64, 100]); const sg = pick(r, [10, 12, 20]); const d = pick(r, [2, 3, 4]); return { mu: String(mu), sg: String(sg), n: String(n0), a: String(choiceOf(SIDE, c) === 'over' ? mu + d : mu - d), b: choiceOf(SIDE, c) === 'between' ? String(mu + d) : '' }; } },
    { id: 'toss', label: 'Coins & dice', title: 'Throw them a thousand times', solve: toss, fields: [THING, N('n', 'How many'), N('t', 'Exactly this many', true)], examples: [{ n: '10', t: '5' }, { n: '2', t: '7', c_what: 'dice' }, { n: '30', c_what: 'six' }], make: (r, c) => { const w = choiceOf(THING, c); const k = w === 'dice' ? pick(r, [2, 3, 4]) : pick(r, [6, 10, 12, 20]); return { n: String(k), t: String(w === 'dice' ? pick(r, [k + 3, k * 3, k * 4]) : w === 'coin' ? Math.floor(k / 2) + pick(r, [-1, 0, 1]) : pick(r, [1, 2, 3])) }; } },
  ],
  khan: [khan('unit', 'Statistics: Sampling distributions', 'https://www.khanacademy.org/math/statistics-probability/sampling-distributions-library')],
};
export default kit;
