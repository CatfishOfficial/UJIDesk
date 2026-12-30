import { Rational } from '../../math/rational';
import { fmtR, fmtTerms, type Markup } from '../../math/markup';
import { coef, degree, evalPoly, fmtPoly, parsePoly, subPoly, type Poly } from '../../math/poly';
import { fmtSurd, plainR, sqrtRational, surdValue } from '../../math/surd';
import { toPlain } from '../../math/markup';
import { askNum, askPick, fail, int, khan, nz, pick, stepList, text, type KitDef, type KitOk } from '../kit';
import { NumberLine, Plot, Stack } from '../figures';
import { ALL, NONE, asInequality, asIntervals, asNumberLine, both, contains, either, endR, flip, holds, ray, type End, type Op, type SolutionSet } from './intervals';

/** Linear and compound inequalities, and quadratic ones by a sign chart. */

const REL = /<=|>=|=<|=>|≤|≥|<|>/;
const opOf = (s: string): Op => (/=|≤|≥/.test(s) ? (/<|≤/.test(s) ? '≤' : '≥') : (s as Op));
const letterOf = (s: string) => /[a-z]/i.exec(s.replace(/\b(and|or)\b/gi, ''))?.[0].toLowerCase() ?? 'x';

function side(src: string, field: string): Poly {
  const p = parsePoly(src);
  if (!p.ok) return fail(p.error, field);
  return p.value.poly;
}
const lin = (p: Poly, v: string): Markup => fmtTerms([{ coef: coef(p, 1), v }, { coef: coef(p, 0) }]);
const typed = (t: string): Markup => t.replace(/[−–]/g, '-').replace(/\s+/g, ' ').replace(/\*/g, '·').trim();
const taking = (r: Rational, unit = '') => (r.isNegative() ? `Add ${plainR(r.abs())}${unit} to` : `Subtract ${plainR(r)}${unit} from`);

interface Linear {
  set: SolutionSet;
  op: Op;
  flipped: boolean;
  a: Rational;
  c: Rational;
  x: Rational | null;
}

/** One linear inequality, with its steps added to `add`. */
function solveLinear(l: Poly, op: Op, r: Poly, v: string, add: ReturnType<typeof stepList>['add'], tidyFirst: boolean): Linear {
  if (degree(l) > 1 || degree(r) > 1) fail(`That has ${v}² in it: pick the Quadratic kind above.`, 'ineq');
  if (tidyFirst) add('Tidy each side', `${lin(l, v)} ${op} ${lin(r, v)}`, 'Multiply out the brackets and combine like terms.');
  const ax = coef(l, 1).sub(coef(r, 1));
  const c = coef(r, 0).sub(coef(l, 0));
  if (!coef(r, 1).isZero()) {
    l = [coef(l, 0), ax];
    add(`${taking(coef(r, 1), v)} both sides`, `${lin(l, v)} ${op} ${fmtR(coef(r, 0))}`, `Now ${v} is only on the left.`, 'gather');
  }
  if (ax.isZero()) {
    const yes = holds(coef(l, 0).toNumber(), op, coef(r, 0).toNumber());
    add(yes ? 'True for every number' : 'Never true', `${fmtR(coef(l, 0))} ${op} ${fmtR(coef(r, 0))}`, yes ? `The ${v}’s cancel and what’s left is true, so every ${v} works.` : `The ${v}’s cancel and what’s left is false, so no ${v} works.`);
    return { set: yes ? ALL : NONE, op, flipped: false, a: ax, c, x: null };
  }
  if (!coef(l, 0).isZero()) add(`${taking(coef(l, 0))} both sides`, `${lin([Rational.ZERO, ax], v)} ${op} ${fmtR(c)}`, undefined, 'gather');
  const flipped = ax.isNegative();
  const op2 = flipped ? flip(op) : op;
  const x = c.div(ax);
  if (!ax.isOne()) add(`Divide both sides by ${plainR(ax)}`, `${v} ${op2} ${fmtR(x)}`, flipped ? 'Dividing by a negative turns the sign around.' : undefined, 'flip');
  return { set: ray(op2, endR(x)), op: op2, flipped, a: ax, c, x };
}

function result(set: SolutionSet, v: string, label: string, steps: KitOk['steps'], asks: KitOk['asks'], extra: Partial<KitOk>, guide: KitOk['guide']): KitOk {
  const answer = asInequality(set, v);
  return {
    ok: true,
    answer,
    answerPlain: toPlain(answer).replace(/-/g, '−').replace(/\s+/g, ' '),
    answerSize: set.length > 1 ? 'lg' : 'xl',
    details: [{ label: 'Interval notation', value: asIntervals(set) }],
    figure: <NumberLine {...asNumberLine(set)} label={`Number line: ${toPlain(answer)}`} />,
    steps,
    label,
    asks,
    guide,
    ...extra,
  };
}

const inOrOut = (set: SolutionSet) => {
  const e = set.flatMap((s) => [s.a, s.b]).find((x): x is End => !!x);
  if (!e) return null;
  return { e, open: !contains(set, e.v) };
};

function dotAsk(set: SolutionSet, v: string): KitOk['asks'] {
  const d = inOrOut(set);
  if (!d) return [];
  return [
    askPick({
      id: 'dot',
      teach: 'On a number line, an **open** dot means that number isn’t included (< or >), and a **filled** dot means it is (≤ or ≥).',
      prompt: `What kind of dot goes at $${d.e.m}$?`,
      options: d.open ? ['An open dot', 'A filled dot'] : ['A filled dot', 'An open dot'],
      why: d.open ? `${v} can get as close as it likes to that number but can’t equal it.` : `${v} is allowed to equal that number.`,
      after: asInequality(set, v),
    }),
  ];
}

const GUIDE = (label: string): KitOk['guide'] => ({
  goal: `Find every number that makes ${label} true.`,
  idea: 'An inequality is solved like an equation: do the same to both sides until the letter is alone. The one new rule: **multiplying or dividing by a negative number turns the sign around**. The answer isn’t one number but a whole stretch of the number line.',
  plan: ['Tidy each side.', 'Get the letter on one side and the numbers on the other.', 'Divide by the number in front, turning the sign around if it’s negative.', 'Draw it: open dot for < and >, filled for ≤ and ≥.'],
  vocab: [
    { term: 'compound inequality', meaning: 'two inequalities joined by “and” (both true) or “or” (either true)' },
    { term: 'interval notation', meaning: 'the stretch written with its ends: ( leaves the end out, [ keeps it in' },
  ],
  watch: ['Adding or subtracting never turns the sign around, even with negatives.', 'Infinity always gets a round bracket.'],
  check: 'Pick a number inside your answer and put it in: it should make the inequality true. Then try one outside: it should be false.',
});

function linear(src: string): KitOk {
  const v = letterOf(src);
  const { steps, add } = stepList();
  const word = /\s+\b(and|or)\b\s+/i.exec(src);
  const label = typed(src).replace(/<=|=</g, '≤').replace(/>=|=>/g, '≥').replace(/-/g, '−');
  const graphText = (l: Poly, r: Poly, op: Op) => ({ text: `y ${op} ${lin(subPoly(l, r), 'x').replace(/\{(\d+)\/(\d+)\}/g, '($1/$2)')}` });

  if (word) {
    const joiner = word[1].toLowerCase() as 'and' | 'or';
    const parts = src.split(/\s+\b(?:and|or)\b\s+/i);
    if (parts.length !== 2) fail('Use one “and” or “or” at a time.', 'ineq');
    const sets = parts.map((p, i) => {
      const bits = p.split(REL);
      const op = REL.exec(p)?.[0];
      if (bits.length !== 2 || !op) return fail('Each half needs one <, >, ≤ or ≥.', 'ineq');
      const l = side(bits[0], 'ineq');
      const r = side(bits[1], 'ineq');
      add(`${i ? 'Second' : 'First'} half`, `${typed(bits[0])} ${opOf(op)} ${typed(bits[1])}`);
      return solveLinear(l, opOf(op), r, v, add, /\(/.test(p));
    });
    const set = joiner === 'and' ? both(sets[0].set, sets[1].set) : either(sets[0].set, sets[1].set);
    add(joiner === 'and' ? 'Keep the numbers in both' : 'Keep the numbers in either', asInequality(set, v), joiner === 'and' ? '“And” means both have to be true at once: the overlap.' : '“Or” means either one is enough: put them together.', 'join');
    const asks = [
      ...sets.flatMap((s, i) => (s.x ? [askNum({ id: `half${i}`, teach: i ? 'Now the other half, the same way.' : 'A compound inequality is two inequalities. Solve each one on its own first.', prompt: `Solve $${typed(parts[i]).replace(REL, (m) => opOf(m))}$. What number does ${v} get compared with?`, answer: s.x.toNumber(), why: `It works out to ${v} ${s.op} ${plainR(s.x)}${s.flipped ? ', with the sign turned around because of the negative' : ''}.`, after: asInequality(s.set, v) })] : [])),
      askPick({ id: 'join', teach: '“And” keeps only the numbers that are in both. “Or” keeps the numbers that are in either.', prompt: `The word here is “${joiner}”. Which part of the number line is the answer?`, options: joiner === 'and' ? ['Where the two overlap', 'Everything in either one'] : ['Everything in either one', 'Where the two overlap'], why: joiner === 'and' ? 'Both halves have to be true.' : 'Just one half has to be true.', after: asInequality(set, v) }),
    ];
    return result(set, v, label, steps, asks, {}, GUIDE(label));
  }

  const rels = [...src.matchAll(new RegExp(REL, 'g'))].map((m) => opOf(m[0]));
  const bits = src.split(REL);
  if (!rels.length) fail(/=/.test(src) ? 'That’s an equation: the Solve for x tab does those. An inequality has <, >, ≤ or ≥.' : 'An inequality needs <, >, ≤ or ≥, like 3x − 5 < 10.', 'ineq');
  if (rels.length > 2) fail('That has too many signs. Use one, or two like −3 < x + 1 ≤ 7.', 'ineq');

  if (rels.length === 2) {
    const [l, m, r] = bits.map((b) => side(b, 'ineq'));
    const up = /[<≤]/.test(rels[0]);
    if (up !== /[<≤]/.test(rels[1])) fail('The two signs should point the same way, like −3 < x + 1 ≤ 7.', 'ineq');
    if (degree(l) > 0 || degree(r) > 0 || degree(m) !== 1) fail(`Put the ${v} in the middle and plain numbers on the ends, like −3 < 2x + 1 ≤ 7.`, 'ineq');
    const [a, b] = [coef(m, 1), coef(m, 0)];
    if (/\(/.test(bits[1])) add('Tidy the middle', `${fmtR(coef(l, 0))} ${rels[0]} ${lin(m, v)} ${rels[1]} ${fmtR(coef(r, 0))}`);
    const lo = coef(l, 0).sub(b);
    const hi = coef(r, 0).sub(b);
    if (!b.isZero()) add(`${taking(b)} all three parts`, `${fmtR(lo)} ${rels[0]} ${lin([Rational.ZERO, a], v)} ${rels[1]} ${fmtR(hi)}`, 'Whatever you do to the middle, do to both ends.', 'gather');
    let ops = rels;
    const [x1, x2] = [lo.div(a), hi.div(a)];
    if (a.isNegative()) ops = rels.map(flip);
    if (!a.isOne()) add(`Divide all three parts by ${plainR(a)}`, `${fmtR(x1)} ${ops[0]} ${v} ${ops[1]} ${fmtR(x2)}`, a.isNegative() ? 'Dividing by a negative turns both signs around.' : undefined, 'flip');
    const set = both(ray(flip(ops[0]), endR(x1)), ray(ops[1], endR(x2)));
    if (a.isNegative() || !up) add('Write it smallest first', asInequality(set, v));
    if (!set.length) add('Nothing fits', '"No solution"', 'No number is on the right side of both ends at once.');
    const asks = [
      ...(b.isZero() ? [] : [askNum({ id: 'gather', teach: 'With three parts, do the same thing to **all three**. Start by clearing the number next to the letter.', prompt: `${taking(b)} all three parts. What’s on the left end now?`, context: `${fmtR(coef(l, 0))} ${rels[0]} ${lin(m, v)} ${rels[1]} ${fmtR(coef(r, 0))}`, answer: lo.toNumber(), why: `${plainR(coef(l, 0))} becomes ${plainR(lo)}, and the right end becomes ${plainR(hi)}.`, after: `${fmtR(lo)} ${rels[0]} ${lin([Rational.ZERO, a], v)} ${rels[1]} ${fmtR(hi)}` })]),
      ...(a.isOne() ? [] : [askPick({ id: 'flip', teach: 'Dividing by a positive number keeps the signs. Dividing by a **negative** turns them around.', prompt: `Now divide all three parts by ${plainR(a)}. What happens to the signs?`, options: a.isNegative() ? ['They both turn around', 'They stay the same'] : ['They stay the same', 'They both turn around'], why: a.isNegative() ? 'Going negative swaps which side is bigger: 2 < 5, but −2 > −5.' : `${plainR(a)} is positive, so nothing turns around.`, after: asInequality(set, v) })]),
      ...dotAsk(set, v),
    ];
    return result(set, v, label, steps, asks, {}, GUIDE(label));
  }

  const l = side(bits[0], 'ineq');
  const r = side(bits[1], 'ineq');
  const simple = lin(l, v).replace(/\s/g, '') === typed(bits[0]).replace(/\s/g, '') && lin(r, v).replace(/\s/g, '') === typed(bits[1]).replace(/\s/g, '');
  const s = solveLinear(l, rels[0], r, v, add, !simple);
  if (s.x) {
    const test = s.x.toNumber() + (/[<≤]/.test(s.op) ? -1 : 1);
    add('Check with a number inside', `${v} = ${fmtR(Rational.parse(String(test)) ?? s.x)}:  ${Number(evalPoly(l, test).toFixed(4))} ${rels[0]} ${Number(evalPoly(r, test).toFixed(4))}`, 'That’s true, so the arrow points the right way.');
  }
  const asks = s.x
    ? [
        ...(coef(r, 1).isZero() ? [] : [askNum({ id: 'gather', teach: `Get every ${v} on the left, just like in an equation.`, prompt: `${taking(coef(r, 1), v)} both sides. How many ${v}’s are left on the left?`, context: `${lin(l, v)} ${rels[0]} ${lin(r, v)}`, answer: s.a.toNumber(), why: `${plainR(coef(l, 1))} − ${plainR(coef(r, 1))} = ${plainR(s.a)}.`, after: `${lin([coef(l, 0), s.a], v)} ${rels[0]} ${fmtR(coef(r, 0))}` })]),
        ...(coef(l, 0).isZero() ? [] : [askNum({ id: 'const', teach: 'Now move the plain number to the other side by doing the opposite to both sides.', prompt: `${taking(coef(l, 0))} both sides. What’s on the right?`, context: `${lin([coef(l, 0), s.a], v)} ${rels[0]} ${fmtR(coef(r, 0))}`, answer: s.c.toNumber(), why: `That leaves ${plainR(s.c)}.`, after: `${lin([Rational.ZERO, s.a], v)} ${rels[0]} ${fmtR(s.c)}` })]),
        ...(s.a.isOne() ? [] : [askPick({ id: 'flip', teach: 'Dividing by a positive number keeps the sign. Dividing by a **negative** turns it around.', prompt: `Divide both sides by ${plainR(s.a)}. What happens to the sign?`, options: s.flipped ? ['It turns around', 'It stays the same'] : ['It stays the same', 'It turns around'], why: s.flipped ? 'Going negative swaps which side is bigger: 2 < 5, but −2 > −5.' : `${plainR(s.a)} is positive, so the sign stays.`, after: `${v} ${s.op} ${fmtR(s.x)}` })]),
        ...dotAsk(s.set, v),
      ]
    : [askPick({ id: 'end', teach: `When the ${v}’s cancel, look at what’s left. If it’s true, every number works; if it’s false, none do.`, prompt: `The ${v}’s cancel. What’s left is $${steps[steps.length - 1].eq}$. So…`, options: s.set.length ? ['Every number works', 'No number works'] : ['No number works', 'Every number works'], why: s.set.length ? 'What’s left is true no matter what.' : 'What’s left is false no matter what.', after: asInequality(s.set, v) })];
  return result(s.set, v, label, steps, asks, { graph: graphText(l, r, rels[0]) }, GUIDE(label));
}

function quadratic(src: string): KitOk {
  const v = letterOf(src);
  const op0 = REL.exec(src)?.[0];
  const bits = src.split(REL);
  if (!op0 || bits.length !== 2) return fail('Type one inequality, like x² − 5x + 6 < 0.', 'quad');
  const op = opOf(op0);
  const label = typed(src).replace(/<=|=</g, '≤').replace(/>=|=>/g, '≥').replace(/\^2/g, '²').replace(/-/g, '−');
  const p = subPoly(side(bits[0], 'quad'), side(bits[1], 'quad'));
  if (degree(p) !== 2) fail(degree(p) < 2 ? `There’s no ${v}² there: the Linear kind above does those.` : `That goes up to ${v}^${degree(p)}. This one does up to ${v}².`, 'quad');
  const { steps, add } = stepList();
  const [c, b, a] = [coef(p, 0), coef(p, 1), coef(p, 2)];
  if (degree(side(bits[1], 'quad')) >= 0) add('Move everything to one side', `${fmtPoly(p, v)} ${op} 0`);
  const disc = b.mul(b).sub(a.mul(c).mul(Rational.of(4)));
  const f = (x: number) => evalPoly(p, x);
  let roots: End[] = [];
  if (!disc.isNegative()) {
    const s = sqrtRational(disc);
    const two = a.mul(Rational.of(2));
    const mid = b.neg().div(two);
    if (disc.isZero()) roots = [endR(mid)];
    else if (s.r === 1n) roots = [endR(mid.sub(s.c.div(two))), endR(mid.add(s.c.div(two)))];
    else {
      const k = s.c.div(two).abs();
      const w = { c: k, r: s.r };
      const m = (sign: '-' | '+') => (mid.isZero() ? `${sign === '-' ? '-' : ''}${fmtSurd(w)}` : `${fmtR(mid)} ${sign} ${fmtSurd(w)}`);
      roots = [
        { v: mid.toNumber() - surdValue(w), m: m('-') },
        { v: mid.toNumber() + surdValue(w), m: m('+') },
      ];
    }
    roots.sort((x, y) => x.v - y.v);
  }
  if (!roots.length) add('Find where it equals 0', `b^2 - 4ac = ${fmtR(disc)} < 0`, 'No real roots: the parabola never crosses 0, so its sign never changes.', 'roots');
  else add('Find where it equals 0', roots.map((r) => `${v} = ${r.m}`).join('  "or"  '), 'These are the only places the sign can change. Factoring or the quadratic formula finds them.', 'roots');
  // Test a number in each region.
  const edges = roots.map((r) => r.v);
  const tests = edges.length ? [edges[0] - 1, ...(edges.length > 1 ? [(edges[0] + edges[1]) / 2] : []), edges[edges.length - 1] + 1] : [0];
  const signs = tests.map((t) => f(t) > 0);
  add('Test a number in each part', tests.map((t, i) => `${v} = ${Number(t.toFixed(2))}: ${signs[i] ? '"positive"' : '"negative"'}`).join(',  '), a.isNegative() ? 'It opens down, so it’s positive between the roots.' : 'It opens up, so it’s negative between the roots.', 'signs');
  const want = op === '>' || op === '≥';
  const strict = op === '<' || op === '>';
  let set: SolutionSet = [];
  const bounds: (End | null)[] = [null, ...roots, null];
  signs.forEach((s, i) => {
    if (s === want) set = either(set, [{ a: bounds[i], b: bounds[i + 1], ao: strict || !bounds[i], bo: strict || !bounds[i + 1] }]);
  });
  if (!strict) for (const r of roots) set = either(set, [{ a: r, b: r, ao: false, bo: false }]);
  add(`Keep the parts where it’s ${want ? 'positive' : 'negative'}`, asInequality(set, v), strict ? 'The roots themselves give 0, which < and > leave out.' : 'The roots give 0, which ≤ and ≥ let in.');
  const span = edges.length ? Math.max(2, edges[edges.length - 1] - edges[0]) : 4;
  const mid = b.neg().div(a.mul(Rational.of(2))).toNumber();
  const line = asNumberLine(set);
  return result(
    set,
    v,
    label,
    steps,
    [
      askPick({ id: 'roots', teach: 'A quadratic only changes sign where it equals 0. So first find its **roots**.', prompt: `Where does $${fmtPoly(p, v)}$ equal 0?`, options: roots.length ? [roots.map((r) => toPlain(r.m).replace(/-/g, '−')).join(' and '), roots.map((r) => np1(-r.v)).join(' and '), 'Nowhere'] : ['Nowhere: it has no real roots', 'At 0'], why: roots.length ? 'Put each one in and it comes out 0.' : `b² − 4ac is ${plainR(disc)}, which is negative.`, after: roots.length ? roots.map((r) => `${v} = ${r.m}`).join(',  ') : '"no real roots"' }),
      askPick({ id: 'signs', teach: 'Between the roots the sign stays put, so one test number per part is enough.', prompt: `Try ${v} = ${Number(tests[Math.floor(tests.length / 2)].toFixed(2))}. Is $${fmtPoly(p, v)}$ positive or negative there?`, options: signs[Math.floor(tests.length / 2)] ? ['Positive', 'Negative'] : ['Negative', 'Positive'], why: `It comes out to ${np1(f(tests[Math.floor(tests.length / 2)]))}.`, after: asInequality(set, v) }),
      ...dotAsk(set, v),
    ],
    {
      graph: { text: `y = ${fmtPoly(p, 'x').replace(/\{(\d+)\/(\d+)\}/g, '($1/$2)')}`, points: edges.map((e) => [e, 0] as [number, number]) },
      figure: (
        <Stack>
          <Plot label={`The parabola and where it is ${want ? 'above' : 'below'} zero`} x={[mid - span * 1.3, mid + span * 1.3]} curves={[{ f }]} shade={set.map((s) => ({ f, from: s.a?.v ?? -1e9, to: s.b?.v ?? 1e9, tone: want ? 'accent' : 'coral' }))} points={roots.map((r) => ({ x: r.v, y: 0, open: strict }))} h={150} />
          <NumberLine {...line} label="The answer on a number line" />
        </Stack>
      ),
    },
    {
      goal: `Find every ${v} that makes ${label} true.`,
      idea: `A parabola is above 0 in some places and below 0 in others, and it can only swap at its **roots**. Find the roots, test one number in each part, and keep the parts with the right sign.`,
      plan: ['Get 0 on one side.', 'Find the roots.', 'Test a number in each part.', 'Keep the parts that fit, with open or filled ends.'],
      watch: ['Don’t just take the square root of both sides: you’d lose half the answer.', 'With ≤ or ≥, the roots themselves count.'],
      check: 'Look at the picture: the shaded parts of the curve should be on the side the sign asks for.',
    },
  );
}
const np1 = (v: number) => String(Number(v.toFixed(2))).replace('-', '−');

const kit: KitDef = {
  modes: [
    {
      id: 'linear',
      label: 'Linear',
      title: 'One inequality, or two joined by “and” / “or”',
      fields: [
        {
          kind: 'expr',
          key: 'ineq',
          label: 'Inequality',
          placeholder: '3x − 5 < 10',
          hint: 'Type <= for ≤. Two at once works too: −3 < 2x + 1 ≤ 7, or x < 1 or x > 4.',
          reads: (v) => {
            const parts = v.split(REL);
            if (parts.length < 2 || !parts.every((p) => p.split(/\b(?:and|or)\b/i).every((q) => parsePoly(q).ok))) return null;
            return typed(v).replace(new RegExp(REL, 'g'), (m) => opOf(m)).replace(/\b(and|or)\b/gi, '  "$1"  ');
          },
        },
      ],
      solve: (i) => linear(text(i, 'ineq', 'Type an inequality, like 3x − 5 < 10.')),
      examples: [{ ineq: '3x − 5 < 10' }, { ineq: '−2x + 7 ≥ 15' }, { ineq: '−3 < 2x + 1 ≤ 7' }, { ineq: 'x + 4 < 1 or 3x − 2 ≥ 13' }, { ineq: '5(x − 2) > 2x + 8' }],
      make: (r, cur) => {
        const s = (k: number) => (k < 0 ? ` − ${-k}` : ` + ${k}`);
        const op = pick(r, ['<', '>', '≤', '≥']);
        const was = cur.ineq ?? '';
        if (/\bor\b|\band\b/i.test(was)) return { ineq: `x${s(nz(r, -8, 8))} < ${int(r, -6, 0)} or ${int(r, 2, 5)}x${s(nz(r, -5, 5))} ≥ ${int(r, 20, 40)}` };
        if ((was.match(new RegExp(REL, 'g')) ?? []).length === 2) {
          const a = nz(r, -4, 5);
          const lo = int(r, -9, 2);
          return { ineq: `${a === 1 ? '' : a === -1 ? '−' : String(a).replace('-', '−')}x${s(nz(r, -7, 7))}`.replace(/^(.*)$/, `${String(lo).replace('-', '−')} < $1 ≤ ${lo + int(r, 4, 16)}`) };
        }
        const a = nz(r, -7, 7);
        const x = int(r, -8, 8);
        const b = nz(r, -9, 9);
        return { ineq: `${a === 1 ? '' : a === -1 ? '−' : String(a).replace('-', '−')}x${s(b)} ${op} ${String(a * x + b).replace('-', '−')}` };
      },
    },
    {
      id: 'quad',
      label: 'Quadratic',
      title: 'x² inequalities, with a sign chart',
      fields: [{ kind: 'expr', key: 'quad', label: 'Inequality', placeholder: 'x² − 5x + 6 < 0', hint: 'x^2 works for x².', reads: (v) => { const p = v.split(REL); return p.length === 2 && p.every((q) => parsePoly(q).ok) ? typed(v).replace(REL, (m) => opOf(m)).replace(/²/g, '^2') : null; } }],
      solve: (i) => quadratic(text(i, 'quad', 'Type an inequality, like x² − 5x + 6 < 0.')),
      examples: [{ quad: 'x² − 5x + 6 < 0' }, { quad: 'x² ≥ 9' }, { quad: '2x² + 3x > 2' }],
      make: (r) => {
        const p = nz(r, -7, 7);
        const q = nz(r, -7, 7);
        const s = (k: number, t = '') => (k === 0 ? '' : k < 0 ? ` − ${-k === 1 && t ? '' : -k}${t}` : ` + ${k === 1 && t ? '' : k}${t}`);
        return { quad: `x²${s(-(p + q), 'x')}${s(p * q)} ${pick(r, ['<', '>', '≤', '≥'])} 0` };
      },
    },
  ],
  khan: [
    khan('unit', 'Solving equations & inequalities', 'https://www.khanacademy.org/math/algebra/x2f8bb11595b61c86:solve-equations-inequalities'),
  ],
};
export default kit;
