import { lazy, Suspense, useEffect, useMemo, useRef } from 'react';
import { useWorkspace } from '../state/store';
import { resolveTheme } from '../state/theme';
import ClickSpark, { type ClickSparkHandle } from '../vendor/react-bits/ClickSpark/ClickSpark';
import { appearanceOf, PALETTES, paletteMode, type Appearance } from './model';
import { installSmoothScroll } from './effects/smoothScroll';
import { installGlare } from './effects/glare';
import { installTitleDecode } from './effects/scramble';
import { useSoundPack } from './effects/sound';

// The animated backgrounds load only when picked.
const RadialEcho = lazy(() => import('../vendor/reactdrops/radial-echo').then((m) => ({ default: m.RadialEcho })));
const TopographicFlow = lazy(() => import('../vendor/reactdrops/topographic-flow').then((m) => ({ default: m.TopographicFlow })));
const Dither = lazy(() => import('../vendor/react-bits/Dither/Dither'));
const Grainient = lazy(() => import('../vendor/react-bits/Grainient/Grainient'));
const PondWater = lazy(() => import('./effects/pond'));

export function useAppearance(): Appearance {
  const raw = useWorkspace((s) => s.settings.appearance);
  return useMemo(() => appearanceOf(raw), [raw]);
}

export function setAppearance(patch: Partial<Appearance> | ((a: Appearance) => Appearance)) {
  const s = useWorkspace.getState();
  const now = appearanceOf(s.settings.appearance);
  s.setSettings({ appearance: typeof patch === 'function' ? patch(now) : { ...now, ...patch } });
}

/** Light or dark as the desk shows it: the palette's own, or Settings → Appearance. */
export function useMode(): 'light' | 'dark' {
  const theme = useWorkspace((s) => s.settings.theme) ?? 'light';
  const a = useAppearance();
  return paletteMode(a.palette, resolveTheme(theme));
}

const UJI = {
  light: { board: '#faf9f6', accent: '#6d74cf', ink4: '#b4b2bb' },
  dark: { board: '#16161b', accent: '#8a90ea', ink4: '#5f5e6b' },
};

/** The colours the backgrounds and sparks are drawn in. */
export function useColors() {
  const a = useAppearance();
  const mode = useMode();
  const vars = PALETTES.find((p) => p.id === a.palette)?.vars ?? {};
  return {
    mode,
    accent: a.accent || vars['--accent'] || UJI[mode].accent,
    board: vars['--board'] || UJI[mode].board,
    line: vars['--ink-4'] || UJI[mode].ink4,
    pop: vars['--pop'] || '#ffb21e',
  };
}

const hexRgb = (hex: string): [number, number, number] => {
  const n = parseInt(hex.slice(1), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
};

/** Writes the picks onto <html>: data attributes for appearance.css, and the palette's colours. */
export function useApplyAppearance() {
  const a = useAppearance();
  const mode = useMode();
  const set = useRef<string[]>([]);
  useEffect(() => {
    const root = document.documentElement;
    Object.assign(root.dataset, { palette: a.palette, bg: a.background, finish: a.finish, buttons: a.buttons, tfont: a.titleFont, anim: a.anim });
    const palette = PALETTES.find((p) => p.id === a.palette)!;
    const vars: Record<string, string> = { ...palette.vars };
    const accent = a.accent || palette.vars['--accent'];
    if (accent) {
      // One colour in, the four accent tokens out.
      vars['--accent'] = accent;
      vars['--accent-hover'] = `color-mix(in srgb, ${accent} 84%, ${mode === 'dark' ? 'white' : 'black'})`;
      vars['--accent-soft'] = `color-mix(in srgb, ${accent} ${mode === 'dark' ? 24 : 14}%, var(--surface))`;
      vars['--accent-ink'] = `color-mix(in srgb, ${accent} 74%, var(--ink))`;
    }
    if (a.corners != null) {
      vars['--radius'] = `${a.corners}px`;
      vars['--radius-sm'] = `${Math.round(a.corners * 0.66)}px`;
      vars['--radius-xs'] = `${Math.round(a.corners * 0.5)}px`;
    }
    for (const k of set.current) if (!(k in vars)) root.style.removeProperty(k);
    for (const [k, v] of Object.entries(vars)) root.style.setProperty(k, v);
    set.current = Object.keys(vars);
  }, [a, mode]);
}

/** Customize → Background: drawn under the board, behind everything. */
export function AppearanceBackdrop() {
  const a = useAppearance();
  const c = useColors();
  const dark = c.mode === 'dark';
  if (a.background === 'board') return null;
  return (
    <div className={`cz-bg cz-bg-${a.background}`} aria-hidden="true">
      <Suspense fallback={null}>
        {a.background === 'echo' && (
          <RadialEcho colorPreset={dark ? 'amethyst' : 'sorbet'} compositionPreset="lowerArcs" speed={0.02} grain={0.18} height="100%" style={{ position: 'absolute', inset: 0 }} />
        )}
        {a.background === 'pixels' && (
          <Dither
            waveColor={hexRgb(c.accent)}
            backgroundColor={c.board}
            colorNum={4}
            pixelSize={3}
            waveSpeed={0.03}
            waveFrequency={2.6}
            waveAmplitude={0.32}
            ditherMode="bayer4"
            brightness={dark ? -0.08 : 0.04}
            contrast={0.9}
            enableMouseInteraction
            mouseEffect="ripple"
            mouseRadius={0.22}
            clickRipple={false}
            dpr={1}
          />
        )}
        {a.background === 'contours' && (
          <TopographicFlow
            preset="dune"
            backgroundColor="transparent"
            lineColor={c.line}
            accentColor={c.accent}
            lineWidth={1}
            opacity={dark ? 0.7 : 0.55}
            speed={0.5}
            hover={0.45}
            hoverEffect="rings"
            height="100%"
            style={{ position: 'absolute', inset: 0 }}
          />
        )}
        {a.background === 'gradient' && (
          <Grainient
            colors={dark ? ['#2b1d5c', '#5a2a6e', '#173f5f', '#4a2a2a', '#1f3b4d'] : ['#a796ff', '#ffa3cf', '#7fe0cc', '#ffe08a', '#7ea6ff']}
            speed={0.18}
            softness={0.8}
            grainAmount={0.07}
            saturation={1.1}
            stir={0.5}
            dpr={1}
          />
        )}
        {a.background === 'pond' && <PondWater dark={dark} />}
      </Suspense>
      {a.background === 'pixels' && dark && <div className="cz-crt" />}
    </div>
  );
}

/** Customize → Motion and Sound: the effects that sit on top of the whole page. */
export function AppearanceFx() {
  const a = useAppearance();
  const c = useColors();
  const spark = useRef<ClickSparkHandle>(null);
  useSoundPack(a.sound);
  useEffect(() => (a.smoothScroll ? installSmoothScroll() : undefined), [a.smoothScroll]);
  useEffect(() => (a.glare ? installGlare('.btn, .calc-key', '#ffffff', c.mode === 'dark' ? 0.35 : 0.6) : undefined), [a.glare, c.mode]);
  useEffect(() => (a.titleFx === 'decode' ? installTitleDecode() : undefined), [a.titleFx]);
  useEffect(() => {
    if (a.clickFx === 'none') return;
    const on = (e: PointerEvent) => {
      if (e.button !== 0 || !e.isPrimary) return;
      if (a.clickFx === 'sparks') spark.current?.spark(e.clientX, e.clientY);
      else ring(e.clientX, e.clientY);
    };
    window.addEventListener('pointerdown', on, true);
    return () => window.removeEventListener('pointerdown', on, true);
  }, [a.clickFx]);
  if (a.clickFx !== 'sparks') return null;
  return (
    <div className="cz-sparks" aria-hidden="true">
      <ClickSpark ref={spark} sparkColor={[c.accent, c.pop, '#1ec9a0', '#ff5a8a']} shape="star" sparkCount={9} sparkSize={11} sparkRadius={34} duration={520} easing="spring" randomness={0.35} />
    </div>
  );
}

function ring(x: number, y: number) {
  const el = document.createElement('div');
  el.className = 'cz-ring';
  el.style.left = `${x}px`;
  el.style.top = `${y}px`;
  document.body.append(el);
  el.addEventListener('animationend', () => el.remove());
  window.setTimeout(() => el.remove(), 1000);
}
