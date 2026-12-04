import { describe, expect, it } from 'vitest';
import { partialReading, thinkingLine } from './recognitionSchema';

const FULL = JSON.stringify({
  text: 'Find the measure of ∠RWU. "Not to scale."',
  figure: 'm∠T = 98°. W is on RT.',
  notMath: false,
  uncertain: [],
  structured: null,
});

describe('the reading while it is still being written', () => {
  it('reads the words, then the figure, from JSON cut off anywhere', () => {
    let last: { text: string; figure: string; end: number | null } = { text: '', figure: '', end: null };
    for (let n = 0; n <= FULL.length; n++) {
      const p = partialReading(FULL.slice(0, n));
      // It only ever grows: nothing shown is taken back.
      expect(p.text.startsWith(last.text) || last.text.startsWith(p.text), `at ${n}`).toBe(true);
      expect(p.text.length).toBeGreaterThanOrEqual(last.text.length);
      last = p;
    }
    expect(last).toMatchObject({ text: 'Find the measure of ∠RWU. "Not to scale."', figure: 'm∠T = 98°. W is on RT.' });
  });

  it('knows where the reading ends, so a reply stuck repeating itself after it can be stopped', () => {
    const at = FULL.indexOf('"notMath"') - 1;
    expect(partialReading(FULL).end).toBe(at);
    // Before the figure's closing quote, the reading isn't finished.
    expect(partialReading(FULL.slice(0, at - 1)).end).toBeNull();
    expect(partialReading('{"text":"Find x."').end).toBeNull();
  });

  it('never shows half an escape', () => {
    expect(partialReading('{"text":"say \\').text).toBe('say ');
    expect(partialReading('{"text":"x \\u22').text).toBe('x ');
    expect(partialReading('{"text":"x \\u2220R').text).toBe('x ∠R');
    expect(partialReading('{"text":"a\\nb').text).toBe('a\nb');
  });

  it('nothing yet, or not the shape it expects: an empty reading', () => {
    expect(partialReading('')).toEqual({ text: '', figure: '', end: null });
    expect(partialReading('{"te')).toEqual({ text: '', figure: '', end: null });
    expect(partialReading('{"notMath":true}')).toEqual({ text: '', figure: '', end: null });
  });
});

describe('what it is thinking, in one line', () => {
  it('uses the step heading the model writes', () => {
    expect(thinkingLine('**Reading the figure labels**\n\nI see T at the top left and')).toBe('Reading the figure labels');
    expect(thinkingLine('**Reading the labels**\n\nDone.\n\n**Placing the midpoints**\n\nW sits')).toBe('Placing the midpoints');
  });

  it('otherwise the latest sentence, trimmed to fit', () => {
    expect(thinkingLine('I am checking the angles. Now the sides')).toBe('Now the sides');
    const long = thinkingLine(`**${'Checking which side each lettered point sits on and whether any tick marks show a midpoint '.repeat(2)}**`);
    expect(long.length).toBeLessThanOrEqual(90);
    expect(long.endsWith('…')).toBe(true);
    expect(thinkingLine('')).toBe('');
  });
});
