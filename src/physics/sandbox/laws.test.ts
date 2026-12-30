import { describe, expect, it } from 'vitest';
import * as P from 'planck';
import { EMPTY_SETUP, makeEl, normalizeSetup, removeEl, type BodyEl, type El, type Setup } from './model';
import { DT_EXACT, SandboxWorld } from './world';
import { compileLaw, compileLaws, lawsOf, lawsChanged, withLaw } from './laws';
import { STARTERS } from './presets';

const setupOf = (els: El[], extra: Partial<Setup> = {}): Setup => normalizeSetup({ v: 1, world: { ...EMPTY_SETUP.world }, els, ...extra });
const ball = (id: string, extra: Partial<BodyEl> = {}): BodyEl => ({ ...(makeEl('ball', { x: 0, y: 0 }, []) as BodyEl), id, ...extra });

describe('reading a rewritten law', () => {
  it('works out the right side with its letters', () => {
    const r = compileLaw('k (x - L_0)^3', ['k', 'L_0', 'x', 't']);
    expect('fn' in r && r.fn({ k: 2, L_0: 1, x: 3, t: 0 })).toBe(16);
    const s = compileLaw('20 sin(t)', ['t']);
    expect('fn' in s && s.fn({ t: Math.PI / 2 })).toBeCloseTo(20, 12);
    const v = compileLaw('kv', ['k', 'v', 'm', 't']);
    expect('fn' in v && v.fn({ k: 3, v: 4, m: 1, t: 0 })).toBe(12);
  });

  it('says what’s wrong, in plain words', () => {
    expect(compileLaw('k q', ['k', 'x'])).toEqual({ error: 'q isn’t one of its letters. It can use k, x.' });
    expect(compileLaw('F = 3', ['t'])).toEqual({ error: 'Only the right side: leave out "… =".' });
    expect(compileLaw('', ['t'])).toHaveProperty('error');
    expect(compileLaw('(t', ['t'])).toHaveProperty('error');
  });

  it('keeps answers in range and never gives a non-number', () => {
    const r = compileLaw('sqrt(t)', ['t']);
    expect('fn' in r && r.fn({ t: -1 })).toBe(0);
    const big = compileLaw('10^t', ['t'], 1000);
    expect('fn' in big && big.fn({ t: 9 })).toBe(1000);
  });
});

describe('rewritten laws in the setup', () => {
  it('keeps only laws for elements that are there, and drops them with the element', () => {
    const s = setupOf([ball('ball1')], { laws: { 'ball1:W': '2 m g', 'ball9:W': 'm', 'world:g': '9.8 + t', 'ball1:nope': 'x', 'world:x': '1' } });
    expect(s.laws).toEqual({ 'ball1:W': '2 m g', 'world:g': '9.8 + t' });
    expect(removeEl(s, 'ball1').laws).toEqual({ 'world:g': '9.8 + t' });
    expect(withLaw(withLaw(s, 'ball1:W', null), 'world:g', null).laws).toBeUndefined();
  });

  it('runs a body with its weight doubled: it falls twice as far', () => {
    const b = ball('ball1', { y: 50, m: 2 });
    const w = new SandboxWorld(P, setupOf([b], { laws: { 'ball1:W': '2 m g' } }), { dt: DT_EXACT });
    w.runTo(1);
    expect(50 - w.frame().bodies.ball1.y).toBeCloseTo(9.8, 9);
  });

  it('runs a push turned off by its law: F = 0 leaves the cart still', () => {
    const cart = { ...(makeEl('cart', { x: 0, y: 0 }, []) as BodyEl), id: 'cart1', y: 0.14 };
    const push = { ...makeEl('push', { x: 0, y: 0 }, [cart]), id: 'push1', body: 'cart1', F: 10, angle: 0 } as El;
    const setup = setupOf([cart, push], { laws: { 'push1:F': '0' } });
    const w = new SandboxWorld(P, setup, { dt: DT_EXACT });
    w.runTo(1);
    expect(Math.abs(w.frame().bodies.cart1.vx)).toBeLessThan(1e-9);
  });

  it('matches a law written in code: a spring twice as stiff', () => {
    const setup = STARTERS.spring.build({ m: 1, k: 20, A: 0.3 }, true);
    const a = new SandboxWorld(P, withLaw(setup, 'spring1:F', '2 k (x - L_0)'), { dt: DT_EXACT });
    const b = new SandboxWorld(P, setup, { dt: DT_EXACT, laws: { 'spring1:F': (s) => 2 * s.k * (s.x - s.L_0) } });
    a.runTo(1);
    b.runTo(1);
    expect(a.frame().bodies.cart1.x).toBe(b.frame().bodies.cart1.x);
  });

  it('ignores a law that doesn’t read, and says so on its card', () => {
    const s = setupOf([ball('ball1')], { laws: { 'ball1:W': 'm g +' } });
    expect(compileLaws(s)).toEqual({});
    expect(lawsChanged(s)).toBe(false);
    const w = lawsOf(s).find((g) => g.id === 'ball1')!.laws.find((l) => l.key === 'ball1:W')!;
    expect(w.error).toBeTruthy();
    expect(w.changed).toBe(true);
  });
});

describe('the law list', () => {
  it('lists each element’s formulas with their numbers', () => {
    const s = STARTERS.spring.build({ m: 1, k: 20, A: 0.3 }, true);
    const groups = lawsOf(s);
    expect(groups[0].id).toBe('world');
    const spring = groups.find((g) => g.id === 'spring1')!;
    const hooke = spring.laws[0];
    expect(hooke).toMatchObject({ key: 'spring1:F', lhs: 'F', rhs: 'k (x - L_0)', editable: true, changed: false });
    expect(hooke.letters.find((l) => l.name === 'k')!.value).toBe(20);
    const cart = groups.find((g) => g.id === 'cart1')!;
    expect(cart.laws.find((l) => l.key === 'cart1:W')!.now).toBeCloseTo(9.8, 9);
    expect(cart.laws.some((l) => l.key === 'cart1:e' && !l.editable)).toBe(true);
  });

  it('shows a rewritten law as changed, with its value now', () => {
    const s = withLaw(setupOf([ball('ball1', { m: 2 })]), 'ball1:W', '3 m g');
    const w = lawsOf(s).find((g) => g.id === 'ball1')!.laws[0];
    expect(w).toMatchObject({ rhs: '3 m g', base: 'm g', changed: true });
    expect(w.now).toBeCloseTo(58.8, 9);
    const g = lawsOf(withLaw(s, 'world:g', '2 t'), { t: 3, bodies: {} })[0].laws[0];
    expect(g).toMatchObject({ rhs: '2 t', changed: true, now: 6 });
  });
});
