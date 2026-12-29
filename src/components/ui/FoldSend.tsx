import { forwardRef, useEffect, useRef, useState } from 'react';
import { m } from 'motion/react';
import { reducedMotion } from '../../state/motion';

/**
 * A send button that folds itself into a paper plane, waits, and flies off when the
 * message is through (React Bits FoldSend, on UJI's colours and motion setup). If it
 * doesn't go through, the button offers a retry. `before` runs first and can stop the
 * send (say, an empty message) without any folding.
 */
type Stage = 'ready' | 'fold' | 'wait' | 'fly' | 'done' | 'error';
const ease: [number, number, number, number] = [0.22, 1, 0.36, 1];
// The sheet, its crease and its wing: flat, half folded, folded.
const FOLDS = [
  [
    'M4 12 Q2 11 4 10.4 L26 3.8 Q29 3 28 6 L21 28 Q20.4 30 19.3 28 L14 18 Q13.8 17.5 13.2 17.2 Z',
    'M4 11 Q2 10 4 10 L28 9 Q30 9 28 11 L9 23 Q7 24 8 22 L12 16 Q12.5 15 11 14.5 Z',
    'M4 9 Q2 7 5 7.4 L29 11 Q31 11.4 29 13 L9 27 Q7 28 8 26 L11 16 Q11.2 15.4 10.5 15 Z',
  ],
  ['M14 18 L27.5 4.5', 'M12 15 L28 10', 'M11 15.5 L29 12'],
  ['M14 18 L14 18 L14 18', 'M12 15 L9 22 L15 18', 'M11 15.5 L16 22 L17 14.5'],
];
const FOLD_MS = 480;
const FLIGHT_MS = 570;
const RESET_MS = 1700;

interface Props {
  label: string;
  successLabel?: string;
  retryLabel?: string;
  /** Throw (or reject) when it didn't go through. */
  onSend: () => Promise<void>;
  /** Return false to stop before anything folds. */
  before?: () => boolean;
  disabled?: boolean;
  width?: number;
  height?: number;
}

export const FoldSend = forwardRef<HTMLButtonElement, Props>(function FoldSend({ label, successLabel = 'Sent', retryLabel = 'Try again', onSend, before, disabled = false, width = 158, height = 34 }, ref) {
  const reduce = reducedMotion();
  const [stage, setStage] = useState<Stage>('ready');
  const lock = useRef(false);
  const timer = useRef<number>();
  const version = useRef(0);
  useEffect(
    () => () => {
      version.current++;
      window.clearTimeout(timer.current);
    },
    [],
  );

  const pending = stage === 'fold' || stage === 'wait' || stage === 'fly';
  const done = stage === 'done';
  const failed = stage === 'error';
  const flying = stage === 'fly';
  const fold = reduce ? 0 : FOLD_MS;
  const flight = reduce ? 0 : FLIGHT_MS;

  const send = () => {
    if ((disabled && stage === 'ready') || lock.current) return;
    if (before && !before()) return;
    lock.current = true;
    const token = ++version.current;
    const later = (ms: number, fn: () => void) => {
      timer.current = window.setTimeout(() => token === version.current && fn(), ms);
    };
    const finish = () => {
      setStage('done');
      later(RESET_MS, () => {
        setStage('ready');
        lock.current = false;
      });
    };
    let folded = false;
    let result: 'pending' | 'sent' | 'failed' = 'pending';
    const settle = () => {
      if (token !== version.current || !folded) return;
      if (result === 'pending') return setStage('wait');
      if (result === 'failed') {
        lock.current = false;
        return setStage('error');
      }
      if (!flight) return finish();
      setStage('fly');
      later(flight, finish);
    };
    setStage('fold');
    later(fold, () => {
      folded = true;
      settle();
    });
    onSend().then(
      () => {
        result = 'sent';
        settle();
      },
      () => {
        result = 'failed';
        settle();
      },
    );
  };

  const glyph = Math.round(height * 0.5);
  const weight = reduce ? 0 : 0.32;
  const collapseDelay = pending ? weight * 0.22 : 0;
  const waiting = stage === 'wait' && !reduce;
  const travel = Math.min(width * 0.78, height * 2.35);
  const text = done ? successLabel : failed ? retryLabel : label;
  const radius = `min(${height / 2}px, var(--radius-sm, 10px))`;

  return (
    <button
      ref={ref}
      type="button"
      className="fold-send"
      data-state={stage}
      // Only idle: a message that just went through empties its box mid-flight.
      disabled={disabled && stage === 'ready'}
      aria-label={failed ? `Didn’t send. ${retryLabel}` : done ? successLabel : label}
      aria-busy={pending}
      onClick={send}
      style={{ width, height }}
    >
      <m.span
        aria-hidden="true"
        className="fold-send-surface"
        style={{ borderRadius: radius }}
        initial={false}
        animate={{ width: pending ? height + 12 : done ? Math.min(width, height + 34 + successLabel.length * height * 0.16) : width }}
        transition={{ duration: weight, ease, delay: collapseDelay }}
      />
      <span className="fold-send-row" aria-hidden="true">
        <span className="fold-send-tile" style={{ width: glyph, height: glyph }}>
          {failed || done ? (
            <m.svg
              key="status"
              className="fold-send-paper"
              viewBox="0 0 32 32"
              fill="none"
              stroke="currentColor"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth="2.8"
              initial={reduce ? false : { scale: 0.65, rotate: failed ? -120 : -10, opacity: 0 }}
              animate={{ scale: 1, rotate: 0, opacity: 1 }}
              transition={{ duration: weight, ease }}
            >
              {failed ? <path d="M5 11 A12 12 0 1 1 5 21 M5 4 V12 H13" /> : <m.path d="M5.5 16 L12.5 23 L26.5 9" initial={reduce ? false : { pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: weight, ease }} />}
            </m.svg>
          ) : (
            <>
              {flying && !reduce && (
                <svg aria-hidden="true" className="fold-send-trail" viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeLinecap="round">
                  {[0, 1].map((i) => (
                    <m.path
                      key={i}
                      d={i ? 'M2 23 Q45 22 103 -42' : 'M-6 17 Q55 14 148 -114'}
                      initial={{ pathLength: 0, pathOffset: 0, opacity: 0 }}
                      animate={{ pathLength: [0, 0.16, 0.28, 0], pathOffset: [0, 0, 0.24, 0.98], opacity: [0, 0.5, 0.36, 0] }}
                      transition={{ duration: flight / 1000, times: [0, 0.4, 0.7, 1], ease: 'easeIn' }}
                      strokeWidth={i ? 1.5 : 2}
                    />
                  ))}
                </svg>
              )}
              <m.span
                key="plane"
                className="fold-send-plane"
                initial={false}
                animate={
                  flying && !reduce
                    ? {
                        x: [0, -6, travel * 0.15, travel * 0.57, travel],
                        y: [0, 2, -height * 0.1, -height * 0.76, -height * 2.2],
                        rotate: [0, 6, -6, -23, -43],
                        rotateX: [0, 23, 4, -24, -55],
                        scale: [1, 0.94, 1.1, 0.94, 0.55],
                        opacity: [1, 1, 1, 0.92, 0],
                      }
                    : waiting
                      ? { y: [0, -2, 0], rotate: [0, -4, 0] }
                      : { scale: 1, opacity: 1, x: 0, y: 0, rotate: 0, rotateX: 0 }
                }
                transition={flying ? { duration: flight / 1000, times: [0, 0.18, 0.46, 0.74, 1], ease: 'easeIn' } : waiting ? { duration: 1.15, ease: 'easeInOut', repeat: Infinity } : { duration: reduce ? 0 : 0.18 }}
              >
                <m.svg
                  className="fold-send-paper"
                  viewBox="0 0 32 32"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.15"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  initial={false}
                  animate={stage === 'fold' && !reduce ? { scale: [1, 0.86, 1], rotate: [0, -16, 0], rotateX: [0, 58, -10, 0], rotateY: [0, 20, 0] } : { scale: 1, rotate: 0, rotateX: 0, rotateY: 0 }}
                  transition={{ duration: fold / 1000, ease: 'easeInOut' }}
                >
                  {FOLDS.map(([start, mid, end], i) => (
                    <m.path
                      key={i}
                      initial={false}
                      fill="currentColor"
                      fillOpacity={i === 2 ? 0.29 : 0}
                      strokeWidth={i === 2 ? 1.45 : 2.15}
                      animate={{ d: stage === 'fold' && !reduce ? [start, mid, end] : pending ? end : start, opacity: i === 2 ? (pending ? 0.85 : 0) : 1 }}
                      transition={{ duration: stage === 'fold' ? fold / 1000 : 0, ease: 'easeInOut' }}
                    />
                  ))}
                </m.svg>
              </m.span>
            </>
          )}
        </span>
        <m.span
          className="fold-send-label"
          initial={false}
          animate={{ width: pending ? 0 : 'auto', opacity: pending ? 0 : 1, x: pending ? -6 : 0 }}
          transition={{ duration: weight, ease, width: { duration: weight, ease, delay: collapseDelay }, opacity: { duration: weight * (pending ? 0.22 : 0.58), delay: pending ? 0 : weight * 0.35 } }}
        >
          <m.span className="fold-send-text" key={text} initial={reduce || pending ? false : { opacity: 0, y: 5 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: weight * 0.8, ease }}>
            {text}
          </m.span>
        </m.span>
      </span>
      <span className="sr-only" role="status">
        {pending ? 'Sending' : done ? successLabel : failed ? 'Didn’t send' : ''}
      </span>
    </button>
  );
});
