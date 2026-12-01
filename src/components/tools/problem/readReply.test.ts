import { describe, expect, it } from 'vitest';
import { readReply } from './readReply';

/** A streamed reply, delivered in the given byte chunks (cut anywhere, even inside a character). */
function streamed(body: string, cuts: number[]): Response {
  const bytes = new TextEncoder().encode(body);
  const edges = [0, ...cuts, bytes.length];
  const stream = new ReadableStream<Uint8Array>({
    start(c) {
      for (let i = 0; i < edges.length - 1; i++) c.enqueue(bytes.slice(edges[i], edges[i + 1]));
      c.close();
    },
  });
  return new Response(stream, { status: 200, headers: { 'Content-Type': 'application/x-ndjson; charset=utf-8' } });
}
const lines = (...objs: object[]) => objs.map((o) => `${JSON.stringify(o)}\n`).join('');

describe('reading the photo reader’s reply', () => {
  it('shows each partial reading, then returns the result', async () => {
    const body = lines(
      { type: 'partial', text: 'Find the measure of ∠R' },
      { type: 'partial', text: 'Find the measure of ∠RWU. m∠T = 98°.' },
      { type: 'done', text: 'Find the measure of ∠RWU. m∠T = 98°.', tier: 'quick', notMath: false, uncertain: [], structured: null },
    );
    const seen: string[] = [];
    // Cut every 7 bytes: lines, and the 3-byte ∠, land across chunks.
    const cuts = Array.from({ length: Math.floor(new TextEncoder().encode(body).length / 7) }, (_, i) => (i + 1) * 7);
    const reply = await readReply(streamed(body, cuts), (t) => seen.push(t));
    expect(seen).toEqual(['Find the measure of ∠R', 'Find the measure of ∠RWU. m∠T = 98°.']);
    expect(reply.ok).toBe(true);
    expect(reply.data).toMatchObject({ type: 'done', text: 'Find the measure of ∠RWU. m∠T = 98°.', tier: 'quick' });
  });

  it('passes along what the model is thinking', async () => {
    const thoughts: string[] = [];
    const body = lines({ type: 'thinking', text: 'Reading the labels' }, { type: 'thinking', text: 'Placing the midpoints' }, { type: 'done', text: 'x' });
    const reply = await readReply(streamed(body, [9, 40]), () => {}, (t) => thoughts.push(t));
    expect(thoughts).toEqual(['Reading the labels', 'Placing the midpoints']);
    expect(reply.ok).toBe(true);
    // Without a listener, thinking lines are simply skipped.
    expect((await readReply(streamed(body, []), () => {})).ok).toBe(true);
  });

  it('a failure partway through comes back as an error', async () => {
    const reply = await readReply(streamed(lines({ type: 'partial', text: 'Find' }, { type: 'error', error: "Couldn't read that photo." }), [5]), () => {});
    expect(reply).toEqual({ ok: false, data: { type: 'error', error: "Couldn't read that photo." } });
  });

  it('a stream that just stops is an error, not a blank reading', async () => {
    const reply = await readReply(streamed(lines({ type: 'partial', text: 'Find' }), []), () => {});
    expect(reply.ok).toBe(false);
    expect(reply.data.error).toMatch(/stopped partway/);
  });

  it('the last line needs no newline, and junk lines are skipped', async () => {
    const body = `not json\n\n${JSON.stringify({ type: 'done', text: 'x = 1' })}`;
    const reply = await readReply(streamed(body, [3]), () => {});
    expect(reply).toEqual({ ok: true, data: { type: 'done', text: 'x = 1' } });
  });

  it('plain JSON replies still work: turned away before reading, or an older server', async () => {
    const limited = new Response(JSON.stringify({ error: 'Give it a minute.' }), { status: 429, headers: { 'Content-Type': 'application/json' } });
    expect(await readReply(limited, () => {})).toEqual({ ok: false, data: { error: 'Give it a minute.' } });
    const old = new Response(JSON.stringify({ text: 'x = 1', notMath: false }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    expect(await readReply(old, () => {})).toEqual({ ok: true, data: { text: 'x = 1', notMath: false } });
    const broken = new Response('<html>502</html>', { status: 502, headers: { 'Content-Type': 'text/html' } });
    expect(await readReply(broken, () => {})).toEqual({ ok: false, data: {} });
  });
});
