import { pyodideIndexURL, type FromWorker, type PyStatus, type ToWorker } from './protocol';

/**
 * Python for the whole app: one worker (src/python/worker.ts), started the first
 * time anything runs Python, shared by the Terminal and every scratchpad. One
 * program runs at a time; asking while another owner's program runs gets
 * "busy". Stopping a program ends the worker (a browser can't interrupt
 * WebAssembly from outside without extra site-wide headers), so the next run
 * starts Python again: quick once its files are cached.
 */

/** Where a running program's output goes, and where input() gets its lines. */
export interface PyIO {
  stdout(text: string): void;
  stderr(text: string): void;
  /** input() wants a line; what it printed as its prompt came through stdout just before. */
  readLine(): Promise<string | null>;
}

export interface PyJob {
  done: Promise<PyStatus>;
  stop(): void;
}

export interface PyState {
  phase: 'off' | 'loading' | 'ready' | 'running' | 'failed';
  /** Who's running a program now ("Terminal", "Scratchpad"). */
  owner: string | null;
  python: string;
  /** Whether input() can wait for typing here (Chrome and Edge can). */
  jspi: boolean;
  error: string;
  progress: string;
}

/** More than this much output from one run is cut off, so print floods can't freeze the page. */
export const OUTPUT_CAP = 400_000;

export interface WorkerLike {
  postMessage(m: ToWorker): void;
  terminate(): void;
  onmessage: ((e: MessageEvent<FromWorker>) => void) | null;
  onerror: ((e: ErrorEvent) => void) | null;
}

export class PythonRuntime {
  private worker: WorkerLike | null = null;
  private ready: Promise<void> | null = null;
  private seq = 1;
  private job: { id: number; owner: string; io: PyIO; resolve: (s: PyStatus) => void; chars: number; capped: boolean } | null = null;
  private state: PyState = { phase: 'off', owner: null, python: '', jspi: false, error: '', progress: '' };
  private listeners = new Set<() => void>();

  constructor(
    private makeWorker: () => WorkerLike,
    private indexURL: () => string,
  ) {}

  getState = () => this.state;
  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => void this.listeners.delete(fn);
  };
  private set(patch: Partial<PyState>) {
    this.state = { ...this.state, ...patch };
    for (const fn of this.listeners) fn();
  }

  /** Starts Python if it isn't running yet. */
  ensure(): Promise<void> {
    if (this.ready) return this.ready;
    this.set({ phase: 'loading', error: '', progress: '' });
    const w = this.makeWorker();
    this.worker = w;
    this.ready = new Promise<void>((resolve, reject) => {
      w.onmessage = (e) => this.onMessage(e.data, resolve, reject);
      w.onerror = (e) => {
        const error = e.message || 'Python could not start.';
        this.fail(error);
        reject(new Error(error));
      };
      w.postMessage({ type: 'init', indexURL: this.indexURL() });
    });
    // A failed start can be tried again.
    this.ready.catch(() => {
      this.ready = null;
    });
    return this.ready;
  }

  private fail(error: string) {
    this.worker?.terminate();
    this.worker = null;
    this.ready = null;
    const j = this.job;
    this.job = null;
    this.set({ phase: 'failed', owner: null, error });
    j?.resolve('failed');
  }

  private onMessage(m: FromWorker, resolve: () => void, reject: (e: Error) => void) {
    const j = this.job;
    switch (m.type) {
      case 'progress':
        return this.set({ progress: m.text });
      case 'ready':
        this.set({ phase: j ? 'running' : 'ready', python: m.python, jspi: m.jspi, progress: '' });
        return resolve();
      case 'out': {
        if (!j || j.id !== m.id || j.capped) return;
        j.chars += m.text.length;
        if (j.chars > OUTPUT_CAP) {
          j.capped = true;
          j.io.stderr('\n[output cut off: that’s a lot of printing. Stop the program if it’s still going.]\n');
          return;
        }
        return m.stream === 'stdout' ? j.io.stdout(m.text) : j.io.stderr(m.text);
      }
      case 'stdinRequest':
        if (!j || j.id !== m.id) return;
        void j.io.readLine().then(
          (line) => this.worker?.postMessage({ type: 'stdin', id: m.id, line }),
          () => this.worker?.postMessage({ type: 'stdin', id: m.id, line: null }),
        );
        return;
      case 'done':
        if (!j || j.id !== m.id) return;
        this.job = null;
        this.set({ phase: 'ready', owner: null });
        return j.resolve(m.status);
      case 'fatal':
        this.fail(m.error);
        return reject(new Error(m.error));
    }
  }

  private start(owner: string, io: PyIO, msg: (id: number) => ToWorker): PyJob {
    if (this.job) return { done: Promise.resolve('busy'), stop() {} };
    const id = this.seq++;
    let resolveJob!: (s: PyStatus) => void;
    const done = new Promise<PyStatus>((r) => (resolveJob = r));
    this.job = { id, owner, io, resolve: resolveJob, chars: 0, capped: false };
    this.set({ owner, phase: this.state.phase === 'ready' ? 'running' : this.state.phase });
    this.ensure().then(
      () => {
        if (this.job?.id !== id) return;
        this.set({ phase: 'running' });
        this.worker?.postMessage(msg(id));
      },
      () => {
        if (this.job?.id === id) {
          this.job = null;
          resolveJob('failed');
        }
      },
    );
    return { done, stop: () => this.stop(id) };
  }

  /** A whole program, in a fresh __main__. */
  run(code: string, io: PyIO, opts: { owner: string; filename?: string; prefilled?: string[] }): PyJob {
    return this.start(opts.owner, io, (id) => ({ type: 'run', id, code, filename: opts.filename ?? '<stdin>', prefilled: opts.prefilled ?? [] }));
  }

  /** One line at the >>> prompt; variables carry over until Python restarts. */
  repl(line: string, io: PyIO, opts: { owner: string; prefilled?: string[] }): PyJob {
    return this.start(opts.owner, io, (id) => ({ type: 'repl', id, line, prefilled: opts.prefilled ?? [] }));
  }

  /** Who's running something, if anyone. */
  busyWith(): string | null {
    return this.job?.owner ?? null;
  }

  private stop(id: number) {
    if (this.job?.id !== id) return;
    const j = this.job;
    this.job = null;
    this.worker?.terminate();
    this.worker = null;
    this.ready = null;
    this.set({ phase: 'off', owner: null, progress: '' });
    j.resolve('stopped');
  }

  /** Starts Python over: every variable is gone. */
  restart() {
    if (this.job) this.stop(this.job.id);
    this.worker?.terminate();
    this.worker = null;
    this.ready = null;
    this.set({ phase: 'off', owner: null, progress: '' });
  }
}

/** The app's one Python. */
export const python = new PythonRuntime(
  () => new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' }) as unknown as WorkerLike,
  () => pyodideIndexURL(location.origin, __PYODIDE_VERSION__),
);
