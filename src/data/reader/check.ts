import type { WindowType } from '../../state/types';
// .js on purpose: api/recognize.ts runs this file as a plain ES module (see tools.ts).
import { TOOLS } from '../tools.js';
import { RECOGNIZABLE_TOOLS, UI_EXAMPLES, toolFor } from './tools.js';

/**
 * Checks on what the reader hands back, before anything trusts it. Pure data
 * and functions, no React, no math imports: the server uses isOwnExample, the
 * browser the rest.
 */

export interface UncertainSpan {
  /** 0-based [start, end) character indices into the problem's words. */
  start: number;
  end: number;
  note: string;
}

export interface CheckedGuess {
  type: WindowType;
  inputs: Record<string, string>;
  /** Fields whose number was thrown away (worked out or made up): the student fills these in. */
  emptied: string[];
}

const plainForm = (t: string) =>
  t
    .toLowerCase()
    .replace(/[−–]/g, '-')
    .replace(/²/g, '^2')
    .replace(/^(like|e\.g\.)\s*/, '')
    .replace(/[\s.]+/g, '');

/** True when a reading is just one of UJI's own grey examples, read off a screenshot of the app. */
export function isOwnExample(reading: string): boolean {
  const t = plainForm(reading);
  return !!t && Object.values(UI_EXAMPLES).some((e) => plainForm(e) === t);
}

const VULGAR: Record<string, string> = { '½': '1/2', '⅓': '1/3', '⅔': '2/3', '¼': '1/4', '¾': '3/4', '⅕': '1/5', '⅛': '1/8' };
const SUPERSCRIPT = '⁰¹²³⁴⁵⁶⁷⁸⁹';

/** The numbers written in some text, so "x²", "½" and "3.0" compare equal to "x^2", "1/2" and "3". */
function numbersIn(text: string): Set<string> {
  const plain = text
    .replace(/[½⅓⅔¼¾⅕⅛]/g, (c) => ` ${VULGAR[c]} `)
    .replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹]+/g, (m) => `^${[...m].map((c) => SUPERSCRIPT.indexOf(c)).join('')}`);
  return new Set((plain.match(/\d*\.?\d+/g) ?? []).map((n) => String(Number(n))));
}

const canon = (n: number) => String(Number(n.toFixed(10)));

/** Number words a story uses for a factor: "twice" is 2, "half" is 1/2 (or 0.5). */
const WORD_FACTORS: [RegExp, string[]][] = [
  [/\b(?:twice|doubles?|doubled|doubling)\b/i, ['2']],
  [/\b(?:triples?|tripled|tripling)\b/i, ['3']],
  [/\b(?:half|halves|halved|halving)\b/i, ['2', '0.5']],
  [/\b(?:thirds?)\b/i, ['3']],
  [/\b(?:quarters?)\b/i, ['4', '0.25']],
  [/\b(?:dozens?)\b/i, ['12']],
];

/**
 * The numbers a reader may put in a tool's fields for this reading: every number
 * it states, plus what setting a story up legitimately adds. 0 and 1 (a ladder's
 * foot at (0, 0), x + y with its 1s), a number word's value (twice → 2), and a
 * percent as a decimal (15% → 0.15, and the 100 of 15/100).
 */
function allowedNumbers(reading: string): Set<string> {
  const seen = numbersIn(reading);
  seen.add('0');
  seen.add('1');
  for (const [re, ns] of WORD_FACTORS) if (re.test(reading)) ns.forEach((n) => seen.add(n));
  for (const m of reading.matchAll(/(\d*\.?\d+)\s*(?:%|percent\b)/gi)) {
    seen.add(canon(Number(m[1]) / 100));
    seen.add('100');
  }
  return seen;
}

/** A field's numbers, leaving out exponents: the 2 in x^2 is part of the form, not a value read or made up. */
const fieldNumbers = (v: string) => numbersIn(v.replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹]+/g, '').replace(/\^\s*\d+/g, ''));

/**
 * A sequence's first terms written out from a start and a step the story states
 * ("20 seats in the first row, 2 more in each row" → 20, 22, 24; "5 cells, doubling" →
 * 5, 10, 20; "grows 5% a year"). The one bit of arithmetic a reader may do.
 */
function termsFromStory(v: string, seen: Set<string>): boolean {
  const xs = v.split(/\s*,\s*/).map(Number);
  if (xs.length < 3 || xs.some((x) => !Number.isFinite(x))) return false;
  const has = (n: number) => seen.has(canon(Math.abs(n)));
  if (!has(xs[0])) return false;
  const d = xs[1] - xs[0];
  if (d !== 0 && has(d) && xs.every((x, i) => i === 0 || Math.abs(x - xs[i - 1] - d) < 1e-9)) return true;
  if (xs[0] === 0) return false;
  const r = xs[1] / xs[0];
  const geometric = xs.every((x, i) => i === 0 || Math.abs(x - xs[i - 1] * r) < 1e-9 * Math.max(1, Math.abs(x)));
  return geometric && r !== 1 && (has(r) || has(r - 1) || has(1 - r) || has(1 / r));
}

/**
 * Checks a guess against the real tool registry: a known tool, only that tool's
 * own fields, and every field present (blank if not given). A choice field has
 * to hold one of its choices: a shape the area tool doesn't know would break
 * it, so otherwise the whole guess goes. Given the reading's text too, a field
 * holding a number the problem never mentions is cleared (and listed in
 * `emptied`): that number was worked out or made up, not read. Null when there's
 * nothing left worth opening a tool for.
 */
export function checkGuess(type: unknown, inputs: unknown, reading?: string): CheckedGuess | null {
  const tool = toolFor(type);
  if (!tool || !inputs || typeof inputs !== 'object') return null;
  const given = inputs as Record<string, unknown>;
  const seen = reading === undefined ? null : allowedNumbers(reading);
  const out: Record<string, string> = {};
  const emptied: string[] = [];
  for (const f of tool.fields) {
    const typed = typeof given[f] === 'string' ? (given[f] as string).trim() : '';
    const options = tool.spec[f].options;
    // A choice matches however it's cased or quoted ("One", "'tenth'", "''" for blank).
    const v = options ? (options.find((o) => o.toLowerCase() === typed.replace(/^["'“”‘’]+|["'“”‘’]+$/g, '').toLowerCase()) ?? typed) : typed;
    if (options && !options.includes(v)) return null;
    const madeUp = !options && seen && [...fieldNumbers(v)].some((n) => !seen.has(n)) && !(tool.type === 'sequences' && f === 'terms' && termsFromStory(v, seen));
    out[f] = madeUp ? '' : v;
    if (madeUp && v) emptied.push(f);
  }
  // A shape or mode with no numbers to go with it isn't a problem yet.
  return tool.fields.some((f) => !tool.spec[f].options && out[f]) ? { type: tool.type, inputs: out, emptied } : null;
}

/**
 * The model names a tool and lists only the fields the problem gives, as
 * { name, value } pairs, so it doesn't write out every blank field of every
 * tool. This turns that back into inputs for checkGuess: field names matched
 * to the tool's own (any case). Null for no tool, or one the model may not name.
 */
export function guessFromFields(tool: unknown, fields: unknown): { type: WindowType; inputs: Record<string, string> } | null {
  const t = toolFor(tool);
  if (!t || !t.named || !Array.isArray(fields)) return null;
  const inputs: Record<string, string> = {};
  for (const item of fields) {
    const { name, value } = (item ?? {}) as { name?: unknown; value?: unknown };
    if (typeof name !== 'string' || typeof value !== 'string') continue;
    const k = t.fields.find((x) => x.toLowerCase() === name.trim().toLowerCase());
    if (k && !inputs[k]) inputs[k] = value;
  }
  return { type: t.type, inputs };
}

/** A tool's inputs as it starts: every field, blank or at its first choice. */
export const blankInputs = (type: WindowType): Record<string, string> => ({ ...((TOOLS[type].initialData() as { inputs?: Record<string, string> }).inputs ?? {}) });

/**
 * Inputs for a tool the student picked by hand when nothing recognized the
 * problem: the text goes in the tool's one text box if it has exactly one (the
 * tool then says what doesn't fit), otherwise the tool opens blank.
 */
export function handPickedInputs(type: WindowType, text: string): Record<string, string> {
  const blank = blankInputs(type);
  const tool = RECOGNIZABLE_TOOLS.find((t) => t.type === type);
  const free = tool ? tool.fields.filter((k) => !tool.spec[k].options) : [];
  return free.length === 1 ? { ...blank, [free[0]]: text } : blank;
}

const MAX_UNSURE = 8;

/**
 * Turns the reader's unsure bits, quoted back as exact snippets of its own text
 * (models can't count characters reliably, but they can quote), into spans.
 * Searches forward so a repeated snippet lands on the right occurrence; a
 * snippet that isn't in the text is dropped rather than guessed at.
 */
export function locateUncertain(text: string, items: readonly { snippet: string; note: string }[]): UncertainSpan[] {
  const spans: UncertainSpan[] = [];
  let from = 0;
  for (const { snippet, note } of items) {
    // An unsure bit is a character or a short token ("5", "sin"); anything longer is the
    // reader hedging about something else (which problem to read, say), not a misread.
    if (!snippet || snippet.length > MAX_UNSURE) continue;
    let at = text.indexOf(snippet, from);
    if (at < 0) at = text.indexOf(snippet);
    if (at < 0) continue;
    spans.push({ start: at, end: at + snippet.length, note });
    from = at + snippet.length;
  }
  return spans;
}
