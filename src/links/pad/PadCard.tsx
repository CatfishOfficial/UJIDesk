import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { Copy, Eye, Link2, Pause, Pencil, Play, Replace, Send } from 'lucide-react';
import { useWorkspace } from '../../state/store';
import { useUI } from '../../state/ui';
import { copyText } from '../../components/tools/bridge';
import type { PadToken } from '../padTokens';
import { lightWindow } from '../pick';
import { boxesFor, sendTo, type Sent } from '../send';
import { windowLabel } from '../../components/windows/windowLabel';
import { whatIs, type Around } from './names';
import { changeSource, freeze, otherSources, plainOf, thaw, usesOf, type Page } from './page';
import { refText } from './PadPreview';
import type { Ref } from './work';

const time = (at: number) => new Date(at).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
const times = (n: number) => (n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`);

/** What's behind a result, in a few short lines. */
export function aboutToken(t: PadToken, tokens: PadToken[]): { name: string; value: string; from: { key: string; say: string }[]; state: string; wrong?: string; about?: string } {
  const l = t.link!;
  const refs = [...new Map(Object.values(l.refs).map((r) => [`${r.from}:${r.key}`, r])).values()];
  const single = !l.def && refs.length === 1 && !/[-+*/^(<>=]/.test(l.src);
  const uses = l.def ? usesOf(tokens, l.def.id) : single ? tokens.filter((x) => x.link && Object.values(x.link.refs).some((r) => r.from === refs[0].from && r.key === refs[0].key)).length : 0;
  const from = refs.map((r) => ({
    key: `${r.from}:${r.key}`,
    // One value on its own is already named and shown above.
    say: r.from === 'note' ? (single ? 'Defined in this note' : `${r.symbol} = ${refText(r)}, in this note`) : `${single ? [whatIs(r), r.title].filter(Boolean).join(', from ') : `${r.symbol} = ${l.live ? refText(r) : ''}`.replace(/ = $/, '') + ` from ${r.title}`}`,
  }));
  const snaps = Object.entries(l.snaps ?? {});
  const gone = Object.values(l.refs).filter((r) => l.off?.includes(r.from));
  const wrong = l.def?.slot
    ? undefined
    : l.off
      ? `${gone.some((r) => r.from !== 'note') ? `${[...new Set(gone.map((r) => r.title))].join(' and ')} isn’t linked any more` : 'Something it uses was deleted from this page'}, so this is the last value it had.`
      : l.bad !== undefined
        ? `${l.bad}${l.say !== '?' ? ' This is the last value that worked.' : ''}`
        : undefined;
  const about = /~/.test(l.src) ? 'Here ~ means within 1%. near(a, b, 0.5) sets your own.' : undefined;
  const state = [
    l.def?.slot ? 'No value yet' : l.live ? `Live${snaps.length ? `, ${snaps.map(([k]) => `[${k}]`).join(' and ')} kept from ${time(Math.min(...snaps.map(([, s]) => s.at)))}` : ''}` : refs.length ? `Kept from ${time(l.at)}` : 'Set here',
    ...(uses > (l.def ? 0 : 1) ? [`used ${times(uses)}`] : []),
  ].join(' · ');
  return { name: l.def ? l.def.name : l.src.replace(/"/g, ''), value: plainOf(l), from, state, ...(wrong ? { wrong } : {}), ...(about ? { about } : {}) };
}

export interface CardAt {
  /** Where its result starts in the text. */
  at: number;
  /** Tapped or opened with a key, so moving the pointer away doesn't close it. */
  pinned?: boolean;
  /** Opened with a key: the keyboard goes into it. */
  keys?: boolean;
}

/**
 * The card for a result: what it is, where it comes from, and what can be done
 * with it. It opens beside the result, inside the page, so it scrolls along.
 */
export function PadCard({ winId, card, page, around, surface, onPage, onEdit, onClose, onEnter, onLeave, sendable }: {
  winId: string;
  card: CardAt;
  page: Page;
  around: Around;
  surface: RefObject<HTMLElement>;
  onPage: (next: Page) => void;
  onEdit: (t: PadToken) => void;
  /** `back` when the keyboard should go back to the page. */
  onClose: (back?: boolean) => void;
  onEnter: () => void;
  onLeave: () => void;
  /** What there is to send to another window. */
  sendable: (t: PadToken) => Sent | null;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [view, setView] = useState<'about' | 'change' | 'send'>('about');
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);
  const t = page.tokens.find((x) => x.at === card.at && x.mode === 'link' && x.link);
  useLayoutEffect(() => {
    const [s, el] = [surface.current, box.current];
    const at = s?.querySelector<HTMLElement>(`.pad-mirror .linked-name[data-at="${card.at}"]`);
    if (!s || !el || !at) return;
    // In the page's own pixels: the desk can be zoomed.
    const zoom = s.getBoundingClientRect().width / (s.offsetWidth || 1);
    const [r, o] = [at.getClientRects()[0], s.getBoundingClientRect()];
    const left = (r.left - o.left) / zoom + s.scrollLeft;
    const top = (r.top - o.top) / zoom + s.scrollTop;
    const h = r.height / zoom;
    const below = top + h + 3;
    const above = top - el.offsetHeight - 3;
    const fits = below + el.offsetHeight <= s.scrollTop + s.clientHeight || above < s.scrollTop;
    setPos({ left: Math.max(6, Math.min(left - 8, s.clientWidth - el.offsetWidth - 6)), top: fits ? below : above });
  }, [card.at, view, page.text, surface]);
  useEffect(() => {
    if (card.keys) box.current?.querySelector<HTMLElement>('button')?.focus({ preventScroll: true });
  }, [card.keys, view]);
  useEffect(() => () => lightWindow(winId, null), [winId]);
  if (!t) return null;
  const l = t.link!;
  const about = aboutToken(t, page.tokens);
  const others = otherSources(t, around);
  const sent = sendable(t);
  const sources = [...new Map(Object.values(l.refs).map((r) => [r.from === 'note' ? r.key : r.from, r])).values()].filter((r) => (r.from === 'note' ? page.tokens.some((x) => x.link?.def?.id === r.key) : !!useWorkspace.getState().windows[r.from]));
  const light = (r: Ref | undefined) => ({ onPointerEnter: () => lightWindow(winId, r && r.from !== 'note' ? r.from : null), onPointerLeave: () => lightWindow(winId, null), onFocus: () => lightWindow(winId, r && r.from !== 'note' ? r.from : null), onBlur: () => lightWindow(winId, null) });
  const toast = useUI.getState().toast;
  const show = (r: Ref) => {
    lightWindow(winId, null);
    if (r.from !== 'note') {
      const ws = useWorkspace.getState();
      if (ws.windows[r.from]?.minimized) ws.restore(r.from);
      else ws.focusWindow(r.from);
      useUI.getState().pulseWindow(r.from);
      return onClose();
    }
    const d = page.tokens.find((x) => x.link?.def?.id === r.key);
    const el = surface.current?.querySelector<HTMLElement>(`.pad-mirror .linked-name[data-at="${d?.at}"]`);
    el?.scrollIntoView({ block: 'nearest' });
    el?.animate?.([{ boxShadow: '0 0 0 3px var(--accent)' }, { boxShadow: '0 0 0 3px transparent' }], { duration: 1100, easing: 'ease-out' });
    onClose();
  };
  const plain = !!l.def && !Object.keys(l.refs).length;
  return (
    <div
      ref={box}
      className="name-suggest pad-card"
      role="dialog"
      aria-label={`About ${about.name}`}
      style={pos ?? { visibility: 'hidden' }}
      onPointerEnter={onEnter}
      onPointerLeave={(e) => e.pointerType === 'mouse' && onLeave()}
      onKeyDown={(e) => {
        if (e.key !== 'Escape') return;
        e.preventDefault();
        e.stopPropagation();
        if (view !== 'about') setView('about');
        else onClose(true);
      }}
    >
      <div className="pad-card-head">
        <strong className="linked-name">{about.name}</strong>
        <span className={`pad-peek-value ${l.mark ? `is-${l.mark}` : ''}`}>{about.value}</span>
      </div>
      {view === 'send' && sent ? (
        <SendList winId={winId} sent={sent} onDone={() => onClose(true)} />
      ) : view === 'change' ? (
        <div className="pad-card-list">
          {others.map((s) => (
            <div key={s.key} role="group" aria-label={`What ${s.key} is`}>
              <p>
                {s.key} is {s.now.from === 'note' ? 'the one in this note' : `from ${s.now.title}`}. Use this one:
              </p>
              {s.others.slice(0, 5).map((r) => (
                <button
                  key={`${r.from}:${r.key}`}
                  type="button"
                  {...light(r)}
                  onClick={() => {
                    const next = changeSource(page, t, s.key, r, around, Date.now());
                    if (typeof next === 'string') return toast(next);
                    onPage(next);
                    onClose(true);
                  }}
                >
                  <span className="name-suggest-name">{r.symbol}</span>
                  <span className="name-suggest-value">{refText(r)}</span>
                  <span className="name-suggest-from">{r.from === 'note' ? 'this note' : r.title}</span>
                </button>
              ))}
            </div>
          ))}
        </div>
      ) : (
        <>
          <div className="pad-card-about">
            {about.wrong && <p className="pad-card-wrong">⚠ {about.wrong}</p>}
            {about.from.slice(0, 3).map((f) => (
              <p key={f.key}>{f.say}</p>
            ))}
            {about.about && <p>{about.about}</p>}
            <p className="pad-card-state">{about.state}</p>
          </div>
          <div className="pad-peek-tools">
            {(card.pinned || card.keys) && (
              <button type="button" onClick={() => onEdit(t)}>
                <Pencil size={12} aria-hidden="true" /> Edit
              </button>
            )}
            {sources.length > 0 && (
              <button type="button" {...light(sources[0])} onClick={() => show(sources[0])}>
                <Eye size={12} aria-hidden="true" /> Show source
              </button>
            )}
            {others.length > 0 && (
              <button type="button" onClick={() => setView('change')}>
                <Replace size={12} aria-hidden="true" /> Change source
              </button>
            )}
            {!plain && !l.def?.fn && !l.def?.slot && (
              <button
                type="button"
                onClick={() => {
                  const next = l.live ? freeze(page, t, Date.now()) : thaw(page, t, around, Date.now());
                  if (!next) return toast('That can’t be worked out right now, so it stays as it is.');
                  onPage(next);
                  onClose(true);
                }}
              >
                {l.live ? <Pause size={12} aria-hidden="true" /> : <Play size={12} aria-hidden="true" />} {l.live ? 'Freeze' : 'Make live'}
              </button>
            )}
            {!l.def?.slot && about.value !== '?' && (
              <button type="button" onClick={() => void copyText(about.value, `Copied ${about.value}`)}>
                <Copy size={12} aria-hidden="true" /> Copy value
              </button>
            )}
            {sent && (
              <button type="button" onClick={() => setView('send')}>
                <Send size={12} aria-hidden="true" /> Send to…
              </button>
            )}
          </div>
        </>
      )}
    </div>
  );
}

/** Every box on the desk this fits in: click one to copy it there, or its chain to keep it linked. */
function SendList({ winId, sent, onDone }: { winId: string; sent: Sent; onDone: () => void }) {
  const [list] = useState(() => boxesFor(sent, winId));
  const { windows } = useWorkspace.getState();
  if (!list.length) return <p className="pad-card-none">No open window has a box for {sent.say}. Open a tool that takes it, then send it there.</p>;
  const go = (box: (typeof list)[number]['boxes'][number]['box'], live: boolean) => {
    if (!sendTo(box, sent, live)) return;
    const where = `${box.label || 'the box'} in ${windowLabel(windows[box.win])}`;
    useUI.getState().toast(live ? `Linked to ${where}.` : `Copied to ${where}.`, { label: 'Show', run: () => (windows[box.win].minimized ? useWorkspace.getState().restore(box.win) : useWorkspace.getState().focusWindow(box.win)) });
    onDone();
  };
  return (
    <div className="pad-card-list is-send">
      {list.map(({ win, boxes }) => (
        <div key={win} role="group" aria-label={windowLabel(windows[win])} onPointerEnter={() => lightWindow(winId, win)} onPointerLeave={() => lightWindow(winId, null)}>
          <p>{windowLabel(windows[win])}</p>
          {boxes.map(({ box, gets }) => (
            <div key={box.id} className="pad-card-box">
              <button type="button" onClick={() => go(box, false)} title="Copy it there once">
                <span>{box.label || 'A box'}</span>
                <span className="name-suggest-from">
                  {Number(Number(gets.text).toPrecision(6)) || gets.text} {gets.unit ?? ''}
                </span>
              </button>
              {sent.follows && box.name && (
                <button type="button" className="pad-card-link" onClick={() => go(box, true)} aria-label={`Link ${box.label} to it`} title="Link it, so the box keeps up">
                  <Link2 size={13} aria-hidden="true" />
                </button>
              )}
            </div>
          ))}
        </div>
      ))}
      {sent.follows && (
        <p>
          Pick a box to copy it there, or <Link2 size={11} aria-label="the chain" /> to keep the box up to date.
        </p>
      )}
    </div>
  );
}

/** Opens a card once the pointer rests on a result, and closes it a moment after the pointer leaves both. */
export function useCard() {
  const [card, setCard] = useState<CardAt | null>(null);
  const timer = useRef(0);
  const over = useRef<number | null>(null);
  const wait = (ms: number, then: () => void) => {
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(then, ms);
  };
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const leave = () => {
    over.current = null;
    wait(220, () => setCard((c) => (c?.pinned || c?.keys ? c : null)));
  };
  return {
    card,
    open: (c: CardAt) => {
      window.clearTimeout(timer.current);
      setCard(c);
    },
    close: () => {
      window.clearTimeout(timer.current);
      setCard(null);
    },
    stay: () => window.clearTimeout(timer.current),
    leave,
    /** The pointer is on this result (null: on none). */
    point: (at: number | null) => {
      if (at === over.current) return;
      over.current = at;
      if (at === null) return leave();
      wait(380, () => setCard({ at }));
    },
  };
}
