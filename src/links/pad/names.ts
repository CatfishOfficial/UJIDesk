import type { NamedOffer } from '../linkedNames';
import type { Known } from './expr';
import type { Held, Ref } from './work';

/**
 * Which linked value a name on the page means. "v" is a letter some window
 * shares, "Waves.v" says which window, "frequency" goes by its label, and
 * "start" can be a name this note gave something ([start:=v]).
 */

/** What a page can use: linked values, and the names it defines itself. */
export interface Around {
  offers: PadOffer[];
  /** Names defined on the page, with what they're worth now. */
  own: Map<string, Held>;
}

export interface PadOffer extends NamedOffer {
  /** Its formula, like "v = f·λ", when the window has one. */
  formula?: string;
}

const SUBS = '₀₁₂₃₄₅₆₇₈₉';
const SUB_LETTERS: Record<string, string> = { 'ₐ': 'a', 'ₑ': 'e', 'ₒ': 'o', 'ₓ': 'x', 'ₕ': 'h', 'ₖ': 'k', 'ₗ': 'l', 'ₘ': 'm', 'ₙ': 'n', 'ₚ': 'p', 'ₛ': 's', 'ₜ': 't', 'ᵢ': 'i', 'ᵣ': 'r' };
/** v₀, v_0 and v0 are the same letter however they're typed. */
export const typed = (name: string) => [...name.replace(/_/g, '').replace(/'/g, '′')].map((c) => (SUBS.includes(c) ? String(SUBS.indexOf(c)) : SUB_LETTERS[c] ?? c)).join('');

/** "Wave speed v" without its letter: "wave speed". */
export const labelWords = (o: Pick<NamedOffer, 'label' | 'symbol'>) => {
  const l = o.label.trim();
  return (o.symbol && l.endsWith(` ${o.symbol}`) ? l.slice(0, -o.symbol.length - 1) : l).trim().toLowerCase();
};

export const refOf = (o: PadOffer): Ref => ({ from: o.from, key: o.key, title: o.title, symbol: o.symbol ?? o.label, label: o.label, value: o.value, ...(o.unit ? { unit: o.unit } : {}), ...(o.shown ? { shown: o.shown } : {}), ...(o.formula ? { formula: o.formula } : {}) });

/** One value per window: a letter it lists twice means the first. */
const perWindow = (list: PadOffer[]) => list.filter((o, i) => list.findIndex((p) => p.from === o.from) === i);

/** Every value a name could mean. More than one means asking. */
export function choicesFor(name: string, from: string | undefined, around: Around): Ref[] {
  if (!from) {
    const held = around.own.get(name);
    if (held) return [{ from: 'note', key: name, title: 'this note', symbol: name, label: name, value: held.v, held }];
  }
  const offers = around.offers.filter((o) => Number.isFinite(o.value) && (!from || o.title.toLowerCase() === from.toLowerCase()));
  const word = name.toLowerCase();
  const tries: ((o: PadOffer) => boolean)[] = [
    (o) => o.symbol === name,
    (o) => !!o.symbol && typed(o.symbol) === typed(name),
    // ∠B can be typed as B.
    (o) => !!o.symbol && /^m?∠/.test(o.symbol) && o.symbol.replace(/^m?∠/, '') === name,
    (o) => o.label.toLowerCase() === word || labelWords(o) === word,
    (o) => word.length > 3 && labelWords(o).split(/\s+/).includes(word),
  ];
  for (const fits of tries) {
    const hits = perWindow(offers.filter(fits));
    if (hits.length) return hits.map(refOf);
  }
  return [];
}

export const knownFrom = (around: Around, refs: Record<string, Ref> = {}): Known => ({
  isName: (w) => w in refs || choicesFor(w, undefined, around).length > 0,
  sources: [...new Set([...around.offers.map((o) => o.title), ...Object.values(refs).map((r) => r.title)])].filter(Boolean),
});

/** How to write a linked value in brackets so it means that one: "v", or "Waves.v" when two windows have a v. */
export function writeName(o: PadOffer, around: Around): string {
  const plain = o.symbol && /^∠?[A-Za-zΑ-Ωα-ω][A-Za-z0-9Α-Ωα-ω_₀-₉ₐₑₒₓₕₖₗₘₙₚₛₜᵢᵣ′']*$/u.test(o.symbol) && !/^(?:e|pi|π)$/.test(o.symbol) ? o.symbol : null;
  const short = plain ?? `"${o.label}"`;
  if (plain && choicesFor(plain, undefined, around).length === 1 && choicesFor(plain, undefined, around)[0].from === o.from) return short;
  if (!plain && /^(?:e|pi|π)$/.test(o.symbol ?? '')) return `${o.title}.${o.symbol}`;
  return choicesFor(o.label, undefined, around).length === 1 && !plain ? short : `${o.title}.${short}`;
}

/** The value a remembered link has now, from the same window. Null when the window isn't sharing it. */
export function refNow(r: Ref, around: Around): Ref | null {
  if (r.from === 'note') {
    const held = around.own.get(r.key);
    return held ? { ...r, value: held.v, held } : null;
  }
  const mine = around.offers.filter((o) => o.from === r.from && Number.isFinite(o.value));
  const o = mine.find((x) => x.key === r.key && (x.symbol ?? x.label) === r.symbol) ?? mine.find((x) => x.symbol && x.symbol === r.symbol);
  return o ? refOf(o) : null;
}
