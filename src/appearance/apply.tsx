import { lazy, Suspense, useCallback, useEffect, useMemo, useRef } from 'react';
import { useWorkspace } from '../state/store';
import { resolveTheme } from '../state/theme';
import ClickSpark, { type ClickSparkHandle } from '../vendor/react-bits/ClickSpark/ClickSpark';
import { appearanceOf, PALETTES, previewVars, sceneColors, type Appearance, type BackgroundId } from './model';
import type { SceneId } from './scenes';
import { installSmoothScroll } from './effects/smoothScroll';
import { installGlare } from './effects/glare';
import { installTitleDecode } from './effects/scramble';
import { useFrameWatcher, useQuality, type Quality } from './quality';
import { reducedMotion } from '../state/motion';
import { useUI } from '../state/ui';
import { setDropSpark, setLinkBurst } from '../links/fx';

// The animated backgrounds load only when picked.
const RadialEcho = lazy(() => import('../vendor/reactdrops/radial-echo').then((m) => ({ default: m.RadialEcho })));
const TopographicFlow = lazy(() => import('../vendor/reactdrops/topographic-flow').then((m) => ({ default: m.TopographicFlow })));
const Dither = lazy(() => import('../vendor/react-bits/Dither/Dither'));
const Grainient = lazy(() => import('../vendor/react-bits/Grainient/Grainient'));
const TargetCursor = lazy(() => import('../vendor/react-bits/TargetCursor/TargetCursor'));
const MilkyWay = lazy(() => import('./effects/MilkyWay'));
const SceneView = lazy(() => import('./scenes/SceneView'));
const SideRays = lazy(() => import('../vendor/react-bits/SideRays/SideRays'));
const PixelSnow = lazy(() => import('../vendor/react-bits/PixelSnow/PixelSnow'));
const Silk = lazy(() => import('../vendor/react-bits/Silk/Silk'));
const MoltenMetal = lazy(() => import('../vendor/react-bits/MoltenMetal/MoltenMetal'));
const FaultyTerminal = lazy(() => import('../vendor/react-bits/FaultyTerminal/FaultyTerminal'));

/** The backgrounds painted by src/appearance/scenes (reef and pines get light and snow on top). */
const SCENE_IDS: readonly string[] = ['drafting', 'chalk', 'transit', 'sand', 'city', 'pines', 'meadow', 'reef', 'lanterns', 'court', 'shapes', 'pencils'] satisfies SceneId[];
export const isScene = (id: BackgroundId): id is BackgroundId & SceneId => SCENE_IDS.includes(id);

export function useAppearance(): Appearance {
  const raw = useWorkspace((s) => s.settings.appearance);
  return useMemo(() => appearanceOf(raw), [raw]);
}

export function setAppearance(patch: Partial<Appearance> | ((a: Appearance) => Appearance)) {
  const s = useWorkspace.getState();
  const now = appearanceOf(s.settings.appearance);
  s.setSettings({ appearance: typeof patch === 'function' ? patch(now) : { ...now, ...patch } });
}

/** Light or dark as the desk shows it (Settings → Appearance); every palette has both. */
export function useMode(): 'light' | 'dark' {
  const theme = useWorkspace((s) => s.settings.theme) ?? 'light';
  return resolveTheme(theme);
}

/** The colours the backgrounds and sparks are drawn in. */
export function useColors() {
  const a = useAppearance();
  const mode = useMode();
  const vars = previewVars(a.palette, mode);
  const accent = a.accent || vars['--accent'];
  // Grain at night: the palette's own colours, sunk into its board so it glows behind the windows instead of shouting.
  const grain = [accent, vars['--pop'], vars['--tint-3'], vars['--tint-1'], vars['--tint-4']].map((c, i) => mixHex(c, vars['--board'], i < 2 ? 0.55 : 0.9));
  return { mode, palette: a.palette, accent, board: vars['--board'], ink: vars['--ink'], line: vars['--ink-4'], pop: vars['--pop'], grain };
}

const hexRgb = (hex: string): [number, number, number] => {
  const n = parseInt(hex.slice(1), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
};

/** Relative luminance (WCAG) of a #rrggbb colour. */
export const luminance = (hex: string) => {
  const [r, g, b] = hexRgb(hex).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

/** Text on an accent-coloured button: white on a deep accent, a dark shade of it on a bright one. */
export const onAccent = (accent: string) => (luminance(accent) > 0.28 ? `color-mix(in srgb, ${accent} 18%, #0c0a12)` : '#ffffff');

/** a mixed into b, as #rrggbb (for colours handed to canvases, which can't read CSS). */
const mixHex = (a: string, b: string, t: number) => {
  const [x, y] = [hexRgb(a), hexRgb(b)];
  return '#' + x.map((c, i) => Math.round((c * t + y[i] * (1 - t)) * 255).toString(16).padStart(2, '0')).join('');
};

/** Radial Echo's colours at night, per palette (by day the board wash does the work). */
const ECHO_DARK: Record<string, 'amethyst' | 'guava' | 'cobalt' | 'aurora' | 'ember'> = { uji: 'amethyst', sorbet: 'guava', arcade: 'cobalt', field: 'aurora', bubble: 'amethyst', ember: 'ember', night: 'amethyst', meadow: 'aurora', deep: 'cobalt', snow: 'cobalt', blueprint: 'cobalt', rain: 'cobalt', terminal: 'aurora', chalk: 'aurora', market: 'ember', forge: 'ember', satin: 'guava', varsity: 'ember' };

/** The Stars sky for Night sky at night: the blue Milky Way, whatever colour the windows are. */
const NIGHT_SKY = {
  dark: { board: '#070a1c', accent: '#8fa2ff', pop: '#ff8fbf', ink: '#eef0ff' },
};
/** And by day, twilight: lilac deepening upward from a pink glow, the first stars out above it. */
const TWILIGHT = {
  sky: '#6f5fc4',
  horizon: '#f5b5c8',
  tint: '#5a4bb0',
  band: '#ece4ff',
  cool: '#b4c4ff',
  core: '#ffbf98',
  nebula: '#ff9fcf',
  star: '#ffffff',
};

/** Writes the picks onto <html>: data attributes for appearance.css, and the palette's colours. */
export function useApplyAppearance() {
  const a = useAppearance();
  const mode = useMode();
  const quality = useQuality();
  const set = useRef<string[]>([]);
  useEffect(() => {
    document.documentElement.dataset.quality = quality;
  }, [quality]);
  // On Auto, a stuttering computer gets turned down a level (once per step, with a heads-up).
  const stepped = useCallback((to: Quality) => useUI.getState().toast(`Turned effects down to ${to === 'lite' ? 'Lite' : 'Standard'} to keep things smooth. Customize → Motion changes it.`), []);
  useFrameWatcher(a.background !== 'board' && quality !== 'lite' && !reducedMotion(), stepped);
  useEffect(() => {
    const root = document.documentElement;
    Object.assign(root.dataset, { palette: a.palette, bg: a.background, finish: a.finish, buttons: a.buttons, tfont: a.titleFont, tfx: a.titleFx, anim: a.anim });
    const palette = PALETTES.find((p) => p.id === a.palette)!;
    const vars: Record<string, string> = { ...palette[mode] };
    const accent = a.accent || palette[mode]['--accent'];
    if (accent) {
      // One colour in, the four accent tokens out.
      vars['--accent'] = accent;
      vars['--accent-hover'] = `color-mix(in srgb, ${accent} 84%, ${mode === 'dark' ? 'white' : 'black'})`;
      vars['--accent-soft'] = `color-mix(in srgb, ${accent} ${mode === 'dark' ? 24 : 14}%, var(--surface))`;
      vars['--accent-ink'] = `color-mix(in srgb, ${accent} 74%, var(--ink))`;
      vars['--on-accent'] = onAccent(accent);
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
  const quality = useQuality();
  const motionPref = useWorkspace((s) => s.settings.motion);
  const dark = c.mode === 'dark';
  // Lite and reduced motion: one still frame. Max: drawn at the screen's real sharpness.
  const still = quality === 'lite' || reducedMotion(motionPref);
  const dpr = quality === 'max' ? Math.min(2, window.devicePixelRatio || 1) : 1;
  // Stars: a night sky in dark mode, a star chart in ink by day. The palette
  // tints the sky, the band and its cool clouds; the core stays warm and the
  // nebulae stay pink, as they are in the real sky. Night sky's windows are
  // purple, but its sky keeps the deep blue Milky Way it started with, and by
  // day turns to twilight instead of a star chart.
  const night = c.palette === 'night' && !a.accent;
  const k = night ? NIGHT_SKY.dark : c;
  const sky = useMemo(
    () =>
      night && !dark
        ? TWILIGHT
        : dark
        ? {
            sky: k.board,
            band: mixHex('#e4e0ff', k.accent, 0.42),
            core: mixHex('#ffc69a', k.pop, 0.7),
            star: mixHex(k.ink, '#ffffff', 0.5),
            tint: mixHex(mixHex('#2b3cae', k.accent, 0.6), k.board, 0.62),
            cool: mixHex('#6f9dff', k.accent, 0.6),
            nebula: mixHex('#ff5c9d', k.pop, 0.8),
          }
        : {
            sky: k.board,
            band: mixHex(k.accent, k.board, 0.5),
            core: mixHex(mixHex('#e8935a', k.pop, 0.6), k.board, 0.6),
            star: mixHex(k.ink, k.accent, 0.75),
            tint: mixHex(mixHex('#7d92e8', k.accent, 0.5), k.board, 0.14),
            cool: mixHex(mixHex('#6f9cf0', k.accent, 0.5), k.board, 0.5),
            nebula: mixHex(mixHex('#f0709f', k.pop, 0.7), k.board, 0.5),
          },
    [night, dark, k.board, k.accent, k.pop, k.ink],
  );
  if (a.background === 'board') return null;
  return (
    <div className={`cz-bg cz-bg-${a.background}`} aria-hidden="true">
      <Suspense fallback={null}>
        {a.background === 'stars' && <MilkyWay colors={sky} still={still} />}
        {a.background === 'echo' && (
          <RadialEcho colorPreset={dark ? (ECHO_DARK[c.palette] ?? 'amethyst') : 'sorbet'} compositionPreset="lowerArcs" speed={still ? 0 : 0.02} grain={0.18} height="100%" style={{ position: 'absolute', inset: 0 }} />
        )}
        {a.background === 'pixels' && (
          <Dither
            waveColor={hexRgb(c.accent)}
            backgroundColor={c.board}
            colorNum={4}
            pixelSize={3}
            waveSpeed={0.03}
            disableAnimation={still}
            waveFrequency={2.6}
            waveAmplitude={0.32}
            ditherMode="bayer4"
            brightness={dark ? -0.08 : 0.04}
            contrast={0.9}
            enableMouseInteraction={!still}
            mouseEffect="ripple"
            mouseRadius={0.22}
            clickRipple={false}
            dpr={dpr}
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
            paused={still}
            hover={still ? 0 : 0.45}
            hoverEffect="rings"
            height="100%"
            style={{ position: 'absolute', inset: 0 }}
          />
        )}
        {isScene(a.background) && (
          <div className="cz-scene">
            <SceneView id={a.background} colors={sceneColors(a.palette, c.mode, a.accent)} still={still} />
          </div>
        )}
        {a.background === 'reef' && !still && (
          <SideRays rayColor1={dark ? '#8fd8ff' : '#ffffff'} rayColor2={dark ? '#3f8fd0' : '#dffaff'} origin="top-left" speed={1} intensity={dark ? 1.6 : 1.5} spread={2.4} density={7} lightMode={false} followMouse={false} intro={false} dust={0} opacity={dark ? 0.5 : 0.6} maxDevicePixelRatio={0.75} />
        )}
        {a.background === 'pines' && !still && (
          <PixelSnow color={dark ? '#dfe9ff' : '#ffffff'} variant="square" pixelSize={4} flakeSize={1} density={0.45} speed={0.8} wind={0.25} brightness={1} glow={0} intro={false} mouseInteraction dpr={dpr} />
        )}
        {a.background === 'silk' && <Silk color={dark ? mixHex(c.accent, c.board, 0.3) : mixHex(c.accent, '#ffffff', 0.5)} sheenColor={dark ? mixHex(c.accent, c.board, 0.62) : '#ffffff'} sheen={dark ? 0.4 : 0.35} speed={2.2} scale={0.9} noiseIntensity={0.4} lightMode={!dark} mouseInteraction={!still} clickRipple={false} intro={false} paused={still} dpr={dpr} />}
        {a.background === 'molten' && (
          <MoltenMetal colors={dark ? ['#4a0f04', '#d9480f', c.accent, '#ffd35e'] : ['#ffd9b8', '#ff9a4a', c.accent, '#a8320a']} coreColor={dark ? '#fff2c4' : '#ffcf6a'} backgroundColor={c.board} lightMode={!dark} speed={0.35} scale={3} detail={4} thickness={1.5} brightness={dark ? 1.5 : 1.3} opacity={dark ? 0.75 : 0.7} intro={false} mouseInteraction={!still} flareOnClick={false} paused={still} dpr={dpr} />
        )}
        {a.background === 'glyphs' && (
          <FaultyTerminal tint={c.accent} scale={1.3} digitSize={1.6} timeScale={0.3} glyphs="characters" pause={still} scanlineIntensity={0.25} glitchAmount={1} flickerAmount={0.15} noiseAmp={1} curvature={0} mouseReact={!still} mouseStrength={0.25} pageLoadAnimation={false} brightness={dark ? 0.5 : 0.6} lightMode={!dark} dpr={dpr} />
        )}
        {a.background === 'gradient' && (
          <Grainient
            colors={dark ? c.grain : ['#a796ff', '#ffa3cf', '#7fe0cc', '#ffe08a', '#7ea6ff']}
            speed={still ? 0 : 0.18}
            softness={0.8}
            grainAmount={0.07}
            grainAnimated={!still}
            saturation={1.1}
            stir={still ? 0 : 0.5}
            interactive={!still}
            dpr={dpr}
          />
        )}
      </Suspense>
      {a.background === 'pixels' && dark && <div className="cz-crt" />}
    </div>
  );
}

/** Customize → Motion: the effects that sit on top of the whole page. */
export function AppearanceFx() {
  const a = useAppearance();
  const c = useColors();
  const spark = useRef<ClickSparkHandle>(null);
  const linkSpark = useRef<ClickSparkHandle>(null);
  const dropSpark = useRef<ClickSparkHandle>(null);
  const quality = useQuality();
  const motion = useWorkspace((s) => s.settings.motion);
  // Stars where two windows link (src/links/fx.ts): not on Lite or with motion turned down.
  const linkStars = quality !== 'lite' && !reducedMotion(motion);
  useEffect(() => {
    if (!linkStars) return;
    setLinkBurst((x, y) => linkSpark.current?.spark(x, y));
    setDropSpark((x, y) => dropSpark.current?.spark(x, y));
    return () => {
      setLinkBurst(null);
      setDropSpark(null);
    };
  }, [linkStars]);
  // Lite keeps the cheap effects: rings instead of sparks, and no shine.
  const glare = a.glare && quality !== 'lite';
  const clickFx = a.clickFx === 'sparks' && quality === 'lite' ? 'rings' : a.clickFx;
  // Smooth scrolling is always on (it still steps aside for reduced motion).
  useEffect(() => installSmoothScroll(), []);
  useEffect(() => (glare ? installGlare('.btn, .calc-key', '#ffffff', c.mode === 'dark' ? 0.35 : 0.6) : undefined), [glare, c.mode]);
  useEffect(() => (a.titleFx === 'decode' ? installTitleDecode() : undefined), [a.titleFx]);
  useEffect(() => {
    if (clickFx === 'none') return;
    const on = (e: PointerEvent) => {
      if (e.button !== 0 || !e.isPrimary) return;
      if (clickFx === 'sparks') spark.current?.spark(e.clientX, e.clientY);
      else ring(e.clientX, e.clientY);
    };
    window.addEventListener('pointerdown', on, true);
    return () => window.removeEventListener('pointerdown', on, true);
  }, [clickFx]);
  return (
    <>
      {linkStars && (
        <div className="cz-sparks" aria-hidden="true">
          <ClickSpark ref={linkSpark} sparkColor={[c.accent, c.pop, c.accent, '#ffd166']} shape="star" sparkCount={11} sparkSize={12} sparkRadius={40} duration={640} easing="spring" randomness={0.4} ring />
          <ClickSpark ref={dropSpark} sparkColor={c.accent} shape="line" sparkCount={8} sparkSize={7} sparkRadius={26} duration={380} easing="ease-out" randomness={0.25} />
        </div>
      )}
      {clickFx === 'sparks' && (
        <div className="cz-sparks" aria-hidden="true">
          <ClickSpark ref={spark} sparkColor={[c.accent, c.pop, '#1ec9a0', '#ff5a8a']} shape="star" sparkCount={9} sparkSize={11} sparkRadius={34} duration={520} easing="spring" randomness={0.35} />
        </div>
      )}
      {a.cursor === 'target' && (
        <Suspense fallback={null}>
          {/* White with "difference" shows on light and dark desks alike. Only for a mouse: touch keeps its own. */}
          <TargetCursor targetSelector={CURSOR_TARGETS} cursorColor="#ffffff" blendMode="difference" spinDuration={2} hoverDuration={0.18} size={30} cornerSize={10} thickness={2.5} padding={5} dotSize={4} showLabel={false} />
        </Suspense>
      )}
    </>
  );
}

/** What the target cursor locks onto: things to click, plus window edges, which lose their resize arrows under it. */
const CURSOR_TARGETS = 'button:not(:disabled), a[href], [role="button"], [role="radio"], [role="tab"], input[type="checkbox"], .win-resize';

function ring(x: number, y: number) {
  const el = document.createElement('div');
  el.className = 'cz-ring';
  el.style.left = `${x}px`;
  el.style.top = `${y}px`;
  document.body.append(el);
  el.addEventListener('animationend', () => el.remove());
  window.setTimeout(() => el.remove(), 1000);
}
