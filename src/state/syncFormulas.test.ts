import { describe, expect, it } from 'vitest';

// sync.ts pulls in the store, which places windows in a viewport.
(globalThis as { window?: unknown }).window ??= { innerWidth: 1280, innerHeight: 800, setTimeout, clearTimeout };

const { toFormula, toFormulaRow } = await import('./sync');

const row = (body: Record<string, unknown> | null) => ({ id: 'f1', name: 'Falling', body: body as never, created_at: '2026-12-01T00:00:00.000Z', updated_at: '2026-12-02T00:00:00.000Z' });

describe('saved formulas going to and from the account', () => {
  it('round-trips a formula', () => {
    const body = { lines: 'h = 1/2 g t^2', values: { g: { value: '9.8', unit: 'm/s^2' } }, find: ['t'], sigFigs: 'auto', angle: 'rad' };
    const f = toFormula(row(body));
    expect(f).toMatchObject({ lines: 'h = 1/2 g t^2', find: ['t'], sigFigs: 'auto', angle: 'rad', updatedAt: Date.parse('2026-12-02T00:00:00.000Z') });
    expect(f.extra).toBeUndefined();
    expect(toFormulaRow('u1', f).body).toEqual(body);
  });

  it('keeps parts it doesn’t know about, so re-saving never drops them', () => {
    const f = toFormula(row({ lines: 'F = m a', values: {}, find: [], sigFigs: 3, angle: 'deg', graphs: [1] }));
    expect(f.extra).toEqual({ graphs: [1] });
    expect(toFormulaRow('u1', { ...f, lines: 'F = m a\nm = 2 kg' }).body).toMatchObject({ graphs: [1], lines: 'F = m a\nm = 2 kg' });
  });

  it('fills in an empty or odd body', () => {
    expect(toFormula(row(null))).toMatchObject({ lines: '', values: {}, find: [], sigFigs: 3, angle: 'deg' });
    expect(toFormula(row({ lines: 5, find: 'v', sigFigs: 'lots', angle: 'grad' }))).toMatchObject({ lines: '', find: [], sigFigs: 3, angle: 'deg' });
  });
});
