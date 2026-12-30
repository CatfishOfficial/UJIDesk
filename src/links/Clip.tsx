import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { create } from 'zustand';
import { ClipboardPaste } from 'lucide-react';
import { ResultMark } from '../components/ui/Smooth';
import { currentScale } from '../state/scale';
import { useUI } from '../state/ui';
import { isPracticeRunning, useWorkspace } from '../state/store';
import { heldBy, targetOf, type Held, type Target } from './grab';
import { canGrab, readGrab } from './grabText';

/**
 * Copying a value and putting it back in. A click on an answer copies it, and
 * for a minute after, a box you click into offers it, already in that box's
 * unit. Only what was copied here is known: the clipboard itself is never read.
 */
interface Clip {
  recent: { held: Held; text: string; at: number } | null;
  /** The offer goes away once it's been used. Ctrl+V keeps working. */
  used: boolean;
  tag: { text: string; x: number; y: number; id: number } | null;
}
const useClip = create<Clip>()(() => ({ recent: null, used: false, tag: null }));
const RECENT_MS = 60_000;

/** Copies a value, and says so right where it was clicked. */
export async function copyHeld(held: Held, el: Element) {
  const r = el.getClientRects()[0] ?? el.getBoundingClientRect();
  try {
    await navigator.clipboard.writeText(held.say);
  } catch {
    useUI.getState().toast('Couldn’t reach the clipboard. Select and copy it by hand.');
    return;
  }
  const s = currentScale();
  const at = Date.now();
  useClip.setState({ recent: { held, text: held.say, at }, used: false, tag: { text: held.say, x: (r.left + r.width / 2) / s, y: r.top / s, id: at } });
}

/** "✓ Copied", over the value for a moment. */
export function CopiedTag() {
  const tag = useClip((c) => c.tag);
  useEffect(() => {
    if (!tag) return;
    const t = window.setTimeout(() => useClip.setState({ tag: null }), 1300);
    return () => window.clearTimeout(t);
  }, [tag]);
  return (
    <div className="copied-tag-spot" role="status" style={tag ? { left: Math.max(56, tag.x), top: Math.max(30, tag.y) } : undefined}>
      {tag && (
        <span key={tag.id} className="copied-tag">
          <ResultMark ok label="Copied" />
          <span className="sr-only"> {tag.text}</span>
        </span>
      )}
    </div>
  );
}

const boxOf = (t: EventTarget | null) => {
  const el = t instanceof HTMLInputElement && /^(text|number)$/.test(t.type) ? t : t instanceof HTMLTextAreaElement && t.classList.contains('mf-input') ? t : null;
  return el && !el.readOnly && !el.disabled && !el.closest('[data-no-paste]') ? el : null;
};
const fitting = (el: Element | null, held: Held): Target | null => {
  const t = targetOf(el, held, null, null);
  return t && 'drop' in t ? t : null;
};

/** The little offer by a box: what was just copied, ready to go in. */
export function PasteChip() {
  const { recent, used } = useClip();
  const [box, setBox] = useState<HTMLElement | null>(null);
  const [typed, setTyped] = useState(false);
  const chip = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const enter = (e: FocusEvent) => {
      setBox(boxOf(e.target));
      setTyped(false);
    };
    const leave = () => setBox(null);
    const type = (e: Event) => e.isTrusted && setTyped(true);
    /** Anything copied by hand counts too, if it's a number. Anything else means the last value isn't on the clipboard any more. */
    const copied = (e: ClipboardEvent) => {
      const el = e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement ? e.target : null;
      const text = (el ? el.value.slice(el.selectionStart ?? 0, el.selectionEnd ?? 0) : (window.getSelection()?.toString() ?? '')).trim();
      const r = text && text.length < 40 && !text.includes('\n') ? readGrab(text) : null;
      const from = (e.target as Element | null)?.closest?.<HTMLElement>('[data-window-id]')?.dataset.windowId ?? '';
      const held: Held | null = r?.value === undefined ? null : { say: r.say, name: r.name, sent: { offer: { key: 'copy', label: r.name ?? 'Copied', symbol: r.name, value: r.value, unit: r.unit, from, title: '' }, say: r.say, follows: false } };
      useClip.setState({ recent: held && { held, text, at: Date.now() }, used: false });
    };
    /** Ctrl+V of a value puts it in the box's own unit: 72 km/h goes in as 20 where the box says m/s. */
    const paste = (e: ClipboardEvent) => {
      const { recent } = useClip.getState();
      const el = boxOf(e.target);
      if (!recent || !el || e.clipboardData?.getData('text/plain').trim() !== recent.text) return;
      const whole = !el.value.trim() || (el.selectionStart === 0 && el.selectionEnd === el.value.length);
      const t = fitting(el, recent.held);
      if (!t || (!whole && t.id !== 'plain')) return;
      if (!t.drop(false)) return;
      e.preventDefault();
      e.stopPropagation();
      useClip.setState({ used: true });
    };
    document.addEventListener('focusin', enter);
    document.addEventListener('focusout', leave);
    document.addEventListener('input', type, true);
    document.addEventListener('copy', copied);
    document.addEventListener('cut', copied, true);
    document.addEventListener('paste', paste, true);
    return () => {
      document.removeEventListener('focusin', enter);
      document.removeEventListener('focusout', leave);
      document.removeEventListener('input', type, true);
      document.removeEventListener('copy', copied);
      document.removeEventListener('cut', copied, true);
      document.removeEventListener('paste', paste, true);
    };
  }, []);

  const [, tick] = useState(0);
  useEffect(() => {
    if (!recent) return;
    setTyped(false);
    const t = window.setTimeout(() => tick((n) => n + 1), Math.max(0, recent.at + RECENT_MS - Date.now()) + 50);
    return () => window.clearTimeout(t);
  }, [recent]);

  const fresh = recent && !used && !typed && Date.now() - recent.at < RECENT_MS;
  const t = box && fresh && canGrab(readGrab(recent.held.say)) && !isPracticeRunning(useWorkspace.getState().windows) ? fitting(box, recent.held) : null;
  const show = !!t && !(box instanceof HTMLInputElement && box.value.trim() === t.say);
  // It stays with the box while the window is moved or scrolled.
  useLayoutEffect(() => {
    if (!show || !t) return;
    let frame = 0;
    const place = () => {
      frame = requestAnimationFrame(place);
      const el = chip.current;
      if (!el || !t.el.isConnected) return;
      const s = currentScale();
      const r = t.el.getBoundingClientRect();
      // Under the box, or over it when linked values are already offered there.
      const taken = t.el.closest('.num-field, .eq-field, .fig-in')?.querySelector('.link-chips, .link-chip');
      const y = taken ? r.top / s - el.offsetHeight - 5 : r.bottom / s + 5;
      el.style.transform = `translate(${Math.max(6, Math.min(r.left / s, window.innerWidth / s - el.offsetWidth - 6)).toFixed(1)}px, ${y.toFixed(1)}px)`;
    };
    place();
    return () => cancelAnimationFrame(frame);
  }, [show, t?.el]);

  if (!show || !t) return null;
  return (
    <button
      ref={chip}
      type="button"
      className="paste-chip"
      tabIndex={-1}
      // The keyboard stays in the box.
      onMouseDown={(e) => e.preventDefault()}
      onPointerDown={(e) => e.stopPropagation()}
      onClick={() => {
        if (t.drop(false)) useClip.setState({ used: true });
      }}
      aria-label={`Paste ${t.say}`}
    >
      <ClipboardPaste size={13} aria-hidden="true" />
      <span>{t.say.replace(/^-/, '−')}</span>
    </button>
  );
}

/** For a button with its own look that copies a marked value (a scratchpad result's card). */
export const copySay = (say: string, el: Element) => {
  const r = readGrab(say);
  const marked = el instanceof HTMLElement ? heldBy(el) : null;
  void copyHeld(marked ?? { say, name: r.name, sent: r.value === undefined ? null : { offer: { key: 'copy', label: 'Copied', value: r.value, unit: r.unit, from: '', title: '' }, say, follows: false } }, el);
};
