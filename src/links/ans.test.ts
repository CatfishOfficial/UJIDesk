import { describe, expect, it } from 'vitest';
import { Editor } from '../components/tools/graph/mathfield/model';
import { ansAt, withAns } from './ans';
import { ansText, linkedNames, suggestNames, type NamedOffer } from './linkedNames';
import { fillOf, offersFor } from './offers';

const ans: NamedOffer = { key: 'answer', label: 'Calculator answer', symbol: 'ans', value: 12.5, from: 'c', title: 'Calculator' };
/** What a box says after typing this much and going on (`|` is the caret). */
const typed = (text: string, value: number, typing = '') => {
  const at = text.indexOf('|');
  const t = text.replace('|', '');
  const start = ansAt(t, at);
  return start === null ? null : withAns(t, start, at, ansText(value), typing).text;
};

describe('ans', () => {
  it('is only the whole word, in any case', () => {
    expect(['ans|', 'x = ans|', '2ans|', 'ANS|, 3', '(1, ans|)'].map((t) => ansAt(t.replace('|', ''), t.indexOf('|')))).toEqual([0, 4, 1, 0, 4]);
    for (const t of ['answer|', 'ans|wer', 'means|', 'trans|', 'an|s', 'ans |', '\\ans|']) expect(ansAt(t.replace('|', ''), t.indexOf('|')), t).toBeNull();
  });
  it('turns into the number, with brackets where it needs them', () => {
    expect(typed('ans|', 5)).toBe('5');
    expect(typed('ans|', -2)).toBe('-2');
    expect(typed('2ans|', 5)).toBe('2(5)');
    expect(typed('3 - ans|', -2)).toBe('3 - (-2)');
    expect(typed('ans|', -2, '^')).toBe('(-2)');
    expect(typed('ans|', 5, '^')).toBe('5');
    expect(typed('12, ans|, 9', -3)).toBe('12, -3, 9');
    expect(typed('y = ans|x', 5)).toBeNull();
  });
  it('writes the answer the calculator shows', () => {
    expect([0.1 + 0.2, 1 / 3, 1e21, -0.5].map(ansText)).toEqual(['0.3', '0.3333333333', '1e21', '-0.5']);
  });
  it('isn’t a live name, but is still suggested', () => {
    expect(linkedNames([ans]).size).toBe(0);
    const names = linkedNames([ans], true);
    expect(suggestNames('an', names).map((s) => s.name)).toEqual(['ans']);
    expect(suggestNames('ans', names).map((s) => s.name)).toEqual(['ans']);
  });
  it('fits a box with any unit, and the box doesn’t remember where it came from', () => {
    for (const unit of [null, 'm', '°C', 'kJ', '%', 'mol']) expect(offersFor([ans], unit, '')[0]?.text, String(unit)).toBe('12.5');
    expect(fillOf(offersFor([ans], 'm', '')[0], 'm')).toMatchObject({ text: '12.5', once: true });
  });
  it('goes in the Graph’s math too', () => {
    const type = (s: string, value: string, typing = '') => { const e = new Editor(); for (const c of s) e.type(c); return e.swapWord('ans', value, typing) ? e.text() : null; };
    expect(type('y=ans', '12.5')).toBe('y=12.5');
    expect(type('y=x+ans', '-2')).toBe('y=x+(-2)');
    expect(type('2ans', '5')).toBe('2(5)');
    expect(type('ans', '-2', '^')).toBe('(-2)');
    expect(type('sin', '5')).toBeNull();
  });
});
