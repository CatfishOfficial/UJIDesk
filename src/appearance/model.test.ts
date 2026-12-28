import { describe, expect, it } from 'vitest';
import { appearanceOf, applyLook, DEFAULT_APPEARANCE, LOOKS, lookOf, PALETTES, previewVars, shuffled } from './model';

const look = (id: string) => LOOKS.find((l) => l.id === id)!;

describe('appearanceOf', () => {
  it('nothing saved is classic UJI', () => {
    expect(appearanceOf(undefined)).toEqual(DEFAULT_APPEARANCE);
    expect(appearanceOf(null)).toEqual(DEFAULT_APPEARANCE);
    expect(lookOf(appearanceOf(undefined))).toBe('classic');
  });

  it('keeps good picks and drops unknown or broken ones', () => {
    const a = appearanceOf({ palette: 'arcade', finish: 'velvet', buttons: 3, accent: 'red', corners: 99, glare: 'yes', extra: true });
    expect(a.palette).toBe('arcade');
    expect(a.finish).toBe('clean');
    expect(a.buttons).toBe('classic');
    expect(a.accent).toBe('');
    expect(a.corners).toBe(28);
    expect(a.glare).toBe(false);
    expect(a).not.toHaveProperty('extra');
  });

  it('takes any hex accent, lowercased', () => {
    expect(appearanceOf({ accent: '#FF00AA' }).accent).toBe('#ff00aa');
    expect(appearanceOf({ accent: '#f0a' }).accent).toBe('');
  });
});

describe('looks', () => {
  it('a look is recognised after it is applied, and every look is different', () => {
    for (const l of LOOKS) expect(lookOf(applyLook(DEFAULT_APPEARANCE, l))).toBe(l.id);
    expect(new Set(LOOKS.map((l) => JSON.stringify(l.picks))).size).toBe(LOOKS.length);
  });

  it('changing one part makes it your own mix', () => {
    const a = applyLook(DEFAULT_APPEARANCE, look('sorbet'));
    expect(lookOf({ ...a, finish: 'glass' })).toBeNull();
    expect(lookOf({ ...a, accent: '#123456' })).toBeNull();
  });

  it('leaves scrolling alone and only turns sound to the look’s pack when sound is on', () => {
    const quiet = applyLook({ ...DEFAULT_APPEARANCE, smoothScroll: true }, look('arcade'));
    expect(quiet.smoothScroll).toBe(true);
    expect(quiet.sound).toBe('off');
    expect(applyLook({ ...DEFAULT_APPEARANCE, sound: 'candy' }, look('arcade')).sound).toBe('arcade');
  });

  it('clears a custom accent and corners', () => {
    const a = applyLook({ ...DEFAULT_APPEARANCE, accent: '#123456', corners: 4 }, look('bubble'));
    expect(a.accent).toBe('');
    expect(a.corners).toBeNull();
  });
});

describe('shuffled', () => {
  it('always gives a valid set and keeps scrolling and sound', () => {
    let seed = 1;
    const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
    for (let i = 0; i < 50; i++) {
      const s = shuffled({ ...DEFAULT_APPEARANCE, smoothScroll: true, sound: 'paper' }, rand);
      expect(appearanceOf(s)).toEqual(s);
      expect(s.smoothScroll).toBe(true);
      expect(s.sound).toBe('paper');
    }
  });
});

describe('palettes', () => {
  it('every palette has a light and a dark version with the colours a window needs', () => {
    const keys = ['--board', '--surface', '--line', '--ink', '--accent', '--tint-1', '--pop'];
    for (const p of PALETTES.filter((x) => x.id !== 'uji'))
      for (const mode of ['light', 'dark'] as const) for (const k of keys) expect(p[mode], `${p.id} ${mode} ${k}`).toHaveProperty(k);
    for (const mode of ['light', 'dark'] as const) for (const k of keys) expect(previewVars('uji', mode)).toHaveProperty(k);
  });

  it('the dark version is darker than the light one', () => {
    const lum = (hex: string) => parseInt(hex.slice(1, 3), 16) + parseInt(hex.slice(3, 5), 16) + parseInt(hex.slice(5, 7), 16);
    for (const p of PALETTES) expect(lum(previewVars(p.id, 'dark')['--board']), p.id).toBeLessThan(lum(previewVars(p.id, 'light')['--board']));
  });
});
