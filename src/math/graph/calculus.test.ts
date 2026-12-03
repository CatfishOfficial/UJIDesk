import { describe, expect, it } from 'vitest';
import { runProgram, type LineSpec } from './program';
import { findFunctionNames, nodeText, parseStatement } from './parse';
import { areaBounds, calculusFor, oneToOne } from './calculusLines';

const L = (...texts: string[]): LineSpec[] => texts.map((text, i) => ({ id: `l${i}`, text }));
const run = (...texts: string[]) => runProgram(L(...texts));
const value = (...texts: string[]) => {
  const r = run(...texts);
  return r[r.length - 1];
};

describe('limits', () => {
  it('finds two-sided limits, snapped to the number they are', () => {
    expect(value('lim_(x→0) sin(x)/x').value).toBe('1');
    expect(value('lim_(x->0) (cos(x) - 1)/x^2').value).toBe('−0.5');
    expect(value('lim_(x→2) (x^2 - 4)/(x - 2)').value).toBe('4');
    expect(value('lim_(x→3) x^2 + 1').value).toBe('10');
    expect(value('lim_(h→0) ((2+h)^3 - 8)/h').value).toBe('12');
  });

  it('goes to infinity', () => {
    expect(value('lim_(x→∞) (1 + 1/x)^x').value).toMatch(/^2\.71828/);
    expect(value('lim_(x→inf) (3x^2 + 1)/(x^2 - 5)').value).toBe('3');
    expect(value('lim_(x→-∞) e^x').value).toBe('0');
    expect(value('lim_(x→∞) sqrt(x)').value).toBe('∞');
    expect(value('lim_(x→0) 1/x^2').value).toBe('∞');
  });

  it('takes one side with ^+ and ^-', () => {
    expect(value('lim_(x→0^+) 1/x').value).toBe('∞');
    expect(value('lim_(x→0^-) 1/x').value).toBe('−∞');
    expect(value('lim_(x→0^+) ln(x)').value).toBe('−∞');
    expect(value('lim_(x→0^+) sqrt(x)').value).toBe('0');
  });

  it('says why a limit does not exist', () => {
    expect(value('lim_(x→0) 1/x').error).toMatch(/left it heads to −∞, but from the right to ∞/);
    expect(value('lim_(x→0) abs(x)/x').error).toMatch(/left it heads to −1, but from the right to 1/);
    expect(value('lim_(x→0) sin(1/x)').error).toMatch(/jumping around/);
    expect(value('lim_(x→0) sqrt(x)').error).toMatch(/only defined to the right/);
  });

  it('uses sliders and functions, and can be graphed', () => {
    expect(value('a = 3', 'lim_(x→a) x^2').value).toBe('9');
    expect(value('f(x) = x^3', "lim_(h→0) (f(2+h) - f(2))/h").value).toBe('12');
    const r = value('y = lim_(h→0) ((x+h)^2 - x^2)/h');
    expect(r.status).toBe('ok');
    const p = r.plots[0];
    expect(p.type === 'fx' && p.f(3)).toBeCloseTo(6, 6);
  });

  it('reads the arrow, infinity and limit errors', () => {
    expect(value('lim_(x 2) x').error).toMatch(/arrow/);
    expect(value('lim x').error).toMatch(/where the letter goes/);
  });
});

describe('inverse functions', () => {
  it('evaluates f⁻¹ of a value', () => {
    expect(value('f(x) = x^3 + 1', 'f^(-1)(9)').value).toBe('2');
    expect(value('f(x) = 2x - 4', 'f^-1(10)').value).toBe('7');
    expect(value('g(t) = e^t', 'g^(-1)(1)').value).toBe('0');
  });

  it('explains when there is no single answer', () => {
    expect(value('f(x) = x^2', 'f^(-1)(4)').error).toMatch(/isn't one-to-one: f\(x\) = 4 at x = −2 and 2/);
    expect(value('f(x) = x^2', 'f^(-1)(-1)').error).toMatch(/never equals −1/);
  });

  it('graphs y = f⁻¹(x) as the reflection x = f(y)', () => {
    const r = value('f(x) = x^3 + x', 'y = f^(-1)(x)');
    expect(r.status).toBe('ok');
    expect(r.plots[0].type).toBe('fy');
    const p = r.plots[0];
    expect(p.type === 'fy' && p.f(2)).toBe(10);
    // Inside a bigger expression it's worked out point by point.
    const q = value('f(x) = x^3 + x', 'y = f^(-1)(x) + 1').plots[0];
    expect(q.type === 'fx' && q.f(10)).toBeCloseTo(3, 9);
  });

  it('keeps f^2 meaning f squared', () => {
    expect(value('f(x) = x + 1', 'y = f(x)^2').plots[0].type).toBe('fx');
    expect(value('f(x) = x + 1', 'f(2)^2').value).toBe('9');
  });
});

describe('definite integrals shade their area', () => {
  it('gives a shaded region with its value', () => {
    const r = value('int_(0)^(2) x^2 dx');
    expect(r.value).toBe('2.66666666667');
    const p = r.plots[0];
    expect(p.type).toBe('area');
    if (p.type === 'area') {
      expect([p.from, p.to]).toEqual([0, 2]);
      expect(p.f(1.5)).toBe(2.25);
    }
    expect(value('a = 1', 'b = 3', 'A = int_(a)^(b) 2t dt').plots[0].type).toBe('area');
  });
});

describe('taking a curve further', () => {
  const lines = (text: string, ...more: string[]) => {
    const all = [...more, text];
    const res = runProgram(all.map((t, i) => ({ id: `l${i}`, text: t })));
    return { res, fn: findFunctionNames(all), plot: res[res.length - 1].plots[0] };
  };

  it('writes the derivative, inverse and area lines, and they all work', () => {
    const { fn, plot } = lines('y = x^2 + 1');
    const c = calculusFor('y = x^2 + 1', fn, plot)!;
    expect(c.derivative).toBe('y = d/dx(x^2 + 1)');
    expect(c.inverse).toBe('x = y^2 + 1');
    expect(c.area('a', 'b')).toBe('int_(a)^(b) (x^2 + 1) dx');
    expect(c.oneToOne).toBe(false);
    const check = run('y = x^2 + 1', c.derivative, c.inverse, 'a = 0', 'b = 3', c.area('a', 'b'));
    expect(check.every((r) => r.status === 'ok')).toBe(true);
    expect(check[5].value).toBe('12');
  });

  it("uses a function's own name", () => {
    const { fn, plot } = lines('f(x) = x^3 + x');
    const c = calculusFor('f(x) = x^3 + x', fn, plot)!;
    expect([c.derivative, c.inverse, c.area('p', 'q')]).toEqual(["y = f'(x)", 'y = f^(-1)(x)', 'int_(p)^(q) f(x) dx']);
    expect(c.oneToOne).toBe(true);
  });

  it('runs the horizontal line test piece by piece', () => {
    expect(oneToOne((x) => 1 / x)).toBe(true);
    expect(oneToOne((x) => (x + 1) / (x - 2))).toBe(true);
    expect(oneToOne((x) => 1 / (x * x))).toBe(false);
    expect(oneToOne((x) => Math.sin(x))).toBe(false);
    expect(oneToOne(Math.exp)).toBe(true);
  });

  it('picks area limits where the curve is defined', () => {
    expect(areaBounds((x) => x * x)).toEqual([0, 2]);
    expect(areaBounds((x) => 1 / (x - 1))).toEqual([-2, 0]);
  });

  it('prints trees back as text that reads the same', () => {
    for (const s of ['2x + 1', '(x + 1)/(x - 2)', 'x^(-1)', '-x^2', '2(x + 1)^3', 'sin(2x)', 'e^(2x) - 3', 'a - (b - c)', 'log_(2)(x)']) {
      const once = nodeText(parseStatement(s).parts[0]);
      expect(nodeText(parseStatement(once).parts[0]), s).toBe(once);
      const f = run(`y = ${s}`, 'a = 1', 'b = 2', 'c = 3')[0].plots[0];
      const g = run(`y = ${once}`, 'a = 1', 'b = 2', 'c = 3')[0].plots[0];
      if (f.type === 'fx' && g.type === 'fx') expect(g.f(2.7), `${s} → ${once}`).toBeCloseTo(f.f(2.7), 9);
    }
  });
});
