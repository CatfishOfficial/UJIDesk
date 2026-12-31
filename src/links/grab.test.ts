import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { heldBy } from './grab';
import { canGrab, readGrab, splitAnswer } from './grabText';
import { sharedQuantities } from './quantities';
import { catchShell, everyExample } from './testing';
import { linkUnit, sameKind } from './units';
import { useFeed } from './feed';
import type { Quantity } from './types';

vi.mock('../components/tools/problem/ProblemShell', (real) => catchShell(real));

/** What's picked up from an element that says this, in a window that shares these. */
function pickUp(text: string, name: string | undefined, quantities: Quantity[], detail = false) {
  useFeed.setState({ feeds: { w: { title: 'Tool', quantities, series: [], at: 1 } } });
  const el = { dataset: { grab: text, ...(name ? { grabName: name } : {}) }, closest: (s: string) => (s === '.result-details' ? (detail ? {} : null) : { dataset: { windowId: 'w' } }) };
  return heldBy(el as unknown as HTMLElement);
}
const si = (v: number, unit?: string) => {
  const u = unit ? linkUnit(unit) : null;
  return u ? v * u.factor + (u.offset ?? 0) : v;
};

describe('picking up a value', () => {
  const before = useFeed.getState();
  beforeEach(() => useFeed.setState({ feeds: {} }));
  afterEach(() => useFeed.setState(before));

  it('never swaps one unit for another', () => {
    const km = pickUp('7.5 cm', undefined, [{ key: 'g', label: 'Real distance', symbol: 'd', value: 7.5, unit: 'km' }])!;
    expect(km.sent!.offer).toMatchObject({ value: 7.5, unit: 'cm' });
    expect(km.sent!.follows).toBe(false);
    expect(pickUp('1%', 'Share of the particles', [{ key: 'P', label: 'Total pressure', symbol: 'P', value: 1, unit: 'atm' }])!.sent!.offer.unit).toBe('%');
  });
  it('tells very small numbers apart', () => {
    expect(pickUp('1.1 × 10⁻¹⁸ kg', undefined, [{ key: 'm', label: 'Mass', symbol: 'm', value: 3.56e-28, unit: 'kg' }])!.sent!.offer.value).toBeCloseTo(1.1e-18, 25);
  });
  it('doesn’t take another number that happens to be equal', () => {
    const shared: Quantity[] = [{ key: 'A', label: 'Amplitude', symbol: 'A', value: 2 }];
    expect(pickUp('2', 'Highest', shared, true)!.sent).toMatchObject({ follows: false, offer: { key: 'copy' } });
    expect(pickUp('2', 'Amplitude', shared, true)!.sent).toMatchObject({ follows: true, offer: { key: 'A' } });
  });
  it('still knows a value by a close name, with every digit', () => {
    expect(pickUp('135°', 'Each inside (regular)', [{ key: 'A', label: 'Inside angle', symbol: 'A', value: 135, unit: '°' }], true)!.sent!.follows).toBe(true);
    expect(pickUp('0.6931', 'x', [{ key: 'x1', label: 'x₁', symbol: 'x₁', value: Math.LN2 }], true)!.sent!.offer.value).toBe(Math.LN2);
  });

  it('carries what’s written, in every solver', async () => {
    const wrong: string[] = [];
    let n = 0;
    for (const s of await everyExample()) {
      const quantities = sharedQuantities(s.view, s.inputs);
      const parts = [{ m: s.view.answer, label: undefined as string | undefined }, ...(s.view.details ?? []).map((d) => ({ m: d.value, label: d.label }))];
      for (const { m, label } of parts)
        for (const { read } of splitAnswer(m)) {
          if (read.value === undefined || !canGrab(read)) continue;
          n++;
          const o = pickUp(read.say, read.name ?? label, quantities, !!label)!.sent!.offer;
          const r = readGrab(read.say);
          const mole = (u: string) => u.replace(/\/mol$/, '');
          const kind = !r.unit || !o.unit ? !r.unit : sameKind(mole(r.unit), mole(o.unit));
          const [x, y] = r.unit ? [si(r.value!, mole(r.unit)), si(o.value, o.unit && mole(o.unit))] : [r.value!, o.value];
          if (!kind || Math.abs(x - y) > 0.006 * Math.abs(x) + (x === 0 ? 1e-12 : 0)) wrong.push(`${s.type}.${s.mode}: ${label ?? 'answer'} ${read.say} is picked up as ${o.value} ${o.unit ?? ''}`);
        }
    }
    expect(n).toBeGreaterThan(2000);
    expect(wrong).toEqual([]);
  }, 60_000);
});
