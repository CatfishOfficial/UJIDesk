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
  functions: (c) => {
    // A machine: something in the top, something out of the side.
    c.box(3, 5, 12, 13, PURPLE);
    c.rect(5, 2, 10, 4, 'm');
    c.hline(5, 10, 2, 'n');
    c.ball(7, 9, YELLOW);
    c.hline(12, 15, 10, 'r');
    c.px(14, 9, 'r');
    c.px(14, 11, 'r');
  },
  logs: (c) => {
    // A log, sawn at one end.
    c.box(2, 5, 13, 12, ['c', 't', 'T']);
    c.disc(3.5, 8.5, 3.6, 'c');
    c.disc(3.5, 8.5, 2, 't');
    c.px(3, 8, 'c');
    c.hline(8, 11, 7, 'T');
    c.hline(9, 12, 10, 'T');
  },
  transforms: (c) => {
    // A shape and where it slid to.
    c.stamp(['x.....', 'xx....', 'x.x...', 'x..x..', 'x...x.', 'xxxxxx'], 1, 9);
    c.stamp(['b.....', 'bb....', 'bbb...', 'bbbb..', 'bbbbb.', 'BBBBBB'], 9, 1);
    c.line(5, 7, 8, 4, 'r');
    c.px(8, 6, 'r');
    c.px(6, 4, 'r');
  },
  matrices: (c) => {
    // Numbers between tall brackets.
    c.box(1, 1, 2, 14, ['m', 'd', 'D']);
    c.px(3, 1, 'd');
    c.px(3, 14, 'D');
    c.box(13, 1, 14, 14, ['m', 'd', 'D']);
    c.px(12, 1, 'd');
    c.px(12, 14, 'D');
    c.box(5, 3, 7, 6, BLUE);
    c.box(9, 3, 11, 6, RED);
    c.box(5, 9, 7, 12, GREEN);
    c.box(9, 9, 11, 12, YELLOW);
  },
  unitCircle: (c) => {
    // A circle with one spoke.
    c.disc(7.5, 7.5, 7, 'l');
    c.disc(7.5, 7.5, 5.6, 'w');
    c.hline(1, 14, 8, 'x');
    c.vline(7, 1, 14, 'x');
    c.line(7, 8, 12, 3, 'r');
    c.ball(12, 3, RED);
  },
};
