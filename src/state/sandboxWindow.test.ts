import { beforeEach, describe, expect, it } from 'vitest';

(globalThis as { window?: unknown }).window ??= { innerWidth: 1280, innerHeight: 800, setTimeout, clearTimeout };
const { sandboxToDesk, useWorkspace } = await import('./store');
const { clearHistory } = await import('./history');
const { onSandboxSave } = await import('./sandboxSave');
const { snapshotBoard } = await import('./desks');

const ws = () => useWorkspace.getState();
const els = [{ id: 'ball1' }];

beforeEach(() => {
  useWorkspace.setState({ windows: {}, zTop: 10, stickers: [], strokes: [], recentlyClosed: [] });
  clearHistory();
});

describe('the Physics Sandbox is a window on the desk', () => {
  it('opens beside the others, and only once', () => {
    const calc = ws().openWindow('calculator');
    const id = ws().openWindow('simulation');
    expect(Object.keys(ws().windows).sort()).toEqual([calc, id].sort());
    expect(ws().openWindow('simulation')).toBe(id);
  });

  it('closing it, or saving the desk, keeps the moment it was at', () => {
    const id = ws().openWindow('simulation');
    const stop = onSandboxSave(() => ws().updateData(id, { setup: { v: 1, els } }, { record: false }));
    expect(snapshotBoard().windows[id].data.setup).toEqual({ v: 1, els });
    ws().updateData(id, { setup: null }, { record: false });
    ws().closeWindow(id);
    stop();
    expect(ws().windows[id]).toBeUndefined();
    ws().reopenClosed(id);
    expect(ws().windows[id].data.setup).toEqual({ v: 1, els });
  });

  it('closed with nothing in it, it’s just gone', () => {
    ws().closeWindow(ws().openWindow('simulation'));
    expect(ws().recentlyClosed).toEqual([]);
  });
});

describe('saves from when it filled the screen', () => {
  const win = (id: string, type: string, data = {}) => ({ id, type, x: 0, y: 0, w: 0, h: 0, z: 11, minimized: false, maximized: false, data });
  const migrate = (s: Record<string, unknown>) => (sandboxToDesk(s), s as unknown as { windows: Record<string, ReturnType<typeof win>>; recentlyClosed: unknown[] });
  const desk = { windows: { c: win('c', 'calculator') }, zTop: 11, recentlyClosed: [win('g', 'graph')] };
  const sandbox = { windows: { s: win('s', 'simulation', { setup: { v: 1, els } }) }, zTop: 11, recentlyClosed: [] };

  it('left while in the sandbox: the desk is back, with the sandbox open on it', () => {
    const s = migrate({ ...sandbox, inSandbox: true, parked: desk });
    expect(Object.keys(s.windows)).toEqual(['c', 's']);
    expect(s.windows.s).toMatchObject({ minimized: false, z: 12, data: { setup: { els } } });
    expect(s.windows.s.w).toBeGreaterThan(400);
    expect(s.recentlyClosed).toHaveLength(1);
    expect('parked' in s || 'inSandbox' in s).toBe(false);
  });

  it('left on the desk: the sandbox is tucked away, unless it was empty', () => {
    expect(migrate({ ...desk, inSandbox: false, parked: sandbox }).windows.s.minimized).toBe(true);
    expect(Object.keys(migrate({ ...desk, inSandbox: false, parked: { ...sandbox, windows: { s: win('s', 'simulation') } } }).windows)).toEqual(['c']);
  });

  it('never opened: nothing changes', () => {
    expect(migrate({ ...desk })).toEqual(desk);
    expect(migrate({ ...desk, inSandbox: false, parked: null })).toEqual(desk);
  });
});
