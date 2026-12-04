import { describe, expect, it } from 'vitest';
import { TRI_ANGLE_EMPTY, buildTriangleAnglesLesson, figureAngles, solveTriangleAngles } from './triangleAngles';
import { toPlain } from './markup';
import { detectProblem } from './detect';
import { similarProblem } from './similar';
import { guideTriangleAngles } from './teaching';

const solve = (inputs: Record<string, string>) => solveTriangleAngles({ ...TRI_ANGLE_EMPTY, ...inputs });
const ok = (inputs: Record<string, string>) => {
  const r = solve(inputs);
  if (r.kind !== 'ok') throw new Error(r.message);
  return r;
};

describe('triangle angle sum', () => {
  it('the worksheet: x, 3x and 2x make 180, so x = 30', () => {
    const r = ok({ ang1: 'x', ang2: '2x', ang3: '3x' });
    expect(r.answerPlain).toBe('x = 30');
    expect(r.angles.map((a) => a!.toNumber())).toEqual([30, 60, 90]);
    expect(r.steps.map((s) => s.title)).toEqual(['The three angles of a triangle add up to 180°', 'Combine like terms on each side', 'Divide both sides by 6', 'Put x = 30 back into each angle', 'Check']);
    expect(toPlain(r.steps[0].eq)).toBe('x + 2x + 3x = 180');
    expect(toPlain(r.steps[4].eq)).toBe('30 + 60 + 90 = 180');
  });

  it('expressions with numbers in them, and a plain missing angle', () => {
    const r = ok({ ang1: '2x + 10', ang2: '3x - 5', ang3: '50' });
    expect(r.answerPlain).toBe('x = 25');
    expect(r.angles.map((a) => a!.toNumber())).toEqual([60, 70, 50]);
    expect(ok({ ang1: '50', ang2: '60' }).answerPlain).toBe('m∠C = 70°');
    expect(ok({ tri: 'PQR', ang2: '35', ang3: '100' }).answerPlain).toBe('m∠P = 45°');
  });

  it('says what is wrong', () => {
    expect(solve({ ang1: 'x', ang2: '2x' })).toMatchObject({ kind: 'error', field: 'ang3' });
    expect(solve({ ang1: '50' })).toMatchObject({ kind: 'error' });
    expect(solve({ ang1: '100', ang2: '50', ang3: '50' })).toMatchObject({ kind: 'error' });
    // x = 30 would make 2x − 70 negative.
    expect(solve({ ang1: 'x + 100', ang2: '2x - 70', ang3: '3x' })).toMatchObject({ kind: 'error' });
    expect(solve({ ang1: 'x', ang2: 'y', ang3: '40' })).toMatchObject({ kind: 'error' });
  });
});

describe('exterior angles', () => {
  it('equal the two remote interior angles', () => {
    expect(ok({ mode: 'exterior', ang1: '40', ang3: '75' }).answerPlain).toBe('exterior angle = 115°');
    expect(ok({ mode: 'exterior', ang1: '40', ext: '115' }).answerPlain).toBe('m∠C = 75°');
    const r = ok({ mode: 'exterior', ang1: 'x + 10', ang3: '2x', ext: '4x - 20' });
    expect(r.answerPlain).toBe('x = 30');
    expect(r.ext!.toNumber()).toBe(100);
    expect(r.angles[1]!.toNumber()).toBe(80);
  });

  it('and make a straight line with the angle beside them', () => {
    expect(ok({ mode: 'exterior', ang2: '70' }).answerPlain).toBe('exterior angle = 110°');
    expect(ok({ mode: 'exterior', ext: '3x', ang2: 'x + 20' }).answerPlain).toBe('x = 40');
  });
});

describe('the lesson and the figure', () => {
  it('teaches the theorem, then the algebra, then putting x back', () => {
    const r = ok({ ang1: 'x', ang2: '2x', ang3: '3x' });
    const d = buildTriangleAnglesLesson(r);
    expect(d.map((x) => x.id)).toEqual(['total', 'x', 'angle']);
    for (const step of d) expect(step.check(step.answer).ok, step.id).toBe(true);
    expect(buildTriangleAnglesLesson(ok({ ang1: '50', ang2: '60' })).map((x) => x.id)).toEqual(['total', 'known', 'missing']);
    const ext = buildTriangleAnglesLesson(ok({ mode: 'exterior', ang1: '40', ang3: '75' }));
    expect(ext[0].check('sum').ok).toBe(true);
    expect(ext[0].check('same').ok).toBe(false);
  });

  it('draws the real angles once they are known', () => {
    expect(figureAngles({ ...TRI_ANGLE_EMPTY, ang1: 'x', ang2: '2x', ang3: '3x' })).toEqual([30, 60, 90]);
    expect(figureAngles(TRI_ANGLE_EMPTY).reduce((a, b) => a + b, 0)).toBe(180);
  });
});


describe('triangle angles, around the app', () => {
  it('typed problems come here, not to the isosceles or right-triangle tools', () => {
    expect(detectProblem('The angles of a triangle measure x, 3x and 2x. Find x.')).toEqual({ type: 'triangleAngles', inputs: { mode: 'sum', tri: '', ang1: 'x', ang2: '3x', ang3: '2x', ext: '' } });
    expect(detectProblem('In triangle ABC, m∠A = 50° and m∠B = 60°. Find m∠C.')?.inputs).toMatchObject({ tri: 'ABC', ang1: '50', ang2: '60', ang3: '' });
    expect(detectProblem('In triangle ABC, the exterior angle at C is 115°, m∠A = 40°. Find m∠B.')?.inputs).toMatchObject({ mode: 'exterior', tri: 'BCA', ang1: '', ang3: '40', ext: '115' });
    expect(detectProblem('In triangle MNO, angle M is congruent to angle O. MN = 23, MO = 32. Find NO.')?.type).toBe('isosceles');
  });

  it('"another one like this" keeps the theorem and stays solvable', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const ext = similarProblem('triangleAngles', { ...TRI_ANGLE_EMPTY, mode: 'exterior', ang1: '40', ang3: '75' }, seed)!;
      expect(ext.mode).toBe('exterior');
      expect(solve(ext).kind, JSON.stringify(ext)).toBe('ok');
      const withX = similarProblem('triangleAngles', { ...TRI_ANGLE_EMPTY, ang1: 'x', ang2: '2x', ang3: '3x' }, seed)!;
      expect(solve(withX)).toMatchObject({ kind: 'ok', asked: { kind: 'x' } });
    }
  });

  it('has a full guide', () => {
    const cases: Record<string, string>[] = [{ ang1: 'x', ang2: '2x', ang3: '3x' }, { ang1: '50', ang2: '60' }, { mode: 'exterior', ang1: '40', ang3: '75' }];
    for (const inputs of cases) {
      const g = guideTriangleAngles(ok(inputs));
      expect(g.plan.length).toBeGreaterThan(1);
      expect(g.khan.length).toBeGreaterThan(0);
      expect(JSON.stringify(g)).not.toMatch(/undefined|NaN/);
    }
  });
});
