import { plainDecimal } from '../math/typed';
import { runProcedure, type Answer, type RunResult } from '../math/formula/procedure';
import { equationMarkup } from '../math/formula/sheet';
import { formatDim, parseUnit, type Dim } from '../math/formula/units';
import { nameMarkup, namePlain } from '../math/formula/format';
import type { Step } from '../math/steps';
import type { Markup } from '../math/markup';
import type { LessonDecision } from '../math/lessons';
import type { LessonGuide } from '../math/teaching';
import type { KhanLink } from '../data/khan';
import type { Quantity } from '../links/types';
import { screenUnit, type RanProcedure } from '../links/sheet';
import { asPercent } from '../math/answerText';
import { checkMeasured, withScale } from './lesson';
import { readG } from './kinematics';

/**
 * A physics subject as data: its modes, each a handful of boxes and the
 * textbook formulas that connect them. The formula engine (math/formula) does
 * every calculation, checks units and writes the steps; this file reads the
 * boxes, picks what to find, and turns the result into answers and a lesson.
 *
 * Kinematics came first and is written by hand (kinematics.ts); every other
 * mechanics window (Forces, Energy, Momentum, Circular motion, Rotation,
 * Oscillations, Fluids) is a topic in physics/topics/.
 */

export type Inputs = Record<string, string>;

export interface PField {
  /** Its key in the window's inputs. The unit is stored under `${key}U`. */
  key: string;
  /** Its letter in the formulas, like 'm' or 'F_net'. */
  name: string;
  label: string;
  /** Units on offer; the first is the default. [''] for a plain number. */
  units: string[];
  /** Used when the box is left empty (a launch height of 0). */
  blankMeans?: string;
  /** May be left empty, and then just isn't given. */
  optional?: boolean;
  /** Negative values make sense (a velocity to the left). Otherwise they're refused. */
  signed?: boolean;
  /** Shown faintly in the empty box. */
  placeholder?: string;
  /** Only shown (and read) when this says so, usually because of a choice above the boxes. */
  when?: (inputs: Inputs) => boolean;
}

export interface PChoice {
  key: string;
  label: string;
  options: { id: string; label: string; title?: string }[];
}

/** What a mode's functions can read. */
export interface Ctx {
  inputs: Inputs;
  /** The key of the box being found, if the mode finds one. */
  find: string | null;
  /** A box's value in SI units, or null when it's empty or being found. */
  si: (key: string) => number | null;
  choice: (key: string) => string;
  /** g as typed in the menu, like "9.8". */
  g: string;
}

export interface PMode {
  id: string;
  label: string;
  title: string;
  fields: PField[];
  /** Keys of the boxes the student can choose to find (one at a time). */
  finds?: string[];
  /** Letters found as well (or, without `finds`, the letters found). */
  want?: string[] | ((c: Ctx) => string[]);
  equations: string[] | ((c: Ctx) => string[]);
  constraints?: string[] | ((c: Ctx) => string[]);
  /** Gravity's g, from the menu next to the boxes. */
  usesG?: boolean;
  consts?: { name: string; value: string }[] | ((c: Ctx) => { name: string; value: string }[]);
  choices?: PChoice[];
  /** The unit for a found letter that isn't a box: a box key (use that box's unit) or a unit. */
  out?: Record<string, string>;
  /** How answers round, when 3 significant figures isn't right (money to the cent). */
  round?: { sigFigs?: number; decimals?: number; plain?: boolean };
  /** Labels for found letters that aren't boxes. */
  labels?: Record<string, string>;
  /** Letters shown as the main answer; the rest go under it. Default: the first found. */
  main?: string[] | ((c: Ctx) => string[]);
  assumptions: (c: Ctx) => string[];
  /** Physics sense checks before running, like "the mass must be more than 0". */
  check?: (c: Ctx) => { error: string; field?: string } | null;
  /** After running: an extra line about what the answer means (it floats, it doesn't slide). */
  verdict?: (si: Record<string, number>, c: Ctx) => string | null;
  /** The lesson's teaching for a found letter. Without it, the lesson uses the formula it comes from. */
  teach?: Record<string, { teach: string; prompt?: string; why: string }>;
  guide: (r: TopicOk) => Omit<LessonGuide, 'khan'>;
}

export interface TopicDef {
  id: string;
  title: string;
  modes: PMode[];
  khan: KhanLink[] | ((mode: string) => KhanLink[]);
}

export interface TopicAnswer {
  name: string;
  text: string;
  markup: Markup;
  si: number;
  others?: string[];
}

export type TopicOk = {
  ok: true;
  topic: string;
  mode: PMode;
  find: string | null;
  inputs: Inputs;
  answers: TopicAnswer[];
  main: TopicAnswer[];
  /** Every known and found value in SI, by letter (angles in radians). */
  si: Record<string, number>;
  dims: Record<string, { dim: Dim; angle?: boolean }>;
  steps: Step[];
  /** The formulas this problem used (some modes pick them from what's given). */
  equations: string[];
  /** Exactly what went to the formula engine, for a linked Formula window (links/sheet.ts). */
  run: RanProcedure;
  assumptions: string[];
  verdict: string | null;
  checks: string[];
  warnings: string[];
};
export type TopicResult = TopicOk | { ok: false; error: string; field?: string };

const NUMBER = /^[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?$/i;

export const unitOf = (inputs: Inputs, f: PField) => (f.units.includes(inputs[`${f.key}U`]) ? inputs[`${f.key}U`] : f.units[0]);

function readBox(inputs: Inputs, f: PField): { value: string; unit: string } | null | { error: string } {
  let raw = plainDecimal((inputs[f.key] ?? '').trim(), unitOf(inputs, f) || undefined);
  if (!raw && f.blankMeans !== undefined) raw = f.blankMeans;
  if (!raw) return null;
  const short = f.label.replace(/\s+\S+$/, '');
  if (!NUMBER.test(raw)) return { error: /[a-z°/]/i.test(raw) && f.units[0] ? `Just the number in ${short}: pick its unit in the menu next to it.` : `${short} should be a number, like 12 or 3.5.` };
  if (!f.signed && Number(raw) < 0) return { error: `${short} can't be negative here.` };
  const size = Math.abs(Number(raw));
  if (size > 1e75 || (size !== 0 && size < 1e-75)) return { error: `${short} is too ${size > 1 ? 'big' : 'small'} for UJI to work with.` };
  return { value: raw, unit: unitOf(inputs, f) };
}

/** A value in a box, as SI. */
function toSIValue(value: number, unit: string): number {
  if (!unit) return value;
  try {
    const u = parseUnit(unit);
    return value * u.factor + (u.offset ?? 0);
  } catch {
    return value;
  }
}

/** The mode these inputs are in, with only the boxes that apply. */
export const modeOf = (t: TopicDef, inputs: Inputs): PMode => {
  const m = t.modes.find((x) => x.id === inputs.mode) ?? t.modes[0];
  if (!m.fields.some((f) => f.when)) return m;
  const fields = m.fields.filter((f) => !f.when || f.when(inputs));
  return { ...m, fields, finds: m.finds?.filter((k) => fields.some((f) => f.key === k)) };
};
export const findOf = (m: PMode, inputs: Inputs) => (m.finds ? (m.finds.includes(inputs.find) ? inputs.find : m.finds[0]) : null);
const list = <T>(v: T[] | ((c: Ctx) => T[]) | undefined, c: Ctx): T[] => (typeof v === 'function' ? v(c) : (v ?? []));

/** The empty inputs for a topic: every box blank, every unit and choice at its first option. */
export function topicEmpty(t: TopicDef): Inputs {
  const out: Inputs = { mode: t.modes[0].id, find: t.modes[0].finds?.[0] ?? '', g: '9.8' };
  for (const m of t.modes) {
    for (const f of m.fields) {
      out[f.key] ??= '';
      out[`${f.key}U`] ??= f.units[0];
    }
    for (const c of m.choices ?? []) out[c.key] ??= c.options[0].id;
  }
  return out;
}

/** Works out one problem in a topic. Never throws. */
export function solveTopic(t: TopicDef, inputs: Inputs): TopicResult {
  const mode = modeOf(t, inputs);
  const find = findOf(mode, inputs);
  const g = readG(inputs.g);
  const read: Record<string, { value: string; unit: string }> = {};
  const given: { name: string; value: string }[] = [];
  const missing: PField[] = [];
  for (const f of mode.fields) {
    if (f.key === find) continue;
    const r = readBox(inputs, f);
    if (r && 'error' in r) return { ok: false, error: r.error, field: f.key };
    if (!r) {
      if (!f.optional) missing.push(f);
      continue;
    }
    read[f.key] = r;
    given.push({ name: f.name, value: r.unit ? `${r.value} ${r.unit}` : r.value });
  }
  const ctx: Ctx = {
    inputs,
    find,
    g,
    si: (key) => (read[key] ? toSIValue(Number(read[key].value), read[key].unit) : null),
    choice: (key) => {
      const c = mode.choices?.find((x) => x.key === key);
      return c && c.options.some((o) => o.id === inputs[key]) ? inputs[key] : (c?.options[0].id ?? '');
    },
  };
  if (missing.length) {
    const names = missing.map((f) => f.label.replace(/\s+\S+$/, '').toLowerCase());
    return { ok: false, error: `Give the ${names.length > 2 ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}` : names.join(' and ')} too.`, field: missing[0].key };
  }
  const bad = mode.check?.(ctx);
  if (bad) return { ok: false, ...bad };
  if (mode.usesG) given.push({ name: 'g', value: `${g} m/s^2` });
  given.push(...list(mode.consts, ctx));

  const findField = find ? mode.fields.find((f) => f.key === find) : undefined;
  const want = [...(findField ? [findField.name] : []), ...list(mode.want, ctx).filter((n) => n !== findField?.name)];
  const units: Record<string, string> = {};
  if (findField && unitOf(inputs, findField)) units[findField.name] = unitOf(inputs, findField);
  for (const [name, u] of Object.entries(mode.out ?? {})) {
    const box = mode.fields.find((f) => f.key === u);
    const unit = box ? unitOf(inputs, box) : u;
    if (unit) units[name] = unit;
  }
  const equations = list(mode.equations, ctx);
  const constraints = list(mode.constraints, ctx);
  const result: RunResult = runProcedure({
    given,
    equations,
    find: want,
    units,
    constraints,
    options: { sigFigs: 3, angle: 'deg', ...mode.round },
  });
  if (!result.ok || !result.answers.length) {
    return { ok: false, error: friendlyError(result.problems[0]?.message) };
  }
  const si: Record<string, number> = {};
  const dims: TopicOk['dims'] = {};
  for (const [k, a] of Object.entries(result.values)) {
    si[k] = a.value.v;
    dims[k] = { dim: a.value.dim, angle: a.value.angle };
  }
  const answers = result.answers.map(toAnswer);
  const mainNames = list(mode.main, ctx);
  const main = mainNames.length ? answers.filter((a) => mainNames.includes(a.name)) : answers.slice(0, 1);
  return {
    ok: true,
    topic: t.id,
    mode,
    find,
    inputs,
    answers,
    main: main.length ? main : answers.slice(0, 1),
    si,
    dims,
    steps: result.steps,
    equations,
    run: { given, equations, find: want, units, constraints },
    assumptions: mode.assumptions(ctx),
    verdict: mode.verdict?.(si, ctx) ?? null,
    checks: result.checks,
    warnings: result.warnings,
  };
}

const toAnswer = (a: Answer): TopicAnswer => ({ name: a.name, text: a.text, markup: a.markup, si: a.value.v, ...(a.others?.length ? { others: a.others } : {}) });

function friendlyError(msg: string | undefined): string {
  if (!msg) return 'UJI couldn’t work that out from those values.';
  if (/square root of a negative|negative number under/i.test(msg)) return 'No real answer with those values: something would have to be the square root of a negative. Check the numbers (and their signs).';
  return msg;
}

/** What each letter stands for, in words, for a linked Formula window: { m: 'Mass' }. */
export function topicMeanings(r: TopicOk): Record<string, string> {
  const out: Record<string, string> = {};
  for (const name of Object.keys(r.si)) {
    const sym = namePlain(name);
    const label = labelOf(r.mode, name);
    out[name] = label.endsWith(` ${sym}`) ? label.slice(0, -sym.length - 1) : label;
  }
  if ('g' in out && out.g === 'g') out.g = 'Gravity';
  return out;
}

/** A found or given letter's label for the answer card. */
export function labelOf(mode: PMode, name: string): string {
  return mode.labels?.[name] ?? mode.fields.find((f) => f.name === name)?.label ?? namePlain(name);
}

// ─── Sharing with linked windows ───────────────────────────────────────

/** Every known and found value, in SI, for linked windows. */
export function topicQuantities(r: TopicOk): Quantity[] {
  const out: Quantity[] = [];
  for (const [name, value] of Object.entries(r.si)) {
    if (!Number.isFinite(value)) continue;
    const d = r.dims[name];
    const label = labelOf(r.mode, name);
    if (d?.angle) {
      out.push({ key: name, label, symbol: namePlain(name), value: (value * 180) / Math.PI, unit: '°', dim: 'angle' });
      continue;
    }
    // Torque isn't energy, though both come out in kg·m²/s².
    const unit = d ? formatDim(d.dim).replace(/^J$/, name.startsWith('τ') ? 'N·m' : 'J') : '';
    // An efficiency is worked with as 0.3, but its box can be in %.
    const share = !unit && r.mode.fields.some((f) => f.name === name && f.units.includes('%'));
    const shown = unit ? screenUnit(r.run, name) : undefined;
    out.push({ key: name, label, symbol: namePlain(name), value, unit: unit || undefined, ...(shown && shown !== unit ? { shown } : {}), ...(share ? { dim: 'fraction' } : {}) });
  }
  return out;
}

// ─── Lessons ───────────────────────────────────────────────────────────

const shownNumber = (a: TopicAnswer) => Number(a.text.replace(/−/g, '-').replace(/[^\d.eE+-].*$/, ''));
const shownUnit = (a: TopicAnswer) => a.text.replace(/^[^ ]+\s*/, '').replace(/^[−\d.,]+$/, '');
const othersNumbers = (a: TopicAnswer) => (a.others ?? []).map((o) => Number(o.replace(/−/g, '-').replace(/[^\d.eE+-].*$/, '')));

/** The formula a letter comes from, as markup: the first one with that letter on its left, else the first that uses it. */
function formulaFor(r: TopicOk, name: string): Markup | null {
  const eqs = r.equations;
  const names = [...Object.keys(r.si)];
  const pick = eqs.find((e) => e.split('=')[0].trim() === name) ?? eqs.find((e) => new RegExp(`(^|[^A-Za-z_])${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^A-Za-z_0-9]|$)`).test(e));
  return pick ? equationMarkup(pick, names) : null;
}

/** Lesson mode: work out each found value in turn, with the formula it comes from. */
export function buildTopicLesson(r: TopicOk): LessonDecision[] {
  // In the order the formulas work them out, so each step builds on the last.
  const eqs = r.equations;
  const at = (name: string) => {
    const i = eqs.findIndex((e) => e.split('=')[0].trim() === name);
    return i < 0 ? eqs.length : i;
  };
  const ordered = [...r.answers].sort((x, y) => at(x.name) - at(y.name));
  return ordered.map((a, i) => {
    const t = r.mode.teach?.[a.name];
    const eq = formulaFor(r, a.name);
    const n = shownNumber(a);
    const unit = shownUnit(a);
    return {
      id: `${a.name}-${i}`,
      teach: t?.teach ?? (eq ? `Use $${eq}$. Rearrange it for $${nameMarkup(a.name)}$ if you need to, then put the values in.` : undefined),
      prompt: `${t?.prompt ?? `What is $${nameMarkup(a.name)}$ (${labelOf(r.mode, a.name).replace(/\s+\S+$/, '').toLowerCase()})?`}${unit ? ` Give it in ${unit}.` : ''}`,
      why: t?.why ?? `${a.text}.`,
      input: { kind: 'number', label: namePlain(a.name) },
      helper: 'calculator',
      hints: ['Put the known values into the formula, then use the calculator.', `It comes out to about ${a.text}.`],
      after: `${nameMarkup(a.name)} = ${a.markup}`,
      answer: String(n),
      check: (raw) => checkMeasured(asPercent(raw, unit === '%' ? 'in %' : ''), [...withScale(n, unit), ...othersNumbers(a)]),
    };
  });
}

export function guideTopic(t: TopicDef, r: TopicOk): LessonGuide {
  return { ...r.mode.guide(r), khan: typeof t.khan === 'function' ? t.khan(r.mode.id) : t.khan };
}

/** The formulas a solved problem used, as markup, for "Formula used" under the answer. */
export function topicEquations(r: TopicOk): Markup[] {
  const names = Object.keys(r.si);
  return r.equations
    .map((e) => equationMarkup(e, names))
    .filter((m): m is string => !!m);
}
