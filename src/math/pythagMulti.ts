import { Rational } from './rational';
import { fmtR, type Markup } from './markup';
import { checkNumber, fmtSurd, isRationalSurd, plainR, round, sqrtRational, surdPlain, surdValue, type Surd } from './surd';
import { numberFeedback } from './geometry';
import { calcNum } from './calcExpr';
import { KHAN } from '../data/khan';
import type { Step } from './steps';
import type { LessonDecision } from './lessons';
import type { LessonGuide } from './teaching';

/*
 * Multi-step Pythagorean problems: two right triangles that share a side (a
 * rectangle cut by its diagonal is one of these too), and a right trapezoid,
 * where a dropped perpendicular cuts off the right triangle. Every value stays
 * exact through both steps: the second triangle only ever needs the shared
 * side squared, which is rational even when the side itself is √181.
 */

export const PY_MODES = ['one', 'two', 'trap'] as const;
export const PY_LINKS = ['', 'a', 'b', 'c'] as const;
export const PY_FORMS = ['', 'radical', 'tenth'] as const;
export type PyMode = (typeof PY_MODES)[number];
export type PyForm = (typeof PY_FORMS)[number];
export type Role = 'leg' | 'hyp';

/** Every pythag input, blank: one triangle (a, b, c), the second triangle (a2, b2, c2, link), a right trapezoid (h1, h2, w, s). */
export const PYTHAG_EMPTY: Record<string, string> = { mode: 'one', form: '', a: '', b: '', c: '', a2: '', b2: '', c2: '', link: '', h1: '', h2: '', w: '', s: '' };

/** Saved windows from before modes existed have no mode: they're one triangle. */
export const pyMode = (inputs: Record<string, string | undefined>): PyMode => (inputs.mode === 'two' || inputs.mode === 'trap' ? inputs.mode : 'one');
export const pyForm = (inputs: Record<string, string | undefined>): PyForm => (inputs.form === 'radical' || inputs.form === 'tenth' ? inputs.form : '');

/** The answer as the problem asks for it: simplest radical form, the nearest tenth, or (by default) exact and ≈ 2 places. */
export function formatAnswer(name: string, value: Surd, form: PyForm): { answer: Markup; answerPlain: string } {
  const exact = fmtSurd(value);
  const dec = surdValue(value);
  const rational = isRationalSurd(value);
  if (form === 'radical' || (rational && form !== 'tenth')) return { answer: `${name} = ${exact}`, answerPlain: `${name} = ${surdPlain(value)}` };
  if (form === 'tenth') {
    const tenth = round(dec, 1).replace('−', '-');
    const same = Math.abs(Number(tenth) - dec) < 1e-9;
    return { answer: `${name} ${same ? '=' : '≈'} ${tenth}`, answerPlain: `${name} ${same ? '=' : '≈'} ${round(dec, 1)}` };
  }
  return { answer: `${name} = ${exact} ≈ ${round(dec, 2).replace('−', '-')}`, answerPlain: `${name} = ${surdPlain(value)} ≈ ${round(dec, 2)}` };
}

// ─── One right triangle, on squares ─────────────────────────────────

interface Known {
  /** How the side is written: 8, or √181 when it came out of an earlier step. */
  text: Markup;
  sq: Rational;
  role: Role;
  /** The side itself, when it's a plain number (not a root). */
  r?: Rational;
}

const knownR = (r: Rational, role: Role): Known => ({ text: fmtR(r), sq: r.mul(r), role, r });
const knownS = (s: Surd, sq: Rational, role: Role): Known => ({ text: fmtSurd(s), sq, role });
/** "8^2", or "(√{181})^2" for a root. */
const sqText = (k: Known) => (/√/.test(k.text) ? `(${k.text})^2` : `${k.text}^2`);

export interface Stage {
  kind: 'stage';
  /** Which step this is, for lesson ids ("t1", "t2"). */
  tag: string;
  /** What it calls the side it finds: s for the shared side, x for the answer. */
  find: string;
  role: Role;
  known: [Known, Known];
  squared: Rational;
  value: Surd;
  decimal: number;
}

type Fail = { kind: 'error'; message: string; field?: string };

function stage(tag: string, find: string, role: Role, known: [Known, Known], where: string, field?: string): Stage | Fail {
  let squared: Rational;
  if (role === 'hyp') {
    if (known.some((k) => k.role === 'hyp')) return { kind: 'error', message: `${where} can only have one hypotenuse.`, field };
    squared = known[0].sq.add(known[1].sq);
  } else {
    const hyp = known.find((k) => k.role === 'hyp');
    const leg = known.find((k) => k.role === 'leg');
    if (!hyp || !leg) return { kind: 'error', message: `${where} needs its hypotenuse to find a leg.`, field };
    squared = hyp.sq.sub(leg.sq);
    if (squared.sign() <= 0) return { kind: 'error', message: `In ${where.toLowerCase()}, the hypotenuse has to be the longest side, longer than the leg.`, field };
  }
  const value = sqrtRational(squared);
  return { kind: 'stage', tag, find, role, known, squared, value, decimal: surdValue(value) };
}

function stageSteps(st: Stage, where: string): Step[] {
  const [k0, k1] = st.known;
  const hyp = st.known.find((k) => k.role === 'hyp');
  const leg = st.known.find((k) => k.role === 'leg')!;
  const steps: Step[] = [];
  if (st.role === 'hyp') {
    steps.push({
      id: `${st.tag}-square`,
      title: `${where}: both legs are known, so add their squares`,
      eq: `${st.find}^2 = ${sqText(k0)} + ${sqText(k1)} = ${fmtR(k0.sq)} + ${fmtR(k1.sq)} = ${fmtR(st.squared)}`,
      lesson: `${st.tag}-square`,
    });
  } else {
    steps.push({
      id: `${st.tag}-square`,
      title: `${where}: the hypotenuse is known, so subtract the leg’s square from it`,
      eq: `${st.find}^2 = ${sqText(hyp!)} - ${sqText(leg)} = ${fmtR(hyp!.sq)} - ${fmtR(leg.sq)} = ${fmtR(st.squared)}`,
      lesson: `${st.tag}-square`,
    });
  }
  steps.push({
    id: `${st.tag}-root`,
    title: 'Take the square root',
    eq: `${st.find} = √{${fmtR(st.squared)}} = ${fmtSurd(st.value)}${isRationalSurd(st.value) ? '' : ` ≈ ${round(st.decimal, 2).replace('−', '-')}`}`,
    note: !isRationalSurd(st.value) && st.value.c.isInteger() && st.value.c.n > 1n ? `√${plainR(st.squared)} = √(${st.value.c.n * st.value.c.n} × ${st.value.r}) = ${surdPlain(st.value)}.` : undefined,
    lesson: `${st.tag}-root`,
  });
  return steps;
}

// ─── Reading the boxes ──────────────────────────────────────────────

const blank = (t: string | undefined) => {
  const v = (t ?? '').trim();
  return !v || v === '?' || v.toLowerCase() === 'x';
};

function side(inputs: Record<string, string>, k: string, name: string): { r: Rational | null } | Fail {
  if (blank(inputs[k])) return { r: null };
  const r = Rational.parse(inputs[k].trim());
  if (!r) return { kind: 'error', message: `${name} should be a number, like 5 or 2.5.`, field: k };
  if (r.sign() <= 0) return { kind: 'error', message: 'Side lengths have to be positive.', field: k };
  return { r };
}

const SIDE_NAME: Record<string, string> = { a: 'leg a', b: 'leg b', c: 'the hypotenuse c' };
const roleOf = (k: string): Role => (k.startsWith('c') ? 'hyp' : 'leg');

// ─── Results ────────────────────────────────────────────────────────

export type MultiResult =
  | {
      kind: 'two';
      stages: [Stage, Stage];
      /** Triangle 1's side that is shared ('a' | 'b' | 'c'), and where it sits in triangle 2. */
      shared: string;
      link: string;
      /** Triangle 2's side that is x. */
      x: string;
      steps: Step[];
      answer: Markup;
      answerPlain: string;
      label: string;
    }
  | {
      kind: 'trap';
      stages: [Stage];
      gap: Rational;
      /** The side asked for: s (slanted) or w (width). */
      x: 'w' | 's';
      steps: Step[];
      answer: Markup;
      answerPlain: string;
      label: string;
    }
  | Fail;

export function solvePythagMulti(inputs: Record<string, string>): MultiResult {
  const form = pyForm(inputs);
  return pyMode(inputs) === 'trap' ? solveTrap(inputs, form) : solveTwo(inputs, form);
}

function solveTwo(inputs: Record<string, string>, form: PyForm): MultiResult {
  const t1: Record<string, Rational> = {};
  for (const k of ['a', 'b', 'c']) {
    const r = side(inputs, k, `Triangle 1’s ${SIDE_NAME[k]}`);
    if ('kind' in r) return r;
    if (r.r) t1[k] = r.r;
  }
  const given1 = Object.keys(t1);
  if (given1.length === 3) return { kind: 'error', message: 'Leave the side the two triangles share blank in triangle 1: that’s the one to find first.', field: 'c' };
  if (given1.length < 2) return { kind: 'error', message: 'Triangle 1 needs two sides, with the shared side left blank.', field: ['a', 'b', 'c'].find((k) => !t1[k]) };
  const shared = ['a', 'b', 'c'].find((k) => !t1[k])!;

  const link = inputs.link;
  if (link !== 'a' && link !== 'b' && link !== 'c') return { kind: 'error', message: 'Pick which side of triangle 2 is the one it shares with triangle 1.', field: 'link' };
  const linkKey = `${link}2`;
  if (!blank(inputs[linkKey])) return { kind: 'error', message: 'That’s the shared side: leave it blank, since it comes from triangle 1.', field: linkKey };
  const t2: Record<string, Rational | null> = {};
  for (const k of ['a2', 'b2', 'c2'].filter((k) => k !== linkKey)) {
    const r = side(inputs, k, `Triangle 2’s ${SIDE_NAME[k[0]]}`);
    if ('kind' in r) return r;
    t2[k] = r.r;
  }
  const others = Object.keys(t2);
  const givenKey = others.find((k) => t2[k]);
  const xKey = others.find((k) => !t2[k]);
  if (!givenKey) return { kind: 'error', message: 'Triangle 2 needs one more side besides the shared one.', field: others[0] };
  if (!xKey) return { kind: 'error', message: 'Leave the side you want blank in triangle 2.', field: others[1] };

  const known1 = given1.map((k) => knownR(t1[k], roleOf(k))) as [Known, Known];
  const s1 = stage('t1', 's', roleOf(shared), known1, 'Triangle 1', 'c');
  if (s1.kind === 'error') return s1;
  const known2: [Known, Known] = [knownS(s1.value, s1.squared, roleOf(link)), knownR(t2[givenKey]!, roleOf(givenKey))];
  const s2 = stage('t2', 'x', roleOf(xKey), known2, 'Triangle 2', givenKey);
  if (s2.kind === 'error') return s2;

  const steps: Step[] = [
    { id: 'formula', title: 'Two right triangles share a side, s. Find s in triangle 1, then use it in triangle 2', eq: 'a^2 + b^2 = c^2', lesson: 't1-which' },
    ...stageSteps(s1, 'Triangle 1'),
    {
      id: 'carry',
      title: `In triangle 2, s is ${link === 'c' ? 'the hypotenuse' : 'a leg'}. Keep it exact: triangle 2 only needs s², which is ${plainR(s1.squared)}`,
      eq: `s^2 = ${fmtR(s1.squared)}`,
      lesson: 'link',
    },
    ...stageSteps(s2, 'Triangle 2'),
  ];
  const fmt = formatAnswer('x', s2.value, form);
  const label = `triangle 1: ${given1.map((k) => `${k} = ${plainR(t1[k])}`).join(', ')}; triangle 2: s is ${link === 'c' ? 'the hypotenuse' : 'a leg'}, ${givenKey[0]} = ${plainR(t2[givenKey]!)}`;
  return { kind: 'two', stages: [s1, s2], shared, link, x: xKey[0], steps, ...fmt, label };
}

function solveTrap(inputs: Record<string, string>, form: PyForm): MultiResult {
  const v: Record<string, Rational | null> = {};
  const NAMES: Record<string, string> = { h1: 'The first parallel side', h2: 'The second parallel side', w: 'The width', s: 'The slanted side' };
  for (const k of ['h1', 'h2', 'w', 's']) {
    const r = side(inputs, k, NAMES[k]);
    if ('kind' in r) return r;
    v[k] = r.r;
  }
  const blanks = ['h1', 'h2', 'w', 's'].filter((k) => !v[k]);
  if (blanks.length === 0) return { kind: 'error', message: 'Leave the side you want blank.', field: 's' };
  if (blanks.length > 1) return { kind: 'error', message: 'Fill in three of the four sides and leave the one you want blank.', field: blanks[0] };
  if (blanks[0] === 'h1' || blanks[0] === 'h2') return { kind: 'error', message: 'This finds the slanted side or the width. Fill in both parallel sides.', field: blanks[0] };
  const x = blanks[0] as 'w' | 's';
  const gap = v.h1!.sub(v.h2!).abs();
  if (gap.isZero()) return { kind: 'error', message: 'The parallel sides are the same length, so the shape is a rectangle with no slanted side.', field: 'h2' };
  const [hi, lo] = v.h1!.sub(v.h2!).sign() > 0 ? [v.h1!, v.h2!] : [v.h2!, v.h1!];

  const st = x === 's' ? stage('t1', 'x', 'hyp', [knownR(v.w!, 'leg'), knownR(gap, 'leg')], 'The triangle') : stage('t1', 'x', 'leg', [knownR(v.s!, 'hyp'), knownR(gap, 'leg')], 'The triangle', 's');
  if (st.kind === 'error') return st.field === 's' ? { ...st, message: 'The slanted side has to be longer than the gap between the parallel sides.' } : st;
  const steps: Step[] = [
    {
      id: 'gap',
      title: 'Draw a line straight across from the shorter parallel side. It cuts off a right triangle whose short leg is the difference of the parallel sides',
      eq: `gap = ${fmtR(hi)} - ${fmtR(lo)} = ${fmtR(gap)}`,
      lesson: 'gap',
    },
    {
      id: 'legs',
      title: x === 's' ? 'Its legs are the width and the gap; the slanted side is its hypotenuse' : 'Its hypotenuse is the slanted side and one leg is the gap; the other leg is the width',
      eq: x === 's' ? `legs ${fmtR(v.w!)} and ${fmtR(gap)}` : `hypotenuse ${fmtR(v.s!)}, leg ${fmtR(gap)}`,
      lesson: 't1-which',
    },
    ...stageSteps(st, 'The triangle'),
  ];
  const fmt = formatAnswer('x', st.value, form);
  const label = `right trapezoid: parallel sides ${plainR(v.h1!)} and ${plainR(v.h2!)}, ${x === 's' ? `width ${plainR(v.w!)}` : `slanted side ${plainR(v.s!)}`}`;
  return { kind: 'trap', stages: [st], gap, x, steps, ...fmt, label };
}

// ─── Lessons ────────────────────────────────────────────────────────

function stageDecisions(st: Stage, where: string, places: number | undefined): LessonDecision[] {
  const hyp = st.known.find((k) => k.role === 'hyp');
  const leg = st.known.find((k) => k.role === 'leg')!;
  const add = st.role === 'hyp';
  const [k0, k1] = st.known;
  const sqEq = add ? `${st.find}^2 = ${sqText(k0)} + ${sqText(k1)}` : `${st.find}^2 = ${sqText(hyp!)} - ${sqText(leg)}`;
  // A root squared is the number under it, so the calculator just gets that.
  const calcSide = (k: Known) => (k.r ? `${calcNum(k.r)}²` : calcNum(k.sq));
  return [
    {
      id: `${st.tag}-which`,
      teach: `In ${where.toLowerCase()}, the two sides that make the right angle are the **legs**, and the side across from it is the **hypotenuse**.`,
      why: add ? `Both legs are known, so ${st.find} is the hypotenuse: add the squares.` : `The hypotenuse is known, so ${st.find} is a leg: subtract the squares.`,
      answer: add ? 'hyp' : 'leg',
      prompt: `In ${where.toLowerCase()}, is $${st.find}$ a **leg** or the **hypotenuse**?`,
      input: { kind: 'choice', options: [{ id: 'hyp', label: 'The hypotenuse: add the squares' }, { id: 'leg', label: 'A leg: subtract the squares' }] },
      hints: ['The hypotenuse is across from the square corner, and it’s always the longest side.'],
      after: sqEq,
      check: (id) => (id === (add ? 'hyp' : 'leg') ? { ok: true } : { ok: false, feedback: add ? 'Both legs are given here, so the missing side is the hypotenuse.' : 'The hypotenuse is given here, so the missing side is a leg.' }),
    },
    {
      id: `${st.tag}-square`,
      teach: 'Square each known side, then add or subtract.' + (k0.text.includes('√') || k1.text.includes('√') ? ' A square root squared is just the number under it.' : ''),
      why: add ? `${plainR(k0.sq)} + ${plainR(k1.sq)} = ${plainR(st.squared)}.` : `${plainR(hyp!.sq)} − ${plainR(leg.sq)} = ${plainR(st.squared)}.`,
      answer: st.squared.toString(),
      prompt: `What does $${st.find}^2$ come out to?`,
      context: sqEq,
      input: { kind: 'number', label: `${st.find}²` },
      helper: 'calculator',
      calc: add ? `${calcSide(k0)} + ${calcSide(k1)}` : `${calcSide(hyp!)} − ${calcSide(leg)}`,
      hints: ['Square each number first, then add or subtract.'],
      after: `${st.find}^2 = ${fmtR(st.squared)}`,
      check: (raw) => {
        const v = checkNumber(raw, st.squared.toNumber());
        if (v === 'exact') return { ok: true };
        return numberFeedback(v === 'rounded' ? 'wrong' : v, 'Square each side, then combine.');
      },
    },
    {
      id: `${st.tag}-root`,
      teach: `Undo the square with a square root.${st.find === 's' ? ' Keep it exact if it isn’t a whole number: the next triangle only needs s².' : ''}`,
      why: `${st.find} = √${plainR(st.squared)}${isRationalSurd(st.value) ? ` = ${plainR(st.value.c)}` : ` = ${surdPlain(st.value)} ≈ ${round(st.decimal, 2)}`}.`,
      answer: isRationalSurd(st.value) ? fmtR(st.value.c) : round(st.decimal, places ?? 2),
      prompt: `What is $${st.find}$? (An exact root like 5√2 or a decimal both count.)`,
      context: `${st.find}^2 = ${fmtR(st.squared)}`,
      input: { kind: 'number', label: st.find },
      helper: 'calculator',
      calc: `√(${calcNum(st.squared)})`,
      hints: [`Take √${plainR(st.squared)}.`],
      after: `${st.find} = ${fmtSurd(st.value)}`,
      check: (raw) => {
        if (checkNumber(raw, st.squared.toNumber()) === 'exact' && !st.squared.equals(Rational.ONE)) return { ok: false, feedback: 'That’s still squared. Take the square root.' };
        return numberFeedback(checkNumber(raw, st.decimal, { places: places ?? 2 }));
      },
    },
  ];
}

export function buildPythagMultiLesson(r: Exclude<MultiResult, Fail>, form: PyForm): LessonDecision[] {
  const places = form === 'tenth' ? 1 : undefined;
  if (r.kind === 'trap') {
    const st = r.stages[0];
    return [
      {
        id: 'gap',
        teach: 'A right trapezoid isn’t a triangle yet. Draw a line straight across from the end of the shorter parallel side: it cuts off a right triangle. Its short leg is how much longer one parallel side is than the other.',
        why: `The gap is ${plainR(r.gap)}.`,
        answer: r.gap.toString(),
        prompt: 'How long is the gap between the two parallel sides (the longer one minus the shorter one)?',
        input: { kind: 'number', label: 'gap' },
        helper: 'calculator',
        hints: ['Subtract the shorter parallel side from the longer one.'],
        after: `gap = ${fmtR(r.gap)}`,
        check: (raw) => numberFeedback(checkNumber(raw, r.gap.toNumber()) === 'exact' ? 'exact' : 'wrong', 'Subtract the shorter parallel side from the longer one.'),
      },
      ...stageDecisions(st, 'The triangle', places),
    ];
  }
  const [s1, s2] = r.stages;
  return [
    ...stageDecisions(s1, 'Triangle 1', undefined),
    {
      id: 'link',
      teach: 'Now move to triangle 2. The side you just found, s, is one of its sides too.',
      why: r.link === 'c' ? 'In triangle 2, s sits across from the right angle, so it’s the hypotenuse.' : 'In triangle 2, s touches the right angle, so it’s a leg.',
      answer: r.link === 'c' ? 'hyp' : 'leg',
      prompt: 'In triangle 2, is $s$ a **leg** or the **hypotenuse**?',
      input: { kind: 'choice', options: [{ id: 'leg', label: 'A leg' }, { id: 'hyp', label: 'The hypotenuse' }] },
      hints: ['Find triangle 2’s right angle. Does s touch it, or sit across from it?'],
      after: `s^2 = ${fmtR(s1.squared)}`,
      check: (id) => (id === (r.link === 'c' ? 'hyp' : 'leg') ? { ok: true } : { ok: false, feedback: r.link === 'c' ? 's is across from triangle 2’s right angle, so it’s the hypotenuse.' : 's touches triangle 2’s right angle, so it’s a leg.' }),
    },
    ...stageDecisions(s2, 'Triangle 2', places),
  ];
}

export function guidePythagMulti(r: Exclude<MultiResult, Fail>, form: PyForm): LessonGuide {
  const ask = form === 'radical' ? ' in simplest radical form' : form === 'tenth' ? ' to the nearest tenth' : '';
  const x = r.kind === 'two' ? r.stages[1] : r.stages[0];
  const xVal = round(x.decimal, 2);
  if (r.kind === 'trap') {
    return {
      goal: `Find the ${r.x === 's' ? 'slanted side' : 'width'} of a right trapezoid${ask}.`,
      idea: 'A right trapezoid hides a right triangle. Draw a line across from the shorter parallel side and it cuts one off: its legs are the width and the **gap** between the parallel sides, and its hypotenuse is the slanted side.',
      plan: ['Subtract the parallel sides to get the gap.', 'Use the gap and the other known side in $a^2 + b^2 = c^2$.', 'Take the square root.'],
      vocab: [
        { term: 'parallel sides', meaning: 'the two sides that run the same way, both at right angles to the width' },
        { term: 'gap', meaning: 'how much longer one parallel side is: the triangle’s short leg' },
      ],
      watch: ['The leg is the difference of the parallel sides, not either side itself.', 'The slanted side is the hypotenuse.'],
      check: `The ${r.x === 's' ? 'slanted side' : 'width'} (${xVal}) should be ${r.x === 's' ? 'longer than both the width and the gap' : 'shorter than the slanted side'}. It is.`,
      khan: KHAN.pythag,
    };
  }
  return {
    goal: `Find x using two right triangles that share a side${ask}.`,
    idea: 'When two right triangles share a side, one triangle usually has two known sides and the other has only one. Use $a^2 + b^2 = c^2$ on the first to find the **shared side**, then use it again on the second to find x.',
    plan: ['Find the shared side s in the triangle with two known sides.', 'Decide whether s is a leg or the hypotenuse of the other triangle.', 'Use the theorem again to find x.'],
    vocab: [
      { term: 'shared side', meaning: 'the side both triangles have, here called s' },
      { term: 'hypotenuse', meaning: 'the side across from a triangle’s right angle, always its longest' },
    ],
    watch: ['Don’t round s: the second triangle only needs s².', 'Each triangle has its own right angle and its own hypotenuse.'],
    check: `x (${xVal}) should be ${x.role === 'hyp' ? 'longer than both of triangle 2’s legs' : 'shorter than triangle 2’s hypotenuse'}. It is.`,
    khan: KHAN.pythag,
  };
}
