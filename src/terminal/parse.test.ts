import { describe, expect, it } from 'vitest';
import { parseDuration, splitChain, tokenize } from './parse';

const BARS = new Set(['graph', 'calc', 'echo']);
const LINE = new Set(['loop', 'py']);
const isRaw = (n: string) => (LINE.has(n) ? ('line' as const) : BARS.has(n) ? ('bars' as const) : false);
const texts = (line: string) => splitChain(line, isRaw).map((s) => [s.text, s.after]);

describe('reading a command line', () => {
  it('splits arguments like a shell', () => {
    expect(tokenize('open  graph')).toEqual(['open', 'graph']);
    expect(tokenize('sticky "buy milk" --rose')).toEqual(['sticky', 'buy milk', '--rose']);
    expect(tokenize("echo 'it''s'")).toEqual(['echo', 'its']);
    expect(tokenize('a\\ b c')).toEqual(['a b', 'c']);
    expect(tokenize('x ""')).toEqual(['x', '']);
  });

  it('chains with ; && and UJI Core’s |, but not inside quotes', () => {
    expect(texts('open graph ; tidy')).toEqual([['open graph', null], ['tidy', ';']]);
    expect(texts('solve x+1=2 && tidy')).toEqual([['solve x+1=2', null], ['tidy', '&&']]);
    expect(texts('cowsay hi | uji')).toEqual([['cowsay hi', null], ['uji', ';']]);
    expect(texts('sticky "a ; b" ; tidy')).toEqual([['sticky "a ; b"', null], ['tidy', ';']]);
  });

  it('math keeps its bars; code and chains take the whole line', () => {
    expect(texts('graph y = |x| - 2 ; tidy')).toEqual([['graph y = |x| - 2', null], ['tidy', ';']]);
    expect(texts('open graph ; graph y=|x|')).toEqual([['open graph', null], ['graph y=|x|', ';']]);
    expect(texts('py -c "print(1|2)"')).toEqual([['py -c "print(1|2)"', null]]);
    expect(texts('loop 3 cowsay hi ; uji')).toEqual([['loop 3 cowsay hi ; uji', null]]);
  });

  it('reads durations', () => {
    expect(parseDuration('5m', 's')).toBe(300_000);
    expect(parseDuration('90s', 's')).toBe(90_000);
    expect(parseDuration('1:30', 's')).toBe(90_000);
    expect(parseDuration('1h', 's')).toBe(3_600_000);
    expect(parseDuration('2', 's')).toBe(2000);
    expect(parseDuration('2000')).toBe(2000);
    expect(parseDuration('5 min', 's')).toBe(300_000);
    expect(parseDuration('soon', 's')).toBeNaN();
  });
});
