import { describe, expect, it } from 'vitest';
import { canLink } from './ports';
import { cordPath } from './LinkLayer';
import { applyFeed, fitSeries } from './sync';
import { makeSeries, num, poly } from './series';
import { quantitiesFromAnswer } from './quantities';
import { offersFor, type Offer } from './offers';
import { kinematicsPath, kinematicsQuantities, kinematicsSeries, suvatAll } from '../physics/kinematicsFeed';
import type { Feed } from './types';

describe('ports', () => {
  it('links solvers with helpers, but not helpers that have nothing to share', () => {
    expect(canLink('kinematics', 'graph')).toBe(true);
    expect(canLink('graph', 'quadratic')).toBe(true);
    expect(canLink('kinematics', 'kinematics')).toBe(true);
    expect(canLink('kinematics', 'calculator')).toBe(true);
    expect(canLink('formula', 'calculator')).toBe(true);
    expect(canLink('graph', 'graph')).toBe(false);
    expect(canLink('graph', 'calculator')).toBe(false);
    expect(canLink('calculator', 'calculator')).toBe(false);
    expect(canLink('sticky', 'kinematics')).toBe(false);
    // The scratchpad takes values for notes, but has none to give.
    expect(canLink('scratchpad', 'triangleAngles')).toBe(true);
    expect(canLink('calculator', 'scratchpad')).toBe(true);
    expect(canLink('scratchpad', 'scratchpad')).toBe(false);
    expect(canLink('scratchpad', 'graph')).toBe(false);
  });

  it('shares angles from answers like m∠B = 105°', () => {
    expect(quantitiesFromAnswer('m∠B = 105°')).toEqual([{ key: '∠B', label: '∠B', symbol: '∠B', value: 105, unit: '°' }]);
  });
});

describe('series text', () => {
  it('writes numbers and polynomials the graph reads cleanly', () => {
    expect(num(17.320508075688775)).toBe('17.3205');
    expect(num(1e-17)).toBe('0');
    expect(poly(0, 10, -4.9)).toBe('10 t - 4.9 t^2');
    expect(poly(3, -1)).toBe('3 - t');
    expect(poly(-2)).toBe('-2');
    expect(poly(0, 0, 0)).toBe('0');
    expect(poly(0, -2, 1)).toBe('-2 t + t^2');
  });
  it('samples a range for framing', () => {
    const s = makeSeries({ key: 'y', label: 'y', expr: '10 t - 4.9 t^2', tmin: 0, tmax: 2 }, (t) => 10 * t - 4.9 * t * t);
    expect(s.range![0]).toBe(0);
    expect(s.range![1]).toBeCloseTo(100 / 19.6, 2);
    expect(fitSeries([s])).toMatchObject({ xmin: 0, xmax: 2 });
  });
});

describe('Kinematics shares', () => {
  const proj = { v_0: 20, θ: Math.PI / 6, y_0: 0, g: 9.8, v_x: 20 * Math.cos(Math.PI / 6), v_y: 10, T: 20 / 9.8, R: 35.3, H: 5.1, v_f: 20 };
  it('quantities in SI, angle in degrees', () => {
    const q = kinematicsQuantities('projectile', proj);
    expect(q.find((x) => x.key === 'angle')!.value).toBeCloseTo(30, 9);
    expect(q.find((x) => x.key === 'v0')).toMatchObject({ value: 20, unit: 'm/s', dim: 'velocity' });
    expect(q.find((x) => x.symbol === 'T')).toMatchObject({ key: 't', unit: 's' });
  });
  it('projectile series over the flight, and the path', () => {
    const s = kinematicsSeries('projectile', proj);
    expect(s.map((x) => x.key)).toEqual(['x', 'y', 'vx', 'vy', 'speed']);
    expect(s[1].expr).toBe('10 t - 4.9 t^2');
    expect(s[1].tmax).toBeCloseTo(2.0408, 3);
    const p = kinematicsPath('projectile', proj)!;
    expect(p.text).toBe('(17.3205 t, 10 t - 4.9 t^2)');
    expect(p.points).toHaveLength(3);
  });
  it('fills in constant-acceleration motion from any three', () => {
    expect(suvatAll({ v_0: 0, v: 20, t: 4, d: 40 })).toEqual({ v0: 0, a: 5, t: 4 });
    expect(suvatAll({ v_0: 10, a: -2, d: 24, v: 2 })).toEqual({ v0: 10, a: -2, t: 4 });
    const s = kinematicsSeries('suvat', { v_0: 0, v: 20, t: 4, d: 40 });
    expect(s.map((x) => x.expr)).toEqual(['2.5 t^2', '5 t', '5']);
  });
  it('free fall counts height down to the ground', () => {
    const s = kinematicsSeries('fall', { h: 20, t: 2.02, g: 9.8, v: 19.8, v_0: 0 });
    expect(s[0].expr).toBe('20 - 4.9 t^2');
  });
});

describe('graph sync', () => {
  const feed = (over: Partial<Feed> = {}): Feed => ({ title: 'Kinematics', quantities: [], series: [{ key: 'y', label: 'Height', expr: '10 t', tmin: 0, tmax: 2, unit: 'm' }], at: 1, ...over });
  it('starts a new link with a folder and the first series', () => {
    const rows = applyFeed([], 'k1', feed());
    expect(rows.map((r) => r.kind ?? 'expr')).toEqual(['folder', 'expr']);
    expect(rows[0].text).toBe('From Kinematics');
    expect(rows[1]).toMatchObject({ text: '(t, 10 t)', domain: { min: '0', max: '2' }, folder: rows[0].id, label: 'Height (m)' });
  });
  it('redraws picked rows in place on a new solve, and leaves the rest alone', () => {
    const start = [{ id: 'mine', text: 'y = x', color: '#000', visible: true }, ...applyFeed([], 'k1', feed())];
    const next = applyFeed(start, 'k1', feed({ series: [{ key: 'y', label: 'Height', expr: '20 t', tmin: 0, tmax: 4, unit: 'm' }], at: 2 }));
    expect(next).toHaveLength(3);
    expect(next[0]).toBe(start[0]);
    expect(next[2]).toMatchObject({ id: start[2].id, text: '(t, 20 t)', domain: { max: '4' } });
  });
  it('a tool without series shares its curve', () => {
    const rows = applyFeed([], 'q1', feed({ title: 'Quadratic', series: [], graph: { text: 'y = x^2 - 4' } }));
    expect(rows[1]).toMatchObject({ text: 'y = x^2 - 4', link: { from: 'q1', key: 'graph' } });
    const again = applyFeed(rows, 'q1', feed({ title: 'Quadratic', series: [], graph: { text: 'y = x^2 - 9' }, at: 3 }));
    expect(again).toHaveLength(2);
    expect(again[1].text).toBe('y = x^2 - 9');
  });
});

describe('answers and offers', () => {
  it('reads numbers out of plain answers', () => {
    expect(quantitiesFromAnswer('x = 3, y = −2')).toMatchObject([{ key: 'x', value: 3 }, { key: 'y', value: -2 }]);
    expect(quantitiesFromAnswer('x = 3/4')[0].value).toBe(0.75);
    expect(quantitiesFromAnswer('12.5 cm')).toMatchObject([{ key: 'answer', value: 12.5, unit: 'cm' }]);
    expect(quantitiesFromAnswer('y = 2x + 3')).toEqual([]);
  });
  it('offers only values of the same kind, converted to the field’s unit', () => {
    const offers: Offer[] = [
      { key: 'v0', label: 'Starting velocity', symbol: 'v₀', value: 10, unit: 'm/s', from: 'a', title: 'Kinematics' },
      { key: 't', label: 'Time', symbol: 't', value: 4, unit: 's', from: 'a', title: 'Kinematics' },
      { key: 'answer', label: 'Calculator answer', value: 7, from: 'c', title: 'Calculator' },
    ];
    const speed = offersFor(offers, 'km/h', 'Starting velocity v₀');
    expect(speed.map((o) => [o.offer.key, o.text])).toEqual([['v0', '36'], ['answer', '7']]);
    expect(offersFor(offers, 'min', 'Time t').map((o) => o.text)).toEqual(['0.06667', '7']);
    expect(offersFor(offers, null, 'n').map((o) => o.offer.key)).toEqual(['answer']);
  });
});

describe('cords', () => {
  it('sag below the straight line between the ends', () => {
    const { d, mid } = cordPath({ x: 0, y: 0 }, { x: 200, y: 0 });
    expect(d.startsWith('M0.0 0.0 C')).toBe(true);
    expect(mid.x).toBeCloseTo(100, 6);
    expect(mid.y).toBeGreaterThan(10);
  });
});

describe('next problem', () => {
  const series = [
    { key: 'x', label: 'x', expr: 't', tmin: 0, tmax: 1 },
    { key: 'y', label: 'y', expr: '2 t', tmin: 0, tmax: 1 },
  ];
  it('clears what a solver drew, then draws the same picks for the next problem', () => {
    const feed = (over: Partial<Feed>): Feed => ({ title: 'Kinematics', quantities: [], series, at: 1, ...over });
    let rows = applyFeed([{ id: 'mine', text: 'y = x', color: '#000', visible: true }], 'k9', feed({}));
    // Pick y instead of x.
    rows = rows.map((r) => (r.link?.key === 'series:x' ? { ...r, link: { from: 'k9', key: 'series:y' } } : r));
    const cleared = applyFeed(rows, 'k9', feed({ series: [], empty: true, at: 2 }));
    expect(cleared.map((r) => r.id)).toEqual(['mine']);
    const again = applyFeed(cleared, 'k9', feed({ at: 3 }));
    expect(again.filter((r) => r.link?.key.startsWith('series:')).map((r) => r.link!.key)).toEqual(['series:y']);
  });
});

describe('several roots', () => {
  it('numbers them', () => {
    expect(quantitiesFromAnswer('x = 2 or x = 3').map((q) => [q.key, q.symbol, q.value])).toEqual([
      ['x1', 'x₁', 2],
      ['x2', 'x₂', 3],
    ]);
  });
});
