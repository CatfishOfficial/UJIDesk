import { dataList } from '../../links/sets';
import { fmtR, type Markup } from '../../math/markup';
import { Rational } from '../../math/rational';
import { askNum, askPick, choiceOf, fail, has, int, khan, n, np, num, pick, readGrid, stepList, type Inputs, type KitDef, type KitField, type KitOk } from '../kit';
import { MathGrid } from '../figures';
import { choose } from './dist';
import { R, plain } from './geo';

/** Probability: one event, two events, two-way tables, drawing from a bag, and tree diagrams. */

type Choice = Extract<KitField, { kind: 'choice' }>;
const ONE = R(1);
/** A chance as a fraction, a decimal or a percent. */
function chance(i: Inputs, key: string, what: string): Rational {
  const raw = (i[key] ?? '').trim();
  if (!raw) fail(`Give ${what} too.`, key);
  const pct = /%$/.test(raw);
  let v = Rational.parse(raw.replace(/%$/, '').trim()) ?? fail(`${what[0].toUpperCase()}${what.slice(1)} should be a chance, like 0.3, 3/10 or 30%.`, key);
  if (pct) v = v.div(R(100));
  if (v.isNegative() || v.sub(ONE).sign() > 0) fail('A probability is between 0 and 1 (or 0% and 100%).', key);
  return v;
}
/** 3/10 = 0.3, or just the decimal when the fraction is a mouthful. */
const both = (v: Rational): Markup => (v.isInteger() ? fmtR(v) : v.d > 10000n ? n(v.toNumber()) : `${fmtR(v)} ${Math.abs(Number(n(v.toNumber())) - v.toNumber()) < 1e-10 ? '=' : '≈'} ${n(v.toNumber())}`);
const f = (v: Rational): Markup => (v.d > 10000n ? n(v.toNumber()) : fmtR(v));
const pct = (v: Rational) => `${np(Number((v.toNumber() * 100).toPrecision(4)))}%`;
const dec = (v: Rational) => np(Number(v.toNumber().toPrecision(4)));

function ChanceBar({ v }: { v: number }) {
  return (
    <svg className="fig kit-numline" viewBox="0 0 320 58" role="img" aria-label={`A chance of ${np(Number((v * 100).toPrecision(3)))}%`}>
      <rect x={20} y={12} width={280} height={16} rx={8} fill="var(--surface-3)" />
      <rect x={20} y={12} width={Math.max(4, 280 * v)} height={16} rx={8} className="kit-bar" data-tone="accent" />
      {[['never', 20, 'start'], ['even', 160, 'middle'], ['certain', 300, 'end']].map(([t, x, a]) => <text key={t} x={x as number} y={46} textAnchor={a as 'start'} className="fig-tick">{t}</text>)}
    </svg>
  );
}

function one(i: Inputs): KitOk {
  const [k, N] = [num(i, 'k', 'how many you want', { int: true, min: 0 }), num(i, 'n', 'how many there are', { int: true, min: 1 })];
  if (k > N) fail(`There are only ${N} altogether.`, 'k');
  const p = R(k, N);
  const q = ONE.sub(p);
  const { steps, add } = stepList();
  add('The ones you want, over all of them', `P = {${k}/${N}}${p.d === BigInt(N) ? '' : ` = ${fmtR(p)}`}`, 'As long as each one is just as likely.', 'p');
  if (!p.isInteger()) add('As a decimal and a percent', `${n(p.toNumber())} = ${n(p.toNumber() * 100)}%`);
  add('Not getting it: the rest of 1', `1 - ${fmtR(p)} = ${fmtR(q)}`, undefined, 'not');
  const answer = `P = ${both(p)}`;
  const g = (() => { let [a, b] = [k, N - k]; while (b) [a, b] = [b, a % b]; return a || 1; })();
  return {
    ok: true, answer, answerPlain: plain(answer), steps, label: `Chance of ${k} out of ${N}`, caption: `That’s ${pct(p)}.`,
    details: [{ label: 'Not happening', value: both(q) }, { label: 'Odds for', value: `${k / g} : ${(N - k) / g}` }],
    figure: <ChanceBar v={p.toNumber()} />,
    quantities: [{ key: 'p', label: 'Probability', symbol: 'P', value: p.toNumber(), dim: 'fraction' }],
    asks: [
      askNum({ id: 'p', teach: 'When every outcome is just as likely, a **probability** is what you want over everything that could happen.', prompt: 'What’s the probability? (A fraction is fine.)', answer: p.toNumber(), places: 3, slip: k !== N && k ? [[k / (N - k), 'That’s the odds. Put the total on the bottom, not just the others.']] : [], why: `${k} out of ${N}.`, after: `P = ${fmtR(p)}` }),
      askNum({ id: 'not', teach: 'It either happens or it doesn’t, so the two chances add to **1**.', prompt: 'What’s the chance it doesn’t happen?', answer: q.toNumber(), places: 3, why: `1 − ${plain(fmtR(p))}.`, after: `${fmtR(q)}` }),
    ],
    guide: { goal: 'Find how likely it is.', idea: 'Probability goes from 0 (never) to 1 (certain). With equally likely outcomes, it’s **wanted ÷ total**.', plan: ['Count the ones you want.', 'Count all of them.', 'Divide.'], watch: ['Odds of 1 : 3 is a chance of 1/4, not 1/3.'], check: 'It has to be between 0 and 1.' },
  };
}

const REL: Choice = { kind: 'choice', key: 'c_rel', label: 'A and B are', options: [{ id: 'ind', label: 'Independent', title: 'One doesn’t change the other' }, { id: 'ex', label: 'Never both', title: 'Mutually exclusive' }, { id: 'and', label: 'I know “both”', title: 'You’re given P(A and B)' }] };
function Venn({ a, b, ab, none }: { a: string; b: string; ab: string; none: string }) {
  return (
    <svg className="fig kit-tri" viewBox="0 0 280 160" role="img" aria-label="Venn diagram of A and B">
      <rect x={4} y={4} width={272} height={152} rx={8} className="fig-mark" />
      <circle cx={108} cy={78} r={58} className="kit-area" data-tone="accent" />
      <circle cx={172} cy={78} r={58} className="kit-area" data-tone="coral" />
      <circle cx={108} cy={78} r={58} className="kit-curve" data-tone="accent" />
      <circle cx={172} cy={78} r={58} className="kit-curve" data-tone="coral" />
      <text x={62} y={26} className="fig-label">A</text>
      <text x={210} y={26} className="fig-label">B</text>
      {[[80, a], [140, ab], [200, b]].map(([x, t]) => <text key={x} x={x} y={83} textAnchor="middle" className="fig-label">{t}</text>)}
      <text x={266} y={148} textAnchor="end" className="fig-label">{none}</text>
    </svg>
  );
}
function two(i: Inputs): KitOk {
  const rel = choiceOf(REL, i);
  const [a, b] = [chance(i, 'a', 'the chance of A'), chance(i, 'b', 'the chance of B')];
  const ab = rel === 'ind' ? a.mul(b) : rel === 'ex' ? R(0) : chance(i, 'ab', 'the chance of both');
  if (rel === 'ex' && a.add(b).sub(ONE).sign() > 0) fail('If they can’t both happen, their chances can’t add to more than 1.', 'b');
  if (ab.sub(a).sign() > 0 || ab.sub(b).sign() > 0) fail('Both happening can’t be likelier than one of them on its own.', 'ab');
  const or = a.add(b).sub(ab);
  if (or.sub(ONE).sign() > 0) fail(`Then A or B would be ${dec(or)}, which is more than 1. “Both” has to be bigger.`, 'ab');
  const { steps, add } = stepList();
  const asks: KitOk['asks'] = [];
  const m = (v: Rational) => f(v);
  if (rel === 'ind') {
    add('And: multiply', `P("A and B") = ${m(a)} · ${m(b)} = ${m(ab)}`, 'They’re independent: one happening doesn’t change the other.', 'and');
    asks.push(askNum({ id: 'and', teach: '**Independent** means one doesn’t affect the other. For both to happen, multiply: a part of a part.', prompt: 'What’s the chance of A **and** B?', answer: ab.toNumber(), places: 3, slip: [[a.add(b).toNumber(), 'Adding makes it likelier. Both happening is less likely, so multiply.']], why: `${dec(a)} × ${dec(b)}.`, after: `P("A and B") = ${both(ab)}` }));
  } else if (rel === 'ex') {
    add('And: it can’t happen', 'P("A and B") = 0', 'They’re mutually exclusive: never both at once.', 'and');
    asks.push(askNum({ id: 'and', teach: '**Mutually exclusive** means they can’t both happen, like rolling a 2 and a 5 with one die.', prompt: 'So what’s the chance of both?', answer: 0, why: 'Never both.', after: 'P("A and B") = 0' }));
  }
  add('Or: add, then take off the overlap', `P("A or B") = ${m(a)} + ${m(b)} - ${m(ab)} = ${m(or)}`, ab.isZero() ? 'There’s no overlap here.' : 'Both was counted twice, once in A and once in B.', 'or');
  asks.push(askNum({ id: 'or', teach: ab.isZero() ? 'For one **or** the other, add. There’s no overlap to worry about.' : 'For one **or** the other, add them. But the overlap is inside both, so it got counted twice: take it off once.', prompt: 'What’s the chance of A **or** B?', answer: or.toNumber(), places: 3, slip: ab.isZero() ? [] : [[a.add(b).toNumber(), 'Take off the overlap: both was counted twice.']], why: `${dec(a)} + ${dec(b)} − ${dec(ab)}.`, after: `P("A or B") = ${both(or)}` }));
  const given = b.isZero() ? null : ab.div(b);
  const given2 = a.isZero() ? null : ab.div(a);
  if (given && rel === 'and') {
    add('A, given that B happened', `P("A | B") = {${plain(m(ab))}/${plain(m(b))}} = ${m(given)}`, 'Only look inside B: how much of it is also A?', 'given');
    asks.push(askNum({ id: 'given', teach: '**Given B** means B already happened. So B is the new whole, and you want the part of it that’s also A.', prompt: 'What’s the chance of A, given B?', answer: given.toNumber(), places: 3, slip: given2 ? [[given2.toNumber(), 'That’s B given A. Divide by the chance of B.']] : [], why: `${dec(ab)} ÷ ${dec(b)}.`, after: `P("A | B") = ${both(given)}` }));
    const ind = given.equals(a);
    add('Are they independent?', `P("A | B") = ${m(given)},   P("A") = ${m(a)}`, ind ? 'The same: knowing B tells you nothing about A. They’re independent.' : 'Different: knowing B changes the chance of A. They’re not independent.');
  }
  const none = ONE.sub(or);
  const answer = rel === 'ex' ? `P("A or B") = ${both(or)}` : `"and" = ${m(ab)},  "or" = ${m(or)}`;
  return {
    ok: true, answer, answerPlain: plain(answer).replace(/\s+/g, ' '), answerSize: 'lg', steps, label: `P(A) = ${dec(a)}, P(B) = ${dec(b)}, ${{ ind: 'independent', ex: 'never both', and: `both ${dec(ab)}` }[rel]}`,
    details: [{ label: 'A or B', value: both(or) }, { label: 'A and B', value: both(ab) }, { label: 'Neither', value: both(none) }, { label: 'Just one of them', value: both(or.sub(ab)) }, ...(given ? [{ label: 'A given B', value: both(given) }] : []), ...(given2 ? [{ label: 'B given A', value: both(given2) }] : [])],
    figure: <Venn a={dec(a.sub(ab))} b={dec(b.sub(ab))} ab={dec(ab)} none={dec(none)} />,
    quantities: [{ key: 'or', label: 'A or B', symbol: 'P', value: or.toNumber(), dim: 'fraction' }, { key: 'and', label: 'A and B', symbol: 'P', value: ab.toNumber(), dim: 'fraction' }],
    asks,
    guide: { goal: 'Find the chances of both, either and neither.', idea: 'Draw two circles. **And** is where they overlap; **or** is everything inside either one.', plan: ['Work out “both”.', 'Or = A + B − both.', 'Neither = 1 − or.'], vocab: [{ term: 'independent', meaning: 'one happening doesn’t change the other' }, { term: 'mutually exclusive', meaning: 'they can’t both happen' }], watch: ['Only multiply for “and” when they’re independent.', 'Only skip the overlap when they can’t both happen.'], check: 'And should be the smallest, or the biggest.' },
  };
}

function table(i: Inputs): KitOk {
  const g = readGrid(i, 'grid', 2, 2, 'the table');
  for (const row of g) for (const v of row) if (v.isNegative()) fail('Counts can’t be negative.', 'grid');
  const [[a, b], [c, d]] = g;
  const [r1, r2, c1, c2] = [a.add(b), c.add(d), a.add(c), b.add(d)];
  const N = r1.add(r2);
  if ([r1, r2, c1, c2].some((v) => v.isZero())) fail('A whole row or column is 0, so there’s nothing to compare.', 'grid');
  const { steps, add } = stepList();
  add('Add up the rows and columns', `"rows": ${fmtR(r1)}, ${fmtR(r2)},   "columns": ${fmtR(c1)}, ${fmtR(c2)},   "all": ${fmtR(N)}`, undefined, 'tot');
  add('One thing: a total over everyone', `P("B") = {${fmtR(c1)}/${fmtR(N)}} ${`= ${both(c1.div(N))}`}`, undefined, 'b');
  add('Both: one box over everyone', `P("A and B") = {${fmtR(a)}/${fmtR(N)}} = ${both(a.div(N))}`, undefined, 'ab');
  const bGivenA = a.div(r1);
  add('Given A: only look at A’s row', `P("B | A") = {${fmtR(a)}/${fmtR(r1)}} = ${both(bGivenA)}`, 'Everyone else has been ruled out, so the row total goes on the bottom.', 'given');
  const ind = bGivenA.equals(c1.div(N));
  add('Does A make a difference to B?', `P("B | A") = ${n(bGivenA.toNumber())},   P("B") = ${n(c1.div(N).toNumber())}`, ind ? 'The same, so they’re independent.' : 'Different, so they’re not independent.', 'ind');
  const answer = `P("B | A") = ${both(bGivenA)}`;
  return {
    ok: true, answer, answerPlain: plain(answer), answerSize: 'lg', steps, label: `Two-way table ${[a, b, c, d].map((v) => plain(fmtR(v))).join(', ')}`,
    caption: ind ? 'A and B are independent.' : 'A and B are not independent.',
    details: [{ label: 'P(A)', value: both(r1.div(N)) }, { label: 'P(B)', value: both(c1.div(N)) }, { label: 'P(A and B)', value: both(a.div(N)) }, { label: 'P(A or B)', value: both(r1.add(c1).sub(a).div(N)) }, { label: 'P(A given B)', value: both(a.div(c1)) }],
    figure: <MathGrid label="The table with its totals" corner="" top={['"B"', '"not B"', '"total"']} side={['"A"', '"not A"', '"total"']} cells={[[fmtR(a), fmtR(b), fmtR(r1)], [fmtR(c), fmtR(d), fmtR(r2)], [fmtR(c1), fmtR(c2), fmtR(N)]]} tones={[['accent', 'accent', 'accent'], [undefined, undefined, undefined], [undefined, undefined, undefined]]} />,
    things: [dataList('table', 'The two-way table', [['B', [a.toNumber(), c.toNumber()]], ['Not B', [b.toNumber(), d.toNumber()]]], { as: 'table' })],
    quantities: [{ key: 'ba', label: 'B given A', symbol: 'P', value: bGivenA.toNumber(), dim: 'fraction' }, { key: 'b', label: 'P(B)', symbol: 'P', value: c1.div(N).toNumber(), dim: 'fraction' }],
    asks: [
      askNum({ id: 'tot', teach: 'Before anything else, find the totals.', prompt: 'How many are there altogether?', answer: N.toNumber(), why: 'All four boxes.', after: fmtR(N) }),
      askNum({ id: 'b', teach: 'For one thing on its own, use its **total** over everyone.', prompt: 'What’s P(B)?', answer: c1.div(N).toNumber(), places: 3, why: `B’s column: ${plain(fmtR(c1))} out of ${plain(fmtR(N))}.`, after: `P("B") = ${both(c1.div(N))}` }),
      askNum({ id: 'given', teach: '**Given A** shrinks the world to just A’s row. The row total goes on the bottom.', prompt: 'What’s P(B given A)?', answer: bGivenA.toNumber(), places: 3, slip: [[a.div(N).toNumber(), 'That’s A and B out of everyone. Given A, only A’s row counts.'], [a.div(c1).toNumber(), 'That’s A given B. Use A’s row total.']], why: `${plain(fmtR(a))} out of ${plain(fmtR(r1))}.`, after: answer }),
      askPick({ id: 'ind', teach: 'If knowing A doesn’t change the chance of B, they’re **independent**.', prompt: `P(B given A) is ${dec(bGivenA)} and P(B) is ${dec(c1.div(N))}. Independent?`, options: ind ? ['Yes', 'No'] : ['No', 'Yes'], why: ind ? 'They match.' : 'They don’t match, so A matters.', after: ind ? '"independent"' : '"not independent"' }),
    ],
    guide: { goal: 'Read chances out of a two-way table.', idea: 'The only trick is what goes on the **bottom**: everyone, or just the row (or column) you were told about.', plan: ['Find the totals.', 'Pick the box or total for the top.', '“Given” picks the bottom.'], watch: ['B given A and A given B are different questions.'], check: 'Each row’s chances should add to 1.' },
  };
}

const BACK: Choice = { kind: 'choice', key: 'c_back', label: 'After each draw', options: [{ id: 'no', label: 'Keep it out' }, { id: 'yes', label: 'Put it back' }] };
function Tree({ p1, p2a, p2b, names }: { p1: Rational; p2a: Rational; p2b: Rational; names: [string, string, string, string] }) {
  const X = [14, 104, 200];
  const Y = [28, 66, 110, 148];
  const lab = (x: number, y: number, t: string, k: string, up = true) => <text key={k} x={x} y={y + (up ? -4 : 12)} textAnchor="middle" className="fig-label kit-point-label" style={{ fontSize: 11 }}>{t}</text>;
  const ends = [p1.mul(p2a), p1.mul(ONE.sub(p2a)), ONE.sub(p1).mul(p2b), ONE.sub(p1).mul(ONE.sub(p2b))];
  const t = (v: Rational) => (v.d > 999n ? dec(v) : plain(fmtR(v)));
  return (
    <svg className="fig kit-tree" viewBox="0 0 320 176" role="img" aria-label="Tree diagram with the chance on every branch">
      <path d={`M${X[0]},88 L${X[1]},47 M${X[0]},88 L${X[1]},129`} className="fig-line" />
      {[47, 129].map((y, j) => <path key={y} d={`M${X[1] + 22},${y} L${X[2]},${Y[j * 2]} M${X[1] + 22},${y} L${X[2]},${Y[j * 2 + 1]}`} className="fig-line" />)}
      {lab(56, 62, t(p1), 'a')}
      {lab(56, 114, t(ONE.sub(p1)), 'b', false)}
      {[[names[0], 47, 'accent'], [names[1], 129, 'coral']].map(([s, y]) => <text key={s as string} x={X[1] + 11} y={(y as number) + 4} textAnchor="middle" className="fig-label">{s}</text>)}
      {[p2a, ONE.sub(p2a), p2b, ONE.sub(p2b)].map((v, j) => lab(160, (Y[j] + (j < 2 ? 47 : 129)) / 2, t(v), `c${j}`, j % 2 === 0))}
      {Y.map((y, j) => <text key={y} x={X[2] + 8} y={y + 4} className="fig-label"><tspan>{names[2 + (j % 2)]}</tspan><tspan x={X[2] + 44} className={`fig-label ${j === 0 ? 'is-found' : ''}`}>{t(ends[j])}</tspan></text>)}
    </svg>
  );
}
function draws(i: Inputs): KitOk {
  const back = choiceOf(BACK, i) === 'yes';
  const [k, N, t] = [num(i, 'k', 'how many you want', { int: true, min: 0, max: 1e6 }), num(i, 'n', 'how many there are', { int: true, min: 1, max: 1e6 }), num(i, 't', 'how many you draw', { int: true, min: 1, max: 60 })];
  if (k > N) fail(`There are only ${N} altogether.`, 'k');
  if (!back && t > N) fail(`You can’t draw ${t} from ${N} without putting any back.`, 't');
  const x = has(i, 'x') ? num(i, 'x', 'how many of them should be the kind you want', { int: true, min: 0, max: t }) : t;
  const row = (good: number, from: number, of: number, count: number) => Array.from({ length: count }, (_, j) => (back ? R(good, of) : R(Math.max(0, good - j), from - j)));
  const all = row(k, N, N, t).reduce((p, q) => p.mul(q), ONE);
  const none = row(N - k, N, N, t).reduce((p, q) => p.mul(q), ONE);
  const some = ONE.sub(none);
  const exact = back ? R(choose(t, x)).mul(powR(R(k, N), x)).mul(powR(R(N - k, N), t - x)) : R(choose(k, x) * choose(N - k, t - x), choose(N, t));
  const { steps, add } = stepList();
  const asks: KitOk['asks'] = [];
  const chain = (g: number) => row(g, N, N, Math.min(t, 5)).map((_, j) => `{${back ? g : Math.max(0, g - j)}/${back ? N : N - j}}`).join(' · ') + (t > 5 ? ' · …' : '');
  add(`All ${t} the kind you want`, `${chain(k)} ${all.d > 10000n ? '≈' : '='} ${f(all)}`, back ? 'Put back each time, so the chance stays the same.' : 'Each one you take leaves fewer of them, and fewer in all.', 'all');
  add('None of them', `${chain(N - k)} ${none.d > 10000n ? '≈' : '='} ${f(none)}`, undefined, 'none');
  add('At least one: everything except none', `1 - ${f(none)} = ${f(some)}`, 'Much quicker than adding up one, two, three…', 'some');
  if (x !== t && x > 0) add(`Exactly ${x}`, back ? `"C"(${t}, ${x}) · ${fmtR(R(k, N)).startsWith('{') ? `(${fmtR(R(k, N))})` : fmtR(R(k, N))}^{${x}} · (${fmtR(R(N - k, N))})^{${t - x}} ${exact.d > 10000n ? '≈' : '='} ${f(exact)}` : `{"C"(${k}, ${x}) · "C"(${N - k}, ${t - x})/"C"(${N}, ${t})} = {${choose(k, x) * choose(N - k, t - x)}/${choose(N, t)}} ${exact.d > 10000n ? '≈' : '='} ${f(exact)}`, `Every way to have ${x} of one kind and ${t - x} of the other.`, 'exact');
  const second = t > 1 ? (back ? R(k, N) : k > 0 ? R(k - 1, N - 1) : R(0)) : null;
  if (second && k > 0) asks.push(askNum({ id: 'two', teach: back ? 'You put it back, so the second draw is just like the first: they’re **independent**.' : `You keep the first one out. If it was the kind you want, there’s one fewer of those **and** one fewer in all.`, prompt: 'After getting one, what’s the chance the second is one too?', answer: second.toNumber(), places: 3, slip: back ? [] : [[k / N, 'One is gone: both numbers go down by 1.']], why: `${plain(fmtR(second))}.`, after: `${fmtR(R(k, N))} "then" ${fmtR(second)}` }));
  asks.push(askNum({ id: 'all', teach: 'For one thing and then another, **multiply** along the way.', prompt: `What’s the chance all ${t} are the kind you want?`, answer: all.toNumber(), places: 3, why: `${plain(chain(k))}.`, after: `${f(all)}` }));
  asks.push(askNum({ id: 'some', teach: '“**At least one**” is everything except “none”. Find none, then take it from 1.', prompt: 'What’s the chance of at least one?', answer: some.toNumber(), places: 3, slip: [[none.toNumber(), 'That’s the chance of none. Take it from 1.']], why: `1 − ${dec(none)}.`, after: `1 - ${f(none)} = ${f(some)}` }));
  if (x !== t && x > 0) asks.push(askNum({ id: 'exact', teach: `For exactly ${x}, count the ways: which draws give you the kind you want?`, prompt: `What’s the chance of exactly ${x}?`, answer: exact.toNumber(), places: 3, why: `${plain(f(exact))}.`, after: f(exact) }));
  const asked = has(i, 'x') && x !== t;
  const answer = asked ? `P("exactly" ${x}) ${exact.d > 10000n ? '≈' : '='} ${f(exact)}` : `"all" = ${f(all)},  "at least one" = ${f(some)}`;
  return {
    ok: true, answer, answerPlain: plain(answer).replace(/\s+/g, ' '), answerSize: 'lg', steps, label: `Draw ${t} from ${N} with ${k} good, ${back ? 'putting back' : 'keeping out'}`,
    caption: asked ? `That’s ${pct(exact)}.` : `${pct(all)} and ${pct(some)}.`,
    details: [{ label: `All ${t}`, value: both(all) }, { label: 'At least one', value: both(some) }, { label: 'None', value: both(none) }],
    figure: t === 2 && second && k > 0 && k < N ? <Tree p1={R(k, N)} p2a={second} p2b={back ? R(k, N) : R(k, N - 1)} names={['yes', 'no', 'yes', 'no']} /> : undefined,
    quantities: [{ key: 'all', label: 'All', symbol: 'P', value: all.toNumber(), dim: 'fraction' }, { key: 'some', label: 'At least one', symbol: 'P', value: some.toNumber(), dim: 'fraction' }],
    asks,
    guide: { goal: 'Find the chances when you draw more than once.', idea: 'Go one draw at a time and **multiply**. If you don’t put it back, the numbers shrink as you go.', plan: ['Chance for the first draw.', 'Chance for the next, after the first is gone (or put back).', 'Multiply.'], watch: ['“At least one” is easiest as 1 − none.', 'Without putting back, the draws are not independent.'], check: 'All of them should be less likely than at least one.' },
  };
}
const powR = (a: Rational, k: number) => { let out = ONE; for (let j = 0; j < k; j++) out = out.mul(a); return out; };

function bayes(i: Inputs): KitOk {
  const [a, ba, bn] = [chance(i, 'a', 'the chance of A'), chance(i, 'ba', 'the chance of B given A'), chance(i, 'bn', 'the chance of B without A')];
  const na = ONE.sub(a);
  const [x, y] = [a.mul(ba), na.mul(bn)];
  const b = x.add(y);
  if (b.isZero()) fail('Then B never happens, so there’s nothing to work back from.', 'ba');
  const ab = x.div(b);
  const { steps, add } = stepList();
  add('A and then B', `${f(a)} · ${f(ba)} = ${f(x)}`, 'Multiply along the branch.', 'x');
  add('Not A, but B anyway', `${f(na)} · ${f(bn)} = ${f(y)}`, undefined, 'y');
  add('B altogether: add the two ways', `P("B") = ${f(x)} + ${f(y)} = ${f(b)}`, undefined, 'b');
  add('B happened. How much of that came from A?', `P("A | B") = ${f(x)} ÷ ${f(b)} ${ab.d > 10000n ? '≈' : '='} ${f(ab)}`, 'This is Bayes’ theorem.', 'ab');
  const answer = `P("A | B") ${ab.d > 10000n ? '≈' : '='} ${f(ab)}`;
  return {
    ok: true, answer, answerPlain: plain(answer), answerSize: 'lg', steps, label: `Tree: P(A) = ${dec(a)}, P(B given A) = ${dec(ba)}, P(B without A) = ${dec(bn)}`,
    caption: `Once B has happened, there’s a ${pct(ab)} chance it was A.`,
    details: [{ label: 'P(B)', value: both(b) }, { label: 'P(A given not B)', value: b.equals(ONE) ? '"B always happens"' : both(a.sub(x).div(ONE.sub(b))) }],
    figure: <Tree p1={a} p2a={ba} p2b={bn} names={['A', 'not A', 'B', 'not B']} />,
    quantities: [{ key: 'ab', label: 'A given B', symbol: 'P', value: ab.toNumber(), dim: 'fraction' }, { key: 'b', label: 'P(B)', symbol: 'P', value: b.toNumber(), dim: 'fraction' }],
    asks: [
      askNum({ id: 'x', teach: 'Follow the top branch: A happens, then B. Multiply along it.', prompt: 'What’s the chance of A and B?', answer: x.toNumber(), places: 4, why: `${dec(a)} × ${dec(ba)}.`, after: `${f(x)}` }),
      askNum({ id: 'b', teach: 'B can also happen **without** A. Work out that branch, and add the two.', prompt: 'What’s the chance of B altogether?', answer: b.toNumber(), places: 4, why: `${dec(x)} + ${dec(y)}.`, after: `P("B") = ${f(b)}` }),
      askNum({ id: 'ab', teach: 'Now B **has** happened. Of all the ways that could be, how much came through A?', prompt: 'What’s the chance of A, given B?', answer: ab.toNumber(), places: 3, slip: [[ba.toNumber(), 'That’s B given A, the one you started with. This is the other way around.']], why: `${dec(x)} ÷ ${dec(b)}.`, after: answer }),
    ],
    guide: { goal: 'Work back from what happened to what caused it.', idea: 'A test comes back positive. Is the person actually ill? Count both ways of getting a positive, and see what share are real. If the illness is rare, most positives can be false.', plan: ['Multiply along each branch that ends in B.', 'Add them for P(B).', 'Divide the A branch by that.'], watch: ['P(A given B) isn’t P(B given A).'], check: 'Picture 1,000 people and count them down the branches.' },
  };
}

const c = (key: string, label: string, placeholder: string): KitField => ({ kind: 'num', key, label, placeholder });
const kit: KitDef = {
  modes: [
    { id: 'one', label: 'One event', title: 'Wanted over total', fields: [c('k', 'How many you want', '3'), c('n', 'Out of how many', '8')], solve: one, examples: [{ k: '3', n: '8' }, { k: '12', n: '52' }], make: (r): Inputs => { const N = int(r, 6, 52); return { k: String(int(r, 1, N - 1)), n: String(N) }; } },
    { id: 'two', label: 'And / or', title: 'Two events', fields: (i) => [REL, c('a', 'P(A)', '0.4 or 40%'), c('b', 'P(B)', '0.5'), ...(choiceOf(REL, i) === 'and' ? [c('ab', 'P(A and B)', '0.2')] : [])], solve: two, examples: [{ c_rel: 'ind', a: '0.4', b: '0.5' }, { c_rel: 'and', a: '0.6', b: '0.3', ab: '0.12' }, { c_rel: 'ex', a: '1/6', b: '1/6' }], make: (r, cur): Inputs => { const [a, b] = [int(r, 2, 9), int(r, 2, 9)]; const rel = cur.c_rel || 'ind'; return rel === 'ex' ? { c_rel: rel, a: String(a / 20), b: String(b / 20) } : { c_rel: rel, a: String(a / 10), b: String(b / 10), ...(rel === 'and' ? { ab: String(pick(r, [Math.max(0, a + b - 10), Math.min(a, b) - 1, Math.max(a + b - 10, 1)]) / 10) } : {}) }; } },
    { id: 'table', label: 'Table', title: 'A two-way table: A down the side, B along the top', fields: [{ kind: 'grid', key: 'grid', label: 'Rows: A, not A. Columns: B, not B.', rows: 2, cols: 2 }], solve: table, examples: [{ grid: '30 20; 15 35' }, { grid: '12 18; 20 30' }], make: (r) => ({ grid: `${int(r, 5, 60)} ${int(r, 5, 60)}; ${int(r, 5, 60)} ${int(r, 5, 60)}` }) },
    { id: 'draw', label: 'Drawing', title: 'Picking several from a bag or a deck', fields: [BACK, c('k', 'Kind you want', '5'), c('n', 'In the whole bag', '12'), c('t', 'How many you draw', '2'), { kind: 'num', key: 'x', label: 'Exactly how many', placeholder: '1', optional: true }], solve: draws, examples: [{ c_back: 'no', k: '5', n: '12', t: '2' }, { c_back: 'yes', k: '1', n: '6', t: '4' }, { c_back: 'no', k: '13', n: '52', t: '5', x: '3' }], make: (r, cur): Inputs => { const N = int(r, 8, 20); const t = int(r, 2, 3); return { c_back: cur.c_back || 'no', k: String(int(r, 3, N - 3)), n: String(N), t: String(t), ...(cur.x ? { x: '1' } : {}) }; } },
    { id: 'tree', label: 'Tree', title: 'Conditional chances and Bayes’ theorem', fields: [c('a', 'P(A)', '0.01 or 1%'), c('ba', 'P(B) if A happens', '0.95'), c('bn', 'P(B) if it doesn’t', '0.05')], solve: bayes, examples: [{ a: '1%', ba: '95%', bn: '5%' }, { a: '0.3', ba: '0.6', bn: '0.2' }], make: (r) => ({ a: `${int(r, 1, 12) * 5}%`, ba: `${int(r, 10, 19) * 5}%`, bn: `${int(r, 1, 8) * 5}%` }) },
  ],
  khan: [khan('unit', 'Probability', 'https://www.khanacademy.org/math/statistics-probability/probability-library')],
};
export default kit;
