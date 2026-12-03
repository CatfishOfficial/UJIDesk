import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type CSSProperties } from 'react';
import { terminal } from '../../terminal/session';
import type { OutputLine, Span } from '../../terminal/types';
import { MatrixRain } from './terminal/MatrixRain';
import { FireEffect, FireworksEffect } from './terminal/Effects';

const CLASSIC = ['green', 'amber', 'blue', 'purple'];

/**
 * The Terminal window: UJI Core's command line in a desk window. The session
 * (src/terminal/session.ts) owns everything it shows, so this only draws it and
 * passes keys along.
 */
export function TerminalTool({ winId }: { winId: string }) {
  const eng = terminal(winId);
  const { lines, state } = useSyncExternalStore(eng.subscribe, eng.getSnapshot);
  const [draft, setDraft] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const log = useRef<HTMLDivElement>(null);
  // Follow new output, unless the student has scrolled up to read.
  const stick = useRef(true);

  useEffect(() => input.current?.focus({ preventScroll: true }), []);
  // Back to typing when an effect (matrix) ends.
  const showing = !!state.effect;
  useEffect(() => {
    if (!showing) input.current?.focus({ preventScroll: true });
  }, [showing]);
  useLayoutEffect(() => {
    const el = log.current;
    if (el && stick.current) el.scrollTop = el.scrollHeight;
  }, [lines]);

  const color = eng.config('color');
  const custom = color.startsWith('#');
  const look = custom ? 'classic' : CLASSIC.includes(color) ? `classic tty-${color}` : 'uji';
  const awaiting = state.awaiting;

  const selected = () => {
    const el = input.current;
    return !!window.getSelection()?.toString() || (!!el && el.selectionStart !== el.selectionEnd);
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    const mod = e.ctrlKey || e.metaKey;
    if (e.key === 'Enter') {
      e.preventDefault();
      eng.submit(draft);
      setDraft('');
      stick.current = true;
    } else if (e.key === 'ArrowUp' && !awaiting) {
      const v = eng.historyPrev(draft);
      if (v !== null) setDraft(v);
      e.preventDefault();
    } else if (e.key === 'ArrowDown' && !awaiting) {
      const v = eng.historyNext();
      if (v !== null) setDraft(v);
      e.preventDefault();
    } else if (e.key === 'Tab' && !e.shiftKey) {
      e.preventDefault();
      if (awaiting) return;
      const r = eng.complete(draft);
      setDraft(r.line);
      if (r.options.length > 1) eng.print(r.options.join('   '), 'dim');
    } else if (mod && !e.shiftKey && e.key.toLowerCase() === 'c') {
      // With text selected, Ctrl+C copies like everywhere else; otherwise it stops what's running.
      if (selected()) return;
      e.preventDefault();
      e.stopPropagation();
      eng.interrupt();
      setDraft('');
    } else if (mod && e.key.toLowerCase() === 'l') {
      e.preventDefault();
      e.stopPropagation();
      eng.clear();
    } else if (mod && e.key.toLowerCase() === 'd') {
      e.preventDefault();
      e.stopPropagation();
      if (awaiting) eng.eof();
    }
  };

  return (
    <div className={`tty tty-look-${look}`} style={custom ? ({ '--tty-accent': color } as CSSProperties) : undefined}>
      <div
        ref={log}
        className="tty-log"
        role="log"
        aria-live="polite"
        aria-label="Terminal output"
        onScroll={(e) => {
          const el = e.currentTarget;
          stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 24;
        }}
        onMouseUp={() => {
          // A click (not a selection) goes back to typing.
          if (!window.getSelection()?.toString()) input.current?.focus({ preventScroll: true });
        }}
      >
        {lines.map((l) => (
          <Line key={l.id} line={l} run={(cmd) => eng.submit(cmd)} />
        ))}
      </div>
      {(state.effect?.name === 'matrix' || state.effect?.name === 'glitter') && <MatrixRain color={color} label={state.effect.label} rainbow={state.effect.name === 'glitter'} onDone={() => eng.endEffect()} />}
      {state.effect?.name === 'fire' && <FireEffect label={state.effect.label} onDone={() => eng.endEffect()} />}
      {state.effect?.name === 'fireworks' && <FireworksEffect label={state.effect.label} onDone={() => eng.endEffect()} />}
      <label className="tty-input-row">
        <span className="tty-prompt" aria-hidden="true">
          {awaiting ? awaiting.prompt || '?' : '>'}
        </span>
        <input
          ref={input}
          className="tty-input"
          type={awaiting?.mask ? 'password' : 'text'}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={onKeyDown}
          aria-label={awaiting ? `Answer: ${awaiting.prompt}` : 'Command'}
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="off"
          spellCheck={false}
        />
        {state.busy && !awaiting && (
          <span className="tty-busy" title="Ctrl+C stops it">
            {state.queued ? `running · ${state.queued} waiting` : 'running'}
          </span>
        )}
      </label>
    </div>
  );
}

function Line({ line, run }: { line: OutputLine; run: (cmd: string) => void }) {
  return (
    <div className={`tty-line ${line.pre ? 'is-pre' : ''}`}>
      {line.spans.map((s, i) => (
        <SpanView key={i} span={s} run={run} />
      ))}
      {!line.spans.some((s) => s.text) && ' '}
    </div>
  );
}

function SpanView({ span, run }: { span: Span; run: (cmd: string) => void }) {
  const cls = span.style ? `tl-${span.style}` : undefined;
  if (span.run)
    return (
      <button type="button" className={`tty-run ${cls ?? ''}`} onClick={() => run(span.run!)} title={`Run: ${span.run}`}>
        {span.text}
      </button>
    );
  return <span className={cls}>{span.text}</span>;
}
