import { describe, expect, it } from 'vitest';
import { parseExpr, LIMITS, FormulaSyntaxError } from './parse';
import { parseUnit, toSI, fromSI, formatDim, UnitError } from './units';
import { procedureFromText, runProcedure, parseGivenValue, SCOPE_NOTE, type RunOptions } from './procedure';
import { sigFigsOf, roundNumber } from './format';
import { toPlain } from '../markup';

const run = (text: string, opts: RunOptions = {}) => {
  const { procedure, warnings } = procedureFromText(text, opts);
  const r = runProcedure(procedure);
  return { ...r, warnings: [...warnings, ...r.warnings] };
};
const value = (text: string, name: string, opts: RunOptions = {}) => {
  const r = run(text, opts);
  expect(r.problems, JSON.stringify(r.problems)).toEqual([]);
  return r.values[name].value.v;
};

describe('brackets in the steps', () => {
  const lines = (text: string) => run(text).steps.map((s) => toPlain(s.eq)).join('\n');
  it('leaves a plain difference alone, and never puts two signs together', () => {
    expect(lines('d = a - b\na = 5 m\nb = 3 m')).toContain('5 m - 3 m');
    expect(lines('d = a - b\na = 5 m\nb = -3 m')).toContain('5 m - (-3 m)');
    expect(lines('d = a + b\na = 5\nb = -3')).toContain('5 + (-3)');
    expect(lines('d = a - b*c\na = 5 m\nb = 3 m/s\nc = 2 s')).toMatch(/5 m - \(3 m\/s\)/);
  });
});

describe('the formula language', () => {
  it('reads implicit multiplication, subscripts, Greek names and superscripts', () => {
    const names = new Set(['v_0', 'a', 'd', 'KE', 'θ']);
    expect(parseExpr('2ad', names).node).toEqual(parseExpr('2*a*d', names).node);
    expect(parseExpr('v0^2', names).node).toEqual(parseExpr('v_0^2', names).node);
    expect(parseExpr('v₀²', names).node).toEqual(parseExpr('v_{0}^(2)', names).node);
    expect(parseExpr('sin theta', names).node).toEqual(parseExpr('sin(θ)', names).node);
    // A known multi-letter name stays whole; unknown runs split into letters.
    expect(parseExpr('KE', names).node).toEqual({ t: 'var', name: 'KE' });
    expect(parseExpr('ad', names).notes[0]).toMatch(/a · d/);
  });

  it('refuses what it can not read, with a sentence', () => {
    expect(() => parseExpr('2 + ')).toThrow(FormulaSyntaxError);
    expect(() => parseExpr('(a + b')).toThrow(/never closed/);
    expect(() => parseExpr('a + b)')).toThrow(/no "\("/);
    expect(() => parseExpr('a $ b')).toThrow(/can't read "\$"/);
    expect(() => parseExpr('alert(1)')).not.toThrow(); // just letters: a·l·e·r·t times 1, never code
  });

  it('has hard limits', () => {
    expect(() => parseExpr('a+'.repeat(LIMITS.nodes) + 'a')).toThrow(/too long/);
    expect(() => parseExpr('('.repeat(60) + 'a' + ')'.repeat(60))).toThrow(/brackets inside brackets|too long/);
    expect(() => parseExpr('a'.repeat(LIMITS.chars + 1))).toThrow(/too long/);
    const lines = Array.from({ length: LIMITS.lines + 1 }, (_, i) => `x_${i} = ${i}`).join('\n');
    expect(() => procedureFromText(lines)).toThrow(/more than/);
  });
});

describe('units', () => {
  it('parses compound units and converts both ways', () => {
    expect(fromSI(toSI(36, parseUnit('km/h')), parseUnit('m/s'))).toBeCloseTo(10, 12);
    expect(parseUnit('kg·m/s²').dim).toEqual(parseUnit('N').dim);
    expect(parseUnit('kg m/s^2').dim).toEqual(parseUnit('N').dim);
    expect(parseUnit('kg/(m·s^2)').dim).toEqual(parseUnit('Pa').dim);
    // The unit's own bracket stays when a power sits right before it.
    expect(parseUnit('W/(m^2 K^4)').label).toBe('W/(m²·K⁴)');
    expect(parseUnit('m^(-2)').label).toBe('m⁻²');
    expect(parseUnit('mA').factor).toBeCloseTo(1e-3, 15);
    expect(parseUnit('µs').factor).toBeCloseTo(1e-6, 15);
    expect(fromSI(toSI(30, parseUnit('°')), parseUnit('rad'))).toBeCloseTo(Math.PI / 6, 12);
    expect(fromSI(toSI(100, parseUnit('°C')), parseUnit('°F'))).toBeCloseTo(212, 9);
    expect(formatDim(parseUnit('J/s').dim)).toBe('W');
    expect(formatDim(parseUnit('m^2').dim)).toBe('m²');
  });

  it('refuses unknown units and offset temperatures inside other units', () => {
    expect(() => parseUnit('furlongs')).toThrow(UnitError);
    expect(() => parseUnit('°C/s')).toThrow(/on its own/);
  });

  it('reads typed values', () => {
    expect(parseGivenValue('5 m/s').v).toBe(5);
    expect(parseGivenValue('3 × 10^8 m/s').v).toBe(3e8);
    expect(parseGivenValue('1.2e-3 kg').v).toBe(1.2e-3);
    expect(parseGivenValue('-9.8 m/s²').unit!.label).toBe('m/s²');
    expect(() => parseGivenValue('five')).toThrow(/start with a number/);
  });
});

describe('working out a procedure', () => {
  it("the brief's example: v = √(v₀² + 2ad) = √65 m/s", () => {
    const r = run('v_0 = 5 m/s\na = 2 m/s^2\nd = 10 m\nv = sqrt(v₀² + 2ad)');
    expect(r.ok).toBe(true);
    expect(r.values.v.value.v).toBeCloseTo(Math.sqrt(65), 12);
    expect(r.values.v.text).toBe('8.06 m/s');
    expect(r.values.v.method).toBe('evaluated');
    // The steps are the operations that ran, in order, ending in the answer.
    const lines = r.steps.map((s) => toPlain(s.eq));
    expect(lines).toContain('(5 m/s)² = 25 m²/s²');
    expect(lines).toContain('√(65 m²/s²) ≈ 8.062 m/s');
    expect(r.checks).toContain(SCOPE_NOTE);
  });

  it('solves for any letter: rearranged when it appears once', () => {
    const r = run('v_0 = 5 m/s\na = 2 m/s^2\nv = 9 m/s\nv = sqrt(v_0^2 + 2ad)\nfind d');
    expect(r.values.d.method).toBe('rearranged');
    expect(r.values.d.value.v).toBeCloseTo((81 - 25) / 4, 12);
    expect(toPlain(r.steps.find((s) => s.title.startsWith('Make d'))!.eq)).toBe('d = (v² - v₀²)/(2a)');
    expect(r.answers.map((a) => a.name)).toEqual(['d']);
  });

  it('equivalent formulas give the same answer', () => {
    const a = value('m = 2 kg\nv = 3 m/s\nKE = 1/2 m v^2', 'KE');
    const b = value('m = 2 kg\nv = 3 m/s\nKE = m v² / 2', 'KE');
    // A name of several letters counts as one once it's given, defined or asked for.
    const c = value('m = 2 kg\nv = 3 m/s\n2 KE = m v^2\nfind KE', 'KE');
    expect(a).toBe(9);
    expect(b).toBe(9);
    expect(c).toBeCloseTo(9, 12);
  });

  it('numerical solving finds every root, and conditions pick one', () => {
    const both = run('d = 20 m\nv_0 = 0 m/s\na = 9.8 m/s^2\nd = v_0 t + 1/2 a t^2');
    expect(both.values.t.method).toBe('numerical');
    expect(both.values.t.others).toHaveLength(1);
    const one = run('d = 20 m\nv_0 = 0 m/s\na = 9.8 m/s^2\nd = v_0 t + 1/2 a t^2\nt >= 0\nfind t');
    expect(one.ok).toBe(true);
    expect(one.values.t.value.v).toBeCloseTo(Math.sqrt(40 / 9.8), 9);
    expect(one.values.t.text).toBe('2.02 s');
    expect(one.values.t.value.dim).toEqual(parseUnit('s').dim);
  });

  it('a letter with two answers blocks the formulas that need it, and says how to pick', () => {
    const r = run('x^2 = 9\ny = x + 1');
    expect(r.ok).toBe(false);
    expect(r.problems[0].message).toMatch(/more than one answer.*x > 0/);
  });

  it('± from a square: both roots, unless a condition rules one out', () => {
    const r = run('A = 16 m^2\nA = s^2\ns > 0');
    expect(r.values.s.value.v).toBe(4);
    expect(r.values.s.method).toBe('rearranged');
  });

  it('multi-step chains, in any order', () => {
    const r = run('P = W / t\nW = KE\nKE = 1/2 m v^2\nm = 2 kg\nv = 3 m/s\nt = 4 s');
    expect(r.values.P.value.v).toBe(2.25);
    expect(r.values.P.text).toBe('2.25 W');
  });

  it('answers in the unit asked for', () => {
    const r = run('v_0 = 36 km/h\na = 2 m/s^2\nt = 5 s\nv = v_0 + a t\nfind v in km/h');
    expect(r.values.v.text).toBe('72 km/h');
    expect(r.steps[0].title).toMatch(/Convert/);
  });

  it('trig in degrees by default, radians when asked, and angles typed with units either way', () => {
    expect(value('v = 20 m/s\nθ = 30°\nv_x = v cos θ', 'v_x')).toBeCloseTo(20 * Math.cos(Math.PI / 6), 12);
    // Euler's number in a power; an e on its own is a letter.
    expect(value('P = 2\nk = 3\nA = Pe^(k/2)', 'A')).toBeCloseTo(2 * Math.exp(1.5), 12);
    expect(value('e = 3\nA = e^2', 'A')).toBeCloseTo(9, 12);
    expect(value('x = 30\ny = sin(x)', 'y')).toBeCloseTo(0.5, 12);
    expect(value('x = 30\ny = sin(x)', 'y', { angle: 'rad' })).toBeCloseTo(Math.sin(30), 12);
    expect(value('x = 30°\ny = sin(x)', 'y', { angle: 'rad' })).toBeCloseTo(0.5, 12);
    // ω t is in radians whatever the mode: it was worked out, not typed.
    expect(value('ω = 2 rad/s\nt = 1 s\ny = sin(ω t)', 'y')).toBeCloseTo(Math.sin(2), 12);
    const snell = run('n_1 = 1\nn_2 = 1.5\nθ_1 = 30°\nn_1 sin(θ_1) = n_2 sin(θ_2)');
    expect(snell.values.θ_2.text).toBe('19.5°');
    expect(snell.warnings.join(' ')).toMatch(/180° − θ/);
  });

  it('checks an equation whose letters are all known', () => {
    expect(run('F = 10 N\nm = 2 kg\na = 5 m/s^2\nF = m a').checks.join(' ')).toMatch(/holds/);
    expect(run('F = 12 N\nm = 2 kg\na = 5 m/s^2\nF = m a').warnings.join(' ')).toMatch(/doesn't hold/);
  });
});

describe('what it refuses, and how', () => {
  const problem = (text: string) => {
    const r = run(text);
    expect(r.ok).toBe(false);
    return r.problems[0];
  };
  it('division by zero', () => expect(problem('x = 0\ny = 1/x')).toMatchObject({ kind: 'domain', message: 'Division by zero: x is 0.' }));
  it('square root of a negative', () => expect(problem('x = -4\ny = sqrt(x)').message).toMatch(/square root of a negative/));
  it('logs of zero', () => expect(problem('x = 0\ny = ln(x)').message).toMatch(/positive/));
  it('asin out of range', () => expect(problem('x = 2\ny = asin(x)').message).toMatch(/never more than 1/));
  it('tan of 90°', () => expect(problem('x = 90°\ny = tan(x)').message).toMatch(/isn't defined/));
  it('a negative to a fractional power, but odd roots are fine', () => {
    expect(problem('x = -8\ny = x^0.5').message).toMatch(/isn't a real number/);
    expect(value('x = -8\ny = x^(1/3)', 'y')).toBeCloseTo(-2, 12);
  });
  it('units that do not match', () => expect(problem('a = 2 m\nb = 3 s\nc = a + b')).toMatchObject({ kind: 'units' }));
  it('a unit inside trig', () => expect(problem('x = 2 m\ny = sin(x)').message).toMatch(/plain number/));
  it('a unit in a power', () => expect(problem('x = 2 m\ny = 2^x').message).toMatch(/power can't have a unit/));
  it('a circle of definitions', () => expect(problem('a = b + 1\nb = 2a')).toMatchObject({ kind: 'circular' }));
  it('missing values', () => expect(problem('v = sqrt(v_0^2 + 2ad)')).toMatchObject({ kind: 'missing' }));
  it('equations it cannot untangle', () => expect(problem('x + y = 3\nx - y = 1')).toMatchObject({ kind: 'unsolvable' }));
  it('a letter that appears nowhere', () => expect(problem('a = 2\nb = a + 1\nfind c').message).toMatch(/isn't in any/));
  it('no root', () => expect(problem('x^2 + 1 = 0').message).toMatch(/No value of x/));
  it('a given twice, and a bad unit', () => {
    expect(problem('a = 2\na = 3\nb = a').message).toMatch(/given twice/);
    // A given passed on its own (the window's unit box, the AI's given list) names a bad unit plainly.
    expect(runProcedure({ given: [{ name: 'a', value: '2 furlongs' }], equations: ['b = a'] }).problems[0]).toMatchObject({ kind: 'units', at: 'given:0' });
  });
  it('an answer asked for in the wrong kind of unit', () => expect(problem('d = 2 m\nx = d\nfind x in s').message).toMatch(/can't be shown in s/));
  it('2m is metres, and says so when m is a letter too', () => {
    expect(run('F = 2m\nm = 3 kg\na = F/m').warnings.join(' ')).toMatch(/m the unit/);
    expect(run('d = 10 m\nm = 3 kg\nx = d m').warnings.join(' ')).not.toMatch(/the unit/);
  });
});

describe('rounding', () => {
  it('counts significant figures the school way', () => {
    expect(sigFigsOf('5')).toBe(1);
    expect(sigFigsOf('10')).toBe(1);
    expect(sigFigsOf('10.')).toBe(2);
    expect(sigFigsOf('0.050')).toBe(2);
    expect(sigFigsOf('1.20e3')).toBe(3);
  });
  it('rounds only for show', () => {
    expect(roundNumber(8.0622577, { sig: 3 }).text).toBe('8.06');
    expect(roundNumber(0.000123456, { sig: 3 }).text).toBe('1.23 × 10⁻⁴');
    expect(roundNumber(2.5, { sig: 3, decimals: 2 }).text).toBe('2.50');
    const r = run('v_0 = 5 m/s\na = 2 m/s^2\nd = 10 m\nv = sqrt(v_0^2 + 2ad)', { sigFigs: 'auto' });
    expect(r.values.v.text).toBe('8 m/s');
    expect(r.values.v.full).toBe('8.06225774829855 m/s');
  });
});

describe('the same input, the same output', () => {
  it('is deterministic', () => {
    const text = 'd = 20 m\nv_0 = 3 m/s\na = 9.8 m/s^2\nd = v_0 t + 1/2 a t^2\nt > 0';
    expect(JSON.stringify(run(text))).toBe(JSON.stringify(run(text)));
  });
});

describe('big and small givens in the working', () => {
  it('keeps the power of ten', () => {
    for (const c of ['3e8 m/s', '3 * 10^8 m/s', '3 × 10⁸ m/s']) {
      const r = runProcedure({ given: [{ name: 'c', value: c }, { name: 'f', value: '100 Hz' }], equations: ['λ = c/f'], find: ['λ'] });
      expect(r.steps.map((s) => s.eq).join(' ')).toMatch(/3 × 10\^\{8\}/);
    }
  });
});

describe('one over a letter', () => {
  const kind = (text: string) => { const { procedure: p } = procedureFromText(text); return [p.given!.length, p.equations.length]; };
  it('is a formula when the letter is a quantity, and a rate when it’s a unit', () => {
    expect(kind('f = 1/T')).toEqual([0, 1]);
    expect(kind('m = 2 kg\na = 6/m')).toEqual([1, 1]);
    expect(kind('α = 12e-6 /K')).toEqual([1, 0]);
    expect(kind('r = 4 /s')).toEqual([1, 0]);
    expect(kind('v = 5 m/s')).toEqual([1, 0]);
    expect(kind('B = 0.5 T')).toEqual([1, 0]);
  });
});
