import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Inputs } from '../components/tools/problem/types';
import type { WindowType } from '../state/types';
import { TOOLS } from '../data/tools';
import { useWorkspace } from '../state/store';
import { undo } from '../state/history';
import { alsoFits, hasUseFor, planFill } from './fill';
import { SOLVER_TYPES } from '../state/store';
import { thingsOf } from './equations';
import { thingsIn, type Offer } from './offers';
import { GOES_WITH } from './partners';
import { canLink, goesWith, partnersToOpen } from './ports';
import { linksOf } from './links';
import { sharedQuantities } from './quantities';
import { catchShell, everyExample } from './testing';
import { linkUnit } from './units';
import { openIn } from './UseIn';

vi.mock('../components/tools/problem/ProblemShell', (real) => catchShell(real));

const q = (symbol: string, label: string, value: number, unit?: string): Offer => ({ key: symbol, symbol, label, value, unit, from: 'w1', title: 'Somewhere' });
const pts = (at: [number, number][], names?: string[]) => [{ kind: 'shape' as const, shape: 'polygon' as const, key: 's', label: 'The shape', at, names }];

describe('filling a tool from an answer', () => {
  it('goes by letter and kind of unit, in the unit the box has', async () => {
    const p = (await planFill('rc', 'w1', [q('R', 'Resistance', 8, 'Ω'), q('V', 'Voltage', 12, 'V')], []))!;
    expect(p.inputs).toMatchObject({ mode: 'time', R: '8', V0: '12' });
    expect(p.fills.R).toMatchObject({ from: 'w1', key: 'R', text: '8', unit: 'Ω' });
    expect((await planFill('momentum', 'w1', [q('m', 'Mass m', 0.4, 'kg'), q('F', 'Force F', 1000, 'N')], []))!.inputs).toMatchObject({ m: '0.4', F: '1000' });
  });
  it('fills both points of a line, and all three corners of a triangle', async () => {
    expect((await planFill('slopeFromPoints', 'w1', [], pts([[1, 2], [5, -5]], ['A', 'B'])))!.inputs).toMatchObject({ x1: '1', y1: '2', x2: '5', y2: '−5' });
    expect((await planFill('centroid', 'w1', [], pts([[0, 0], [6, 0], [3, 5]], ['A', 'B', 'C'])))!.inputs).toMatchObject({ mode: 'coords', p2x: '6', p3y: '5' });
  });
  it('doesn’t use a midpoint as a corner, or a focus as a point on a circle', async () => {
    const mid = [{ ...pts([[1, 2], [5, 5]], ['A', 'B'])[0], also: [{ at: [3, 3.5] as [number, number], name: 'M' }] }];
    expect((await planFill('centroid', 'w1', [], mid))!.inputs.p3x ?? '').toBe('');
    const p = (await planFill('circles', 'w1', [], [{ kind: 'points', key: 'm', label: 'Center and foci', at: [[2, 1], [2, 3]], names: ['Center', 'Focus'] }]))!;
    expect(p.inputs).toMatchObject({ c: '(2, 1)' });
    expect(p.inputs.q ?? '').toBe('');
  });
  it('leaves out what only looks alike', async () => {
    // A string's length isn't how far away you stand, a torque isn't work, and a plain a isn't any a.
    expect(await planFill('sound', 'w1', [q('L', 'Its length L', 1.2, 'm')], [])).toBeNull();
    expect((await planFill('energy', 'w1', [q('τ', 'Torque τ', 12, 'N·m')], []))).toBeNull();
    expect(await planFill('similar', 'w1', [q('a', 'Old amount', 80)], [])).toBeNull();
  });
  it('picks a unit that keeps the number short', async () => {
    const p = (await planFill('rc', 'w1', [q('C', 'All together C', 3e-6, 'F')], []))!;
    expect(p.inputs).toMatchObject({ C: '3', CU: 'µF' });
    expect(p.fills.C).toMatchObject({ text: '3', unit: 'µF' });
  });
  it('knows when a tool would get nothing at all', async () => {
    // Batteries opens on two metals to pick, so an energy is no use there. A resistance is some to RC, and a plain number to a box that would offer it.
    expect(await hasUseFor('electrochem', 'w1', [q('ΔG', 'Free energy ΔG', -817800, 'J/mol')], [])).toBe(false);
    expect(await hasUseFor('rc', 'w1', [q('R', 'Resistance', 8, 'Ω')], [])).toBe(true);
    expect(await hasUseFor('dating', 'w1', [q('A', 'Mass number', 14)], [])).toBe(true);
    expect(await hasUseFor('slopeFromPoints', 'w1', [], pts([[1, 2], [5, -5]], ['A', 'B']))).toBe(true);
    expect(await hasUseFor('slopeFromPoints', 'w1', [], [])).toBe(false);
  });
  it('keeps a value that’s really tiny', async () => {
    expect((await planFill('circular', 'w1', [q('m', 'Mass m', 1.67e-27, 'kg'), q('v', 'Speed v', 2e6, 'm/s')], []))!.inputs.m).toBe('1.67e-27');
  });
});

describe('every example, used in every tool it goes with', () => {
  it('only fills boxes with things they can read', async () => {
    const wrong: string[] = [];
    let filled = 0;
    for (const s of await everyExample())
      for (const t of goesWith(s.type)) {
        const offers = sharedQuantities(s.view, s.inputs).map((x) => ({ ...x, from: 'w1', title: s.type }));
        const p = await planFill(t, 'w1', offers, thingsIn({ ...s.view, things: thingsOf(s.view, s.inputs) }), s.type);
        if (!p) continue;
        filled++;
        for (const [k, f] of Object.entries(p.fills)) {
          const v = (p.inputs as Inputs)[k];
          if (!v || /NaN(?!O)|undefined|Infinity/.test(v) || (f.unit && !linkUnit(f.unit))) wrong.push(`${s.type}.${s.mode} → ${t}: ${k} = ${v} ${f.unit ?? ''}`);
        }
      }
    expect(wrong).toEqual([]);
    expect(filled).toBeGreaterThan(500);
  }, 30_000);
});

describe('what goes with what', () => {
  it('only offers tools that exist and can link, four at most', () => {
    for (const [t, list] of Object.entries(GOES_WITH) as [WindowType, WindowType[]][]) {
      expect(list.filter((p) => !TOOLS[p] || p === t), t).toEqual([]);
      expect(goesWith(t).length).toBeLessThanOrEqual(4);
      for (const p of goesWith(t)) expect(canLink(t, p)).toBe(true);
      // Never the same tool twice in the chain menu.
      expect(partnersToOpen(t).filter((p) => t !== 'graph' && t !== 'calculator' && t !== 'scratchpad' && t !== 'formula' && goesWith(t).includes(p)), t).toEqual([]);
    }
  });
});

describe('"Use this in…"', () => {
  const ws = () => useWorkspace.getState();
  beforeEach(() => {
    vi.stubGlobal('window', { innerWidth: 1400, innerHeight: 900, setTimeout: () => 0, clearTimeout: () => undefined });
    for (const id of Object.keys(ws().windows)) ws().closeWindow(id);
  });
  const plan = { inputs: { x1: '1', y1: '2', x2: '5', y2: '5' }, fills: { x1: { from: 'd', key: 'ab:0', label: 'A', text: '(1, 2)' } }, says: 'A, B' };
  it('opens it linked and filled, and one undo takes it away', () => {
    const d = ws().openWindow('distance');
    const id = openIn(d, 'slopeFromPoints', plan);
    expect(ws().windows[id].data).toMatchObject({ inputs: plan.inputs, fills: plan.fills, solved: null });
    expect(linksOf(d)).toEqual([id]);
    undo({ win: id });
    expect(ws().windows[id]).toBeUndefined();
    expect(linksOf(d)).toEqual([]);
  });
  it('solves right away when nothing is left to type, unless it’s Lesson mode', () => {
    const d = ws().openWindow('distance');
    const auto = (t: WindowType, ready?: boolean) => {
      const id = openIn(d, t, { ...plan, ready });
      return ws().windows[id].data.autoSolve;
    };
    ws().setMode('cheat');
    expect(auto('slopeFromPoints', true)).toBe(true);
    expect(auto('pointSlope')).toBeFalsy();
    ws().setMode('lesson');
    expect(auto('slopeFromPoints', true)).toBeFalsy();
    ws().setMode('cheat');
  });
  it('finds every other tool a triangle or a reaction fits in, best first', async () => {
    const more = async (type: WindowType, mode?: string) => {
      const e = (await everyExample()).find((x) => x.type === type && (!mode || x.mode === mode))!;
      const things = thingsIn({ ...e.view, things: thingsOf(e.view, e.inputs) } as never);
      return (await alsoFits('w1', sharedQuantities(e.view, e.inputs).map((x) => ({ ...x, from: 'w1', title: '' })), things, type, SOLVER_TYPES.filter((t) => t !== type))).map((m) => m.type);
    };
    expect(await more('lawSines')).toEqual(expect.arrayContaining(['anyTriangle', 'lawCosines', 'triArea', 'area']));
    expect(await more('redox', 'who')).toEqual(expect.arrayContaining(['balance', 'thermochem']));
    // One shared letter in another subject isn't a reason: a percent slope is no humidity.
    expect(await more('maps', 'contour')).not.toContain('weather');
  });
  it('uses an empty window, and never one with work in it', () => {
    const d = ws().openWindow('distance');
    const empty = ws().openWindow('slopeFromPoints');
    expect(openIn(d, 'slopeFromPoints', plan)).toBe(empty);
    const second = openIn(d, 'slopeFromPoints', { ...plan, inputs: { ...plan.inputs, x1: '9' } });
    expect(second).not.toBe(empty);
    expect((ws().windows[empty].data.inputs as Inputs).x1).toBe('1');
  });
});
