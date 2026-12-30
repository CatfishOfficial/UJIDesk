/** Solid things stay solid: nothing passes through anything else, however fast it goes or hard it's pressed. */
import { beforeEach, describe, expect, it } from 'vitest';
import * as P from 'planck';
import { clearHistory, undo } from '../../state/history';
import { EMPTY_SETUP, isBody, makeEl, normalizeSetup, type BodyEl, type El, type Kind, type Setup, type WorldSettings } from './model';
import { SandboxSession } from './session';
import { SandboxWorld } from './world';

const SPACE = { g: 0, ground: false };
const setupOf = (els: El[], world: Partial<WorldSettings> = {}): Setup => normalizeSetup({ v: 1, world: { ...EMPTY_SETUP.world, ...world }, els });
const el = (kind: Kind, id: string, x: number, y: number, extra: Record<string, unknown> = {}): El => ({ ...makeEl(kind, { x, y }, []), id, ...extra }) as El;
const push = (body: string, F: number, angle: number): El => ({ ...makeEl('push', { x: 0, y: 0 }, []), id: 'push1', body, F, angle }) as El;
const worldOf = (els: El[], world: Partial<WorldSettings> = {}) => new SandboxWorld(P, setupOf(els, world));
/** Runs for `t` seconds; returns the deepest two things were ever in each other, in metres. */
const run = (w: SandboxWorld, t: number, each?: (i: number) => void) => {
  let deep = 0;
  for (let i = 0; i < Math.round(t / w.dt); i++) {
    each?.(i);
    w.step();
    for (let c = w.world.getContactList(); c; c = c.getNext()) {
      const m = c.isTouching() && c.getWorldManifold(null);
      if (m) for (let k = 0; k < m.pointCount; k++) deep = Math.max(deep, -m.separations[k]);
    }
  }
  return deep;
};
const at = (w: SandboxWorld, id: string) => w.frame().bodies[id];

SandboxSession.budget = Infinity;
beforeEach(clearHistory);

describe('at high speed', () => {
  it.each([5, 20, 60, 300])('a ball at %s m/s never gets past a ball, a block or a thin sheet', (v) => {
    for (const target of [el('ball', 'b', 0, 0), el('block', 'b', 0, 0), el('block', 'b', 0, 0, { w: 0.05, h: 1 })])
      for (let j = 0; j < 6; j++) {
        const w = worldOf([el('ball', 'a', -2 - j * 0.037, 0, { v0: v }), target], SPACE);
        run(w, 3 / v + 0.1);
        expect(at(w, 'a').x).toBeLessThan(at(w, 'b').x);
      }
  });

  it('nor when it got its speed from a push', () => {
    for (let j = 0; j < 6; j++) {
      const w = worldOf([el('ball', 'a', -2 - j * 0.037, 0), el('block', 'b', 0, 0, { w: 0.05, h: 1 }), push('a', 6000, 0)], SPACE);
      run(w, 0.5);
      expect(at(w, 'a').x).toBeLessThan(at(w, 'b').x);
    }
  });
});

describe('under pressure', () => {
  it.each([100, 10000])('a light block holds up %s kg', (m) => {
    const w = worldOf([el('block', 'a', 0, 0.2), el('block', 'b', 0, 0.6, { m, e: 0 })]);
    expect(run(w, 3)).toBeLessThan(0.02);
    expect(at(w, 'b').y).toBeGreaterThan(0.59);
  });

  it('and so does a ball, and with a busy pile next to it', () => {
    const pile = Array.from({ length: 60 }, (_, i) => el(i % 2 ? 'ball' : 'block', `p${i}`, 3 + (i % 6) * 0.45, 0.5 + Math.floor(i / 6) * 0.5));
    const w = worldOf([el('ball', 'a', 0, 0.15), el('block', 'b', 0, 0.5, { m: 10000, e: 0 }), ...pile]);
    run(w, 1.5);
    expect(at(w, 'b').y).toBeGreaterThan(0.48);
  });

  it('a push of 10,000 N doesn’t put one block in another', () => {
    const w = worldOf([el('block', 'a', 0, 0.2), el('block', 'b', 0, 0.6), push('b', 10000, -90)]);
    expect(run(w, 1)).toBeLessThan(0.08);
  });

  it('a heavy block in the hand can’t be pulled through a light one against a wall', () => {
    const w = worldOf([el('block', 'a', -1, 0.2, { m: 50 }), el('block', 'b', 0, 0.2), el('platform', 'wall', 0.5, 0.6, { angle: 90, length: 1.2 })]);
    w.grab('a', { x: 0, y: 0 }, { x: -1, y: 0.2 });
    expect(run(w, 2, (i) => w.moveGrab({ x: Math.min(3, -1 + i * 0.01), y: 0.2 }))).toBeLessThan(0.05);
    expect(at(w, 'a').x).toBeLessThan(at(w, 'b').x - 0.38);
  });

  it('a heavy block dropped on a full bin stays on top of it', () => {
    const els = Array.from({ length: 50 }, (_, i) => el(i % 2 ? 'ball' : 'block', `r${i}`, -1 + (i % 5) * 0.45, 0.25 + Math.floor(i / 5) * 0.45));
    const w = worldOf([...els, el('platform', 'l', -1.36, 4, { angle: 90, length: 8 }), el('platform', 'q', 1.2, 4, { angle: 90, length: 8 }), el('block', 'big', -0.08, 5.5, { m: 2000, w: 2, h: 0.5, e: 0 })]);
    run(w, 3);
    // Everything that was under it still is, and nothing went through the floor or the walls.
    const big = at(w, 'big').y;
    expect(big).toBeGreaterThan(1.5);
    for (const e of w.momentSetup().els) if (isBody(e) && e.id !== 'big') expect([e.id, e.y > 0.1, e.y < big, e.x > -1.4, e.x < 1.24]).toEqual([e.id, true, true, true, true]);
  });
});

describe('sliding held things about', () => {
  it.each([2, 20])('dragged at %s m/s into a ball, one knocks it away', (speed) => {
    for (const held of [el('platform', 'p', -1.5, 0.5, { angle: 90, length: 1 }), el('block', 'p', -1.5, 0.5, { fixed: true, w: 0.12, h: 1 })]) {
      const w = worldOf([el('ball', 'a', 0, 0.5), held], { g: 0 });
      run(w, 3 / speed, (i) => i % 4 === 0 && w.patch('p', { x: -1.5 + i * w.dt * speed }, true));
      expect(at(w, 'a').x).toBeGreaterThan((w.setup.els.find((e) => e.id === 'p') as BodyEl).x);
      expect(at(w, 'a').vx).toBeGreaterThan(speed * 0.8);
    }
  });

  it('it gets exactly to where it’s sent, and then stands still', () => {
    const w = worldOf([el('platform', 'p', 0, 2), el('ramp', 'r', 5, 0), el('block', 'h', -3, 2, { fixed: true })]);
    w.patch('p', { x: 1.25, y: 3 }, true);
    w.patch('r', { x: 6 }, true);
    w.patch('h', { y: 1 }, true);
    run(w, 1);
    expect(w.setup.els).toMatchObject([{ x: 1.25, y: 3 }, { x: 6, y: 0 }, { x: -3, y: 1 }]);
    expect([...w.bodies.values()].every((b) => b.isStatic())).toBe(true);
  });

  it('it stops rather than crush a ball against a wall', () => {
    const w = worldOf([el('ball', 'a', 0.3, 0.15), el('platform', 'wall', 0.6, 1, { angle: 90, length: 2 }), el('block', 'p', -1, 0.5, { fixed: true, w: 0.3, h: 1 })]);
    expect(run(w, 1.5, (i) => i % 4 === 0 && w.patch('p', { x: Math.min(1.5, -1 + i * w.dt * 5) }, true))).toBeLessThan(0.05);
    expect((w.setup.els.find((e) => e.id === 'p') as BodyEl).x).toBeLessThan(0.15);
  });

  it('what rests on a platform rides up with it', () => {
    const w = worldOf([el('platform', 'p', 0, 1), el('block', 'a', 0, 1.26)]);
    run(w, 0.5);
    run(w, 1, (i) => i % 4 === 0 && w.patch('p', { y: 1 + Math.min(1, i * w.dt * 1.5) }, true));
    run(w, 0.8);
    expect(at(w, 'a').y).toBeCloseTo(2.26, 2);
  });

  it('removed, changed or undone on the way, nothing is left moving', () => {
    const s = new SandboxSession(P, { setup: setupOf([el('platform', 'p', 0, 2), el('platform', 'q', 0, 4)]), frozen: false, t: 0 }, 'win:x');
    s.patch({ p: { x: 5 }, q: { x: 5 } }, 'Moved', 'move');
    s.advance(1 / 60);
    const mid = (s.el('p') as BodyEl).x;
    expect(mid).toBeGreaterThan(0);
    expect(mid).toBeLessThan(5);
    s.remove(['q'], 'Removed');
    s.patch({ p: { length: 2 } }, 'Changed');
    for (let i = 0; i < 60; i++) s.advance(1 / 60);
    expect((s.el('p') as BodyEl).x).toBeCloseTo(mid, 6);
    undo({ win: 'x' });
    undo({ win: 'x' });
    undo({ win: 'x' });
    s.advance(1 / 60);
    expect(s.el('p')).toMatchObject({ x: 0, y: 2 });
    expect(s.el('q')).toMatchObject({ x: 0, y: 4 });
  });
});

describe('carts', () => {
  const cart = (id: string, x: number, y: number, extra: Record<string, unknown> = {}) => el('cart', id, x, y, extra);

  it.each([0, 20, 90])('dropped at %s°, one settles instead of bouncing for ever', (angle) => {
    const w = worldOf([cart('a', 0, 1.5, { angle })]);
    run(w, 3);
    let top = 0;
    run(w, 1, () => (top = Math.max(top, Math.abs(at(w, 'a').vy))));
    expect(top).toBeLessThan(0.05);
  });

  it('nor off a ramp, or the top of another cart', () => {
    const onRamp = worldOf([el('ramp', 'r', 0, 0, { angle: 30, length: 6 }), cart('a', 3, 3)]);
    let away = 0;
    run(onRamp, 0.75);
    run(onRamp, 0.3, () => (away = Math.max(away, at(onRamp, 'a').vy)));
    expect(away).toBeLessThan(0.05);
    const stacked = worldOf([cart('a', 0, 0.1), cart('b', 0, 1)]);
    run(stacked, 2);
    expect(Math.abs(at(stacked, 'b').vy)).toBeLessThan(0.05);
  });

  it('they still bounce off each other and off walls, losing nothing', () => {
    const w = worldOf([cart('a', -1, 0.1, { v0: 3 }), cart('b', 1, 0.1)]);
    run(w, 1);
    expect(at(w, 'a').vx).toBeCloseTo(0, 2);
    expect(at(w, 'b').vx).toBeCloseTo(3, 2);
    const wall = worldOf([cart('a', -1, 0.1, { v0: 3 }), el('platform', 'p', 1, 1, { angle: 90, length: 2 })]);
    run(wall, 1);
    expect(at(wall, 'a').vx).toBeCloseTo(-3, 2);
  });
});
