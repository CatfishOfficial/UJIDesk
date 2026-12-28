import { useEffect } from 'react';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';

/**
 * Effects quality: how much eye candy this computer gets.
 * - lite: still backgrounds, no blur, quick fades instead of springs. For old Chromebooks.
 * - standard: the normal UJI.
 * - max: full-resolution backgrounds, softer blurred transitions, glow on the focused window.
 *
 * It belongs to the computer, not the account (a school Chromebook and a home laptop
 * shouldn't share it), so it lives in its own small store instead of synced settings.
 */
export type Quality = 'lite' | 'standard' | 'max';
export type QualityPick = 'auto' | Quality;

export const QUALITIES: { id: QualityPick; label: string; hint: string }[] = [
  { id: 'auto', label: 'Auto', hint: 'UJI picks for this computer, and turns things down if it ever stutters' },
  { id: 'lite', label: 'Lite', hint: 'Still backgrounds, no blur, quick fades. Smooth on anything' },
  { id: 'standard', label: 'Standard', hint: 'The usual UJI' },
  { id: 'max', label: 'Max', hint: 'Sharpest backgrounds and the softest transitions. For fast computers' },
];

const ORDER: Quality[] = ['lite', 'standard', 'max'];

export interface DeviceInfo {
  cores?: number;
  /** GB, from navigator.deviceMemory (Chrome only; capped at 8). */
  memory?: number;
  /** The unmasked WebGL renderer string, if the browser shares it. */
  renderer?: string;
  /** Whether WebGL works at all. */
  webgl?: boolean;
}

/** A first guess from what the browser tells us. The frame watcher corrects it later if needed. */
export function detectQuality(d: DeviceInfo): Quality {
  if (d.webgl === false) return 'lite';
  const r = (d.renderer ?? '').toLowerCase();
  // Software rendering, or GPUs found in old and cheap Chromebooks.
  if (/swiftshader|llvmpipe|softpipe|software|mali-[gt][0-9]{2}\b|powervr|adreno \(tm\) [1-5]\d\d\b|intel\(r\) (hd graphics [45]\d\d|uhd graphics 60\d)\b|celeron|atom/.test(r)) return 'lite';
  if ((d.cores ?? 4) <= 2 || (d.memory ?? 4) <= 2) return 'lite';
  const strongGpu = /apple m\d|apple gpu|nvidia|geforce|rtx|radeon (rx|pro)|iris\(r\) xe|arc\b/.test(r);
  if (strongGpu && (d.cores ?? 4) >= 8 && (d.memory ?? 8) >= 8) return 'max';
  return 'standard';
}

/** One level down, if there is one. */
export const stepDown = (q: Quality): Quality => ORDER[Math.max(0, ORDER.indexOf(q) - 1)];

/** The level in force: the pick, or the guess for auto, but never above what the frame watcher allowed. */
export function resolveQuality(pick: QualityPick, detected: Quality, cap: Quality | null): Quality {
  const want = pick === 'auto' ? detected : pick;
  if (pick !== 'auto' || !cap) return want;
  return ORDER[Math.min(ORDER.indexOf(want), ORDER.indexOf(cap))];
}

function readDevice(): DeviceInfo {
  const nav = navigator as Navigator & { deviceMemory?: number };
  const info: DeviceInfo = { cores: nav.hardwareConcurrency, memory: nav.deviceMemory };
  try {
    const gl = document.createElement('canvas').getContext('webgl');
    info.webgl = !!gl;
    if (gl) {
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      info.renderer = String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER) ?? '');
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    }
  } catch {
    info.webgl = false;
  }
  return info;
}

interface DeviceState {
  quality: QualityPick;
  /** Set by the frame watcher for this visit only: the highest level that ran smoothly. */
  cap: Quality | null;
  detected: Quality;
  setQuality: (q: QualityPick) => void;
  setCap: (q: Quality | null) => void;
}

export const useDevice = create<DeviceState>()(
  persist(
    (set) => ({
      quality: 'auto',
      cap: null,
      detected: typeof document === 'undefined' ? 'standard' : detectQuality(readDevice()),
      setQuality: (quality) => set({ quality, cap: null }),
      setCap: (cap) => set({ cap }),
    }),
    // Only the pick is kept; the guess is redone each visit (drivers change) and the cap starts fresh.
    { name: 'uji.device', partialize: (s) => ({ quality: s.quality }) },
  ),
);

export function useQuality(): Quality {
  return useDevice((s) => resolveQuality(s.quality, s.detected, s.cap));
}

export const currentQuality = () => {
  const s = useDevice.getState();
  return resolveQuality(s.quality, s.detected, s.cap);
};

/**
 * Frame watcher. While something is animating (a background is moving, a window is being dragged)
 * it samples frame times for a couple of seconds at a time. Two slow samples in a row on Auto
 * turn effects down one level for this visit. It never runs when nothing moves, so an idle desk
 * costs nothing.
 */
export function slowSample(deltas: number[]): boolean {
  const d = deltas.filter((x) => x > 0 && x < 250).sort((a, b) => a - b);
  if (d.length < 30) return false;
  const p90 = d[Math.floor(d.length * 0.9)];
  return p90 > 24;
}

export function useFrameWatcher(moving: boolean, onStepDown: (to: Quality) => void) {
  useEffect(() => {
    let raf = 0;
    let last = 0;
    let deltas: number[] = [];
    let strikes = 0;
    let sampling = false;
    const tick = (now: number) => {
      if (last && !document.hidden) deltas.push(now - last);
      last = now;
      raf = requestAnimationFrame(tick);
    };
    const sample = () => {
      if (sampling || document.hidden) return;
      sampling = true;
      deltas = [];
      last = 0;
      raf = requestAnimationFrame(tick);
      window.setTimeout(() => {
        cancelAnimationFrame(raf);
        sampling = false;
        const s = useDevice.getState();
        if (s.quality !== 'auto') return;
        strikes = slowSample(deltas) ? strikes + 1 : 0;
        const now = currentQuality();
        if (strikes >= 2 && now !== 'lite') {
          strikes = 0;
          const to = stepDown(now);
          s.setCap(to);
          onStepDown(to);
        }
      }, 2000);
    };
    // Every drag gets a look. While a background moves on its own: shortly after start, then every 12 seconds.
    const first = moving ? window.setTimeout(sample, 2500) : 0;
    const every = moving ? window.setInterval(sample, 12000) : 0;
    const onDown = (e: PointerEvent) => (e.target as HTMLElement).closest?.('.win-titlebar, .bare') && sample();
    window.addEventListener('pointerdown', onDown);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(every);
      cancelAnimationFrame(raf);
      window.removeEventListener('pointerdown', onDown);
    };
  }, [moving, onStepDown]);
}
