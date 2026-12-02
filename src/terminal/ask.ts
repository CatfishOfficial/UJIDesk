import type { AskLine } from '../data/ai';

export type AskResult = { ok: true; cut: boolean } | { ok: false; error: string };

/** Splits streamed NDJSON into whole lines, keeping an unfinished tail for next time. */
export function ndjsonLines(buffer: string): { lines: AskLine[]; rest: string } {
  const parts = buffer.split('\n');
  const rest = parts.pop() ?? '';
  const lines: AskLine[] = [];
  for (const p of parts) {
    if (!p.trim()) continue;
    try {
      lines.push(JSON.parse(p) as AskLine);
    } catch {
      /* a garbled line is skipped */
    }
  }
  return { lines, rest };
}

/**
 * Sends one question to api/ask.ts and streams the answer to onText. Resolves
 * with how it ended; aborting the signal (Ctrl+C) rejects with an AbortError.
 */
export async function askAI(prompt: string, opts: { signal: AbortSignal; onText: (t: string) => void; fetch?: typeof fetch }): Promise<AskResult> {
  const f = opts.fetch ?? fetch;
  let res: Response;
  try {
    res = await f('/api/ask', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ prompt }), signal: opts.signal });
  } catch (err) {
    if (opts.signal.aborted) throw err;
    return { ok: false, error: navigator.onLine === false ? "You're offline: the AI needs the internet." : "Couldn't reach the AI. Try again in a moment." };
  }
  if (!res.ok || !res.body) {
    const body = (await res.json().catch(() => null)) as { error?: string } | null;
    return { ok: false, error: body?.error ?? (res.status === 404 ? "The AI isn't on this copy of UJI (no server)." : `The AI didn't answer (${res.status}).`) };
  }
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  for (;;) {
    const { value, done } = await reader.read();
    buffer += decoder.decode(value, { stream: !done });
    const { lines, rest } = ndjsonLines(done ? `${buffer}\n` : buffer);
    buffer = rest;
    for (const l of lines) {
      if (l.type === 'text') opts.onText(l.text);
      else if (l.type === 'done') return { ok: true, cut: !!l.cut };
      else if (l.type === 'error') return { ok: false, error: l.error };
    }
    if (done) return { ok: false, error: 'The answer stopped partway. Try again.' };
  }
}
