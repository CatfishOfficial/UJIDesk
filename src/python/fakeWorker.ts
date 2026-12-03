import { PythonRuntime, type WorkerLike } from './runtime';
import type { FromWorker, ToWorker } from './protocol';

const INTERRUPT = Symbol('KeyboardInterrupt');

/**
 * A pretend Python worker for tests (only tests import this). It understands a
 * tiny script, one instruction per line:
 *   print <text>     prints text and a newline
 *   err <text>       prints to stderr
 *   input <prompt>   prints the prompt, waits for a line, then prints "got <line>"
 *   fail             ends with an error
 *   hang             never finishes (until stopped)
 *   stubborn         asks for input() forever, shrugging off KeyboardInterrupt
 * At the >>> prompt, a line ending in ":" asks for more, and exit() leaves.
 */
export class FakeWorker implements WorkerLike {
  onmessage: ((e: MessageEvent<FromWorker>) => void) | null = null;
  onerror: ((e: ErrorEvent) => void) | null = null;
  terminated = false;
  sent: ToWorker[] = [];
  private stdin: ((line: string | null | typeof INTERRUPT) => void) | null = null;

  constructor(private opts: { jspi?: boolean; failInit?: string } = {}) {}

  private emit(m: FromWorker) {
    queueMicrotask(() => {
      if (!this.terminated) this.onmessage?.({ data: m } as MessageEvent<FromWorker>);
    });
  }

  postMessage(m: ToWorker) {
    this.sent.push(m);
    if (m.type === 'init') {
      if (this.opts.failInit) return this.emit({ type: 'fatal', error: this.opts.failInit });
      return this.emit({ type: 'ready', python: '3.13.2', jspi: this.opts.jspi ?? true });
    }
    if (m.type === 'stdin') {
      const r = this.stdin;
      this.stdin = null;
      return r?.(m.interrupt ? INTERRUPT : m.line);
    }
    void this.exec(m);
  }

  private async exec(m: Extract<ToWorker, { type: 'run' | 'repl' }>) {
    const id = m.id;
    const out = (text: string, stream: 'stdout' | 'stderr' = 'stdout') => this.emit({ type: 'out', id, stream, text });
    const src = m.type === 'run' ? m.code : m.line;
    if (m.type === 'repl') {
      if (src.trim() === 'exit()') return this.emit({ type: 'done', id, status: 'exit' });
      if (src.trimEnd().endsWith(':')) return this.emit({ type: 'done', id, status: 'more' });
    }
    for (const line of src.split('\n')) {
      const t = line.trimStart();
      const op = t.split(' ')[0];
      const arg = t.slice(op.length + 1);
      if (op === 'print') out(`${arg}\n`);
      else if (op === 'err') out(`${arg}\n`, 'stderr');
      else if (op === 'fail') {
        out('Traceback (most recent call last):\nValueError: nope\n', 'stderr');
        return this.emit({ type: 'done', id, status: 'error' });
      } else if (op === 'hang') return;
      else if (op === 'stubborn') {
        for (;;) {
          await new Promise((r) => {
            this.stdin = r;
            this.emit({ type: 'stdinRequest', id });
          });
          if (this.terminated) return;
        }
      } else if (op === 'input') {
        out(arg);
        const answer = await new Promise<string | null | typeof INTERRUPT>((r) => {
          this.stdin = r;
          this.emit({ type: 'stdinRequest', id });
        });
        if (answer === INTERRUPT) return this.emit({ type: 'done', id, status: 'stopped' });
        if (answer === null) {
          out('EOFError\n', 'stderr');
          return this.emit({ type: 'done', id, status: 'error' });
        }
        out(`got ${answer}\n`);
      }
    }
    this.emit({ type: 'done', id, status: 'ok' });
  }

  terminate() {
    this.terminated = true;
  }
}

/** A runtime on fake workers; `workers` lists every one it started. */
export function fakePython(opts: ConstructorParameters<typeof FakeWorker>[0] = {}) {
  const workers: FakeWorker[] = [];
  const runtime = new PythonRuntime(
    () => {
      const w = new FakeWorker(opts);
      workers.push(w);
      return w;
    },
    () => 'http://test/pyodide/0.29.4/',
  );
  return { runtime, workers };
}
