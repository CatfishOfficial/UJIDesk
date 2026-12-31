import type { ReactNode, RefObject } from 'react';
import type { SolvedView } from '../components/tools/problem/types';
import type { LessonDecision } from '../math/lessons';
import type { LessonGuide } from '../math/teaching';
import type { Markup } from '../math/markup';
import type { Step } from '../math/steps';
import type { KhanLink } from '../data/khan';
import { solveTopic, topicEmpty, type TopicDef, type TopicOk } from '../physics/topic';
import type { Quantity, Series } from '../links/types';
import type { Kind, Thing } from '../links/things';
import { Rational, plainMath } from '../math/rational';
import { plainNumber } from '../math/typed';
import { answerText, asPercent } from '../math/answerText';
import { checkNumber, readNumber } from '../math/surd';
import { rng } from '../math/rng';
import { fail, KitError } from './fail';
import { parseUnit } from '../math/formula/units';

/**
 * A kit: one subject (Logarithms, Matrices, Circles…) as data. Each kit is a
 * file in kits/math or kits/science listing its modes; every mode says which
 * boxes it has, how to solve them, some examples and how to make another
 * problem like it. One component draws them all (KitTool.tsx), and each kit's
 * file only loads when its window opens (load.ts). Titles, icons and search
 * words are in meta.ts.
 *
 * A subject that's formulas to plug into (circuits, gas laws) is a topic for
 * the formula engine instead (physics/topic.ts), wrapped as a TopicKit.
 */

export type Inputs = Record<string, string>;
export type Rng = () => number;

export type KitField =
  | { kind: 'expr'; key: string; label: string; placeholder: string; optional?: boolean; hint?: string; /** What linked windows can put in it. Boxes for a point or a list of points work it out from their placeholder. */ wants?: Kind; /** How it was understood, shown under the box; null while it doesn't read. */ reads?: (v: string) => Markup | null }
  | { kind: 'num'; key: string; label: string; placeholder?: string; optional?: boolean; suffix?: string; /** Typed on the mode's `picture` instead of in the row of boxes. */ inPicture?: boolean }
  | { kind: 'unit'; key: string; label: string; units: string[]; placeholder?: string }
  /** A setting. Its key starts with "c_" so it never counts as a problem being typed. */
  | { kind: 'choice'; key: `c_${string}`; label: string; options: { id: string; label: string; title?: string }[]; /** The live picture has its own buttons for this one. */ inPicture?: boolean; /** Goes under the long boxes, because what it offers depends on them. */ below?: boolean }
  /** A grid of numbers, stored as "1 2; 3 4". */
  | { kind: 'grid'; key: string; label: string; rows: number; cols: number };

export type KitOk = Omit<Extract<SolvedView, { ok: true }>, 'decisions' | 'workHeader' | 'guide'> & {
  workHeader?: string;
  asks: LessonDecision[];
  guide: Omit<LessonGuide, 'khan'>;
};
export type KitResult = KitOk | { ok: false; error: string; field?: string };

/** What a picture with boxes on it gets to work with. */
export interface Picture {
  inputs: Inputs;
  setInput: (key: string, v: string) => void;
  /** Several boxes at once. */
  set: (patch: Inputs) => void;
  invalidField?: string;
  firstRef?: RefObject<HTMLInputElement>;
}

export interface KitMode {
  id: string;
  label: string;
  title: string;
  fields: KitField[] | ((i: Inputs) => KitField[]);
  /** Works out one problem. Throw a KitError for anything the student needs to fix. */
  solve: (i: Inputs) => KitOk;
  examples: Inputs[];
  /** Another problem of the same kind (it gets the current inputs, to keep the same shape). */
  make: (r: Rng, current: Inputs) => Inputs;
  khan?: KhanLink[];
  /** A picture above the boxes while typing. `set` changes boxes from it (a dial, a slider). */
  live?: (i: Inputs, set: (patch: Inputs) => void) => ReactNode;
  /** Boxes that go together two by two (a direction and a distance). */
  pairs?: boolean;
  /** A figure to type on, holding the boxes marked `inPicture` (components/tools/figures.tsx has the parts). */
  picture?: (p: Picture) => ReactNode;
}

export interface KitDef {
  modes: KitMode[];
  /** How a number is written is the question here (significant figures), so boxes go to the solver exactly as typed. */
  asTyped?: true;
  khan: KhanLink[];
}

/** A subject the formula engine works out: a physics topic with its own pictures and examples. */
export interface TopicKit {
  topic: TopicDef;
  examples: Inputs[];
  figure?: (r: TopicOk) => ReactNode;
  series?: (r: TopicOk) => Series[] | undefined;
  /** Its forces, fields or velocities as vectors, for linked windows. */
  things?: (r: TopicOk) => Thing[];
}

export type KitModule = KitDef | TopicKit;
export const isTopicKit = (k: KitModule): k is TopicKit => 'topic' in k;

export { fail, KitError };

const POINT = String.raw`\([−-]?[\d.]+, [−-]?[\d.]+\)`;
const [ONE, MANY] = [new RegExp(`^${POINT}$`), new RegExp(`^${POINT}(, ${POINT})+$`)];
/** What a box takes from linked windows, besides numbers. */
export const wantsOf = (f: Extract<KitField, { kind: 'expr' }>): Kind | undefined => f.wants ?? (ONE.test(f.placeholder) ? 'point' : MANY.test(f.placeholder) ? 'points' : undefined);

export const kitMode = (k: KitDef, i: Inputs) => k.modes.find((m) => m.id === i.mode) ?? k.modes[0];
export const fieldsOf = (m: KitMode, i: Inputs) => (typeof m.fields === 'function' ? m.fields(i) : m.fields);
export const choiceOf = (f: Extract<KitField, { kind: 'choice' }>, i: Inputs) => (f.options.some((o) => o.id === i[f.key]) ? i[f.key] : f.options[0].id);

/** Runs a kit's solver on some inputs, turning a KitError into an answer the window can show. Never throws. */
/** 0.9999999999999999 is 1: a curve sent to a graph gets numbers a person could read. */
const tidy = (t: string) =>
  t
    .replace(/\d+\.\d{8,}(?![\d.]*e)/g, (d) => String(Number(Number(d).toPrecision(8))))
    .replace(/ \+ -(?=\d)/g, ' - ')
    .replace(/ \+ \((-?)(\d[\d.]*)\)(?=$| [+-])/g, (_, m: string, d: string) => ` ${m || '+'} ${d}`)
    .replace(/ [+-] 0(?=$| [+-])/g, '');

/** Two answers both called x are x₁ and x₂ to anything they're linked to. */
function apart(qs: Quantity[]): Quantity[] {
  const seen: Record<string, number> = {};
  return qs.map((q) => {
    if (!q.symbol || qs.filter((o) => o.symbol === q.symbol).length < 2) return q;
    const k = (seen[q.symbol] = (seen[q.symbol] ?? 0) + 1);
    return { ...q, symbol: `${q.symbol}${[...String(k)].map((d) => '₀₁₂₃₄₅₆₇₈₉'[+d]).join('')}` };
  });
}

export function runKit(k: KitDef, i: Inputs): KitResult {
  const m = kitMode(k, i);
  // Settings that were never touched stand for their first option.
  const full: Inputs = { ...i, mode: m.id };
  for (const f of fieldsOf(m, i)) {
    const v = i[f.key];
    if (f.kind === 'choice') full[f.key] = choiceOf(f, i);
    else if (!v?.trim() || k.asTyped) continue;
    else if (f.kind === 'unit') full[f.key] = plainNumber(v, f.units.includes(i[`${f.key}U`]) ? i[`${f.key}U`] : f.units[0]);
    else if (f.kind === 'num') full[f.key] = plainNumber(f.suffix === '%' ? v.replace(/\s*%\s*$/, '') : v, f.suffix);
    else if (f.kind === 'expr' && !v.includes(';')) full[f.key] = plainMath(v);
  }
  try {
    const r = m.solve(full);
    // A step can only point at a question this particular problem asks.
    const asked = new Set(r.asks.map((a) => a.id));
    for (const s of r.steps) if (s.lesson && !asked.has(s.lesson)) delete s.lesson;
    // Boxes were all fine, but the answer overflowed.
    if (/\bNaN\b|Infinity/.test([r.answer, r.answerPlain, r.caption, ...r.steps.map((s) => s.eq)].join(' '))) return { ok: false, error: 'That comes out too big or too small for UJI to work with.' };
    if (r.graph) r.graph = { ...r.graph, text: tidy(r.graph.text), more: r.graph.more?.map(tidy) };
    if (r.quantities) r.quantities = apart(r.quantities);
    return r;
  } catch (e) {
    if (e instanceof RangeError && /zero/i.test(e.message)) return { ok: false, error: 'That divides by 0 somewhere, so it has no answer. Check for a 0 on the bottom.' };
    if (e instanceof KitError) return { ok: false, error: e.message, field: e.field };
    return { ok: false, error: 'UJI couldn’t work that one out. Check the numbers, or try it a different way.' };
  }
}

/** Every box of every mode, empty; every setting at its first option. */
export function kitEmpty(k: KitDef): Inputs {
  const out: Inputs = { mode: k.modes[0].id };
  for (const m of k.modes) for (const f of fieldsOf(m, {})) out[f.key] ??= f.kind === 'choice' ? f.options[0].id : '';
  return out;
}

export function kitSettings(k: KitDef): string[] {
  const out = new Set(['mode']);
  for (const m of k.modes)
    for (const f of fieldsOf(m, {})) {
      if (f.kind === 'choice') out.add(f.key);
      if (f.kind === 'unit') out.add(`${f.key}U`);
    }
  return [...out];
}

/** "Another one like this" for a kit. */
export function kitSimilar(k: KitModule, current: Inputs, seed: number): Inputs | null {
  const r = rng(seed);
  if (isTopicKit(k)) {
    const same = k.examples.filter((e) => (e.mode ?? '') === (current.mode ?? '') && JSON.stringify(e) !== JSON.stringify(current));
    const base = same[Math.floor(r() * same.length)] ?? current;
    // A nudge can make an impossible problem (a capacitor fuller than its battery), so try a few.
    for (let n = 0; n < 12; n++) {
      const next = nudged(base, r);
      if (solveTopic(k.topic, { ...topicEmpty(k.topic), ...next }).ok) return next;
    }
    return base;
  }
  const m = kitMode(k, current);
  for (let n = 0; n < 40; n++) {
    const next = { ...current, ...Object.fromEntries(fieldsOf(m, current).filter((f) => f.kind !== 'choice').map((f) => [f.key, ''])), mode: m.id, ...m.make(r, current) };
    if (JSON.stringify(next) !== JSON.stringify(current) && runKit(k, next).ok) return next;
  }
  return null;
}

/** The same problem with its plain numbers changed a little (keeping how many digits they have). */
function nudged(i: Inputs, r: Rng): Inputs {
  const out = { ...i };
  for (const [key, v] of Object.entries(i)) {
    if (key === 'mode' || key === 'find' || key === 'g' || key.endsWith('U') || key.startsWith('c_') || !/^\d+(\.\d+)?$/.test(v) || Number(v) === 0) continue;
    const dec = v.split('.')[1]?.length ?? 0;
    const next = Number((Number(v) * (0.75 + r() * 0.5)).toFixed(dec));
    out[key] = next > 0 ? next.toFixed(dec) : v;
  }
  return out;
}

// ─── Reading boxes ─────────────────────────────────────────────────────

/** A box as a number: whole, decimal, fraction, √, π all fine. Throws a KitError otherwise. */
/** Numbers past this (more than everything there is to count) overflow once they're squared or multiplied. */
export const outOfRange = (v: number) => (Math.abs(v) > 1e75 ? 'big' : v !== 0 && Math.abs(v) < 1e-75 ? 'small' : null);
const inRange = (v: number, what: string, key: string) => {
  const out = outOfRange(v);
  if (out) fail(`${cap(what)} is too ${out} for UJI to work with.`, key);
};
export function num(i: Inputs, key: string, what: string, opts: { min?: number; above?: number; max?: number; int?: boolean } = {}): number {
  const raw = (i[key] ?? '').trim();
  if (!raw) fail(`Give ${what} too.`, key);
  const v = readNumber(raw)?.value;
  if (v === undefined || !Number.isFinite(v)) return fail(`${cap(what)} should be a number, like 12, 3.5 or 2/3.`, key);
  inRange(v, what, key);
  if (opts.int && !Number.isInteger(v)) fail(`${cap(what)} has to be a whole number.`, key);
  if (opts.int && Math.abs(v) > 1e12) fail(`${cap(what)} is too big for UJI to work with.`, key);
  if (opts.above !== undefined && v <= opts.above) fail(`${cap(what)} has to be more than ${opts.above}.`, key);
  if (opts.min !== undefined && v < opts.min) fail(opts.min === 0 ? `${cap(what)} can’t be negative.` : `${cap(what)} has to be at least ${opts.min}.`, key);
  if (opts.max !== undefined && v > opts.max) fail(`${cap(what)} can be at most ${opts.max} here.`, key);
  return v;
}
/** A box with a unit menu, in SI units. Null when it's empty. */
export function measure(i: Inputs, key: string, units: readonly string[], what: string, opts: Parameters<typeof num>[3] = {}): number | null {
  if (!has(i, key)) return null;
  const unit = units.includes(i[`${key}U`]) ? i[`${key}U`] : units[0];
  const v = num(i, key, what, opts);
  if (!unit) return v;
  const u = parseUnit(unit);
  return v * u.factor + (u.offset ?? 0);
}
/** A box as an exact number (whole, decimal or fraction). */
export function rat(i: Inputs, key: string, what: string): Rational {
  const raw = (i[key] ?? '').trim();
  if (!raw) fail(`Give ${what} too.`, key);
  let v: Rational | null = null;
  try {
    v = Rational.parse(raw);
  } catch {
    /* 1/0 */
  }
  if (!v) return fail(`${cap(what)} should be a number, like 12, -3.5 or 2/3.`, key);
  inRange(v.toNumber(), what, key);
  return v;
}
/** A number already known to look like one: only a 0 on the bottom can go wrong. */
export const frac = (s: string): Rational => Rational.parse(s) ?? fail(`${s} divides by 0, so it isn’t a number.`);
export const has = (i: Inputs, key: string) => !!(i[key] ?? '').trim();
export const text = (i: Inputs, key: string, missing: string) => (i[key] ?? '').trim() || fail(missing, key);
export const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** A grid box ("1 2; 3 4") as exact numbers. */
export function readGrid(i: Inputs, key: string, rows: number, cols: number, what: string): Rational[][] {
  const src = i[key] ?? '';
  const lines = src.split(';').map((l) => l.trim().split(/[\s,]+/));
  const out: Rational[][] = [];
  for (let r = 0; r < rows; r++) {
    out.push([]);
    for (let c = 0; c < cols; c++) {
      const cell = lines[r]?.[c] ?? '';
      if (!cell || cell === '_') fail(`Fill in every number in ${what}.`, key);
      out[r].push(Rational.parse(cell) ?? fail(`"${cell}" in ${what} isn’t a number UJI can read.`, key));
    }
  }
  return out;
}

// ─── Writing numbers ───────────────────────────────────────────────────

/** Four significant figures (or the exact number when it's short), as markup: 3, 0.25, 12.57, 6.02 × 10^{23}. */
export function n(v: number, sig = 4, noise = 1e-12): Markup {
  if (!Number.isFinite(v)) return v > 0 ? '∞' : v < 0 ? '-∞' : '"undefined"';
  if (Math.abs(v) < noise) return '0';
  const near = Math.round(v);
  if ((near !== 0 || v === 0) && Math.abs(v - near) < 1e-9 * Math.max(1, Math.abs(v)) && Math.abs(near) < 1e9) return String(near);
  const a = Math.abs(v);
  if (a >= 1e7 || a < 1e-4) {
    const [m, e] = v.toExponential(sig - 1).split('e');
    return `${trim0(m)} × 10^{${Number(e)}}`;
  }
  // Short decimals stay as they are; long ones round.
  const exact = Number(v.toFixed(4));
  if (Math.abs(v - exact) < 1e-10) return String(exact);
  return trim0(a >= 10 ** (sig - 1) ? v.toFixed(1) : v.toPrecision(sig));
}
const trim0 = (s: string) => (s.includes('.') ? s.replace(/\.?0+$/, '') : s);
/** Whether `n` shows it exactly. */
export const exactly = (v: number, noise?: number) => {
  const s = n(v, 4, noise);
  if (/[∞"]/.test(s)) return false;
  const big = /×/.test(s);
  return Math.abs(Number(s.replace(' × 10^{', 'e').replace('}', '')) - v) < 1e-9 * (big ? Math.abs(v) : Math.max(1, Math.abs(v)));
};
/** "= 5" or "≈ 3.142". */
export const eqn = (v: number, noise?: number) => `${exactly(v, noise) ? '=' : '≈'} ${n(v, 4, noise)}`;
/** The same number as plain text, with a real minus sign and superscripts. */
export const np = (v: number) => npTo(v);
/** The same, to as many figures as you say. (On its own, so `list.map(np)` stays safe.) */
export const npTo = (v: number, sig?: number, noise?: number) => n(v, sig, noise).replace(/ × 10\^\{(-?\d+)\}/, (_, e: string) => ` × 10${[...e].map((c) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[Number(c)] ?? '⁻').join('')}`).replace(/^-/, '−').replace(/"/g, '');
/** A negative number in brackets, for putting into a formula. */
export const pn = (v: number) => (v < 0 ? `(${n(v)})` : n(v));

// ─── Steps and lessons ─────────────────────────────────────────────────

/** Steps, numbered as they're added; `lesson` ties one to the question that covers it ("why?"). */
export function stepList() {
  const steps: Step[] = [];
  const add = (title: string, eq: Markup, note?: string, lesson?: string) => {
    steps.push({ id: `s${steps.length + 1}`, title, eq, ...(note ? { note } : {}), ...(lesson ? { lesson } : {}) });
  };
  return { steps, add };
}

interface AskBase {
  id: string;
  teach: string;
  prompt: string;
  context?: Markup;
  why: string;
  hint?: string;
  after: Markup;
}

/** 1 proton, 2 protons. */
export const many = (v: number, one: string, more = `${one}s`) => `${np(v)} ${v === 1 ? one : more}`;

/** Negatives that land after a + or under a power get brackets: √((−9)² + 4²) is 9.85, and √(−9² + 4²) isn't anything. */
export const signs = (s: string): string =>
  s.replace(/(√\(|[+×·] |root of |^)([-−]\d[\d.,]*)(²|\^2)/g, (m, before: string, v: string, sq: string) => (before || /²|\^2/.test(s.slice(m.length)) ? `${before}(${v})${sq}` : m)).replace(/([+×·] )([-−]\d[\d.,]*)(?![\d²^])/g, '$1($2)');

/** A question with a number for an answer. Rounded answers are fine to `places` decimals (2 by default). */
export function askNum(a: AskBase & { answer: number; label?: string; places?: number; calc?: string; slip?: [number, string][]; /** 0 when the answer really can be as small as 1e-20, so it isn't taken for 0. */ noise?: number; /** 0 counts for a tiny answer, the way people write a p-value. */ zero?: boolean }): LessonDecision {
  const places = a.places ?? (Math.abs(a.answer) < 1 && a.answer !== 0 ? Math.min(6, 2 - Math.floor(Math.log10(Math.abs(a.answer)))) : 2);
  const shown = npTo(a.answer, 4, a.noise);
  const whole = exactly(a.answer, a.noise);
  return {
    id: a.id,
    teach: a.teach,
    prompt: a.prompt,
    context: a.context,
    why: signs(a.why),
    input: { kind: 'number', label: a.label ?? 'answer' },
    helper: 'calculator',
    // Nine digits are plenty to type.
    calc: a.calc && signs(a.calc.replace(/\d+\.\d{9,}/g, (d) => String(Number(Number(d).toPrecision(9))))),
    hints: [a.hint ?? 'Work it out one piece at a time; the calculator is right there.', `It comes out to ${whole ? '' : 'about '}${shown}.`],
    after: a.after,
    answer: whole && !shown.includes('×') ? n(a.answer, 4, a.noise) : String(Number(a.answer.toPrecision(4))).replace('e+', 'e'),
    check: (typed) => {
      const raw = asPercent(typed, a.prompt);
      const v = checkNumber(raw, a.answer, { places });
      if (v === 'invalid') return { ok: false, feedback: 'Type a number, like 4, -3.5 or 2/3.' };
      const got = readNumber(answerText(raw))!.value;
      if (got === 0 && a.zero && Math.abs(a.answer) < 5e-5) return { ok: true };
      // As small as rounding error: that's 0, and it's shown as 0.
      if (got === 0 && Math.abs(a.answer) <= (a.noise ?? 1e-12)) return { ok: true };
      if (got === 0) return { ok: false, feedback: 'It’s small, but it isn’t 0.' };
      if (Math.abs(a.answer) < 1e-4 && Math.abs(got - a.answer) > 0.05 * Math.abs(a.answer)) return { ok: false, feedback: Math.abs(got + a.answer) <= 0.005 * Math.abs(a.answer) ? 'Right size, but check the sign.' : 'Not quite. Check the power of ten.' };
      // Close enough is close enough: within half a percent of a rounded answer.
      if (v === 'exact' || v === 'rounded' || (!(Number.isInteger(a.answer) && Math.abs(a.answer) < 1e7) && Math.abs(got - a.answer) <= 0.005 * Math.abs(a.answer))) return { ok: true };
      // What the calculator shows for the line it was told to type (2 × 15.999 = 31.998) counts for a rounded 32.
      if (a.calc && !Number.isInteger(got) && Math.abs(got - a.answer) <= 1e-4 * Math.abs(a.answer)) return { ok: true };
      for (const [wrong, note] of a.slip ?? []) if (Math.abs(got - wrong) <= 0.005 * Math.max(1, Math.abs(wrong))) return { ok: false, feedback: note };
      if (Math.abs(got + a.answer) <= 0.005 * Math.abs(a.answer)) return { ok: false, feedback: 'Right size, but check the sign.' };
      if (v === 'roundMore') return { ok: false, feedback: 'Close. Give one more decimal place.' };
      return { ok: false, feedback: 'Not quite. Check each piece, or ask for a hint.' };
    },
  };
}

/** A multiple-choice question: the first option is the right one (they're shown in a mixed order). */
export function askPick(a: AskBase & { options: string[]; wrong?: string }): LessonDecision {
  const right = a.options[0];
  const unique = [...new Set(a.options)];
  const seed = [...a.prompt].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
  const r = rng(seed);
  const mixed = unique.map((o) => ({ o, k: r() })).sort((x, y) => x.k - y.k).map((x) => x.o);
  const id = (o: string) => `o${unique.indexOf(o)}`;
  return {
    id: a.id,
    teach: a.teach,
    prompt: a.prompt,
    context: a.context,
    why: signs(a.why),
    input: { kind: 'choice', options: mixed.map((o) => ({ id: id(o), label: o })) },
    hints: [a.hint ?? a.teach, `It’s “${right}”.`],
    after: a.after,
    answer: id(right),
    check: (got) => (got === id(right) ? { ok: true } : { ok: false, feedback: a.wrong ?? 'Not that one. Have another look at the idea above.' }),
  };
}

// ─── Making problems ───────────────────────────────────────────────────

export const int = (r: Rng, lo: number, hi: number) => lo + Math.floor(r() * (hi - lo + 1));
export const pick = <T,>(r: Rng, xs: readonly T[]): T => xs[Math.floor(r() * xs.length)];
export const nz = (r: Rng, lo: number, hi: number): number => {
  for (;;) {
    const v = int(r, lo, hi);
    if (v) return v;
  }
};
export const khan = (kind: KhanLink['kind'], title: string, url: string): KhanLink => ({ kind, title, url });
