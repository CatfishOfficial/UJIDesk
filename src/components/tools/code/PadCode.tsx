import { Suspense, lazy, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Keyboard, Play, Square, SquareTerminal, X } from 'lucide-react';
import { answerPad, clearPad, getPadRun, runPad, stopPad, subscribePad } from '../../../python/padOutput';
import { python } from '../../../python/runtime';
import { openTerminal } from '../../../terminal/open';
import { useWindowData } from '../../../state/store';

/** The pad's Input box, kept with its window: lines input() reads before asking. */
interface PadInput extends Record<string, unknown> {
  stdin?: string;
  stdinOpen?: boolean;
}

/** The Input box's text as lines: a last empty line (from a final Enter) doesn't count. */
export const inputLines = (stdin?: string): string[] => {
  if (!stdin) return [];
  const lines = stdin.replace(/\r/g, '').split('\n');
  if (lines[lines.length - 1] === '') lines.pop();
  return lines;
};

const CodeEditor = lazy(() => import('./CodeEditor'));

export const usePadRun = (winId: string) =>
  useSyncExternalStore(
    (fn) => subscribePad(winId, fn),
    () => getPadRun(winId),
  );
const usePython = () => useSyncExternalStore(python.subscribe, python.getState);

/** Runs a pad's code; the filename shows in tracebacks, and the Input box's lines go to input() first. */
export const runPadCode = (winId: string, code: string, name?: string, stdin?: string) => void runPad(winId, code, `${(name || 'scratchpad').replace(/\.py$/i, '')}.py`, inputLines(stdin));

/** The Run / Stop / Run-in-Terminal buttons for the pad's toolbar in Code mode. */
export function PadCodeActions({ winId, code, name }: { winId: string; code: string; name?: string }) {
  const run = usePadRun(winId);
  const running = run.status === 'running';
  const [data, update] = useWindowData<PadInput>(winId);
  const lines = inputLines(data.stdin).length;
  return (
    <>
      <button
        type="button"
        className="btn btn-quiet btn-sm pad-input-toggle"
        aria-pressed={!!data.stdinOpen}
        onClick={() => update({ stdinOpen: !data.stdinOpen }, { record: false })}
        title="Input: type answers for input() in advance, one per line"
        aria-label={`Input for input()${lines ? `: ${lines} line${lines === 1 ? '' : 's'}` : ''}`}
      >
        <Keyboard size={14} />
        {lines > 0 && <span className="pad-input-count">{lines}</span>}
      </button>
      {running ? (
        <button type="button" className="btn btn-sm pad-run is-stop" onClick={() => stopPad(winId)} title="Stop the program (Esc)">
          <Square size={12} /> <span>Stop</span>
        </button>
      ) : (
        <button type="button" className="btn btn-sm pad-run" onClick={() => runPadCode(winId, code, name, data.stdin)} disabled={!code.trim()} title="Run (Ctrl+Enter)">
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
          void import('../../../terminal/session').then(({ terminal }) => {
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
  const [data, update] = useWindowData<PadInput>(winId);

  // Output sticks to the bottom as it arrives; the answer box takes the keyboard when input() asks.
  useEffect(() => {
    const el = outRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [run.chunks, run.asking]);
  useEffect(() => {
    if (run.asking) inputRef.current?.focus({ preventScroll: true });
  }, [run.asking]);

  const onRun = () => {
    if (!running) runPadCode(winId, code, name, data.stdin);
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
      {data.stdinOpen && (
        <label className="pad-stdin">
          <span className="pad-stdin-label">Input: input() reads these first, one line per answer</span>
          <textarea
            value={data.stdin ?? ''}
            onChange={(e) => update({ stdin: e.target.value }, { merge: `stdin-${winId}` })}
            placeholder={'Ada\n15'}
            rows={Math.min(4, Math.max(2, inputLines(data.stdin).length + 1))}
            spellCheck={false}
            aria-label="Lines for input(), one per line"
          />
        </label>
      )}
      {run.status !== null && (
        <div className="pad-out" ref={outRef} role="log" aria-label="Program output">
          <div className="pad-out-head">
            <span>{running ? (py.phase === 'loading' ? py.progress || (py.warm ? 'Restarting Python…' : 'Starting Python…') : 'Running…') : statusLabel(run.status)}</span>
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
