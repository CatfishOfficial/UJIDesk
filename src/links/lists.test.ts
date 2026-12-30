import { describe, expect, it, vi } from 'vitest';
import type { Inputs } from '../components/tools/problem/types';
import type { WindowType } from '../state/types';
import { planFill } from './fill';
import { graphLists } from './quantities';
import { dataList, meanAndSD, setsFor, yesOutOf } from './sets';
import { canDraw, lookFor } from './sync';
import { catchShell, everyExample, everySolver } from './testing';
import { asText, listText, type Thing } from './things';

vi.mock('../components/tools/problem/ProblemShell', (real) => catchShell(real));
const all = await everyExample();
const solvers = await everySolver();
const TAKES: WindowType[] = ['enzymes', 'kinetics', 'beer', 'variation', 'riemann', 'probability', 'chiSquare', 'distributions', 'sampling', 'confidence', 'hypothesis'];
const run = (type: WindowType, s: { mode?: string; inputs: Inputs }) => solvers[type]!.solve({ ...solvers[type]!.empty, ...(s.mode ? { mode: s.mode } : {}), ...s.inputs });
const from = (type: WindowType, mode: string, i = 0) => all.filter((s) => s.type === type && s.mode === mode)[i];
const plan = async (type: WindowType, things: Thing[]) => (await planFill(type, 'w1', [], things))!;
const data = (key: string) => ['list', 'stats', 'share'].includes(key);

describe('lists, tables and statistics', () => {
  it('go into every tool that takes them, whatever they came from', () => {
    const wrong: string[] = [];
    const used = new Set<string>();
    for (const g of all.filter((s) => s.view.things?.some((t) => data(t.kind))))
      for (const t of TAKES)
        for (const s of setsFor(t, g.view.things!)) {
          used.add(`${t}.${s.mode}`);
          const r = run(t, s);
          // Some tables don't suit some tools (times out of order, all one amount): their chip stays hidden.
          if (!r.ok && !r.field) wrong.push(`${g.type}.${g.mode} → ${t}.${s.mode} ${JSON.stringify(s.inputs)}: ${r.error}`);
        }
    expect(wrong).toEqual([]);
    expect([...used].sort()).toEqual(['beer.calib', 'chiSquare.cross', 'chiSquare.fit', 'chiSquare.table', 'confidence.mean', 'confidence.prop', 'confidence.size', 'confidence.two', 'distributions.area', 'distributions.inv', 'enzymes.rate', 'hypothesis.mean', 'hypothesis.prop', 'hypothesis.two', 'kinetics.which', 'probability.table', 'riemann.table', 'sampling.mean', 'variation.table']);
  });
  it('gives the same answer in the next tool as typing it would', () => {
    // The spread of a sample, then an interval for its mean.
    const s = from('spread', 'sd');
    const [set] = setsFor('confidence', s.view.things!);
    expect(set).toMatchObject({ mode: 'mean', say: 'Mean, SD and n', inputs: { c_sd: 's', m: '5.5', s: '1.8708', n: '6' } });
    expect(run('confidence', set)).toMatchObject({ ok: true });
    // Everyone, not a sample: z instead of t.
    expect(setsFor('hypothesis', from('spread', 'sd', 1).view.things!)[0].inputs).toMatchObject({ c_sd: 'o', s: '2', n: '8' });
  });
  it('turns an interval into a test and back', async () => {
    for (const mode of ['prop', 'mean', 'two'])
      for (const [a, b] of [['confidence', 'hypothesis'], ['hypothesis', 'confidence']] as const) {
        const g = from(a, mode);
        const p = await plan(b, g.view.things!);
        expect(p.inputs.mode, `${a}.${mode}`).toBe(mode);
        for (const [k, v] of Object.entries(g.inputs)) if (/^(x|n|m|s|x1|x2|n1|n2|m1|m2|s1|s2)$/.test(k) && v) expect(p.inputs[k]).toBe(v);
      }
  });
  it('sends a standard error only where chances are found', () => {
    const se = from('sampling', 'mean').view.things!;
    expect(setsFor('distributions', se)[0].inputs).toEqual({ m: '100', s: '2.5' });
    for (const t of ['confidence', 'hypothesis', 'sampling'] as const) expect(setsFor(t, se)).toEqual([]);
  });
  it('takes a cross to chi-square with its ratio', async () => {
    expect((await plan('chiSquare', from('punnett', 'cross', 1).view.things!))).toMatchObject({ says: '9 : 3 : 3 : 1 ratio', inputs: { mode: 'cross', c_ratio: '9:3:3:1' } });
    // Blood types aren't dominant and recessive, so only the plain test fits.
    expect(setsFor('chiSquare', from('punnett', 'blood').view.things!).map((s) => s.mode)).toEqual(['fit']);
    // Nothing to test when they all look the same.
    const same = solvers.punnett!.solve({ ...solvers.punnett!.empty, mode: 'cross', a: 'PP', b: 'pp' });
    expect(same.ok && setsFor('chiSquare', same.things ?? [])).toEqual([]);
  });
  it('fills Mean, median, mode with what was measured, not when', async () => {
    expect((await plan('stats', from('enzymes', 'rate').view.things!)).inputs.list).toBe('0, 12, 20, 25, 27');
    expect((await plan('spread', from('stats', '').view.things!)).inputs.list).toBe('3, 7, 7, 2, 9');
    // Any two numbers aren't a sequence.
    expect(await planFill('sequences', 'w1', [], [dataList('d', 'The data', [['The data', [3, 9, 1]]])])).toBeNull();
  });
  it('never fills half a table', async () => {
    expect(await planFill('variation', 'w1', [], [dataList('d', 'The data', [['The data', [3, 9, 1]]])])).toBeNull();
  });
  it('writes numbers a list box can read', () => {
    expect(listText([0.1 + 0.2, -3, 1e-7, 1 / 3])).toBe('0.3, −3, 0.0000001, 0.33333333');
    const [y, x] = asText(dataList('d', 'The readings', [['Time', [0, 1, 2, 3, 4]], ['Amount', [5, 6, 7, 8, 9]]]), 'list');
    expect([y.say, x.say]).toEqual(['Amount: 5, 6, 7, 8…', 'Time: 0, 1, 2, 3…']);
    for (const t of [meanAndSD(1, 2, 3), yesOutOf(1, 2), dataList('r', 'Ratio', [['r', [9, 3, 3, 1]]], { as: 'ratio' })]) for (const k of ['list', 'point', 'vector', 'equation'] as const) expect(asText(t, k)).toEqual([]);
  });
});

describe('a table on the graph', () => {
  it('draws pairs, and leaves loose numbers off', () => {
    expect(canDraw(from('enzymes', 'rate').view)).toBe(true);
    expect(lookFor(from('enzymes', 'rate').view).points).toContainEqual([120, 27]);
    expect(canDraw(from('spread', 'box').view)).toBe(false);
  });
  it('shares the whole rows of a student’s table, with each column of results', () => {
    const table = (cols: [string, string[]][], more = {}) => graphLists([{ id: 'a', text: '', kind: 'table', table: { cols: cols.map(([name, cells]) => ({ name, cells })) }, ...more }], [{}]);
    const [t] = table([['x_1', ['0', '10', '20', '30', '']], ['y_1', ['1', '0.61', '', '0.22', '']], ['y_2', ['2', '1', '9', '−3', '']]]);
    expect(t).toMatchObject({ cols: [{ name: 'x₁', values: [0, 10, 30] }, { name: 'y₁', values: [1, 0.61, 0.22] }, { name: 'y₂', values: [2, 1, -3] }] });
    expect(setsFor('kinetics', [t]).map((s) => s.say)).toEqual(['x₁ and y₁', 'x₁ and y₂']);
    expect(table([['x_1', ['1', '2']]], { link: { from: 'w', key: 'k' } })).toEqual([]);
    expect(table([['x_1', ['', '']], ['y_1', ['', '']]])).toEqual([]);
    expect(graphLists([{ id: 'l', text: 'L_1 = [3, 7, 11]' }, { id: 'p', text: '[(1, 2), (3, 4)]' }, { id: 'q', text: 'y = [1, a]' }], [{}, {}, {}])).toMatchObject([{ cols: [{ name: 'L₁', values: [3, 7, 11] }] }]);
  });
});
