import { describe, expect, it } from 'vitest';
import { fadeFrom, padPieces, replaceAt, shiftTokens, type PadToken } from './padTokens';
import { linkedNames, type NamedOffer } from './linkedNames';

const offer = (symbol: string, value: number, from = 'area', unit?: string): NamedOffer => ({ key: symbol, label: symbol, symbol, value, unit, from, title: 'Area' });
const tok = (at: number, text: string, name: string, mode: PadToken['mode'] = 'value'): PadToken => ({ at, text, name, mode });

describe('scratchpad tokens', () => {
  it('move with typing before them, stay put with typing after, and go when typing lands inside', () => {
    const t = [tok(4, '504', 'A')];
    expect(shiftTokens('A = 504 cm', 'so A = 504 cm', t)).toEqual([tok(7, '504', 'A')]);
    expect(shiftTokens('A = 504 cm', 'A = 504 cm²', t)).toEqual(t);
    expect(shiftTokens('A = 504 cm', 'A = 5004 cm', t)).toEqual([]);
    expect(shiftTokens('A = 504', 'A = ', t)).toEqual([]);
  });

  it('swap text in and out, moving the tokens after', () => {
    const r = replaceAt('A + A', [tok(4, 'A', 'A', 'faded')], 0, 1, '504', { name: 'A', mode: 'value' });
    expect(r.text).toBe('504 + A');
    expect(r.tokens).toEqual([tok(0, '504', 'A'), tok(6, 'A', 'A', 'faded')]);
  });

  it('read the page: tokens, plus linked names between them', () => {
    const names = linkedNames([offer('A', 504), offer('P', 108)]);
    const pieces = padPieces('A + 108 + 63', [tok(4, '108', 'P'), tok(10, '63', 'A', 'faded')], names);
    expect(pieces.map((p) => [p.text, p.kind ?? (p.offer ? 'name' : 'text'), p.at])).toEqual([
      ['A', 'name', 0],
      [' + ', 'text', 1],
      ['108', 'value', 4],
      [' + ', 'text', 7],
      ['63', 'faded', 10],
    ]);
  });

  it('fade names and live numbers to their last numbers when their window is unlinked', () => {
    const names = linkedNames([offer('A', 504), offer('x', 3, 'eq')]);
    const text = 'A + x + 108';
    const tokens = [tok(8, '108', 'A')];
    const pieces = padPieces(text, tokens, names);
    const r = fadeFrom(text, tokens, pieces, (o) => o.from === 'area', (o) => String(o.value))!;
    expect(r.text).toBe('504 + x + 504');
    expect(r.tokens).toEqual([tok(0, '504', 'A', 'faded'), tok(10, '504', 'A', 'faded')]);
    expect(fadeFrom(text, tokens, pieces, (o) => o.from === 'nowhere', String)).toBeNull();
  });
});
