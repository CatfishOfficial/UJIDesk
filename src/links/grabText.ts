import { splitMarkupList, toPlain, type Markup } from '../math/markup';
import { amount } from './quantities';

/**
 * Answers and numbers that can be picked up: a click copies one, a drag drops
 * it in a box (grab.ts). Anything on screen joins in by spreading
 * `grabbable("v = 980 m/s")` on it. This file only reads what's written.
 */
export interface Read {
  /** What it's called: "v" of "v = 980 m/s". */
  name?: string;
  /** What gets copied: "980 m/s", or all of "y = 2x + 3". */
  say: string;
  /** Set when it's one number. */
  value?: number;
  unit?: string;
}

const FUNCTIONS = /\b(?:a?sin|a?cos|a?tan|ln|log|sqrt|exp|abs)\b/g;
/** "y = 3" gives 3 and "1/2 + 1/3 = 5/6" gives 5/6, but "x²/9 + y²/4 = 1" is an equation, not a 1. */
const isName = (lhs: string) => !/[+\-−*/×·^²³√]|\d\s*\p{L}/u.test(lhs) || !/\p{L}/u.test(lhs.replace(FUNCTIONS, '').replace(/π/g, ''));

export function readGrab(text: string): Read {
  const t = text.trim().replace(/\s*[,;]$/, '');
  const chain = t.split(/\s*[=≈]\s*/);
  const last = chain[chain.length - 1];
  const lhs = chain.length > 1 ? chain[0].trim() : '';
  const a = /[<>≤≥≠]/.test(t) ? null : amount(last);
  if (!a || (lhs && !isName(lhs))) return { say: t };
  return { ...(lhs && lhs.length <= 14 && /\p{L}|∠/u.test(lhs) ? { name: lhs } : {}), say: last.trim(), value: a.value, ...(a.unit ? { unit: a.unit } : {}) };
}

/** "x = 3  or  x = −2" is two answers, and each can be picked up. `sep` is what's written after a piece. */
export function splitAnswer(m: Markup): { m: Markup; sep: '' | ',' | 'or' | 'and'; read: Read }[] {
  let name: string | undefined;
  return splitMarkupList(m)
    .flatMap((part) => {
      const words = part.split(/\s+"(or|and)"\s+/);
      return words.flatMap((w, i) => (i % 2 ? [] : [{ m: w, sep: (words[i + 1] ?? '') as '' | 'or' | 'and' }]));
    })
    .map((p, i, all) => {
      // The list may come with the joining word on the next piece: "x = 2" and "or  x = 3".
      const joins = /^"?(or|and)"?\s\s+/;
      const next = all[i + 1]?.m.match(joins)?.[1] as 'or' | 'and' | undefined;
      return { m: i ? p.m.replace(joins, '') : p.m, sep: next ?? p.sep };
    })
    .map(({ m, sep }) => {
      const bare = m.replace(/\s*[,;]\s*$/, '');
      const read = readGrab(toPlain(bare));
      // "C = 30° or 150°": the second one is C too.
      if (read.name) name = read.name;
      else if (read.value !== undefined && name) read.name = name;
      return { m: bare, sep: sep || (bare === m ? '' : ','), read };
    });
}

/** Worth picking up: a sentence ("Not enough to say") isn't. */
export const canGrab = (r: Read) => r.value !== undefined || /[\d=<>≤≥∞]/.test(r.say) || (!!r.say && (!/\s/.test(r.say) || (/[+−\-·(]/.test(r.say) && !/\p{L}{2}/u.test(r.say))));

export interface GrabOpts {
  /** What it's called, when the text doesn't say. */
  name?: string;
  /** Exactly which shared number it is: its key, and its window if it isn't this one. */
  key?: string;
  from?: string;
  /** It has a click of its own (a button that does something else), so only dragging is added. */
  own?: boolean;
}
/** Spread on anything that shows a value. */
export const grabbable = (text: string, o: GrabOpts = {}) => ({
  'data-grab': text,
  'data-grab-name': o.name,
  'data-grab-key': o.key,
  'data-grab-from': o.from,
  ...(o.own ? { 'data-grab-own': '' } : { role: 'button', tabIndex: 0, title: 'Click to copy it, or drag it into a box' }),
});
