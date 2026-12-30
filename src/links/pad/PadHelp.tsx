import { useEffect, useRef, type ReactNode } from 'react';
import { X } from 'lucide-react';

/** The scratchpad's cheat sheet: what goes in < >, [ ] and { }. The whole lists are in docs/SCRATCHPAD-SYNTAX.md and docs/CUSTOM-VARIABLES.md. */

const live = (say: string, kind = 'is-live') => <span className={`linked-name ${kind}`}>{say}</span>;

const ROWS: { title: string; rows: [example: string, what: ReactNode][] }[] = [
  {
    title: 'Put in a linked value',
    rows: [
      ['[v]', <>{live('980 m/s', 'is-frozen')} stays as it is now</>],
      ['{v}', <>{live('980 m/s')} keeps up with its window</>],
      ['{Waves.v}', 'the v from Waves, when two windows have one'],
      ['{wave.v}', 'the same, once you nickname that window from its link button'],
    ],
  },
  {
    title: 'Name something',
    rows: [
      ['<a=5>', <>{live('a = 5', 'is-frozen')} then use {'{a}'} anywhere below</>],
      ['<start=[v]>', 'v as it is now. {v-start} is the change since then'],
      ['<speed={v}>', 'a name that keeps up with v'],
      ['<a=5,0..10,0.5>', 'a slider from 0 to 10, half a step at a time'],
      ['<double(x)=2*x>', 'your own function. {double(v)} uses it'],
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
      ['{v<500 m/s}', <>{live('980 m/s ✗', 'is-live is-no')} no. {'>=, <=, == and !='} work too</>],
      ['{v~980 m/s}', 'about the same, within 1%. near(a,b,0.5) picks how close'],
      ['{0<a<10}', 'in between. Join tests with and, or, not()'],
      ['{if(a>3,"High","Low")}', 'one of two answers: words, numbers or more math'],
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
          <strong>Angle brackets define. Square brackets remember. Curly braces follow.</strong>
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
      <p className="pad-help-foot">Click a result to see its symbols, or double-click to change it. Point at one (Alt+Enter from the keyboard) for its card. Drag one onto a box in another window to copy it there, or hold Shift to keep them linked. Answers from other windows can be dropped here the same way. For a plain bracket, type \[, \{'{'} or \{'<'}.</p>
    </div>
  );
}
