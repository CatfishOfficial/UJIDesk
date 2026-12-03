/**
 * Messages between the app and Python's worker (src/python/worker.ts). Pure
 * types and tiny helpers, so both sides (and tests) share one definition.
 */

/** The app → the worker. */
export type ToWorker =
  | { type: 'init'; indexURL: string }
  /** A whole program: a fresh __main__ each time. */
  | { type: 'run'; id: number; code: string; filename: string; prefilled: string[] }
  /** One line typed at the >>> prompt; variables carry over between lines. */
  | { type: 'repl'; id: number; line: string; prefilled: string[] }
  /** The answer to input() (null: the student ended input, which is EOFError). `interrupt`: stop the program here instead (KeyboardInterrupt), keeping Python loaded. */
  | { type: 'stdin'; id: number; line: string | null; interrupt?: true };

/** The worker → the app. */
export type FromWorker =
  | { type: 'progress'; text: string }
  | { type: 'ready'; python: string; jspi: boolean }
  | { type: 'out'; id: number; stream: 'stdout' | 'stderr'; text: string }
  /** input() is waiting for a line. Whatever it printed as the prompt arrived as output just before. */
  | { type: 'stdinRequest'; id: number }
  /** A program or REPL line finished: 'more' means the >>> line needs a continuation (...); 'exit' is exit() at the >>> prompt; 'stopped' is an interrupt while it waited for input(). */
  | { type: 'done'; id: number; status: 'ok' | 'error' | 'more' | 'exit' | 'stopped' }
  | { type: 'fatal'; error: string };

/** How a run ended, as the app sees it. */
export type PyStatus = 'ok' | 'error' | 'more' | 'exit' | 'stopped' | 'busy' | 'failed';

/** Where Pyodide's files are, for this build. */
export const pyodideIndexURL = (origin: string, version: string) => new URL(`/pyodide/${version}/`, origin).href;
