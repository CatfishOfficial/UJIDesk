import { rightTriangle } from '../../links/sets';
import type { Markup } from '../../math/markup';
import type { Surd } from '../../math/surd';
import { askNum, askPick, choiceOf, fail, int, khan, n, np, pick, stepList, text, type Inputs, type KitDef, type KitField, type KitOk, type Picture } from '../kit';
import { RightTriangle, type Label } from '../../components/tools/figures';
import { Typed } from '../triPicture';
import { divSurd, fmtSurd, mulSurd, plain, readSurd, surd, surdValue } from './geo';

/** 45-45-90 and 30-60-90 triangles, with exact answers. */

type Field = Extract<KitField, { kind: 'choice' }>;
const K45: Field = { kind: 'choice', key: 'c_45', label: 'You know', inPicture: true, options: [{ id: 'leg', label: 'A leg' }, { id: 'hyp', label: 'The hypotenuse' }] };
const K30: Field = { kind: 'choice', key: 'c_30', label: 'You know', inPicture: true, options: [{ id: 'short', label: 'Short leg', title: 'Across from 30°' }, { id: 'long', label: 'Long leg', title: 'Across from 60°' }, { id: 'hyp', label: 'Hypotenuse' }] };
const V: KitField = { kind: 'num', key: 'v', label: 'Its length', inPicture: true };
const known = (i: Inputs) => {
  const v = readSurd(text(i, 'v', 'Type the length you know.'), 'v', 'The length');
  if (surdValue(v) <= 0) fail('A length has to be more than 0.', 'v');
  return v;
};
const approx = (s: Surd): Markup => (s.r === 1n ? '' : ` ≈ ${n(surdValue(s))}`);
const wide = (s: Surd) => plain(fmtSurd(s));

function s45(i: Inputs): KitOk {
  const v = known(i);
  const legGiven = choiceOf(K45, i) === 'leg';
  const root2 = surd(1, 2);
  const leg = legGiven ? v : divSurd(v, root2);
  const hyp = legGiven ? mulSurd(v, root2) : v;
  const { steps, add } = stepList();
  add('The pattern', '"leg" : "leg" : "hypotenuse" = 1 : 1 : √{2}', 'Half a square, cut corner to corner.', 'pat');
  if (legGiven) add('Hypotenuse: multiply the leg by √2', `${fmtSurd(v)} · √{2} = ${fmtSurd(hyp)}${approx(hyp)}`, undefined, 'out');
  else {
    add('Leg: divide the hypotenuse by √2', `{${plain(fmtSurd(v))}/√{2}}`, undefined, 'way');
    add('No roots on the bottom', `{${fmtSurd(v).replace(/^\{(.*)\/(.*)\}$/, '$1')} · √{2}/${v.c.d === 1n ? '' : `${v.c.d} · `}2} = ${fmtSurd(leg)}${approx(leg)}`, 'Multiply top and bottom by √2.', 'out');
  }
  const out = legGiven ? hyp : leg;
  const answer = legGiven ? `"hypotenuse" = ${fmtSurd(hyp)}` : `"each leg" = ${fmtSurd(leg)}`;
  return {
    ok: true, answer, answerPlain: `${legGiven ? 'hypotenuse' : 'each leg'} = ${wide(out)}`, steps, label: `45-45-90 with ${legGiven ? 'leg' : 'hypotenuse'} ${wide(v)}`,
    caption: out.r === 1n ? undefined : `About ${np(surdValue(out))}.`,
    figure: <Special kind="45" side={(k) => ({ text: wide(k === 'hyp' ? hyp : leg), unknown: (k === 'hyp') === legGiven })} />,
    details: [{ label: 'Legs', value: fmtSurd(leg) }, { label: 'Hypotenuse', value: fmtSurd(hyp) }],
    things: [rightTriangle(surdValue(leg), surdValue(leg))],
    quantities: [{ key: 'leg', label: 'Leg', symbol: 'a', value: surdValue(leg) }, { key: 'hyp', label: 'Hypotenuse', symbol: 'c', value: surdValue(hyp) }],
    asks: [
      askPick({ id: 'pat', teach: 'Cut a square corner to corner and you get this triangle. By Pythagoras, the diagonal is √(1² + 1²) = **√2** times the side.', prompt: `To get from the ${legGiven ? 'leg to the hypotenuse' : 'hypotenuse to a leg'}, you…`, options: legGiven ? ['multiply by √2', 'divide by √2', 'multiply by 2'] : ['divide by √2', 'multiply by √2', 'divide by 2'], why: `The hypotenuse is the longest, so going ${legGiven ? 'to it makes it bigger' : 'from it makes it smaller'}.`, after: 'x : x : x√{2}' }),
      askNum({ id: 'out', teach: legGiven ? 'Do it. Keep the √2 for an exact answer.' : 'Do it, then clear √2 off the bottom.', prompt: `What’s ${legGiven ? 'the hypotenuse' : 'each leg'}? (5√2 or a decimal is fine.)`, answer: surdValue(out), places: 1, why: `Exactly ${wide(out)}.`, after: answer }),
    ],
    guide: { goal: `Find the other sides of a 45-45-90 triangle.`, idea: 'Two equal angles mean two equal legs. The hypotenuse is always **√2** times a leg, so no trig is needed.', plan: ['Leg to hypotenuse: × √2.', 'Hypotenuse to leg: ÷ √2.'], watch: ['The two legs are the same length.'], check: 'leg² + leg² should be hypotenuse².' },
  };
}

function s30(i: Inputs): KitOk {
  const v = known(i);
  const which = choiceOf(K30, i) as 'short' | 'long' | 'hyp';
  const root3 = surd(1, 3);
  const short = which === 'short' ? v : which === 'long' ? divSurd(v, root3) : divSurd(v, surd(2));
  const long = which === 'long' ? v : mulSurd(short, root3);
  const hyp = which === 'hyp' ? v : mulSurd(short, surd(2));
  const { steps, add } = stepList();
  add('The pattern', '"short" : "long" : "hypotenuse" = 1 : √{3} : 2', 'Half of an equilateral triangle.', 'pat');
  if (which === 'long') add('Short leg first: divide the long leg by √3', `{${plain(fmtSurd(v))}/√{3}} = ${fmtSurd(short)}${approx(short)}`, 'Then multiply top and bottom by √3 to clear the root.', 'short');
  if (which === 'hyp') add('Short leg first: half the hypotenuse', `{${plain(fmtSurd(v))}/2} = ${fmtSurd(short)}${approx(short)}`, undefined, 'short');
  if (which !== 'long') add('Long leg: the short leg times √3', `${fmtSurd(short)} · √{3} = ${fmtSurd(long)}${approx(long)}`, undefined, 'long');
  if (which !== 'hyp') add('Hypotenuse: twice the short leg', `2 · ${fmtSurd(short)} = ${fmtSurd(hyp)}${approx(hyp)}`, undefined, 'hyp');
  const names = { short: 'short leg', long: 'long leg', hyp: 'hypotenuse' };
  const val = { short, long, hyp };
  const rest = (['short', 'long', 'hyp'] as const).filter((k) => k !== which);
  const answer = rest.map((k) => `"${names[k]}" = ${fmtSurd(val[k])}`).join(',  ');
  const teach = {
    short: which === 'hyp' ? 'Everything goes through the **short leg**. The hypotenuse is twice it.' : 'Everything goes through the **short leg**. The long leg is √3 times it, so divide.',
    long: 'The long leg, across from 60°, is **√3** times the short one.',
    hyp: 'The hypotenuse is **twice** the short leg.',
  };
  return {
    ok: true, answer, answerPlain: rest.map((k) => `${names[k]} = ${wide(val[k])}`).join(', '), answerSize: 'lg', steps, label: `30-60-90 with ${names[which]} ${wide(v)}`,
    caption: rest.some((k) => val[k].r !== 1n) ? `About ${rest.filter((k) => val[k].r !== 1n).map((k) => np(surdValue(val[k]))).join(' and ')}.` : undefined,
    figure: <Special kind="30" side={(k) => ({ text: wide(val[k as keyof typeof val]), unknown: k !== which })} />,
    things: [rightTriangle(surdValue(short), surdValue(long))],
    quantities: [{ key: 'short', label: 'Short leg', symbol: 'a', value: surdValue(short) }, { key: 'long', label: 'Long leg', symbol: 'b', value: surdValue(long) }, { key: 'hyp', label: 'Hypotenuse', symbol: 'c', value: surdValue(hyp) }],
    asks: [
      askPick({ id: 'pat', teach: 'Cut an equilateral triangle down the middle: the bottom splits in half. So the short leg is **half** the hypotenuse, and Pythagoras gives the other: √3 of them.', prompt: 'Which side is across from the 30° angle?', options: ['The short leg', 'The long leg', 'The hypotenuse'], why: 'The smallest angle faces the shortest side.', after: '1 : √{3} : 2' }),
      ...rest.map((k) => askNum({ id: k, teach: teach[k], prompt: `What’s the ${names[k]}? (5√3 or a decimal is fine.)`, answer: surdValue(val[k]), places: 1, why: `Exactly ${wide(val[k])}.`, after: `"${names[k]}" = ${fmtSurd(val[k])}` })),
    ],
    guide: { goal: 'Find the other sides of a 30-60-90 triangle.', idea: 'The sides always go **1 : √3 : 2**: short leg, long leg, hypotenuse. Get the short leg first and the rest are one step away.', plan: ['Find the short leg (across from 30°).', 'Long leg: × √3.', 'Hypotenuse: × 2.'], watch: ['The hypotenuse is twice the short leg, not twice the long one.'], check: 'short² + long² should be hypotenuse².' },
  };
}

type Which = 'leg' | 'short' | 'long' | 'hyp';
/** The triangle with its angles, and whatever goes on each side. */
function Special({ kind, side }: { kind: '45' | '30'; side: (k: Which) => Label }) {
  return kind === '45' ? (
    <RightTriangle base={1} height={1} angleLabel={{ text: '45°' }} topLabel={{ text: '45°' }} baseLabel={side('leg')} heightLabel={side('leg')} hypLabel={side('hyp')} />
  ) : (
    <RightTriangle base={Math.sqrt(3)} height={1} angleLabel={{ text: '30°' }} topLabel={{ text: '60°' }} baseLabel={side('long')} heightLabel={side('short')} hypLabel={side('hyp')} />
  );
}
const SAYS: Record<Which, string> = { leg: 'leg', short: 'short leg', long: 'long leg', hyp: 'hypotenuse' };
/** One length to type, on whichever side it belongs to. Typing on another side moves it there. */
function SpecialPicture({ p, kind }: { p: Picture; kind: '45' | '30' }) {
  const field = kind === '45' ? K45 : K30;
  const known = choiceOf(field, p.inputs);
  const v = p.inputs.v ?? '';
  let first = true;
  const side = (k: Which): Label => {
    const mine = k === known && !!v.trim();
    const ref = first ? p.firstRef : undefined;
    first = false;
    return { text: SAYS[k], unknown: !mine, edit: { value: mine ? v : '', onChange: (t) => p.set({ [field.key]: k, v: t }), ariaLabel: SAYS[k], prefix: k === 'leg' ? undefined : k, invalid: p.invalidField === 'v' && k === known, inputRef: ref } };
  };
  return (
    <Typed hint={kind === '45' ? 'Click a side to type its length, like 6 or 5√2. The two legs always match.' : 'Click any side to type its length, like 6 or 5√3. One is enough.'}>
      <Special kind={kind} side={side} />
    </Typed>
  );
}

const kit: KitDef = {
  modes: [
    { id: '45', label: '45-45-90', title: 'Half a square', fields: [K45, V], picture: (p) => <SpecialPicture p={p} kind="45" />, solve: s45, examples: [{ c_45: 'leg', v: '7' }, { c_45: 'hyp', v: '10' }, { c_45: 'leg', v: '3√2' }], make: (r, cur) => ({ c_45: cur.c_45 || 'leg', v: `${int(r, 2, 16)}${pick(r, ['', '', '√2'])}` }) },
    { id: '30', label: '30-60-90', title: 'Half an equilateral triangle', fields: [K30, V], picture: (p) => <SpecialPicture p={p} kind="30" />, solve: s30, examples: [{ c_30: 'short', v: '5' }, { c_30: 'hyp', v: '14' }, { c_30: 'long', v: '9' }, { c_30: 'long', v: '4√3' }], make: (r, cur) => ({ c_30: cur.c_30 || 'short', v: `${int(r, 2, 16)}${pick(r, ['', '', '√3'])}` }) },
  ],
  khan: [khan('unit', 'Right triangles & trigonometry', 'https://www.khanacademy.org/math/geometry/hs-geo-trig')],
};
export default kit;
