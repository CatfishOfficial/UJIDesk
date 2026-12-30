import { describe, expect, it } from 'vitest';
import { parseStatement, findFunctionNames } from './parse';
import { runProgram, type LineSpec, type Plot } from './program';

const L = (...texts: string[]): LineSpec[] => texts.map((text, i) => ({ id: `l${i}`, text }));
const run = (...texts: string[]) => runProgram(L(...texts));
const one = (text: string) => run(text)[0];
const fxAt = (p: Plot, x: number) => (p.type === 'fx' ? p.f(x) : NaN);

describe('graph parser', () => {
  it('reads what students type', () => {
    expect(() => parseStatement('y = 2x + 1')).not.toThrow();
    expect(() => parseStatement('x² + y² = 9')).not.toThrow();
    expect(() => parseStatement('y = {x < 0: -x, x}')).not.toThrow();
    expect(() => parseStatement('y = sum_(n=1)^(5) n x^n')).not.toThrow();
    expect(() => parseStatement('y = int_(0)^(x) t^2 dt')).not.toThrow();
    expect(() => parseStatement('y = (x + 1')).not.toThrow(); // trailing ) forgiven
    expect(() => parseStatement('y = )')).toThrow();
  });
  it('finds function definitions', () => {
    expect([...findFunctionNames(['f(x) = x^2', 'g(a, b) = a + b', 'y = 3'])]).toEqual(['f', 'g']);
  });
});

describe('graph program', () => {
  it('plots y = f(x), bare expressions and old saved text', () => {
    const r = one('y = 2x + 1');
    expect(r.status).toBe('ok');
    expect(fxAt(r.plots[0], 3)).toBe(7);
    expect(fxAt(one('x^2').plots[0], -3)).toBe(9);
    expect(fxAt(one('f(x) = x^2').plots[0], 4)).toBe(16);
    expect(fxAt(one('y = x² - 1/2x + √3').plots[0], 2)).toBeCloseTo(4 - 1 + Math.sqrt(3));
    expect(fxAt(one('y = 2/3x - 1').plots[0], 3)).toBeCloseTo(1);
    const v = one('x = 3');
    expect(v.plots[0].type).toBe('fy');
  });
  it('solves linear equations for y, so lines stay lines', () => {
    const r = one('3x + 4y = 12');
    expect(r.plots[0].type).toBe('fx');
    expect(fxAt(r.plots[0], 0)).toBeCloseTo(3);
    const ps = one('y - 2 = 3(x - 1)');
    expect(fxAt(ps.plots[0], 1)).toBeCloseTo(2);
  });
  it('draws circles and other implicit curves', () => {
    const c = one('x^2 + y^2 = 9');
    expect(c.plots[0].type).toBe('implicit');
    const p = c.plots[0];
    if (p.type === 'implicit') {
      expect(p.g(3, 0)).toBeCloseTo(0);
      expect(p.g(0, 0)).toBeLessThan(0);
    }
    expect(one('x = y^2').plots[0].type).toBe('fy');
  });
  it('shades inequalities', () => {
    const r = one('y < x^2');
    expect(r.plots[0]).toMatchObject({ type: 'fx', fill: { side: 'below', strict: true } });
    const r2 = one('x^2 + y^2 <= 4');
    expect(r2.plots[0]).toMatchObject({ type: 'implicit', fill: { strict: false } });
    const band = one('1 < y < 3');
    expect(band.plots[0].type).toBe('implicit');
  });
  it('does polar and parametric curves', () => {
    const p = one('r = 1 + cos θ');
    expect(p.plots[0].type).toBe('polar');
    const q = one('(cos t, sin t)');
    expect(q.plots[0].type).toBe('param');
  });
  it('makes sliders and offers them for missing letters', () => {
    const r = run('a = 2', 'y = a x^2');
    expect(r[0].slider).toEqual({ name: 'a', value: 2 });
    expect(fxAt(r[1].plots[0], 3)).toBe(18);
    const m = one('y = m x + b');
    expect(m.status).toBe('error');
    expect(m.missing).toEqual(['m', 'b']);
  });
  it('works out values and derived constants', () => {
    expect(one('2 + 3 * 4').value).toBe('14');
    const r = run('a = 3', 'b = 2a + 1');
    expect(r[1].value).toBe('7');
    expect(one('mean([1, 2, 3, 10])').value).toBe('4');
  });
  it('broadcasts lists into families of curves', () => {
    const r = one('y = [1, 2, 3]x');
    expect(r.plots).toHaveLength(3);
    expect(fxAt(r.plots[2], 2)).toBe(6);
    expect(one('[1...5]').value).toBe('[1, 2, 3, 4, 5]');
  });
  it('handles user functions, derivatives and calculus', () => {
    const r = run('f(x) = x^3', "y = f'(x)", 'y = d/dx f(x)', 'y = int_(0)^(x) t dt', 'sum_(n=1)^(4) n');
    expect(fxAt(r[1].plots[0], 2)).toBeCloseTo(12, 4);
    expect(fxAt(r[2].plots[0], 2)).toBeCloseTo(12, 4);
    expect(fxAt(r[3].plots[0], 2)).toBeCloseTo(2, 6);
    expect(r[4].value).toBe('10');
  });
  it('plots points and knows which sliders move them', () => {
    const r = run('a = 1', 'b = 2', '(a, b)', 'A = (3, 4)', 'A.x + A.y');
    expect(r[2].plots[0]).toMatchObject({ type: 'point', x: 1, y: 2, drag: { x: 'a', y: 'b' } });
    expect(r[3].plots[0]).toMatchObject({ type: 'point', x: 3, y: 4 });
    expect(r[4].value).toBe('7');
  });
  it('catches cycles, duplicates and plotting letters in definitions', () => {
    const c = run('a = b + 1', 'b = a');
    expect(c[0].status).toBe('error');
    expect(c[1].status).toBe('error');
    expect(run('a = 1', 'a = 2')[0].error).toMatch(/more than once/);
    expect(one('a = x + 1').error).toMatch(/a\(x\)/);
  });
  it('restricts domains and does piecewise', () => {
    const r = one('y = x^2 {x > 0}');
    expect(fxAt(r.plots[0], 2)).toBe(4);
    expect(fxAt(r.plots[0], -2)).toBeNaN();
    const p = one('y = {x < 0: -x, x}');
    expect(fxAt(p.plots[0], -3)).toBe(3);
    expect(fxAt(p.plots[0], 3)).toBe(3);
  });
  it('fits regressions from tables', () => {
    const lines: LineSpec[] = [
      { id: 't', text: '', kind: 'table', table: { cols: [{ name: 'x_1', cells: ['1', '2', '3', '4'] }, { name: 'y_1', cells: ['3', '5', '7', '9'] }] } },
      { id: 'r', text: 'y_1 ~ m x_1 + b' },
    ];
    const r = runProgram(lines);
    expect(r[0].plots).toHaveLength(4);
    expect(r[1].regression?.params).toEqual([
      { name: 'b', value: 1 },
      { name: 'm', value: 2 },
    ]);
    expect(r[1].regression?.r2).toBeCloseTo(1);
    expect(fxAt(r[1].plots[0], 10)).toBeCloseTo(21);
    const e = runProgram([lines[0], { id: 'e', text: 'y_1 ~ a b^{x_1}' }]);
    expect(e[1].status).toBe('ok');
  });
  it('uses degrees when asked', () => {
    expect(runProgram(L('sin(90)'), { deg: true })[0].value).toBe('1');
    expect(one('sin(π/2)').value).toBe('1');
  });
});

describe('easter egg', () => {
  it('asking for desmos gets a "nuh uh", not undefined letters', () => {
    for (const t of ['desmos', 'Desmos', 'DESMOS', ' desmos ']) {
      const [r] = run(t);
      expect(r.status, t).toBe('error');
      expect(r.error, t).toBe('nuh uh');
      expect(r.missing, t).toBeUndefined();
    }
    // Other spellings, and lines that merely mention it, are read as usual.
    expect(run('dEsMoS')[0].error).toMatch(/defined yet/);
    expect(run('y = desmos')[0].error).not.toBe('nuh uh');
  });
});

describe('segment, polygon and vector', () => {
  const draw = (...texts: string[]) => runProgram(texts.map((text, i) => ({ id: String(i), text }))).at(-1)!;
  it('draws them from points, named points or a list', () => {
    expect(draw('segment((1, 2), (5, 5))').plots).toEqual([{ type: 'path', pts: [[1, 2], [5, 5]], closed: undefined, arrow: undefined }]);
    expect(draw('A = (1, 1)', 'B = (3, 1)', 'polygon(A, B, (2, 4))').plots).toMatchObject([{ pts: [[1, 1], [3, 1], [2, 4]], closed: true }]);
    expect(draw('polygon([(0, 0), (4, 0), (0, 3)])').plots).toMatchObject([{ pts: [[0, 0], [4, 0], [0, 3]] }]);
    expect(draw('vector((0, 0), (3, 4))').plots).toMatchObject([{ arrow: true }]);
    expect(draw('a = 2', 'segment((0, 0), (a, a^2))').plots).toMatchObject([{ pts: [[0, 0], [2, 4]] }]);
  });
  it('says what it needs', () => {
    expect(draw('segment((1, 2))').error).toMatch(/two points/);
    expect(draw('polygon((1, 2), (3, 4))').error).toMatch(/three points/);
    expect(draw('vector(3, 4)').error).toMatch(/start and an end/);
    expect(draw('segment((0, 0), (c, 1))').missing).toEqual(['c']);
    expect(draw('y = 2 + segment((0, 0), (1, 1))').error).toMatch(/line of its own/);
  });
});
