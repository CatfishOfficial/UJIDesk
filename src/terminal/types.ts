import type { DeskEnv } from './env';

/**
 * The terminal's shapes. Output is structured (spans with a style), never HTML,
 * so nothing a command prints (or a student types) can inject markup.
 */
export type Style = 'ok' | 'err' | 'warn' | 'dim' | 'hl' | 'gold' | 'bold' | 'echo' | 'prompt' | 'stdout' | 'stderr';

export interface Span {
  text: string;
  style?: Style;
  /** Clicking it runs this command line. */
  run?: string;
}

export interface OutputLine {
  id: number;
  spans: Span[];
  /** Keep spacing exactly (ASCII art, tables). */
  pre?: boolean;
  /** Art that keeps its own colour (the cow, the logo). */
  art?: 'cow' | 'logo';
}

/** What the input row is waiting for: a command, a line for a running program, or a confirmation. */
export interface EngineState {
  busy: boolean;
  queued: number;
  awaiting: null | { kind: 'line' | 'confirm'; prompt: string; mask: boolean };
  /** A full-window effect showing until it's dismissed (any key or click). */
  effect: null | { name: EffectName; label: string };
  /**
   * Something slow is going on (a chain, Python starting, a purge). How it
   * looks depends on config glitter: rain or fire when lively, a small badge
   * otherwise. `ending` asks the fire to burn down before it's gone.
   */
  loading: null | { label: string; fire?: boolean; ending?: boolean };
  /** Fireworks playing over the output (switching glitter to lively); a new number each time. */
  fireworks: number;
}

export type EffectName = 'matrix' | 'fire' | 'fireworks';

export type ConfirmTier = 1 | 2 | 3 | 4 | 5;

/** Thrown into a running command when the student presses Ctrl+C. */
export class Cancelled extends Error {
  constructor() {
    super('Cancelled');
  }
}

export type Group = 'shell' | 'windows' | 'tools' | 'problems' | 'files' | 'drawing' | 'account' | 'arcade' | 'settings' | 'fun';

export const GROUP_TITLE: Record<Group, string> = {
  shell: 'SHELL',
  windows: 'WINDOWS',
  tools: 'TOOLS',
  problems: 'PROBLEMS',
  files: 'DESKS & NOTES',
  drawing: 'DRAWING',
  account: 'ACCOUNT',
  arcade: 'ARCADE',
  settings: 'SETTINGS',
  fun: 'FUN',
};

export interface CommandContext {
  /** The name it was called by (an alias, or the real name). */
  name: string;
  /** The arguments, split like a shell would (quotes respected). */
  argv: string[];
  /** Everything after the command name, untouched. Raw commands use this. */
  rest: string;
  signal: AbortSignal;
  env: DeskEnv;
  print(text?: string, style?: Style): void;
  printSpans(spans: Span[], opts?: { pre?: boolean }): void;
  /** Streamed text (a program's output): it joins the unfinished line until a newline ends it. */
  write(text: string, style?: Style): void;
  /** Removes the unfinished line and returns its text (a program's input() prompt). */
  takePartial(): string;
  /** Rows of columns, padded to line up. */
  table(rows: string[][], opts?: { head?: boolean; styles?: (Style | undefined)[] }): void;
  readLine(opts?: { prompt?: string; mask?: boolean }): Promise<string | null>;
  confirm(tier: ConfirmTier, what?: string): Promise<boolean>;
  sleep(ms: number): Promise<void>;
  /** Shows a full-window effect until the student presses a key or clicks (or Ctrl+C). */
  effect(name: EffectName, label?: string): Promise<void>;
  /** Shows that something slow is going on, until the returned function is called (or the command ends). */
  loading(label: string): () => void;
  /** Runs another command line inside this one (loop, sudoseq, aliases). */
  run(line: string): Promise<number>;
  config(key: string): string;
}

export interface Command {
  name: string;
  aliases?: string[];
  group: Group;
  /** One line for help. */
  summary: string;
  /** How to call it, shown in help: "open <tool>". */
  usage?: string;
  /** More lines for "help <command>". */
  details?: string[];
  /**
   * true: | stays part of the arguments (math: |x|), though ; and && still chain.
   * 'line': the whole rest of the line is its argument, chains and all (loop, sudoseq, alias, code).
   */
  raw?: boolean | 'line';
  /** Left out of help (listed by sudohelp). */
  hidden?: boolean;
  /** Left out of sudohelp too: an easter egg to stumble on. */
  secret?: boolean;
  /** Paused while a Challenge set is running, the same as the solvers. */
  practice?: 'block';
  /** Suggestions for the argument being typed (Tab). */
  complete?(argIndex: number, argv: string[], env: DeskEnv): string[];
  run(ctx: CommandContext): Promise<number | void> | number | void;
}

/** Key-value storage (localStorage in the app, a Map in tests). */
export interface KV {
  get(key: string): string | null;
  set(key: string, value: string): void;
}
