import { describe, expect, it } from 'vitest';
import type { PadToken } from '../padTokens';
import { shiftTokens } from '../padTokens';
import type { PadOffer } from './names';
import { writeName } from './names';
import { asTyped, flip, forSharing, freeze, letGo, open, ownNames, peek, putAll, putIn, putOffer, readyIn, recapture, rejoin, rejoins, settle, shut, spanAt, srcOf, thaw, upgrade, type Page, type Peek } from './page';

const o = (symbol: string, value: number, unit?: string, more: Partial<PadOffer> = {}): PadOffer => ({ key: symbol, label: symbol, symbol, value, unit, from: 'w1', title: 'Waves', ...more });
/** Waves as it shares itself: base units, with Hz on its own screen. */
const waves = (f: number, lam = 2): PadOffer[] => [
  o('v', f * lam, 'm/s', { label: 'Wave speed v', formula: 'v = f·λ' }),
  o('f', f, '1/s', { label: 'Frequency f', shown: 'Hz' }),
  o('λ', lam, 'm', { label: 'Wavelength λ' }),
];
const around = (offers: PadOffer[], page: Page = { text: '', tokens: [] }) => ({ offers, own: ownNames(page.tokens) });
const blank: Page = { text: '', tokens: [] };
const linked = new Set(['w1', 'w2']);

/** Types text on a page, putting in each expression as it's finished. */
function type(text: string, offers: PadOffer[], page: Page = blank, now = 1): Page {
  let cur = page;
  for (const c of text) {
    const next = cur.text + c;
    cur = { text: next, tokens: shiftTokens(cur.text, next, cur.tokens, next.length) };
    if (c !== ']' && c !== '}') continue;
    const s = spanAt(cur.text, cur.tokens, cur.text.length);
    if (!s?.closed) continue;
    const p = peek(srcOf(cur.text, s), s.live, cur, around(offers, cur), now);
    if (p.is === 'ok') cur = putIn(cur, s, p, now).page;
  }
  return cur;
}
const says = (src: string, offers: PadOffer[]) => {
  const p = peek(src, true, blank, around(offers), 1);
  return p.is === 'ok' ? p.text : p.is === 'error' ? `! ${p.message}` : p.is;
};

describe('the opening sentence', () => {
  it('remembers in square brackets and follows in curly ones', () => {
    const page = type('The starting frequency was [f]. It’s now {f}, a change of {f-[f]}.', waves(490));
    expect(page.text).toBe('The starting frequency was 490 Hz. It’s now 490 Hz, a change of 0 Hz.');
    expect(settle(page, around(waves(600)), linked)!.text).toBe('The starting frequency was 490 Hz. It’s now 600 Hz, a change of 110 Hz.');
  });
  it('passes the quick test', () => {
    let page = type('[v] {v} {v>1000 m/s} {v>=1000 m/s}', waves(490));
    expect(page.text).toBe('980 m/s 980 m/s 980 m/s ✗ 980 m/s ✗');
    page = settle(page, around(waves(600)), linked)!;
    expect(page.text).toBe('980 m/s 1200 m/s 1200 m/s ✓ 1200 m/s ✓');
    page = settle(page, around(waves(500)), linked)!;
    expect(page.text).toBe('980 m/s 1000 m/s 1000 m/s = 1000 m/s ✓');
    expect(page.tokens.map((t) => t.link!.mark)).toEqual([undefined, undefined, 'edge', 'yes']);
  });
});

describe('what goes in the brackets', () => {
  const v = [o('a', 12, 'm/s'), o('b', 3, 'm/s'), o('k', 0.75), o('n', 7), o('θ', 30, '°', { label: 'Angle θ' }), o('T', 20, '°C', { label: 'Temperature T' })];
  it.each([
    ['a', '12 m/s'], ['a+b', '15 m/s'], ['a - 2 m/s', '10 m/s'], ['a*2', '24 m/s'], ['a/2', '6 m/s'], ['a^2', '144 m²/s²'], ['a²', '144 m²/s²'],
    ['a+0', '12 m/s'], ['2a', '24 m/s'], ['2(a+b)', '30 m/s'], ['(a+b)/2', '7.5 m/s'], ['ab', '36 m²/s²'], ['-a', '−12 m/s'], ['a*3 s', '36 m'], ['a/b', '4'],
    ['n+1', '8'], ['n^2', '49'], ['π', '3.142'], ['pi*2', '6.283'], ['2π', '6.283'],
    ['a>10 m/s', '12 m/s ✓'], ['a>12 m/s', '12 m/s ='], ['a<b', '12 m/s ✗'], ['a>=12 m/s', '12 m/s ✓'], ['a<=b', '12 m/s ✗'], ['n>7', '7 ='], ['a>0', '12 m/s ✓'], ['a>20 km/h', '12 m/s ✓'], ['θ>20', '30° ✓'],
    ['a:2', '12.00 m/s'], ['a/7:sig(3)', '1.71 m/s'], ['a*1000:sci', '1.2 × 10⁴ m/s'], ['k:frac', '3/4'], ['π:frac', '≈ 355/113'], ['k:percent', '75%'], ['(a-b)/b:percent', '300%'],
    ['a->mph', '26.84 mph'], ['a->km/h:1', '43.2 km/h'], ['θ->rad:3', '0.524 rad'],
    ['round(a/7, 2)*100', '171 m/s'], ['round(n/2)', '4'], ['sqrt(a^2)', '12 m/s'], ['abs(b-a)', '9 m/s'], ['sin(θ)', '0.5'], ['sin(30 deg)', '0.5'], ['cos(60)', '0.5'], ['asin(0.5)', '30°'], ['ln(e)', '1'],
    ['unit(a)', 'm/s'], ['symbol(a)', 'a'], ['source(a)', 'Waves'],
    ['θ+15', '45°'], ['T', '20 °C'], ['T+5 °C', '25 °C'], ['T-15 °C', '5 °C'], ['(T+T)/2', '293.1 K'], ['T->K:2', '293.15 K'], ['T>18 °C', '20 °C ✓'],
    ['x:=a+b', '15 m/s'],
    ['0<n<100', '7 ✓'], ['0<n<7', '7 ='], ['0<n<=7', '7 ✓'], ['10 m/s<a<11 m/s', '12 m/s ✗'], ['n==7', '7 ✓'], ['n!=7', '7 ✗'], ['a~12.1 m/s', '12 m/s ✓'], ['a~13 m/s', '12 m/s ✗'],
    ['near(k,0.76,0.01)', 'true ✓'], ['near(k,0.77,0.01)', 'false ✗'], ['near(a, 12 m/s, 1 cm/s)', 'true ✓'], ['a>0 and b>0', 'true ✓'], ['a<0 or b<0', 'false ✗'], ['not(a==b)', 'true ✓'],
    ['if(n>10,"High","Low")', 'Low'], ['if(n==0,"none",a/n)', '1.714 m/s'], ['if(n==7,1,1/(n-7))', '1'], ['if(n>7,"Yes","No")', 'No'], ['(n>1) and (n<9)', 'true ✓'],
  ])('{%s} is %s', (src, text) => expect(says(src, v)).toBe(text));

  it('says what’s wrong, and never makes it a zero', () => {
    expect(says('a+20', v)).toBe('! 20 needs a unit, like 20 m/s.');
    expect(says('a>20', v)).toBe('! 20 needs a unit, like 20 m/s.');
    expect(says('a+θ', v)).toMatch(/^! The units don’t match/);
    expect(says('a/(b-b)', v)).toMatch(/^! Division by zero/);
    expect(says('a->kg', v)).toBe('! a is in m/s. That can’t be turned into kg.');
    expect(says('n->kg', v)).toBe('! n has no unit, so it can’t be turned into kg.');
    expect(says('a->blorps', v)).toBe('! “blorps” isn’t a unit I know.');
    expect(says('a+', v)).toMatch(/missing at the end/);
    expect(says('a+zz', v)).toBe('unknown');
    expect(says('Motion.a', v)).toBe('! No linked window is called Motion.');
    expect(says('formula(a)', v)).toBe('! Waves has no formula for a.');
    expect(says('formula(v)', waves(1))).toBe('v = f·λ');
    expect(says('z:=3', v)).toBe('3');
    expect(says('sqrt:=a', v)).toMatch(/already means something/);
    expect(says('a>1 m/s<b', v)).toMatch(/two things at a time/);
    expect(says('a and b', v)).toMatch(/isn’t true or false/);
    expect(says('(a>b)+1', v)).toMatch(/true or false, so it can’t/);
    expect(says('if(n>1,"x",2)*2', v)).toMatch(/is words, so/);
    expect(says('a=3', v)).toMatch(/use ==/);
    expect(says('foo(a)', v)).toBe('! Nothing here is called foo().');
  });

  it('leaves writing alone', () => {
    const pages = ['3', '1, 2', 'see page 4', 'see a doctor', 'note', 'sic', '…', ''];
    for (const t of pages) expect(peek(t, false, blank, around(v), 1).is, t).toBe('prose');
    expect(peek('1, 2, 3', true, blank, around(v), 1).is).toBe('prose');
    // Nothing's typed after a backslash.
    expect(spanAt('\\[a]', [], 4)).toBeNull();
    expect(spanAt('\\{a}', [], 4)).toBeNull();
  });

  it('knows names by word, by source, and however they’re typed', () => {
    const w = [...waves(490), o('v', 5, 'm/s', { from: 'w2', title: 'Motion' }), o('v₀', 2, 'm/s', { from: 'w2', title: 'Motion' }), o('∠B', 40, '°', { from: 'w2', title: 'Motion' })];
    expect(says('frequency*wavelength', w)).toBe('980 m/s');
    expect(says('Waves.v', w)).toBe('980 m/s');
    expect(says('motion.v', w)).toBe('5 m/s');
    expect(says('Waves.v - Motion.v', w)).toBe('975 m/s');
    expect(says('v0', w)).toBe('2 m/s');
    expect(says('v_0', w)).toBe('2 m/s');
    expect(says('B', w)).toBe('40°');
    expect(says('fλ', w)).toBe('980 m/s');
    const p = peek('v', true, blank, around(w), 1);
    expect(p.is === 'which' && p.choices.map((c) => c.title)).toEqual(['Waves', 'Motion']);
    expect(writeName(w[0], around(w))).toBe('Waves.v');
    expect(writeName(w[1], around(w))).toBe('f');
    // Two windows with the same name: the choice sticks to the window, not the name.
    const twins = [o('v', 1), o('v', 2, undefined, { from: 'w2' })];
    const q = peek('Waves.v', true, blank, around(twins), 1);
    expect(q.is === 'which' && q.choices.length).toBe(2);
    const second = peek('Waves.v', true, blank, around(twins), 1, undefined, { refs: { 'Waves.v': (q as Extract<Peek, { is: 'which' }>).choices[1] } });
    expect(second.is === 'ok' && second.text).toBe('2');
  });
  it('takes 2m as 2 · m when there’s an m, and 2 m as meters', () => {
    expect(says('2m', [o('m', 5, 'kg')])).toBe('10 kg');
    expect(says('2 m + 1 m', [o('m', 5, 'kg')])).toBe('3 m');
  });
});

describe('names for this note', () => {
  it('start with a value and follow from it', () => {
    let page = type('[start:=v] {v-start} {(v-start)/start:percent} {speedNow:=f*λ} {speedNow*3 s}', waves(490));
    expect(page.text).toBe('980 m/s 0 m/s 0% 980 m/s 2940 m');
    page = settle(page, around(waves(600)), linked)!;
    expect(page.text).toBe('980 m/s 220 m/s 22.45% 1200 m/s 3600 m');
  });
  it('refuse circles, and ask before taking a name over', () => {
    const page = type('{p:=v} {q:=p+p}', waves(490));
    const c = peek('p:=q', true, page, around(waves(490), page), 1);
    expect(c.is).toBe('taken');
    // The same p, changed to be made from q.
    const p0 = page.tokens[0].link;
    expect(peek('p={q}', 'def', page, around(waves(490), page), 1, p0)).toMatchObject({ is: 'error' });
    const again = peek('q:=v', true, page, around(waves(490), page), 1);
    expect(again).toMatchObject({ is: 'taken', name: 'q', free: 'q2' });
    expect(peek('r:=r+1', true, page, around(waves(490), page), 1).is).toBe('error');
    const text = `${page.text} {q:=v}`;
    const s = spanAt(text, page.tokens, text.length)!;
    const p = peek('q:=v', true, page, around(waves(490), page), 1, undefined, { name: 'q' });
    const next = putIn({ text, tokens: page.tokens }, s, p as never, 1).page;
    // Two of them now, each its own.
    expect(ownNames(next.tokens).map((d) => d.name)).toEqual(['p', 'q', 'q']);
    expect(new Set(ownNames(next.tokens).map((d) => d.id)).size).toBe(3);
    expect(next.tokens.map((t) => t.link!.src)).toEqual(['p={v}', 'q={p+p}', 'q={v}']);
  });
  it('keep what they had when the name is deleted', () => {
    const page = type('[start:=v] {v-start}', waves(490));
    const cut: Page = { text: page.text.slice(8), tokens: shiftTokens(page.text, page.text.slice(8), page.tokens, 0) };
    const after = settle(cut, around(waves(600)), linked)!;
    expect(after.text).toBe('0 m/s');
    expect(after.tokens[0].link!.off).toEqual(['note']);
  });
});

describe('a result on the page', () => {
  const page = type('go {f-[f]} now', waves(490));
  const later = settle(page, around(waves(600)), linked)!;
  const t = (p: Page) => p.tokens[0];
  it('flips to its symbols and back', () => {
    const f = flip(later, t(later));
    expect(f.text).toBe('go f-[f] now');
    expect(settle(f, around(waves(700)), linked)!.text).toBe('go f-[f] now');
    expect(flip(settle(f, around(waves(700)), linked)!, settle(f, around(waves(700)), linked)!.tokens[0]).text).toBe('go 210 Hz now');
  });
  it('opens to edit, and keeps what it had taken', () => {
    const o1 = open(later, t(later));
    expect(o1.text).toBe('go {f-[f]} now');
    expect(t(o1).mode).toBe('draft');
    expect(shut(o1, t(o1)).text).toBe('go 110 Hz now');
    // Typing inside it grows it.
    const text = 'go {2*(f-[f])} now';
    const mid = 'go {2*(f-[f]} now';
    let tk = shiftTokens(o1.text, 'go {2*(f-[f]} now', o1.tokens, 7);
    tk = shiftTokens(mid, text, tk, 13);
    expect(tk[0]).toMatchObject({ mode: 'draft', text: '{2*(f-[f])}' });
    const s = spanAt(text, tk, 14)!;
    const p = peek(srcOf(text, s), true, { text, tokens: tk }, around(waves(600)), 9, tk[0].link);
    const done = putIn({ text, tokens: tk }, s, p as never, 9, tk[0].link).page;
    expect(done.text).toBe('go 220 Hz now');
    expect(done.tokens[0].link!.snaps!.f.at).toBe(1);
  });
  it('freezes, follows again, and recaptures', () => {
    const cold = freeze(later, t(later), 5);
    expect(settle(cold, around(waves(900)), linked)).toBeNull();
    expect(cold.text).toBe('go 110 Hz now');
    expect(thaw(cold, t(cold), around(waves(900)), 6)!.text).toBe('go 410 Hz now');
    expect(recapture(later, t(later), around(waves(600)), 7)!.text).toBe('go 0 Hz now');
  });
  it('a frozen one opened and closed unchanged is untouched', () => {
    const p0 = type('[v]', waves(490));
    const o1 = open(p0, p0.tokens[0]);
    const s = spanAt(o1.text, o1.tokens, 3)!;
    const p = peek('v', false, o1, around(waves(600)), 9, o1.tokens[0].link);
    expect(putIn(o1, s, p as never, 9, o1.tokens[0].link).page.text).toBe('980 m/s');
  });
  it('typing around it moves it; a number typed right before it isn’t inside it', () => {
    const p0 = type('x [f]', waves(490));
    expect(shiftTokens(p0.text, 'x 4490 Hz', p0.tokens, 3)[0]).toMatchObject({ at: 3, text: '490 Hz' });
    expect(shiftTokens(p0.text, 'x 490 Hz!', p0.tokens, 9)[0]).toMatchObject({ at: 2 });
    expect(shiftTokens(p0.text, 'x 490 H', p0.tokens, 7)).toEqual([]);
  });
  it('breaks out loud when it can’t be worked out, and comes back', () => {
    const p0 = type('{v/f}', waves(490));
    const bad = settle(p0, around([o('v', 3, 'm/s'), o('f', 0, '1/s', { shown: 'Hz' })]), linked)!;
    // The last value that worked, marked, and never passed on.
    expect(bad.text).toBe('2 m ⚠');
    expect(bad.tokens[0].link!.bad).toMatch(/^Division by zero/);
    expect(forSharing(bad)).toBe('');
    expect(settle(bad, around(waves(490)), linked)!.text).toBe('2 m');
    const q = type('{v>1 m/s}', waves(490));
    const odd = settle(q, around([o('v', 3, 'kg')]), linked)!;
    expect(odd.text).toBe('980 m/s ⚠');
    expect(odd.tokens[0].link!.mark).toBeUndefined();
  });
});

describe('when windows come and go', () => {
  const page = type('{v} and [v]', waves(490));
  it('keeps the last value, marked, only for the live one', () => {
    const cut = settle(page, around([]), new Set())!;
    expect(cut.text).toBe('980 m/s and 980 m/s');
    expect(cut.tokens.map((t) => !!t.link!.off)).toEqual([true, false]);
    // The same window again: it just picks up.
    expect(settle(cut, around(waves(600)), linked)!.text).toBe('1200 m/s and 980 m/s');
    // Linked but with nothing solved yet: it waits.
    expect(settle(page, around([]), linked)).toBeNull();
  });
  it('asks before using another window’s', () => {
    const cut = settle(page, around([]), new Set())!;
    const other = [o('v', 5, 'm/s', { from: 'w2', title: 'Motion' })];
    expect(settle(cut, around(other), new Set(['w2']))).toBeNull();
    const ask = rejoins(cut.tokens, around(other))!;
    expect([ask.gone.title, ask.choices[0].title]).toEqual(['Waves', 'Motion']);
    expect(settle(rejoin(cut, ask.gone, ask.choices[0]), around(other), new Set(['w2']))!.text).toBe('5 m/s and 980 m/s');
    const kept = letGo(cut, ask.gone);
    expect(kept.text).toBe('980 m/s and 980 m/s');
    expect(kept.tokens.length).toBe(1);
  });
});

describe('the rest of the page', () => {
  it('fills in a pasted line at once, a name before its use', () => {
    const text = 'Started at [start:=f], now {f}, up {f-start}. See [3] and \\{f}.';
    const p0: Page = { text, tokens: [] };
    const a = around(waves(490));
    // {f-start} needs start, which isn't there until the first one goes in.
    expect(readyIn(p0, 0, text.length, a, 1).length).toBe(2);
    const done = putAll(p0, readyIn(p0, 0, text.length, a, 1), a, 1);
    expect(done.text).toBe('Started at 490 Hz, now 490 Hz, up {f-start}. See [3] and \\{f}.');
  });
  it('puts a tray value in live or frozen', () => {
    const w = waves(490);
    const live = putOffer({ text: 'v is ', tokens: [] }, 5, 0, 'v', w[0], true, around(w), 1)!;
    expect(live.page.text).toBe('v is 980 m/s');
    expect(live.page.tokens[0].link).toMatchObject({ live: true, src: 'v' });
    expect(putOffer({ text: '', tokens: [] }, 0, 0, '"Frequency f"', w[1], false, around(w), 1)!.page.tokens[0].link!.live).toBe(false);
  });
  it('tells a real edit from a live number moving', () => {
    const p0 = type('go {v} [v]', waves(490));
    const p1 = settle(p0, around(waves(600)), linked)!;
    expect(asTyped(p1)).toBe(asTyped(p0));
    expect(asTyped(flip(p1, p1.tokens[0]))).toBe(asTyped(p0));
    expect(asTyped({ ...p1, text: p1.text + '!' })).not.toBe(asTyped(p0));
  });
  it('shares results at full precision, without their signs', () => {
    const p0 = type('d = {v/3} ok, w = {v>1 m/s}', waves(490));
    expect(forSharing(p0)).toBe('d = 326.666666667 m/s ok, w = 980 m/s');
  });
  it('brings an older page along', () => {
    const tokens: PadToken[] = [{ at: 9, text: '980 m/s', name: 'v', mode: 'value' }, { at: 21, text: '7 kg', name: 'M', mode: 'faded' }];
    const p0 = upgrade({ text: 'v2 = v · 980 m/s and 7 kg', tokens }, waves(490), 1);
    expect(p0.text).toBe('v2 = v · 980 m/s and 7 kg');
expect(p0.tokens.map((t) => [t.text, t.link!.src, !!t.link!.flip, !!t.link!.off])).toEqual([['v', 'v', true, false], ['v', 'v', true, false], ['980 m/s', 'v', false, false], ['7 kg', 'M', false, true]]);
  });
});

describe('very small and very big numbers', () => {
  it.each([
    ['1.6e-19 C * 1', '1.6 × 10⁻¹⁹ C'], ['2*9.11e-31 kg', '1.822 × 10⁻³⁰ kg'], ['6.626e-34*5e14', '3.313 × 10⁻¹⁹'], ['1.6e-19 C * 3 V', '4.8 × 10⁻¹⁹ J'],
    ['6.626 × 10⁻³⁴ J·s * 5 × 10¹⁴ Hz', '3.313 × 10⁻¹⁹ J'], ['6.02*10^23', '6.02 × 10²³'], ['2 * 3 N*m', '6 N·m'], ['1.6*10^-19 C * 2', '3.2 × 10⁻¹⁹ C'], ['6.626e-34 J*s * 5e14 Hz', '3.313 × 10⁻¹⁹ J'],
    // Dust from taking away, and from sin 180°, is still 0.
    ['0.1+0.2-0.3', '0'], ['sin(180 deg)', '0'], ['1e-19 C - 1e-19 C', '0 C'],
  ])('%s is %s', (src, want) => expect(says(src, waves(490))).toBe(want));
  it('keeps * as times before a name', () => expect(says('2 m*f', waves(490))).toBe('980 m/s'));
});

describe('angles', () => {
  it.each([
    ['sin(30 deg)', '0.5'], ['sin(30°)', '0.5'], ['sin(30)', '0.5'], ['cos(π)', '-1'], ['cos(π rad)', '-1'], ['cos(2π rad)', '1'], ['sin(pi/2)', '1'], ['tan(45 deg)', '1'], ['asin(f/600 Hz)', '54.75°'],
  ])('%s is %s', (src, want) => expect(says(src, waves(490))!.replace('−', '-')).toBe(want));
  it('says what round() takes', () => expect(says('round(v,4 s)', waves(490))).toBe('! round() takes a value and how many decimals, like round(v, 2).'));
});
