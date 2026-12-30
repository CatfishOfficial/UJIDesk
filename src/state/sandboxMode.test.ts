import { beforeEach, describe, expect, it } from 'vitest';

(globalThis as { window?: unknown }).window ??= { innerWidth: 1280, innerHeight: 800, setTimeout, clearTimeout };
const { useWorkspace, deskBoardOf } = await import('./store');
const { clearHistory } = await import('./history');
const { snapshotBoard } = await import('./desks');

const ws = () => useWorkspace.getState();
const types = (w: Record<string, { type: string }>) => Object.values(w).map((x) => x.type).sort();

beforeEach(() => {
  useWorkspace.setState({ windows: {}, zTop: 10, stickers: [], strokes: [], recentlyClosed: [], inSandbox: false, parked: null });
  clearHistory();
});

describe('the Physics Sandbox has its own board', () => {
  it('opening it goes in, and the desk waits, untouched, until you come back', () => {
    const calc = ws().openWindow('calculator');
    const id = ws().openWindow('simulation');
    expect(ws().inSandbox).toBe(true);
    expect(types(ws().windows)).toEqual(['simulation']);
    expect(Object.keys(deskBoardOf(ws()).windows)).toEqual([calc]);
    expect(Object.keys(snapshotBoard().windows)).toEqual([calc]);
    ws().leaveSandbox();
    expect(ws().inSandbox).toBe(false);
    expect(Object.keys(ws().windows)).toEqual([calc]);
    // Coming back finds the same sandbox.
    expect(ws().enterSandbox()).toBe(id);
  });

  it('keeps what it had between visits', () => {
    const id = ws().enterSandbox();
    ws().updateData(id, { follow: false, setup: { v: 1, world: {}, els: [] } });
    ws().leaveSandbox();
    ws().enterSandbox({ follow: true });
    expect(ws().windows[id].data).toMatchObject({ follow: true, setup: { v: 1 } });
  });

  it('there is only one: opening it again from inside gives the same one', () => {
    const id = ws().enterSandbox();
    expect(ws().openWindow('simulation')).toBe(id);
    expect(types(ws().windows)).toEqual(['simulation']);
  });

  it('a desk tool opened from inside goes back to the desk and opens there', () => {
    const calc = ws().openWindow('calculator');
    ws().enterSandbox();
    const custom = ws().openWindow('customize');
    expect(ws().inSandbox).toBe(false);
    expect(Object.keys(ws().windows).sort()).toEqual([calc, custom].sort());
  });

  it('moves old sandbox windows off the desk: the newest becomes the sandbox, without its old links', () => {
    useWorkspace.setState({
      windows: {
        old: { id: 'old', type: 'simulation', x: 0, y: 0, w: 500, h: 400, z: 11, minimized: false, maximized: false, data: { setup: { v: 1, world: {}, els: [], starter: { id: 'fall', params: {} } }, links: ['k1'] } },
        k1: { id: 'k1', type: 'calculator', x: 0, y: 0, w: 300, h: 400, z: 12, minimized: false, maximized: false, data: { links: ['old'] } },
      },
    });
    ws().adoptSandboxes();
    expect(types(ws().windows)).toEqual(['calculator']);
    const id = ws().enterSandbox();
    expect(id).toBe('old');
    expect(ws().windows.old.data).toMatchObject({ setup: { starter: { id: 'fall' } } });
    expect(ws().windows.old.data.links).toBeUndefined();
  });

  it('a desk loaded while in the sandbox (sync, or another desk) waits with the desk', () => {
    ws().enterSandbox();
    ws().loadBoard({ windows: { g: { id: 'g', type: 'graph', x: 0, y: 0, w: 400, h: 300, z: 11, minimized: false, maximized: false, data: {} } }, zTop: 11, strokes: [], stickers: [], mode: 'cheat' }, 'desk-2');
    expect(types(ws().windows)).toEqual(['simulation']);
    expect(ws().deskId).toBe('desk-2');
    ws().leaveSandbox();
    expect(types(ws().windows)).toEqual(['graph']);
  });
});
