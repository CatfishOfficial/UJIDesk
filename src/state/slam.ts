/**
 * Spots a "slam" of a scroll area: scrolling into its top or bottom fast, or
 * spinning the wheel hard against an end it's already at. Pure, so it's tested
 * without a page: the backpack feeds it scroll and wheel events and shakes on a
 * slam (see BackpackOverlay's easter egg).
 *
 * One slam per hit: it has to leave the end (or the wheel has to go quiet)
 * before the next counts, and slams are at least `gap` ms apart.
 */
export interface SlamOptions {
  /** Speed into the end that counts, in pixels per millisecond (over the last `window` ms). */
  speed: number;
  /** Wheel distance pushed against an end, within `window` ms, that counts. */
  push: number;
  window: number;
  gap: number;
}

export const SLAM_DEFAULTS: SlamOptions = { speed: 1.8, push: 360, window: 140, gap: 300 };

export function createSlamDetector(opts: Partial<SlamOptions> = {}) {
  const o = { ...SLAM_DEFAULTS, ...opts };
  let samples: { t: number; top: number }[] = [];
  let atEnd = false;
  let lastSlam = -Infinity;
  let wheel: { t: number; dy: number }[] = [];
  let wheelSpent = false;

  const end = (top: number, max: number): 'top' | 'bottom' | null => (max <= 0 ? null : top <= 1 ? 'top' : top >= max - 1 ? 'bottom' : null);
  const slam = (t: number) => {
    if (t - lastSlam < o.gap) return false;
    lastSlam = t;
    return true;
  };

  return {
    /** A scroll event: where the area is now, and how far it can scroll. */
    scroll(t: number, top: number, max: number): boolean {
      samples = [...samples.filter((s) => t - s.t <= o.window), { t, top }];
      if (!end(top, max)) {
        atEnd = false;
        return false;
      }
      if (atEnd) return false;
      atEnd = true;
      // A fresh end reached: how fast it got here, from the oldest sample still in the window.
      const from = samples[0];
      const dt = t - from.t;
      if (samples.length < 2 || dt <= 0) return false;
      return Math.abs(top - from.top) / Math.max(dt, 16) >= o.speed && slam(t);
    },
    /** A wheel event (deltaY in pixels), with where the area is when it arrives. */
    wheel(t: number, dy: number, top: number, max: number): boolean {
      const at = end(top, max);
      // Only pushing further into the end it's at counts; a pause lets the next push count.
      const pushing = (at === 'bottom' && dy > 0) || (at === 'top' && dy < 0);
      const quiet = !wheel.length || t - wheel[wheel.length - 1].t > o.window;
      if (quiet) wheelSpent = false;
      if (!pushing) {
        wheel = [];
        return false;
      }
      wheel = [...wheel.filter((w) => t - w.t <= o.window), { t, dy: Math.abs(dy) }];
      if (wheelSpent) return false;
      if (wheel.reduce((a, w) => a + w.dy, 0) < o.push) return false;
      wheelSpent = true;
      return slam(t);
    },
  };
}
