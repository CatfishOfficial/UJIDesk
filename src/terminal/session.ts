import { createEngine, type Engine } from './engine';
import type { DeskEnv, Openable, WinInfo } from './env';
import { deskCommands } from './commands/desk';
import { toolCommands } from './commands/tools';
import { problemCommands } from './commands/problems';
import { funCommands } from './commands/fun';
import { pythonCommands } from './commands/python';
import { aiCommands } from './commands/ai';
import { formulaCommands } from './commands/formula';
import { fileCommands } from './commands/files';
import { drawingCommands } from './commands/drawing';
import { accountCommands } from './commands/account';
import { exportCommands } from './commands/export';
import { arcadeCommands } from './commands/arcade';
import { chemCommands } from './commands/chem';
import { askAI } from './ask';
import { python } from '../python/runtime';
import { deleteNote, duplicateNote, openNote, renameNote, useNotes } from '../state/notes';
import { deleteAllDesks, deleteDesk, duplicateDesk, newDesk, openDesk, renameDesk, saveDesk, saveDeskAsNew, useDesks } from '../state/desks';
import { useAccount } from '../state/account';
import { signOutAndClear, syncNow } from '../state/sync';
import { feedbackReady, loadFeedback, sendFeedback } from '../state/feedback';
import { useWorkspace, isPracticeRunning, SOLVER_TYPES } from '../state/store';
import { useUI } from '../state/ui';
import { redo, undo, undoEntry } from '../state/history';
import { launchProblem } from '../state/problems';
import { TOOLS } from '../data/tools';
import { BACKPACK_ITEMS } from '../data/catalog';
import { KITS } from '../kits/meta';
import { byRarity, visibleFish } from '../data/fish';
import { DECOR } from '../data/decor';
import { STICKERS } from '../data/stickers';
import { useFeed } from '../links/feed';
import { sourcesOf } from '../links/links';
import { sendToGraph } from '../components/tools/bridge';
import { windowLabel } from '../components/windows/windowLabel';
import type { Win, WindowType } from '../state/types';

/**
 * The one terminal session: its engine (history, aliases, scrollback) lives
 * here, outside React, so minimizing, closing and reopening the Terminal, or
 * switching desks, never loses what's in it.
 */

let selfId: string | null = null;
let lastOther: string | null = null;

// "this" = the last window worked in that isn't the terminal.
useUI.subscribe((s, prev) => {
  if (s.focusedId && s.focusedId !== prev.focusedId && s.focusedId !== selfId && useWorkspace.getState().windows[s.focusedId]) lastOther = s.focusedId;
});

const info = (w: Win): WinInfo => ({ id: w.id, type: w.type, title: TOOLS[w.type]?.title ?? w.type, label: windowLabel(w), z: w.z, minimized: w.minimized, maximized: w.maximized, x: w.x, y: w.y, w: w.w, h: w.h, data: w.data });

/** Short names first: what `tools` lists and Tab offers. */
const PRIMARY: Partial<Record<WindowType, string>> = {
  calculator: 'calc',
  scratchpad: 'pad',
  sticky: 'sticky',
  reference: 'formulas',
  periodicTable: 'periodic',
  standardToSlope: 'standard',
  ...Object.fromEntries(KITS.map((k) => [k.type, k.names[0]])),
  slopeFromPoints: 'slope',
  pointSlope: 'pointslope',
  systems: 'systems',
  quadratic: 'quadratic',
  factoring: 'factoring',
  pythag: 'pythag',
  area: 'area',
  trig: 'trig',
  midsegment: 'midsegment',
  isosceles: 'isosceles',
  linearEq: 'equation',
  triangleAngles: 'angles',
  centroid: 'centroid',
  stats: 'stats',
  sequences: 'sequences',
  formula: 'formula',
  kinematics: 'kinematics',
  forces: 'forces',
  energy: 'energy',
  momentum: 'momentum',
  circular: 'circular',
  rotation: 'rotation',
  oscillations: 'oscillations',
  fluids: 'fluids',
  simulation: 'sim',
  nuclearDecay: 'decay',
  electronConfig: 'electrons',
  atomModel: 'atom',
  bonding: 'bond',
  fishbowl: 'bowl',
  tripOnDaShip: 'ship',
  challenge: 'practice',
  terminal: 'terminal',
  graph: 'graph',
};

let lastAnswer: number | null = null;
/** The last thing `calc` worked out, for linked windows. Called again when the Terminal's window opens. */
export function publishAnswer() {
  if (!selfId || !useWorkspace.getState().windows[selfId]) return;
  useFeed.getState().publish(selfId, { title: 'Terminal', quantities: lastAnswer === null ? [] : [{ key: 'answer', label: 'Terminal answer', symbol: 'ans', value: lastAnswer }], series: [] });
}

let openableCache: Openable[] | null = null;
function openables(): Openable[] {
  if (openableCache) return openableCache;
  const out: Openable[] = [];
  const firstWord = (s: string) => s.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean)[0] ?? s.toLowerCase();
  for (const item of BACKPACK_ITEMS) {
    if (item.action.kind !== 'open') continue;
    const { type, data } = item.action;
    const primary = data ? firstWord(item.name) : (PRIMARY[type] ?? firstWord(item.name));
    out.push({ type, data, label: item.name, names: [primary, item.name.toLowerCase(), TOOLS[type].title.toLowerCase(), item.id.toLowerCase(), ...(item.keywords ?? []).map((k) => k.toLowerCase())] });
  }
  // Windows that aren't in the bag's tool list still open by name.
  for (const type of Object.keys(TOOLS) as WindowType[]) {
    if (out.some((o) => o.type === type && !o.data)) continue;
    out.push({ type, label: TOOLS[type].title, names: [PRIMARY[type] ?? firstWord(TOOLS[type].title), TOOLS[type].title.toLowerCase()] });
  }
  return (openableCache = out);
}

const env: DeskEnv = {
  now: () => Date.now(),
  selfId: () => selfId,
  thisId: () => (lastOther && useWorkspace.getState().windows[lastOther] ? lastOther : null),
  windows: () =>
    Object.values(useWorkspace.getState().windows)
      .sort((a, b) => a.id.localeCompare(b.id))
      .map(info),
  closed: () => useWorkspace.getState().recentlyClosed.map(info),
  openables,
  practiceLocked: () => isPracticeRunning(useWorkspace.getState().windows),
  isSolver: (type) => SOLVER_TYPES.includes(type),
  openWindow: (type, opts = {}) => useWorkspace.getState().openWindow(type, { data: opts.data, near: selfId ?? undefined, focus: opts.focus }),
  closeWindow: (id) => useWorkspace.getState().closeWindow(id),
  reopenClosed: (id) => useWorkspace.getState().reopenClosed(id),
  focus: (id) => useWorkspace.getState().focusWindow(id),
  minimize: (id) => useWorkspace.getState().minimize(id),
  restore: (id) => useWorkspace.getState().restore(id),
  toggleMaximize: (id) => useWorkspace.getState().toggleMaximize(id),
  setRect: (id, rect) => useWorkspace.getState().setRect(id, rect),
  pulse: (id) => useUI.getState().pulseWindow(id),
  tidy: () => useWorkspace.getState().tidyUp(),
  updateData: (id, patch) => useWorkspace.getState().updateData(id, patch),
  closeSelf: () => {
    if (selfId) useWorkspace.getState().closeWindow(selfId);
  },
  openSettings: () => useUI.getState().setBackpack(true, 'settings'),
  setBackpack: (open, view) => useUI.getState().setBackpack(open, view),
  mode: () => useWorkspace.getState().mode,
  setMode: (m) => useWorkspace.getState().setMode(m),
  settings: () => useWorkspace.getState().settings,
  setSettings: (p) => useWorkspace.getState().setSettings(p),
  toast: (t) => useUI.getState().toast(t),
  undo: (dir, win) => {
    const e = dir === 'undo' ? undo(win ? { win } : {}) : redo(win ? { win } : {});
    return e ? e.label : null;
  },
  copy: (text) => navigator.clipboard.writeText(text),
  download: (name, text) => {
    const url = URL.createObjectURL(new Blob([text], { type: 'text/plain' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  },
  sendToGraph: (text) => sendToGraph(selfId ?? '', text),
  linked: () => {
    const { feeds } = useFeed.getState();
    return selfId ? sourcesOf(selfId).flatMap((p) => (feeds[p]?.quantities ?? []).map((q) => ({ ...q, from: p, title: feeds[p].title }))) : [];
  },
  shareAnswer: (value) => {
    lastAnswer = value;
    publishAnswer();
  },
  launchProblem: (type, inputs) => launchProblem(type, inputs, { near: selfId ?? undefined }),
  python,
  ask: (prompt, opts) => askAI(prompt, opts),
  notes: () => [...useNotes.getState().notes].sort((a, b) => b.updatedAt - a.updatedAt).map((n) => ({ id: n.id, name: n.name, text: n.text, code: n.code })),

  desks: () => {
    const current = useWorkspace.getState().deskId;
    return [...useDesks.getState().desks].sort((a, b) => b.updatedAt - a.updatedAt).map((d) => ({ id: d.id, name: d.name, updatedAt: d.updatedAt, windows: Object.keys(d.snapshot.windows).length, current: d.id === current }));
  },
  deskOps: {
    save: (name) => saveDesk(name).name,
    saveAs: (name) => saveDeskAsNew(name).name,
    open: openDesk,
    create: newDesk,
    rename: renameDesk,
    duplicate: duplicateDesk,
    remove: deleteDesk,
    removeAll: deleteAllDesks,
  },
  reopenTerminal: () => openTerminal(),

  noteOps: {
    open: openNote,
    rename: renameNote,
    duplicate: duplicateNote,
    remove: deleteNote,
  },

  draw: () => {
    const ui = useUI.getState();
    return { on: ui.drawMode, tool: ui.drawTool, color: ui.drawColor, shapes: ui.shapeAssist, strokes: useWorkspace.getState().strokes.length };
  },
  setDraw: (p) => {
    const ui = useUI.getState();
    if (p.tool) ui.setDrawTool(p.tool);
    if (p.color) ui.setDrawColor(p.color);
    if (p.shapes !== undefined) ui.setShapeAssist(p.shapes);
    if (p.on !== undefined) ui.setDrawMode(p.on);
  },
  clearInk: () => {
    const step = useWorkspace.getState().reset('drawing');
    useUI.getState().toast('Cleared the board drawing.', step == null ? undefined : { label: 'Undo', run: () => undoEntry(step) });
  },

  account: () => {
    const a = useAccount.getState();
    return { status: a.status, email: a.email, sync: a.sync };
  },
  openAuth: (mode) => useAccount.getState().openDialog(mode),
  syncNow: () => syncNow(),
  signOut: () => signOutAndClear(),

  // BETA ONLY (see src/state/feedback.ts).
  feedback: { ready: feedbackReady, send: sendFeedback, load: loadFeedback },

  recent: () => useWorkspace.getState().recent.map((r) => ({ windowId: r.windowId, type: r.type, label: r.label, input: r.input, ts: r.ts })),
  openImport: () => {
    const ui = useUI.getState();
    ui.setBackpack(true, 'home');
    ui.setImportOpen(true);
  },
  arcade: () => {
    const p = useWorkspace.getState().progress;
    return {
      tokens: p.tokens,
      tokensEarned: p.tokensEarned,
      solved: p.solved,
      setsFinished: p.setsFinished,
      trips: p.trips,
      tickets: { ...p.tickets },
      fish: byRarity(visibleFish(p.fishOwned)).map((f) => ({ id: f.id, name: f.name, rarity: f.rarity, owned: p.fishOwned.includes(f.id), caught: p.catches[f.id] ?? 0, selected: p.fishSelected === f.id })),
      decor: DECOR.map((d) => ({ id: d.id, name: d.name, owned: p.decorOwned.includes(d.id), shown: p.decorShown.includes(d.id) })),
      stickers: STICKERS.map((s) => ({ kind: s.kind, name: s.name, have: !s.earn || p.stickersEarned.includes(s.kind), earn: s.earn })),
    };
  },
  // Checked again here, so nothing from the terminal can reach what isn't owned.
  arcadeOps: {
    pickFish: (id) => {
      const ws = useWorkspace.getState();
      if (!ws.progress.fishOwned.includes(id)) return false;
      ws.selectFish(id);
      return true;
    },
    toggleDecor: (id) => {
      const ws = useWorkspace.getState();
      if (!ws.progress.decorOwned.includes(id)) return false;
      ws.toggleDecor(id);
      return true;
    },
    placeSticker: (kind) => {
      const ws = useWorkspace.getState();
      const s = STICKERS.find((x) => x.kind === kind);
      if (!s || (s.earn && !ws.progress.stickersEarned.includes(kind))) return false;
      ws.placeSticker(kind);
      return true;
    },
  },
};

const storage = {
  get: (k: string) => {
    try {
      return localStorage.getItem(k);
    } catch {
      return null;
    }
  },
  set: (k: string, v: string) => {
    try {
      localStorage.setItem(k, v);
    } catch {
      /* storage full or blocked */
    }
  },
};

let engine: Engine | null = null;
let welcomed = false;

/** The terminal's engine, made on first use. `winId` is the Terminal window showing it. */
export function terminal(winId?: string): Engine {
  if (winId) selfId = winId;
  if (!engine) {
    engine = createEngine({ env, storage });
    engine.register([...deskCommands, ...toolCommands, ...chemCommands, ...problemCommands, ...pythonCommands, ...aiCommands, ...formulaCommands, ...fileCommands, ...exportCommands, ...drawingCommands, ...accountCommands, ...arcadeCommands, ...funCommands]);
  }
  if (!welcomed) {
    welcomed = true;
    engine.welcome();
  }
  return engine;
}

/** Opens the Terminal, or brings it forward (the Konami code, the bag). */
export function openTerminal() {
  const ws = useWorkspace.getState();
  const open = Object.values(ws.windows).find((w) => w.type === 'terminal');
  if (open) {
    ws.restore(open.id);
    ws.focusWindow(open.id);
  } else ws.openWindow('terminal');
}
