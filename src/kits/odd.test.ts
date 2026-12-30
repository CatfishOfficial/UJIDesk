import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { solveTopic, topicEmpty } from '../physics/topic';
import { toPlain } from '../math/markup';
import { isTopicKit, kitEmpty, runKit, type Inputs } from './kit';
import { loadKit } from './load';
import { KITS } from './meta';

/**
 * Odd things typed into every box of every kit: zero, negatives, numbers too big
 * to work with, words, a stray minus. Each has to give an answer or a sentence
 * that helps, never a crash, NaN, or a picture drawn at NaN. (A number so big that
 * adding a step to it changes nothing once hung a tick loop, which would show up
 * here as a timeout.)
 */

// Just enough of a page for figures to be drawn in Node.
vi.stubGlobal('window', { matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }), addEventListener() {}, removeEventListener() {} });

const ODD = ['0', '-5', '1e300', '1e-300', '99999999999999999999', 'abc', '1/0', '-', '💩', '1,000', '100%', '0, 0, 0', '((', '1/x', '180'];
const BROKEN = /\bNaN\b|Infinity|\[object/;
const STUCK = 'UJI couldn’t work that one out';
const kits = await Promise.all(KITS.map(async (meta) => ({ type: meta.type, kit: await loadKit(meta.type) })));

describe.each(kits)('$type with odd input', ({ kit }) => {
  const topic = isTopicKit(kit);
  const cases: Inputs[] = (topic ? kit.examples.slice(0, 4) : kit.modes.map((m) => ({ ...m.examples[0], mode: m.id }))).flatMap((e) =>
    Object.keys(e)
      .filter((k) => k !== 'mode' && k !== 'find' && !/^c_|U$/.test(k))
      .flatMap((k) => ODD.map((o) => ({ ...e, [k]: o }))),
  );
  it('answers or explains, and draws nothing broken', () => {
    const bad: string[] = [];
    for (const i of cases) {
      const say = (what: string) => bad.push(`${what}: ${JSON.stringify(i)}`);
      if (topic) {
        const r = solveTopic(kit.topic, { ...topicEmpty(kit.topic), ...i });
        if (r.ok ? BROKEN.test(JSON.stringify(r.steps)) : BROKEN.test(r.error)) say('text');
        continue;
      }
      const r = runKit(kit, { ...kitEmpty(kit), ...i });
      if (!r.ok) {
        if (r.error.startsWith(STUCK) || BROKEN.test(r.error)) say(r.error);
        continue;
      }
      if (BROKEN.test([toPlain(r.answer), r.answerPlain, r.caption, ...r.steps.flatMap((s) => [s.title, s.eq, s.note]), ...(r.details ?? []).map((d) => d.value)].join(' '))) say('text');
      // A figure with a menu in it needs a real page, so those are only checked in the browser.
      let html = '';
      try {
        html = renderToStaticMarkup(createElement('div', null, r.figure));
      } catch (e) {
        if (!/document|DOM element/.test(String(e))) say(String(e));
      }
      if (/="[^"]*\b(?:NaN|Infinity)\b/.test(html)) say('figure');
    }
    expect(bad.slice(0, 5)).toEqual([]);
  });
});
