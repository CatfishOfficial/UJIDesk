import { useEffect, useRef, type ReactNode } from 'react';
import { X } from 'lucide-react';

/** The scratchpad's cheat sheet: what goes in [ ] and { }. The whole list is in docs/SCRATCHPAD-SYNTAX.md. */

const live = (say: string, kind = 'is-live') => <span className={`linked-name ${kind}`}>{say}</span>;

const ROWS: { title: string; rows: [example: string, what: ReactNode][] }[] = [
  {
    title: 'Put in a linked value',
    rows: [
      ['[v]', <>{live('980 m/s', 'is-frozen')} stays as it is now</>],
      ['{v}', <>{live('980 m/s')} keeps up with its window</>],
      ['{Waves.v}', 'the v from Waves, when two windows have one'],
    ],
  },
  {
    title: 'Do some math',
    rows: [
      ['{f*λ}', 'also + - / ^ ( ) and sqrt, sin, ln…'],
      ['{v-[v]}', 'how much v has changed since you typed this'],
      ['{v*3 s}', 'numbers can have units'],
    ],
  },
  {
    title: 'Compare',
    rows: [
      ['{v>500 m/s}', <>{live('980 m/s ✓', 'is-live is-yes')} yes</>],
      ['{v>980 m/s}', <>{live('980 m/s =', 'is-live is-edge')} right on it</>],
      ['{v<500 m/s}', <>{live('980 m/s ✗', 'is-live is-no')} no. {'>= and <='} work too</>],
    ],
  },
  {
    title: 'Name it for later',
    rows: [
      ['[start:=v]', 'then use start anywhere on this page'],
      ['{(v-start)/start:percent}', 'the change since then, as a percent'],
    ],
  },
  {
    title: 'Choose how it looks',
    rows: [
      ['{v:2}', '2 decimals'],
      ['{v:sig(3)}', '3 significant figures'],
      ['{v:sci}', 'scientific notation. Also :frac and :percent'],
      ['{v->mph}', 'another unit. {v->km/h:1} does both'],
      ['{unit(v)}', 'just the unit. Also symbol, source and formula'],
      ['{round(v,2)}', 'rounds the number itself, not only how it looks'],
    ],
  },
];

export function PadHelp({ onClose }: { onClose: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => box.current?.focus({ preventScroll: true }), []);
  return (
    <div
      ref={box}
      className="pad-help"
      role="dialog"
      aria-label="What brackets do"
      tabIndex={-1}
      onKeyDown={(e) => {
        if (e.key !== 'Escape') return;
        e.stopPropagation();
        onClose();
      }}
    >
      <div className="pad-help-head">
        <p>
          <strong>Square brackets remember. Curly braces follow.</strong>
          <span>Type one, then press Space or Enter.</span>
        </p>
        <button type="button" className="btn btn-quiet btn-sm btn-icon" onClick={onClose} aria-label="Close">
          <X size={14} />
        </button>
      </div>
      {ROWS.map((g) => (
        <section key={g.title}>
          <h4>{g.title}</h4>
          <dl>
            {g.rows.map(([example, what]) => (
              <div key={example}>
                <dt>{example}</dt>
                <dd>{what}</dd>
              </div>
            ))}
          </dl>
        </section>
      ))}
      <p className="pad-help-foot">Click a result to see its symbols, or double-click to change it. For a plain bracket, type \[ or \{'{'}.</p>
    </div>
  );
}
