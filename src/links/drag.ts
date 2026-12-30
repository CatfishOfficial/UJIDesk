import { create } from 'zustand';
import { useWindowPick } from './pick';

/** A cord being pulled out of a window's chain button. Positions are desk coordinates. */
interface DragState {
  from: string | null;
  x: number;
  y: number;
  over: string | null;
  candidates: string[];
  set: (p: Partial<Omit<DragState, 'set'>>) => void;
}

export const useLinkDrag = create<DragState>()((set) => ({
  from: null,
  x: 0,
  y: 0,
  over: null,
  candidates: [],
  set: (p) => set(p),
}));

/** How a window should look while a cord is being dragged, or a window picked from a list: the one under it, ones it fits, or neither. */
export function useLinkTargetState(id: string): 'target' | 'candidate' | null {
  const dragged = useLinkDrag((s) => (!s.from ? null : s.over === id ? 'target' : s.candidates.includes(id) ? 'candidate' : null));
  const picked = useWindowPick((s) => (!s.from ? null : s.over === id ? 'target' : s.list.includes(id) ? 'candidate' : null));
  return dragged ?? picked;
}

/** Converts a pointer position into desk coordinates (the desk is scaled with the UI). */
export function toDesk(clientX: number, clientY: number): { x: number; y: number } {
  const desk = document.querySelector('.desk');
  const r = desk?.getBoundingClientRect() ?? { left: 0, top: 0, width: 1 };
  const scale = desk instanceof HTMLElement && desk.offsetWidth ? r.width / desk.offsetWidth : 1;
  return { x: (clientX - r.left) / scale, y: (clientY - r.top) / scale };
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** A window's box on the desk as drawn now (mid-drag included), or null when it's hidden. */
export function windowRect(id: string): Rect | null {
  const el = document.querySelector<HTMLElement>(`.window-layer > [data-window-id="${CSS.escape(id)}"]`);
  if (!el || el.hidden || !el.offsetWidth) return null;
  const r = el.getBoundingClientRect();
  const a = toDesk(r.left, r.top);
  const b = toDesk(r.right, r.bottom);
  return { x: a.x, y: a.y, w: b.x - a.x, h: b.y - a.y };
}
