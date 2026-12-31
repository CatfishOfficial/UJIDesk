import type { WindowType } from '../state/types';
import type { Inputs } from '../components/tools/problem/types';
import { canUse, offersFor, type Offer } from './offers';
import { asText, type Kind, type Thing } from './things';
import type { Fill, Fills } from './types';
import { linkUnit, sameKind } from './units';
import { setsFor, setWorks } from './sets';
import { chemOffers, isChemWindow } from '../science/share';
import { namePlain } from '../math/formula/format';
import { isKitType } from '../kits/meta';
import { shelfOf } from '../data/shelves';

/**
 * Filling a tool from another tool's answer ("Use this in…"): which tab, and
 * what goes in which box. It only fills a box when it's clear what belongs
 * there: the same letter or name and the same kind of unit, or the only
 * voltage for the only box that takes one. Lengths, angles and plain numbers
 * can mean anything, so those have to be called the same thing. Everything
 * else is left for the student, and the box offers it as a chip.
 */

interface Box {
  /** Its input key, or two for a point's x and y. */
  key: string;
  also?: string;
  label: string;
  /** Its letter, when it has one. */
  symbol?: string;
  /** The units it takes; none for a plain number. */
  units?: string[];
  kind?: Kind;
  optional?: boolean;
}

/** One tab of a tool: its settings, and the boxes it has with them. */
interface Form {
  base: Inputs;
  boxes: Box[];
  /** Where a stretch of x starts and ends, for two curves that cross twice. */
  ends?: [string, string];
  /** Boxes are "fill in what you know": with all of them full there's nothing left to find. */
  leaveOne?: boolean;
}

export interface FillPlan {
  inputs: Inputs;
  fills: Fills;
  /** What it brings, for a menu: "A, B" or "V, R". */
  says: string;
  /** For a window that isn't a solver: what to set in it. */
  data?: Record<string, unknown>;
  /** It can't be used there, and `says` is why. */
  no?: boolean;
  /** How much of the tab it fills, 0 to 1. At 1 it can be solved as it is. */
  full?: number;
  /** Solves as it is, with nothing left to type (links/UseIn.tsx works this out). */
  ready?: boolean;
  /** What it was filled with: whole shapes and equations say more than numbers with the same letter. */
  by?: 'numbers' | 'points' | 'things';
}

const LETTER = /(?:^|\s)([A-Za-zα-ωΔΩ∠][A-Za-z]?[₀-₉ₐ-ₜ′]*)$/;
const letterOf = (label: string) => LETTER.exec(label.trim().replace(/°$/, ''))?.[1];
const pointBox = (x: string, y: string, label: string): Box => ({ key: x, also: y, label, kind: 'point' });

/** Tools older than kits, whose boxes aren't data. */
const OLDER: Partial<Record<WindowType, Form[]>> = {
  slopeFromPoints: [{ base: {}, boxes: [pointBox('x1', 'y1', 'First point'), pointBox('x2', 'y2', 'Second point')] }],
  pointSlope: [
    { base: { mode: 'slope' }, boxes: [pointBox('x1', 'y1', 'Point'), { key: 'm', label: 'Slope m', symbol: 'm' }] },
    { base: { mode: 'points' }, boxes: [pointBox('x1', 'y1', 'First point'), pointBox('x2', 'y2', 'Second point')] },
  ],
  centroid: [{ base: { mode: 'coords' }, boxes: [pointBox('p1x', 'p1y', 'A'), pointBox('p2x', 'p2y', 'B'), pointBox('p3x', 'p3y', 'C')] }],
};

/** Boxes for where to start and stop along x. */
const ENDS: Partial<Record<WindowType, [string, string]>> = { areaVolume: ['a', 'b'] };

type Solve = (i: Inputs) => { ok: boolean; field?: string };

/** The older algebra tools: their boxes, and a reader for each. */
async function olderAlgebra(type: WindowType): Promise<{ forms: Form[]; empty: Inputs; solve: Solve } | null> {
  const one = (key: string, label: string, kind: Kind, ok: (text: string) => boolean) => ({ empty: {}, forms: [{ base: {}, boxes: [{ key, label, kind }] }], solve: (i: Inputs) => (ok(i[key] ?? '') ? { ok: true } : { ok: false, field: key }) });
  if (type === 'linearEq') {
    const { readLinearEq, solveLinearEq } = await import('../math/linearEq');
    return one('eq', 'Equation', 'equation', (t) => { const r = readLinearEq(t); return r.ok && solveLinearEq(r.value).kind !== 'error'; });
  }
  if (type === 'quadratic') {
    const { readQuadratic, solveQuadratic } = await import('../math/quadratic');
    return one('eq', 'Equation', 'equation', (t) => { const r = readQuadratic(t); return r.ok && solveQuadratic(r.value).kind !== 'error'; });
  }
  if (type === 'factoring') {
    const { solveFactoring } = await import('../math/factoring');
    return one('expr', 'Expression', 'function', (t) => solveFactoring(t).kind !== 'error');
  }
  if (type === 'stats') {
    const { solveStats } = await import('../math/stats');
    return one('list', 'Numbers', 'list', (t) => solveStats(t).kind !== 'error');
  }
  if (type === 'sequences') {
    const [{ solveSequence }, { solvePattern }] = await Promise.all([import('../math/sequences'), import('../math/sequencePatterns')]);
    return one('terms', 'Terms', 'list', (t) => solveSequence(t, '').kind !== 'error' || !!solvePattern(t, ''));
  }
  if (type === 'standardToSlope') {
    const [{ parseLinearEquation }, { solveFromEquation }] = await Promise.all([import('../math/linear'), import('../math/standardToSlope')]);
    return one('eq', 'Equation', 'curve', (t) => { const r = parseLinearEquation(t); return r.ok && solveFromEquation(r.value).kind !== 'error'; });
  }
  if (type === 'systems') {
    const { parseLinearEquation } = await import('../math/linear');
    return {
      empty: {},
      forms: [{ base: {}, boxes: [{ key: 'eq1', label: 'Equation 1', kind: 'curve' }, { key: 'eq2', label: 'Equation 2', kind: 'curve' }] }],
      solve: (i) => { const bad = ['eq1', 'eq2'].find((k) => !parseLinearEquation(i[k] ?? '').ok); return bad ? { ok: false, field: bad } : { ok: true }; },
    };
  }
  return null;
}

async function formsOf(type: WindowType): Promise<{ forms: Form[]; empty: Inputs; solve?: Solve }> {
  if (isKitType(type)) {
    const [{ loadKit }, { choiceOf, fieldsOf, isTopicKit, kitEmpty, runKit, wantsOf }] = await Promise.all([import('../kits/load'), import('../kits/kit')]);
    const kit = await loadKit(type);
    if (isTopicKit(kit)) return topicForms(kit.topic);
    const empty = kitEmpty(kit);
    const forms = kit.modes.flatMap((m) => {
      const form = (base: Inputs): Form => ({
        base,
        ends: ENDS[type],
        boxes: fieldsOf(m, { ...empty, ...base }).flatMap((f): Box[] => {
          if (f.kind === 'expr') return [{ key: f.key, label: f.label, kind: wantsOf(f), optional: f.optional }].filter((b) => b.kind);
          if (f.kind === 'num') return [{ key: f.key, label: f.label, symbol: letterOf(f.label), units: f.suffix && linkUnit(f.suffix) ? [f.suffix] : undefined, optional: f.optional }];
          return f.kind === 'unit' ? [{ key: f.key, label: f.label, symbol: letterOf(f.label), units: f.units }] : [];
        }),
      });
      const first = form({ mode: m.id });
      if (typeof m.fields !== 'function') return [first];
      // Settings can change which boxes there are, so look at each one.
      const turns = m.fields({ ...empty, mode: m.id }).flatMap((f) => (f.kind === 'choice' ? f.options.filter((o) => o.id !== choiceOf(f, {})).map((o) => ({ [f.key]: o.id })) : []));
      return [first, ...turns.map((t) => form({ mode: m.id, ...t }))];
    });
    return { forms, empty, solve: (i) => runKit(kit, i) };
  }
  if (type === 'kinematics') {
    const { KIN_EMPTY, KIN_FIELDS, KIN_FINDS, KIN_MODES, solveKinematics } = await import('../physics/kinematics');
    return { empty: KIN_EMPTY, solve: solveKinematics, forms: KIN_MODES.flatMap((m) => physicsForms(m.id, KIN_FIELDS[m.id], KIN_FINDS[m.id])) };
  }
  const { TOPIC_DEFS } = await import('../physics/topics');
  if (type in TOPIC_DEFS) return topicForms(TOPIC_DEFS[type as keyof typeof TOPIC_DEFS]);
  return (await olderAlgebra(type)) ?? { forms: OLDER[type] ?? [], empty: {} };
}

async function topicForms(def: import('../physics/topic').TopicDef) {
  const { solveTopic, topicEmpty } = await import('../physics/topic');
  const empty = topicEmpty(def);
  return { empty, solve: (i: Inputs) => solveTopic(def, i), forms: def.modes.flatMap((m) => physicsForms(m.id, m.fields.filter((f) => !f.when || f.when({ ...empty, mode: m.id })), m.finds)) };
}

function physicsForms(mode: string, fields: { key: string; name: string; label: string; units: string[]; blankMeans?: string; optional?: boolean }[], finds?: string[]): Form[] {
  const boxes = fields.map((f): Box => ({ key: f.key, label: f.label, symbol: namePlain(f.name), units: f.units[0] ? f.units : undefined, optional: f.optional || f.blankMeans !== undefined }));
  // The one being found stays empty.
  return finds?.length ? finds.map((find) => ({ base: { mode, find }, boxes: boxes.filter((b) => b.key !== find) })) : [{ base: { mode }, boxes, leaveOne: true }];
}

const bare = (s: string) => s.replace(LETTER, '').trim().toLowerCase();
const words = (s: string) => new Set((bare(s).match(/[a-z]{4,}/g) ?? []).filter((w) => !/^(angle|length|distance|side|value|with|from)$/.test(w)));
const share = (a: string, b: string) => [...words(a)].some((w) => words(b).has(w));
/** A point with a job. Any old point won't do. */
const ROLE = /^(center|vertex|focus)\b/i;
/** Kinds of value there are too many of to go by the letter alone. */
const vague = (b: Box) => !b.units?.[0] || sameKind(b.units[0], 'm') || sameKind(b.units[0], '°');

function fillForm(form: Form, offers: Offer[], things: Thing[], from: string, tryIn: (key: string, text: string, so: Inputs) => boolean): { form: Form; got: { box: Box; fill: Fill; patch: Inputs; weight: number; name: string }[] } {
  const got: { box: Box; fill: Fill; patch: Inputs; weight: number; name: string }[] = [];
  const used = new Set<string>();
  const isLine = (b: Box) => !!b.kind && b.kind !== 'point' && b.kind !== 'points';
  // Two boxes for equations take two the problem started from, never one and its answer.
  const typed = things.filter((t) => t.kind === 'equation' && t.typed);
  const lines = form.boxes.filter(isLine);
  const pair = lines.length > 1 && typed.length > 1;
  for (const box of form.boxes.filter((b) => b.kind)) {
    const line = isLine(box);
    // In order: a second one says nothing about the first being missing.
    if (line && box !== lines[pair ? got.filter((g) => isLine(g.box)).length : 0]) continue;
    const so = Object.assign({}, form.base, ...got.map((g) => g.patch)) as Inputs;
    const t = (line && pair ? typed : things).flatMap((thing) => asText(thing, box.kind!, (text) => !used.has(text) && tryIn(box.key, text, so))).find((x) => line ? !used.has(x.text) && !x.extra : !used.has(x.text) && (x.name && x.name.length > 2 ? box.label.toLowerCase().includes(x.name.toLowerCase()) : !x.extra && !ROLE.test(box.label)));
    if (!t) continue;
    // A, B and points with no name go anywhere; Center only in a box for one, and a midpoint isn't a corner.
    used.add(t.text);
    const [x, y] = box.also ? t.text.slice(1, -1).split(', ') : [t.text];
    got.push({ box, fill: { from, key: t.key, label: t.label, text: t.text }, patch: box.also ? { [box.key]: x, [box.also]: y } : { [box.key]: x }, weight: 3, name: t.name ?? t.say });
  }
  // One of the two is no use on its own.
  if ((pair || (lines.length > 1 && lines.every((b) => b.kind === 'list'))) && got.length < lines.filter((b) => !b.optional).length) got.splice(0);
  // Two curves that cross at two places have an area between them, from one to the other.
  const cross = offers.filter((o) => /^x of point \d$/.test(o.label)).sort((a, b) => a.value - b.value);
  const marked = things.find((t) => t.kind === 'points' && t.key === 'marked');
  const exact = (v: number) => Number(v.toPrecision(4)) === v;
  if (form.ends && pair && cross.length === 2 && marked?.kind === 'points' && marked.at.length === 2 && cross.every((o) => exact(o.value)) && cross[0].value < cross[1].value)
    form.ends.forEach((k, i) => {
      const box = form.boxes.find((b) => b.key === k);
      if (!box) return;
      const [x] = offersFor([cross[i]], null, box.label, 1);
      used.add(cross[i].key);
      got.push({ box, fill: { from, key: cross[i].key, label: cross[i].label, text: x.text }, patch: { [k]: x.text }, weight: 1, name: `x = ${x.text.replace('-', '−')}` });
    });
  const numbers = form.boxes.filter((b) => !b.kind);
  const free = (b: Box) => !got.some((g) => g.box === b);
  const take = (box: Box, o: Offer) => {
    const inUnit = (unit?: string) => ({ unit, x: offersFor([o], unit ?? null, box.label, 1)[0] });
    // In the unit it came with, when the box has it. But 3 µF, not 3e-6 F.
    const came = inUnit(box.units?.find((u) => u === o.unit) ?? box.units?.[0]);
    const neat = came.x?.text.includes('e') ? box.units?.map(inUnit).find(({ x }) => x && Math.abs(Number(x.text)) >= 0.1 && Math.abs(Number(x.text)) < 1e4) : undefined;
    const { unit, x } = neat ?? came;
    if (!x) return;
    used.add(o.key);
    got.push({ box, fill: { from, key: o.key, label: o.label, text: x.text, unit }, patch: { [box.key]: x.text, ...(box.units && box.units.length > 1 ? { [`${box.key}U`]: unit! } : {}) }, weight: 1, name: o.symbol ?? o.label.toLowerCase() });
  };
  const left = () => offers.filter((o) => !used.has(o.key));
  for (const same of [(o: Offer, b: Box) => !!b.symbol && o.symbol === b.symbol && (!vague(b) || share(o.label, b.label) || o.label === 'Equilibrium constant'), (o: Offer, b: Box) => bare(o.label).length > 2 && bare(o.label) === bare(b.label)])
    for (const b of numbers.filter(free)) {
      const o = left().find((q) => sameKind(q.unit, b.units?.[0]) && same(q, b));
      if (o) take(b, o);
    }
  for (const b of numbers.filter((x) => !vague(x) && free(x))) {
    const [mine, theirs] = [numbers.filter((x) => sameKind(x.units?.[0], b.units?.[0])), offers.filter((o) => sameKind(o.unit, b.units?.[0]))];
    if (mine.length === 1 && theirs.length === 1 && !used.has(theirs[0].key) && !/constant/i.test(theirs[0].label)) take(b, theirs[0]);
  }
  return { form, got };
}

/** What one tool usually wants from another, where the boxes alone don't say: a velocity, not a position, comes from an integral. */
const PREFER: Record<string, { mode?: string; first?: string }> = {
  'integrals>motionCalc': { mode: 'vel' },
  'riemann>motionCalc': { mode: 'vel' },
  'motionCalc>integrals': { first: 'v' },
  'optimization>derivatives': { mode: 'rules' },
  'moles>solutions': { mode: 'molarity' },
  'moles>gases': { mode: 'ideal' },
};

/** How a tool would be filled from these numbers and things. Null when nothing clearly fits. */
export async function planFill(type: WindowType, from: string, offers: Offer[], given: Thing[], fromType?: WindowType): Promise<FillPlan | null> {
  if (isChemWindow(type)) {
    const [best] = chemOffers(type, given);
    return best ? { inputs: {}, fills: {}, says: best.say, data: best.data } : null;
  }
  const { forms, empty, solve } = await formsOf(type);
  const prefer = PREFER[`${fromType}>${type}`];
  // A whole triangle or vector comes first: it's what the two tools have in common.
  const set = setsFor(type, given).find((s) => !solve || setWorks(solve, { ...empty, mode: s.mode }, s));
  if (set) return { inputs: { ...empty, ...(set.mode ? { mode: set.mode } : {}), ...set.inputs }, fills: {}, says: set.say.replace(/^[A-Z](?=[a-z])/, (c) => c.toLowerCase()), full: 1, by: 'things' };
  const things = prefer?.first ? [...given].sort((a, b) => Number(b.key === prefer.first) - Number(a.key === prefer.first)) : given;
  const tries = forms
    .map((f) => fillForm(f, offers, things, from, (key, text, so) => !solve || canUse(solve, { ...empty, ...so }, key, text)))
    .filter((t) => t.got.length && !(t.form.leaveOne && t.got.length === t.form.boxes.length))
    .map((t) => ({ ...t, score: (prefer?.mode && t.form.base.mode === prefer.mode ? 10 : 0) + t.got.reduce((s, g) => s + g.weight, 0) - 0.2 * t.form.boxes.filter((b) => !b.optional && !t.got.some((g) => g.box === b)).length }))
    .sort((a, b) => b.score - a.score);
  const best = tries[0];
  if (!best) return null;
  let { got } = best;
  const build = () => Object.assign({}, empty, best.form.base, ...got.map((g) => g.patch)) as Inputs;
  // A value this tool won't take (a negative length) is better left out than sent over with an error.
  for (let n = 0; solve && n < 3 && got.length; n++) {
    const r = solve(build());
    const bad = !r.ok && got.find((g) => g.box.key === r.field);
    if (!bad) break;
    got = got.filter((g) => g !== bad);
  }
  const needed = best.form.boxes.filter((b) => !b.optional);
  const full = needed.length ? needed.filter((b) => got.some((g) => g.box === b)).length / (needed.length - (best.form.leaveOne ? 1 : 0) || 1) : 1;
  const kinds = got.map((g) => g.box.kind).filter(Boolean);
  return got.length ? { full: Math.min(1, full), by: !kinds.length ? 'numbers' : kinds.every((k) => k === 'point' || k === 'points') ? 'points' : 'things', inputs: build(), fills: Object.fromEntries(got.map((g) => [g.box.key, g.fill])), says: got.slice(0, 3).map((g) => g.name).join(', ') + (got.length > 3 ? '…' : '') } : null;
}

/** The most a menu lists beyond a tool's own partners. */
const MORE = 7;

/**
 * Every other solver this answer clearly belongs in, best first: ones it fills completely, then ones from the
 * same part of the bag. At least half the boxes have to be filled, or it isn't much of a head start. Numbers
 * need two letters in common and the same subject: one m isn't a reason to go from a ramp to a melting ice cube.
 */
export async function alsoFits(from: string, offers: Offer[], given: Thing[], fromType: WindowType, among: WindowType[]): Promise<{ type: WindowType; plan: FillPlan }[]> {
  const here = shelfOf(fromType);
  const found: { type: WindowType; plan: FillPlan; score: number }[] = [];
  // A few at a time: the first look loads every solver, and the desk should stay smooth meanwhile.
  for (let i = 0; i < among.length; i += 10) {
    await Promise.all(
      among.slice(i, i + 10).map(async (type) => {
        const plan = await planFill(type, from, offers, given, fromType).catch(() => null);
        if (!plan || plan.no || (plan.full ?? 0) < 0.5) return;
        const there = shelfOf(type);
        if (plan.by !== 'things' && there?.subject !== here?.subject) return;
        if (plan.by === 'numbers' && Object.keys(plan.fills).length < 2) return;
        found.push({ type, plan, score: 3 * (plan.full ?? 0) + (there?.shelf === here?.shelf ? 2 : there?.subject === here?.subject ? 1 : 0) + 0.2 * Math.min(4, Object.keys(plan.fills).length || 4) });
      }),
    );
    await new Promise((r) => setTimeout(r));
  }
  return found.sort((a, b) => b.score - a.score || among.indexOf(a.type) - among.indexOf(b.type)).slice(0, MORE);
}

/**
 * Whether a tool has any use for these: something to fill, or at least a value that a box on the tab it opens
 * on would offer as a chip. With neither, "Use this in…" would only open an empty window.
 */
export async function hasUseFor(type: WindowType, from: string, offers: Offer[], given: Thing[], fromType?: WindowType): Promise<boolean> {
  if (isChemWindow(type)) return chemOffers(type, given).length > 0;
  if (await planFill(type, from, offers, given, fromType)) return true;
  const { forms, empty, solve } = await formsOf(type);
  // A tool whose boxes aren't listed here: no telling, so it stays.
  if (!forms.length) return true;
  return forms.some((f) => {
    if (f.base.mode !== forms[0].base.mode) return false;
    const so = { ...empty, ...f.base };
    return f.boxes.some((b) =>
      b.kind
        ? given.some((t) => asText(t, b.kind!, (text) => !solve || canUse(solve, so, b.key, text)).length > 0)
        : (b.units ?? [null]).some((u) => offersFor(offers, u, b.label, 1).length > 0),
    );
  });
}
