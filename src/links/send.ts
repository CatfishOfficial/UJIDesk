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
 * Sending a value to a box in another window: once, or linked, so the box
 * keeps up. Every number box on the desk registers here while it's on screen,
 * so a dragged value can land on it (grab.ts) and "Send to…" can list it.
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

/** The box a value was just dropped in, and what it was: it offers to stay linked for a moment. */
export const useJustSent = create<{ box: string | null; fill: Fill | null }>()(() => ({ box: null, fill: null }));
let timer = 0;
function justSent(box: string, fill: Fill) {
  useJustSent.setState({ box, fill });
  window.clearTimeout(timer);
  timer = window.setTimeout(() => useJustSent.setState({ box: null, fill: null }), 12000);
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
  // Like "ans", what's dropped is just a number from then on. Only a link keeps it tied.
  box.put({ ...f, ...(live ? { live } : { once: true }) });
  if (!live && s.follows && box.name && box.win !== from) justSent(box.id, f);
  const el = box.el();
  lightUp(el?.querySelector('input') ?? el);
  linkFlow(from, box.win);
  return true;
}
