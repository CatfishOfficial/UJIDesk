import type { Markup } from '../../math/markup';
import { askNum, askPick, choiceOf, fail, has, int, n, np, num, pick, stepList, type Inputs, type KitField, type KitMode, type KitOk } from '../kit';
import { Bars } from '../figures';
import { eqx, num1 } from '../calculus/calc';
import { plain } from './geo';

/** Two mystery numbers: a total, and how one compares with the other. A rectangle with a perimeter is the same problem. */

type Choice = Extract<KitField, { kind: 'choice' }>;
const m1 = (v: number) => num1(v).m;
const KNOW: Choice = {
  kind: 'choice', key: 'c_two', label: 'You know',
  options: [{ id: 'sum', label: 'they add to' }, { id: 'diff', label: 'they’re this far apart' }, { id: 'prod', label: 'they multiply to' }, { id: 'both', label: 'their sum and product' }, { id: 'per', label: 'a rectangle’s perimeter' }, { id: 'area', label: 'a rectangle’s area' }],
};
const TOTAL: Record<string, string> = { sum: 'They add to', diff: 'How far apart', prod: 'They multiply to', both: 'They add to', per: 'Perimeter', area: 'Area' };
const box = (key: string, label: string, optional = false, placeholder?: string): KitField => ({ kind: 'num', key, label, optional, placeholder });

function Rect({ w, l }: { w: number; l: number }) {
  const s = Math.min(200 / l, 110 / w, 200 / w);
  const [W, H] = [Math.max(14, l * s), Math.max(14, w * s)];
  const [x, y] = [150 - W / 2, 74 - H / 2];
  return (
    <svg className="fig kit-tri" viewBox="0 0 300 156" role="img" aria-label={`A rectangle ${np(l)} long and ${np(w)} wide`}>
      <rect x={x} y={y} width={W} height={H} rx={2} className="kit-bar" data-tone="accent" opacity={0.28} />
      <text x={150} y={y + H + 17} textAnchor="middle" className="fig-label kit-point-label">{np(Number(l.toPrecision(5)))}</text>
      <text x={x - 8} y={78} textAnchor="end" className="fig-label kit-point-label">{np(Number(w.toPrecision(5)))}</text>
    </svg>
  );
}

function twoNumbers(i: Inputs): KitOk {
  const c = choiceOf(KNOW, i);
  const rect = c === 'per' || c === 'area';
  const above = rect || c === 'diff' ? { above: 0 } : {};
  const S = num(i, 'S', TOTAL[c].toLowerCase(), above);
  const { steps, add } = stepList();
  const [one, two] = rect ? ['width', 'length'] : ['one number', 'the other'];

  // The other number, written from x.
  const k = c === 'both' ? -1 : has(i, 'k') ? num(i, 'k', 'how many times', { above: 0 }) : 1;
  const d = c === 'both' ? S : has(i, 'd') ? num(i, 'd', 'how much more') : 0;
  const P = c === 'both' ? num(i, 'P', 'what they multiply to') : 0;
  if (c !== 'both' && k === 1 && d === 0) fail(rect ? 'Say how the length compares with the width: how many times it is, how much more, or both.' : 'Say how they compare: how many times the other it is, how much more, or both.', 'k');
  if (c === 'diff' && k === 1) fail('“More than” is already how far apart they are. Say how many times the other it is too.', 'k');
  const kx: Markup = k === 1 ? 'x' : `${n(k)}x`;
  const other: Markup = c === 'both' ? `${n(S)} - x` : `${kx}${d ? ` ${d < 0 ? '-' : '+'} ${n(Math.abs(d))}` : ''}`;
  const wrapped = c === 'both' || d ? `(${other})` : other;
  const say = `${k !== 1 ? `${np(k)} times` : ''}${k !== 1 && d ? ', then ' : ''}${d ? `${np(Math.abs(d))} ${d < 0 ? 'less' : 'more'}` : ''}`;
  add('Name them with one letter', `"${one}" x,  "${two}" ${other}`, c === 'both' ? 'Whatever the first one takes from the total, the other is what’s left.' : `The ${rect ? 'length' : 'other one'} is ${say}.`, 'name');

  const square = c === 'prod' || c === 'area' || c === 'both';
  let xs: number[];
  let eq: Markup;
  let gathered = '';
  if (!square) {
    eq = c === 'sum' ? `x + ${wrapped} = ${n(S)}` : c === 'diff' ? (k > 1 ? `${wrapped} - x = ${n(S)}` : `x - ${wrapped} = ${n(S)}`) : `2x + 2${d ? wrapped : `(${other})`} = ${n(S)}`;
    add(c === 'per' ? 'Go all the way around' : 'Write the other fact', eq, c === 'per' ? 'Two widths and two lengths.' : undefined, 'eq');
    const sign = c === 'diff' && k < 1 ? -1 : 1;
    const [a, b] = c === 'sum' ? [1 + k, d] : c === 'diff' ? [sign * (k - 1), sign * d] : [2 + 2 * k, 2 * d];
    const A = Number(a.toPrecision(12));
    gathered = `${A === 1 ? '' : n(A)}x${b ? ` ${b < 0 ? '-' : '+'} ${n(Math.abs(b))}` : ''}`;
    if (gathered !== plain(eq).split(' =')[0]) add('Collect the x’s', `${gathered} = ${n(S)}`, undefined, 'collect');
    xs = [(S - b) / a];
    add('Solve for x', b ? `x = {${n(S)} ${b < 0 ? '+' : '-'} ${n(Math.abs(b))}/${n(A)}} ${eqx(xs[0])}` : `x = {${n(S)}/${n(A)}} ${eqx(xs[0])}`, undefined, 'x');
  } else {
    const M = c === 'both' ? P : S;
    eq = `x${c === 'both' || d ? wrapped : `(${other})`} = ${n(M)}`;
    add(c === 'area' ? 'Area is width times length' : 'Multiply them', eq, undefined, 'eq');
    // k x² + d x − M = 0, and for a sum and a product x² − S x + P = 0.
    const [a, b, e] = c === 'both' ? [1, -S, P] : [k, d, -M];
    gathered = `${a === 1 ? '' : n(a)}x^2${b ? ` ${b < 0 ? '-' : '+'} ${Math.abs(b) === 1 ? '' : n(Math.abs(b))}x` : ''}${e ? ` ${e < 0 ? '-' : '+'} ${n(Math.abs(e))}` : ''}`;
    add('Everything on one side', `${gathered} = 0`, 'x times x is x², so it’s a quadratic.', 'collect');
    const disc = b * b - 4 * a * e;
    if (disc < -1e-9 * Math.max(1, b * b)) fail(c === 'both' ? `Two numbers that add to ${np(S)} can multiply to ${np((S * S) / 4)} at most, so nothing fits.` : 'No real numbers fit that. Check the numbers.', c === 'both' ? 'P' : 'S');
    const r = Math.sqrt(Math.max(0, disc));
    // Multiplied through by the other root, so a tiny one isn't lost to rounding.
    const q = -(b + (b < 0 ? -r : r)) / 2;
    xs = q === 0 ? [0] : [q / a, e / q];
    xs = [...new Set(xs.map((v) => Number(v.toPrecision(12))))].sort((p, z) => z - p);
    if (c === 'both') xs = xs.slice(-1);
    if (rect) xs = xs.filter((v) => v > 0);
    add('Factor it, or use the quadratic formula', `x = ${[...xs].map((v) => m1(v)).join('  "or"  ')}`, rect ? 'The other answer is negative, and a side can’t be.' : c === 'both' ? 'The other answer is the other number.' : undefined, 'x');
  }
  const x = xs[0];
  const y = k * x + d;
  if (!Number.isFinite(x) || !Number.isFinite(y)) fail('Those numbers are too big for UJI to work with.', 'S');
  if (rect && (x <= 0 || y <= 0)) fail('That makes a side zero or less. Check the numbers.', d ? 'd' : 'S');
  add(`Then the ${rect ? 'length' : 'other one'}`, `${c === 'both' ? `${n(S)} - ${x < 0 ? `(${m1(x)})` : m1(x)}` : `${k === 1 ? m1(x) : `${n(k)}(${m1(x)})`}${d ? ` ${d < 0 ? '-' : '+'} ${n(Math.abs(d))}` : ''}`} ${eqx(y)}`);
  const pair = (v: number) => (rect ? `"width" ${m1(v)},  "length" ${m1(k * v + d)}` : `${m1(v)} "and" ${m1(k * v + d)}`);
  const answer = xs.map(pair).join(',  "or"  ');
  const total = c === 'sum' || c === 'both' ? `${np(x)} + ${y < 0 ? `(${np(y)})` : np(y)} = ${np(Number((x + y).toPrecision(10)))}` : c === 'diff' ? `They’re ${np(Number(Math.abs(y - x).toPrecision(10)))} apart` : c === 'per' ? `2 × ${np(x)} + 2 × ${np(y)} = ${np(Number((2 * x + 2 * y).toPrecision(10)))}` : `${np(x)} × ${np(y)} = ${np(Number((x * y).toPrecision(10)))}`;
  const wrong = c === 'both' ? `x + ${np(S)}` : d ? plain(`${kx} ${d < 0 ? '+' : '-'} ${n(Math.abs(d))}`) : `x + ${np(k)}`;
  const wrong2 = c === 'both' ? `${np(S)}x` : d ? plain(`${n(Math.abs(d))}x${k !== 1 ? ` + ${n(k)}` : ''}`) : `x − ${np(k)}`;
  return {
    ok: true, answer, answerPlain: plain(answer), answerSize: xs.length > 1 ? 'lg' : 'xl', steps,
    label: rect ? `A rectangle with ${c === 'per' ? 'perimeter' : 'area'} ${np(S)}` : `Two numbers that ${c === 'sum' || c === 'both' ? 'add' : c === 'diff' ? 'differ by' : 'multiply'} ${c === 'diff' ? '' : 'to '}${np(S)}`,
    caption: `${total}.`,
    ...(rect ? { figure: <Rect w={x} l={y} />, details: [c === 'per' ? { label: 'Area', value: m1(x * y) } : { label: 'Perimeter', value: m1(2 * x + 2 * y) }] } : x >= 0 && y >= 0 ? { figure: <Bars label="The two numbers side by side" items={[{ label: 'x', value: x }, { label: 'the other', value: y, tone: 'coral' }]} /> } : {}),
    quantities: [{ key: 'x', label: rect ? 'Width' : 'One number', symbol: rect ? 'W' : 'x', value: x }, { key: 'y', label: rect ? 'Length' : 'The other', symbol: rect ? 'L' : 'y', value: y }],
    asks: [
      askPick({ id: 'name', teach: 'They’re tied together, so **one letter** is enough. Call one of them x and write the other from it.', prompt: c === 'both' ? `If one is x and they add to ${np(S)}, what’s the other?` : `The ${rect ? 'width' : 'first'} is x. The ${rect ? 'length' : 'other'} is ${say}. How do you write that?`, options: [plain(other), wrong, wrong2], why: c === 'both' ? 'What’s left of the total.' : k !== 1 && d ? 'Multiply first, then add or take away.' : k !== 1 ? '“Times” means multiply.' : '“More than” adds, “less than” takes away.', after: `x,  ${other}` }),
      askNum({ id: 'x', teach: square ? 'Multiply out, move everything to one side, and solve the quadratic.' : 'Collect the x’s, then undo what’s left one step at a time.', prompt: rect ? 'What’s the width?' : square ? 'What’s x? (Any one that works.)' : 'What’s x?', context: `${gathered} = ${square ? 0 : n(S)}`, answer: x, slip: Math.abs(y - x) > 1e-9 && c !== 'both' ? [[y, 'That’s the other one.']] : [], why: `${total}.`, after: pair(x) }),
    ],
    guide: { goal: rect ? 'Find the width and the length.' : 'Find both numbers.', idea: 'Two unknowns, but one is written from the other. So **one letter** does it all.', plan: ['Call one of them x.', 'Write the other from x.', rect && c === 'per' ? 'Add up all four sides.' : 'Put both into the other fact.', 'Solve, then find the second one.'], watch: ['“5 less than twice x” is 2x − 5, not 5 − 2x.', ...(c === 'per' ? ['A perimeter has **two** of each side.'] : []), 'The question might want the second number, not x.'], check: 'Put both back into the story.' },
  };
}

const S = String;
export const TWO: KitMode = {
  id: 'two', label: 'Two numbers', title: 'A total and a comparison, or a rectangle', solve: twoNumbers,
  fields: (i) => {
    const c = choiceOf(KNOW, i);
    const rect = c === 'per' || c === 'area';
    return [KNOW, box('S', TOTAL[c]), ...(c === 'both' ? [box('P', 'They multiply to')] : [box('k', rect ? 'Length is this many widths' : 'One is this many times the other', true, '1'), box('d', 'Plus this much', true, '3, or −3 for less')])];
  },
  examples: [{ c_two: 'sum', S: '45', k: '2' }, { c_two: 'per', S: '36', k: '2', d: '3' }, { c_two: 'sum', S: '31', k: '3', d: '−5' }, { c_two: 'both', S: '20', P: '96' }, { c_two: 'area', S: '45', d: '4' }],
  make: (r, cur): Inputs => {
    const c = choiceOf(KNOW, cur);
    const [x, k] = [int(r, 3, 14), pick(r, [1, 2, 3, 4])];
    if (c === 'both') { const y = int(r, 2, 15); return { S: S(x + y), P: S(x * y) }; }
    if (c === 'diff') { const q = pick(r, [2, 3, 4, 5]); return { S: S((q - 1) * x), k: S(q), d: '' }; }
    const d = k === 1 ? int(r, 1, 9) : pick(r, [0, 0, int(r, 1, 6), -int(r, 1, 2)]);
    const y = k * x + d;
    return { S: S(c === 'sum' ? x + y : c === 'per' ? 2 * (x + y) : x * y), k: k === 1 ? '' : S(k), d: d ? S(d).replace('-', '−') : '' };
  },
};
