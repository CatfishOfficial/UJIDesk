import { useEffect, useRef, useState } from 'react';
import { pixelRects, type Palette } from './pixel';
import { reducedMotion } from '../state/motion';

/**
 * The Black Hole Fish, which is not a fish any more: a black hole with a
 * glowing disk round it. The back of the disk is bent up over the top by its
 * gravity (the thick arc), the front crosses in front of the hole, and the side
 * spinning towards you is brighter. Bright streaks run round the disk.
 *
 * Regions on the 20×15 sprite grid: v the hole, L the bent ring,
 * B the back of the disk, F the front.
 */
const MASK = [
  '....................',
  '........LLLL........',
  '......LLLLLLLL......',
  '.....LLvvvvvvLL.....',
  '....LLvvvvvvvvLL....',
  '....LvvvvvvvvvvL....',
  '.BBBLvvvvvvvvvvLBBB.',
  'FFFFFFFFFFFFFFFFFFFF',
  '..FFFFFFFFFFFFFFFF..',
  '....LvvvvvvvvvvL....',
  '....LLvvvvvvvvLL....',
  '.....LLvvvvvvLL.....',
  '.......LLLLLL.......',
  '....................',
  '....................',
];

/** Coolest to hottest. */
const HEAT = ['D', 'R', 'O', 'Y', 'W'];

/** One picture of it, with the streaks `phase` radians round. */
export function blackHoleGrid(phase: number): string[] {
  return MASK.map((row, y) =>
    [...row]
      .map((m, x) => {
        if (m === '.' || m === 'v') return m;
        const dx = x + 0.5 - 10;
        const dy = y + 0.5 - 7;
        // How hot: the top of the ring and the middle of the disk most of all.
        let h: number;
        if (m === 'L') h = dy < 0 ? (y === 1 || (y === 2 && Math.abs(dx) < 3) ? 0.5 : 0.75) : 0.35;
        else h = 1 - Math.abs(dx) / 10 - (m === 'B' ? 0.25 : 0) - (y === 8 ? 0.1 : 0);
        // The left side spins towards you, so it's brighter.
        h += 0.3 * (dx < 0 ? 1 : -1) * Math.min(1, Math.abs(dx) / 3);
        // Streaks: the front runs one way, the back the other.
        h += 0.16 * Math.sin(x * 0.9 + y - (m === 'F' ? phase : -phase));
        return HEAT[Math.max(0, Math.min(4, Math.round(h * 4)))];
      })
      .join(''),
  );
}

/** One turn of the streaks. */
export const BLACKHOLE_FRAMES = Array.from({ length: 8 }, (_, i) => blackHoleGrid((i / 8) * Math.PI * 2));
const FRAME_MS = 140;

export function BlackHoleArt({ palette, frame = 0 }: { palette: Palette; frame?: number }) {
  const n = BLACKHOLE_FRAMES.length;
  return <g shapeRendering="crispEdges">{pixelRects(BLACKHOLE_FRAMES[((Math.floor(frame) % n) + n) % n], palette, 0, 0, 'bh')}</g>;
}

/** The disk going round (faster with a bigger `speed`). Holds still with reduced motion. */
export function BlackHoleSpin({ palette, speed = 1 }: { palette: Palette; speed?: number }) {
  const [frame, setFrame] = useState(0);
  const speedRef = useRef(speed);
  speedRef.current = speed;
  useEffect(() => {
    if (reducedMotion()) return;
    let raf = 0;
    let last = -1;
    let at = 0;
    const tick = (t: number) => {
      // Frame times can start a little before now, so count from the first one.
      if (last >= 0) at += (Math.max(0, t - last) / FRAME_MS) * speedRef.current;
      last = t;
      setFrame(Math.floor(at) % BLACKHOLE_FRAMES.length);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);
  return <BlackHoleArt palette={palette} frame={frame} />;
}
