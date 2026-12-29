import type { AskLine } from '../data/ai';
import { authHeaders } from '../state/supabase';

/** Lines the AI sends for UJI to work out or open, rather than words. */
export type UjiLine = Extract<AskLine, { type: 'formula' | 'tool' }>;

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
export async function askAI(
  prompt: string,
  opts: { signal: AbortSignal; onText: (t: string) => void; onLine?: (l: UjiLine) => void; fetch?: typeof fetch; limitMs?: number },
): Promise<AskResult> {
  const f = opts.fetch ?? fetch;
  // The server ends every answer within 30 seconds; this is the backstop if the network doesn't pass that on.
  const ctrl = new AbortController();
  let timedOut = false;
  let said = false;
  const stop = () => ctrl.abort();
  opts.signal.addEventListener('abort', stop);
  const timer = setTimeout(() => {
    timedOut = true;
    ctrl.abort();
  }, opts.limitMs ?? ASK_CLIENT_LIMIT);
  const late = (): AskResult => (said ? { ok: true, cut: true } : { ok: false, error: 'The AI took too long. Try again in a moment.' });
  try {
    let res: Response;
    try {
      res = await f('/api/ask', { method: 'POST', headers: { 'Content-Type': 'application/json', ...(await authHeaders()) }, body: JSON.stringify({ prompt }), signal: ctrl.signal });
    } catch (err) {
      if (opts.signal.aborted) throw err;
      if (timedOut) return late();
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
      let chunk: ReadableStreamReadResult<Uint8Array>;
      try {
        chunk = await reader.read();
      } catch (err) {
        if (opts.signal.aborted) throw err;
        if (timedOut) return late();
        return { ok: false, error: 'The answer stopped partway. Try again.' };
      }
      const { value, done } = chunk;
      buffer += decoder.decode(value, { stream: !done });
      const { lines, rest } = ndjsonLines(done ? `${buffer}\n` : buffer);
      buffer = rest;
      for (const l of lines) {
        if (l.type === 'text') {
          said = true;
          opts.onText(l.text);
        } else if (l.type === 'formula' || l.type === 'tool') opts.onLine?.(l);
        else if (l.type === 'done') return { ok: true, cut: !!l.cut };
        else if (l.type === 'error') return { ok: false, error: l.error };
      }
      if (done) return { ok: false, error: 'The answer stopped partway. Try again.' };
    }
  } finally {
    clearTimeout(timer);
    opts.signal.removeEventListener('abort', stop);
  }
}

/** How long the terminal waits for an answer, start to finish: a little over the server's 30 seconds. */
export const ASK_CLIENT_LIMIT = 32_000;
