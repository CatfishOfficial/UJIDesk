import { useWorkspace } from '../state/store';
import { useFeed } from './feed';
import { sourcesOf } from './links';
import { ansText, isOnce } from './linkedNames';

/**
 * "ans" in any box puts in a linked calculator's last answer. Other linked
 * names stay tied to where they came from; this one is a number the moment
 * it's in, and all that shows is the box lighting up and fading.
 *
 * One listener on the page covers every text box in every linked window, so
 * a new tool gets it without doing anything.
 */

/** The last answer of a calculator linked to the window this is in, as text. */
export function ansFor(el: Element): string | null {
  const id = el.closest<HTMLElement>('[data-window-id]')?.dataset.windowId;
  if (!id) return null;
  const { feeds } = useFeed.getState();
  const found = sourcesOf(id, useWorkspace.getState().windows)
    .flatMap((p) => (feeds[p] ? feeds[p].quantities.filter(isOnce).map((q) => ({ q, at: feeds[p].at })) : []))
    .sort((a, b) => b.at - a.at)[0];
  return found ? ansText(found.q.value) : null;
}

/** Where "ans" starts, when it's a whole word that ends at the caret. */
export function ansAt(text: string, caret: number): number | null {
  if (/[\p{L}_]/u.test(text[caret] ?? '')) return null;
  const m = /(?<![\p{L}_\\])ans$/iu.exec(text.slice(0, caret));
  return m ? m.index : null;
}

/**
 * The text with [start, end) turned into a number, with brackets where it would
 * read wrong without them: 2ans is 2(5), 3 − ans is 3 − (−2), and ans² is (−2)².
 * `typing` is the character about to follow it.
 */
export function withAns(text: string, start: number, end: number, ans: string, typing = ''): { text: string; put: string; caret: number } {
  const [before, after] = [text.slice(0, start).trimEnd(), (typing + text.slice(end)).trimStart()];
  const wrap = /[\d.)]$/.test(text.slice(0, start)) || /^[\d.(]/.test(typing + text.slice(end)) || (/^-|e/.test(ans) && (/[-+−*×·/÷^)\d]$/.test(before) || /^\^/.test(after)));
  const put = wrap ? `(${ans})` : ans;
  return { text: text.slice(0, start) + put + text.slice(end), put, caret: start + put.length };
}

type Box = HTMLInputElement | HTMLTextAreaElement;
/** What a page of writing hears, to light up just the number instead of the whole page. */
export const ANS_EVENT = 'uji:ans';

/** The accent comes up on a box and fades: it came from a link, and that's all. */
export function lightUp(el: Element | null | undefined) {
  if (!el) return;
  el.classList.remove('is-ans');
  void (el as HTMLElement).offsetWidth; // start over if it's still fading
  el.classList.add('is-ans');
  window.setTimeout(() => el.classList.remove('is-ans'), 1500);
}

/** Puts an answer in place of [start, end) in a box, as if it had been typed. */
export function putAns(el: Box, start: number, end: number, ans: string, typing = '') {
  const next = withAns(el.value, start, end, ans, typing);
  // React only notices a value set through the element's own setter.
  const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, 'value')!.set!.call(el, next.text);
  el.setSelectionRange(next.caret, next.caret);
  el.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertReplacementText', data: next.put }));
  if (el.dispatchEvent(new CustomEvent(ANS_EVENT, { bubbles: true, cancelable: true, detail: { at: start, text: next.put } }))) lightUp(el);
}

const isBox = (t: EventTarget | null): t is Box =>
  (t instanceof HTMLTextAreaElement || (t instanceof HTMLInputElement && /^(text|search|tel|)$/.test(t.type))) && !t.readOnly && !t.disabled && !t.closest('.pad-code');
/** Notes, where "ans: 12" is just writing: only Enter, Space or Tab turns the word into the number. */
const isPage = (el: Box) => el instanceof HTMLTextAreaElement && !el.classList.contains('formula-lines');

/** Turns the "ans" at the caret into the number. False when there isn't one, or nothing to put in. */
function take(el: Box, typing = ''): boolean {
  const caret = el.selectionStart;
  if (caret === null || caret !== el.selectionEnd) return false;
  const start = ansAt(el.value, caret);
  // "{ans" on a scratchpad is still being typed: brackets do their own thing.
  if (el.classList.contains('pad-text') && /(?<!\\)[[{][^\]}\n]*$/.test(el.value.slice(0, caret))) return false;
  const ans = start === null ? null : ansFor(el);
  if (start === null || ans === null) return false;
  putAns(el, start, caret, ans, typing);
  return true;
}

/** Listens on the whole page. Enter or Space puts it in; so does going on with the math (ans + 2) or leaving the box. */
export function listenForAns(): () => void {
  const key = (e: KeyboardEvent) => {
    if (!isBox(e.target) || e.isComposing || e.ctrlKey || e.metaKey || e.altKey) return;
    const go = e.key === 'Enter' || e.key === 'Tab';
    if (!go && ((isPage(e.target) && e.key !== ' ') || e.key.length !== 1 || /[\p{L}_]/u.test(e.key))) return;
    if (!take(e.target, go ? '' : e.key)) return;
    // This Enter was for "ans". The next one solves. Tab still moves on from a box.
    if (e.key === 'Enter' || (go && isPage(e.target))) {
      e.preventDefault();
      e.stopPropagation();
    }
  };
  const leave = (e: FocusEvent) => {
    if (isBox(e.target) && !isPage(e.target)) take(e.target);
  };
  document.addEventListener('keydown', key, true);
  document.addEventListener('focusout', leave, true);
  return () => {
    document.removeEventListener('keydown', key, true);
    document.removeEventListener('focusout', leave, true);
  };
}
