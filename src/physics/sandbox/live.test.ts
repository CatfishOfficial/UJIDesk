import { describe, expect, it } from 'vitest';
import * as P from 'planck';
import { EMPTY_SETUP, makeEl, normalizeSetup, restHeight, type BodyEl, type El, type Setup } from './model';
import { DT_PLAY, SandboxWorld } from './world';

const setupOf = (els: El[]): Setup => normalizeSetup({ v: 1, world: { ...EMPTY_SETUP.world }, els });
const ball = (extra: Partial<BodyEl> = {}): BodyEl => ({ ...(makeEl('ball', { x: 0, y: 0 }, []) as BodyEl), id: 'ball1', e: 0, ...extra });

describe('playing with it while it runs', () => {
  it('holds a body up where the hand is, and drops it when let go', () => {
    const b = ball();
    b.y = restHeight(b);
    const w = new SandboxWorld(P, setupOf([b]), { dt: DT_PLAY });
    expect(w.grab('ball1', { x: 0, y: 0 }, { x: 0, y: 2 })).toBe(true);
    expect(w.holding).toBe('ball1');
    w.runTo(3);
    expect(w.frame().bodies.ball1.y).toBeCloseTo(2, 1);
    w.letGo();
    expect(w.holding).toBeNull();
    w.runTo(5);
    expect(w.frame().bodies.ball1.y).toBeLessThan(0.2);
  });

  it('throws: let go while the hand moves and it keeps going', () => {
    const b = ball({ y: 2 });
    const w = new SandboxWorld(P, setupOf([b]), { dt: DT_PLAY });
    w.grab('ball1', { x: 0, y: 0 }, { x: 0, y: 2 });
    for (let i = 0; i < 120; i++) {
      w.moveGrab({ x: (i / 120) * 2, y: 2 });
      w.step();
    }
    w.letGo();
    expect(w.frame().bodies.ball1.vx).toBeGreaterThan(1);
  });

  it('won’t grab something held in place', () => {
    const w = new SandboxWorld(P, setupOf([ball({ fixed: true, y: 1 })]), { dt: DT_PLAY });
    expect(w.grab('ball1', { x: 0, y: 0 }, { x: 0, y: 2 })).toBe(false);
  });

  it('moves a platform out from under a ball, and a snapshot puts it back', () => {
    const plat = { ...makeEl('platform', { x: 0, y: 1 }, []), id: 'platform1', x: 0, y: 1, angle: 0, length: 2 } as El;
    const b = ball({ y: 1 + 0.06 + 0.1 + 0.005 });
    const s = setupOf([plat, b]);
    const w = new SandboxWorld(P, s, { dt: DT_PLAY });
    w.runTo(0.5);
    const before = w.snapshot();
    expect(w.frame().bodies.ball1.y).toBeGreaterThan(1);
    w.moveStill({ ...s, els: s.els.map((e) => (e.id === 'platform1' ? { ...e, x: 5 } : e)) });
    w.runTo(1.5);
    expect(w.frame().bodies.ball1.y).toBeLessThan(0.2);
    w.restore(before);
    expect(w.setup).toBe(s);
    w.runTo(2.5);
    expect(w.frame().bodies.ball1.y).toBeGreaterThan(1);
  });
});
