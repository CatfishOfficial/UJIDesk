import { meanAndSD, yesOutOf } from '../../links/sets';
import type { Thing } from '../../links/things';
import { useState } from 'react';
import type { Markup } from '../../math/markup';
import { rng } from '../../math/challenge';
import { askNum, askPick, choiceOf, fail, has, int, khan, n, np, num, pick, stepList, type Inputs, type KitDef, type KitField, type KitOk } from '../kit';
import { Plot, Stack } from '../figures';
import { normInv, normPdf, tInv, tPdf } from './dist';
import { plain } from './geo';

/** Confidence intervals for proportions and means, one group or two, and how big a sample to take. */

type Choice = Extract<KitField, { kind: 'choice' }>;
export const pct = (i: Inputs, key: string, what: string): number => { const raw = (i[key] ?? '').trim(); const v = num({ ...i, [key]: raw.replace('%', '') }, key, what, { min: 0 }); return raw.endsWith('%') || v > 1 ? v / 100 : v; };
const LEVEL: KitField = { kind: 'num', key: 'C', label: 'Confidence', placeholder: '95', suffix: '%' };
const level = (i: Inputs) => { const v = has(i, 'C') ? num({ ...i, C: i.C.replace('%', '') }, 'C', 'the confidence level', { above: 0 }) : 95; const c = v < 1 ? v : v / 100; if (c >= 1) fail('100% sure isn’t possible. Try 95 or 99.', 'C'); return c; };
export const P4 = (v: number): Markup => (v !== 0 && Math.abs(v) < 0.00005 ? n(v, 3) : String(Number(v.toFixed(4))));
const near = (v: number) => (Math.abs(v - Number(v.toFixed(4))) < 1e-9 ? '=' : '≈');
const pc = (v: number, d = 1) => `${np(Number((v * 100).toFixed(d)))}%`;
const star = (c: number, df?: number) => (df === undefined ? normInv((1 + c) / 2) : tInv((1 + c) / 2, df));
const S3 = (v: number) => n(Number(v.toFixed(3)));

/** Sample after sample, with the interval each one gives. The ones that miss are coral. */
function Catch({ mid, me, c, what }: { mid: number; me: number; c: number; what: string }) {
  const [seed, set] = useState(1);
  const N = 25;
  const z = normInv((1 + c) / 2);
  const r = rng(seed * 7919 + 13);
  const rows = Array.from({ length: N }, () => { const m = mid + (me / z) * normInv(Math.min(0.99999, Math.max(0.00001, r()))); return { m, ok: Math.abs(m - mid) <= me }; });
  const span = me * 3.1;
  const X = (v: number) => 160 + ((v - mid) / span) * 150;
  const hit = rows.filter((q) => q.ok).length;
  return (
    <div className="kit-live">
      <svg className="fig sci" viewBox="0 0 320 172" role="img" aria-label={`${hit} of ${N} samples caught the true ${what}`}>
        <path className="kit-guide" data-tone="ink" d="M160,4 V168" />
        {rows.map((q, k) => <g key={`${seed}-${k}`} className="kit-pop" style={{ animationDelay: `${k * 22}ms` }}><path className="kit-curve" data-tone={q.ok ? 'accent' : 'coral'} style={{ strokeWidth: 1.8 }} d={`M${X(q.m - me)},${8 + k * 6.4} H${X(q.m + me)}`} /><circle className="kit-dot" data-tone={q.ok ? 'accent' : 'coral'} cx={X(q.m)} cy={8 + k * 6.4} r={1.6} /></g>)}
      </svg>
      <div className="kit-mover-row"><button type="button" className="btn btn-sm" onClick={() => set(seed + 1)}>Take {N} samples</button><span className="kit-note">{`${hit} of ${N} caught the real ${what}. In the long run, ${pc(c, 1)} do.`}</span></div>
    </div>
  );
}
function Interval({ mid, me, pdf, label, share }: { mid: number; me: number; pdf: (z: number) => number; label: string; share?: boolean }) {
  // The curve is drawn so the margin of error sits at the critical value.
  return <Plot label={label} x={[-1, 1]} y={[-0.3, 1.12]} h={140} yAxis={false} numbers={false} curves={[{ f: pdf }]} shade={[{ f: pdf, from: -0.55, to: 0.55 }]}>{(X, Y) => <g><path className="fig-axis" d={`M${X(-1)},${Y(0)} H${X(1)}`} />{[-0.55, 0, 0.55].map((q, k) => <g key={q}><circle className="kit-dot" data-tone={k === 1 ? 'ink' : 'coral'} cx={X(q)} cy={Y(0)} r={4.5} /><text className="fig-label kit-point-label" x={X(q)} y={Y(0) + 19} textAnchor="middle">{share ? pc(mid + (k - 1) * me, 1) : np(Number((mid + (k - 1) * me).toPrecision(5)))}</text></g>)}</g>}</Plot>;
}
const scaled = (pdf: (z: number) => number, zs: number) => (q: number) => pdf((q / 0.55) * zs) / pdf(0);

interface Common { things: Thing[]; est: number; estM: Markup; estName: Markup; se: number; seM: Markup; seF: Markup; crit: number; df?: number; c: number; what: string; about: string; label: string; share?: boolean; extra?: KitOk['details']; checks: Markup[]; checkNote: string; asks0: KitOk['asks']; zeroNote?: boolean }
function finish(o: Common, add: ReturnType<typeof stepList>['add'], steps: KitOk['steps']): KitOk {
  const me = o.crit * o.se;
  const [lo, hi] = [o.est - me, o.est + me];
  const t = o.df !== undefined;
  const s = t ? 't' : 'z';
  add('Is the sample good enough?', o.checks.join(',   '), o.checkNote);
  add('Standard error', `SE = ${o.seF} ≈ ${P4(o.se)}`, 'How much the result bounces around from sample to sample.', 'se');
  add('Critical value', `${s}* ≈ ${S3(o.crit)}${t ? `   "with" ${n(Number(o.df!.toFixed(2)))} "degrees of freedom"` : ''}`, `The middle ${pc(o.c, 1)} of the ${t ? 't' : 'normal'} curve is within ${np(Number(o.crit.toFixed(3)))} of the center.`, 'crit');
  add('Margin of error', `ME = ${S3(o.crit)} · ${P4(o.se)} ≈ ${P4(me)}`, undefined, 'me');
  add('Go that far both ways', `${o.estM} ± ${P4(me)}  →  ${P4(lo)} "to" ${P4(hi)}`, undefined, 'ans');
  const answer = `${P4(lo)} "to" ${P4(hi)}`;
  return {
    ok: true, answer, answerPlain: plain(answer), answerSize: 'xl', steps, label: o.label, caption: `We’re ${pc(o.c, 1)} confident ${o.about} is between ${o.share ? pc(lo) : np(Number(lo.toPrecision(5)))} and ${o.share ? pc(hi) : np(Number(hi.toPrecision(5)))}.`,
    details: [{ label: 'Margin of error', value: `± ${P4(me)}` }, { label: 'Standard error', value: P4(o.se) }, { label: 'Critical value', value: `${s}* = ${S3(o.crit)}` }, ...(o.extra ?? []), ...(o.zeroNote ? [{ label: 'Is there a real difference?', value: lo > 0 || hi < 0 ? '"Yes: 0 isn’t inside"' : '"Can’t tell: 0 is inside"' }] : [])],
    figure: <Stack><Interval mid={o.est} me={me} pdf={scaled((z) => (t ? tPdf(z, o.df!) : normPdf(z)), o.crit)} label="The interval, with the estimate in the middle" share={o.share} /><Catch mid={o.est} me={me} c={o.c} what={o.what} /></Stack>,
    things: o.things,
    quantities: [{ key: 'lo', label: 'Lower end', symbol: 'L', value: lo }, { key: 'hi', label: 'Upper end', symbol: 'U', value: hi }],
    asks: [
      ...o.asks0,
      askNum({ id: 'se', teach: 'Another sample would give a slightly different answer. The **standard error** is the typical size of that wobble.', prompt: 'What’s the standard error?', context: `SE = ${o.seF}`, answer: o.se, why: 'Work out the inside first, then the root.', after: `SE ≈ ${P4(o.se)}` }),
      askNum({ id: 'crit', teach: `How many standard errors do you need to go to cover ${pc(o.c, 1)}? A table or calculator gives it.${t ? ' Using s instead of the real σ adds some doubt, so use **t**, which is a bit wider than z.' : ''}`, prompt: `What’s ${s}*?`, answer: o.crit, why: t ? `invT, with ${np(Number(o.df!.toFixed(2)))} degrees of freedom.` : 'The usual ones: 1.645 for 90%, 1.960 for 95%, 2.576 for 99%.', after: `${s}* ≈ ${S3(o.crit)}` }),
      askNum({ id: 'me', teach: 'Multiply the two. That’s the **margin of error**, the ± part.', prompt: 'What’s the margin of error?', answer: me, why: 'Critical value × standard error.', after: `ME ≈ ${P4(me)}` }),
      askNum({ id: 'ans', teach: 'Go that far down and that far up from your estimate.', prompt: 'What’s the lower end?', answer: lo, slip: [[hi, 'That’s the upper end.']], why: 'Estimate minus margin.', after: answer }),
      askPick({ id: 'mean', teach: `The interval either caught the real ${o.what} or it didn’t. The confidence is about the **method**.`, prompt: `What does “${pc(o.c, 1)} confident” mean?`, options: [`${pc(o.c, 1)} of samples give an interval that catches the real one`, `${pc(o.c, 1)} of the data is in the interval`, `The real one moves in and out of the interval`], why: 'Take lots of samples in the picture and watch how many catch it.', after: answer }),
    ],
    guide: { goal: `Estimate the real ${o.what} from a sample, with an honest “give or take”.`, idea: 'A sample gives one number, and it’s surely a bit off. So give a **range** instead: the estimate, plus and minus a margin of error.', plan: ['Estimate.', 'Standard error.', `${s}* for the confidence you want.`, 'Estimate ± critical value × SE.'], watch: ['More confidence makes a **wider** interval.', 'Four times the sample only halves the margin.'], check: 'The estimate should be exactly in the middle.' },
  };
}

function prop(i: Inputs): KitOk {
  const N = num(i, 'n', 'the sample size', { int: true, min: 1 });
  const x = num(i, 'x', 'how many said yes', { int: true, min: 0 });
  if (x > N) fail('That’s more than the whole sample.', 'x');
  if (x === 0 || x === N) fail('With all or none, this method breaks down: the standard error would be 0.', 'x');
  const c = level(i);
  const p = x / N;
  const { steps, add } = stepList();
  add('The sample’s proportion', `p̂ = {${n(x)}/${n(N)}} ${near(p)} ${P4(p)}`, undefined, 'est');
  const ok = x >= 10 && N - x >= 10;
  return finish({ things: [yesOutOf(x, N)], est: p, estM: P4(p), estName: 'p̂', se: Math.sqrt((p * (1 - p)) / N), seM: '', seF: `√{{p̂(1 - p̂)/n}} = √{{${P4(p)} · ${P4(1 - p)}/${n(N)}}}`, crit: star(c), c, what: 'proportion', about: 'the real proportion', label: `${pc(c, 1)} interval for ${np(x)} out of ${np(N)}`, share: true, checks: [`${n(x)} "yes"`, `${n(N - x)} "no"`], checkNote: ok ? 'Both are at least 10, so the normal curve fits. The sample should also be random.' : 'One of these is under 10, so the normal curve isn’t a great fit. Take the answer as a rough one.', asks0: [askNum({ id: 'est', teach: 'Start with your best guess: the proportion in the sample. It’s called **p-hat**.', prompt: 'What’s p̂, as a decimal?', answer: p, why: `${np(x)} ÷ ${np(N)}`, after: `p̂ ${near(p)} ${P4(p)}` })] }, add, steps);
}
const SD: Choice = { kind: 'choice', key: 'c_sd', label: 'The standard deviation is', options: [{ id: 's', label: 'from the sample (t)' }, { id: 'o', label: 'known for everyone (z)' }] };
function mean(i: Inputs): KitOk {
  const m = num(i, 'm', 'the sample’s mean');
  const s = num(i, 's', 'the standard deviation', { above: 0 });
  const N = num(i, 'n', 'the sample size', { int: true, min: 2 });
  const c = level(i);
  const t = choiceOf(SD, i) === 's';
  const { steps, add } = stepList();
  return finish({ things: [meanAndSD(m, s, N, t)], est: m, estM: n(m), estName: 'x̄', se: s / Math.sqrt(N), seM: '', seF: `{${t ? 's' : 'σ'}/√{n}} = {${n(s)}/√{${n(N)}}}`, crit: star(c, t ? N - 1 : undefined), df: t ? N - 1 : undefined, c, what: 'mean', about: 'the real mean', label: `${pc(c, 1)} interval for a mean of ${np(m)}`, checks: [`n = ${n(N)}`], checkNote: N >= 30 ? 'At least 30, so the averages follow a bell curve whatever the data looks like.' : 'Under 30, so this only works if the data itself is roughly bell-shaped with no wild outliers.', asks0: [askPick({ id: 'which', teach: 'If you only know the **sample’s** standard deviation, there’s extra doubt. The t curve allows for that.', prompt: 'Which curve do you need here?', options: t ? ['t', 'z'] : ['z', 't'], why: t ? 'The standard deviation came from the sample.' : 'The real σ is known.', after: `SE = {${t ? 's' : 'σ'}/√{n}}` })] }, add, steps);
}
const KIND: Choice = { kind: 'choice', key: 'c_two', label: 'Compare', options: [{ id: 'p', label: 'two proportions' }, { id: 'm', label: 'two means' }] };
/** Welch's degrees of freedom. */
export const welch = (s1: number, n1: number, s2: number, n2: number) => { const [a, b] = [s1 ** 2 / n1, s2 ** 2 / n2]; return (a + b) ** 2 / (a ** 2 / (n1 - 1) + b ** 2 / (n2 - 1)); };
function two(i: Inputs): KitOk {
  const c = level(i);
  const { steps, add } = stepList();
  if (choiceOf(KIND, i) === 'p') {
    const [x1, n1, x2, n2] = [num(i, 'x1', 'the first count', { int: true, min: 0 }), num(i, 'n1', 'the first sample size', { int: true, min: 1 }), num(i, 'x2', 'the second count', { int: true, min: 0 }), num(i, 'n2', 'the second sample size', { int: true, min: 1 })];
    if (x1 > n1) fail('That’s more than the whole first sample.', 'x1');
    if (x2 > n2) fail('That’s more than the whole second sample.', 'x2');
    const [p, q] = [x1 / n1, x2 / n2];
    const se = Math.sqrt((p * (1 - p)) / n1 + (q * (1 - q)) / n2);
    if (se === 0) fail('With all or none in both groups, this method breaks down.', 'x1');
    add('Each proportion', `p̂_1 = {${n(x1)}/${n(n1)}} ${near(p)} ${P4(p)},   p̂_2 = {${n(x2)}/${n(n2)}} ${near(q)} ${P4(q)}`);
    add('The difference', `p̂_1 - p̂_2 ${near(p - q)} ${P4(p - q)}`, undefined, 'est');
    const least = Math.min(x1, n1 - x1, x2, n2 - x2);
    return finish({ things: [yesOutOf(x1, n1, 'First group', 'g1'), yesOutOf(x2, n2, 'Second group', 'g2')], est: p - q, estM: P4(p - q), estName: '', se, seM: '', seF: `√{{${P4(p)} · ${P4(1 - p)}/${n(n1)}} + {${P4(q)} · ${P4(1 - q)}/${n(n2)}}}`, crit: star(c), c, what: 'difference', about: 'the real difference', share: true, zeroNote: true, label: `Difference between ${np(x1)}/${np(n1)} and ${np(x2)}/${np(n2)}`, checks: [`"smallest count" ${n(least)}`], checkNote: least >= 10 ? 'Every “yes” and “no” count is at least 10, so the normal curve fits.' : 'One of the counts is under 10, so take this as a rough answer.', asks0: [askNum({ id: 'est', teach: 'Work out each proportion, then subtract. That difference is your best guess.', prompt: 'What’s p̂₁ − p̂₂?', answer: p - q, why: 'First minus second.', after: `p̂_1 - p̂_2 ${near(p - q)} ${P4(p - q)}` })] }, add, steps);
  }
  const [m1, s1, n1] = [num(i, 'm1', 'the first mean'), num(i, 's1', 'the first standard deviation', { above: 0 }), num(i, 'n1', 'the first sample size', { int: true, min: 2 })];
  const [m2, s2, n2] = [num(i, 'm2', 'the second mean'), num(i, 's2', 'the second standard deviation', { above: 0 }), num(i, 'n2', 'the second sample size', { int: true, min: 2 })];
  const df = welch(s1, n1, s2, n2);
  add('The difference', `x̄_1 - x̄_2 = ${n(m1)} - ${m2 < 0 ? `(${n(m2)})` : n(m2)} = ${n(m1 - m2)}`, undefined, 'est');
  return finish({ things: [meanAndSD(m1, s1, n1, true, 'First group', 'g1'), meanAndSD(m2, s2, n2, true, 'Second group', 'g2')], est: m1 - m2, estM: n(m1 - m2), estName: '', se: Math.sqrt(s1 ** 2 / n1 + s2 ** 2 / n2), seM: '', seF: `√{{${n(s1)}^2/${n(n1)}} + {${n(s2)}^2/${n(n2)}}}`, crit: star(c, df), df, c, what: 'difference', about: 'the real difference in means', zeroNote: true, label: `Difference between means ${np(m1)} and ${np(m2)}`, checks: [`n_1 = ${n(n1)}`, `n_2 = ${n(n2)}`], checkNote: Math.min(n1, n2) >= 30 ? 'Both are at least 30, so the averages follow a bell curve.' : 'One is under 30, so this needs data that’s roughly bell-shaped with no wild outliers.', extra: [{ label: 'Degrees of freedom', value: n(Number(df.toFixed(2))) }], asks0: [askNum({ id: 'est', teach: 'Your best guess for the real difference is the difference in the samples.', prompt: 'What’s x̄₁ − x̄₂?', answer: m1 - m2, why: 'First minus second.', after: `x̄_1 - x̄_2 = ${n(m1 - m2)}` })] }, add, steps);
}
const FOR: Choice = { kind: 'choice', key: 'c_for', label: 'For a', options: [{ id: 'p', label: 'proportion' }, { id: 'm', label: 'mean' }] };
function sizeOf(i: Inputs): KitOk {
  const c = level(i);
  const z = star(c);
  const { steps, add } = stepList();
  const forP = choiceOf(FOR, i) === 'p';
  const E = forP ? pct(i, 'E', 'the margin of error') : num(i, 'E', 'the margin of error', { above: 0 });
  if (E <= 0) fail('The margin has to be more than 0.', 'E');
  const guess = forP ? (has(i, 'g') ? pct(i, 'g', 'the guess') : 0.5) : 0;
  if (forP && (guess <= 0 || guess >= 1)) fail('The guess has to be between 0 and 1.', 'g');
  const s = forP ? 0 : num(i, 's', 'the standard deviation', { above: 0 });
  const raw = forP ? (z / E) ** 2 * guess * (1 - guess) : ((z * s) / E) ** 2;
  // 384.146 rounds up; 385 on the nose (from tidy numbers) doesn't.
  const N = Math.max(1, Math.ceil(raw - 1e-9));
  add('Critical value', `z* ≈ ${S3(z)}`, `For ${pc(c, 1)} confidence.`, 'crit');
  const f: Markup = forP ? 'n = ({z*/ME})^2 · p(1 - p)' : 'n = ({z* · σ/ME})^2';
  add('Turn the margin of error around', f, forP ? (has(i, 'g') ? undefined : 'With no idea what p is, use 0.5. That’s the worst case, so you can’t come up short.') : undefined, 'f');
  add('Put the numbers in', `${forP ? `({${S3(z)}/${n(E)}})^2 · ${n(guess)} · ${n(1 - guess)}` : `({${S3(z)} · ${n(s)}/${n(E)}})^2`} ≈ ${n(Number(raw.toFixed(2)))}`, undefined, 'raw');
  add('Round up', `n = ${N}`, 'Always up: rounding down would leave the margin a little too big.', 'ans');
  return {
    ok: true, answer: `n = ${N}`, answerPlain: `n = ${N}`, answerSize: 'xl', steps, label: `Sample size for a margin of ${forP ? pc(E, 2) : np(E)}`, caption: `Ask at least ${N.toLocaleString('en-US')}.`, details: [{ label: 'For half the margin', value: `n = ${Math.ceil(raw * 4 - 1e-9)}` }],
    figure: <Plot label="Margin of error against sample size" x={[0, N * 2.6]} y={[0, E * 3]} curves={[{ f: (q) => (q > 0 ? E * Math.sqrt(raw / q) : NaN) }]} hlines={[{ y: E, tone: 'coral' }]} points={[{ x: N, y: E, label: `n = ${N}`, tone: 'coral' }]} xName="sample size" yName="margin" />,
    asks: [
      askNum({ id: 'crit', teach: 'The confidence decides how many standard errors the margin is.', prompt: `What’s z* for ${pc(c, 1)}?`, answer: z, why: '1.645 for 90%, 1.960 for 95%, 2.576 for 99%.', after: `z* ≈ ${S3(z)}` }),
      askNum({ id: 'raw', teach: 'Solve the margin of error formula for n.', prompt: 'What does it come to, before rounding?', context: f, answer: raw, places: 0, why: 'Divide, square, then multiply.', after: `${n(Number(raw.toFixed(2)))}` }),
      askNum({ id: 'ans', teach: 'You can’t ask part of a person, and one too few would miss the target.', prompt: 'So how many do you need?', answer: N, slip: [[Math.floor(raw), 'Round **up**, even if the decimal is small.']], why: 'Round up.', after: `n = ${N}` }),
    ],
    guide: { goal: 'Find how many to ask.', idea: 'Bigger samples are more exact, but slowly: to **halve** the margin you need **four times** as many.', plan: ['z* for the confidence.', 'Put it in the formula.', 'Round up.'], watch: ['Always round up.', 'Write 3% as 0.03.'], check: 'A 3% margin at 95% needs a bit over a thousand people. That’s why polls ask about that many.' },
  };
}

const kit: KitDef = {
  modes: [
    { id: 'prop', label: 'Proportion', title: 'Interval for a percent', solve: prop, fields: [{ kind: 'num', key: 'x', label: 'How many “yes”' }, { kind: 'num', key: 'n', label: 'Out of' }, LEVEL], examples: [{ x: '120', n: '200', C: '95' }, { x: '540', n: '1000', C: '99' }, { x: '45', n: '60', C: '90' }], make: (r) => { const N = 50 * int(r, 2, 20); return { n: String(N), x: String(int(r, Math.ceil(N * 0.25), Math.floor(N * 0.8))), C: pick(r, ['90', '95', '99']) }; } },
    { id: 'mean', label: 'Mean', title: 'Interval for an average', solve: mean, fields: [SD, { kind: 'num', key: 'm', label: 'Sample mean' }, { kind: 'num', key: 's', label: 'Standard deviation' }, { kind: 'num', key: 'n', label: 'Sample size' }, LEVEL], examples: [{ m: '72', s: '8', n: '25', C: '95' }, { m: '500', s: '100', n: '64', C: '90', c_sd: 'o' }, { m: '6.8', s: '1.2', n: '40', C: '99' }], make: (r) => ({ m: String(int(r, 40, 120)), s: String(int(r, 3, 15)), n: String(int(r, 12, 80)), C: pick(r, ['90', '95', '99']) }) },
    { id: 'two', label: 'Two groups', title: 'Interval for a difference', solve: two, fields: (i) => (choiceOf(KIND, i) === 'p' ? [KIND, { kind: 'num', key: 'x1', label: 'First: “yes”' }, { kind: 'num', key: 'n1', label: 'out of' }, { kind: 'num', key: 'x2', label: 'Second: “yes”' }, { kind: 'num', key: 'n2', label: 'out of' }, LEVEL] : [KIND, { kind: 'num', key: 'm1', label: 'First mean' }, { kind: 'num', key: 'm2', label: 'Second mean' }, { kind: 'num', key: 's1', label: 'First SD' }, { kind: 'num', key: 's2', label: 'Second SD' }, { kind: 'num', key: 'n1', label: 'First sample size' }, { kind: 'num', key: 'n2', label: 'Second sample size' }, LEVEL]), examples: [{ x1: '90', n1: '150', x2: '70', n2: '140', C: '95' }, { m1: '82', s1: '9', n1: '32', m2: '77', s2: '11', n2: '35', C: '95', c_two: 'm' }], make: (r, c): Inputs => (c.c_two === 'm' ? { m1: String(int(r, 70, 90)), s1: String(int(r, 5, 12)), n1: String(int(r, 20, 50)), m2: String(int(r, 65, 85)), s2: String(int(r, 5, 12)), n2: String(int(r, 20, 50)), C: '95' } : { x1: String(int(r, 40, 90)), n1: String(int(r, 110, 180)), x2: String(int(r, 40, 90)), n2: String(int(r, 110, 180)), C: '95' }) },
    { id: 'size', label: 'Sample size', title: 'How many to ask', solve: sizeOf, fields: (i) => (choiceOf(FOR, i) === 'p' ? [FOR, { kind: 'num', key: 'E', label: 'Margin of error', placeholder: '3%' }, { kind: 'num', key: 'g', label: 'Guess for p', placeholder: '0.5', optional: true }, LEVEL] : [FOR, { kind: 'num', key: 'E', label: 'Margin of error' }, { kind: 'num', key: 's', label: 'Standard deviation' }, LEVEL]), examples: [{ E: '0.03', C: '95' }, { E: '0.05', g: '0.2', C: '90' }, { E: '2', s: '15', C: '95', c_for: 'm' }], make: (r, c): Inputs => (c.c_for === 'm' ? { E: String(int(r, 1, 5)), s: String(int(r, 6, 30)), C: pick(r, ['90', '95', '99']) } : { E: pick(r, ['0.02', '0.03', '0.04', '0.05']), C: pick(r, ['90', '95', '99']) }) },
  ],
  khan: [khan('unit', 'AP Statistics: proportions', 'https://www.khanacademy.org/math/ap-statistics/xfb5d8e68:inference-for-categorical-data-proportions'), khan('unit', 'AP Statistics: means', 'https://www.khanacademy.org/math/ap-statistics/xfb5d8e68:inference-for-quantitative-data-means')],
};
export default kit;
