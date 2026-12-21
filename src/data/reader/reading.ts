import { z } from 'zod/v4';
import type { WindowType } from '../../state/types';
// .js on purpose: api/recognize.ts runs this file as a plain ES module (see tools.ts).
import { MODEL_TOOL_TYPES, UNIT_OPTIONS } from './tools.js';

/**
 * What the photo reader hands back: the problem's words, then what its figure
 * shows as a list of plain facts in a fixed vocabulary. The model only copies
 * what it sees; route.ts works out which tool that is and fills the tool in.
 * The reply is written in this order, so the words stream to the student first.
 */

export const FACT_KINDS = ['shape', 'side', 'angle', 'right', 'on', 'equal', 'parallel', 'point', 'centroid', 'radius', 'diameter', 'height', 'exterior'] as const;
export type FactKind = (typeof FACT_KINDS)[number];

export const SHAPE_TYPES = ['triangle', 'rectangle', 'square', 'parallelogram', 'trapezoid', 'quadrilateral', 'circle'] as const;
export type ShapeType = (typeof SHAPE_TYPES)[number];

export const FIND_WHATS = ['', 'angle', 'side', 'value', 'perimeter', 'area', 'circumference', 'point', 'centroid'] as const;
export type FindWhat = (typeof FIND_WHATS)[number];

export type Unit = (typeof UNIT_OPTIONS)[number];

export interface Fact {
  kind: FactKind;
  /** The thing itself: a shape's corners (RST), a segment (BC), an angle (T or RWU), a point (W). */
  name: string;
  /** What it belongs to: the segment a point is on, a centroid's triangle, the side a height is drawn to. */
  of: string;
  /** Its value as written: 18, 2x + 3, x; a shape's type; "midpoint"; a point's (1, 2). */
  value: string;
}

export interface Reading {
  /** The problem's words on one line, as a student would type them. */
  problem: string;
  facts: Fact[];
  /** What the problem asks for. */
  find: { what: FindWhat; name: string };
  /** Letters the reader made up for an unlabelled figure, so it could name the parts. */
  invented: string;
  /** The length unit the problem uses. */
  unit: Unit;
  /** How many other problems the photo shows, besides the one read. */
  others: number;
  /** Whether the one read was circled or otherwise marked. */
  marked: boolean;
  /** For problems that aren't about a shape: the tool, and the fields the problem gives. */
  tool: WindowType | '';
  fields: { name: string; value: string }[];
  /** A word problem only: how the story became the fields. */
  setup: string;
  /** Characters the reader couldn't make out: a snippet of `problem`, and the other reading. */
  unsure: { snippet: string; note: string }[];
  notMath: boolean;
}

const FactSchema = z.object({
  kind: z.enum(FACT_KINDS),
  name: z.string(),
  of: z.string(),
  value: z.string(),
});

/**
 * The reply's shape, for structured outputs. Every property is required and
 * nothing is a union, so it fits strict mode; empty strings and lists stand in
 * for "not there".
 */
export const ReadingSchema = z.object({
  problem: z.string(),
  facts: z.array(FactSchema),
  find: z.object({ what: z.enum(FIND_WHATS), name: z.string() }),
  invented: z.string(),
  unit: z.enum(UNIT_OPTIONS),
  others: z.number(),
  marked: z.boolean(),
  tool: z.enum(['', ...MODEL_TOOL_TYPES] as [string, ...string[]]),
  fields: z.array(z.object({ name: z.string(), value: z.string() })),
  setup: z.string(),
  unsure: z.array(z.object({ snippet: z.string(), note: z.string() })),
  notMath: z.boolean(),
});

export const EMPTY_READING: Reading = {
  problem: '',
  facts: [],
  find: { what: '', name: '' },
  invented: '',
  unit: '',
  others: 0,
  marked: false,
  tool: '',
  fields: [],
  setup: '',
  unsure: [],
  notMath: false,
};

const str = (v: unknown) => (typeof v === 'string' ? v : '');
const pick = <T extends string>(v: unknown, from: readonly T[], fallback: T): T => (from.includes(v as T) ? (v as T) : fallback);

/**
 * Any reply, from this server or another version of it, as a Reading: unknown
 * kinds and fields dropped, everything missing blank. Never throws.
 */
export function toReading(raw: unknown): Reading {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const list = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is Record<string, unknown> => !!x && typeof x === 'object') : []);
  const facts: Fact[] = list(r.facts)
    .filter((x) => FACT_KINDS.includes(x.kind as FactKind))
    .map((x) => ({ kind: x.kind as FactKind, name: str(x.name).trim(), of: str(x.of).trim(), value: str(x.value).trim() }));
  const find = (r.find && typeof r.find === 'object' ? r.find : {}) as Record<string, unknown>;
  const others = typeof r.others === 'number' && Number.isFinite(r.others) ? Math.max(0, Math.round(r.others)) : 0;
  return {
    problem: str(r.problem).trim(),
    facts,
    find: { what: pick(find.what, FIND_WHATS, ''), name: str(find.name).trim() },
    invented: str(r.invented).trim(),
    unit: pick(r.unit, UNIT_OPTIONS, ''),
    others,
    marked: r.marked === true,
    tool: pick(r.tool, ['', ...MODEL_TOOL_TYPES] as (WindowType | '')[], ''),
    fields: list(r.fields).map((x) => ({ name: str(x.name), value: str(x.value) })),
    setup: str(r.setup).trim(),
    unsure: list(r.unsure).map((x) => ({ snippet: str(x.snippet), note: str(x.note) })),
    notMath: r.notMath === true,
  };
}

/** Capital letters only: "m∠RWU", "angle RWU" and "△RST" become RWU and RST. */
export const lettersOf = (name: string) => (name.replace(/\bm\s*(?=∠)/g, '').match(/[A-Z]/g) ?? []).join('');

/** A value as the tools take it: no degrees, units or stray punctuation; a lone "?" is nothing. */
export function cleanValue(v: string): string {
  const t = v
    .replace(/[−–]/g, '-')
    .replace(/°|º|\bdeg(?:rees?)?\b/gi, '')
    .replace(/\b(?:mm|cm|km|m|in|inches|ft|feet|yd|yards?|mi|miles?|units?)\b\.?/gi, '')
    .replace(/[.;,]+$/, '')
    .replace(/\s+/g, ' ')
    .trim();
  return t === '?' ? '' : t;
}

const NUMBER = /^-?\d*\.?\d+(?:\/\d+)?$/;
export const isNumber = (v: string) => NUMBER.test(v.trim());

/** One fact as a short sentence, the way a student would write it down. */
export function factText(f: Fact): string {
  const v = cleanValue(f.value);
  const deg = (x: string) => (isNumber(x) ? `${x}°` : x);
  switch (f.kind) {
    case 'shape': {
      const type = SHAPE_TYPES.includes(f.value as ShapeType) ? f.value : 'shape';
      const name = lettersOf(f.name);
      return `${type[0].toUpperCase()}${type.slice(1)}${name ? ` ${name}` : ''}.`;
    }
    case 'side':
      return v ? `${lettersOf(f.name)} = ${v}.` : '';
    case 'angle':
      return v ? `m∠${lettersOf(f.name)} = ${deg(v)}.` : '';
    case 'right': {
      const n = lettersOf(f.name);
      return n ? `Right angle at ${n.length === 3 ? n[1] : n[0]}.` : '';
    }
    case 'on':
      return `${lettersOf(f.name)} is ${/mid/i.test(f.value) ? 'the midpoint of' : 'on'} ${lettersOf(f.of)}.`;
    case 'equal': {
      const parts = f.name.split(/\s*(?:,|≅|=|\band\b)\s*/).map((p) => p.trim()).filter(Boolean);
      const angles = parts.some((p) => /∠|angle/i.test(p)) || parts.every((p) => [1, 3].includes(lettersOf(p).length));
      const names = parts.map((p) => (angles ? `∠${lettersOf(p)}` : lettersOf(p))).filter((p) => p.replace('∠', ''));
      return names.length >= 2 ? `${names.join(' ≅ ')}.` : '';
    }
    case 'parallel': {
      const parts = f.name.split(/\s*(?:,|∥|\|\||\band\b)\s*/).map(lettersOf).filter(Boolean);
      return parts.length === 2 ? `${parts[0]} ∥ ${parts[1]}.` : '';
    }
    case 'point': {
      const n = lettersOf(f.name);
      return v ? `${n}${v.startsWith('(') ? v : `(${v})`}.` : '';
    }
    case 'centroid':
      return `${lettersOf(f.name) || 'G'} is the centroid${lettersOf(f.of) ? ` of triangle ${lettersOf(f.of)}` : ''}.`;
    case 'radius':
    case 'diameter':
      return v ? `${f.kind} = ${v}.` : '';
    case 'height':
      return v ? `height = ${v}.` : '';
    case 'exterior': {
      const n = lettersOf(f.name);
      const at = n.length === 3 ? n[1] : n[0];
      return v ? `exterior angle${at ? ` at ${at}` : ''} = ${deg(v)}.` : '';
    }
  }
}

/** What's asked, as a sentence. */
export function findText(find: Reading['find']): string {
  const n = find.what === 'value' ? find.name.trim() : lettersOf(find.name);
  switch (find.what) {
    case 'angle':
      return n ? `Find m∠${n}.` : '';
    case 'side':
      return n ? `Find ${n}.` : '';
    case 'value':
      return /^[a-z]$/.test(n) ? `Find ${n}.` : '';
    case 'perimeter':
      return `Find the perimeter${n ? ` of ${n.length === 3 ? 'triangle ' : ''}${n}` : ''}.`;
    case 'area':
      return 'Find the area.';
    case 'circumference':
      return 'Find the circumference.';
    case 'point':
      return n ? `Find the coordinates of ${n}.` : '';
    case 'centroid':
      return `Find the centroid${n ? ` ${n}` : ''}.`;
    case '':
      return '';
  }
}

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Whether the words already ask it ("Find the measure of ∠RWU", "Solve for x", "What is the area?"). */
function alreadyAsked(problem: string, find: Reading['find']): boolean {
  if (!find.what) return true;
  if (find.what === 'area' || find.what === 'perimeter' || find.what === 'circumference' || find.what === 'centroid') return new RegExp(`\\b${find.what}\\b`, 'i').test(problem);
  const key = find.what === 'value' ? find.name.trim() : lettersOf(find.name);
  if (!key) return true;
  return new RegExp(`(?:[Ff]ind|[Ss]olve|[Ww]hat|[Cc]alculate|[Dd]etermine|[Hh]ow)[^.?]*(?<![A-Za-z])${escapeRe(key)}(?![A-Za-z])`).test(problem);
}

/**
 * The whole reading as plain sentences: the problem's words, then each fact of
 * its figure ("m∠T = 98°. W is on RT."), then what's asked. detect.ts reads
 * phrasing like this, so it's the text route's input, what the made-up-number
 * check compares against, and the text older versions of the app read. A
 * sentence the words already say isn't repeated.
 */
export function describe(r: Reading): string {
  const problem = r.problem.trim();
  const tail: string[] = [];
  const has = (s: string) => problem.includes(s.replace(/\.$/, '')) || tail.includes(s);
  for (const f of r.facts) {
    const s = factText(f);
    if (s && !has(s)) tail.push(s);
  }
  const ask = findText(r.find);
  if (ask && !alreadyAsked(problem, r.find) && !has(ask)) tail.push(ask);
  if (r.unit && !new RegExp(`\\b${r.unit}\\b`).test(problem)) tail.push(`Units: ${r.unit}.`);
  if (!tail.length) return problem;
  return problem ? `${problem}${/[.?!:]$/.test(problem) ? '' : '.'} ${tail.join(' ')}` : tail.join(' ');
}
