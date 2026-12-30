import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import type { AssistMode, PlacedSticker, Progress, RecentProblem, Settings, Stroke, Win, WindowType } from './types';
import { TOOLS } from '../data/tools';
import { bringOnScreen, clampToViewport, findPlacement, findStickerSpot, fitSize, viewport, DOCK_SPACE } from './placement';
import { currentScale } from './scale';
import { DEFAULT_ARRANGE } from './snap';
import { tidyLayout } from './tidy';
import { BUTTON, DEFAULT_POS, buttonXY } from '../components/backpack/geometry';
import { saveSandbox } from './sandboxSave';
import { useUI } from './ui';
import { STICKER_BY_KIND, milestoneStickers } from '../data/stickers';
import { FISH_BY_ID } from '../data/fish';
import { LATEST_UPDATE } from '../data/updates';
import { TICKET_PRICE } from '../game/ship';
import { graceStillSpent, graceTopUp } from '../game/casino';
import { ALL_TOPICS, masteredAll, type ChallengeTopic } from '../math/challenge';
import { clearHistory, isReplaying, record, undoEntry } from './history';

/**
 * Persisted workspace content. Ephemeral UI state (backpack open, draw mode,
 * toasts, search text) lives in ./ui.ts and is never saved.
 */
export interface WorkspaceState {
  windows: Record<string, Win>;
  zTop: number;
  mode: AssistMode;
  stickers: PlacedSticker[];
  strokes: Stroke[];
  recent: RecentProblem[];
  recentlyClosed: Win[];
  progress: Progress;
  settings: Settings;
  /** Subtle "what next?" invitation after a task is truly finished. */
  nudge: boolean;
  /** The backpack opens by itself only on the very first visit. */
  seenWelcome: boolean;
  setSeenWelcome: () => void;
  /** Which launch tip shows next, so each visit gets a different one. */
  nextTip: number;
  advanceTip: () => void;
  /** The newest entry in the update log (data/updates.ts) this student has seen. */
  lastSeenUpdate: string | null;
  markUpdatesSeen: () => void;
  /** Tools whose lesson intro has been seen: after the first lesson it starts folded up. */
  introSeen: string[];
  markIntroSeen: (tool: string) => void;
  /** Calculator models whose key-by-key walkthrough has been done once: after that it waits until asked. */
  guideSeen: string[];
  markGuideSeen: (model: string) => void;
  /** Which saved desk is on the board right now (null: not saved as a desk yet). */
  deskId: string | null;
  setDeskId: (id: string | null) => void;
  /**
   * In the Physics Sandbox: it's its own board (the sandbox window and its
   * panels), swapped in while you're there, like going to a different site.
   */
  inSandbox: boolean;
  /** The board that isn't out: the desk while in the sandbox, the sandbox while on the desk (null before it's first opened). */
  parked: ParkedBoard | null;
  /** Goes into the Physics Sandbox (making it the first time), with `data` added to it. Returns its window id. */
  enterSandbox: (data?: Record<string, unknown>) => string;
  /** Back to the desk. */
  leaveSandbox: () => void;
  /** Moves old sandbox windows off the desk and into the one sandbox. */
  adoptSandboxes: () => void;
  /** Swaps the whole board for a saved one. */
  loadBoard: (board: { windows: Record<string, Win>; zTop: number; strokes: Stroke[]; stickers: PlacedSticker[]; mode: AssistMode }, deskId: string | null) => void;

  openWindow: (type: WindowType, opts?: { data?: Record<string, unknown>; near?: string; at?: { x: number; y: number }; focus?: boolean }) => string;
  closeWindow: (id: string) => void;
  reopenClosed: (id: string) => void;
  focusWindow: (id: string) => void;
  /** silent: the app resizing a window by itself (not undoable). merge: one of a run of nudges, undone together. */
  setRect: (id: string, rect: Partial<Pick<Win, 'x' | 'y' | 'w' | 'h'>>, opts?: { silent?: boolean; merge?: boolean }) => void;
  minimize: (id: string) => void;
  restore: (id: string) => void;
  toggleMaximize: (id: string) => void;
  updateData: <T extends Record<string, unknown>>(id: string, patch: Partial<T> | ((d: T) => Partial<T>), opts?: DataOpts) => void;
  /** Switches a topic window to another of its modes (data/mathTopics.ts), keeping each mode's work and the window's links. */
  switchMode: (id: string, type: WindowType) => void;
  clampAll: () => void;

  setMode: (mode: AssistMode) => void;
  pushRecent: (r: RecentProblem) => void;
  addTokens: (n: number) => void;
  /** Lucky River: takes a bet (a whole number of tokens, at least 1, no more than you have); returns whether it worked. */
  placeBet: (n: number) => boolean;
  /** Lucky River: pays winnings back. Not "earned": the casino never counts toward the token sticker. */
  payOut: (n: number) => void;
  /** Lucky River: tops 1–4 tokens up to 5, once until you're back to 10 (game/casino.ts). Returns how many it added. */
  gamblersGrace: () => number;
  /** Spends tokens if there are enough; returns whether it worked. */
  buyTicket: (kind: 'day' | 'night', price: number) => boolean;
  /** Uses a ticket: 'lucky' if it was one bought at the other-time-of-day price (those go first), false if there isn't one. */
  redeemTicket: (kind: 'day' | 'night') => 'lucky' | 'plain' | false;
  /** Records a catch and applies its unlocks; returns what was new. */
  recordCatch: (fishId: string, decorDrop?: string | null) => { newFish: boolean; unlocked: string[] };
  toggleDecor: (id: string) => void;
  recordSolve: () => void;
  finishSet: () => void;
  earnSticker: (kind: string) => void;
  /** Earns several stickers with one message; returns the ones that were new. */
  earnStickers: (kinds: string[]) => string[];
  /**
   * Puts a fish in the bowl. Anything but the Hydra Fish calms the Hydra's
   * extra bowls: the bowl it was picked in (fromWin) stays, or else the
   * original bowl, and the rest go.
   */
  selectFish: (id: string, fromWin?: string) => void;
  /**
   * Adds a secret fish (FishDef.secret) that's found, not caught: no catch, no
   * tokens. Only its own finding place calls it: the backpack's easter egg
   * (Squished), a perfect ten in Challenge (Perfect Set) and a da Ship trip
   * between 2 and 4 AM (Insomniac). Returns whether it was new.
   */
  findSecretFish: (id: string) => boolean;
  /** Records practice topics mastered (math/challenge.ts masteredBy). Returns the new ones, and whether every topic is now mastered. */
  masterTopics: (topics: string[]) => { added: string[]; mastered: number; all: boolean };
  setNudge: (on: boolean) => void;

  placeSticker: (kind: string, at?: { x: number; y: number }, on?: { winId: string; local: { x: number; y: number } }) => string;
  /** merge: one of a run of key presses, undone together. */
  updateSticker: (id: string, patch: Partial<PlacedSticker>, opts?: { merge?: boolean }) => void;
  removeSticker: (id: string) => void;

  /** Records an undo step from `before` (default: the strokes now) unless record is false. */
  setStrokes: (strokes: Stroke[], opts?: { record?: boolean; before?: Stroke[] }) => void;

  setSettings: (patch: Partial<Settings>) => void;
  /** Lays out every window on the desk in tidy rows, with an Undo. */
  tidyUp: () => void;
  /** Returns the undo step's id, for an Undo in a toast (null for progress and everything: those are final). */
  reset: (what: 'drawing' | 'windows' | 'stickers' | 'progress' | 'everything') => number | null;
}

/**
 * record: false for bookkeeping that isn't the student's doing (a timer ticking,
 * a walkthrough advancing, the view panning). merge: changes with the same key in
 * a row undo as one step (false: never fold); by default the same fields changed
 * moments apart fold, so typing undoes a burst at a time, not a letter.
 */
export interface DataOpts {
  record?: boolean;
  merge?: string | false;
}

/** Drops stickers whose window no longer exists anywhere. */
function withoutOrphans(stickers: PlacedSticker[], windows: Record<string, Win>, closed: Win[]): PlacedSticker[] {
  return stickers.filter((k) => !k.on || windows[k.on] || closed.some((w) => w.id === k.on));
}

// ─── Undo helpers ───

type Geom = Pick<Win, 'x' | 'y' | 'w' | 'h' | 'minimized' | 'maximized'>;
const geomOf = (w: Win): Geom => ({ x: w.x, y: w.y, w: w.w, h: w.h, minimized: w.minimized, maximized: w.maximized });
const sameGeom = (a: Geom, b: Geom) => a.x === b.x && a.y === b.y && a.w === b.w && a.h === b.h && a.minimized === b.minimized && a.maximized === b.maximized;
const titleOf = (w: Win) => TOOLS[w.type]?.title ?? 'window';
const exists = (id: string): boolean => !!useWorkspace.getState().windows[id];

/** Deep-enough equality for window data: values are plain JSON. */
export const sameValue = (a: unknown, b: unknown) =>
  Object.is(a, b) || (typeof a === 'object' && typeof b === 'object' && a !== null && b !== null && JSON.stringify(a) === JSON.stringify(b));

function arrangeBriefly(): void {
  useUI.getState().setArranging(true);
  window.setTimeout(() => useUI.getState().setArranging(false), 260);
}

/** Puts windows back to a size and place (those that still exist), sliding there. */
function applyGeom(map: Record<string, Partial<Geom>>): void {
  arrangeBriefly();
  useWorkspace.setState((s) => {
    const windows = { ...s.windows };
    let zTop = s.zTop;
    for (const [id, g] of Object.entries(map)) {
      const w = windows[id];
      if (!w) continue;
      // Coming back out of the bag: on top again.
      windows[id] = { ...w, ...g, z: w.minimized && g.minimized === false ? ++zTop : w.z };
    }
    return { windows, zTop };
  });
  const ui = useUI.getState();
  if (ui.focusedId && map[ui.focusedId]?.minimized) ui.setFocused(null);
}

/** Records windows moving, resizing, folding away or coming back. */
function recordGeom(label: string, before: Record<string, Geom>, after: Record<string, Geom>, opts: { about?: string; merge?: string } = {}): number | null {
  const ids = Object.keys(after).filter((id) => before[id] && !sameGeom(before[id], after[id]));
  if (!ids.length) return null;
  // Only what changed: undoing a move mustn't also undo a resize the app made since.
  const diff = (id: string, from: Geom) => Object.fromEntries((Object.keys(from) as (keyof Geom)[]).filter((k) => before[id][k] !== after[id][k]).map((k) => [k, from[k]]));
  const b = Object.fromEntries(ids.map((id) => [id, diff(id, before[id])]));
  const a = Object.fromEntries(ids.map((id) => [id, diff(id, after[id])]));
  return record({ lane: 'desk', about: opts.about, label, merge: opts.merge, undo: () => applyGeom(b), redo: () => applyGeom(a), ok: () => ids.some(exists) });
}

function patchData(id: string, patch: Record<string, unknown>): void {
  useWorkspace.setState((s) => {
    const w = s.windows[id];
    return w ? { windows: { ...s.windows, [id]: { ...w, data: { ...w.data, ...patch } } } } : s;
  });
}

/** Puts a window back on the desk (on top), with the stickers that were on it. */
function putBack(win: Win, stickers: PlacedSticker[]): void {
  useWorkspace.setState((s) => ({
    zTop: s.zTop + 1,
    windows: { ...s.windows, [win.id]: { ...win, z: s.zTop + 1 } },
    recentlyClosed: s.recentlyClosed.filter((w) => w.id !== win.id),
    stickers: [...s.stickers, ...stickers.filter((k) => !s.stickers.some((x) => x.id === k.id))],
  }));
}

/** Takes a window off the desk without keeping it in the closed list; returns it and its stickers. */
function takeAway(id: string): { win: Win; stickers: PlacedSticker[] } | null {
  const s = useWorkspace.getState();
  const win = s.windows[id];
  if (!win) return null;
  const stickers = s.stickers.filter((k) => k.on === id);
  const windows = { ...s.windows };
  delete windows[id];
  useWorkspace.setState({ windows, stickers: s.stickers.filter((k) => k.on !== id) });
  const ui = useUI.getState();
  if (ui.focusedId === id) ui.setFocused(null);
  return { win, stickers };
}

/** A new window appeared: undo takes it away again, redo brings it back as it was. */
function recordOpened(id: string, title: string): void {
  let gone: { win: Win; stickers: PlacedSticker[] } | null = null;
  record({
    lane: 'desk',
    about: id,
    label: `Opened ${title}`,
    undo: () => {
      gone = takeAway(id);
    },
    redo: () => {
      if (gone) putBack(gone.win, gone.stickers);
    },
    ok: (dir) => (dir === 'undo' ? exists(id) : !!gone && !exists(id)),
  });
}

/** The most bowls the Hydra Fish grows on the desk at once. */
export const HYDRA_MAX = 6;

/**
 * The Hydra Fish: a bowl holding it was just tucked away or closed, so two
 * more bowls grow beside where it was (up to HYDRA_MAX on the desk). The
 * extra bowls are marked data.head; switching fish takes them away
 * (selectFish). Not while undo or redo is replaying a step.
 */
function growHeads(gone: Win): void {
  const s = useWorkspace.getState();
  const p = s.progress;
  if (gone.type !== 'fishbowl' || isReplaying() || !p.fishOwned.includes(p.fishSelected) || !FISH_BY_ID[p.fishSelected]?.behavior?.hydra) return;
  const windows = { ...s.windows };
  const showing = Object.values(windows).filter((w) => w.type === 'fishbowl' && !w.minimized).length;
  const grow = Math.max(0, Math.min(2, HYDRA_MAX - showing));
  if (!grow) return;
  let z = s.zTop;
  for (let i = 0; i < grow; i++) {
    // Beside where it was, on whichever side covers the least (the first one counts for the second).
    const rect = findPlacement({ w: gone.w, h: gone.h }, Object.values(windows), { ...gone, minimized: false });
    const id = uid('fishbowl');
    windows[id] = { id, type: 'fishbowl', ...rect, z: ++z, minimized: false, maximized: false, data: { head: true } };
  }
  useWorkspace.setState({ windows, zTop: z });
}

/** A singleton or tucked-away item came back (maybe with new data): undo sends it back. */
function recordBroughtBack(before: Win, data?: Record<string, unknown>): void {
  const after = useWorkspace.getState().windows[before.id];
  if (!after) return;
  const keys = Object.keys(data ?? {}).filter((k) => !sameValue(before.data[k], after.data[k]));
  if (sameGeom(geomOf(before), geomOf(after)) && !keys.length) return;
  const pickData = (w: Win) => Object.fromEntries(keys.map((k) => [k, w.data[k]]));
  const b = pickData(before);
  const a = pickData(after);
  record({
    lane: 'desk',
    about: before.id,
    label: `Opened ${titleOf(before)}`,
    undo: () => {
      applyGeom({ [before.id]: geomOf(before) });
      patchData(before.id, b);
    },
    redo: () => {
      applyGeom({ [before.id]: geomOf(after) });
      patchData(before.id, a);
    },
    ok: () => exists(before.id),
  });
}

function recordSticker(label: string, id: string, before: PlacedSticker | null, after: PlacedSticker | null, opts: { merge?: string; index?: number } = {}): number | null {
  const put = (k: PlacedSticker | null) =>
    useWorkspace.setState((s) => {
      const at = s.stickers.findIndex((x) => x.id === id);
      const rest = s.stickers.filter((x) => x.id !== id);
      if (!k) return { stickers: rest };
      const i = at >= 0 ? at : Math.min(opts.index ?? rest.length, rest.length);
      return { stickers: [...rest.slice(0, i), k, ...rest.slice(i)] };
    });
  const there = () => useWorkspace.getState().stickers.some((k) => k.id === id);
  // A sticker riding on a window can only come back while that window is here.
  const homeOk = (k: PlacedSticker | null) => !k?.on || exists(k.on);
  return record({
    lane: 'desk',
    label,
    merge: opts.merge,
    undo: () => put(before),
    redo: () => put(after),
    ok: (dir) => (dir === 'undo' ? (after ? there() : !there()) && homeOk(before) : (before ? there() : !there()) && homeOk(after)),
  });
}

export const uid = (prefix: string) => `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

/** A fresh start: also what account sync measures a never-synced device's progress from. */
export const initialProgress: Progress = {
  tokens: 0,
  tokensEarned: 0,
  solved: 0,
  setsFinished: 0,
  stickersEarned: [],
  // The bowl starts empty: fish come from da Ship.
  fishOwned: [],
  fishSelected: '',
  catches: {},
  decorOwned: [],
  decorShown: [],
  foods: ['flakes'],
  tickets: { day: 0, night: 0 },
  lucky: { day: 0, night: 0 },
  trips: 0,
};

export const initialSettings: Settings = { theme: 'light', grid: true, motion: 'system', backpackPos: { edge: 'bottom', t: 0 }, arrange: DEFAULT_ARRANGE, uiScale: 1, tips: true, invert: false, grayscale: false };

/** A board's windows, put aside while the other board is out (see inSandbox). */
export interface ParkedBoard {
  windows: Record<string, Win>;
  zTop: number;
  recentlyClosed: Win[];
}

/** The desk's windows, wherever they are right now (out, or parked while in the sandbox): what desks and sync save. */
export function deskBoardOf(s: Pick<WorkspaceState, 'inSandbox' | 'parked' | 'windows' | 'zTop' | 'recentlyClosed'>): ParkedBoard {
  if (s.inSandbox) return s.parked ?? { windows: {}, zTop: 10, recentlyClosed: [] };
  return { windows: s.windows, zTop: s.zTop, recentlyClosed: s.recentlyClosed };
}

/** A new sandbox window: it fills the screen, so its place on a board doesn't matter. */
const sandboxWin = (data: Record<string, unknown>, z: number): Win => ({ id: uid('simulation'), type: 'simulation', x: 0, y: 0, w: 0, h: 0, z, minimized: false, maximized: false, data: { ...TOOLS.simulation.initialData(), ...data } });

/**
 * A desk's windows without old sandbox windows (from before it took over the
 * screen), and the sandbox board: the newest old one becomes the sandbox if
 * there isn't one yet. Its links pointed at desk windows, so they go.
 */
function adopt(windows: Record<string, Win>, recentlyClosed: Win[], sandbox: ParkedBoard | null): { windows: Record<string, Win>; recentlyClosed: Win[]; sandbox: ParkedBoard | null } {
  const old = Object.values(windows).filter((w) => w.type === 'simulation');
  if (!old.length && !recentlyClosed.some((w) => w.type === 'simulation')) return { windows, recentlyClosed, sandbox };
  const kept = Object.fromEntries(Object.entries(windows).filter(([, w]) => w.type !== 'simulation'));
  let board = sandbox;
  const newest = old.sort((a, b) => b.z - a.z)[0];
  if (newest && !(board && Object.values(board.windows).some((w) => w.type === 'simulation'))) {
    const { links: _l, linksMade: _m, ...data } = newest.data;
    const win = { ...sandboxWin(data, 11), id: newest.id };
    board = { windows: { ...(board?.windows ?? {}), [win.id]: win }, zTop: Math.max(11, board?.zTop ?? 10), recentlyClosed: board?.recentlyClosed ?? [] };
  }
  return { windows: kept, recentlyClosed: recentlyClosed.filter((w) => w.type !== 'simulation'), sandbox: board };
}

const isTaskOpen = (windows: Record<string, Win>) => Object.values(windows).some((w) => TOOLS[w.type].isTask);

export const useWorkspace = create<WorkspaceState>()(
  persist(
    (set, get) => ({
      windows: {},
      zTop: 10,
      mode: 'cheat',
      stickers: [],
      strokes: [],
      recent: [],
      recentlyClosed: [],
      progress: initialProgress,
      settings: initialSettings,
      nudge: false,
      seenWelcome: false,
      setSeenWelcome: () => set({ seenWelcome: true }),
      nextTip: 0,
      advanceTip: () => set((s) => ({ nextTip: s.nextTip + 1 })),
      lastSeenUpdate: null,
      markUpdatesSeen: () => set({ lastSeenUpdate: LATEST_UPDATE }),
      introSeen: [],
      markIntroSeen: (tool) => set((s) => (s.introSeen.includes(tool) ? s : { introSeen: [...s.introSeen, tool] })),
      guideSeen: [],
      markGuideSeen: (model) => set((s) => (s.guideSeen.includes(model) ? s : { guideSeen: [...s.guideSeen, model] })),
      deskId: null,
      setDeskId: (id) => set({ deskId: id }),
      inSandbox: false,
      parked: null,
      enterSandbox: (data) => {
        const s = get();
        const find = (w: Record<string, Win>) => Object.values(w).find((x) => x.type === 'simulation');
        if (s.inSandbox) {
          let sbx = find(s.windows);
          if (!sbx) {
            sbx = sandboxWin(data ?? {}, s.zTop + 1);
            set((st) => ({ windows: { ...st.windows, [sbx!.id]: sbx! }, zTop: st.zTop + 1 }));
          } else if (data) set((st) => ({ windows: { ...st.windows, [sbx!.id]: { ...sbx!, data: { ...sbx!.data, ...data } } } }));
          return sbx.id;
        }
        const a = adopt(s.windows, s.recentlyClosed, s.parked);
        const board: ParkedBoard = a.sandbox ?? { windows: {}, zTop: 10, recentlyClosed: [] };
        let sbx = find(board.windows);
        if (!sbx) sbx = sandboxWin({}, board.zTop + 1);
        if (data) sbx = { ...sbx, data: { ...sbx.data, ...data } };
        const ui = useUI.getState();
        ui.setFocused(null);
        ui.setBackpack(false);
        set({
          inSandbox: true,
          parked: { windows: a.windows, zTop: s.zTop, recentlyClosed: a.recentlyClosed },
          windows: { ...board.windows, [sbx.id]: sbx },
          zTop: Math.max(board.zTop, sbx.z),
          recentlyClosed: board.recentlyClosed,
        });
        // The other board's undo steps don't apply here.
        clearHistory();
        return sbx.id;
      },
      leaveSandbox: () => {
        let s = get();
        if (!s.inSandbox) return;
        // This moment of the sandbox is saved into its window before the board is parked.
        saveSandbox();
        s = get();
        const desk = s.parked ?? { windows: {}, zTop: 10, recentlyClosed: [] };
        const ui = useUI.getState();
        ui.setFocused(null);
        ui.setBackpack(false);
        set({ inSandbox: false, parked: { windows: s.windows, zTop: s.zTop, recentlyClosed: s.recentlyClosed }, windows: desk.windows, zTop: desk.zTop, recentlyClosed: desk.recentlyClosed });
        clearHistory();
        get().clampAll();
      },
      adoptSandboxes: () => {
        const s = get();
        if (s.inSandbox) {
          if (!s.parked) return;
          const a = adopt(s.parked.windows, s.parked.recentlyClosed, null);
          if (a.windows !== s.parked.windows) set({ parked: { ...s.parked, windows: a.windows, recentlyClosed: a.recentlyClosed } });
          return;
        }
        const a = adopt(s.windows, s.recentlyClosed, s.parked);
        if (a.windows !== s.windows || a.sandbox !== s.parked) set({ windows: a.windows, recentlyClosed: a.recentlyClosed, parked: a.sandbox });
      },
      loadBoard: (board, deskId) => {
        const ui = useUI.getState();
        ui.setFocused(null);
        ui.selectSticker(null);
        // A desk never holds the sandbox: old sandbox windows move into it.
        const s0 = get();
        if (s0.inSandbox) {
          // In the sandbox: the desk is parked, so the new one goes there.
          const a = adopt(board.windows, [], null);
          set({ parked: { windows: a.windows, zTop: board.zTop, recentlyClosed: [] }, strokes: board.strokes, stickers: withoutOrphans(board.stickers, a.windows, []), mode: board.mode, deskId });
          return;
        }
        const a = adopt(board.windows, [], s0.parked);
        if (a.sandbox !== s0.parked) set({ parked: a.sandbox });
        board = { ...board, windows: a.windows };
        set({ windows: board.windows, zTop: board.zTop, strokes: board.strokes, stickers: withoutOrphans(board.stickers, board.windows, []), mode: board.mode, deskId, recentlyClosed: [], nudge: false });
        get().clampAll();
        // A different desk: the old one's undo steps don't apply here.
        clearHistory();
      },

      openWindow: (type, opts = {}) => {
        // The Physics Sandbox isn't a window on the desk: it takes over the screen.
        if (type === 'simulation') return get().enterSandbox(opts.data);
        // Desk tools open on the desk (the sandbox has no windows of its own yet), so going there first.
        if (get().inSandbox) get().leaveSandbox();
        const meta = TOOLS[type];
        const state = get();
        // opts.at arrives as a real pointer-drop point; findPlacement works in logical pixels.
        const at = opts.at ? { x: opts.at.x / currentScale(), y: opts.at.y / currentScale() } : undefined;
        if (meta.singleton) {
          const existing = Object.values(state.windows).find((w) => w.type === type);
          if (existing) {
            set((s) => ({
              zTop: s.zTop + 1,
              windows: {
                ...s.windows,
                [existing.id]: { ...existing, ...bringOnScreen(existing, meta.aspect), minimized: false, z: s.zTop + 1, data: opts.data ? { ...existing.data, ...opts.data } : existing.data },
              },
            }));
            useUI.getState().setFocused(existing.id);
            recordBroughtBack(existing, opts.data);
            return existing.id;
          }
        }
        // Items (fishbowl, clock) tucked away in the bag come back as they were, rather than as a new copy.
        if (meta.chrome === 'bare') {
          const tucked = Object.values(state.windows)
            .filter((w) => w.type === type && w.minimized)
            .sort((a, b) => b.z - a.z)[0];
          if (tucked) {
            const others = Object.values(state.windows).filter((w) => w.id !== tucked.id);
            const near = opts.near ? state.windows[opts.near] : undefined;
            // Dropped somewhere on purpose: it goes there. Otherwise it returns to its old spot.
            const spot = at ? findPlacement({ w: tucked.w, h: tucked.h }, others, near, at) : { x: tucked.x, y: tucked.y };
            set((s) => ({
              zTop: s.zTop + 1,
              windows: { ...s.windows, [tucked.id]: { ...tucked, ...bringOnScreen({ ...tucked, ...spot }, meta.aspect), minimized: false, z: s.zTop + 1 } },
            }));
            if (opts.focus !== false) useUI.getState().setFocused(tucked.id);
            recordBroughtBack(tucked);
            return tucked.id;
          }
        }
        const id = uid(type);
        const want = meta.sizeFor?.({ ...meta.initialData(), ...opts.data }) ?? meta.size;
        const size = fitSize(want.w, want.h);
        const others = Object.values(state.windows);
        const near = opts.near ? state.windows[opts.near] : undefined;
        const rect = findPlacement(size, others, near, at);
        const win: Win = {
          id,
          type,
          ...rect,
          z: state.zTop + 1,
          minimized: false,
          maximized: false,
          data: { ...meta.initialData(), ...opts.data },
        };
        set((s) => ({ zTop: s.zTop + 1, windows: { ...s.windows, [id]: win }, nudge: meta.isTask ? false : s.nudge }));
        if (opts.focus !== false) useUI.getState().setFocused(id);
        recordOpened(id, meta.title);
        return id;
      },

      closeWindow: (id) => {
        const win = get().windows[id];
        if (!win) return;
        const meta = TOOLS[win.type];
        const keep = meta.hasContent(win.data);
        const stickersBefore = get().stickers;
        set((s) => {
          const windows = { ...s.windows };
          delete windows[id];
          const lastTaskClosed = meta.isTask && !isTaskOpen(windows);
          const recentlyClosed = keep ? [win, ...s.recentlyClosed.filter((w) => w.id !== id)].slice(0, 8) : s.recentlyClosed;
          return {
            windows,
            recentlyClosed,
            nudge: lastTaskClosed ? true : s.nudge,
            // Stickers ride along with a closed window (and come back with Undo); gone for good, they go too.
            stickers: withoutOrphans(s.stickers, windows, recentlyClosed),
          };
        });
        const ui = useUI.getState();
        if (ui.focusedId === id) ui.setFocused(null);
        if (!win.minimized) growHeads(win);
        // No toast here: a closed window with something in it can be reopened from the bag (On your desk → closed).
        // Ctrl+Z brings it back too, unless closing it is meant to be final (a Challenge set).
        if (!meta.closeIsFinal) {
          const dropped = stickersBefore.filter((k) => !get().stickers.some((x) => x.id === k.id));
          record({
            lane: 'desk',
            about: id,
            label: `Closed ${meta.title}`,
            undo: () => putBack(win, dropped),
            redo: () => get().closeWindow(id),
            ok: (dir) => (dir === 'undo' ? !exists(id) : exists(id)),
          });
        }
      },

      reopenClosed: (id) => {
        const win = get().recentlyClosed.find((w) => w.id === id);
        if (!win) return;
        set((s) => ({
          zTop: s.zTop + 1,
          windows: { ...s.windows, [id]: { ...win, ...bringOnScreen(win, TOOLS[win.type].aspect), minimized: false, z: s.zTop + 1 } },
          recentlyClosed: s.recentlyClosed.filter((w) => w.id !== id),
        }));
        useUI.getState().setFocused(id);
        record({
          lane: 'desk',
          about: id,
          label: `Reopened ${TOOLS[win.type].title}`,
          undo: () => {
            const gone = takeAway(id);
            if (gone) set((s) => ({ recentlyClosed: [gone.win, ...s.recentlyClosed.filter((w) => w.id !== id)].slice(0, 8), stickers: [...s.stickers, ...gone.stickers] }));
          },
          redo: () => get().reopenClosed(id),
          ok: (dir) => (dir === 'undo' ? exists(id) : get().recentlyClosed.some((w) => w.id === id)),
        });
      },

      focusWindow: (id) => {
        const s = get();
        const win = s.windows[id];
        if (!win) return;
        if (win.z !== s.zTop) {
          set({ zTop: s.zTop + 1, windows: { ...s.windows, [id]: { ...win, z: s.zTop + 1 } } });
        }
        const ui = useUI.getState();
        ui.setFocused(id);
        // Working in a window means the desk's sticker isn't what Ctrl+Z is about any more
        // (windows sit outside the board, whose own pointerdown clears the selection).
        if (ui.selectedSticker) ui.selectSticker(null);
      },

      setRect: (id, rect, opts = {}) => {
        const before = get().windows[id];
        if (!before) return;
        set((s) => (s.windows[id] ? { windows: { ...s.windows, [id]: { ...s.windows[id], ...rect } } } : s));
        if (opts.silent) return;
        const after = get().windows[id];
        const resized = after.w !== before.w || after.h !== before.h;
        recordGeom(`${resized ? 'Resized' : 'Moved'} ${titleOf(before)}`, { [id]: geomOf(before) }, { [id]: geomOf(after) }, { about: id, merge: opts.merge ? `rect:${id}:${resized}` : undefined });
      },

      minimize: (id) => {
        const before = get().windows[id];
        set((s) => (s.windows[id] ? { windows: { ...s.windows, [id]: { ...s.windows[id], minimized: true } } } : s));
        const ui = useUI.getState();
        if (ui.focusedId === id) ui.setFocused(null);
        if (before) recordGeom(`Put away ${titleOf(before)}`, { [id]: geomOf(before) }, { [id]: geomOf(get().windows[id]) }, { about: id });
        if (before && !before.minimized) growHeads(before);
      },

      restore: (id) => {
        const before = get().windows[id];
        set((s) =>
          s.windows[id]
            ? { zTop: s.zTop + 1, windows: { ...s.windows, [id]: { ...s.windows[id], ...bringOnScreen(s.windows[id], TOOLS[s.windows[id].type].aspect), minimized: false, z: s.zTop + 1 } } }
            : s,
        );
        useUI.getState().setFocused(id);
        if (before) recordGeom(`Brought back ${titleOf(before)}`, { [id]: geomOf(before) }, { [id]: geomOf(get().windows[id]) }, { about: id });
      },

      toggleMaximize: (id) => {
        const before = get().windows[id];
        set((s) => (s.windows[id] ? { windows: { ...s.windows, [id]: { ...s.windows[id], maximized: !s.windows[id].maximized } } } : s));
        if (before) recordGeom(`${before.maximized ? 'Unmaximized' : 'Maximized'} ${titleOf(before)}`, { [id]: geomOf(before) }, { [id]: geomOf(get().windows[id]) }, { about: id });
      },

      updateData: (id, patch, opts = {}) => {
        const win = get().windows[id];
        if (!win) return;
        const p = (typeof patch === 'function' ? patch(win.data as never) : patch) as Record<string, unknown>;
        set((s) => (s.windows[id] ? { windows: { ...s.windows, [id]: { ...s.windows[id], data: { ...s.windows[id].data, ...p } } } } : s));
        if (opts.record === false || TOOLS[win.type].undo === false || isReplaying()) return;
        const before: Record<string, unknown> = {};
        const after: Record<string, unknown> = {};
        for (const k of Object.keys(p)) {
          if (sameValue(win.data[k], p[k])) continue;
          before[k] = win.data[k];
          after[k] = p[k];
        }
        const keys = Object.keys(after).sort();
        if (!keys.length) return;
        record({
          lane: `win:${id}`,
          label: `Changed ${titleOf(win)}`,
          merge: opts.merge === false ? undefined : (opts.merge ?? `data:${keys.join(',')}`),
          undo: () => patchData(id, before),
          redo: () => patchData(id, after),
          ok: () => exists(id),
        });
      },

      switchMode: (id, type) => {
        const before = get().windows[id];
        if (!before || before.type === type || !TOOLS[type]) return;
        const { modes, links, linksMade, ...rest } = before.data as { modes?: Record<string, Record<string, unknown>>; links?: unknown; linksMade?: unknown };
        const stash: Record<string, Record<string, unknown>> = { ...(modes ?? {}), [before.type]: rest };
        const next = stash[type] ?? TOOLS[type].initialData();
        delete stash[type];
        const after: Win = { ...before, type, data: { ...next, modes: stash, ...(links ? { links } : {}), ...(linksMade ? { linksMade } : {}) } };
        const put = (w: Win) => useWorkspace.setState((s) => (s.windows[id] ? { windows: { ...s.windows, [id]: { ...w, x: s.windows[id].x, y: s.windows[id].y, z: s.windows[id].z } } } : s));
        put(after);
        if (isReplaying()) return;
        record({ lane: `win:${id}`, label: `Switched to ${titleOf(after)}`, undo: () => put(before), redo: () => put(after), ok: () => exists(id) });
      },

      clampAll: () =>
        set((s) => {
          const windows: Record<string, Win> = {};
          for (const w of Object.values(s.windows)) windows[w.id] = { ...w, ...clampToViewport(w) };
          return { windows };
        }),

      setMode: (mode) => set({ mode }),

      pushRecent: (r) =>
        set((s) => ({
          recent: [r, ...s.recent.filter((x) => !(x.windowId === r.windowId && x.label === r.label))].slice(0, 12),
        })),

      addTokens: (n) =>
        set((s) => {
          const tokens = s.progress.tokens + n;
          return { progress: { ...s.progress, tokens, tokensEarned: s.progress.tokensEarned + Math.max(0, n), graceSpent: graceStillSpent(tokens, !!s.progress.graceSpent) } };
        }),

      placeBet: (n) => {
        const p = get().progress;
        if (!Number.isInteger(n) || n < 1 || n > p.tokens) return false;
        set({ progress: { ...p, tokens: p.tokens - n } });
        return true;
      },

      payOut: (n) => {
        if (!Number.isInteger(n) || n <= 0) return;
        // Any casino win, however small, earns gambler's grace back: a third-place
        // duck that leaves you on 3 still gets topped up to 5.
        set((s) => ({ progress: { ...s.progress, tokens: s.progress.tokens + n, graceSpent: false } }));
      },

      gamblersGrace: () => {
        const p = get().progress;
        const add = graceTopUp(p.tokens, !!p.graceSpent);
        if (add) set({ progress: { ...p, tokens: p.tokens + add, graceSpent: true } });
        return add;
      },

      buyTicket: (kind, price) => {
        const p = get().progress;
        if (p.tokens < price) return false;
        // Paying the other-time-of-day price buys better odds (game/ship.ts, luckyWeight).
        const lucky = price > TICKET_PRICE ? 1 : 0;
        set({ progress: { ...p, tokens: p.tokens - price, tickets: { ...p.tickets, [kind]: p.tickets[kind] + 1 }, lucky: { ...p.lucky, [kind]: (p.lucky?.[kind] ?? 0) + lucky } } });
        return true;
      },

      redeemTicket: (kind) => {
        const p = get().progress;
        if (p.tickets[kind] < 1) return false;
        const lucky = Math.min(p.lucky?.[kind] ?? 0, p.tickets[kind]) > 0;
        set({
          progress: {
            ...p,
            tickets: { ...p.tickets, [kind]: p.tickets[kind] - 1 },
            lucky: { ...p.lucky, [kind]: Math.max(0, (p.lucky?.[kind] ?? 0) - 1) },
            trips: p.trips + 1,
          },
        });
        return lucky ? 'lucky' : 'plain';
      },

      recordCatch: (fishId, decorDrop) => {
        const p = get().progress;
        const fish = FISH_BY_ID[fishId];
        const newFish = !p.fishOwned.includes(fishId);
        const unlocked: string[] = [];
        let { decorOwned, decorShown, foods } = p;
        if (newFish && fish?.unlocks) {
          for (const d of fish.unlocks.decor ?? []) if (!decorOwned.includes(d)) (decorOwned = [...decorOwned, d]), (decorShown = [...decorShown, d]), unlocked.push(d);
          for (const f of fish.unlocks.food ?? []) if (!foods.includes(f)) (foods = [...foods, f]), unlocked.push(f);
        }
        if (decorDrop && !decorOwned.includes(decorDrop)) {
          decorOwned = [...decorOwned, decorDrop];
          decorShown = [...decorShown, decorDrop];
          unlocked.push(decorDrop);
        }
        set({
          progress: {
            ...p,
            fishOwned: newFish ? [...p.fishOwned, fishId] : p.fishOwned,
            fishSelected: p.fishSelected || fishId,
            catches: { ...p.catches, [fishId]: (p.catches[fishId] ?? 0) + 1 },
            decorOwned,
            decorShown,
            foods,
          },
        });
        return { newFish, unlocked };
      },

      toggleDecor: (id) =>
        set((s) => {
          const shown = s.progress.decorShown;
          return { progress: { ...s.progress, decorShown: shown.includes(id) ? shown.filter((d) => d !== id) : [...shown, id] } };
        }),

      recordSolve: () => {
        set((s) => ({ progress: { ...s.progress, solved: s.progress.solved + 1 } }));
        get().earnStickers(milestoneStickers(get().progress));
      },

      finishSet: () => {
        set((s) => ({ progress: { ...s.progress, setsFinished: s.progress.setsFinished + 1 }, nudge: true }));
        get().earnStickers(milestoneStickers(get().progress));
      },

      earnSticker: (kind) => {
        if (get().progress.stickersEarned.includes(kind)) return;
        set((s) => ({ progress: { ...s.progress, stickersEarned: [...s.progress.stickersEarned, kind] } }));
        useUI.getState().toast(`New sticker: ${STICKER_BY_KIND[kind]?.name ?? 'something shiny'}. It's in your backpack.`);
      },

      earnStickers: (kinds) => {
        const have = get().progress.stickersEarned;
        const fresh = [...new Set(kinds)].filter((k) => !have.includes(k) && STICKER_BY_KIND[k]);
        if (!fresh.length) return [];
        set((s) => ({ progress: { ...s.progress, stickersEarned: [...s.progress.stickersEarned, ...fresh] } }));
        const names = fresh.map((k) => STICKER_BY_KIND[k].name);
        const list = names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}` : names[0];
        useUI.getState().toast(`New sticker${fresh.length > 1 ? 's' : ''}: ${list}. ${fresh.length > 1 ? 'They’re' : 'It’s'} in your backpack.`);
        return fresh;
      },

      selectFish: (id, fromWin) => {
        set((s) => ({ progress: { ...s.progress, fishSelected: id } }));
        if (FISH_BY_ID[id]?.behavior?.hydra) return;
        const s = get();
        const bowls = Object.values(s.windows).filter((w) => w.type === 'fishbowl');
        if (bowls.length < 2) return;
        const keep = (fromWin && s.windows[fromWin]?.type === 'fishbowl' && s.windows[fromWin]) || bowls.find((w) => !w.data.head) || [...bowls].sort((a, b) => b.z - a.z)[0];
        const windows = { ...s.windows };
        for (const w of bowls) if (w.id !== keep.id) delete windows[w.id];
        const { head: _head, ...data } = keep.data;
        windows[keep.id] = { ...keep, data };
        set({ windows, stickers: withoutOrphans(s.stickers, windows, s.recentlyClosed) });
        const ui = useUI.getState();
        if (ui.focusedId && !windows[ui.focusedId]) ui.setFocused(null);
      },

      findSecretFish: (id) => {
        const p = get().progress;
        if (!FISH_BY_ID[id]?.secret || p.fishOwned.includes(id)) return false;
        set({ progress: { ...p, fishOwned: [...p.fishOwned, id], fishSelected: p.fishSelected || id } });
        return true;
      },

      masterTopics: (topics) => {
        const p = get().progress;
        const had = p.masteredTopics ?? [];
        const added = [...new Set(topics)].filter((t) => !had.includes(t));
        const now = [...had, ...added];
        if (added.length) set({ progress: { ...p, masteredTopics: now } });
        return { added, mastered: now.filter((t) => ALL_TOPICS.includes(t as ChallengeTopic)).length, all: masteredAll(now) };
      },

      setNudge: (on) => set({ nudge: on }),

      placeSticker: (kind, at, on) => {
        const id = uid('sticker');
        // Dropped onto a window: stick it there, where it landed.
        if (on && get().windows[on.winId]) {
          const st = { id, kind, x: Math.round(on.local.x), y: Math.round(on.local.y), rot: Math.round((Math.random() - 0.5) * 16), scale: 1, on: on.winId };
          set((s) => ({ stickers: [...s.stickers, st] }));
          recordSticker('Placed a sticker', id, null, st);
          return id;
        }
        const scale = currentScale();
        const { vw, vh } = viewport(scale);
        // `at` (a drop point) arrives as real pointer coordinates; everything
        // else here is logical, since stickers render through the scaled stage.
        const prefer = at ? { x: at.x / scale, y: at.y / scale } : { x: vw * (0.55 + Math.random() * 0.3), y: vh * (0.15 + Math.random() * 0.5) };
        // Stickers sit beneath windows, so never place one where something covers it.
        const s0 = get();
        const blockers = Object.values(s0.windows)
          .filter((w) => !w.minimized)
          .map((w) => {
            const meta = TOOLS[w.type];
            const h = meta.chrome === 'bare' && meta.aspect ? Math.round(w.w / meta.aspect) : w.maximized ? vh : w.h;
            return w.maximized ? { x: 0, y: 0, w: vw, h } : { x: w.x, y: w.y, w: w.w, h };
          });
        const btn = buttonXY(s0.settings.backpackPos ?? DEFAULT_POS, vw, vh);
        blockers.push({ x: btn.x, y: btn.y, w: BUTTON, h: BUTTON });
        const pos = findStickerSpot(blockers, s0.stickers, prefer, vw, vh);
        const st: PlacedSticker = { id, kind, x: Math.round(pos.x), y: Math.round(pos.y), rot: Math.round((Math.random() - 0.5) * 16), scale: 1 };
        set((s) => ({ stickers: [...s.stickers, st] }));
        recordSticker('Placed a sticker', id, null, st);
        return id;
      },

      updateSticker: (id, patch, opts = {}) => {
        const before = get().stickers.find((k) => k.id === id);
        set((s) => ({ stickers: s.stickers.map((k) => (k.id === id ? { ...k, ...patch } : k)) }));
        const after = get().stickers.find((k) => k.id === id);
        if (!before || !after || sameValue(before, after)) return;
        const keys = (Object.keys(patch) as (keyof PlacedSticker)[]).filter((k) => !sameValue(before[k], after[k])).sort();
        const label = keys.includes('scale') ? 'Resized a sticker' : keys.includes('rot') ? 'Turned a sticker' : 'Moved a sticker';
        // Nudging with the keys folds into one step.
        recordSticker(label, id, before, after, { merge: opts.merge ? `sticker:${id}:${keys.join(',')}` : undefined });
      },

      removeSticker: (id) => {
        const index = get().stickers.findIndex((k) => k.id === id);
        const removed = get().stickers[index];
        set((s) => ({ stickers: s.stickers.filter((k) => k.id !== id) }));
        if (!removed) return;
        const step = recordSticker('Peeled off a sticker', id, removed, null, { index });
        useUI.getState().toast('Sticker peeled off.', { label: 'Undo', run: () => undoEntry(step) });
      },

      setStrokes: (strokes, opts = {}) => {
        const before = opts.before ?? get().strokes;
        set({ strokes });
        if (opts.record === false || before === strokes) return;
        record({
          lane: 'ink',
          label: strokes.length < before.length ? (strokes.length ? 'Erased ink' : 'Cleared the board drawing') : 'Drew on the board',
          undo: () => set({ strokes: before }),
          redo: () => set({ strokes }),
        });
      },

      setSettings: (patch) => set((s) => ({ settings: { ...s.settings, ...patch } })),

      tidyUp: () => {
        const s = get();
        const visible = Object.values(s.windows).filter((w) => !w.minimized);
        if (!visible.length) return;
        const { vw, vh } = viewport();
        // Keep the edge with the backpack button clear.
        const edge = s.settings.backpackPos?.edge ?? 'bottom';
        const clear = BUTTON + 24;
        const area = {
          x0: 16 + (edge === 'left' ? clear : 0),
          y0: 16 + (edge === 'top' ? clear : 0),
          x1: vw - 16 - (edge === 'right' ? clear : 0),
          y1: vh - DOCK_SPACE - (edge === 'bottom' ? clear : 0),
        };
        const a = s.settings.arrange ?? DEFAULT_ARRANGE;
        const items = visible.map((w) => {
          const meta = TOOLS[w.type];
          const h = meta.chrome === 'bare' && meta.aspect ? Math.round(w.w / meta.aspect) : w.h;
          return { id: w.id, x: w.x, y: w.y, w: w.w, h, min: meta.min, resizable: meta.resizable && meta.chrome !== 'bare' };
        });
        const layout = tidyLayout(items, area, a.grid ? { gap: Math.min(a.gridSize, 24), align: a.gridSize } : { gap: 16 });
        const before = Object.fromEntries(visible.map((w) => [w.id, geomOf(w)]));
        const ui = useUI.getState();
        arrangeBriefly();
        set((st) => {
          const windows = { ...st.windows };
          for (const [id, b] of Object.entries(layout)) {
            const w = windows[id];
            if (!w) continue;
            const meta = TOOLS[w.type];
            windows[id] = { ...w, x: b.x, y: b.y, w: b.w, h: meta.chrome === 'bare' && meta.aspect ? Math.round(b.w / meta.aspect) : b.h, maximized: false };
          }
          return { windows };
        });
        const now = get().windows;
        const step = recordGeom('Tidied up', before, Object.fromEntries(Object.keys(before).filter((id) => now[id]).map((id) => [id, geomOf(now[id])])));
        ui.toast(`Tidied up ${visible.length} window${visible.length === 1 ? '' : 's'}.`, step == null ? undefined : { label: 'Undo', run: () => undoEntry(step) });
      },

      reset: (what) => {
        const s0 = get();
        const all = what === 'everything';
        const snap: Partial<WorkspaceState> = {};
        if (what === 'drawing') snap.strokes = s0.strokes;
        if (what === 'stickers' || what === 'windows') snap.stickers = s0.stickers;
        if (what === 'windows') Object.assign(snap, { windows: s0.windows, recentlyClosed: s0.recentlyClosed, zTop: s0.zTop });
        if (what === 'windows' || all) useUI.getState().setFocused(null);
        if (what === 'drawing' || what === 'everything') set({ strokes: [] });
        if (what === 'stickers' || what === 'everything') set({ stickers: [] });
        if (what === 'windows' || what === 'everything') set((s) => ({ windows: {}, recentlyClosed: [], zTop: 10, stickers: s.stickers.filter((k) => !k.on) }));
        if (what === 'progress' || what === 'everything') set({ progress: initialProgress });
        if (what === 'everything') set({ recent: [], mode: 'cheat', settings: initialSettings, nudge: false, introSeen: [], guideSeen: [] });
        // Progress is synced and counted against the account, so a reset of it is final (the button asks twice).
        if (what === 'progress') return null;
        if (all) {
          clearHistory();
          return null;
        }
        const label = { drawing: 'Cleared the board drawing', windows: 'Cleared the desk', stickers: 'Peeled off every sticker' }[what];
        return record({ lane: 'desk', label, undo: () => set(snap), redo: () => get().reset(what) });
      },
    }),
    {
      name: 'uji.workspace',
      version: 2,
      storage: createJSONStorage(() => localStorage),
      // v1 → v2: points became tokens, the menu window moved into the backpack.
      migrate: (persisted, version) => {
        const s = (persisted ?? {}) as Record<string, any>;
        if (version < 2) {
          const prog = s.progress ?? {};
          if (prog.points != null) {
            prog.tokens = prog.points;
            prog.tokensEarned = prog.points;
            delete prog.points;
          }
          s.progress = prog;
          const windows: Record<string, Win> = {};
          for (const [id, w] of Object.entries((s.windows ?? {}) as Record<string, Win>)) if ((w.type as string) !== 'menu') windows[id] = w;
          s.windows = windows;
          s.recentlyClosed = ((s.recentlyClosed ?? []) as Win[]).filter((w) => (w.type as string) !== 'menu');
        }
        return s as WorkspaceState;
      },
      // Nested objects get defaults for any fields added since the save was written.
      merge: (persisted, current) => {
        const p = (persisted ?? {}) as Partial<WorkspaceState>;
        return {
          ...current,
          ...p,
          progress: { ...current.progress, ...p.progress, tickets: { ...current.progress.tickets, ...p.progress?.tickets }, lucky: { ...current.progress.lucky, ...p.progress?.lucky } },
          settings: { ...current.settings, ...p.settings, arrange: { ...current.settings.arrange, ...p.settings?.arrange } },
        };
      },
    },
  ),
);

// Another tab of UJI saved: take its copy. Without this each tab kept working from its own
// stale copy and the last one to save overwrote the other's work (and, signed in, its
// account: a stale tab could sync an old token count over newly earned tokens).
// Rehydrating doesn't save back, so tabs can't echo each other.
if (typeof window !== 'undefined' && window.addEventListener) {
  window.addEventListener('storage', (e) => {
    if (e.key === 'uji.workspace' && e.newValue) {
      // The other tab's changes replace this tab's: its undo steps may no longer fit.
      clearHistory();
      void useWorkspace.persist.rehydrate();
    }
  });
}

export function useWindowData<T extends Record<string, unknown>>(id: string): [T, (patch: Partial<T> | ((d: T) => Partial<T>), opts?: DataOpts) => void] {
  const data = useWorkspace((s) => s.windows[id]?.data) as T;
  const update = useWorkspace((s) => s.updateData);
  return [data ?? ({} as T), (patch, opts) => update<T>(id, patch, opts)];
}

/** Problem types the solvers handle; paused while a Challenge set is running. */
export const SOLVER_TYPES: WindowType[] = [
  'standardToSlope',
  'slopeFromPoints',
  'pointSlope',
  'systems',
  'quadratic',
  'factoring',
  'pythag',
  'area',
  'trig',
  'midsegment',
  'isosceles',
  'linearEq',
  'triangleAngles',
  'centroid',
  'stats',
  'sequences',
  'kinematics',
  'forces',
  'energy',
  'momentum',
  'circular',
  'rotation',
  'oscillations',
  'fluids',
  'nuclearDecay',
  'electronConfig',
];

/** True while a Challenge set is in progress (even minimized), so the solvers can't be used to cheat. */
export function isPracticeRunning(windows: Record<string, Win>): boolean {
  return Object.values(windows).some((w) => w.type === 'challenge' && w.data.phase === 'playing');
}

export function usePracticeLock(): boolean {
  return useWorkspace((s) => isPracticeRunning(s.windows));
}

/** What's on the desk right now, as boxes, for snapping against (minus one window, the one being moved). */
export function deskBoxes(excludeId: string): { x: number; y: number; w: number; h: number }[] {
  return Object.values(useWorkspace.getState().windows)
    .filter((w) => w.id !== excludeId && !w.minimized && !w.maximized)
    .map((w) => {
      const meta = TOOLS[w.type];
      return { x: w.x, y: w.y, w: w.w, h: meta.chrome === 'bare' && meta.aspect ? Math.round(w.w / meta.aspect) : w.h };
    });
}
