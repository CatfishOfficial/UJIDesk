import { describe, expect, it } from 'vitest';
import { buildMidsegmentLesson, figureAngles, MID_EMPTY, solveMidsegment } from './midsegment';
import { guideMidsegment } from './teaching';
import { detectProblem } from './detect';

// △RST with U, V, W the midpoints of RS, ST and RT; corners 2x + 5, 3x and 4x − 10 make x = 205/9… so use ones that come out whole.
const RST = { ...MID_EMPTY, tri: 'RST', mid1: 'V', mid2: 'W', mid3: 'U', ang1: '2x + 5', ang2: '3x', ang3: '4x - 5' };
// 2x + 5 + 3x + 4x − 5 = 9x = 180, so x = 20: ∠R = 45°, ∠S = 60°, ∠T = 75°.

describe('corner angles written with x', () => {
  it('finds x from the 180° sum', () => {
    const r = solveMidsegment({ ...RST, find: 'x' });
    expect(r.kind === 'angle' && r.answerPlain).toBe('x = 20');
    if (r.kind !== 'angle') return;
    expect(r.what).toBeNull();
    expect(r.steps[0].eq).toContain('x = 20');
    expect(r.steps[1].eq).toContain('∠R = 2(20) + 5 = 45°');
  });

  it('then finds any angle in the figure with the corners it gives', () => {
    const at = (find: string) => {
      const r = solveMidsegment({ ...RST, find });
      if (r.kind !== 'angle') throw new Error(r.kind === 'error' ? r.message : r.kind);
      return r;
    };
    expect(at('RWU').answerPlain).toBe('∠RWU = 75°'); // copies ∠T
    expect(at('UWV').answerPlain).toBe('∠UWV = 60°'); // the inner angle at W copies ∠S
    expect(at('RWV').answerPlain).toBe('∠RWV = 135°'); // 180° − ∠R
    expect(at('RWU').steps.map((s) => s.id).slice(0, 2)).toEqual(['xsum', 'xsub']);
  });

  it('teaches x first, then the corner the rest leans on', () => {
    for (const find of ['x', 'RWU', 'UWV', 'RWV', 'R', 'URW']) {
      const r = solveMidsegment({ ...RST, find });
      if (r.kind === 'error') throw new Error(`${find}: ${r.message}`);
      const ds = buildMidsegmentLesson(r);
      expect(ds[0].id, find).toBe('x');
      for (const d of ds) {
        expect(d.check(d.answer).ok, `${find}/${d.id} rejects ${d.answer}`).toBe(true);
        expect(`${d.teach} ${d.why}`).not.toMatch(/undefined|NaN|\$\{/);
      }
      expect(JSON.stringify(guideMidsegment(r))).not.toMatch(/undefined|NaN/);
    }
    const r = solveMidsegment({ ...RST, find: 'RWU' });
    if (r.kind === 'error') throw new Error();
    const sub = buildMidsegmentLesson(r).find((d) => d.id === 'xsub')!;
    expect(sub.answer).toBe('75'); // ∠T, which ∠RWU copies
    expect(sub.check('20').ok).toBe(false); // that's x, not the angle
  });

  it('draws the real triangle once x is known', () => {
    expect(figureAngles(RST).map(Math.round)).toEqual([45, 60, 75]);
  });

  it('says what is wrong', () => {
    const err = (extra: Record<string, string>) => {
      const r = solveMidsegment({ ...RST, find: 'x', ...extra });
      return r.kind === 'error' ? r.message : null;
    };
    expect(err({ ang3: '' })).toMatch(/all three angles/);
    expect(err({ ang1: '2x', ang2: '3x', ang3: '180 - 5x' })).toMatch(/cancel out/);
    expect(err({ ang3: '4x - 200' })).toMatch(/between 0° and 180°/);
    expect(err({ ang1: '2y + 5' })).toMatch(/one letter/);
    expect(solveMidsegment({ ...RST, ang1: '45', ang2: '60', ang3: '75', find: 'x' }).kind).toBe('error');
  });

  it('typed problems with angles in x stay on the angles side', () => {
    const d = detectProblem('U, V, and W are the midpoints of RS, ST, and RT. m∠R = 2x + 5, m∠S = 3x, m∠T = 4x - 5. Find x.');
    expect(d?.type).toBe('midsegment');
    expect(d?.inputs).toMatchObject({ mode: 'angles', ang1: '2x + 5', ang2: '3x', ang3: '4x - 5', find: 'x' });
    const r = solveMidsegment(d!.inputs);
    expect(r.kind === 'angle' && r.answerPlain).toBe('x = 20');
  });
});
