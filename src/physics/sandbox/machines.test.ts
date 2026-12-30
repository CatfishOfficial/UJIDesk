import { describe, expect, it } from 'vitest';
import * as P from 'planck';
import { EMPTY_SETUP, isBody, makeEl, massOf, normalizeSetup, restHeight, type BodyEl, type El, type Kind, type Setup, type WorldSettings } from './model';
import { SandboxWorld } from './world';

const setupOf = (els: El[], world: Partial<WorldSettings> = {}): Setup => normalizeSetup({ v: 1, world: { ...EMPTY_SETUP.world, ...world }, els });
const el = (kind: Kind, extra: Record<string, unknown> = {}): El => ({ ...makeEl(kind, { x: 0, y: 5 }, []), ...extra }) as El;
const worldOf = (els: El[], world: Partial<WorldSettings> = {}) => new SandboxWorld(P, setupOf(els, world));
const SPACE = { g: 0, ground: false };

describe('machines follow their formulas', () => {
  it('a balloon rises at (F − mg)/m', () => {
    const w = worldOf([el('balloon')]);
    w.runTo(1);
    expect(w.frame().bodies.balloon1.vy).toBeCloseTo(3 / 0.2 - 9.8, 6);
  });

  it('a thruster pushes at F/m, the way its body is turned', () => {
    const w = worldOf([el('block', { angle: 90 }), el('thruster', { body: 'block1', angle: 0, F: 6 })], SPACE);
    w.runTo(1);
    const b = w.frame().bodies.block1;
    expect(b.vy).toBeCloseTo(3, 6);
    expect(b.vx).toBeCloseTo(0, 6);
    expect(b.w).toBeCloseTo(0, 6);
    w.patch('thruster1', { off: true });
    w.runTo(2);
    expect(w.frame().bodies.block1.vy).toBeCloseTo(b.vy, 1);
  });

  it('off-centre, it turns the body at τ/I', () => {
    const w = worldOf([el('block'), el('thruster', { body: 'block1', at: { x: 0.2, y: 0 }, angle: 90, F: 0.1 })], SPACE);
    w.runTo(0.5);
    // I = m(w² + h²)/12
    expect(w.frame().bodies.block1.w).toBeCloseTo(((0.1 * 0.2) / ((2 * 0.32) / 12)) * 0.5, 3);
  });

  it('a motor gets to its speed and keeps it, held where it is', () => {
    const w = worldOf([el('block'), el('motor', { body: 'block1', speed: 4 })]);
    w.runTo(2);
    const b = w.frame().bodies.block1;
    expect(b.w).toBeCloseTo(4, 2);
    expect(b.y).toBeCloseTo(5, 3);
    w.patch('motor1', { speed: -2 });
    w.runTo(4);
    expect(w.frame().bodies.block1.w).toBeCloseTo(-2, 2);
  });

  it('a fan pushes with F inside its reach, and not past it', () => {
    const w = worldOf([el('fan', { F: 2, reach: 3 }), el('ball', { x: 1 }), el('ball', { id: 'ball2', x: 3.5 }), el('ball', { id: 'ball3', x: 1, y: 7 })], SPACE);
    w.runTo(0.5);
    const b = w.frame().bodies;
    expect(b.ball1.vx).toBeCloseTo(1, 6);
    expect(b.ball2.vx).toBe(0);
    expect(b.ball3.vx).toBe(0);
  });

  it('a magnet pulls steel with S/d² (a quarter at twice the distance), and is pulled back as hard', () => {
    const at = (d: number, extra: Record<string, unknown> = {}) => {
      const w = worldOf([el('magnet', { strength: 8 }), el('ball', { x: d, mat: 'steel', m: 1 })], SPACE);
      w.patch('magnet1', extra as Partial<El>);
      w.step();
      const f = w.frame().bodies;
      return [f.ball1.ax * 1, f.magnet1.ax * 3];
    };
    expect(at(2)[0]).toBeCloseTo(-2, 3);
    expect(at(2)[1]).toBeCloseTo(2, 3);
    expect(at(4)[0]).toBeCloseTo(-0.5, 4);
    expect(at(2, { repel: true })[0]).toBeCloseTo(2, 3);
    expect(at(2, { off: true })[0]).toBeCloseTo(0, 9);
  });

  it('a magnet leaves wood alone', () => {
    const w = worldOf([el('magnet'), el('ball', { x: 1, mat: 'wood' })], SPACE);
    w.runTo(0.5);
    expect(w.frame().bodies.ball1.vx).toBe(0);
  });

  it.each([1.5, -1.5])('a conveyor carries a block at its belt speed (%s)', (belt) => {
    const w = worldOf([el('conveyor', { y: 1, length: 30, belt }), el('block', { y: 1.06 + 0.2 + 0.015 })]);
    w.runTo(2);
    expect(w.frame().bodies.block1.vx).toBeCloseTo(belt, 2);
    w.patch('conveyor1', { off: true });
    w.runTo(4);
    expect(w.frame().bodies.block1.vx).toBeCloseTo(0, 2);
  });

  it('a material’s friction is its own: ice slides on where a plain block stops', () => {
    const slide = (extra: Partial<BodyEl>) => {
      const b = el('block', { v0: 3, ...extra }) as BodyEl;
      b.y = restHeight(b);
      const w = worldOf([b]);
      w.runTo(1);
      return w.frame().bodies.block1.vx;
    };
    expect(slide({ mat: 'ice', mu: 0.03 })).toBeCloseTo(3 - 0.03 * 9.8, 1);
    expect(slide({ mu: 0.03 })).toBeCloseTo(3 - 0.3 * 9.8, 1);
  });

  it('weighs things by size and density', () => {
    expect(massOf({ kind: 'block', r: 0, w: 0.4, h: 0.5 }, 'wood')).toBeCloseTo(12, 6);
    expect(massOf({ kind: 'ball', r: 0.1, w: 0, h: 0 }, 'steel')).toBeCloseTo(32.9, 1);
  });

  it('all of them save and open the same', () => {
    const els = [el('balloon'), el('magnet', { repel: true, off: true }), el('conveyor', { belt: -2, off: true }), el('fan', { reach: 5 }), el('ball', { mat: 'steel' }), el('thruster', { body: 'ball1', at: { x: 0.1, y: 0 } }), el('motor', { body: 'magnet1', speed: -3 })];
    const s = setupOf(els);
    expect(s.els).toEqual(els);
    expect(normalizeSetup(JSON.parse(JSON.stringify(s)))).toEqual(s);
    expect(s.els.filter(isBody)).toHaveLength(3);
  });
});
