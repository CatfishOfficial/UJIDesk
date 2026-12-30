import { describe, expect, it } from 'vitest';
import { nameFor, noteMatches, pageIsEmpty, samePage, type SavedNote } from './notes';

const note = (over: Partial<SavedNote>): SavedNote => ({ id: 'n1', name: 'Note', createdAt: 1, updatedAt: 1, text: '', strokes: [], size: { w: 380, h: 300 }, ...over });
const stroke = (id: string) => ({ id, color: 'graphite', pts: [0, 0, 0.5, 10, 10, 0.5] });

describe('saved notes', () => {
  it('are named after their first line, or numbered as doodles', () => {
    expect(nameFor('\n  Quadratics homework  \nx^2 - 5x + 6 = 0', [])).toBe('Quadratics homework');
    expect(nameFor('a'.repeat(60), [])).toBe(`${'a'.repeat(39)}…`);
    expect(nameFor('', [])).toBe('Doodle 1');
    expect(nameFor('   ', [note({ name: 'Doodle 1' }), note({ name: 'Doodle 3' })])).toBe('Doodle 2');
  });

  it('know when a pad still matches its note', () => {
    const saved = note({ text: 'hi', strokes: [stroke('a'), stroke('b')] });
    expect(samePage(saved, { text: 'hi', strokes: [stroke('a'), stroke('b')] })).toBe(true);
    expect(samePage(saved, { text: 'hi!', strokes: [stroke('a'), stroke('b')] })).toBe(false);
    expect(samePage(saved, { text: 'hi', strokes: [stroke('a')] })).toBe(false);
    expect(samePage(saved, { text: 'hi', strokes: [stroke('a'), stroke('c')] })).toBe(false);
  });

  it('can be found by name or by anything written on them', () => {
    const n = note({ name: 'Trig practice', text: 'SOH CAH TOA\nangle 35' });
    expect(noteMatches(n, '')).toBe(true);
    expect(noteMatches(n, 'trig')).toBe(true);
    expect(noteMatches(n, 'cah')).toBe(true);
    expect(noteMatches(n, 'quadratic')).toBe(false);
  });

  it('aren’t made from a blank page', () => {
    expect(pageIsEmpty({ text: '  \n ', strokes: [] })).toBe(true);
    expect(pageIsEmpty({ text: '', strokes: [stroke('a')] })).toBe(false);
    expect(pageIsEmpty({ text: '', strokes: [], code: ' \n' })).toBe(true);
    expect(pageIsEmpty({ text: '', strokes: [], code: 'print(1)' })).toBe(false);
  });

  it('carry scripts: named from a comment or def, matched and compared by code', () => {
    expect(nameFor('', [], '#!/usr/bin/env python\n# -*- coding: utf-8 -*-\n# Prime finder\nprint(2)')).toBe('Prime finder');
    expect(nameFor('', [], '# Prime finder\nprint(2)')).toBe('Prime finder');
    expect(nameFor('', [], 'import math\ndef area(r):\n  return r*r')).toBe('area');
    expect(nameFor('', [note({ name: 'Script 1' })], 'print(1)')).toBe('Script 2');
    expect(nameFor('My notes', [], 'print(1)')).toBe('My notes');
    const s = note({ code: 'for i in range(3):\n  print(i)' });
    expect(noteMatches(s, 'range')).toBe(true);
    expect(samePage(s, { text: '', strokes: [], code: s.code })).toBe(true);
    expect(samePage(s, { text: '', strokes: [], code: 'print(1)' })).toBe(false);
    expect(samePage(note({}), { text: '', strokes: [] })).toBe(true);
  });

  it('don’t count a live number moving as a change, but do count what was typed', () => {
    const link = (say: string, more = {}) => ({ at: 2, text: say, name: 'v', mode: 'link' as const, link: { src: 'v', live: true, say, at: 1, refs: {}, ...more } });
    const saved = note({ text: 'v 980 m/s', links: [link('980 m/s')] });
    expect(samePage(saved, { text: 'v 1200 m/s', tokens: [link('1200 m/s')], strokes: [] })).toBe(true);
    expect(samePage(saved, { text: 'v v', tokens: [{ ...link('1200 m/s', { flip: true }), text: 'v' }], strokes: [] })).toBe(true);
    expect(samePage(saved, { text: 'v 980 m/s', tokens: [link('980 m/s', { live: false })], strokes: [] })).toBe(false);
    expect(samePage(saved, { text: 'v 980 m/s', tokens: [], strokes: [] })).toBe(false);
  });
});
