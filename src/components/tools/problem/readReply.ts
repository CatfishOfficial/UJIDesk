/**
 * Reads the photo reader's reply. A read streams as one JSON object per line:
 * the reading so far ({ type: 'partial', text }) as the model writes it, a line
 * on what it's thinking ({ type: 'thinking', text }) while it reasons, then
 * the result ({ type: 'done', … }) or a failure ({ type: 'error', error }).
 * Anything turned away before reading starts (rate limit, bad image), or a
 * server from before streaming, answers with one plain JSON body instead.
 */
export interface ReaderReply {
  ok: boolean;
  data: Record<string, unknown>;
}

const CUT_SHORT = 'The reader stopped partway. Try again, or type it in below.';

export async function readReply(res: Response, onPartial: (text: string) => void, onThinking?: (line: string) => void): Promise<ReaderReply> {
  const type = res.headers.get('content-type') ?? '';
  if (!type.includes('ndjson') || !res.body) {
    const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    return { ok: res.ok, data };
  }
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let final: Record<string, unknown> | null = null;
  const take = (line: string) => {
    if (!line.trim()) return;
    let msg: Record<string, unknown>;
    try {
      msg = JSON.parse(line);
    } catch {
      return;
    }
    if (msg.type === 'partial' && typeof msg.text === 'string') onPartial(msg.text);
    else if (msg.type === 'thinking' && typeof msg.text === 'string') onThinking?.(msg.text);
    else if (msg.type === 'done' || msg.type === 'error') final = msg;
  };
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    for (let nl = buffer.indexOf('\n'); nl >= 0; nl = buffer.indexOf('\n')) {
      take(buffer.slice(0, nl));
      buffer = buffer.slice(nl + 1);
    }
  }
  take(buffer + decoder.decode());
  const end = final as Record<string, unknown> | null;
  if (!end) return { ok: false, data: { error: CUT_SHORT } };
  return { ok: end.type === 'done', data: end };
}
