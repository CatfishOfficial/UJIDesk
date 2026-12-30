import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// Window placement reads the screen size; a plain object is enough here.
(globalThis as { window?: unknown }).window ??= { innerWidth: 1280, innerHeight: 800, setTimeout, clearTimeout };
import type { Lane } from './history';
const { useWorkspace } = await import('./store');
const { useUI } = await import('./ui');
const history = await import('./history');
const { clearHistory, lastId, peekUndo, record, redo, seal, undo, undoEntry } = history;

const ws = () => useWorkspace.getState();
const win = (id: string) => ws().windows[id];

beforeEach(() => {
  useWorkspace.setState({ windows: {}, zTop: 10, stickers: [], strokes: [], recentlyClosed: [] });
  useUI.setState({ focusedId: null, selectedSticker: null, drawMode: false, toasts: [] });
  clearHistory();
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-12-02T09:00:00Z'));
});
afterEach(() => vi.useRealTimers());

const later = (ms = 5000) => vi.setSystemTime(Date.now() + ms);

describe('the history itself', () => {
  const counter = () => {
    let n = 0;
    const step = (lane: Lane, by = 1, merge?: string) => {
      n += by;
      record({ lane, label: 'add', merge, undo: () => (n -= by), redo: () => (n += by) });
    };
    return { step, get: () => n };
  };

  it('undoes and redoes in order', () => {
    const c = counter();
    c.step('desk', 1);
    later();
    c.step('desk', 10);
    expect(c.get()).toBe(11);
    undo({});
    expect(c.get()).toBe(1);
    undo({});
    expect(c.get()).toBe(0);
    expect(undo({})).toBeUndefined();
    redo({});
    redo({});
    expect(c.get()).toBe(11);
  });

  it('a new step forgets what could be redone in its lane', () => {
    const c = counter();
    c.step('desk', 1);
    undo({});
    later();
    c.step('desk', 5);
    expect(redo({})).toBeUndefined();
    expect(c.get()).toBe(5);
  });

  it('folds steps with the same merge key made moments apart, not ones far apart', () => {
    // Steps restore values (like window data does), so a folded step goes back to the first one's start.
    let text = '';
    const type = (next: string) => {
      const was = text;
      text = next;
      record({ lane: 'win:a', label: 'type', merge: 'typing', undo: () => (text = was), redo: () => (text = next) });
    };
    type('h');
    later(300);
    type('hi');
    later(300);
    type('hi!');
    later(5000);
    type('hi! bye');
    undo({ win: 'a' });
    expect(text).toBe('hi!');
    undo({ win: 'a' });
    expect(text).toBe('');
    redo({ win: 'a' });
    expect(text).toBe('hi!');
  });

  it('seal stops the next step from folding in', () => {
    const c = counter();
    c.step('win:a', 1, 'k');
    seal();
    c.step('win:a', 1, 'k');
    undo({ win: 'a' });
    expect(c.get()).toBe(1);
  });

  it('a focused window undoes its own steps first, then the desk', () => {
    const c = counter();
    c.step('win:a', 1);
    later();
    c.step('desk', 100);
    later();
    c.step('win:b', 1000);
    undo({ win: 'a' });
    expect(c.get()).toBe(1100);
    // Nothing left in a: falls back to the desk, never to another window.
    undo({ win: 'a' });
    expect(c.get()).toBe(1000);
    expect(undo({ win: 'a' })).toBeUndefined();
    // The desk alone never reaches into a window.
    expect(undo({})).toBeUndefined();
    undo({ win: 'b' });
    expect(c.get()).toBe(0);
  });

  it('desk steps about a window count as that window’s when it has focus', () => {
    const c = counter();
    c.step('win:a', 1);
    later();
    record({ lane: 'desk', about: 'a', label: 'move', undo: () => {}, redo: () => {} });
    expect(peekUndo({ win: 'a' })?.label).toBe('move');
    expect(peekUndo({ win: 'a', contentOnly: true })?.label).toBe('add');
  });

  it('skips steps that no longer apply, and keeps them', () => {
    let alive = false;
    let n = 0;
    record({ lane: 'desk', label: 'x', undo: () => n--, redo: () => n++, ok: () => alive });
    expect(undo({})).toBeUndefined();
    alive = true;
    expect(undo({})).toBeDefined();
    expect(n).toBe(-1);
  });

  it('undoEntry undoes one particular step, once', () => {
    const c = counter();
    c.step('desk', 1);
    const id = lastId();
    later();
    c.step('desk', 10);
    expect(undoEntry(id)).toBe(true);
    expect(c.get()).toBe(10);
    expect(undoEntry(id)).toBe(false);
  });

  it('ink has its own lane for Draw mode', () => {
    const c = counter();
    c.step('ink', 1);
    later();
    c.step('desk', 10);
    undo({ ink: true });
    expect(c.get()).toBe(10);
  });
});

describe('window placement', () => {
  it('moving and resizing undo and redo', () => {
    const id = ws().openWindow('calculator');
    const start = { x: win(id).x, y: win(id).y, w: win(id).w };
    later();
    ws().setRect(id, { x: 300, y: 200 });
    later();
    ws().setRect(id, { w: start.w + 100 });
    undo({ win: id });
    expect(win(id).w).toBe(start.w);
    expect([win(id).x, win(id).y]).toEqual([300, 200]);
    undo({ win: id });
    expect([win(id).x, win(id).y]).toEqual([start.x, start.y]);
    redo({ win: id });
    expect([win(id).x, win(id).y]).toEqual([300, 200]);
  });

  it('a run of arrow-key nudges undoes as one step; a silent resize is not a step', () => {
    const id = ws().openWindow('calculator');
    const x0 = win(id).x;
    later();
    for (let i = 0; i < 5; i++) ws().setRect(id, { x: win(id).x + 16 }, { merge: true });
    ws().setRect(id, { h: 700 }, { silent: true });
    expect(win(id).x).toBe(x0 + 80);
    undo({ win: id });
    expect(win(id).x).toBe(x0);
    expect(win(id).h).toBe(700);
  });

  it('opening a window undoes by taking it away (not into the closed list)', () => {
    const id = ws().openWindow('sticky');
    expect(win(id)).toBeDefined();
    undo({ win: id });
    expect(win(id)).toBeUndefined();
    expect(ws().recentlyClosed).toHaveLength(0);
    expect(useUI.getState().focusedId).toBeNull();
    redo({});
    expect(win(id)).toBeDefined();
  });

  it('closing a window undoes with its content and its stickers', () => {
    const id = ws().openWindow('sticky');
    ws().updateData(id, { text: 'remember the milk' });
    const sticker = ws().placeSticker('matcha', undefined, { winId: id, local: { x: 20, y: 20 } });
    later();
    ws().closeWindow(id);
    expect(win(id)).toBeUndefined();
    undo({});
    expect(win(id).data.text).toBe('remember the milk');
    expect(ws().stickers.some((k) => k.id === sticker)).toBe(true);
    expect(ws().recentlyClosed.some((w) => w.id === id)).toBe(false);
    redo({});
    expect(win(id)).toBeUndefined();
  });

  it('closing a Challenge is final', () => {
    const id = ws().openWindow('challenge');
    later();
    ws().closeWindow(id);
    expect(peekUndo({})?.label).not.toBe('Closed Challenge');
  });

  it('minimize, restore and maximize undo', () => {
    const id = ws().openWindow('calculator');
    later();
    ws().minimize(id);
    undo({});
    expect(win(id).minimized).toBe(false);
    later();
    ws().toggleMaximize(id);
    undo({ win: id });
    expect(win(id).maximized).toBe(false);
  });

  it('tidy up undoes in one step', () => {
    const a = ws().openWindow('calculator', { at: { x: 900, y: 500 } });
    const b = ws().openWindow('sticky', { at: { x: 600, y: 300 } });
    const before = [win(a).x, win(a).y, win(b).x, win(b).y];
    later();
    ws().tidyUp();
    expect([win(a).x, win(a).y, win(b).x, win(b).y]).not.toEqual(before);
    undo({});
    expect([win(a).x, win(a).y, win(b).x, win(b).y]).toEqual(before);
  });
});

describe('what’s inside windows', () => {
  it('typing undoes a burst at a time', () => {
    const id = ws().openWindow('sticky');
    later();
    ws().updateData(id, { text: 'h' });
    later(200);
    ws().updateData(id, { text: 'hi' });
    later(5000);
    ws().updateData(id, { text: 'hi there' });
    undo({ win: id });
    expect(win(id).data.text).toBe('hi');
    undo({ win: id });
    expect(win(id).data.text).toBe('');
    redo({ win: id });
    expect(win(id).data.text).toBe('hi');
  });

  it('undo only touches the fields that changed', () => {
    const id = ws().openWindow('sticky');
    later();
    ws().updateData(id, { text: 'a' });
    later();
    ws().updateData(id, { color: 'pink' });
    undo({ win: id, contentOnly: true });
    undo({ win: id, contentOnly: true });
    expect(win(id).data.text).toBe('');
    expect(win(id).data.color).not.toBe('pink');
  });

  it('bookkeeping and games are not undo steps', () => {
    const id = ws().openWindow('timer');
    later();
    ws().updateData(id, { startedAt: 123 }, { record: false });
    expect(peekUndo({ win: id, contentOnly: true })).toBeUndefined();
    const ship = ws().openWindow('tripOnDaShip');
    ws().updateData(ship, { phase: 'trip' });
    expect(peekUndo({ win: ship, contentOnly: true })).toBeUndefined();
  });

  it('a change that changes nothing is not a step', () => {
    const id = ws().openWindow('sticky');
    ws().updateData(id, { text: '' });
    expect(peekUndo({ win: id, contentOnly: true })).toBeUndefined();
  });

  it('steps wait while their window is closed, and work again once it is back', () => {
    const id = ws().openWindow('sticky');
    later();
    ws().updateData(id, { text: 'kept' });
    later();
    ws().closeWindow(id);
    ws().reopenClosed(id);
    useUI.setState({ focusedId: id });
    // Newest first: the reopen, then the typing.
    undo({ win: id });
    expect(win(id)).toBeUndefined();
    ws().reopenClosed(id);
    undo({ win: id, contentOnly: true });
    expect(win(id).data.text).toBe('');
  });
});

describe('stickers, ink and clearing', () => {
  it('placing, moving and peeling stickers undo', () => {
    const id = ws().placeSticker('matcha', { x: 100, y: 100 });
    later();
    const x0 = ws().stickers[0].x;
    ws().updateSticker(id, { x: x0 + 50 });
    later();
    ws().removeSticker(id);
    expect(ws().stickers).toHaveLength(0);
    undo({});
    expect(ws().stickers[0].x).toBe(x0 + 50);
    undo({});
    expect(ws().stickers[0].x).toBe(x0);
    undo({});
    expect(ws().stickers).toHaveLength(0);
  });

  it('the peel-off toast’s Undo puts the sticker back where it was in the stack', () => {
    const a = ws().placeSticker('matcha', { x: 100, y: 100 });
    ws().placeSticker('bass', { x: 300, y: 100 });
    later();
    ws().removeSticker(a);
    useUI.getState().toasts.at(-1)!.action!.run();
    expect(ws().stickers[0].id).toBe(a);
  });

  it('board ink undoes stroke by stroke', () => {
    const s1 = { id: 's1', tool: 'pen' as const, color: 'graphite', size: 3, pts: [0, 0, 0.5] };
    const s2 = { ...s1, id: 's2' };
    ws().setStrokes([s1]);
    ws().setStrokes([s1, s2]);
    undo({ ink: true });
    expect(ws().strokes.map((s) => s.id)).toEqual(['s1']);
    redo({ ink: true });
    expect(ws().strokes).toHaveLength(2);
  });

  it('clearing the desk undoes; resetting progress or everything does not', () => {
    const id = ws().openWindow('sticky');
    ws().updateData(id, { text: 'note' });
    later();
    const step = ws().reset('windows');
    expect(ws().windows).toEqual({});
    expect(undoEntry(step)).toBe(true);
    expect(win(id).data.text).toBe('note');
    expect(ws().reset('progress')).toBeNull();
    expect(ws().reset('everything')).toBeNull();
    expect(peekUndo({})).toBeUndefined();
  });

  it('loading another desk forgets the old one’s steps', () => {
    ws().openWindow('sticky');
    ws().loadBoard({ windows: {}, zTop: 10, strokes: [], stickers: [], mode: 'cheat' }, null);
    expect(peekUndo({})).toBeUndefined();
  });
});

describe('text and the marks in it', () => {
  it('go back together, even when something moved them quietly in between', () => {
    const id = ws().openWindow('scratchpad', {})!;
    const marks = (at: number) => [{ at, text: 'x' }];
    ws().updateData(id, { text: 'a x', tokens: marks(2) }, { whole: true, merge: false });
    later();
    ws().updateData(id, { text: 'a x!', tokens: marks(2) }, { whole: true, merge: false });
    ws().updateData(id, { text: 'long x!', tokens: marks(5) }, { record: false });
    undo({ win: id });
    expect(win(id).data).toMatchObject({ text: 'a x', tokens: marks(2) });
    redo({ win: id });
    expect(win(id).data).toMatchObject({ text: 'a x!', tokens: marks(2) });
  });
});
