import type { KitType } from '../../../kits/meta';
import type { Canvas } from './PixelIcon';

/** The icons of the subjects in src/kits, drawn like the rest of the set (PixelIcon.tsx has the colours and the canvas). */

type Ramp = [light: string, mid: string, dark: string];
const BLUE: Ramp = ['l', 'b', 'B'];
const RED: Ramp = ['p', 'r', 'R'];
const GREEN: Ramp = ['e', 'g', 'G'];
const YELLOW: Ramp = ['u', 'y', 'Y'];
const PURPLE: Ramp = ['i', 'v', 'V'];

const grid = (c: Canvas) => {
  c.rect(1, 1, 14, 14, 'w');
  for (const v of [4, 11]) {
    c.vline(v, 1, 14, 'h');
    c.hline(1, 14, v, 'h');
  }
  c.vline(7, 1, 14, 'x');
  c.hline(1, 14, 8, 'x');
};

export const KIT_ICONS: Record<KitType, (c: Canvas) => void> = {
  inequality: (c) => {
    // A number line with an open dot and everything to its right shaded.
    c.stamp(['bb.....', '..bb...', '....bb.', '......b', '....bB.', '..bB...', 'bB.....'], 4, 1);
    c.hline(0, 15, 12, 'd');
    c.rect(6, 11, 15, 13, 'b');
    c.hline(6, 15, 13, 'B');
    c.ball(4, 12, YELLOW);
  },
  absValue: (c) => {
    // |x|
    c.box(1, 1, 3, 14, PURPLE);
    c.box(12, 1, 14, 14, PURPLE);
    c.stamp(['rr..rR', '.rrrR.', '..rR..', '.rrrR.', 'rr..rR'], 5, 5);
  },
  exponents: (c) => {
    // x to the power 2
    c.stamp(['bb...bB', '.bb.bB.', '..bbB..', '..bbB..', '.bb.bB.', 'bb...bB'], 1, 8);
    c.stamp(['.rrr.', 'rR.rR', '...rR', '..rR.', '.rR..', 'rrrrR'], 9, 1);
  },
  polynomials: (c) => {
    // The box method.
    c.box(1, 1, 8, 8, BLUE);
    c.box(10, 1, 14, 8, GREEN);
    c.box(1, 10, 8, 14, YELLOW);
    c.box(10, 10, 14, 14, RED);
  },
  expModels: (c) => {
    // A curve that takes off.
    grid(c);
    for (const [x, y] of [[1, 13], [2, 13], [3, 13], [4, 12], [5, 12], [6, 11], [7, 10], [8, 9], [9, 8], [10, 6], [11, 5], [12, 3], [12, 2], [13, 1]]) {
      c.px(x, y, 'g');
      if (y + 1 < 15) c.px(x, y + 1, 'G');
    }
  },
  complex: (c) => {
    // The letter i, out on its plane.
    grid(c);
    c.stamp(['.vV.', '.vV.', '....', 'vvV.', '.vV.', '.vV.', '.vV.', '.vV.', 'vvvV'], 6, 3);
  },
};
