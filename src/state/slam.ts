/**
 * Spots a "slam" of a scroll bar: its thumb dragged hard into the top or bottom
 * of its track. Pure, so it's tested without a page: the backpack feeds it the
 * thumb's position on each scroll, and whether the student is holding the
 * scroll bar, and shakes on a slam (see BackpackOverlay's easter egg).
 *
 * Only a held scroll bar counts: the wheel, a trackpad, touch and the keyboard
 * never do. Positions are in thumb pixels (how far the thumb sits down its
 * track), so a slam feels the same however long the page is.
 *
 * One slam per hit: the thumb has to leave the end before the next counts, and
 * slams are at least `gap` ms apart.
 */
export interface SlamOptions {
  /** Top thumb speed on the way in that counts, in pixels per millisecond. */
  speed: number;
  /** How far the thumb must travel on the way in, in pixels (or half its track, if that's shorter). */
  travel: number;
  /** How far back "on the way in" looks, in ms. */
  window: number;
  gap: number;
}

export const SLAM_DEFAULTS: SlamOptions = { speed: 4.5, travel: 140, window: 100, gap: 400 };

/** Scroll events come once a frame; the move since the last one happened within about this long. */
const FRAME = 16;

export function createSlamDetector(opts: Partial<SlamOptions> = {}) {
  const o = { ...SLAM_DEFAULTS, ...opts };
  let samples: { t: number; top: number }[] = [];
  let last: number | null = null;
  let atEnd = false;
  let lastSlam = -Infinity;

  const end = (top: number, max: number) => max > 0 && (top <= 0.5 || top >= max - 0.5);

  return {
    /**
     * A scroll event: where the thumb is now, how far down it can go, and
     * whether the scroll bar is being held.
     */
    scroll(t: number, top: number, max: number, held: boolean): boolean {
      const before = last;
      last = top;
      if (!held) {
        samples = [];
        atEnd = end(top, max);
        return false;
      }
      samples = samples.filter((s) => t - s.t <= o.window);
      // The first move of a drag started from where the thumb was resting, one frame ago.
      if (!samples.length && before !== null) samples.push({ t: t - FRAME, top: before });
      samples.push({ t, top });
      if (!end(top, max)) {
        atEnd = false;
        return false;
      }
      if (atEnd) return false;
      atEnd = true;
      // A fresh end reached: how far it came within the window, and its top speed on the way.
      const moved = Math.abs(top - samples[0].top);
      let fastest = 0;
      for (let k = 1; k < samples.length; k++) {
        fastest = Math.max(fastest, Math.abs(samples[k].top - samples[k - 1].top) / Math.max(samples[k].t - samples[k - 1].t, 4));
      }
      if (moved < Math.min(o.travel, max / 2) || fastest < o.speed) return false;
      if (t - lastSlam < o.gap) return false;
      lastSlam = t;
      return true;
    },
  };
}
