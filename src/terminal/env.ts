import type { AssistMode, Settings, WindowType } from '../state/types';
import type { BagView } from '../state/ui';
import type { PythonRuntime } from '../python/runtime';
import type { AskResult } from './ask';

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
  launchProblem(type: WindowType, inputs?: Record<string, string>): string;
  /** The app's one Python (src/python/runtime.ts). */
  python: Pick<PythonRuntime, 'run' | 'repl' | 'restart' | 'ensure' | 'getState' | 'busyWith'>;
  notes(): NoteInfo[];
  /** Asks the AI (api/ask.ts), streaming its answer to onText. */
  ask(prompt: string, opts: { signal: AbortSignal; onText: (t: string) => void }): Promise<AskResult>;
}
