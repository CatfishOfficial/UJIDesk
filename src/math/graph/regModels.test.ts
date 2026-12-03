import { describe, expect, it } from 'vitest';
import { runProgram, type LineSpec } from './program';
import { REG_MODELS, regressionText, type RegModelId } from './regModels';

const table = (xs: number[], ys: number[]): LineSpec => ({
  id: 't',
  text: '',
  kind: 'table',
  table: { cols: [{ name: 'x_1', cells: xs.map(String) }, { name: 'y_1', cells: ys.map((y) => String(+y.toPrecision(12))) }] },
});
const fit = (id: RegModelId, xs: number[], ys: number[], extra: string[] = [], opts: { deg?: boolean } = {}) => {
  const lines: LineSpec[] = [...extra.map((text, i) => ({ id: `x${i}`, text })), table(xs, ys), { id: 'r', text: regressionText(id, 'x_1', 'y_1', new Set()) }];
  const res = runProgram(lines, opts);
  return { res, reg: res[res.length - 1] };
};
const val = (r: ReturnType<typeof fit>['reg'], name: string) => r.regression!.params.find((p) => p.name === name)!.value;
const range = (from: number, to: number, step = 1) => Array.from({ length: Math.round((to - from) / step) + 1 }, (_, k) => from + k * step);

describe('table regressions', () => {
  const xs = range(1, 8);

  it('writes each model with letters nothing else uses', () => {
    expect(regressionText('linear', 'x_1', 'y_1', new Set())).toBe('y_1 ~ m x_1 + b');
    expect(regressionText('quadratic', 'x_1', 'y_1', new Set(['a']))).toBe('y_1 ~ d x_1^2 + b x_1 + c');
    expect(regressionText('sinusoidal', 'L', 'M', new Set())).toBe('M ~ a sin(b L + c) + d');
    expect(REG_MODELS).toHaveLength(9);
  });

  it('fits a line, with r² and a signed r', () => {
    const { reg } = fit('linear', xs, xs.map((x) => 7 - 2 * x + (x % 2 ? 0.1 : -0.1)));
    expect(reg.status).toBe('ok');
    expect(val(reg, 'm')).toBeCloseTo(-2, 1);
    expect(reg.regression!.model).toBe('linear');
    expect(reg.regression!.r).toBeLessThan(-0.99);
    expect(reg.regression!.r2).toBeGreaterThan(0.99);
  });

  it('fits quadratic, cubic and quartic exactly', () => {
    expect(val(fit('quadratic', xs, xs.map((x) => 2 * x * x - 3 * x + 1)).reg, 'a')).toBeCloseTo(2, 6);
    const cubic = fit('cubic', xs, xs.map((x) => x ** 3 - 4 * x)).reg;
    expect(val(cubic, 'a')).toBeCloseTo(1, 6);
    expect(val(cubic, 'c')).toBeCloseTo(-4, 6);
    const quartic = fit('quartic', range(-3, 4), range(-3, 4).map((x) => 0.5 * x ** 4 - x * x + 2)).reg;
    expect(val(quartic, 'a')).toBeCloseTo(0.5, 6);
    expect(val(quartic, 'k')).toBeCloseTo(2, 6);
    expect(quartic.regression!.r2).toBeCloseTo(1, 9);
  });

  it('fits exponential, logarithmic and power models', () => {
    const ex = fit('exponential', xs, xs.map((x) => 3 * 1.5 ** x)).reg;
    expect(val(ex, 'a')).toBeCloseTo(3, 5);
    expect(val(ex, 'b')).toBeCloseTo(1.5, 5);
    const decay = fit('exponential', xs, xs.map((x) => -50 * 0.8 ** x)).reg;
    expect(val(decay, 'a')).toBeCloseTo(-50, 4);
    const lg = fit('logarithmic', xs, xs.map((x) => 4 + 2.5 * Math.log(x))).reg;
    expect(val(lg, 'b')).toBeCloseTo(2.5, 6);
    const pw = fit('power', xs, xs.map((x) => 2 * x ** 1.7)).reg;
    expect(val(pw, 'b')).toBeCloseTo(1.7, 5);
  });

  it('fits a logistic curve from its ceiling', () => {
    const t = range(0, 14);
    const { reg } = fit('logistic', t, t.map((x) => 100 / (1 + 40 * Math.exp(-0.6 * x))));
    expect(reg.status).toBe('ok');
    expect(val(reg, 'c')).toBeCloseTo(100, 2);
    expect(val(reg, 'a')).toBeCloseTo(40, 1);
    expect(val(reg, 'b')).toBeCloseTo(0.6, 3);
  });

  it('fits a sine wave, in radians and in degrees', () => {
    const t = range(0, 12, 0.5);
    const f = (x: number) => 3 * Math.sin(0.8 * x + 1) + 2;
    const { reg } = fit('sinusoidal', t, t.map(f));
    expect(reg.status).toBe('ok');
    expect(reg.regression!.r2).toBeCloseTo(1, 6);
    expect(Math.abs(val(reg, 'a'))).toBeCloseTo(3, 4);
    expect(Math.abs(val(reg, 'b'))).toBeCloseTo(0.8, 4);
    expect(val(reg, 'd')).toBeCloseTo(2, 4);
    const deg = fit('sinusoidal', t, t.map(f), [], { deg: true }).reg;
    expect(deg.regression!.r2).toBeCloseTo(1, 6);
    expect(Math.abs(val(deg, 'b'))).toBeCloseTo((0.8 * 180) / Math.PI, 2);
  });

  it('gives residuals as e_1, so (x_1, e_1) plots them', () => {
    const ys = [2, 4.5, 5.5, 8, 10.5];
    const { res, reg } = fit('linear', range(1, 5), ys);
    const g = reg.regression!;
    expect(g.residualName).toBe('e_1');
    expect(g.xName).toBe('x_1');
    expect(g.residuals.reduce((a, b) => a + b, 0)).toBeCloseTo(0, 6);
    g.residuals.forEach((e, k) => expect(e).toBeCloseTo(ys[k] - g.predicted[k], 12));
    const withPlot = runProgram([table(range(1, 5), ys), { id: 'r', text: 'y_1 ~ m x_1 + b' }, { id: 'p', text: '(x_1, e_1)' }]);
    expect(withPlot[2].status).toBe('ok');
    expect(withPlot[2].plots.filter((p) => p.type === 'point')).toHaveLength(5);
    expect(res[0].status).not.toBe('error');
  });

  it('recognizes a model typed with other letters', () => {
    const lines: LineSpec[] = [table(range(0, 14), range(0, 14).map((x) => 10 / (1 + 9 * Math.exp(-x)))), { id: 'r', text: 'y_1 ~ L/(1 + A e^(-k x_1))' }];
    const reg = runProgram(lines)[1];
    expect(reg.regression!.model).toBe('logistic');
    expect(reg.regression!.r2).toBeCloseTo(1, 6);
  });

  it('explains data a model cannot fit', () => {
    expect(fit('logarithmic', [-1, 0, 1, 2], [1, 2, 3, 4]).reg.error).toMatch(/above 0/);
    expect(fit('exponential', xs, xs.map((x) => x - 4)).reg.error).toMatch(/one side/);
    expect(fit('quartic', [1, 2, 3], [1, 2, 3]).reg.error).toMatch(/at least 5 points/);
  });

  it('keeps a slider named a from becoming an unknown', () => {
    const lines: LineSpec[] = [{ id: 's', text: 'a = 2' }, table(xs, xs.map((x) => x * x)), { id: 'r', text: regressionText('quadratic', 'x_1', 'y_1', new Set(['a'])) }];
    const reg = runProgram(lines)[2];
    expect(reg.status).toBe('ok');
    expect(reg.regression!.params.map((p) => p.name).sort()).toEqual(['b', 'c', 'd']);
  });
});
