import { create } from 'zustand';
import { isPracticeRunning, useWorkspace } from '../state/store';
import { lightUp, withAns } from './ans';
import { useFeed } from './feed';
import { dropSparkAt } from './fx';
import { readGrab } from './grabText';
import { isOnce } from './linkedNames';
import { showValue } from './quantities';
import { offersFor } from './offers';
import { allBoxes, boxesFor, fits, sendTo, type Sent } from './send';
import { canBeTiny, fieldNumber } from './shown';
import type { Quantity } from './types';
import { sameAmount } from './units';

/**
 * Picking up a value and dropping it in a box. There's one of these for the
 * whole desk: answers, the linked tray and a scratchpad's results all come
 * through press(), so they look and feel the same (ValueDrag.tsx draws it).
 *
 * What's dropped works like "ans": a number, in where it lands, and nothing
 * stays tied. Holding Shift ties it instead, and only then is there a cord.
 */
export interface Held {
  say: string;
  name?: string;
  /** As a number. Null for an equation or anything else that's only text. */
  sent: Sent | null;
}

/** Somewhere a value can land. */
export interface Target {
  id: string;
  win: string;
  /** What gets lit up, and what the value settles onto. */
  el: HTMLElement;
  /** What it would say there: 72 km/h, for 20 m/s. */
  say: string;
  links: boolean;
  /** Writing, where it goes in at the pointer: it doesn't settle over the page. */
  page?: DOMRect | true;
  drop: (live: boolean) => boolean;
}

/** An editor of its own (a scratchpad, the graph's math field) that takes values its own way. */
export interface Area {
  win: string;
  el: () => HTMLElement | null;
  page?: boolean;
  drop: (h: Held, at: { x: number; y: number } | null, live: boolean) => boolean;
}
const areas = new Set<Area>();
export function registerArea(a: Area): () => void {
  areas.add(a);
  return () => void areas.delete(a);
}

interface Drag {
  held: Held | null;
  /** The window it's from, and where on screen it was picked up. */
  from: string;
  home: DOMRect | null;
  over: Target | null;
  /** The box under it that can't take it. */
  no: string | null;
  live: boolean;
  phase: 'carry' | 'land' | 'back';
}
const IDLE: Drag = { held: null, from: '', home: null, over: null, no: null, live: false, phase: 'carry' };
export const useDrag = create<Drag>()(() => IDLE);
/** Where the pointer is. Read every frame, so it isn't in the store. */
export const pointer = { x: 0, y: 0 };
export const isDragging = () => !!useDrag.getState().held && useDrag.getState().phase === 'carry';

/** The hint under the value goes away once someone has done this a few times. */
const SEEN = 'uji.drops';
export const timesDropped = () => {
  try {
    return Number(localStorage.getItem(SEEN)) || 0;
  } catch {
    return 9;
  }
};
const seen = () => {
  try {
    localStorage.setItem(SEEN, String(Math.min(9, timesDropped() + 1)));
  } catch {
    /* private window */
  }
};

// ─── What's under it ───

type Field = HTMLInputElement | HTMLTextAreaElement;
const FIELD = 'input:not([type]), input[type="text"], input[type="number"], textarea';
const isNumber = (t: string) => !t.trim() || Number.isFinite(Number(t.trim().replace('−', '-')));

/** Where in a text box a point is, and where its caret would be drawn. */
export function caretAt(el: Field, p: { x: number; y: number } | null): { at: number; rect?: DOMRect } {
  if (!p) return { at: el.selectionStart ?? el.value.length };
  const find = (document as Document & { caretPositionFromPoint?: (x: number, y: number) => { offsetNode: Node; offset: number; getClientRect: () => DOMRect | null } | null }).caretPositionFromPoint;
  const look = (x: number) => {
    const pos = find?.call(document, x, p.y);
    return pos && pos.offsetNode === el ? pos : null;
  };
  let pos = look(p.x);
  if (!pos) return { at: el.value.length };
  if (el instanceof HTMLTextAreaElement) {
    // Beside the word it's over: step along the line to there, so the caret shows the real spot.
    const to = besideWord(el.value, pos.offset);
    const step = to < pos.offset ? -4 : 4;
    for (let x = p.x + step, n = 0; pos.offset !== to && n < 60; x += step, n++) {
      const next = look(x);
      if (!next) break;
      pos = next;
    }
    if (pos.offset !== to) return { at: to };
  }
  return { at: pos.offset, rect: pos.getClientRect() ?? undefined };
}
/** In writing, a value never splits a word: it goes in at the nearer end of it. */
export function besideWord(text: string, at: number): number {
  const word = /[\p{L}\p{N}.'’]/u;
  let [a, b] = [at, at];
  while (a > 0 && word.test(text[a - 1])) a--;
  while (b < text.length && word.test(text[b])) b++;
  return a === at || b === at ? at : at - a < b - at ? a : b;
}

/** Changes a box as if it had been typed in. React only notices the element's own setter. */
export function typeInto(el: Field, text: string, caret: number) {
  const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, 'value')!.set!.call(el, text);
  if (el.type !== 'number') el.setSelectionRange(caret, caret);
  el.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertReplacementText' }));
}

/** Writing gets it as written, with a space where it would run into a word. */
export function spaced(text: string, at: number, put: string): string {
  return (/[\p{L}\d]/u.test(text[at - 1] ?? '') ? ' ' : '') + put + (/[\p{L}\d]/u.test(text[at] ?? '') ? ' ' : '');
}

/** Just the number, for a box with no unit. A mass that's really 3 × 10⁻²⁸ isn't rounded to 0 with its unit gone. */
const numberOf = (h: Held) => {
  if (!h.sent) return null;
  const { value, unit } = h.sent.offer;
  return canBeTiny(unit) && Math.abs(value) < 1e-12 ? fieldNumber(value, true) : (offersFor([{ ...h.sent.offer, unit: undefined }], null, '', 1)[0]?.text ?? null);
};

/** What dropping it on this element would do. `no` when it's a box for something else. */
export function targetOf(el: Element | null, h: Held, skip: string | null, at: { x: number; y: number } | null): Target | { no: string } | null {
  const win = el?.closest<HTMLElement>('[data-window-id]')?.dataset.windowId;
  if (!el || !win || win === skip) return null;
  const box = allBoxes().find((b) => b.el()?.contains(el));
  if (box) {
    const gets = h.sent && fits(h.sent, box);
    if (!h.sent || !gets) return { no: box.label || 'That box' };
    const sent = h.sent;
    const put = box.el()!;
    return {
      id: box.id,
      win,
      el: put.querySelector<HTMLElement>('input') ?? put,
      say: `${gets.text}${gets.unit ? `${gets.unit === '°' ? '' : ' '}${gets.unit}` : ''}`,
      links: sent.follows && !!box.name && win !== sent.offer.from,
      // Shift on a scratchpad's nameless result says to name it first. Anywhere else it's just a copy.
      drop: (live) => sendTo(box, sent, live && win !== sent.offer.from && (sent.follows || useWorkspace.getState().windows[sent.offer.from]?.type === 'scratchpad')),
    };
  }
  const area = [...areas].find((a) => a.win === win && a.el()?.contains(el));
  if (area) {
    const root = area.el()!;
    const rect = area.page && root instanceof HTMLTextAreaElement ? caretAt(root, at).rect : undefined;
    return { id: `area:${win}`, win, el: root, say: h.say, links: !!area.page && !!h.sent?.follows, ...(area.page ? { page: rect ?? true } : {}), drop: (live) => area.drop(h, at, live) };
  }
  const f = el.closest<Field>(FIELD);
  if (!f || f.readOnly || f.disabled || f.closest('.pad-code')) return null;
  const page = f instanceof HTMLTextAreaElement;
  const number = numberOf(h);
  if (!number && f.type === 'number') return { no: 'That box' };
  const spot = page || at ? caretAt(f, at) : { at: f.selectionStart ?? f.value.length };
  return {
    id: 'plain',
    win,
    el: f,
    say: page ? h.say : (number ?? h.say),
    links: false,
    ...(page ? { page: spot.rect ?? true } : {}),
    drop: () => {
      if (page) {
        const at = besideWord(f.value, spot.at);
        const put = spaced(f.value, at, h.say);
        typeInto(f, f.value.slice(0, at) + put + f.value.slice(at), at + put.length);
      } else if (!number || isNumber(f.value) || f.dataset.fresh !== undefined) typeInto(f, number ?? h.say, (number ?? h.say).length);
      else {
        // In the middle of some math it's put in the way "ans" is: 3 − (−2).
        const next = withAns(f.value, spot.at, spot.at, number);
        typeInto(f, next.text, next.caret);
      }
      lightUp(f);
      return true;
    },
  };
}

function under(h: Held, skip: string | null): Target | { no: string } | null {
  for (const el of document.elementsFromPoint(pointer.x, pointer.y)) {
    const t = targetOf(el, h, skip, pointer);
    if (t) return t;
    // Don't reach through a window into the one behind it, or through a menu.
    if (el.closest('[data-window-id], [role="dialog"], [role="menu"]')) return null;
  }
  return null;
}

// ─── Carrying it ───

const ringed = new Set<HTMLElement>();
const ring = (el: HTMLElement | null, how: 'fits' | 'over') => {
  if (!el) return;
  ringed.add(el);
  el.dataset.drop = how;
};

export interface Press {
  held: () => Held | null;
  /** What's picked up, to leave faded behind. */
  el: HTMLElement | null;
  /** The window it's from. */
  from: string;
  /** A page doesn't take back its own results. */
  skip?: string;
  onStart?: () => void;
  /** Already held down long enough (a finger): it comes up right away. */
  now?: boolean;
}

let justNow = -1000;
/** Letting go of a drag isn't a click on whatever is underneath. */
export const justDropped = () => performance.now() - justNow < 80;
let stop: ((drop: boolean) => void) | null = null;
export const cancelDrag = () => stop?.(false);

/** A press on something that can be picked up. It comes up once the pointer moves a little. */
export function press(at: { x: number; y: number }, p: Press) {
  stop?.(false);
  if (isPracticeRunning(useWorkspace.getState().windows)) return;
  let going = false;
  let dwell = { win: '', timer: 0 };
  Object.assign(pointer, at);

  const start = () => {
    const held = p.held();
    if (!held) return end(false);
    going = true;
    p.onStart?.();
    const home = p.el?.getClientRects()[0] ?? new DOMRect(at.x - 20, at.y - 10, 40, 20);
    p.el?.classList.add('is-lifted');
    document.documentElement.classList.add('is-sending');
    if (held.sent) for (const { boxes } of boxesFor(held.sent, p.skip ?? '')) for (const { box } of boxes) ring(box.el(), 'fits');
    useDrag.setState({ ...IDLE, held, from: p.from, home });
  };
  const look = (live: boolean) => {
    const { held, over, no, live: was } = useDrag.getState();
    if (!held) return;
    const hit = under(held, p.skip ?? null);
    const next = hit && 'drop' in hit ? hit : null;
    const why = hit && !next ? (hit as { no: string }).no : null;
    if (next?.el !== over?.el) {
      for (const el of ringed) if (el.dataset.drop === 'over') el.dataset.drop = 'fits';
      for (const el of ringed) if (next && el.contains(next.el)) ring(el, 'over');
    }
    if (next?.id !== over?.id || next?.el !== over?.el || !!next?.page || why !== no || live !== was) useDrag.setState({ over: next, no: why, live });
    // Resting on a window that's partly covered brings it forward.
    const win = document.elementFromPoint(pointer.x, pointer.y)?.closest<HTMLElement>('[data-window-id]')?.dataset.windowId ?? '';
    if (win === dwell.win) return;
    window.clearTimeout(dwell.timer);
    dwell = {
      win,
      timer: win
        ? window.setTimeout(() => {
            const s = useWorkspace.getState();
            if (s.windows[win] && s.windows[win].z !== s.zTop) s.focusWindow(win);
          }, 450)
        : 0,
    };
  };
  const move = (e: PointerEvent) => {
    Object.assign(pointer, { x: e.clientX, y: e.clientY });
    if (!going) {
      if (Math.hypot(e.clientX - at.x, e.clientY - at.y) < 6) return;
      start();
      if (!going) return;
    }
    look(e.shiftKey);
  };
  const key = (e: KeyboardEvent) => {
    if (!going) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      end(false);
    } else if (e.key === 'Shift') look(e.type === 'keydown');
  };
  const up = () => end(true);
  const cancel = () => end(false);
  /** Once it's up, a finger moves it instead of scrolling the page. */
  const hold = (e: TouchEvent) => going && e.cancelable && e.preventDefault();
  const end = (drop: boolean) => {
    if (stop !== end) return;
    stop = null;
    window.removeEventListener('pointermove', move, true);
    window.removeEventListener('pointerup', up, true);
    window.removeEventListener('pointercancel', cancel, true);
    window.removeEventListener('keydown', key, true);
    window.removeEventListener('keyup', key, true);
    window.removeEventListener('blur', cancel);
    window.removeEventListener('touchmove', hold);
    window.clearTimeout(dwell.timer);
    if (!going) return;
    justNow = performance.now();
    // Where it is now, not where it first came over the box: in a line of math that's another spot.
    const { held, live } = useDrag.getState();
    const hit = drop && held ? under(held, p.skip ?? null) : null;
    document.documentElement.classList.remove('is-sending');
    for (const el of ringed) delete el.dataset.drop;
    ringed.clear();
    p.el?.classList.remove('is-lifted');
    const over = hit && 'drop' in hit ? hit : null;
    const done = !!over && over.drop(live);
    if (over && done) {
      seen();
      // What was dropped belongs to the window it landed on, so Ctrl+Z is about that window now.
      // A calculator's display knows that already, so the math can go on from there.
      if (over.el.dataset.appUndo !== undefined) over.el.focus({ preventScroll: true });
      else (document.activeElement as HTMLElement | null)?.blur();
      useWorkspace.getState().focusWindow(over.win);
      if (over.el.isConnected && !over.page) {
        const r = over.el.getBoundingClientRect();
        dropSparkAt(r.left + r.width / 2, r.top + r.height / 2);
      }
    }
    useDrag.setState({ phase: done ? 'land' : 'back', no: null, ...(done ? { over } : {}) });
  };
  stop = end;
  window.addEventListener('pointermove', move, true);
  window.addEventListener('pointerup', up, true);
  window.addEventListener('pointercancel', cancel, true);
  window.addEventListener('keydown', key, true);
  window.addEventListener('keyup', key, true);
  window.addEventListener('blur', cancel);
  window.addEventListener('touchmove', hold, { passive: false });
  if (p.now) {
    start();
    look(false);
  }
}
/** The value has landed (or gone home), and there's nothing left to draw. */
export const settled = () => useDrag.setState(IDLE);

// ─── Anything marked with grabbable() ───

const bare = (s: string) => s.normalize('NFKD').toLowerCase().replace(/[^\p{L}]/gu, '');
/**
 * Whether a detail's name could be this number's: "x" is x₁, "Sum inside" is
 * the "Angle sum". Two numbers can happen to be equal, and "Highest: 2" isn't
 * the amplitude just because that's 2 as well.
 */
export function goesBy(name: string | undefined, q: Quantity): boolean {
  if (!name) return true;
  const n = bare(name);
  if (n && [q.symbol, q.label, q.key].some((x) => x && bare(x) === n)) return true;
  const words = (s: string) => s.toLowerCase().split(/[^\p{L}]+/u).filter((w) => w.length > 2).map((w) => w.slice(0, 5));
  const mine = words(name);
  return words(q.label).some((w) => mine.includes(w)) || (!!q.unit && name.endsWith(` ${q.unit}`));
}

/** What an element holds, by the number its window shares if it's the same one: that has every digit, and can be linked. */
export function heldBy(el: HTMLElement): Held | null {
  const text = el.dataset.grab;
  const win = el.dataset.grabFrom || el.closest<HTMLElement>('[data-window-id]')?.dataset.windowId;
  if (!text || !win) return null;
  const r = readGrab(text);
  const name = el.dataset.grabName ?? r.name;
  const feed = useFeed.getState().feeds[win];
  const title = feed?.title ?? '';
  const key = el.dataset.grabKey;
  const shared = feed?.quantities ?? [];
  // A unit it shows and its window doesn't share would be lost, so then it's only what's written.
  const same = r.value === undefined ? [] : shared.filter((q) => sameAmount(q, { value: r.value!, unit: r.unit }) && (!r.unit || !!q.unit));
  const q = key ? shared.find((x) => x.key === key) : (same.find((x) => name && (x.symbol === name || x.label === name || x.key === name)) ?? (same.length === 1 && (!el.closest('.result-details') || goesBy(name, same[0])) ? same[0] : undefined));
  if (q) return { say: r.say, name: q.symbol ?? name, sent: { offer: { ...q, from: win, title }, say: r.say, follows: !isOnce(q) } };
  // "Discriminant: b² − 4ac = 25" reads as an equation, but its window shares the 25.
  const detail = r.value === undefined && name ? shared.find((x) => x.label === name) : undefined;
  if (detail) return { say: showValue(detail), sent: { offer: { ...detail, from: win, title }, say: showValue(detail), follows: true } };
  if (r.value === undefined) return { say: r.say, sent: null };
  return { say: r.say, name, sent: { offer: { key: 'copy', label: name ?? 'Answer', symbol: name, value: r.value, unit: r.unit, from: win, title }, say: r.say, follows: false } };
}

const HOLD_MS = 320;
/** Listens on the whole page, so whatever is marked with grabbable() just works. `copy` is what a click does. */
export function listenForGrabs(copy: (h: Held, el: HTMLElement) => void): () => void {
  const at = (t: EventTarget | null) => (t instanceof Element ? t.closest<HTMLElement>('[data-grab]') : null);
  let timer = 0;
  let first = { x: 0, y: 0 };
  const from = (el: HTMLElement) => el.closest<HTMLElement>('[data-window-id]')?.dataset.windowId ?? '';
  const down = (e: PointerEvent) => {
    window.clearTimeout(timer);
    const el = at(e.target);
    if (!el || e.button !== 0 || !e.isPrimary) return;
    const p = { held: () => heldBy(el), el, from: from(el) };
    first = { x: e.clientX, y: e.clientY };
    if (e.pointerType === 'mouse') press(first, p);
    // A finger scrolls, so it has to rest there first.
    else timer = window.setTimeout(() => press(first, { ...p, now: true }), HOLD_MS);
  };
  const moved = (e: PointerEvent) => {
    if (e.pointerType !== 'mouse' && Math.hypot(e.clientX - first.x, e.clientY - first.y) > 8) window.clearTimeout(timer);
  };
  const up = () => window.clearTimeout(timer);
  /** Picking one up doesn't select its text, or take the keyboard out of the box it's meant for. */
  const quiet = (e: MouseEvent) => {
    if (e.button === 0 && at(e.target)) e.preventDefault();
  };
  const click = (e: MouseEvent) => {
    if (justDropped()) {
      e.preventDefault();
      e.stopPropagation();
      return;
    }
    const el = at(e.target);
    const held = el && el.dataset.grabOwn === undefined ? heldBy(el) : null;
    if (held) copy(held, el!);
  };
  const key = (e: KeyboardEvent) => {
    const el = e.target as HTMLElement;
    if ((e.key !== 'Enter' && e.key !== ' ') || el?.dataset?.grab === undefined || el.dataset.grabOwn !== undefined) return;
    e.preventDefault();
    const held = heldBy(el);
    if (held) copy(held, el);
  };
  const menu = (e: Event) => isDragging() && e.preventDefault();
  document.addEventListener('pointerdown', down, true);
  document.addEventListener('pointermove', moved, true);
  document.addEventListener('pointerup', up, true);
  document.addEventListener('pointercancel', up, true);
  document.addEventListener('mousedown', quiet, true);
  document.addEventListener('click', click, true);
  document.addEventListener('keydown', key);
  document.addEventListener('contextmenu', menu, true);
  return () => {
    window.clearTimeout(timer);
    document.removeEventListener('pointerdown', down, true);
    document.removeEventListener('pointermove', moved, true);
    document.removeEventListener('pointerup', up, true);
    document.removeEventListener('pointercancel', up, true);
    document.removeEventListener('mousedown', quiet, true);
    document.removeEventListener('click', click, true);
    document.removeEventListener('keydown', key);
    document.removeEventListener('contextmenu', menu, true);
  };
}
