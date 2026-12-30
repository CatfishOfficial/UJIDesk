import type { Quantity } from './types';

/**
 * Names from linked windows, used right inside a calculation: type "∠B + 10"
 * in a Calculator linked to Triangle angles and ∠B is that solver's angle,
 * live. A name counts as linked when it matches the symbol of a value a linked
 * window shares; it's worked out again from the feed every time, so nothing
 * goes stale and nothing is stored but the text.
 */

/** A value offered by a linked window, with where it came from. */
export interface NamedOffer extends Quantity {
  from: string;
  title: string;
}

/** Characters a name can be made of: letters, Greek, ∠, primes, subscripts. */
const NAME_CHAR = /[A-Za-zΑ-Ωα-ω∠′'₀-₉ₐₑₒₓₕₖₗₘₙₚₛₜ]/;
const NAME_RUN = /[A-Za-zΑ-Ωα-ω∠′'₀-₉ₐₑₒₓₕₖₗₘₙₚₛₜ]+/g;

/** What the calculator already knows. A linked value can't take these names. */
const BUILT_IN = ['sqrt', 'cbrt', 'floor', 'ipart', 'fpart', 'asin', 'acos', 'atan', 'abs', 'sin', 'cos', 'tan', 'ln', 'log', 'pi', 'π', 'e', 'x'];

export const isNameChar = (c: string | undefined) => !!c && NAME_CHAR.test(c);

/** A calculator's answer: "ans" puts the number in once, and nothing stays tied to it (ans.ts). */
export const isOnce = (q: Pick<Quantity, 'symbol'>) => q.symbol === 'ans';
/** The answer as the calculator shows it, with a minus a box can read. */
export const ansText = (value: number) => String(Number(value.toPrecision(10))).replace('e+', 'e');

/**
 * The names linked windows offer, first window first when two share a name.
 * `once` lets "ans" in too, for suggesting it.
 */
export function linkedNames(offers: NamedOffer[], once = false): Map<string, NamedOffer> {
  const out = new Map<string, NamedOffer>();
  for (const o of offers) {
    const n = o.symbol?.trim();
    if (!n || !Number.isFinite(o.value) || ![...n].every(isNameChar) || (isOnce(o) && !once)) continue;
    if (BUILT_IN.includes(n) || (n.length > 1 && BUILT_IN.includes(n.toLowerCase()))) continue;
    if (!out.has(n)) out.set(n, o);
  }
  return out;
}

const SUBSCRIPT: Record<string, string> = { '₀': '0', '₁': '1', '₂': '2', '₃': '3', '₄': '4', '₅': '5', '₆': '6', '₇': '7', '₈': '8', '₉': '9', 'ₓ': 'x', 'ᵢ': 'i', 'ₙ': 'n', 'ₖ': 'k' };
/** Letters the graph keeps for itself: what it plots against, and its own constants. */
const GRAPH_OWN = new Set(['x', 'y', 'r', 'θ', 't', 'π', 'τ', 'e']);

/**
 * Linked values by the name the graph would read them as: one letter and
 * an optional subscript (v₀ is v_0, vₓ is v_x). Names the graph can't hold
 * as one letter (KE, m∠A) and its own letters are left out.
 */
export function graphNames(offers: NamedOffer[]): Map<string, NamedOffer> {
  const out = new Map<string, NamedOffer>();
  for (const o of offers) {
    const raw = o.symbol?.trim();
    if (!raw || !Number.isFinite(o.value)) continue;
    const name = raw.replace(/[₀₁₂₃₄₅₆₇₈₉ₓᵢₙₖ]+/g, (m) => `_${[...m].map((c) => SUBSCRIPT[c]).join('')}`);
    if (!/^[A-Za-zα-ωΑ-Ω](?:_[A-Za-z0-9]+)?$/.test(name) || GRAPH_OWN.has(name)) continue;
    if (!out.has(name)) out.set(name, o);
  }
  return out;
}

/** Names as a keyboard types them (v0, v_0, vx) turned into the ones linked windows use (v₀, vₓ). */
export function typedNames(expr: string, names: Map<string, NamedOffer>): string {
  let out = expr;
  for (const n of names.keys()) {
    const m = /^([A-Za-zα-ω]+)([₀₁₂₃₄₅₆₇₈₉ₓᵢₙₖ]+)$/.exec(n);
    if (!m) continue;
    const sub = [...m[2]].map((c) => SUBSCRIPT[c]).join('');
    out = out.replace(new RegExp(`(?<![A-Za-zα-ω])${m[1]}_?${sub}(?![A-Za-z0-9])`, 'g'), n);
  }
  return out;
}

export interface Piece {
  text: string;
  offer?: NamedOffer;
}

/**
 * One run of letters, split into linked names and the calculator's own words.
 * Glued names work too ("ab", "2πr"), but only when every part is known:
 * otherwise the run is left alone, so "cos" is never read as c·o·s.
 */
function splitRun(run: string, names: Map<string, NamedOffer>): Piece[] {
  const whole = names.get(run) ?? (run.startsWith('m∠') ? names.get(run.slice(1)) : undefined);
  if (whole) return [{ text: run, offer: whole }];
  const words = [...[...names.keys()].map((n) => ({ n, linked: true })), ...BUILT_IN.map((n) => ({ n, linked: false }))].sort((a, b) => b.n.length - a.n.length);
  const out: Piece[] = [];
  let i = 0;
  let any = false;
  outer: while (i < run.length) {
    for (const w of words) {
      const here = w.linked ? run.startsWith(w.n, i) : run.toLowerCase().startsWith(w.n, i);
      if (!here) continue;
      const text = run.slice(i, i + w.n.length);
      if (w.linked) {
        any = true;
        out.push({ text, offer: names.get(w.n) });
      } else if (out.length && !out[out.length - 1].offer) out[out.length - 1].text += text;
      else out.push({ text });
      i += w.n.length;
      continue outer;
    }
    return [{ text: run }];
  }
  return any ? out : [{ text: run }];
}

/** The expression in pieces: plain text, and the linked names in it. */
export function splitLinked(expr: string, names: Map<string, NamedOffer>): Piece[] {
  const out: Piece[] = [];
  const push = (p: Piece) => {
    const last = out[out.length - 1];
    if (!p.offer && last && !last.offer) last.text += p.text;
    else out.push({ ...p });
  };
  let at = 0;
  for (const m of expr.matchAll(NAME_RUN)) {
    if (m.index! > at) push({ text: expr.slice(at, m.index) });
    for (const p of splitRun(m[0], names)) push(p);
    at = m.index! + m[0].length;
  }
  if (at < expr.length) push({ text: expr.slice(at) });
  return out;
}

const ANGLE_DEG = new Set(['°', 'deg', 'degrees']);

/** A linked value as the calculator should use it: degrees and radians follow the DEG/RAD switch. */
export function linkedValue(q: Pick<Quantity, 'value' | 'unit'>, angle: 'deg' | 'rad'): number {
  if (q.unit && ANGLE_DEG.has(q.unit) && angle === 'rad') return (q.value * Math.PI) / 180;
  if (q.unit === 'rad' && angle === 'deg') return (q.value * 180) / Math.PI;
  return q.value;
}

/** The expression with each linked name swapped for its current value, ready for the calculator. */
export function substituteLinked(expr: string, names: Map<string, NamedOffer>, angle: 'deg' | 'rad'): string {
  if (!names.size) return expr;
  return splitLinked(expr, names)
    .map((p) => (p.offer ? `(${String(linkedValue(p.offer, angle))})` : p.text))
    .join('');
}

/** The first name in the expression that nothing knows: not the calculator, not a linked window. */
export function unknownName(expr: string, names: Map<string, NamedOffer>): string | null {
  for (const m of expr.matchAll(NAME_RUN)) {
    const pieces = splitRun(m[0], names);
    if (pieces.some((p) => p.offer)) continue;
    const lower = m[0].toLowerCase();
    // The calculator's own words, glued or not ("2pi", "sinx").
    const known = (s: string): boolean => !s || BUILT_IN.some((w) => s.startsWith(w) && known(s.slice(w.length)));
    if (!known(lower)) return m[0];
  }
  return null;
}

/** The name being typed just before the caret, and where it starts. */
export function wordAt(expr: string, caret: number): { word: string; start: number } | null {
  const m = /[A-Za-zΑ-Ωα-ω∠′'₀-₉ₐₑₒₓₕₖₗₘₙₚₛₜ]+$/.exec(expr.slice(0, caret));
  return m ? { word: m[0], start: m.index } : null;
}

export interface Suggestion {
  name: string;
  offer: NamedOffer;
}

/**
 * Linked values that fit what's being typed: "b" or "B" finds ∠B, "ang"
 * finds every angle, "v" finds v and v₀. Nothing when the word is already a
 * whole name and no longer name starts with it.
 */
export function suggestNames(word: string, names: Map<string, NamedOffer>, max = 5): Suggestion[] {
  const w = word.replace(/^m?∠/, '').toLowerCase();
  const all = !w && /∠$/.test(word);
  if (!w && !all) return [];
  const scored: (Suggestion & { score: number })[] = [];
  for (const [name, offer] of names) {
    const base = name.replace(/^∠/, '').toLowerCase();
    let score = -1;
    if (all) score = 1;
    else if (base === w) score = 0;
    else if (base.startsWith(w)) score = 1;
    else if (w.length >= 2 && offer.label.toLowerCase().split(/[\s,()]+/).some((part) => part.startsWith(w))) score = 2;
    else if (w.length >= 2 && offer.key.toLowerCase().startsWith(w)) score = 3;
    if (score >= 0) scored.push({ name, offer, score });
  }
  scored.sort((a, b) => a.score - b.score || a.name.length - b.name.length || a.name.localeCompare(b.name));
  // Typed a whole name already: only longer names are worth offering (v → v₀), not the same letter in another case.
  // "ans" still has to be put in.
  const exact = scored.some((x) => x.name === word && !isOnce(x.offer));
  const rest = exact ? scored.filter((x) => x.name !== word && x.name.replace(/^∠/, '').toLowerCase() !== w) : scored;
  if (exact && !rest.length) return [];
  return (exact ? scored.filter((x) => x.name === word || rest.includes(x)) : scored)
    .slice(0, max).map(({ name, offer }) => ({ name, offer }));
}
