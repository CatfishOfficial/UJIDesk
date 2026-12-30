import { fmtR, type Markup } from '../../math/markup';
import type { Rational } from '../../math/rational';
import { askNum, askPick, choiceOf, fail, int, khan, np, num, pick, stepList, text, type Inputs, type KitDef, type KitField, type KitOk } from '../kit';
import { bigText, choose, factorial } from './dist';
import { polyOf, read } from './expr';
import { R, plain } from './geo';

/** Counting without listing: permutations, combinations, choices, letters of a word, and the binomial theorem. */

type Choice = Extract<KitField, { kind: 'choice' }>;
const ORDER: Choice = { kind: 'choice', key: 'c_order', label: 'Does the order matter?', options: [{ id: 'yes', label: 'Yes', title: 'First, second, third…' }, { id: 'no', label: 'No', title: 'Just which ones' }] };
const AGAIN: Choice = { kind: 'choice', key: 'c_again', label: 'Can one be picked twice?', options: [{ id: 'no', label: 'No' }, { id: 'yes', label: 'Yes' }] };
/** Big counts as text: 1,234,567 or 3.04 × 10^64 once they stop being readable. */
const show = (v: bigint): Markup => { const s = v.toString(); return s.length <= 15 ? `"${bigText(v)}"` : `${s[0]}.${s.slice(1, 5)} × 10^{${s.length - 1}}`; };
const say = (v: bigint) => plain(show(v));
const ask = (o: Parameters<typeof askNum>[0] & { big: bigint }) => askNum({ ...o, answer: Number(o.big) });

function Slots({ values, note }: { values: number[]; note?: string }) {
  const few = values.slice(0, 7);
  return (
    <div className="kit-slots" role="img" aria-label={`Choices for each place: ${values.join(', ')}`}>
      {few.map((v, j) => <span key={j}>{j > 0 && <i>×</i>}<b style={{ animationDelay: `${j * 70}ms` }}>{v}</b></span>)}
      {values.length > 7 && <span><i>×</i>…</span>}
      {note && <small>{note}</small>}
    </div>
  );
}

function perm(i: Inputs): KitOk {
  const [ordered, again] = [choiceOf(ORDER, i) === 'yes', choiceOf(AGAIN, i) === 'yes'];
  const N = num(i, 'n', 'how many there are', { int: true, min: 1, max: 1000 });
  const r = num(i, 'r', 'how many you pick', { int: true, min: 0, max: 200 });
  if (!again && r > N) fail(`You can’t pick ${r} different ones out of ${N}.`, 'r');
  const { steps, add } = stepList();
  const asks: KitOk['asks'] = [];
  const falling = (k: number) => Array.from({ length: k }, (_, j) => N - j);
  const line = (v: number[]) => (v.length <= 6 ? v.join(' · ') : `${v.slice(0, 3).join(' · ')} · … · ${v[v.length - 1]}`) || '1';
  asks.push(askPick({ id: 'kind', teach: 'Two questions decide everything: does the **order** matter, and can you pick the same one **again**?', prompt: `Order ${ordered ? 'matters' : 'doesn’t matter'}, and ${again ? 'repeats are fine' : 'no repeats'}. What’s it called?`, options: ordered ? (again ? ['Repeated choices: n to the power r', 'A permutation', 'A combination'] : ['A permutation', 'A combination', 'Repeated choices: n to the power r']) : again ? ['A combination with repeats', 'A combination', 'A permutation'] : ['A combination', 'A permutation', 'Repeated choices: n to the power r'], why: ordered ? 'Order matters, so ABC and CBA count as different.' : 'Order doesn’t matter, so ABC and CBA count once.', after: ordered ? '"order matters"' : '"order doesn’t matter"' }));
  let v: bigint;
  let formula: Markup;
  let slots: number[] | null = null;
  if (ordered && again) {
    v = BigInt(N) ** BigInt(r);
    formula = `n^r = ${N}^{${r}}`;
    add('Every pick has all the choices', `${line(Array(r).fill(N))} = ${N}^{${r}}`, undefined, 'out');
    slots = Array(r).fill(N);
  } else if (ordered) {
    v = factorial(N) / factorial(N - r);
    formula = `"P"(${N}, ${r}) = {${N}!/(${N} - ${r})!}`;
    add('One fewer choice each time', line(falling(r)), `${N} for the first, ${N - 1} for the second…`, 'out');
    add('That’s the same as', `{${N}!/${N - r}!}`);
    slots = falling(r);
  } else {
    const n2 = again ? N + r - 1 : N;
    v = choose(n2, r);
    formula = again ? `"C"(${N} + ${r} - 1, ${r})` : `"C"(${N}, ${r}) = {${N}!/${r}!(${N} - ${r})!}`;
    if (again) {
      add('Line up the picks with dividers between the kinds', `${r} "picks" + ${N - 1} "dividers" = ${n2} "places"`, 'Where the picks go says how many of each kind you have.');
      add('Choose which places are picks', `"C"(${n2}, ${r}) = {${n2}!/${r}! · ${n2 - r}!}`, undefined, 'out');
    } else {
      const P = factorial(N) / factorial(N - r);
      add('Count as if order mattered', `${line(falling(r))} = ${show(P)}`, undefined, 'p');
      add(`Each group was counted ${say(factorial(r))} times`, `${r}! = ${show(factorial(r))}`, `That’s how many ways to shuffle ${r}.`, 'div');
      add('So divide', `{${say(P)}/${say(factorial(r))}} = ${show(v)}`.replace(/\{([^{}]*)\}/, (m) => (m.includes('×') ? `${show(P)} ÷ ${show(factorial(r))}` : m)), undefined, 'out');
      if (P < 10n ** 12n) asks.push(ask({ id: 'p', teach: 'Start as if the order **did** matter: one fewer choice each time.', prompt: 'How many ordered picks are there?', big: P, answer: 0, calc: falling(Math.min(r, 6)).join(' × ') || '1', why: `${line(falling(r))}.`.replace(/·/g, '×'), after: show(P) }));
      if (r > 1) asks.push(ask({ id: 'div', teach: `But every group of ${r} got counted once for each way to shuffle it.`, prompt: `How many ways can ${r} things be shuffled?`, big: factorial(r), answer: 0, why: `${r}! = ${say(factorial(r))}.`, after: `${r}! = ${show(factorial(r))}` }));
    }
  }
  if (ordered || again) add('Work it out', show(v), undefined, 'out');
  if (v < 10n ** 15n) asks.push(ask({ id: 'out', teach: ordered ? (again ? 'Every pick has all the choices, so multiply the same number again and again.' : 'Each pick leaves one fewer to choose from. Multiply them.') : again ? 'It turns into an ordinary combination, with a few extra places for dividers.' : 'Divide to count each group once.', prompt: 'How many ways?', big: v, answer: 0, why: `${plain(formula)} = ${say(v)}.`, after: `${formula} = ${show(v)}` }));
  const answer = show(v);
  return {
    ok: true, answer, answerPlain: say(v), steps, label: `${ordered ? 'Ordered' : 'Unordered'} picks: ${r} from ${N}${again ? ', repeats allowed' : ''}`,
    details: [{ label: 'Formula', value: formula }, ...(!again && r <= N ? [{ label: ordered ? 'If order didn’t matter' : 'If order mattered', value: show(ordered ? choose(N, r) : factorial(N) / factorial(N - r)) }] : [])],
    figure: slots && slots.length ? <Slots values={slots} note="choices for each place" /> : undefined,
    quantities: Number(v) < 1e15 ? [{ key: 'ways', label: 'Ways', symbol: 'N', value: Number(v) }] : undefined,
    asks,
    guide: { goal: `Count the ways to pick ${r} from ${N}.`, idea: 'If the order matters (a race, a password), it’s a **permutation**. If it’s just a group (a team, a pizza’s toppings), it’s a **combination**, and there are fewer.', plan: ordered ? ['Write the number of choices for each place.', 'Multiply.'] : ['Count as if order mattered.', 'Divide by the ways to shuffle a group.'], watch: ['A “combination lock” is really about permutations: the order matters.'], check: 'Try it with tiny numbers, like 2 from 3, and list them.' },
  };
}

function choices(i: Inputs): KitOk {
  const parts = text(i, 'list', 'Type how many choices there are each time, like 3, 4, 2.').split(/[,;×x*\s]+/i).filter(Boolean).map(Number);
  if (parts.some((v) => !Number.isInteger(v) || v < 1 || v > 1e6)) fail('Type whole numbers, like 3, 4, 2.', 'list');
  if (parts.length > 20) fail('Up to 20 choices at a time.', 'list');
  if (parts.length < 2) fail('Type at least two numbers, like 3, 4.', 'list');
  const v = parts.reduce((a, b) => a * BigInt(b), 1n);
  const { steps, add } = stepList();
  add('One choice after another: multiply', `${parts.join(' · ')} = ${show(v)}`, 'Each choice goes with every one of the others.', 'out');
  const two = parts[0] * parts[1];
  return {
    ok: true, answer: show(v), answerPlain: say(v), steps, label: `Choices: ${parts.join(' × ')}`,
    figure: <Slots values={parts} />,
    quantities: Number(v) < 1e15 ? [{ key: 'ways', label: 'Ways', symbol: 'N', value: Number(v) }] : undefined,
    asks: [
      askNum({ id: 'two', teach: `Take just the first two. Each of the ${parts[0]} goes with every one of the ${parts[1]}: that’s a grid.`, prompt: `How many pairs is that?`, answer: two, slip: [[parts[0] + parts[1], 'That’s adding. Each one pairs with all of the others, so multiply.']], why: `${parts[0]} × ${parts[1]}.`, after: `${parts[0]} · ${parts[1]} = ${two}` }),
      ...(v < 10n ** 15n ? [ask({ id: 'out', teach: 'Keep multiplying by the number of choices each time.', prompt: 'How many altogether?', big: v, answer: 0, why: `${parts.join(' × ')}.`, after: show(v) })] : []),
    ],
    guide: { goal: 'Count every way to make the choices.', idea: 'The **counting principle**: 3 shirts and 4 pairs of trousers make 3 × 4 outfits, because every shirt goes with every pair.', plan: ['Write how many choices there are each time.', 'Multiply them.'], watch: ['“And” means multiply. “Or” (one or the other) means add.', 'If using one up leaves fewer, shrink the next number.'], check: 'Draw a tree for a small one and count the ends.' },
  };
}

function word(i: Inputs): KitOk {
  const w = text(i, 'word', 'Type a word, like BANANA.').toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (w.length < 2) fail('Type at least two letters.', 'word');
  if (w.length > 40) fail('Up to 40 letters.', 'word');
  const count = new Map<string, number>();
  for (const c of w) count.set(c, (count.get(c) ?? 0) + 1);
  const rep = [...count].filter(([, k]) => k > 1);
  const all = factorial(w.length);
  const div = rep.reduce((a, [, k]) => a * factorial(k), 1n);
  const v = all / div;
  const { steps, add } = stepList();
  add(`${w.length} letters, as if all different`, `${w.length}! = ${show(all)}`, undefined, 'all');
  if (rep.length) {
    add('Repeated letters look the same when swapped', rep.map(([c, k]) => `"${c}" × ${k}: ${k}! = ${factorial(k)}`).join(',   '), undefined, 'div');
    add('So divide by those', `{${w.length}!/${rep.map(([, k]) => `${k}!`).join(' · ')}} = ${show(v)}`, undefined, 'out');
  } else add('No letter repeats, so that’s it', show(v));
  return {
    ok: true, answer: show(v), answerPlain: say(v), steps, label: `Arrangements of ${w}`,
    caption: rep.length ? `${rep.map(([c, k]) => `${k} ${c}’s`).join(', ')}.` : 'Every letter is different.',
    quantities: Number(v) < 1e15 ? [{ key: 'ways', label: 'Ways', symbol: 'N', value: Number(v) }] : undefined,
    asks: [
      ...(all < 10n ** 13n ? [ask({ id: 'all', teach: 'Pretend every letter is different. The first place has all of them to choose from, the next one fewer, and so on: that’s a **factorial**.', prompt: `What’s ${w.length}!?`, big: all, answer: 0, calc: `${w.length}!`, why: `${w.length} × ${w.length - 1} × … × 1.`, after: `${w.length}! = ${show(all)}` })] : []),
      ...(rep.length ? [ask({ id: 'div', teach: `Swapping two ${rep[0][0]}’s changes nothing you can see, so each arrangement got counted too many times.`, prompt: 'How many times was each one counted?', big: div, answer: 0, why: `${rep.map(([, k]) => `${k}!`).join(' × ')} = ${div}.`, after: `${rep.map(([, k]) => `${k}!`).join(' · ')} = ${div}` })] : [askPick({ id: 'none', teach: 'Now check for letters that repeat.', prompt: 'Do any letters repeat?', options: ['No, so that’s the answer', 'Yes, so divide'], why: 'Every arrangement looks different.', after: show(v) })]),
      ...(rep.length && v < 10n ** 13n ? [ask({ id: 'out', teach: 'Divide.', prompt: 'How many different arrangements?', big: v, answer: 0, why: `${say(all)} ÷ ${div}.`, after: show(v) })] : []),
    ],
    guide: { goal: `Count the different ways to arrange ${w}.`, idea: 'Count as if every letter were different, then divide away the swaps you can’t see.', plan: ['Factorial of the number of letters.', 'Divide by the factorial of each repeat.'], check: 'Try TOO by hand: TOO, OTO, OOT. That’s 3!/2! = 3.' },
  };
}

// ─── Binomial theorem ──────────────────────────────────────────────────

const supp = (l: string, e: number): Markup => (e === 0 ? '' : e === 1 ? l : `${l}^{${e}}`);
const powR = (a: Rational, k: number) => { let out = R(1); for (let j = 0; j < k; j++) out = out.mul(a); return out; };
function binomial(i: Inputs): KitOk {
  const src = text(i, 'base', 'Type what’s in the brackets, like 2x − 3.').replace(/^\((.*)\)$/, '$1');
  const N = num(i, 'pow', 'the power', { int: true, min: 1, max: 20 });
  const two = /^\s*([-−+]?\s*[\d./]*)\s*([a-z])\s*([-−+])\s*([\d./]*)\s*([a-z])\s*$/i.exec(src.replace(/\*/g, ''));
  let [a, b] = [R(1), R(1)];
  let [x, y] = ['x', ''];
  if (two && two[2] !== two[5]) {
    const co = (s: string) => { const t = s.replace(/−/g, '-').replace(/\s|\+/g, ''); return t === '' ? R(1) : t === '-' ? R(-1) : polyOf(read(t, 'base'))?.[0] ?? R(1); };
    [a, b, x, y] = [co(two[1]), co(`${two[3]}${two[4]}`), two[2], two[5]];
  } else {
    const l = /[a-z]/i.exec(src)?.[0] ?? 'x';
    const p = polyOf(read(src, 'base', l), l);
    if (!p || p.length !== 2 || p[0].isZero()) return fail('Type two terms, like 2x − 3 or a + b.', 'base');
    [a, b, x] = [p[1], p[0], l];
  }
  const row = Array.from({ length: N + 1 }, (_, k) => choose(N, k));
  const terms = row.map((c, k) => ({ c: R(c).mul(powR(a, N - k)).mul(powR(b, k)), k }));
  const piece = (k: number) => `${supp(x, N - k)}${y ? supp(y, k) : ''}`;
  const out = terms.map(({ c, k }, j) => { const m = c.abs(); const l = piece(k); return `${j === 0 ? (c.isNegative() ? '-' : '') : c.isNegative() ? ' - ' : ' + '}${m.isOne() && l ? '' : fmtR(m)}${l}`; }).join('');
  const A: Markup = a.isOne() ? x : a.equals(R(-1)) ? `(-${x})` : `(${fmtR(a)}${x})`;
  const B: Markup = y ? (b.isOne() ? y : `(${b.equals(R(-1)) ? '-' : fmtR(b)}${y})`) : b.isNegative() || !b.isInteger() ? `(${fmtR(b)})` : fmtR(b);
  const { steps, add } = stepList();
  add(`Row ${N} of Pascal’s triangle`, row.map(String).join(',  '), 'Each number is the two above it added together. They’re also the combinations C(n, k).', 'row');
  add('First part’s power goes down, second part’s goes up', N <= 6 ? row.map((c, k) => `${c === 1n ? '' : `${c} · `}${[N - k ? `${A}${N - k > 1 ? `^{${N - k}}` : ''}` : '', k ? `${B}${k > 1 ? `^{${k}}` : ''}` : ''].filter(Boolean).join(' · ')}`).join(' + ') : `"C"(${N}, k) · ${A}^{${N} - k} · ${B}^k`, `The two powers always add to ${N}.`, 'pow');
  add('Work out each piece', out, undefined, 'mid');
  const kth = i.k?.trim() ? num(i, 'k', 'which term', { int: true, min: 1, max: N + 1 }) - 1 : null;
  const one = kth === null ? null : (() => { const { c } = terms[kth]; const l = piece(kth); return `${c.isNegative() ? '-' : ''}${c.abs().isOne() && l ? '' : fmtR(c.abs())}${l}`; })();
  if (kth !== null) add(`Term ${kth + 1} on its own`, `"C"(${N}, ${kth}) · ${A}^{${N - kth}} · ${B}^{${kth}} = ${row[kth]} · ${fmtR(powR(a, N - kth))} · ${powR(b, kth).isNegative() ? `(${fmtR(powR(b, kth))})` : fmtR(powR(b, kth))} · ${piece(kth) || '1'} = ${one}`, 'Term 1 has k = 0.');
  const answer = one ?? out;
  const at = kth ?? Math.min(1, N);
  const label = `(${plain(src)})${N > 1 ? ` to the power ${N}` : ''}${kth !== null ? `, term ${kth + 1}` : ''}`;
  return {
    ok: true, answer, answerPlain: plain(answer), answerSize: answer.length > 24 ? 'lg' : 'xl', steps, label,
    details: kth !== null ? [{ label: 'All of it', value: out }] : undefined,
    figure: N <= 10 ? <Pascal rows={N} lit={kth} /> : undefined,
    graph: !y && kth === null ? { text: `y = (${src.replace(/−/g, '-')})^${N}` } : undefined,
    asks: [
      askNum({ id: 'row', teach: 'Pascal’s triangle starts with 1 at the top, and every number is the **two above it added**. Row n has the numbers for power n.', prompt: `Row ${N} starts 1, ${N > 1 ? '…' : '1'}. What’s its second number?`, answer: N, why: `The second number of row n is always n.`, after: row.slice(0, 6).map(String).join(',  ') + (N > 5 ? ', …' : '') }),
      askNum({ id: 'pow', teach: 'The first part starts at the full power and goes down by one; the second goes up. They always add to the power.', prompt: `In term ${at + 1}, what’s the power on the first part?`, answer: N - at, why: `Term ${at + 1} has ${np(at)} of the second part, leaving ${N - at}.`, after: `${A}^{${N - at}} · ${B}^{${at}}` }),
      askNum({ id: 'mid', teach: 'Multiply the triangle’s number by both powers, **including** the numbers inside the brackets.', prompt: `What’s the number in front of term ${at + 1}?`, answer: terms[at].c.toNumber(), slip: [[Number(row[at]), 'Don’t forget to raise the numbers inside the brackets to the powers too.']], why: `${row[at]} × ${plain(fmtR(powR(a, N - at)))} × ${plain(fmtR(powR(b, at)))}.`, after: answer }),
    ],
    guide: { goal: `Expand ${label}.`, idea: 'Multiplying out (a + b)ⁿ means picking a or b from each bracket. **C(n, k)** counts the ways to pick b exactly k times, and those are the numbers in Pascal’s triangle.', plan: ['Write the row of Pascal’s triangle.', 'Powers of the first part go down, the second go up.', 'Multiply each term out.'], watch: ['(2x)³ is 8x³, not 2x³.', 'With a minus inside, the signs go +, −, +, −.'], check: `Put ${x} = 1${y ? `, ${y} = 1` : ''} in both sides: they should match.` },
  };
}
function Pascal({ rows, lit }: { rows: number; lit: number | null }) {
  const first = Math.max(0, rows - 5);
  return (
    <div className="kit-pascal" role="img" aria-label={`Pascal’s triangle down to row ${rows}`}>
      {first > 0 && <div className="kit-pascal-more">…</div>}
      {Array.from({ length: rows - first + 1 }, (_, j) => first + j).map((r) => (
        <div key={r}>{Array.from({ length: r + 1 }, (_, k) => <b key={k} className={r === rows ? (lit === null || lit === k ? 'is-lit' : 'is-row') : ''}>{String(choose(r, k))}</b>)}</div>
      ))}
    </div>
  );
}

const kit: KitDef = {
  modes: [
    { id: 'pick', label: 'Picking', title: 'Permutations and combinations', fields: [ORDER, AGAIN, { kind: 'num', key: 'n', label: 'How many there are (n)', placeholder: '10' }, { kind: 'num', key: 'r', label: 'How many you pick (r)', placeholder: '3' }], solve: perm, examples: [{ c_order: 'yes', c_again: 'no', n: '10', r: '3' }, { c_order: 'no', c_again: 'no', n: '52', r: '5' }, { c_order: 'yes', c_again: 'yes', n: '10', r: '4' }, { c_order: 'no', c_again: 'yes', n: '5', r: '3' }], make: (r, cur): Inputs => { const N = int(r, 5, 14); return { c_order: cur.c_order || 'yes', c_again: cur.c_again || 'no', n: String(N), r: String(int(r, 2, 4)) }; } },
    { id: 'choices', label: 'Choices', title: 'The counting principle', fields: [{ kind: 'expr', key: 'list', label: 'How many choices each time', placeholder: '3, 4, 2', hint: '3 shirts, 4 trousers, 2 hats: 3, 4, 2' }], solve: choices, examples: [{ list: '3, 4, 2' }, { list: '26, 26, 10, 10, 10' }], make: (r) => ({ list: Array.from({ length: int(r, 2, 4) }, () => int(r, 2, 9)).join(', ') }) },
    { id: 'word', label: 'Letters', title: 'Arranging the letters of a word', fields: [{ kind: 'expr', key: 'word', label: 'Word', placeholder: 'BANANA' }], solve: word, examples: [{ word: 'BANANA' }, { word: 'MISSISSIPPI' }, { word: 'MATH' }], make: (r) => ({ word: pick(r, ['LEVEL', 'COFFEE', 'TENNESSEE', 'PEPPER', 'BALLOON', 'STATISTICS', 'KAYAK', 'TOMATO', 'GEOMETRY', 'SUCCESS', 'ALGEBRA', 'NUMBER', 'COOKIE', 'SCHOOL', 'PARABOLA']) }) },
    { id: 'binom', label: '(a + b)ⁿ', title: 'The binomial theorem', fields: [{ kind: 'expr', key: 'base', label: 'Inside the brackets', placeholder: '2x − 3' }, { kind: 'num', key: 'pow', label: 'Power', placeholder: '4' }, { kind: 'num', key: 'k', label: 'Just one term', placeholder: '3rd: 3', optional: true }], solve: binomial, examples: [{ base: '2x − 3', pow: '4' }, { base: 'a + b', pow: '5' }, { base: 'x + 2', pow: '10', k: '4' }], make: (r) => ({ base: `${pick(r, ['', '2', '3'])}x ${pick(r, ['+', '−'])} ${int(r, 1, 5)}`, pow: String(int(r, 3, 6)) }) },
  ],
  khan: [khan('unit', 'Counting, permutations, and combinations', 'https://www.khanacademy.org/math/statistics-probability/counting-permutations-and-combinations')],
};
export default kit;
