import type { Guide } from './snap';
import { create } from 'zustand';
import type { StrokeTool } from './types';

/** Ephemeral UI state. Never persisted. */
export interface Toast {
  id: number;
  text: string;
  action?: { label: string; run: () => void };
  /** A newer toast with the same tag replaces this one (pressing Ctrl+Z ten times shows one toast). */
  tag?: string;
  /** How long it stays, in ms. The toast runs its own timer (Toasts.tsx), so hovering can pause it. */
  duration: number;
}

export type DrawTool = StrokeTool | 'eraser';

export type BagView = 'home' | 'catalog' | 'desks' | 'notes' | 'arcade' | 'stuff' | 'settings' | 'stickers' | 'updates';

interface UIState {
  backpackOpen: boolean;
  backpackView: BagView;
  drawMode: boolean;
  drawTool: DrawTool;
  drawColor: string;
  shapeAssist: boolean;
  focusedId: string | null;
  selectedSticker: string | null;
  toasts: Toast[];
  /** Ids of windows that should briefly highlight (e.g. a graph that just received an equation). */
  pulse: Record<string, number>;
  /** Alignment guides to draw while a window is being dragged or resized. */
  guides: Guide[];
  /** Briefly true while Tidy up slides windows into place. */
  arranging: boolean;
  /** The backpack's photo reader is open (the bag's camera button, or `import` in the terminal). */
  importOpen: boolean;
  /** A photo waiting for the reader to open (pasted or dropped on the desk). An object URL; the reader frees it. */
  importPhoto: string | null;
  /** Words waiting for the "Type a problem" box: typed or pasted on the bare desk (state/deskKeys.ts). */
  typed: string | null;
  /** The Australian Fish was clicked: the whole desk is upside down for a moment. */
  downUnder: boolean;

  setBackpack: (open: boolean, view?: BagView) => void;
  setDrawMode: (on: boolean) => void;
  setDrawTool: (t: DrawTool) => void;
  setDrawColor: (c: string) => void;
  setShapeAssist: (on: boolean) => void;
  setFocused: (id: string | null) => void;
  selectSticker: (id: string | null) => void;
  toast: (text: string, action?: Toast['action'], tag?: string) => void;
  dismissToast: (id: number) => void;
  pulseWindow: (id: string) => void;
  setGuides: (g: Guide[]) => void;
  setArranging: (on: boolean) => void;
  setImportOpen: (on: boolean) => void;
  /** Opens the photo reader on this picture. */
  importImage: (url: string) => void;
  /** Opens the backpack with this in its box, ready for the rest. */
  startTyping: (text: string) => void;
  takeTyped: () => void;
  /** Turns the desk upside down for ms, then back. Again while it's over restarts the wait. */
  flipScreen: (ms: number) => void;
}

let toastSeq = 1;
let flipTimer = 0;

export const useUI = create<UIState>()((set, get) => ({
  backpackOpen: false,
  backpackView: 'home',
  drawMode: false,
  drawTool: 'pen',
  drawColor: 'graphite',
  shapeAssist: false,
  focusedId: null,
  selectedSticker: null,
  toasts: [],
  pulse: {},
  guides: [],
  arranging: false,
  importOpen: false,
  importPhoto: null,
  typed: null,
  downUnder: false,
  setImportOpen: (on) => set({ importOpen: on, importPhoto: null }),
  importImage: (url) => set({ backpackOpen: true, backpackView: 'home', importOpen: true, importPhoto: url }),
  startTyping: (text) => set({ backpackOpen: true, backpackView: 'home', typed: text }),
  takeTyped: () => set({ typed: null }),
  flipScreen: (ms) => {
    window.clearTimeout(flipTimer);
    set({ downUnder: true });
    flipTimer = window.setTimeout(() => set({ downUnder: false }), ms);
  },
  // Only update when the lines actually change, so dragging stays cheap.
  setGuides: (g) => {
    const cur = get().guides;
    if (cur.length === g.length && cur.every((c, i) => c.axis === g[i].axis && c.at === g[i].at && c.from === g[i].from && c.to === g[i].to)) return;
    set({ guides: g });
  },
  setArranging: (on) => set({ arranging: on }),

  setBackpack: (open, view) => set({ backpackOpen: open, backpackView: view ?? (open ? get().backpackView : 'home') }),
  setDrawMode: (on) => set({ drawMode: on, backpackOpen: false, selectedSticker: null }),
  setDrawTool: (t) => set({ drawTool: t }),
  setDrawColor: (c) => set({ drawColor: c }),
  setShapeAssist: (on) => set({ shapeAssist: on }),
  setFocused: (id) => set({ focusedId: id }),
  selectSticker: (id) => set({ selectedSticker: id }),
  toast: (text, action, tag) => {
    const id = toastSeq++;
    set((s) => {
      const rest = tag ? s.toasts.filter((t) => t.tag !== tag) : s.toasts;
      return { toasts: [...rest.slice(-2), { id, text, action, tag, duration: action ? 6000 : 3600 }] };
    });
  },
  dismissToast: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
  pulseWindow: (id) => {
    const token = Date.now();
    set((s) => ({ pulse: { ...s.pulse, [id]: token } }));
    window.setTimeout(() => set((s) => {
      if (s.pulse[id] !== token) return s;
      const pulse = { ...s.pulse };
      delete pulse[id];
      return { pulse };
    }), 900);
  },
}));
