/**
 * The problem's words from the reader's reply while it's still being written,
 * so they can stream to the student. The reply is JSON with "problem" first;
 * this reads that one string out of JSON that may stop anywhere. Pure, with no
 * imports: the serverless function uses it.
 */

/**
 * A JSON string value that may still be arriving: decodes from just after the
 * opening quote up to the closing one, or to wherever the text stops (an escape
 * cut off midway waits for the rest). `end` is just past the closing quote.
 */
export function partialString(json: string, from: number): { value: string; end: number | null } {
  let out = '';
  const ESC: Record<string, string> = { '"': '"', '\\': '\\', '/': '/', b: '\b', f: '\f', n: '\n', r: '\r', t: '\t' };
  for (let i = from; i < json.length; i++) {
    const c = json[i];
    if (c === '"') return { value: out, end: i + 1 };
    if (c !== '\\') {
      out += c;
      continue;
    }
    const e = json[i + 1];
    if (e === undefined) break;
    if (e === 'u') {
      const hex = json.slice(i + 2, i + 6);
      if (!/^[0-9a-fA-F]{4}$/.test(hex)) break;
      out += String.fromCharCode(parseInt(hex, 16));
      i += 5;
    } else {
      out += ESC[e] ?? e;
      i += 1;
    }
  }
  return { value: out, end: null };
}

/** The words so far, and whether they're finished (the closing quote is in). */
export function partialProblem(json: string): { problem: string; done: boolean } {
  const m = /^\s*\{\s*"problem"\s*:\s*"/.exec(json);
  if (!m) return { problem: '', done: false };
  const s = partialString(json, m[0].length);
  return { problem: s.value, done: s.end !== null };
}
