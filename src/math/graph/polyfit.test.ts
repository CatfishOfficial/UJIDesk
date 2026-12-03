import { describe, expect, it } from 'vitest';
import { analyzeRational, factorP, rationalOf } from './polyfit';
import { explainPlot } from './explain';
import { runProgram } from './program';

const plot = (text: string) => runProgram([{ id: 'a', text }])[0].plots[0];
const explain = (text: string) => explainPlot(plot(text))!;
const fOf = (text: string) => {
  const p = plot(text);
  if (p.type !== 'fx') throw new Error('not y = f(x)');
  return { f: p.f, node: p.node };
};
const roots = (c: number[]) => factorP(c).roots.map((r) => [+r.x.toFixed(6), r.mult]);

describe('polynomial roots and factoring', () => {
  it('finds rational roots exactly, with multiplicity', () => {
    // 2(x − 1)²(x + 3) = 2x³ + 2x² − 10x + 6
    const f = factorP([6, -10, 2, 2]);
    expect(f.roots.map((r) => [r.x, r.mult, r.exact])).toEqual([
      [-3, 1, '-3'],
      [1, 2, '1'],
    ]);
    expect(f.factored).toBe('2(x + 3)(x - 1)^2');
  });

  it('handles fractions, zero roots and leftovers with no rational roots', () => {
    expect(factorP([0, 0, -3, 0, 1]).factored).toBe('x^2(x^2 - 3)');
    // (2x − 1)(x + 2) = 2x² + 3x − 2
    expect(factorP([-2, 3, 2]).factored).toBe('(x + 2)(2x - 1)');
    // ½x³ − 2x = ½x(x − 2)(x + 2)
    expect(factorP([0, -2, 0, 0.5]).factored).toBe('{1/2}x(x + 2)(x - 2)');
    expect(roots([-2, 0, 1])).toEqual([
      [-1.414214, 1],
      [1.414214, 1],
    ]);
  });

  it('writes irrational quadratic roots exactly', () => {
    // x³ − x² − x = x(x² − x − 1): roots 0 and (1 ± √5)/2
    const f = factorP([0, -1, -1, 1]);
    expect(f.roots.map((r) => +r.x.toFixed(6))).toEqual([-0.618034, 0, 1.618034]);
    expect(f.roots[0].exact).toBe('{1 ± √{5}/2}');
  });

  it('finds roots of a quintic numerically', () => {
    // x⁵ − 5x³ + 4x has roots −2, −1, 0, 1, 2; x⁵ − 3x + 1 has three real ones.
    expect(roots([0, 4, 0, -5, 0, 1]).map((r) => r[0])).toEqual([-2, -1, 0, 1, 2]);
    expect(roots([1, -3, 0, 0, 0, 1])).toHaveLength(3);
  });
});

describe('explaining polynomials', () => {
  it('recognizes degrees past 4', () => {
    const e = explain('y = x^5 - 5x^3 + 4x');
    expect(e.title).toBe('Quintic');
    expect(e.lines.join(' ')).toMatch(/x\(x \+ 2\)\(x \+ 1\)\(x - 1\)\(x - 2\)/);
    expect(explain('y = (x-1)^6').title).toBe('Degree-6 polynomial');
  });

  it('says how the ends behave from the leading term', () => {
    const e = explain('y = -2x^4 + x').lines.join(' ');
    expect(e).toMatch(/even/);
    expect(e).toMatch(/negative/);
    expect(e).toMatch(/x → ∞\$, \$y → -∞\$, and as \$x → -∞\$, \$y → -∞/);
  });

  it('tells touching roots from crossing ones', () => {
    const e = explain('y = (x-1)^2 (x+2)').lines.join(' ');
    expect(e).toMatch(/crosses the x-axis at \$\(-2, 0\)\$/);
    expect(e).toMatch(/touches the x-axis without crossing at \$\(1, 0\)\$: a double root/);
    expect(explain('y = x^3').lines.join(' ')).toMatch(/flattens out/);
  });
});

describe('rational functions', () => {
  it('reads P/Q off the curve however it was typed', () => {
    const r = rationalOf(fOf('y = (2x^2 + 1)/(x^2 - 4)').f)!;
    expect(r.Q).toEqual([-4, 0, 1]);
    expect(r.P).toEqual([1, 0, 2]);
    expect(rationalOf(fOf('y = 1/x + 1/(x-1)').f)!.Q).toEqual([0, -1, 1]);
    expect(rationalOf(fOf('y = sin(x)').f)).toBeNull();
  });

  it('1/x: an asymptote at 0 both ways', () => {
    const { f, node } = fOf('y = 1/x');
    const a = analyzeRational(f, node)!;
    expect(a.poles.map((p) => p.x)).toEqual([0]);
    expect(a.asymptote).toEqual({ kind: 'horizontal', y: 0 });
    const e = explain('y = 1/x');
    expect(e.title).toBe('Rational function');
    expect(e.lines.join(' ')).toMatch(/never crosses the y-axis/);
  });

  it('finds a hole where a factor cancels', () => {
    const { f, node } = fOf('y = (x^2 - 1)/(x - 1)');
    const a = analyzeRational(f, node)!;
    expect(a.holes).toEqual([{ x: 1, y: 2, exact: '1' }]);
    const e = explain('y = (x^2 - 1)/(x - 1)');
    expect(e.title).toBe('Line with a hole');
    expect(e.lines.join(' ')).toMatch(/hole\*\* at \$\(1, 2\)\$/);
    // And a hole next to a real asymptote.
    const b = analyzeRational(...(Object.values(fOf('y = (x - 2)/((x - 2)(x + 3))')) as [(x: number) => number, never]))!;
    expect(b.holes.map((h) => [h.x, +h.y.toFixed(6)])).toEqual([[2, 0.2]]);
    expect(b.poles.map((p) => p.x)).toEqual([-3]);
  });

  it('gives horizontal and slant asymptotes', () => {
    expect(analyzeRational(fOf('y = (2x^2 + 1)/(x^2 - 4)').f)!.asymptote).toEqual({ kind: 'horizontal', y: 2 });
    expect(analyzeRational(fOf('y = (x^2 + 1)/x').f)!.asymptote).toEqual({ kind: 'slant', m: 1, b: 0 });
    const e = explain('y = (x^2 + 1)/x').lines.join(' ');
    expect(e).toMatch(/slant asymptote\*\* \$y = x\$/);
    expect(explain('y = (x^3)/(x - 1)').lines.join(' ')).toMatch(/2 degrees higher/);
  });

  it('lists the domain and offers to factor quadratics', () => {
    const e = explain('y = (x + 1)/(x^2 - 5x + 6)');
    expect(e.lines.join(' ')).toMatch(/except \$2\$ and \$3\$/);
    expect(e.solvers.map((s) => s.label)).toEqual(['Factor the bottom']);
  });

  it('leaves non-rational curves alone', () => {
    expect(analyzeRational(fOf('y = sqrt(x)').f)).toBeNull();
    expect(analyzeRational(fOf('y = x^2 + 1').f)).toBeNull();
  });
});
