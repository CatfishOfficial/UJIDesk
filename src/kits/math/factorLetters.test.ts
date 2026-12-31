import { describe, expect, it } from 'vitest';
import kit from './polynomials';
import { runKit } from '../kit';
import { join, readParts } from './like';
import { parseMarkup } from '../../math/markup';

const go = (f: string) => { const r = runKit(kit, { mode: 'factor', f }); return r.ok ? r.answerPlain : `! ${r.error}`; };

describe('factoring with more than one letter', () => {
  it.each([
    ['3x^2y + 6xy^2', '3xy(x + 2y)'], ['2ab + 4a', '2a(b + 2)'], ['6x²y + 9xy²', '3xy(2x + 3y)'], ['-4xy - 8x', '−4x(y + 2)'],
    ['x^2 - 4y^2', '(x + 2y)(x − 2y)'], ['9a^2 - 25b^2', '(3a + 5b)(3a − 5b)'], ['x^2y^2 - 9', '(xy + 3)(xy − 3)'], ['a^4 - b^4', '(a + b)(a − b)(a² + b²)'],
    ['x^2 + 5xy + 6y^2', '(x + 2y)(x + 3y)'], ['x^2 + 2xy + y^2', '(x + y)²'], ['4x^2 - 12xy + 9y^2', '(2x − 3y)²'], ['2x^2 + 7xy + 3y^2', '(x + 3y)(2x + y)'],
    ['x^3 + 8y^3', '(x + 2y)(x² − 2xy + 4y²)'], ['a^3 - b^3', '(a − b)(a² + ab + b²)'],
    ['ax + ay + bx + by', '(x + y)(a + b)'], ['xy + 3x + 2y + 6', '(y + 3)(x + 2)'], ['xy - 3x - 2y + 6', '(y − 3)(x − 2)'], ['2x^2y - 8y', '2y(x + 2)(x − 2)'], ['5x^2 - 20y^2', '5(x + 2y)(x − 2y)'],
    ['x^2 + y^2', 'x² + y²'], ['x + y', 'x + y'],
  ])('%s', (f, out) => {
    const sorted = (s: string) => s.replace(/−/g, '-').split(/(?=\()/).sort().join('');
    expect(sorted(go(f))).toBe(sorted(out));
  });
  it.each([['3xy', /one term/], ['x - x + y - y', /no letter|nothing/]])('%s says why not', (f, why) => expect(go(f)).toMatch(why));

  it('always multiplies back to what was typed', () => {
    let seed = 5;
    const r = (n: number) => { seed = (seed * 48271) % 2147483647; return seed % n; };
    const flat = (s: string) => join(readParts(s).flatMap((p) => p.list)).filter((g) => !g.sum.isZero()).map((g) => `${g.name}:${g.sum}`).join();
    for (let k = 0; k < 300; k++) {
      const c = () => r(13) - 6 || 1;
      const f = [`${c()}x^2y+${c()}xy^2+${c()}xy`, `${c()}x^2+${c()}xy+${c()}y^2`, `(${c()}x+${c()}y)(${c()}x+${c()}y)`, `(x+${c()})(y+${c()})`, `(${c()}a+${c()}b)(a+${c()}c)`, `${c()}x(${c()}x+${c()}y)(x+${c()}y)(x+y)`, `(x+${c()}y)^3`][r(7)];
      const src = join(readParts(f).flatMap((p) => p.list)).filter((g) => !g.sum.isZero()).map((g) => `${g.sum.isNegative() ? '' : '+'}${g.sum}${g.name}`).join('');
      if (new Set(src.match(/[a-z]/g)).size < 2) continue;
      const got = go(src);
      if (got.startsWith('!')) { expect(got, src).toMatch(/one term/); continue; }
      expect(flat(got.replace(/−/g, '-')), src).toBe(flat(src));
    }
  });
});

describe('b times y', () => {
  it.each([['ax + by', 'var'], ['by + c', 'var'], ['2by', 'var'], ['(by)', 'var'], ['3 by 4', 'text']])('in %s', (m, k) => expect(parseMarkup(m).find((x) => 's' in x && x.s === 'by')?.k).toBe(k));
});
