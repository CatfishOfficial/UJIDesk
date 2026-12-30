import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type RefObject } from 'react';
import { equationMarkup } from '../../math/formula/sheet';
import { canonicalName, namePlain } from '../../math/formula';
import { toPlain } from '../../math/markup';
import { useFeed } from '../feed';
import { linkFlow } from '../fx';
import { linkWindows, useLinksOf } from '../links';
import { besideWord, spaced, type Held } from '../grab';
import { isNameChar, isOnce, linkedNames, suggestNames, type NamedOffer, type Suggestion } from '../linkedNames';
import { useNameSuggest } from '../NameSuggest';
import { useLinkOffers } from '../offers';
import { lightWindow } from '../pick';
import { loopBy } from '../loops';
import type { Sent } from '../send';
import { useWorkspace } from '../../state/store';
import { replaceAt, shiftTokens, type PadPiece, type PadToken } from '../padTokens';
import { listsFromNotes, quantitiesFromNotes } from '../quantities';
import type { Quantity } from '../types';
import { writeName, type Around, type PadOffer } from './names';
import { attach, clipOf, comesFrom, defAs, defineAbove, flip, forSharing, fresh as isFresh, howOf, letGo, lineOf, open, ownNames, peek, putAll, putIn, putOffer, readyIn, slide, redefine, rejoin, rejoins, settle, shut, spanAt, srcOf, upgrade, type Clip, type Page, type Peek, type Picked, type Span } from './page';
import { alsoOf, PadPreview, questionOf, refText } from './PadPreview';
import { isNumber, written, type Ref } from './work';

/**
 * A scratchpad's brackets, on the screen: what's under the caret, the keys
 * that put it in, live results keeping up, and what a click does. The rules
 * themselves are in page.ts.
 */

const formulas = new Map<string, Map<string, string>>();
/** "v = f·λ" for each letter a window's formulas work out. */
function formulasOf(lines: string): Map<string, string> {
  let out = formulas.get(lines);
  if (!out) {
    out = new Map();
    for (const line of lines.split('\n')) {
      const name = /^[^=<>]+=/.test(line) ? canonicalName(line.split('=')[0].trim()) : null;
      const m = name && equationMarkup(line);
      if (m && !out.has(namePlain(name))) out.set(namePlain(name), toPlain(m));
    }
    if (formulas.size > 50) formulas.clear();
    formulas.set(lines, out);
  }
  return out;
}

/** What was last cut or copied on any pad, so pasting it brings its results along. */
let clip: Clip | null = null;

const RUNAWAY = { changes: 60, ms: 500 };

export function usePadLinks({ winId, title, page, setPage, field, typing, fresh, onUpgraded, onOnce }: {
  winId: string;
  /** What linked windows call this one. */
  title: string;
  page: Page;
  /** `quiet` is a live number moving: not something to undo. */
  /** `quiet` is a live number moving: not something to undo. `slide:…` is one slider's drag: one step, however long it takes. */
  setPage: (next: Page, how?: 'step' | 'quiet' | `slide:${string}`) => void;
  field: RefObject<HTMLTextAreaElement>;
  /** Type mode: the page takes the keyboard. */
  typing: boolean;
  /** Made with brackets. An older page is brought along once. */
  fresh: boolean;
  onUpgraded: (next: Page) => void;
  onOnce: (offer: NamedOffer) => void;
}) {
  const { text, tokens } = page;
  const plainOffers = useLinkOffers(winId);
  const partners = useLinksOf(winId);
  const feeds = useFeed((s) => s.feeds);
  const offers = useMemo<PadOffer[]>(() => plainOffers.map((o) => {
    const lines = feeds[o.from]?.sheet?.lines;
    const formula = lines && o.symbol ? formulasOf(lines).get(o.symbol) : undefined;
    return formula ? { ...o, formula } : o;
  }), [plainOffers, feeds]);
  const around = useMemo<Around>(() => ({
    offers,
    own: ownNames(tokens),
    loop: (r, id) => loopBy({ win: r.from, key: r.key }, { win: winId, key: id }, { windows: useWorkspace.getState().windows, feeds: useFeed.getState().feeds }),
  }), [offers, tokens, winId]);

  // Where the caret should be once the new text is in the box.
  const want = useRef<[number, number] | null>(null);
  const go = useCallback((next: Page, caret?: number, how: 'step' | 'quiet' = 'step') => {
    if (caret !== undefined) want.current = [caret, caret];
    setPage(next, how);
  }, [setPage]);
  const typed = useRef(text);
  const was = useRef(text);
  useLayoutEffect(() => {
    const el = field.current;
    const old = was.current;
    was.current = text;
    let at = want.current;
    want.current = null;
    // Undo put this text here: the caret goes to what changed, not to the end of the page.
    // Unless it brought back something being edited: the caret goes in there, so it stays open.
    const opened = tokens.find((t) => t.mode === 'draft');
    if (!at && old !== text && typed.current !== text) at = opened ? [opened.at + opened.text.length, opened.at + opened.text.length] : endOfChange(old, text);
    typed.current = text;
    if (at && el && document.activeElement === el) el.setSelectionRange(at[0], at[1]);
  });

  // ─── Keeping up ───
  const burst = useRef({ n: 0, since: 0 });
  const [stuck, setStuck] = useState(false);
  useEffect(() => {
    if (!fresh) {
      // Wait for its windows to say what they have, so letters that were linked still are.
      if (partners.length && !offers.length) return;
      onUpgraded(upgrade(page, offers, Date.now()));
      return;
    }
    if (stuck) return;
    const next = settle(page, { offers }, new Set(partners));
    if (!next) return;
    const now = performance.now();
    if (now - burst.current.since > RUNAWAY.ms) burst.current = { n: 0, since: now };
    // Two windows feeding each other would never stop on their own.
    if (++burst.current.n > RUNAWAY.changes) return setStuck(true);
    for (const id of new Set(next.tokens.flatMap((t) => (t.link && page.tokens.every((o) => o.link !== t.link) ? Object.values(t.link.refs).map((r) => r.from) : [])))) if (partners.includes(id)) linkFlow(id, winId);
    const el = field.current;
    if (el && document.activeElement === el) {
      // Results before the caret can get longer or shorter. The caret stays with its words.
      const move = (at: number) => {
        let out = at;
        page.tokens.forEach((t, i) => {
          if (t.at + t.text.length <= at) out += next.tokens[i].text.length - t.text.length;
        });
        return out;
      };
      if (next.tokens.length === page.tokens.length) want.current = [move(el.selectionStart), move(el.selectionEnd)];
    }
    setPage(next, 'quiet');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [offers, partners, tokens, text, fresh, stuck]);

  // ─── Names as they're typed ───
  const spanFor = (caret: number | null): Span | null => (typing && caret !== null ? spanAt(text, tokens, Math.min(caret, text.length)) : null);
  const find = useCallback((word: string, start: number): Suggestion[] => {
    // "<v" is a name being made, not one being used.
    if (text[start - 1] === '<') return [];
    const inside = !!spanAt(text, tokens, start + word.length) && !tokens.some((t) => t.mode === 'link' && start > t.at && start < t.at + t.text.length);
    if (tokens.some((t) => t.mode === 'link' && start >= t.at && start < t.at + t.text.length)) return [];
    const mine: PadOffer[] = around.own.flatMap((d) => (d.held && isNumber(d.held) ? [{ key: d.id, symbol: d.name, label: d.name, from: 'note', title: 'this note', value: written(d.held).n, unit: written(d.held).unit || undefined }] : []));
    const all = [...mine, ...offers];
    const out: Suggestion[] = [];
    for (const from of [...new Set(all.map((o) => o.from))]) {
      const names = linkedNames(all.filter((o) => o.from === from), !inside);
      const exact = names.get(word);
      // A letter typed whole is offered too: ordinary writing only links when it's asked to.
      if (exact && !inside) out.push({ name: word, offer: exact });
      for (const s of suggestNames(word, names)) if (!(s.offer === exact)) out.push(s);
    }
    // In brackets, a whole name is already in. Only two windows' worth of it needs a choice.
    return [...out.filter((s) => s.name === word), ...out.filter((s) => s.name !== word)].slice(0, 5);
  }, [around, offers, text, tokens]);
  const take = (s: Suggestion, start: number, end: number) => {
    if (isOnce(s.offer)) return onOnce(s.offer);
    const name = s.offer.from === 'note' ? s.name : writeName(s.offer, around);
    if (spanAt(text, tokens, end)) return go(replaceInside(page, start, end, name), start + name.length);
    const put = putOffer(page, start, end - start, name, s.offer, true, around, Date.now());
    if (!put) return;
    go(put.page, put.end);
    if (s.offer.from !== 'note') linkFlow(s.offer.from, winId);
  };
  const none = useMemo(() => new Map<string, NamedOffer>(), []);
  const suggest = useNameSuggest({ value: text, names: none, field, onChange: () => undefined, enterPicks: false, find: typing ? find : NOTHING, onTake: take, show: refText });
  const caret = suggest.caret;

  // ─── The expression at the caret ───
  const span = spanFor(caret);
  const src = span ? srcOf(text, span) : '';
  const draft = span ? tokens.find((t) => t.mode === 'draft' && t.at === span.start) : undefined;
  const spot = span ? `${span.start}:${howOf(span)}:${src}` : '';
  const here = useMemo<Around>(() => ({ ...around, at: span?.start }), [around, span?.start]);
  const [picked, setPicked] = useState<{ spot: number; picks: Picked } | null>(null);
  const picks = picked && span && picked.spot === span.start ? picked.picks : undefined;
  const [dismissed, setDismissed] = useState('');
  const [index, setIndex] = useState(0);
  useEffect(() => setIndex(0), [spot]);
  const look = useMemo<Peek | null>(() => (span && src ? peek(src, howOf(span), page, here, Date.now(), draft?.link, picks) : null), [spot, here, draft?.link, picks]); // eslint-disable-line react-hooks/exhaustive-deps
  const shown = !!look && look.is !== 'prose' && dismissed !== spot && !suggest.open && (span!.closed || (look.is === 'ok' && look.linked));

  const question = shown && look ? questionOf(look, page, around) : null;
  const also = shown && look && !question ? alsoOf(look, here) : [];

  // The window a choice means lights up while it's pointed at.
  const lit = question?.rows[index]?.win ?? (index ? also[index - 1]?.win : undefined) ?? null;
  useEffect(() => {
    lightWindow(winId, lit);
    return () => lightWindow(winId, null);
  }, [winId, lit]);

  /** Puts the expression in. `after` is typed right behind it. */
  const put = (after = '', over: Peek | null = look, again = false) => {
    if (!span || over?.is !== 'ok') return false;
    const now = Date.now();
    const trail = span.closed && caret! > span.end ? caret! - span.end : 0;
    const done = putIn(page, span, over, now, draft?.link, again);
    const at = done.end + trail;
    go(after ? replaceAt(done.page.text, done.page.tokens, at, 0, after) : done.page, at + after.length);
    setPicked(null);
    for (const r of Object.values(over.refs)) if (r.from !== 'note') linkFlow(r.from, winId);
    return true;
  };
  const choose = (i: number) => {
    if (!span || !look) return;
    const now = Date.now();
    const key = question?.rows[i]?.key;
    /** Goes on with an answer: puts it in, or asks the next thing. */
    const answer = (next: Picked) => {
      const then = peek(src, howOf(span), page, here, now, draft?.link, next);
      setIndex(0);
      if (then.is === 'ok' && !then.def?.slot) put('', then);
      else setPicked({ spot: span.start, picks: next });
    };
    /** Types something else between the brackets. */
    const retype = (to: string, at = to.length) => {
      want.current = [span.start + 1 + at, span.start + 1 + at];
      const next = replaceInside(page, span.start + 1, span.closed ? span.end - 1 : span.end, to);
      typed.current = next.text;
      setPage(next, 'step');
    };
    if (!question) {
      const r = also[i - 1]?.ref;
      if (!r) return put();
      return put('', peek(src, howOf(span), page, here, now, draft?.link, { refs: { [src]: r } }));
    }
    if (look.is === 'which') return answer({ ...picks, refs: { ...picks?.refs, [look.key]: look.choices[i] } });
    if (look.is === 'loose') return put('', key === 'keep' ? look.keep : look.once);
    if (look.is === 'unknown') {
      const { page: next, at } = defineAbove(page, span, look.names, around, now);
      const slot = next.tokens.find((t) => t.at === at)!;
      // <x=|>, ready for the value.
      const t = replaceInside(open(next, slot), at + 1, at + 1 + slot.link!.src.length, `${slot.name}=`);
      return go(t, at + slot.name.length + 2);
    }
    if (look.is === 'owned' || look.is === 'taken') {
      const rest = src.slice(src.indexOf(look.name) + look.name.length);
      if (key === 'new') return answer({ ...picks, name: look.name });
      if (key === 'rename') return retype(`${look.free}${rest}`, look.free.length);
      if (key === 'use' && look.is === 'owned') return retype(`${look.name}={${look.choices[0].title}.${look.choices[0].symbol}}`);
      if (look.is === 'taken') {
        const done = redefine(page, span, look.was[0].id, around, now);
        if (done) go(done.page, done.end);
      }
      return;
    }
    if (look.is === 'ok' && look.def) {
      if (key === 'later') return put();
      if (key === 'enter') return retype(`${look.def.name}=`);
      const o = offers.find((x) => `${x.from}:${x.key}` === key);
      if (o) return retype(`${look.def.name}={${writeName(o, around)}}`);
    }
  };
  const goLive = (live: boolean) => put('', span?.def ? peek(defAs(src, live), 'def', page, here, Date.now(), draft?.link, picks) : peek(src, live, page, here, Date.now(), draft?.link, picks));
  const again = () => {
    if (!span || !draft?.link) return;
    put('', peek(src, howOf(span), page, here, Date.now(), { ...draft.link, snaps: undefined }, picks), true);
  };

  // ─── A pasted line, all at once ───
  const [pasted, setPasted] = useState<{ from: number; to: number; text: string } | null>(null);
  const ready = useMemo(() => (pasted && pasted.text === text ? readyIn(page, pasted.from, pasted.to, around, Date.now()) : []), [pasted, page, around, text]);
  const fillAll = () => {
    const next = putAll(page, ready, around, Date.now());
    // Names made just now can be used by the rest of the line.
    const rest = readyIn(next, pasted!.from, pasted!.to + next.text.length - text.length, { offers, own: ownNames(next.tokens) }, Date.now());
    const done = putAll(next, rest, around, Date.now());
    setPasted(null);
    go(done, pasted!.to + done.text.length - text.length);
  };

  // A result opened to edit closes itself when the caret goes somewhere else.
  const editing = tokens.find((t) => t.mode === 'draft');
  const closeDraft = (t: PadToken) => {
    const s = spanAt(text, tokens, t.at + t.text.length);
    const l = s?.closed && s.start === t.at ? peek(srcOf(text, s), howOf(s), page, { ...around, at: s.start }, Date.now(), t.link) : null;
    if (l?.is !== 'ok') return;
    const el = field.current;
    const done = putIn(page, s!, l, Date.now(), t.link);
    const by = done.page.text.length - text.length;
    const at = el?.selectionStart ?? 0;
    go(done.page, at >= t.at + t.text.length ? at + by : at);
  };
  useEffect(() => {
    // Where it really is: `caret` hears about the move into a result just opened a moment late.
    const at = field.current?.selectionStart ?? 0;
    if (editing && caret !== null && (at <= editing.at || at > editing.at + editing.text.length)) closeDraft(editing);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [caret, editing?.at, editing?.text]);
  const onBlur = () => {
    if (editing) return closeDraft(editing);
    // Off to another window with a finished expression at the end of the sentence: it goes in.
    if (shown && !question && span?.closed && look?.is === 'ok' && look.linked) put();
  };

  // ─── Keys ───
  const edit = (t: PadToken) => {
    const next = open(page, t);
    const link = t.link!;
    // An empty one is ready for its value.
    if (link.def?.slot) return go(replaceInside(next, t.at + 1, t.at + 1 + link.src.length, `${link.def.name}=`), t.at + link.def.name.length + 2);
    go(next, t.at + link.src.length + 1);
    setDismissed('');
  };
  const keyDown = (e: KeyboardEvent<HTMLTextAreaElement>): boolean => {
    if (e.nativeEvent.isComposing || e.ctrlKey || e.metaKey || e.altKey) return false;
    if (suggest.keyDown(e)) return true;
    const used = () => {
      e.preventDefault();
      e.stopPropagation();
      return true;
    };
    if (ready.length > 1 || (ready.length && !shown)) {
      if (e.key === 'Tab') return fillAll(), used();
      if (e.key === 'Escape') return setPasted(null), used();
    }
    if (shown && span && look) {
      if (e.key === 'Escape') {
        if (draft) {
          const back = shut(page, draft);
          go(back, draft.at + draft.link!.say.length);
        } else setDismissed(spot);
        return used();
      }
      const n = question ? question.rows.length : also.length ? also.length + 1 : 0;
      if (n > 1 && e.key === 'ArrowDown') return setIndex((i) => (i + 1) % n), used();
      if (n > 1 && e.key === 'ArrowUp') return setIndex((i) => (i - 1 + n) % n), used();
      if (question) {
        if (e.key === 'Enter' || e.key === 'Tab') return choose(Math.min(index, n - 1)), used();
        // Making a new one is safe to do on the way past. Anything else waits for Enter.
        if (e.key === ' ' && index === 0 && span.closed && caret! >= span.end && (look.is === 'owned' || look.is === 'taken')) {
          const then = peek(src, 'def', page, here, Date.now(), draft?.link, { ...picks, name: look.name });
          if (then.is === 'ok') return put(' ', then), used();
        }
        return false;
      }
      if (index > 0 && index < n && (e.key === 'Enter' || e.key === 'Tab')) return choose(index), used();
      if (look.is === 'ok') {
        const past = span.closed && caret! > span.end;
        if (e.key === 'Tab') return put(), used();
        if (e.key === 'Enter' && (look.linked || draft) && !e.shiftKey) return put(past ? '\n' : ''), used();
        if (e.key === ' ' && look.linked && span.closed && caret! >= span.end) return put(' '), used();
      }
    }
    // Backspace right after a result, or typing inside one, opens it instead of breaking it.
    const el = e.currentTarget;
    const at = el.selectionStart;
    if (at === el.selectionEnd && !e.shiftKey) {
      const t = tokens.find((x) => x.mode === 'link' && at > x.at && at <= x.at + x.text.length);
      const inside = !!t && at < t.at + t.text.length;
      if (t && ((e.key === 'Backspace') || (inside && (e.key === 'Delete' || e.key === 'Enter' || e.key.length === 1)))) return edit(t), used();
    }
    return false;
  };

  // ─── Clicks ───
  const last = useRef({ at: -1, when: 0, x: 0, y: 0 });
  /** A click on a result, or on empty page (null). */
  const click = (p: PadPiece | null, x: number, y: number, tapped = false): boolean => {
    const now = performance.now();
    const l = last.current;
    // The first click can turn "1200 m/s" into "v", out from under the second one: going by the spot catches both.
    const first = now - l.when < 450 && Math.hypot(x - l.x, y - l.y) < 12 ? tokens.find((k) => k.mode === 'link' && k.at === l.at) : undefined;
    last.current = { at: -1, when: 0, x, y };
    if (first) return edit(first), true;
    const t = p?.kind === 'link' ? tokens.find((k) => k.at === p.at) : undefined;
    if (!t) return false;
    // A definition has nothing to flip to: a click is for changing it.
    // (A finger taps for its card first. Tapping again, or Edit in there, opens it.)
    if (t.link!.def && !t.link!.def.quiet) {
      if (tapped) last.current = { at: t.at, when: now, x, y };
      else edit(t);
      return true;
    }
    last.current = { at: t.at, when: now, x, y };
    const next = flip(page, t);
    go(next, t.at + t.text.length + next.text.length - text.length);
    return true;
  };

  // ─── Putting values in from the tray ───
  const insert = (offer: PadOffer, live: boolean, start: number, end: number) => {
    const gap = isNameChar(text[start - 1]) || /[\d.]/.test(text[start - 1] ?? '') ? ' ' : '';
    const at = spanAt(text, tokens, start);
    const name = writeName(offer, around);
    if (at && !(at.closed && start >= at.end)) return go(replaceInside(page, start, end, name), start + name.length);
    const base = gap ? replaceAt(text, tokens, start, end - start, gap) : page;
    const put = putOffer(base, start + gap.length, gap ? 0 : end - start, name, offer, live, around, Date.now());
    if (put) go(put.page, put.end);
  };
  const pasting = useRef(false);
  const clipboard = {
    onCopy: () => remember(),
    onCut: () => remember(),
    onPaste: () => {
      pasting.current = true;
      window.setTimeout(() => (pasting.current = false));
    },
  };
  const remember = () => {
    const el = field.current;
    if (el) clip = clipOf(page, el.selectionStart, el.selectionEnd);
  };
  /** A live value dropped here from a window that wasn't linked yet: it goes in once that window's names arrive. */
  const waiting = useRef<{ from: string; key: string; at: number } | null>(null);
  /** A value dragged onto the page. Frozen, like [v], or live with Shift. From a window that isn't linked it's just writing. */
  const drop = (h: Held, at: number, live: boolean): boolean => {
    const o = h.sent && offers.find((x) => x.from === h.sent!.offer.from && x.key === h.sent!.offer.key && !isOnce(x));
    const inside = spanAt(text, tokens, at);
    if (o && inside && !(inside.closed && at >= inside.end)) {
      insert(o, live, at, at);
      return true;
    }
    at = besideWord(text, at);
    if (o) {
      // Dropped against a word, it still gets a space of its own.
      const before = /[\p{L}\d]/u.test(text[at - 1] ?? '') ? ' ' : '';
      const after = /[\p{L}\d]/u.test(text[at] ?? '') ? ' ' : '';
      const base = before || after ? replaceAt(text, tokens, at, 0, before + after) : page;
      const put = putOffer(base, at + before.length, 0, writeName(o, around), o, live, around, Date.now());
      if (put) go(put.page, put.end);
      return !!put;
    }
    if (live && h.sent?.follows) {
      linkWindows(h.sent.offer.from, winId, { record: false });
      waiting.current = { from: h.sent.offer.from, key: h.sent.offer.key, at };
      return true;
    }
    const put = spaced(text, at, h.say);
    const next = text.slice(0, at) + put + text.slice(at);
    go({ text: next, tokens: shiftTokens(text, next, tokens, at + put.length) }, at + put.length);
    return true;
  };
  useEffect(() => {
    const w = waiting.current;
    const o = w && offers.find((x) => x.from === w.from && x.key === w.key);
    if (!w || !o) return;
    waiting.current = null;
    drop({ say: '', sent: { offer: o, say: '', follows: true } }, Math.min(w.at, text.length), true);
  }, [offers]); // eslint-disable-line react-hooks/exhaustive-deps
  /** Every change to the box comes through here. */
  const change = (next: string, at: number) => {
    setStuck(false);
    setPasted(null);
    typed.current = next;
    const from = at - (clip?.text.length ?? 0);
    if (pasting.current && clip?.tokens.length && from >= 0 && next.slice(from, at) === clip.text) {
      pasting.current = false;
      return setPage(attach({ text: next, tokens: shiftTokens(text, next, tokens, at) }, from, clip), 'step');
    }
    if (next.length - text.length > 2) setPasted({ from: Math.max(0, at - (next.length - text.length)), to: at, text: next });
    setPage({ text: next, tokens: shiftTokens(text, next, tokens, at) });
  };

  // ─── What it shares ───
  const shares = useMemo(() => {
    const lines = text.split('\n');
    const out = new Map<string, Quantity>();
    let from = 0;
    for (const line of lines) {
      const start = from;
      const here = tokens.filter((t) => t.at >= from && t.at < from + line.length + 1).map((t) => ({ ...t, at: t.at - from }));
      from += line.length + 1;
      const via = [...new Set(here.flatMap((t) => (t.link ? comesFrom(t.link, tokens) : [])))];
      const reach = [...new Set(via.flatMap((id) => [id, ...(feeds[id]?.quantities.flatMap((q) => q.via ?? []) ?? [])]))];
      for (const q of quantitiesFromNotes(here.length ? forSharing({ text: line, tokens: here }) : line)) out.set(q.key, reach.length ? { ...q, via: reach } : q);
      for (const t of here) {
        const d = t.link?.def;
        if (!d || t.mode !== 'link' || !isFresh(t.link!)) continue;
        const w = written(t.link!.held!);
        const twin = tokens.some((x) => x.link?.def?.name === d.name && x.link.def.id !== d.id);
        // By id, so whoever uses it keeps this one when there are two of the same name.
        out.set(d.id, { key: d.id, fixed: true, exact: true, label: twin ? `${d.name}, line ${lineOf(text, start + t.at)}` : d.name, symbol: d.name, value: w.n, unit: w.unit || undefined, ...(reach.length ? { via: reach } : {}) });
      }
    }
    return [...out.values()];
    // Only the windows' own values matter here, and those arrive through the tokens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text, tokens]);
  /** A result as something to send to another window: a name is followed by its id, and {Waves.v} straight from Waves. */
  const sendable = (t: PadToken): Sent | null => {
    const l = t.link;
    if (!l?.held || !isNumber(l.held) || l.def?.slot || l.def?.fn) return null;
    const w = written(l.held);
    const refs = Object.entries(l.refs);
    const one = !l.def && l.live && refs.length === 1 && refs[0][0] === l.src ? refs[0][1] : undefined;
    const key = l.def?.id ?? (one?.from === 'note' ? one.key : undefined);
    const q = key ? shares.find((x) => x.key === key) : undefined;
    const base = { value: w.n, unit: w.unit || undefined, exact: true };
    const say = l.say.replace(/ [✓=✗]$/, '');
    if (q) return { offer: { ...q, from: winId, title }, say, follows: true };
    const o = one && one.from !== 'note' && !l.off ? offers.find((x) => x.from === one.from && x.key === one.key) : undefined;
    if (o) return { offer: { ...o }, say, follows: true };
    return { offer: { ...base, key: 'copy', label: 'copy', from: winId, title }, say, follows: false };
  };
  const lists = useMemo(() => listsFromNotes(text), [text]);

  const ask = useMemo(() => rejoins(tokens, around), [tokens, around]);
  const answer = (to: Ref | null) => {
    if (!ask) return;
    go(to ? rejoin(page, ask.gone, to) : letGo(page, ask.gone));
  };

  /** A slider moved. What uses it moves in the same go. */
  const onSlide = (id: string, v: number) => {
    const next = slide(page, id, v, Date.now());
    if (next !== page) setPage(settle(next, { offers }, new Set(partners)) ?? next, `slide:${id}`);
  };

  const several = ready.length > 1 || (ready.length === 1 && !shown);
  const preview = several && caret !== null && !suggest.open ? (
    <div className="name-suggest pad-peek" role="status">
      <button type="button" tabIndex={-1} className="pad-peek-put" onMouseDown={(e) => e.preventDefault()} onClick={fillAll}>
        <span className="pad-peek-value">Fill in {ready.length === 1 ? 'the expression' : 'every expression'}</span>
        <span className="name-suggest-from">Tab</span>
      </button>
    </div>
  ) : shown && look ? (
    <PadPreview look={look} question={question} also={also} closed={span!.closed} draft={draft?.link} kept={!!draft?.link && !draft.link.live && !(span!.live && !span!.def) && draft.link.src === src && !draft.link.def?.slot} index={index} onPut={() => put()} onPick={choose} onHover={setIndex} onLive={goLive} onRecapture={again} />
  ) : null;

  return {
    offers, around, suggest, caret, change, keyDown, click, edit, onBlur, clipboard, insert, preview, ask, answer, shares, sendable, onSlide, lists, stuck,
    popup: suggest.list ?? preview,
    drop,
    /** Which linked values the page uses, for the tray. */
    uses: (o: NamedOffer) => tokens.some((t) => t.link && Object.values(t.link.refs).some((r) => r.from === o.from && r.key === o.key)),
  };
}
const NOTHING = () => [];

/** Where the caret goes after a change nobody typed: the end of the part that's different. */
function endOfChange(old: string, now: string): [number, number] {
  let tail = 0;
  while (tail < Math.min(old.length, now.length) && old[old.length - 1 - tail] === now[now.length - 1 - tail]) tail++;
  let head = 0;
  while (head < Math.min(old.length, now.length) - tail && old[head] === now[head]) head++;
  const at = Math.max(head, now.length - tail);
  return [at, at];
}

/** Text changed inside an expression that's being typed or edited: a draft grows with it. */
function replaceInside(page: Page, start: number, end: number, insert: string): Page {
  const next = page.text.slice(0, start) + insert + page.text.slice(end);
  return { text: next, tokens: shiftTokens(page.text, next, page.tokens, start + insert.length) };
}
