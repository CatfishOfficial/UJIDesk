/**
 * Things touch exactly where they're drawn: what rests on the floor has its
 * bottom on y = 0, and nothing can be put, pulled or pushed under it.
 */
import { beforeEach, describe, expect, it } from 'vitest';
import * as P from 'planck';
import { clearHistory } from '../../state/history';
import { EMPTY_SETUP, PLATFORM_THICK, ROOM, keptIn, makeEl, normalizeSetup, outline, type BodyEl, type El, type Kind, type Setup, type WorldSettings } from './model';
import { SandboxSession } from './session';
import { SLOP, SandboxWorld } from './world';

const setupOf = (els: El[], world: Partial<WorldSettings> = {}): Setup => normalizeSetup({ v: 1, world: { ...EMPTY_SETUP.world, ...world }, els });
const el = (kind: Kind, extra: Record<string, unknown> = {}): El => ({ ...makeEl(kind, { x: 0, y: 1 }, []), e: 0, ...extra }) as El;
const worldOf = (els: El[], world: Partial<WorldSettings> = {}) => new SandboxWorld(P, setupOf(els, world));
const open = (els: El[], world: Partial<WorldSettings> = {}, frozen = true) => new SandboxSession(P, { setup: setupOf(els, world), frozen, t: 0 }, 'win:r');
/** The lowest point of a thing, as it is now. */
const bottom = (w: SandboxWorld, id: string) => Math.min(...outline(w.momentSetup().els.find((e) => e.id === id)!).map((p) => p.y));
/** Within the slop, and a little. */
const MM = SLOP * 1.2;

SandboxSession.budget = Infinity;
beforeEach(clearHistory);

describe('resting where it’s drawn', () => {
  it.each(['ball', 'block', 'cart', 'magnet'] as Kind[])('a %s comes to rest with its bottom on the floor', (kind) => {
    const w = worldOf([el(kind)]);
    w.runTo(3);
    expect(Math.abs(bottom(w, `${kind}1`))).toBeLessThan(MM);
  });

  it('a block that fell on its corner lies flat on the floor', () => {
    const w = worldOf([el('block', { angle: 30 })]);
    w.runTo(5);
    expect(Math.abs(bottom(w, 'block1'))).toBeLessThan(MM);
  });

  it('on a platform, and on each other', () => {
    const w = worldOf([el('platform', { y: 2, length: 3, mu: 0.5 }), el('block', { y: 2.5 }), el('ball', { x: 0.01, y: 3.2, mu: 1 }), el('block', { id: 'block2', x: 3, y: 0.3 }), el('block', { id: 'block3', x: 3, y: 0.9 })]);
    w.runTo(4);
    const top = 2 + PLATFORM_THICK / 2;
    expect(Math.abs(bottom(w, 'block1') - top)).toBeLessThan(MM);
    expect(Math.abs(bottom(w, 'ball1') - (top + 0.4))).toBeLessThan(2 * MM);
    expect(Math.abs(bottom(w, 'block3') - 0.4)).toBeLessThan(2 * MM);
  });

  it.each([0, 0.2])('a stack of six dropped in place stays a stack (bounciness %s)', (e) => {
    const w = worldOf([0, 1, 2, 3, 4, 5].map((i) => el('block', { id: `s${i}`, y: 0.22 + i * 0.44, e })));
    w.runTo(8);
    const f = w.frame().bodies;
    for (let i = 0; i < 6; i++) {
      expect(Math.abs(f[`s${i}`].y - (0.2 + 0.4 * i)), `block ${i}`).toBeLessThan(0.0025 * (i + 1)); // the bottom ones carry the rest, and give a little
      expect(Math.abs(f[`s${i}`].x)).toBeLessThan(0.001);
      expect(Math.hypot(f[`s${i}`].vx, f[`s${i}`].vy)).toBeLessThan(0.001);
    }
  });

  it('against the Room’s wall and ceiling', () => {
    const w = worldOf([el('ball', { y: 0.15, v0: 3, mu: 0 }), el('block', { id: 'up', x: 5, y: ROOM.height - 1, v0: 6, v0Angle: 90 })], { map: 'room', groundMu: 0, g: 0 });
    w.runTo(10);
    const f = w.frame().bodies;
    expect(Math.abs(f.ball1.x + 0.15 - ROOM.half)).toBeLessThan(MM);
    expect(Math.abs(f.up.y + 0.2 - ROOM.height)).toBeLessThan(MM);
  });

  it('a block slides down a ramp touching it, and on across the floor', () => {
    const w = worldOf([el('ramp', { x: 0, y: 0, angle: 30, length: 3, mu: 0 }), el('block', { x: -2, y: 1.6, angle: -30, mu: 0 })], { groundMu: 0 });
    let gap = 0;
    for (let i = 0; i < 240 * 3; i++) {
      w.step();
      const b = w.frame().bodies.block1;
      // While it's well on the slope: how far its bottom face is from the slope's line.
      if (i > 120 && b.x < -0.5) gap = Math.max(gap, Math.abs(b.x * Math.sin(Math.PI / 6) + b.y * Math.cos(Math.PI / 6) - 0.2));
    }
    expect(gap).toBeLessThan(MM);
    expect(w.frame().bodies.block1.x).toBeGreaterThan(1);
    expect(Math.abs(bottom(w, 'block1'))).toBeLessThan(MM);
  });
});

describe('nothing goes under the floor', () => {
  it.each(['ball', 'block', 'cart'] as Kind[])('the hand can’t pull a %s through it', (kind) => {
    const w = worldOf([el(kind)]);
    w.runTo(2);
    const b = w.frame().bodies[`${kind}1`];
    w.grab(`${kind}1`, { x: 0, y: 0 }, b);
    let low = 1;
    for (let i = 0; i < 480; i++) {
      w.moveGrab({ x: b.x + i * 0.004, y: -3 });
      w.step();
      low = Math.min(low, bottom(w, `${kind}1`));
    }
    expect(low).toBeGreaterThan(-4 * SLOP);
  });

  it('nor through the Room’s walls', () => {
    const w = worldOf([el('ball', { x: ROOM.half - 1 })], { map: 'room' });
    w.grab('ball1', { x: 0, y: 0 }, { x: ROOM.half - 1, y: 1 });
    for (let i = 0; i < 480; i++) {
      w.moveGrab({ x: 40, y: 1 });
      w.step();
    }
    expect(w.frame().bodies.ball1.x + 0.15).toBeLessThan(ROOM.half + 4 * SLOP);
  });

  it('a ball on a rope, a rod or a pin still lands on it', () => {
    for (const kind of ['rope', 'rod'] as const) {
      const w = worldOf([el('ball'), { ...makeEl(kind, { x: 0, y: 0 }, []), a: { body: 'ball1', at: { x: 0, y: 0 } }, b: { world: { x: 0, y: 3 } }, ...(kind === 'rope' ? { length: 5 } : {}) } as El]);
      if (kind === 'rod') w.patch('rod1', { b: { world: { x: 3, y: 1 } } } as Partial<El>);
      let low = 1;
      for (let i = 0; i < 720; i++) {
        w.step();
        low = Math.min(low, bottom(w, 'ball1'));
      }
      // Hitting it, a thing dips in for an instant; under it is another matter.
      expect(low, kind).toBeGreaterThan(-0.02);
    }
    const w = worldOf([el('block', { w: 2, h: 0.2 }), { ...makeEl('pin', { x: 0, y: 0 }, []), body: 'block1', at: { x: 0.9, y: 0 } } as El, el('ball', { x: -0.9, y: 3, m: 20 })]);
    let low = 1;
    for (let i = 0; i < 720; i++) {
      w.step();
      low = Math.min(low, bottom(w, 'block1'));
    }
    expect(low, 'pin').toBeGreaterThan(-0.02);
  });

  it('frozen, a thing dragged down stops on the floor, by its edge and not its middle', () => {
    const s = open([el('ball'), el('block', { x: 2 }), el('platform', { x: 5, y: 2 }), el('ramp', { x: 8, y: 1 })]);
    s.patch({ ball1: { y: -1 }, block1: { y: 0.05 }, platform1: { y: -2 }, ramp1: { y: -0.5 } }, 'Moved');
    for (const id of ['ball1', 'block1', 'platform1', 'ramp1']) expect(Math.abs(bottom(s.world, id)), id).toBeLessThan(MM);
    // And it's at rest there: letting time go doesn't make it jump.
    s.freeze(false);
    for (let i = 0; i < 30; i++) s.advance(1 / 60);
    expect(Math.abs(bottom(s.world, 'ball1'))).toBeLessThan(MM);
    expect(Math.abs(s.world.frame().bodies.block1.vy)).toBeLessThan(0.01);
  });

  it('turned or made bigger on the floor, it’s lifted to stand on it', () => {
    const s = open([el('block', { y: 0.2 }), el('ball', { x: 2, y: 0.15 })]);
    s.patch({ block1: { angle: 45 }, ball1: { r: 0.5 } }, 'Changed');
    expect(Math.abs(bottom(s.world, 'block1'))).toBeLessThan(MM);
    expect(s.el('ball1')).toMatchObject({ r: 0.5 });
    expect(Math.abs(bottom(s.world, 'ball1'))).toBeLessThan(MM);
  });

  it('what’s added or pasted under it comes up; in the Room, in from the walls too', () => {
    const s = open([], { map: 'room' });
    s.add([el('block', { x: 30, y: -4 }), el('ball', { x: -30, y: 50 })], 'Added');
    const b = s.el('block1') as BodyEl;
    const c = s.el('ball1') as BodyEl;
    expect(b.x + 0.2).toBeCloseTo(ROOM.half, 2);
    expect(b.y - 0.2).toBeCloseTo(0, 2);
    expect(c.x - 0.15).toBeCloseTo(-ROOM.half, 2);
    expect(c.y + 0.15).toBeCloseTo(ROOM.height, 2);
  });

  it('leaves alone what’s fine, and space has no floor', () => {
    expect(keptIn(EMPTY_SETUP.world, el('ball', { y: 0.15 }))).toBeNull();
    expect(keptIn(EMPTY_SETUP.world, el('ball', { y: 3 }))).toBeNull();
    expect(keptIn({ ...EMPTY_SETUP.world, ground: false }, el('ball', { y: -30 }))).toBeNull();
    expect(keptIn(EMPTY_SETUP.world, el('gate', { y: -3 }))).toBeNull();
  });
});
