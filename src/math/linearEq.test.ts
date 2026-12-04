import { describe, expect, it } from 'vitest';
import { buildLinearEqLesson, linEqGraph, readLinearEq, solveLinearEq } from './linearEq';
import { toPlain } from './markup';
import { detectProblem } from './detect';
import { similarProblem } from './similar';
import { guideLinearEq } from './teaching';

const solve = (src: string) => {
  const r = readLinearEq(src);
  if (!r.ok) throw new Error(r.error);
  return solveLinearEq(r.value);
};
const titles = (src: string) => {
  const r = solve(src);
  return r.kind === 'error' ? [] : r.steps.map((s) => s.title);
};

describe('solve for x', () => {
  it('the worksheet: 6x − 2 = 2x + 22 → 6, the way it is done on paper', () => {
    const r = solve('6x − 2 = 2x + 22');
    expect(r.kind === 'one' && r.answerPlain).toBe('x = 6');
    expect(titles('6x − 2 = 2x + 22')).toEqual(['Subtract 2x from both sides', 'Add 2 to both sides', 'Divide both sides by 4', 'Check: put x = 6 back in']);
    if (r.kind === 'one') {
      expect(toPlain(r.steps[0].eq)).toBe('4x - 2 = 22');
      expect(toPlain(r.steps[3].eq)).toContain('6(6) - 2 = 34');
    }
    expect(solve('3x + 4 = 19').kind === 'one' && (solve('3x + 4 = 19') as { answerPlain: string }).answerPlain).toBe('x = 5');
  });

  it('distributes, combines like terms and clears fractions', () => {
    expect(titles('3(x + 4) = 2x − 1')[0]).toBe('Distribute, then combine like terms on each side');
    expect((solve('3(x + 4) = 2x − 1') as { answerPlain: string }).answerPlain).toBe('x = −13');
    expect(titles('2x + 3x − 4 = 11')[0]).toBe('Combine like terms on each side');
    expect((solve('2x + 3x − 4 = 11') as { answerPlain: string }).answerPlain).toBe('x = 3');
    expect(titles('x/2 + 1 = 5')[0]).toBe('Multiply both sides by 2 to clear the fractions');
    expect((solve('x/2 + 1 = 5') as { answerPlain: string }).answerPlain).toBe('x = 8');
    expect((solve('2x + 1 = 8') as { answerPlain: string }).answerPlain).toBe('x = 7/2 ≈ 3.5');
  });

  it('keeps the x term positive: takes the smaller one, then writes x on the left', () => {
    expect(titles('2x + 5 = 5x − 4').slice(0, 2)).toEqual(['Subtract 2x from both sides', 'Write it with x on the left']);
    expect((solve('2x + 5 = 5x − 4') as { answerPlain: string }).answerPlain).toBe('x = 3');
    expect(titles('-3x + 2 = 5x - 14')[0]).toBe('Add 3x to both sides');
    expect((solve('10 = 3x + 1') as { answerPlain: string }).answerPlain).toBe('x = 3');
  });

  it('no solution, every number, and other letters', () => {
    expect(solve('2x + 3 = 2x + 5').kind).toBe('none');
    expect(solve('3(x + 2) = 3x + 6').kind).toBe('all');
    expect((solve('4y = 20') as { answerPlain: string }).answerPlain).toBe('y = 5');
  });

  it('says what is wrong with input it can’t solve', () => {
    expect(readLinearEq('6x - 2').ok).toBe(false);
    expect(readLinearEq('x^2 = 4').ok).toBe(false);
    expect(readLinearEq('Solve for x: 6x − 2 = 2x + 22').ok).toBe(true);
  });

  it('teaches each move and checks the answers', () => {
    const r = solve('6x − 2 = 2x + 22');
    if (r.kind === 'error') throw new Error();
    const d = buildLinearEqLesson(r);
    expect(d.map((x) => x.id)).toEqual(['move', 'coef', 'const', 'x']);
    for (const step of d) expect(step.check(step.answer).ok, step.id).toBe(true);
    expect(d[0].check('divide').ok).toBe(false);
    expect(d[3].check('5').ok).toBe(false);
    expect(buildLinearEqLesson(solve('2x + 3 = 2x + 5') as never).map((x) => x.id)).toEqual(['move', 'end']);
    // The two sides as lines meet at the answer.
    expect(linEqGraph(r)).toEqual({ text: 'y = 6x - 2', more: ['y = 2x + 22'], points: [[6, 34]] });
  });
});


describe('solve for x, around the app', () => {
  it('typed problems with one unknown come here; lines and finished answers don’t', () => {
    expect(detectProblem('6x − 2 = 2x + 22')?.type).toBe('linearEq');
    expect(detectProblem('Solve for x: 3(x + 4) = 2x − 1')?.type).toBe('linearEq');
    expect(detectProblem('3x + 4y = 12')?.type).toBe('standardToSlope');
    expect(detectProblem('x^2 - 5x + 6 = 0')?.type).toBe('quadratic');
    expect(detectProblem('x = 4')?.type).not.toBe('linearEq');
  });

  it('"another one like this" stays solvable and the same kind', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const both = similarProblem('linearEq', { eq: '6x − 2 = 2x + 22' }, seed)!;
      expect(solve(both.eq).kind, both.eq).toBe('one');
      const brackets = similarProblem('linearEq', { eq: '3(x + 4) = 2x − 1' }, seed)!;
      expect(brackets.eq).toContain('(');
      expect(solve(brackets.eq).kind, brackets.eq).toBe('one');
    }
  });

  it('has a full guide', () => {
    const r = solve('6x − 2 = 2x + 22');
    if (r.kind === 'error') throw new Error();
    const g = guideLinearEq('6x − 2 = 2x + 22', r);
    expect(g.plan.length).toBeGreaterThan(2);
    expect(g.khan.length).toBeGreaterThan(0);
    expect(g.check).toContain('34');
    expect(JSON.stringify(g)).not.toMatch(/undefined|NaN/);
  });
});
