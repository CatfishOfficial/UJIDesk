import { dataList } from '../../links/sets';
import type { Thing } from '../../links/things';
import { useState } from 'react';
import type { Markup } from '../../math/markup';
import { parseNumberList } from '../../math/surd';
import { askNum, askPick, choiceOf, eqn, fail, fieldsOf, has, int, khan, n, np, readGrid, stepList, text, type Inputs, type KitDef, type KitField, type KitMode, type KitOk } from '../kit';
import { Bars, MathGrid, Plot, Stack } from '../figures';
import { Wave } from '../toys';
import { chiCdf, chiPdf } from './dist';
import { pct } from './confidence';
import { plain } from './geo';

/** Chi-square: do counts fit what's expected? Goodness of fit, genetics crosses, and two-way tables. */

type Choice = Extract<KitField, { kind: 'choice' }>;
const ALPHA: KitField = { kind: 'num', key: 'al', label: 'Significance α', placeholder: '0.05', optional: true };
const pv = (p: number): Markup => (p < 0.0001 ? n(p, 2, 1e-300) : String(Number(p.toFixed(4))));
const r2 = (v: number) => n(Number(v.toFixed(3)));
/** The χ² that leaves `al` in the tail. */
function critical(al: number, df: number): number {
  let [a, b] = [0, 10 + df * 10];
  while (1 - chiCdf(b, df) > al) b *= 2;
  for (let k = 0; k < 90; k++) { const m = (a + b) / 2; if (1 - chiCdf(m, df) > al) a = m; else b = m; }
  return (a + b) / 2;
}
const alpha = (i: Inputs) => { const v = has(i, 'al') ? pct(i, 'al', 'α') : 0.05; if (v <= 0 || v >= 1) fail('α should be between 0 and 1, like 0.05.', 'al'); return v; };

function Curve({ stat, df, crit }: { stat: number; df: number; crit: number }) {
  const [v, set] = useState(stat);
  const R = Math.max(crit * 1.6, stat * 1.2, df + 4);
  const f = (x: number) => chiPdf(x, df);
  const top = df <= 2 ? 0.5 : f(Math.max(0.01, df - 2)) * 1.15;
  const step = Number((R / 150).toPrecision(1));
  const p = 1 - chiCdf(v, df);
  return (
    <div className="kit-live">
      <Plot label="The chi-square curve, with the tail shaded" x={[0, R]} y={[-top * 0.1, top]} h={140} yAxis={false} curves={[{ f, from: 0.001 }]} shade={[{ f, from: Math.max(v, 0.001), to: R, tone: 'coral' }]} vlines={[{ x: crit, tone: 'ink' }]} points={[{ x: Math.min(R, v), y: 0, tone: 'coral', label: `χ² = ${np(Number(v.toFixed(2)))}` }]} />
      <Wave label="Slide χ²" value={v} min={0} max={R} step={step} onChange={(q) => set(Number(q.toFixed(3)))} format={(q) => np(Number(q.toFixed(2)))} tone="coral" />
      <p className="kit-note">{`${np(Number((p * 100).toPrecision(2)))}% of the time, luck alone gives this much or more. The dashed line is the cutoff, ${np(Number(crit.toFixed(2)))}.`}</p>
    </div>
  );
}

interface Done { things?: Thing[]; i: Inputs; O: number[]; E: number[]; names: string[]; df: number; dfM: Markup; dfWhy: string; label: string; good: string; bad: string; grid?: KitOk['figure']; asks0: KitOk['asks']; guide: KitOk['guide']; h0: string }
function finish(o: Done, add: ReturnType<typeof stepList>['add'], steps: KitOk['steps']): KitOk {
  const al = alpha(o.i);
  const parts = o.O.map((v, k) => (v - o.E[k]) ** 2 / o.E[k]);
  const stat = parts.reduce((a, b) => a + b, 0);
  const p = 1 - chiCdf(stat, o.df);
  const crit = critical(al, o.df);
  const yes = p < al;
  const small = Math.min(...o.E);
  const show = o.O.slice(0, 4).map((v, k) => `{(${n(v)} - ${r2(o.E[k])})^2/${r2(o.E[k])}}`).join(' + ');
  add('How far off is each one?', `χ^2 = "sum of" {(O - E)^2/E} = ${show}${o.O.length > 4 ? ' + …' : ''}`, 'Squared, so too many and too few both count. Divided by E, so being 5 off matters more when you expected 10 than 1,000.', 'one');
  add('Add them up', `χ^2 = ${parts.length <= 6 ? parts.map(r2).join(' + ') + ' ' : ''}${eqn(Number(stat.toFixed(3))).startsWith('=') && Math.abs(stat - Number(stat.toFixed(3))) < 1e-9 ? '=' : '≈'} ${r2(stat)}`, undefined, 'stat');
  add('Degrees of freedom', `df = ${o.dfM} = ${o.df}`, o.dfWhy, 'df');
  add('p-value', `p = P(χ^2 > ${r2(stat)}) ≈ ${pv(p)}`, `Or use a table: at α = ${np(al)} with df = ${o.df}, the cutoff is ${np(Number(crit.toFixed(3)))}.`, 'p');
  add('Decide', `${pv(p)} ${yes ? '<' : '≥'} ${n(al)}  →  ${yes ? '"reject" H_0' : '"don’t reject" H_0'}`, yes ? o.bad : o.good, 'end');
  if (small < 5) add('A warning', `"smallest expected" = ${r2(small)}`, 'Expected counts under 5 make this test shaky. Join some groups together if you can.');
  const answer: Markup = `χ^2 ≈ ${r2(stat)},  p ≈ ${pv(p)}`;
  return {
    ok: true, answer, answerPlain: plain(answer), answerSize: 'xl', steps, label: o.label, caption: yes ? o.bad : o.good,
    details: [{ label: 'Degrees of freedom', value: String(o.df) }, { label: `Cutoff at α = ${np(al)}`, value: r2(crit) }, { label: 'Decision', value: yes ? '"reject" H_0' : '"don’t reject" H_0' }],
    figure: <Stack>{o.grid}<Bars label="How much each one adds to chi-square" items={o.names.map((name, k) => ({ label: name, value: parts[k], note: np(Number(parts[k].toFixed(2))), lit: parts[k] === Math.max(...parts), tone: 'coral' as const }))} /><Curve key={`${stat}${o.df}`} stat={stat} df={o.df} crit={crit} /></Stack>,
    things: o.things,
    quantities: [{ key: 'chi', label: 'Chi-square', symbol: 'χ²', value: stat }, { key: 'p', label: 'p-value', symbol: 'p', value: p }],
    asks: [
      ...o.asks0,
      askNum({ id: 'one', teach: 'For each group: **observed minus expected, squared, divided by expected**.', prompt: `What does the first one (${o.names[0]}) come to?`, context: `{(${n(o.O[0])} - ${r2(o.E[0])})^2/${r2(o.E[0])}}`, answer: parts[0], why: 'Subtract, square, divide.', after: r2(parts[0]) }),
      askNum({ id: 'stat', teach: 'Do that for every group and add them all.', prompt: 'What’s χ²?', answer: stat, why: 'Add up all the pieces.', after: `χ^2 ≈ ${r2(stat)}` }),
      askNum({ id: 'df', teach: o.dfWhy, prompt: 'How many degrees of freedom?', answer: o.df, why: plain(o.dfM), after: `df = ${o.df}` }),
      askPick({ id: 'end', teach: `The cutoff for α = ${np(al)} and df = ${o.df} is ${np(Number(crit.toFixed(3)))}. Past the cutoff is too far off to be luck.`, prompt: `χ² is ${np(Number(stat.toFixed(3)))}. So…`, options: yes ? ['reject H₀: it doesn’t fit', 'don’t reject H₀: it fits well enough'] : ['don’t reject H₀: it fits well enough', 'reject H₀: it doesn’t fit'], why: yes ? 'χ² is past the cutoff.' : 'χ² is under the cutoff.', after: `p ≈ ${pv(p)}` }),
    ],
    guide: o.guide,
  };
}
const FIT_GUIDE: KitOk['guide'] = { goal: 'See if your counts fit what was expected.', idea: 'Real counts never match perfectly. χ² adds up **how far off** they are, and the curve says how much of that is normal luck.', plan: ['Work out the expected counts.', '(O − E)² ÷ E for each group.', 'Add them up.', 'df = groups − 1.', 'Compare with the cutoff.'], watch: ['Use **counts**, never percents.', 'Divide by expected, not observed.'], check: 'The expected counts should add up to the same total as the observed ones.' };

function counts(i: Inputs, key: string): number[] {
  const list = parseNumberList(text(i, key, 'Type the counts first, like 90, 30, 28, 12.').replace(/[;\n]/g, ','));
  if (!list.ok) return fail(list.error, key);
  const xs = list.values.map((v) => v.toNumber());
  if (xs.length < 2) return fail('Type at least two counts, like 90, 30, 28, 12.', key);
  if (xs.some((v) => v < 0)) fail('Counts can’t be negative.', key);
  return xs;
}
const table = (names: string[], O: number[], E: number[]) => (names.some((s) => s.length > 4) || names.length > 7
  // Long names, or lots of them: read down the page instead of across.
  ? <MathGrid label="Observed and expected" top={['O', 'E']} side={names.map((s) => `"${s}"`)} cells={O.map((v, k) => [n(v), r2(E[k])])} tones={O.map(() => ['accent' as const, undefined])} />
  : <MathGrid label="Observed and expected" top={names.map((s) => `"${s}"`)} side={['O', 'E']} cells={[O.map((v) => n(v)), E.map((v) => r2(v))]} tones={[O.map(() => 'accent' as const), E.map(() => undefined)]} />);

function fit(i: Inputs): KitOk {
  const O = counts(i, 'o');
  const total = O.reduce((a, b) => a + b, 0);
  if (total > 1e12) fail('Those counts are too big for UJI to work with.');
  if (total === 0) fail('Those are all 0.', 'o');
  const raw = (i.e ?? '').trim();
  const { steps, add } = stepList();
  let share: number[];
  if (!raw) share = O.map(() => 1 / O.length);
  else {
    const parts = raw.split(/[:,;\s]+/).filter(Boolean).map((s) => Number(s.replace('%', '')));
    if (parts.some((v) => !Number.isFinite(v) || v < 0)) fail('Type the expected counts, percents, or a ratio like 9:3:3:1.', 'e');
    if (parts.length !== O.length) fail(`There are ${O.length} counts but ${parts.length} expected. They have to match up.`, 'e');
    if (parts.some((v) => v === 0)) fail('An expected count can’t be 0.', 'e');
    const s = parts.reduce((a, b) => a + b, 0);
    share = parts.map((v) => v / s);
  }
  const E = share.map((s) => s * total);
  const names = O.map((_, k) => (O.length <= 26 ? String.fromCharCode(65 + k) : String(k + 1)));
  add('What did you expect?', `E = ${E.slice(0, 8).map(r2).join(',  ')}${E.length > 8 ? ', …' : ''}`, raw ? `Share out the total, ${np(total)}, the way you expected.` : `With nothing else to go on, share ${np(total)} equally.`, 'E');
  return finish({ i, O, E, names, df: O.length - 1, dfM: `${O.length} - 1`, dfWhy: 'One less than the number of groups. Once the others are known, the last one is fixed by the total.', label: `Chi-square for ${O.slice(0, 6).map(np).join(', ')}`, good: 'The counts fit what was expected well enough.', bad: 'The counts don’t fit what was expected. It’s more than luck.', h0: '', grid: O.length <= 6 ? table(names, O, E) : undefined, asks0: [askNum({ id: 'E', teach: 'First, how many would you **expect** in each group, if the idea were right? They have to add up to the same total.', prompt: 'How many do you expect in group A?', context: `"total" = ${n(total)}`, answer: E[0], why: raw ? 'Its share of the total.' : `${np(total)} ÷ ${O.length}`, after: `E = ${E.slice(0, 6).map(r2).join(',  ')}` })], guide: FIT_GUIDE }, add, steps);
}

const CROSS: Choice = { kind: 'choice', key: 'c_ratio', label: 'Expected ratio', options: [{ id: '9:3:3:1', label: '9 : 3 : 3 : 1' }, { id: '3:1', label: '3 : 1' }, { id: '1:2:1', label: '1 : 2 : 1' }, { id: '1:1', label: '1 : 1' }, { id: '1:1:1:1', label: '1 : 1 : 1 : 1' }] };
const KINDS: Record<string, { names: string[]; what: string }> = { '9:3:3:1': { names: ['both dominant', 'first only', 'second only', 'neither'], what: 'two genes, both parents AaBb' }, '3:1': { names: ['dominant', 'recessive'], what: 'one gene, both parents Aa' }, '1:2:1': { names: ['AA', 'Aa', 'aa'], what: 'one gene, both parents Aa, by genotype' }, '1:1': { names: ['dominant', 'recessive'], what: 'a test cross, Aa × aa' }, '1:1:1:1': { names: ['both dominant', 'first only', 'second only', 'neither'], what: 'a test cross, AaBb × aabb' } };
function cross(i: Inputs): KitOk {
  const id = choiceOf(CROSS, i);
  const parts = id.split(':').map(Number);
  const O = parts.map((_, k) => { const v = Number((i[`o${k + 1}`] ?? '').trim()); if (!(i[`o${k + 1}`] ?? '').trim()) fail(`Count the ${KINDS[id].names[k]} ones too.`, `o${k + 1}`); if (!Number.isInteger(v) || v < 0) fail('A count is a whole number.', `o${k + 1}`); return v; });
  const total = O.reduce((a, b) => a + b, 0);
  if (total > 1e12) fail('Those counts are too big for UJI to work with.');
  if (!total) fail('Those are all 0.', 'o1');
  const s = parts.reduce((a, b) => a + b, 0);
  const E = parts.map((v) => (v / s) * total);
  const { steps, add } = stepList();
  add('What did you expect?', parts.map((v, k) => `{${v}/${s}} · ${n(total)} = ${r2(E[k])}`).join(',   '), `A ${id.split(':').join(' : ')} ratio out of ${np(total)} offspring.`, 'E');
  return finish({ i, O, E, names: KINDS[id].names, df: O.length - 1, dfM: `${O.length} - 1`, dfWhy: 'One less than the number of kinds of offspring.', label: `Genetics chi-square, ${id}`, good: `The cross fits ${id}. The difference is just luck.`, bad: `The cross doesn’t fit ${id}. Something else is going on, like linked genes.`, h0: '', grid: table(KINDS[id].names, O, E), asks0: [askNum({ id: 'E', teach: `The ratio ${id.split(':').join(' : ')} has ${s} parts in all. Share the offspring out that way.`, prompt: `How many “${KINDS[id].names[0]}” do you expect out of ${np(total)}?`, answer: E[0], slip: [[total / parts.length, 'That’s an equal split. Use the ratio.']], why: `${parts[0]}/${s} of ${np(total)}.`, after: `E = ${E.map(r2).join(',  ')}` })], guide: { ...FIT_GUIDE, goal: `See if the offspring fit a ${id} ratio.`, idea: `That ratio comes from ${KINDS[id].what}. Real families never match it exactly. **χ² says if they’re too far off** to be luck.` } }, add, steps);
}

const ROWS: Choice = { kind: 'choice', key: 'c_r', label: 'Rows', options: ['2', '3', '4'].map((v) => ({ id: v, label: v })) };
const COLS: Choice = { kind: 'choice', key: 'c_c', label: 'Columns', options: ['2', '3', '4'].map((v) => ({ id: v, label: v })) };
function independence(i: Inputs): KitOk {
  const [R, C] = [Number(choiceOf(ROWS, i)), Number(choiceOf(COLS, i))];
  const T = readGrid(i, 't', R, C, 'the table').map((r) => r.map((v) => v.toNumber()));
  if (T.flat().some((v) => v < 0)) fail('Counts can’t be negative.', 't');
  const [rs, cs] = [T.map((r) => r.reduce((a, b) => a + b, 0)), Array.from({ length: C }, (_, c) => T.reduce((s, r) => s + r[c], 0))];
  const total = rs.reduce((a, b) => a + b, 0);
  if (total > 1e12) fail('Those counts are too big for UJI to work with.');
  if (rs.some((v) => v === 0) || cs.some((v) => v === 0)) fail('A whole row or column is 0, so leave it out.', 't');
  const E = T.map((_, r) => cs.map((c) => (rs[r] * c) / total));
  const { steps, add } = stepList();
  add('Totals', `"rows" ${rs.map((v) => n(v)).join(', ')};   "columns" ${cs.map((v) => n(v)).join(', ')};   "all" ${n(total)}`);
  add('What if they had nothing to do with each other?', `E = {"row total" × "column total"/"grand total"},   "first" = {${n(rs[0])} · ${n(cs[0])}/${n(total)}} ${eqn(E[0][0])}`, 'Then each row would split across the columns the same way.', 'E');
  add('All the expected counts', E.map((r) => r.map(r2).join(', ')).join(';   '));
  const names = T.flatMap((r, a) => r.map((_, b) => `row ${a + 1}, col ${b + 1}`));
  return finish({ things: [dataList('table', 'The two-way table', cs.map((_, c) => [`Column ${c + 1}`, T.map((r) => r[c])]), { as: 'table' })], i, O: T.flat(), E: E.flat(), names, df: (R - 1) * (C - 1), dfM: `(${R} - 1)(${C} - 1)`, dfWhy: '(Rows − 1) × (columns − 1). The rest are fixed by the totals.', label: `Two-way table, ${R} by ${C}`, good: 'No good evidence that the two things are connected.', bad: 'The two things are connected. It’s more than luck.', h0: '', grid: <MathGrid label="Observed counts, with expected in brackets" top={cs.map((_, k) => `"col ${k + 1}"`)} side={rs.map((_, k) => `"row ${k + 1}"`)} cells={T.map((r, a) => r.map((v, b) => `${n(v)} (${n(Number(E[a][b].toFixed(1)))})`))} />, asks0: [askNum({ id: 'E', teach: 'If the row and column have **nothing to do with each other**, a cell should get its row’s share of its column.', prompt: 'What’s the expected count for row 1, column 1?', context: `{${n(rs[0])} · ${n(cs[0])}/${n(total)}}`, answer: E[0][0], why: 'Row total × column total ÷ everybody.', after: `E ${eqn(E[0][0])}` })], guide: { ...FIT_GUIDE, goal: 'See if two things are connected.', idea: 'H₀ says they have nothing to do with each other. Work out what the table would look like then, and see **how far off** yours is.', plan: ['Row and column totals.', 'Expected = row × column ÷ total.', '(O − E)² ÷ E for each box.', 'df = (rows − 1)(columns − 1).'] } }, add, steps);
}

const MODES: KitMode[] = [
  { id: 'fit', label: 'Goodness of fit', title: 'Do counts fit what you expected?', solve: fit, fields: [{ kind: 'expr', key: 'o', label: 'What you counted', placeholder: '18, 22, 15, 25', wants: 'list' }, { kind: 'expr', key: 'e', label: 'What you expected', placeholder: 'equal, or 9:3:3:1, or counts', optional: true }], examples: [{ o: '18, 22, 15, 25, 20, 20' }, { o: '45, 30, 25', e: '50, 30, 20' }, { o: '60, 25, 15', e: '40%, 35%, 25%' }], make: (r) => ({ o: Array.from({ length: int(r, 3, 6) }, () => int(r, 12, 32)).join(', '), e: '' }) },
  { id: 'cross', label: 'Genetics', title: 'Do the offspring fit the ratio?', solve: cross, fields: (i) => { const id = choiceOf(CROSS, i); return [CROSS, ...KINDS[id].names.map((name, k): KitField => ({ kind: 'num', key: `o${k + 1}`, label: name[0].toUpperCase() + name.slice(1) }))]; }, examples: [{ o1: '315', o2: '108', o3: '101', o4: '32' }, { o1: '72', o2: '28', c_ratio: '3:1' }, { o1: '60', o2: '18', o3: '22', o4: '58', c_ratio: '1:1:1:1' }], make: (r, c) => { const id = KINDS[c.c_ratio] ? c.c_ratio : '9:3:3:1'; const p = id.split(':').map(Number); const k = int(r, 6, 20); return Object.fromEntries(p.map((v, j) => [`o${j + 1}`, String(Math.max(1, v * k + int(r, -Math.ceil(Math.sqrt(v * k) * 1.4), Math.ceil(Math.sqrt(v * k) * 1.4))))])); } },
  { id: 'table', label: 'Two-way table', title: 'Are two things connected?', solve: independence, fields: (i) => [ROWS, COLS, { kind: 'grid', key: 't', label: 'The counts', rows: Number(choiceOf(ROWS, i)), cols: Number(choiceOf(COLS, i)) }], examples: [{ t: '30 20; 15 35', c_r: '2', c_c: '2' }, { t: '40 35 25; 30 45 25', c_r: '2', c_c: '3' }], make: (r, c) => ({ t: Array.from({ length: Number(c.c_r ?? 2) }, () => Array.from({ length: Number(c.c_c ?? 2) }, () => int(r, 12, 50)).join(' ')).join('; ') }) },
];
const kit: KitDef = {
  modes: MODES.map((m) => ({ ...m, fields: (i: Inputs) => [...fieldsOf(m, i), ALPHA] })),
  khan: [khan('unit', 'AP Statistics: proportions', 'https://www.khanacademy.org/math/ap-statistics/xfb5d8e68:inference-for-categorical-data-proportions')],
};
export default kit;
