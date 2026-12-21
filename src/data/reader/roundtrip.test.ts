import { describe, expect, it } from 'vitest';
import { rng } from '../../math/challenge';
import { TOPICS } from '../../math/challengeTopics';
import { TOOLS } from '../tools';
import { checkGuess } from './check';
import { GEOMETRY_TOPICS, TOPIC_TOOL, readingFor } from './fixtures';
import { routeReading } from './route';
import { answerNumbers, solveShape } from './solve';

const LEVELS = ['gentle', 'regular', 'spicy'] as const;

describe('a perfect reading of any practice problem opens the right tool, solved to the same answer', () => {
  for (const [t, topic] of GEOMETRY_TOPICS.entries())
    it(topic, () => {
      const fails: string[] = [];
      for (let seed = 1; seed <= 200; seed++) {
        const r = rng(seed * 7919 + t);
        const spec = TOPICS[topic].generate(r, LEVELS[seed % 3]);
        const type = TOPIC_TOOL[topic];
        const blank = (TOOLS[type].initialData() as { inputs: Record<string, string> }).inputs;
        const want = solveShape(type, checkGuess(type, { ...blank, ...spec })!.inputs);
        if (!want?.ok) continue;
        const reading = readingFor(topic, spec, r);
        const route = routeReading(reading);
        const got = route && solveShape(route.type, route.inputs);
        const ok = got?.ok && answerNumbers(got.answer) === answerNumbers(want.answer) && !route!.doubts.length;
        if (!ok) fails.push(`${seed}: ${JSON.stringify(spec)}\n   facts ${JSON.stringify(reading.facts.map((f) => [f.kind, f.name, f.of, f.value].filter(Boolean).join(' ')))} find ${JSON.stringify(reading.find)}\n   → ${route?.type} ${JSON.stringify(route?.inputs)} ${JSON.stringify(route?.doubts)}\n   want ${want.answer} got ${got && (got.ok ? got.answer : got.message)}`);
      }
      expect(fails.slice(0, 6).join('\n')).toBe('');
    });
});
