import { splitLinked, type NamedOffer, type Piece } from './linkedNames';

/**
 * Spots on a scratchpad where a linked name is showing as its number.
 *
 * A linked name ("A") is found by name, so it needs nothing stored. But a name
 * turned into its number, by a click ('value', still live) or because its
 * window was unlinked ('faded', the last number it had), can't be found in the
 * text by name any more, so the pad keeps a token for it: where it is, what
 * it says, and the name it stands for. Tokens move with typing around them
 * and are dropped if the typing lands inside one.
 */
export interface PadToken {
  at: number;
  /** The text the token covers, like "504 cm²"; a token whose text no longer matches is dropped. */
  text: string;
  name: string;
  /** 'once' is a calculator's answer that just went in, lit up for a moment. The page never keeps one of these. */
  mode: 'value' | 'faded' | 'once';
  /** Faded only: the student chose to keep this number when the name was linked again. */
  kept?: boolean;
}

/** Tokens after the text changed from prev to next: kept and moved when the change is outside them, dropped when it's inside. */
export function shiftTokens(prev: string, next: string, tokens: PadToken[]): PadToken[] {
  if (prev === next || !tokens.length) return tokens;
  let s = 0;
  while (s < prev.length && s < next.length && prev[s] === next[s]) s++;
  let e = 0;
  while (e < prev.length - s && e < next.length - s && prev[prev.length - 1 - e] === next[next.length - 1 - e]) e++;
  const oldEnd = prev.length - e;
  const delta = next.length - prev.length;
  return validTokens(
    next,
    tokens.flatMap((t) => {
      if (t.at + t.text.length <= s) return [t];
      if (t.at >= oldEnd) return [{ ...t, at: t.at + delta }];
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
  kind?: 'value' | 'faded' | 'once';
  name?: string;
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
    out.push({ text: t.text, kind: t.mode, name: t.name, at: t.at, offer: t.mode === 'value' ? names.get(t.name) : undefined });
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
