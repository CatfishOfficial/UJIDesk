import { describe, expect, it } from 'vitest';
import { zodTextFormat } from 'openai/helpers/zod';
import { askText, instructions, toolGuide } from './prompt';
import { FACT_KINDS } from './reading';
import { ReadingSchema } from './schema';
import { MODEL_TOOLS, RECOGNIZABLE_TOOLS } from './tools';
import { partialProblem } from './stream';

describe('what the photo reader is told', () => {
  it('is the same for every read, so it can be cached', () => {
    expect(instructions()).toBe(instructions());
    expect(instructions()).not.toMatch(/opened this from|second, careful look/);
  });

  it('teaches every kind of fact', () => {
    for (const k of FACT_KINDS) expect(instructions(), k).toMatch(new RegExp(`(^|\\n)- (\\w+, )?${k}[:,]`, 'm'));
  });

  it('never mentions a shape tool’s fields: picking and filling those is the router’s job', () => {
    const named = new Set(MODEL_TOOLS.flatMap((t) => t.fields));
    for (const t of RECOGNIZABLE_TOOLS.filter((x) => !x.named)) {
      expect(toolGuide(), t.type).not.toContain(`- ${t.type}:`);
      // Slots only the shape tools have (mid1, side2, link, h1, vg, …); plain words like "shape" and "find" are fine.
      const slots = t.fields.filter((x) => !named.has(x) && (/\d/.test(x) || ['link', 'vg', 'gm', 'vm', 'cen', 'opp', 'adj', 'hyp'].includes(x)));
      for (const f of slots) expect(instructions(), `${t.type}.${f}`).not.toMatch(new RegExp(`\\b${f}\\b`));
    }
  });

  it('guides each tool the model may name, field by field', () => {
    const guide = toolGuide();
    for (const t of MODEL_TOOLS) {
      const line = guide.split('\n').find((l) => l.startsWith(`- ${t.type}:`));
      expect(line, t.type).toBeTruthy();
      for (const f of t.fields) expect(line, `${t.type}.${f}`).toContain(`${f}`);
    }
    expect(guide).toContain('type (alpha|beta|positron)');
  });

  it('stays small: every read pays for it', () => {
    // Cut from 8,228 characters to a format spec on 2026-12-29: keep it that way.
    expect(instructions().length).toBeLessThan(5_500);
    expect(JSON.stringify(zodTextFormat(ReadingSchema, 'reading').schema).length).toBeLessThan(2_500);
  });
});

describe('the message with the photo', () => {
  it('names the tool the student opened, as a hint', () => {
    expect(askText('pythag')).toContain("UJI's pythag tool");
    expect(askText(undefined)).toBe('Read the problem in this photo.');
    expect(askText('any')).toBe('Read the problem in this photo.');
  });

  it('on a careful look, says what was off the first time, capped', () => {
    const t = askText(undefined, true, ['The angles of △ABC add up to 190°, not 180°.', 7, 'x'.repeat(500), 'b', 'c']);
    expect(t).toContain('add up to 190°');
    expect(t).not.toContain('x'.repeat(201));
    expect(t).not.toContain(' c)');
    expect(askText(undefined, true)).toContain('the student says');
    // Doubts only count on a careful read.
    expect(askText(undefined, false, ['anything'])).not.toContain('anything');
  });
});

describe('the words while they’re still being written', () => {
  const FULL = JSON.stringify({ problem: 'Find the measure of ∠RWU. "Not to scale."', facts: [{ kind: 'angle', name: 'T', of: '', value: '98' }] });

  it('only ever grow, from JSON cut off anywhere', () => {
    let last = '';
    for (let n = 0; n <= FULL.length; n++) {
      const p = partialProblem(FULL.slice(0, n));
      expect(p.problem.startsWith(last), `at ${n}`).toBe(true);
      last = p.problem;
    }
    expect(partialProblem(FULL)).toEqual({ problem: 'Find the measure of ∠RWU. "Not to scale."', done: true });
  });

  it('never show half an escape', () => {
    expect(partialProblem('{"problem":"say \\').problem).toBe('say ');
    expect(partialProblem('{"problem":"x \\u22').problem).toBe('x ');
    expect(partialProblem('{"problem":"x \\u2220R').problem).toBe('x ∠R');
  });

  it('nothing yet, or not the shape expected: no words', () => {
    expect(partialProblem('')).toEqual({ problem: '', done: false });
    expect(partialProblem('{"notMath":true}')).toEqual({ problem: '', done: false });
  });
});
