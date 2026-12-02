import { Suspense, lazy, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Play, Square, SquareTerminal, X } from 'lucide-react';
import { answerPad, clearPad, getPadRun, runPad, stopPad, subscribePad } from '../../../python/padOutput';
import { python } from '../../../python/runtime';

const CodeEditor = lazy(() => import('./CodeEditor'));

export const usePadRun = (winId: string) =>
  useSyncExternalStore(
    (fn) => subscribePad(winId, fn),
    () => getPadRun(winId),
  );
const usePython = () => useSyncExternalStore(python.subscribe, python.getState);

/** Runs a pad's code; the filename shows in tracebacks. */
export const runPadCode = (winId: string, code: string, name?: string) => void runPad(winId, code, `${(name || 'scratchpad').replace(/\.py$/i, '')}.py`);

/** The Run / Stop / Run-in-Terminal buttons for the pad's toolbar in Code mode. */
export function PadCodeActions({ winId, code, name }: { winId: string; code: string; name?: string }) {
  const run = usePadRun(winId);
  const running = run.status === 'running';
  return (
    <>
      {running ? (
        <button type="button" className="btn btn-sm pad-run is-stop" onClick={() => stopPad(winId)} title="Stop the program (Esc)">
          <Square size={12} /> <span>Stop</span>
        </button>
      ) : (
        <button type="button" className="btn btn-sm pad-run" onClick={() => runPadCode(winId, code, name)} disabled={!code.trim()} title="Run (Ctrl+Enter)">
          <Play size={12} /> <span>Run</span>
        </button>
      )}
      <button
        type="button"
        className="btn btn-quiet btn-sm btn-icon"
        disabled={!code.trim() || running}
        aria-label="Run in the Terminal"
        title="Run in the Terminal"
        onClick={() => {
          void import('../../../terminal/session').then(({ openTerminal, terminal }) => {
            openTerminal();
            // This pad was the last window worked in, so "py pad" means it.
            terminal().submit('py pad');
          });
        }}
      >
        <SquareTerminal size={14} />
      </button>
    </>
  );
}

/** Code mode's body: the editor, and what the last Run printed underneath. */
export function PadCode({ winId, code, name, onChange }: { winId: string; code: string; name?: string; onChange: (code: string) => void }) {
  const run = usePadRun(winId);
  const py = usePython();
  const outRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [answer, setAnswer] = useState('');
  const running = run.status === 'running';

  // Output sticks to the bottom as it arrives; the answer box takes the keyboard when input() asks.
  useEffect(() => {
    const el = outRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [run.chunks, run.asking]);
  useEffect(() => {
    if (run.asking) inputRef.current?.focus({ preventScroll: true });
  }, [run.asking]);

  const onRun = () => {
    if (!running) runPadCode(winId, code, name);
  };

  return (
    <div
      className="pad-code"
      onKeyDown={(e) => {
        if (e.key === 'Escape' && running && !(e.target as HTMLElement).closest('.cm-editor')) {
          e.stopPropagation();
          stopPad(winId);
        }
      }}
    >
      <Suspense fallback={<textarea className="pad-code-editor pad-code-fallback" value={code} onChange={(e) => onChange(e.target.value)} aria-label="Python code" spellCheck={false} />}>
        <CodeEditor value={code} onChange={onChange} onRun={onRun} label="Python code" />
      </Suspense>
      {run.status !== null && (
        <div className="pad-out" ref={outRef} role="log" aria-label="Program output">
          <div className="pad-out-head">
            <span>{running ? (py.phase === 'loading' ? 'Starting Python… (the first time downloads about 10 MB)' : 'Running…') : statusLabel(run.status)}</span>
            {!running && (
              <button type="button" className="pad-out-x" onClick={() => clearPad(winId)} aria-label="Close output" title="Close output">
                <X size={12} />
              </button>
            )}
          </div>
          <pre className="pad-out-text">
            {run.chunks.map((c, i) => (
              <span key={i} className={c.err ? 'is-err' : undefined}>
                {c.text}
              </span>
            ))}
            {run.asking && (
              <input
                ref={inputRef}
                className="pad-out-input"
                value={answer}
                onChange={(e) => setAnswer(e.target.value)}
                aria-label="Answer for input()"
                spellCheck={false}
                autoComplete="off"
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    answerPad(winId, answer);
                    setAnswer('');
                  } else if (e.key === 'd' && e.ctrlKey) {
                    e.preventDefault();
                    e.stopPropagation();
                    answerPad(winId, null);
                    setAnswer('');
                  }
                }}
              />
            )}
          </pre>
          {!py.jspi && py.phase !== 'off' && !running && run.chunks.some((c) => c.text.includes('input()')) && <p className="pad-out-note">input() needs Chrome or Edge for now.</p>}
        </div>
      )}
    </div>
  );
}

function statusLabel(s: string | null) {
  if (s === 'ok') return 'Finished';
  if (s === 'error') return 'Stopped with an error';
  if (s === 'stopped') return 'Stopped';
  return 'Output';
}
