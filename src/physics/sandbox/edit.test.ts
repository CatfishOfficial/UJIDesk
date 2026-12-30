import { describe, expect, it } from 'vitest';
import * as P from 'planck';
import { EMPTY_SETUP, ROOM, makeEl, normalizeSetup, restHeight, type BodyEl, type El, type Setup, type WorldSettings } from './model';
import { SandboxWorld } from './world';

const setupOf = (els: El[], world: Partial<WorldSettings> = {}): Setup => normalizeSetup({ v: 1, world: { ...EMPTY_SETUP.world, ...world }, els });
const ball = (extra: Partial<BodyEl> = {}): BodyEl => ({ ...(makeEl('ball', { x: 0, y: 5 }, []) as BodyEl), e: 0, ...extra });
const worldOf = (els: El[], world: Partial<WorldSettings> = {}) => new SandboxWorld(P, setupOf(els, world));
const flying = ball({ id: 'ball1', x: -3, v0: 6, v0Angle: 60 });

describe('changing the world while it runs', () => {
  it('adding, changing and removing one thing leaves everything else exactly alone', () => {
    const plain = worldOf([flying]);
    const busy = worldOf([flying]);
    plain.runTo(0.25);
    busy.runTo(0.25);
    busy.add([ball({ id: 'ball2', x: 6 })]);
    busy.runTo(0.4);
    busy.patch('ball2', { r: 0.4, m: 9 });
    busy.runTo(0.5);
    busy.remove(['ball2']);
    busy.runTo(0.8);
    plain.runTo(0.8);
    expect(busy.frame().bodies).toEqual(plain.frame().bodies);
  });

  it('a body added mid-run falls exactly', () => {
    const w = worldOf([], { ground: false });
    w.runTo(1);
    w.add([ball({ id: 'ball1', x: 0, y: 5, v0: 2, v0Angle: 90 })]);
    const t0 = w.t;
    w.runTo(2);
    const t = w.t - t0;
    expect(w.frame().bodies.ball1.y).toBeCloseTo(5 + 2 * t - 4.9 * t * t, 8);
    expect(w.frame().bodies.ball1.vy).toBeCloseTo(2 - 9.8 * t, 8);
  });

  it('making a flying ball heavier or bigger doesn’t change its flight', () => {
    const w = worldOf([flying]);
    w.runTo(0.3);
    const before = w.frame().bodies.ball1;
    w.patch('ball1', { m: 50, r: 0.3 });
    expect(w.frame().bodies.ball1).toEqual(before);
    expect(w.bodies.get('ball1')!.getMass()).toBeCloseTo(50, 8);
  });

  it('holds a body where it is, then lets it fall again', () => {
    const w = worldOf([ball({ id: 'ball1' })]);
    w.runTo(0.3);
    w.patch('ball1', { fixed: true });
    const y = w.frame().bodies.ball1.y;
    w.runTo(1);
    expect(w.frame().bodies.ball1.y).toBe(y);
    w.patch('ball1', { fixed: false, v0: 0 });
    w.runTo(1.3);
    expect(w.frame().bodies.ball1.y).toBeLessThan(y - 0.3);
  });

  it('sets a velocity', () => {
    const w = worldOf([ball({ id: 'ball1' })], { g: 0 });
    w.patch('ball1', { v0: 3, v0Angle: 0 });
    w.runTo(1);
    expect(w.frame().bodies.ball1.x).toBeCloseTo(3 * w.t, 8);
  });

  it('removing a body takes what’s attached, and adding it all back carries on the same', () => {
    const els: El[] = [ball({ id: 'ball1', y: 4 }), { id: 'rod1', kind: 'rod', a: { world: { x: 1, y: 4 } }, b: { body: 'ball1', at: { x: 0, y: 0 } } }, { id: 'probe1', kind: 'probe', body: 'ball1', ref: 'center' }, ball({ id: 'ball2', x: 9 })];
    const w = worldOf(els);
    const same = worldOf(els);
    w.runTo(0.4);
    const gone = w.remove(['ball1']);
    expect(gone.map((e) => e.id).sort()).toEqual(['ball1', 'probe1', 'rod1']);
    expect(w.setup.els.map((e) => e.id)).toEqual(['ball2']);
    w.add(gone);
    w.runTo(0.9);
    same.runTo(0.9);
    expect(w.frame().bodies.ball1.x).toBeCloseTo(same.frame().bodies.ball1.x, 2);
    expect(w.frame().bodies.ball1.y).toBeCloseTo(same.frame().bodies.ball1.y, 2);
  });

  it('a moved body takes its rod along at the new length', () => {
    const w = worldOf([ball({ id: 'ball1', y: 4 }), { id: 'rod1', kind: 'rod', a: { world: { x: 0, y: 5 } }, b: { body: 'ball1', at: { x: 0, y: 0 } } }]);
    w.patch('ball1', { x: 0, y: 2 });
    w.runTo(1);
    expect(w.frame().bodies.ball1.y).toBeCloseTo(2, 2);
  });

  it('changes gravity and the ground under way', () => {
    const b = ball({ id: 'ball1' });
    b.y = restHeight(b);
    const w = worldOf([b]);
    w.runTo(0.5);
    w.setWorld({ ground: false });
    w.runTo(1);
    expect(w.frame().bodies.ball1.y).toBeLessThan(-0.5);
    w.setWorld({ g: 0 });
    w.step();
    const v = w.frame().bodies.ball1.vy;
    w.runTo(2);
    expect(w.frame().bodies.ball1.vy).toBeCloseTo(v, 6);
  });

  it('a push switched off doesn’t push', () => {
    const w = worldOf([ball({ id: 'ball1' }), { id: 'push1', kind: 'push', body: 'ball1', F: 5, angle: 0, start: 0, duration: 0 }], { g: 0 });
    w.runTo(1);
    w.patch('push1', { off: true });
    w.step();
    const vx = w.frame().bodies.ball1.vx;
    expect(vx).toBeGreaterThan(4);
    w.runTo(2);
    expect(w.frame().bodies.ball1.vx).toBeCloseTo(vx, 6);
  });

  it('the Room keeps a fast ball in', () => {
    const w = worldOf([ball({ id: 'ball1', x: 0, y: 10, v0: 300, v0Angle: 20, e: 1 })], { map: 'room' });
    for (let i = 0; i < 1200; i++) {
      w.step();
      const b = w.frame().bodies.ball1;
      expect(Math.abs(b.x)).toBeLessThan(ROOM.half);
      expect(b.y).toBeGreaterThan(0);
      expect(b.y).toBeLessThan(ROOM.height);
    }
  });

  it('holds several at once, and turns one by hand', () => {
    const w = worldOf([ball({ id: 'ball1', x: 0 }), ball({ id: 'ball2', x: 2 })]);
    w.grab('ball1', { x: 0, y: 0 }, { x: 0, y: 5 });
    w.grabAlso(['ball2'], { x: 0, y: 5 });
    w.moveGrab({ x: 1, y: 6 });
    w.turn('ball1', 2);
    w.runTo(3);
    const f = w.frame().bodies;
    expect(f.ball1.x).toBeCloseTo(1, 1);
    expect(f.ball2.x).toBeCloseTo(3, 1);
    expect(f.ball2.y).toBeCloseTo(6, 1);
    expect(f.ball1.angle).toBeGreaterThan(4);
    w.turn('ball1', null);
    w.remove(['ball1']);
    w.letGo();
    w.step();
    expect(w.holding).toBeNull();
  });
});
