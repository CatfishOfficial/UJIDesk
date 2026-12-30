import { createEngine, type Engine } from './engine';
import type { AccountInfo, ArcadeInfo, DeskEnv, DeskInfo, DrawInfo, NoteInfo, Openable, RecentInfo, WinInfo } from './env';
import type { Settings, WindowType } from '../state/types';
import { fakePython } from '../python/fakeWorker';

/**
 * A pretend desk for tests: records what commands ask for, and holds a few
 * windows. Only tests import this.
 */
export interface FakeDesk extends DeskEnv {
  calls: [string, ...unknown[]][];
  wins: WinInfo[];
  locked: boolean;
  deskList: DeskInfo[];
  noteList: NoteInfo[];
  drawState: DrawInfo;
  acct: AccountInfo;
  recents: RecentInfo[];
  arcadeState: ArcadeInfo;
}

export const ARCADE: () => ArcadeInfo = () => ({
  tokens: 42,
  tokensEarned: 120,
  solved: 37,
  setsFinished: 4,
  trips: 3,
  tickets: { day: 1, night: 0 },
  fish: [
    { id: 'performative', name: 'Performative Male Fish', rarity: 'common', owned: true, caught: 2, selected: true },
    { id: 'gold', name: 'Goldie', rarity: 'rare', owned: true, caught: 1, selected: false },
    { id: 'secret', name: 'Secret Fish', rarity: 'legendary', owned: false, caught: 0, selected: false },
  ],
  decor: [
    { id: 'books', name: "Women's literature", owned: true, shown: false },
    { id: 'castle', name: 'Castle', owned: false, shown: false },
  ],
  stickers: [
    { kind: 'nice', name: 'nice.', have: true },
    { kind: 'streak', name: 'On a roll', have: false, earn: 'Finish 3 sets' },
  ],
});

export const win = (id: string, type: WindowType, over: Partial<WinInfo> = {}): WinInfo => ({ id, type, title: type, label: type, z: 1, minimized: false, maximized: false, x: 0, y: 0, w: 300, h: 200, data: {}, ...over });

export const OPENABLES: Openable[] = [
  { type: 'graph', label: 'Graph paper', names: ['graph', 'graph paper'] },
  { type: 'calculator', label: 'Calculator', names: ['calc', 'calculator'] },
  { type: 'calculator', label: 'Scientific calculator', names: ['scientific', 'scientific calculator'], data: { model: 'scientific' } },
  { type: 'quadratic', label: 'Quadratic formula', names: ['quadratic', 'quadratic formula'] },
  { type: 'sequences', label: 'Sequences & series', names: ['sequences', 'sequences & series'] },
  { type: 'scratchpad', label: 'Scratchpad', names: ['pad', 'scratchpad'] },
  { type: 'timer', label: 'Timer', names: ['timer'] },
];

export function fakeDesk(over: Partial<FakeDesk> = {}): FakeDesk {
  const calls: FakeDesk['calls'] = [];
  const rec =
    (name: string, ret?: unknown) =>
    (...args: unknown[]) => {
      calls.push([name, ...args]);
      return ret as never;
    };
  let settings = { theme: 'light', grid: true, motion: 'system', tips: true, uiScale: 1, arrange: { grid: false, gridSize: 24, windows: false, guides: false } } as Settings;
  const d: FakeDesk = {
    calls,
    wins: [],
    locked: false,
    deskList: [],
    noteList: [],
    drawState: { on: false, tool: 'pen', color: 'graphite', shapes: false, strokes: 0 },
    acct: { status: 'signedOut', email: null, sync: 'idle' },
    recents: [],
    openImport: rec('openImport'),
    arcadeState: ARCADE(),
    arcade: () => d.arcadeState,
    // Like the real desk, these refuse anything not owned (the commands should refuse first).
    arcadeOps: {
      pickFish: (id) => (calls.push(['pickFish', id]), !!d.arcadeState.fish.find((f) => f.id === id)?.owned),
      toggleDecor: (id) => (calls.push(['toggleDecor', id]), !!d.arcadeState.decor.find((f) => f.id === id)?.owned),
      placeSticker: (kind) => (calls.push(['placeSticker', kind]), !!d.arcadeState.stickers.find((s) => s.kind === kind)?.have),
    },
    now: () => 1_000_000,
    selfId: () => 'term',
    thisId: () => null,
    windows: () => d.wins,
    closed: () => [],
    openables: () => OPENABLES,
    practiceLocked: () => d.locked,
    isSolver: (t) => ['quadratic', 'sequences', 'factoring'].includes(t),
    openWindow: rec('openWindow', 'new-win'),
    closeWindow: rec('closeWindow'),
    reopenClosed: rec('reopenClosed'),
    focus: rec('focus'),
    minimize: rec('minimize'),
    restore: rec('restore'),
    toggleMaximize: rec('toggleMaximize'),
    setRect: rec('setRect'),
    pulse: rec('pulse'),
    tidy: rec('tidy'),
    updateData: rec('updateData'),
    closeSelf: rec('closeSelf'),
    openSettings: rec('openSettings'),
    setBackpack: rec('setBackpack'),
    mode: () => 'cheat',
    setMode: rec('setMode'),
    settings: () => settings,
    setSettings: (p) => {
      calls.push(['setSettings', p]);
      settings = { ...settings, ...p };
    },
    toast: rec('toast'),
    undo: (dir, w) => {
      calls.push(['undo', dir, w]);
      return 'Moved Graph';
    },
    copy: async (t) => void calls.push(['copy', t]),
    download: rec('download'),
    sendToGraph: rec('sendToGraph'),
    linked: () => [],
    shareAnswer: rec('shareAnswer'),
    launchProblem: rec('launchProblem', 'solver-win'),
    python: fakePython().runtime,
    notes: () => d.noteList,
    ask: async () => ({ ok: false, error: 'no AI in tests' }),
    desks: () => d.deskList,
    deskOps: {
      save: (n) => (calls.push(['desk.save', n]), n ?? 'Desk 1'),
      saveAs: (n) => (calls.push(['desk.saveAs', n]), n ?? 'Desk 2'),
      open: rec('desk.open'),
      create: rec('desk.create'),
      rename: rec('desk.rename'),
      duplicate: rec('desk.duplicate'),
      remove: rec('desk.remove'),
      removeAll: () => (calls.push(['desk.removeAll']), d.deskList.length),
    },
    reopenTerminal: rec('reopenTerminal'),
    noteOps: { open: rec('note.open', 'pad-win'), rename: rec('note.rename'), duplicate: rec('note.duplicate'), remove: rec('note.remove') },
    draw: () => d.drawState,
    setDraw: (p) => {
      calls.push(['setDraw', p]);
      d.drawState = { ...d.drawState, ...p };
    },
    clearInk: rec('clearInk'),
    account: () => d.acct,
    openAuth: rec('openAuth'),
    syncNow: async () => void calls.push(['syncNow']),
    signOut: async () => void calls.push(['signOut']),
    feedback: {
      ready: true,
      send: async (b) => (calls.push(['feedback.send', b]), null),
      load: async () => ({ entries: [{ id: 'f1', body: 'Love the fish', createdAt: 900_000 }] }),
    },
    recent: () => d.recents,
    ...over,
  };
  return d;
}

/** An engine on a fake desk with in-memory storage, plus the text it has printed. */
export function rig(over: Partial<FakeDesk> = {}, extra: Parameters<Engine['register']>[0] = []) {
  const desk = fakeDesk(over);
  const store = new Map<string, string>();
  const eng = createEngine({ env: desk, storage: { get: (k) => store.get(k) ?? null, set: (k, v) => void store.set(k, v) }, fx: { delay: 0, purge: 0, settle: 0 } });
  eng.register(extra);
  const out = () => eng.getSnapshot().lines.map((l) => l.spans.map((s) => s.text).join('')).join('\n');
  return { eng, desk, store, out };
}
