import { linkedNames } from '../linkedNames';
import { padPieces, replaceAt, validTokens, type PadLink, type PadToken } from '../padTokens';
import { justNumber, namesIn, readExpr, PadError, type PadExpr } from './expr';
import { choicesFor, knownFrom, refNow, refOf, type Around, type PadOffer } from './names';
import { brief, SIGNS, workOut, written, type Answer, type Held, type Ref, type Snap } from './work';

/**
 * Everything a scratchpad does with its brackets, as plain functions from one
 * page to the next: finding what's typed, trying it, putting it in, keeping it
 * up to date, and coming apart when a window goes away.
 */

export interface Page {
  text: string;
  tokens: PadToken[];
}

export interface Span {
  start: number;
  /** After the closing bracket, or where the line ends when there isn't one. */
  end: number;
  live: boolean;
  closed: boolean;
}

const CLOSE: Record<string, string> = { '[': ']', '{': '}' };
/** What can sit between a finished expression and the caret and still count as just typed. */
const AFTER = /^[.,;:!?)"'’”]{0,3}$/;

/** The bracketed parts of the page, outermost only. Results already put in don't count, and neither do \[ and \{. */
export function spansIn(text: string, tokens: PadToken[], from = 0, to = text.length): Span[] {
  const out: Span[] = [];
  const put = tokens.filter((t) => t.mode !== 'draft');
  let i = from;
  while (i < to) {
    const inside = put.find((t) => i >= t.at && i < t.at + t.text.length);
    if (inside) {
      i = inside.at + inside.text.length;
      continue;
    }
    const c = text[i];
    if (c === '\\') i += 2;
    else if (CLOSE[c]) {
      const stack = [CLOSE[c]];
      let j = i + 1;
      for (; j < to && text[j] !== '\n' && stack.length; j++) {
        if (CLOSE[text[j]]) stack.push(CLOSE[text[j]]);
        else if (text[j] === stack[stack.length - 1]) stack.pop();
      }
      const closed = !stack.length;
      out.push({ start: i, end: j, live: c === '{', closed });
      i = closed ? j : i + 1;
    } else i++;
  }
  return out;
}

/** The expression the caret is in, or has just finished. */
export function spanAt(text: string, tokens: PadToken[], caret: number): Span | null {
  const from = text.lastIndexOf('\n', caret - 1) + 1;
  const eol = text.indexOf('\n', caret);
  const spans = spansIn(text, tokens, from, eol < 0 ? text.length : eol);
  const open = spans.find((s) => !s.closed && caret > s.start);
  const done = spans.find((s) => s.closed && caret > s.start && (caret <= s.end || AFTER.test(text.slice(s.end, caret))));
  // The [f] in "{f - [f]" is part of what's still being typed.
  if (done && !(open?.live && !done.live && open.start < done.start)) return done;
  return open ? { ...open, end: caret } : null;
}

export const srcOf = (text: string, s: Span) => text.slice(s.start + 1, s.closed ? s.end - 1 : s.end).trim();

/** What an expression would come to if it were put in now. */
export type Peek =
  | { is: 'ok'; text: string; answer: Answer; expr: PadExpr; refs: Record<string, Ref>; /** Uses a linked value or a name, so Space can put it in. */ linked: boolean }
  | { is: 'which'; key: string; name: string; choices: Ref[] }
  | { is: 'replace'; name: string }
  | { is: 'error'; message: string }
  | { is: 'prose' };

export interface Picked {
  /** Chosen sources, by how the name was written. */
  refs?: Record<string, Ref>;
  /** Yes, take this name over from where it was used before. */
  replace?: string;
}

/** The live named results on a page, by name. */
const definers = (tokens: PadToken[]) => {
  const out = new Map<string, PadToken>();
  for (const t of tokens) {
    // One being edited still counts, so what's made from it doesn't flicker.
    const name = t.link ? defines(t.link.src) : undefined;
    if (name) out.set(name, t);
  }
  return out;
};
const defines = (src: string) => /^\s*([^\s:=]+)\s*:=/u.exec(src)?.[1];

/** The names a page defines, and what they're worth. */
export function ownNames(tokens: PadToken[]): Map<string, Held> {
  const out = new Map<string, Held>();
  for (const [name, t] of definers(tokens)) if (t.link!.held) out.set(name, t.link!.held);
  return out;
}

/** Whether using these names, in something called `name`, would lead back to itself. */
function circles(name: string, uses: string[], tokens: PadToken[]): boolean {
  const defs = definers(tokens);
  const seen = new Set<string>();
  const go = (n: string): boolean => {
    if (n === name) return true;
    if (seen.has(n)) return false;
    seen.add(n);
    const t = defs.get(n);
    return !!t?.link?.live && Object.values(t.link.refs).some((r) => r.from === 'note' && go(r.key));
  };
  return uses.some(go);
}

const looksLikeMath = (src: string, known: ReturnType<typeof knownFrom>, live: boolean) => {
  const words = src.match(/[∠A-Za-zΑ-Ωα-ω][A-Za-z0-9Α-Ωα-ω_₀-₉′']*/gu) ?? [];
  // "[see a doctor]" has an a in it, but it's writing. "{v+}" isn't.
  if (!words.length) return false;
  if (words.some(known.isName) && /[-+*/^<>:=()−·×÷]/.test(src)) return !/[A-Za-z]\s+[A-Za-z]{2,}\s+[A-Za-z]/.test(src);
  return live && words.length === 1 && words[0].length === src.length;
};

/** Tries an expression without putting it in. `was` is what it was before being opened up, so what it had taken stays taken. */
export function peek(src: string, live: boolean, page: Page, around: Around, now: number, was?: PadLink, picked: Picked = {}): Peek {
  const refsWas = { ...was?.refs, ...picked.refs };
  const known = knownFrom(around, refsWas);
  let expr: PadExpr;
  try {
    expr = readExpr(src, known);
  } catch (e) {
    if (!(e instanceof PadError)) throw e;
    return e.prose || !looksLikeMath(src, known, live) ? { is: 'prose' } : { is: 'error', message: e.message };
  }
  if (justNumber(expr)) return { is: 'prose' };
  const refs: Record<string, Ref> = {};
  const names = namesIn(expr);
  const others = page.tokens.filter((t) => t.link !== was);
  for (const n of names) {
    if (refs[n.key]) continue;
    const kept = refsWas[n.key];
    const still = kept && (refNow(kept, around) ?? kept);
    if (still) {
      refs[n.key] = still;
      continue;
    }
    const choices = choicesFor(n.name, n.from, around);
    if (choices.length > 1) return { is: 'which', key: n.key, name: n.name, choices };
    // "[a]" with nothing called a is a footnote, or just writing.
    if (!choices.length) return names.length === 1 && !live && expr.body.t === 'name' && !expr.compare && !expr.name ? { is: 'prose' } : { is: 'error', message: n.from && !around.offers.some((o) => o.title.toLowerCase() === n.from!.toLowerCase()) ? `No linked window is called ${n.from}.` : `Nothing linked is called ${n.name}.` };
    refs[n.key] = choices[0];
  }
  if (expr.name) {
    const uses = Object.values(refs).filter((r) => r.from === 'note').map((r) => r.key);
    if (live && circles(expr.name, uses, others)) return { is: 'error', message: `${expr.name} would go round in circles: it’s made from itself.` };
    if (definers(others).has(expr.name) && picked.replace !== expr.name) return { is: 'replace', name: expr.name };
  }
  try {
    const answer = workOut(expr, { get: (key) => refs[key], snaps: was?.snaps ?? {}, now });
    return { is: 'ok', text: answer.text, answer, expr, refs, linked: names.length > 0 };
  } catch (e) {
    return { is: 'error', message: e instanceof Error ? e.message : 'That can’t be worked out.' };
  }
}

const linkFrom = (src: string, live: boolean, p: Extract<Peek, { is: 'ok' }>, now: number): PadLink => ({
  src, live, say: p.text, at: now, refs: p.refs,
  ...(Object.keys(p.answer.snaps).length ? { snaps: p.answer.snaps } : {}),
  ...(p.answer.held ? { held: p.answer.held } : {}),
  ...(p.answer.mark ? { mark: p.answer.mark } : {}),
});

/** What a token shows: the result, or the symbols with the same sign after them. */
const faceOf = (l: PadLink) => (l.flip ? `${l.src.replace(/"/g, '')}${l.mark ? ` ${SIGNS[l.mark]}` : ''}` : l.say);

const swap = (page: Page, t: PadToken, link: PadLink): Page => replaceAt(page.text, page.tokens, t.at, t.text.length, faceOf(link), { name: link.src, mode: 'link', link });

/** Puts a worked-out expression in where it was typed. Returns the page and where the result ends. */
export function putIn(page: Page, span: Span, p: Extract<Peek, { is: 'ok' }>, now: number, was?: PadLink): { page: Page; end: number } {
  const src = srcOf(page.text, span);
  let cur = page;
  // This name was somewhere else before: that one keeps its value and loses the name.
  if (p.expr.name) {
    const old = definers(page.tokens).get(p.expr.name);
    if (old?.link && old.link !== was) cur = { ...page, tokens: page.tokens.map((t) => (t === old ? { ...t, link: { ...t.link!, src: t.link!.src.replace(/^[^=]*:=\s*/, '') } } : t)) };
  }
  // Opened, and closed again as it was: the same result, taken when it was taken.
  const link = was && was.src === src && was.live === span.live && !span.live ? was : linkFrom(src, span.live, p, now);
  const say = faceOf({ ...link, flip: false });
  const next = replaceAt(cur.text, cur.tokens, span.start, span.end - span.start, say, { name: src, mode: 'link', link: { ...link, flip: undefined } });
  return { page: next, end: span.start + say.length };
}

/** A linked value put in at a spot, as if {v} (or [v]) had been typed there. */
export function putOffer(page: Page, at: number, len: number, src: string, offer: PadOffer, live: boolean, around: Around, now: number): { page: Page; end: number } | null {
  const text = page.text.slice(0, at) + (live ? `{${src}}` : `[${src}]`) + page.text.slice(at + len);
  const bare = replaceAt(page.text, page.tokens, at, len, live ? `{${src}}` : `[${src}]`);
  const p = peek(src, live, bare, around, now, undefined, { refs: { [src]: refOf(offer) } });
  return p.is === 'ok' ? putIn({ text, tokens: bare.tokens }, { start: at, end: at + src.length + 2, live, closed: true }, p, now) : null;
}

/** Brings every live result up to date. Returns null when nothing changed. */
export function settle(page: Page, around: { offers: PadOffer[] }, linked: ReadonlySet<string>): Page | null {
  const defs = definers(page.tokens);
  const done = new Map<PadToken, PadLink>();
  const busy = new Set<PadToken>();
  const own = new Map<string, Held>();
  const work = (t: PadToken): PadLink => {
    const l = t.link!;
    if (done.has(t)) return done.get(t)!;
    if (!l.live || t.mode !== 'link') return l;
    busy.add(t);
    const refs: Record<string, Ref> = {};
    const off = new Set<string>();
    let bad: string | undefined;
    for (const [key, r] of Object.entries(l.refs)) {
      refs[key] = r;
      if (r.from === 'note') {
        const d = defs.get(r.key);
        if (!d) off.add('note');
        else if (busy.has(d)) bad = `${r.key} goes round in circles.`;
        else {
          const dl = work(d);
          if (dl.held) refs[key] = { ...r, value: dl.held.v, held: dl.held };
          else bad = `${r.key} can’t be worked out right now.`;
        }
      } else {
        const now = refNow(r, { offers: around.offers, own });
        if (now) refs[key] = now;
        else if (!linked.has(r.from)) off.add(r.from);
      }
    }
    busy.delete(t);
    let next: PadLink;
    if (off.size) next = { ...l, refs, off: [...off], bad: undefined };
    else {
      try {
        if (bad) throw new PadError(bad);
        const expr = readExpr(l.src, knownFrom({ offers: around.offers, own }, refs));
        const a = workOut(expr, { get: (key) => refs[key] ?? missing(key), snaps: l.snaps ?? {}, now: l.at });
        next = { ...l, refs, say: a.text, held: a.held, mark: a.mark, off: undefined, bad: undefined, ...(Object.keys(a.snaps).length ? { snaps: a.snaps } : {}) };
      } catch (e) {
        next = { ...l, refs, say: `⚠ ${brief(e)}`, held: undefined, mark: undefined, off: undefined, bad: e instanceof Error ? e.message : '' };
      }
    }
    if (JSON.stringify(next) === JSON.stringify(l)) next = l;
    done.set(t, next);
    return next;
  };
  let cur = page;
  let changed = false;
  for (const t of [...page.tokens].sort((a, b) => b.at - a.at)) {
    if (!t.link || t.mode !== 'link') continue;
    const l = work(t);
    if (l === t.link) continue;
    cur = swap(cur, t, l);
    changed = true;
  }
  return changed ? cur : null;
}
const missing = (key: string): never => {
  throw new PadError(`Nothing linked is called ${key}.`);
};

/** Shows the symbols, or the result again. */
export const flip = (page: Page, t: PadToken): Page => swap(page, t, { ...t.link!, flip: t.link!.flip ? undefined : true });

/** Turns a result back into what was typed, to edit. */
export function open(page: Page, t: PadToken): Page {
  const l = t.link!;
  return replaceAt(page.text, page.tokens, t.at, t.text.length, l.live ? `{${l.src}}` : `[${l.src}]`, { name: l.src, mode: 'draft', link: l });
}
/** Closes it as it was. */
export const shut = (page: Page, t: PadToken): Page => swap(page, t, { ...t.link!, flip: undefined });

/** Stops a live result where it is. */
export const freeze = (page: Page, t: PadToken, now: number): Page => swap(page, t, { ...t.link!, live: false, at: now, flip: undefined, off: undefined, bad: undefined });

/** Takes every frozen part again, now. Null when it can't be worked out. */
export function recapture(page: Page, t: PadToken, around: Around, now: number): Page | null {
  const l = t.link!;
  const p = peek(l.src, l.live, page, around, now, { ...l, snaps: undefined }, { replace: defines(l.src) });
  return p.is === 'ok' ? swap(page, t, linkFrom(l.src, l.live, p, now)) : null;
}
/** A frozen result that follows from now on. */
export function thaw(page: Page, t: PadToken, around: Around, now: number): Page | null {
  const l = t.link!;
  const p = peek(l.src, true, page, around, now, l, { replace: defines(l.src) });
  return p.is === 'ok' ? swap(page, t, linkFrom(l.src, true, p, now)) : null;
}

/** A source that's gone, and windows linked now that share the same symbol. */
export interface Rejoin {
  gone: Ref;
  choices: Ref[];
}
export function rejoins(tokens: PadToken[], around: Around): Rejoin | null {
  for (const t of tokens) {
    if (t.mode !== 'link' || !t.link?.off) continue;
    for (const r of Object.values(t.link.refs)) {
      if (r.from === 'note' || !t.link.off.includes(r.from)) continue;
      const choices = choicesFor(r.symbol, undefined, { offers: around.offers, own: new Map() });
      if (choices.length) return { gone: r, choices };
    }
  }
  return null;
}
const isGone = (r: Ref, gone: Ref) => r.from === gone.from && r.key === gone.key && r.symbol === gone.symbol;

/** Points everything that used the lost value at a new one. settle() then works it out. */
export const rejoin = (page: Page, gone: Ref, to: Ref): Page => ({
  ...page,
  tokens: page.tokens.map((t) => (t.link?.off && Object.values(t.link.refs).some((r) => isGone(r, gone)) ? { ...t, link: { ...t.link, refs: Object.fromEntries(Object.entries(t.link.refs).map(([k, r]) => [k, isGone(r, gone) ? to : r])) } } : t)),
});

/** Leaves the last value there as plain writing. */
export const letGo = (page: Page, gone: Ref): Page => {
  let cur = page;
  for (const t of [...page.tokens].sort((a, b) => b.at - a.at)) {
    if (!t.link?.off || !Object.values(t.link.refs).some((r) => isGone(r, gone))) continue;
    cur = replaceAt(cur.text, cur.tokens, t.at, t.text.length, t.link.say);
  }
  return cur;
};

/** Every finished expression in a stretch of the page (something just pasted) that can go in without asking anything. */
export function readyIn(page: Page, from: number, to: number, around: Around, now: number): Span[] {
  return spansIn(page.text, page.tokens, from, to).filter((s) => {
    const p = s.closed ? peek(srcOf(page.text, s), s.live, page, around, now) : null;
    return p?.is === 'ok' && p.linked;
  });
}
/** Puts them all in, in order, so a name can be used right after it's made. */
export function putAll(page: Page, spans: Span[], around: Around, now: number): Page {
  let cur = page;
  let moved = 0;
  for (const s of spans) {
    const span = { ...s, start: s.start + moved, end: s.end + moved };
    const p = peek(srcOf(cur.text, span), s.live, cur, { offers: around.offers, own: ownNames(cur.tokens) }, now);
    if (p.is !== 'ok') continue;
    const next = putIn(cur, span, p, now).page;
    moved += next.text.length - cur.text.length;
    cur = next;
  }
  return cur;
}

/** The page as it was typed, brackets and all: what tells a real edit from a live number moving. */
export function asTyped(page: Page): string {
  let out = page.text;
  for (const t of [...validTokens(page.text, page.tokens)].sort((a, b) => b.at - a.at)) {
    if (!t.link) continue;
    const l = t.link;
    out = out.slice(0, t.at) + (l.live ? `{${l.src}}` : `[${l.src}]@${l.at}`) + (l.snaps ? Object.values(l.snaps).map((s) => `@${s.at}`).join('') : '') + out.slice(t.at + t.text.length);
  }
  return out;
}

/** A page's results at full precision and without their signs, for the values it shares. */
export function forSharing(page: Page): string {
  let out = page.text;
  for (const t of [...validTokens(page.text, page.tokens)].sort((a, b) => b.at - a.at)) {
    if (t.mode !== 'link' || !t.link) continue;
    const h = t.link.held;
    const w = h && written(h);
    out = out.slice(0, t.at) + (w ? `${Number(w.n.toPrecision(12))}${w.unit ? ` ${w.unit}` : ''}` : '') + out.slice(t.at + t.text.length);
  }
  return out;
}

/** The windows a result was worked out from, through this note's own names too. */
export function comesFrom(l: PadLink, tokens: PadToken[], seen = new Set<string>()): string[] {
  const defs = definers(tokens);
  return [...new Set(Object.values(l.refs).flatMap((r) => {
    if (r.from !== 'note') return [r.from];
    if (seen.has(r.key)) return [];
    seen.add(r.key);
    const d = defs.get(r.key);
    return d?.link ? comesFrom(d.link, tokens, seen) : [];
  }))];
}

/**
 * A page from before the brackets. Its numbers standing for names become links,
 * and so do the letters that were lit up, still showing as letters.
 */
export function upgrade(page: Page, offers: PadOffer[], now: number): Page {
  const names = linkedNames(offers);
  const around: Around = { offers, own: new Map() };
  let cur: Page = { text: page.text, tokens: page.tokens.filter((t) => t.mode === 'link' || t.mode === 'draft') };
  for (const p of padPieces(page.text, page.tokens, names).reverse()) {
    if (p.kind === 'link' || p.kind === 'draft' || p.kind === 'once') continue;
    if (p.kind === 'faded') {
      const symbol = p.name!;
      if (page.tokens.find((t) => t.at === p.at)?.kept) continue;
      const link: PadLink = { src: symbol, live: true, say: p.text, at: now, off: ['?'], refs: { [symbol]: { from: '?', key: symbol, title: 'a window that’s gone', symbol, label: symbol, value: Number.parseFloat(p.text.replace('−', '-')) } } };
      cur = { ...cur, tokens: validTokens(cur.text, [...cur.tokens, { at: p.at, text: p.text, name: symbol, mode: 'link', link }]) };
    } else if (p.offer) {
      const symbol = p.offer.symbol!;
      const got = putOffer(cur, p.at, p.text.length, symbol, p.offer, true, around, now);
      if (!got) continue;
      const t = got.page.tokens.find((x) => x.at === p.at)!;
      cur = p.kind === 'value' ? got.page : flip(got.page, t);
    }
  }
  return cur;
}

export type { Held, Ref, Snap };
