import { useUI } from './ui';
import { redo, redoEntry, undo, undoEntry, type Entry, type Selector } from './history';

/**
 * Ctrl+Z / Ctrl+Y for the whole app. Undo works on what has focus: in Draw mode
 * the board's ink; with a window focused, that window (its content and its own
 * moves), falling back to the desk; otherwise the desk.
 */
export function currentSelector(): Selector {
  const ui = useUI.getState();
  if (ui.drawMode) return { ink: true };
  // A selected sticker means the desk has the keyboard, even if a window kept focus.
  return { win: ui.selectedSticker ? null : ui.focusedId };
}

const TEXT_INPUT = /^(text|search|email|url|tel|password|number|)$/;

/**
 * Text boxes keep the browser's own undo (it knows about the caret and selections).
 * The graph's math field (a hidden textarea whose typing goes through the app) and
 * boxes marked data-app-undo (the calculator display, mostly filled by its keys) use the app's.
 */
export function hasOwnUndo(el: Element | null): boolean {
  if (!el || !(el instanceof HTMLElement)) return false;
  if (el.closest('.mf-input, [data-app-undo]')) return false;
  if (el.isContentEditable) return true;
  // A read-only box has nothing of its own to undo (the scratchpad's text while sketching), so the app's undo runs.
  if (el instanceof HTMLTextAreaElement) return !el.readOnly;
  if (el instanceof HTMLInputElement) return TEXT_INPUT.test(el.type) && !el.readOnly;
  return false;
}

const lower = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

/** Says what happened when it isn't right in front of you (the desk, not a window's own content). */
function announce(e: Entry, dir: 'undo' | 'redo') {
  if (e.lane.startsWith('win:')) return;
  if (e.lane === 'ink' && useUI.getState().drawMode) return;
  const back = dir === 'undo' ? { label: 'Redo', run: () => redoEntry(e.id) } : { label: 'Undo', run: () => undoEntry(e.id) };
  useUI.getState().toast(`${dir === 'undo' ? 'Undone' : 'Redone'}: ${lower(e.label)}.`, back, 'undo');
}

export function runUndo(dir: 'undo' | 'redo', sel: Selector = currentSelector()): Entry | undefined {
  const e = dir === 'undo' ? undo(sel) : redo(sel);
  if (e) announce(e, dir);
  else useUI.getState().toast(dir === 'undo' ? 'Nothing to undo.' : 'Nothing to redo.', undefined, 'undo');
  return e;
}

/** The keydown half: returns true when it handled the key. */
export function handleUndoKey(e: KeyboardEvent): boolean {
  if (e.defaultPrevented || e.altKey || !(e.ctrlKey || e.metaKey)) return false;
  const k = e.key.toLowerCase();
  const dir = k === 'z' ? (e.shiftKey ? 'redo' : 'undo') : k === 'y' && !e.shiftKey ? 'redo' : null;
  if (!dir) return false;
  if (hasOwnUndo(e.target as Element) || hasOwnUndo(document.activeElement)) return false;
  e.preventDefault();
  runUndo(dir);
  return true;
}
