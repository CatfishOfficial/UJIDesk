import { describe, expect, it } from 'vitest';

(globalThis as { window?: unknown }).window ??= { innerWidth: 1280, innerHeight: 800, setTimeout, clearTimeout };
const { spiralFrames } = await import('./blackHole');

const move = (k: Keyframe) => (String(k.transform).match(/translate\((-?[\d.]+)px, (-?[\d.]+)px\)/) ?? []).slice(1).map(Number);

describe('the Black Hole Fish eating the desk', () => {
  it('spirals each window from where it is into the bowl', () => {
    const frames = spiralFrames(300, -120);
    expect(move(frames[0])).toEqual([0, 0]);
    expect(frames[0].opacity).toBe(1);
    expect(move(frames[frames.length - 1])).toEqual([300, -120]);
    expect(frames[frames.length - 1].opacity).toBe(0);
    expect(String(frames[frames.length - 1].transform)).toContain('scale(0.020)');
  });

  it('curves on the way in instead of going straight', () => {
    const frames = spiralFrames(300, 0);
    // Halfway, a straight line would still be on y = 0.
    const [, y] = move(frames[4]);
    expect(Math.abs(y)).toBeGreaterThan(20);
  });
});
