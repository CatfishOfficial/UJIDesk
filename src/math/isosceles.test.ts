import { describe, expect, it } from 'vitest';
import { buildIsoscelesLesson, ISO_EMPTY, ISO_MARKS, isoShape, solveIsosceles, type IsoResult } from './isosceles';
import { guideIsosceles } from './teaching';
import { similarProblem } from './similar';
import { detectProblem } from './detect';
import { TOPICS } from './challengeTopics';
import { rng } from './challenge';
import { checkGuess } from '../data/reader/check';
import { RECOGNIZABLE_TOOLS } from '../data/reader/tools';
import type { LessonDecision } from './lessons';

/** Every lesson step must accept its own canonical answer, and teach before and after. */
const selfConsistent = (ds: LessonDecision[]) => {
  expect(ds.length).toBeGreaterThan(0);
  for (const d of ds) {
    expect(d.check(d.answer).ok, `${d.id} rejects its own answer ${d.answer}`).toBe(true);
    expect(d.teach?.trim(), `${d.id} has no teaching text`).toBeTruthy();
    expect(d.why?.trim(), `${d.id} has no why text`).toBeTruthy();
    expect(`${d.teach} ${d.why} ${d.prompt} ${d.after}`).not.toMatch(/undefined|NaN|\[object|\$\{/);
    if (d.input.kind === 'choice') expect(d.input.options.map((o) => o.id)).toContain(d.answer);
  }
};

const ok = (inputs: Record<string, string>): IsoResult => {
  const r = solveIsosceles({ ...ISO_EMPTY, ...inputs });
  if (r.kind === 'error') throw new Error(`${JSON.stringify(inputs)}: ${r.message}`);
  return r;
};
const err = (inputs: Record<string, string>) => {
  const r = solveIsosceles({ ...ISO_EMPTY, ...inputs });
  if (r.kind !== 'error') throw new Error(`expected an error, got ${r.answerPlain}`);
  return r;
};

// The problem from the photo: ∠M and ∠O have matching arcs, MN = 23, MO = 32. Find NO.
const PHOTO = { marked: 'angles', tri: 'MNO', same: '∠M, ∠O', side3: '23', side2: '32', find: 'NO' };

describe('isosceles: the side across from a marked angle', () => {
  it('NO matches MN, and the base MO is left alone', () => {
    const r = ok(PHOTO);
    expect(r.answerPlain).toBe('NO = 23');
    expect(r.apex).toBe(1);
    expect(r.steps[0].title).toMatch(/sides across from them are congruent/);
    expect(r.steps[0].note).toMatch(/MO runs between the marked angles: it's the base/);
    expect(r.steps.map((s) => s.eq).join(' ')).not.toMatch(/32/);
  });

  it('reads the marked pair however it is typed', () => {
    for (const same of ['∠M, ∠O', 'M O', 'MO', 'm∠M and m∠O', '∠NMO ≅ ∠MON', 'O, M']) expect(ok({ ...PHOTO, same }).answerPlain).toBe('NO = 23');
    expect(ok({ ...PHOTO, find: 'ON' }).answerPlain).toBe('ON = 23');
    expect(ok({ ...PHOTO, find: 'perimeter' }).answerPlain).toBe('Perimeter of △MNO = 78');
  });

  it('without "find", answers the side the marks give', () => {
    expect(ok({ ...PHOTO, find: '' }).answerPlain).toBe('NO = 23');
  });
});

describe('isosceles: angles', () => {
  it('base angles from the vertex, and the vertex from a base angle', () => {
    expect(ok({ marked: 'sides', tri: 'ABC', same: 'AB, AC', ang1: '40', find: 'B' }).answerPlain).toBe('m∠B = 70°');
    expect(ok({ marked: 'sides', tri: 'ABC', same: 'AB, AC', ang1: '40', find: 'C' }).answerPlain).toBe('m∠C = 70°');
    expect(ok({ marked: 'sides', tri: 'ABC', same: 'AB, AC', ang2: '50', find: 'A' }).answerPlain).toBe('m∠A = 80°');
    expect(ok({ marked: 'angles', tri: 'XYZ', same: '∠X, ∠Y', ang1: '35', find: 'Y' }).answerPlain).toBe('m∠Y = 35°');
    expect(ok({ marked: 'angles', tri: 'XYZ', same: '∠X, ∠Y', ang1: '35', find: 'XZY' }).answerPlain).toBe('m∠XZY = 110°');
    // An odd vertex angle leaves a half-degree.
    expect(ok({ marked: 'sides', tri: 'ABC', same: 'AB, AC', ang1: '45', find: 'B' }).answerPlain).toBe('m∠B = 67.5°');
  });

  it('equilateral angles are 60°', () => {
    expect(ok({ marked: 'all', tri: 'DEF', find: 'E' }).answerPlain).toBe('m∠E = 60°');
  });
});

describe('isosceles: x', () => {
  it('legs written with x', () => {
    const r = ok({ marked: 'angles', tri: 'PQR', same: '∠P, ∠R', side3: '3x + 4', side1: '5x - 6', find: 'x' });
    expect(r.answerPlain).toBe('x = 5');
    expect(r.xEq?.kind).toBe('equalSides');
    expect(ok({ marked: 'angles', tri: 'PQR', same: '∠P, ∠R', side3: '3x + 4', side1: '5x - 6', find: 'QR' }).answerPlain).toBe('QR = 19');
  });

  it('a base angle written with x: count it twice in the 180° sum', () => {
    const r = ok({ marked: 'sides', tri: 'XYZ', same: 'XY, YZ', ang1: '2x + 10', ang2: '40', find: 'x' });
    expect(r.answerPlain).toBe('x = 30');
    expect(r.xEq?.text).toBe('2(2x + 10) + 40 = 180');
    expect(ok({ marked: 'sides', tri: 'XYZ', same: 'XY, YZ', ang1: '2x + 10', ang2: '40', find: 'Z' }).answerPlain).toBe('m∠Z = 70°');
  });

  it('the vertex written with x, base angles as numbers', () => {
    expect(ok({ marked: 'angles', tri: 'ABC', same: '∠B, ∠C', ang2: '65', ang1: '3x - 10', find: 'x' }).answerPlain).toBe('x = 20');
  });

  it('equilateral sides and angles written with x', () => {
    expect(ok({ marked: 'all', tri: 'DEF', side1: '4x - 3', side2: '2x + 7', find: 'x' }).answerPlain).toBe('x = 5');
    expect(ok({ marked: 'all', tri: 'DEF', side1: '4x - 3', side2: '2x + 7', find: 'DE' }).answerPlain).toBe('DE = 17');
    expect(ok({ marked: 'all', tri: 'DEF', ang1: '3x + 15' }).answerPlain).toBe('x = 15');
  });
});

describe('isosceles: says what is wrong', () => {
  it.each([
    [{ ...PHOTO, same: '' }, 'same', /Which two angles/],
    [{ ...PHOTO, same: '∠M, ∠Q' }, 'same', /no corner Q/],
    [{ ...PHOTO, side1: '25' }, 'side3', /marked congruent/],
    [{ ...PHOTO, find: 'MO', side2: '' }, 'side2', /base/],
    [{ ...PHOTO, find: 'NO', side3: '' }, 'side3', /To find NO, give MN/],
    [{ marked: 'sides', tri: 'ABC', same: 'AB, AC', ang2: '100', find: 'A' }, 'ang2', /less than 90°/],
    [{ marked: 'sides', tri: 'ABC', same: 'AB, AC', side3: '3', side1: '7', find: 'perimeter' }, 'side1', /can't make a triangle/],
    [{ marked: 'sides', tri: 'ABC', same: 'AB, AC', ang1: '2x', find: 'x' }, 'ang2', /give a base angle/],
    [{ marked: 'angles', tri: 'ABC', same: '∠B, ∠C', ang1: '50', ang2: '60', ang3: '70', find: 'B' }, 'ang3', /marked congruent/],
    [{ marked: 'all', tri: 'ABC', ang1: '70', find: 'A' }, 'ang1', /60°/],
    [{ marked: 'sides', tri: 'ABC', same: 'AB, AC', side3: '2x + 1', side2: '2x + 3', find: 'x' }, 'side3', /No value of x/],
    [{ ...PHOTO, find: 'NQ' }, 'find', /no point Q/],
    [{ ...PHOTO, tri: 'MNN' }, 'tri', /three different letters/],
  ])('%j', (inputs, field, message) => {
    const r = err(inputs as Record<string, string>);
    expect(r.field).toBe(field);
    expect(r.message).toMatch(message);
  });
});

const CASES: Record<string, string>[] = [
  PHOTO,
  { ...PHOTO, find: 'perimeter' },
  { ...PHOTO, find: 'M', ang1: '46' },
  { ...PHOTO, find: 'N', ang1: '46' },
  { marked: 'sides', tri: 'ABC', same: 'AB, AC', ang1: '40', find: 'B' },
  { marked: 'sides', tri: 'ABC', same: 'AB, AC', ang2: '50', find: 'A' },
  { marked: 'sides', tri: 'ABC', same: 'AB, AC', ang2: '50', find: 'C' },
  { marked: 'sides', tri: 'ABC', same: 'AB, AC', side3: '12', side1: '9', find: 'AC' },
  { marked: 'angles', tri: 'PQR', same: '∠P, ∠R', side3: '3x + 4', side1: '5x - 6', find: 'x' },
  { marked: 'angles', tri: 'PQR', same: '∠P, ∠R', side3: '3x + 4', side1: '5x - 6', find: 'QR' },
  { marked: 'sides', tri: 'XYZ', same: 'XY, YZ', ang1: '2x + 10', ang2: '40', find: 'x' },
  { marked: 'sides', tri: 'XYZ', same: 'XY, YZ', ang1: '2x + 10', ang2: '40', find: 'Z' },
  { marked: 'angles', tri: 'ABC', same: '∠B, ∠C', ang2: '65', ang1: '3x - 10', find: 'x' },
  { marked: 'angles', tri: 'ABC', same: '∠B, ∠C', ang2: '4x + 2', ang3: '3x + 12', find: 'A' },
  { marked: 'all', tri: 'DEF', side1: '4x - 3', side2: '2x + 7', find: 'x' },
  { marked: 'all', tri: 'DEF', side1: '4x - 3', side2: '2x + 7', find: 'DE' },
  { marked: 'all', tri: 'DEF', ang1: '3x + 15' },
  { marked: 'all', tri: 'DEF', side1: '8', find: 'perimeter' },
  { marked: 'all', tri: 'DEF', find: 'F' },
];

describe('isosceles teaching', () => {
  it('every lesson accepts its own answers, and every guide is complete', () => {
    for (const c of CASES) {
      const r = ok(c);
      selfConsistent(buildIsoscelesLesson(r));
      const g = guideIsosceles(r);
      expect(g.plan.length).toBeGreaterThan(0);
      expect(g.khan.length).toBeGreaterThan(0);
      expect(JSON.stringify(g)).not.toMatch(/undefined|NaN/);
      for (const s of r.steps) expect(`${s.title} ${s.eq} ${s.note ?? ''}`).not.toMatch(/undefined|NaN|null/);
    }
  });

  it('catches the usual slips', () => {
    const value = (inputs: Record<string, string>) => buildIsoscelesLesson(ok(inputs)).find((d) => d.id === 'value')!;
    expect(value(PHOTO).check('32')).toMatchObject({ ok: false, feedback: expect.stringMatching(/base/) });
    expect(value({ marked: 'sides', tri: 'ABC', same: 'AB, AC', ang1: '40', find: 'B' }).check('140')).toMatchObject({ ok: false, feedback: expect.stringMatching(/half/) });
    expect(value({ marked: 'sides', tri: 'ABC', same: 'AB, AC', ang2: '50', find: 'A' }).check('130')).toMatchObject({ ok: false, feedback: expect.stringMatching(/two/) });
    expect(value({ marked: 'angles', tri: 'PQR', same: '∠P, ∠R', side3: '3x + 4', side1: '5x - 6', find: 'QR' }).check('5')).toMatchObject({ ok: false, feedback: expect.stringMatching(/That’s x/) });
    const pair = buildIsoscelesLesson(ok(PHOTO)).find((d) => d.id === 'ruleSides')!;
    expect(pair.check('12')).toMatchObject({ ok: false, feedback: expect.stringMatching(/MO touches both marked angles/) });
  });

  it('names each choice in reading order', () => {
    const labels = (inputs: Record<string, string>, id: string) => (buildIsoscelesLesson(ok(inputs)).find((d) => d.id === id)!.input as { options: { label: string }[] }).options.map((o) => o.label);
    expect(labels(PHOTO, 'ruleSides')).toEqual(['$NO$ and $MO$', '$MN$ and $NO$', '$MN$ and $MO$']);
    expect(labels({ marked: 'sides', tri: 'XYZ', same: 'XY, YZ', ang1: '2x + 10', ang2: '40', find: 'Z' }, 'ruleAngles')).toEqual(['$∠X$ and $∠Y$', '$∠X$ and $∠Z$', '$∠Y$ and $∠Z$']);
  });

  it('"another like this" keeps the marks and is always solvable', () => {
    for (let seed = 1; seed <= 25; seed++) {
      for (const marked of ISO_MARKS) {
        const s = similarProblem('isosceles', { ...ISO_EMPTY, marked }, seed)!;
        expect(s.marked).toBe(marked);
        expect(solveIsosceles(s).kind, JSON.stringify(s)).not.toBe('error');
      }
    }
  });

  it('every practice problem solves, and its own answer checks out', () => {
    for (const d of ['gentle', 'regular', 'spicy'] as const) {
      for (let seed = 1; seed <= 60; seed++) {
        const s = TOPICS.isosceles.generate(rng(seed * 7 + d.length), d);
        const r = solveIsosceles(s);
        expect(r.kind, JSON.stringify(s)).not.toBe('error');
        const answers = TOPICS.isosceles.answers(s);
        expect(TOPICS.isosceles.check(s, answers as Record<string, string>).x?.ok, JSON.stringify(s)).toBe(true);
        expect(TOPICS.isosceles.hints(s)).toHaveLength(3);
        expect(JSON.stringify(TOPICS.isosceles.prompt(s))).not.toMatch(/undefined|NaN/);
      }
    }
  });

  it('draws the shape from what is known', () => {
    expect(isoShape(PHOTO).apex).toBe(1);
    // Legs 23 and base 32: each base angle is acos(16/23) ≈ 45.9°.
    expect(isoShape(PHOTO).base).toBeCloseTo(45.92, 1);
    expect(isoShape({ ...ISO_EMPTY, marked: 'sides', tri: 'ABC', same: 'AB, AC', ang1: '40' }).base).toBe(70);
    expect(isoShape({ ...ISO_EMPTY, marked: 'all' }).base).toBe(60);
  });
});

describe('typed isosceles problems', () => {
  it.each([
    ['In △MNO, ∠M ≅ ∠O, MN = 23 and MO = 32. Find NO.', { tri: 'MNO', marked: 'angles', same: '∠M, ∠O', side3: '23', side2: '32', find: 'NO' }, 'NO = 23'],
    ['Find the measure of NO. MN = 23. MO = 32. ∠M ≅ ∠O.', { tri: 'MNO', marked: 'angles', side3: '23', side2: '32', find: 'NO' }, 'NO = 23'],
    ['Triangle ABC is isosceles with AB = AC and m∠A = 40°. Find m∠B.', { tri: 'ABC', marked: 'sides', same: 'AB, AC', ang1: '40', find: 'B' }, 'm∠B = 70°'],
    ['In isosceles triangle PQR, PQ ≅ QR, PQ = 3x + 4 and QR = 5x - 6. Find x.', { tri: 'PQR', marked: 'sides', side3: '3x + 4', side1: '5x - 6', find: 'x' }, 'x = 5'],
    ['Triangle DEF is equilateral. DE = 4x - 3 and EF = 2x + 7. Find x.', { tri: 'DEF', marked: 'all', side3: '4x - 3', side1: '2x + 7', find: 'x' }, 'x = 5'],
    ['The vertex angle of an isosceles triangle is 40°. Find the measure of a base angle.', { marked: 'sides', ang1: '40', find: 'B' }, 'm∠B = 70°'],
    ['Each base angle of an isosceles triangle measures 52°. What is the vertex angle?', { marked: 'sides', ang2: '52', find: 'A' }, 'm∠A = 76°'],
    // What the live photo reader actually wrote for the photo: the arcs as "is marked", plus filler about the sides.
    [
      'Find the measure of NO. MN is a side. NO is a side. MO is a side. MN = 23. MO = 32. m∠M (at M between MN and MO) is marked (acute). m∠O (at O between NO and MO) is marked (acute).',
      { tri: 'MNO', marked: 'angles', side1: '', side3: '23', side2: '32', find: 'NO' },
      'NO = 23',
    ],
    // And for the next photo: "angle at Q", values with notes in brackets, a spaced-out triangle name, and "lower right".
    [
      'Find the measure of PQ. Q at top. Angle at Q is marked (no measure). Side QO (right side) = 16. O at lower right. Angle at O is marked (no measure). PO (bottom) = 13. P at lower left. Points P, Q, O connected to form triangle P Q O.',
      { tri: 'PQO', marked: 'angles', same: '∠Q, ∠O', side1: '16', side2: '13', side3: '', find: 'PQ' },
      'PQ = 13',
    ],
    [
      'Find the measure of PQ. PQ is a side. Q is a vertex with an angle mark at Q (no measure). O is a vertex with an angle mark at O (no measure). PO = 13. QO = 16. P is a vertex. (Triangle PQR? — only P, Q, O are vertices shown).',
      { tri: 'OPQ', marked: 'angles', find: 'PQ' },
      'PQ = 13',
    ],
    ['Find NO. MN = 23, MO = 32. ∠M and ∠O are marked with matching arcs.', { tri: 'MNO', marked: 'angles', side3: '23', find: 'NO' }, 'NO = 23'],
    ['Find NO. MN = 23. MO = 32. There are matching arcs at M and O.', { tri: 'MNO', marked: 'angles', side3: '23', find: 'NO' }, 'NO = 23'],
    ['Find PQ. The lower right angle, at O, is marked, and so is the angle at Q. QO = 16, PO = 13.', { marked: 'angles', find: 'PQ' }, 'PQ = 13'],
    ['Find m∠B. m∠A = 40°. AB and AC each have one tick mark.', { tri: 'ABC', marked: 'sides', ang1: '40', find: 'B' }, 'm∠B = 70°'],
  ])('routes "%s"', (text, want, answer) => {
    const d = detectProblem(text);
    expect(d?.type).toBe('isosceles');
    expect(d?.inputs).toMatchObject(want);
    const r = solveIsosceles(d!.inputs);
    expect(r.kind === 'ok' && r.answerPlain).toBe(answer);
  });

  it('leaves right triangles, areas, midsegments and other problems alone', () => {
    expect(detectProblem('An isosceles right triangle has legs of 5. Find the hypotenuse.')?.type).not.toBe('isosceles');
    expect(detectProblem('Find the area of an isosceles triangle with base 10 and height 12.')?.type).toBe('area');
    expect(detectProblem('In triangle ABC, D and E are the midpoints of AB and AC. BC = 18. Find DE.')?.type).toBe('midsegment');
    expect(detectProblem('In triangle EFD, right angle at F, EF = 12, ∠E = 42°.')?.type).toBe('trig');
    expect(detectProblem('3x + 4y = 12')?.type).toBe('standardToSlope');
  });
});

describe('the photo reader’s isosceles guide', () => {
  const tool = RECOGNIZABLE_TOOLS.find((t) => t.type === 'isosceles')!;

  it('offers exactly the tool’s own marks', () => {
    expect(tool.spec.marked.options).toEqual([...ISO_MARKS]);
    expect(Object.keys(tool.spec).sort()).toEqual(Object.keys(ISO_EMPTY).sort());
  });

  it('keeps a guess read off the figure, and drops numbers it made up', () => {
    // The words with the figure's facts after them, as describe() writes a reading.
    const reading = 'Find the measure of NO. MN = 23. MO = 32. ∠M ≅ ∠O.';
    const guess = { marked: 'angles', tri: 'MNO', same: '∠M, ∠O', ang1: '', ang2: '', ang3: '', side1: '', side2: '32', side3: '23', find: 'NO' };
    expect(checkGuess('isosceles', guess, reading)?.inputs).toMatchObject({ side2: '32', side3: '23', same: '∠M, ∠O' });
    // A side the reader worked out (NO = 23) instead of reading goes.
    expect(checkGuess('isosceles', { ...guess, side1: '24' }, reading)?.inputs.side1).toBe('');
    expect(checkGuess('isosceles', { ...guess, marked: 'both' }, reading)).toBeNull();
    // And the reading alone routes to the same problem.
    expect(detectProblem(reading)?.type).toBe('isosceles');
  });
});
