import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type RefObject } from 'react';
import { equationMarkup } from '../../math/formula/sheet';
import { canonicalName, namePlain } from '../../math/formula';
import { toPlain } from '../../math/markup';
import { useFeed } from '../feed';
import { linkFlow } from '../fx';
import { useLinksOf } from '../links';
import { isNameChar, isOnce, linkedNames, suggestNames, type NamedOffer, type Suggestion } from '../linkedNames';
import { useNameSuggest } from '../NameSuggest';
import { useLinkOffers } from '../offers';
import { replaceAt, shiftTokens, type PadLink, type PadPiece, type PadToken } from '../padTokens';
import { listsFromNotes, quantitiesFromNotes } from '../quantities';
import type { Quantity } from '../types';
import { writeName, type Around, type PadOffer } from './names';
import { comesFrom, flip, forSharing, letGo, open, ownNames, peek, putAll, putIn, putOffer, readyIn, rejoin, rejoins, settle, shut, spanAt, srcOf, upgrade, type Page, type Peek, type Picked, type Span } from './page';
import { PadPreview, refText } from './PadPreview';
import { written, type Ref } from './work';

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

const RUNAWAY = { changes: 60, ms: 500 };

export function usePadLinks({ winId, page, setPage, field, typing, fresh, onUpgraded, onOnce }: {
  winId: string;
  page: Page;
  /** `quiet` is a live number moving: not something to undo. */
  setPage: (next: Page, how?: 'step' | 'quiet') => void;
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
  const around = useMemo<Around>(() => ({ offers, own: ownNames(tokens) }), [offers, tokens]);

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
    if (!at && old !== text && typed.current !== text) at = endOfChange(old, text);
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
    const inside = !!spanAt(text, tokens, start + word.length) && !tokens.some((t) => t.mode === 'link' && start > t.at && start < t.at + t.text.length);
    if (tokens.some((t) => t.mode === 'link' && start >= t.at && start < t.at + t.text.length)) return [];
    const mine: PadOffer[] = [...around.own].map(([name, h]) => ({ key: name, symbol: name, label: name, from: 'note', title: 'this note', value: written(h).n, unit: written(h).unit || undefined }));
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
  const spot = span ? `${span.start}:${span.live}:${src}` : '';
  const [picked, setPicked] = useState<{ spot: number; picks: Picked } | null>(null);
  const picks = picked && span && picked.spot === span.start ? picked.picks : undefined;
  const [dismissed, setDismissed] = useState('');
  const [index, setIndex] = useState(0);
  useEffect(() => setIndex(0), [spot]);
  const look = useMemo<Peek | null>(() => (span && src ? peek(src, span.live, page, around, Date.now(), draft?.link, picks) : null), [spot, around, draft?.link, picks]); // eslint-disable-line react-hooks/exhaustive-deps
  const shown = !!look && look.is !== 'prose' && dismissed !== spot && !suggest.open && (span!.closed || (look.is === 'ok' && look.linked));

  /** Puts the expression in. `after` is typed right behind it. */
  const put = (after = '', live = span!.live, over: Peek | null = look, was: PadLink | null = draft?.link ?? null) => {
    if (!span || over?.is !== 'ok') return false;
    const now = Date.now();
    const trail = span.closed && caret! > span.end ? caret! - span.end : 0;
    const done = putIn(page, { ...span, live }, over, now, was ?? undefined);
    const at = done.end + trail;
    go(after ? replaceAt(done.page.text, done.page.tokens, at, 0, after) : done.page, at + after.length);
    setPicked(null);
    for (const r of Object.values(over.refs)) if (r.from !== 'note') linkFlow(r.from, winId);
    return true;
  };
  const choose = (i: number) => {
    if (!span || !look) return;
    const next: Picked | null = look.is === 'which' ? { ...picks, refs: { ...picks?.refs, [look.key]: look.choices[i] } } : look.is === 'replace' ? { ...picks, replace: look.name } : null;
    if (!next) return;
    const then = peek(src, span.live, page, around, Date.now(), draft?.link, next);
    if (then.is === 'ok') put('', span.live, then);
    else setPicked({ spot: span.start, picks: next });
  };
  const goLive = (live: boolean) => put('', live, live === span?.live ? look : peek(src, live, page, around, Date.now(), draft?.link, picks));
  const again = () => {
    if (!span || !draft?.link) return;
    put('', span.live, peek(src, span.live, page, around, Date.now(), { ...draft.link, snaps: undefined }, picks), null);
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
    const l = s?.closed && s.start === t.at ? peek(srcOf(text, s), s.live, page, around, Date.now(), t.link) : null;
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
  const onBlur = () => editing && closeDraft(editing);

  // ─── Keys ───
  const edit = (t: PadToken) => {
    const next = open(page, t);
    const link = t.link!;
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
      if (look.is === 'which' || look.is === 'replace') {
        const n = look.is === 'which' ? look.choices.length : 1;
        if (e.key === 'ArrowDown') return setIndex((i) => (i + 1) % n), used();
        if (e.key === 'ArrowUp') return setIndex((i) => (i - 1 + n) % n), used();
        if (e.key === 'Enter' || e.key === 'Tab') return choose(Math.min(index, n - 1)), used();
      }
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
  const click = (p: PadPiece | null, x: number, y: number): boolean => {
    const now = performance.now();
    const l = last.current;
    // The first click can turn "1200 m/s" into "v", out from under the second one: going by the spot catches both.
    const first = now - l.when < 450 && Math.hypot(x - l.x, y - l.y) < 12 ? tokens.find((k) => k.mode === 'link' && k.at === l.at) : undefined;
    last.current = { at: -1, when: 0, x, y };
    if (first) return edit(first), true;
    const t = p?.kind === 'link' ? tokens.find((k) => k.at === p.at) : undefined;
    if (!t) return false;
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
  const dropping = useRef<PadOffer | null>(null);
  /** Every change to the box comes through here. */
  const change = (next: string, at: number) => {
    setStuck(false);
    setPasted(null);
    const drop = dropping.current;
    dropping.current = null;
    if (drop && next.length > text.length) {
      const start = at - (next.length - text.length);
      // Dropped against a word, it still gets a space of its own.
      const before = /[\p{L}\d]/u.test(text[start - 1] ?? '') ? ' ' : '';
      const after = /[\p{L}\d]/u.test(text[start] ?? '') ? ' ' : '';
      const base = before || after ? replaceAt(text, tokens, start, 0, before + after) : page;
      const put = putOffer(base, start + before.length, 0, writeName(drop, around), drop, false, around, Date.now());
      if (put) return go(put.page, put.end);
    }
    typed.current = next;
    if (next.length - text.length > 2) setPasted({ from: Math.max(0, at - (next.length - text.length)), to: at, text: next });
    setPage({ text: next, tokens: shiftTokens(text, next, tokens, at) });
  };

  // ─── What it shares ───
  const shares = useMemo(() => {
    const lines = text.split('\n');
    const out = new Map<string, Quantity>();
    let from = 0;
    for (const line of lines) {
      const here = tokens.filter((t) => t.at >= from && t.at < from + line.length + 1).map((t) => ({ ...t, at: t.at - from }));
      from += line.length + 1;
      const via = [...new Set(here.flatMap((t) => (t.link ? comesFrom(t.link, tokens) : [])))];
      const reach = [...new Set(via.flatMap((id) => [id, ...(feeds[id]?.quantities.flatMap((q) => q.via ?? []) ?? [])]))];
      for (const q of quantitiesFromNotes(here.length ? forSharing({ text: line, tokens: here }) : line)) out.set(q.key, reach.length ? { ...q, via: reach } : q);
      for (const t of here) {
        const name = t.mode === 'link' ? /^\s*([^\s:=]+)\s*:=/u.exec(t.link!.src)?.[1] : undefined;
        if (!name || !t.link!.held) continue;
        const w = written(t.link!.held);
        out.set(name, { key: name, label: name, symbol: name, value: w.n, unit: w.unit || undefined, ...(reach.length ? { via: reach } : {}) });
      }
    }
    return [...out.values()];
    // Only the windows' own values matter here, and those arrive through the tokens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text, tokens]);
  const lists = useMemo(() => listsFromNotes(text), [text]);

  const ask = useMemo(() => rejoins(tokens, around), [tokens, around]);
  const answer = (to: Ref | null) => {
    if (!ask) return;
    go(to ? rejoin(page, ask.gone, to) : letGo(page, ask.gone));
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
    <PadPreview look={look} closed={span!.closed} draft={draft?.link} kept={!!draft?.link && !draft.link.live && !span!.live && draft.link.src === src} index={index} onPut={() => put()} onPick={choose} onHover={setIndex} onLive={goLive} onRecapture={again} />
  ) : null;

  return {
    offers, around, suggest, caret, change, keyDown, click, onBlur, insert, preview, ask, answer, shares, lists, stuck,
    popup: suggest.list ?? preview,
    onDropOffer: (o: PadOffer | null) => (dropping.current = o),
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

const time = (at: number) => new Date(at).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
/** What a result is, for pointing at it. */
export function describe(p: PadPiece): string | undefined {
  const l = p.link;
  if (!l || p.kind !== 'link') return undefined;
  const from = [...new Set(Object.values(l.refs).map((r) => r.title))].join(', ');
  const say = l.live ? `{${l.src}}` : `[${l.src}]`;
  const state = l.bad !== undefined ? l.bad : l.off ? `${from} isn’t linked any more, so this is the last value it had.` : !l.live ? `Saved at ${time(l.at)}${from ? `, from ${from}` : ''}.` : `${from ? `From ${from}` : 'Live'}${l.snaps ? `, with ${Object.keys(l.snaps).map((s) => `[${s}]`).join(' and ')} saved at ${time(Math.min(...Object.values(l.snaps).map((s) => s.at)))}` : ''}.`;
  return `${say}  ${state}\nClick for the ${l.flip ? 'result' : 'symbols'}, double-click to edit.`;
}
