import { splitLinked, type NamedOffer, type Piece } from './linkedNames';
import type { Held, Mark, PadFn, Ref, Snap } from './pad/work';

/**
 * Spots on a scratchpad that stand for something worked out: [v] frozen, {v}
 * live. The page's text has the result itself ("980 m/s"), so saving, printing
 * and searching just read text. The token remembers where that result is and
 * what's behind it. Tokens move with typing around them, and are dropped if
 * the typing lands inside one, except a 'draft': an expression opened up again
 * to edit, which grows and shrinks with the typing.
 *
 * 'value' and 'faded' are from before the brackets (a name's number, live or
 * left from an unlinked window). pad/page.ts turns them into links on opening.
 */
export interface PadLink {
  /** What was typed between the brackets: "v" for {v}, "start=[v]" for <start=[v]>. */
  src: string;
  /** { } or [ ]. For a definition, whether it follows anything. */
  live: boolean;
  /**
   * It defines a name. The id is what everything using it holds on to: two
   * definitions can share a name, and a name can change.
   */
  def?: PadDefined;
  /** The result, as it's written. */
  say: string;
  /** Showing the symbols instead of the result. */
  flip?: boolean;
  /** When it was put in, or last recaptured. */
  at: number;
  /** Where each name comes from, by how it was written. */
  refs: Record<string, Ref>;
  /** What each [ ] inside it was worth when it was taken. */
  snaps?: Record<string, Snap>;
  /** What it came to. When it can't be worked out any more, the last thing it did. */
  held?: Held;
  mark?: Mark;
  /** Windows it needs that aren't linked any more. It keeps its last value. */
  off?: string[];
  /** Why it can't be worked out right now. */
  bad?: string;
}

export interface PadDefined {
  id: string;
  name: string;
  /** <x>: no value yet. */
  slot?: boolean;
  fn?: PadFn;
  /** A slider's ends and step, in base units like `held`. */
  range?: { min: number; max: number; step: number };
  /** From the old spelling, [start:=v], which shows only its value. */
  quiet?: boolean;
}

export interface PadToken {
  at: number;
  /** The text the token covers, like "504 cm²"; a token whose text no longer matches is dropped. */
  text: string;
  name: string;
  /** 'once' is a calculator's answer that just went in, lit up for a moment. The page never keeps one of these. */
  mode: 'link' | 'draft' | 'value' | 'faded' | 'once';
  /** What a 'link' or 'draft' stands for. */
  link?: PadLink;
  /** Faded only: the student chose to keep this number when the name was linked again. */
  kept?: boolean;
}

/** Tokens after the text changed from prev to next: kept and moved when the change is outside them, dropped when it's inside. */
export function shiftTokens(prev: string, next: string, tokens: PadToken[], caret?: number): PadToken[] {
  if (prev === next || !tokens.length) return tokens;
  let s = 0;
  let e = 0;
  // What's after the caret didn't change. It settles which 4 is new in "4490", so a number typed right before a result doesn't read as typed inside it.
  if (caret !== undefined && caret <= next.length && next.length - caret <= prev.length && prev.endsWith(next.slice(caret))) e = next.length - caret;
  while (s < prev.length - e && s < next.length - e && prev[s] === next[s]) s++;
  while (e < prev.length - s && e < next.length - s && prev[prev.length - 1 - e] === next[next.length - 1 - e]) e++;
  const oldEnd = prev.length - e;
  const delta = next.length - prev.length;
  return validTokens(
    next,
    tokens.flatMap((t) => {
      if (t.at + t.text.length <= s) return [t];
      if (t.at >= oldEnd) return [{ ...t, at: t.at + delta }];
      if (t.mode === 'draft' && s >= t.at && oldEnd <= t.at + t.text.length) return [{ ...t, text: next.slice(t.at, t.at + t.text.length + delta) }];
      return [];
    }),
  );
}

/** Only tokens that still match the text, in order, never overlapping. */
export function validTokens(text: string, tokens: PadToken[]): PadToken[] {
  const out: PadToken[] = [];
  for (const t of [...tokens].sort((a, b) => a.at - b.at)) {
    if (t.at < 0 || text.slice(t.at, t.at + t.text.length) !== t.text) continue;
    if (out.length && out[out.length - 1].at + out[out.length - 1].text.length > t.at) continue;
    out.push(t);
  }
  return out;
}

/** Replaces text[at, at+len) with insert, moving the tokens after it; `token` marks the inserted text. */
export function replaceAt(text: string, tokens: PadToken[], at: number, len: number, insert: string, token?: Omit<PadToken, 'at' | 'text'>): { text: string; tokens: PadToken[] } {
  const next = text.slice(0, at) + insert + text.slice(at + len);
  const delta = insert.length - len;
  const moved = tokens.flatMap((t) => (t.at + t.text.length <= at ? [t] : t.at >= at + len ? [{ ...t, at: t.at + delta }] : []));
  if (token) moved.push({ ...token, at, text: insert });
  return { text: next, tokens: validTokens(next, moved) };
}

export interface PadPiece extends Piece {
  /** A number standing for a name: live ('value'), or left from a window that was unlinked ('faded'). */
  kind?: PadToken['mode'];
  name?: string;
  link?: PadLink;
  /** Where the piece starts in the text. */
  at: number;
}

/** The pad's text in pieces: tokens first, and linked names found in the text between them. */
export function padPieces(text: string, tokens: PadToken[], names: Map<string, NamedOffer>): PadPiece[] {
  const out: PadPiece[] = [];
  let at = 0;
  const gap = (end: number) => {
    let pos = at;
    for (const p of splitLinked(text.slice(at, end), names)) {
      out.push({ ...p, at: pos });
      pos += p.text.length;
    }
  };
  for (const t of validTokens(text, tokens)) {
    if (t.at > at) gap(t.at);
    out.push({ text: t.text, kind: t.mode, name: t.name, link: t.link, at: t.at, offer: t.mode === 'value' ? names.get(t.name) : undefined });
    at = t.at + t.text.length;
  }
  if (at < text.length) gap(text.length);
  return out;
}

/**
 * A linked window went away: every name it gave (and every live number from
 * it) turns into the last number it had, faded.
 */
export function fadeFrom(text: string, tokens: PadToken[], pieces: PadPiece[], gone: (o: NamedOffer) => boolean, shown: (o: NamedOffer) => string): { text: string; tokens: PadToken[] } | null {
  let cur = { text, tokens };
  let changed = false;
  // From the end, so earlier positions stay right.
  for (const p of [...pieces].sort((a, b) => b.at - a.at)) {
    if (!p.offer || !gone(p.offer) || p.kind === 'faded' || p.kind === 'once') continue;
    const name = p.kind === 'value' ? p.name! : p.offer.symbol ?? p.text;
    cur = replaceAt(cur.text, cur.tokens, p.at, p.text.length, shown(p.offer), { name, mode: 'faded' });
    changed = true;
  }
  return changed ? cur : null;
}
