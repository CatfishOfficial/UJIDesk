import { describe, expect, it } from 'vitest';
import { evalPoly, parsePoly } from '../../math/poly';
import { rng } from '../../math/rng';
import { compute } from '../../math/calcCompute';
import { kitEmpty, runKit, type Inputs } from '../kit';
import polynomials from './polynomials';
import { canSimplify } from './like';

const solve = (mode: string, i: Inputs) => runKit(polynomials, { ...kitEmpty(polynomials), mode, ...i });
const simplify = (e: string) => { const r = solve('tidy', { e }); return r.ok ? r.answerPlain : `✗ ${r.error}`; };
const factor = (f: string) => { const r = solve('factor', { f }); return r.ok ? r.answerPlain : `✗ ${r.error}`; };
/** A line of math at x (and y), worked out by the calculator, brackets and all. */
const at = (line: string, vals: Record<string, number>) => {
  const s = line.replace(/−/g, '-').replace(/[²³⁴⁵⁶⁷⁸⁹]/g, (c) => `^${'⁰¹²³⁴⁵⁶⁷⁸⁹'.indexOf(c)}`).replace(/[a-z]/g, (l) => `(${vals[l]})`).replace(/(\d|\))\s*(?=\()/g, '$1*').replace(/\)(?=\d)/g, ')*');
  const r = compute(s, 'deg');
  return 'error' in r ? NaN : Number(r.value.replace(/,/g, '').replace('−', '-'));
};

describe('simplify', () => {
  it.each([
    ['2(x+3) - 4x', '−2x + 6'], ['7 - 2(x - 4) + 3(x+1)', 'x + 18'], ['3a + 2b - a + 5b', '2a + 7b'], ['-(3x - 2) + 5', '−3x + 7'],
    ['(x+2)(x+3)', 'x² + 5x + 6'], ['(x+1)^2 - x^2', '2x + 1'], ['1/2(4x - 6)', '2x − 3'], ['(4x + 8)/2', '2x + 4'], ['x(x - 1) - x^2', '−x'], ['3x - 3x', '0'],
    ['2[3 - (x - 1)]', '−2x + 8'], ['ab + ba', '2ab'], ['5x + 3', '5x + 3'], ['0.5(4x - 6) + 1.5x', '(7/2)x − 3'],
    // A bracket that ends in a power.
    ['3(2x + x^2) + 4x', '3x² + 10x'], ['-(6x^2 + 3xy + 2y^2)', '−6x² − 3xy − 2y²'], ['x^(2) + 1', 'x² + 1'],
  ])('%s', (e, want) => expect(simplify(e)).toBe(want));

  it.each([['6x/3x', /brackets/], ['2(x+3', /other half/], ['x + 3)', /too many/], ['x/(x+1)', /Rational/], ['3x = 6', /equation/], ['sin(x) + 2', /sin/], ['5 +', /stops/], ['4/0x', /0/]])('says what’s wrong with %s', (e, why) => expect(simplify(e)).toMatch(why));

  it('gives the same number as the line it started from', () => {
    const r = rng(7);
    const int = (lo: number, hi: number) => lo + Math.floor(r() * (hi - lo + 1));
    const term = () => `${int(0, 1) ? int(1, 9) : ''}${'xy'[int(0, 1)]}`;
    const wrong: string[] = [];
    for (let j = 0; j < 300; j++) {
      const inside = `(${term()} ${int(0, 1) ? '+' : '-'} ${int(1, 9)})`;
      const e = [`${int(2, 6)}${inside} - ${term()}`, `${int(1, 20)} - ${inside} + ${term()}`, `${inside}${inside.replace(/\d+\)/, `${int(1, 9)})`)}`, `${term()} - ${int(2, 5)}(${term()} - ${int(2, 3)}${inside})`, `${inside}^2 - ${term()}`][j % 5];
      const [vals, out] = [{ x: int(-4, 5), y: int(-3, 6) }, simplify(e)];
      if (!(Math.abs(at(e, vals) - at(out, vals)) <= 1e-6)) wrong.push(`${e} → ${out}`);
    }
    expect(wrong).toEqual([]);
  });

  it('only takes a bare line when there’s something to do', () => {
    for (const yes of ['2x + 3x', '3(x + 2)', '4x^2 + 3x - x^2 + 7']) expect(canSimplify(yes, false)).toBe(true);
    for (const no of ['3x + 5', '5x', '5 ft', 'hello', 'x', '2 + 3', '3 + 2i - i', 'is it x or y', '5 kg + 3 kg']) expect(canSimplify(no, false)).toBe(false);
  });
});

describe('factoring past a quadratic', () => {
  it.each([
    ['x^3 - 8', '(x − 2)(x² + 2x + 4)'], ['27x^3 + 64', '(3x + 4)(9x² − 12x + 16)'], ['x^4 - 16', '(x − 2)(x + 2)(x² + 4)'], ['x^3 + 2x^2 - 9x - 18', '(x + 2)(x − 3)(x + 3)'],
    ['2x^4 - 32', '2(x − 2)(x + 2)(x² + 4)'], ['x^3 - 7x + 6', '(x − 1)(x − 2)(x + 3)'], ['x^3 + 3x^2 + 3x + 1', '(x + 1)³'], ['x^4 + 4', '(x² − 2x + 2)(x² + 2x + 2)'], ['x^3 + x + 1', 'x³ + x + 1'], ['x^5 - 4x^3', 'x³(x − 2)(x + 2)'],
  ])('%s', (f, want) => {
    const r = factor(f);
    // The brackets can come in any order.
    const parts = (s: string) => [...s.matchAll(/\([^()]*\)[²³⁴]?/g)].map((m) => m[0]).sort().join('') || s;
    expect(parts(r)).toBe(parts(want));
  });

  it('always multiplies back to what it started from', () => {
    const r = rng(11);
    const int = (lo: number, hi: number) => lo + Math.floor(r() * (hi - lo + 1));
    const wrong: string[] = [];
    for (let j = 0; j < 250; j++) {
      const deg = int(3, 6);
      const cs = Array.from({ length: deg + 1 }, (_, k) => (k === deg ? int(1, 4) : int(0, 2) ? int(-9, 9) : 0));
      // Half of them are made of brackets, so there's something to find.
      const f = j % 2 ? cs.map((c, k) => (c ? `${c < 0 ? '-' : '+'} ${Math.abs(c)}${k ? `x^${k}` : ''}` : '')).reverse().join(' ').replace(/^\s*\+/, '') : `(${int(1, 3)}x - ${int(1, 5)})(x + ${int(1, 6)})(${int(1, 2)}x^2 + ${int(1, 4)})`;
      const p = parsePoly(f);
      if (!p.ok) continue;
      const out = factor(f);
      for (const x of [2, -3, 0.5]) if (!(Math.abs(evalPoly(p.value.poly, x) - at(out, { x })) <= 1e-6 * Math.max(1, Math.abs(evalPoly(p.value.poly, x))))) { wrong.push(`${f} → ${out}`); break; }
    }
    expect(wrong).toEqual([]);
  });
});
