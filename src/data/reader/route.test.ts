import { describe, expect, it } from 'vitest';
import { detectProblem } from '../../math/detect';
import { PYTHAG_EMPTY } from '../../math/pythagMulti';
import { EMPTY_READING, describe as say, type Fact, type Reading } from './reading';
import { routeReading } from './route';
import { solveShape } from './solve';

const F = (kind: Fact['kind'], name: string, value = '', of = ''): Fact => ({ kind, name, of, value });
const read = (facts: Fact[], find: Reading['find'] = { what: '', name: '' }, problem = '', extra: Partial<Reading> = {}): Reading => ({ ...EMPTY_READING, problem, facts, find, ...extra });
const answer = (r: Reading, kind?: Parameters<typeof routeReading>[1]) => {
  const route = routeReading(r, kind);
  const s = route && solveShape(route.type, route.inputs);
  return { route, answer: s && (s.ok ? s.answer : s.message) };
};

// Each of these came back wrong from a real photo at least once.
describe('past misreads, as the facts read off the figure', () => {
  it('the side across from the right angle is the hypotenuse, wherever the 12 sits (8, x, 12)', () => {
    const r = read([F('shape', 'ABC', 'triangle'), F('right', 'C'), F('side', 'AC', '8'), F('side', 'BC', 'x'), F('side', 'AB', '12')], { what: 'value', name: 'x' }, 'Solve for x.');
    const { route, answer: a } = answer(r);
    expect(route).toMatchObject({ type: 'pythag', from: 'figure', inputs: { mode: 'one', a: '8', b: '', c: '12' }, sure: true });
    expect(a).toBe('b = 4√5 ≈ 8.94');
  });

  it('the two sides at the square corner are the legs (4 and 7)', () => {
    const r = read([F('shape', 'PQR', 'triangle'), F('right', 'PQR'), F('side', 'PQ', '4'), F('side', 'QR', '7'), F('side', 'PR', 'x')], { what: 'value', name: 'x' }, 'Find x to the nearest tenth.');
    expect(answer(r).route?.inputs).toMatchObject({ mode: 'one', form: 'tenth', a: '4', b: '7', c: '' });
    expect(answer(r).answer).toBe('c = √65 ≈ 8.06');
  });

  it('midsegment angles land on the right corners (RST, find ∠RWU)', () => {
    const r = read(
      [F('shape', 'RST', 'triangle'), F('shape', 'UVW', 'triangle'), F('angle', 'T', '98'), F('angle', 'S', '41'), F('angle', 'R', '41'), F('on', 'W', '', 'RT'), F('on', 'U', '', 'RS'), F('on', 'V', '', 'ST')],
      { what: 'angle', name: 'RWU' },
      'Triangle UVW is formed by connecting the midpoints of the sides of triangle RST. Find the measure of ∠RWU.',
    );
    const { route, answer: a } = answer(r);
    expect(route?.inputs).toMatchObject({ mode: 'angles', tri: 'RST', mid1: 'V', mid2: 'W', mid3: 'U', ang1: '41', ang2: '41', ang3: '98', find: 'RWU' });
    expect(a).toBe('∠RWU = 98°');
  });

  it('an angle given at a midpoint is turned into the corner it matches', () => {
    // ∠RWU sits on the midsegment WU ∥ ST, so it equals ∠T.
    const r = read([F('shape', 'RST', 'triangle'), F('on', 'W', 'midpoint', 'RT'), F('on', 'U', 'midpoint', 'RS'), F('on', 'V', 'midpoint', 'ST'), F('angle', 'RWU', '98'), F('angle', 'S', '41')], { what: 'angle', name: 'R' });
    expect(answer(r).route?.inputs).toMatchObject({ ang3: '98', ang2: '41' });
    expect(answer(r).answer).toBe('∠R = 41°');
  });

  it('matching arcs make it isosceles (MNO, find NO)', () => {
    const r = read([F('shape', 'MNO', 'triangle'), F('equal', '∠M, ∠O'), F('side', 'MN', '23'), F('side', 'MO', '32')], { what: 'side', name: 'NO' }, 'Find NO.');
    expect(answer(r).route?.inputs).toMatchObject({ marked: 'angles', tri: 'MNO', same: '∠M, ∠O', side3: '23', side2: '32', find: 'NO' });
    expect(answer(r).answer).toBe('NO = 23');
  });

  it('two right triangles sharing a side (Lesson 5.4: legs 8 and 6, then that side and 9)', () => {
    const r = read([F('shape', 'ABC', 'triangle'), F('right', 'B'), F('side', 'AB', '8'), F('side', 'BC', '6'), F('shape', 'ACD', 'triangle'), F('right', 'ACD'), F('side', 'CD', '9'), F('side', 'AD', 'x')], { what: 'value', name: 'x' }, 'Solve for x to the nearest tenth.');
    expect(answer(r).route?.inputs).toEqual({ ...PYTHAG_EMPTY, mode: 'two', form: 'tenth', a: '8', b: '6', link: 'a', b2: '9' });
    // Nearest tenth, as the problem asks.
    expect(answer(r).answer).toBe('x ≈ 13.5');
  });

  it('a right triangle whose hypotenuse is a side of a rectangle with a diagonal', () => {
    const r = read([F('shape', 'ABC', 'triangle'), F('right', 'B'), F('side', 'AB', '8'), F('side', 'BC', '6'), F('shape', 'ACDE', 'rectangle'), F('side', 'CE', '26'), F('side', 'CD', 'x')], { what: 'value', name: 'x' });
    expect(answer(r).answer).toBe('x = 24');
  });

  it('a height splits a triangle into two right triangles', () => {
    const r = read([F('shape', 'ABC', 'triangle'), F('on', 'D', '', 'BC'), F('right', 'ADB'), F('side', 'AB', '10'), F('side', 'BD', '6'), F('side', 'DC', '15'), F('side', 'AC', 'x')], { what: 'value', name: 'x' });
    expect(answer(r).route?.inputs).toMatchObject({ mode: 'two', a: '6', c: '10', link: 'a', b2: '15' });
    expect(answer(r).answer).toBe('x = 17');
  });

  it('a right trapezoid: 11 and 5 standing on 8', () => {
    const r = read([F('shape', 'ABCD', 'quadrilateral'), F('right', 'A'), F('right', 'B'), F('side', 'AD', '11'), F('side', 'BC', '5'), F('side', 'AB', '8'), F('side', 'CD', 'x')], { what: 'value', name: 'x' }, 'Solve for x.');
    expect(answer(r).route?.inputs).toMatchObject({ mode: 'trap', h1: '11', h2: '5', w: '8', s: '' });
    expect(answer(r).answer).toBe('x = 10');
  });

  it('lengths along a median, split 2 : 1 by the centroid', () => {
    const r = read([F('shape', 'ABC', 'triangle'), F('centroid', 'G', '', 'ABC'), F('on', 'D', 'midpoint', 'BC'), F('side', 'AG', '3x + 2'), F('side', 'GD', 'x + 4')], { what: 'value', name: 'x' });
    expect(answer(r).route?.inputs).toMatchObject({ mode: 'median', tri: 'ABC', cen: 'G', mid: 'D', vg: '3x + 2', gm: 'x + 4', find: 'x' });
    expect(answer(r).answer).toBe('x = 6');
  });

  it('a median from a corner other than the first', () => {
    const r = read([F('shape', 'PQR', 'triangle'), F('centroid', 'G', '', 'PQR'), F('on', 'S', 'midpoint', 'PR'), F('side', 'QS', '18')], { what: 'side', name: 'GS' });
    expect(answer(r).route?.inputs).toMatchObject({ mode: 'median', tri: 'QRP', mid: 'S', vm: '18', find: 'gm' });
    expect(answer(r).answer).toMatch(/\b6\b/);
  });
});

describe('the other shape routes', () => {
  it('a right triangle with an angle is trig, named from that angle', () => {
    const r = read([F('shape', 'EFD', 'triangle'), F('right', 'F'), F('side', 'EF', '12'), F('angle', 'E', '42')], { what: 'side', name: 'DF' });
    expect(answer(r).route).toMatchObject({ type: 'trig', inputs: { angle: '42', opp: '', adj: '12', hyp: '' } });
  });

  it('two sides and the angle asked: trig, from the asked corner', () => {
    const r = read([F('shape', 'ABC', 'triangle'), F('right', 'C'), F('side', 'BC', '5'), F('side', 'AB', '13')], { what: 'angle', name: 'A' });
    expect(answer(r).route).toMatchObject({ type: 'trig', inputs: { angle: '', opp: '5', adj: '', hyp: '13' } });
  });

  it('two sides and an angle given, a side asked: Pythagoras', () => {
    const r = read([F('shape', 'ABC', 'triangle'), F('right', 'C'), F('angle', 'A', '22.6'), F('side', 'BC', '5'), F('side', 'AB', '13')], { what: 'side', name: 'AC' });
    expect(answer(r).route).toMatchObject({ type: 'pythag', inputs: { a: '5', b: '', c: '13' } });
  });

  it('only angles in a right triangle: the angle sum', () => {
    const r = read([F('shape', 'ABC', 'triangle'), F('right', 'C'), F('angle', 'A', '35')], { what: 'angle', name: 'B' });
    expect(answer(r).route?.type).toBe('triangleAngles');
    expect(answer(r).answer).toMatch(/55°/);
  });

  it('an exterior angle puts its corner in the middle', () => {
    const r = read([F('shape', 'ABC', 'triangle'), F('exterior', 'ACD', '115', 'ABC'), F('angle', 'A', '40'), F('angle', 'B', 'x')], { what: 'value', name: 'x' });
    expect(answer(r).route?.inputs).toEqual({ mode: 'exterior', tri: 'BCA', ang1: 'x', ang2: '', ang3: '40', ext: '115' });
    expect(answer(r).answer).toBe('x = 75');
  });

  it('areas: a triangle with a height, a rectangle, a circle, a trapezoid', () => {
    expect(answer(read([F('shape', 'ABC', 'triangle'), F('height', 'AD', '6', 'BC'), F('side', 'BC', '10')], { what: 'area', name: '' })).answer).toBe('Area 30');
    expect(answer(read([F('shape', 'ABCD', 'rectangle'), F('side', 'AB', '7'), F('side', 'BC', '3')], { what: 'perimeter', name: 'ABCD' }, '', { unit: 'cm' })).answer).toBe('Area 21 cm², perimeter 20 cm');
    expect(answer(read([F('shape', 'O', 'circle'), F('diameter', '', '10')], { what: 'circumference', name: '' })).route?.inputs).toMatchObject({ shape: 'circle', d: '10' });
    expect(answer(read([F('shape', 'ABCD', 'trapezoid'), F('side', 'AB', '12'), F('side', 'DC', '8'), F('height', 'DE', '5', 'AB')], { what: 'area', name: '' })).answer).toBe('Area 50');
  });

  it('a tie goes to the tool the student opened', () => {
    // A corner angle in a midsegment figure: both tools find ∠T = 98°.
    const r = read([F('shape', 'RST', 'triangle'), F('on', 'W', 'midpoint', 'RT'), F('on', 'U', 'midpoint', 'RS'), F('on', 'V', 'midpoint', 'ST'), F('angle', 'R', '41'), F('angle', 'S', '41')], { what: 'angle', name: 'T' });
    expect(answer(r).route?.type).toBe('midsegment');
    expect(answer(r, 'triangleAngles').route?.type).toBe('triangleAngles');
    // Not when the opened tool would answer something else.
    expect(answer(read([F('shape', 'EFD', 'triangle'), F('right', 'F'), F('side', 'EF', '12'), F('angle', 'E', '42')], { what: 'side', name: 'DF' }), 'triangleAngles').route?.type).toBe('trig');
  });
});

describe('problems that aren’t about a shape', () => {
  it('take the tool and fields the reader named, checked', () => {
    const r = read([], undefined, 'Solve 6x - 2 = 2x + 22', { tool: 'linearEq', fields: [{ name: 'eq', value: '6x - 2 = 2x + 22' }] });
    expect(routeReading(r)).toMatchObject({ type: 'linearEq', from: 'tool', inputs: { eq: '6x - 2 = 2x + 22' }, sure: true });
  });

  it('throw away a number the problem never gave, and say so', () => {
    const r = read([], undefined, 'Find the next term: 3, 7, 11, 15, ...', { tool: 'sequences', fields: [{ name: 'terms', value: '3, 7, 11, 15' }, { name: 'n', value: '5' }] });
    expect(routeReading(r)).toMatchObject({ type: 'sequences', inputs: { terms: '3, 7, 11, 15', n: '' }, emptied: ['n'], sure: false });
  });

  it('fall back to the words when no tool was named', () => {
    expect(routeReading(read([], undefined, '3x + 4y = 12'))).toMatchObject({ type: 'standardToSlope', from: 'text', sure: true });
  });

  it('a character the reader couldn’t make out means checking first', () => {
    expect(routeReading(read([], undefined, '3x + 4y = 12', { unsure: [{ snippet: '4', note: 'or 9' }] }))?.sure).toBe(false);
  });

  it('a shape tool can’t be named by the reader: the figure decides', () => {
    expect(routeReading(read([], undefined, 'legs 3 and 4', { tool: 'pythag' as Reading['tool'], fields: [{ name: 'a', value: '3' }] }))?.from).toBe('text');
  });

  it('nothing for no math, or nothing recognizable', () => {
    expect(routeReading(read([], undefined, 'Name the capital of France', { notMath: true }))).toBeNull();
    expect(routeReading(read([], undefined, 'Prove that the base angles are congruent.'))).toBeNull();
  });
});

describe('doubts', () => {
  it('a tool that can’t solve what was read says why', () => {
    const r = read([F('shape', 'ABC', 'triangle'), F('right', 'C'), F('side', 'AC', '13'), F('side', 'AB', '5')], { what: 'side', name: 'BC' });
    const route = routeReading(r)!;
    expect(route.sure).toBe(false);
    expect(route.doubts.join(' ')).toMatch(/longer than|longest/);
  });
});

describe('the reading as sentences', () => {
  it('reads like a typed problem, and the typed-problem router agrees on the tool', () => {
    const r = read([F('shape', 'RST', 'triangle'), F('angle', 'T', '98'), F('angle', 'S', '41'), F('angle', 'R', '41'), F('on', 'W', '', 'RT'), F('on', 'U', '', 'RS'), F('on', 'V', '', 'ST')], { what: 'angle', name: 'RWU' }, 'Find the measure of ∠RWU.');
    expect(say(r)).toBe('Find the measure of ∠RWU. Triangle RST. m∠T = 98°. m∠S = 41°. m∠R = 41°. W is on RT. U is on RS. V is on ST.');
    expect(detectProblem(say(r))?.type).toBe('midsegment');
    const iso = read([F('shape', 'MNO', 'triangle'), F('equal', '∠M, ∠O'), F('side', 'MN', '23'), F('side', 'MO', '32')], { what: 'side', name: 'NO' });
    expect(say(iso)).toBe('Triangle MNO. ∠M ≅ ∠O. MN = 23. MO = 32. Find NO.');
    expect(detectProblem(say(iso))?.type).toBe('isosceles');
    const cen = read([F('centroid', 'G', '', 'ABC'), F('side', 'AG', '3x + 2'), F('side', 'GD', 'x + 4')], { what: 'value', name: 'x' });
    expect(detectProblem(say(cen))?.type).toBe('centroid');
    const trig = read([F('shape', 'EFD', 'triangle'), F('right', 'F'), F('side', 'EF', '12'), F('angle', 'E', '42')], { what: 'side', name: 'DF' });
    expect(detectProblem(say(trig))).toMatchObject({ type: 'trig', inputs: { angle: '42', adj: '12' } });
  });
});
