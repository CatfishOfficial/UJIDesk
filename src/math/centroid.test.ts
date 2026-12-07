import { describe, expect, it } from 'vitest';
import { CENTROID_EMPTY, buildCentroidLesson, centroidSummary, solveCentroid, type CoordResult, type MedianResult } from './centroid';
import type { LessonDecision } from './lessons';
import { toPlain } from './markup';
import { detectProblem } from './detect';
import { checkGuess } from '../data/recognitionSchema';

const E = CENTROID_EMPTY;
const coords = (inputs: Record<string, string>) => {
  const r = solveCentroid({ ...E, ...inputs });
  if (r.kind !== 'ok' || r.mode !== 'coords') throw new Error(r.kind === 'error' ? r.message : 'not coords');
  return r as CoordResult;
};
const median = (inputs: Record<string, string>) => {
  const r = solveCentroid({ ...E, mode: 'median', ...inputs });
  if (r.kind !== 'ok' || r.mode !== 'median') throw new Error(r.kind === 'error' ? r.message : 'not median');
  return r as MedianResult;
};
/** Every lesson step accepts its own answer, and teaches before it asks. */
const selfConsistent = (ds: LessonDecision[]) => {
  expect(ds.length).toBeGreaterThan(0);
  for (const d of ds) {
    expect(d.check(d.answer).ok, `${d.id} rejects its own answer ${d.answer}`).toBe(true);
    expect(d.teach?.trim(), `${d.id} teaches`).toBeTruthy();
    expect(d.why?.trim(), `${d.id} explains`).toBeTruthy();
    expect(`${d.teach} ${d.why} ${d.prompt}`).not.toMatch(/undefined|NaN|\[object|\$\{/);
  }
};

describe('centroid from coordinates', () => {
  it('averages the three corners', () => {
    const r = coords({ p1x: '1', p1y: '2', p2x: '5', p2y: '4', p3x: '3', p3y: '9' });
    expect(r.answerPlain).toBe('G(3, 5)');
    expect(r.steps.map((s) => s.id)).toEqual(['rule', 'sumx', 'gx', 'sumy', 'gy']);
    expect(toPlain(r.steps[1].eq)).toBe('1 + 5 + 3 = 9');
    selfConsistent(buildCentroidLesson(r));
  });

  it('keeps fractions exact, and minds negative signs', () => {
    const r = coords({ p1x: '-2', p1y: '0', p2x: '4', p2y: '-3', p3x: '0', p3y: '5' });
    expect(r.answerPlain).toBe('G(2/3, 2/3)');
    expect(toPlain(r.steps[3].eq)).toBe('0 + (-3) + 5 = 2');
    const lesson = buildCentroidLesson(r);
    selfConsistent(lesson);
    const gx = lesson.find((d) => d.id === 'gx')!;
    expect(gx.check('2/3').ok).toBe(true);
    expect(gx.check('0.67').ok).toBe(true);
    expect(gx.check('-2/3').ok).toBe(false);
  });

  it('finds a missing corner from the centroid and the other two', () => {
    const r = coords({ tri: 'PQR', cen: 'G', p1x: '1', p1y: '2', p2x: '5', p2y: '4', gx: '3', gy: '5' });
    expect(r.asked).toEqual({ kind: 'vertex', i: 2 });
    expect(r.answerPlain).toBe('R(3, 9)');
    expect(r.steps.map((s) => s.id)).toEqual(['rule', 'xtotal', 'xmiss', 'ytotal', 'ymiss', 'check']);
    selfConsistent(buildCentroidLesson(r));
  });

  it('checks a given centroid, right or wrong', () => {
    const yes = coords({ p1x: '1', p1y: '2', p2x: '5', p2y: '4', p3x: '3', p3y: '9', gx: '3', gy: '5' });
    expect(yes.asked).toEqual({ kind: 'check', fits: true });
    const no = coords({ p1x: '1', p1y: '2', p2x: '5', p2y: '4', p3x: '3', p3y: '9', gx: '3', gy: '4' });
    expect(no.asked).toEqual({ kind: 'check', fits: false });
    expect(no.answerPlain).toBe('No, the centroid is (3, 5)');
    selfConsistent(buildCentroidLesson(no));
  });

  it('gives the midpoints each median runs to', () => {
    const r = coords({ p1x: '0', p1y: '0', p2x: '6', p2y: '0', p3x: '0', p3y: '6' });
    expect(r.mids.map((m) => m.map(String))).toEqual([
      ['3', '3'],
      ['0', '3'],
      ['3', '0'],
    ]);
    expect(centroidSummary(r).map((d) => d.label)).toContain('Medians end at');
  });

  it('says what is wrong', () => {
    const half = solveCentroid({ ...E, p1x: '1', p2x: '5', p2y: '4', p3x: '3', p3y: '9' });
    expect(half.kind === 'error' && half.field).toBe('p1y');
    const two = solveCentroid({ ...E, p1x: '1', p1y: '2', p2x: '5', p2y: '4' });
    expect(two.kind).toBe('error');
    const line = solveCentroid({ ...E, p1x: '0', p1y: '0', p2x: '1', p2y: '1', p3x: '2', p3y: '2' });
    expect(line.kind === 'error' && line.message).toMatch(/straight line/);
    const word = solveCentroid({ ...E, p1x: 'a', p1y: '2', p2x: '5', p2y: '4', p3x: '3', p3y: '9' });
    expect(word.kind === 'error' && word.field).toBe('p1x');
  });
});

describe('the 2 : 1 split along a median', () => {
  it('works out the other two pieces from one', () => {
    const r = median({ vg: '8' });
    expect(r.answerPlain).toBe('GD = 4, AD = 12');
    selfConsistent(buildCentroidLesson(r));
    expect(median({ gm: '5' }).answerPlain).toBe('AG = 10, AD = 15');
    expect(median({ vm: '18' }).answerPlain).toBe('AG = 12, GD = 6');
    expect(median({ vm: '10' }).answerPlain).toBe('AG = 20/3, GD = 10/3');
  });

  it('answers just the piece asked for, with the rest alongside', () => {
    const r = median({ tri: 'JKL', cen: 'P', mid: 'M', vm: '21', find: 'gm' });
    expect(r.answerPlain).toBe('PM = 7');
    expect(toPlain(centroidSummary(r)[0].value)).toBe('JP = 14,  PM = 7,  JM = 21');
  });

  it('solves for x from two expressions', () => {
    const r = median({ vg: '3x + 2', gm: 'x + 4' });
    expect(r.answerPlain).toBe('x = 6');
    expect(r.len.vg.toString()).toBe('20');
    expect(r.len.vm.toString()).toBe('30');
    expect(r.steps[0].title).toMatch(/AG = 2 · GD/);
    selfConsistent(buildCentroidLesson(r));
  });

  it('solves with the whole median and a piece', () => {
    const a = median({ vm: '6x', gm: 'x + 3' });
    expect(a.answerPlain).toBe('x = 3');
    expect(a.len.vg.toString()).toBe('12');
    const b = median({ vg: '4x - 2', vm: '5x + 3' });
    expect(b.answerPlain).toBe('x = 6');
    expect(b.len.gm.toString()).toBe('11');
    selfConsistent(buildCentroidLesson(b));
    // A number for one piece and x in another.
    expect(median({ vg: '14', gm: 'x + 2' }).answerPlain).toBe('x = 5');
  });

  it('uses the pieces with x in them when all three are given, and checks the third', () => {
    expect(median({ vg: '12', gm: '6', vm: '2x' }).answerPlain).toBe('x = 9');
    const bad = solveCentroid({ ...E, mode: 'median', vg: '2x', gm: 'x', vm: '20' });
    expect(bad.kind).toBe('error');
  });

  it('checks lengths that are all given', () => {
    const r = median({ vg: '10', gm: '5', vm: '15' });
    expect(r.check).toBe(true);
    const off = solveCentroid({ ...E, mode: 'median', vg: '10', gm: '6' });
    expect(off.kind === 'error' && off.message).toMatch(/2 : 1/);
  });

  it('turns away lengths that make no sense', () => {
    expect(solveCentroid({ ...E, mode: 'median' }).kind).toBe('error');
    expect(solveCentroid({ ...E, mode: 'median', vg: 'x + 1' }).kind).toBe('error');
    const neg = solveCentroid({ ...E, mode: 'median', vg: 'x - 10', gm: 'x - 6' });
    expect(neg.kind === 'error' && neg.message).toMatch(/more than 0/);
    expect(solveCentroid({ ...E, mode: 'median', vg: 'x^2', gm: '2' }).kind).toBe('error');
  });
});

describe('reading a typed centroid problem', () => {
  it('reads corners to average', () => {
    const d = detectProblem('Find the centroid of the triangle with vertices A(1, 2), B(5, 4) and C(3, 9).');
    expect(d?.type).toBe('centroid');
    expect(d && coords(d.inputs).answerPlain).toBe('G(3, 5)');
  });

  it('reads a missing vertex', () => {
    const d = detectProblem('The centroid of triangle ABC is G(3, 5). A is at (1, 2) and B is at (5, 4). Find the coordinates of C.');
    expect(d?.type).toBe('centroid');
    expect(d && coords(d.inputs).answerPlain).toBe('C(3, 9)');
  });

  it('reads lengths along a median', () => {
    const d = detectProblem('G is the centroid of triangle ABC. AG = 3x + 2 and GD = x + 4. Find x.');
    expect(d?.type).toBe('centroid');
    expect(d && median(d.inputs).answerPlain).toBe('x = 6');
    const e = detectProblem('Point P is the centroid of triangle JKL, and JM is a median. If JM = 21, find PM.');
    expect(e?.type).toBe('centroid');
    expect(e && median(e.inputs).answerPlain).toBe('PM = 7');
  });
});

describe('what the photo reader fills in', () => {
  const read = (inputs: Record<string, string>, reading: string) => {
    const g = checkGuess('centroid', { ...E, ...inputs }, reading);
    if (!g) throw new Error('guess thrown away');
    return solveCentroid(g.inputs);
  };

  it('a missing corner, with negative numbers as printed', () => {
    const r = read(
      { tri: 'ABC', cen: 'G', p1x: '−2', p1y: '4', p2x: '6', p2y: '−1', gx: '1', gy: '2' },
      'G(1, 2) is the centroid of triangle ABC with A(−2, 4) and B(6, −1). Find the coordinates of C.',
    );
    expect(r.kind === 'ok' && r.answerPlain).toBe('C(−1, 3)');
  });

  it('x along a median, letters and all', () => {
    const r = read({ mode: 'median', tri: 'JKL', cen: 'P', mid: 'M', vg: '4x - 2', vm: '5x + 3', find: 'x' }, 'P is the centroid of triangle JKL. JP = 4x - 2 and JM = 5x + 3. Find x.');
    expect(r.kind === 'ok' && r.answerPlain).toBe('x = 6');
  });

  it('a length asked for by name', () => {
    const r = read({ mode: 'median', cen: 'G', mid: 'D', vm: '27', find: 'vg' }, 'G is the centroid. AD = 27. Find AG.');
    expect(r.kind === 'ok' && r.answerPlain).toBe('AG = 18');
  });

  it('still finds the centroid when the reader worked it out anyway', () => {
    const reading = 'Find the centroid of A(1, 2), B(5, 4), C(3, 8).';
    // Its 14/3 isn't in the problem, so that half goes; the 3 that is stays. The rest is the centroid to find.
    const g = checkGuess('centroid', { ...E, p1x: '1', p1y: '2', p2x: '5', p2y: '4', p3x: '3', p3y: '8', gx: '3', gy: '14/3' }, reading);
    expect(g?.inputs.gy).toBe('');
    const r = solveCentroid(g!.inputs);
    expect(r.kind === 'ok' && r.answerPlain).toBe('G(3, 14/3)');
    // And a centroid it filled in from numbers that are in the problem only gets checked, still right.
    const all = solveCentroid({ ...E, p1x: '1', p1y: '2', p2x: '5', p2y: '4', p3x: '3', p3y: '9', gx: '3', gy: '5' });
    expect(all.kind === 'ok' && all.answerPlain).toBe('Yes, G is the centroid');
  });

  it('half a centroid with a corner missing is still a mistake to fix', () => {
    const r = solveCentroid({ ...E, p1x: '1', p1y: '2', p2x: '5', p2y: '4', gx: '3' });
    expect(r.kind === 'error' && r.field).toBe('gy');
  });
});
