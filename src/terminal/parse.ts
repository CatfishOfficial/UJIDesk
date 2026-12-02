/**
 * Reading a command line. Quotes keep spaces together ("hello world"), and a
 * backslash escapes the next character. Lines chain with ; (always run the next)
 * and && (only if the last one worked); UJI Core's | also chains. Commands that
 * take math keep their bars (`graph y = |x|`), and ones that take code or a
 * chain (loop, sudoseq, alias) get the whole rest of the line.
 */

export type Joiner = ';' | '&&';

export interface Segment {
  text: string;
  /** How this segment joins the one before it (null for the first). */
  after: Joiner | null;
}

/** Splits arguments like a shell: whitespace separates, quotes group, backslash escapes. */
export function tokenize(src: string): string[] {
  const out: string[] = [];
  let cur = '';
  let has = false;
  let quote: '"' | "'" | null = null;
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (c === '\\' && i + 1 < src.length && quote !== "'") {
      cur += src[++i];
      has = true;
    } else if (quote) {
      if (c === quote) quote = null;
      else cur += c;
    } else if (c === '"' || c === "'") {
      quote = c;
      has = true;
    } else if (/\s/.test(c)) {
      if (has) out.push(cur);
      cur = '';
      has = false;
    } else {
      cur += c;
      has = true;
    }
  }
  if (has) out.push(cur);
  return out;
}

/** The first word of a line, lowercased (the command's name). */
export function firstWord(src: string): string {
  return (/^\s*(\S+)/.exec(src)?.[1] ?? '').toLowerCase();
}

/** Everything after the first word, with the space after it dropped. */
export function afterFirstWord(src: string): string {
  return src.replace(/^\s*\S+\s?/, '');
}

/**
 * How a command takes its arguments: normally (false), keeping | as part of
 * them ('bars': math like |x|), or taking the whole rest of the line ('line':
 * loop, sudoseq, alias, code).
 */
export type RawMode = false | 'bars' | 'line';

/**
 * Cuts a line into commands at ; && and | (outside quotes). A segment whose
 * command keeps bars isn't cut at |; one that takes the whole line gets it all.
 */
export function splitChain(line: string, isRaw: (name: string) => RawMode | boolean): Segment[] {
  const segs: Segment[] = [];
  let start = 0;
  let after: Joiner | null = null;
  let quote: '"' | "'" | null = null;
  const push = (end: number) => {
    const text = line.slice(start, end).trim();
    if (text) segs.push({ text, after });
  };
  let i = 0;
  // Set by rawHere for each segment (a closure, so typed loosely enough to change).
  let mode = false as RawMode;
  // At each segment's start: does its command keep bars, or take everything left?
  const rawHere = () => {
    const r = isRaw(firstWord(line.slice(start)));
    mode = r === 'line' ? 'line' : r ? 'bars' : false;
    return mode === 'line';
  };
  if (rawHere()) {
    push(line.length);
    return segs;
  }
  while (i < line.length) {
    const c = line[i];
    if (c === '\\') {
      i += 2;
      continue;
    }
    if (quote) {
      if (c === quote) quote = null;
      i++;
      continue;
    }
    if (c === '"' || c === "'") {
      quote = c;
      i++;
      continue;
    }
    let joiner: Joiner | null = null;
    let width = 1;
    if (c === ';') joiner = ';';
    else if (c === '&' && line[i + 1] === '&') {
      joiner = '&&';
      width = 2;
    } else if (c === '|' && line[i + 1] !== '|' && mode !== 'bars') joiner = ';';
    if (joiner) {
      push(i);
      start = i + width;
      after = joiner;
      i = start;
      if (rawHere()) {
        push(line.length);
        return segs;
      }
      continue;
    }
    i++;
  }
  push(line.length);
  return segs;
}

/** "5m", "90s", "1h", "1:30", "2000" (ms, UJI Core's wait) → milliseconds; NaN if unreadable. */
export function parseDuration(raw: string, bare: 'ms' | 's' = 'ms'): number {
  const s = (raw ?? '').trim().toLowerCase();
  const clock = /^(\d+):(\d{1,2})(?::(\d{1,2}))?$/.exec(s);
  if (clock) {
    const [a, b, c] = [Number(clock[1]), Number(clock[2]), clock[3] === undefined ? null : Number(clock[3])];
    return (c === null ? a * 60 + b : a * 3600 + b * 60 + c) * 1000;
  }
  const m = /^(\d+(?:\.\d+)?)\s*(ms|s|sec|secs|seconds?|m|min|mins|minutes?|h|hr|hrs|hours?)?$/.exec(s);
  if (!m) return NaN;
  const n = parseFloat(m[1]);
  const unit = m[2] ?? bare;
  if (unit === 'ms') return n;
  if (unit.startsWith('s')) return n * 1000;
  if (unit.startsWith('m')) return n * 60_000;
  return n * 3_600_000;
}
