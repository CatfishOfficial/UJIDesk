import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { canLink } from './ports';
import { cordPath } from './LinkLayer';
import { applyFeed, fitSeries, graphIt, syncGraphs, tableNames } from './sync';
import { linkForValue, linksOf, linkWindows, sourcesOf, usesValuesOf } from './links';
import { useFeed } from './feed';
import { useWorkspace } from '../state/store';
import type { GraphEquation } from '../components/tools/bridge';
import { makeSeries, num, poly } from './series';
import { graphPoints, graphQuantities, quantitiesFromAnswer, quantitiesFromNotes, quantitiesFromView } from './quantities';
import { offersFor, type Offer } from './offers';
import { kinematicsPath, kinematicsQuantities, kinematicsSeries, suvatAll } from '../physics/kinematicsFeed';
import type { Feed } from './types';
import { asText, type Thing } from './things';
import { runProgram } from '../math/graph/program';

describe('ports', () => {
  it('links solvers with helpers, but not helpers that have nothing to share', () => {
    expect(canLink('kinematics', 'graph')).toBe(true);
    expect(canLink('graph', 'quadratic')).toBe(true);
    expect(canLink('kinematics', 'kinematics')).toBe(true);
    expect(canLink('kinematics', 'calculator')).toBe(true);
    expect(canLink('formula', 'calculator')).toBe(true);
    expect(canLink('graph', 'graph')).toBe(false);
    expect(canLink('graph', 'calculator')).toBe(true); // its sliders and fitted values
    expect(canLink('calculator', 'calculator')).toBe(false);
    expect(canLink('sticky', 'kinematics')).toBe(false);
    // The scratchpad takes values for notes and shares the ones written on it.
    expect(canLink('scratchpad', 'triangleAngles')).toBe(true);
    expect(canLink('calculator', 'scratchpad')).toBe(true);
    expect(canLink('scratchpad', 'scratchpad')).toBe(true);
    expect(canLink('scratchpad', 'graph')).toBe(true);
  });

  it('shares a solved problem by its names: the answer, the details and the typed numbers', () => {
    const q = quantitiesFromView({ answer: 'A = 504', answerPlain: '504', details: [{ label: 'Perimeter', value: 'P = 108' }] }, { shape: 'rectangle', unit: '', l: '42', w: '12', b1: '4', s: '' });
    expect(q.map((x) => [x.symbol, x.value])).toEqual([['A', 504], ['P', 108], ['l', 42], ['w', 12], ['b₁', 4]]);
    expect(quantitiesFromView({ answer: 'A = 9π "m²" ≈ 28.27 "m²"', answerPlain: 'Area 9π m² ≈ 28.27 m², circumference 6π m ≈ 18.85 m' }).map((x) => [x.symbol, x.value])).toEqual([['A', 28.27]]);
    // A detail with no name is shared by its label.
    expect(quantitiesFromView({ answer: 'x = 2', answerPlain: 'x = 2', details: [{ label: 'Check', value: '7' }] }).map((x) => x.label)).toEqual(['x', 'Check']);
  });

  it('reads values off a scratchpad: the last one written for a name wins', () => {
    const q = quantitiesFromNotes('radius r = 5 cm\nso m = 2.5, b1 = −3\nr = 6 cm\nx + 2 = 7');
    expect(q.map((x) => [x.symbol, x.value, x.unit])).toEqual([['r', 6, 'cm'], ['m', 2.5, undefined], ['b₁', -3, undefined]]);
  });

  it('shares a graph’s sliders, fitted values and named numbers', () => {
    const q = graphQuantities([
      { status: 'ok', slider: { name: 'a', value: 2 }, defines: 'a' },
      { status: 'ok', regression: { params: [{ name: 'm', value: 1.5 }, { name: 'b', value: -1 }] } },
      { status: 'ok', defines: 'k', value: '= 6' },
      { status: 'error', slider: { name: 'z', value: 1 } },
    ]);
    expect(q.map((x) => [x.symbol, x.value])).toEqual([['a', 2], ['m', 1.5], ['b', -1], ['k', 6]]);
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
  it('drops the extra curves the last answer had and this one doesn’t', () => {
    const two = applyFeed([], 'q1', feed({ series: [], graph: { text: 'y = x', more: ['y = 2x', 'y = 3x'] } }));
    expect(two).toHaveLength(4);
    const one = applyFeed(two, 'q1', feed({ series: [], graph: { text: 'y = x', more: ['y = 5x'] }, at: 2 }));
    expect(one.map((e) => e.text)).toEqual(['From Kinematics', 'y = x', 'y = 5x']);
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

describe('offers with units', () => {
  const one = (o: Partial<Offer>): Offer[] => [{ key: 'k', label: 'Value', value: 1, from: 'a', title: 'A', ...o }];
  it('turns a percent into a plain number, and back', () => {
    expect(offersFor(one({ value: 25, unit: '%' }), null, 'p')[0].text).toBe('0.25');
    expect(offersFor(one({ value: 25, unit: '%' }), '%', 'Percent')[0].text).toBe('25');
    expect(offersFor(one({ value: 0.25, dim: 'fraction' }), '%', 'Percent')[0].text).toBe('25');
    expect(offersFor(one({ value: 40 }), '%', 'Percent')[0].text).toBe('40');
  });
  it('knows molarity, and puts the same kind of thing before the same letter', () => {
    expect(offersFor(one({ value: 0.5, unit: 'M' }), 'mM', 'c')[0].text).toBe('500');
    const both = [...one({ key: 'V', symbol: 'V', value: 3 }), ...one({ key: 'E', symbol: 'E', value: 9, unit: 'V' }), ...one({ key: 'Vol', symbol: 'V', value: 2, unit: 'L' })];
    expect(offersFor(both, 'V', 'Voltage V').map((o) => o.offer.key)).toEqual(['E', 'V']);
  });
});

describe('points and shapes', () => {
  const seg = { kind: 'shape', shape: 'segment', key: 'ab', label: 'The segment', at: [[1, 2], [5, 5]], names: ['A', 'B'], also: [{ at: [3, 3.5], name: 'M' }] } satisfies Thing;
  const feed = (things: Thing[], at = 1): Feed => ({ title: 'Distance', quantities: [], series: [], things, at });
  it('draws a segment with its ends and middle marked, and moves it on the next solve', () => {
    const rows = applyFeed([], 'd1', feed([seg]));
    expect(rows[1]).toMatchObject({ text: 'segment((1, 2), (5, 5))', points: [[1, 2], [5, 5], [3, 3.5]], pointNames: ['A', 'B', 'M'] });
    const next = applyFeed(rows, 'd1', feed([{ ...seg, at: [[0, 0], [-2, 1]] }], 2));
    expect(next).toHaveLength(2);
    expect(next[1]).toMatchObject({ id: rows[1].id, text: 'segment((0, 0), (-2, 1))' });
  });
  it('offers each named point, and a whole shape as its corners', () => {
    expect(asText(seg, 'point').map((o) => [o.say, o.text])).toEqual([['A (1, 2)', '(1, 2)'], ['B (5, 5)', '(5, 5)'], ['M (3, 3.5)', '(3, 3.5)']]);
    expect(asText(seg, 'points')).toEqual([]);
    const tri: Thing = { kind: 'shape', shape: 'polygon', key: 't', label: 'Triangle', at: [[0, 0], [4, -1], [0, 3]], names: ['A', 'B', 'C'] };
    expect(asText(tri, 'points')).toMatchObject([{ say: 'ABC', text: '(0, 0), (4, −1), (0, 3)' }]);
    // A shape from before a move is only there to look at.
    expect(asText({ ...tri, before: true }, 'points')).toEqual([]);
  });
  it('shares the points clicked on a graph and its own point rows, not ones a tool drew', () => {
    const rows = [{ id: 'a', text: 'A = (1, 2)' }, { id: 'b', text: '(3, 4)', link: { from: 'x', key: 'thing:p' } }, { id: 'c', text: 'y = x' }];
    const [t] = graphPoints(rows, runProgram(rows), [[2, 0]]);
    expect(t).toMatchObject({ at: [[2, 0], [1, 2]], names: ['', 'A'] });
  });
});

describe('graph it', () => {
  beforeAll(() => void vi.stubGlobal('window', { setTimeout: () => 0 }));
  afterAll(() => void vi.unstubAllGlobals());
  const S = useWorkspace.getState;
  const paint = (from: string, text: string, at = [{ key: 'y', label: 'Height', expr: 't', tmin: 0, tmax: 1 }]) => useFeed.getState().publish(from, { title: 'Kinematics', quantities: [], series: at, graph: { text, points: [[1, 2]] } });
  const rows = (g: string) => (S().windows[g].data.equations as GraphEquation[]).map((e) => e.link?.key ?? e.text);
  it('links the graph that was picked and keeps what was on it', () => {
    const k = S().openWindow('kinematics');
    const other = S().openWindow('graph', { data: { equations: [{ id: 'a', text: 'y = 1', color: '#000', visible: true }] } });
    const picked = S().openWindow('graph', { data: { equations: [{ id: 'b', text: 'y = 2', color: '#000', visible: true }] } });
    paint(k, '(t, t^2)');
    graphIt(k, other);
    expect(linksOf(k)).toEqual([other]);
    expect(rows(other)).toEqual(['y = 1', 'folder', 'graph']);
    expect(rows(picked)).toEqual(['y = 2']);
    // The path was asked for, so solving again redraws that, not values over time.
    paint(k, '(t, t^3)');
    syncGraphs();
    expect(rows(other)).toEqual(['y = 1', 'folder', 'graph']);
    expect((S().windows[other].data.equations as GraphEquation[])[2].text).toBe('(t, t^3)');
  });
  it('opens a new one when none is picked', () => {
    const k = S().openWindow('quadratic');
    const before = Object.keys(S().windows);
    paint(k, 'y = x^2', []);
    graphIt(k, null);
    const made = Object.keys(S().windows).filter((id) => !before.includes(id));
    expect(made).toHaveLength(1);
    expect(linksOf(k)).toEqual(made);
    expect(rows(made[0])).toEqual(['folder', 'graph']);
  });
});

describe('a link for one value', () => {
  beforeAll(() => void vi.stubGlobal('window', { setTimeout: () => 0 }));
  afterAll(() => void vi.unstubAllGlobals());
  const S = useWorkspace.getState;
  it('goes one way, until the windows are linked by hand', () => {
    const pad = S().openWindow('scratchpad');
    const k = S().openWindow('kinematics');
    linkForValue(pad, k);
    expect([linksOf(pad), linksOf(k)]).toEqual([[k], [pad]]);
    expect([sourcesOf(pad), sourcesOf(k)]).toEqual([[], [pad]]);
    // A value back the other way makes it both ways.
    linkForValue(k, pad);
    expect([sourcesOf(pad), sourcesOf(k)]).toEqual([[k], [pad]]);
    const other = S().openWindow('waves');
    linkForValue(pad, other);
    linkWindows(pad, other);
    expect(sourcesOf(pad)).toEqual([k, other]);
    // One more value doesn't take that away.
    linkForValue(pad, other);
    expect(sourcesOf(pad)).toEqual([k, other]);
  });
  it('knows whether anything still uses it', () => {
    const k = S().openWindow('kinematics', { data: { fills: { v0: { from: 'p', key: 'x', label: 'x', text: '1' } } } });
    expect(usesValuesOf('p', S().windows[k])).toBe(false);
    S().updateData(k, { fills: { v0: { from: 'p', key: 'x', label: 'x', text: '1', live: true } } });
    expect(usesValuesOf('p', S().windows[k])).toBe(true);
    const pad = S().openWindow('scratchpad', { data: { text: '5', tokens: [{ name: 'v', mode: 'link', at: 0, text: '5', link: { refs: { v: { from: 'k' } } } }] } });
    expect(usesValuesOf('k', S().windows[pad])).toBe(true);
    expect(usesValuesOf('z', S().windows[pad])).toBe(false);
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

describe('measured series on a graph', () => {
  const feed = (points: [number, number][]): Feed => ({
    title: 'Simulation',
    quantities: [],
    series: [{ key: 'y', label: 'Height y', symbol: 'y', expr: '', points, tmin: 0, tmax: 1, unit: 'm', first: true }],
    at: 1,
  });

  it('draws a table of t and the value, and keeps its column names on redraw', () => {
    const one = applyFeed([], 'sim', feed([[0, 0], [1, 2]]));
    const row = one.find((e) => e.kind === 'table')!;
    expect(row.table!.cols.map((c) => c.name)).toEqual(['t_1', 'y_1']);
    expect(row.table!.cols[1].cells).toEqual(['0', '2']);
    const two = applyFeed(one, 'sim', { ...feed([[0, 0], [1, 3]]), at: 2 });
    const again = two.find((e) => e.kind === 'table')!;
    expect(again.id).toBe(row.id);
    expect(again.table!.cols.map((c) => c.name)).toEqual(['t_1', 'y_1']);
    expect(again.table!.cols[1].cells[1]).toBe('3');
  });

  it('picks names nothing else on the graph uses', () => {
    const eqs = [
      { id: 'a', text: '', color: '', visible: true, kind: 'table' as const, table: { cols: [{ name: 't_1', cells: [] }, { name: 'v_{1}', cells: [] }] } },
      { id: 'b', text: 'v_2 = 4', color: '', visible: true },
    ];
    expect(tableNames(eqs, { symbol: 'vₓ', key: 'vx' })).toEqual(['t_3', 'v_3']);
    // Time itself is written with a capital so the two columns differ.
    expect(tableNames([], { symbol: 't', key: 't' })).toEqual(['t_1', 'T_1']);
  });
});
