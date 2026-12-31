import { fmtTerms, type Markup } from '../../math/markup';
import { Rational } from '../../math/rational';
import { fail } from '../fail';

/** Reading a line of terms with any letters and brackets. The type box uses it too, so it stays apart from the tab itself. */

const R = Rational.of;
const ONE = R(1);

/** One term: a number and its letters, like 3x²y. */
export interface Mono { c: Rational; v: Record<string, number> }
export interface Part {
  /** As typed, tidied up, without the sign in front. */
  src: Markup;
  minus: boolean;
  /** Everything it opens up to, sign included, nothing joined yet. */
  list: Mono[];
  /** It has a bracket that needs opening. */
  opens: boolean;
  /** What stands in front of a single bracket, and the terms inside it. */
  front?: { k: Mono; inside: Mono[] };
}

export const nameOf = (m: Mono) => Object.keys(m.v).sort().map((k) => (m.v[k] === 1 ? k : `${k}^${m.v[k]}`)).join('');
const degreeOf = (m: Mono) => Object.values(m.v).reduce((a, b) => a + b, 0);
export const line = (list: Mono[]) => fmtTerms(list.map((m) => ({ coef: m.c, v: nameOf(m) || undefined })));
export const times = (a: Mono, b: Mono): Mono => {
  const v = { ...a.v };
  for (const [k, e] of Object.entries(b.v)) v[k] = (v[k] ?? 0) + e;
  return { c: a.c.mul(b.c), v };
};
const spread = (a: Mono[], b: Mono[]) => a.flatMap((p) => b.map((q) => times(p, q)));
const flip = (list: Mono[]) => list.map((m) => ({ ...m, c: m.c.neg() }));

/** Like terms joined, highest power first, then the letters in order. */
export function join(list: Mono[]): { name: string; of: Mono[]; sum: Rational }[] {
  const groups = new Map<string, Mono[]>();
  for (const m of list) { const k = nameOf(m); groups.set(k, [...(groups.get(k) ?? []), m]); }
  return [...groups].map(([name, of]) => ({ name, of, sum: of.reduce((s, m) => s.add(m.c), R(0)) }))
    .sort((a, b) => degreeOf(b.of[0]) - degreeOf(a.of[0]) || a.name.localeCompare(b.name));
}

const POWERS = '⁰¹²³⁴⁵⁶⁷⁸⁹';
export const MOST = 60;

/** Reads the line into its top-level parts, or says what it can't read. */
export function readParts(raw: string): Part[] {
  const src = raw
    .replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹]+/g, (d) => `^${[...d].map((c) => POWERS.indexOf(c)).join('')}`)
    .replace(/[−–]/g, '-').replace(/[×·*]/g, '*').replace(/÷/g, '/').replace(/\*\*/g, '^').replace(/[[{]/g, '(').replace(/[\]}]/g, ')').replace(/\s+/g, '');
  if (/=/.test(src)) fail('That has an = in it, so it’s an equation to solve. This tab only tidies up one side.', 'e');
  const odd = /[^\da-zA-Z.+\-*/^()]/.exec(src);
  if (odd) fail(`UJI can’t read “${odd[0]}” here.`, 'e');
  const word = /[a-zA-Z]{4,}|sin|cos|tan|log|ln|abs|sqrt/i.exec(src);
  if (word) fail(`“${word[0]}” isn’t a term UJI can join here. Use single letters, like x or a.`, 'e');
  let at = 0;
  const tooBig = (l: Mono[]) => (l.length > MOST ? fail(`That opens up to more than ${MOST} terms, which is too many to show.`, 'e') : l);

  const sum = (): Mono[] => {
    const out: Mono[] = [];
    let minus = false;
    let first = true;
    while (at < src.length && src[at] !== ')') {
      let signed = false;
      minus = false;
      while (src[at] === '+' || src[at] === '-') { if (src[at] === '-') minus = !minus; at++; signed = true; }
      if (!first && !signed) fail('Something’s missing between two terms.', 'e');
      const t = product().list;
      out.push(...(minus ? flip(t) : t));
      first = false;
    }
    if (first) fail('There’s an empty bracket.', 'e');
    return tooBig(out);
  };
  /** One piece: a number, a letter or a bracket, with its power. */
  const piece = (): { list: Mono[]; opens: boolean; powered: boolean } => {
    let list: Mono[];
    let bracket = false;
    let powered = false;
    // 1/2(4x − 6) and 3/4x: a fraction in front is one number.
    const half = /^\d+\/\d+(?=[(a-zA-Z])/.exec(src.slice(at));
    const num = /^(?:\d+(?:\.\d*)?|\.\d+)/.exec(src.slice(at));
    if (half) { at += half[0].length; list = [{ c: Rational.parse(half[0]) ?? fail('That divides by 0.', 'e'), v: {} }]; } else if (num) { at += num[0].length; list = [{ c: Rational.parse(num[0].replace(/\.$/, '')) ?? fail('UJI can’t read that number.', 'e'), v: {} }]; }
    else if (src[at] === '(') {
      at++;
      list = sum();
      if (src[at] !== ')') fail('A bracket is missing its other half.', 'e');
      at++;
      bracket = true;
    } else if (/[a-zA-Z]/.test(src[at] ?? '')) { list = [{ c: ONE, v: { [src[at]]: 1 } }]; at++; }
    else return fail(at >= src.length ? 'The line stops in the middle of a term.' : `UJI didn’t expect “${src[at]}” there.`, 'e');
    if (src[at] === '^') {
      at++;
      // A bracket only closes the power if it opened it: in 3(x + y²) it belongs to the 3.
      const p = /^(?:\((\d+)\)|(\d+))/.exec(src.slice(at));
      if (!p) fail('Powers need to be whole numbers here.', 'e');
      at += p![0].length;
      const e = Number(p![1] ?? p![2]);
      if (e > 12) fail('Powers up to 12 only.', 'e');
      powered = e !== 1;
      const base = list;
      list = [{ c: ONE, v: {} }];
      for (let k = 0; k < e; k++) list = tooBig(spread(list, base));
    }
    return { list, opens: bracket && list.length > 1, powered };
  };
  const product = (): Omit<Part, 'minus' | 'src'> => {
    let list: Mono[] = [{ c: ONE, v: {} }];
    let opens = false;
    let front: Mono | null = { c: ONE, v: {} };
    let inside: Mono[] | undefined;
    let any = false;
    for (;;) {
      const op = src[at];
      if (op === '*' || op === '/') { if (!any) fail(`There’s nothing in front of the ${op === '*' ? '×' : '÷'}.`, 'e'); at++; }
      else if (any && (at >= src.length || /[+\-)]/.test(op))) break;
      let minus = false;
      while ((op === '*' || op === '/') && (src[at] === '-' || src[at] === '+')) { if (src[at] === '-') minus = !minus; at++; }
      const p = piece();
      const got = minus ? flip(p.list) : p.list;
      if (op === '/') {
        const d = got.length === 1 ? got[0] : fail('Dividing by a sum doesn’t open up like this. Rational expressions does those.', 'e');
        if (d.c.isZero()) fail('That divides by 0.', 'e');
        list = list.map((m) => {
          const v = { ...m.v };
          for (const [k, e] of Object.entries(d.v)) { v[k] = (v[k] ?? 0) - e; if (v[k] < 0) fail(`That leaves ${k} on the bottom. Rational expressions does those.`, 'e'); if (!v[k]) delete v[k]; }
          return { c: m.c.div(d.c), v };
        });
        front = front && !Object.keys(d.v).length ? { ...front, c: front.c.div(d.c) } : null;
        // 6x/3x: half of the class reads it one way, half the other.
        if (/^[\da-zA-Z.]+$/.test(src.slice(at - 1, at)) && /[a-zA-Z(]/.test(src[at] ?? '')) fail('Put brackets around the whole bottom, like 6x/(3x), so it’s clear what’s under the line.', 'e');
      } else {
        list = tooBig(spread(list, got));
        if (p.opens) { if (inside || p.powered) front = null; inside = got; } else if (front) front = times(front, got[0] ?? { c: ONE, v: {} });
      }
      opens ||= p.opens;
      any = true;
    }
    return { list, opens, front: front && inside ? { k: front, inside } : undefined };
  };

  const parts: Part[] = [];
  while (at < src.length) {
    let minus = false;
    let signed = false;
    while (src[at] === '+' || src[at] === '-') { if (src[at] === '-') minus = !minus; at++; signed = true; }
    if (parts.length && !signed) fail(src[at] === ')' ? 'There’s a bracket too many.' : 'Something’s missing between two terms.', 'e');
    const from = at;
    const p = product();
    const show = src.slice(from, at).replace(/\*/g, ' · ').replace(/([\da-zA-Z)])([+-])/g, '$1 $2 ');
    if (minus && p.front) p.front.k = { ...p.front.k, c: p.front.k.c.neg() };
    parts.push({ ...p, src: show, minus, list: minus ? flip(p.list) : p.list });
  }
  return parts;
}

/** What a typed line needs to be this kind of question: brackets to open or like terms to join, in one to three letters. */
export function canSimplify(raw: string, asked: boolean): boolean {
  if (/[=<>|!,;?:√∫%$]/.test(raw) || !/[a-zA-Z]/.test(raw) || /[a-zA-Z]{4,}|(?<![a-zA-Z])(?:sin|cos|tan|sec|csc|cot|log|ln|abs|exp|pi)(?![a-zA-Z])/i.test(raw)) return false;
  // Two letters with a space between ("5 ft", "is it") are words more often than products.
  if (/\d\s+[a-zA-Z]{2,}|[a-zA-Z]{2,}\s+[a-zA-Z]{2,}/.test(raw)) return false;
  try {
    const parts = readParts(raw);
    const all = parts.flatMap((p) => p.list);
    const letters = new Set(all.flatMap((m) => Object.keys(m.v)));
    if (!letters.size || letters.size > 4 || (letters.size === 1 && letters.has('i'))) return false;
    if (asked) return true;
    return (parts.some((p) => p.opens) || join(all).some((g) => g.of.length > 1)) && /[+\-−(]/.test(raw);
  } catch { return false; }
}

/**
 * "6x^2/2x" by the letter of the law is (6x²/2)·x, but nobody writing it means
 * that: 2x is one thing, so it goes underneath whole. Only when there's a letter
 * on top; "1/2x" is left as it was typed.
 */
export const wholeBottom = (t: string) =>
  t.replace(/([\w^²³]*[a-z][\w^²³]*|\))(\s*\/\s*)(\d+(?:[a-z](?:\^-?\d+|[²³])?)+|[a-z](?:\^-?\d+|[²³])?(?:[a-z](?:\^-?\d+|[²³])?)+)(?![\w(^²³])/gi, (all, top: string, slash: string, low: string) => (/[a-z]{4,}/i.test(low) || /sqrt|sin|cos|tan|log|ln/i.test(top + low) ? all : `${top}${slash}(${low})`));
