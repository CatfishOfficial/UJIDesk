import { describe, expect, it } from 'vitest';
import { parseCsv } from './reported';

describe('the reports CSV', () => {
  it('reads quoted fields with commas, quotes and newlines', () => {
    const csv = 'id,photo,reading,note\r\n1,"data:image/jpeg;base64,AA==","{""problem"":""Find x, then y""}","two\nlines"\r\n';
    expect(parseCsv(csv)).toEqual([
      ['id', 'photo', 'reading', 'note'],
      ['1', 'data:image/jpeg;base64,AA==', '{"problem":"Find x, then y"}', 'two\nlines'],
    ]);
  });

  it('keeps empty fields and skips blank lines', () => {
    expect(parseCsv('a,b,c\n1,,3\n\n')).toEqual([
      ['a', 'b', 'c'],
      ['1', '', '3'],
    ]);
  });

  it('reads a last row with no newline', () => {
    expect(parseCsv('a,b\n1,2')).toEqual([
      ['a', 'b'],
      ['1', '2'],
    ]);
  });
});
