import { box, disc, layer, mix, seeded, type Scene } from './kit';
import { aurora } from './aurora';
import { cumulus, fbm, glow, ground, haze, hazy, moon, noiseOf, Painting, ramp, rolling, sky, slide, smooth, stars, UNIT, type Noise, type Ramp } from './paint';

/**
 * Clouds that drift across, each at its own speed. One is out of sight on both sides when it goes round,
 * and where it is on its way doesn't depend on the size of the screen, so a resize doesn't send it elsewhere.
 */
export function drifting(w: number, list: { img: HTMLCanvasElement; x: number; y: number; v: number }[]) {
  return (g: CanvasRenderingContext2D, t: number) => {
    for (const q of list) {
      const span = w + q.img.width + 2;
      const at = (q.x + (t * q.v) / 860) % 1;
      // To the nearest screen pixel, not the nearest dot: a hop of a whole dot shows on something this slow.
      g.drawImage(q.img, Math.round((at * span - q.img.width - 1) * UNIT) / UNIT, Math.round(q.y));
    }
  };
}

/** Smoke from a chimney: a few soft puffs that spread as they rise. */
export function smoke(g: CanvasRenderingContext2D, t: number, x: number, y: number, color: string) {
  g.fillStyle = color;
  for (let i = 0; i < 14; i++) {
    const k = (t * 0.09 + i / 14) % 1;
    const r = 1 + k * 5;
    g.globalAlpha = 0.34 * (1 - k) * Math.min(1, k * 8);
    disc(g, color, x + k * k * 26 + Math.sin(k * 7 + i) * 2.5, y - k * 34, Math.round(r));
  }
  g.globalAlpha = 1;
}

/** A small house seen from the front corner. x, y is the foot of its left wall. */
function house(g: CanvasRenderingContext2D, x: number, y: number, c: { wall: string; shade: string; roof: string; dark: string; pane: string; door: string; chimney: string; snow?: string }) {
  const [w, h] = [26, 13];
  box(g, c.wall, x, y - h, w, h);
  box(g, c.shade, x + w, y - h, 12, h);
  // Boards, faint.
  for (let i = 2; i < h; i += 3) { box(g, mix(c.shade, c.wall, 0.35), x, y - h + i, w, 1); box(g, mix(c.dark, c.shade, 0.18), x + w, y - h + i, 12, 1); }
  box(g, c.chimney, x + 19, y - h - 15, 4, 9);
  box(g, mix(c.chimney, '#000000', 0.8), x + 22, y - h - 15, 1, 9);
  // The roof runs along the front; its gable end is on the right.
  for (let i = 0; i < 11; i++) {
    const k = mix(c.roof, '#000000', 1 - (i % 3 === 0 ? 0.16 : 0));
    box(g, c.snow && i > 1 ? mix(c.snow, k, 0.94) : k, x - 2 + i * 0.6, y - h - i, w + 3, 1);
    if (i < 9) box(g, c.shade, x + w + i * 0.7, y - h - i, Math.max(1, 12 - i * 1.4), 1);
    box(g, c.snow ?? mix(c.roof, '#000000', 0.7), x + w + 13 - i * 1.15, y - h - i, 2, 1);
  }
  box(g, c.dark, x - 1, y - h + 1, w + 1, 1);
  const win = (wx: number) => { box(g, c.dark, wx - 1, y - 10, 6, 6); box(g, c.pane, wx, y - 9, 4, 4); box(g, mix(c.dark, c.pane, 0.55), wx + 2, y - 9, 1, 4); };
  win(x + 3);
  win(x + 18);
  box(g, c.dark, x + 10, y - 10, 6, 10);
  box(g, c.door, x + 11, y - 9, 4, 9);
  box(g, c.pane, x + 31, y - 9, 3, 4);
  if (c.snow) box(g, c.snow, x + 18, y - h - 16, 6, 1);
}

/* ─── Snow: a lit mountain, pines and a cabin. The snow falls in a separate layer. ─── */

/** One pine: drooping branches, darker underneath, with snow lying on them. Its foot is at the bottom centre. */
function pine(size: number, leaf: Ramp, snow: Ramp, n: Noise, rand: () => number): HTMLCanvasElement {
  const w = Math.round(size * 0.58) | 1;
  const p = new Painting(w, size);
  const mid = (w - 1) / 2;
  const seed = rand() * 200;
  const step = Math.max(3.2, size / (8 + rand() * 3));
  for (let y = 0; y < size - 2; y++)
    for (let x = 0; x < w; x++) {
      const out = Math.abs(x - mid);
      const side = Math.sign(x - mid);
      // Each branch hangs down toward its tip, and no two are quite alike.
      const at = (y - out * 0.55 + (n(seed + side * 9, y / step) - 0.5) * step * 0.9) / step;
      const f = at - Math.floor(at);
      const k = y / size;
      const edge = (0.6 + k * mid * 1.04) * (0.62 + 0.38 * f) * (0.8 + n(seed + side * 31 + Math.floor(at) * 1.7, 5.5) * 0.36) + (n(x * 0.9 + seed, y * 0.9) - 0.5) * 2.2;
      if (out > edge) continue;
      const u = (side * out) / (edge || 1);
      const lies = n(x * 0.34 + seed, y * 0.5 + seed) * 0.75 + (1 - f) * 0.62 - (u > 0 ? u * 0.22 : 0);
      if (lies > 0.79) p.put(x, y, snow, 0.92 - Math.max(0, u) * 0.5 - f * 0.4);
      else p.put(x, y, leaf, 0.56 - u * 0.34 - f * 0.34 + n(x * 0.8 + seed, y * 0.8) * 0.3);
    }
  for (let y = size - 3; y < size; y++) p.put(mid, y, leaf, 0);
  return p.canvas();
}

export const pines: Scene = {
  unit: UNIT,
  fps: 20,
  setup(w, h, c, rand) {
    const night = c.dark;
    // Hills keep a wide screen's gentle shape on a phone.
    const L = Math.max(w, h * 1.5);
    const n = noiseOf(rand);
    const p = new Painting(w, h);
    const air = night ? '#3a5288' : '#e3e4f1';
    sky(p, night ? ['#070d24', '#0d1737', '#17264f', '#294170', '#4a6394'] : ['#6f9bd4', '#93b4e2', '#bccaec', '#e2d6ea', '#fbe3da', '#fff0d8'], h * 0.66);
    if (night) {
      stars(p, (w * h) / 240, h * 0.55, rand, '#dfe8ff');
      glow(p, w * 0.2, h * 0.17, h * 0.3, '#8fa9e0', 0.5);
      moon(p, w * 0.2, h * 0.17, Math.round(h * 0.034), n);
    } else glow(p, w * 0.2, h * 0.3, h * 0.55, '#fff0d2', 0.6);
    const back0 = p.canvas();
    const lights = aurora(w, Math.round(h * 0.6), night, n);
    const hills = new Painting(w, h);

    // Mountains: a jagged line, and below it ridges that catch the light from the left.
    const range = (base: number, tall: number, scale: number, seed: number, far: number, line: number) => {
      const snow = ramp(hazy(night ? ['#1d2c55', '#35497c', '#6f86b8', '#c3d1ee'] : ['#6d8fb8', '#a3bfdb', '#dce9f4', '#ffffff'], air, far), 9);
      const rock = ramp(hazy(night ? ['#0d1530', '#1b2748', '#33436c'] : ['#4a5f7c', '#6e829c', '#9aa9ba'], air, far), 7);
      const crag = (x: number, y: number) => {
        let s = 0, a = 0.5;
        let [u, v] = [x * scale + seed, y * scale * 0.8 + seed];
        for (let i = 0; i < 5; i++) { s += (1 - Math.abs(n(u, v) * 2 - 1)) * a; a *= 0.5; u = u * 2.03 + 5.1; v = v * 2.03 + 3.7; }
        return s;
      };
      for (let x = 0; x < w; x++) {
        // Peaks: two sizes of tent, with broken edges.
        const tent = (len: number, at: number) => { const u = x / (tall * len) + at; const i = Math.floor(u); const mid = 0.32 + n(i + 0.5, seed) * 0.36; const f = u - i; return (0.55 + n(i + 7.5, seed + 3) * 0.45) * (f < mid ? f / mid : (1 - f) / (1 - mid)); };
        const top = base - tall * (0.14 + 0.72 * Math.max(tent(1.5, seed), tent(1.13, seed * 1.7) * 0.86) + 0.2 * (crag(x * 2.2, 40) - 0.4));
        for (let y = Math.max(0, Math.floor(top)); y < h; y++) {
          const deep = y - top;
          const warp = deep * 0.42;
          const lit = (crag(x + 1.5 + warp * 0.3, y + 1) - crag(x - 1.5 + warp * 0.3, y - 1)) * 7;
          const fine = n(x * 0.5, y * 0.5) - 0.5;
          // Rock shows where it's steep, more of it further down.
          const bare = Math.abs(lit) * 0.7 + fine * 0.5 + smooth(0, tall * line, deep) * 0.5;
          const v = 0.62 + lit * 0.62 + fine * 0.1;
          const mist = smooth(base - tall * 0.2, base + tall * 0.24, y) * 0.75;
          if (bare > 0.86) hills.put(x, y, rock, 0.55 + lit * 0.5 + fine * 0.4 + mist * 0.3);
          else hills.put(x, y, snow, v * (1 - mist) + mist * 0.72);
        }
      }
    };
    range(h * 0.66, h * 0.42, 1 / (h * 0.42), 12.3, 0.42, 1.1);
    range(h * 0.72, h * 0.34, 1 / (h * 0.34), 71.8, 0.16, 0.9);

    const far0 = hills.canvas();
    const [g0, g] = layer(w, h);
    const field = night ? ['#33466f', '#4d638f', '#7d93bd', '#b3c4e4'] : ['#a9c2da', '#cbdcea', '#ebf2f8', '#ffffff'];
    const leaves = night ? ['#07121f', '#0f2433', '#1d3b48'] : ['#1f4038', '#33604f', '#5c8a72'];
    const cap = night ? ['#4d638f', '#8ea3cc', '#ccd8f0'] : ['#a4bdd6', '#dbe7f1', '#ffffff'];
    const snowfield = (top: Float32Array, far: number, seed: number) => {
      const q = new Painting(w, h);
      ground(q, top, ramp(hazy(field, air, far), 9), (x, y, deep, slope) => 0.78 - slope * 1.1 - smooth(0, h * 0.3, deep) * 0.24 + (fbm(n, x * 0.018 + seed, y * 0.05 + seed, 4) - 0.5) * 0.62);
      g.drawImage(q.canvas(), 0, 0);
    };
    const forest = (top: Float32Array, count: number, size: [number, number], far: number, sink: number, clear?: [number, number]) => {
      const kinds = Array.from({ length: 7 }, (_, i) => pine(Math.round(size[0] + ((size[1] - size[0]) * i) / 6), ramp(hazy(leaves, air, far), 7), ramp(hazy(cap, air, far), 7), n, rand));
      const at = Array.from({ length: count }, () => { const x = Math.floor(rand() * w); return { x, y: top[x] + 2 + rand() * sink, k: kinds[Math.floor(rand() * 7)] }; }).sort((a, b) => a.y - b.y);
      for (const q of at) if (!clear || Math.abs(q.x - clear[0]) > clear[1]) {
        g.globalAlpha = 0.22;
        g.fillStyle = night ? '#0b1530' : '#5f7fa6';
        g.beginPath();
        g.ellipse(q.x + q.k.width * 0.35, q.y, q.k.width * 0.55, 1.6, 0, 0, 7);
        g.fill();
        g.globalAlpha = 1;
        g.drawImage(q.k, Math.round(q.x - q.k.width / 2), Math.round(q.y - q.k.height));
      }
    };
    const back = rolling(w, h * 0.73, [[L * 0.8, h * 0.016, 1], [L * 0.31, h * 0.007, 4]]);
    snowfield(back, 0.36, 3);
    forest(back, w / 5, [h * 0.045, h * 0.085], 0.34, h * 0.02);
    const near = rolling(w, h * 0.81, [[L * 1.2, h * 0.034, 2.4], [L * 0.42, h * 0.012, 0.6]]);
    snowfield(near, 0.06, 31);
    const cx = Math.round(w * 0.64);
    const cy = Math.round(near[cx + 14]) + 6;
    forest(near, w / 26, [h * 0.11, h * 0.18], 0.1, h * 0.02, [cx + 18, 40]);
    house(g, cx, cy, night
      ? { wall: '#4a3540', shade: '#2c2030', roof: '#4d638f', dark: '#17111f', pane: '#ffcf73', door: '#6b4038', chimney: '#4a4256', snow: '#b9c9e8' }
      : { wall: '#a06a45', shade: '#74492f', roof: '#c4d4e4', dark: '#4a2e20', pane: '#ffe2a0', door: '#7d3f35', chimney: '#7d7674', snow: '#ffffff' });
    if (night) {
      const q = new Painting(w, h);
      glow(q, cx + 13, cy - 4, 40, '#ffb04a', 0.55, 1.4);
      g.drawImage(q.canvas(), 0, 0);
      for (const x of [cx + 3, cx + 18]) box(g, '#ffdf94', x, cy - 9, 4, 4);
    }
    const front = rolling(w, h * 0.93, [[L * 0.9, h * 0.03, 5], [L * 0.36, h * 0.012, 1.2]]);
    snowfield(front, 0, 77);
    // Big trees frame the edges and leave the middle open.
    const big = [h * 0.36, h * 0.28, h * 0.44, h * 0.31, h * 0.24].map((s) => pine(Math.round(s), ramp(leaves, 8), ramp(cap, 8), n, rand));
    [[0.03, 0], [0.1, 1], [0.97, 2], [0.89, 3], [0.17, 4]].forEach(([x, i]) => { const q = big[i]; g.drawImage(q, Math.round(x * w - q.width / 2), Math.round(front[Math.floor(x * w)] + 8 - q.height)); });
    // Cold haze lies in the valley, and drifts.
    const mist = night ? '#a3b8e8' : '#fbf6f6';
    const banks = [
      { img: haze(Math.round(w * 1.2), Math.round(h * 0.34), mist, n, { seed: 8, core: 0.7, strength: night ? 0.95 : 1.1 }), y: h * 0.46, v: 1.7 },
      { img: haze(Math.round(w * 1.35), Math.round(h * 0.2), mist, n, { seed: 61, size: 0.015, core: 0.6, strength: night ? 0.6 : 0.85 }), y: h * 0.69, v: -2.6 },
    ];
    // The lights shine on the snow, too.
    const shine = (() => { const q = new Painting(w, h); const green = ramp(['#46e0a0', '#46e0a0'], 2); for (let x = 0; x < w; x++) for (let y = Math.round(back[x]); y < h; y++) q.put(x, y, green, 1, smooth(0, h * 0.16, y - back[x]) * (0.03 + 0.1 * n(x * 0.014, y * 0.03))); return q.canvas(); })();
    return (o, t, m) => {
      o.drawImage(back0, 0, 0);
      const sheet = lights(t, m);
      if (night) o.globalCompositeOperation = 'lighter';
      o.drawImage(sheet, 0, 0);
      o.globalCompositeOperation = 'source-over';
      o.drawImage(far0, 0, 0);
      slide(o, banks[0].img, t * banks[0].v, banks[0].y);
      o.drawImage(g0, 0, 0);
      if (night) {
        o.globalAlpha = 0.6 + 0.4 * Math.sin(t * 0.3);
        o.drawImage(shine, 0, 0);
        o.globalAlpha = 1;
      }
      slide(o, banks[1].img, t * banks[1].v, banks[1].y);
      smoke(o, t, cx + 21, cy - 29, night ? '#a9b8dc' : '#ffffff');
    };
  },
};

/* ─── Green hills under a blue sky, the way an old computer started up ─── */

export const hills: Scene = {
  unit: UNIT,
  fps: 30,
  glide: true,
  setup(w, h, c, rand) {
    const night = c.dark;
    // Hills keep a wide screen's gentle shape on a phone.
    const L = Math.max(w, h * 1.5);
    const n = noiseOf(rand);
    const p = new Painting(w, h);
    const air = night ? '#2c4478' : '#c4def4';
    sky(p, night ? ['#050a24', '#0a1540', '#132561', '#22407f', '#3f619c'] : ['#1f5fc9', '#3b7fdc', '#669fe8', '#9cc4f0', '#dcebf6'], h * 0.7);
    if (night) {
      stars(p, (w * h) / 200, h * 0.6, rand, '#e2ebff');
      glow(p, w * 0.24, h * 0.18, h * 0.34, '#8fb0f0', 0.5);
      moon(p, w * 0.24, h * 0.18, Math.round(h * 0.046), n);
    }
    // Thin, high cloud, combed by the wind.
    const wisp = ramp(night ? ['#5f7cb8', '#8ba4d6'] : ['#ffffff', '#ffffff'], 2);
    for (let y = 0; y < h * 0.6; y++)
      for (let x = 0; x < w; x++) {
        const k = smooth(0.52, 0.8, fbm(n, x * 0.009 + y * 0.012 + 60, y * 0.045 - x * 0.004 + 20, 5)) * smooth(h * 0.6, h * 0.3, y);
        const q = Math.floor(k * 4 + (Painting.dot(x, y, (k * 4) % 1) ? 1 : 0)) / 4;
        if (q > 0) p.put(x, y, wisp, 0.5, q * (night ? 0.3 : 0.55));
      }
    const back = p.canvas();
    const [land, g] = layer(w, h);
    const grass = night ? ['#061a26', '#0c2e33', '#154640', '#28664f', '#5b9a78'] : ['#256b1c', '#3d8b22', '#5ea82c', '#8bc53e', '#c4e069'];
    const hill = (top: Float32Array, far: number, seed: number, lit: number) => {
      const q = new Painting(w, h);
      ground(q, top, ramp(hazy(grass, air, far), 12), (x, y, deep, slope) => {
        // Long soft folds in the ground, and the shadows of clouds passing over.
        const fold = fbm(n, (x + deep * 0.9) * 0.008 + seed, y * 0.016 + seed, 3) - 0.5;
        const shade = smooth(0.42, 0.66, fbm(n, x * 0.0065 + seed * 2, y * 0.019 + 9, 3));
        const blades = n(x * 0.62 + seed, y * 0.42) - 0.5;
        return lit + slope * 0.62 * (night ? -1 : 1) + fold * 0.7 - shade * 0.22 + blades * 0.13 + smooth(8, 0, deep) * 0.12 - smooth(h * 0.12, h * 0.42, deep) * 0.12;
      });
      g.drawImage(q.canvas(), 0, 0);
    };
    // A long far ridge, a low hill on the left, and the big one rising to the right.
    hill(rolling(w, h * 0.68, [[L * 0.8, h * 0.02, 2.2], [L * 0.29, h * 0.008, 0.5]]), 0.62, 4, 0.5);
    hill(rolling(w, h * 0.76, [[L * 1.5, h * 0.06, 0.9], [L * 0.6, h * 0.012, 3]]), 0.16, 23, 0.56);
    hill(rolling(w, h * 0.78, [[L * 1.7, h * 0.15, 3.6], [L * 0.7, h * 0.014, 5]]), 0, 51, 0.6);
    // Tiny yellow flowers in the near grass.
    if (!night) for (let i = 0; i < w / 5; i++) box(g, i % 3 ? '#f2e35c' : '#ffffff', rand() * w, h * (0.9 + rand() * 0.1));
    const white = ramp(night ? ['#1f3568', '#3a5490', '#6d8ac4', '#b4c8ee'] : ['#9dbde2', '#d2e3f3', '#f8fbfd', '#ffffff'], 9);
    // Their own numbers, so night and day have the same clouds in the same places.
    const own = seeded(29);
    const clouds = drifting(w, [0.62, 0.34, 0.46, 0.26, 0.54, 0.2].map((s, i) => ({ img: cumulus(Math.round(h * s), white, n, own, night ? [-0.6, -0.7] : [0.4, -0.85]), x: (i + own() * 0.5) / 6, y: h * (0.04 + ((i * 5) % 6) * 0.062), v: 0.7 + s * 2.2 })));

    return (o, t) => {
      o.drawImage(back, 0, 0);
      clouds(o, t);
      o.drawImage(land, 0, 0);
    };
  },
};
