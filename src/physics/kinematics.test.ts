import { describe, expect, it } from 'vitest';
import { KIN_EMPTY, projectilePath, solveKinematics, type KinResult } from './kinematics';
import { buildKinLesson, checkMeasured, guideKinematics } from './lesson';
import { detectProblem } from '../math/detect';
import { similarProblem } from '../math/similar';

const solve = (patch: Record<string, string>) => solveKinematics({ ...KIN_EMPTY, ...patch });
const ok = (r: KinResult) => {
  if (!r.ok) throw new Error(r.error);
  return r;
};
const text = (r: KinResult, name: string) => ok(r).answers.find((a) => a.name === name)?.text;

// Every expected answer below was worked out by hand, not by UJI.
describe('constant acceleration', () => {
  it('finds v without the time, using the equation that leaves t out', () => {
    // v = √(5² + 2·2·10) = √65 = 8.06 m/s
    const r = ok(solve({ mode: 'suvat', find: 'v', v0: '5', a: '2', d: '10' }));
    expect(text(r, 'v')).toBe('8.06 m/s');
    expect(r.equation?.skips).toBe('t');
  });

  it('finds the stopping distance without the acceleration', () => {
    // From 20 m/s to rest in 5 s: d = ½(20 + 0)·5 = 50 m
    const r = ok(solve({ mode: 'suvat', find: 'd', v0: '20', v: '0', t: '5' }));
    expect(text(r, 'd')).toBe('50 m');
    expect(r.equation?.skips).toBe('a');
  });

  it('gives both times when a thrown ball passes a height twice', () => {
    // 3 = 10t − 4.9t²  →  t = (10 ± √41.2) / 9.8 = 0.365 s or 1.68 s
    const r = ok(solve({ mode: 'suvat', find: 't', v0: '10', a: '-9.8', d: '3' }));
    const t = r.answers[0];
    expect([t.text, ...(t.others ?? [])].sort()).toEqual(['0.365 s', '1.68 s']);
  });

  it('works in other units', () => {
    // 72 km/h = 20 m/s; stopping at 4 m/s² takes 20²/8 = 50 m = 0.0500 km
    expect(text(solve({ mode: 'suvat', find: 'd', v0: '72', v0U: 'km/h', v: '0', a: '-4', dU: 'km' }), 'd')).toBe('0.0500 km');
  });

  it('takes v the same way as v₀, and says so', () => {
    const r = ok(solve({ mode: 'suvat', find: 'v', v0: '-5', a: '-2', d: '-10' }));
    expect(text(r, 'v')).toBe('−8.06 m/s');
    expect(r.assumptions.join(' ')).toMatch(/same sign/);
  });

  it('explains what’s missing or impossible', () => {
    expect(solve({ mode: 'suvat', find: 'v', v0: '5', a: '2' })).toMatchObject({ ok: false, field: 't' });
    expect(solve({ mode: 'suvat', find: 'v', v0: '5 kg', a: '2', d: '10' })).toMatchObject({ ok: false, field: 'v0', error: expect.stringMatching(/Just the number/) });
    // With its own unit typed, the number still means one thing.
    expect(solve({ mode: 'suvat', find: 'v', v0: '18 km/h', a: '2', t: '10' })).toEqual(solve({ mode: 'suvat', find: 'v', v0: '5', a: '2', t: '10' }));
    // Slowing at 2 m/s² from 5 m/s stops after 6.25 m, so it never covers 10 m.
    expect(solve({ mode: 'suvat', find: 'v', v0: '5', a: '-2', d: '10' })).toMatchObject({ ok: false, error: expect.stringMatching(/never reaches/) });
  });
});

describe('free fall', () => {
  it('times a drop from 20 m', () => {
    // t = √(2·20 / 9.8) = 2.02 s
    expect(text(solve({ mode: 'fall', find: 't', h: '20' }), 't')).toBe('2.02 s');
    // At g = 10: t = √4 = 2 s exactly, so it prints whole like other exact answers
    expect(text(solve({ mode: 'fall', find: 't', h: '20', g: '10' }), 't')).toBe('2 s');
  });

  it('finds the landing speed and the height', () => {
    // v = √(2·9.8·20) = 19.8 m/s; falling 3 s: h = ½·9.8·9 = 44.1 m
    expect(text(solve({ mode: 'fall', find: 'v', h: '20' }), 'v')).toBe('19.8 m/s');
    expect(text(solve({ mode: 'fall', find: 'h', t: '3' }), 'h')).toBe('44.1 m');
    // Thrown down at 5 m/s for 2 s: v = 5 + 19.6 = 24.6 m/s
    expect(text(solve({ mode: 'fall', find: 'v', t: '2', v0: '5' }), 'v')).toBe('24.6 m/s');
  });
});

describe('projectiles', () => {
  it('matches the textbook: 20 m/s at 30°', () => {
    // v_y = 10, v_x = 17.32; T = 20/9.8 = 2.04 s; R = 35.3 m; H = 100/19.6 = 5.10 m
    const r = ok(solve({ mode: 'projectile', v0: '20', angle: '30' }));
    expect(text(r, 'T')).toBe('2.04 s');
    expect(text(r, 'R')).toBe('35.3 m');
    expect(text(r, 'H')).toBe('5.10 m');
    expect(text(r, 'v_f')).toMatch(/^20(\.0)? m\/s$/);
  });

  it('launched level off a 20 m cliff at 10 m/s', () => {
    // T = √(40/9.8) = 2.02 s; R = 20.2 m; v_f = √(100 + 19.8²) = 22.2 m/s
    const r = ok(solve({ mode: 'projectile', v0: '10', angle: '0', y0: '20' }));
    expect(text(r, 'T')).toBe('2.02 s');
    expect(text(r, 'R')).toBe('20.2 m');
    expect(text(r, 'v_f')).toBe('22.2 m/s');
  });

  it('draws the path from the same numbers', () => {
    const r = ok(solve({ mode: 'projectile', v0: '20', angle: '30' }));
    const path = projectilePath(r.si);
    expect(path[0]).toEqual({ x: 0, y: 0 });
    expect(path.at(-1)!.x).toBeCloseTo(r.si.R, 6);
    expect(Math.max(...path.map((p) => p.y))).toBeCloseTo(r.si.H, 2);
  });

  it('refuses angles it can’t use', () => {
    expect(solve({ mode: 'projectile', v0: '20', angle: '120' })).toMatchObject({ ok: false, field: 'angle' });
    expect(solve({ mode: 'projectile', v0: '20', angle: '0' })).toMatchObject({ ok: false, field: 'angle' });
  });
});

describe('river crossing', () => {
  it('adds the velocities: 4 m/s across a 3 m/s current, 100 m wide', () => {
    // v = 5 m/s; θ = atan(3/4) = 36.9°; t = 100/4 = 25 s; drift = 3·25 = 75 m
    const r = ok(solve({ mode: 'river', vb: '4', vc: '3', w: '100' }));
    expect(text(r, 'v')).toBe('5 m/s');
    expect(text(r, 'θ')).toBe('36.9°');
    expect(text(r, 't')).toBe('25 s');
    expect(text(r, 'x')).toBe('75 m');
  });
});

it('gives the same answer every time', () => {
  const a = solve({ mode: 'projectile', v0: '23.5', angle: '41', y0: '1.8' });
  expect(JSON.stringify(solve({ mode: 'projectile', v0: '23.5', angle: '41', y0: '1.8' }))).toBe(JSON.stringify(a));
});

describe('recognizing motion problems', () => {
  const kin = (text: string) => {
    const d = detectProblem(text);
    return d?.type === 'kinematics' ? d.inputs : null;
  };
  it('reads drops, launches and river crossings', () => {
    expect(kin('A rock is dropped from a height of 20 m. How long does it take to hit the ground?')).toMatchObject({ mode: 'fall', find: 't', h: '20', hU: 'm' });
    expect(kin('A ball is dropped from 45 m. How fast is it going when it lands?')).toMatchObject({ mode: 'fall', find: 'v', h: '45' });
    expect(kin('A ball is launched at 20 m/s at 30° above the horizontal.')).toMatchObject({ mode: 'projectile', v0: '20', v0U: 'm/s', angle: '30' });
    expect(kin('A stone is thrown horizontally at 10 m/s off a 20 m cliff.')).toMatchObject({ mode: 'projectile', v0: '10', angle: '0', y0: '20' });
    expect(kin('A boat heads straight across a 100 m wide river at 4 m/s. The current flows at 3 m/s.')).toMatchObject({ mode: 'river', vb: '4', vc: '3', w: '100' });
    expect(kin('A river 60 m wide has a 2 m/s current, and a swimmer swims straight across at 1.5 m/s.')).toMatchObject({ mode: 'river', vb: '1.5', vc: '2', w: '60' });
  });

  it('leaves other problems alone', () => {
    expect(kin('In triangle ABC, angle A = 50° and angle B = 60°. Find angle C.')).toBeNull();
    expect(kin('area of a circle with radius 5 m')).toBeNull();
    expect(detectProblem('x^2 - 5x + 6 = 0')?.type).toBe('quadratic');
  });
});

describe('lessons', () => {
  const cases: Record<string, string>[] = [
    { mode: 'suvat', find: 'v', v0: '5', a: '2', d: '10' },
    { mode: 'suvat', find: 't', v0: '10', a: '-9.8', d: '3' },
    { mode: 'fall', find: 't', h: '20' },
    { mode: 'projectile', v0: '20', angle: '30' },
    { mode: 'projectile', v0: '10', angle: '0', y0: '20' },
    { mode: 'river', vb: '4', vc: '3', w: '100' },
  ];
  it('accept their own answers, and rounded ones', () => {
    for (const c of cases) {
      const r = ok(solve(c));
      const steps = buildKinLesson(r);
      expect(steps.length, c.mode).toBeGreaterThan(0);
      for (const d of steps) {
        expect(d.check(d.answer).ok, `${c.mode} ${d.id}`).toBe(true);
        if (d.input.kind === 'number') expect(d.check(`${Number(d.answer).toPrecision(3)}`).ok, `${c.mode} ${d.id} rounded`).toBe(true);
      }
      expect(guideKinematics(r).khan.length).toBeGreaterThan(0);
    }
  });

  it('says why a wrong equation won’t do', () => {
    const r = ok(solve({ mode: 'suvat', find: 'v', v0: '5', a: '2', d: '10' }));
    const pick = buildKinLesson(r)[0];
    expect(pick.check('no-d')).toMatchObject({ ok: false, feedback: expect.stringMatching(/needs .*t.*weren’t given/) });
    expect(pick.check('no-v')).toMatchObject({ ok: false, feedback: expect.stringMatching(/leaves out/) });
    expect(checkMeasured('35.3 m', [35.348])).toMatchObject({ ok: true });
    expect(checkMeasured('-35.3', [35.348])).toMatchObject({ ok: false, feedback: expect.stringMatching(/sign/) });
    expect(checkMeasured('40', [35.348]).ok).toBe(false);
  });
});

it('makes similar problems that work out', () => {
  const cases: Record<string, string>[] = [{ mode: 'suvat', find: 'v', v0: '5', a: '2', d: '10' }, { mode: 'projectile', v0: '20', angle: '30' }, { mode: 'river', vb: '4', vc: '3', w: '100' }];
  for (const c of cases) {
    const next = similarProblem('kinematics', { ...KIN_EMPTY, ...c }, 7)!;
    expect(next.mode).toBe(c.mode);
    expect(solveKinematics(next).ok).toBe(true);
  }
});
