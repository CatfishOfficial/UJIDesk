import { python, type PyJob } from './runtime';
import type { PyStatus } from './protocol';
import { useWorkspace } from '../state/store';

/**
 * What a scratchpad's Run printed, kept per window in memory (never in window
 * data, which is saved and synced on every change). The pad reads it with
 * useSyncExternalStore. Closing the pad stops its program.
 */

export interface OutChunk {
  text: string;
  err: boolean;
}

export interface PadRun {
  chunks: OutChunk[];
  /** null while nothing has run (the output pane stays hidden). */
  status: null | 'running' | PyStatus;
  /** input() is waiting for a line. */
  asking: boolean;
}

const EMPTY: PadRun = { chunks: [], status: null, asking: false };
const runs = new Map<string, PadRun>();
const jobs = new Map<string, { job: PyJob; answer: ((line: string | null) => void) | null }>();
const listeners = new Map<string, Set<() => void>>();

export const getPadRun = (id: string): PadRun => runs.get(id) ?? EMPTY;

export function subscribePad(id: string, fn: () => void) {
  let set = listeners.get(id);
  if (!set) listeners.set(id, (set = new Set()));
  set.add(fn);
  return () => void set!.delete(fn);
}

function set(id: string, patch: Partial<PadRun>) {
  runs.set(id, { ...getPadRun(id), ...patch });
  listeners.get(id)?.forEach((fn) => fn());
}

function append(id: string, text: string, err: boolean) {
  const chunks = getPadRun(id).chunks;
  const last = chunks[chunks.length - 1];
  // Joining same-stream text keeps the list short however much is printed.
  set(id, { chunks: last && last.err === err ? [...chunks.slice(0, -1), { text: last.text + text, err }] : [...chunks, { text, err }] });
}

let watching = false;
function watchClosing() {
  if (watching) return;
  watching = true;
  useWorkspace.subscribe((s) => {
    for (const id of [...runs.keys()]) {
      if (s.windows[id]) continue;
      jobs.get(id)?.job.stop();
      jobs.delete(id);
      runs.delete(id);
      listeners.delete(id);
    }
  });
}

/** Runs a pad's code (a fresh program each time). Resolves with how it ended. */
/** `prefilled`: lines input() reads first (the pad's Input box). */
export async function runPad(id: string, code: string, filename = 'scratchpad.py', prefilled: string[] = []): Promise<PyStatus> {
  if (jobs.has(id)) return 'busy';
  watchClosing();
  set(id, { chunks: [], status: 'running', asking: false });
  const entry: { job: PyJob; answer: ((line: string | null) => void) | null } = { job: null as unknown as PyJob, answer: null };
  entry.job = python.run(
    code,
    {
      stdout: (t) => append(id, t, false),
      stderr: (t) => append(id, t, true),
      readLine: () =>
        new Promise<string | null>((resolve) => {
          entry.answer = (line) => {
            entry.answer = null;
            set(id, { asking: false });
            // What was typed shows after its prompt, like a terminal.
            if (line !== null) append(id, `${line}\n`, false);
            resolve(line);
          };
          set(id, { asking: true });
        }),
    },
    { owner: 'Scratchpad', filename, prefilled },
  );
  jobs.set(id, entry);
  const status = await entry.job.done;
  jobs.delete(id);
  if (status === 'busy') append(id, `Python is busy in the ${python.busyWith() ?? 'Terminal'}. Stop that program first.\n`, true);
  if (status === 'failed') append(id, `Python couldn't start: ${python.getState().error || 'unknown problem'}\n`, true);
  if (status === 'stopped') append(id, '\n[stopped]\n', true);
  set(id, { status, asking: false });
  return status;
}

/** The line typed for input() (null: end of input). */
export function answerPad(id: string, line: string | null) {
  jobs.get(id)?.answer?.(line);
}

export function stopPad(id: string) {
  jobs.get(id)?.job.stop();
}

export function clearPad(id: string) {
  if (jobs.has(id)) return;
  set(id, { chunks: [], status: null, asking: false });
}
