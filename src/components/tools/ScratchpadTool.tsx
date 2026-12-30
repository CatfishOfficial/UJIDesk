import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Braces, Check, Code2, Eraser, FolderOpen, PenLine, Save, Type, Trash2 } from 'lucide-react';
import { padPieces, type PadPiece, type PadToken } from '../../links/padTokens';
import { LinkTray } from '../../links/LinkTray';
import { useFeed } from '../../links/feed';
import { ANS_EVENT, putAns } from '../../links/ans';
import { ansText, isOnce, linkedNames, type NamedOffer } from '../../links/linkedNames';
import { LinkedText } from '../../links/NameSuggest';
import { usePadLinks } from '../../links/pad/usePadLinks';
import { PadCard, useCard } from '../../links/pad/PadCard';
import { PadSliders } from '../../links/pad/PadSliders';
import { PAD_EDIT } from '../../links/BoxLinks';
import { endDrag, moveDrag, startDrag, useValueDrag } from '../../links/send';
import { refText } from '../../links/pad/PadPreview';
import type { Page } from '../../links/pad/page';
import { PadHelp } from '../../links/pad/PadHelp';
import { PadCode, PadCodeActions } from './code/PadCode';
import { useWindowData, useWorkspace, uid } from '../../state/store';
import { useUI } from '../../state/ui';
import { pageIsEmpty, samePage, saveNote, useNotes, type PadStroke } from '../../state/notes';
import { INKS, freehandPath, strokeHit } from '../drawing/ink';
import { lastId, seal, undoEntry } from '../../state/history';
import { runUndo } from '../../state/undo';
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
  /** What [v] and {v} on the page stand for (src/links/padTokens.ts). */
  tokens?: PadToken[];
  /** Names (by id) that aren't shared with linked windows. Everything else is. */
  hidden?: string[];
  /** Made since linking took brackets. An older page is brought along the first time it opens (links/pad/page.ts). */
  brackets?: boolean;
}

const NO_NAMES = new Map<string, NamedOffer>();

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

  // [v] and {v}: linked values on the page (src/links/pad).
  // "ans" used to stay tied to its calculator like other names; an old page's keep the number they had.
  const tokens = useMemo(() => (data.tokens ?? []).filter((t) => t.name !== 'ans' || t.mode === 'link'), [data.tokens]);
  const page = useMemo<Page>(() => ({ text, tokens }), [text, tokens]);
  // Undo is the app's here: the browser's own loses its place whenever a result goes in or changes.
  // A burst of typing on one line is one step.
  const setPage = (next: Page, how: 'type' | 'step' | 'quiet' | `slide:${string}` = 'type') =>
    update({ text: next.text, tokens: next.tokens }, how === 'quiet' ? { record: false } : how.startsWith('slide:') ? { whole: true, merge: how, mergeMs: 60000 } : { whole: true, merge: how === 'step' ? false : `pad-type:${next.text.split('\n').length}` });
  const padTitle = note?.name ?? 'Scratchpad';
  const pad = usePadLinks({
    winId,
    title: padTitle,
    page,
    setPage,
    field: textRef,
    typing: mode === 'type',
    fresh: !!data.brackets,
    onUpgraded: (next) => update({ ...next, brackets: true }, { record: false }),
    onOnce: (o) => insertOnce(o),
  });
  // A calculator's answer that just went in: lit up, then it's only a number on the page.
  const [glow, setGlow] = useState<{ at: number; text: string } | null>(null);
  const pieces = useMemo(() => padPieces(text, tokens, NO_NAMES), [text, tokens]);
  const shown = useMemo(() => (glow ? padPieces(text, [...tokens, { ...glow, name: 'ans', mode: 'once' }], NO_NAMES) : pieces), [glow, text, tokens, pieces]);
  const hasLinked = mode !== 'code' && pieces.some((p) => p.kind);
  const trayNames = useMemo(() => linkedNames(pad.offers), [pad.offers]);
  const popup = mode === 'type' ? pad.popup : null;
  const mirrored = hasLinked || !!popup || (mode !== 'code' && shown !== pieces);
  // The suggestions sit just under the word being typed.
  const mark = useRef<HTMLSpanElement>(null);
  const [spot, setSpot] = useState<{ top: number; left: number } | null>(null);
  useLayoutEffect(() => {
    const m = mark.current;
    if (!popup || !m) return setSpot(null);
    const width = surface.current?.clientWidth ?? 380;
    setSpot({ top: m.offsetTop + 26, left: Math.max(8, Math.min(m.offsetLeft - 16, width - Math.min(268, width - 8))) });
  }, [!!popup, pad.caret, text]); // eslint-disable-line react-hooks/exhaustive-deps
  /** A calculator's answer: just the number, in place of the "ans" being typed or where the caret is. */
  const insertOnce = (o: NamedOffer) => {
    const el = textRef.current;
    if (!el) return;
    const at = el.selectionStart;
    const word = /(?<![\p{L}_])an?s?$/iu.exec(el.value.slice(0, at));
    putAns(el, word ? word.index : at, el.selectionEnd, ansText(o.value));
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
    // Undo from a menu or a phone's keyboard, which never sends Ctrl+Z.
    const undo = (e: InputEvent) => {
      if (e.inputType !== 'historyUndo' && e.inputType !== 'historyRedo') return;
      e.preventDefault();
      runUndo(e.inputType === 'historyUndo' ? 'undo' : 'redo');
    };
    el?.addEventListener(ANS_EVENT, lit);
    el?.addEventListener('beforeinput', undo);
    return () => {
      el?.removeEventListener(ANS_EVENT, lit);
      el?.removeEventListener('beforeinput', undo);
    };
  }, [mode]);

  // Click a result for its symbols, and again for the result. Twice quickly opens it to edit.
  const pieceAt = (x: number, y: number): PadPiece | null => {
    for (const el of surface.current?.querySelectorAll<HTMLElement>('.pad-mirror .linked-name') ?? []) {
      for (const r of el.getClientRects()) {
        if (x >= r.left - 1 && x <= r.right + 1 && y >= r.top && y <= r.bottom) return pieces.find((p) => p.at === Number(el.dataset.at)) ?? null;
      }
    }
    return null;
  };
  const [help, setHelp] = useState(false);
  const helpButton = useRef<HTMLButtonElement>(null);
  const [over, setOver] = useState(false);
  // Resting the pointer on a result, or tapping it, says what it is and what can be done with it (PadCard.tsx).
  const { card, ...cards } = useCard();
  const touch = useRef(false);
  const showCard = card && mode === 'type' && !popup ? card : null;
  // "Edit source" on a box somewhere that's linked to a name on this page.
  const latestEdit = useRef<(id: string) => void>(() => undefined);
  latestEdit.current = (id) => {
    const t = tokens.find((k) => k.link?.def?.id === id && k.mode === 'link');
    if (!t) return;
    if (mode !== 'type') setMode('type');
    textRef.current?.focus({ preventScroll: true });
    pad.edit(t);
    requestAnimationFrame(() => surface.current?.querySelector(`.pad-mirror .linked-name[data-at="${t.at}"]`)?.scrollIntoView({ block: 'nearest' }));
  };
  useEffect(() => {
    const go = (e: Event) => {
      const { win, id } = (e as CustomEvent<{ win: string; id: string }>).detail;
      if (win === winId) requestAnimationFrame(() => latestEdit.current(id));
    };
    window.addEventListener(PAD_EDIT, go);
    return () => window.removeEventListener(PAD_EDIT, go);
  }, [winId]);
  // A result can be dragged onto a box in another window (links/send.ts).
  const dropped = useRef(-1000);
  const grab = useRef<{ x: number; y: number; token: PadToken; shift: number | null; going: boolean } | null>(null);
  const dragMove = (e: { clientX: number; clientY: number; shiftKey: boolean }) => {
    const g = grab.current;
    if (!g) return;
    if (!g.going) {
      if (Math.hypot(e.clientX - g.x, e.clientY - g.y) < 6) return;
      const sent = pad.sendable(g.token);
      if (!sent) return void (grab.current = null);
      g.going = true;
      cards.close();
      startDrag(sent, winId, e.clientX, e.clientY);
    }
    moveDrag(e.clientX, e.clientY, e.shiftKey);
  };
  const dragEnd = (drop: boolean) => {
    const g = grab.current;
    grab.current = null;
    if (g?.going) endDrag(drop);
    return !!g?.going;
  };
  useEffect(() => {
    // Escape lets go of it. Pressing Shift shows what it would do without moving.
    const key = (e: KeyboardEvent) => {
      if (!grab.current?.going) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        dragEnd(false);
      } else if (e.key === 'Shift') {
        const d = useValueDrag.getState();
        moveDrag(d.x, d.y, e.type === 'keydown');
      }
    };
    window.addEventListener('keydown', key, true);
    window.addEventListener('keyup', key, true);
    return () => {
      window.removeEventListener('keydown', key, true);
      window.removeEventListener('keyup', key, true);
      if (grab.current?.going) endDrag(false);
    };
  }, []);
  /** The result the caret is in or just after. */
  const tokenAtCaret = () => {
    const at = textRef.current?.selectionStart ?? -1;
    return tokens.find((t) => t.mode === 'link' && at >= t.at && at <= t.at + t.text.length);
  };

  // Values written on the page ("r = 5 cm") are shared with linked windows, and so are its results.
  useEffect(() => {
    const off = new Set(data.hidden);
    const hidden = pad.shares.filter((q) => off.has(q.key));
    useFeed.getState().publish(winId, { title: padTitle, quantities: hidden.length ? pad.shares.filter((q) => !off.has(q.key)) : pad.shares, things: pad.lists, series: [], ...(hidden.length ? { hidden } : {}) });
  }, [pad.shares, pad.lists, padTitle, winId, data.hidden]);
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
    update(mode === 'code' ? { code: '' } : { text: '', strokes: [], tokens: [] }, { merge: false });
    const step = lastId();
    toast(mode === 'code' ? 'Code cleared.' : 'Page cleared.', { label: 'Undo', run: () => undoEntry(step) });
  };

  const sheet = { text, tokens, strokes, code };
  const saved = !!note && samePage(note, sheet);
  const save = () => {
    const el = surface.current;
    // The page's size goes with it, so a preview wraps the text and places the ink as they were here.
    const size = { w: el?.clientWidth ?? 380, h: Math.max(el?.scrollHeight ?? 0, el?.clientHeight ?? 0) };
    const n = saveNote({ ...sheet, size, noteId: data.noteId });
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
        {mode === 'type' && (
          <button ref={helpButton} type="button" className="btn btn-quiet btn-sm btn-icon pad-help-open" onClick={() => setHelp(!help)} aria-expanded={help} aria-label="What brackets do" title="What < >, [ ] and { } do">
            <Braces size={14} />
          </button>
        )}
        <button
          type="button"
          className="btn btn-quiet btn-sm btn-icon"
          onClick={save}
          disabled={saved || pageIsEmpty(sheet)}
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
      {help && mode === 'type' && (
        <PadHelp
          onClose={() => {
            setHelp(false);
            helpButton.current?.focus({ preventScroll: true });
          }}
        />
      )}
      {pad.ask && mode !== 'code' && (
        <div className="pad-ask" role="alert">
          <span>
            <span className="linked-name">{pad.ask.gone.symbol}</span> {pad.ask.gone.from === 'note' ? 'was deleted from this page.' : `came from ${pad.ask.gone.title}, which isn’t linked any more.`} Use {pad.ask.choices.length === 1 ? `${refText(pad.ask.choices[0])} from ${pad.ask.choices[0].title}` : 'another one'} instead?
          </span>
          <span className="pad-ask-buttons">
            {pad.ask.choices.slice(0, 3).map((c) => (
              <button key={`${c.from}:${c.key}`} type="button" className="btn btn-primary btn-sm" onClick={() => pad.answer(c)}>
                {pad.ask!.choices.length === 1 ? 'Use it' : `${refText(c)}, ${c.title}`}
              </button>
            ))}
            <button type="button" className="btn btn-quiet btn-sm" onClick={() => pad.answer(null)}>
              Keep what’s there
            </button>
          </span>
        </div>
      )}
      {pad.stuck && mode !== 'code' && (
        <p className="pad-ask" role="alert">
          Two linked windows keep changing each other, so live values stopped here. Type anything to try again.
        </p>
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
            data-app-undo
            className={`pad-text ${mirrored ? 'has-linked' : ''} ${over ? 'is-over-linked' : ''}`}
            value={text}
            onChange={(e) => {
              cards.close();
              pad.change(e.target.value, e.target.selectionEnd);
            }}
            {...pad.suggest.bind}
            onBlur={() => {
              pad.suggest.bind.onBlur();
              pad.onBlur();
            }}
            onClick={(e) => {
              pad.suggest.bind.onClick();
              // Letting go of a dragged result isn't a click.
              if (mode !== 'type' || e.shiftKey || performance.now() - dropped.current < 80) return;
              // A drag that picked out some text isn't a click. A second click selects a word on its own.
              if (e.currentTarget.selectionStart === e.currentTarget.selectionEnd || e.detail > 1) {
                const p = pieceAt(e.clientX, e.clientY);
                // A second tap on the same one opens it to edit.
                const again = touch.current && !!p && card?.at === p.at;
                cards.close();
                const t = again ? tokens.find((k) => k.at === p.at && k.mode === 'link' && k.link?.def && !k.link.def.quiet) : undefined;
                if (t) return pad.edit(t);
                pad.click(p, e.clientX, e.clientY, touch.current);
                if (touch.current && p?.kind === 'link') cards.open({ at: p.at, pinned: true });
              }
            }}
            onPointerDown={(e) => {
              touch.current = e.pointerType !== 'mouse';
              const p = e.pointerType === 'mouse' && e.button === 0 && mode === 'type' ? pieceAt(e.clientX, e.clientY) : null;
              const t = p?.kind === 'link' ? tokens.find((k) => k.at === p.at && k.mode === 'link') : undefined;
              const el = e.currentTarget;
              grab.current = t ? { x: e.clientX, y: e.clientY, token: t, shift: e.shiftKey && document.activeElement === el ? (el.selectionDirection === 'backward' ? el.selectionEnd : el.selectionStart) : null, going: false } : null;
              if (t) el.setPointerCapture(e.pointerId);
            }}
            // A press on a result picks it up, instead of selecting the text in it.
            onMouseDown={(e) => {
              const g = grab.current;
              if (!g) return;
              e.preventDefault();
              const el = e.currentTarget;
              el.focus({ preventScroll: true });
              const end = g.token.at + g.token.text.length;
              if (g.shift !== null) el.setSelectionRange(Math.min(g.shift, g.token.at), Math.max(g.shift, end), g.shift > g.token.at ? 'backward' : 'forward');
              else el.setSelectionRange(end, end);
            }}
            onPointerUp={() => {
              if (dragEnd(true)) dropped.current = performance.now();
            }}
            onPointerCancel={() => dragEnd(false)}
            onPointerMove={(e) => {
              if (e.pointerType !== 'mouse') return;
              if (grab.current) return dragMove(e);
              const p = hasLinked && !e.buttons ? pieceAt(e.clientX, e.clientY) : null;
              if (!!p !== over) setOver(!!p);
              cards.point(p?.kind === 'link' ? p.at : null);
            }}
            onPointerLeave={() => {
              if (over) setOver(false);
              if (!touch.current) cards.point(null);
            }}
            onKeyDown={(e) => {
              if (pad.keyDown(e)) return;
              const t = e.altKey && e.key === 'Enter' ? tokenAtCaret() : undefined;
              if (t) {
                e.preventDefault();
                cards.open({ at: t.at, keys: true });
              } else if (e.key === 'Escape' && showCard) {
                e.preventDefault();
                e.stopPropagation();
                cards.close();
              }
            }}
            {...pad.clipboard}
            placeholder="Work it out here…"
            aria-label="Scratchpad text"
            spellCheck={false}
            readOnly={mode !== 'type'}
            tabIndex={mode === 'type' ? 0 : -1}
          />
          {mirrored && <LinkedText pieces={shown} className="pad-mirror" caret={popup ? pad.caret : null} markRef={mark} />}
          {popup && spot && (
            <div className="pad-suggest" style={spot}>
              {popup}
            </div>
          )}
          <PadSliders tokens={tokens} text={text} surface={surface} still={mode !== 'type'} onSlide={pad.onSlide} />
          {showCard && (
            <PadCard
              winId={winId}
              card={showCard}
              page={page}
              around={pad.around}
              surface={surface}
              onPage={(next) => setPage(next, 'step')}
              onEdit={(t) => {
                cards.close();
                textRef.current?.focus({ preventScroll: true });
                pad.edit(t);
              }}
              onClose={(back) => {
                cards.close();
                if (back) textRef.current?.focus({ preventScroll: true });
              }}
              sendable={pad.sendable}
              onEnter={cards.stay}
              onLeave={cards.leave}
            />
          )}
          <svg className="pad-ink" aria-hidden="true">
            {inked.map((s) => (
              <path key={s.id} d={s.d} fill={s.fill} />
            ))}
            {live && <path d={freehandPath(live, 3.2)} fill={INKS[color]} />}
          </svg>
        </div>
      </div>
      {mode !== 'code' && (
        <LinkTray
          winId={winId}
          offers={pad.offers}
          names={trayNames}
          used={new Set(pad.offers.filter(pad.uses))}
          show={refText}
          onDrag={(o) => pad.onDropOffer(o)}
          onPick={(_, o) => {
            const el = textRef.current;
            el?.focus({ preventScroll: true });
            if (isOnce(o)) return insertOnce(o);
            pad.insert(o, true, el?.selectionStart ?? text.length, el?.selectionEnd ?? text.length);
          }}
        />
      )}
    </div>
  );
}
