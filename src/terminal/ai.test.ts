import { describe, expect, it } from 'vitest';
import { rig } from './fakeEnv';
import { aiCommands } from './commands/ai';
import { askAI, ndjsonLines } from './ask';
import type { DeskEnv } from './env';
import { routeQuestion } from './aiRoute';
import { formulaCommands } from './commands/formula';

const tick = () => new Promise((r) => setTimeout(r, 0));

/** A pretend AI that answers in pieces. */
const answering =
  (pieces: string[], end: Awaited<ReturnType<DeskEnv['ask']>> = { ok: true, cut: false }): DeskEnv['ask'] =>
  async (_p, { onText }) => {
    for (const p of pieces) {
      await tick();
      onText(p);
    }
    return end;
  };

describe('ai', () => {
  it('streams the answer onto its own lines', async () => {
    let asked = '';
    const { eng, out } = rig(
      {
        ask: (p, o) => {
          asked = p;
          return answering(['\n Blue light ', 'scatters more.\nThat', "'s why."])(p, o);
        },
      },
      aiCommands,
    );
    expect(await eng.run('AI why is the sky blue?')).toBe(0);
    expect(asked).toBe('why is the sky blue?');
    expect(out()).toContain('Blue light scatters more.\nThat\'s why.');
    expect(out()).not.toContain('…');
  });

  it('says what went wrong, and when an answer was cut off', async () => {
    const a = rig({ ask: async () => ({ ok: false, error: "That's a lot of questions at once." }) }, aiCommands);
    expect(await a.eng.run('ai hi')).toBe(1);
    expect(a.out()).toContain("That's a lot of questions at once.");
    expect(a.out()).not.toContain('…');
    const b = rig({ ask: answering(['Long answer'], { ok: true, cut: true }) }, aiCommands);
    await b.eng.run('ai tell me everything');
    expect(b.out()).toContain('[answer cut off');
  });

  it('needs a question, and is paused during practice', async () => {
    const { eng, out, desk } = rig({}, aiCommands);
    expect(await eng.run('ai')).toBe(1);
    expect(out()).toContain('Usage: ai <question>');
    desk.locked = true;
    expect(await eng.run('ai what is 2+2')).toBe(1);
    expect(out()).toContain('paused while a practice set is going');
  });

  it('Ctrl+C stops an answer', async () => {
    const { eng, out } = rig(
      {
        ask: (_p, { signal, onText }) =>
          new Promise((_r, reject) => {
            onText('Starting to');
            signal.addEventListener('abort', () => reject(new DOMException('stopped', 'AbortError')));
          }),
      },
      aiCommands,
    );
    const done = eng.run('ask something long');
    await tick();
    eng.interrupt();
    expect(await done).toBe(130);
    expect(out()).toContain('Starting to');
  });
});

describe('the AI client', () => {
  it('splits streamed lines, keeping a half-arrived one', () => {
    expect(ndjsonLines('{"type":"text","text":"a"}\n{"type":"te')).toEqual({ lines: [{ type: 'text', text: 'a' }], rest: '{"type":"te' });
    expect(ndjsonLines('garbage\n\n{"type":"done"}\n').lines).toEqual([{ type: 'done' }]);
  });

  const reply = (status: number, body: string) =>
    (async () =>
      new Response(
        new ReadableStream({
          start(c) {
            // In two pieces, split mid-line.
            const enc = new TextEncoder();
            c.enqueue(enc.encode(body.slice(0, 15)));
            c.enqueue(enc.encode(body.slice(15)));
            c.close();
          },
        }),
        { status },
      )) as unknown as typeof fetch;

  it('streams text and reports how it ended', async () => {
    let got = '';
    const r = await askAI('hi', { signal: new AbortController().signal, onText: (t) => (got += t), fetch: reply(200, '{"type":"text","text":"Hel"}\n{"type":"text","text":"lo"}\n{"type":"done","cut":false}\n') });
    expect(got).toBe('Hello');
    expect(r).toEqual({ ok: true, cut: false });
  });

  it('passes on the server’s error', async () => {
    const f = (async () => new Response(JSON.stringify({ error: 'Too many.' }), { status: 429 })) as unknown as typeof fetch;
    expect(await askAI('hi', { signal: new AbortController().signal, onText: () => {}, fetch: f })).toEqual({ ok: false, error: 'Too many.' });
    const cut = await askAI('hi', { signal: new AbortController().signal, onText: () => {}, fetch: reply(200, '{"type":"text","text":"Hel"}\n') });
    expect(cut.ok).toBe(false);
  });
});

describe('ai answers in code first', () => {
  it('routes arithmetic, tool problems and written-out formulas away from the AI', () => {
    expect(routeQuestion('what is 2^10?')).toMatchObject({ kind: 'calc', value: '1024' });
    expect(routeQuestion('1/3 + 1/6')).toMatchObject({ kind: 'calc', exact: '{1/2}' });
    expect(routeQuestion('solve x^2 - 5x + 6 = 0')).toMatchObject({ kind: 'problem', problem: { type: 'quadratic' } });
    expect(routeQuestion('3, 7, 11, 15')).toMatchObject({ kind: 'problem' });
    expect(routeQuestion('v = d/t; d = 10 m; t = 2 s')).toMatchObject({ kind: 'formula' });
  });

  it('leaves explanations, ordinary questions and --ask to the AI', () => {
    expect(routeQuestion('how do I solve x^2 - 5x + 6 = 0').kind).toBe('ask');
    expect(routeQuestion('why is the sky blue?').kind).toBe('ask');
    expect(routeQuestion('what does 2^10 mean').kind).toBe('ask');
    expect(routeQuestion('2 + 2', { force: true }).kind).toBe('ask');
    expect(routeQuestion('x + 2').kind).not.toBe('calc');
    expect(routeQuestion('v = d / t').kind).not.toBe('formula');
  });

  it('works these out without calling the AI', async () => {
    let asked = 0;
    const { eng, out, desk } = rig({ ask: async () => (asked++, { ok: true, cut: false }) }, [...aiCommands, ...formulaCommands]);
    expect(await eng.run('ai 2+2')).toBe(0);
    expect(out()).toContain('= 4');
    expect(await eng.run('ai solve x^2 - 5x + 6 = 0')).toBe(0);
    expect(desk.calls).toContainEqual(['launchProblem', 'quadratic', { eq: 'x^2 - 5x + 6 = 0' }]);
    expect(await eng.run('ai v = d/t; d = 10 m; t = 2 s')).toBe(0);
    expect(out()).toContain('v = 5 m/s');
    expect(asked).toBe(0);
    expect(await eng.run('ai --ask 2+2')).toBe(0);
    expect(asked).toBe(1);
  });

  it('runs the AI’s formulas here and prints them as UJI’s, apart from its words', async () => {
    const { eng, out, desk } = rig(
      {
        ask: async (_p, { onText, onLine }) => {
          onText('Use v = d/t.');
          onLine?.({ type: 'formula', procedure: { given: [{ name: 'd', value: '10 m' }, { name: 't', value: '2 s' }], equations: ['v = d/t'], find: ['v'] } });
          onLine?.({ type: 'tool', tool: 'quadratic', inputs: { eq: 'x^2 = 4' } });
          onText('So it goes 5 m/s.');
          return { ok: true, cut: false };
        },
      },
      [...aiCommands, ...formulaCommands],
    );
    expect(await eng.run('ai a car goes 10 m in 2 s, how fast')).toBe(0);
    const text = out();
    expect(text).toContain('Use v = d/t.\nWorked out by UJI:');
    expect(text).toContain('v = 5 m/s');
    expect(text).toContain('UJI worked out these formulas exactly as given');
    expect(text).toContain('So it goes 5 m/s.');
    expect(text).toContain("the results marked \"Worked out by UJI\" are UJI's own");
    expect(desk.calls).toContainEqual(['launchProblem', 'quadratic', { eq: 'x^2 = 4' }]);

    // formula open shows the same formulas, with every step, in the Formula window.
    expect(await eng.run('formula open')).toBe(0);
    const open = desk.calls.find((c) => c[0] === 'openWindow' && c[1] === 'formula') as [string, string, { data: Record<string, unknown> }];
    expect(open[2].data).toMatchObject({ lines: 'v = d/t', values: { d: { value: '10', unit: 'm' } }, find: ['v'], runOnOpen: true });
  });
});

describe('the formula command', () => {
  it('works formulas out, says what went wrong, and opens the window', async () => {
    const { eng, out, desk } = rig({}, formulaCommands);
    expect(await eng.run('formula KE = 1/2 m v^2; m = 2 kg; v = 3 m/s; find KE in kJ')).toBe(0);
    expect(out()).toContain('KE = 0.00900 kJ');
    expect(await eng.run('formula v = (d/t; d = 10 m')).toBe(1);
    expect(out()).toMatch(/Line 1: /);
    expect(await eng.run('formula')).toBe(0);
    expect(desk.calls).toContainEqual(['openWindow', 'formula']);
  });

  it('passes the AI’s formula and tool lines on from the stream', async () => {
    const lines: unknown[] = [];
    const body = '{"type":"formula","procedure":{"equations":["v = d/t"]}}\n{"type":"tool","tool":"quadratic","inputs":{"eq":"x^2=4"}}\n{"type":"done"}\n';
    const f = (async () => new Response(body, { status: 200 })) as unknown as typeof fetch;
    await askAI('hi', { signal: new AbortController().signal, onText: () => {}, onLine: (l) => lines.push(l), fetch: f });
    expect(lines).toEqual([
      { type: 'formula', procedure: { equations: ['v = d/t'] } },
      { type: 'tool', tool: 'quadratic', inputs: { eq: 'x^2=4' } },
    ]);
  });
});
