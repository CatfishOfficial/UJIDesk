import { describe, expect, it } from 'vitest';
import { askInstructions, MATH } from './prompt';
import { askTools, runAskTool } from './tools';
import { askLoop, type ModelTurn } from './loop';

const brief = {
  given: [
    { name: 'v_0', value: '5 m/s' },
    { name: 'a', value: '2 m/s^2' },
    { name: 'd', value: '10 m' },
  ],
  equations: ['v = sqrt(v_0^2 + 2*a*d)'],
  find: ['v'],
  units: [],
  constraints: [],
  angle: 'deg',
};

describe('what the terminal AI is told', () => {
  it('is the same every time, small, and keeps the model away from arithmetic', () => {
    expect(askInstructions()).toBe(askInstructions());
    expect(askInstructions()).toContain(MATH);
    expect(MATH).toMatch(/Never do arithmetic/);
    expect(askInstructions().length).toBeLessThan(3000);
  });

  it('offers two strict tools: every property required, nothing extra allowed', () => {
    const tools = askTools();
    expect(tools.map((t) => t.name)).toEqual(['run_formula', 'open_tool']);
    const check = (schema: Record<string, unknown>) => {
      if (schema.type === 'object') {
        expect(schema.additionalProperties).toBe(false);
        expect(Object.keys(schema.properties as object).sort()).toEqual([...(schema.required as string[])].sort());
        for (const p of Object.values(schema.properties as Record<string, Record<string, unknown>>)) check(p);
      }
      if (schema.type === 'array') check(schema.items as Record<string, unknown>);
    };
    for (const t of tools) {
      expect(t.strict).toBe(true);
      check(t.parameters);
    }
    // The tool list stays affordable: it's sent with every question.
    expect(JSON.stringify(tools).length).toBeLessThan(5000);
  });
});

describe('running what the AI asks for', () => {
  it('run_formula: UJI works it out and hands back its answers', () => {
    const r = runAskTool('run_formula', JSON.stringify(brief), 'how fast after 10 m?');
    expect(r.failed).toBe(false);
    const out = JSON.parse(r.output);
    expect(out.answers).toEqual([{ name: 'v', value: '8.06 m/s', method: 'evaluated' }]);
    expect(out.note).toMatch(/right formulas/);
    expect(r.line).toMatchObject({ type: 'formula', procedure: { equations: brief.equations } });
  });

  it('run_formula: problems go back so the model can fix them, and still reach the terminal', () => {
    const r = runAskTool('run_formula', JSON.stringify({ ...brief, given: brief.given.slice(0, 2) }), 'q');
    expect(r.failed).toBe(true);
    expect(JSON.parse(r.output).problems[0]).toMatch(/unknowns/);
    expect(r.line?.type).toBe('formula');
  });

  it('refuses arguments that are not the schema, or not JSON', () => {
    expect(runAskTool('run_formula', JSON.stringify({ equations: [] }), 'q')).toMatchObject({ failed: true, line: null });
    expect(runAskTool('run_formula', '{oops', 'q')).toMatchObject({ failed: true, line: null });
    expect(runAskTool('rm_rf', '{}', 'q')).toMatchObject({ failed: true, line: null });
  });

  it('open_tool: opens a solver, and drops numbers the question never gave', () => {
    const ok = runAskTool('open_tool', JSON.stringify({ tool: 'quadratic', fields: [{ name: 'eq', value: 'x^2 - 5x + 6 = 0' }] }), 'solve x^2 - 5x + 6 = 0');
    expect(ok.line).toEqual({ type: 'tool', tool: 'quadratic', inputs: { eq: 'x^2 - 5x + 6 = 0' } });
    const madeUp = runAskTool('open_tool', JSON.stringify({ tool: 'slopeFromPoints', fields: [{ name: 'x1', value: '2' }, { name: 'y1', value: '3' }, { name: 'x2', value: '4' }, { name: 'y2', value: '99' }] }), 'slope through (2, 3) and (4, 7)');
    expect(madeUp.line).toMatchObject({ inputs: { y2: '' } });
    expect(JSON.parse(madeUp.output).cleared).toEqual(['y2']);
    expect(runAskTool('open_tool', JSON.stringify({ tool: 'pythag', fields: [] }), 'q').failed).toBe(true);
  });
});

/** A pretend model: plays back scripted turns, recording what it was sent. */
function scripted(turns: ((input: unknown[], final: boolean) => ModelTurn)[]) {
  const seen: { input: unknown[]; final: boolean }[] = [];
  let i = 0;
  const callModel = async (input: unknown[], final: boolean) => {
    seen.push({ input: [...input], final });
    return turns[Math.min(i++, turns.length - 1)](input, final);
  };
  return { callModel, seen };
}
const words: ModelTurn = { calls: [], items: [], incomplete: false };
const call = (name: string, args: unknown, id = 'c1'): ModelTurn => {
  const c = { call_id: id, name, arguments: JSON.stringify(args) };
  return { calls: [c], items: [{ type: 'function_call', ...c }], incomplete: false };
};

describe('the tool loop', () => {
  it('a question with no math: one turn, no tools', async () => {
    const m = scripted([() => words]);
    const shown: unknown[] = [];
    const r = await askLoop({ question: 'why is the sky blue?', callModel: m.callModel, onTool: (l) => shown.push(l) });
    expect(r).toEqual({ incomplete: false, toolCalls: 0, failedCalls: 0 });
    expect(m.seen).toHaveLength(1);
    expect(shown).toEqual([]);
  });

  it('a calculation: the AI calls run_formula, UJI answers, the AI explains', async () => {
    const m = scripted([() => call('run_formula', brief), () => words]);
    const shown: unknown[] = [];
    await askLoop({ question: 'q', callModel: m.callModel, onTool: (l) => shown.push(l) });
    expect(shown).toHaveLength(1);
    // The second turn carries the AI's own call and UJI's result, matched by call_id.
    const second = m.seen[1].input as { type?: string; call_id?: string; output?: string }[];
    expect(second.map((x) => x.type ?? 'user')).toEqual(['user', 'function_call', 'function_call_output']);
    expect(second[2].call_id).toBe('c1');
    expect(JSON.parse(second[2].output!).answers[0].value).toBe('8.06 m/s');
  });

  it('a bad procedure gets corrected', async () => {
    const m = scripted([() => call('run_formula', { ...brief, equations: ['v = sqrt(v_0^2 + 2*a*d'] }), () => call('run_formula', brief, 'c2'), () => words]);
    const r = await askLoop({ question: 'q', callModel: m.callModel, onTool: () => {} });
    expect(r).toMatchObject({ toolCalls: 2, failedCalls: 1 });
  });

  it('never loops forever: after the rounds or the fixes run out, it has to answer in words', async () => {
    const m = scripted([() => call('run_formula', { equations: [] })]);
    const r = await askLoop({ question: 'q', callModel: m.callModel, onTool: () => {} });
    expect(m.seen.at(-1)!.final).toBe(true);
    expect(m.seen.length).toBeLessThanOrEqual(4);
    expect(r.failedCalls).toBe(3);
    const n = scripted([() => call('run_formula', brief)]);
    await askLoop({ question: 'q', callModel: n.callModel, onTool: () => {} });
    expect(n.seen).toHaveLength(4);
    expect(n.seen.map((s) => s.final)).toEqual([false, false, false, true]);
  });
});
