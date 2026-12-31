import { alpha, arc, arrow, drawings, layer, mix, plot, rect, type Figure, type Line, type Scene } from './kit';

/* ─── Drafting: technical drawings on blueprint paper ─── */

const gear = (cx: number, cy: number, r: number, teeth: number): Line => {
  const out: Line = [];
  for (let i = 0; i <= teeth * 4; i++) {
    const a = ((i + 0.5) / (teeth * 4)) * Math.PI * 2;
    const q = i % 4 < 2 ? r : r * 0.82;
    out.push([cx + Math.cos(a) * q, cy + Math.sin(a) * q]);
  }
  return out;
};
/** A measured length: two ticks, a line with arrows. */
const measure = (x: number, y: number, x2: number, y2: number): Line[] => {
  const [dx, dy] = x === x2 ? [3, 0] : [0, 3];
  return [[[x - dx, y - dy], [x + dx, y + dy]], ...arrow([[x2, y2], [x, y]], 3), ...arrow([[x, y], [x2, y2]], 3), [[x2 - dx, y2 - dy], [x2 + dx, y2 + dy]]];
};
const cross = (x: number, y: number, r: number): Line[] => [[[x - r, y], [x + r, y]], [[x, y - r], [x, y + r]]];

const BLUEPRINTS: Figure[] = [
  [...cross(38, 42, 36), gear(38, 42, 30, 12), arc(38, 42, 17), arc(38, 42, 6), gear(79, 74, 18, 8), arc(79, 74, 5), ...cross(79, 74, 21), ...measure(8, 92, 68, 92)],
  // A bridge.
  [[[4, 62], [96, 62]], [[4, 66], [96, 66]], [[4, 62], [20, 36], [80, 36], [96, 62]], ...[20, 40, 60, 80].map((x): Line => [[x, 36], [x, 62]]), [[20, 36], [40, 62], [60, 36], [80, 62]], [[8, 66], [4, 82], [16, 82], [12, 66]], [[88, 66], [84, 82], [96, 82], [92, 66]], ...measure(4, 92, 96, 92)],
  // A house, from the front.
  [[[14, 84], [14, 42], [50, 14], [86, 42], [86, 84], [14, 84]], [[8, 47], [50, 14], [92, 47]], rect(43, 58, 14, 26), arc(53, 72, 1), rect(22, 52, 14, 14), [[29, 52], [29, 66]], [[22, 59], [36, 59]], rect(64, 52, 14, 14), [[71, 52], [71, 66]], [[64, 59], [78, 59]], [[70, 29], [70, 18], [78, 18], [78, 36]], ...measure(14, 93, 86, 93)],
  // A right triangle, constructed.
  [[[12, 80], [84, 80], [84, 26], [12, 80]], [[78, 80], [78, 74], [84, 74]], arc(12, 80, 16, 0, -37), arc(84, 80, 26, 180, 270), ...measure(12, 90, 84, 90), ...measure(94, 80, 94, 26)],
  // A telescope on its stand.
  [[[14, 44], [66, 18], [72, 30], [20, 56], [14, 44]], [[66, 18], [84, 9], [92, 25], [72, 30]], [[14, 44], [8, 48], [12, 57], [20, 56]], arc(48, 42, 5), [[46, 47], [26, 90]], [[48, 47], [50, 92]], [[51, 47], [74, 90]], [[36, 68], [62, 68]]],
  // A light bulb.
  [arc(50, 38, 26, 130, 410), [[33, 58], [40, 70], [60, 70], [67, 58]], [[40, 74], [60, 74]], [[41, 79], [59, 79]], [[44, 84], [50, 88], [56, 84]], [[43, 70], [40, 44], [46, 50], [50, 43], [54, 50], [60, 44], [57, 70]], ...[-150, -120, -90, -60, -30].map((a): Line => { const r = (a * Math.PI) / 180; return [[50 + Math.cos(r) * 32, 38 + Math.sin(r) * 32], [50 + Math.cos(r) * 39, 38 + Math.sin(r) * 39]]; })],
  // A sailing boat.
  [[[10, 70], [90, 70], [78, 86], [22, 86], [10, 70]], [[48, 70], [48, 8]], [[52, 12], [52, 64], [86, 64], [52, 12]], [[44, 20], [44, 64], [16, 64], [44, 20]], plot((x) => 92 + Math.sin(x / 4) * 2, 4, 96), ...cross(48, 70, 4)],
  // A lighthouse.
  [[[38, 88], [43, 36], [57, 36], [62, 88], [38, 88]], rect(40, 32, 20, 4), rect(44, 20, 12, 12), [[42, 20], [50, 11], [58, 20], [42, 20]], [[41, 52], [59, 52]], [[40, 68], [60, 68]], [[56, 23], [92, 12]], [[56, 29], [92, 40]], [[44, 23], [10, 12]], [[44, 29], [10, 40]], arc(50, 80, 5, 180, 360), [[45, 80], [45, 88]], [[55, 80], [55, 88]], ...measure(72, 88, 72, 36)],
  // A bicycle.
  [arc(24, 66, 18), arc(76, 66, 18), arc(24, 66, 2), arc(76, 66, 2), [[24, 66], [40, 40], [68, 40], [48, 66], [24, 66]], [[48, 66], [37, 34]], [[31, 34], [44, 34]], [[76, 66], [66, 32], [74, 28], [80, 32]], arc(48, 66, 5), [[48, 66], [53, 76]], ...measure(24, 93, 76, 93)],
  // Two pulleys and a weight.
  [[[10, 8], [90, 8]], ...[18, 34, 50, 66, 82].map((x): Line => [[x, 8], [x + 6, 2]]), [[34, 8], [34, 22]], arc(34, 32, 11), arc(34, 32, 2), arc(62, 60, 11), arc(62, 60, 2), [[23, 32], [23, 84]], [[45, 32], [51, 60]], [[73, 60], [73, 8]], [[62, 60], [62, 76]], rect(52, 76, 20, 14), ...arrow([[23, 70], [23, 88]], 4)],
  // A paper plane and its path.
  [[[96, 14], [44, 34], [60, 46], [96, 14]], [[60, 46], [62, 62], [96, 14]], [[62, 62], [70, 50]], plot((x) => 88 - Math.sin((x - 4) / 14) * 12 - (x - 4) * 0.5, 4, 48)],
];

export const drafting: Scene = {
  unit: 1,
  fps: 24,
  still: 3,
  setup(w, h, c, rand) {
    const ink = c.dark ? '#cfe6ff' : c.accent;
    const [paper, g] = layer(w, h);
    g.fillStyle = c.board;
    g.fillRect(0, 0, w, h);
    for (const [step, a] of [[20, c.dark ? 0.07 : 0.09], [100, c.dark ? 0.15 : 0.18]] as const) {
      g.fillStyle = alpha(ink, a);
      for (let x = step; x < w; x += step) g.fillRect(x, 0, 1, h);
      for (let y = step; y < h; y += step) g.fillRect(0, y, w, 1);
    }
    // The sheet's frame and its title block.
    g.strokeStyle = alpha(ink, 0.45);
    g.lineWidth = 1.5;
    if (w > 700) g.strokeRect(14.5, 14.5, w - 29, h - 29);
    const pens = drawings(w, h, rand, { figures: BLUEPRINTS, size: 250, period: 70, ink: (i) => alpha(i % 4 === 3 ? c.pop : ink, c.dark ? 0.62 : 0.55), width: 1.5, dot: c.pop });
    return (o, t, p) => {
      o.drawImage(paper, 0, 0);
      pens(o, t, p);
    };
  },
};

/* ─── Chalk: a blackboard at night, a sidewalk by day ─── */

const star = (cx: number, cy: number, r: number): Line => Array.from({ length: 6 }, (_, i) => { const a = ((-90 + i * 144) * Math.PI) / 180; return [cx + Math.cos(a) * r, cy + Math.sin(a) * r]; });
const DOODLES: Figure[] = [
  [star(50, 50, 40)],
  [arc(50, 50, 24), ...Array.from({ length: 9 }, (_, i): Line => { const a = (i * 40 * Math.PI) / 180; return [[50 + Math.cos(a) * 31, 50 + Math.sin(a) * 31], [50 + Math.cos(a) * 44, 50 + Math.sin(a) * 44]]; }), arc(42, 45, 2), arc(58, 45, 2), arc(50, 50, 12, 20, 160)],
  [...arrow([[50, 92], [50, 8]]), ...arrow([[6, 74], [96, 74]]), plot((x) => 78 - (x - 50) ** 2 / 12.3, 22, 78)],
  [[[14, 30], [30, 26], [86, 26]], [[36, 27], [30, 82]], [[64, 27], [66, 74], [74, 82], [82, 74]]],
  [[[50, 84], [22, 56], [14, 38], [20, 22], [36, 18], [50, 32], [64, 18], [80, 22], [86, 38], [78, 56], [50, 84]]],
  [Array.from({ length: 80 }, (_, i): [number, number] => [50 + Math.cos(i / 5) * i * 0.52, 50 + Math.sin(i / 5) * i * 0.52])],
  // A rocket.
  [[[38, 72], [36, 40], [42, 22], [50, 10], [58, 22], [64, 40], [62, 72], [38, 72]], arc(50, 38, 7), [[37, 54], [24, 74], [38, 70]], [[63, 54], [76, 74], [62, 70]], [[43, 74], [40, 88], [47, 82], [50, 94], [53, 82], [60, 88], [57, 74]]],
  // A flower.
  [...[0, 72, 144, 216, 288].map((a): Line => arc(50 + Math.cos(((a - 90) * Math.PI) / 180) * 17, 32 + Math.sin(((a - 90) * Math.PI) / 180) * 17, 11)), arc(50, 32, 7), [[50, 60], [52, 94]], [[51, 82], [66, 70], [72, 74], [62, 84], [51, 86]]],
  // Hopscotch.
  [rect(38, 74, 24, 20), rect(26, 54, 24, 20), rect(50, 54, 24, 20), rect(38, 34, 24, 20), rect(26, 14, 24, 20), rect(50, 14, 24, 20)],
  // a² + b² = c²: the triangle.
  [[[24, 72], [74, 72], [24, 26], [24, 72]], [[24, 64], [32, 64], [32, 72]], [[44, 82], [50, 78], [52, 88], [44, 88], [44, 82]], [[10, 40], [10, 56], [16, 54], [16, 49], [10, 49]], [[62, 38], [56, 36], [54, 42], [58, 46], [63, 44]]],
  [arc(28, 58, 14, 90, 270), arc(44, 44, 18, 180, 350), arc(66, 50, 14, 230, 420), [[28, 72], [70, 72], [76, 62]]],
  [[[12, 50], ...plot((x) => 50 - Math.sin((x - 12) / 6.2) * 26, 12, 90)]],
];

export const chalk: Scene = {
  unit: 1,
  fps: 20,
  still: 3,
  setup(w, h, c, rand) {
    const [ground, g] = layer(w, h);
    g.fillStyle = c.board;
    g.fillRect(0, 0, w, h);
    if (c.dark) {
      // Where the eraser has been.
      for (let i = 0; i < 26; i++) {
        const [x, y, r] = [rand() * w, rand() * h, 120 + rand() * 260];
        g.save();
        g.translate(x, y);
        g.rotate(rand() - 0.5);
        const s = g.createLinearGradient(0, -34, 0, 34);
        s.addColorStop(0, 'rgba(235,245,238,0)');
        s.addColorStop(0.5, `rgba(235,245,238,${0.018 + rand() * 0.03})`);
        s.addColorStop(1, 'rgba(235,245,238,0)');
        g.fillStyle = s;
        g.fillRect(-r, -34, r * 2, 68);
        g.restore();
      }
    } else {
      // Concrete: speckles, and the joints between slabs.
      for (let i = 0; i < (w * h) / 260; i++) {
        g.fillStyle = rand() < 0.5 ? 'rgba(70,74,90,0.09)' : 'rgba(255,255,255,0.4)';
        g.fillRect(rand() * w, rand() * h, 1 + rand() * 1.5, 1 + rand());
      }
      const slab = Math.max(360, Math.min(560, w / 3));
      for (let x = slab * 0.6; x < w; x += slab) { g.fillStyle = 'rgba(70,74,90,0.2)'; g.fillRect(x, 0, 3, h); g.fillStyle = 'rgba(255,255,255,0.6)'; g.fillRect(x + 3, 0, 2, h); }
      for (let y = slab * 0.7; y < h; y += slab) { g.fillStyle = 'rgba(70,74,90,0.2)'; g.fillRect(0, y, w, 3); g.fillStyle = 'rgba(255,255,255,0.6)'; g.fillRect(0, y + 3, w, 2); }
    }
    const sticks = c.dark ? ['#f3f6ef', '#ffd98a', '#f3f6ef', '#ff9fb6', '#9fd8ff', '#f3f6ef', '#b4eab0'] : ['#e8558a', '#2f8fd8', '#f0902a', '#35a86a', '#8a5bd8', '#d9a800'];
    const doodles = drawings(w, h, rand, { figures: DOODLES, size: 200, period: 80, ink: (i) => alpha(sticks[i % sticks.length], c.dark ? 0.7 : 0.75), width: 5, crumbs: true, turn: 0.4 });
    return (o, t, p) => {
      o.drawImage(ground, 0, 0);
      doodles(o, t, p);
    };
  },
};

/* ─── Court: game plans on a basketball court ─── */

const O = (x: number, y: number): Line => arc(x, y, 5.5);
const X = (x: number, y: number): Line[] => [[[x - 5, y - 5], [x + 5, y + 5]], [[x + 5, y - 5], [x - 5, y + 5]]];
const bend = (a: [number, number], b: [number, number], by: number): Line => Array.from({ length: 17 }, (_, i) => { const t = i / 16; return [a[0] + (b[0] - a[0]) * t + Math.sin(t * Math.PI) * by * (b[1] > a[1] ? 1 : -1), a[1] + (b[1] - a[1]) * t + Math.sin(t * Math.PI) * by * 0.4]; });
const PLAYS: Figure[] = [
  [O(18, 80), O(50, 88), O(82, 78), ...X(26, 50), ...X(56, 56), ...X(78, 44), ...arrow(bend([18, 73], [44, 20], 16)), ...arrow(bend([82, 71], [60, 18], -12))],
  [O(20, 30), O(80, 32), O(50, 78), ...X(38, 34), ...X(64, 52), ...arrow(bend([26, 30], [72, 74], 12)), ...arrow([[50, 71], [50, 16]]), arc(50, 9, 5)],
  [O(14, 60), O(38, 84), O(74, 84), ...X(30, 60), ...X(62, 66), ...arrow([[14, 53], [14, 24], [46, 12]]), ...arrow(bend([74, 77], [84, 30], 10))],
  [...X(20, 24), ...X(50, 18), ...X(80, 26), O(50, 60), O(24, 78), O(76, 78), [[50, 53], [44, 46], [56, 41], [44, 36], [56, 31], [50, 27]], ...arrow([[29, 74], [70, 44]])],
];

export const court: Scene = {
  unit: 1,
  fps: 24,
  still: 3,
  setup(w, h, c, rand) {
    const [floor, g] = layer(w, h);
    const wood = c.dark ? c.board : mix('#f3dcb4', c.board, 0.6);
    g.fillStyle = wood;
    g.fillRect(0, 0, w, h);
    // Floorboards.
    for (let y = 0, r = 0; y < h; y += 22, r++)
      for (let x = -rand() * 200; x < w; ) {
        const len = 120 + rand() * 200;
        g.fillStyle = c.dark ? `rgba(255,255,255,${rand() * 0.03})` : `rgba(140,84,20,${rand() * 0.08})`;
        g.fillRect(x, y, len - 1, 21);
        x += len;
      }
    const chalk = c.dark ? alpha(mix(c.pop, '#ffffff', 0.5), 0.5) : '#ffffff';
    const [cx, cy, u] = [w / 2, h / 2, Math.min(h / 50, w / 94)];
    const X0 = cx - 47 * u, Y0 = cy - 25 * u;
    const paint = alpha(c.accent, c.dark ? 0.3 : 0.32);
    g.lineWidth = Math.max(2.5, u * 0.34);
    g.strokeStyle = chalk;
    for (const side of [1, -1]) {
      g.save();
      g.translate(cx, cy);
      g.scale(side, 1);
      g.fillStyle = paint;
      g.fillRect(-47 * u, -8 * u, 19 * u, 16 * u);
      g.strokeRect(-47 * u, -8 * u, 19 * u, 16 * u);
      g.beginPath();
      g.arc(-28 * u, 0, 6 * u, -Math.PI / 2, Math.PI / 2);
      g.stroke();
      g.beginPath();
      g.moveTo(-47 * u, -22 * u);
      g.lineTo(-33 * u, -22 * u);
      g.arc(-41.75 * u, 0, 23.75 * u, -1.187, 1.187);
      g.lineTo(-47 * u, 22 * u);
      g.stroke();
      g.strokeStyle = c.pop;
      g.beginPath();
      g.arc(-41.75 * u, 0, 1.1 * u, 0, 7);
      g.stroke();
      g.strokeStyle = chalk;
      g.beginPath();
      g.moveTo(-43 * u, -3 * u);
      g.lineTo(-43 * u, 3 * u);
      g.stroke();
      g.restore();
    }
    g.fillStyle = alpha(c.pop, c.dark ? 0.2 : 0.35);
    g.beginPath();
    g.arc(cx, cy, 6 * u, 0, 7);
    g.fill();
    g.stroke();
    g.beginPath();
    g.moveTo(cx, Y0);
    g.lineTo(cx, h - Y0);
    g.stroke();
    g.strokeRect(X0, Y0, 94 * u, 50 * u);
    const marker = c.dark ? '#ffffff' : c.ink;
    const plays = drawings(w, h, rand, { figures: PLAYS, size: 260, period: 64, ink: (i) => alpha(i % 3 === 2 ? c.pop : marker, c.dark ? 0.42 : 0.4), width: 4, turn: 0.2 });
    // A ball that keeps passing from spot to spot.
    const at = (n: number): [number, number] => { const r = (k: number) => { const v = Math.sin(n * 91.7 + k * 47.3) * 9999; return v - Math.floor(v); }; return [X0 + (8 + r(1) * 78) * u, Y0 + (5 + r(2) * 40) * u]; };
    return (o, t, p) => {
      o.drawImage(floor, 0, 0);
      plays(o, t, p);
      const n = Math.floor(t / 1.9);
      const k = Math.min(1, ((t % 1.9) / 1.9) * 1.25);
      const [a, b] = [at(n), at(n + 1)];
      const hop = Math.sin(k * Math.PI);
      const [x, y, r] = [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, u * (1.05 + hop * 0.5)];
      o.fillStyle = 'rgba(10,8,20,0.22)';
      o.beginPath();
      o.ellipse(x + hop * u * 2, y + hop * u * 2.6, r, r * 0.86, 0, 0, 7);
      o.fill();
      o.save();
      o.translate(x, y);
      o.rotate(t * 3);
      o.fillStyle = '#e07a2f';
      o.beginPath();
      o.arc(0, 0, r, 0, 7);
      o.fill();
      o.strokeStyle = '#51260d';
      o.lineWidth = Math.max(1, r * 0.13);
      o.beginPath();
      o.arc(0, 0, r, 0, 7);
      o.moveTo(-r, 0);
      o.lineTo(r, 0);
      o.moveTo(0, -r);
      o.lineTo(0, r);
      o.moveTo(-r * 0.7, -r * 0.7);
      o.quadraticCurveTo(-r * 0.1, 0, -r * 0.7, r * 0.7);
      o.moveTo(r * 0.7, -r * 0.7);
      o.quadraticCurveTo(r * 0.1, 0, r * 0.7, r * 0.7);
      o.stroke();
      o.restore();
    };
  },
};
