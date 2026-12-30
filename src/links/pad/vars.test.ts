import { describe, expect, it } from 'vitest';
import { shiftTokens, type PadLink } from '../padTokens';
import type { PadOffer } from './names';
import { readDef } from './expr';
import { asTyped, attach, carry, clipOf, defineAbove, redefine, GAP, slide, slideAt, changeSource, otherSources, forSharing, freeze, letGo, open, ownNames, peek, putIn, rejoins, settle, spanAt, spansIn, srcOf, howOf, thaw, type Page, type PeekOk, type Picked } from './page';

const o = (symbol: string, value: number, unit?: string, more: Partial<PadOffer> = {}): PadOffer => ({ key: symbol, label: symbol, symbol, value, unit, from: 'w1', title: 'wave', ...more });
const waves = (f: number, lam = 2, more: Partial<PadOffer> = {}): PadOffer[] => [
  o('v', f * lam, 'm/s', { label: 'Speed v', ...more }),
  o('f', f, '1/s', { label: 'Frequency f', shown: 'Hz', ...more }),
  o('λ', lam, 'm', { label: 'Wavelength λ', ...more }),
];
const linked = new Set(['w1', 'w2']);
const blank: Page = { text: '', tokens: [] };

/** Types text at `at` (the end), putting in each expression as it's finished. `say` answers its questions. */
function type(text: string, offers: PadOffer[], page: Page = blank, say: Picked = {}, at = page.text.length): Page {
  let cur = page;
  let caret = at;
  for (const c of text) {
    const next = cur.text.slice(0, caret) + c + cur.text.slice(caret);
    cur = { text: next, tokens: shiftTokens(cur.text, next, cur.tokens, ++caret) };
    if (!/[\]}>]/.test(c)) continue;
    const s = spanAt(cur.text, cur.tokens, caret);
    if (!s?.closed) continue;
    const p = peek(srcOf(cur.text, s), howOf(s), cur, { offers, own: ownNames(cur.tokens), at: s.start }, 1, undefined, say);
    if (p.is !== 'ok') continue;
    const put = putIn(cur, s, p, 1);
    cur = put.page;
    caret = put.end;
  }
  return cur;
}
const upkeep = (p: Page, offers: PadOffer[], on = linked) => settle(p, { offers }, on) ?? p;
const def = (src: string, offers: PadOffer[] = [], page: Page = blank, picked: Picked = {}, was?: PadLink) => peek(src, 'def', page, { offers, own: ownNames(page.tokens) }, 1, was, picked);
const says = (src: string, offers: PadOffer[] = [], page: Page = blank) => {
  const p = def(src, offers, page);
  return p.is === 'ok' ? p.text : p.is === 'error' ? `! ${p.message}` : p.is;
};
/** Opens a result, types something else in it, and closes it. */
function edit(page: Page, i: number, src: string, offers: PadOffer[]): Page {
  const was = page.tokens[i].link!;
  const o1 = open(page, page.tokens[i]);
  const t = o1.tokens[i];
  const typed = was.def ? `<${src}>` : was.live ? `{${src}}` : `[${src}]`;
  const text = o1.text.slice(0, t.at) + typed + o1.text.slice(t.at + t.text.length);
  const mid: Page = { text, tokens: o1.tokens.map((x) => (x === t ? { ...x, text: typed } : x.at > t.at ? { ...x, at: x.at + typed.length - t.text.length } : x)) };
  const s = spanAt(text, mid.tokens, t.at + typed.length)!;
  const p = peek(srcOf(text, s), howOf(s), mid, { offers, own: ownNames(mid.tokens), at: s.start }, 9, was) as PeekOk;
  expect(p.is).toBe('ok');
  return upkeep(putIn(mid, s, p, 9, was).page, offers);
}

describe('the first minute', () => {
  it('goes the way the design says', () => {
    let page = type('<start=[wave.v]>\n<speed={wave.v}>\n<change={speed-start}>\n\nWe started at {start}. We’re now at {speed}, a change of {change}.', waves(490));
    expect(page.text).toBe('start = 980 m/s\nspeed = 980 m/s\nchange = 0 m/s\n\nWe started at 980 m/s. We’re now at 980 m/s, a change of 0 m/s.');
    page = upkeep(page, waves(600));
    expect(page.text).toBe('start = 980 m/s\nspeed = 1200 m/s\nchange = 220 m/s\n\nWe started at 980 m/s. We’re now at 1200 m/s, a change of 220 m/s.');
    // Saved and opened again.
    const back = JSON.parse(JSON.stringify(page)) as Page;
    expect(settle(back, { offers: waves(600) }, linked)).toBeNull();
    expect(upkeep(back, waves(500)).text).toContain('We started at 980 m/s. We’re now at 1000 m/s, a change of 20 m/s.');
  });
});

describe('ways to define', () => {
  it.each([
    ['a=5', 'a = 5'], ['mass=75 kg', 'mass = 75 kg'], ['mass = 75 kg', 'mass = 75 kg'], ['start=[f]', 'start = 490 Hz'], ['speed={wave.v}', 'speed = 980 m/s'], ['area={f*λ}', 'area = 980 m/s'],
    ['delta={v-[v]}', 'delta = 0 m/s'], ['x', 'x = ?'], ['x=?', 'x = ?'], ['x=', 'x = ?'], ['gravity=9.81 m/s^2', 'gravity = 9.81 m/s²'], ['r=pi*2', 'r = 6.283'], ['k={v->km/h:1}', 'k = 3528.0 km/h'], ['b={v}*2', 'b = 1960 m/s'],
    ['fast={v>20 m/s}', 'fast = true ✓'], ['w="hi there"', 'w = hi there'], ['s={if(v>20 m/s,"Fast","Slow")}', 's = Fast'],
    ['g(m,v)=0.5*m*v^2', 'g(m, v) = 0.5·m·v²'], ['a=5,0..10,0.5', 'a = 5'], ['a=5 m,0..10', 'a = 5 m'],
  ])('<%s> is %s', (src, text) => expect(says(src, waves(490))).toBe(text));
  it('asks whether a bare name is taken once or followed', () => {
    const p = def('a=v*2', waves(490));
    expect(p).toMatchObject({ is: 'loose', name: 'a', once: { src: 'a=[v*2]', text: 'a = 1960 m/s', live: false }, keep: { src: 'a={v*2}', live: true } });
    expect(def('a={v}*f', waves(490))).toMatchObject({ is: 'loose', keep: { src: 'a={(v)*f}' } });
  });
  it('says what’s wrong', () => {
    expect(says('sqrt=5')).toMatch(/already means something/);
    expect(says('a=5,0..4')).toBe('! 5 is outside the range.');
    expect(says('a=5,10..0')).toMatch(/has to be bigger/);
    expect(says('a=5 m,0 kg..10 kg')).toMatch(/same kind of unit/);
    expect(says('a=5,0..10,50')).toMatch(/step has to be smaller/);
    expect(says('a=[zz]')).toBe('! Nothing linked is called zz.');
    expect(says('a={5+}')).toMatch(/missing at the end/);
    expect(says('f(x)=x*k', [o('k', 2)])).toMatch(/k isn’t one of f’s letters/);
  });
  it('knows a definition from a less-than sign', () => {
    for (const t of ['a < b > c', 'a<b>c', '5<x>', '<3', '< a=5>', '\\<a=5>', 'x <= 5', '<br/>']) expect(spansIn(t, []).filter((s) => s.def && s.closed), t).toEqual([]);
    const t = 'so <fast={v>20 m/s}> and <k={v->km/h}>';
    expect(spansIn(t, []).map((s) => t.slice(s.start, s.end))).toEqual(['<fast={v>20 m/s}>', '<k={v->km/h}>']);
    expect(readDef('a=5', { isName: () => false, sources: [] }).kind).toBe('set');
  });
  it('waits when there’s no value yet, and fills in when there is', () => {
    let page = type('<x>', []);
    const text = `${page.text} so {x*2}`;
    const s = spanAt(text, page.tokens, text.length)!;
    const p = peek('x*2', true, page, { offers: [], own: ownNames(page.tokens) }, 1) as PeekOk;
    page = putIn({ text, tokens: page.tokens }, s, p, 1).page;
    expect(page.text).toBe('x = ? so ?');
    expect(settle(page, { offers: [] }, linked)).toBeNull();
    page = edit(page, 0, 'x=4 m', []);
    expect(page.text).toBe('x = 4 m so 8 m');
  });
});

describe('two of the same name', () => {
  it('keeps two trials apart', () => {
    let page = type('<v=10 m/s>\nTrial one used {v}.\n', []);
    expect(def('v=20 m/s', [], page)).toMatchObject({ is: 'taken', name: 'v', free: 'v2', was: [{ say: '10 m/s' }] });
    page = type('<v=20 m/s>\nTrial two used {v}.', [], page, { name: 'v' });
    expect(page.text).toBe('v = 10 m/s\nTrial one used 10 m/s.\nv = 20 m/s\nTrial two used 20 m/s.');
    page = edit(page, 0, 'v=12 m/s', []);
    expect(page.text).toBe('v = 12 m/s\nTrial one used 12 m/s.\nv = 20 m/s\nTrial two used 20 m/s.');
    // One more, right above a sentence that already has its own.
    page = type('<v=1 m/s>\n', [], page, { name: 'v' }, page.text.indexOf('Trial two'));
    expect(upkeep(page, []).text).toContain('v = 1 m/s\nTrial two used 20 m/s.');
  });
  it('asks when a linked window has that letter, unless the definition is about it', () => {
    expect(def('v=50 m/s', waves(490))).toMatchObject({ is: 'owned', name: 'v', free: 'v2', choices: [{ title: 'wave' }] });
    expect(says('v={wave.v}', waves(490))).toBe('v = 980 m/s');
    expect(says('v=[v]', waves(490))).toBe('v = 980 m/s');
    // "speed" is only a word for Waves' v, so nothing's in the way.
    expect(says('speed=5 m/s', waves(490))).toBe('speed = 5 m/s');
    let page = type('{v} ', waves(490));
    page = type('<v=50 m/s> {v} {wave.v}', waves(490), page, { name: 'v' });
    expect(page.text).toBe('980 m/s v = 50 m/s 50 m/s 980 m/s');
    expect(upkeep(page, waves(600)).text).toBe('1200 m/s v = 50 m/s 50 m/s 1200 m/s');
  });
  it('makes one from the one above it', () => {
    let page = type('<v=10 m/s> ', []);
    page = type('<v={v+1 m/s}> {v}', [], page, { name: 'v' });
    expect(page.text).toBe('v = 10 m/s v = 11 m/s 11 m/s');
    page = edit(page, 0, 'v=20 m/s', []);
    expect(page.text).toBe('v = 20 m/s v = 21 m/s 21 m/s');
  });
});

describe('changing a definition', () => {
  it('renames it everywhere, and doesn’t take it again', () => {
    let page = type('<start=[v]> {start} {2*start-[start]}', waves(490));
    page = edit(page, 0, 'begin=[v]', waves(600));
    expect(page.text).toBe('begin = 980 m/s 980 m/s 980 m/s');
    expect(page.tokens.map((t) => t.link!.src)).toEqual(['begin=[v]', 'begin', '2*begin-[begin]']);
    expect(settle(page, { offers: waves(700) }, linked)).toBeNull();
  });
  it('follows a renamed window', () => {
    let page = type('<s={wave.v}> {wave.v/wave.f} [wave.v]', waves(490));
    page = upkeep(page, waves(490, 2, { title: 'rocket' }));
    expect(page.tokens.map((t) => t.link!.src)).toEqual(['s={rocket.v}', 'rocket.v/rocket.f', 'rocket.v']);
    page = upkeep(page, waves(600, 2, { title: 'rocket' }));
    expect(page.text).toBe('s = 1200 m/s 2 m 980 m/s');
  });
  it('freezes and follows again', () => {
    const page = type('<s={v}>', waves(490));
    const cold = freeze(page, page.tokens[0], 5);
    expect(cold.tokens[0].link).toMatchObject({ src: 's=[v]', live: false, def: { id: page.tokens[0].link!.def!.id } });
    expect(settle(cold, { offers: waves(600) }, linked)).toBeNull();
    const hot = thaw(cold, cold.tokens[0], { offers: waves(600), own: ownNames(cold.tokens) }, 6)!;
    expect(hot.text).toBe('s = 1200 m/s');
    expect(hot.tokens[0].link!.src).toBe('s={v}');
  });
  it('refuses circles', () => {
    const page = type('<a=5> <b={a*2}> <c={b+1}>', []);
    const a = page.tokens[0].link!;
    expect(def('a={c}', [], page, {}, a)).toMatchObject({ is: 'error', message: expect.stringMatching(/round in circles/) });
  });
});

describe('functions and conditions', () => {
  it('works out the note’s own functions', () => {
    let page = type('<kinetic(m,v)=0.5*m*v^2> {kinetic(2 kg,3 m/s)->J} {kinetic(2 kg, v)}', waves(3, 1));
    expect(page.text).toBe('kinetic(m, v) = 0.5·m·v² 9 J 9 J');
    page = upkeep(page, waves(6, 1));
    expect(page.text).toBe('kinetic(m, v) = 0.5·m·v² 9 J 36 J');
    const p = (src: string) => peek(src, true, page, { offers: [], own: ownNames(page.tokens) }, 1);
    expect(p('kinetic(2 kg)')).toMatchObject({ is: 'error', message: 'kinetic() takes 2 values: kinetic(m, v).' });
    expect(p('kinetic')).toMatchObject({ is: 'error' });
  });
  it('lets a function use a followed value, but not itself', () => {
    let page = type('<k=2> <f(x)=x*{k}> {f(5)}', []);
    expect(page.text).toBe('k = 2 f(x) = x·k 10');
    page = edit(page, 0, 'k=3', []);
    expect(page.text).toBe('k = 3 f(x) = x·k 15');
    expect(def('f(x)={f(x)}', [], page, {}, page.tokens[1].link!)).toMatchObject({ is: 'error', message: expect.stringMatching(/round in circles/) });
  });
  it('keeps true and false to use later', () => {
    let page = type('<fast={v>20 m/s}> <status={if(fast,"Fast","Slow")}> {fast}', waves(490));
    expect(page.text).toBe('fast = true ✓ status = Fast true ✓');
    page = upkeep(page, waves(5));
    expect(page.text).toBe('fast = false ✗ status = Slow false ✗');
    // Right on the line, > is a no.
    expect(upkeep(page, waves(10)).text).toBe('fast = false ✗ status = Slow false ✗');
  });
  it('takes a [ ] when it goes in, even on the side that isn’t picked', () => {
    let page = type('{if(v>1000 m/s,v-[v],0 m/s)}', waves(490));
    page = upkeep(page, waves(600));
    expect(page.text).toBe('220 m/s');
  });
});

describe('when something breaks', () => {
  it('keeps the last value, marks what depends on it, and shares none of it', () => {
    let page = type('<r={v/f}> <d={r*2}> {d}', waves(490));
    page = upkeep(page, [o('v', 3, 'm/s'), o('f', 0, '1/s', { shown: 'Hz' })]);
    expect(page.text).toBe('r = 2 m ⚠ d = 4 m ⚠ 4 m ⚠');
    expect(page.tokens[1].link!.bad).toMatch(/^r can’t be worked out/);
    expect(forSharing(page).trim()).toBe('');
    expect(upkeep(page, waves(490, 3)).text).toBe('r = 3 m d = 6 m 6 m');
  });
  it('freezes only the part that’s gone', () => {
    const other = [o('u', 5, 'm/s', { from: 'w2', title: 'car' })];
    let page = type('<gap={v-u}> {v} {gap*2}', [...waves(490), ...other]);
    page = upkeep(page, other, new Set(['w2']));
    expect(page.tokens.map((t) => !!t.link!.off)).toEqual([true, true, true]);
    const v = page.tokens[1].link!.refs.v;
    expect(rejoins(page.tokens, { offers: [o('v', 1, 'm/s', { from: 'w2', title: 'car' })], own: [] })!.gone.title).toBe('wave');
    page = upkeep(letGo(page, v), other, new Set(['w2']));
    expect(page.text).toBe('gap = 975 m/s 980 m/s 1950 m/s');
    expect(page.tokens.map((t) => t.link!.src)).toEqual(['gap={[v]-u}', 'gap*2']);
    expect(upkeep(page, [o('u', 80, 'm/s', { from: 'w2', title: 'car' })], new Set(['w2'])).text).toBe('gap = 900 m/s 980 m/s 1800 m/s');
  });
  it('turns a lone lost definition into a number', () => {
    let page = type('<s={v/3}> {s}', waves(490));
    page = upkeep(page, [], new Set());
    page = upkeep(letGo(page, page.tokens[0].link!.refs.v), [], new Set());
    expect(page.text).toBe('s = 326.7 m/s 326.7 m/s');
    expect(page.tokens[0].link).toMatchObject({ src: 's=326.666666667 m/s', live: false });
    expect(page.tokens[1].link!.off).toBeUndefined();
  });
});

describe('notes with the old spelling', () => {
  it('keep their look, their values and their names', () => {
    const old: Page = {
      text: 'at 980 m/s up 0 m/s',
      tokens: [
        { at: 3, text: '980 m/s', name: 'start:=v', mode: 'link', link: { src: 'start:=v', live: false, say: '980 m/s', at: 1, refs: {}, held: { v: 980, dim: [1, 0, -1, 0, 0, 0, 0], unit: 'm/s' } } },
        { at: 14, text: '0 m/s', name: 'v-start', mode: 'link', link: { src: 'v-start', live: true, say: '0 m/s', at: 1, refs: { v: { from: 'w1', key: 'v', title: 'wave', symbol: 'v', label: 'Speed v', value: 980, unit: 'm/s' }, start: { from: 'note', key: 'start', title: 'this note', symbol: 'start', label: 'start', value: 980 } } } },
      ],
    };
    const page = upkeep(old, waves(600));
    expect(page.text).toBe('at 980 m/s up 220 m/s');
    expect(page.tokens[0].link).toMatchObject({ src: 'start=[v]', def: { name: 'start', quiet: true } });
    expect(asTyped(carry(old))).toBe(asTyped(old));
    expect(open(page, page.tokens[0]).text).toBe('at <start=[v]> up 220 m/s');
  });
});

describe('changing and moving definitions', () => {
  const at = (page: Page, text: string): [Page, ReturnType<typeof spanAt> & object] => {
    const full = { text: page.text + text, tokens: page.tokens };
    return [full, spanAt(full.text, full.tokens, full.text.length)!];
  };
  it('update the original where it is, and what uses it follows', () => {
    const page = type('<v=10 m/s>\nTrial one used {v}.\n', []);
    const [full, s] = at(page, '<v=12 m/s>');
    const done = redefine(full, s, page.tokens[0].link!.def!.id, { offers: [], own: ownNames(page.tokens) }, 5)!;
    expect(upkeep(done.page, []).text).toBe('v = 12 m/s\nTrial one used 12 m/s.\n');
    expect(done.page.tokens[0].link!.def!.id).toBe(page.tokens[0].link!.def!.id);
    expect(done.end).toBe(done.page.text.length);
  });
  it('define every missing name above, and wait for them', () => {
    const [full, s] = at(blank, 'Area {w*h}');
    expect(peek('w*h', true, full, { offers: [], own: [] }, 1)).toEqual({ is: 'unknown', names: ['w', 'h'] });
    const { page, at: first } = defineAbove(full, s, ['w', 'h'], { offers: [], own: [] }, 1);
    expect(page.text).toBe('w = ?\nh = ?\nArea ?');
    expect(first).toBe(0);
    const filled = edit(edit(page, 0, 'w=2 m', []), 1, 'h=3 m', []);
    expect(filled.text).toBe('w = 2 m\nh = 3 m\nArea 6 m²');
    expect(peek('r={r+1}', 'def', blank, { offers: [], own: [] }, 1)).toEqual({ is: 'error', message: 'r can’t be made from itself.' });
  });
  it('are the same ones when a paragraph is moved, and new ones when it’s copied', () => {
    const page = type('<v=10 m/s> then {v}\nLast {v}', []);
    const cut = page.text.indexOf('\n');
    const clip = clipOf(page, 0, cut);
    expect(clip.tokens).toHaveLength(2);
    const id = page.tokens[0].link!.def!.id;
    // Cut, and pasted at the end.
    const rest: Page = { text: page.text.slice(cut), tokens: shiftTokens(page.text, page.text.slice(cut), page.tokens, 0) };
    const end = rest.text.length;
    const moved = upkeep(attach({ text: rest.text + clip.text, tokens: rest.tokens }, end, clip), []);
    expect(ownNames(moved.tokens).map((d) => d.id)).toEqual([id]);
    expect(moved.tokens.every((t) => !t.link!.off)).toBe(true);
    // Copied: a second v, and the copied {v} goes with it.
    const twice = attach({ text: page.text + clip.text, tokens: page.tokens }, page.text.length, clip);
    const ids = ownNames(twice.tokens).map((d) => d.id);
    expect(new Set(ids).size).toBe(2);
    expect(twice.tokens.map((t) => Object.values(t.link!.refs)[0]?.key)).toEqual([undefined, id, id, undefined, ids[1]]);
    expect(edit(twice, 0, 'v=12 m/s', []).text).toBe('v = 12 m/s then 12 m/s\nLast 12 m/sv = 10 m/s then 10 m/s');
  });
});

describe('changing where a value comes from', () => {
  const two = [...waves(490), ...waves(100, 3, { from: 'w2', title: 'other' })];
  const near = (page: Page): { offers: PadOffer[]; own: ReturnType<typeof ownNames> } => ({ offers: two, own: ownNames(page.tokens) });
  it('offers what else the name could be, and points it there', () => {
    const page = type('{wave.v*2} [wave.v]', two);
    expect(page.text).toBe('1960 m/s 980 m/s');
    const [s] = otherSources(page.tokens[0], near(page));
    expect(s).toMatchObject({ key: 'wave.v', now: { from: 'w1' }, others: [{ from: 'w2', value: 300 }] });
    const next = changeSource(page, page.tokens[0], 'wave.v', s.others[0], near(page), 7) as Page;
    expect(next.text).toBe('600 m/s 980 m/s');
    expect(next.tokens[0].link!.src).toBe('other.v*2');
    expect(upkeep(next, two).text).toBe('600 m/s 980 m/s');
    // Frozen: taken again from the new one.
    expect((changeSource(next, next.tokens[1], 'wave.v', s.others[0], near(next), 7) as Page).text).toBe('600 m/s 300 m/s');
  });
  it('switches between two definitions, but never into a circle', () => {
    const page = type('<v=10> {v} <v=20>', [], blank, { name: 'v' });
    const [s] = otherSources(page.tokens[1], near(page));
    expect(s.others[0]).toMatchObject({ from: 'note', value: 20 });
    const next = changeSource(page, page.tokens[1], 'v', s.others[0], { offers: [], own: ownNames(page.tokens) }, 7) as Page;
    expect(next.text).toBe('v = 10 20 v = 20');
    const loop = type('<a=1> <b={a}> <a={b}>', [], blank, { name: 'a' });
    const [l] = otherSources(loop.tokens[1], { offers: [], own: ownNames(loop.tokens) });
    expect(changeSource(loop, loop.tokens[1], 'a', l.others[0], { offers: [], own: ownNames(loop.tokens) }, 7)).toMatch(/circles/);
  });
});

describe('sliders', () => {
  it('sit in the line, and move what uses them', () => {
    let page = type('<a=5,0..10,0.5> twice is {a*2}', []);
    expect(page.text).toBe(`a = ${GAP} 5 twice is 10`);
    const d = page.tokens[0].link!.def!;
    expect([0, 1, 20, 21].map((k) => slideAt(d.range!, k))).toEqual([0, 0.5, 10, 10]);
    page = upkeep(slide(page, d.id, slideAt(d.range!, 15), 2), []);
    expect(page.text).toBe(`a = ${GAP} 7.5 twice is 15`);
    expect(page.tokens[0].link!.src).toBe('a=7.5,0..10,0.5');
    expect(asTyped(page)).toMatch(/^<a=7.5,0..10,0.5>/);
  });
  it('keep their unit, without dust', () => {
    let page = type('<d=20 cm,0..50,0.1> {d->m}', []);
    const d = page.tokens[0].link!.def!;
    page = upkeep(slide(page, d.id, slideAt(d.range!, 3), 2), []);
    expect(page.tokens[0].link!.src).toBe('d=0.3 cm,0..50,0.1');
    expect(page.text).toBe(`d = ${GAP} 0.3 cm 0.003 m`);
  });
});
