import { useState } from 'react';
import type { Markup } from '../../math/markup';
import { askNum, askPick, eqn, fail, has, khan, n, np, num, pick, stepList, text, type Inputs, type KitDef, type KitField, type KitOk } from '../kit';
import { Plot, Stack } from '../figures';
import { Wave } from '../toys';
import { plain } from '../math/geo';
import { graphText } from '../math/expr';
import { at, D, fnBox, neat, point, put, read, show, simplify, valueAt, type Node, rule } from './calc';
import { absolutely, converges, known, shapeOf, shrinks, small, term, total, type Shape, type Term } from './seriesTests';

/** Series: does it converge, what's its Taylor polynomial, and where does a power series work? */

/** "n!" goes in as abs(n), which nothing else here uses, and comes back out as n!. */
const FACT = /(\([^()]*\)|\d+|[a-z])!/i;
function readTerm(src: string, field: string): Node {
  let s = src.replace(/^\s*(?:a_?n?|c_?n?)\s*=\s*/i, '');
  if (s.includes('|')) fail('Leave out the | | bars: UJI checks the sizes by itself.', field);
  for (let k = 0; k < 8 && FACT.test(s); k++) s = s.replace(FACT, (_, a: string) => `(abs${a.startsWith('(') ? a : `(${a})`})`);
  if (s.includes('!')) fail('UJI couldn’t read that factorial. Try (2n)! with brackets.', field);
  return read(s, field, 'n');
}
const showTerm = (m: Node): Markup => { let s = show(m); for (let k = 0; k < 8 && s.includes('|'); k++) s = s.replace(/\|([^|]*)\|/, (_, a: string) => (/^(?:\d+|[a-z])$/.test(a) ? `${a}!` : `(${a})!`)); return s; };
const termBox = (key: string, label: string, placeholder: string): KitField => ({ kind: 'expr', key, label, placeholder, reads: (v) => { try { return showTerm(readTerm(v, key)); } catch { return null; } } });
const nice = (v: number): Markup => (v === Infinity ? '∞' : known(v) ?? n(v));

/** Partial sums, one dot each: settling down, or running away. */
function Partial({ t, from, limit }: { t: Term; from: number; limit: number | null }) {
  const [k, setK] = useState(20);
  const sums: number[] = []; let s = 0;
  for (let j = 0; j < k; j++) { const v = small(t(from + j)); if (!Number.isFinite(v) || Math.abs(s + v) > 1e9) break; s += v; sums.push(s); }
  if (sums.length < 2) return null;
  const [lo, hi] = [Math.min(0, ...sums, limit ?? 0), Math.max(0, ...sums, limit ?? 0)]; const pad = (hi - lo || 1) * 0.12;
  return (
    <Stack>
      <Plot label={`The first ${sums.length} partial sums`} x={[-k * 0.05, k * 1.06]} y={[lo - pad, hi + pad]} hlines={limit === null ? [] : [{ y: limit, label: np(Number(limit.toPrecision(4))), tone: 'green' }]} xName="terms added">{(X, Y) => <g>{sums.map((v, j) => <circle key={j} cx={X(j + 1)} cy={Y(v)} r={k > 50 ? 2 : 3.2} className="kit-dot" data-tone="accent" />)}</g>}</Plot>
      <Wave label="Terms" value={k} min={5} max={120} onChange={setK} />
    </Stack>
  );
}

interface Verdict { test: string; why: string; eq: Markup; ok: boolean; teach: string }
/** The test a textbook would reach for, given how the terms behave. */
function verdict(node: Node, s: Shape): Verdict {
  const a = showTerm(node); const abs = s.signs === 'alternating'; const ok = converges(s); const P = Number(s.p.toFixed(4)); const like: Markup = `{1/${P === 1 ? 'n' : `n^{${known(P)?.replace(/[{}]/g, '').replace('/', '"/"') ?? P}}`}${s.q ? `(ln n)${s.q === 1 ? '' : `^{${s.q}}`}` : ''}}`;
  if (s.geometric) return { test: 'Geometric series', eq: `r = ${abs ? '-' : ''}${nice(s.ratio)},   |r| ${s.ratio < 1 ? '< 1' : '≥ 1'}`, ok, why: ok ? 'Each term is the same number times the last, and that number is smaller than 1.' : 'Each term is the same number times the last, and it’s not smaller than 1.', teach: 'Each term is the one before it times **the same number r**. It converges only when r is between −1 and 1.' };
  if (!shrinks(s)) return { test: 'Divergence test', eq: `lim_{n → ∞} ${abs ? `|${'a_{n}'}|` : 'a_{n}'} = ${s.ratio === 1 && s.p === 0 && s.q === 0 ? nice(s.c * (s.signs === 'minus' ? -1 : 1)) : '∞'} ≠ 0`, ok: false, why: 'If the terms don’t go to 0, the sum can’t settle down.', teach: 'Always check this one first: if the terms **don’t go to 0**, it diverges, and you’re done.' };
  if (s.ratio !== 1) return { test: 'Ratio test', eq: `lim_{n → ∞} |{a_{n+1}/a_{n}}| = ${nice(s.ratio)} < 1`, ok, why: 'Far out, each term is less than the one before by a steady factor, so it acts like a geometric series.', teach: 'For **factorials and powers of n**, compare each term with the one before. If that ratio ends up under 1, it converges.' };
  if (abs) return { test: 'Alternating series test', eq: `|a_{n}| → 0 "and shrinking"`, ok, why: 'The signs take turns and the terms shrink to 0, so each step back is smaller than the last.', teach: 'When the signs **take turns**, it’s enough for the terms to keep shrinking to 0.' };
  const pure = node.t === 'bin' && node.op === '/' && /^\{1\/n(\^\{?[\d".\/]+\}?)?\}$/.test(a);
  if (s.q) return { test: 'Integral test', eq: `a_{n} "acts like" ${like}`, ok, why: ok ? 'The area under the same curve is finite.' : 'The area under the same curve is infinite, just barely.', teach: 'With **logs** in it, compare the sum with the area under the curve. Try u = ln x.' };
  return { test: pure ? 'p-series' : 'Limit comparison test', eq: pure ? `p = ${P} ${P > 1 ? '> 1' : '≤ 1'}` : `lim_{n → ∞} {a_{n}/${like}} = ${nice(s.c)},   p = ${P} ${P > 1 ? '> 1' : '≤ 1'}`, ok, why: ok ? '1 over n to a power bigger than 1 shrinks fast enough.' : '1 over n to a power of 1 or less shrinks too slowly, like the harmonic series.', teach: pure ? 'It’s 1 over n to a power, a **p-series**. It converges only when p is more than 1.' : 'Far out, only the **biggest powers** matter. See which p-series it acts like.' };
}
const TESTS = ['Geometric series', 'Ratio test', 'Divergence test', 'p-series', 'Alternating series test', 'Limit comparison test', 'Integral test'];

function test(i: Inputs): KitOk {
  const node = readTerm(text(i, 'a', 'Type the terms, like 1/n^2.'), 'a'); const from = has(i, 'k') ? num(i, 'k', 'where n starts', { int: true, min: 0, max: 1000 }) : 1; const t = term(node);
  for (let j = from; j < from + 6; j++) if (!Number.isFinite(small(t(j))) && Number.isNaN(t(j).s)) fail(`The term for n = ${j} doesn’t exist. Start n higher.`, 'k');
  const s = shapeOf(t); if (!s) return fail('The signs here don’t follow a pattern UJI knows, so it can’t pick a test. Comparing with something bigger might work.', 'a');
  const v = verdict(node, s); const cond = v.ok && s.signs === 'alternating' && !absolutely(s); const sum = v.ok ? (s.geometric ? small(t(from)) / (1 - (s.signs === 'alternating' ? -1 : 1) * s.ratio) : total(t, s, from)) : null;
  const { steps, add } = stepList(); const first = [0, 1, 2, 3].map((j) => small(t(from + j)));
  add('Write out a few terms', `${first.map((x, j) => `${j && x >= 0 ? '+ ' : j ? '- ' : ''}${nice(j ? Math.abs(x) : x)}`).join(' ')} + …`, undefined, 'look');
  if (v.test !== 'Divergence test' && !s.geometric) add('Do the terms go to 0?', 'lim_{n → ∞} a_{n} = 0', 'Yes, so it might converge. That alone doesn’t prove it.');
  add(v.test, v.eq, v.why, 'test');
  if (s.signs === 'alternating' && v.ok && !s.geometric) { const how = s.ratio !== 1 ? '' : cond ? ` "acts like" {1/n${s.p === 1 ? '' : `^{${s.p}}`}}`: ` "acts like" {1/n^{${s.p}}}`; add('Without the minus signs', `Σ |a_{n}|${how} "${cond ? 'diverges' : 'converges'}"`, cond ? 'So it only converges because of the signs: conditionally.' : 'So it converges absolutely.', 'abs'); }
  if (s.geometric && v.ok) add('What it adds up to', `{"first term"/1 - r} = {${nice(first[0])}/1 - ${s.signs === 'alternating' ? `(-${nice(s.ratio)})` : nice(s.ratio)}} ${known(sum!) ? `= ${known(sum!)}` : eqn(sum!)}`, undefined, 'sum');
  const word = !v.ok ? 'diverges' : cond ? 'converges conditionally' : s.signs === 'alternating' ? 'converges absolutely' : 'converges';
  return {
    ok: true, answer: `"${word}"`, answerPlain: word, answerSize: 'lg', steps, label: 'Convergence', caption: `By the ${v.test.toLowerCase()}. ${v.why}`,
    details: sum === null ? [] : [{ label: 'It adds up to', value: known(sum) ? `${known(sum)}${/^-?\d+$/.test(known(sum)!) ? '' : ` ${eqn(sum)}`}` : `≈ ${n(sum)}` }], figure: <Partial key={`${i.a}|${from}`} t={t} from={from} limit={sum} />, quantities: sum === null ? [] : [{ key: 'S', label: 'Sum', symbol: 'S', value: sum }],
    asks: [
      askPick({ id: 'zero', teach: 'First, always: do the terms **shrink to 0**? If not, stop right there: it diverges.', prompt: 'As n gets huge, what happens to the terms?', context: `a_{n} = ${showTerm(node)}`, options: shrinks(s) ? ['They go to 0', 'They don’t go to 0'] : ['They don’t go to 0', 'They go to 0'], why: shrinks(s) ? 'So it might converge. Keep going.' : 'So the sum can’t settle.', after: shrinks(s) ? 'a_{n} → 0' : 'a_{n} ↛ 0' }),
      ...(shrinks(s) ? [askPick({ id: 'test', teach: v.teach, prompt: 'Which test fits best?', options: [v.test, ...TESTS.filter((x) => x !== v.test && x !== 'Divergence test' && !(v.test === 'p-series' && x === 'Limit comparison test') && !(v.test === 'Limit comparison test' && x === 'p-series'))].slice(0, 4), why: v.why, after: v.eq })] : []),
      askPick({ id: 'end', teach: 'Now read off what the test says.', prompt: 'So the series…', options: [word, ...['converges', 'diverges', 'converges conditionally'].filter((x) => x !== word && !(word.startsWith('converges ') && x === 'converges'))], why: v.why, after: `"${word}"` }),
    ],
    guide: { goal: 'Decide if an endless sum settles on a number.', idea: 'Adding forever can still give something **finite**, if the terms shrink fast enough. 1/2 + 1/4 + 1/8 + … is 1. But 1 + 1/2 + 1/3 + … grows forever, very slowly.', plan: ['Do the terms go to 0? If not, it diverges.', 'Geometric or p-series? You’re nearly done.', 'Factorials or powers of n: ratio test.', 'Signs take turns: alternating test.', 'Otherwise, compare it with one you know.'], watch: ['Terms going to 0 **doesn’t** prove it converges.'], check: 'Add more terms in the picture and see if the dots level off.' },
  };
}

// ─── Taylor polynomials ────────────────────────────────────────────────

function Fit({ f, c, a, deg, x }: { f: Node; c: number[]; a: number; deg: number; x: number | null }) {
  const [k, setK] = useState(deg); const P = (v: number) => c.slice(0, k + 1).reduceRight((s, q) => s * (v - a) + q, 0); const w = Math.max(3.4, x === null ? 0 : Math.abs(x - a) * 1.4);
  const ys = Array.from({ length: 41 }, (_, j) => at(f, a - w + (j * w) / 20)).filter((v) => Number.isFinite(v) && Math.abs(v - c[0]) < 12); const [lo, hi] = [Math.min(...ys, c[0] - 1), Math.max(...ys, c[0] + 1)]; const pad = (hi - lo) * 0.25;
  return <Stack><Plot label={`The function and its degree ${k} polynomial`} x={[a - w, a + w]} y={[lo - pad, hi + pad]} curves={[{ f: (v) => at(f, v) }, { f: P, tone: 'coral', dash: true }]} points={[{ x: a, y: c[0], label: 'matches here' }, ...(x === null ? [] : [{ x, y: P(x), tone: 'coral' as const }])]} /><Wave label="Degree" value={k} min={0} max={c.length - 1} onChange={setK} tone="coral" /></Stack>;
}
/** The polynomial in decimals, for the graph window. */
const polyText = (c: number[], a: number) => {
  const x = a ? `(x ${a < 0 ? '+' : '-'} ${Number(Math.abs(a).toPrecision(8))})` : 'x';
  const parts = c.map((v, k) => ({ v: Number(v.toPrecision(8)), k })).filter((t) => t.v);
  return parts.map(({ v, k }, j) => `${j ? (v < 0 ? ' - ' : ' + ') : v < 0 ? '-' : ''}${k && Math.abs(v) === 1 ? '' : Math.abs(v)}${k ? x : ''}${k > 1 ? `^${k}` : ''}`).join('') || '0';
};
function taylor(i: Inputs): KitOk {
  const f = read(text(i, 'f', 'Type a function, like e^x.'), 'f'); const a = has(i, 'a') ? point(i, 'a', 'the center') : simplify(read('0', 'a')); const av = at(a, 0); const deg = has(i, 'N') ? num(i, 'N', 'the degree', { int: true, min: 1, max: 9 }) : 4; const x = has(i, 'x') ? at(point(i, 'x', 'x'), 0) : null;
  const ds: Node[] = [f]; const extra = Math.min(9, deg + 2);
  for (let k = 1; k <= extra; k++) ds.push(D(ds[k - 1]));
  const vals = ds.map((d) => valueAt(d, a)); if (vals.slice(0, deg + 1).some((v) => !Number.isFinite(v.v))) fail('The function or one of its derivatives doesn’t exist there, so there’s no polynomial. Pick another center.', 'a');
  let fact = 1; const c = vals.map((v, k) => { fact *= k || 1; return v.v / fact; }).filter((v) => Number.isFinite(v)); const base: Markup = av === 0 ? 'x' : `(x ${av < 0 ? '+' : '-'} ${show(simplify(av < 0 ? put(read('-x', 'a'), a) : a))})`;
  const coef = (v: number): Markup => neat(v) ?? n(v); const terms = c.slice(0, deg + 1).map((v, k) => ({ v, k })).filter(({ v }) => Math.abs(v) > 1e-12);
  const piece = (v: number, k: number): Markup => { const q = Math.abs(v); const p: Markup = k === 0 ? '' : k === 1 ? base : `${base}^{${k}}`; const m = coef(q); if (!k) return m; if (m === '1') return p; const g = /^\{([^/{}]+)\/([^/{}]+)\}$/.exec(m); return g ? `{${g[1] === '1' ? p : `${g[1]}${p}`}/${g[2]}}` : `${m}${p}`; };
  const poly = terms.map(({ v, k }, j) => `${j ? (v < 0 ? ' - ' : ' + ') : v < 0 ? '-' : ''}${piece(v, k)}`).join('') || '0';
  const { steps, add } = stepList(); const prime = (k: number): Markup => (k === 0 ? 'f' : k <= 3 ? `f${"'".repeat(k)}` : `f^{(${k})}`); const where = show(a);
  add('Take derivatives, and plug in the center', ds.slice(0, deg + 1).map((d, k) => `${prime(k)}(x) = ${show(d)} → ${vals[k].m}`).join(',   '), `Each one at x = ${plain(where)}.`, 'd');
  add('Divide by k!', c.slice(0, deg + 1).map((v, k) => `c_{${k}} = {${vals[k].m}/${k}!} = ${coef(v)}`).join(',   '), 'The factorial cancels what differentiating x^k piles up.', 'c');
  add('Put it together', `P_{${deg}}(x) = ${poly}`, `Each number goes with a power of ${plain(base)}.`, 'P');
  const Px = x === null ? 0 : c.slice(0, deg + 1).reduceRight((s, q) => s * (x - av) + q, 0); const fx = x === null ? 0 : at(f, x); if (x !== null) add(`Use it at x = ${np(x)}`, `P_{${deg}}(${n(x)}) ≈ ${n(Px, 7)}`, Number.isFinite(fx) ? `The real value is ${np(Number(fx.toPrecision(7)))}, so it’s off by ${plain(n(Math.abs(Px - fx), 2, 0))}.` : undefined, 'x');
  const answer: Markup = poly;
  return {
    ok: true, answer, answerPlain: plain(answer), answerSize: 'lg', steps, label: av === 0 ? 'Maclaurin polynomial' : 'Taylor polynomial', caption: `Degree ${deg}, ${av === 0 ? 'around 0, so it’s also called a Maclaurin polynomial' : `around x = ${plain(where)}`}.`, details: x === null ? [] : [{ label: `At x = ${np(x)}`, value: `≈ ${n(Px, 7)}` }, ...(Number.isFinite(fx) ? [{ label: 'Off by', value: n(Math.abs(Px - fx), 2, 0) }] : [])],
    figure: <Fit key={JSON.stringify(i)} f={f} c={c} a={av} deg={Math.min(deg, c.length - 1)} x={x} />, graph: { text: `y = ${graphText(f)}`, more: [`y = ${polyText(c.slice(0, deg + 1), av)}`]}, things: [rule('f', 'The function', f), { kind: 'equation', key: 'P', label: 'Its polynomial', name: 'P', text: polyText(c.slice(0, deg + 1), av) }], quantities: x === null ? [] : [{ key: 'P', label: 'Estimate', symbol: 'P', value: Px }],
    asks: [askPick({ id: 'w', teach: 'A Taylor polynomial copies a function near one spot. It has the same height there, the same slope, the same bend, and so on.', prompt: 'So where does it match best?', options: [`Near x = ${plain(where)}`, 'Far from the center', 'Everywhere equally'], why: 'Drag the degree up and watch the match spread out from the center.', after: `"center" = ${where}` }), askNum({ id: 'd', teach: 'You need the derivatives **at the center**.', prompt: `What’s f′ at x = ${plain(where)}?`, context: `f'(x) = ${show(ds[1])}`, answer: vals[1].v, why: 'Put the center in for x.', after: `f'(${where}) = ${vals[1].m}` }), askNum({ id: 'c', teach: 'The number in front of the squared term is the second derivative **over 2!**.', prompt: 'What goes in front of the squared term?', context: `f''(${where}) = ${vals[2]?.m ?? '0'}`, answer: c[2] ?? 0, slip: vals[2]?.v ? [[vals[2].v, 'Divide by 2!, which is 2.']] : [], why: 'f″ ÷ 2.', after: `c_{2} = ${coef(c[2] ?? 0)}` }), askPick({ id: 'P', teach: 'Put each number with its power.', prompt: 'Which is the polynomial?', options: [plain(poly), ...(terms.length < 2 ? [plain(`${poly} + 1`)] : []), plain(terms.map(({ k }, j) => { const v = vals[k].v; return `${j ? (v < 0 ? ' - ' : ' + ') : v < 0 ? '-' : ''}${piece(v, k)}`; }).join('')), plain(poly.includes(' - ') ? poly.replace(/ - /g, ' + ') : poly.replace(/ \+ /, ' - '))], why: 'Don’t forget the factorials or the signs.', after: `P_{${deg}} = ${poly}` })],
    guide: { goal: 'Copy a function with a polynomial.', idea: 'Polynomials are easy to work out by hand. So build one that has the **same value, slope, bend…** as your function at one spot. That’s how calculators do sin and eˣ.', plan: ['Derivatives at the center.', 'Divide the k-th one by k!.', 'Multiply by (x − center) to the k.'], watch: ['Don’t forget **k!** on the bottom.', 'It’s only good near the center.'], check: 'At the center, it should give exactly f.' },
  };
}

// ─── Power series ──────────────────────────────────────────────────────

function power(i: Inputs): KitOk {
  const node = readTerm(text(i, 'c', 'Type the numbers in front, like 1/n.'), 'c'); const av = has(i, 'a') ? at(point(i, 'a', 'the center'), 0) : 0; const t = term(node); const s = shapeOf(t); if (!s) return fail('The signs here don’t follow a pattern UJI knows.', 'c');
  const L = s.ratio; const R = L === 0 ? Infinity : L === Infinity ? 0 : 1 / L; const { steps, add } = stepList(); const xa: Markup = av === 0 ? 'x' : `(x ${av < 0 ? '+' : '-'} ${n(Math.abs(av))})`; const bar: Markup = `|x${av === 0 ? '' : ` ${av < 0 ? '+' : '-'} ${n(Math.abs(av))}`}|`;
  add('The ratio test', `lim_{n → ∞} |{c_{n+1}/c_{n}}| · ${bar} = ${nice(L)} · ${bar}`, 'Each term next to the one before it.', 'L');
  add('It has to be less than 1', R === Infinity ? '0 < 1 "for every x"' : R === 0 ? `"only at" x = ${n(av)}` : `${bar} < ${nice(R)}`, R === Infinity ? 'So it works everywhere.' : R === 0 ? 'Anywhere else, the terms blow up.' : 'That’s the radius of convergence.', 'R');
  const ends = R > 0 && R < Infinity ? [-1, 1].map((sg) => { const e: Term = (k) => { const b = t(k); return { s: b.s * (sg < 0 && k % 2 ? -1 : 1), l: b.l + k * Math.log(R) }; }; const q = shapeOf(e)!; const ok = converges(q); return { sg, x: av + sg * R, ok, q }; }) : [];
  for (const e of ends) add(`Check the end x = ${np(e.x)}`, `"the series" ${e.ok ? '"converges"' : '"diverges"'}`, !shrinks(e.q) ? 'The terms don’t go to 0.' : e.q.signs === 'alternating' ? 'Signs take turns and the terms shrink to 0.' : `It acts like 1/n${e.q.p === 1 ? '' : ` to the ${np(e.q.p)}`}${e.q.q ? ', with logs' : ''}.`, e.sg < 0 ? 'e1' : 'e2');
  const [l, r] = [av - R, av + R]; const answer: Markup = R === Infinity ? '"all real numbers"' : R === 0 ? `x = ${n(av)}` : `${ends[0].ok ? '[' : '('}${nice(l)}, ${nice(r)}${ends[1].ok ? ']' : ')'}`; const w = R === Infinity || R === 0 ? 3 : R * 1.6;
  return {
    ok: true, answer, answerPlain: plain(answer), answerSize: 'lg', steps, label: 'Interval of convergence', caption: R === Infinity ? 'It converges for every x.' : R === 0 ? 'It only works at the center.' : `Centered at ${np(av)}, reaching ${plain(nice(R))} each way.`, details: [{ label: 'Radius', value: nice(R) }],
    figure: <Plot label="Where the power series converges" x={[av - w, av + w]} y={[-1, 1]} h={96} yAxis={false}>{(X, Y) => <g><path className="kit-curve" data-tone="accent" style={{ strokeWidth: 6 }} d={`M${X(R === Infinity ? av - w : l)},${Y(0)} H${X(R === Infinity ? av + w : r)}`} />{ends.map((e) => <circle key={e.sg} cx={X(e.x)} cy={Y(0)} r={6} className={`kit-dot ${e.ok ? '' : 'is-open'}`} data-tone="accent" />)}<circle cx={X(av)} cy={Y(0)} r={3} className="kit-dot" data-tone="coral" /><text className="fig-label kit-point-label" x={X(av)} y={Y(0) - 12} textAnchor="middle">center</text></g>}</Plot>,
    quantities: Number.isFinite(R) ? [{ key: 'R', label: 'Radius of convergence', symbol: 'R', value: R }] : [],
    asks: [askPick({ id: 'L', teach: 'A power series is a polynomial that never ends. Use the **ratio test**, keeping x in it.', prompt: 'What does the ratio of the numbers in front go to?', context: `c_{n} = ${showTerm(node)}`, options: [nice(L), nice(L === 0 ? 1 : L === Infinity ? 1 : 1 / L === L ? 2 : 1 / L), L === 0 ? '∞' : '0'].map(plain), why: 'Compare c for n + 1 with c for n.', after: `lim |{c_{n+1}/c_{n}}| = ${nice(L)}` }), askPick({ id: 'R', teach: 'It converges when that limit times |x − center| is **less than 1**.', prompt: 'So what’s the radius?', options: [plain(nice(R)), plain(nice(R === Infinity ? 0 : R === 0 ? Infinity : R * 2)), plain(nice(R === 1 ? Infinity : 1))], why: '1 over the limit.', after: `R = ${nice(R)}` }), ...ends.map((e) => askPick({ id: e.sg < 0 ? 'e1' : 'e2', teach: 'The ratio test says nothing at the ends, so **put each one in** and check it with another test.', prompt: `At x = ${np(e.x)}, the series…`, options: e.ok ? ['converges', 'diverges'] : ['diverges', 'converges'], why: !shrinks(e.q) ? 'The terms don’t go to 0.' : e.q.signs === 'alternating' ? 'Alternating, shrinking to 0.' : e.ok ? 'It’s like a p-series with p over 1.' : 'It’s like the harmonic series.', after: `x = ${n(e.x)}: "${e.ok ? 'in' : 'out'}"` }))],
    guide: { goal: 'Find which x values make a power series work.', idea: 'It always works in a stretch **centered on a**, reaching the same distance both ways. The two ends are a separate question.', plan: ['Ratio test on the numbers in front.', 'Radius = 1 ÷ that limit.', 'Check both ends by hand.'], watch: ['Don’t skip the ends: one, both or neither can count.'], check: `The center, ${plain(xa) === 'x' ? '0' : np(av)}, always works.` },
  };
}
const kit: KitDef = {
  modes: [
    { id: 'test', label: 'Converge?', title: 'Does it add up to something?', solve: test, fields: [termBox('a', 'Terms aₙ', '1/n^2'), { kind: 'num', key: 'k', label: 'n starts at', placeholder: '1', optional: true }], examples: [{ a: '1/n^2' }, { a: '(-1)^n/n' }, { a: 'n!/n^n' }, { a: '(2n+1)/(n^3+4)' }, { a: '3(1/2)^n', k: '0' }, { a: '1/(n ln(n))', k: '2' }], make: (r) => ({ a: pick(r, ['1/n^3', '1/sqrt(n)', '(-1)^n/n', '(-1)^n/n^2', 'n/(2n+1)', '2^n/n!', '(2/3)^n', '5(1/4)^n', 'n^2/3^n', '(n+1)/(n^2+3)', '1/(n^2+1)', '(-1)^n/sqrt(n)', '3^n/n^2']), k: '1' }) },
    { id: 'taylor', label: 'Taylor', title: 'A polynomial that copies a function', solve: taylor, fields: [fnBox('f', 'f(x)', 'e^x'), { kind: 'expr', key: 'a', label: 'Center', placeholder: '0', optional: true }, { kind: 'num', key: 'N', label: 'Degree', placeholder: '4', optional: true }, { kind: 'expr', key: 'x', label: 'Try it at x', placeholder: '0.1', optional: true }], examples: [{ f: 'e^x', N: '4', x: '0.5' }, { f: 'cos(x)', N: '6' }, { f: 'ln(x)', a: '1', N: '3', x: '1.2' }, { f: 'sqrt(x)', a: '4', N: '2', x: '4.1' }], make: (r) => { const [f, a] = pick(r, [['e^x', '0'], ['sin(x)', '0'], ['cos(x)', '0'], ['e^(2x)', '0'], ['ln(x)', '1'], ['1/(1-x)', '0'], ['sqrt(x)', '1'], ['ln(1+x)', '0']]); return { f, a, N: String(pick(r, [2, 3, 4])) }; } },
    { id: 'power', label: 'Power series', title: 'Where does it converge?', solve: power, fields: [termBox('c', 'Number in front cₙ', '1/n'), { kind: 'expr', key: 'a', label: 'Center', placeholder: '0', optional: true }], examples: [{ c: '1/n' }, { c: '1/n!' }, { c: '1/(n^2 3^n)', a: '2' }, { c: 'n!' }], make: (r) => ({ c: pick(r, ['1/n', '1/n^2', '1/2^n', 'n/3^n', '1/n!', '(-1)^n/n', '1/(n 2^n)']), a: String(pick(r, [0, 0, 1, 2, -1])) }) },
  ],
  khan: [khan('unit', 'Calculus 2: Series', 'https://www.khanacademy.org/math/calculus-2/cs2-series')],
};
export default kit;
