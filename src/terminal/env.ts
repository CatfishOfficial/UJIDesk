import type { AssistMode, Settings, WindowType } from '../state/types';
import type { BagView } from '../state/ui';
import type { PythonRuntime } from '../python/runtime';
import type { AskResult, UjiLine } from './ask';
import type { NamedOffer } from '../links/linkedNames';

/** A saved note, as commands see it (scripts are notes with code). */
export interface NoteInfo {
  id: string;
  name: string;
  text: string;
  code?: string;
}

/** A window as commands see it. */
export interface WinInfo {
  id: string;
  type: WindowType;
  title: string;
  /** What the bag would call it ("Timer 4:59", a sticky's first line). */
  label: string;
  z: number;
  minimized: boolean;
  maximized: boolean;
  x: number;
  y: number;
  w: number;
  h: number;
  data: Record<string, unknown>;
}

/** Something `open` can open: a tool by its names, with the data it opens with (a calculator model). */
export interface Openable {
  type: WindowType;
  label: string;
  /** Lowercase names and keywords it answers to. */
  names: string[];
  data?: Record<string, unknown>;
}

/**
 * Everything a command can do to the desk. The terminal never reaches the
 * stores any other way, so tests hand commands a fake that records calls.
 */
export interface DeskEnv {
  now(): number;
  /** The terminal's own window. */
  selfId(): string | null;
  /** The last window focused that isn't the terminal ("this"). */
  thisId(): string | null;
  /** Open windows, oldest first (the order `ls` numbers them in). */
  windows(): WinInfo[];
  /** Recently closed windows, newest first. */
  closed(): WinInfo[];
  openables(): Openable[];
  practiceLocked(): boolean;
  /** Problem tools, which pause during practice. */
  isSolver(type: WindowType): boolean;
  openWindow(type: WindowType, opts?: { data?: Record<string, unknown>; focus?: boolean }): string;
  closeWindow(id: string): void;
  reopenClosed(id: string): void;
  focus(id: string): void;
  minimize(id: string): void;
  restore(id: string): void;
  toggleMaximize(id: string): void;
  setRect(id: string, rect: Partial<{ x: number; y: number; w: number; h: number }>): void;
  pulse(id: string): void;
  tidy(): void;
  updateData(id: string, patch: Record<string, unknown>): void;
  closeSelf(): void;
  openSettings(): void;
  setBackpack(open: boolean, view?: BagView): void;
  mode(): AssistMode;
  setMode(m: AssistMode): void;
  settings(): Settings;
  setSettings(patch: Partial<Settings>): void;
  toast(text: string): void;
  /** Undoes (or redoes) the last change on a window, or on the desk with null. Returns what it was, or null. */
  undo(dir: 'undo' | 'redo', win: string | null): string | null;
  copy(text: string): Promise<void>;
  download(name: string, text: string): void;
  sendToGraph(text: string): void;
  /** Values shared by the windows linked to the Terminal. */
  linked(): NamedOffer[];
  /** Shares an answer with the windows linked to the Terminal. */
  shareAnswer(value: number): void;
  launchProblem(type: WindowType, inputs?: Record<string, string>): string;
  /** The app's one Python (src/python/runtime.ts). */
  python: Pick<PythonRuntime, 'run' | 'repl' | 'restart' | 'ensure' | 'getState' | 'busyWith'>;
  notes(): NoteInfo[];
  /** Asks the AI (api/ask.ts), streaming its answer to onText, and formulas or tools for UJI to onLine. */
  ask(prompt: string, opts: { signal: AbortSignal; onText: (t: string) => void; onLine?: (l: UjiLine) => void }): Promise<AskResult>;

  /** Saved desks, newest first (the bag's order). */
  desks(): DeskInfo[];
  deskOps: {
    /** Saves the board into its desk (or as a new one). Returns the desk's name. */
    save(name?: string): string;
    saveAs(name?: string): string;
    /** These two replace every window, so the terminal reopens itself after. */
    open(id: string): void;
    create(): void;
    rename(id: string, name: string): void;
    duplicate(id: string): void;
    /** With an Undo toast. */
    remove(id: string): void;
    /** Every saved desk, with one Undo toast. Returns how many. */
    removeAll(): number;
  };
  /** Opens the Terminal again (after a desk switch replaced every window). */
  reopenTerminal(): void;

  noteOps: {
    /** Opens a note in a scratchpad (a script in Code mode). Returns the window. */
    open(id: string): string | null;
    rename(id: string, name: string): void;
    duplicate(id: string): void;
    /** With an Undo toast. */
    remove(id: string): void;
  };

  draw(): DrawInfo;
  setDraw(patch: Partial<Pick<DrawInfo, 'on' | 'tool' | 'color' | 'shapes'>>): void;
  /** Clears the whiteboard's ink, with an Undo toast. */
  clearInk(): void;

  account(): AccountInfo;
  openAuth(mode: 'signIn' | 'signUp' | 'forgot'): void;
  syncNow(): Promise<void>;
  /** The Settings button's sign-out: saves first, then clears this device. */
  signOut(): Promise<void>;

  /** BETA ONLY (see src/state/feedback.ts). */
  feedback: {
    ready: boolean;
    send(body: string): Promise<string | null>;
    load(): Promise<{ entries: { id: string; body: string; createdAt: number }[] } | { error: string }>;
  };

  /** Problems solved lately, newest first. */
  recent(): RecentInfo[];
  /** Opens the backpack's photo reader, the only place a photo is chosen. */
  openImport(): void;

  /** Tokens, fish, decor and stickers, read-only. */
  arcade(): ArcadeInfo;
  /** Only ever acts on what the student already owns; each returns false (and does nothing) otherwise. */
  arcadeOps: {
    pickFish(id: string): boolean;
    toggleDecor(id: string): boolean;
    placeSticker(kind: string): boolean;
  };
}

export interface ArcadeInfo {
  tokens: number;
  tokensEarned: number;
  solved: number;
  setsFinished: number;
  trips: number;
  tickets: { day: number; night: number };
  /** The whole roster, in the bag's order. */
  fish: { id: string; name: string; rarity: string; owned: boolean; caught: number; selected: boolean }[];
  decor: { id: string; name: string; owned: boolean; shown: boolean }[];
  /** `earn` is how to get a locked one; starter-sheet stickers are always there. */
  stickers: { kind: string; name: string; have: boolean; earn?: string }[];
}

export interface DeskInfo {
  id: string;
  name: string;
  updatedAt: number;
  windows: number;
  /** The desk the board is now. */
  current: boolean;
}

export type DrawTool = 'pen' | 'highlighter' | 'line' | 'rect' | 'ellipse' | 'eraser';

export interface DrawInfo {
  on: boolean;
  tool: DrawTool;
  color: string;
  shapes: boolean;
  strokes: number;
}

export interface AccountInfo {
  status: 'off' | 'loading' | 'signedOut' | 'signedIn';
  email: string | null;
  sync: 'idle' | 'saving' | 'saved' | 'offline' | 'error';
}

export interface RecentInfo {
  windowId: string;
  type: WindowType;
  label: string;
  input: Record<string, string>;
  ts: number;
}
