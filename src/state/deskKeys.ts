import { isPracticeRunning, useWorkspace } from './store';
import { useUI } from './ui';

/**
 * Typing on the bare desk starts a problem: the backpack opens with what was
 * typed (or pasted) in its box. A photo pasted or dropped there opens the photo
 * reader. Only when nothing else could want the keys: no box, window, sticker,
 * menu or drawing is in use.
 */
function deskIsFree(): boolean {
  const at = document.activeElement;
  if (at && at !== document.body) return false;
  const ui = useUI.getState();
  if (ui.backpackOpen || ui.drawMode || ui.selectedSticker) return false;
  const { windows } = useWorkspace.getState();
  const front = ui.focusedId ? windows[ui.focusedId] : undefined;
  if (front && !front.minimized) return false;
  return !isPracticeRunning(windows) && !document.querySelector('[role="dialog"], [role="menu"]');
}

/** Whether a key press starts a problem. The caller has already ruled out the desk's own shortcuts. */
export const startsProblem = (e: Pick<KeyboardEvent, 'key' | 'ctrlKey' | 'metaKey' | 'altKey' | 'isComposing' | 'defaultPrevented'>) =>
  !e.defaultPrevented && !e.isComposing && !e.ctrlKey && !e.metaKey && !e.altKey && e.key.length === 1 && e.key.trim() !== '';

export function deskKey(e: KeyboardEvent): boolean {
  if (!startsProblem(e) || !deskIsFree()) return false;
  e.preventDefault();
  // "/" is how a lot of sites open their search box, so it opens this one empty.
  useUI.getState().startTyping(e.key === '/' ? '' : e.key);
  return true;
}

/** Pasted text as one line: a system copied on two lines keeps both equations. */
export const oneLine = (text: string) =>
  text
    .trim()
    .split(/\s*\n\s*/)
    .filter(Boolean)
    .reduce((a, b) => (a && !/[,;:.?]$/.test(a) && /=/.test(a) && /=/.test(b) ? `${a}, ${b}` : a ? `${a} ${b}` : b), '')
    .slice(0, 600);

export const imageIn = (files: FileList | undefined | null) => [...(files ?? [])].find((f) => f.type.startsWith('image/'));

function onPaste(e: ClipboardEvent) {
  if (e.defaultPrevented || !deskIsFree()) return;
  const image = imageIn(e.clipboardData?.files);
  if (image) {
    e.preventDefault();
    useUI.getState().importImage(URL.createObjectURL(image));
    return;
  }
  const text = oneLine(e.clipboardData?.getData('text/plain') ?? '');
  if (!text) return;
  e.preventDefault();
  useUI.getState().startTyping(text);
}

/** A file let go over the page would make the browser leave UJI to show it. A photo opens the reader; anything else does nothing. */
const hasFiles = (e: DragEvent) => !!e.dataTransfer?.types.includes('Files');
function onDragOver(e: DragEvent) {
  if (!hasFiles(e) || e.defaultPrevented) return;
  e.preventDefault();
  if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
}
function onDrop(e: DragEvent) {
  if (!hasFiles(e) || e.defaultPrevented) return;
  e.preventDefault();
  const image = imageIn(e.dataTransfer?.files);
  const ui = useUI.getState();
  if (!image) return ui.toast('UJI reads photos and screenshots. That file isn’t one.');
  if (isPracticeRunning(useWorkspace.getState().windows)) return ui.toast('Solvers are paused while a practice set is going.');
  ui.importImage(URL.createObjectURL(image));
}

/** Paste and drop for the whole page. Returns what stops it. */
export function listenOnDesk(): () => void {
  document.addEventListener('paste', onPaste);
  window.addEventListener('dragover', onDragOver);
  window.addEventListener('drop', onDrop);
  return () => {
    document.removeEventListener('paste', onPaste);
    window.removeEventListener('dragover', onDragOver);
    window.removeEventListener('drop', onDrop);
  };
}
