import { Link2, Pause, Play, RotateCw } from 'lucide-react';
import type { PadLink } from '../padTokens';
import type { Peek } from './page';
import { heldFrom, show, type Ref } from './work';

/**
 * The line under an expression being typed: what it comes to, what's wrong
 * with it, or which window it should use. Every row can be tapped, since a
 * phone has no Tab key.
 */
export function PadPreview({ look, closed, draft, kept, index, onPut, onPick, onHover, onLive, onRecapture }: {
  look: Peek;
  closed: boolean;
  /** Set when this is a result opened up again. */
  draft?: PadLink;
  /** It's frozen and unchanged, so closing it leaves what it has. */
  kept?: boolean;
  index: number;
  onPut: () => void;
  onPick: (i: number) => void;
  onHover: (i: number) => void;
  onLive: (live: boolean) => void;
  onRecapture: () => void;
}) {
  // Keep the keyboard on the page.
  const stay = { onMouseDown: (e: React.MouseEvent) => e.preventDefault(), tabIndex: -1, type: 'button' as const };
  if (look.is === 'prose') return null;
  if (look.is === 'which' || look.is === 'replace') {
    const rows = look.is === 'which' ? look.choices.map((c) => ({ key: `${c.from}:${c.key}`, name: c.title, value: refText(c), from: c.label })) : [{ key: 'take', name: 'Use it here now', value: '', from: '' }];
    return (
      <div className="name-suggest pad-peek" role="listbox" aria-label={look.is === 'which' ? `Which ${look.name}?` : undefined}>
        <p className="pad-peek-ask">{look.is === 'which' ? `Which ${look.name}?` : `${look.name} is already a name on this page.`}</p>
        {rows.map((r, i) => (
          <div key={r.key} role="option" aria-selected={i === index}>
            <button {...stay} onClick={() => onPick(i)} onPointerEnter={() => onHover(i)}>
              {look.is === 'which' && <Link2 size={11} aria-hidden="true" />}
              <span className="name-suggest-name">{r.name}</span>
              <span className="name-suggest-value">{r.value}</span>
              <span className="name-suggest-from">{r.from}</span>
            </button>
          </div>
        ))}
        <p className="name-suggest-hint" aria-hidden="true">
          {rows.length > 1 ? '↑ ↓ then Enter' : 'Enter, or Esc to leave it'}
        </p>
      </div>
    );
  }
  const mark = kept ? draft!.mark : look.is === 'ok' ? look.answer.mark : undefined;
  const from = look.is === 'ok' ? [...new Set(Object.values(look.refs).map((r) => r.title))].join(', ') : '';
  return (
    <div className={`name-suggest pad-peek ${look.is === 'error' ? 'is-wrong' : ''}`} role="status">
      {look.is === 'error' ? (
        <p className="pad-peek-wrong">{look.message}</p>
      ) : (
        <button {...stay} className="pad-peek-put" onClick={onPut} title="Put it in">
          <span className={`pad-peek-value ${mark ? `is-${mark}` : ''}`}>= {kept ? draft!.say : look.text}</span>
          {from && <span className="name-suggest-from">{kept && draft!.say !== look.text ? `now ${look.text}` : from}</span>}
        </button>
      )}
      {draft ? (
        <div className="pad-peek-tools">
          <button {...stay} onClick={() => onLive(!draft.live)} disabled={look.is === 'error'}>
            {draft.live ? <Pause size={11} aria-hidden="true" /> : <Play size={11} aria-hidden="true" />} {draft.live ? 'Freeze' : 'Make live'}
          </button>
          {(!draft.live || draft.snaps) && (
            <button {...stay} onClick={onRecapture} disabled={look.is === 'error'} title="Take the frozen part again, now">
              <RotateCw size={11} aria-hidden="true" /> Recapture
            </button>
          )}
          <button {...stay} onClick={onPut} disabled={look.is === 'error'}>
            Done
          </button>
        </div>
      ) : (
        look.is === 'ok' && (
          <p className="name-suggest-hint" aria-hidden="true">
            {!closed ? 'Enter to put it in' : look.linked ? 'Space to put it in' : 'Tab to put it in'}
          </p>
        )
      )}
    </div>
  );
}

/** A linked value the way its own window writes it. */
export const refText = (r: Pick<Ref, 'value' | 'unit' | 'shown' | 'held'>) => show(r.held ?? heldFrom(r));
