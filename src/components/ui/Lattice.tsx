import { useLayoutEffect, useRef } from 'react';

/**
 * A "working on it" mark (React Bits LatticeLoader): a 3×3 lattice whose cells brighten
 * in a wave round the edge, with a stopwatch beside the words so a long read feels like
 * progress, not a hang. Only opacity animates (controls.css).
 */
const ORBIT = [0, 1, 2, 7, null, 3, 6, 5, 4];
const STEP = 110;
const CYCLE = 8 * STEP + 400;

export function Lattice({ label, timer = true }: { label: string; timer?: boolean }) {
  const clock = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    if (!timer) return;
    const start = performance.now();
    const paint = () => {
      if (clock.current) clock.current.textContent = `${((performance.now() - start) / 1000).toFixed(1)}s`;
    };
    paint();
    const t = window.setInterval(paint, 100);
    return () => window.clearInterval(t);
  }, [timer]);
  return (
    <span className="lattice">
      <span className="lattice-grid" aria-hidden="true" style={{ '--lattice-cycle': `${CYCLE}ms` } as React.CSSProperties}>
        {ORBIT.map((n, i) => (
          <span key={i} className={`lattice-cell ${n === null ? 'is-hole' : ''}`} style={n === null ? undefined : { animationDelay: `${n * STEP - CYCLE * 2}ms` }} />
        ))}
      </span>
      <span className="lattice-label">{label}</span>
      {timer && <span ref={clock} className="lattice-timer" aria-hidden="true" />}
    </span>
  );
}
