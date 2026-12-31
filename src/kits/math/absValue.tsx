import { Rational } from '../../math/rational';
import { fmtR, fmtTerms, toPlain, type Markup } from '../../math/markup';
import { coef, degree, evalPolyExact, parsePoly, scalePoly, subPoly, type Poly } from '../../math/poly';
import { plainR } from '../../math/surd';
import { askNum, askPick, fail, int, khan, n as fmtNum, nz, pick, stepList, text, type KitDef, type KitOk } from '../kit';
import { NumberLine, Plot, Stack } from '../figures';
import { ALL, NONE, asInequality, asIntervals, asNumberLine, both, either, endR, flip, ray, type Op, type SolutionSet } from './intervals';

/** Absolute value equations and inequalities: |ax + b| on one side or both, with x outside the bars too. */

type Rel = Op | '=';
const REL = /<=|>=|=<|=>|≤|≥|<|>|=/;
const relOf = (s: string): Rel => (s === '=' ? '=' : /=|≤|≥/.test(s) ? (/<|≤/.test(s) ? '≤' : '≥') : (s as Op));
const R = (k: number) => Rational.of(k);

interface Side {
  /** What multiplies the bars (0 when there are none). */
  k: Rational;
  inner: Poly;
  /** Everything outside the bars. */
  rest: Poly;
}

function readSide(src: string): Side {
  const bars: string[] = src.match(/\|[^|]*\|/g) ?? [];
  if ((src.match(/\|/g) ?? []).length % 2) fail('The bars come in pairs: |2x − 1|.', 'abs');
  if (bars.length > 1) fail('One set of bars on each side at most, please.', 'abs');
  const poly = (s: string): Poly => {
    const p = parsePoly(s);
    if (!p.ok) return fail(p.error, 'abs');
    return p.value.poly;
  };
  const [first] = bars;
  if (!first) return { k: R(0), inner: [R(0)], rest: poly(src) };
  const inner = poly(first.slice(1, -1));
  // The bars as a stand-in number: 0 leaves the rest, 1 adds what multiplies them.
  const rest = poly(src.replace(first, '(0)'));
  const k = subPoly(poly(src.replace(first, '(1)')), rest);
  if (degree(k) > 0) fail('The number in front of the bars can’t have x in it.', 'abs');
  if (degree(inner) > 1 || degree(rest) > 1) fail('This works with plain x, not x².', 'abs');
  return { k: coef(k, 0), inner, rest };
}

const lin = (p: Poly, v: string): Markup => fmtTerms([{ coef: coef(p, 1), v }, { coef: coef(p, 0) }]);
const neg = (p: Poly) => scalePoly(p, R(-1));
const typed = (t: string) => t.replace(/[−–]/g, '-').replace(/\s+/g, ' ').trim();

/** Where ax + b meets cx + d; 'all' or 'none' when they're parallel. */
function meet(l: Poly, r: Poly): Rational | 'all' | 'none' {
  const a = coef(l, 1).sub(coef(r, 1));
  const c = coef(r, 0).sub(coef(l, 0));
  if (a.isZero()) return c.isZero() ? 'all' : 'none';
  return c.div(a);
}
/** l op r as a stretch of the number line. */
function region(l: Poly, op: Op, r: Poly): SolutionSet {
  const a = coef(l, 1).sub(coef(r, 1));
  const c = coef(r, 0).sub(coef(l, 0));
  if (a.isZero()) return (op === '<' ? c.sign() > 0 : op === '≤' ? c.sign() >= 0 : op === '>' ? c.sign() < 0 : c.sign() <= 0) ? ALL : NONE;
  return ray(a.isNegative() ? flip(op) : op, endR(c.div(a)));
}

interface Many {
  bars: { k: Rational; inner: Poly }[];
  rest: Poly;
}
/** One side with any number of bars: 2|x − 1| − |x + 3| + x. */
function readMany(src: string): Many {
  if ((src.match(/\|/g) ?? []).length % 2) fail('The bars come in pairs: |2x − 1|.', 'abs');
  const poly = (s: string): Poly => {
    const p = parsePoly(s);
    if (!p.ok) return fail(p.error, 'abs');
    return p.value.poly;
  };
  const found: string[] = [];
  // Each set of bars becomes a bracket that's 0 or 1.
  const holes = src.replace(/\|([^|]*)\|/g, (_, inner: string) => { found.push(inner); return `(#${found.length - 1})`; });
  if (found.length > 4) fail('That’s more bars than UJI can keep track of.', 'abs');
  const put = (on: number) => holes.replace(/#(\d)/g, (_, j: string) => (Number(j) === on ? '1' : '0'));
  const rest = poly(put(-1));
  const bars = found.map((f, j) => {
    const [inner, k] = [poly(f), subPoly(poly(put(j)), rest)];
    if (degree(k) > 0) fail('The number in front of the bars can’t have x in it.', 'abs');
    if (degree(inner) > 1) fail('This works with plain x, not x².', 'abs');
    return { k: coef(k, 0), inner };
  });
  if (degree(rest) > 1) fail('This works with plain x, not x².', 'abs');
  return { bars, rest };
}

/** Works for any mix of bars: each stretch between the numbers that make a bar 0 is a plain equation. */
function byPieces(bits: string[], rel: Rel, v: string): KitOk {
  const [L, Rt] = bits.map(readMany);
  const label = `${typed(bits[0])} ${rel} ${typed(bits[1])}`.replace(/-/g, '−');
  const all = [...L.bars, ...Rt.bars];
  const cuts: Rational[] = [];
  for (const { inner } of all) {
    const a = coef(inner, 1);
    const z = a.isZero() ? null : coef(inner, 0).neg().div(a);
    if (z && !cuts.some((c) => c.equals(z))) cuts.push(z);
  }
  if (!cuts.length) return fail('There’s no x inside the bars.', 'abs');
  cuts.sort((x, y) => x.toNumber() - y.toNumber());
  const { steps, add } = stepList();
  add('Find where each set of bars is 0', cuts.map((c) => `${v} = ${fmtR(c)}`).join(',  '), 'Bars only change how they act there: one side of it they do nothing, the other side they flip the sign.', 'cuts');
  let set: SolutionSet = NONE;
  const flat = (m: Many, x: Rational): Poly => m.bars.reduce((p, b) => subPoly(p, scalePoly(b.inner, evalPolyExact(b.inner, x).isNegative() ? b.k : b.k.neg())), m.rest);
  for (let j = 0; j <= cuts.length; j++) {
    const [lo, hi] = [cuts[j - 1], cuts[j]];
    const mid = !lo ? hi.sub(R(1)) : !hi ? lo.add(R(1)) : lo.add(hi).div(R(2));
    const here: SolutionSet = [{ a: lo ? endR(lo) : null, b: hi ? endR(hi) : null, ao: !lo, bo: true }];
    const [l, r] = [flat(L, mid), flat(Rt, mid)];
    let got: SolutionSet;
    let line: Markup;
    if (rel === '=') {
      const x = meet(l, r);
      got = x === 'all' ? here : x === 'none' ? NONE : both(here, [{ a: endR(x), b: endR(x), ao: false, bo: false }]);
      line = x === 'all' ? '"true for all of them"' : x === 'none' ? '"never true"' : `${v} = ${fmtR(x)}${got.length ? '' : ' "(not in this stretch)"'}`;
    } else {
      got = both(here, region(l, rel, r));
      line = got.length ? asInequality(got, v) : '"nothing in this stretch"';
    }
    set = either(set, got);
    add(!lo ? `When ${v} is less than ${plainR(hi)}` : !hi ? `When ${v} is ${plainR(lo)} or more` : `Between ${plainR(lo)} and ${plainR(hi)}`, `${lin(l, v)} ${rel} ${lin(r, v)}   →   ${line}`, undefined, `p${Math.min(j, 1)}`);
  }
  const points = rel === '=' && set.every((s) => s.a && s.b && Math.abs(s.a.v - s.b.v) < 1e-12);
  const answer: Markup = !set.length ? '"No solution"' : points ? set.map((s) => `${v} = ${s.a!.m}`).join('  "or"  ') : asInequality(set, v);
  add('Put the pieces together', answer, undefined, 'all');
  const g = (s: Many) => (x: number) => s.bars.reduce((t, b) => t + b.k.toNumber() * Math.abs(coef(b.inner, 1).toNumber() * x + coef(b.inner, 0).toNumber()), coef(s.rest, 1).toNumber() * x + coef(s.rest, 0).toNumber());
  const xs = set.flatMap((s) => [s.a?.v, s.b?.v]).filter((x): x is number => x !== undefined);
  const marks = [...xs, ...cuts.map((c) => c.toNumber())];
  const [min, max] = [Math.min(...marks), Math.max(...marks)];
  const pad = Math.max(2, (max - min) * 0.4);
  const gt = (s: string) => typed(s).replace(new RegExp(v, 'gi'), 'x');
  return {
    ok: true, answer, answerPlain: toPlain(answer).replace(/-/g, '−').replace(/\s+/g, ' '), answerSize: 'lg', steps, label,
    details: rel === '=' && points ? undefined : [{ label: 'Interval notation', value: asIntervals(set) }],
    asks: [
      askPick({ id: 'cuts', teach: 'Bars do nothing to a positive number and flip a negative one. So all that matters is where the inside changes sign.', prompt: 'Where can the equation change?', options: [`At ${cuts.map((c) => `${v} = ${plainR(c)}`).join(' and ')}`, `Only at ${v} = ${cuts.some((c) => c.isZero()) ? '1' : '0'}`], why: 'That’s where something inside bars is 0.', after: cuts.map((c) => `${v} = ${fmtR(c)}`).join(',  ') }),
      askNum({ id: 'p0', teach: `To the left of ${plainR(cuts[0])}, take the bars off and flip the sign of anything negative inside.`, prompt: `When ${v} is less than ${plainR(cuts[0])}, how much is the left side at ${v} = ${plainR(cuts[0].sub(R(1)))}?`, answer: g(L)(cuts[0].toNumber() - 1), why: 'Work out the inside of the bars, then drop any minus sign it has.', after: `"left side is " ${fmtNum(g(L)(cuts[0].toNumber() - 1))}` }),
      askPick({ id: 'all', teach: 'An answer only counts if it’s inside the stretch it came from.', prompt: 'You solve one stretch and the answer lands outside it. What do you do?', options: ['Throw it out', 'Keep it anyway'], why: 'The equation without bars is only true inside that stretch.', after: answer }),
    ],
    guide: {
      goal: `Find every ${v} that makes ${label} true.`,
      idea: 'With several bars there’s no single split. But **between** the numbers that make a bar 0, every bar is either “do nothing” or “flip the sign”, so it’s a plain problem on each stretch.',
      plan: ['Find where the inside of each bar is 0.', 'On each stretch, take the bars off and solve.', 'Keep only the answers that are in their own stretch.'],
      watch: ['An answer outside its stretch doesn’t count.'],
      check: 'Put each answer back into the original problem and work out the bars last.',
    },
    graph: { text: `y = ${gt(bits[0])}`, more: [`y = ${gt(bits[1])}`], points: points ? xs.filter((x, j) => xs.indexOf(x) === j).map((x): [number, number] => [x, g(Rt)(x)]) : [] },
    figure: (
      <Stack>
        <Plot label="Both sides as graphs" x={[min - pad, max + pad]} h={160} curves={[{ f: g(L) }, { f: g(Rt), tone: 'coral' }]} points={xs.map((x) => ({ x, y: g(Rt)(x), open: rel === '<' || rel === '>' }))} />
        <NumberLine {...asNumberLine(set)} label={`Number line: ${toPlain(answer)}`} />
      </Stack>
    ),
    caption: rel === '=' ? 'The answers are where the two graphs meet.' : `The answer is where the first graph is ${/[<≤]/.test(rel) ? 'below' : 'above'} the second.`,
  };
}

function solve(src: string): KitOk {
  const cleaned = src.replace(/\babs\s*\(([^()]*)\)/gi, '|$1|');
  const v = /[a-z]/i.exec(cleaned)?.[0].toLowerCase() ?? 'x';
  const bits = cleaned.split(REL);
  const relRaw = REL.exec(cleaned)?.[0];
  if (!relRaw || bits.length !== 2) return fail('Type an equation or inequality with bars, like |2x − 1| = 7.', 'abs');
  let rel = relOf(relRaw);
  const sets = bits.map((b) => (b.match(/\|/g) ?? []).length / 2);
  // Two sets of bars with anything else going on, or lines that overlap: one stretch at a time.
  if (sets[0] > 1 || sets[1] > 1) return byPieces(bits, rel, v);
  let [L, Rt] = bits.map(readSide);
  if (!L.k.isZero() && !Rt.k.isZero() && (rel !== '=' || L.k.isNegative() !== Rt.k.isNegative() || ![...L.rest, ...Rt.rest].every((c) => c.isZero()))) return byPieces(bits, rel, v);
  if (L.k.isZero() && Rt.k.isZero()) fail('There are no absolute value bars there. Use the | key, like |x − 3| = 5.', 'abs');
  const label = `${typed(bits[0])} ${rel} ${typed(bits[1])}`.replace(/-/g, '−');
  const { steps, add } = stepList();
  if (L.k.isZero()) {
    [L, Rt] = [Rt, L];
    if (rel !== '=') rel = flip(rel);
    add('Swap the sides so the bars are on the left', `${typed(bits[1])} ${rel} ${typed(bits[0])}`);
  }
  const A = L.inner;
  const bar = `|${lin(A, v)}|`;
  const asks: KitOk['asks'] = [];
  const guide: KitOk['guide'] = {
    goal: `Find every ${v} that makes ${label} true.`,
    idea: '**Absolute value is distance from 0**, so |something| = 5 means that something is 5 away from 0: it’s either 5 or −5. That’s why these split into two problems.',
    plan: ['Get the bars alone on one side.', rel === '=' ? 'Split into two equations: the inside equals the number, or minus the number.' : /[<≤]/.test(rel) ? 'Less than: the inside is **between** minus the number and the number.' : 'Greater than: the inside is **past** the number either way.', 'Solve each one.', 'Check your answers in the original.'],
    watch: ['Get the bars alone before you split.', 'A distance can’t be negative: |something| = −3 has no solution.', '“Less than” gives one stretch in the middle; “greater than” gives two pieces.'],
    check: 'Put each answer back into the original problem and work out the bars last.',
  };

  let set: SolutionSet = [];
  let points: Rational[] = [];
  const figCurves: { l: Side; r: Side } = { l: L, r: Rt };

  if (!Rt.k.isZero()) {
    // |A| on the left and |B| on the right.
    const [B, C] = [scalePoly(A, L.k), scalePoly(Rt.inner, Rt.k)];
    const one = meet(B, C);
    const two = meet(B, neg(C));
    add('Two things are the same distance from 0 when they’re equal or opposite', `${lin(B, v)} = ${lin(C, v)}  "or"  ${lin(B, v)} = ${lin(neg(C), v)}`, undefined, 'split');
    for (const [k, x] of [one, two].entries()) add(k ? 'Solve the second' : 'Solve the first', x === 'all' ? '"True for every number"' : x === 'none' ? '"No solution"' : `${v} = ${fmtR(x)}`);
    if (one === 'all' || two === 'all') set = ALL;
    else points = [one, two].filter((x): x is Rational => typeof x !== 'string');
    asks.push(askPick({ id: 'split', teach: 'Two numbers with the same absolute value are either equal, or one is minus the other.', prompt: `If $|${lin(B, v)}| = |${lin(C, v)}|$, the second possibility besides them being equal is…`, options: [`${toPlain(lin(B, v))} = ${toPlain(lin(neg(C), v))}`.replace(/-/g, '−'), 'They’re both 0', 'There isn’t one'], why: 'One side can be the other with its sign flipped.', after: `${lin(B, v)} = ${lin(neg(C), v)}` }));
  } else {
    // k|A| + p rel q  →  |A| rel M
    const M = scalePoly(subPoly(Rt.rest, L.rest), L.k.recip());
    if (!L.rest.every((c) => c.isZero()) || !L.k.isOne()) {
      if (!L.rest.every((c) => c.isZero())) add('Get the bars alone: clear what’s added to them', `${L.k.isOne() ? '' : L.k.equals(R(-1)) ? '-' : fmtR(L.k)}${bar} ${rel} ${lin(subPoly(Rt.rest, L.rest), v)}`, undefined, 'alone');
      if (L.k.isNegative() && rel !== '=') rel = flip(rel);
      if (!L.k.isOne()) add(`Divide both sides by ${plainR(L.k)}`, `${bar} ${rel} ${lin(M, v)}`, L.k.isNegative() && rel !== '=' ? 'Dividing by a negative turns the sign around.' : undefined, 'alone');
      if (degree(M) < 1) asks.push(askNum({ id: 'alone', teach: 'Before splitting, get the bars **alone** on one side, treating them like one letter.', prompt: 'Get the bars alone. What number is on the other side?', context: `${typed(cleaned).replace(REL, (m) => relOf(m))}`, answer: coef(M, 0).toNumber(), why: `That leaves ${toPlain(bar)} ${rel} ${plainR(coef(M, 0))}.`.replace(/-/g, '−'), after: `${bar} ${rel} ${lin(M, v)}` }));
    }
    const m = coef(M, 0);
    const flat = degree(M) < 1;
    if (flat && m.isNegative()) {
      const always = rel === '>' || rel === '≥';
      set = always ? ALL : NONE;
      add(always ? 'A distance is always more than a negative number' : 'A distance can’t be negative', always ? '"All real numbers"' : '"No solution"', always ? `Whatever ${v} is, the bars give 0 or more.` : `The bars always give 0 or more, never ${plainR(m)}${rel === '=' ? '' : ' or less'}.`, 'sense');
      asks.push(askPick({ id: 'sense', teach: 'The bars give a distance from 0. A distance is never negative.', prompt: `$${bar} ${rel} ${fmtR(m)}$. When is that true?`, options: always ? ['Always', 'Never'] : ['Never', 'Always'], why: 'Whatever’s inside, the bars give 0 or more.', after: asInequality(set, v) }));
    } else if (rel === '=') {
      if (flat && m.isZero()) add('Only 0 is 0 away from 0', `${lin(A, v)} = 0`, 'So there’s just one equation to solve.', 'split');
      else add('Split into two equations', `${lin(A, v)} = ${lin(M, v)}  "or"  ${lin(A, v)} = ${lin(neg(M), v)}`, `The inside is ${flat ? `${plainR(m)} away from 0` : 'that far from 0'}, on either side.`, 'split');
      const found = flat && m.isZero() ? [meet(A, M)] : [meet(A, M), meet(A, neg(M))];
      if (found.includes('all') && !flat) return byPieces(bits, relOf(relRaw), v);
      const xs = found.filter((x): x is Rational => typeof x !== 'string');
      xs.forEach((x, k) => add(xs.length > 1 ? (k ? 'Solve the second' : 'Solve the first') : 'Solve it', `${v} = ${fmtR(x)}`, undefined, 'solve'));
      points = xs.filter((x) => flat || !evalPolyExact(M, x).isNegative());
      if (!flat) {
        const bad = xs.filter((x) => evalPolyExact(M, x).isNegative());
        add(`Check: the right side can’t be negative`, xs.map((x) => `${v} = ${fmtR(x)}: ${fmtR(evalPolyExact(M, x))}`).join(',  '), bad.length ? `${bad.map((x) => `${v} = ${plainR(x)}`).join(' and ')} ${bad.length > 1 ? 'make' : 'makes'} the right side negative, so throw ${bad.length > 1 ? 'them' : 'it'} out (an extraneous solution).` : 'Both are fine.', 'check');
      }
      if (degree(A) < 1) {
        const same = flat && coef(A, 0).abs().equals(m);
        set = same ? ALL : NONE;
      }
      const ask1 = askPick({ id: 'split', teach: `$|\u00a0"inside"\u00a0| = ${lin(M, v)}$ means the inside is that far from 0, in **either** direction.`, prompt: 'Which two equations does it split into?', options: [`${toPlain(lin(A, v))} = ${toPlain(lin(M, v))}, or ${toPlain(lin(A, v))} = ${toPlain(lin(neg(M), v))}`.replace(/-/g, '−'), `Just ${toPlain(lin(A, v))} = ${toPlain(lin(M, v))}`.replace(/-/g, '−')], why: 'Both 5 and −5 are 5 away from 0, so you need both.', after: `${lin(A, v)} = ${lin(M, v)}  "or"  ${lin(A, v)} = ${lin(neg(M), v)}` });
      if (!(flat && m.isZero())) asks.push(ask1);
      xs.forEach((x, k) => asks.push(askNum({ id: `x${k}`, teach: k ? 'Now the other one, with the sign flipped.' : 'Solve the first one like any equation.', prompt: `Solve $${lin(A, v)} = ${lin(k ? neg(M) : M, v)}$.`, label: v, answer: x.toNumber(), why: `${v} = ${plainR(x)}.`, after: `${v} = ${fmtR(x)}` })));
    } else {
      const less = rel === '<' || rel === '≤';
      const strictLess: Op = rel === '<' || rel === '>' ? '<' : '≤';
      const strictMore: Op = strictLess === '<' ? '>' : '≥';
      if (less) {
        add('Less than: the inside is between the two', flat ? `${fmtR(m.neg())} ${strictLess} ${lin(A, v)} ${strictLess} ${fmtR(m)}` : `${lin(neg(M), v)} ${strictLess} ${lin(A, v)}  "and"  ${lin(A, v)} ${strictLess} ${lin(M, v)}`, 'Closer to 0 than that number means between minus it and it.', 'split');
        set = both(region(A, strictMore, neg(M)), region(A, strictLess, M));
      } else {
        add('Greater than: the inside is past it, either way', `${lin(A, v)} ${strictMore} ${lin(M, v)}  "or"  ${lin(A, v)} ${strictLess} ${lin(neg(M), v)}`, 'Farther from 0 than that number means above it, or below minus it.', 'split');
        set = either(region(A, strictMore, M), region(A, strictLess, neg(M)));
      }
      const [b0, a1] = [coef(A, 0), coef(A, 1)];
      if (flat && less && !b0.isZero()) add(`${b0.isNegative() ? 'Add' : 'Subtract'} ${plainR(b0.abs())} on every part`, `${fmtR(m.neg().sub(b0))} ${strictLess} ${lin([R(0), a1], v)} ${strictLess} ${fmtR(m.sub(b0))}`);
      add(less ? `Get ${v} alone in the middle` : `Solve each one for ${v}`, asInequality(set, v), a1.isNegative() ? 'Dividing by a negative turned the signs around.' : undefined, 'solve');
      asks.push(
        askPick({ id: 'split', teach: 'Think distance. “Less than” means **close** to 0: in between. “Greater than” means **far** from 0: outside.', prompt: `So for $${bar} ${rel} ${lin(M, v)}$, the inside is…`, options: less ? ['Between the two numbers', 'Outside the two numbers'] : ['Outside the two numbers', 'Between the two numbers'], why: less ? 'Close to 0 is in the middle.' : 'Far from 0 is out past either end.', after: steps[steps.length - 2]?.eq ?? asInequality(set, v) }),
      );
      const ends = set.flatMap((s) => [s.a, s.b]).filter((e) => e !== null);
      ends.slice(0, 2).forEach((e, k) => asks.push(askNum({ id: `end${k}`, teach: k ? 'And the other end.' : 'Now solve for the ends, one at a time.', prompt: `What’s the ${k ? 'larger' : 'smaller'} end number for ${v}?`, answer: e.v, why: `The answer is ${toPlain(asInequality(set, v)).replace(/-/g, '−')}.`, after: k || ends.length < 2 ? asInequality(set, v) : `"one end at " ${e.m}` })));
    }
  }

  let answer: Markup;
  if (rel === '=' && set.length === 0) {
    const uniq = points.filter((x, i) => points.findIndex((y) => y.equals(x)) === i).sort((x, y) => x.toNumber() - y.toNumber());
    points = uniq;
    answer = uniq.length ? uniq.map((x) => `${v} = ${fmtR(x)}`).join('  "or"  ') : '"No solution"';
    set = uniq.map((x) => ({ a: endR(x), b: endR(x), ao: false, bo: false }));
    if (uniq.length && Rt.k.isZero())
      add('Check in the original', uniq.map((x) => `|${fmtR(evalPolyExact(A, x))}| = ${fmtR(evalPolyExact(A, x).abs())}`).join(',  '), 'Each one makes the bars come out right.');
  } else answer = asInequality(set, v);

  const g = (s: Side) => (x: number) => s.k.toNumber() * Math.abs(coef(s.inner, 1).toNumber() * x + coef(s.inner, 0).toNumber()) + coef(s.rest, 1).toNumber() * x + coef(s.rest, 0).toNumber();
  const xs = set.flatMap((s) => [s.a?.v, s.b?.v]).filter((x): x is number => x !== undefined);
  const tip = coef(A, 1).isZero() ? 0 : -coef(A, 0).toNumber() / coef(A, 1).toNumber();
  const reach = Math.max(4, ...xs.map((x) => Math.abs(x - tip) * 1.5));
  const line = asNumberLine(set);
  const gt = (s: Side) => `${s.k.isZero() ? '' : `${s.k.isOne() ? '' : `${s.k.toString()}*`}|${toPlain(lin(s.inner, 'x'))}| + `}${toPlain(lin(s.rest, 'x'))}`;
  return {
    ok: true,
    answer,
    answerPlain: toPlain(answer).replace(/-/g, '−').replace(/\s+/g, ' '),
    answerSize: set.length > 1 ? 'lg' : 'xl',
    details: rel === '=' ? undefined : [{ label: 'Interval notation', value: asIntervals(set) }],
    steps,
    label,
    asks,
    guide,
    graph: { text: `y = ${gt(figCurves.l)}`, more: [`y = ${gt(figCurves.r)}`], points: points.map((x) => [x.toNumber(), g(figCurves.r)(x.toNumber())] as [number, number]) },
    figure: (
      <Stack>
        <Plot label="The V-shaped graph and the other side" x={[tip - reach, tip + reach]} h={160} curves={[{ f: g(figCurves.l) }, { f: g(figCurves.r), tone: 'coral' }]} points={xs.map((x) => ({ x, y: g(figCurves.r)(x), open: rel === '<' || rel === '>' }))} />
        <NumberLine {...line} label={`Number line: ${toPlain(answer)}`} />
      </Stack>
    ),
    caption: rel === '=' ? 'The answers are where the V meets the other line.' : `The answer is where the V is ${/[<≤]/.test(rel) ? 'below' : 'above'} the other line.`,
  };
}

const s = (k: number) => (k === 0 ? '' : k < 0 ? ` − ${-k}` : ` + ${k}`);
const kit: KitDef = {
  modes: [
    {
      id: 'abs',
      label: 'Absolute value',
      title: 'Equations and inequalities with | |',
      fields: [
        {
          kind: 'expr',
          key: 'abs',
          label: 'Equation or inequality',
          placeholder: '|2x − 1| = 7',
          hint: 'The | key is above Enter. Bars on both sides, or two sets on one side, work too.',
          reads: (v) => {
            const p = v.split(REL);
            if (p.length !== 2 || !v.includes('|')) return null;
            p.forEach(readMany);
            return typed(v).replace(REL, (m) => relOf(m));
          },
        },
      ],
      solve: (i) => solve(text(i, 'abs', 'Type an equation or inequality with bars, like |2x − 1| = 7.')),
      examples: [{ abs: '|2x − 1| = 7' }, { abs: '3|x + 2| − 4 = 11' }, { abs: '|x − 3| < 5' }, { abs: '|2x + 1| ≥ 9' }, { abs: '|2x − 3| = x + 6' }, { abs: '|x + 1| = |2x − 5|' }, { abs: '|x − 1| + |x + 2| = 5' }],
      make: (r, cur) => {
        const rel = /=/.test(cur.abs ?? '') && !/[<>]/.test(cur.abs ?? '') ? '=' : /[<>≤≥]/.test(cur.abs ?? '') ? pick(r, ['<', '>', '≤', '≥']) : '=';
        const a = int(r, 1, 4);
        const c = int(r, 1, 9) * a;
        const k = pick(r, [1, 1, 2, 3]);
        const out = pick(r, [0, 0, nz(r, -6, 6)]);
        return { abs: `${k === 1 ? '' : k}|${a === 1 ? '' : a}x${s(nz(r, -6, 6) * (r() < 0.5 ? 1 : a))}|${s(out)} ${rel} ${k * c + out < 0 ? '−' : ''}${Math.abs(k * c + out)}` };
      },
    },
  ],
  khan: [khan('unit', 'Absolute value & piecewise functions', 'https://www.khanacademy.org/math/algebra/x2f8bb11595b61c86:absolute-value-piecewise-functions')],
};
export default kit;
