import { describe, expect, it } from 'vitest';
import { parseUnit } from '../math/formula/units';
import { KITS, isKitType } from './meta';
import { loadKit } from './load';
import { fieldsOf, isTopicKit, kitEmpty, kitMode, kitSimilar, runKit, type Inputs, type KitDef } from './kit';
import { buildTopicLesson, modeOf, solveTopic, topicEmpty } from '../physics/topic';
import { toPlain } from '../math/markup';
import { checkGuide } from './testing';
import { TOOLS } from '../data/tools';
import { MATH_TOPICS } from '../data/mathTopics';
import type { LessonDecision } from '../math/lessons';
import { takesEveryForm } from '../math/answerForms';

/** Checks every kit goes through: its examples work, made-up problems work, and every lesson accepts its own answers. */

const kits = await Promise.all(KITS.map(async (meta) => ({ meta, kit: await loadKit(meta.type) })));

/** Anything the markup reader should have eaten. */
/** Plain text of some markup, without the words and set brackets it means to show. */
const bare = (m: string) => toPlain(m.replace(/"(\{|\}|undefined)"/g, ''));
const LEFTOVER = /[{}]|\bundefined\b|\bNaN\b|Infinity|\$(?!\d)|\*\*/;

function checkAsks(asks: LessonDecision[], where: string) {
  const ids = asks.map((a) => a.id);
  expect(new Set(ids).size, `${where}: two questions share an id (${ids})`).toBe(ids.length);
  for (const a of asks) {
    const got = a.check(a.answer);
    expect(got.ok, `${where}: "${a.prompt}" turns down its own answer ${a.answer}: ${got.ok ? '' : got.feedback}`).toBe(true);
    takesEveryForm(a, where);
    if (a.input.kind === 'choice') {
      const labels = a.input.options.map((o) => o.label);
      expect(labels.length, `${where}: "${a.prompt}" needs something to choose between`).toBeGreaterThan(1);
      expect(new Set(labels).size, `${where}: "${a.prompt}" repeats an option: ${labels}`).toBe(labels.length);
    }
    for (const t of [a.after ?? '', a.context ?? '']) expect(bare(t ?? ''), `${where}: ${a.id} ${t}`).not.toMatch(LEFTOVER);
    for (const t of [a.teach ?? '', a.prompt, a.why, ...(a.hints ?? [])]) {
      expect(t, `${where}: ${a.id}`).not.toMatch(/\bundefined\b|\bNaN\b|Infinity/);
      // Outside $…$ there's no markup, so braces would show up as braces.
      expect((t ?? '').replace(/\$[^$]*\$/g, ''), `${where}: ${a.id}: ${t}`).not.toMatch(/[{}$]/);
    }
  }
}

function checkSolved(kit: KitDef, i: Inputs, where: string) {
  const r = runKit(kit, i);
  expect(r.ok, `${where} ${JSON.stringify(i)}: ${r.ok ? '' : r.error}`).toBe(true);
  if (!r.ok) return;
  const at = `${where} ${JSON.stringify(i)}`;
  expect(r.steps.length, `${at}: no steps`).toBeGreaterThan(0);
  expect(r.asks.length, `${at}: no lesson`).toBeGreaterThan(0);
  expect(r.answerPlain, at).not.toMatch(LEFTOVER);
  for (const t of [r.label, r.caption ?? '', ...r.steps.flatMap((s) => [s.title, s.note ?? ''])]) expect(t.replace(/is undefined/g, ''), at).not.toMatch(LEFTOVER);
  for (const s of r.steps) {
    expect(bare(s.eq), `${at}: ${s.title}: ${s.eq}`).not.toMatch(LEFTOVER);
    if (s.lesson) expect(r.asks.map((a) => a.id), `${at}: step "${s.title}" points at a question that isn’t there`).toContain(s.lesson);
  }
  for (const d of r.details ?? []) expect(bare(d.value), `${at}: ${d.label}`).not.toMatch(LEFTOVER);
  for (const q of r.quantities ?? []) expect(Number.isFinite(q.value), `${at}: ${q.label}`).toBe(true);
  checkAsks(r.asks, at);
  checkGuide(r.guide, at);
}

describe('the list', () => {
  it('has one of each, and every one is a real tool with a loader', () => {
    expect(new Set(KITS.map((k) => k.type)).size).toBe(KITS.length);
    const names = KITS.flatMap((k) => k.names);
    expect(new Set(names).size, `${names.filter((n, i) => names.indexOf(n) !== i)}`).toBe(names.length);
    for (const k of KITS) {
      expect(isKitType(k.type)).toBe(true);
      expect(TOOLS[k.type].title).toBe(k.title);
      if (k.topic) expect(MATH_TOPICS.find((t) => t.id === k.topic)?.modes.some((m) => m.type === k.type), k.type).toBe(true);
    }
  });
});

describe.each(kits)('$meta.title', ({ kit, meta }) => {
  if (isTopicKit(kit)) {
    it('works out its examples, with a lesson for each', () => {
      const empty = topicEmpty(kit.topic);
      for (const mode of kit.topic.modes) expect(kit.examples.some((e) => e.mode === mode.id), `no example for ${mode.label}`).toBe(true);
      for (const e of kit.examples) {
        const r = solveTopic(kit.topic, { ...empty, ...e });
        expect(r.ok, `${JSON.stringify(e)}: ${r.ok ? '' : r.error}`).toBe(true);
        if (!r.ok) continue;
        checkAsks(buildTopicLesson(r), JSON.stringify(e));
        kit.figure?.(r);
        for (const s of kit.series?.(r) ?? []) expect(s.expr).not.toMatch(/NaN|undefined|Infinity/);
      }
    });
    it('starts a box with the same unit in every mode that has it', () => {
      const seen: Record<string, string> = {};
      for (const m of kit.topic.modes) for (const f of m.fields) expect(`${f.key}: ${(seen[f.key] ??= f.units[0])}`, `${m.id}: give this box its own key`).toBe(`${f.key}: ${f.units[0]}`);
    });

    it('works out every "find" of every kind of problem', () => {
      const empty = topicEmpty(kit.topic);
      for (const e of kit.examples) {
        const mode = kit.topic.modes.find((m) => m.id === e.mode)!;
        const r = solveTopic(kit.topic, { ...empty, ...e });
        if (!r.ok || !mode.finds) continue;
        // Turn it round: give what was found, ask for each of the others.
        for (const find of modeOf(kit.topic, e).finds ?? []) {
          if (find === e.find) continue;
          const f = mode.fields.find((x) => x.key === e.find);
          const g = mode.fields.find((x) => x.key === find);
          if (!f || !g || !Number.isFinite(r.si[f.name])) continue;
          const unit = f.units[0];
          const u = unit ? parseUnit(unit) : { factor: 1, offset: 0 };
          const given = String((r.si[f.name] - (u.offset ?? 0)) / u.factor);
          const back = solveTopic(kit.topic, { ...empty, ...e, find, [find]: '', [f.key]: given, [`${f.key}U`]: unit });
          expect(back.ok, `${meta.type} ${mode.id}: find ${find} from ${JSON.stringify({ ...e, [f.key]: given })}: ${back.ok ? '' : back.error}`).toBe(true);
          if (back.ok) expect(r.si[g.name] ? Math.abs(back.si[g.name] / r.si[g.name]) : 1 + back.si[g.name], `${meta.type} ${mode.id}: find ${find}`).toBeCloseTo(1, 2);
        }
      }
    });
    it('makes another one like it', () => {
      for (const e of kit.examples) for (let s = 1; s <= 6; s++) {
        const next = kitSimilar(kit, { ...topicEmpty(kit.topic), ...e }, s)!;
        const r = solveTopic(kit.topic, { ...topicEmpty(kit.topic), ...next });
        expect(r.ok, `${JSON.stringify(next)}: ${r.ok ? '' : r.error}`).toBe(true);
      }
    });
    return;
  }
  it.each(kit.modes)('$label: examples', (mode) => {
    expect(mode.examples.length).toBeGreaterThan(0);
    for (const e of mode.examples) {
      const i = { ...kitEmpty(kit), mode: mode.id, ...e };
      expect(kitMode(kit, i).id).toBe(mode.id);
      checkSolved(kit, i, mode.label);
      mode.live?.(i, () => {});
      mode.picture?.({ inputs: i, setInput: () => {}, set: () => {} });
    }
    // Empty boxes ask for something instead of breaking.
    const none = { ...kitEmpty(kit), mode: mode.id };
    const r = runKit(kit, none);
    if (!r.ok) expect(r.error, mode.label).not.toMatch(/couldn’t work that one out/);
    mode.live?.(none, () => {});
    mode.picture?.({ inputs: none, setInput: () => {}, set: () => {} });
    // A box that's only on the picture needs a picture to be on.
    if (fieldsOf(mode, none).some((f) => f.kind === 'num' && f.inPicture)) expect(mode.picture, mode.label).toBeDefined();
    for (const f of fieldsOf(mode, none)) if (f.kind === 'expr') f.reads && expect(() => f.reads!('2')).not.toThrow(TypeError);
  });
  it.each(kit.modes)('$label: made-up problems', (mode) => {
    const picks = fieldsOf(mode, {}).filter((f) => f.kind === 'choice');
    const starts: Inputs[] = [{}, ...picks.flatMap((f) => (f.kind === 'choice' ? f.options.map((o) => ({ [f.key]: o.id })) : [])), ...mode.examples];
    for (const [k, start] of starts.entries()) for (let s = 1; s <= Math.max(4, Math.ceil(30 / starts.length)); s++) {
      const cur = { ...kitEmpty(kit), mode: mode.id, ...start };
      const next = kitSimilar(kit, cur, s * 7919 + k);
      expect(next, `${mode.label}: nothing like ${JSON.stringify(cur)}`).not.toBeNull();
      checkSolved(kit, next!, `${mode.label} (made)`);
    }
  });
});
