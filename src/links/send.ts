import { create } from 'zustand';
import { useWorkspace } from '../state/store';
import { useUI } from '../state/ui';
import { lightUp } from './ans';
import { useFeed } from './feed';
import { linkFlow } from './fx';
import { linkWindows } from './links';
import { loopBy } from './loops';
import { figureOffers, offersFor, type FieldOffer, type Offer } from './offers';
import type { Fill } from './types';

/**
 * Sending a scratchpad's result to a box in another window: once, or linked,
 * so the box keeps up. Every number box on the desk registers here while it's
 * on screen, so a dragged value can land on it and "Send to…" can list it.
 */
export interface Box {
  id: string;
  win: string;
  /** Its input key. Without one its window can't remember a link, so it only takes copies. */
  name?: string;
  label: string;
  unit: string | null;
  /** On a drawing, where a length is a plain number. */
  figure?: boolean;
  /** Takes any unit, and shows it beside the number (a Formula window's letters). */
  any?: boolean;
  el: () => HTMLElement | null;
  put: (f: Fill) => void;
}

const boxes = new Map<string, Box>();
export function registerBox(box: Box): () => void {
  boxes.set(box.id, box);
  return () => void (boxes.get(box.id) === box && boxes.delete(box.id));
}
export const allBoxes = () => [...boxes.values()];

/** A result on its way somewhere. */
export interface Sent {
  /** Its value, and where it comes from. */
  offer: Offer;
  /** As the page writes it. */
  say: string;
  /** It has a name or a window of its own, so a box can follow it. */
  follows: boolean;
}

/** What a box would get. Null when it doesn't take that kind of value. */
export function fits(s: Sent, box: Box): FieldOffer | null {
  if (box.any) return { ...offersFor([{ ...s.offer, unit: undefined }], null, '', 1)[0], offer: s.offer, unit: s.offer.unit };
  return (box.figure ? figureOffers([s.offer], box.unit === '°', box.label, 1) : offersFor([s.offer], box.unit, box.label, 1))[0] ?? null;
}

/** The boxes in other windows it could go in, the windows used last first. */
export function boxesFor(s: Sent, from: string): { win: string; boxes: { box: Box; gets: FieldOffer }[] }[] {
  const { windows } = useWorkspace.getState();
  const out = new Map<string, { box: Box; gets: FieldOffer }[]>();
  for (const box of allBoxes()) {
    if (box.win === from || box.win === s.offer.from || !windows[box.win]) continue;
    const gets = fits(s, box);
    if (gets) out.set(box.win, [...(out.get(box.win) ?? []), { box, gets }]);
  }
  return [...out].map(([win, list]) => ({ win, boxes: list })).sort((a, b) => windows[b.win].z - windows[a.win].z);
}

/** The box a value was just copied into: it offers to stay linked for a moment. */
export const useJustSent = create<{ box: string | null }>()(() => ({ box: null }));
let timer = 0;
function justSent(box: string) {
  useJustSent.setState({ box });
  window.clearTimeout(timer);
  timer = window.setTimeout(() => useJustSent.setState({ box: null }), 12000);
}

/** The way round, if a window's box following this would go in a circle. */
export const wouldLoop = (from: { win: string; key: string }, win: string) => loopBy(from, { win }, { windows: useWorkspace.getState().windows, feeds: useFeed.getState().feeds });

/** Says no to a circle, and offers the copy instead. */
export function refuseLoop(way: string, copy?: () => void) {
  useUI.getState().toast(`That would go in a circle: ${way}.`, copy && { label: 'Copy it once', run: copy });
}

/** Everything a scratchpad's page shares, unless it's switched off: a link needs it on. */
function shareName(pad: string, key: string) {
  const ws = useWorkspace.getState();
  const hidden = (ws.windows[pad]?.data.hidden as string[] | undefined) ?? [];
  if (hidden.includes(key)) ws.updateData(pad, { hidden: hidden.filter((k) => k !== key) }, { record: false });
}

export function sendTo(box: Box, s: Sent, live: boolean): boolean {
  const { toast } = useUI.getState();
  const gets = fits(s, box);
  if (!gets) {
    toast(`${s.say} is a different kind of value than ${box.label || 'that box'} takes.`);
    return false;
  }
  const { from, key, label, symbol, fixed } = s.offer;
  const f: Fill = { from, key, label, text: gets.text, box: box.label, ...(symbol && symbol !== label ? { name: symbol } : {}), ...(box.any ? (gets.unit ? { unit: gets.unit } : {}) : box.unit ? { unit: box.unit } : {}), ...(fixed ? { fixed } : {}) };
  if (live && (!s.follows || !box.name)) {
    toast(s.follows ? 'That box only takes copies, so it’s in there once.' : 'Give it a name first, like <speed={v*2}>. Then a box can follow it.');
    if (!s.follows) return false;
    live = false;
  }
  if (live) {
    const way = wouldLoop({ win: from, key }, box.win);
    if (way) {
      refuseLoop(way, () => sendTo(box, s, false));
      return false;
    }
    shareName(from, key);
    linkWindows(from, box.win, { record: false });
  }
  box.put({ ...f, ...(live ? { live } : s.follows ? {} : { once: true }) });
  if (!live && s.follows && box.name) justSent(box.id);
  const el = box.el();
  lightUp(el?.querySelector('input') ?? el);
  linkFlow(from, box.win);
  return true;
}

/** A result being dragged, in screen pixels. */
interface ValueDrag {
  sent: Sent | null;
  from: string;
  x: number;
  y: number;
  /** The box under it, and what it would get. */
  over: string | null;
  gets: string;
  live: boolean;
}
export const useValueDrag = create<ValueDrag>()(() => ({ sent: null, from: '', x: 0, y: 0, over: null, gets: '', live: false }));

/** Any other text box can take the number itself. */
function plainBox(el: Element | undefined, from: string): HTMLInputElement | HTMLTextAreaElement | null {
  const f = el?.closest<HTMLInputElement | HTMLTextAreaElement>('input:not([type]), input[type="text"], input[type="number"], textarea');
  if (!f || f.readOnly || f.disabled) return null;
  const win = f.closest<HTMLElement>('[data-window-id]')?.dataset.windowId;
  return win && win !== from ? f : null;
}
const ringed = new Set<HTMLElement>();
const ring = (el: HTMLElement | null | undefined, how: 'fits' | 'over') => {
  if (!el) return;
  ringed.add(el);
  el.dataset.drop = how;
};

export function startDrag(sent: Sent, from: string, x: number, y: number) {
  useValueDrag.setState({ sent, from, x, y, over: null, gets: '', live: false });
  document.documentElement.classList.add('is-sending');
  for (const { boxes: list } of boxesFor(sent, from)) for (const { box } of list) ring(box.el(), 'fits');
}
function under(x: number, y: number, sent: Sent, from: string): { box: Box; gets: FieldOffer } | null {
  for (const el of document.elementsFromPoint(x, y)) {
    const box = allBoxes().find((b) => b.win !== from && b.el()?.contains(el));
    const gets = box && fits(sent, box);
    if (gets) return { box, gets };
    // Don't reach through one window into the one behind it.
    if (el.closest('[data-window-id]')) return null;
  }
  return null;
}
export function moveDrag(x: number, y: number, live: boolean) {
  const { sent, from } = useValueDrag.getState();
  if (!sent) return;
  const hit = under(x, y, sent, from);
  for (const el of ringed) if (el.dataset.drop === 'over') el.dataset.drop = 'fits';
  if (hit) ring(hit.box.el(), 'over');
  const plain = hit ? null : plainBox(document.elementFromPoint(x, y) ?? undefined, from);
  useValueDrag.setState({ x, y, live, over: hit ? hit.box.id : plain ? 'plain' : null, gets: hit ? `${hit.gets.text}${hit.gets.unit ? ` ${hit.gets.unit}` : ''}` : '' });
}
/** What was dropped belongs to the window it landed on, so Ctrl+Z is about that window now, not the notes. */
function arrive(win: string | undefined) {
  if (!win) return;
  (document.activeElement as HTMLElement | null)?.blur();
  useWorkspace.getState().focusWindow(win);
}
export function endDrag(drop: boolean) {
  const { sent, from, x, y, live } = useValueDrag.getState();
  useValueDrag.setState({ sent: null, over: null });
  document.documentElement.classList.remove('is-sending');
  for (const el of ringed) delete el.dataset.drop;
  ringed.clear();
  if (!drop || !sent) return;
  const hit = under(x, y, sent, from);
  if (hit) {
    if (sendTo(hit.box, sent, live)) arrive(hit.box.win);
    return;
  }
  const f = plainBox(document.elementFromPoint(x, y) ?? undefined, from);
  if (!f) return;
  // Writing gets it as written, a box for a number just the number.
  const text = f instanceof HTMLTextAreaElement ? sent.say : (offersFor([{ ...sent.offer, unit: undefined }], null, '', 1)[0]?.text ?? sent.say);
  const [a, b] = f instanceof HTMLTextAreaElement ? [f.selectionStart, f.selectionEnd] : [0, f.value.length];
  const proto = f instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, 'value')!.set!.call(f, f.value.slice(0, a) + text + f.value.slice(b));
  f.dispatchEvent(new Event('input', { bubbles: true }));
  arrive(f.closest<HTMLElement>('[data-window-id]')?.dataset.windowId);
  lightUp(f);
}
