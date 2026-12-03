/**
 * Python's worker: Pyodide (CPython compiled to WebAssembly) running off the
 * page's thread, so a busy or endless program never freezes UJI. It's loaded
 * from this site (/pyodide/<version>/, see vite.config.ts) on first use. One
 * program or REPL line runs at a time; the app (src/python/runtime.ts) decides
 * whose turn it is and stops a runaway one by ending this worker.
 */
import type { PyodideAPI } from 'pyodide';
import type { FromWorker, ToWorker } from './protocol';

const post = (m: FromWorker) => (self as unknown as { postMessage(m: FromWorker): void }).postMessage(m);

/**
 * Runs inside Python once at start (as "<uji>", so these frames can be left out
 * of tracebacks): input() that asks the app for a line, and the two ways code
 * runs: a whole program in a fresh __main__, or one REPL line at a time.
 */
const HELPER = String.raw`
import sys, builtins, traceback, codeop

_uji_compiler = codeop.CommandCompiler()
_uji_buffer = []
_uji_repl_globals = {"__name__": "__main__", "__builtins__": builtins}
_uji_prefilled = []
# Whether this run came with lines typed in advance, so running out of them can say so.
_uji_had_prefilled = [False]

def _uji_input(prompt=""):
    if prompt:
        sys.stdout.write(str(prompt))
    sys.stdout.flush()
    if _uji_prefilled:
        line = _uji_prefilled.pop(0)
        sys.stdout.write(line + "\n")
        return line
    from pyodide.ffi import can_run_sync, run_sync
    if not can_run_sync():
        if _uji_had_prefilled[0]:
            raise EOFError("input() ran out of the lines typed in advance; add another line to the Input box (or to py --input)")
        raise EOFError("input() can't wait for typing in this browser yet; it works in Chrome and Edge. Type the answers in advance: the Input box, or py --input")
    line = run_sync(_uji_read_line())
    if line is None:
        if _uji_take_interrupt():
            raise KeyboardInterrupt
        raise EOFError("input ended (Ctrl+D)")
    return line

builtins.input = _uji_input

def _uji_report(e):
    tb = e.__traceback__
    while tb is not None and tb.tb_frame.f_code.co_filename == "<uji>":
        tb = tb.tb_next
    traceback.print_exception(type(e), e, tb)
    if isinstance(e, ModuleNotFoundError):
        name = (e.name or "").split(".")[0] or "that module"
        print(f"(Only Python's standard library is in UJI for now, so {name} isn't available.)", file=sys.stderr)

def _uji_flush():
    for s in (sys.stdout, sys.stderr):
        try:
            s.flush()
        except Exception:
            pass

def _uji_run(code, filename, prefilled):
    _uji_prefilled[:] = list(prefilled)
    _uji_had_prefilled[0] = bool(_uji_prefilled)
    g = {"__name__": "__main__", "__builtins__": builtins, "__file__": filename}
    try:
        exec(compile(code, filename, "exec"), g)
        return "ok"
    except SystemExit as e:
        if e.code not in (None, 0):
            print(e.code, file=sys.stderr)
            return "error"
        return "ok"
    except KeyboardInterrupt:
        return "stopped"
    except BaseException as e:
        _uji_report(e)
        return "error"
    finally:
        _uji_flush()

def _uji_repl(line, prefilled):
    _uji_prefilled[:] = list(prefilled)
    _uji_had_prefilled[0] = bool(_uji_prefilled)
    _uji_buffer.append(line)
    source = "\n".join(_uji_buffer)
    try:
        code = _uji_compiler(source, "<stdin>", "single")
    except (SyntaxError, OverflowError, ValueError) as e:
        _uji_buffer.clear()
        traceback.print_exception(type(e), e, None)
        _uji_flush()
        return "error"
    if code is None:
        # A blank line ends a block, as in python's own REPL: "while True:" then
        # Enter is an IndentationError, not "..." forever. (Not inside a """string""".)
        if len(_uji_buffer) > 1 and not line.strip():
            try:
                code = compile(source + "\n", "<stdin>", "single")
            except SyntaxError as e:
                if "triple-quoted" in str(e):
                    return "more"
                _uji_buffer.clear()
                traceback.print_exception(type(e), e, None)
                _uji_flush()
                return "error"
        else:
            return "more"
    _uji_buffer.clear()
    try:
        exec(code, _uji_repl_globals)
        return "ok"
    except SystemExit:
        return "exit"
    except KeyboardInterrupt:
        return "stopped"
    except BaseException as e:
        _uji_report(e)
        return "error"
    finally:
        _uji_flush()
`;

let py: PyodideAPI | null = null;
let current = 0;

// Output is sent in batches, by size and time: while Python runs, this worker's own timers
// can't fire, so each write checks whether it's been long enough. Streams stay in order.
const queue: { stream: 'stdout' | 'stderr'; text: string }[] = [];
let queued = 0;
let lastSent = 0;
const flush = () => {
  for (const q of queue) post({ type: 'out', id: current, stream: q.stream, text: q.text });
  queue.length = 0;
  queued = 0;
  lastSent = performance.now();
};
const writer = (stream: 'stdout' | 'stderr') => {
  const decoder = new TextDecoder();
  return {
    isatty: true,
    write(buf: Uint8Array) {
      const text = decoder.decode(buf, { stream: true });
      const last = queue[queue.length - 1];
      if (last?.stream === stream) last.text += text;
      else queue.push({ stream, text });
      queued += text.length;
      if (queued > 8192 || performance.now() - lastSent > 30) flush();
      return buf.length;
    },
  };
};

/** input(): what's been printed goes first (it's the prompt), then wait for the app's answer. */
let answer: ((line: string | null) => void) | null = null;
/** Set when the app stops a program that's waiting for input(): that input() raises KeyboardInterrupt. */
let interrupted = false;
const readLine = () =>
  new Promise<string | null>((resolve) => {
    flush();
    answer = resolve;
    post({ type: 'stdinRequest', id: current });
  });

/** Whether Python's files are already kept on this device (by the service worker), so starting won't download them. */
async function filesKept(indexURL: string): Promise<boolean> {
  try {
    return !!(await caches.match(`${indexURL}pyodide.asm.wasm`));
  } catch {
    return false;
  }
}

async function init(indexURL: string) {
  post({ type: 'progress', text: (await filesKept(indexURL)) ? 'Starting Python…' : 'Downloading Python (about 10 MB, just this once)…' });
  const mod = (await import(/* @vite-ignore */ `${indexURL}pyodide.mjs`)) as { loadPyodide: (o: { indexURL: string }) => Promise<PyodideAPI> };
  py = await mod.loadPyodide({ indexURL });
  py.setStdout(writer('stdout'));
  py.setStderr(writer('stderr'));
  py.globals.set('_uji_read_line', readLine);
  py.globals.set('_uji_take_interrupt', () => {
    const was = interrupted;
    interrupted = false;
    return was;
  });
  py.runPython(HELPER, { filename: '<uji>' });
  const version = String(py.runPython('import sys; sys.version.split()[0]'));
  post({ type: 'ready', python: version, jspi: typeof (WebAssembly as unknown as { Suspending?: unknown }).Suspending === 'function' });
}

self.onmessage = async (e: MessageEvent<ToWorker>) => {
  const m = e.data;
  try {
    if (m.type === 'init') return await init(m.indexURL);
    if (m.type === 'stdin') {
      // An answer meant for a program that already ended never reaches the next one.
      if (m.id !== current) return;
      const a = answer;
      answer = null;
      if (m.interrupt) interrupted = true;
      a?.(m.interrupt ? null : m.line);
      return;
    }
    if (!py) throw new Error('Python is not loaded yet.');
    current = m.id;
    let status: string;
    if (m.type === 'run') {
      py.globals.set('_uji_src', m.code);
      py.globals.set('_uji_name', m.filename);
      py.globals.set('_uji_pre', py.toPy(m.prefilled));
      status = String(await py.runPythonAsync('_uji_run(_uji_src, _uji_name, _uji_pre)', { filename: '<uji>' }));
    } else {
      py.globals.set('_uji_line', m.line);
      py.globals.set('_uji_pre', py.toPy(m.prefilled));
      status = String(await py.runPythonAsync('_uji_repl(_uji_line, _uji_pre)', { filename: '<uji>' }));
    }
    flush();
    interrupted = false;
    post({ type: 'done', id: m.id, status: status === 'more' || status === 'ok' || status === 'exit' || status === 'stopped' ? status : 'error' });
  } catch (err) {
    flush();
    post({ type: 'fatal', error: (err as Error)?.message ?? String(err) });
  }
};
