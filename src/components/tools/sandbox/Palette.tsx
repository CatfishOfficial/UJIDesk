/**
 * The sandbox's palette: every element, in its four groups. Drag one onto the
 * stage, or click it: bodies, surfaces and gates drop in the middle; the rest
 * ask where to go (two ends, a body, or a wheel and two bodies).
 */
import type { Kind } from '../../../physics/sandbox/model';
import { GROUPS, KINDS } from './kinds';
import { DRAG_KIND } from './Stage';

/** A tiny drawing of each kind, for its palette button. */
export function Glyph({ kind }: { kind: Kind }) {
  const s = { className: 'sbx-glyph', viewBox: '0 0 28 20', 'aria-hidden': true } as const;
  switch (kind) {
    case 'ball':
      return (
        <svg {...s}>
          <circle className="g-ball" cx={14} cy={10} r={6.5} />
        </svg>
      );
    case 'block':
      return (
        <svg {...s}>
          <rect className="g-block" x={7} y={4} width={14} height={12} rx={1.5} />
        </svg>
      );
    case 'cart':
      return (
        <svg {...s}>
          <rect className="g-block" x={4} y={6} width={20} height={8} rx={1.5} />
          <circle className="g-ink" cx={9} cy={15} r={2.6} />
          <circle className="g-ink" cx={19} cy={15} r={2.6} />
        </svg>
      );
    case 'ramp':
      return (
        <svg {...s}>
          <polygon className="g-surface" points="3,17 25,17 3,4" />
        </svg>
      );
    case 'platform':
      return (
        <svg {...s}>
          <rect className="g-surface" x={3} y={9} width={22} height={3.5} rx={1} />
        </svg>
      );
    case 'spring':
      return (
        <svg {...s}>
          <path className="g-line" d="M2 10 H6 L8 5 L11 15 L14 5 L17 15 L20 5 L22 10 H26" />
        </svg>
      );
    case 'rope':
      return (
        <svg {...s}>
          <path className="g-line" d="M3 4 Q14 22 25 4" />
        </svg>
      );
    case 'rod':
      return (
        <svg {...s}>
          <line className="g-rod" x1={4} y1={15} x2={24} y2={5} />
          <circle className="g-ink" cx={4} cy={15} r={2} />
          <circle className="g-ink" cx={24} cy={5} r={2} />
        </svg>
      );
    case 'pulley':
      return (
        <svg {...s}>
          <line className="g-line" x1={9} y1={8} x2={9} y2={18} />
          <line className="g-line" x1={19} y1={8} x2={19} y2={15} />
          <circle className="g-wheel" cx={14} cy={7} r={5} />
        </svg>
      );
    case 'pin':
      return (
        <svg {...s}>
          <rect className="g-block" x={8} y={6} width={12} height={10} rx={1.5} opacity={0.5} />
          <circle className="g-ink" cx={14} cy={8} r={2.6} />
        </svg>
      );
    case 'push':
      return (
        <svg {...s}>
          <line className="g-arrow" x1={4} y1={10} x2={20} y2={10} />
          <path className="g-head" d="M19 5 L26 10 L19 15 Z" />
        </svg>
      );
    case 'probe':
      return (
        <svg {...s}>
          <rect className="g-badge" x={5} y={4} width={18} height={11} rx={5.5} />
          <line className="g-line" x1={10} y1={15} x2={8} y2={19} />
        </svg>
      );
    case 'gate':
      return (
        <svg {...s}>
          <line className="g-beam" x1={14} y1={2} x2={14} y2={18} />
          <circle className="g-ink" cx={14} cy={3} r={2.2} />
          <circle className="g-ink" cx={14} cy={17} r={2.2} />
        </svg>
      );
  }
}

export function Palette({ onPick, placing, disabled }: { onPick: (k: Kind) => void; placing: Kind | null; disabled?: boolean }) {
  return (
    <nav className="sbx-palette" aria-label="Things to bring in">
      {GROUPS.map((g) => (
        <section key={g} className="sbx-group">
          <h3>{g}</h3>
          <div className="sbx-group-items">
            {KINDS.filter((k) => k.group === g).map((k) => (
              <button
                key={k.kind}
                type="button"
                className={`sbx-item${placing === k.kind ? ' is-on' : ''}`}
                draggable={k.place === 'drop' && !disabled}
                disabled={disabled}
                aria-pressed={placing === k.kind}
                onDragStart={(e) => {
                  e.dataTransfer.setData(DRAG_KIND, k.kind);
                  e.dataTransfer.effectAllowed = 'copy';
                }}
                onClick={() => onPick(k.kind)}
                title={k.blurb}
              >
                <Glyph kind={k.kind} />
                <span>{k.name}</span>
              </button>
            ))}
          </div>
        </section>
      ))}
    </nav>
  );
}
