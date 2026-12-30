import type { WindowType } from '../state/types';
import type { Inputs } from '../components/tools/problem/types';
import { offersFor, type Offer } from './offers';
import { asText, type Kind, type Thing } from './things';
import type { Fill, Fills } from './types';
import { linkUnit, sameKind } from './units';
import { namePlain } from '../math/formula/format';
import { isKitType } from '../kits/meta';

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
  /** Boxes are "fill in what you know": with all of them full there's nothing left to find. */
  leaveOne?: boolean;
}

export interface FillPlan {
  inputs: Inputs;
  fills: Fills;
  /** What it brings, for a menu: "A, B" or "V, R". */
  says: string;
}

const LETTER = /(?:^|\s)([A-Za-zα-ωΔΩ∠][A-Za-z]?[₀-₉ₐ-ₜ′]*)$/;
const letterOf = (label: string) => LETTER.exec(label.trim())?.[1];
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

type Solve = (i: Inputs) => { ok: boolean; field?: string };

async function formsOf(type: WindowType): Promise<{ forms: Form[]; empty: Inputs; solve?: Solve }> {
  if (isKitType(type)) {
    const [{ loadKit }, { choiceOf, fieldsOf, isTopicKit, kitEmpty, runKit, wantsOf }] = await Promise.all([import('../kits/load'), import('../kits/kit')]);
    const kit = await loadKit(type);
    if (isTopicKit(kit)) return topicForms(kit.topic);
    const empty = kitEmpty(kit);
    const forms = kit.modes.flatMap((m) => {
      const form = (base: Inputs): Form => ({
        base,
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
  return { forms: OLDER[type] ?? [], empty: {} };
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
/** Kinds of value there are too many of to go by the letter alone. */
const vague = (b: Box) => !b.units?.[0] || sameKind(b.units[0], 'm') || sameKind(b.units[0], '°');

function fillForm(form: Form, offers: Offer[], things: { thing: Thing; from: string }[], from: string): { form: Form; got: { box: Box; fill: Fill; patch: Inputs; weight: number; name: string }[] } {
  const got: { box: Box; fill: Fill; patch: Inputs; weight: number; name: string }[] = [];
  const used = new Set<string>();
  for (const box of form.boxes.filter((b) => b.kind)) {
    const t = things.flatMap(({ thing }) => asText(thing, box.kind!)).find((x) => !used.has(x.text) && (x.name && x.name.length > 2 ? box.label.toLowerCase().includes(x.name.toLowerCase()) : !x.extra));
    if (!t) continue;
    // A, B and points with no name go anywhere; Center only in a box for one, and a midpoint isn't a corner.
    used.add(t.text);
    const [x, y] = box.also ? t.text.slice(1, -1).split(', ') : [t.text];
    got.push({ box, fill: { from, key: t.key, label: t.label, text: t.text }, patch: box.also ? { [box.key]: x, [box.also]: y } : { [box.key]: x }, weight: 3, name: t.name ?? t.say });
  }
  const numbers = form.boxes.filter((b) => !b.kind);
  const free = (b: Box) => !got.some((g) => g.box === b);
  const take = (box: Box, o: Offer) => {
    // In the unit it came with, when the box has it.
    const unit = box.units?.find((u) => u === o.unit) ?? box.units?.[0];
    const [x] = offersFor([o], unit ?? null, box.label, 1);
    if (!x) return;
    used.add(o.key);
    got.push({ box, fill: { from, key: o.key, label: o.label, text: x.text, unit }, patch: { [box.key]: x.text, ...(box.units && box.units.length > 1 ? { [`${box.key}U`]: unit! } : {}) }, weight: 1, name: o.symbol ?? o.label.toLowerCase() });
  };
  const left = () => offers.filter((o) => !used.has(o.key));
  for (const same of [(o: Offer, b: Box) => !!b.symbol && o.symbol === b.symbol && (!vague(b) || share(o.label, b.label)), (o: Offer, b: Box) => bare(o.label).length > 2 && bare(o.label) === bare(b.label)])
    for (const b of numbers.filter(free)) {
      const o = left().find((q) => sameKind(q.unit, b.units?.[0]) && same(q, b));
      if (o) take(b, o);
    }
  for (const b of numbers.filter((x) => !vague(x) && free(x))) {
    const [mine, theirs] = [numbers.filter((x) => sameKind(x.units?.[0], b.units?.[0])), offers.filter((o) => sameKind(o.unit, b.units?.[0]))];
    if (mine.length === 1 && theirs.length === 1 && !used.has(theirs[0].key)) take(b, theirs[0]);
  }
  return { form, got };
}

/** How a tool would be filled from these numbers and things. Null when nothing clearly fits. */
export async function planFill(type: WindowType, from: string, offers: Offer[], things: Thing[]): Promise<FillPlan | null> {
  const { forms, empty, solve } = await formsOf(type);
  const tries = forms
    .map((f) => fillForm(f, offers, things.map((thing) => ({ thing, from })), from))
    .filter((t) => t.got.length && !(t.form.leaveOne && t.got.length === t.form.boxes.length))
    .map((t) => ({ ...t, score: t.got.reduce((s, g) => s + g.weight, 0) - 0.2 * t.form.boxes.filter((b) => !b.optional && !t.got.some((g) => g.box === b)).length }))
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
  return got.length ? { inputs: build(), fills: Object.fromEntries(got.map((g) => [g.box.key, g.fill])), says: got.slice(0, 3).map((g) => g.name).join(', ') + (got.length > 3 ? '…' : '') } : null;
}
