import { describe, expect, it } from 'vitest';
import { read } from '../math/expr';
import { absolutely, converges, known, shapeOf, term, total } from './seriesTests';

/** "n!" is written abs(n) here, the way series.tsx hands it over. */
const T = (s: string) => term(read(s, 'a', 'n'));
const CASES: [string, 'abs' | 'cond' | 'no', number?, number?][] = [
  ['1/n^2', 'abs', 1, Math.PI ** 2 / 6], ['1/n', 'no'], ['1/sqrt(n)', 'no'], ['1/n^1.5', 'abs', 1, 2.6123753], ['1/n^1.1', 'abs'],
  ['(-1)^n/n', 'cond', 1, -Math.LN2], ['(-1)^n/n^2', 'abs', 1, -(Math.PI ** 2) / 12], ['(-1)^n/sqrt(n)', 'cond'], ['(-1)^n', 'no'], ['(-1)^n n/(n+1)', 'no'],
  ['(1/2)^n', 'abs', 0, 2], ['3(-1/4)^n', 'abs', 0, 2.4], ['1.01^n', 'no'], ['0.999^n', 'abs', 0, 1000], ['1/abs(n)', 'abs', 0, Math.E], ['2^n/abs(n)', 'abs', 0, Math.E ** 2],
  ['abs(n)/n^n', 'abs'], ['n^n/abs(n)', 'no'], ['abs(n)/100^n', 'no'], ['abs(2n)/(abs(n))^2', 'no'], ['(abs(n))^2/abs(2n)', 'abs'], ['n^5/2^n', 'abs'],
  ['(2n+1)/(n^3+4)', 'abs'], ['n/(n^2+1)', 'no'], ['n/(2n+1)', 'no'], ['1/(n ln(n))', 'no'], ['1/(n (ln(n))^2)', 'abs'], ['ln(n)/n^2', 'abs'], ['ln(n)/n', 'no'], ['sin(1/n)', 'no'], ['1/(n^2-n)', 'abs', 2, 1], ['1-cos(1/n)', 'abs'], ['5', 'no'], ['e^(-n)', 'abs', 0, 1 / (1 - 1 / Math.E)],
];
describe('series tests', () => {
  for (const [s, want, from, sum] of CASES)
    it(`${s} → ${want}`, () => {
      const q = shapeOf(T(s))!;
      expect(q).not.toBeNull();
      expect(absolutely(q) ? 'abs' : converges(q) ? 'cond' : 'no').toBe(want);
      if (sum !== undefined) expect(total(T(s), q, from!)!).toBeCloseTo(sum, 5);
    });
  it('says so when the signs have no pattern', () => expect(shapeOf(T('sin(n)/n'))).toBeNull());
  it('knows famous sums', () => { expect(known(Math.PI ** 2 / 6)).toBe('{π^{2}/6}'); expect(known(-Math.LN2)).toBe('-ln(2)'); expect(known(0.75)).toBe('{3/4}'); expect(known(1.2345678)).toBeNull(); });
});
