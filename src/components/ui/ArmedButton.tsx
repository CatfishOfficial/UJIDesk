import { useEffect, useRef, useState, type ReactNode } from 'react';
import { RotateCcw } from 'lucide-react';

/**
 * A button for things that are hard to take back (HoldButton). Two ways to confirm:
 * - Hold it (mouse, touch, or Space/Enter): a fill sweeps across, and when it's full it
 *   fires. Let go early and the fill snaps back.
 * - Click it twice: the first click arms it for three seconds, the second does it.
 */
export function ArmedButton({ label, onConfirm, danger, icon = <RotateCcw size={13} /> }: { label: string; onConfirm: () => void; danger?: boolean; icon?: ReactNode }) {
  const [armed, setArmed] = useState(false);
  const [holding, setHolding] = useState(false);
  const [done, setDone] = useState(false);
  const timer = useRef(0);
  const fired = useRef(false);
  const hold = danger ? 1100 : 750;

  useEffect(() => {
    if (!armed) return;
    const t = setTimeout(() => setArmed(false), 3000);
    return () => clearTimeout(t);
  }, [armed]);
  useEffect(() => {
    if (!done) return;
    const t = setTimeout(() => setDone(false), 1400);
    return () => clearTimeout(t);
  }, [done]);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const fire = () => {
    fired.current = true;
    setHolding(false);
    setArmed(false);
    setDone(true);
    onConfirm();
  };
  const start = () => {
    if (holding) return;
    fired.current = false;
    setHolding(true);
    timer.current = window.setTimeout(fire, hold);
  };
  const stop = () => {
    window.clearTimeout(timer.current);
    setHolding(false);
  };

  return (
    <button
      type="button"
      className={`btn btn-sm hold-btn ${danger ? 'btn-danger' : ''} ${armed ? 'is-armed btn-danger' : ''} ${holding ? 'is-holding' : ''} ${done ? 'is-done' : ''}`}
      style={{ '--hold': `${hold}ms` } as React.CSSProperties}
      aria-label={armed ? `${label}: click again to confirm` : `${label} (hold, or click twice)`}
      title="Hold it down, or click twice"
      onPointerDown={(e) => e.button === 0 && start()}
      onPointerUp={stop}
      onPointerLeave={stop}
      onPointerCancel={stop}
      onKeyDown={(e) => {
        if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) {
          e.preventDefault();
          start();
        }
      }}
      onKeyUp={(e) => {
        if (e.key === ' ' || e.key === 'Enter') {
          const wasHolding = holding;
          stop();
          // A tap of the key counts as a click.
          if (wasHolding && !fired.current) armed ? fire() : setArmed(true);
        }
      }}
      onClick={(e) => {
        // Keyboard taps are handled on keyup; a hold that already fired swallows its click.
        if (e.detail === 0 || fired.current) return;
        if (armed) fire();
        else setArmed(true);
      }}
    >
      <span className="hold-fill" aria-hidden="true" />
      {/* Both labels share one grid cell, so the button keeps its width when the text changes. */}
      <span className="hold-label">
        <span className={done || armed ? 'is-hidden' : ''}>
          {icon} {label}
        </span>
        <span className={done || armed ? '' : 'is-hidden'}>{done ? 'Done' : 'Click again'}</span>
      </span>
    </button>
  );
}
