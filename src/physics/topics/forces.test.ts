import { describe, expect, it } from 'vitest';
import { solveTopic, topicEmpty, buildTopicLesson, topicQuantities, type TopicOk } from '../topic';
import { FORCES } from './forces';

const run = (inputs: Record<string, string>) => solveTopic(FORCES, { ...topicEmpty(FORCES), ...inputs });
const ok = (inputs: Record<string, string>) => {
  const r = run(inputs);
  if (!r.ok) throw new Error(r.error);
  return r as TopicOk;
};
const val = (r: TopicOk, name: string) => r.si[name];

describe('Forces', () => {
  it("Newton's second law, any way round", () => {
    expect(val(ok({ mode: 'newton', find: 'a', F: '20', m: '4' }), 'a')).toBeCloseTo(5, 9);
    expect(val(ok({ mode: 'newton', find: 'F', m: '1500', a: '2' }), 'F')).toBeCloseTo(3000, 9);
    expect(val(ok({ mode: 'newton', find: 'm', F: '12', a: '3' }), 'm')).toBeCloseTo(4, 9);
    // 500 g is 0.5 kg.
    expect(val(ok({ mode: 'newton', find: 'a', F: '2', m: '500', mU: 'g' }), 'a')).toBeCloseTo(4, 9);
  });
  it('friction on a level floor', () => {
    // 50 N on 10 kg, μ = 0.3: N = 98, f = 29.4, a = 2.06.
    const r = ok({ mode: 'friction', F: '50', m: '10', mu: '0.3' });
    expect(r.si.a).toBeCloseTo(2.06, 9);
    expect(r.si.f).toBeCloseTo(29.4, 9);
    expect(r.main.map((a) => a.name)).toEqual(['a']);
    // Too weak a push: it stays put.
    const stuck = ok({ mode: 'friction', F: '20', m: '10', mu: '0.3' });
    expect(stuck.verdict).toMatch(/stays put/);
    expect(stuck.si.f_max).toBeCloseTo(29.4, 9);
  });
  it('a block on an incline', () => {
    // 30°, μ = 0.2: a = g (sin 30 − 0.2 cos 30) = 9.8 (0.5 − 0.17321) = 3.2026.
    const r = ok({ mode: 'incline', m: '2', angle: '30', mu: '0.2' });
    expect(r.si.a).toBeCloseTo(9.8 * (0.5 - 0.2 * Math.cos(Math.PI / 6)), 6);
    expect(r.si.N).toBeCloseTo(2 * 9.8 * Math.cos(Math.PI / 6), 6);
    // With a length, the time and speed at the bottom: L = 4 m, no friction → a = 4.9, t = √(8/4.9).
    const s = ok({ mode: 'incline', m: '1', angle: '30', L: '4' });
    expect(s.si.t).toBeCloseTo(Math.sqrt(8 / 4.9), 6);
    expect(s.si.v).toBeCloseTo(4.9 * Math.sqrt(8 / 4.9), 6);
    // tan 10° = 0.176 < 0.3: it doesn't slide.
    expect(ok({ mode: 'incline', m: '1', angle: '10', mu: '0.3' }).verdict).toMatch(/stays put/);
  });
  it('an Atwood machine', () => {
    // 3 kg and 5 kg: a = 2 × 9.8 / 8 = 2.45, T = 2·3·5·9.8/8 = 36.75.
    const r = ok({ mode: 'atwood', m1: '3', m2: '5' });
    expect(r.si.a).toBeCloseTo(2.45, 9);
    expect(r.si.T).toBeCloseTo(36.75, 9);
    expect(r.verdict).toMatch(/right side goes down/);
  });
  it('the elevator scale', () => {
    // 60 kg, accelerating up at 2: N = 60 × 11.8 = 708.
    const r = ok({ mode: 'elevator', m: '60', a: '2' });
    expect(r.si.N).toBeCloseTo(708, 9);
    expect(r.si.m_app).toBeCloseTo(708 / 9.8, 9);
    expect(run({ mode: 'elevator', m: '60', a: '-12' }).ok).toBe(false);
  });
  it('says what is missing, in words', () => {
    const r = run({ mode: 'friction', F: '50' });
    expect(r).toMatchObject({ ok: false, field: 'm' });
    expect(!r.ok && r.error).toMatch(/^Give the mass/);
    expect(run({ mode: 'newton', find: 'a', F: '20', m: '-4' })).toMatchObject({ ok: false, field: 'm' });
  });
  it('builds a lesson and shares its values', () => {
    const r = ok({ mode: 'friction', F: '50', m: '10', mu: '0.3' });
    const lesson = buildTopicLesson(r);
    expect(lesson.length).toBe(4);
    expect(lesson[0].check(String(lesson[0].answer)).ok).toBe(true);
    const q = topicQuantities(r);
    expect(q.find((x) => x.key === 'a')).toMatchObject({ unit: 'm/s²' });
    expect(q.find((x) => x.key === 'F')).toMatchObject({ value: 50, unit: 'N' });
  });
  it('any positive g, as a linked Formula window can set it', () => {
    // 2 kg on an 89° ramp with g = 23480: N = 2 · 23480 · cos 89°.
    const r = ok({ mode: 'incline', m: '2', angle: '89', mu: '312', g: '23480' });
    expect(r.si.N).toBeCloseTo(2 * 23480 * Math.cos((89 * Math.PI) / 180), 6);
    expect(r.assumptions.join(' ')).toMatch(/g = 23480/);
    // Nonsense falls back to 9.8.
    expect(ok({ mode: 'incline', m: '1', angle: '30', g: '-4' }).assumptions.join(' ')).toMatch(/g = 9\.8 /);
  });
});
