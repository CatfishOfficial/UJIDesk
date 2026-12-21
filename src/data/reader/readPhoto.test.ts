import { afterEach, describe, expect, it, vi } from 'vitest';
import type OpenAI from 'openai';
import { readPhoto, readTier, tierSettings } from '../../../api/_reader';
import { EMPTY_READING } from './reading';

/**
 * A stand-in for the OpenAI client's streaming call: it hands out the reply in
 * pieces, then finishes (or never does, to test the deadline).
 */
function fakeClient(pieces: string[], opts: { finish?: boolean; parsed?: unknown; usage?: object } = {}) {
  const calls: Record<string, unknown>[] = [];
  const client = {
    responses: {
      stream(params: Record<string, unknown>) {
        calls.push(params);
        const handlers: ((e: { delta: string }) => void)[] = [];
        let reject: (e: unknown) => void = () => {};
        const final = new Promise((res, rej) => {
          reject = rej;
          setTimeout(async () => {
            for (const p of pieces) {
              handlers.forEach((h) => h({ delta: p }));
              await new Promise((r) => setTimeout(r, 1));
            }
            if (opts.finish !== false) res({ output_parsed: opts.parsed ?? null, usage: opts.usage });
          }, 0);
        });
        return {
          on: (_: string, h: (e: { delta: string }) => void) => handlers.push(h),
          abort: () => reject(new Error('aborted')),
          finalResponse: () => final,
        };
      },
    },
  };
  return { client: client as unknown as OpenAI, calls };
}

const REPLY = { ...EMPTY_READING, problem: 'Find x.', facts: [{ kind: 'side', name: 'AB', of: '', value: 'x' }], find: { what: 'value', name: 'x' } };

afterEach(() => vi.useRealTimers());

describe('readPhoto', () => {
  it('streams the words, then returns the reading, with what it cost', async () => {
    const json = JSON.stringify(REPLY);
    const { client, calls } = fakeClient([json.slice(0, 15), json.slice(15, 19), json.slice(19)], { parsed: REPLY, usage: { input_tokens: 900, input_tokens_details: { cached_tokens: 800 }, output_tokens: 120, output_tokens_details: { reasoning_tokens: 40 } } });
    const words: string[] = [];
    const r = await readPhoto(client, { image: 'data:image/jpeg;base64,xx', tier: 'quick', kind: 'pythag', onProblem: (w) => words.push(w) });
    expect(words.at(-1)).toBe('Find x.');
    expect(r).toMatchObject({ complete: true, reading: { problem: 'Find x.', find: { what: 'value', name: 'x' } }, usage: { input: 900, cached: 800, output: 120, reasoning: 40 } });
    expect(r.stopped).toBeUndefined();
    // Not kept on OpenAI's side, the same cached instructions every time, the opened tool in the message.
    expect(calls[0]).toMatchObject({ store: false, prompt_cache_key: 'uji-reader' });
    expect(JSON.stringify(calls[0].input)).toContain("UJI's pythag tool");
  });

  it('keeps the words of a read cut off at its token limit', async () => {
    const { client } = fakeClient(['{"problem":"Solve 6x - 2 = 2x + 22","facts":[{"ki'], { parsed: null });
    const r = await readPhoto(client, { image: 'data:image/png;base64,xx', tier: 'quick' });
    expect(r).toMatchObject({ complete: false, stopped: 'cut off', reading: { problem: 'Solve 6x - 2 = 2x + 22', facts: [] } });
  });

  it('stops at the deadline with what it has', async () => {
    vi.useFakeTimers();
    const { client } = fakeClient(['{"problem":"Find DE'], { finish: false });
    const p = readPhoto(client, { image: 'data:image/png;base64,xx', tier: 'quick' });
    await vi.advanceTimersByTimeAsync(tierSettings('quick').deadline + 10);
    expect(await p).toMatchObject({ complete: false, stopped: 'deadline', reading: { problem: 'Find DE' } });
  });

  it('stops when the student closes the window', async () => {
    const { client } = fakeClient(['{"problem":"Find'], { finish: false });
    const stop = new AbortController();
    const p = readPhoto(client, { image: 'data:image/png;base64,xx', tier: 'careful', signal: stop.signal });
    await new Promise((r) => setTimeout(r, 5));
    stop.abort();
    expect(await p).toMatchObject({ complete: false, stopped: 'aborted' });
  });
});

describe('tiers', () => {
  it('only an explicit request gets the careful (pricier) read', () => {
    expect(readTier('careful')).toBe('careful');
    for (const other of ['quick', undefined, null, 'CAREFUL', 'gpt-5', 1, {}]) expect(readTier(other)).toBe('quick');
  });

  it('take their models and efforts from the environment, with an old "minimal" counting as none', () => {
    expect(tierSettings('quick', {})).toMatchObject({ model: 'gpt-6.1-terra', effort: 'low' });
    expect(tierSettings('careful', {})).toMatchObject({ model: 'gpt-6.1-terra', effort: 'medium' });
    expect(tierSettings('quick', { RECOGNIZE_MODEL: 'gpt-6-luna', RECOGNIZE_EFFORT: 'minimal' })).toMatchObject({ model: 'gpt-6-luna', effort: 'none' });
    expect(tierSettings('careful', { RECOGNIZE_EFFORT_CAREFUL: 'max' }).effort).toBe('medium');
  });
});
