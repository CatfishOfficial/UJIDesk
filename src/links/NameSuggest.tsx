import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode, type Ref, type RefObject } from 'react';
import { Link2 } from 'lucide-react';
import { isOnce, ansText, suggestNames, wordAt, type NamedOffer, type Piece, type Suggestion } from './linkedNames';
import { shownValue } from './shown';
export { shownValue };
import type { PadLink, PadPiece } from './padTokens';
import { linkFlow, linkFlowInto } from './fx';
import { putAns } from './ans';

/**
 * Typing a name a linked window shares ("b", "ang", "v") pops up the values
 * that fit; Tab, Enter or a click puts the name in. Used by the Calculator,
 * the Scratchpad and the Formula window, on a plain input or textarea.
 */

type Field = HTMLInputElement | HTMLTextAreaElement;

/**
 * `enterPicks: false` is for notes, where Enter always starts a new line and
 * ordinary words ("a", "angle") shouldn't turn into names: there, Tab or a click picks.
 */
export function useNameSuggest({
  value,
  names,
  field,
  onChange,
  onPick,
  enterPicks = true,
  find,
  onTake,
  show = shownValue,
}: {
  value: string;
  names: Map<string, NamedOffer>;
  field: RefObject<Field>;
  onChange: (next: string) => void;
  /** Instead of onChange when a suggestion is picked: the new text and what was picked (the Formula window fills in its value too). */
  onPick?: (next: string, s: Suggestion) => void;
  enterPicks?: boolean;
  /** Its own way of finding what fits a word (the scratchpad, inside and outside brackets). */
  find?: (word: string, start: number) => Suggestion[];
  /** Instead of putting the name in: what was picked, and the word it's for. */
  onTake?: (s: Suggestion, start: number, end: number) => void;
  show?: (o: NamedOffer) => string;
}) {
  const [caret, setCaret] = useState<number | null>(null);
  const [index, setIndex] = useState(0);
  const [dismissed, setDismissed] = useState<string | null>(null);

  const track = () => {
    const el = field.current;
    setCaret(el && document.activeElement === el && el.selectionStart === el.selectionEnd ? el.selectionStart : null);
  };
  // A value set from outside (a key on the keypad, a chip) moves the caret too.
  useLayoutEffect(track, [value]);

  const at = caret === null ? null : wordAt(value, Math.min(caret, value.length));
  const key = at ? `${at.start}:${at.word}` : '';
  const items = useMemo(() => (!at ? [] : find ? find(at.word, at.start) : names.size ? suggestNames(at.word, names) : []), [key, names, find]);
  const open = items.length > 0 && dismissed !== key;
  useEffect(() => setIndex(0), [key]);

  const pick = (s: Suggestion) => {
    if (!at || caret === null) return;
    if (isOnce(s.offer)) return field.current ? putAns(field.current, at.start, caret, ansText(s.offer.value)) : undefined;
    if (onTake) return onTake(s, at.start, caret);
    const end = at.start + s.name.length;
    const next = value.slice(0, at.start) + s.name + value.slice(caret);
    if (onPick) onPick(next, s);
    else onChange(next);
    linkFlowInto(field.current, s.offer.from);
    requestAnimationFrame(() => {
      field.current?.setSelectionRange(end, end);
      track();
    });
  };

  /** Call first from the field's onKeyDown; true means the key was used here. */
  const keyDown = (e: KeyboardEvent): boolean => {
    if (!open) return false;
    if (e.key === 'ArrowDown') setIndex((i) => (i + 1) % items.length);
    else if (e.key === 'ArrowUp') setIndex((i) => (i - 1 + items.length) % items.length);
    else if ((e.key === 'Enter' && enterPicks) || e.key === 'Tab') pick(items[Math.min(index, items.length - 1)]);
    else if (e.key === 'Escape') setDismissed(key);
    else return false;
    e.preventDefault();
    e.stopPropagation();
    return true;
  };

  const bind = { onSelect: track, onFocus: track, onInput: track, onKeyUp: track, onClick: track, onBlur: () => setCaret(null) };
  const list = open ? <SuggestList items={items} index={index} onPick={pick} onHover={setIndex} show={show} hint={onTake ? 'Tab to put it in' : 'Tab to use'} /> : null;
  return { open, caret, keyDown, bind, list };
}

function SuggestList({ items, index, onPick, onHover, show, hint }: { items: Suggestion[]; index: number; onPick: (s: Suggestion) => void; onHover: (i: number) => void; show: (o: NamedOffer) => string; hint: string }) {
  return (
    <ul className="name-suggest" role="listbox" aria-label="Values from linked windows">
      {items.map((s, i) => (
        <li key={`${s.offer.from}:${s.name}`} role="option" aria-selected={i === index}>
          <button
            type="button"
            tabIndex={-1}
            // Keep the keyboard in the field.
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => onPick(s)}
            onPointerEnter={() => onHover(i)}
            title={`${s.offer.label}, from ${s.offer.title}`}
          >
            <Link2 size={11} aria-hidden="true" />
            <span className="name-suggest-name">{s.name}</span>
            <span className="name-suggest-value">= {show(s.offer)}</span>
            <span className="name-suggest-from">{s.offer.title}</span>
          </button>
        </li>
      ))}
      <li className="name-suggest-hint" aria-hidden="true">
        {hint}
      </li>
    </ul>
  );
}

/** Live or frozen, how a comparison came out, and whether anything's wrong. */
const linkLook = (l: PadLink) => [l.live ? 'is-live' : 'is-frozen', l.mark && `is-${l.mark}`, l.off && 'is-off', l.bad !== undefined && 'is-bad', l.def?.slot && 'is-slot'].filter(Boolean).join(' ');

/**
 * A copy of the text drawn over a field whose own text is see-through, so
 * linked names can wear the accent color. A mark at the caret lets a
 * suggestion list sit right under the word being typed.
 */
export function LinkedText({ pieces, className, style, caret, markRef, divRef }: { pieces: (Piece & Partial<Pick<PadPiece, 'kind' | 'at' | 'link'>>)[]; className: string; style?: CSSProperties; caret?: number | null; markRef?: Ref<HTMLSpanElement>; divRef?: Ref<HTMLDivElement> }) {
  const out: ReactNode[] = [];
  let pos = 0;
  pieces.forEach((p, i) => {
    const end = pos + p.text.length;
    // A linked name, a number standing for one (live), or one left from an unlinked window (faded). data-at lets a click find it.
    const wrap = (text: string, k: string) =>
      p.offer || p.kind ? (
        <span key={k} className={`linked-name ${p.link && p.kind === 'link' ? linkLook(p.link) : p.kind ? `is-${p.kind}` : ''}`} data-at={p.at}>
          {text}
        </span>
      ) : (
        <Fragment key={k}>{text}</Fragment>
      );
    if (caret != null && caret >= pos && caret < end) {
      out.push(wrap(p.text.slice(0, caret - pos), `${i}a`), <span key="mark" ref={markRef} className="linked-caret" />, wrap(p.text.slice(caret - pos), `${i}b`));
    } else out.push(wrap(p.text, String(i)));
    pos = end;
  });
  if (caret != null && caret >= pos) out.push(<span key="mark" ref={markRef} className="linked-caret" />);
  return (
    <div className={className} style={style} ref={divRef} aria-hidden="true">
      {out}
    </div>
  );
}

/**
 * Names in use whose values just changed (the solver solved again): a dot runs
 * from where each came from into this window, so the update can be seen arriving.
 */
export function useLiveFlow(winId: string, pieces: Piece[]) {
  const sig = pieces
    .filter((p) => p.offer)
    .map((p) => `${p.offer!.from}|${p.text}|${p.offer!.value}`)
    .sort()
    .join(';');
  const last = useRef<Map<string, number> | null>(null);
  useEffect(() => {
    const now = new Map<string, number>();
    const from = new Map<string, string>();
    for (const p of pieces) if (p.offer) {
      now.set(`${p.offer.from}|${p.text}`, p.offer.value);
      from.set(`${p.offer.from}|${p.text}`, p.offer.from);
    }
    const prev = last.current;
    last.current = now;
    if (!prev) return;
    // One dot per window it came from, only for names that were there before with another value.
    const moved = new Set<string>();
    for (const [k, v] of now) if (prev.has(k) && prev.get(k) !== v) moved.add(from.get(k)!);
    for (const f of moved) linkFlow(f, winId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sig, winId]);
}
