import { Fragment } from 'react';
import { Link2, Pause, Play, RotateCw } from 'lucide-react';
import type { PadLink } from '../padTokens';
import { allFor, type Around } from './names';
import { lineOf, usesOf, type Page, type Peek } from './page';
import { heldFrom, show, type Ref } from './work';

/** One thing to pick under the caret. */
export interface Row {
  key: string;
  name: string;
  value?: string;
  from?: string;
  /** A linked window it's about. */
  win?: string;
  ref?: Ref;
}
const refRow = (r: Ref): Row => ({ key: `${r.from}:${r.key}`, name: r.from === 'note' ? r.symbol : r.title, value: r.slot ? '?' : refText(r), from: r.from === 'note' ? 'this note' : r.label, ...(r.from === 'note' ? {} : { win: r.from }), ref: r });
const times = (n: number) => (n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`);

/** What to ask about an expression before it can go in. Null when there's nothing to ask. */
export function questionOf(look: Peek, page: Page, around: Around): { title: string; rows: Row[] } | null {
  if (look.is === 'which') return { title: `Which ${look.name}?`, rows: look.choices.map(refRow) };
  if (look.is === 'loose')
    return { title: `Take ${look.name} once, or keep up with it?`, rows: [{ key: 'once', name: 'Capture once', value: look.once.answer.text }, { key: 'keep', name: 'Keep live', value: look.keep.answer.text }] };
  if (look.is === 'owned') {
    const r = look.choices[0];
    return {
      title: `${r.title} also has ${look.name}, ${refText(r)}.`,
      rows: [{ key: 'new', name: `Create local ${look.name}` }, { key: 'use', name: `Use ${r.title}.${r.symbol}`, value: refText(r), win: r.from }, { key: 'rename', name: 'Rename mine' }],
    };
  }
  if (look.is === 'taken') {
    const d = look.was[0];
    const n = usesOf(page.tokens, d.id);
    return {
      title: `This note already has ${look.name} = ${d.say}, on line ${lineOf(page.text, d.at)}.`,
      rows: [{ key: 'new', name: 'Start a new definition' }, { key: 'update', name: 'Update original', from: n ? `used ${times(n)}` : 'not used yet' }, { key: 'rename', name: `Keep both, call this ${look.free}` }],
    };
  }
  if (look.is === 'unknown') return { title: `Nothing here is called ${look.names.join(' or ')}.`, rows: [{ key: 'define', name: `Define ${look.names.join(' and ')}` }] };
  if (look.is === 'ok' && look.def?.slot) {
    const offers = around.offers.filter((o) => o.symbol && Number.isFinite(o.value)).slice(0, 4);
    return {
      title: look.src.endsWith('=') ? `Type a value for ${look.def.name}.` : `${look.def.name} has no value yet.`,
      rows: [{ key: 'later', name: 'Fill it in later' }, ...(look.src.endsWith('=') ? [] : [{ key: 'enter', name: 'Enter a value' }]), ...offers.map((o) => ({ key: `${o.from}:${o.key}`, name: `Link ${o.symbol}`, value: show(heldFrom(o)), from: o.title, win: o.from }))],
    };
  }
  return null;
}
/** {v} on its own: the other v's it could have been. */
export function alsoOf(look: Peek, around: Around): Row[] {
  if (look.is !== 'ok' || look.def) return [];
  const [key, r] = Object.entries(look.refs)[0] ?? [];
  if (!key || key !== look.src || key.includes('.')) return [];
  const all = allFor(key.replace(/"/g, ''), around);
  return all.length < 2 ? [] : all.filter((x) => x.from !== r.from || x.key !== r.key).slice(0, 4).map((x) => ({ ...refRow(x), ...(x.from === 'note' ? { from: 'another one here' } : {}) }));
}

/**
 * The line under an expression being typed: what it comes to, what's wrong
 * with it, or what it needs to know. Every row can be tapped, since a phone
 * has no Tab key.
 */
export function PadPreview({ look, question, also, closed, draft, kept, index, onPut, onPick, onHover, onLive, onRecapture }: {
  look: Peek;
  question: ReturnType<typeof questionOf>;
  /** Other values with the same name, under the one it'll use. */
  also: Row[];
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
  const list = (rows: Row[], first: number) =>
    rows.map((r, i) => (
      <div key={r.key} role="option" aria-selected={i + first === index}>
        <button {...stay} onClick={() => onPick(i + first)} onPointerEnter={() => onHover(i + first)}>
          {r.win && <Link2 size={11} aria-hidden="true" />}
          <span className="name-suggest-name">{r.name}</span>
          {r.value && <span className="name-suggest-value">{r.value}</span>}
          {r.from && <span className="name-suggest-from">{r.from}</span>}
        </button>
      </div>
    ));
  if (question)
    return (
      <div className="name-suggest pad-peek" role="listbox" aria-label={question.title}>
        <p className="pad-peek-ask">{question.title}</p>
        {list(question.rows, 0)}
        <p className="name-suggest-hint" aria-hidden="true">
          {question.rows.length > 1 ? '↑ ↓ then Enter' : 'Enter, or Esc to leave it'}
        </p>
      </div>
    );
  const ok = look.is === 'ok' ? look : null;
  const mark = kept ? draft!.mark : ok?.answer.mark;
  const from = ok ? [...new Set(Object.values(ok.refs).map((r) => r.title))].join(', ') : '';
  const now = ok?.def ? ok.answer.text : (ok?.text ?? '');
  // <a=5> has nothing in it to freeze or follow.
  const plain = !!draft?.def && !Object.keys(draft.refs).length;
  const Say = ok?.def ? 'span' : Fragment;
  return (
    <div className={`name-suggest pad-peek ${ok ? '' : 'is-wrong'}`} role="status">
      {look.is === 'error' ? (
        <p className="pad-peek-wrong">{look.message}</p>
      ) : (
        <div role={also.length ? 'option' : undefined} aria-selected={also.length ? index === 0 : undefined}>
          <button {...stay} className="pad-peek-put" onClick={onPut} onPointerEnter={() => also.length && onHover(0)} title="Put it in">
            <span className={`pad-peek-value ${mark ? `is-${mark}` : ''}`}>
              <Say>{ok?.def ? ok.text.slice(0, ok.text.length - now.length) : '= '}</Say>
              {kept ? draft!.say : now}
            </span>
            {from && <span className="name-suggest-from">{kept && draft!.say !== now ? `now ${now}` : from}</span>}
          </button>
        </div>
      )}
      {ok?.waiting && <p className="pad-peek-ask">{ok.waiting}</p>}
      {also.length > 0 && list(also, 1)}
      {draft ? (
        <div className="pad-peek-tools">
          {!plain && (
            <button {...stay} onClick={() => onLive(!draft.live)} disabled={!ok}>
              {draft.live ? <Pause size={11} aria-hidden="true" /> : <Play size={11} aria-hidden="true" />} {draft.live ? 'Freeze' : 'Make live'}
            </button>
          )}
          {!plain && (!draft.live || draft.snaps) && (
            <button {...stay} onClick={onRecapture} disabled={!ok} title="Take the frozen part again, now">
              <RotateCw size={11} aria-hidden="true" /> Recapture
            </button>
          )}
          <button {...stay} onClick={onPut} disabled={!ok}>
            Done
          </button>
        </div>
      ) : (
        ok && (
          <p className="name-suggest-hint" aria-hidden="true">
            {!closed ? 'Enter to put it in' : ok.linked ? 'Space to put it in' : 'Tab to put it in'}
          </p>
        )
      )}
    </div>
  );
}

/** A linked value the way its own window writes it. */
export const refText = (r: Pick<Ref, 'value' | 'unit' | 'shown' | 'held'>) => show(r.held ?? heldFrom(r));
