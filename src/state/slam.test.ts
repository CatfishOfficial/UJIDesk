import { describe, expect, it } from 'vitest';
import { createSlamDetector } from './slam';

/** How far the thumb can travel down its track, in pixels. */
const MAX = 400;

/** Moves the thumb from one spot to another in frames of 16 ms; returns how many slams it saw. */
function drag(d: ReturnType<typeof createSlamDetector>, t0: number, from: number, to: number, frames: number, held = true) {
  let n = 0;
  for (let k = 1; k <= frames; k++) if (d.scroll(t0 + k * 16, from + ((to - from) * k) / frames, MAX, held)) n++;
  return n;
}

describe('slamming a scroll bar', () => {
  it('counts the thumb yanked into the bottom, and into the top', () => {
    const d = createSlamDetector();
    expect(drag(d, 0, 150, MAX, 3)).toBe(1);
    expect(drag(d, 1000, MAX, 0, 5)).toBe(1);
  });

  it('ignores a normal drag to the end', () => {
    const d = createSlamDetector();
    // 250 px in a third of a second: brisk, but not a slam.
    expect(drag(d, 0, 150, MAX, 20)).toBe(0);
  });

  it('ignores a quick flick from just short of the end', () => {
    const d = createSlamDetector();
    d.scroll(0, MAX - 50, MAX, false);
    expect(d.scroll(1000, MAX, MAX, true)).toBe(false);
    expect(drag(d, 2000, MAX, MAX - 60, 1)).toBe(0);
    expect(drag(d, 3000, MAX - 60, MAX, 1)).toBe(0);
  });

  it('only counts while the scroll bar is held (not the wheel, a trackpad or touch)', () => {
    const d = createSlamDetector();
    expect(drag(d, 0, 0, MAX, 3, false)).toBe(0);
    expect(drag(d, 1000, MAX, 0, 3, false)).toBe(0);
  });

  it('doesn’t count grabbing the thumb where it already sits at the end', () => {
    const d = createSlamDetector();
    expect(drag(d, 0, 0, MAX, 3, false)).toBe(0);
    for (let k = 0; k < 5; k++) expect(d.scroll(500 + k * 16, MAX, MAX, true)).toBe(false);
  });

  it('counts once while it stays at the end', () => {
    const d = createSlamDetector();
    expect(drag(d, 0, 100, MAX, 4)).toBe(1);
    for (let k = 0; k < 5; k++) expect(d.scroll(200 + k * 16, MAX, MAX, true)).toBe(false);
  });

  it('needs a little time between slams', () => {
    const d = createSlamDetector();
    expect(drag(d, 0, 100, MAX, 4)).toBe(1);
    // Off the end and straight back hard, within the gap.
    expect(d.scroll(100, 100, MAX, true)).toBe(false);
    expect(d.scroll(116, MAX, MAX, true)).toBe(false);
  });

  it('counts on a short page, where the thumb has little room', () => {
    const d = createSlamDetector();
    d.scroll(0, 0, 80, false);
    expect(d.scroll(1000, 70, 80, true)).toBe(false);
    expect(d.scroll(1016, 80, 80, true)).toBe(true);
  });

  it('ignores an area that can’t scroll', () => {
    const d = createSlamDetector();
    expect(d.scroll(16, 0, 0, true)).toBe(false);
    expect(d.scroll(32, 0, 0, true)).toBe(false);
  });
});
