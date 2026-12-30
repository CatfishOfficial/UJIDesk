import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Check, Code2, Eraser, FolderOpen, PenLine, Save, Type, Trash2 } from 'lucide-react';
import { useLinkOffers } from '../../links/offers';
import { useLinksOf } from '../../links/links';
import { fadeFrom, padPieces, replaceAt, shiftTokens, type PadPiece, type PadToken } from '../../links/padTokens';
import { LinkTray } from '../../links/LinkTray';
import { useFeed } from '../../links/feed';
import { listsFromNotes, quantitiesFromNotes } from '../../links/quantities';
import { ANS_EVENT } from '../../links/ans';
import { isNameChar, isOnce, linkedNames, type NamedOffer } from '../../links/linkedNames';
import { LinkedText, shownValue, useLiveFlow, useNameSuggest } from '../../links/NameSuggest';
import { PadCode, PadCodeActions } from './code/PadCode';
import { useWindowData, useWorkspace, uid } from '../../state/store';
import { useUI } from '../../state/ui';
import { pageIsEmpty, samePage, saveNote, useNotes, type PadStroke } from '../../state/notes';
import { INKS, freehandPath, strokeHit } from '../drawing/ink';
import { lastId, seal, undoEntry } from '../../state/history';
import { SegThumb } from '../ui/controls/SegThumb';

interface PadData extends Record<string, unknown> {
  text: string;
  strokes: PadStroke[];
  mode: 'type' | 'pen' | 'eraser' | 'code';
  color?: string;
  /** Python, written in Code mode (the lined page keeps its text and ink meanwhile). */
  code?: string;
  /** The saved note this page was opened from or last saved to (see state/notes.ts). */
  noteId?: string;
  /** Linked names showing as numbers: clicked to show the number, or left from an unlinked window (src/links/padTokens.ts). */
  tokens?: PadToken[];
}

/** Lined paper you can type on or sketch on, and save as a note to open again later. Clearing is separate from closing. */
export function ScratchpadTool({ winId }: { winId: string }) {
  const [data, update] = useWindowData<PadData>(winId);
  const toast = useUI((s) => s.toast);
  const setBackpack = useUI((s) => s.setBackpack);
  const note = useNotes((s) => (data.noteId ? s.notes.find((n) => n.id === data.noteId) : undefined));
  const [live, setLive] = useState<number[] | null>(null);
  const liveRef = useRef<number[] | null>(null);
  const surface = useRef<HTMLDivElement>(null);
  const textRef = useRef<HTMLTextAreaElement>(null);
  const mode = data.mode ?? 'type';
  const color = data.color ?? 'graphite';
  const strokes = data.strokes ?? [];
  const text = data.text ?? '';
  const code = data.code ?? '';

  // Names from linked windows: suggested as you type, and shown in the accent color (src/links/NameSuggest.tsx).
  const offers = useLinkOffers(winId);
  const names = useMemo(() => linkedNames(offers), [offers]);
  const suggested = useMemo(() => linkedNames(offers, true), [offers]);
  // "ans" used to stay tied to its calculator like other names; an old page's keep the number they had.
  const tokens = useMemo(() => (data.tokens ?? []).filter((t) => t.name !== 'ans'), [data.tokens]);
  // A calculator's answer that just went in: lit up, then it's only a number on the page.
  const [glow, setGlow] = useState<{ at: number; text: string } | null>(null);
  const pieces = useMemo(() => padPieces(text, tokens, names), [text, tokens, names]);
  const shown = useMemo(() => (glow ? padPieces(text, [...tokens, { ...glow, name: 'ans', mode: 'once' }], names) : pieces), [glow, text, tokens, names, pieces]);
  const setText = (next: string) => update({ text: next, tokens: shiftTokens(text, next, tokens) });
  const setPage = (page: { text: string; tokens: PadToken[] }, record = true) => update(page, record ? { merge: false } : { record: false });
  const suggest = useNameSuggest({ value: text, names: suggested, field: textRef, onChange: setText, enterPicks: false });
  const hasLinked = mode !== 'code' && pieces.some((p) => p.offer || p.kind);
  useLiveFlow(winId, pieces);
  const mirrored = hasLinked || suggest.open || (mode !== 'code' && shown !== pieces);
  // The suggestions sit just under the word being typed.
  const mark = useRef<HTMLSpanElement>(null);
  const [spot, setSpot] = useState<{ top: number; left: number } | null>(null);
  useLayoutEffect(() => {
    const m = mark.current;
    if (!suggest.open || !m) return setSpot(null);
    const width = surface.current?.clientWidth ?? 380;
    setSpot({ top: m.offsetTop + 26, left: Math.max(8, Math.min(m.offsetLeft - 16, width - 268)) });
  }, [suggest.open, suggest.caret, text]);
  /** Puts a linked name in where the caret is (or at the end), with a space if it would run into a word. */
  const insertName = (name: string, offer?: Pick<NamedOffer, 'symbol'>) => {
    const el = textRef.current;
    const at = el ? el.selectionEnd : text.length;
    const from = el ? el.selectionStart : text.length;
    const gap = isNameChar(text[from - 1]) ? ' ' : '';
    setText(text.slice(0, from) + gap + name + text.slice(at));
    const end = from + gap.length + name.length;
    if (offer && isOnce(offer)) setGlow({ at: from + gap.length, text: name });
    requestAnimationFrame(() => {
      el?.focus({ preventScroll: true });
      el?.setSelectionRange(end, end);
    });
  };

  useEffect(() => {
    if (!glow) return;
    const t = window.setTimeout(() => setGlow(null), 1500);
    return () => window.clearTimeout(t);
  }, [glow]);
  useEffect(() => {
    const el = textRef.current;
    const lit = (e: Event) => {
      e.preventDefault(); // just the number, not the whole page
      setGlow((e as CustomEvent<{ at: number; text: string }>).detail);
    };
    el?.addEventListener(ANS_EVENT, lit);
    return () => el?.removeEventListener(ANS_EVENT, lit);
  }, [mode]);

  // Click a linked name to show its number, and the number to show the name again.
  const pieceAt = (x: number, y: number): PadPiece | null => {
    for (const el of surface.current?.querySelectorAll<HTMLElement>('.pad-mirror .linked-name') ?? []) {
      for (const r of el.getClientRects()) {
        if (x >= r.left - 1 && x <= r.right + 1 && y >= r.top && y <= r.bottom) return pieces.find((p) => p.at === Number(el.dataset.at)) ?? null;
      }
    }
    return null;
  };
  const toggle = (p: PadPiece) => {
    let next: { text: string; tokens: PadToken[] } | null = null;
    if (p.kind === 'value') next = replaceAt(text, tokens, p.at, p.text.length, p.name!);
    else if (!p.kind && p.offer) next = replaceAt(text, tokens, p.at, p.text.length, shownValue(p.offer), { name: p.offer.symbol ?? p.text, mode: 'value' });
    if (!next) return false;
    setPage(next);
    const end = p.at + (next.text.length - text.length) + p.text.length;
    requestAnimationFrame(() => textRef.current?.setSelectionRange(end, end));
    return true;
  };
  const [overToken, setOverToken] = useState(false);

  // Live numbers keep up with their windows.
  useEffect(() => {
    let page = { text, tokens };
    for (const p of [...pieces].reverse()) {
      if (p.kind !== 'value' || !p.offer) continue;
      const now = shownValue(p.offer);
      if (now !== p.text) page = replaceAt(page.text, page.tokens, p.at, p.text.length, now, { name: p.name!, mode: 'value' });
    }
    if (page.text !== text) setPage(page, false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [names]);

  // A window unlinked (or closed): its names turn into the last numbers they had, faded.
  const partners = useLinksOf(winId);
  const lastPartners = useRef(partners);
  const lastPieces = useRef(pieces);
  useEffect(() => {
    const gone = lastPartners.current.filter((p) => !partners.includes(p));
    lastPartners.current = partners;
    if (!gone.length) return;
    const faded = fadeFrom(text, tokens, lastPieces.current, (o) => gone.includes(o.from), shownValue);
    if (faded) setPage(faded, false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [partners]);
  useEffect(() => {
    lastPieces.current = pieces;
  }, [pieces]);

  // A faded number whose name is linked again: offer to plug the new one in.
  const ask = tokens.find((t) => t.mode === 'faded' && !t.kept && names.has(t.name));
  const askOffer = ask ? names.get(ask.name)! : null;
  const answerAsk = (plug: boolean) => {
    if (!ask) return;
    if (!plug) return setPage({ text, tokens: tokens.map((t) => (t.mode === 'faded' && t.name === ask.name ? { ...t, kept: true } : t)) }, false);
    let page = { text, tokens };
    for (const t of [...tokens].reverse()) if (t.mode === 'faded' && !t.kept && t.name === ask.name) page = replaceAt(page.text, page.tokens, t.at, t.text.length, t.name);
    setPage(page);
  };

  // Values written on the page ("r = 5 cm") are shared with linked windows.
  const mine = useMemo(() => quantitiesFromNotes(text), [text]);
  const lists = useMemo(() => listsFromNotes(text), [text]);
  const padTitle = note?.name ?? 'Scratchpad';
  useEffect(() => {
    useFeed.getState().publish(winId, { title: padTitle, quantities: mine, things: lists, series: [] });
  }, [mine, lists, padTitle, winId]);
  useEffect(() => () => useFeed.getState().clear(winId), [winId]);

  // A fresh pad is ready to type in, without the browser scrolling anything to show it.
  useEffect(() => {
    if (mode === 'type' && !text) textRef.current?.focus({ preventScroll: true });
  }, []);

  // Finished strokes only change when one is added or erased, not on every pointer move.
  const inked = useMemo(() => strokes.map((s) => ({ id: s.id, d: freehandPath(s.pts, 3.2), fill: INKS[s.color] ?? INKS.graphite })), [strokes]);
  // The page runs at least a couple of lines past the lowest ink, so there's always room to keep sketching.
  const inkBottom = useMemo(() => strokes.reduce((m, s) => s.pts.reduce((mm, v, i) => (i % 3 === 1 ? Math.max(mm, v) : mm), m), 0), [strokes]);

  /** Pointer position on the page (which scrolls inside the surface). */
  const local = (e: React.PointerEvent) => {
    const r = surface.current!.getBoundingClientRect();
    return [e.clientX - r.left + surface.current!.scrollLeft, e.clientY - r.top + surface.current!.scrollTop];
  };

  const erase = (x: number, y: number) => {
    // Read the live strokes, not this render's: a quick sweep can hit two before React re-renders,
    // and filtering a stale list brought the first one back.
    const now = (useWorkspace.getState().windows[winId]?.data.strokes as PadStroke[] | undefined) ?? [];
    const keep = now.filter((s) => !strokeHit(s.pts, x, y, 8));
    // One sweep of the eraser is one undo step.
    if (keep.length !== now.length) update({ strokes: keep }, { merge: 'pad-erase' });
  };

  const endStroke = (keepIt: boolean) => {
    seal();
    const pts = liveRef.current;
    liveRef.current = null;
    setLive(null);
    if (keepIt && pts && pts.length >= 3) {
      const now = (useWorkspace.getState().windows[winId]?.data.strokes as PadStroke[] | undefined) ?? [];
      // Every stroke is its own undo step, however quickly the next one follows.
      update({ strokes: [...now, { id: uid('ps'), color, pts: pts.map((n) => Math.round(n * 10) / 10) }] }, { merge: false });
    }
  };

  /**
   * Sketching never moves focus on its own (pointerdown is cancelled so nothing gets selected), so
   * the keyboard could still be in a text box: this page's, or another window's. Ctrl+Z would then
   * undo that box's typing instead of the stroke. Taking the keyboard to the page itself fixes that.
   */
  const keysToPage = () => {
    const el = surface.current;
    if (el && document.activeElement !== el) el.focus({ preventScroll: true });
  };

  const setMode = (next: PadData['mode']) => {
    update({ mode: next }, { record: false });
    if (next !== 'type' && next !== 'code' && document.activeElement === textRef.current) keysToPage();
  };

  // Clearing clears what's showing: the code in Code mode, the page otherwise.
  const clear = () => {
    update(mode === 'code' ? { code: '' } : { text: '', strokes: [] }, { merge: false });
    const step = lastId();
    toast(mode === 'code' ? 'Code cleared.' : 'Page cleared.', { label: 'Undo', run: () => undoEntry(step) });
  };

  const page = { text, strokes, code };
  const saved = !!note && samePage(note, page);
  const save = () => {
    const el = surface.current;
    // The page's size goes with it, so a preview wraps the text and places the ink as they were here.
    const size = { w: el?.clientWidth ?? 380, h: Math.max(el?.scrollHeight ?? 0, el?.clientHeight ?? 0) };
    const n = saveNote({ ...page, size, noteId: data.noteId });
    if (n.id !== data.noteId) update({ noteId: n.id }, { record: false });
    toast(`Saved “${n.name}”.`, { label: 'See notes', run: () => setBackpack(true, 'notes') });
  };

  return (
    <div className="pad">
      <div className={`pad-tools ${mode === 'code' ? 'is-code' : ''}`} role="toolbar" aria-label="Scratchpad tools">
        <div className="seg">
          <SegThumb pick={mode} />
          <button type="button" aria-pressed={mode === 'type'} onClick={() => setMode('type')} title="Type">
            <Type size={14} /> <span>Type</span>
          </button>
          <button type="button" aria-pressed={mode === 'pen'} onClick={() => setMode('pen')} title="Sketch">
            <PenLine size={14} /> <span>Sketch</span>
          </button>
          <button type="button" aria-pressed={mode === 'eraser'} onClick={() => setMode('eraser')} title="Erase sketches" aria-label="Eraser">
            <Eraser size={14} />
          </button>
          <button type="button" aria-pressed={mode === 'code'} onClick={() => setMode('code')} title="Write and run Python" aria-label="Code">
            <Code2 size={14} />
          </button>
        </div>
        {mode === 'code' && <PadCodeActions winId={winId} code={code} name={note?.name} />}
        {mode === 'pen' && (
          <div className="ink-swatches" role="radiogroup" aria-label="Ink color">
            {['graphite', 'periwinkle', 'coral', 'green'].map((c) => (
              <button
                key={c}
                type="button"
                role="radio"
                aria-checked={color === c}
                aria-label={c}
                className="ink-swatch"
                style={{ '--c': INKS[c] } as React.CSSProperties}
                onClick={() => update({ color: c }, { record: false })}
              />
            ))}
          </div>
        )}
        <span className="pad-note" title={note ? `Saved note: ${note.name}` : undefined}>
          {note && (
            <>
              <span className="pad-note-name">{note.name}</span>
              {!saved && (
                <span className="pad-note-dot" aria-label="(unsaved changes)">
                  •
                </span>
              )}
            </>
          )}
        </span>
        <button
          type="button"
          className="btn btn-quiet btn-sm btn-icon"
          onClick={save}
          disabled={saved || pageIsEmpty(page)}
          aria-label={saved ? 'Saved' : note ? `Save changes to ${note.name}` : 'Save as a note'}
          title={saved ? 'Saved' : note ? `Save changes to “${note.name}”` : 'Save this page as a note'}
        >
          {saved ? <Check size={14} /> : <Save size={14} />}
        </button>
        <button type="button" className="btn btn-quiet btn-sm btn-icon" onClick={() => setBackpack(true, 'notes')} aria-label="Saved notes" title="Saved notes">
          <FolderOpen size={14} />
        </button>
        <button
          type="button"
          className="btn btn-quiet btn-sm btn-icon"
          onClick={clear}
          disabled={mode === 'code' ? !code : !data.text && !strokes.length}
          aria-label={mode === 'code' ? 'Clear the code' : 'Clear this page'}
          title={mode === 'code' ? 'Clear code (you can undo)' : 'Clear page (you can undo)'}
        >
          <Trash2 size={14} />
        </button>
      </div>
      {ask && askOffer && mode !== 'code' && (
        <div className="pad-ask" role="alert">
          <span>
            <span className="linked-name">{ask.name}</span> is linked again ({shownValue(askOffer)} from {askOffer.title}). Plug it in for <span className="linked-name is-faded">{ask.text}</span>?
          </span>
          <span className="pad-ask-buttons">
            <button type="button" className="btn btn-primary btn-sm" onClick={() => answerAsk(true)}>
              Plug it in
            </button>
            <button type="button" className="btn btn-quiet btn-sm" onClick={() => answerAsk(false)}>
              Keep {ask.text}
            </button>
          </span>
        </div>
      )}
      {mode === 'code' && <PadCode winId={winId} code={code} name={note?.name} onChange={(c) => update({ code: c })} />}
      <div
        hidden={mode === 'code'}
        ref={surface}
        className={`pad-surface mode-${mode}`}
        // Focusable by script while sketching (not by Tab), so the keyboard can rest on the page.
        tabIndex={mode === 'type' ? undefined : -1}
        onPointerDown={(e) => {
          if (mode === 'type' || e.button !== 0) return;
          // No text selection while sketching; the keyboard moves to the page so Ctrl+Z undoes ink.
          e.preventDefault();
          keysToPage();
          e.currentTarget.setPointerCapture(e.pointerId);
          const [x, y] = local(e);
          if (mode === 'eraser') return erase(x, y);
          liveRef.current = [x, y, e.pressure || 0.5];
          setLive(liveRef.current);
        }}
        onPointerMove={(e) => {
          if (mode === 'type' || !(e.buttons & 1)) return;
          const [x, y] = local(e);
          if (mode === 'eraser') return erase(x, y);
          if (!liveRef.current) return;
          liveRef.current = [...liveRef.current, x, y, e.pressure || 0.5];
          setLive(liveRef.current);
        }}
        onPointerUp={() => endStroke(true)}
        // A cancelled touch (palm, scroll, alert) used to leave its half-drawn line on the page for good.
        onPointerCancel={() => endStroke(false)}
      >
        {/*
          The page grows with what's on it and the surface scrolls it, so the ruled lines,
          the margin, the text and the ink always move together. The textarea never scrolls
          on its own: its height comes from a hidden copy of the text (.pad-page::after).
        */}
        <div className="pad-page" data-text={text} style={inkBottom ? { minHeight: `max(100%, ${Math.ceil(inkBottom) + 56}px)` } : undefined}>
          <textarea
            ref={textRef}
            className={`pad-text ${mirrored ? 'has-linked' : ''} ${overToken ? 'is-over-linked' : ''}`}
            value={text}
            onChange={(e) => setText(e.target.value)}
            {...suggest.bind}
            onClick={(e) => {
              suggest.bind.onClick();
              const el = e.currentTarget;
              const p = mode === 'type' && el.selectionStart === el.selectionEnd ? pieceAt(e.clientX, e.clientY) : null;
              if (p) toggle(p);
            }}
            onMouseMove={(e) => {
              const p = hasLinked ? pieceAt(e.clientX, e.clientY) : null;
              const over = !!p && (p.kind === 'value' || (!p.kind && !!p.offer));
              if (over !== overToken) setOverToken(over);
            }}
            onMouseLeave={() => overToken && setOverToken(false)}
            title={overToken ? 'Click to switch between the name and its number' : undefined}
            onKeyDown={(e) => suggest.keyDown(e)}
            placeholder="Work it out here…"
            aria-label="Scratchpad text"
            spellCheck={false}
            readOnly={mode !== 'type'}
            tabIndex={mode === 'type' ? 0 : -1}
          />
          {mirrored && <LinkedText pieces={shown} className="pad-mirror" caret={suggest.open ? suggest.caret : null} markRef={mark} />}
          {suggest.list && spot && (
            <div className="pad-suggest" style={spot}>
              {suggest.list}
            </div>
          )}
          <svg className="pad-ink" aria-hidden="true">
            {inked.map((s) => (
              <path key={s.id} d={s.d} fill={s.fill} />
            ))}
            {live && <path d={freehandPath(live, 3.2)} fill={INKS[color]} />}
          </svg>
        </div>
      </div>
      {mode !== 'code' && <LinkTray winId={winId} offers={offers} names={names} used={new Set(pieces.flatMap((p) => (p.offer ? [p.offer as NamedOffer] : [])))} onPick={insertName} />}
    </div>
  );
}
