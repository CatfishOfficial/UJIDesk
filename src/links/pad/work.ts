import { evaluate, FormulaError, type Value } from '../../math/formula/evaluate';
import { roundNumber } from '../../math/formula/format';
import { naturalUnit } from '../../math/formula/natural';
import { NONE, dimEq, formatDim, fromSI, isNone, toSI, type Unit } from '../../math/formula/units';
import { linkUnit } from '../units';
import { PadError, partsOf, readExpr, snapsIn, type Compare, type Format, type PadExpr, type PadNode } from './expr';

/**
 * Works out a scratchpad expression with the values linked windows share.
 * Values are kept in SI at full precision, each with the unit it's written in,
 * and only rounded when they're shown.
 */

/** A value worked out, as a token keeps it. */
export interface Held {
  v: number;
  dim: number[];
  angle?: boolean;
  /** A plain number, with no unit. */
  bare?: boolean;
  /** The unit it's written in. None: SI. */
  unit?: string;
  /** A change in temperature: 10 °C more, not 10 °C on a thermometer. */
  change?: boolean;
  /** True or false, or words: not a number at all, so `v` is NaN. */
  truth?: boolean;
  words?: string;
}

/** One of the note's own functions, with everything it needs to be worked out. */
export interface PadFn {
  params: string[];
  /** What it works out, as typed. */
  body: string;
  refs: Record<string, Ref>;
  snaps?: Record<string, Snap>;
}

/** Where a name's value comes from. Kept with the token, with the last value it had. */
export interface Ref {
  /** The window, or 'note' for a name defined in this note. */
  from: string;
  /** Which of its values. For a name in this note, the definition's own id: two can share a name. */
  key: string;
  title: string;
  symbol: string;
  label: string;
  value: number;
  unit?: string;
  shown?: string;
  /** Its formula, like "v = f·λ". */
  formula?: string;
  /** The value of a name from this note. */
  held?: Held;
  /** It's a name still waiting for a value. */
  slot?: boolean;
  fn?: PadFn;
}

/** Something needed has no value yet: nothing's wrong, there's just nothing to show. */
export class Waiting extends PadError {}

/** A value from inside [ ], and when it was taken. */
export interface Snap {
  held: Held;
  at: number;
}

export type Mark = 'yes' | 'edge' | 'no';
export const SIGNS: Record<Mark, string> = { yes: '✓', edge: '=', no: '✗' };

export interface Work {
  /** The name's value now, or what's wrong with it. */
  get: (key: string) => Ref;
  snaps: Record<string, Snap>;
  now: number;
  /** How many functions in it is. */
  deep?: number;
}

export interface Answer {
  /** As it's written on the page. */
  text: string;
  held?: Held;
  mark?: Mark;
  /** Every value taken for a [ ] inside. */
  snaps: Record<string, Snap>;
}

const val = (h: Held): Value => ({ v: h.v, dim: h.dim, ...(h.angle ? { angle: true } : {}), ...(h.bare ? { bare: true } : {}) });
const unitOf = (h: Held): Unit | null => (h.unit ? linkUnit(h.unit) : null);
const isOffset = (h: Held) => !h.change && unitOf(h)?.offset !== undefined;
const plain = (v: number): Held => ({ v, dim: [...NONE], bare: true });
const truth = (is: boolean): Held => ({ v: NaN, dim: [...NONE], truth: is });
export const isNumber = (h: Held | undefined): boolean => !!h && h.truth === undefined && h.words === undefined;
/** A number, or a sentence about why it can't be one. */
function number(h: Held, n: PadNode): Held {
  if (h.words !== undefined) throw new PadError(`${say(n)} is words, so it can’t be part of a calculation.`);
  if (h.truth !== undefined) throw new PadError(`${say(n)} is true or false, so it can’t be part of a calculation.`);
  return h;
}

/** A linked value, in SI, remembering the unit it's written in on its own screen. */
export function heldFrom(q: { value: number; unit?: string; shown?: string }): Held {
  const u = q.unit ? linkUnit(q.unit) : null;
  if (!u) return plain(q.value);
  const s = toSI(q.value, u);
  const seen = q.shown ? linkUnit(q.shown) : null;
  return { v: s.v, dim: [...s.dim], ...(s.angle ? { angle: true } : {}), unit: seen && dimEq(seen.dim, u.dim) ? q.shown : q.unit };
}

const SAY: Record<Compare, string> = { '>': '>', '<': '<', '>=': '≥', '<=': '≤', '==': '=', '!=': '≠', '~': '≈' };
/** How a part of the expression is written, for messages. */
export function say(n: PadNode): string {
  switch (n.t) {
    case 'num': return `${String(n.v).replace('-', '−')}${n.unit ? ` ${n.unit}` : ''}`;
    case 'const': return n.name;
    case 'name': return n.key.replace(/"/g, '');
    case 'neg': return `−${say(n.a)}`;
    case 'fn': return `${n.name}(${say(n.a)})`;
    case 'round': return `round(${say(n.a)})`;
    case 'about': return `${n.what}(${say(n.a)})`;
    case 'snap': return `[${n.src}]`;
    case 'call': return `${n.f.key}(${n.args.map(say).join(', ')})`;
    case 'text': return `“${n.s}”`;
    case 'truth': return String(n.is);
    case 'cmp': return `${say(n.a)} ${SAY[n.op]} ${say(n.b)}${n.also ? ` ${SAY[n.also.op]} ${say(n.also.c)}` : ''}`;
    case 'near': return `near(${say(n.a)}, ${say(n.b)}, ${say(n.by)})`;
    case 'logic': return `${say(n.a)} ${n.op} ${say(n.b)}`;
    case 'not': return `not(${say(n.a)})`;
    case 'if': return `if(${say(n.c)}, …)`;
    case 'bin': {
      const tight = (x: PadNode) => (x.t === 'bin' && (n.op !== '+' && n.op !== '-') ? `(${say(x)})` : say(x));
      return n.op === '^' ? `${tight(n.a)}^${tight(n.b)}` : `${tight(n.a)} ${{ '+': '+', '-': '−', '*': '·', '/': '/' }[n.op]} ${tight(n.b)}`;
    }
  }
}

/** A plain number in sin() is in degrees, but nobody writes π and means degrees. */
const usesPi = (n: PadNode): boolean => (n.t === 'const' ? n.name === 'π' : (n.t === 'bin' || n.t === 'neg') && partsOf(n).some(usesPi));

const unitName = (h: Held) => (h.unit ? (linkUnit(h.unit)?.label ?? h.unit) : h.angle ? '°' : formatDim(h.dim));

/** One step of arithmetic, by the formula engine's rules for units. */
function step(op: '+' | '-' | '*' | '/' | '^', a: Held, b: Held, sa: string, sb: string): Value {
  const env = new Map<string, Value>([['a', val(a)], ['b', val(b)]]);
  const right = op === '^' && isNone(b.dim) && !b.angle ? ({ t: 'num', v: b.v, raw: String(b.v) } as const) : ({ t: 'var', name: 'b' } as const);
  const out = evaluate({ t: 'bin', op, a: { t: 'var', name: 'a' }, b: right }, { env, angle: 'deg', show: (n) => (n.t === 'var' ? (n.name === 'a' ? sa : sb) : n.t === 'num' ? sb : `${sa} ${op} ${sb}`) });
  // 0.1 + 0.2 − 0.3 is 0. Only taking away leaves dust like that: an electron's charge is small, but it's real.
  return (op === '+' || op === '-') && Math.abs(out.v) < 1e-14 * Math.max(Math.abs(a.v), Math.abs(b.v)) ? { ...out, v: 0 } : out;
}

/** Zero is zero in any unit, except on a thermometer. */
const asZero = (x: Held, other: Held): Held => (x.bare && x.v === 0 && !isOffset(other) ? { ...other, v: 0 } : x);

function needSameUnit(a: Held, b: Held, sa: string, sb: string) {
  if (dimEq(a.dim, b.dim)) return;
  const [bare, name, unit] = a.bare ? [a, sa, unitName(b)] : b.bare ? [b, sb, unitName(a)] : [null, '', ''];
  if (bare) throw new FormulaError(`${name} needs a unit, like ${name} ${unit}.`, 'units');
  throw new FormulaError(`The units don’t match: ${sa} is in ${unitName(a) || 'no unit'}, and ${sb} is in ${unitName(b) || 'no unit'}.`, 'units');
}

function add(op: '+' | '-', a0: Held, b0: Held, na: PadNode, nb: PadNode): Held {
  const [sa, sb] = [say(na), say(nb)];
  let [a, b] = [asZero(a0, b0), asZero(b0, a0)];
  needSameUnit(a, b, sa, sb);
  let change = a.change && b.change;
  if (isOffset(a) || isOffset(b)) {
    // 20 °C + 5 °C is 25 °C: a number typed after + or − is how much to change by.
    if (nb.t === 'num' && unitOf(b)) b = { ...b, v: nb.v * unitOf(b)!.factor, change: true };
    else if (op === '-' && isOffset(a) && isOffset(b)) change = true;
  }
  const r = step(op, a, b, sa, sb);
  // A plain number beside an angle is in degrees.
  const unit = a.unit ?? b.unit ?? (r.angle ? '°' : undefined);
  return { v: r.v, dim: [...r.dim], ...(r.angle ? { angle: true } : {}), ...(r.bare ? { bare: true } : {}), ...(unit ? { unit } : {}), ...(change ? { change: true } : {}) };
}

/** Multiplying and the rest: the unit follows from what went in, like km and h giving km/h. */
function scaled(r: Value, from: Held[]): Held {
  const out: Held = { v: r.v, dim: [...r.dim], ...(r.angle ? { angle: true } : {}), ...(r.bare ? { bare: true } : {}) };
  if (isNone(r.dim)) return r.angle ? { ...out, unit: from.find((h) => h.angle)?.unit ?? '°' } : out;
  const units = from.filter((h) => h.unit && !isNone(h.dim)).map((h) => ({ h, u: linkUnit(h.unit!)! }));
  const same = units.filter(({ h }) => dimEq(h.dim, r.dim));
  // Twice 20 °C isn't 40 °C, so a scaled temperature is in kelvins unless it's a change.
  if (same.length === 1 && units.length === 1) return isOffset(same[0].h) ? { ...out, unit: 'K' } : { ...out, unit: same[0].h.unit, ...(same[0].h.change ? { change: true } : {}) };
  const unit = naturalUnit(r.dim, units.map(({ u }) => u));
  return unit ? { ...out, unit: unit.label } : out;
}

function calc(n: PadNode, w: Work, snaps: Record<string, Snap>): Held {
  switch (n.t) {
    case 'num': {
      if (!n.unit) return plain(n.v);
      const q = toSI(n.v, linkUnit(n.unit)!);
      return { v: q.v, dim: [...q.dim], ...(q.angle ? { angle: true } : {}), unit: n.unit };
    }
    case 'const':
      return plain(n.name === 'π' ? Math.PI : Math.E);
    case 'name': {
      const r = w.get(n.key);
      if (r.fn) throw new PadError(`${n.key} is a function, so it needs values: ${n.key}(${r.fn.params.join(', ')}).`);
      if (r.slot || (r.from === 'note' && !r.held)) throw new Waiting(`${n.key} has no value yet.`);
      return r.held ?? heldFrom(r);
    }
    case 'call': {
      const f = w.get(n.f.key).fn;
      if (!f) throw new PadError(`${n.f.key} isn’t a function.`);
      if (f.params.length !== n.args.length) throw new PadError(`${n.f.key}() takes ${f.params.length === 1 ? 'one value' : `${f.params.length} values`}: ${n.f.key}(${f.params.join(', ')}).`);
      if ((w.deep ?? 0) > 20) throw new PadError(`${n.f.key}() goes too deep to work out.`);
      const given = new Map(f.params.map((p, i) => [p, calc(n.args[i], w, snaps)]));
      const body = readBody(f);
      return calc(body.body, {
        snaps: f.snaps ?? {}, now: w.now, deep: (w.deep ?? 0) + 1,
        get: (key) => (given.has(key) ? { from: 'note', key, title: '', symbol: key, label: key, value: given.get(key)!.v, held: given.get(key) } : (f.refs[key] ?? w.get(key))),
      }, {});
    }
    case 'text':
      return { v: NaN, dim: [...NONE], words: n.s };
    case 'truth':
      return truth(n.is);
    case 'cmp':
      return truth(isTrue(marking(n, w, snaps).mark));
    case 'near': {
      const [a, b, by] = [n.a, n.b, n.by].map((x) => number(calc(x, w, snaps), x));
      const gap = add('-', a, b, n.a, n.b);
      needSameUnit(gap, by, say(n.a), say(n.by));
      return truth(Math.abs(gap.v) <= Math.abs(by.v) * (1 + 1e-9));
    }
    case 'logic': {
      const a = yes(n.a, w, snaps);
      // "or" is settled by a yes, "and" by a no.
      return truth(a === (n.op === 'or') ? a : yes(n.b, w, snaps));
    }
    case 'not':
      return truth(!yes(n.a, w, snaps));
    case 'if':
      // Only the side it picks is worked out, so a check can keep a divide by zero away.
      return calc(yes(n.c, w, snaps) ? n.a : n.b, w, snaps);
    case 'snap': {
      const kept = w.snaps[n.src] ?? snaps[n.src];
      const snap = kept ?? { held: calc(n.a, w, snaps), at: w.now };
      snaps[n.src] = snap;
      return snap.held;
    }
    case 'neg': {
      const a = number(calc(n.a, w, snaps), n.a);
      return { ...a, v: -a.v };
    }
    case 'round': {
      const a = number(calc(n.a, w, snaps), n.a);
      const u = unitOf(a);
      const f = 10 ** n.places;
      const written = u ? (a.change ? a.v / u.factor : fromSI(val(a), u)) : a.v;
      const r = Math.round((written + Number.EPSILON * Math.sign(written) * Math.abs(written)) * f) / f;
      return { ...a, v: u ? (a.change ? r * u.factor : toSI(r, u).v) : r };
    }
    case 'about':
      throw new PadError(`${n.what}() is words, so it can’t be part of a calculation.`);
    case 'fn': {
      const a = number(calc(n.a, w, snaps), n.a);
      const r = evaluate({ t: 'fn', name: n.name, a: { t: 'var', name: 'a' } }, { env: new Map([['a', val(a)]]), angle: usesPi(n.a) ? 'rad' : 'deg', show: () => say(n.a) });
      return n.name === 'abs' ? { ...a, v: r.v } : scaled(r, [a]);
    }
    case 'bin': {
      const [a, b] = [number(calc(n.a, w, snaps), n.a), number(calc(n.b, w, snaps), n.b)];
      if (n.op === '+' || n.op === '-') return add(n.op, a, b, n.a, n.b);
      return scaled(step(n.op, a, b, say(n.a), say(n.b)), n.op === '^' ? [a] : [a, b]);
    }
  }
}

/** ~ is close enough: within 1%. */
export const ABOUT_EQUAL = 0.01;

function compare(op: Compare, a0: Held, b0: Held, na: PadNode, nb: PadNode): Mark {
  if (op === '==' || op === '!=') {
    if (a0.words !== undefined && b0.words !== undefined) return (a0.words === b0.words) === (op === '==') ? 'yes' : 'no';
    if (a0.truth !== undefined && b0.truth !== undefined) return (a0.truth === b0.truth) === (op === '==') ? 'yes' : 'no';
  }
  let [a, b] = [asZero(number(a0, na), number(b0, nb)), asZero(b0, a0)];
  const [sa, sb] = [say(na), say(nb)];
  needSameUnit(a, b, sa, sb);
  if (!!a.angle !== !!b.angle) {
    // θ > 30 is θ > 30°.
    if (a.bare) a = { ...a, v: (a.v * Math.PI) / 180 };
    if (b.bare) b = { ...b, v: (b.v * Math.PI) / 180 };
  }
  const big = Math.max(Math.abs(a.v), Math.abs(b.v));
  const same = Math.abs(a.v - b.v) <= 1e-9 * big;
  if (op === '~') return Math.abs(a.v - b.v) <= (ABOUT_EQUAL + 1e-9) * big ? 'yes' : 'no';
  if (op === '==' || op === '!=') return same === (op === '==') ? 'yes' : 'no';
  if (same) return op === '>=' || op === '<=' ? 'yes' : 'edge';
  return a.v > b.v === op.startsWith('>') ? 'yes' : 'no';
}

/** A comparison, with the value it's about: the left one, or the middle of a range. */
function marking(n: Extract<PadNode, { t: 'cmp' }>, w: Work, snaps: Record<string, Snap>): { mark: Mark; held: Held } {
  const [a, b] = [calc(n.a, w, snaps), calc(n.b, w, snaps)];
  const first = compare(n.op, a, b, n.a, n.b);
  if (!n.also) return { mark: first, held: a };
  const then = compare(n.also.op, b, calc(n.also.c, w, snaps), n.b, n.also.c);
  return { mark: first === 'no' || then === 'no' ? 'no' : first === 'edge' || then === 'edge' ? 'edge' : 'yes', held: b };
}
/** Right on the line is yellow to look at, but > still means more than. */
const isTrue = (m: Mark) => m === 'yes';
function yes(n: PadNode, w: Work, snaps: Record<string, Snap>): boolean {
  const h = calc(n, w, snaps);
  if (h.truth === undefined) throw new PadError(`${say(n)} isn’t true or false. Compare it with something, like ${say(n)} > 0.`);
  return h.truth;
}

const bodies = new Map<string, PadExpr>();
/** A function's body, read once. */
function readBody(f: PadFn): PadExpr {
  const key = `${f.params.join()}|${Object.keys(f.refs).join()}|${f.body}`;
  let e = bodies.get(key);
  if (!e) {
    const names = new Set([...f.params, ...Object.keys(f.refs)]);
    e = readExpr(f.body, { isName: (n) => names.has(n) && !f.refs[n]?.fn, isFn: (n) => !f.params.includes(n) && !!f.refs[n]?.fn, sources: Object.values(f.refs).map((r) => r.title) }, { def: { params: f.params } });
    if (bodies.size > 100) bodies.clear();
    bodies.set(key, e);
  }
  return e;
}

/** The closest simple fraction, and whether it's exact. */
function fraction(x: number): { text: string; exact: boolean } {
  const sign = x < 0 ? '−' : '';
  const v = Math.abs(x);
  let [p0, q0, p1, q1] = [0, 1, 1, 0];
  let r = v;
  for (let k = 0; k < 20; k++) {
    const a = Math.floor(r);
    const [p, q] = [a * p1 + p0, a * q1 + q0];
    if (q > 1000) break;
    [p0, q0, p1, q1] = [p1, q1, p, q];
    if (Math.abs(v - p1 / q1) <= 1e-12 * Math.max(1, v) || r === a) break;
    r = 1 / (r - a);
  }
  return { text: `${sign}${p1}${q1 === 1 ? '' : `/${q1}`}`, exact: Math.abs(v - p1 / q1) <= 1e-9 * Math.max(1, v) };
}

/** A number the way the page writes it: 4 figures, no zeros on the end, × 10⁷ when it's huge. */
const tidy = (n: number) => roundNumber(Number(n.toPrecision(12)), { sig: 4, trim: true }).text.replace(/(\.\d*?)0+(?= ×)/, '$1').replace(/\.(?= ×)/, '');

/** The number in the unit it's written in. */
export function written(h: Held): { n: number; unit: string } {
  const u = unitOf(h);
  if (u) return { n: h.change ? h.v / u.factor : fromSI(val(h), u), unit: u.label };
  if (h.angle) return { n: (h.v * 180) / Math.PI, unit: '°' };
  return { n: h.v, unit: formatDim(h.dim) };
}

export function show(h: Held, f?: Format): string {
  if (!isNumber(h)) {
    if (f) throw new PadError(`Only a number can be shown that way.`);
    return h.words ?? String(h.truth);
  }
  if (f?.kind === 'percent') {
    if (!isNone(h.dim) || h.angle) throw new PadError(`Only a plain number can be a percent, and this is in ${unitName(h)}.`);
    return `${f.n === undefined ? tidy(h.v * 100) : roundNumber(h.v * 100, { sig: 4, decimals: f.n }).text}%`;
  }
  const { n, unit } = written(h);
  const clean = Number(n.toPrecision(12));
  let text: string;
  if (f?.kind === 'places') text = roundNumber(clean, { sig: 4, decimals: f.n }).text;
  else if (f?.kind === 'sig') text = roundNumber(clean, { sig: f.n! }).text;
  else if (f?.kind === 'sci') {
    const [m, e] = clean.toExponential(f.n ?? 3).split('e');
    const mant = f.n === undefined ? String(Number(m)) : m;
    text = `${mant.replace('-', '−')} × 10${[...String(Number(e))].map((c) => ({ '-': '⁻' })[c] ?? '⁰¹²³⁴⁵⁶⁷⁸⁹'[Number(c)]).join('')}`;
  } else if (f?.kind === 'frac') {
    const q = fraction(clean);
    text = `${q.exact ? '' : '≈ '}${q.text}`;
  } else text = tidy(clean);
  return `${text}${!unit ? '' : unit === '°' || unit === '%' ? unit : ` ${unit}`}`;
}

/** Takes every [ ] in an expression, even one on the side of an if() that isn't picked yet. */
export function takeSnaps(e: PadExpr, w: Work): Record<string, Snap> {
  const snaps: Record<string, Snap> = {};
  for (const n of snapsIn(e)) {
    try {
      calc(n, w, snaps);
    } catch {
      /* the expression itself says what's wrong, if it needs it */
    }
  }
  return snaps;
}

/** Works out a whole expression. Throws a PadError or FormulaError with what's wrong. */
export function workOut(e: PadExpr, w: Work, name = false): Answer {
  const snaps = takeSnaps(e, w);
  if (e.body.t === 'about') {
    if (e.unit || e.format) throw new PadError(`${e.body.what}() goes on its own.`);
    const r = w.get(e.body.a.key);
    if (e.body.what === 'symbol') return { text: r.symbol, snaps };
    if (e.body.what === 'source') return { text: r.title, snaps };
    if (e.body.what === 'unit') return { text: unitName(r.held ?? heldFrom(r)) || 'no unit', snaps };
    if (!r.formula) throw new PadError(`${r.title} has no formula for ${r.symbol}.`);
    return { text: r.formula, snaps };
  }
  let held: Held;
  let mark: Mark | undefined;
  // A comparison on the page keeps its value in sight. One with a name is true or false.
  if (e.body.t === 'cmp' && !name) ({ held, mark } = marking(e.body, w, snaps));
  else held = calc(e.body, w, snaps);
  if (held.truth !== undefined && !mark) mark = held.truth ? 'yes' : 'no';
  if (e.unit) {
    number(held, e.body);
    const u = linkUnit(e.unit)!;
    if (!dimEq(u.dim, held.dim) || !!u.angle !== !!held.angle) {
      if (held.bare) throw new FormulaError(`${say(e.body)} has no unit, so it can’t be turned into ${u.label}.`, 'units');
      throw new FormulaError(`${say(e.body)} is in ${unitName(held)}. That can’t be turned into ${u.label}.`, 'units');
    }
    held = { ...held, unit: e.unit };
  }
  return { text: show(held, e.format) + (mark ? ` ${SIGNS[mark]}` : ''), held, mark, snaps };
}

export { readExpr, PadError, FormulaError };
