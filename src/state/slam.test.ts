import { describe, expect, it } from 'vitest';
import { createSlamDetector } from './slam';

const MAX = 1000;

/** Scrolls from one spot to another in frames of 16 ms; returns how many slams it saw. */
function glide(d: ReturnType<typeof createSlamDetector>, t0: number, from: number, to: number, frames: number) {
  let n = 0;
  for (let k = 1; k <= frames; k++) if (d.scroll(t0 + k * 16, from + ((to - from) * k) / frames, MAX)) n++;
  return n;
}

describe('slamming a scroll area', () => {
  it('counts a fast scroll into the bottom, and into the top', () => {
    const d = createSlamDetector();
    expect(glide(d, 0, 400, MAX, 6)).toBe(1);
    expect(glide(d, 1000, MAX, 0, 8)).toBe(1);
  });

  it('ignores a slow scroll to the end', () => {
    const d = createSlamDetector();
    expect(glide(d, 0, 800, MAX, 30)).toBe(0);
  });

  it('counts once while it stays at the end', () => {
    const d = createSlamDetector();
    expect(glide(d, 0, 400, MAX, 6)).toBe(1);
    for (let k = 0; k < 5; k++) expect(d.scroll(200 + k * 16, MAX, MAX)).toBe(false);
  });

  it('needs a little time between slams', () => {
    const d = createSlamDetector();
    expect(glide(d, 0, 500, MAX, 4)).toBe(1);
    // Off the end and straight back, within the gap.
    expect(d.scroll(80, 900, MAX)).toBe(false);
    expect(d.scroll(96, MAX, MAX)).toBe(false);
  });

  it('ignores an area that can’t scroll', () => {
    const d = createSlamDetector();
    expect(d.scroll(16, 0, 0)).toBe(false);
    expect(d.wheel(32, -900, 0, 0)).toBe(false);
  });

  it('counts a hard wheel spin against the end it’s at, once per spin', () => {
    const d = createSlamDetector();
    expect(d.wheel(0, 120, MAX, MAX)).toBe(false);
    expect(d.wheel(30, 120, MAX, MAX)).toBe(false);
    expect(d.wheel(60, 150, MAX, MAX)).toBe(true);
    // Still spinning: the same slam.
    expect(d.wheel(90, 200, MAX, MAX)).toBe(false);
    expect(d.wheel(120, 200, MAX, MAX)).toBe(false);
    // A pause, then another hard spin.
    expect(d.wheel(600, 200, MAX, MAX)).toBe(false);
    expect(d.wheel(620, 200, MAX, MAX)).toBe(true);
  });

  it('ignores the wheel when it scrolls away from the end, or gently against it', () => {
    const d = createSlamDetector();
    expect(d.wheel(0, -400, MAX, MAX)).toBe(false);
    expect(d.wheel(400, 100, MAX, MAX)).toBe(false);
    expect(d.wheel(1000, 100, 500, MAX)).toBe(false);
  });
});
