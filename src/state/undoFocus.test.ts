import { describe, expect, it } from 'vitest';

// Messages (toasts) schedule timers, and windows are placed in a viewport.
(globalThis as { window?: unknown }).window ??= { innerWidth: 1280, innerHeight: 800, setTimeout, clearTimeout };

const { useWorkspace } = await import('./store');
const { useUI } = await import('./ui');
const { clearHistory } = await import('./history');
const { currentSelector, hasOwnUndo, runUndo } = await import('./undo');

const stroke = (id: string) => ({ id, color: 'graphite', pts: [0, 0, 0.5, 10, 10, 0.5] });

describe('Ctrl+Z in a window after touching a sticker', () => {
  it('undoes the window’s last stroke, not something on the desk', () => {
    clearHistory();
    const ws = useWorkspace.getState();
    ws.openWindow('scratchpad');
    const pad = Object.values(useWorkspace.getState().windows).find((w) => w.type === 'scratchpad')!;
    // A sticker was selected earlier; windows sit outside the board, so clicking one never cleared it.
    useUI.getState().selectSticker('some-sticker');
    useWorkspace.getState().focusWindow(pad.id);
    useWorkspace.getState().updateData(pad.id, { strokes: [stroke('a')] }, { merge: false });
    useWorkspace.getState().updateData(pad.id, { strokes: [stroke('a'), stroke('b')] }, { merge: false });

    expect(useUI.getState().selectedSticker).toBeNull();
    expect(currentSelector()).toEqual({ win: pad.id });
    runUndo('undo');
    expect((useWorkspace.getState().windows[pad.id].data.strokes as { id: string }[]).map((s) => s.id)).toEqual(['a']);
    runUndo('redo');
    expect((useWorkspace.getState().windows[pad.id].data.strokes as { id: string }[]).map((s) => s.id)).toEqual(['a', 'b']);
  });
});

describe('which boxes keep the browser’s own undo', () => {
  // Just enough of the DOM's element classes for hasOwnUndo.
  class El {
    isContentEditable = false;
    closest() {
      return null;
    }
  }
  class TextArea extends El {
    readOnly = false;
  }
  class Input extends El {
    readOnly = false;
    type = 'text';
  }
  const g = globalThis as Record<string, unknown>;
  g.HTMLElement = El;
  g.HTMLTextAreaElement = TextArea;
  g.HTMLInputElement = Input;

  it('a box you can type in keeps its own; a read-only one hands Ctrl+Z to the app', () => {
    const pad = new TextArea();
    expect(hasOwnUndo(pad as never)).toBe(true);
    // The scratchpad's text while sketching: read-only, so Ctrl+Z undoes the ink.
    pad.readOnly = true;
    expect(hasOwnUndo(pad as never)).toBe(false);
    const box = new Input();
    expect(hasOwnUndo(box as never)).toBe(true);
    box.readOnly = true;
    expect(hasOwnUndo(box as never)).toBe(false);
    // The page itself (a plain element) never has its own.
    expect(hasOwnUndo(new El() as never)).toBe(false);
  });
});
