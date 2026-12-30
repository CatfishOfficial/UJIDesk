import type { NamedOffer } from '../linkedNames';
import type { Known } from './expr';
import type { Held, PadFn, Ref } from './work';

/**
 * Which linked value a name on the page means. "v" is a letter some window
 * shares, "Waves.v" says which window, "frequency" goes by its label, and
 * "start" can be a name this note gave something (<start=[v]>).
 */

/** A name defined on the page. Two can share a name, never an id. */
export interface Def {
  id: string;
  name: string;
  /** Where it is in the text. */
  at: number;
  held?: Held;
  /** Its value as the page shows it. */
  say: string;
  slot?: boolean;
  fn?: PadFn;
}

/** What a page can use: linked values, and the names it defines itself. */
export interface Around {
  offers: PadOffer[];
  /** Names defined on the page, top to bottom. */
  own: Def[];
  /** Where the asking is done from: a name means the closest definition above. */
  at?: number;
  /** The way round, if the definition with this id following that value would make a circle through other windows. */
  loop?: (r: Ref, id: string) => string | null;
}

export interface PadOffer extends NamedOffer {
  /** Its formula, like "v = f·λ", when the window has one. */
  formula?: string;
}

const SUBS = '₀₁₂₃₄₅₆₇₈₉';
const SUB_LETTERS: Record<string, string> = { 'ₐ': 'a', 'ₑ': 'e', 'ₒ': 'o', 'ₓ': 'x', 'ₕ': 'h', 'ₖ': 'k', 'ₗ': 'l', 'ₘ': 'm', 'ₙ': 'n', 'ₚ': 'p', 'ₛ': 's', 'ₜ': 't', 'ᵢ': 'i', 'ᵣ': 'r' };
/** v₀, v_0 and v0 are the same letter however they're typed. */
export const typed = (name: string) => [...name.replace(/_/g, '').replace(/'/g, '′')].map((c) => (SUBS.includes(c) ? String(SUBS.indexOf(c)) : SUB_LETTERS[c] ?? c)).join('');

/** "Speed v" is "Speed": what a value is, for under its letter. */
export const whatIs = (r: Pick<Ref, 'label' | 'symbol'>) => (r.label.endsWith(` ${r.symbol}`) ? r.label.slice(0, -r.symbol.length - 1) : r.label === r.symbol ? '' : r.label).trim();

/** "Wave speed v" without its letter: "wave speed". */
export const labelWords = (o: Pick<NamedOffer, 'label' | 'symbol'>) => {
  const l = o.label.trim();
  return (o.symbol && l.endsWith(` ${o.symbol}`) ? l.slice(0, -o.symbol.length - 1) : l).trim().toLowerCase();
};

export const refOf = (o: PadOffer): Ref => ({ from: o.from, key: o.key, title: o.title, symbol: o.symbol ?? o.label, label: o.label, value: o.value, ...(o.unit ? { unit: o.unit } : {}), ...(o.shown ? { shown: o.shown } : {}), ...(o.formula ? { formula: o.formula } : {}) });

/** One value per window: a letter it lists twice means the first. */
const perWindow = (list: PadOffer[]) => list.filter((o, i) => list.findIndex((p) => p.from === o.from) === i);

export const refOfDef = (d: Def): Ref => ({ from: 'note', key: d.id, title: 'this note', symbol: d.name, label: d.name, value: d.held?.v ?? NaN, ...(d.held ? { held: d.held } : {}), ...(d.slot ? { slot: true } : {}), ...(d.fn ? { fn: d.fn } : {}) });
/** The page's own definitions of a name, closest above first, then the ones below. */
export function defsOf(name: string, around: Around): Def[] {
  const all = around.own.filter((d) => d.name === name);
  const mine = all.length ? all : around.own.filter((d) => typed(d.name) === typed(name));
  const above = mine.filter((d) => around.at === undefined || d.at < around.at);
  return [...above].reverse().concat(mine.filter((d) => !above.includes(d)));
}
/** Everything else a name could have meant, for changing it: the page's own, then the windows'. */
export const allFor = (name: string, around: Around): Ref[] => [...defsOf(name, around).map(refOfDef), ...linkedFor(name, undefined, around)];

/** Every value a name could mean. More than one means asking. */
export function choicesFor(name: string, from: string | undefined, around: Around): Ref[] {
  const own = from ? [] : defsOf(name, around);
  if (own.length && (around.at === undefined || own[0].at < around.at)) return [refOfDef(own[0])];
  const linked = linkedFor(name, from, around);
  return linked.length ? linked : own.slice(0, 1).map(refOfDef);
}

/** The linked values a name could mean. */
export function linkedFor(name: string, from: string | undefined, around: Pick<Around, 'offers'>): Ref[] {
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
  isName: (w) => (w in refs && !refs[w].fn) || choicesFor(w, undefined, around).some((r) => !r.fn),
  isFn: (w) => (w in refs ? !!refs[w].fn : choicesFor(w, undefined, around).some((r) => !!r.fn)),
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
    const d = around.own.find((x) => x.id === r.key);
    return d ? refOfDef(d) : null;
  }
  const mine = around.offers.filter((o) => o.from === r.from && Number.isFinite(o.value));
  const o = mine.find((x) => x.key === r.key && (x.symbol ?? x.label) === r.symbol) ?? mine.find((x) => x.symbol && x.symbol === r.symbol);
  return o ? refOf(o) : null;
}
