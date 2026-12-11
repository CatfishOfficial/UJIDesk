import { describe, expect, it } from 'vitest';
import { Editor, toText } from '../../components/tools/graph/mathfield/model';
import { runProgram } from './program';
import { UJI_BOX, UJI_LINES, UJI_SQUISH, isUjiEgg, ujiSquish } from './ujiEgg';

describe('the UJI easter egg', () => {
  it('wakes up for UJI in capitals only', () => {
    expect(isUjiEgg('UJI')).toBe(true);
    expect(isUjiEgg(' U J I ')).toBe(true);
    for (const s of ['uji', 'Uji', 'UJ', 'UJIx', 'y=UJI', '']) expect(isUjiEgg(s), s).toBe(false);
  });

  it('is what the math field hands over when you type U, J, I', () => {
    const e = new Editor('');
    for (const k of 'UJI') e.type(k);
    expect(isUjiEgg(toText(e.root))).toBe(true);
  });

  it('sits quietly before Enter: no error, no sliders offered, nothing drawn', () => {
    const [r] = runProgram([{ id: 'a', text: 'UJI' }]);
    expect(r.status).toBe('empty');
    expect(r.error).toBeUndefined();
    expect(r.missing).toBeUndefined();
    expect(r.plots).toHaveLength(0);
    // Other capitals still get the usual nudge.
    expect(runProgram([{ id: 'a', text: 'UJK' }])[0].missing).toEqual(['U', 'J', 'K']);
  });

  it('after Enter draws all the letters from that one line', () => {
    const [r, other] = runProgram([
      { id: 'a', text: 'UJI', egg: true },
      { id: 'b', text: 'y = x' },
    ]);
    expect(r.status).toBe('ok');
    expect(r.plots).toHaveLength(UJI_LINES.length);
    expect(other.plots).toHaveLength(1);
    // Every segment parses on its own.
    for (const text of UJI_LINES) expect(runProgram([{ id: 'l', text }])[0].plots, text).toHaveLength(1);
  });

  it('squashes the letters a little top to bottom, and stays inside its frame', () => {
    const [r] = runProgram([{ id: 'a', text: 'UJI', egg: true }]);
    // The U's bottom (y = -6 as drawn) and the J's top (y = 4) come in.
    const ys = r.plots.flatMap((p) => {
      if (p.type !== 'fx') return [];
      const out: number[] = [];
      for (let x = UJI_BOX.xmin; x <= UJI_BOX.xmax; x += 0.01) {
        const y = p.f(x);
        if (Number.isFinite(y)) out.push(y);
      }
      return out;
    });
    expect(Math.min(...ys)).toBeCloseTo(ujiSquish(-6), 6);
    expect(Math.max(...ys)).toBeCloseTo(ujiSquish(4), 6);
    expect(ujiSquish(4) - ujiSquish(-6)).toBeCloseTo(10 * UJI_SQUISH, 9);
    expect(UJI_SQUISH).toBeLessThan(1);
  });
});
