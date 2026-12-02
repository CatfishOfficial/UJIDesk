import { describe, expect, it } from 'vitest';
import { rig } from './fakeEnv';
import { aiCommands } from './commands/ai';
import { askAI, ndjsonLines } from './ask';
import type { DeskEnv } from './env';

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
