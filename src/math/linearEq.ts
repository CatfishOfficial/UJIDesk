import { Rational } from './rational';
import { fmtR, fmtRParen, fmtTerms, type Markup } from './markup';
import { coef, degree, evalPolyExact, lcmDenominators, parsePoly, type Poly } from './poly';
import type { Step } from './steps';
import type { CheckResult, LessonDecision } from './lessons';
import { parseAnswer } from './answers';
import { checkNumber, plainR, round } from './surd';
import { calcNum } from './calcExpr';
import { numberFeedback } from './geometry';

/**
 * One-variable linear equations, the way they're solved on paper: simplify
 * each side (distribute, combine like terms), clear fractions, gather the x
 * terms on one side and the numbers on the other, divide, then check by
 * putting the answer back in. Also the two special endings: no solution
 * (5 = 3) and every number (5 = 5).
 */

export interface LinEqInput {
  left: Poly;
  right: Poly;
  variable: string;
  /** Each side as typed, for the steps and the check. */
  leftText: string;
  rightText: string;
}

/** a·x + b on each side, the shape every step is written in. */
interface Sides {
  a1: Rational;
  b1: Rational;
  a2: Rational;
  b2: Rational;
}

export type LinEqResult =
  | {
      kind: 'one';
      v: string;
      x: Rational;
      input: LinEqInput;
      /** After simplifying (and clearing fractions): where the moves start. */
      start: Sides;
      /** The x term taken from both sides (null when only one side had x). */
      moveX: { amount: Rational; side: 'left' | 'right' } | null;
      /** After moving x: a·x + b = c, with x on the left. */
      a: Rational;
      b: Rational;
      c: Rational;
      cleared: bigint;
      check: { left: Rational; right: Rational };
      steps: Step[];
      answer: Markup;
      answerPlain: string;
    }
  | {
      kind: 'none' | 'all';
      v: string;
      input: LinEqInput;
      start: Sides;
      /** The numbers left once the x terms cancel. */
      b1: Rational;
      b2: Rational;
      steps: Step[];
      answer: Markup;
      answerPlain: string;
    }
  | { kind: 'error'; message: string };

const WORDS = /\b(solve|find|for|the|value|of|equation|show|your|work|below)\b|:/gi;

/** Reads "6x − 2 = 2x + 22", "3(x + 4) = 2x − 1", "x/2 + 1 = 5", "Solve for x: …". */
export function readLinearEq(src: string): { ok: true; value: LinEqInput } | { ok: false; error: string } {
  // "Solve for x:" and "Find x." go first, so the x in them isn't read as part of the equation.
  const cleaned = src
    .replace(/\b(?:solve|find)(?:\s+for)?\s+[a-z]\b\s*[:.,]?/gi, ' ')
    .replace(WORDS, ' ')
    .replace(/^\s*\d+\s*[.)]\s+/, '')
    .trim();
  if (!cleaned) return { ok: false, error: 'Type an equation, like 6x − 2 = 2x + 22.' };
  if (!cleaned.includes('=')) return { ok: false, error: 'An equation needs an = sign, like 6x − 2 = 2x + 22.' };
  const p = parsePoly(cleaned);
  if (!p.ok) return { ok: false, error: p.error };
  const d = degree(p.value.poly);
  if (d > 1) return { ok: false, error: `That has a ${p.value.variable}^${d} term once it's simplified, so it isn't linear. The quadratic formula tool solves those.` };
  const [leftText, rightText] = cleaned.split('=').map((s) => s.trim());
  return { ok: true, value: { left: p.value.left, right: p.value.right, variable: p.value.variable, leftText, rightText } };
}

const ZERO = Rational.of(0);
const lin = (a: Rational, b: Rational, v: string): Markup => fmtTerms([{ coef: a, v }, { coef: b }]);
const eq = (s: Sides, v: string): Markup => `${lin(s.a1, s.b1, v)} = ${lin(s.a2, s.b2, v)}`;
/** "6x − 2" as typed, made to read as markup. */
const typedM = (t: string): Markup => t.replace(/[−–]/g, '-').replace(/\s+/g, ' ').replace(/\*/g, '·');
/** How many terms a typed side has at its top level (outside any parentheses): "2x + 3x − 4" has 3. */
const termCount = (t: string) => {
  let depth = 0;
  let n = 0;
  let inTerm = false;
  for (const ch of t.replace(/[−–]/g, '-').replace(/\s+/g, '')) {
    if (ch === '(') depth++;
    else if (ch === ')') depth--;
    if (depth === 0 && (ch === '+' || ch === '-')) inTerm = false;
    else if (!inTerm) {
      inTerm = true;
      n++;
    }
  }
  return n;
};
const nonZero = (a: Rational, b: Rational) => (a.isZero() ? 0 : 1) + (b.isZero() ? 0 : 1);
/** The typed side with the answer put in for the variable: "6x − 2" with x = 6 is "6(6) − 2". */
const putIn = (t: string, v: string, x: Rational) => typedM(t).replace(new RegExp(v, 'g'), `(${fmtR(x)})`);

const verb = (r: Rational, what: (r: Rational) => string) => (r.isNegative() ? `Add ${what(r.abs())} to both sides` : `Subtract ${what(r)} from both sides`);

export function solveLinearEq(input: LinEqInput): LinEqResult {
  const { variable: v, left, right } = input;
  const steps: Step[] = [];
  let s: Sides = { a1: coef(left, 1), b1: coef(left, 0), a2: coef(right, 1), b2: coef(right, 0) };
  const v2 = `${v}^2`;

  // 1. Simplify each side, if it wasn't already.
  const parens = /[()]/.test(input.leftText + input.rightText);
  const squares = degree(left) > 1 || degree(right) > 1;
  if (squares) steps.push({ id: 'simplify', title: `The ${v}² terms cancel`, eq: eq(s, v), note: `Taking the same ${v2} from both sides leaves a linear equation.`, lesson: 'move' });
  // Parentheses to multiply out, or more terms than the side simplifies to ("x/2 + 1" is already simple).
  else if (parens || termCount(input.leftText) > nonZero(s.a1, s.b1) || termCount(input.rightText) > nonZero(s.a2, s.b2))
    steps.push({ id: 'simplify', title: parens ? 'Distribute, then combine like terms on each side' : 'Combine like terms on each side', eq: eq(s, v), lesson: 'move' });

  // 2. Clear fractions.
  const L = lcmDenominators([s.a1, s.b1, s.a2, s.b2]);
  if (L !== 1n) {
    const k = Rational.of(L);
    s = { a1: s.a1.mul(k), b1: s.b1.mul(k), a2: s.a2.mul(k), b2: s.b2.mul(k) };
    steps.push({ id: 'clear', title: `Multiply both sides by ${L} to clear the fractions`, eq: eq(s, v), lesson: 'move' });
  }
  const start = { ...s };

  // 3. Gather the x terms on one side.
  let moveX: { amount: Rational; side: 'left' | 'right' } | null = null;
  if (s.a1.equals(s.a2)) {
    if (!s.a1.isZero()) steps.push({ id: 'move', title: verb(s.a2, (r) => `${plainR(r)}${v}`), eq: `${fmtR(s.b1)} = ${fmtR(s.b2)}`, note: `The ${v} terms cancel completely.`, lesson: 'move' });
    const all = s.b1.equals(s.b2);
    steps.push({
      id: 'end',
      title: all ? 'A true statement: every number works' : 'A false statement: no number works',
      eq: `${fmtR(s.b1)} ${all ? '=' : '≠'} ${fmtR(s.b2)}`,
      note: all ? `Both sides are always equal, whatever ${v} is.` : `No value of ${v} can make ${plainR(s.b1)} equal ${plainR(s.b2)}.`,
      lesson: 'end',
    });
    return {
      kind: all ? 'all' : 'none',
      v,
      input,
      start,
      b1: s.b1,
      b2: s.b2,
      steps,
      answer: all ? '"All real numbers"' : '"No solution"',
      answerPlain: all ? 'All real numbers' : 'No solution',
    };
  }
  if (!s.a1.isZero() && !s.a2.isZero()) {
    // Take away the smaller x term, so the one that's left stays positive.
    const fromRight = s.a2.sub(s.a1).sign() < 0;
    const amount = fromRight ? s.a2 : s.a1;
    moveX = { amount, side: fromRight ? 'right' : 'left' };
    s = { a1: s.a1.sub(amount), b1: s.b1, a2: s.a2.sub(amount), b2: s.b2 };
    steps.push({ id: 'move', title: verb(amount, (r) => `${plainR(r)}${v}`), eq: eq(s, v), note: `Now ${v} is only on the ${fromRight ? 'left' : 'right'}.`, lesson: 'move' });
  }
  if (s.a1.isZero()) {
    s = { a1: s.a2, b1: s.b2, a2: ZERO, b2: s.b1 };
    steps.push({ id: 'swap', title: `Write it with ${v} on the left`, eq: eq(s, v), note: 'Both sides are equal, so they can trade places.', lesson: 'const' });
  }

  // 4. The numbers to the other side.
  const a = s.a1;
  const b = s.b1;
  const c = s.b2.sub(s.b1);
  if (!b.isZero()) steps.push({ id: 'const', title: verb(b, plainR), eq: `${lin(a, ZERO, v)} = ${fmtR(c)}`, lesson: 'const' });

  // 5. Divide by what's in front of x.
  const x = c.div(a);
  if (!a.isOne()) steps.push({ id: 'divide', title: `Divide both sides by ${fmtR(a)}`, eq: `${v} = ${a.isNegative() || a.isInteger() ? `{${fmtR(c)}/${fmtR(a)}} = ` : ''}${fmtR(x)}`, lesson: 'x' });

  // 6. Check in the equation as it was typed.
  const check = { left: evalPolyExact(left, x), right: evalPolyExact(right, x) };
  steps.push({
    id: 'check',
    title: `Check: put ${v} = ${fmtR(x)} back in`,
    eq: `${putIn(input.leftText, v, x)} = ${fmtR(check.left)}  "and"  ${putIn(input.rightText, v, x)} = ${fmtR(check.right)}`,
    note: 'Both sides come out the same, so it checks.',
  });
  const dec = x.isInteger() ? '' : ` ≈ ${round(x.toNumber(), 3)}`;
  return { kind: 'one', v, x, input, start, moveX, a, b, c, cleared: L, check, steps, answer: `${v} = ${fmtR(x)}`, answerPlain: `${v} = ${plainR(x)}${dec}` };
}

/** The two sides as lines y = …, which meet where x is the answer. */
export function linEqGraph(r: Extract<LinEqResult, { kind: 'one' | 'none' | 'all' }>): { text: string; more: string[]; points?: [number, number][] } {
  const side = (p: Poly) => `y = ${lin(coef(p, 1), coef(p, 0), 'x').replace(/\{(\d+)\/(\d+)\}/g, '($1/$2)')}`;
  const { left, right } = r.input;
  return {
    text: side(degree(left) > 1 ? [coef(left, 0), coef(left, 1)] : left),
    more: [side(degree(right) > 1 ? [coef(right, 0), coef(right, 1)] : right)],
    points: r.kind === 'one' ? [[r.x.toNumber(), r.check.left.toNumber()]] : undefined,
  };
}

// ─── Lesson ─────────────────────────────────────────────────────────

function exact(raw: string, want: Rational, wrong?: (v: Rational) => string | undefined): CheckResult {
  if (want.isInteger()) {
    const a = parseAnswer(raw);
    if (!a || a.kind !== 'value') return { ok: false, feedback: 'Type a number, like 4 or -3.' };
    if (a.v.equals(want)) return { ok: true };
    return { ok: false, feedback: wrong?.(a.v) ?? (a.v.equals(want.neg()) ? 'Right size, but check the sign.' : 'Not quite. Check the arithmetic.') };
  }
  // A fraction or a decimal to two places.
  return numberFeedback(checkNumber(raw, want.toNumber(), { places: 2 }), 'Not quite. A fraction like 7/2 works too.');
}

export function buildLinearEqLesson(r: Extract<LinEqResult, { kind: 'one' | 'none' | 'all' }>): LessonDecision[] {
  const { v, start } = r;
  const out: LessonDecision[] = [];
  const startEq = eq(start, v);
  const bothX = !start.a1.isZero() && !start.a2.isZero();

  if (bothX) {
    const small = start.a2.sub(start.a1).sign() < 0 || r.kind !== 'one' ? start.a2 : start.a1;
    const big = small.equals(start.a2) ? start.a1 : start.a2;
    const right = verb(small, (k) => `${plainR(k)}${v}`).toLowerCase();
    const other = verb(big, (k) => `${plainR(k)}${v}`).toLowerCase();
    const first = r.steps.find((s) => s.id === 'simplify' || s.id === 'clear');
    out.push({
      id: 'move',
      teach: `An equation is a balance: whatever you do to one side, do to the other, and it stays true. ${first ? `Once each side is simplified (${first.title.toLowerCase()}), ` : ''}there are ${v} terms on **both** sides. Gather them on one side first.`,
      why: `Taking the smaller ${v} term from both sides leaves ${v} on one side only, with a positive number in front.`,
      prompt: `${v} is on both sides. What's a good first move?`,
      context: startEq,
      input: {
        kind: 'choice',
        options: [
          { id: 'small', label: right.charAt(0).toUpperCase() + right.slice(1) },
          ...(big.equals(small) ? [] : [{ id: 'big', label: other.charAt(0).toUpperCase() + other.slice(1) }]),
          { id: 'divide', label: `Divide both sides by ${plainR(start.a1)}` },
        ],
      },
      check: (id) =>
        id === 'small'
          ? { ok: true }
          : id === 'big'
            ? { ok: true, feedback: `That works too: ${v} ends up on the other side with a negative number in front. We'll take the smaller one, which keeps it positive.` }
            : { ok: false, feedback: `Dividing now would split every term. Gather the ${v} terms first.` },
      hints: [`Get every ${v} term onto the same side.`, `Subtract the smaller ${v} term from both sides.`],
      after: r.steps.find((s) => s.id === 'move')?.eq ?? startEq,
      answer: 'small',
    });
  }

  if (r.kind !== 'one') {
    const all = r.kind === 'all';
    out.push({
      id: 'end',
      teach: `When the ${v} terms cancel, what's left is just two numbers. If they're equal, the equation is true for every ${v}; if not, it's never true.`,
      why: all ? `${plainR(r.b1)} = ${plainR(r.b2)} is always true, whatever ${v} is.` : `${plainR(r.b1)} can never equal ${plainR(r.b2)}, so no ${v} works.`,
      prompt: `The ${v} terms cancel, leaving $${fmtR(r.b1)} = ${fmtR(r.b2)}$. So the equation has…`,
      input: {
        kind: 'choice',
        options: [
          { id: 'none', label: 'No solution' },
          { id: 'all', label: 'Every number as a solution' },
          { id: 'zero', label: `${v} = 0` },
        ],
      },
      check: (id) => (id === r.kind ? { ok: true } : id === 'zero' ? { ok: false, feedback: `There's no ${v} left to be 0: the question is whether the numbers left are equal.` } : { ok: false, feedback: all ? 'Look again: are the two numbers equal?' : 'Are those two numbers really equal?' }),
      hints: ['Compare the two numbers that are left.', all ? 'They are the same number.' : 'They are different numbers.'],
      after: r.answer,
      answer: r.kind,
    });
    return out;
  }

  const { a, b, c, x } = r;
  const cur = `${lin(a, b, v)} = ${fmtR(r.b.add(c))}`;
  if (bothX)
    out.push({
      id: 'coef',
      teach: `Taking ${plainR(r.moveX!.amount)}${v} from both sides changes only the ${v} terms.`,
      why: `${plainR(start.a1)} − ${plainR(r.moveX!.amount)} = ${plainR(start.a1.sub(r.moveX!.amount))} and ${plainR(start.a2)} − ${plainR(r.moveX!.amount)} = ${plainR(start.a2.sub(r.moveX!.amount))}, so ${plainR(a)}${v} is left on one side.`,
      prompt: `After that, how many ${v}'s are left, on the side that still has ${v}?`,
      context: startEq,
      input: { kind: 'number', label: `number of ${v}'s` },
      helper: 'calculator',
      calc: `${calcNum(start.a1.sub(start.a2).abs())}`,
      check: (raw) => exact(raw, a.abs()),
      hints: [`Subtract the ${v} counts: the bigger minus the smaller.`, `${plainR(start.a1.equals(r.moveX!.amount) ? start.a2 : start.a1)} − ${plainR(r.moveX!.amount)}`],
      after: cur,
      answer: a.abs().toString(),
    });
  if (!b.isZero())
    out.push({
      id: 'const',
      teach: `Now undo the number added to the ${v} term: do the opposite to both sides.`,
      why: `${b.isNegative() ? `Adding ${plainR(b.abs())}` : `Subtracting ${plainR(b)}`} on both sides cancels it on the ${v} side, leaving ${plainR(c)} on the other.`,
      prompt: `${b.isNegative() ? `Add ${plainR(b.abs())} to` : `Subtract ${plainR(b)} from`} both sides. What's on the other side now?`,
      context: cur,
      input: { kind: 'number', label: 'other side' },
      helper: 'calculator',
      calc: `${calcNum(r.b.add(c))} ${b.isNegative() ? '+' : '−'} ${calcNum(b.abs())}`,
      check: (raw) => exact(raw, c, (got) => (got.equals(r.b.add(c).add(b)) ? `That's ${b.isNegative() ? 'subtracting' : 'adding'}: do the opposite of what's on the ${v} side.` : undefined)),
      hints: [`Do the opposite of ${b.isNegative() ? 'subtracting' : 'adding'} ${plainR(b.abs())}.`, `${plainR(r.b.add(c))} ${b.isNegative() ? '+' : '−'} ${plainR(b.abs())}`],
      after: `${lin(a, ZERO, v)} = ${fmtR(c)}`,
      answer: c.toString(),
    });
  if (!a.isOne())
    out.push({
      id: 'x',
      teach: `${plainR(a)}${v} means ${plainR(a)} times ${v}. Dividing both sides by ${plainR(a)} undoes it.`,
      why: `${plainR(c)} ÷ ${plainR(a)} = ${plainR(x)}.`,
      prompt: `Divide both sides by ${plainR(a)}. What is ${v}?`,
      context: `${lin(a, ZERO, v)} = ${fmtR(c)}`,
      input: { kind: 'number', label: v },
      helper: 'calculator',
      calc: `${calcNum(c)} ÷ ${calcNum(a)}`,
      check: (raw) => exact(raw, x, (got) => (got.equals(c.mul(a)) ? 'That multiplied. Divide instead.' : undefined)),
      hints: [`Divide the number by ${plainR(a)}.`, `${plainR(c)} ÷ ${fmtRParen(a).replace('-', '−')}`],
      after: r.answer,
      answer: x.toString(),
    });
  if (!out.length)
    out.push({
      id: 'x',
      teach: `${v} is already alone on one side.`,
      why: `So ${v} is ${plainR(x)}.`,
      prompt: `What is ${v}?`,
      context: startEq,
      input: { kind: 'number', label: v },
      check: (raw) => exact(raw, x),
      hints: ['Read it off the equation.', `${v} = ${plainR(x)}`],
      after: r.answer,
      answer: x.toString(),
    });
  return out;
}
