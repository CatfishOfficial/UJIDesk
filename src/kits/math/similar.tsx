import { fmtR } from '../../math/markup';
import type { Rational } from '../../math/rational';
import { askNum, choiceOf, fail, has, int, khan, n, np, pick, rat, stepList, type Inputs, type KitDef, type KitField, type KitOk } from '../kit';
import { Row } from '../figures';
import { R, TriFig, neatR, plain } from './geo';

/** Similar triangles: the scale factor, the missing sides, and what happens to area and volume. */

type K = 'a' | 'b' | 'c';
const KS: K[] = ['a', 'b', 'c'];

function sides(i: Inputs): KitOk {
  const one: Partial<Record<K, Rational>> = {};
  const two: Partial<Record<K, Rational>> = {};
  for (const k of KS) {
    if (has(i, k)) one[k] = rat(i, k, `side ${k}`);
    if (has(i, `${k}2`)) two[k] = rat(i, `${k}2`, `side ${k}′`);
    for (const [v, f] of [[one[k], k], [two[k], `${k}2`]] as const) if (v && (v.isNegative() || v.isZero())) fail('A length has to be more than 0.', f);
  }
  const pair = KS.find((k) => one[k] && two[k]);
  if (!pair) return fail('UJI needs one matching pair: the same side in both triangles, like a and a′.', has(i, 'a') ? 'a2' : 'a');
  const k = two[pair]!.div(one[pair]!);
  for (const s of KS) if (s !== pair && one[s] && two[s] && !two[s]!.div(one[s]!).equals(k)) fail(`These aren’t similar: ${pair}′ ÷ ${pair} is ${np(k.toNumber())}, but ${s}′ ÷ ${s} is ${np(two[s]!.div(one[s]!).toNumber())}.`, `${s}2`);
  const find = KS.filter((s) => !!one[s] !== !!two[s]);
  const { steps, add } = stepList();
  const asks: KitOk['asks'] = [];
  add('Scale factor: a matching pair of sides', `k = {${fmtR(two[pair]!)}/${fmtR(one[pair]!)}} ${k.d > 1000n || k.isInteger() || k.d !== one[pair]!.d ? `= ${neatR(k)}` : ''}`.trim(), `Side ${pair}′ over side ${pair}: how many times bigger the second triangle is.`, 'k');
  asks.push(askNum({ id: 'k', teach: 'Similar shapes are copies at a different size: same angles, and every side multiplied by the same **scale factor**. Find it from a pair you know in both.', prompt: `What’s ${pair}′ ÷ ${pair}? (A fraction is fine.)`, answer: k.toNumber(), why: `${np(two[pair]!.toNumber())} ÷ ${np(one[pair]!.toNumber())}.`, slip: [[1 / k.toNumber(), 'That’s the other way around: put the second triangle’s side on top.']], after: `k = ${neatR(k)}` }));
  const found = new Set<string>();
  for (const s of find) {
    const second = !two[s];
    const v = second ? one[s]!.mul(k) : two[s]!.div(k);
    if (second) two[s] = v;
    else one[s] = v;
    const name = second ? `${s}′` : s;
    found.add(second ? `${s}2` : s);
    const eq = second ? `${name} = ${fmtR(one[s]!)} · ${neatR(k)} = ${neatR(v)}` : `${name} = ${fmtR(two[s]!)} ÷ ${neatR(k)} = ${neatR(v)}`;
    add(`Side ${name}`, eq, second ? 'Going to the second triangle: multiply by k.' : 'Going back to the first: divide by k.', `f${s}`);
    asks.push(askNum({ id: `f${s}`, teach: second ? 'To get to the second triangle, **multiply** by the scale factor.' : 'To get back to the first triangle, **divide** by the scale factor.', prompt: `What’s side ${name}?`, answer: v.toNumber(), why: `${plain(eq)}.`, after: `${name} = ${neatR(v)}` }));
  }
  const names = find.map((s) => (found.has(`${s}2`) ? `${s}′` : s));
  const val = (s: K) => (found.has(`${s}2`) ? two[s]! : one[s]!);
  const answer = find.length ? find.map((s, j) => `${names[j]} = ${neatR(val(s))}`).join(',  ') : `k = ${neatR(k)}`;
  const d = (s: K, set: typeof one) => set[s]?.toNumber();
  const full = (set: typeof one) => {
    const [a, b, c] = KS.map((s) => d(s, set));
    return a && b && c && a < b + c && b < a + c && c < a + b ? { a, b, c } : null;
  };
  const t1 = full(one);
  const kk = k.toNumber();
  // With a side still unknown, the shape is only a sketch.
  const base = t1 ?? { a: 0.8, b: 0.95, c: 1.1 };
  const t2 = { a: base.a * kk, b: base.b * kk, c: base.c * kk };
  const text = (set: typeof one, two2: boolean) => Object.fromEntries(KS.map((s) => [s, { text: set[s] ? np(set[s]!.toNumber()) : `${s}${two2 ? '′' : ''}`, found: found.has(two2 ? `${s}2` : s) }]));
  const big = Math.max(base.a, base.b, base.c, t2.a, t2.b, t2.c);
  // One tiny triangle next to a huge one can't be read, so the scale stops at 1 : 2.5.
  const cap = (m: number) => Math.min(big, m * 2.5);
  return {
    ok: true, answer, answerPlain: plain(answer).replace(/\s+/g, ' '), answerSize: 'lg', steps, label: `Similar triangles, ${pair} = ${np(one[pair]!.toNumber())} and ${pair}′ = ${np(two[pair]!.toNumber())}`,
    caption: `The second is ${np(kk)} times ${kk >= 1 ? 'as big' : 'the size'}${t1 ? '' : ' (just a sketch: not all sides are known)'}.`,
    details: [{ label: 'Scale factor', value: `k = ${neatR(k)}` }, { label: 'Areas', value: `k^2 = ${neatR(k.mul(k))} "times as big"` }],
    figure: <Row><TriFig {...base} marks={text(one, false)} names={['', '', '']} span={cap(Math.max(base.a, base.b, base.c))} label="The first triangle" w={210} h={150} /><TriFig {...t2} marks={text(two, true)} names={['', '', '']} span={cap(Math.max(t2.a, t2.b, t2.c))} label="The second triangle" w={210} h={150} /></Row>,
    quantities: [{ key: 'k', label: 'Scale factor', symbol: 'k', value: kk }, ...find.map((s) => ({ key: found.has(`${s}2`) ? `${s}2` : s, label: `Side ${found.has(`${s}2`) ? `${s}′` : s}`, symbol: s, value: val(s).toNumber() }))],
    asks,
    guide: { goal: find.length ? `Find ${names.join(' and ')}.` : 'Find the scale factor.', idea: '**Similar** triangles have the same angles, so one is a scaled copy of the other. Every side is multiplied by the same number.', plan: ['Find a pair of matching sides you know in both.', 'Divide to get the scale factor.', 'Multiply or divide to get the rest.'], watch: ['Match sides that are across from the same angle.', 'Similar isn’t the same as congruent: congruent means k = 1.'], check: 'Divide each pair of matching sides: every answer should be the same.' },
  };
}

const WHAT: Extract<KitField, { kind: 'choice' }> = { kind: 'choice', key: 'c_what', label: 'You know', options: [{ id: 'len', label: 'Lengths' }, { id: 'area', label: 'Areas' }, { id: 'vol', label: 'Volumes' }] };
const POWER = { len: 1, area: 2, vol: 3 } as const;
const WORD = { len: 'length', area: 'area', vol: 'volume' } as const;

function scaling(i: Inputs): KitOk {
  const what = choiceOf(WHAT, i) as keyof typeof POWER;
  const [p, q] = [rat(i, 'p', `the first ${WORD[what]}`), rat(i, 'q', `the second ${WORD[what]}`)];
  if (p.toNumber() <= 0) fail(`The first ${WORD[what]} has to be more than 0.`, 'p');
  if (q.toNumber() <= 0) fail(`The second ${WORD[what]} has to be more than 0.`, 'q');
  const ratio = q.div(p);
  const kn = ratio.toNumber() ** (1 / POWER[what]);
  const near = (v: number) => { const r = R(Math.round(v * 5040), 5040); return Math.abs(r.toNumber() - v) < 1e-10 ? r : null; };
  const k = what === 'len' ? ratio : (() => { const c = near(kn); return c && [...Array(POWER[what] - 1)].reduce((m: Rational) => m.mul(c), c).equals(ratio) ? c : null; })();
  const pow = (e: number) => (k ? neatR([...Array(e - 1)].reduce((m: Rational) => m.mul(k), k)) : n(kn ** e));
  const kM = k ? neatR(k) : n(kn);
  const is = k ? '=' : '≈';
  const { steps, add } = stepList();
  const asks: KitOk['asks'] = [];
  if (what === 'len') {
    add('Scale factor: second over first', `k = {${fmtR(q)}/${fmtR(p)}} = ${kM}`, undefined, 'k');
    asks.push(askNum({ id: 'k', teach: 'The scale factor compares two matching lengths.', prompt: 'What’s the scale factor?', answer: kn, why: `${np(q.toNumber())} ÷ ${np(p.toNumber())}.`, after: `k = ${kM}` }));
  } else {
    const root = what === 'area' ? 'square' : 'cube';
    add(`Compare the ${what === 'area' ? 'areas' : 'volumes'}`, `{${fmtR(q)}/${fmtR(p)}} = ${neatR(ratio)}`, `That’s k${what === 'area' ? '²' : '³'}, not k.`, 'ratio');
    add(`Take the ${root} root for the scale factor`, what === 'area' ? `k = √{${fmtR(ratio)}} ${is} ${kM}` : `k = ""^3√{${fmtR(ratio)}} ${is} ${kM}`, undefined, 'k');
    asks.push(askNum({ id: 'ratio', teach: `Divide to compare them. ${what === 'area' ? 'Area has two directions' : 'Volume has three directions'}, so this is the scale factor **${what === 'area' ? 'squared' : 'cubed'}**.`, prompt: `How many times the ${WORD[what]}?`, answer: ratio.toNumber(), why: `${np(q.toNumber())} ÷ ${np(p.toNumber())}.`, after: `${what === 'area' ? 'k^2' : 'k^3'} = ${neatR(ratio)}` }));
    asks.push(askNum({ id: 'k', teach: `Undo the ${what === 'area' ? 'square' : 'cube'}.`, prompt: 'So what’s the scale factor for lengths?', answer: kn, why: `The ${root} root of ${np(ratio.toNumber())}.`, slip: [[ratio.toNumber(), `That’s the ratio of ${WORD[what]}s. Take the ${root} root.`]], after: `k ${is} ${kM}` }));
  }
  if (what !== 'area') {
    add('Areas grow by k²', `k^2 = ${kM.startsWith('{') ? `(${kM})` : kM}^2 ${is} ${pow(2)}`, 'Twice as wide and twice as tall is 4 times the area.', 'sq');
    asks.push(askNum({ id: 'sq', teach: 'An area stretches in **two** directions, so it’s multiplied by k twice.', prompt: 'How many times bigger are areas?', answer: kn ** 2, why: `${plain(kM)} squared.`, slip: [[kn, 'That’s for lengths. Areas use k².']], after: `k^2 ${is} ${pow(2)}` }));
  }
  if (what !== 'vol') {
    add('Volumes grow by k³', `k^3 = ${kM.startsWith('{') ? `(${kM})` : kM}^3 ${is} ${pow(3)}`, 'Three directions, so k three times.', 'cu');
    asks.push(askNum({ id: 'cu', teach: 'A volume stretches in **three** directions.', prompt: 'How many times bigger are volumes?', answer: kn ** 3, why: `${plain(kM)} cubed.`, after: `k^3 ${is} ${pow(3)}` }));
  }
  const answer = `k ${is} ${kM},  k^2 ${is} ${pow(2)},  k^3 ${is} ${pow(3)}`;
  return {
    ok: true, answer, answerPlain: plain(answer).replace(/\s+/g, ' '), answerSize: 'lg', steps, label: `Scaling: ${WORD[what]} ${np(p.toNumber())} to ${np(q.toNumber())}`,
    caption: `Lengths × ${plain(kM)}, areas × ${plain(pow(2))}, volumes × ${plain(pow(3))}.`,
    figure: <Squares k={Math.min(kn, 1 / kn)} grows={kn >= 1} />,
    quantities: [{ key: 'k', label: 'Scale factor', symbol: 'k', value: kn }, { key: 'k2', label: 'Area ratio', symbol: 'k²', value: kn ** 2 }, { key: 'k3', label: 'Volume ratio', symbol: 'k³', value: kn ** 3 }],
    asks,
    guide: { goal: 'See how lengths, areas and volumes scale.', idea: 'Make everything k times longer and areas grow by **k²**, volumes by **k³**. That’s why a pizza twice as wide feeds four times as many.', plan: ['Get k from lengths (or a root, from areas or volumes).', 'Square it for areas.', 'Cube it for volumes.'], watch: ['Double the length isn’t double the area.'], check: 'Draw a 1 × 1 square and a k × k one, and count.' },
  };
}

/** The smaller square sitting in the corner of the bigger one. */
function Squares({ k, grows }: { k: number; grows: boolean }) {
  const S = 128;
  return (
    <svg className="fig kit-tri" viewBox="0 0 236 150" role="img" aria-label="The two sizes as squares, one on the other">
      <rect x={46} y={12} width={S} height={S} rx={3} className="fig-shape" />
      <rect x={46} y={12 + S * (1 - k)} width={S * k} height={S * k} rx={2} className="kit-bar" data-tone="coral" />
      <text x={46 + S + 8} y={26} className="fig-label">{grows ? 'second' : 'first'}</text>
      <text x={46 + S * k + 6} y={12 + S - 6} className="fig-label kit-point-label">{grows ? 'first' : 'second'}</text>
    </svg>
  );
}

const box = (key: string, label: string): KitField => ({ kind: 'num', key, label, placeholder: 'or empty' });
const kit: KitDef = {
  modes: [
    { id: 'sides', label: 'Missing sides', title: 'Two triangles with the same angles', fields: [box('a', 'Side a'), box('a2', 'Side a′'), box('b', 'Side b'), box('b2', 'Side b′'), box('c', 'Side c'), box('c2', 'Side c′')], solve: sides, examples: [{ a: '6', b: '8', c: '10', a2: '9' }, { a: '5', b: '7', a2: '12', c2: '15' }, { a: '4', c: '6', c2: '15' }], make: (r): Inputs => { const [a, b, c] = pick(r, [[3, 4, 5], [6, 7, 9], [4, 5, 7], [8, 10, 12], [5, 5, 6]]); const k = pick(r, [2, 3, 4, 5, 6, 7]); const m = pick(r, [1, 2]); return r() < 0.5 ? { a: String(a * m), b: String(b * m), c: String(c * m), a2: String((a * k) / 1) } : { a: String(a * 2), b: String(b * 2), a2: String(a * k), c2: String(c * k) }; } },
    { id: 'scale', label: 'Area & volume', title: 'k, k² and k³', fields: [WHAT, { kind: 'num', key: 'p', label: 'First', placeholder: '4' }, { kind: 'num', key: 'q', label: 'Second', placeholder: '10' }], solve: scaling, examples: [{ c_what: 'len', p: '4', q: '10' }, { c_what: 'area', p: '18', q: '50' }, { c_what: 'vol', p: '8', q: '125' }], make: (r, cur): Inputs => { const e = POWER[(cur.c_what as keyof typeof POWER) || 'len'] ?? 1; const [a, b] = [int(r, 1, 6), int(r, 1, 6)]; return a === b ? { c_what: cur.c_what || 'len', p: '1', q: String(2 ** e) } : { c_what: cur.c_what || 'len', p: String(a ** e), q: String(b ** e) }; } },
  ],
  khan: [khan('unit', 'Similarity', 'https://www.khanacademy.org/math/geometry/hs-geo-similarity')],
};
export default kit;
