import { Rational } from './rational';
import { fmtR, type Markup } from './markup';
import { addPoly, coef, degree, evalPolyExact, parsePoly, type Poly } from './poly';
import type { Step } from './steps';
import type { CheckResult, LessonDecision } from './lessons';
import { parseAnswer } from './answers';
import { checkNumber, plainR } from './surd';
import { calcNum } from './calcExpr';
import { numberFeedback } from './geometry';
import { buildLinearEqLesson, solveLinearEq, type LinEqResult } from './linearEq';

/**
 * A triangle's angles. The Triangle Angle Sum Theorem: the three angles add up
 * to 180°. The Exterior Angle Theorem: an exterior angle (between one side
 * and the next side carried on past the corner) equals the two interior angles
 * away from it, added; and it makes a straight line, 180°, with the angle
 * beside it. Any angle can be a number, an expression in x, or the one to find.
 *
 * Corners as drawn: 0 bottom left, 1 bottom right, 2 at the top. The exterior
 * angle is at corner 1, outside the triangle, where the base carries on to the
 * right, so its remote interior angles are at corners 0 and 2.
 */

export type TriMode = 'sum' | 'exterior';
export const TRI_ANGLE_EMPTY: Record<string, string> = { mode: 'sum', tri: '', ang1: '', ang2: '', ang3: '', ext: '' };
type Inputs = Record<string, string>;
type Tri<T> = [T, T, T];

const ONE80 = Rational.of(180);
export const readMode = (inputs: Inputs): TriMode => (inputs.mode === 'exterior' ? 'exterior' : 'sum');

/** Corner letters: typed (three different letters) or A, B, C. */
export function triLetters(inputs: Inputs): Tri<string> {
  const t = (inputs.tri ?? '').replace(/triangle|△|Δ/gi, '').replace(/[^A-Za-z]/g, '').toUpperCase();
  return t.length === 3 && new Set(t).size === 3 ? [t[0], t[1], t[2]] : ['A', 'B', 'C'];
}

type Read = { ok: true; expr: Poly | null; text: string; variable?: string } | { ok: false; message: string; field: string };

function readAngle(raw: string | undefined, label: string, field: string): Read {
  const text = (raw ?? '').replace(/°|deg(rees)?/gi, '').trim();
  if (!text) return { ok: true, expr: null, text };
  const p = parsePoly(text);
  if (!p.ok || p.value.isEquation) return { ok: false, message: `${label} should be degrees, like 50, or an expression like 2x + 10.`, field };
  const d = degree(p.value.poly);
  if (d > 1) return { ok: false, message: `${label} can only use ${p.value.variable} to the first power, like 2${p.value.variable} + 10.`, field };
  return { ok: true, expr: p.value.poly, text, variable: d === 1 ? p.value.variable : undefined };
}

export type TriAngleResult =
  | {
      kind: 'ok';
      mode: TriMode;
      v: Tri<string>;
      variable?: string;
      x?: Rational;
      /** Every angle known by the end (null: not given and not needed). */
      angles: Tri<Rational | null>;
      ext: Rational | null;
      /** What the answer is. */
      asked: { kind: 'x' } | { kind: 'angle'; i: number } | { kind: 'ext' } | { kind: 'check' };
      /** Which fact the equation came from. */
      rule: 'sum' | 'exterior' | 'pair';
      /** The algebra, when there was x to solve for. */
      lin: Extract<LinEqResult, { kind: 'one' }> | null;
      /** The angles as typed, for the steps. */
      typed: Tri<string>;
      typedExt: string;
      /** Which angles have the unknown in them. */
      withX: Tri<boolean>;
      steps: Step[];
      value: Rational;
      answer: Markup;
      answerPlain: string;
    }
  | { kind: 'error'; message: string; field?: string };

const deg = (r: Rational): Markup => `${fmtR(r)}°`;
const degP = (r: Rational) => `${plainR(r)}°`;
/** An expression for a sum: wrapped in brackets when it has more than one term. */
const term = (t: string) => (/[+\-−]/.test(t.replace(/^[-−]/, '')) ? `(${t})` : t);
const typedM = (t: string): Markup => t.replace(/[−–]/g, '-').replace(/\s+/g, ' ');

export function solveTriangleAngles(inputs: Inputs): TriAngleResult {
  const mode = readMode(inputs);
  const v = triLetters(inputs);
  const name = (i: number) => `∠${v[i]}`;
  const reads = [0, 1, 2].map((i) => readAngle(inputs[`ang${i + 1}`], `The angle at ${v[i]}`, `ang${i + 1}`));
  const extRead = mode === 'exterior' ? readAngle(inputs.ext, 'The exterior angle', 'ext') : ({ ok: true, expr: null, text: '' } as Read);
  for (const r of [...reads, extRead]) if (!r.ok) return { kind: 'error', message: r.message, field: r.field };
  const ok = reads as Extract<Read, { ok: true }>[];
  const okExt = extRead as Extract<Read, { ok: true }>;
  const E = ok.map((r) => r.expr) as Tri<Poly | null>;
  const X = okExt.expr;
  const typed = ok.map((r) => r.text) as Tri<string>;
  const vars = [...new Set([...ok, okExt].map((r) => r.variable).filter(Boolean))] as string[];
  if (vars.length > 1) return { kind: 'error', message: `Use one letter for the unknown: I see ${vars.join(' and ')}.` };
  const variable = vars[0];
  const steps: Step[] = [];

  // ── Which equation? ──
  type Setup = { rule: 'sum' | 'exterior' | 'pair'; lhs: Poly; rhs: Poly; leftText: string; rightText: string; ruleStep: Step };
  let setup: Setup | null = null;
  const has = (p: Poly | null): p is Poly => !!p;
  if (mode === 'sum') {
    if (variable) {
      const blank = E.findIndex((e) => !e);
      if (blank >= 0) return { kind: 'error', message: `With ${variable} in the angles, type all three: together they make 180°.`, field: `ang${blank + 1}` };
    }
  }
  const sumSetup = (): Setup => ({
    rule: 'sum',
    lhs: addPoly(addPoly(E[0]!, E[1]!), E[2]!),
    rhs: [ONE80],
    leftText: typed.map(term).join(' + '),
    rightText: '180',
    ruleStep: { id: 'rule', title: 'The three angles of a triangle add up to 180°', eq: `${typed.map((t) => typedM(term(t))).join(' + ')} = 180`, lesson: 'total' },
  });
  const extSetup = (): Setup => ({
    rule: 'exterior',
    lhs: X!,
    rhs: addPoly(E[0]!, E[2]!),
    leftText: okExt.text,
    rightText: `${term(typed[0])} + ${term(typed[2])}`,
    ruleStep: {
      id: 'rule',
      title: `Exterior Angle Theorem: the exterior angle equals ${name(0)} + ${name(2)}, the two angles away from it`,
      eq: `${typedM(okExt.text)} = ${typedM(term(typed[0]))} + ${typedM(term(typed[2]))}`,
      lesson: 'total',
    },
  });
  const pairSetup = (): Setup => ({
    rule: 'pair',
    lhs: addPoly(X!, E[1]!),
    rhs: [ONE80],
    leftText: `${term(okExt.text)} + ${term(typed[1])}`,
    rightText: '180',
    ruleStep: { id: 'rule', title: `The exterior angle and ${name(1)} make a straight line: 180°`, eq: `${typedM(term(okExt.text))} + ${typedM(term(typed[1]))} = 180`, lesson: 'total' },
  });

  let x: Rational | undefined;
  let lin: Extract<LinEqResult, { kind: 'one' }> | null = null;
  const at = (p: Poly | null) => (p ? evalPolyExact(p, x ?? Rational.of(0)) : null);

  if (variable) {
    if (mode === 'sum') setup = sumSetup();
    else if (has(X) && has(E[0]) && has(E[2])) setup = extSetup();
    else if (has(X) && has(E[1])) setup = pairSetup();
    else if (E.every(has)) setup = sumSetup();
    else return { kind: 'error', message: `Give the exterior angle and the two angles away from it (at ${v[0]} and ${v[2]}), or the exterior angle and ${name(1)} beside it.`, field: !has(X) ? 'ext' : !has(E[0]) ? 'ang1' : 'ang3' };
    const r = solveLinearEq({ left: setup.lhs, right: setup.rhs, variable, leftText: setup.leftText, rightText: setup.rightText });
    if (r.kind === 'error') return { kind: 'error', message: r.message };
    if (r.kind !== 'one') return { kind: 'error', message: `The ${variable}'s cancel out, so ${r.kind === 'none' ? `no value of ${variable} works` : `${variable} could be anything`}. Check the expressions.` };
    lin = r;
    x = r.x;
    steps.push(setup.ruleStep, ...r.steps.filter((s) => s.id !== 'check'));
  }

  // ── Every angle we can know ──
  const angles = E.map(at) as Tri<Rational | null>;
  let ext = at(X);
  let asked: Extract<TriAngleResult, { kind: 'ok' }>['asked'];
  let rule: 'sum' | 'exterior' | 'pair' = setup?.rule ?? 'sum';
  const fill = () => {
    // The third angle from the other two; the exterior from its remote pair or its neighbour, and back.
    const known = angles.filter(Boolean).length;
    if (known === 2) {
      const i = angles.findIndex((a) => !a);
      angles[i] = ONE80.sub(angles.reduce<Rational>((t, a) => (a ? t.add(a) : t), Rational.of(0)));
    }
    if (mode === 'exterior') {
      if (!ext && angles[0] && angles[2]) ext = angles[0].add(angles[2]);
      if (!ext && angles[1]) ext = ONE80.sub(angles[1]);
      if (ext && !angles[1]) angles[1] = ONE80.sub(ext);
      if (ext && angles[0] && !angles[2]) angles[2] = ext.sub(angles[0]);
      if (ext && angles[2] && !angles[0]) angles[0] = ext.sub(angles[2]);
    }
  };

  if (variable) {
    asked = { kind: 'x' };
    fill();
  } else {
    // No x: one angle to find.
    const blanks = [0, 1, 2].filter((i) => !E[i]);
    if (mode === 'sum') {
      if (blanks.length > 1) return { kind: 'error', message: 'Give two of the angles to find the third (or all three, with x in them).', field: `ang${blanks[0] + 1}` };
      if (!blanks.length) {
        const total = angles.reduce<Rational>((t, a) => t.add(a!), Rational.of(0));
        if (!total.equals(ONE80)) return { kind: 'error', message: `These add up to ${degP(total)}, not 180°, so they can't be the angles of one triangle.`, field: 'ang3' };
        asked = { kind: 'check' };
        steps.push({ id: 'rule', title: 'The three angles of a triangle add up to 180°', eq: `${angles.map((a) => fmtR(a!)).join(' + ')} = 180`, note: 'They do, so these can be the angles of a triangle.', lesson: 'total' });
      } else {
        const i = blanks[0];
        const [p, q] = [0, 1, 2].filter((k) => k !== i);
        const known = angles[p]!.add(angles[q]!);
        asked = { kind: 'angle', i };
        steps.push(
          { id: 'rule', title: 'The three angles of a triangle add up to 180°', eq: `m${name(0)} + m${name(1)} + m${name(2)} = 180°`, lesson: 'total' },
          { id: 'known', title: 'Add the two you know', eq: `${fmtR(angles[p]!)} + ${fmtR(angles[q]!)} = ${fmtR(known)}`, lesson: 'known' },
          { id: 'missing', title: 'Take that from 180°', eq: `m${name(i)} = 180 - ${fmtR(known)} = ${deg(ONE80.sub(known))}`, lesson: 'missing' },
        );
        angles[i] = ONE80.sub(known);
      }
    } else {
      // Exterior: the one blank among ∠0, ∠2 and the exterior, or ∠1 beside a known exterior.
      // The angle beside it is enough for the exterior angle on its own (a straight line).
      const want = !X && E[1] ? ['ext'] : [...(!X ? ['ext'] : []), ...blanks.filter((i) => i !== 1).map((i) => `ang${i + 1}`)];
      if (want.length > 1) return { kind: 'error', message: `Leave just one blank to find: the exterior angle, or ${name(0)} or ${name(2)}.`, field: want[0] };
      if (!want.length && blanks.includes(1) && X) {
        asked = { kind: 'angle', i: 1 };
        rule = 'pair';
        angles[1] = ONE80.sub(ext!);
        steps.push({ id: 'rule', title: `The exterior angle and ${name(1)} make a straight line: 180°`, eq: `m${name(1)} = 180 - ${fmtR(ext!)} = ${deg(angles[1])}`, lesson: 'total' });
      } else if (!want.length) {
        const sum = angles[0]!.add(angles[2]!);
        if (!sum.equals(ext!)) return { kind: 'error', message: `${name(0)} + ${name(2)} is ${degP(sum)}, but the exterior angle is ${degP(ext!)}. They should match.`, field: 'ext' };
        asked = { kind: 'check' };
        rule = 'exterior';
        steps.push({ id: 'rule', title: 'Exterior Angle Theorem: the exterior angle equals the two angles away from it', eq: `${fmtR(angles[0]!)} + ${fmtR(angles[2]!)} = ${fmtR(ext!)}`, note: 'It checks.', lesson: 'total' });
      } else if (want[0] === 'ext') {
        if (angles[0] && angles[2]) {
          ext = angles[0].add(angles[2]);
          rule = 'exterior';
          steps.push({ id: 'rule', title: `Exterior Angle Theorem: the exterior angle equals ${name(0)} + ${name(2)}`, eq: `${fmtR(angles[0])} + ${fmtR(angles[2])} = ${deg(ext)}`, lesson: 'total' });
        } else if (angles[1]) {
          ext = ONE80.sub(angles[1]);
          rule = 'pair';
          steps.push({ id: 'rule', title: `The exterior angle and ${name(1)} make a straight line: 180°`, eq: `180 - ${fmtR(angles[1])} = ${deg(ext)}`, lesson: 'total' });
        } else return { kind: 'error', message: `Give the two angles away from it (at ${v[0]} and ${v[2]}), or ${name(1)} beside it.`, field: 'ang1' };
        asked = { kind: 'ext' };
      } else {
        const i = want[0] === 'ang1' ? 0 : 2;
        const other = i === 0 ? 2 : 0;
        if (!angles[other]) return { kind: 'error', message: `Give the other angle away from the exterior one (at ${v[other]}).`, field: `ang${other + 1}` };
        angles[i] = ext!.sub(angles[other]!);
        rule = 'exterior';
        asked = { kind: 'angle', i };
        steps.push(
          { id: 'rule', title: `Exterior Angle Theorem: the exterior angle equals ${name(0)} + ${name(2)}`, eq: `${fmtR(ext!)} = ${i === 0 ? `m${name(0)} + ${fmtR(angles[2]!)}` : `${fmtR(angles[0]!)} + m${name(2)}`}`, lesson: 'total' },
          { id: 'missing', title: `Subtract the angle you know`, eq: `m${name(i)} = ${fmtR(ext!)} - ${fmtR(angles[other]!)} = ${deg(angles[i]!)}`, lesson: 'missing' },
        );
      }
    }
    fill();
  }

  // ── Sense checks: every angle a real angle ──
  const bad = angles.findIndex((a) => a && (a.sign() <= 0 || a.sub(ONE80).sign() >= 0));
  if (bad >= 0) return { kind: 'error', message: `That makes m${name(bad)} = ${degP(angles[bad]!)}, which can't be an angle in a triangle. Check the numbers${variable ? ' and expressions' : ''}.`, field: `ang${bad + 1}` };
  if (ext && (ext.sign() <= 0 || ext.sub(ONE80).sign() >= 0)) return { kind: 'error', message: `That makes the exterior angle ${degP(ext)}, which can't be right. Check the numbers.`, field: 'ext' };

  // ── With x: each angle, then the check ──
  if (variable && x) {
    const shown = [0, 1, 2].filter((i) => E[i]).map((i) => `m${name(i)} = ${E[i]!.length > 1 && !coef(E[i]!, 1).isZero() && typed[i].trim() !== variable ? `${typedM(typed[i]).replace(new RegExp(variable, 'g'), `(${fmtR(x!)})`)} = ` : ''}${deg(angles[i]!)}`);
    if (X) shown.push(`"exterior" = ${coef(X, 1).isZero() ? '' : `${typedM(okExt.text).replace(new RegExp(variable, 'g'), `(${fmtR(x)})`)} = `}${deg(ext!)}`);
    steps.push({ id: 'each', title: `Put ${variable} = ${fmtR(x)} back into each angle`, eq: shown.join(',  '), lesson: 'angle' });
    const check =
      setup!.rule === 'sum'
        ? `${angles.map((a) => fmtR(a!)).join(' + ')} = 180`
        : setup!.rule === 'exterior'
          ? `${fmtR(angles[0]!)} + ${fmtR(angles[2]!)} = ${fmtR(ext!)}`
          : `${fmtR(ext!)} + ${fmtR(angles[1]!)} = 180`;
    steps.push({ id: 'check', title: 'Check', eq: check, note: setup!.rule === 'sum' ? 'The three angles make 180°.' : setup!.rule === 'exterior' ? 'The two remote angles add up to the exterior one.' : 'They make a straight line.' });
  }

  const value = asked.kind === 'x' ? x! : asked.kind === 'ext' ? ext! : asked.kind === 'angle' ? angles[asked.i]! : ONE80;
  const answer =
    asked.kind === 'x' ? `${variable} = ${fmtR(value)}` : asked.kind === 'ext' ? `"exterior angle" = ${deg(value)}` : asked.kind === 'angle' ? `m${name(asked.i)} = ${deg(value)}` : '"Yes: they add up right"';
  const answerPlain =
    asked.kind === 'x' ? `${variable} = ${plainR(value)}` : asked.kind === 'ext' ? `exterior angle = ${degP(value)}` : asked.kind === 'angle' ? `m${name(asked.i)} = ${degP(value)}` : 'They check out';
  const withX = E.map((e) => !!e && degree(e) === 1) as Tri<boolean>;
  return { kind: 'ok', mode, v, variable, x, angles, ext, asked, rule, lin, typed, typedExt: okExt.text, withX, steps, value, answer, answerPlain };
}

/** Angles to draw the triangle with: the real ones when they're known, otherwise a friendly shape. */
export function figureAngles(inputs: Inputs): Tri<number> {
  const r = solveTriangleAngles(inputs);
  if (r.kind === 'ok' && r.angles.every(Boolean)) {
    const a = r.angles.map((x) => Math.max(14, x!.toNumber()));
    const t = a[0] + a[1] + a[2];
    return a.map((x) => (x * 180) / t) as Tri<number>;
  }
  return [58, 64, 58];
}

// ─── Lesson ─────────────────────────────────────────────────────────

function exact(raw: string, want: Rational): CheckResult {
  if (want.isInteger()) {
    const a = parseAnswer(raw.replace(/°/g, ''));
    if (!a || a.kind !== 'value') return { ok: false, feedback: 'Type a number, like 70.' };
    return a.v.equals(want) ? { ok: true } : { ok: false, feedback: 'Not quite. Check the arithmetic.' };
  }
  return numberFeedback(checkNumber(raw.replace(/°/g, ''), want.toNumber(), { places: 1 }));
}

export function buildTriangleAnglesLesson(r: Extract<TriAngleResult, { kind: 'ok' }>): LessonDecision[] {
  const { v, rule } = r;
  const name = (i: number) => `∠${v[i]}`;
  const out: LessonDecision[] = [];
  if (rule === 'sum')
    out.push({
      id: 'total',
      teach: 'Tear the three corners off any paper triangle and line them up: they always make a straight line. That is the **Triangle Angle Sum Theorem**.',
      why: 'A straight line is 180°, so the three angles of every triangle add up to 180°.',
      prompt: 'The three angles of any triangle add up to how many degrees?',
      input: { kind: 'number', label: 'degrees' },
      check: (raw) => (exact(raw, ONE80).ok ? { ok: true } : { ok: false, feedback: 'Think of the three corners lined up: they make a straight line.' }),
      hints: ['The corners make a straight line together.', 'A straight angle is 180°.'],
      after: r.steps[0].eq,
      answer: '180',
    });
  else if (rule === 'exterior')
    out.push({
      id: 'total',
      teach: `The exterior angle at ${v[1]} sits between the side ${v[1]}${v[2]} and the base carried on past ${v[1]}. With ${name(1)}, it makes a straight line, and so does ${name(1)} with the other two angles. So the exterior angle is the same as the two angles **away** from it: the **Exterior Angle Theorem**.`,
      why: `Both the exterior angle and ${name(0)} + ${name(2)} are what ${name(1)} leaves of 180°, so they're equal.`,
      prompt: `How does the exterior angle at ${v[1]} relate to the angles at ${v[0]} and ${v[2]}?`,
      input: {
        kind: 'choice',
        options: [
          { id: 'sum', label: `It equals ${name(0)} + ${name(2)}` },
          { id: 'rest', label: `It equals 180° − (${name(0)} + ${name(2)})` },
          { id: 'same', label: `It equals ${name(1)}` },
        ],
      },
      check: (id) => (id === 'sum' ? { ok: true } : { ok: false, feedback: id === 'same' ? `${name(1)} is beside it: together they make 180°, not a match.` : `That's ${name(1)}, the angle inside, next to it.` }),
      hints: [`The exterior angle and ${name(1)} make 180°; so do all three inside angles.`, `Take ${name(1)} away from both: what's left on each side?`],
      after: r.steps[0].eq,
      answer: 'sum',
    });
  else
    out.push({
      id: 'total',
      teach: `The exterior angle and ${name(1)} sit side by side on a straight line.`,
      why: 'Angles that make a straight line add up to 180°.',
      prompt: `The exterior angle and ${name(1)} together make how many degrees?`,
      input: { kind: 'number', label: 'degrees' },
      check: (raw) => (exact(raw, ONE80).ok ? { ok: true } : { ok: false, feedback: 'They make a straight line.' }),
      hints: ['They make a straight line.', 'A straight angle is 180°.'],
      after: r.steps[0].eq,
      answer: '180',
    });

  if (r.lin) {
    // The algebra, taught the same way as the equation solver.
    out.push(...buildLinearEqLesson(r.lin));
    const show = [0, 1, 2].filter((i) => r.angles[i] && r.withX[i]);
    const i = show.sort((a, b) => r.angles[b]!.sub(r.angles[a]!).sign())[0];
    if (i !== undefined && r.x)
      out.push({
        id: 'angle',
        teach: `${r.variable} is a step on the way: put it back into the angles.`,
        why: `${r.typed[i]} with ${r.variable} = ${plainR(r.x)} is ${degP(r.angles[i]!)}.`,
        prompt: `Now put ${r.variable} = ${plainR(r.x)} back in. What is m${name(i)} = ${r.typed[i]}?`,
        input: { kind: 'number', label: `m${name(i)}` },
        helper: 'calculator',
        calc: r.typed[i].replace(new RegExp(r.variable!, 'g'), `×${calcNum(r.x)}`).replace(/^×/, '').replace(/(\d)×/, '$1 × '),
        check: (raw) => exact(raw, r.angles[i]!),
        hints: [`Replace ${r.variable} with ${plainR(r.x)}.`, `${r.typed[i].replace(new RegExp(r.variable!, 'g'), `(${plainR(r.x)})`)}`],
        after: `m${name(i)} = ${deg(r.angles[i]!)}`,
        answer: r.angles[i]!.toString(),
        optional: true,
      });
    return out;
  }

  if (r.asked.kind === 'angle' || r.asked.kind === 'ext') {
    const target = r.value;
    const known = r.steps.find((s) => s.id === 'known');
    if (known) {
      const i = (r.asked as { i: number }).i;
      const [p, q] = [0, 1, 2].filter((k) => k !== i);
      const sum = r.angles[p]!.add(r.angles[q]!);
      out.push({
        id: 'known',
        teach: 'Start with the two angles you have.',
        why: `${plainR(r.angles[p]!)} + ${plainR(r.angles[q]!)} = ${plainR(sum)}.`,
        prompt: `What do m${name(p)} and m${name(q)} add up to?`,
        input: { kind: 'number', label: 'degrees' },
        helper: 'calculator',
        calc: `${calcNum(r.angles[p]!)} + ${calcNum(r.angles[q]!)}`,
        check: (raw) => exact(raw, sum),
        hints: ['Add them.', `${plainR(r.angles[p]!)} + ${plainR(r.angles[q]!)}`],
        after: known.eq,
        answer: sum.toString(),
      });
    }
    const last = r.steps[r.steps.length - 1];
    out.push({
      id: 'missing',
      teach: r.rule === 'sum' ? 'Whatever the two leave of 180° is the third angle.' : r.rule === 'pair' ? 'Whatever is left of 180° on the straight line is the other angle.' : 'The exterior angle is the two remote angles together.',
      why: `So it's ${degP(target)}.`,
      prompt: r.asked.kind === 'ext' ? 'What is the exterior angle?' : `What is m${name((r.asked as { i: number }).i)}?`,
      input: { kind: 'number', label: 'degrees' },
      check: (raw) => exact(raw, target),
      hints: [r.rule === 'sum' ? 'Take the two you know from 180.' : r.rule === 'pair' ? 'Take the angle you know from 180.' : 'Add (or subtract) using the theorem.', `${plainR(target)}`],
      after: last.eq,
      answer: target.toString(),
    });
  }
  return out;
}

export const triAngleSummary = (r: Extract<TriAngleResult, { kind: 'ok' }>): { label: string; value: Markup }[] => {
  const name = (i: number) => `∠${r.v[i]}`;
  const out: { label: string; value: Markup }[] = [];
  if (r.x && r.asked.kind === 'x') out.push({ label: 'Angles', value: r.angles.map((a, i) => (a ? `m${name(i)} = ${deg(a)}` : '')).filter(Boolean).join(',  ') });
  if (r.ext && r.asked.kind !== 'ext') out.push({ label: 'Exterior angle', value: deg(r.ext) });
  if (r.asked.kind !== 'x' && r.angles.every(Boolean)) out.push({ label: 'All three', value: r.angles.map((a, i) => `m${name(i)} = ${deg(a!)}`).join(',  ') });
  return out;
};

