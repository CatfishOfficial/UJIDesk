import { KHAN } from '../data/khan';
import type { LessonDecision } from './lessons';
import { fmtR, fmtTerms, toPlain, type Markup } from './markup';
import { Rational } from './rational';
import { aSub, bigR } from './sequences';
import type { Step } from './steps';
import { checkNumber, parseNumberList, plainR } from './surd';
import { numberFeedback } from './geometry';
import type { LessonGuide } from './teaching';

/**
 * Two patterns past arithmetic and geometric: gaps that grow by the same amount
 * (1, 4, 9, 16: a quadratic rule), and each term being the last two added
 * (1, 1, 2, 3, 5). Four terms at least, so one row of gaps can't just happen to fit.
 */
export interface PatternResult {
  kind: 'quadratic' | 'lastTwo';
  terms: Rational[];
  /** What's added to get to each term, and to the next one. */
  gaps: Rational[];
  next: Rational;
  n: number;
  an: Rational;
  sum: Rational;
  formula: Markup;
  steps: Step[];
  answerPlain: string;
  asks: LessonDecision[];
  guide: LessonGuide;
}

const R = Rational.of;
const inBrackets = (r: Rational) => (r.isNegative() ? `(${fmtR(r)})` : fmtR(r));
const signed = (r: Rational) => `${r.isNegative() ? '−' : '+'}${plainR(r.abs())}`;
const list = (l: Rational[]) => l.map(plainR).join(', ');

function ask(a: { id: string; teach: string; prompt: string; label: string; v: Rational; why: string; hint: string; after: Markup; context?: Markup; optional?: boolean }): LessonDecision {
  return {
    id: a.id, teach: a.teach, prompt: a.prompt, context: a.context, why: a.why, hints: [a.hint], after: a.after, optional: a.optional, answer: a.v.toString(),
    input: { kind: 'number', label: a.label },
    check: (raw) => numberFeedback(checkNumber(raw, a.v.toNumber(), { places: 2 })),
  };
}

export function solvePattern(rawTerms: string, rawN: string): PatternResult | null {
  const p = parseNumberList(rawTerms.replace(/\b(sequence|series|next|term|terms|find|the|of|nth|sum)\b|:/gi, ' '));
  if (!p.ok || p.values.length < 4) return null;
  const terms = p.values;
  const hasN = !!rawN.trim();
  const n = hasN ? Number(rawN.trim()) : terms.length;
  if (!Number.isInteger(n) || n < 1 || n > 500) return null;
  const last = terms[terms.length - 1];
  const gaps = terms.slice(1).map((t, j) => t.sub(terms[j]));
  const second = gaps.slice(1).map((d, j) => d.sub(gaps[j]));
  const ctx = `${terms.map(fmtR).join(', ')}, …`;
  const steps: Step[] = [];
  const asks: LessonDecision[] = [];
  const finish = (r: Pick<PatternResult, 'kind' | 'formula' | 'guide' | 'next' | 'an' | 'sum'> & { said: string }): PatternResult => {
    if (hasN) steps.push({ id: 'nth', title: `Term ${n}`, eq: `${aSub(n)} = ${bigR(r.an)}`, lesson: 'nth' });
    steps.push({ id: 'sum', title: `Sum of the first ${n} terms`, eq: `${aSub(n, 'S')} = ${bigR(r.sum)}` });
    return { ...r, terms, gaps: [...gaps, r.next.sub(last)], n, steps, asks, answerPlain: `${r.said} ${hasN ? `a${n} = ${plainR(r.an)}` : `Next: ${plainR(r.next)}`}. Sum of ${n}: ${plainR(r.sum)}` };
  };

  const d2 = second[0];
  if (!d2.isZero() && second.every((x) => x.equals(d2))) {
    // aₙ = An² + Bn + C.
    const A = d2.div(R(2));
    const B = gaps[0].sub(A.mul(R(3)));
    const C = terms[0].sub(A).sub(B);
    const at = (k: number) => A.mul(R(k * k)).add(B.mul(R(k))).add(C);
    const gap = gaps[gaps.length - 1].add(d2);
    const next = last.add(gap);
    const rule = fmtTerms([{ coef: A, v: 'n^2' }, { coef: B, v: 'n' }, { coef: C }]);
    const sum = Array.from({ length: n }, (_, k) => at(k + 1)).reduce((x, y) => x.add(y), Rational.ZERO);
    steps.push({ id: 'gaps', title: 'Subtract neighbors: the gaps change', eq: gaps.map(fmtR).join(', '), lesson: 'gaps' });
    steps.push({ id: 'second', title: 'Subtract the gaps: that never changes, so the rule has n²', eq: second.map(fmtR).join(', '), lesson: 'second' });
    steps.push({ id: 'next', title: 'Next term: grow the gap once more, then add it', eq: `${fmtR(last)} + ${inBrackets(gap)} = ${fmtR(next)}`, lesson: 'next' });
    steps.push({ id: 'a', title: 'The number with n² is half of that', eq: `${inBrackets(d2)} ÷ 2 = ${fmtR(A)}`, lesson: 'a' });
    steps.push({ id: 'formula', title: `Fit the rest so n = 1 gives ${plainR(terms[0])} and n = 2 gives ${plainR(terms[1])}`, eq: `a_n = ${rule}` });
    asks.push(
      ask({ id: 'second', teach: 'When the gaps aren’t the same, look at **how the gaps change**. If that’s steady, you’ve found the pattern.', prompt: 'The gaps go up by how much each time?', context: gaps.map(fmtR).join(', '), label: 'each time', v: d2, why: `${plainR(gaps[1])} − ${plainR(gaps[0]).replace(/^−(.*)/, '(−$1)')} = ${plainR(d2)}, every time.`, hint: 'Subtract each gap from the one after it.', after: `"second difference" = ${fmtR(d2)}` }),
      ask({ id: 'next', teach: 'Keep both patterns going: make the next gap first, then add it to the last term.', prompt: 'So what comes next?', context: ctx, label: 'next', v: next, why: `The next gap is ${plainR(gap)}, and ${plainR(last)} + ${plainR(gap).replace(/^−(.*)/, '(−$1)')} = ${plainR(next)}.`, hint: `The next gap is ${plainR(gaps[gaps.length - 1])} + ${plainR(d2).replace(/^−(.*)/, '(−$1)')}.`, after: `"next": ${fmtR(next)}` }),
      ask({ id: 'a', teach: 'A steady second difference means the rule has $n^2$ in it. The number in front is always **half** of it.', prompt: 'What number goes in front of $n^2$?', label: 'a', v: A, why: `Half of ${plainR(d2)}.`, hint: `${plainR(d2)} ÷ 2.`, after: `a_n = ${rule}` }),
    );
    if (hasN) asks.push(ask({ id: 'nth', teach: 'With the rule you can jump straight to any term.', prompt: `What is term ${n}?`, context: `a_n = ${rule}`, label: `a${n}`, v: at(n), why: `Put n = ${n} into the rule.`, hint: `Use n = ${n}.`, after: `${aSub(n)} = ${bigR(at(n))}` }));
    return finish({
      kind: 'quadratic', formula: `a_n = ${rule}`, next, an: at(n), sum, said: `The gaps grow by ${plainR(d2)}. aₙ = ${toPlain(rule).replace(/-/g, '−')}.`,
      guide: {
        goal: `Find the pattern in ${list(terms)}, …`, idea: 'The gaps aren’t the same, but **they grow by the same amount**. That happens when the rule has n² in it, like the square numbers 1, 4, 9, 16.',
        plan: ['Subtract neighbors to get the gaps.', 'Subtract the gaps to get the second difference.', 'Next term: grow the gap, then add it.', 'The rule is an² + bn + c, and a is half the second difference.'],
        vocab: [{ term: 'second difference', meaning: 'how much the gaps change each time' }], watch: ['Halve the second difference before it goes in front of n².'], check: `Put n = 1, 2 and 3 into the rule: it should give ${list(terms.slice(0, 3))}.`, khan: KHAN.arithmetic,
      },
    });
  }

  if (terms.slice(2).every((t, j) => t.equals(terms[j].add(terms[j + 1]))) && !terms.every((t) => t.isZero())) {
    const long = [...terms];
    while (long.length < Math.max(n, terms.length + 1)) long.push(long[long.length - 1].add(long[long.length - 2]));
    const [a, b, next] = [terms[terms.length - 2], last, long[terms.length]];
    steps.push({ id: 'type', title: 'Each term is the two before it, added', eq: `${fmtR(terms[0])} + ${inBrackets(terms[1])} = ${fmtR(terms[2])}, ${fmtR(terms[1])} + ${inBrackets(terms[2])} = ${fmtR(terms[3])}` });
    steps.push({ id: 'next', title: 'Next term: add the last two', eq: `${fmtR(a)} + ${inBrackets(b)} = ${fmtR(next)}`, lesson: 'next' });
    asks.push(ask({ id: 'next', teach: 'Not adding the same number, not multiplying by the same number. Try **adding the two before it**.', prompt: 'So what comes next?', context: ctx, label: 'next', v: next, why: `${plainR(a)} + ${plainR(b)} = ${plainR(next)}.`, hint: 'Add the last two terms.', after: `"next": ${fmtR(next)}` }));
    if (hasN && n > terms.length) asks.push(ask({ id: 'nth', teach: 'There’s no short formula here. Keep adding the last two until you get there.', prompt: `What is term ${n}?`, label: `a${n}`, v: long[n - 1], why: 'Keep adding the last two.', hint: 'Write the list out and keep going.', after: `${aSub(n)} = ${bigR(long[n - 1])}` }));
    return finish({
      kind: 'lastTwo', formula: 'a_n = a_{n-1} + a_{n-2}', next, an: long[n - 1], sum: long.slice(0, n).reduce((x, y) => x.add(y), Rational.ZERO), said: 'Each term is the two before it, added.',
      guide: {
        goal: `Find the pattern in ${list(terms)}, …`, idea: 'Every term is **the two before it, added together**. Start from 1, 1 and it’s the famous Fibonacci sequence, the one in sunflowers and pinecones.',
        plan: ['Check the gaps and the ratios: neither is steady.', 'Add two neighbors: that gives the next term.', 'Keep going.'], vocab: [{ term: 'recursive rule', meaning: 'a rule that uses the terms before it' }], watch: ['You need the last two terms, not just one.'], check: 'Pick any term and add the two before it.', khan: KHAN.arithmetic,
      },
    });
  }
  return null;
}

export const gapLabels = (r: PatternResult) => r.gaps.map(signed);
