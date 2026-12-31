import { plainDecimal } from '../math/typed';
import { runProcedure, type Answer, type RunResult } from '../math/formula/procedure';
import { equationMarkup } from '../math/formula/sheet';
import type { RanProcedure } from '../links/sheet';
import { fromSI, parseUnit } from '../math/formula/units';
import type { Step } from '../math/steps';
import type { Markup } from '../math/markup';

/**
 * Kinematics: motion with constant acceleration. Four kinds of problem, each a
 * set of textbook formulas handed to the formula engine (math/formula), which
 * does every calculation, checks units, and writes the steps. This file only
 * decides which formulas fit what was given, and says what's being assumed.
 */
export type KinMode = 'suvat' | 'fall' | 'projectile' | 'river';

export const KIN_MODES: { id: KinMode; label: string; title: string }[] = [
  { id: 'suvat', label: 'Constant a', title: 'Any three of v₀, v, a, t and d give the other two' },
  { id: 'fall', label: 'Free fall', title: 'Dropped (or thrown straight down) from a height' },
  { id: 'projectile', label: 'Projectile', title: 'Launched at an angle' },
  { id: 'river', label: 'River crossing', title: 'A boat aimed straight across a moving river' },
];

/** A quantity's input box: its key in the inputs, its letter in the formulas, and the units on offer. */
export interface KinField {
  key: string;
  name: string;
  label: string;
  units: string[];
  /** Filled in when left blank (launch height 0, starting speed 0). */
  blankMeans?: string;
}

const SPEED = ['m/s', 'km/h', 'mph', 'ft/s'];
const LENGTH = ['m', 'cm', 'km', 'ft'];
const TIME = ['s', 'min', 'h'];
const ACCEL = ['m/s^2', 'ft/s^2'];

export const KIN_FIELDS: Record<KinMode, KinField[]> = {
  suvat: [
    { key: 'v0', name: 'v_0', label: 'Starting velocity v₀', units: SPEED },
    { key: 'v', name: 'v', label: 'Final velocity v', units: SPEED },
    { key: 'a', name: 'a', label: 'Acceleration a', units: ACCEL },
    { key: 't', name: 't', label: 'Time t', units: TIME },
    { key: 'd', name: 'd', label: 'Displacement d', units: LENGTH },
  ],
  fall: [
    { key: 'h', name: 'h', label: 'Height it falls h', units: LENGTH },
    { key: 't', name: 't', label: 'Time to fall t', units: TIME },
    { key: 'v', name: 'v', label: 'Speed at the bottom v', units: SPEED },
    { key: 'v0', name: 'v_0', label: 'Thrown down at v₀', units: SPEED, blankMeans: '0' },
  ],
  projectile: [
    { key: 'v0', name: 'v_0', label: 'Launch speed v₀', units: SPEED },
    { key: 'angle', name: 'θ', label: 'Launch angle θ', units: ['°'] },
    { key: 'y0', name: 'y_0', label: 'Launch height', units: LENGTH, blankMeans: '0' },
  ],
  river: [
    { key: 'vb', name: 'v_b', label: 'Boat speed (in still water)', units: SPEED },
    { key: 'vc', name: 'v_c', label: 'Current speed', units: SPEED },
    { key: 'w', name: 'w', label: 'River width', units: LENGTH },
  ],
};

/** What each mode can find. Suvat and free fall find one chosen letter; the others find everything. */
export const KIN_FINDS: Partial<Record<KinMode, string[]>> = { suvat: ['v0', 'v', 'a', 't', 'd'], fall: ['h', 't', 'v'] };

export const G_CHOICES = ['9.8', '9.81', '10'] as const;

/**
 * g as the solvers use it: one of the menu's choices, or any other positive number
 * (a linked Formula window can set it to anything, to see what changes). Otherwise 9.8.
 */
export function readG(raw: string | undefined): string {
  const v = (raw ?? '').trim();
  if ((G_CHOICES as readonly string[]).includes(v)) return v;
  return /^(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?$/i.test(v) && Number(v) > 0 ? v : '9.8';
}

/** The g menu: its choices, plus a custom value when one is set. */
export function gOptions(raw: string | undefined): { id: string; label: string }[] {
  const g = readG(raw);
  const base = G_CHOICES.map((x) => ({ id: x as string, label: `${x} m/s²` }));
  return (G_CHOICES as readonly string[]).includes(g) ? base : [...base, { id: g, label: `${g} m/s² (custom)` }];
}

export const KIN_EMPTY: Record<string, string> = {
  mode: 'suvat',
  find: 'v',
  g: '9.8',
  ...Object.fromEntries(Object.values(KIN_FIELDS).flatMap((fs) => fs.flatMap((f) => [[f.key, ''], [`${f.key}U`, f.units[0]]]))),
};

/** One of the constant-acceleration equations, and the letter it leaves out. */
interface KinEq {
  id: string;
  text: string;
  skips: string;
}

export const SUVAT_EQS: KinEq[] = [
  { id: 'no-d', text: 'v = v_0 + a t', skips: 'd' },
  { id: 'no-v', text: 'd = v_0 t + 1/2 a t^2', skips: 'v' },
  { id: 'no-t', text: 'v^2 = v_0^2 + 2 a d', skips: 't' },
  { id: 'no-a', text: 'd = 1/2 (v_0 + v) t', skips: 'a' },
  { id: 'no-v0', text: 'd = v t - 1/2 a t^2', skips: 'v_0' },
];

/** Free fall, measured downward from where it starts: g is positive. */
export const FALL_EQS: KinEq[] = [
  { id: 'no-h', text: 'v = v_0 + g t', skips: 'h' },
  { id: 'no-v', text: 'h = v_0 t + 1/2 g t^2', skips: 'v' },
  { id: 'no-t', text: 'v^2 = v_0^2 + 2 g h', skips: 't' },
];

export interface KinAnswer {
  name: string;
  /** Rounded, with its unit: "35.3 m". */
  text: string;
  markup: Markup;
  /** In SI units, for figures and checking lessons. */
  si: number;
  /** The other value that fits, when two do (a ball passing a height going up and coming down). */
  others?: string[];
  othersSI?: number[];
}

export type KinResult =
  | {
      ok: true;
      mode: KinMode;
      answers: KinAnswer[];
      /** Every known and found value in SI, by letter. */
      si: Record<string, number>;
      steps: Step[];
      assumptions: string[];
      /** The equation used (suvat and free fall), with the letter it leaves out. */
      equation?: KinEq;
      /** The other equations that were on offer, for the lesson's choice. */
      choices?: KinEq[];
      checks: string[];
      warnings: string[];
      /** Exactly what went to the formula engine, for a linked Formula window (links/sheet.ts). */
      run: RanProcedure;
    }
  | { ok: false; error: string; field?: string };

const NUMBER = /^[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?$/i;

/** One box's text, checked: a plain number (the unit has its own menu). */
function readBox(inputs: Record<string, string>, f: KinField): { value: string; unit: string } | null | { error: string } {
  let raw = plainDecimal((inputs[f.key] ?? '').trim(), f.units.includes(inputs[`${f.key}U`]) ? inputs[`${f.key}U`] : f.units[0]);
  if (!raw && f.blankMeans !== undefined) raw = f.blankMeans;
  if (!raw) return null;
  if (!NUMBER.test(raw)) return { error: /[a-z°/]/i.test(raw) ? `Just the number in ${f.label}: pick its unit in the menu next to it.` : `${f.label} should be a number, like 12 or 3.5.` };
  const unit = f.units.includes(inputs[`${f.key}U`]) ? inputs[`${f.key}U`] : f.units[0];
  return { value: raw, unit };
}

const plainName = (n: string) => n.replace('_0', '₀');

/** Works out a kinematics problem. Never throws. */
export function solveKinematics(inputs: Record<string, string>): KinResult {
  const mode = (KIN_MODES.some((m) => m.id === inputs.mode) ? inputs.mode : 'suvat') as KinMode;
  const fields = KIN_FIELDS[mode];
  const finds = KIN_FINDS[mode];
  const find = finds ? (finds.includes(inputs.find) ? inputs.find : finds[0]) : null;
  const given: { name: string; value: string }[] = [];
  const known = new Set<string>();
  for (const f of fields) {
    if (f.key === find) continue;
    const r = readBox(inputs, f);
    if (r && 'error' in r) return { ok: false, error: r.error, field: f.key };
    if (r) {
      given.push({ name: f.name, value: `${r.value} ${r.unit}` });
      known.add(f.name);
    }
  }
  const g = readG(inputs.g);
  const units: Record<string, string> = {};
  const unitOf = (key: string) => {
    const f = fields.find((x) => x.key === key)!;
    return f.units.includes(inputs[`${key}U`]) ? inputs[`${key}U`] : f.units[0];
  };

  let equations: string[];
  const constraints: string[] = [];
  const assumptions: string[] = [];
  let equation: KinEq | undefined;
  let choices: KinEq[] | undefined;
  let want: string[];

  if (mode === 'suvat' || mode === 'fall') {
    const f = fields.find((x) => x.key === find)!;
    const eqs = mode === 'suvat' ? SUVAT_EQS : FALL_EQS;
    const vars = mode === 'suvat' ? ['v_0', 'v', 'a', 't', 'd'] : ['v_0', 'v', 't', 'h'];
    const need = mode === 'suvat' ? 3 : 2; // free fall always knows g
    const have = vars.filter((v) => known.has(v));
    if (have.length < need) {
      const missing = fields.filter((x) => x.key !== find && !known.has(x.name)).map((x) => x.label.replace(/ [^ ]+$/, ''));
      return {
        ok: false,
        error:
          mode === 'suvat'
            ? `Give any three of the other four to find ${f.label.toLowerCase()}. Still empty: ${missing.join(', ').toLowerCase()}.`
            : `Give the ${missing.filter((m) => !/thrown/i.test(m)).join(' or ').toLowerCase()} too.`,
        field: fields.find((x) => x.key !== find && !known.has(x.name))?.key,
      };
    }
    // The equation that has the unknown and leaves out a letter that's neither given nor asked for; with everything given, the first that fits.
    equation = eqs.find((e) => {
      const inEq = vars.filter((v) => v !== e.skips);
      return inEq.includes(f.name) && inEq.every((v) => v === f.name || known.has(v));
    });
    if (!equation) return { ok: false, error: 'Those values don’t pin it down. Give a different set of three.' };
    choices = eqs;
    equations = [equation.text];
    if (mode === 'fall') given.push({ name: 'g', value: `${g} m/s^2` });
    want = [f.name];
    units[f.name] = unitOf(f.key);
    if (equation.text.includes('t')) constraints.push('t >= 0');
    // v from v² has two signs: take the one moving the same way as v₀, and say so.
    if (equation.skips === 't' && (f.name === 'v' || f.name === 'v_0')) {
      const other = f.name === 'v' ? 'v_0' : 'v';
      const sign = Number((given.find((x) => x.name === other)?.value ?? '0').split(' ')[0]);
      constraints.push(mode === 'fall' || sign >= 0 ? `${f.name} >= 0` : `${f.name} <= 0`);
      if (mode === 'suvat') assumptions.push(`It keeps moving the same way, so ${plainName(f.name)} has the same sign as ${plainName(other)}. If it turned around, ${plainName(f.name)} is the negative of this answer.`);
    }
    assumptions.unshift(mode === 'suvat' ? 'The acceleration stays the same the whole time.' : `Down is positive, g = ${g} m/s², and there's no air resistance.`);
  } else if (mode === 'projectile') {
    if (!known.has('v_0') || !known.has('θ')) {
      const missing = !known.has('v_0') ? 'v0' : 'angle';
      return { ok: false, error: 'Give the launch speed and the launch angle.', field: missing };
    }
    const angle = Number(given.find((x) => x.name === 'θ')!.value.split(' ')[0]);
    if (!(angle >= 0 && angle <= 90)) return { ok: false, error: 'Give a launch angle from 0° (level) to 90° (straight up).', field: 'angle' };
    const y0 = Number(given.find((x) => x.name === 'y_0')!.value.split(' ')[0]);
    if (y0 < 0) return { ok: false, error: 'Give the launch height above where it lands, 0 or more.', field: 'y0' };
    given.push({ name: 'g', value: `${g} m/s^2` });
    equations = ['v_x = v_0 cos(θ)', 'v_y = v_0 sin(θ)', y0 === 0 ? 'T = 2 v_y / g' : 'T = (v_y + sqrt(v_y^2 + 2 g y_0)) / g', 'R = v_x T', 'H = y_0 + v_y^2 / (2 g)', 'v_f = sqrt(v_x^2 + (v_y - g T)^2)'];
    if (angle === 0 && y0 === 0) return { ok: false, error: 'Launched level from the ground, it lands at once. Give an angle above 0°, or a launch height.', field: 'angle' };
    want = ['T', 'R', 'H', 'v_f'];
    for (const n of ['R', 'H']) units[n] = unitOf('y0');
    units.v_f = unitOf('v0');
    assumptions.push(y0 === 0 ? 'It lands at the height it was launched from.' : 'It lands on level ground below the launch point.', `No air resistance, g = ${g} m/s².`);
  } else {
    for (const k of ['vb', 'vc', 'w'] as const) {
      const f = fields.find((x) => x.key === k)!;
      if (!known.has(f.name)) return { ok: false, error: `Give the ${f.label.toLowerCase()} too.`, field: k };
    }
    if (Number(given.find((x) => x.name === 'v_b')!.value.split(' ')[0]) <= 0) return { ok: false, error: 'The boat needs some speed to get across.', field: 'vb' };
    equations = ['v = sqrt(v_b^2 + v_c^2)', 'θ = atan(v_c / v_b)', 't = w / v_b', 'x = v_c t'];
    want = ['v', 'θ', 't', 'x'];
    units.v = unitOf('vb');
    units.x = unitOf('w');
    assumptions.push('The boat points straight across, and the current is the same everywhere.', 'θ is measured from straight across, downstream.');
  }

  const result: RunResult = runProcedure({ given, equations, find: want, units, constraints, options: { sigFigs: 3, angle: 'deg' } });
  if (!result.ok || !result.answers.length) {
    const p = result.problems[0];
    return { ok: false, error: physicsError(p?.message ?? 'UJI couldn’t work that out from those values.', mode) };
  }
  const si: Record<string, number> = {};
  for (const [k, a] of Object.entries(result.values)) si[k] = a.value.v;
  const answers = result.answers.map((a) => kinAnswer(a, units[a.name]));
  return { ok: true, mode, answers, si, steps: result.steps, assumptions, equation, choices, checks: result.checks, warnings: result.warnings, run: { given, equations, find: want, units, constraints } };
}

function kinAnswer(a: Answer, unit: string | undefined): KinAnswer {
  const othersSI = a.others?.map((o) => {
    const n = Number(o.replace(/−/g, '-').replace(/[^\d.eE+-].*$/, ''));
    if (!unit || !Number.isFinite(n)) return n;
    try {
      return n * parseUnit(unit).factor;
    } catch {
      return n;
    }
  });
  return { name: a.name, text: a.text, markup: a.markup, si: a.value.v, ...(a.others?.length ? { others: a.others, othersSI } : {}) };
}

/** The engine's wording, with a physics reason where one is clear. */
function physicsError(msg: string, mode: KinMode): string {
  if (/square root of a negative|negative number under|^No value of/i.test(msg))
    return mode === 'suvat' ? 'No real answer: with that acceleration it never reaches that displacement (or speed). Check the signs: slowing down means a and v₀ point opposite ways.' : msg;
  if (/couldn't find|no value fits|none of the answers/i.test(msg)) return 'No time 0 or later fits those values. Check the signs of v₀, a and d.';
  return msg;
}

/** A value in one of the box units, for figure labels: 35.3 m stays m; launch height in ft shows ft. */
export function inBoxUnit(si: number, unit: string): number {
  try {
    return fromSI({ v: si, dim: parseUnit(unit).dim }, parseUnit(unit));
  } catch {
    return si;
  }
}

/** Points along a projectile's path, from the same numbers the answer used. */
export function projectilePath(si: Record<string, number>, n = 48): { x: number; y: number }[] {
  const { v_x, v_y, g, T, y_0 } = si;
  if (![v_x, v_y, g, T].every(Number.isFinite)) return [];
  const y0 = y_0 ?? 0;
  return Array.from({ length: n + 1 }, (_, i) => {
    const t = (T * i) / n;
    return { x: v_x * t, y: Math.max(0, y0 + v_y * t - 0.5 * g * t * t) };
  });
}

/** An equation as markup, for the lesson's choice. */
export const eqMarkup = (e: KinEq) => equationMarkup(e.text, ['v_0', 'y_0']) ?? e.text;
