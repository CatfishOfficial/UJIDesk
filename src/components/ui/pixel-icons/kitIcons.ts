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
  anyTriangle: (c) => {
    // A lopsided triangle with one corner marked.
    const top = 2;
    for (let y = top; y <= 13; y++) {
      const t = (y - top) / 11;
      const [a, b] = [Math.round(10 - 9 * t), Math.round(10 + 4 * t)];
      c.hline(a, b, y, 'v');
      c.px(a, y, 'i');
      c.px(b, y, 'V');
    }
    c.hline(1, 14, 13, 'V');
    c.rect(3, 11, 5, 12, 'y');
    c.px(5, 11, 'Y');
  },
  lawSines: (c) => {
    // A side and the angle across from it, matched by color.
    for (let y = 2; y <= 13; y++) { const t = (y - 2) / 11; c.hline(Math.round(5 - 4 * t), Math.round(5 + 9 * t), y, 'l'); }
    c.line(5, 2, 14, 13, 'r');
    c.line(6, 2, 14, 12, 'r');
    c.rect(1, 11, 4, 13, 'r');
    c.px(4, 11, 'R');
    c.line(5, 2, 1, 13, 'B');
    c.hline(5, 14, 13, 'B');
  },
  lawCosines: (c) => {
    // Two sides and the angle between them; the third is dashed.
    for (let y = 2; y <= 13; y++) { const t = (y - 2) / 11; c.hline(Math.round(5 - 4 * t), Math.round(5 + 9 * t), y, 'e'); }
    for (let k = 0; k <= 9; k += 3) c.line(5 + k, 2 + Math.round((k * 11) / 9), 6 + k, 3 + Math.round((k * 11) / 9), 'G');
    c.line(5, 2, 1, 13, 'g');
    c.line(6, 2, 2, 13, 'g');
    c.rect(1, 12, 14, 13, 'g');
    c.hline(1, 14, 13, 'G');
    c.rect(3, 9, 5, 11, 'y');
    c.px(5, 9, '.');
    c.px(5, 9, 'e');
  },
  triArea: (c) => {
    // A triangle filled with unit squares.
    for (let y = 2; y <= 13; y++) { const t = (y - 2) / 11; for (let x = Math.round(8 - 7 * t); x <= Math.round(8 + 6 * t); x++) c.px(x, y, (Math.floor(x / 3) + Math.floor(y / 3)) % 2 ? 'y' : 'u'); }
    c.line(8, 2, 1, 13, 'Y');
    c.line(8, 2, 14, 13, 'Y');
    c.hline(1, 14, 13, 'Y');
  },
  trigRatios: (c) => {
    // One side over another.
    for (let y = 3; y <= 13; y++) c.hline(1, Math.round((y - 3) * 0.75) + 1, y, 'l');
    c.vline(1, 3, 13, 'r');
    c.vline(2, 4, 12, 'r');
    c.line(1, 3, 9, 13, 'B');
    c.hline(1, 9, 13, 'g');
    c.rect(11, 3, 14, 6, 'r');
    c.hline(10, 15, 8, 'd');
    c.rect(11, 10, 14, 13, 'B');
  },
  sightings: (c) => {
    // A line of sight up to the top of a tree.
    c.hline(0, 15, 14, 'G');
    c.disc(11.5, 5, 3.2, 'g');
    c.disc(10.8, 4.2, 1.6, 'e');
    c.rect(11, 8, 12, 13, 't');
    c.vline(12, 8, 13, 'T');
    for (const [x, y] of [[4, 9], [5, 8], [7, 6], [8, 5]]) c.px(x, y, 'r');
    c.ball(2, 9, YELLOW);
    c.rect(2, 11, 3, 13, 'b');
  },
  specialRight: (c) => {
    // A set square with its window.
    for (let y = 1; y <= 14; y++) c.hline(2, 1 + y, y, y === 14 ? 'Y' : 'y');
    c.vline(2, 1, 14, 'u');
    for (let y = 1; y <= 14; y++) c.px(1 + y, y, 'Y');
    for (let y = 8; y <= 11; y++) c.hline(5, y - 2, y, 'w');
  },
  similar: (c) => {
    // The same triangle, small and big.
    for (let y = 0; y <= 4; y++) c.hline(3 - Math.floor(y / 2), 3 + Math.ceil(y / 2), 9 + y, y === 4 ? 'R' : 'r');
    for (let y = 0; y <= 10; y++) c.hline(11 - Math.floor(y / 2.6), 11 + Math.floor(y / 2.6), 3 + y, y === 10 ? 'B' : 'b');
    c.px(11, 4, 'l');
    c.px(10, 6, 'l');
    c.px(3, 10, 'p');
  },
  circles: (c) => {
    // A pie with one slice pulled out.
    c.disc(7, 8.5, 6.4, 'b');
    c.disc(6.5, 8, 5.2, 'l');
    c.rect(8, 1, 15, 8, '.');
    for (let y = 1; y <= 6; y++) c.hline(9, 14 - Math.max(0, 3 - y), y, y === 6 ? 'R' : 'r');
    c.hline(9, 10, 1, 'p');
    c.vline(9, 1, 5, 'p');
  },
  solids: (c) => {
    // A cube with a ball sitting in front.
    c.stamp(['..eeeeeee', '.eeeeeeeG', 'ggggggGGG', 'ggggggGGG', 'ggggggGGG', 'ggggggGGG', 'ggggggGG.', 'ggggggG..'], 1, 2);
    c.ball(11, 10, YELLOW);
    c.disc(11, 11, 3, 'y');
    c.px(10, 9, 'u');
    c.px(9, 10, 'u');
    c.hline(10, 12, 14, 'Y');
    c.px(13, 13, 'Y');
  },
  distance: (c) => {
    // Two pins on a grid and the line between.
    grid(c);
    c.line(4, 12, 12, 4, 'r');
    c.ball(3, 12, BLUE);
    c.ball(12, 3, BLUE);
    c.px(8, 8, 'y');
    c.px(7, 8, 'y');
    c.px(8, 7, 'y');
    c.px(7, 7, 'Y');
  },
  angles: (c) => {
    // Two parallel lines, one crossing them, and an angle at each.
    c.rect(7, 2, 10, 4, 'y');
    c.rect(4, 8, 7, 10, 'y');
    c.px(10, 2, '.');
    c.px(7, 8, '.');
    for (const y of [5, 11]) {
      c.hline(1, 14, y, 'b');
      c.hline(1, 14, y + 1, 'B');
    }
    c.line(9, 1, 3, 14, 'r');
    c.line(10, 1, 4, 14, 'R');
  },
  numbers: (c) => {
    // A pizza with one slice pulled out.
    c.stamp(['....yyyy....', '..yyyyyyyy..', '.yyyyyyyyyy.', '.yyyyyyyyyy.', 'yyyyyyyyyyyy', 'yyyyyyyyyyyy', 'yyyyyyyyyyyy', 'yyyyyyyyyyyy', '.yyyyyyyyyy.', '.yyyyyyyyyy.', '..yyyyyyyy..', '....yyyy....'], 1, 3);
    c.rect(7, 2, 13, 8, '.');
    c.stamp(['yyyy..', 'yyyyy.', 'yyyyyy', 'yyyyyy', 'yyyyyy'], 9, 1);
    for (const [x, y] of [[4, 6], [3, 10], [7, 11], [11, 4], [10, 11]]) { c.rect(x, y, x + 1, y + 1, 'r'); c.px(x + 1, y + 1, 'R'); }
    c.hline(5, 8, 14, 'Y');
    c.hline(9, 14, 5, 'Y');
  },
  percent: (c) => {
    // A price tag with a percent sign.
    c.stamp(['....yyyyyy', '...yyyyyyy', '..yyyyyyyy', '.yyyyyyyyy', '.yyyyyyyyy', '..yyyyyyyy', '...yyyyyyy', '....yyyyyy'], 3, 4);
    c.hline(7, 12, 4, 'u');
    c.hline(7, 12, 11, 'Y');
    c.vline(12, 5, 11, 'Y');
    c.rect(4, 7, 5, 8, 'w');
    c.rect(7, 6, 8, 7, 'r');
    c.rect(10, 9, 11, 10, 'r');
    c.line(8, 10, 11, 6, 'R');
  },
  spread: (c) => {
    // A box plot.
    c.hline(1, 14, 7, 'd');
    c.vline(1, 5, 9, 'd');
    c.vline(14, 5, 9, 'd');
    c.box(4, 3, 11, 11, BLUE);
    c.vline(7, 3, 11, 'g');
    c.vline(8, 3, 11, 'G');
    c.px(13, 13, 'r');
    c.px(14, 13, 'R');
  },
  counting: (c) => {
    // Three slots with a number dial in each.
    c.box(0, 3, 15, 12, ['m', 'd', 'D']);
    for (const x of [2, 6, 10]) {
      c.rect(x, 4, x + 3, 11, 'w');
      c.hline(x, x + 3, 4, 's');
      c.hline(x, x + 3, 11, 's');
    }
    c.stamp(['.r', 'rr', '.r', '.r'], 2, 6);
    c.stamp(['bbb', '..b', 'bb.', 'bbb'], 6, 6);
    c.stamp(['ggg', '.gg', '..g', 'ggg'], 10, 6);
    c.vline(5, 4, 11, 'x');
    c.vline(9, 4, 11, 'x');
  },
  probability: (c) => {
    // A die.
    c.box(2, 2, 13, 13, ['W', 'w', 's']);
    c.vline(13, 3, 13, 's');
    for (const [x, y] of [[4, 4], [10, 4], [7, 7], [4, 10], [10, 10]]) {
      c.rect(x, y, x + 1, y + 1, 'r');
      c.px(x + 1, y + 1, 'R');
    }
  },
  distributions: (c) => {
    // A bell curve, filled in.
    const h = [1, 1, 2, 4, 7, 10, 12, 12, 10, 7, 4, 2, 1, 1];
    h.forEach((v, k) => {
      c.vline(1 + k, 14 - v, 14, k > 8 ? 'r' : 'l');
      c.px(1 + k, 14 - v, k > 8 ? 'R' : 'b');
    });
    c.hline(0, 15, 14, 'd');
  },
  conics: (c) => {
    // An ellipse with its two foci.
    for (const [x0, x1, y] of [[5, 10, 3], [3, 4, 4], [11, 12, 4], [5, 10, 12], [3, 4, 11], [11, 12, 11]]) c.hline(x0, x1, y, 'B');
    for (const [x, y0, y1] of [[2, 5, 6], [1, 7, 8], [2, 9, 10], [13, 5, 6], [14, 7, 8], [13, 9, 10]]) c.vline(x, y0, y1, 'B');
    c.rect(5, 4, 10, 11, 'l');
    c.rect(3, 5, 12, 10, 'l');
    c.rect(2, 7, 13, 8, 'l');
    c.hline(5, 10, 4, 'W');
    c.rect(4, 7, 5, 8, 'r');
    c.rect(10, 7, 11, 8, 'r');
    c.px(5, 8, 'R');
    c.px(11, 8, 'R');
  },
  rational: (c) => {
    // One over x.
    c.stamp(['.bb.', 'bbb.', '.bb.', '.bb.', 'bbbb'], 6, 1);
    c.hline(2, 13, 7, 'd');
    c.hline(2, 13, 8, 'D');
    c.stamp(['rr..rr', '.rrrr.', '..rr..', '.rrrr.', 'rr..rr'], 5, 10);
    c.px(5, 14, 'R');
    c.px(10, 14, 'R');
  },
  literal: (c) => {
    // Two letter tiles swapping places.
    c.box(1, 6, 7, 13, YELLOW);
    c.stamp(['.r.', 'r.r', 'rrr', 'r.r'], 3, 8);
    c.box(9, 6, 15, 13, BLUE);
    c.stamp(['WW.', 'WWW', 'W.W', 'WWW'], 11, 8);
    c.hline(4, 11, 2, 'd');
    c.vline(3, 3, 4, 'd');
    c.vline(12, 3, 4, 'd');
    c.px(11, 3, 'd');
    c.px(13, 3, 'd');
  },
  nonlinear: (c) => {
    // A parabola and a line crossing.
    const y = [1, 4, 7, 9, 11, 12, 13, 13, 12, 11, 9, 7, 4, 1];
    y.forEach((v, k) => { c.px(1 + k, v, 'b'); if (k && Math.abs(v - y[k - 1]) > 1) c.vline(1 + k, Math.min(v, y[k - 1]) + 1, Math.max(v, y[k - 1]), 'b'); });
    c.line(0, 13, 15, 4, 'r');
    c.rect(3, 10, 4, 11, 'g');
    c.rect(11, 6, 12, 7, 'g');
    c.px(4, 11, 'G');
    c.px(12, 7, 'G');
  },
  vectors: (c) => {
    // Two arrows tip to tail, and the total.
    c.line(2, 13, 6, 5, 'b');
    c.line(3, 13, 7, 5, 'b');
    c.line(7, 5, 12, 3, 'r');
    c.line(7, 4, 12, 2, 'r');
    c.stamp(['rr..', '.rrr', '.rR.', 'rR..'], 11, 1);
    c.line(3, 14, 11, 7, 'g');
    c.line(4, 14, 12, 7, 'g');
    c.stamp(['gggg', '.ggG', '..gG', '...G'], 11, 6);
    c.rect(1, 13, 3, 15, 'd');
  },
  sigfigs: (c) => {
    // A ruler with a marked reading.
    c.box(0, 7, 15, 13, YELLOW);
    for (const x of [2, 5, 8, 11, 14]) c.vline(x, 8, 10, 'Y');
    for (const x of [3, 4, 6, 7, 9, 10, 12, 13]) c.px(x, 8, 'Y');
    c.stamp(['rrrrr', '.rrR.', '..R..'], 7, 3);
    c.vline(9, 6, 12, 'r');
  },
  electrostatics: (c) => {
    // A plus and a minus with a spark between.
    for (const [x, m, d] of [[4, 'r', 'R'], [12, 'b', 'B']] as const) {
      c.rect(x - 2, 5, x + 2, 11, m);
      c.rect(x - 3, 6, x + 3, 10, m);
      c.hline(x - 2, x + 2, 11, d);
      c.vline(x + 3, 7, 10, d);
    }
    c.hline(3, 5, 8, 'W');
    c.vline(4, 7, 9, 'W');
    c.hline(11, 13, 8, 'W');
    c.stamp(['.yy', 'yy.', '.yY', 'yY.'], 7, 1);
    c.stamp(['.yy', 'yy.', '.yY', 'yY.'], 7, 12);
  },
  capacitors: (c) => {
    // Two plates in a wire.
    c.hline(0, 5, 7, 'd');
    c.hline(0, 5, 8, 'D');
    c.hline(10, 15, 7, 'd');
    c.hline(10, 15, 8, 'D');
    c.box(4, 2, 6, 13, RED);
    c.box(9, 2, 11, 13, BLUE);
  },
  circuits: (c) => {
    // A loop with a resistor on top and a battery below.
    c.hline(1, 3, 4, 'd');
    c.hline(12, 14, 4, 'd');
    c.vline(1, 4, 12, 'd');
    c.vline(14, 4, 12, 'd');
    c.stamp(['.r...r...', 'r.r.r.r.r', '...r...r.'], 3, 3);
    c.hline(1, 5, 12, 'd');
    c.hline(10, 14, 12, 'd');
    c.box(5, 10, 10, 14, GREEN);
    c.vline(9, 10, 14, 'Y');
    c.vline(10, 11, 13, 'y');
  },
  rc: (c) => {
    // A filling curve over a capacitor's two plates.
    c.vline(1, 1, 14, 'd');
    c.hline(1, 14, 14, 'd');
    [12, 9, 7, 5, 4, 4, 3, 3, 2, 2, 2, 2].forEach((y, k) => {
      c.vline(2 + k, y, 13, 'l');
      c.px(2 + k, y, 'b');
      c.px(2 + k, y + 1, 'B');
    });
  },
  magnetism: (c) => {
    // A horseshoe magnet.
    c.rect(2, 3, 5, 10, 'r');
    c.rect(10, 3, 13, 10, 'b');
    c.rect(3, 9, 12, 13, 'r');
    c.rect(8, 9, 12, 13, 'b');
    c.rect(6, 3, 9, 9, '.');
    c.rect(2, 3, 5, 5, 'W');
    c.rect(10, 3, 13, 5, 'W');
    c.hline(4, 7, 13, 'R');
    c.hline(8, 11, 13, 'B');
    c.vline(2, 6, 10, 'p');
    c.vline(13, 6, 10, 'B');
  },
  induction: (c) => {
    // A coil with a magnet going in.
    for (const x of [7, 10, 13]) {
      c.vline(x, 3, 12, 'o');
      c.px(x + 1, 2, 'o');
      c.px(x + 1, 13, 'O');
    }
    c.box(0, 6, 4, 9, RED);
    c.rect(5, 6, 9, 9, 'b');
    c.hline(5, 9, 9, 'B');
    c.vline(7, 6, 9, 'o');
  },
  waves: (c) => {
    // One travelling wave.
    const y = [8, 6, 4, 3, 3, 4, 6, 8, 9, 11, 12, 12, 11, 9, 8, 6];
    c.hline(0, 15, 8, 'h');
    y.forEach((v, k) => {
      c.px(k, v, 'b');
      c.px(k, v + 1, 'B');
      const p = y[k - 1];
      if (k && Math.abs(v - p) > 1) c.vline(k, Math.min(v, p) + 1, Math.max(v, p), 'b');
    });
  },
  sound: (c) => {
    // A speaker with two waves.
    c.rect(1, 6, 3, 9, 'D');
    c.stamp(['..d', '.dd', 'ddd', 'ddd', 'ddd', 'ddd', 'ddd', 'ddd', '.dd', '..d'], 3, 3);
    c.vline(5, 3, 12, 'D');
    c.stamp(['r..', '.r.', '.r.', '.r.', '.r.', 'r..'], 8, 5);
    c.stamp(['r...', '.r..', '..r.', '..r.', '..r.', '..r.', '..r.', '..r.', '.r..', 'r...'], 11, 3);
  },
  optics: (c) => {
    // A lens with rays coming to a point.
    c.stamp(['..b..', '.bll.', '.bll.', 'bllll', 'bllll', 'bllll', 'bllll', '.bll.', '.bll.', '..b..'], 5, 3);
    c.hline(0, 6, 5, 'r');
    c.hline(0, 6, 10, 'r');
    c.line(8, 5, 14, 8, 'r');
    c.line(8, 10, 14, 8, 'r');
    c.rect(13, 7, 14, 8, 'y');
  },
  interference: (c) => {
    // Light and dark bands with two slits.
    c.rect(0, 1, 15, 9, 'K');
    for (const [x, a] of [[7, 'y'], [8, 'y'], [3, 'Y'], [4, 'Y'], [11, 'Y'], [12, 'Y'], [0, 'O'], [15, 'O']] as const) c.vline(x, 1, 9, a);
    c.rect(0, 12, 15, 13, 'd');
    c.rect(5, 12, 6, 13, 'y');
    c.rect(9, 12, 10, 13, 'y');
  },
  heat: (c) => {
    // A flame.
    c.stamp(['.....r....', '.....rr...', '....rrr...', '...rrOrr..', '.r.rrOOrr.', '.rrrOOOrr.', 'rrrOOyOOrr', 'rrOOyyOOrr', 'rrOOyyyOrr', 'rrOyyWyOrr', '.rOyyWyOr.', '..rOyyOr..', '...rrrr...'], 3, 1);
  },
  thermo: (c) => {
    // A piston on a hot gas.
    c.vline(2, 3, 13, 'D');
    c.vline(13, 3, 13, 'D');
    c.hline(2, 13, 14, 'D');
    c.rect(3, 8, 12, 13, 'R');
    c.rect(3, 6, 12, 7, 'd');
    c.rect(7, 0, 8, 5, 'd');
    c.px(5, 10, 'y');
    c.px(9, 9, 'y');
    c.px(11, 12, 'y');
    c.px(7, 12, 'y');
  },
  modern: (c) => {
    // An atom: two orbits, a nucleus, an electron.
    c.stamp(['....bbbbbb....', '..bb......bb..', '.b..........b.', 'b............b', 'b............b', '.b..........b.', '..bb......bb..', '....bbbbbb....'], 1, 4);
    c.stamp(['..pppp..', '.p....p.', 'p......p', 'p......p', 'p......p', 'p......p', 'p......p', 'p......p', 'p......p', 'p......p', 'p......p', 'p......p', '.p....p.', '..pppp..'], 4, 1);
    c.rect(7, 7, 8, 8, 'r');
    c.rect(12, 5, 13, 6, 'y');
  },
  moles: (c) => {
    // A flask heaped with little balls.
    c.stamp(['..dd..', '..dd..', '..dd..', '.d..d.', 'd....d', 'd....d', 'd....d', '.dddd.'], 1, 1);
    c.ball(4, 7, RED);
    c.ball(11, 12, BLUE);
    c.ball(6, 12, YELLOW);
    c.ball(11, 6, GREEN);
  },
  composition: (c) => {
    // A pie with three slices.
    c.stamp(['....bbbb....', '..bbbbbrrr..', '.bbbbbbrrrr.', '.bbbbbbrrrr.', 'bbbbbbbrrrrr', 'bbbbbbbrrrrr', 'bbbbbbbyyyyy', 'bbbbbbyyyyyy', '.bbbbyyyyyy.', '.bbbyyyyyyy.', '..byyyyyyy..', '....yyyy....'], 2, 2);
  },
  balance: (c) => {
    // A pair of scales, level.
    c.vline(7, 2, 13, 'd');
    c.vline(8, 2, 13, 'd');
    c.hline(4, 11, 14, 'D');
    c.hline(1, 14, 4, 'd');
    c.vline(1, 5, 8, 's');
    c.vline(4, 5, 8, 's');
    c.vline(11, 5, 8, 's');
    c.vline(14, 5, 8, 's');
    c.hline(0, 5, 9, 'y');
    c.hline(1, 4, 10, 'Y');
    c.hline(10, 15, 9, 'y');
    c.hline(11, 14, 10, 'Y');
    c.rect(2, 7, 3, 8, 'r');
    c.rect(12, 7, 13, 8, 'b');
  },
  stoich: (c) => {
    // Two things in, one thing out.
    c.ball(2, 4, RED);
    c.ball(2, 11, BLUE);
    c.hline(6, 9, 7, 'd');
    c.hline(6, 9, 8, 'd');
    c.line(8, 5, 10, 7, 'd');
    c.line(8, 10, 10, 8, 'd');
    c.ball(13, 6, RED);
    c.ball(13, 9, BLUE);
  },
  gases: (c) => {
    // A balloon with dots of gas in it.
    c.stamp(['..rrrrr..', '.rrrrrrr.', 'rrWrrrrrr', 'rWrrrrrrr', 'rrrrrrrrr', 'rrrrrrrrR', 'rrrrrrrrR', '.rrrrrrR.', '..rrrrR..', '...rrR...', '....R....', '...RRR...'], 3, 0);
    for (const [x, y] of [[7, 4], [9, 6], [6, 7], [10, 3], [8, 8]] as const) c.px(x, y, 'y');
    c.line(7, 12, 8, 15, 'd');
  },
  solutions: (c) => {
    // A beaker, half full.
    c.vline(3, 1, 13, 'd');
    c.vline(12, 1, 13, 'd');
    c.hline(4, 11, 14, 'd');
    c.px(2, 1, 'd');
    c.px(13, 1, 'd');
    c.rect(4, 7, 11, 13, 'b');
    c.hline(4, 11, 6, 'l');
    c.px(6, 9, 'W');
    c.px(9, 11, 'W');
    c.px(8, 8, 'W');
    c.hline(10, 11, 4, 's');
    c.hline(10, 11, 9, 'l');
  },
  thermochem: (c) => {
    // Up over a hill, down to lower ground, with a spark at the top.
    c.hline(0, 3, 9, 'b');
    c.line(4, 8, 6, 4, 'b');
    c.hline(7, 8, 3, 'b');
    c.line(9, 4, 11, 12, 'b');
    c.hline(12, 15, 13, 'b');
    c.stamp(['..y..', '.yOy.', 'yOrOy'], 5, 0);
    c.vline(14, 5, 11, 'r');
    c.px(13, 10, 'r');
    c.px(15, 10, 'r');
  },
  acids: (c) => {
    // A strip of indicator paper dipped in colour.
    c.rect(2, 1, 5, 14, 'W');
    c.rect(2, 1, 5, 3, 'r');
    c.rect(2, 4, 5, 6, 'O');
    c.rect(2, 7, 5, 9, 'y');
    c.rect(2, 10, 5, 12, 'g');
    c.rect(2, 13, 5, 14, 'b');
    c.stamp(['...l...', '..lbl..', '..bbb..', '.bbbbb.', '.bWbbb.', 'bWbbbbb', 'bbbbbbb', 'bbbbbbB', '.bbbbB.', '..BBB..'], 8, 3);
  },
  equilibrium: (c) => {
    // Two arrows, one each way.
    c.hline(1, 13, 5, 'b');
    c.hline(1, 13, 6, 'b');
    c.line(10, 2, 13, 5, 'b');
    c.line(9, 2, 12, 5, 'b');
    c.hline(2, 14, 9, 'r');
    c.hline(2, 14, 10, 'r');
    c.line(2, 10, 5, 13, 'r');
    c.line(3, 10, 6, 13, 'r');
  },
  punnett: (c) => {
    // Four boxes, three of one colour.
    c.rect(4, 4, 14, 14, 'd');
    c.rect(5, 5, 8, 8, 'p');
    c.rect(10, 5, 13, 8, 'p');
    c.rect(5, 10, 8, 13, 'p');
    c.rect(10, 10, 13, 13, 'W');
    c.hline(5, 8, 5, 'P');
    c.hline(10, 13, 5, 'P');
    c.hline(5, 8, 10, 'P');
    c.stamp(['.p.', 'p.p', 'ppp'], 5, 0);
    c.stamp(['ww', '.w', 'ww'], 11, 0);
    c.stamp(['.p.', 'p.p', 'ppp'], 0, 5);
    c.stamp(['ww', '.w', 'ww'], 1, 10);
  },
  hardyWeinberg: (c) => {
    // Little people, two kinds.
    const who = (x: number, y: number, k: string) => { c.rect(x + 1, y, x + 2, y + 1, k); c.rect(x, y + 3, x + 3, y + 5, k); c.hline(x + 1, x + 2, y + 2, k); };
    who(1, 1, 'b');
    who(6, 1, 'b');
    who(11, 1, 'p');
    who(1, 9, 'p');
    who(6, 9, 'r');
    who(11, 9, 'b');
  },
  dna: (c) => {
    // The twisted ladder.
    const L = [3, 4, 6, 8, 10, 12, 12, 11, 9, 7, 5, 3, 3, 4, 6, 8];
    const R = [12, 11, 9, 7, 5, 3, 3, 4, 6, 8, 10, 12, 12, 11, 9, 7];
    for (const y of [0, 5, 6, 11, 12]) { const [a, b] = [Math.min(L[y], R[y]) + 1, Math.max(L[y], R[y]) - 1]; const m = Math.floor((a + b) / 2); c.hline(a, m, y, y % 2 ? 'y' : 'g'); c.hline(m + 1, b, y, y % 2 ? 'l' : 'O'); }
    L.forEach((x, y) => { c.px(x, y, 'b'); c.px(x + 1, y, 'b'); });
    R.forEach((x, y) => { c.px(x, y, 'r'); c.px(x - 1, y, 'r'); });
  },
  popGrowth: (c) => {
    // A rabbit.
    c.stamp(['.sw..sw.', '.sW..sW.', '.pW..pW.', '.pW..pW.', '.WWWWWW.', 'WWWWWWWW', 'WKWWWWKW', 'WKWWWWKW', 'pWWppWWp', 'sWWWWWWs', '.sWWWWs.', '.WWWWWW.', 'WWWWWWWW', 'WWWWWWWW', 'sWWWWWWs'], 4, 0);
    c.hline(3, 12, 15, 'g');
    c.px(2, 14, 'g');
    c.px(13, 14, 'g');
  },
  dating: (c) => {
    // A spiral fossil in a rock.
    c.stamp(['....oooooo....', '..oOOOOOOOOo..', '.oOyyyyyyyOOo.', 'oOyyoooooyyOOo', 'oOyooyyyooyyOo', 'oOyoyyyyyoyyOo', 'oOyoyyoyyoyyOo', 'oOyoyyoooyyyOo', 'oOyooyyyyyyOOo', 'oOyyoooyyyOOOo', '.oOyyyyyyOOOo.', '..oOOOOOOOOo..', '....oooooo....'], 1, 1);
  },
  limits: (c) => {
    // A curve heading for a hole it never fills.
    c.vline(2, 1, 14, 'd');
    c.hline(2, 15, 13, 'd');
    for (const [x, y] of [[3, 12], [4, 11], [5, 10], [6, 8], [7, 7], [12, 4], [13, 3], [14, 3]]) { c.px(x, y, 'b'); c.px(x, y + 1, 'B'); }
    c.rect(8, 4, 11, 7, 'r');
    c.rect(9, 5, 10, 6, 'w');
  },
  derivatives: (c) => {
    // A hill with a line touching it.
    c.line(1, 14, 4, 6, 'b');
    c.line(4, 6, 7, 4, 'b');
    c.line(7, 4, 10, 6, 'b');
    c.line(10, 6, 14, 14, 'b');
    c.line(0, 9, 9, 0, 'r');
    c.line(0, 10, 10, 0, 'r');
    c.rect(4, 4, 6, 6, 'y');
    c.px(5, 5, 'O');
  },
  integrals: (c) => {
    // The long S, over some filled-in area.
    c.rect(2, 11, 13, 14, 'l');
    c.rect(4, 9, 11, 10, 'l');
    c.stamp(['...bbb', '..bb.b', '..bb..', '..bb..', '..bb..', '..bb..', '..bb..', '..bb..', '..bb..', '..bb..', '..bb..', '..bb..', 'b.bb..', 'bbb...'], 5, 1);
  },
  riemann: (c) => {
    // Bars getting taller under a curve.
    c.rect(1, 11, 3, 14, 'b');
    c.rect(5, 9, 7, 14, 'b');
    c.rect(9, 6, 11, 14, 'b');
    c.rect(13, 2, 15, 14, 'b');
    c.vline(1, 11, 14, 'l');
    c.vline(5, 9, 14, 'l');
    c.vline(9, 6, 14, 'l');
    c.vline(13, 2, 14, 'l');
    c.line(0, 11, 6, 8, 'r');
    c.line(6, 8, 11, 4, 'r');
    c.line(11, 4, 14, 0, 'r');
    c.hline(0, 15, 15, 'd');
  },
  motionCalc: (c) => {
    // A dot running along a line, with a stopwatch.
    c.hline(0, 15, 13, 'd');
    c.vline(2, 12, 14, 'd');
    c.vline(8, 12, 14, 'd');
    c.vline(14, 12, 14, 'd');
    c.ball(11, 9, RED);
    c.hline(2, 6, 8, 's');
    c.hline(0, 6, 10, 's');
    c.stamp(['..d..', '.www.', 'wWKWw', 'wWKKw', 'wWWWw', '.www.'], 1, 0);
  },
  relatedRates: (c) => {
    // A ladder slipping down a wall.
    c.rect(1, 1, 3, 14, 'n');
    c.vline(3, 1, 14, 'v');
    c.hline(0, 15, 15, 'd');
    c.line(4, 3, 11, 14, 'O');
    c.line(6, 3, 13, 14, 'O');
    c.hline(6, 8, 6, 'o');
    c.hline(8, 10, 9, 'o');
    c.hline(10, 12, 12, 'o');
    c.stamp(['r..', 'rr.', 'rrr', 'rr.', 'r..'], 13, 7);
  },
  optimization: (c) => {
    // A flag on top of the highest hill.
    c.line(0, 13, 3, 9, 'g');
    c.line(3, 9, 5, 11, 'g');
    c.line(5, 11, 9, 6, 'g');
    c.line(9, 6, 14, 14, 'g');
    c.rect(0, 14, 15, 15, 'G');
    c.stamp(['.....', '..G..', '.GGG.', 'GGGGG'], 1, 10);
    c.stamp(['....G....', '...GGG...', '..GGGGG..', '.GGGGGGG.', 'GGGGGGGGG', 'GGGGGGGGG', 'GGGGGGGGG'], 5, 7);
    c.vline(9, 0, 6, 'd');
    c.stamp(['rrrr', 'rrr.', 'rrrr'], 10, 0);
  },
  areaVolume: (c) => {
    // A vase on a potter's wheel.
    c.stamp(['.bBBBBb.', '..lbBb..', '..lbBb..', '.lbbBBb.', 'llbbBBBb', 'llbbBBBb', 'llbbBBBb', '.lbbBBb.', '..bbBb..'], 4, 1);
    c.rect(2, 11, 13, 12, 'n');
    c.hline(2, 13, 10, 'v');
    c.rect(6, 13, 9, 15, 'd');
  },
  diffEq: (c) => {
    // Little slope marks with one path running through.
    for (const [x, y] of [[1, 2], [6, 2], [11, 2]] as const) c.line(x, y + 1, x + 2, y, 's');
    for (const [x, y] of [[1, 7], [11, 7]] as const) c.line(x, y + 2, x + 2, y, 's');
    for (const [x, y] of [[1, 12], [6, 13], [11, 12]] as const) c.hline(x, x + 2, y, 's');
    c.line(0, 14, 5, 12, 'r');
    c.line(5, 12, 9, 7, 'r');
    c.line(9, 7, 15, 0, 'r');
    c.ball(7, 9, RED);
  },
  confidence: (c) => {
    // A bell curve with its middle filled, and the interval marked under it.
    c.stamp(['......bb......', '.....bllb.....', '....bllllb....', '....bllllb....', '...bllllllb...', '...bllllllb...', '..bbllllllbb..', 'bbbblllllllbbb'], 1, 1);
    c.hline(3, 12, 12, 'r');
    c.vline(3, 10, 14, 'r');
    c.vline(12, 10, 14, 'r');
    c.rect(7, 11, 8, 13, 'P');
  },
  hypothesis: (c) => {
    // The scales of justice, one side heavier.
    c.vline(7, 1, 13, 'y');
    c.vline(8, 1, 13, 'Y');
    c.rect(5, 14, 10, 15, 'u');
    c.line(1, 5, 14, 2, 'Y');
    c.line(1, 5, 0, 9, 's');
    c.line(1, 5, 4, 9, 's');
    c.line(14, 2, 12, 6, 's');
    c.line(14, 2, 15, 6, 's');
    c.stamp(['bbbbb', '.BBB.'], 0, 10);
    c.stamp(['rrrr', '.PP.'], 12, 7);
  },
  chiSquare: (c) => {
    // Pairs of bars, counted and expected, with a tick.
    for (const [x, a, b] of [[1, 5, 7], [6, 9, 8], [11, 7, 10]] as const) { c.rect(x, a, x + 1, 14, 'b'); c.rect(x + 2, b, x + 3, 14, 's'); c.vline(x, a, 14, 'l'); }
    c.hline(0, 15, 15, 'd');
    c.line(6, 3, 8, 5, 'G');
    c.line(8, 5, 12, 0, 'G');
    c.line(6, 4, 8, 6, 'g');
    c.line(8, 6, 12, 1, 'g');
  },
  congruence: (c) => {
    // Two matching triangles, each with a tick on the same side.
    for (const x of [0, 8]) {
      c.line(x, 12, x + 4, 4, 'b');
      c.line(x + 4, 4, x + 7, 12, 'b');
      for (let y = 6; y < 12; y++) c.hline(x + Math.max(1, Math.round((12 - y) / 2) + (y > 8 ? 0 : 1)), x + 4 + Math.round((y - 4) / 3), y, 'l');
      c.hline(x, x + 7, 12, 'b');
      c.vline(x + 3, 11, 14, 'r');
      c.vline(x + 5, 11, 14, 'r');
    }
  },
  triInequality: (c) => {
    // Two short sides that don't quite reach across a long one.
    c.hline(1, 14, 12, 'b');
    c.hline(1, 14, 13, 'B');
    c.line(1, 11, 6, 5, 'r');
    c.line(2, 11, 7, 5, 'R');
    c.line(14, 11, 10, 6, 'y');
    c.line(13, 11, 9, 6, 'Y');
    c.px(8, 2, 's');
    c.px(8, 4, 's');
  },
  quads: (c) => {
    // A tilted shape on squared paper, with dots at its corners.
    c.rect(0, 0, 15, 15, 'w');
    for (const v of [3, 7, 11, 15]) { c.vline(v, 0, 15, 's'); c.hline(0, 15, v, 's'); }
    for (let y = 4; y < 12; y++) c.hline(3 + Math.round((11 - y) / 3), 10 + Math.round((11 - y) / 3), y, 'l');
    c.line(3, 11, 5, 4, 'b');
    c.line(10, 11, 12, 4, 'b');
    c.hline(3, 10, 11, 'b');
    c.hline(5, 12, 4, 'b');
    for (const [x, y] of [[2, 10], [10, 10], [4, 3], [12, 3]]) c.rect(x, y, x + 1, y + 1, 'r');
  },
  variation: (c) => {
    // One line going up while a curve comes down.
    c.vline(1, 1, 14, 'd');
    c.hline(1, 14, 14, 'd');
    c.line(2, 13, 13, 3, 'b');
    c.line(2, 12, 12, 3, 'l');
    c.vline(3, 1, 4, 'r');
    c.vline(4, 4, 7, 'r');
    c.line(5, 8, 7, 10, 'r');
    c.line(7, 10, 14, 12, 'r');
  },
  radicalEq: (c) => {
    // A root sign with an x underneath.
    c.line(1, 9, 2, 8, 'b');
    c.line(3, 9, 5, 14, 'b');
    c.line(4, 9, 5, 13, 'l');
    c.line(5, 14, 8, 2, 'b');
    c.line(6, 14, 9, 2, 'b');
    c.hline(8, 15, 2, 'b');
    c.hline(9, 15, 3, 'l');
    c.line(10, 7, 14, 12, 'r');
    c.line(14, 7, 10, 12, 'r');
  },
  piecewise: (c) => {
    // One piece ends in an open dot, the next starts at a filled one.
    c.vline(1, 1, 14, 'd');
    c.hline(1, 15, 14, 'd');
    c.line(2, 12, 6, 8, 'b');
    c.line(2, 11, 6, 7, 'l');
    c.stamp(['.bb.', 'bwwb', 'bwwb', '.bb.'], 6, 4);
    c.stamp(['.rr.', 'rrrr', 'rrrr', '.rr.'], 6, 10);
    c.hline(10, 15, 11, 'r');
    c.hline(10, 15, 12, 'R');
  },
  sinusoid: (c) => {
    // A Ferris wheel.
    c.stamp(['....ssssss....', '..ss..s..ss..', '.s....s....s.', '.s....s....s.', 's.....s.....s', 'sssssssssssss', 's.....s.....s', '.s....s....s.', '.s....s....s.', '..ss..s..ss..', '....ssssss...'], 1, 1);
    c.line(7, 7, 3, 14, 'B');
    c.line(7, 7, 11, 14, 'B');
    for (const [x, y, k] of [[6, 0, 'r'], [12, 5, 'y'], [0, 5, 'G'], [6, 11, 'b'], [10, 1, 'P'], [2, 9, 'O']] as const) c.rect(x, y, x + 2, y + 2, k);
    c.hline(1, 13, 15, 'd');
  },
  trigEq: (c) => {
    // A wave crossing a line, with the crossings marked.
    c.hline(0, 15, 6, 'g');
    c.stamp(['..bbb...........', '.bl.lb..........', 'bl...lb.........', 'b.....b.......b.', '......lb.....bl.', '.......b....lb..', '.......lb...b...', '........b..bl...', '........lbbb....'], 0, 3);
    for (const x of [0, 6, 14]) c.rect(x, 5, Math.min(15, x + 1), 7, 'r');
  },
  polar: (c) => {
    // A four-petal rose on a round grid.
    c.stamp(['....gggggg....', '..gg......gg..', '.g..........g.', '.g..........g.', 'g............g', 'g............g', 'g............g', 'g............g', 'g............g', 'g............g', '.g..........g.', '.g..........g.', '..gg......gg..', '....gggggg....'], 1, 1);
    c.stamp(['.rr......rr.', 'rppr....rppr', 'rpppr..rpppr', '.rpppr.pppr.', '..rrpprprr..', '....rrrr....', '....rrrr....', '..rrprpprr..', '.rppp.rpppr.', 'rpppr..rpppr', 'rppr....rppr', '.rr......rr.'], 2, 2);
  },
  wordProblems: (c) => {
    // A little steam train.
    c.rect(1, 5, 6, 11, 'r'); c.hline(1, 6, 5, 'p'); c.hline(1, 6, 11, 'R');
    c.rect(3, 7, 5, 8, 'W');
    c.rect(7, 8, 14, 11, 'b');
    c.hline(7, 14, 8, 'l');
    c.rect(12, 5, 13, 7, 'B');
    c.stamp(['.ww', 'www', 'ww.'], 13, 1);
    c.hline(0, 15, 15, 'd');
    for (const x of [2, 7, 12]) c.stamp(['.d.', 'dyd', '.d.'], x, 12);
  },
  kinetics: (c) => {
    // A stopwatch.
    c.rect(6, 0, 9, 1, 'd');
    c.rect(7, 2, 8, 2, 'g');
    c.stamp(['..dddddd..', '.dwwwwwwd.', 'dwwwwwrwwd', 'dwwwwrwwwd', 'dwwwrwwwwd', 'dwwwrwwwwd', 'dwwwwwwwwd', 'dwwwwwwwwd', '.dwwwwwwd.', '..dddddd..'], 3, 3);
    c.px(13, 3, 'd');
    c.px(12, 2, 'd');
    c.hline(0, 1, 6, 'o');
    c.hline(0, 2, 8, 'o');
    c.hline(0, 1, 10, 'o');
  },
  redox: (c) => {
    // An electron jumping from one atom to another.
    c.ball(4, 11, RED);
    c.ball(11, 11, BLUE);
    c.stamp(['..yyyy..', '.y....y.', 'y......y', '......yy'], 3, 2);
    c.rect(9, 5, 10, 6, 'Y');
  },
  electrochem: (c) => {
    // A battery with a spark.
    c.box(2, 5, 10, 14, YELLOW);
    c.rect(4, 3, 8, 4, 'g');
    c.rect(2, 10, 10, 14, 'd');
    c.hline(5, 7, 7, 'K');
    c.vline(6, 6, 8, 'K');
    c.stamp(['..y', '.yy', 'yyy', '.yy', '.y.', 'y..'], 12, 2);
  },
  gibbs: (c) => {
    // A ball ready to roll downhill.
    c.stamp(['nn..............', 'nnnnn...........', 'NnnnnN..........', 'NNnnnnnn........', 'NNNnnnnnnn......', 'NNNNnnnnnnnnn...', 'NNNNNNnnnnnnnnnn', 'NNNNNNNNNNNnnnnn'], 0, 8);
    c.stamp(['.rr.', 'rppr', 'rrpr', '.rr.'], 2, 4);
    c.line(8, 6, 12, 10, 'y');
    c.stamp(['..y', '.yy', 'yyy'], 11, 8);
  },
  expansion: (c) => {
    // A thermometer next to a bar that's grown.
    c.rect(2, 1, 4, 10, 'w');
    c.rect(3, 4, 3, 10, 'r');
    c.stamp(['.rrr.', 'rpprr', 'rprrr', 'rrrrr', '.rrr.'], 1, 10);
    c.rect(8, 3, 11, 5, 'b');
    c.rect(8, 9, 14, 11, 'r');
    c.hline(8, 14, 9, 'p');
    c.hline(8, 11, 3, 'l');
    c.vline(7, 1, 13, 'd');
  },
  nuclear: (c) => {
    // A nucleus splitting.
    c.ball(3, 8, RED);
    c.ball(11, 4, BLUE);
    c.ball(11, 11, BLUE);
    c.line(6, 7, 8, 5, 'y');
    c.line(6, 8, 8, 10, 'y');
    c.px(15, 8, 'Y');
    c.px(14, 0, 'Y');
    c.px(14, 15, 'Y');
  },
  microscope: (c) => {
    c.stamp(['.bbb......', '.blb......', '..bbb.....', '..blbb....', '...blbb...', '...bblb...', '....bbb...', '....ddd...'], 1, 0);
    c.line(8, 4, 12, 7, 'd');
    c.vline(12, 7, 11, 'd');
    c.vline(13, 7, 11, 'd');
    c.rect(3, 10, 9, 10, 'g');
    c.line(12, 12, 10, 13, 'd');
    c.rect(2, 14, 14, 15, 'd');
  },
  energyPyramid: (c) => {
    // Four levels, wide at the bottom.
    c.rect(7, 1, 8, 3, 'r');
    c.rect(5, 5, 10, 7, 'y');
    c.rect(3, 9, 12, 11, 'g');
    c.rect(1, 13, 14, 15, 'G');
    c.hline(5, 10, 5, 'Y');
  },
  waterPotential: (c) => {
    // A drop, with water going in.
    c.stamp(['...l....', '..lbb...', '..lbb...', '.lbbbb..', '.lbbbbb.', 'lwbbbbb.', 'lwbbbbb.', '.lbbbb..', '..bbb...'], 4, 3);
    c.hline(0, 2, 8, 'r');
    c.px(1, 7, 'r');
    c.px(1, 9, 'r');
    c.hline(13, 15, 8, 'r');
    c.px(14, 7, 'r');
    c.px(14, 9, 'r');
  },
  dilution: (c) => {
    // Three tubes, paler each time.
    for (const [x, top, col] of [[1, 5, 'r'], [6, 5, 'p'], [11, 5, 'l']] as const) {
      c.vline(x, 2, 13, 'd');
      c.vline(x + 3, 2, 13, 'd');
      c.rect(x + 1, top, x + 2, 13, col);
      c.hline(x + 1, x + 2, 14, 'd');
    }
  },
  plates: (c) => {
    // Two plates coming apart over hot rock.
    c.rect(0, 5, 6, 8, 'g');
    c.rect(9, 5, 15, 8, 'g');
    c.rect(0, 9, 6, 11, 'n');
    c.rect(9, 9, 15, 11, 'n');
    c.rect(7, 6, 8, 11, 'r');
    c.stamp(['..yrry..', '.yrrrry.', 'yrrrrrry'], 4, 12);
    c.hline(1, 5, 2, 'd');
    c.hline(10, 14, 2, 'd');
    c.px(2, 1, 'd');
    c.px(2, 3, 'd');
    c.px(13, 1, 'd');
    c.px(13, 3, 'd');
  },
  quakes: (c) => {
    // A seismogram on paper.
    c.rect(0, 1, 15, 14, 'w');
    c.rect(0, 1, 15, 1, 'x');
    c.rect(0, 14, 15, 14, 'x');
    for (const [x, a, b] of [[1, 7, 8], [2, 7, 8], [3, 6, 9], [4, 7, 8], [5, 6, 9], [6, 7, 8], [7, 3, 11], [8, 5, 9], [9, 2, 12], [10, 4, 10], [11, 5, 9], [12, 6, 9], [13, 7, 8], [14, 7, 8]] as const) c.vline(x, a, b, 'r');
  },
  weather: (c) => {
    // Sun behind a rain cloud.
    c.stamp(['...yy...', '.yyyyyy.', 'yyYYyyyy', 'yYYyyyyy', 'yyyyyyyy'], 7, 0);
    c.stamp(['....www.....', '..wwwwwww...', '.wwwwwwwwww.', 'wwwwwwwwwwww', 'xxxxxxxxxxxx'], 0, 5);
    c.line(3, 12, 2, 14, 'b');
    c.line(7, 12, 6, 14, 'b');
    c.line(11, 12, 10, 14, 'b');
  },
  maps: (c) => {
    // A folded map with a route.
    c.rect(1, 2, 5, 13, 'g');
    c.rect(6, 3, 10, 14, 'G');
    c.rect(11, 2, 15, 13, 'g');
    c.line(1, 11, 5, 8, 'b');
    c.line(6, 9, 10, 11, 'b');
    c.px(3, 5, 'r');
    c.px(5, 5, 'r');
    c.px(7, 6, 'r');
    c.px(9, 6, 'r');
    c.px(11, 5, 'r');
    c.stamp(['r.r', '.r.', 'r.r'], 12, 3);
  },
  sky: (c) => {
    // A ringed planet and two stars.
    c.ball(7, 8, YELLOW);
    c.line(1, 11, 4, 10, 'p');
    c.line(11, 6, 14, 4, 'p');
    c.line(5, 10, 10, 7, 'p');
    c.px(13, 12, 'y');
    c.px(12, 12, 'y');
    c.px(14, 12, 'y');
    c.px(13, 11, 'y');
    c.px(13, 13, 'y');
    c.px(2, 2, 'y');
  },
  sampling: (c) => {
    // A die and a pile of results.
    c.box(0, 0, 8, 8, RED);
    c.px(2, 2, 'w');
    c.px(4, 4, 'w');
    c.px(6, 6, 'w');
    c.rect(1, 13, 3, 15, 'b');
    c.rect(4, 11, 6, 15, 'b');
    c.rect(7, 9, 9, 15, 'l');
    c.rect(10, 11, 12, 15, 'b');
    c.rect(13, 13, 15, 15, 'b');
  },
  series: (c) => {
    // Bars that halve each time, and the line they never pass.
    c.hline(0, 15, 1, 'r');
    c.rect(1, 9, 3, 15, 'b');
    c.rect(5, 6, 7, 15, 'b');
    c.rect(9, 4, 11, 15, 'b');
    c.rect(13, 3, 15, 15, 'b');
    c.hline(1, 3, 9, 'l');
    c.hline(5, 7, 6, 'l');
    c.hline(9, 11, 4, 'l');
    c.hline(13, 15, 3, 'l');
  },
  relativity: (c) => {
    // A rocket leaving a clock behind.
    c.stamp(['.ddddd.', 'dwwdwwd', 'dwwdwwd', 'dwwdddd', 'dwwwwwd', 'dwwwwwd', '.ddddd.'], 0, 9);
    c.stamp(['.....www', '...wwwrr', '..wwbwr.', '.wwwwww.', 'rrwwww..', 'rrwww...', '..yr....', '.y......'], 8, 0);
  },
  beer: (c) => {
    // A beam going through a cuvette and coming out thin.
    c.vline(5, 2, 14, 'd');
    c.vline(11, 2, 14, 'd');
    c.hline(5, 11, 14, 'd');
    c.rect(6, 5, 10, 13, 'v');
    c.rect(0, 8, 4, 10, 'g');
    c.rect(6, 8, 10, 10, 'V');
    c.hline(12, 15, 9, 'g');
  },
  enzymes: (c) => {
    // A lock-and-key enzyme with its substrate.
    c.stamp(['..gggggggg..', '.gGGgggggGg.', 'gGGggggggggg', 'gGgg....gggg', 'gggg....gggg', 'ggggg..ggggg', '.gggggggggg.', '..gggggggg..'], 2, 8);
    c.rect(6, 2, 9, 5, 'r');
    c.hline(6, 9, 2, 'p');
    c.rect(7, 6, 8, 6, 'r');
  },
  footprint: (c) => {
    // A green footprint.
    c.stamp(['..ggg...', '.ggggg..', '.gGggg..', '.ggggg..', '..gggg..', '..ggg...', '..gggg..', '..gggg..', '...gg...'], 5, 6);
    c.rect(6, 3, 7, 4, 'G');
    c.rect(9, 2, 10, 3, 'g');
    c.px(12, 3, 'g');
    c.px(12, 4, 'g');
    c.px(13, 6, 'g');
    c.px(4, 5, 'G');
  },
};
