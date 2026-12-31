import { describe, expect, it } from 'vitest';
import { appearanceOf, applyLook, BACKGROUNDS, BUTTONS, DEFAULT_APPEARANCE, FINISHES, LOOK_GROUPS, LOOKS, lookOf, PALETTES, previewVars, sceneColors, shuffled } from './model';
import { DRAWN_PALETTES } from './palettes';
import { SCENES } from './scenes';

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

  it('clears a custom accent and corners', () => {
    const a = applyLook({ ...DEFAULT_APPEARANCE, accent: '#123456', corners: 4 }, look('bubble'));
    expect(a.accent).toBe('');
    expect(a.corners).toBeNull();
  });
});

describe('the drawn looks', () => {
  it('every look sits in a group, and every pick it makes exists', () => {
    for (const l of LOOKS) {
      expect(LOOK_GROUPS.map((g) => g.id), l.id).toContain(l.group);
      expect(appearanceOf({ ...DEFAULT_APPEARANCE, ...l.picks }), l.id).toMatchObject(l.picks);
    }
  });

  it('every drawn background, finish and button feel is offered, and belongs to a look', () => {
    for (const id of Object.keys(SCENES)) expect(BACKGROUNDS.map((b) => b.id)).toContain(id);
    for (const b of BACKGROUNDS) expect(LOOKS.some((l) => l.picks.background === b.id), b.id).toBe(true);
    for (const f of FINISHES) expect(LOOKS.some((l) => l.picks.finish === f.id), f.id).toBe(true);
    for (const list of [BACKGROUNDS, FINISHES, BUTTONS]) expect(new Set(list.map((x) => x.label)).size).toBe(list.length);
  });

  it('words stay readable in every new palette, light and dark', () => {
    const lum = (hex: string) => {
      const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const contrast = (a: string, b: string) => {
      const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
      return (x + 0.05) / (y + 0.05);
    };
    for (const p of DRAWN_PALETTES)
      for (const mode of ['light', 'dark'] as const) {
        const v = p[mode];
        const at = `${p.id} ${mode}`;
        expect(contrast(v['--ink'], v['--surface']), at).toBeGreaterThan(9);
        expect(contrast(v['--ink-2'], v['--surface-3']), at).toBeGreaterThan(5);
        expect(contrast(v['--ink-3'], v['--surface']), at).toBeGreaterThan(3.8);
        expect(contrast(v['--accent'], v['--surface']), at).toBeGreaterThan(4.5);
        for (const t of ['--tint-1', '--tint-2', '--tint-3', '--tint-4']) expect(contrast(v['--ink'], v[t]), `${at} ${t}`).toBeGreaterThan(5.5);
      }
  });

  it('scene colours are always solid', () => {
    for (const p of PALETTES) for (const mode of ['light', 'dark'] as const) {
      const c = sceneColors(p.id, mode);
      for (const x of [c.board, c.surface, c.ink, c.line, c.accent, c.pop, ...c.tints]) expect(x, `${p.id} ${mode}`).toMatch(/^#[0-9a-f]{6}$/i);
    }
  });
});

describe('shuffled', () => {
  it('always gives a valid set', () => {
    let seed = 1;
    const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
    for (let i = 0; i < 50; i++) {
      const s = shuffled(DEFAULT_APPEARANCE, rand);
      expect(appearanceOf(s)).toEqual(s);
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
