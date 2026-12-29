import { describe, expect, it } from 'vitest';
import { runSheet } from '../math/formula/sheet';
import { sheetFromRun } from './sheet';
import { solveTopic, type TopicOk } from '../physics/topic';
import { TOPIC_DEFS, TOPIC_TYPES, topicExamples } from '../physics/topics';
import { KIN_EMPTY, solveKinematics } from '../physics/kinematics';

/** A linked Formula window works the problem through from the sheet: it must land on the same answers. */
const sameAnswers = (sheet: ReturnType<typeof sheetFromRun>, si: Record<string, number>) => {
  const run = runSheet({ ...sheet, sigFigs: 3, angle: 'deg' });
  expect(run.problems.map((p) => p.message)).toEqual([]);
  expect(run.result?.ok).toBe(true);
  for (const name of sheet.find) {
    const got = run.result!.values[name]?.value.v;
    expect(got, name).toBeCloseTo(si[name], 6);
  }
};

describe('a solver’s sheet in the Formula window', () => {
  for (const t of TOPIC_TYPES)
    topicExamples(t).forEach((ex, i) =>
      it(`${t} example ${i + 1}`, () => {
        const r = solveTopic(TOPIC_DEFS[t], ex) as TopicOk;
        expect(r.ok).toBe(true);
        sameAnswers(sheetFromRun(r.run), r.si);
      }),
    );
  const kin: Record<string, string>[] = [
    { mode: 'fall', find: 't', h: '20' },
    { mode: 'projectile', v0: '20', angle: '30' },
    { mode: 'suvat', find: 'd', v0: '0', a: '0.6', t: '15' },
    { mode: 'suvat', find: 'v', v0: '5', a: '2', d: '10' },
    { mode: 'river', vb: '4', vc: '3', w: '100' },
  ];
  kin.forEach((ex, i) =>
    it(`kinematics example ${i + 1}`, () => {
      const r = solveKinematics({ ...KIN_EMPTY, ...ex });
      if (!r.ok) throw new Error(r.error);
      sameAnswers(sheetFromRun(r.run), r.si);
    }),
  );
  it('reads like the textbook: formulas on lines, givens with units, finds with their answer unit', () => {
    const r = solveKinematics({ ...KIN_EMPTY, mode: 'suvat', find: 'd', v0: '0', a: '0.6', t: '15' });
    if (!r.ok) throw new Error(r.error);
    const s = sheetFromRun(r.run, { d: 'Displacement', v_0: 'Starting velocity' });
    expect(s.lines).toBe('d = v_0 t + 1/2 a t^2\nt >= 0');
    expect(s.values.v_0).toEqual({ value: '0', unit: 'm/s' });
    expect(s.values.a).toEqual({ value: '0.6', unit: 'm/s^2' });
    expect(s.values.d).toEqual({ value: '', unit: 'm' });
    expect(s.find).toEqual(['d']);
    expect(s.meanings).toEqual({ d: 'Displacement', v_0: 'Starting velocity' });
  });
});

describe('following a solver', async () => {
  const { followKey, followPatch } = await import('./follow');
  const sheet = { lines: 'p = m v', values: { m: { value: '2', unit: 'kg' }, v: { value: '3', unit: 'm/s' }, p: { value: '', unit: 'kg m/s' } }, find: ['p'] };
  const feed = { title: 'Momentum', quantities: [], series: [], sheet, at: 1 };
  it('loads the sheet and runs it, remembering what it loaded', () => {
    const patch = followPatch('w1', feed, { lines: '', values: {}, find: [] });
    expect(patch.lines).toBe('p = m v');
    expect(patch.ran).toMatchObject({ lines: 'p = m v' });
    expect(patch.follow).toEqual({ from: 'w1', key: followKey(sheet) });
  });
  it('the next problem clears the numbers but keeps the formulas', () => {
    const patch = followPatch('w1', { ...feed, sheet: undefined, empty: true }, sheet);
    expect(patch.lines).toBe('p = m v');
    expect(patch.values).toEqual({});
    expect(patch.ran).toBeNull();
  });
  it('rounding and angle mode are the student’s, so changing them isn’t an edit', () => {
    expect(followKey({ ...sheet })).toBe(followKey({ ...sheet, values: { ...sheet.values, extra: { value: '', unit: '' } } }));
    expect(followKey({ ...sheet, lines: 'p = 2 m v' })).not.toBe(followKey(sheet));
  });
});
