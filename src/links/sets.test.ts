import { describe, expect, it, vi } from 'vitest';
import type { Inputs } from '../components/tools/problem/types';
import type { WindowType } from '../state/types';
import { rightTriangle, setsFor, triangle, vector } from './sets';
import { planFill } from './fill';
import { asText, type Thing } from './things';
import { catchShell, everyExample, everySolver } from './testing';

vi.mock('../components/tools/problem/ProblemShell', (real) => catchShell(real));
const all = await everyExample();
const solvers = await everySolver();
const TAKES: WindowType[] = ['anyTriangle', 'lawSines', 'lawCosines', 'triArea', 'triInequality', 'similar', 'triangleAngles', 'isosceles', 'trig', 'trigRatios', 'pythag', 'sightings', 'specialRight', 'area', 'vectors', 'kinematics', 'polar'];
const run = (type: WindowType, s: { mode: string; inputs: Inputs }) => solvers[type]!.solve({ ...solvers[type]!.empty, ...(s.mode ? { mode: s.mode } : {}), ...s.inputs });
const from = (type: WindowType, mode: string, i = 0) => all.filter((s) => s.type === type && s.mode === mode)[i].view.things ?? [];

describe('a whole triangle or vector', () => {
  it('solves in every tool that takes it, whatever it came from', () => {
    const wrong: string[] = [];
    const used = new Set<string>();
    const givers = [...new Map(all.filter((s) => s.view.things?.length).map((s) => [JSON.stringify(s.view.things), s])).values()];
    for (const g of givers)
      for (const t of TAKES)
        for (const s of setsFor(t, g.view.things!)) {
          used.add(`${t}.${s.mode}`);
          const r = run(t, s);
          // Similar triangles still needs a side of the other one.
          if (!r.ok && (!r.field || s.inputs[r.field])) wrong.push(`${g.type}.${g.mode} → ${t}.${s.mode} ${JSON.stringify(s.inputs)}: ${r.error}`);
        }
    expect(wrong).toEqual([]);
    expect([...used].sort()).toEqual(['anyTriangle.any', 'area.', 'isosceles.', 'kinematics.projectile', 'lawCosines.angle', 'lawCosines.side', 'lawSines.angle', 'lawSines.side', 'polar.pt', 'pythag.one', 'sightings.look', 'sightings.trip', 'similar.sides', 'specialRight.30', 'specialRight.45', 'triArea.area', 'triInequality.can', 'triInequality.order', 'triangleAngles.sum', 'trig.', 'trigRatios.sides', 'vectors.add', 'vectors.dot', 'vectors.parts']);
  });
  it('knows a right triangle when it sees one', () => {
    expect(setsFor('trig', [triangle({ a: 5, b: 3, c: 4 })])[0].inputs).toMatchObject({ opp: '3', adj: '4' });
    expect(setsFor('trig', [triangle({ a: 5, b: 7, c: 9 })])).toEqual([]);
    expect(setsFor('specialRight', [rightTriangle(5, 5 * Math.sqrt(3))]).map((s) => s.mode)).toEqual(['30']);
  });
  it('keeps a right angle right', () => {
    for (const deg of [35, 50, 12.5, 71]) {
      const r = run('anyTriangle', setsFor('anyTriangle', [rightTriangle(10 * Math.sin((deg * Math.PI) / 180), 10 * Math.cos((deg * Math.PI) / 180))])[0]);
      expect(r.ok && r.answerPlain).toMatch(/C ≈ 90°|C = 90°/);
    }
  });
  it('reads one off a shape with three corners', () => {
    const [s] = setsFor('anyTriangle', [{ kind: 'shape', shape: 'polygon', key: 's', label: 'The shape', at: [[0, 0], [4, 0], [0, 3]] }]);
    expect(s.inputs).toMatchObject({ a: '5', b: '3', c: '4' });
  });
  it('passes on angles without a size, but only to tools that need no size', () => {
    const t = [triangle({ A: 50, B: 60 })];
    expect(setsFor('triangleAngles', t)[0].inputs).toMatchObject({ ang1: '50', ang2: '60' });
    expect(setsFor('anyTriangle', t)).toEqual([]);
  });
});

describe('vectors', () => {
  it('adds up the forces on a ramp to the net force along it', () => {
    const things = from('forces', 'incline');
    const [set] = setsFor('vectors', things);
    expect(set).toMatchObject({ mode: 'add', say: `All ${things.length} vectors` });
    const net = things.reduce((s, t) => (t.kind === 'vector' ? [s[0] + t.x, s[1] + t.y] : s), [0, 0]);
    const s = all.find((x) => x.type === 'forces' && x.mode === 'incline')!;
    const a = s.view.quantities!.find((q) => q.symbol === 'a')!.value;
    const m = s.view.quantities!.find((q) => q.symbol === 'm')!.value;
    expect(Math.hypot(...(net as [number, number]))).toBeCloseTo(m * a, 6);
    expect(net[1]).toBeLessThan(0);
  });
  it('goes from a launch to its parts, and a trip to two arrows and back', async () => {
    const plan = async (type: WindowType, things: Thing[]) => (await planFill(type, 'w1', [], things))!.inputs;
    expect(await plan('vectors', from('kinematics', 'projectile'))).toMatchObject({ mode: 'parts', c_from: 'polar', m: '20', t: '30' });
    const legs = from('sightings', 'trip');
    expect(await plan('vectors', legs)).toMatchObject({ mode: 'add' });
    expect((await plan('sightings', legs))).toMatchObject({ mode: 'trip', b1: '040', d1: '12', b2: '110', d2: '9' });
  });
  it('leaves an answer out of the sum it came from', async () => {
    expect((await planFill('vectors', 'w1', [], from('complex', 'arith')))!.inputs.vs).toBe('(3, 2), (1, −4)');
    expect((await planFill('vectors', 'w1', [], from('electrostatics', 'two')))!.says).toBe('E₁ and E₂');
  });
  it('writes one the way a vector box reads it', () => {
    expect(asText(vector('F', 'Push', 3, -4, 'N'), 'vector')).toMatchObject([{ say: 'Push: (3, −4)', text: '(3, −4)' }]);
    expect(asText({ kind: 'shape', shape: 'arrow', key: 'v', label: 'B', at: [[1, 1], [4, 5]], names: ['', 'B'] }, 'vectors')).toMatchObject([{ text: '(3, 4)' }]);
    expect(asText(vector('F', 'Push', 3, -4, 'N'), 'point')).toEqual([]);
  });
});
