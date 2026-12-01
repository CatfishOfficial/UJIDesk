import { describe, expect, it } from 'vitest';
import { angleNameFor, buildMidsegmentLesson, classifyAngle, MID_EMPTY, readNames, solveMidsegment, type AngleWhat, type MidNames } from './midsegment';
import { guideMidsegment } from './teaching';
import { similarProblem } from './similar';
import { detectProblem } from './detect';
import type { LessonDecision } from './lessons';

/** Every lesson step must accept its own canonical answer, and teach before and after. */
const selfConsistent = (ds: LessonDecision[]) => {
  expect(ds.length).toBeGreaterThan(0);
  for (const d of ds) {
    expect(d.check(d.answer).ok, `${d.id} rejects its own answer ${d.answer}`).toBe(true);
    expect(d.teach?.trim(), `${d.id} has no teaching text`).toBeTruthy();
    expect(d.why?.trim(), `${d.id} has no why text`).toBeTruthy();
    expect(`${d.teach} ${d.why} ${d.prompt}`).not.toMatch(/undefined|NaN|\[object|\$\{/);
  }
};

// The problem from the photo: U, V, W are the midpoints of RS, ST and RT.
const RST = { ...MID_EMPTY, tri: 'RST', mid1: 'V', mid2: 'W', mid3: 'U', ang1: '41', ang2: '41', ang3: '98' };
const angle = (find: string, extra: Record<string, string> = {}) => {
  const r = solveMidsegment({ ...RST, ...extra, find });
  if (r.kind !== 'angle') throw new Error(`${find}: ${r.kind === 'error' ? r.message : r.kind}`);
  return r;
};
const ABC = { ...MID_EMPTY, mode: 'lengths', tri: 'ABC', mid1: 'F', mid2: 'E', mid3: 'D' };
const len = (extra: Record<string, string>) => {
  const r = solveMidsegment({ ...ABC, ...extra });
  if (r.kind !== 'length') throw new Error(r.kind === 'error' ? r.message : r.kind);
  return r;
};

describe('midsegment angles', () => {
  it('∠RWU copies ∠T: WU is parallel to ST, so they are corresponding angles', () => {
    const r = angle('m∠RWU');
    expect(r.what?.kind).toBe('corr');
    expect(r.answerPlain).toBe('∠RWU = 98°');
    expect(r.steps.map((s) => s.eq).join(' | ')).toMatch(/WU ∥ ST.*∠RWU = ∠RTS/);
    // Written backwards it is the same angle, matched the same way round.
    expect(angle('UWR').steps[1].eq).toMatch(/∠UWR = ∠STR/);
  });

  it('names every kind of angle in the figure', () => {
    expect(angle('TVW').value.toString()).toBe('41'); // WV ∥ RS, so ∠TVW = ∠S
    expect(angle('UWV').what?.kind).toBe('medial');
    expect(angle('UWV').value.toString()).toBe('41'); // the inner angle at W is ∠S's copy
    expect(angle('W').value.toString()).toBe('41');
    expect(angle('U').value.toString()).toBe('98');
    expect(angle('RWV').value.toString()).toBe('139'); // 180° − ∠R, next to ∠TWV
    expect(angle('URW').value.toString()).toBe('41'); // just ∠R
    expect(angle('RWT').value.toString()).toBe('180');
  });

  it('fills in a missing corner only when the angle needs it', () => {
    const r = angle('RWU', { ang3: '' });
    expect(r.filled).toBe(2);
    expect(r.steps[0].eq).toContain('180° - 41° - 41° = 98°');
    expect(angle('TVW', { ang3: '' }).filled).toBeNull();
    // One angle is enough when it's the one that matters.
    expect(angle('RWU', { ang1: '', ang2: '' }).value.toString()).toBe('98');
  });

  it('says what is wrong, kindly', () => {
    const err = (extra: Record<string, string>) => {
      const r = solveMidsegment({ ...RST, ...extra });
      return r.kind === 'error' ? r : null;
    };
    expect(err({ find: 'RWS' })?.message).toMatch(/median/);
    expect(err({ find: 'RQU' })?.message).toMatch(/no point Q/);
    expect(err({ find: 'RWU', mid2: '' })?.message).toMatch(/Where is W/);
    expect(err({ find: 'RWU', ang3: '99' })?.message).toMatch(/180°/);
    expect(err({ find: 'RWU', ang1: '', ang3: '' })?.field).toBe('ang3');
    expect(err({ find: 'RWU', tri: 'RSR' })?.field).toBe('tri');
    expect(err({ find: 'RWU', mid1: 'R' })?.message).toMatch(/already used/);
  });

  it('each angle kind lands where angleNameFor says', () => {
    const n = (readNames(RST) as { ok: true; names: MidNames }).names;
    for (const at of [0, 1, 2]) {
      const kinds: AngleWhat[] = [
        { kind: 'medial', at },
        { kind: 'vertex', at },
        { kind: 'straight', at },
        { kind: 'corr', at, end: (at + 1) % 3, other: (at + 2) % 3 },
        { kind: 'corr', at, end: (at + 2) % 3, other: (at + 1) % 3 },
        { kind: 'supp', at, end: (at + 1) % 3 },
        { kind: 'supp', at, end: (at + 2) % 3 },
      ];
      for (const w of kinds) expect(classifyAngle(n, angleNameFor(n, w))).toEqual(w);
    }
  });
});

describe('midsegment lengths', () => {
  it('half, double, x, halves of sides and perimeters', () => {
    expect(len({ side1: '18', find: 'DE' }).answerPlain).toBe('DE = 9');
    expect(len({ seg1: '7', find: 'BC' }).answerPlain).toBe('BC = 14');
    expect(len({ seg1: '7' }).answerPlain).toBe('BC = 14');
    expect(len({ side1: '9' }).answerPlain).toBe('DE = 4.5');
    const x = len({ side1: '5x - 4', seg1: '2x + 3' });
    expect(x.answerPlain).toBe('x = 10');
    expect(x.segs[0]!.toString()).toBe('23');
    expect(len({ side1: '5x - 4', seg1: '2x + 3', find: 'DE' }).answerPlain).toBe('DE = 23');
    expect(len({ side1: '5x - 4', seg1: '2x + 3', side2: 'x + 2', find: 'DF' }).answerPlain).toBe('DF = 6');
    expect(len({ side3: '20', find: 'AD' }).answerPlain).toBe('AD = 10');
    expect(len({ side1: '10', side2: '14', side3: '12', find: 'DEF' }).answerPlain).toBe('Perimeter of △DEF = 18');
    expect(len({ side1: '10', side2: '14', side3: '12', find: 'perimeter ABC' }).answerPlain).toBe('Perimeter of △ABC = 36');
    expect(len({ seg1: '5', seg2: '7', seg3: '6', find: 'ADE' }).value.toString()).toBe('18');
  });

  it('refuses what does not add up', () => {
    for (const bad of [{ side1: '10', seg1: '6' }, { side1: '2x', seg1: 'x' }, { side1: 'x + 1' }, { side1: '-4' }, { side1: 'x^2', seg1: '2' }, { side1: '8', find: 'AF' }] as Record<string, string>[]) {
      expect(solveMidsegment({ ...ABC, ...bad }).kind, JSON.stringify(bad)).toBe('error');
    }
  });
});

describe('midsegment teaching', () => {
  it('every lesson accepts its own answers, and every guide is complete', () => {
    let lessons = 0;
    for (const find of ['RWU', 'UWR', 'TVW', 'UWV', 'W', 'RWV', 'URW', 'R', 'RWT', 'SUV']) {
      for (const extra of [{}, { ang1: '' }, { ang3: '' }]) {
        const r = solveMidsegment({ ...RST, ...extra, find });
        if (r.kind === 'error') continue;
        selfConsistent(buildMidsegmentLesson(r));
        const g = guideMidsegment(r);
        expect(g.plan.length).toBeGreaterThan(1);
        expect(g.khan.length).toBeGreaterThan(0);
        expect(JSON.stringify(g)).not.toMatch(/undefined|NaN/);
        lessons++;
      }
    }
    expect(lessons).toBeGreaterThan(20);
    for (const extra of [{ side1: '18', find: 'DE' }, { seg1: '7' }, { side1: '5x - 4', seg1: '2x + 3' }, { side1: '5x - 4', seg1: '2x + 3', find: 'BC' }, { side1: '10', side2: '14', side3: '12', find: 'DEF' }, { side3: '20', find: 'AD' }] as Record<string, string>[]) {
      const r = len(extra);
      selfConsistent(buildMidsegmentLesson(r));
      expect(JSON.stringify(guideMidsegment(r))).not.toMatch(/undefined|NaN/);
    }
  });

  it('"another like this" keeps the mode and is always solvable', () => {
    for (let seed = 1; seed <= 25; seed++) {
      for (const mode of ['angles', 'lengths']) {
        const s = similarProblem('midsegment', { ...MID_EMPTY, mode }, seed)!;
        expect(s.mode).toBe(mode);
        expect(solveMidsegment(s).kind, JSON.stringify(s)).not.toBe('error');
      }
    }
  });
});

describe('typed midsegment problems', () => {
  it.each([
    ['In triangle ABC, D and E are the midpoints of AB and AC. BC = 18. Find DE.', { tri: 'ABC', mid3: 'D', mid2: 'E', side1: '18', find: 'DE', mode: 'lengths' }],
    [
      'Triangle UVW is formed by connecting the midpoints of the sides of triangle RST. Find the measure of ∠RWU. m∠T = 98°, m∠S = 41°, m∠R = 41°. W is the midpoint of RT, U is the midpoint of RS, V is the midpoint of ST.',
      { tri: 'RST', mid1: 'V', mid2: 'W', mid3: 'U', ang1: '41', ang2: '41', ang3: '98', find: 'RWU', mode: 'angles' },
    ],
    ['U, V, and W are the midpoints of RS, ST, and RT. ∠R = 41°, ∠T = 98°. Find m∠UWV', { tri: 'RST', mid3: 'U', mid1: 'V', mid2: 'W', ang1: '41', ang3: '98', find: 'UWV' }],
    ['D and E are midpoints of AB and AC. DE = 2x + 3 and BC = 5x - 4. Find x.', { side1: '5x - 4', seg1: '2x + 3', find: 'x', mode: 'lengths' }],
    ['The midpoints of BC, CA and AB are D, E and F. BC = 10, CA = 14, AB = 12. Find the perimeter of triangle DEF.', { find: 'perimeter DEF', mode: 'lengths' }],
  ])('routes "%s"', (text, want) => {
    const d = detectProblem(text);
    expect(d?.type).toBe('midsegment');
    expect(d?.inputs).toMatchObject(want);
    expect(solveMidsegment(d!.inputs).kind).not.toBe('error');
  });

  it('without the figure, the letters still arrive and the tool asks where W is', () => {
    const d = detectProblem('Triangle UVW is formed by connecting the midpoints of the sides of triangle RST. m∠T = 98°, m∠S = 41°. Find the measure of ∠RWU.');
    expect(d?.inputs).toMatchObject({ tri: 'RST', ang2: '41', ang3: '98', find: 'RWU', mid1: '' });
    const r = solveMidsegment(d!.inputs);
    expect(r.kind === 'error' && r.message).toMatch(/Where is W/);
  });

  it('leaves coordinate midpoints and other triangles alone', () => {
    expect(detectProblem('Find the midpoint of (2, 3) and (4, 7)')?.type).not.toBe('midsegment');
    expect(detectProblem('In triangle EFD, right angle at F, EF = 12, ∠E = 42°.')?.type).toBe('trig');
  });
});
