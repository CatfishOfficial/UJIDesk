import { describe, expect, it } from 'vitest';
import { solveTopic, topicEmpty } from '../physics/topic';
import { toPlain } from '../math/markup';
import { isTopicKit, kitEmpty, kitSimilar, runKit, type Inputs } from './kit';
import { loadKit } from './load';
import { KITS } from './meta';
import { compute } from '../math/calcCompute';
import { guideKeys } from '../components/tools/calc/guide';

/** The math in every step reads the way a person would write it: no "− −3", no x²², no numbers gone missing. */
const kits = await Promise.all(KITS.map(async (meta) => ({ type: meta.type, kit: await loadKit(meta.type) })));
const UGLY = /[+-] [-−]|--|NaN(?!O)|Infinity|\[object|\$\{|\d[eE][+-]\d/;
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

/** A lesson's "type this on your calculator" line, the way the calculator's own keys would enter it. */
const typed = (calc: string) =>
  calc.replace(/²/g, '^2').replace(/³/g, '^3').replace(/°/g, '').replace(/(sin|cos|tan)⁻¹/g, 'a$1').replace(/(\d[\d.]*)e([+-]?)(\d+)/g, (_, m: string, sign: string, e: string) => `(${m}×10^(${sign === '-' ? '-' : ''}${e}))`);

describe('calculator lines', () => {
  it.each(kits.filter(({ kit }) => !isTopicKit(kit)))('$type', ({ kit }) => {
    if (isTopicKit(kit)) return;
    const bad: string[] = [];
    for (const m of kit.modes)
      for (const e of m.examples) {
        const base = { ...kitEmpty(kit), ...e, mode: m.id };
        for (const i of [base, ...[5, 55, 555].map((seed) => kitSimilar(kit, base, seed))]) {
          const r = i && runKit(kit, i);
          if (!r || !r.ok) continue;
          for (const a of r.asks) {
            if (!a.calc) continue;
            const got = compute(typed(a.calc));
            if ('error' in got || !a.check(got.value).ok) bad.push(`${m.id} ${a.id}: ${a.calc} gives ${'error' in got ? got.error : got.value}, not ${a.answer}`);
            const keys = guideKeys(a.calc, 'scientific');
            if (!keys.ok) bad.push(`${m.id} ${a.id}: no keys for ${a.calc}`);
          }
        }
      }
    expect([...new Set(bad)].join('\n')).toBe('');
  });
});
