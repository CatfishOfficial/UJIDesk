import { describe, expect, it } from 'vitest';
import { PYTHAG_EMPTY, buildPythagMultiLesson, formatAnswer, guidePythagMulti, solvePythagMulti } from './pythagMulti';
import { sqrtRational } from './surd';
import { Rational } from './rational';
import { toPlain } from './markup';

const two = (t: Record<string, string>) => solvePythagMulti({ ...PYTHAG_EMPTY, mode: 'two', ...t });
const trap = (t: Record<string, string>) => solvePythagMulti({ ...PYTHAG_EMPTY, mode: 'trap', ...t });
const plain = (r: ReturnType<typeof solvePythagMulti>) => {
  if (r.kind === 'error') throw new Error(r.message);
  return r.answerPlain;
};

// Lesson 5.4, "Multi-Step Pythagorean Theorem", Try It 1–6.
describe('the worksheet', () => {
  it('1: right trapezoid 11, 5, width 8 → 10', () => {
    expect(plain(trap({ h1: '11', h2: '5', w: '8' }))).toBe('x = 10');
  });
  it('2: legs 8, 6 give s; s is a leg with hypotenuse 26 → 24', () => {
    expect(plain(two({ a: '8', b: '6', link: 'a', c2: '26' }))).toBe('x = 24');
  });
  it('3: legs 8, 6 give s; legs s and 9 → √181 ≈ 13.5', () => {
    expect(plain(two({ a: '8', b: '6', link: 'a', b2: '9', form: 'tenth' }))).toBe('x ≈ 13.5');
    expect(plain(two({ a: '8', b: '6', link: 'a', b2: '9' }))).toBe('x = √181 ≈ 13.45');
  });
  it('4: legs 5, 12 give s; s is a leg with hypotenuse 15 → 2√14', () => {
    expect(plain(two({ a: '5', b: '12', link: 'b', c2: '15', form: 'radical' }))).toBe('x = 2√14');
  });
  it('5: legs 5, 12 give s; legs s and 7 → √218 ≈ 14.8', () => {
    expect(plain(two({ a: '5', b: '12', link: 'a', b2: '7', form: 'tenth' }))).toBe('x ≈ 14.8');
  });
  it('6: right trapezoid 9, 5, width 6 → 2√13', () => {
    expect(plain(trap({ h1: '9', h2: '5', w: '6', form: 'radical' }))).toBe('x = 2√13');
  });
});

describe('multi-step details', () => {
  it('keeps an irrational shared side exact into the second triangle', () => {
    // s = √(4² + 5²) = √41, then x² = 41 + 8² = 105.
    const r = two({ a: '4', b: '5', link: 'a', b2: '8', form: 'radical' });
    expect(plain(r)).toBe('x = √105');
    if (r.kind !== 'two') throw new Error();
    expect(toPlain(r.steps.find((s) => s.id === 'carry')!.eq)).toContain('41');
  });

  it('a shared side can be triangle 1’s leg and triangle 2’s hypotenuse', () => {
    // s = √(13² − 5²) = 12, then x = √(12² − 9²) = √63 = 3√7.
    expect(plain(two({ a: '5', c: '13', link: 'c', a2: '9', form: 'radical' }))).toBe('x = 3√7');
  });

  it('finds the width of a right trapezoid from its slanted side', () => {
    expect(plain(trap({ h1: '5', h2: '11', s: '10' }))).toBe('x = 8');
  });

  it('says what’s wrong', () => {
    expect(two({ a: '8', b: '6', c: '10', link: 'a', b2: '9' })).toMatchObject({ kind: 'error', field: 'c' });
    expect(two({ a: '8', link: 'a', b2: '9' })).toMatchObject({ kind: 'error' });
    expect(two({ a: '8', b: '6', b2: '9' })).toMatchObject({ kind: 'error', field: 'link' });
    expect(two({ a: '8', b: '6', link: 'a', a2: '3', b2: '9' })).toMatchObject({ kind: 'error', field: 'a2' });
    // s = 10 can't be a leg of a triangle whose hypotenuse is 9.
    expect(two({ a: '8', b: '6', link: 'a', c2: '9' })).toMatchObject({ kind: 'error' });
    expect(trap({ h2: '5', w: '8', s: '10' })).toMatchObject({ kind: 'error', field: 'h1' });
    expect(trap({ h1: '5', h2: '5', w: '8' })).toMatchObject({ kind: 'error' });
    expect(trap({ h1: '11', h2: '5', s: '4' })).toMatchObject({ kind: 'error', field: 's' });
  });

  it('builds a lesson whose answers are the solution’s', () => {
    const r = two({ a: '8', b: '6', link: 'a', b2: '9', form: 'tenth' });
    if (r.kind === 'error') throw new Error();
    const d = buildPythagMultiLesson(r, 'tenth');
    expect(d.map((x) => x.id)).toEqual(['t1-which', 't1-square', 't1-root', 'link', 't2-which', 't2-square', 't2-root']);
    for (const x of d) expect(x.check(x.answer).ok, x.id).toBe(true);
    expect(d.find((x) => x.id === 't2-root')!.check('13.5').ok).toBe(true);
    expect(d.find((x) => x.id === 't2-square')!.answer).toBe('181');
    expect(guidePythagMulti(r, 'tenth').goal).toContain('nearest tenth');

    const t = trap({ h1: '11', h2: '5', w: '8' });
    if (t.kind === 'error') throw new Error();
    const td = buildPythagMultiLesson(t, '');
    expect(td[0].id).toBe('gap');
    for (const x of td) expect(x.check(x.answer).ok, x.id).toBe(true);
  });
});

describe('formatAnswer', () => {
  const s = (n: number) => sqrtRational(Rational.of(BigInt(n), 1n));
  it('follows the form the problem asks for', () => {
    expect(formatAnswer('x', s(52), 'radical').answerPlain).toBe('x = 2√13');
    expect(formatAnswer('x', s(52), 'tenth').answerPlain).toBe('x ≈ 7.2');
    expect(formatAnswer('x', s(52), '').answerPlain).toBe('x = 2√13 ≈ 7.21');
    expect(formatAnswer('x', s(100), 'tenth').answerPlain).toBe('x = 10');
    expect(formatAnswer('x', s(100), '').answerPlain).toBe('x = 10');
  });
});
