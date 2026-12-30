import { describe, expect, it } from 'vitest';
import { solveTopic, topicEmpty } from '../physics/topic';
import { toPlain } from '../math/markup';
import { isTopicKit, kitEmpty, kitSimilar, runKit, type Inputs } from './kit';
import { loadKit } from './load';
import { KITS } from './meta';

/** The math in every step reads the way a person would write it: no "− −3", no x²², no numbers gone missing. */
const kits = await Promise.all(KITS.map(async (meta) => ({ type: meta.type, kit: await loadKit(meta.type) })));
const UGLY = /[+-] [-−]|--|NaN|Infinity|\[object|\$\{|\d[eE][+-]\d/;
/** A power of a power needs brackets: (x²)², not x²². */
const STACKED = /\^(?:\{[^{}]*\}|\w)\^/;

describe('tidy steps', () => {
  it.each(kits)('$type', ({ kit }) => {
    const bad: string[] = [];
    const examples: Inputs[] = isTopicKit(kit) ? kit.examples : kit.modes.flatMap((m) => m.examples.map((e) => ({ ...e, mode: m.id })));
    for (const e of examples) {
      const base = { ...(isTopicKit(kit) ? topicEmpty(kit.topic) : kitEmpty(kit)), ...e };
      for (const i of [base, ...[7, 77, 777].map((seed) => kitSimilar(kit, base, seed))]) {
        const r = i && (isTopicKit(kit) ? solveTopic(kit.topic, i) : runKit(kit, i));
        if (!r || !r.ok) continue;
        for (const s of r.steps) if (UGLY.test(toPlain(s.eq ?? '')) || STACKED.test(s.eq ?? '')) bad.push(`${i.mode} ${s.title}: ${toPlain(s.eq)}`);
      }
    }
    expect([...new Set(bad)].join('\n')).toBe('');
  });
});
