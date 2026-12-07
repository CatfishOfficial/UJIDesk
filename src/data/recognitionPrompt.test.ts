import { describe, expect, it } from 'vitest';
import { zodTextFormat } from 'openai/helpers/zod';
import { RecognizeResult, askText, instructions, toolGuide } from './recognitionPrompt';
import { RECOGNIZABLE_TOOLS, checkGuess, guessFromFields, partialGuess, partialReading } from './recognitionSchema';

describe('what the photo reader is told', () => {
  it('keeps the response schema small', () => {
    // It was a 19,900-character schema. (The instructions had a 9,000-character cap too; it went
    // when the Centroids tool needed more room than that left. Growth there still costs every read.)
    expect(JSON.stringify(zodTextFormat(RecognizeResult, 'recognition').schema).length).toBeLessThan(1500);
  });

  it('describes every tool and every field, with its choices', () => {
    const guide = toolGuide();
    for (const t of RECOGNIZABLE_TOOLS) {
      const entry = guide.split('\n- ').find((e) => e.replace(/^- /, '').startsWith(`${t.type}:`));
      expect(entry, t.type).toBeTruthy();
      // Each field by name, alone or in a group sharing a hint ("x1, y1, x2, y2: …").
      for (const f of t.fields) expect(entry, `${t.type}.${f}`).toMatch(new RegExp(`[\\s;,]${f}(,| \\(|:)`));
    }
    expect(guide).toContain("form (''|radical|tenth)");
  });

  it('is the same for every read, so it can be cached; the opened tool goes in the message', () => {
    expect(instructions()).toBe(instructions());
    expect(instructions()).not.toContain('opened this from');
    expect(askText('Read it.', 'pythag')).toContain('opened this from pythag');
    expect(askText('Read it.', undefined)).toBe('Read it.');
  });
});

describe('the reader’s short list of fields', () => {
  it('becomes a guess with the tool’s own field names, blanks filled in by checkGuess', () => {
    const g = guessFromFields('pythag', [
      { name: 'Mode', value: 'One' },
      { name: 'a', value: '9' },
      { name: 'c', value: '15' },
      { name: 'made_up', value: '4' },
    ]);
    expect(g).toEqual({ type: 'pythag', inputs: { mode: 'One', a: '9', c: '15' } });
    const checked = checkGuess(g!.type, g!.inputs, 'Find the third side. 9 on one leg. 15 opposite the right angle.');
    // "One" matches the choice "one"; every other field is there, blank.
    expect(checked?.inputs).toMatchObject({ mode: 'one', form: '', a: '9', b: '', c: '15', link: '' });
    expect(guessFromFields('', [])).toBeNull();
    expect(guessFromFields('nope', [])).toBeNull();
  });

  it('matches choices however they are cased or quoted', () => {
    const base = { mode: 'two', form: "'Tenth'", a: '8', b: '6', c: '', link: 'A', a2: '', b2: '', c2: '26', h1: '', h2: '', w: '', s: '' };
    expect(checkGuess('pythag', base)?.inputs).toMatchObject({ form: 'tenth', link: 'a' });
    expect(checkGuess('pythag', { ...base, form: "''" })?.inputs.form).toBe('');
    // Still not a choice at all: the guess goes.
    expect(checkGuess('pythag', { ...base, mode: 'three' })).toBeNull();
  });
});

describe('the hypotenuse, when the reader filed it as a leg', () => {
  const base = { mode: 'one', form: 'tenth', a: '8', b: '12', c: '', link: '', a2: '', b2: '', c2: '', h1: '', h2: '', w: '', s: '' };

  it('moves to c when the reading says it is across from the right angle', () => {
    const reading = 'Find the length of the third side. 8. 12. Right angle between 8 and x. 12 is across from the right angle.';
    expect(checkGuess('pythag', base, reading)?.inputs).toMatchObject({ a: '8', b: '', c: '12' });
    expect(checkGuess('pythag', { ...base, a: '12', b: '8' }, reading)?.inputs).toMatchObject({ a: '8', b: '', c: '12' });
    // "Right angle between 8 and x" with 12 the only other length says the same.
    expect(checkGuess('pythag', base, 'Find x. 8. 12. Right angle between 8 and x.')?.inputs).toMatchObject({ a: '8', c: '12' });
  });

  it('goes back to the legs when the reading puts it at the right angle', () => {
    // Legs 4 and 7 meet at the square; the unlabeled side is the hypotenuse.
    const reading = 'Find the length of the third side. If necessary, round to the nearest tenth. 4. 7. Right angle between 4 and 7.';
    expect(checkGuess('pythag', { ...base, a: '4', b: '', c: '7' }, reading)?.inputs).toMatchObject({ a: '4', b: '7', c: '' });
    expect(checkGuess('pythag', { ...base, a: '15', b: '', c: '9' }, 'Right angle between 9 and x. 15.')?.inputs).toMatchObject({ a: '9', b: '', c: '15' });
  });

  it('stays put when the reading agrees, or says nothing about it', () => {
    expect(checkGuess('pythag', { ...base, b: '', c: '12' }, 'Right angle between 8 and x. 12 is across from the right angle.')?.inputs).toMatchObject({ a: '8', c: '12' });
    expect(checkGuess('pythag', base, 'Legs 8 and 12. Find the hypotenuse.')?.inputs).toMatchObject({ a: '8', b: '12', c: '' });
    expect(checkGuess('pythag', base, 'Right angle between 8 and 12.')?.inputs).toMatchObject({ a: '8', b: '12', c: '' });
  });
});

describe('a reply that broke off', () => {
  const reply = JSON.stringify({
    text: 'Find x.',
    figure: 'BC = 18. D is on AB.',
    tool: 'midsegment',
    fields: [
      { name: 'tri', value: 'ABC' },
      { name: 'find', value: 'DE [the midsegment]' },
    ],
    setup: '',
    uncertain: [],
    notMath: false,
  });

  it('still gives its tool and fields once the list is closed', () => {
    const cut = reply.slice(0, reply.indexOf('"setup"') + 12);
    expect(partialGuess(cut)).toEqual({ tool: 'midsegment', fields: [{ name: 'tri', value: 'ABC' }, { name: 'find', value: 'DE [the midsegment]' }] });
    expect(partialReading(cut)).toMatchObject({ text: 'Find x.', figure: 'BC = 18. D is on AB.' });
  });

  it('gives nothing until then, even with a ] inside a value', () => {
    expect(partialGuess(reply.slice(0, reply.indexOf('midsegment]') + 11))).toBeNull();
    expect(partialGuess(reply.slice(0, reply.indexOf('"fields"')))).toBeNull();
    expect(partialGuess('{"text":"x"')).toBeNull();
  });
});
