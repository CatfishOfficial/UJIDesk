import { createEngine, type Engine } from './engine';
import type { DeskEnv, Openable, WinInfo } from './env';
import { deskCommands } from './commands/desk';
import { toolCommands } from './commands/tools';
import { problemCommands } from './commands/problems';
import { funCommands } from './commands/fun';
import { pythonCommands } from './commands/python';
import { aiCommands } from './commands/ai';
import { askAI } from './ask';
import { python } from '../python/runtime';
import { useNotes } from '../state/notes';
import { useWorkspace, isPracticeRunning, SOLVER_TYPES } from '../state/store';
import { useUI } from '../state/ui';
import { redo, undo } from '../state/history';
import { launchProblem } from '../state/problems';
import { TOOLS } from '../data/tools';
import { BACKPACK_ITEMS } from '../data/catalog';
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
  stats: 'stats',
  sequences: 'sequences',
  nuclearDecay: 'decay',
  electronConfig: 'electrons',
  fishbowl: 'bowl',
  tripOnDaShip: 'ship',
  challenge: 'practice',
  terminal: 'terminal',
  graph: 'graph',
};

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
  launchProblem: (type, inputs) => launchProblem(type, inputs, { near: selfId ?? undefined }),
  python,
  ask: (prompt, opts) => askAI(prompt, opts),
  notes: () => useNotes.getState().notes.map((n) => ({ id: n.id, name: n.name, text: n.text, code: n.code })),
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
    engine.register([...deskCommands, ...toolCommands, ...problemCommands, ...pythonCommands, ...aiCommands, ...funCommands]);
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
