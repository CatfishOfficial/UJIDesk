import { describe, expect, it } from 'vitest';
import kit, { SPLIT_HELP } from './rational';
import { back, split } from './partial';
import { mulPoly, polyEquals, trimPoly, type Poly } from '../../math/poly';
import { Rational } from '../../math/rational';
import { compute } from '../../math/calcCompute';
import { runKit } from '../kit';

const go = (e: string) => { const r = runKit(kit, { mode: 'split', e }); return r.ok ? r.answerPlain : `! ${r.error}`; };

describe('partial fractions', () => {
  it.each([
    ['(3x+5)/((x+1)(x+2))', '2/(x + 1) + 1/(x + 2)'],
    ['1/(x^2-4)', '1/(4(x − 2)) − 1/(4(x + 2))'],
    ['(2x+3)/(x-1)^2', '2/(x − 1) + 5/(x − 1)²'],
    ['(x^2+2)/(x(x^2+1))', '2/x − x/(x² + 1)'],
    ['(x^3+1)/(x^2-1)', '! '],
    ['x^3/(x^2-1)', 'x + 1/(2(x + 1)) + 1/(2(x − 1))'],
    ['5/(x+2)', '! That’s already'], ['x^2 + 1', '! There’s no letter on the bottom'], ['1/(x^4+1)', '! The bottom has a piece'], ['(y+1)/(y^2-y)', '2/(y − 1) − 1/y'],
  ])('%s', (e, out) => {
    const got = go(e);
    if (out.startsWith('!')) { if (e.startsWith('(x^3+1)')) expect(got).toBe('x + 1/(x − 1)'); else expect(got).toContain(out); return; }
    const sorted = (s: string) => s.replace(/ − /g, ' + −').split(' + ').sort().join(' + ');
    expect(sorted(got)).toBe(sorted(out));
  });

  it('adds back up to what it came from', () => {
    let seed = 11;
    const r = (n: number) => { seed = (seed * 48271) % 2147483647; return seed % n; };
    const R = Rational.of;
    for (let k = 0; k < 250; k++) {
      let d: Poly = [R(1 + r(3))];
      for (let j = 0; j < 1 + r(4); j++) d = mulPoly(d, r(4) ? [R(r(9) - 4), R(1 + r(2))] : [R(1 + r(5)), R(0), R(1)]);
      const n: Poly = trimPoly(Array.from({ length: 1 + r(6) }, () => R(r(13) - 6)));
      if (n.every((c) => c.isZero()) || d.length < 2) continue;
      const s = split(n, d, SPLIT_HELP);
      expect(polyEquals(trimPoly(back(s, d, SPLIT_HELP)), n), `${n.map(String)} over ${d.map(String)}`).toBe(true);
    }
  });

  it('writes an answer that’s worth the same as the question', () => {
    const at = (line: string, x: number) => { const r = compute(line.replace(/−/g, '-').replace(/²/g, '^2').replace(/³/g, '^3').replace(/x/g, `(${x})`), 'deg'); return 'error' in r ? NaN : Number(r.value.replace(/,/g, '').replace('−', '-')); };
    for (const e of ['(3x+5)/((x+1)(x+2))', '(2x+3)/((x-1)^2)', '(x^2+2)/(x(x^2+1))', 'x^3/(x^2-1)', '(7x-3)/(2x^2-5x-3)', '(x^2+1)/(x^2(x+3))', '4/(x^3-4x)', '(x+5)/((x^2+1)(x^2+4))', '3/(x^2+1)^2', '(x+1)/((x^2+1)(x^2+2)(x^2+5))', '(x+1)/((x^2+4)(x-3))', '(x^4+2)/(x^2+x)'])
      for (const x of [0.37, 5.3]) expect(at(go(e), x), `${e} at ${x}: ${go(e)}`).toBeCloseTo(at(e.replace(/\)\(/g, ')*(').replace(/([x\d])\(/g, '$1*('), x), 6);
  });
});
