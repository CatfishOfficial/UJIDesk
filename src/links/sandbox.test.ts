import * as planck from 'planck';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { solveKinematics, KIN_EMPTY, KIN_MODES } from '../physics/kinematics';
import { kinematicsQuantities } from '../physics/kinematicsFeed';
import { solveTopic, topicQuantities } from '../physics/topic';
import { TOPIC_DEFS, TOPIC_EMPTY, topicExamples } from '../physics/topics';
import { EMPTY_SETUP, ROOM, outline, type Setup } from '../physics/sandbox/model';
import { starterFor } from '../physics/sandbox/presets';
import { placeScene, sceneFrom, type Scene } from '../physics/sandbox/scene';
import { SandboxSession } from '../physics/sandbox/session';
import type { Planck } from '../physics/sandbox/world';
import { undo } from '../state/history';
import { useWorkspace } from '../state/store';
import type { GraphEquation } from '../components/tools/bridge';
import type { Quantity } from './types';
import { useFeed } from './feed';
import { linkWindows } from './links';
import { canLink, drawsOnGraph, goesWith, partnersToOpen } from './ports';
import { lastMotion, sandboxFeed } from './sandboxFeed';
import { SCENES } from './scenes';
import { syncGraphs } from './sync';

const P = planck as unknown as Planck;
const ROOM_SETUP: Setup = { ...EMPTY_SETUP, world: { ...EMPTY_SETUP.world, map: 'room' }, els: [] };
type Solver = 'forces' | 'oscillations' | 'momentum';

function solved(type: 'kinematics' | Solver, inputs: Record<string, string>): { inputs: Record<string, string>; quantities: Quantity[]; si: Record<string, number> } {
  if (type === 'kinematics') {
    const all = { ...KIN_EMPTY, ...inputs };
    const r = solveKinematics(all);
    if (!r.ok) throw new Error(r.error);
    return { inputs: all, quantities: kinematicsQuantities(all.mode as never, r.si), si: r.si };
  }
  const all = { ...TOPIC_EMPTY[type], ...inputs };
  const r = solveTopic(TOPIC_DEFS[type], all);
  if (!r.ok) throw new Error(r.error);
  return { inputs: all, quantities: topicQuantities(r), si: r.si };
}
const sceneFor = (type: 'kinematics' | Solver, inputs: Record<string, string>) => {
  const s = solved(type, inputs);
  return sceneFrom(type, s.inputs, s.quantities);
};
const real = (s: Scene | 'big' | null): Scene => {
  if (!s || s === 'big') throw new Error(`no scene: ${s}`);
  return s;
};
const room = (setup = ROOM_SETUP) => new SandboxSession(P, { setup: structuredClone(setup), frozen: false, t: 0 }, 'win:s');
/** Brings a scene in the way the window does. */
function bring(s: SandboxSession, scene: Scene) {
  const put = placeScene(scene, s.setup);
  if (!put) return null;
  const empty = !s.setup.els.length;
  s.freeze(true);
  s.bring(put.els, empty ? { g: scene.g, air: 0 } : {}, `Added ${scene.says}`);
  return put;
}
const feedOf = (s: SandboxSession, watch?: number) => sandboxFeed({ setup: s.setup, frozen: s.frozen, readings: s.readings, gates: s.gates, reading: (id) => s.reading(id), watch });

beforeAll(() => {
  SandboxSession.budget = Infinity;
});

const TRY: [string, 'kinematics' | Solver, Record<string, string>][] = [
  ['a throw', 'kinematics', { mode: 'projectile', v0: '12', angle: '50', y0: '2' }],
  ['a drop', 'kinematics', { mode: 'fall', h: '10', v0: '0', find: 't' }],
  ['a ramp', 'forces', { mode: 'incline', m: '3', angle: '35', mu: '0.25', L: '5' }],
  ['a spring, in g and cm', 'oscillations', { mode: 'spring', find: 'T', m: '500', mU: 'g', k: '30', A: '20', AU: 'cm' }],
  ['a pendulum', 'oscillations', { mode: 'pendulum', find: 'T', L: '2' }],
  ['a pulley', 'forces', { mode: 'atwood', m1: '2', m2: '3' }],
  ['a bouncy crash', 'momentum', { mode: 'collision', kind: 'elastic', m1: '1', v1: '3', m2: '2', v2: '-1' }],
];

describe('a solved problem as a scene', () => {
  it('has the same tabs as the starters', () => {
    const modes: [string, string[]][] = [['kinematics', KIN_MODES.map((m) => m.id)], ...Object.entries(TOPIC_DEFS).map(([t, d]): [string, string[]] => [t, d.modes.map((m) => m.id)])];
    for (const [type, ids] of modes) expect(ids.filter((m) => starterFor(type, m)), type).toEqual(SCENES[type as never] ?? []);
  });

  it.each(TRY)('%s does what the solver says, live in the Room', (_, type, inputs) => {
    const { si } = solved(type, inputs);
    const scene = real(sceneFor(type, inputs));
    const s = room();
    const put = bring(s, scene)!;
    for (const e of s.setup.els) for (const p of outline(e)) expect(Math.abs(p.x) <= ROOM.half + 0.01 && p.y > -0.01 && p.y <= ROOM.height).toBe(true);
    const id = (kind: string, n = 0) => put.els.filter((e) => e.kind === kind)[n].id;
    const at = (body: string) => s.world.frame().bodies[body];
    const until = (done: () => boolean, most = 12) => {
      for (let t = 0; t < most; t += 1 / 240) {
        s.advance(1 / 240);
        if (done()) return s.world.t;
      }
      throw new Error('never happened');
    };
    s.freeze(false);
    if (scene.id === 'projectile') {
      const x0 = at(id('ball')).x;
      // Down, and then on its way up again: it has just landed.
      let v = 0;
      const T = until(() => { const was = v; v = at(id('ball')).vy; return was < -1 && v > was + 1; });
      expect(T).toBeCloseTo(si.T, 1);
      expect(at(id('ball')).x - x0).toBeCloseTo(si.R, 0);
    } else if (scene.id === 'fall') expect(Math.abs(until(() => at(id('ball')).y <= 0.105) - si.t)).toBeLessThan(0.02);
    else if (scene.id === 'ramp') {
      const from = { ...at(id('block')) };
      const T = until(() => Math.hypot(at(id('block')).x - from.x, at(id('block')).y - from.y) >= 5);
      expect(Math.abs(T - si.t)).toBeLessThan(0.02);
    } else if (scene.id === 'spring' || scene.id === 'pendulum') {
      const b = id(scene.id === 'spring' ? 'cart' : 'ball');
      // Two turns at the same end are a period apart.
      let v = 0;
      const turn = () => until(() => { const was = v; v = at(b).vx; return was > 0 && v <= 0; });
      const first = turn();
      expect(Math.abs(turn() - first - si.T) / si.T).toBeLessThan(0.01);
    } else if (scene.id === 'atwood') {
      until(() => s.world.t >= 0.5);
      expect(-at(id('block', 1)).vy / s.world.t).toBeCloseTo(si.a, 1);
    } else {
      until(() => s.world.t >= 1);
      expect(at(id('cart')).vx).toBeCloseTo(si.v_1f, 1);
      expect(at(id('cart', 1)).vx).toBeCloseTo(si.v_2f, 1);
    }
  });

  it('comes from every worked example that fits, and says when one does not', () => {
    const got = (['forces', 'oscillations', 'momentum'] as Solver[]).flatMap((t) => topicExamples(t).filter((e) => SCENES[t]!.includes(e.mode)).map((e) => sceneFor(t, e)));
    expect(got.length).toBeGreaterThan(4);
    expect(got.filter((s) => s === null)).toEqual([]);
    expect(sceneFor('kinematics', { mode: 'projectile', v0: '40', angle: '45' })).toBe('big');
    expect(sceneFor('kinematics', { mode: 'fall', h: '80', v0: '0', find: 't' })).toBe('big');
    expect(sceneFor('forces', { mode: 'elevator', m: '70', a: '1' })).toBeNull();
  });

  it('uses the problem’s own numbers, and none it was not given', () => {
    const smooth = real(sceneFor('forces', { mode: 'incline', m: '3', angle: '35' }));
    expect(smooth.els.find((e) => e.kind === 'ramp')).toMatchObject({ angle: 35, mu: 0 });
    const heavy = real(sceneFor('forces', { mode: 'atwood', m1: '60', m2: '1200' }));
    expect(heavy.els.filter((e) => e.kind === 'block').map((e) => 'm' in e && e.m)).toEqual([60, 1200]);
    expect(real(sceneFor('oscillations', { mode: 'pendulum', find: 'T', L: '1', g: '1.62' })).g).toBeCloseTo(1.62, 9);
  });

  it('goes beside what is there, moves nothing, and is one undo', () => {
    const s = room();
    bring(s, real(sceneFor('forces', { mode: 'incline', m: '3', angle: '35', mu: '0.2' })));
    const before = s.setup;
    const put = bring(s, real(sceneFor('oscillations', { mode: 'pendulum', find: 'T', L: '2', g: '1.62' })))!;
    const after = s.setup;
    // The Moon problem doesn't change the gravity the ramp is in.
    expect(after.world.g).toBeCloseTo(9.8, 9);
    for (const e of before.els) expect(after.els.find((x) => x.id === e.id)).toEqual(e);
    const xs = (els: Setup['els']) => els.flatMap(outline).map((p) => p.x);
    const [a, b] = [xs(before.els), xs(put.els)];
    expect(Math.max(...a) < Math.min(...b) || Math.min(...a) > Math.max(...b)).toBe(true);
    undo({ win: 's' });
    expect(s.setup.els.map((e) => e.id)).toEqual(before.els.map((e) => e.id));
    undo({ win: 's' });
    expect(s.setup.els).toEqual([]);
    expect(s.setup.world.g).toBe(EMPTY_SETUP.world.g);
  });

  it('does not squeeze in where there is no room', () => {
    const s = room();
    const wide = real(sceneFor('kinematics', { mode: 'projectile', v0: '15', angle: '40' }));
    s.add([-10, -5, 0, 5, 10].map((x, i) => ({ id: `block${i + 1}`, kind: 'block', x, y: 0.2, angle: 0, r: 0.2, w: 0.4, h: 0.4, m: 1, e: 0, mu: 0.3, fixed: false, v0: 0, v0Angle: 0, spin: 0 })), 'x');
    const n = s.setup.els.length;
    expect(bring(s, wide)).toBeNull();
    expect(s.setup.els.length).toBe(n);
  });
});

describe('what the sandbox shares', () => {
  it('draws the last motion from when it set off, in about a hundred points', () => {
    const s = room();
    bring(s, real(sceneFor('kinematics', { mode: 'fall', h: '10', v0: '0', find: 't' })));
    expect(feedOf(s).series).toEqual([]);
    s.freeze(false);
    for (let i = 0; i < 60; i++) s.advance(1 / 60);
    const [y] = feedOf(s).series;
    expect(y).toMatchObject({ label: 'Height', unit: 'm', first: true, tmin: 0 });
    expect(y.points![0][0]).toBe(0);
    expect(y.points![0][1]).toBeCloseTo(10, 1);
    const [t, h] = y.points![30];
    expect(h).toBeCloseTo(10 - 4.9 * t * t, 1);
    // While it runs there's no one number to hand on.
    expect(feedOf(s).quantities).toEqual([]);
    for (let i = 0; i < 600; i++) s.advance(1 / 60);
    const later = feedOf(s).series[0].points!;
    expect(later.length).toBeLessThan(130);
    expect(later[0]).toEqual(y.points![0]);
  });

  it('starts over when something is still and then moves again', () => {
    const still = Array.from({ length: 60 }, (_, i) => ({ t: i / 60, r: { speed: 0 } }));
    const go = (from: number, n: number) => Array.from({ length: n }, (_, i) => ({ t: from + i / 60, r: { speed: 1 } }));
    const list = [...go(0, 30), ...still.map((x) => ({ ...x, t: x.t + 0.5 })), ...go(1.5, 20)] as never[];
    const m = lastMotion(list) as { t: number }[];
    expect(m[0].t).toBeCloseTo(1.5 - 1 / 60, 6);
    expect(lastMotion(still as never[])).toEqual([]);
  });

  it('hands on numbers while time is frozen, and gate times any time', () => {
    const s = room();
    s.add(
      [
        { id: 'cart1', kind: 'cart', x: -3, y: 0.125, angle: 0, r: 0.1, w: 0.4, h: 0.25, m: 2, e: 1, mu: 0, fixed: false, v0: 2, v0Angle: 0, spin: 0 },
        { id: 'gate1', kind: 'gate', x: -2, y: 0.4, angle: 90, length: 1 },
        { id: 'gate2', kind: 'gate', x: 0, y: 0.4, angle: 90, length: 1 },
        { id: 'probe1', kind: 'probe', body: 'cart1', ref: 'center', show: ['speed'] },
      ],
      'x',
    );
    for (let i = 0; i < 120; i++) s.advance(1 / 60);
    const by = (k: string) => feedOf(s, 1.234).quantities.find((q) => q.key === k);
    expect(by('gate2:dt')).toMatchObject({ label: 'Time from Photogate 1 to Photogate 2', unit: 's' });
    expect(by('gate2:dt')!.value).toBeCloseTo(1, 2);
    expect(by('watch')!.value).toBe(1.23);
    expect(by('probe1:speed')).toBeUndefined();
    s.freeze(true);
    expect(by('probe1:speed')).toMatchObject({ symbol: 'v', unit: 'm/s' });
    expect(by('probe1:speed')!.value).toBeCloseTo(2, 2);
    expect(by('cart1:m')).toMatchObject({ value: 2, unit: 'kg' });
  });
});

describe('links with the sandbox', () => {
  const ws = () => useWorkspace.getState();
  beforeEach(() => {
    useWorkspace.setState({ windows: {} });
    useFeed.setState({ feeds: {}, cursor: {} });
  });

  it('goes with the problems it can act out, and no others', () => {
    expect(goesWith('forces', { mode: 'incline' })).toContain('simulation');
    expect(goesWith('forces', { mode: 'elevator' })).not.toContain('simulation');
    expect(goesWith('forces')).not.toContain('simulation');
    expect(goesWith('rotation', { mode: 'torque' })).not.toContain('simulation');
    expect(canLink('simulation', 'graph') && canLink('simulation', 'kinematics') && drawsOnGraph('simulation')).toBe(true);
    expect(canLink('simulation', 'periodicTable')).toBe(true);
    expect(partnersToOpen('simulation')).toEqual(['graph', 'calculator', 'scratchpad']);
  });

  it('keeps a linked graph’s readings up to date, and a deleted row deleted', () => {
    const lab = ws().openWindow('simulation');
    const g = ws().openWindow('graph');
    linkWindows(lab, g);
    const rows = () => ((ws().windows[g].data.equations ?? []) as GraphEquation[]).filter((e) => e.kind === 'table');
    const send = (n: number, keys = ['probe1:speed']) =>
      useFeed.getState().publish(lab, { title: 'Physics Sandbox', quantities: [], series: keys.map((key) => ({ key, label: key, expr: '', tmin: 0, tmax: 5, first: true, range: [0, 10], points: Array.from({ length: n }, (_, i): [number, number] => [i, i]) })) });
    send(3);
    syncGraphs();
    expect(rows().map((r) => r.table!.cols[0].cells.length)).toEqual([3]);
    const frame = ws().windows[g].data.fitTo;
    expect(frame).toMatchObject({ xmax: 5 });
    // More readings that fit in the same frame leave the view alone.
    ws().updateData(g, { fitTo: null });
    send(5);
    syncGraphs();
    expect(rows()[0].table!.cols[0].cells.length).toBe(5);
    expect(ws().windows[g].data.fitTo).toBeNull();
    // A second probe's readings join in by themselves.
    send(5, ['probe1:speed', 'probe2:speed']);
    syncGraphs();
    expect(rows().length).toBe(2);
    ws().updateData(g, { equations: [] });
    send(6, ['probe1:speed', 'probe2:speed']);
    syncGraphs();
    expect(rows()).toEqual([]);
  });
});
