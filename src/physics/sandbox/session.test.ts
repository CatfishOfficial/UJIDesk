import { beforeEach, describe, expect, it } from 'vitest';
import * as P from 'planck';
import { clearHistory, redo, undo } from '../../state/history';
import { EMPTY_SETUP, makeEl, normalizeSetup, type BodyEl, type El, type Setup, type WorldSettings } from './model';
import { SandboxSession, copyOf } from './session';

const setupOf = (els: El[], world: Partial<WorldSettings> = {}): Setup => normalizeSetup({ v: 1, world: { ...EMPTY_SETUP.world, ...world }, els });
const ball = (extra: Partial<BodyEl> = {}): BodyEl => ({ ...(makeEl('ball', { x: 0, y: 5 }, []) as BodyEl), ...extra });
const open = (els: El[], world: Partial<WorldSettings> = {}, frozen = false) => new SandboxSession(P, { setup: setupOf(els, world), frozen, t: 0 }, 'win:s');
const run = (s: SandboxSession, secs: number) => {
  for (let i = 0; i < Math.round(secs * 60); i++) s.advance(1 / 60);
};
const back = () => undo({ win: 's' });
const again = () => redo({ win: 's' });
const flying = ball({ id: 'ball1', v0: 4, v0Angle: 70 });

SandboxSession.budget = Infinity;
beforeEach(clearHistory);

describe('one sandbox that just goes on', () => {
  it('freezing changes nothing: it carries on exactly where it was', () => {
    const a = open([flying]);
    const b = open([flying]);
    run(a, 1);
    run(b, 0.5);
    b.freeze(true);
    const held = b.setup;
    run(b, 3);
    expect(b.setup).toEqual(held);
    b.freeze(false);
    run(b, 0.5);
    expect(b.world.t).toBeCloseTo(a.world.t, 9);
    expect(b.world.frame().bodies.ball1.y).toBeCloseTo(a.world.frame().bodies.ball1.y, 6);
  });

  it('runs well past two minutes', () => {
    const s = open([]);
    run(s, 200);
    expect(s.world.t).toBeCloseTo(200, 0);
  });

  it('slow motion is slower, not different', () => {
    const a = open([flying]);
    const b = open([flying]);
    b.speed = 0.25;
    run(a, 0.5);
    run(b, 2);
    expect(b.world.frame().bodies.ball1.y).toBeCloseTo(a.world.frame().bodies.ball1.y, 6);
  });

  it('a saved moment opens as it was, still moving', () => {
    const s = open([flying]);
    run(s, 0.5);
    const saved = JSON.parse(JSON.stringify(s.save()));
    const t = new SandboxSession(P, { ...saved, setup: normalizeSetup(saved.setup) }, 'win:s');
    run(s, 0.5);
    run(t, 0.5);
    expect(t.world.t).toBeCloseTo(s.world.t, 9);
    expect(t.world.frame().bodies.ball1.x).toBeCloseTo(s.world.frame().bodies.ball1.x, 3);
    expect(t.world.frame().bodies.ball1.y).toBeCloseTo(s.world.frame().bodies.ball1.y, 3);
  });

  it('an old experiment opens as ordinary things', () => {
    const s = new SandboxSession(P, { setup: { ...setupOf([flying]), starter: { id: 'projectile', params: {} } }, frozen: true, t: 0 });
    expect(s.setup.starter).toBeUndefined();
    expect(s.setup.els).toHaveLength(1);
  });
});

describe('undo', () => {
  it('spawning: takes only that away, and redo brings it back', () => {
    const s = open([flying]);
    s.add([ball({ id: 'ball2', x: 3 })], 'Spawned');
    run(s, 0.2);
    const y = s.world.frame().bodies.ball1.y;
    back();
    expect(s.setup.els.map((e) => e.id)).toEqual(['ball1']);
    expect(s.world.frame().bodies.ball1.y).toBe(y);
    again();
    expect(s.setup.els.map((e) => e.id)).toEqual(['ball1', 'ball2']);
  });

  it('removing: brings it back with what was attached', () => {
    const s = open([flying, { id: 'probe1', kind: 'probe', body: 'ball1', ref: 'center' }]);
    s.remove(['ball1'], 'Removed');
    expect(s.setup.els).toHaveLength(0);
    back();
    expect(s.setup.els.map((e) => e.id)).toEqual(['ball1', 'probe1']);
  });

  it('a number: only that number goes back, not where things have got to', () => {
    const s = open([flying]);
    s.patch({ ball1: { m: 3 } }, 'Mass', 'm');
    s.patch({ ball1: { m: 30 } }, 'Mass', 'm');
    run(s, 0.3);
    const x = s.world.frame().bodies.ball1.x;
    back();
    expect(s.el('ball1')).toMatchObject({ m: 1 });
    expect(s.world.frame().bodies.ball1.x).toBe(x);
    again();
    expect(s.el('ball1')).toMatchObject({ m: 30 });
    back();
    expect(s.el('ball1')).toMatchObject({ m: 1 });
  });

  it('two drags of the same thing are two steps', () => {
    const s = open([ball({ id: 'ball1' })], {}, true);
    s.patch({ ball1: { x: 1 } }, 'Moved', 'move');
    s.seal();
    s.patch({ ball1: { x: 2 } }, 'Moved', 'move');
    back();
    expect(s.el('ball1')).toMatchObject({ x: 1 });
    back();
    expect(s.el('ball1')).toMatchObject({ x: 0 });
  });

  it('a move that stretched a rope puts the rope back too', () => {
    const s = open([ball({ id: 'ball1' }), { id: 'rope1', kind: 'rope', a: { world: { x: 0, y: 6 } }, b: { body: 'ball1', at: { x: 0, y: 0 } }, length: 1 }], {}, true);
    s.patch({ ball1: { x: 0, y: 2 } }, 'Moved');
    expect(s.el('rope1')).toMatchObject({ length: 4 });
    back();
    expect(s.el('rope1')).toMatchObject({ length: 1 });
    expect(s.el('ball1')).toMatchObject({ y: 5 });
  });

  it('the map: things outside the Room come in, and go back out', () => {
    const s = open([ball({ id: 'ball1', x: 50 })], {}, true);
    s.setMap('room');
    expect(s.setup.world).toMatchObject({ map: 'room', ground: true });
    expect((s.el('ball1') as BodyEl).x).toBeLessThan(20);
    s.setMap('space');
    expect(s.setup.world).toMatchObject({ map: 'space', g: 0, ground: false });
    back();
    back();
    expect(s.setup.world.map).toBeUndefined();
    expect(s.el('ball1')).toMatchObject({ x: 50 });
  });

  it('does nothing after the sandbox is closed', () => {
    const s = open([flying]);
    s.add([ball({ id: 'ball2' })], 'Spawned');
    s.dispose();
    expect(back()).toBeUndefined();
  });
});

describe('copying and turning', () => {
  it('a copy keeps the springs between copied things, and leaves out ones to things that weren’t', () => {
    const at = { x: 0, y: 0 };
    const s = open([ball({ id: 'ball1' }), ball({ id: 'ball2', x: 2 }), ball({ id: 'ball3', x: 4 }), { id: 'rod1', kind: 'rod', a: { body: 'ball1', at }, b: { body: 'ball2', at } }, { id: 'rod2', kind: 'rod', a: { body: 'ball2', at }, b: { body: 'ball3', at } }], {}, true);
    const c = copyOf(s.setup, ['ball1', 'ball2']);
    expect(c.map((e) => e.id)).toEqual(['ball1', 'ball2', 'rod1']);
    expect(s.paste(c, { x: 10, y: 5 })).toEqual(['ball4', 'ball5', 'rod3']);
    expect(s.el('ball4')).toMatchObject({ x: 9 });
    expect(s.el('ball5')).toMatchObject({ x: 11 });
    expect(s.el('rod3')).toMatchObject({ a: { body: 'ball4' }, b: { body: 'ball5' } });
  });

  it('turns held things and moving ones, frozen or not', () => {
    const s = open([ball({ id: 'ball1' }), ball({ id: 'ball2', x: 3, fixed: true })], { g: 0 });
    s.turn(['ball1', 'ball2'], 1);
    run(s, 0.5);
    s.freeze(true);
    const a = (s.el('ball1') as BodyEl).angle;
    expect(a).toBeGreaterThan(40);
    expect((s.el('ball2') as BodyEl).angle).toBeGreaterThan(20);
    run(s, 0.5);
    expect((s.el('ball1') as BodyEl).angle).not.toBeCloseTo(a, 0);
    s.turn([], 0);
    const b = s.setup;
    run(s, 0.5);
    expect(s.setup).toEqual(b);
  });
});

describe('measuring', () => {
  it('keeps the last minute of a probe', () => {
    const s = open([ball({ id: 'ball1' }), { id: 'probe1', kind: 'probe', body: 'ball1', ref: 'center' }]);
    run(s, 100);
    const r = s.readings.get('probe1')!;
    expect(r[r.length - 1].t - r[0].t).toBeGreaterThanOrEqual(59);
    expect(r[r.length - 1].t - r[0].t).toBeLessThan(75);
  });

  it('times a ball between two gates', () => {
    const gate = (id: string, x: number): El => ({ id, kind: 'gate', x, y: 5, angle: 90, length: 1 });
    const s = open([ball({ id: 'ball1', v0: 2, v0Angle: 0 }), gate('gate1', 1), gate('gate2', 3)], { g: 0 });
    run(s, 2);
    expect(s.gates.get('gate2')).toMatchObject({ body: 'ball1', since: { gate: 'gate1' } });
    expect(s.gates.get('gate2')!.since!.dt).toBeCloseTo(1, 6);
    expect(s.gates.get('gate2')!.speed).toBeCloseTo(2, 6);
  });
});
