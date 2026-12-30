import { describe, expect, it } from 'vitest';
import { loopBy, type Desk } from './loops';
import { offersFor, type Offer } from './offers';
import type { Win } from '../state/types';

const ref = (from: string, key: string) => ({ from, key, title: '', symbol: key, label: key, value: 1 });
const def = (id: string, name: string, live: boolean, ...refs: ReturnType<typeof ref>[]) => ({ at: 0, text: name, name, mode: 'link', link: { src: '', live, say: '1', at: 1, refs: Object.fromEntries(refs.map((r) => [r.key, r])), def: { id, name } } });
const win = (id: string, type: string, data: Record<string, unknown>) => ({ id, type, data }) as unknown as Win;
const feed = (title: string, ...names: string[]) => ({ title, quantities: names.map((n) => ({ key: n, label: n, symbol: n, value: 1 })), series: [], at: 1 });

const desk = (tokens: unknown[], fills: Record<string, unknown> = {}): Desk => ({
  windows: { pad: win('pad', 'scratchpad', { tokens }), motion: win('motion', 'kinematics', { fills }), waves: win('waves', 'waves', {}) },
  feeds: { pad: feed('Scratchpad'), motion: feed('Motion', 'x'), waves: feed('Waves', 'v') },
});
const linked = { v0: { from: 'pad', key: 'd1', label: 'speed', text: '1', live: true } };

describe('circles between windows', () => {
  it('finds Scratchpad → Motion → Scratchpad, and says the way', () => {
    const d = desk([def('d1', 'speed', true, ref('motion', 'x'))]);
    expect(loopBy({ win: 'pad', key: 'd1' }, { win: 'motion' }, d)).toBe('Motion.x → Scratchpad.speed → Motion.x');
    // The other way round: the box is linked, and speed is about to follow Motion.
    const e = desk([def('d1', 'speed', true, ref('waves', 'v'))], linked);
    expect(loopBy({ win: 'motion', key: 'x' }, { win: 'pad', key: 'd1' }, e)).toBe('Scratchpad.speed → Motion.x → Scratchpad.speed');
  });
  it('goes through other names on the page', () => {
    const d = desk([def('d1', 'speed', true, ref('note', 'd2')), def('d2', 'start', true, ref('waves', 'v'))], linked);
    expect(loopBy({ win: 'motion', key: 'x' }, { win: 'pad', key: 'd2' }, d)).toContain('Scratchpad.start → Scratchpad.speed → Motion.x');
  });
  it('lets one name go out and another come from the answer', () => {
    const d = desk([def('d1', 'speed', true, ref('waves', 'v')), def('d3', 'far', true)], linked);
    expect(loopBy({ win: 'motion', key: 'x' }, { win: 'pad', key: 'd3' }, d)).toBeNull();
    expect(loopBy({ win: 'pad', key: 'd1' }, { win: 'motion' }, desk([def('d1', 'speed', true, ref('waves', 'v'))]))).toBeNull();
  });
  it('doesn’t count what was only taken once', () => {
    expect(loopBy({ win: 'pad', key: 'd1' }, { win: 'motion' }, desk([def('d1', 'speed', false, ref('motion', 'x'))]))).toBeNull();
    expect(loopBy({ win: 'motion', key: 'x' }, { win: 'pad', key: 'd1' }, desk([def('d1', 'speed', true)], { v0: { ...linked.v0, live: undefined } }))).toBeNull();
  });
});

describe('a scratchpad’s name in a box', () => {
  const third: Offer = { key: 'd1', label: 'third', symbol: 'third', value: 1 / 3, unit: 'm', from: 'pad', title: 'Scratchpad', exact: true, fixed: true };
  it('goes in at full precision, in the box’s unit', () => {
    expect(offersFor([third], 'm', '')[0].text).toBe('0.3333333333');
    expect(offersFor([third], 'cm', '')[0].text).toBe('33.33333333');
    expect(offersFor([third], 's', '')).toEqual([]);
    expect(offersFor([{ ...third, exact: undefined }], 'm', '')[0].text).toBe('0.3333');
  });
});
