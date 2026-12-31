import { box, flipped, layer, mix, sprite, type Scene } from './kit';
import { clamp, haze, noiseOf, Painting, ramp, rolling, slide, smooth } from './paint';

/**
 * Reef: pixel art in the same hand as the fish, since the fish are the ones this student has caught.
 * Dark outlines, three flat shades of each colour, no blending.
 */

export interface ReefFish { a: string[]; b: string[]; colors: Record<string, string>; big?: boolean; upside?: boolean; faint?: boolean; pace?: number }

/** Paints something flat, then draws the outline round it. The foot of it stays open, to sit in the sand. */
function outlined(w: number, h: number, line: string, paint: (g: CanvasRenderingContext2D) => void): HTMLCanvasElement {
  const [c, g] = layer(w, h);
  paint(g);
  const img = g.getImageData(0, 0, w, h).data;
  const on = (x: number, y: number) => x >= 0 && y >= 0 && x < w && y < h && img[(y * w + x) * 4 + 3] > 127;
  g.clearRect(0, 0, w, h);
  g.putImageData(new ImageData(new Uint8ClampedArray(img.map((v, i) => (i % 4 === 3 ? (v > 127 ? 255 : 0) : v))), w, h), 0, 0);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (!on(x, y) && (on(x + 1, y) || on(x - 1, y) || on(x, y + 1) || on(x, y - 1))) box(g, line, x, y);
  return c;
}

type Shades = [dark: string, mid: string, light: string];

/** Round, with grooves. */
const brain = (r: number, [dark, mid, light]: Shades, line: string) =>
  outlined(r * 2 + 4, r + 3, line, (g) => {
    for (let y = 0; y <= r; y++)
      for (let x = -r; x <= r; x++) {
        const yy = y - r;
        if (x * x + yy * yy > r * r + r * 0.6) continue;
        const lit = (-x * 0.55 - yy) / r;
        const groove = (Math.floor(x / 2 + Math.sin(yy * 0.9) * 1.2) + 40) % 3 === 0 && y > 2 && (yy + x + 80) % 4 !== 0;
        box(g, groove && lit < 0.95 ? dark : lit > 0.72 ? light : lit < 0.12 ? dark : mid, x + r + 2, y + 2);
      }
  });

/** A bunch of pipes with dark mouths. */
const pipes = (s: number, [dark, mid, light]: Shades, line: string) => {
  const w = Math.round(s * 1.5) + 4;
  const [c, g] = layer(w, s + 3);
  for (const [at, tall, r] of [[0.2, 0.62, 0.13], [0.82, 0.74, 0.14], [0.5, 1, 0.17]]) {
    const q = Math.max(2, Math.round(r * s));
    const t = Math.round(tall * s);
    const one = outlined(q * 2 + 3, t + 3, line, (o) => {
      box(o, mid, 1, 1, q * 2, t + 2);
      box(o, light, 2, 3, Math.max(1, Math.round(q * 0.5)), t);
      box(o, dark, q * 2 - Math.max(0, Math.round(q * 0.6)), 3, Math.max(1, Math.round(q * 0.6)) + 1, t);
      box(o, light, 1, 1, q * 2, 2);
      box(o, line, 2, 1, q * 2 - 2, 1);
    });
    g.drawImage(one, Math.round(at * (w - 4) - q) + 1, s + 3 - one.height);
  }
  return c;
};

/** Antlers. */
const antlers = (s: number, [dark, mid, light]: Shades, line: string) => {
  const w = Math.round(s * 1.3) + 4;
  return outlined(w, s + 4, line, (g) => {
    const go = (color: string, dx: number, cut: number) => {
      const grow = (x: number, y: number, a: number, len: number, r: number, left: number) => {
        for (let i = 0; i <= len; i++) box(g, color, x + Math.cos(a) * i - r / 2 + dx, y + Math.sin(a) * i, Math.max(1, Math.round(r) - cut), 2);
        if (left) for (const [t, l] of [[-0.62, 0.78], [0.5, 0.7]]) grow(x + Math.cos(a) * len, y + Math.sin(a) * len, a + t, len * l, r * 0.78, left - 1);
      };
      grow(w / 2, s + 3, -Math.PI / 2, s * 0.32, Math.max(3, s * 0.13), 3);
    };
    go(dark, 0, 0);
    go(mid, 0, 1);
    go(light, 0, 2);
  });
};

/** Waving fingers on a stub: two pictures to flick between. */
const anemone = (s: number, [dark, mid, light]: Shades, line: string) =>
  [0, 1].map((k) =>
    outlined(s * 2 + 4, s + 5, line, (g) => {
      for (let i = 0; i < 7; i++) {
        const u = (i - 3) / 3;
        const tall = Math.round(s * (0.95 - Math.abs(u) * 0.3));
        for (let j = 0; j < tall; j++) {
          const sway = Math.round(u * j * 0.55 + Math.sin(j * 0.6 + i + k * 1.6) * (j / tall) * 1.4);
          box(g, j > tall - 3 ? light : i % 2 ? mid : dark, s + 1 + u * s * 0.45 + sway, s + 1 - j, 2, 1);
        }
      }
      box(g, dark, s - s * 0.5 + 1, s, s + 2, 5);
    }),
  );

const STAR = ['....o....', '...oao...', '...oao...', 'ooooaoooo', 'oabaaabao', '.oabbbao.', '.oaabaao.', 'oaaoooaao', 'ooo...ooo'];

export const reef: Scene = {
  unit: 4,
  fps: 24,
  setup(w, h, c, rand, extra) {
    const night = c.dark;
    const n = noiseOf(rand);
    const line = night ? '#04101f' : '#2a2932';
    const [back, g] = layer(w, h);
    // Water in flat bands that melt into each other through a checker of dots.
    const bands = night ? ['#1b5c86', '#154e78', '#104069', '#0c3459', '#09294a', '#07203c', '#051930'] : ['#c4f4ee', '#9ee9e8', '#78dbe2', '#57cbdb', '#3fb8d1', '#2fa4c4', '#2590b4'];
    const water = new Painting(w, h);
    const blue = ramp(bands, bands.length);
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const v = ((y / h + (Math.sin(x / 26 + y / 40) * 0.6 + Math.sin(x / 11 + 2)) * 0.008) / 0.86) * (bands.length - 1);
        // Flat for most of a band, dots only near its end.
        const i = Math.floor(v);
        water.put(x, y, blue, (i + smooth(0.45, 1, v - i)) / (bands.length - 1));
      }
    g.drawImage(water.canvas(), 0, 0);
    // Rocks far off, as plain shapes with a lit edge.
    const cliff = (base: number, size: number, seed: number, color: string, edge: string) => {
      for (let x = 0; x < w; x += 2) {
        const v = n(x / 46 + seed, 1.5) * 0.7 + n(x / 15 + seed, 7.5) * 0.3;
        const y = Math.round((base - size * Math.max(0, v - 0.3) * 1.5) / 2) * 2;
        box(g, color, x, y, 2, h - y);
        box(g, edge, x, y, 2, 2);
      }
      // Its foot is lost in the haze.
      const p = new Painting(w, h);
      const veil = ramp([fog, fog], 2);
      for (let y = Math.round(base - size); y < h; y++) for (let x = 0; x < w; x++) if (Painting.dot(x, y, smooth(base - size * 0.75, base + size * 0.1, y) * 0.8)) p.put(x, y, veil, 1);
      g.drawImage(p.canvas(), 0, 0);
    };
    const fog = night ? '#12456a' : '#5cc3d4';
    cliff(h * 0.84, h * 0.4, 3.3, night ? '#0e385c' : '#4bb4cd', night ? '#14466e' : '#62c4d8');
    cliff(h * 0.92, h * 0.3, 31.7, night ? '#0b2c4a' : '#349dbb', night ? '#123c60' : '#4cb0ca');

    // The sea floor: sand in three shades, with ripples and pebbles.
    const [land, k] = layer(w, h);
    const sand = night ? ['#1c4a5e', '#286070', '#3f7f88'] : ['#e0b873', '#f2d595', '#fff0c0'];
    const floor = rolling(w, h * 0.875, [[w * 0.9, h * 0.022, 1.2], [w * 0.31, h * 0.01, 4]]).map(Math.round);
    for (let x = 0; x < w; x++) {
      box(k, line, x, floor[x] - 1);
      box(k, sand[1], x, floor[x], 1, h - floor[x]);
      box(k, sand[2], x, floor[x], 1, 2);
      box(k, sand[0], x, floor[x] + h * 0.09 + Math.sin(x / 23) * 2, 1, h);
    }
    for (let i = 0; i < w / 9; i++) { const x = Math.floor(rand() * w); const y = floor[x] + 4 + rand() * h * 0.11; box(k, rand() < 0.5 ? sand[0] : sand[2], x, y, 4 + Math.floor(rand() * 7), 1); }
    const at = (x: number) => floor[Math.floor(clamp(x, 0, 0.999) * w)];
    const put = (img: HTMLCanvasElement, x: number, sink = 0) => k.drawImage(img, Math.round(x * w - img.width / 2), at(x) + 3 + sink - img.height);

    const paint: Record<string, Shades> = night
      ? { pink: ['#8a2f66', '#c4548c', '#f08ab4'], orange: ['#93452c', '#cf6f42', '#f7a46c'], violet: ['#4b3c96', '#7b69cf', '#b0a2f4'], teal: ['#17615f', '#2c958c', '#68cdba'], yellow: ['#8f7426', '#cfaa40', '#f5da7c'] }
      : { pink: ['#c94377', '#f76f9c', '#ffb0c6'], orange: ['#d0602c', '#fb9150', '#ffc78d'], violet: ['#7b57c6', '#a886ee', '#d5c3ff'], teal: ['#138077', '#33b8a5', '#8ee5cd'], yellow: ['#cf9a1c', '#f7cb45', '#ffeb9a'] };
    const S = Math.max(12, Math.round(Math.min(h * 0.13, w * 0.12)));
    // One small group on each side, and the rest is open water.
    put(brain(Math.round(S * 0.62), paint.violet, line), 0.06, 5);
    put(antlers(Math.round(S * 1.5), paint.pink, line), 0.145);
    put(pipes(Math.round(S * 1.25), paint.orange, line), 0.93, 1);
    put(brain(Math.round(S * 0.42), paint.teal, line), 0.855, 6);
    const waving = [{ img: anemone(Math.round(S * 0.42), paint.pink, line), x: 0.7 }];
    k.drawImage(sprite(STAR, { o: line, a: paint.orange[1], b: paint.orange[2] }), Math.round(w * 0.36), at(0.36) + 7);

    const kelp = [[0.015, 0.52], [0.985, 0.6], [0.905, 0.34]].map(([x, tall], i) => ({ x: Math.round(x * w), y: at(x) + 3, n: Math.round((h * tall) / 2) * 2, o: i * 1.9 }));
    const weed = night ? ['#10504a', '#1d7a66', '#3fa888'] : ['#1d8264', '#33ad7c', '#83dc9b'];

    const mine = ((extra?.fish ?? []) as ReefFish[]).map((f) => { const make = (rows: string[]) => { const img = sprite(rows, f.colors); return { right: img, left: flipped(img) }; }; return { ...f, frames: [make(f.a), make(f.b)] }; });
    // Everyone caught gets a turn: a fish that swims off comes back as the next one along.
    const many = Math.min(mine.length, Math.max(3, Math.round(w / 68)), 7);
    const start = Math.floor(rand() * Math.max(1, mine.length));
    let next = start + many;
    // Rows to swim in, so they don't pile up.
    const lane = (i: number) => h * (0.12 + (((i * 5) % 8) / 8) * 0.62);
    const swimmers = Array.from({ length: many }, (_, i) => ({ who: (start + i) % mine.length, x: ((i + 0.3 + rand() * 0.5) / many) * w, y: lane(i) + rand() * 6, v: 7 + rand() * 7, dir: rand() < 0.5 ? 1 : -1, o: rand() * 9, dx: 0, dy: 0 }));
    // Far away, only shapes.
    const far = mix(bands[4], night ? '#5fa0c8' : '#1d7a9c', 0.72);
    const school = Array.from({ length: 7 }, () => ({ x: rand() * 58, y: rand() * 22, o: rand() * 9 }));
    const bubbles = Array.from({ length: Math.round(w / 48) }, (_, i) => ({ x: [0.145, 0.93][i % 2] * w + (rand() - 0.5) * 12, o: rand(), v: 0.05 + rand() * 0.05, r: Math.floor(rand() * 3) }));
    const BUBBLE = [sprite(['a'], { a: '#ffffff' }), sprite(['.a.', 'a.a', '.a.'], { a: '#ffffff' }), sprite(['.aaa.', 'ab..a', 'a...a', 'a...a', '.aaa.'], { a: '#ffffff', b: '#ffffff' })];
    // Haze that hangs in the water: a thick bank low down, a thin one higher up, drifting past each other.
    const banks = [
      { img: haze(Math.round(w * 1.3), Math.round(h * 0.5), night ? '#2c7396' : '#d4f7f3', n, { seed: 21, size: 0.016, core: 0.72, strength: night ? 0.62 : 0.8 }), y: h * 0.42, v: 2.2 },
      { img: haze(Math.round(w * 1.5), Math.round(h * 0.44), night ? '#256488' : '#e6fbf6', n, { seed: 77, size: 0.013, core: 0.5, strength: night ? 0.4 : 0.52 }), y: h * 0.08, v: -1.5 },
    ];
    const front = haze(Math.round(w * 1.2), Math.round(h * 0.3), night ? '#2f7a9a' : '#dcf8f2', n, { seed: 130, size: 0.02, core: 0.6, strength: night ? 0.36 : 0.44 });
    const motes = Array.from({ length: Math.round(w / 9) }, () => ({ x: rand() * w, y: rand() * h * 0.85, o: rand() * 9, v: 1 + rand() * 2 }));
    let was = -1;
    return (o, t, m) => {
      const dt = was < 0 ? 0 : clamp(t - was, 0, 0.1);
      was = t;
      // Things that sway do it in steps, like a drawn animation.
      const beat = Math.floor(t * 5) / 5;
      // Everything far off wavers, a row at a time, the way things do through moving water.
      for (let y = 0; y < h; y += 2) {
        const k2 = Math.round(Math.sin(y * 0.11 + t * 0.9) * 1.1 + Math.sin(y * 0.043 - t * 0.6) * 1.3);
        o.drawImage(back, 0, y, w, 2, k2 - 3, y, w + 6, 2);
      }
      // Shafts of light: flat, slanted, coming and going.
      o.fillStyle = night ? '#8fd0ff' : '#ffffff';
      for (let i = 0; i < 5; i++) {
        const k2 = Math.max(0, Math.sin(beat * 0.35 + i * 2.1));
        o.globalAlpha = Math.round(k2 * 4) * (night ? 0.018 : 0.045);
        const [x, wide] = [w * (0.04 + i * 0.2), 10 + ((i * 7) % 5) * 5];
        for (let y = 0; y < h * 0.8; y += 2) o.fillRect(Math.round(x + y * 0.5), y, wide + Math.round(y * 0.12), 2);
      }
      o.globalAlpha = 1;
      const lead = ((t * 5) % (w + 160)) - 80;
      o.fillStyle = far;
      for (const q of school) { const [x, y] = [Math.round(lead + q.x), Math.round(h * 0.42 + q.y + Math.sin(beat + q.o) * 2)]; o.fillRect(x, y, 5, 3); o.fillRect(x + 1, y - 1, 3, 1); o.fillRect(x - 2, y - 1 + (Math.floor(t * 3 + q.o) % 2), 2, 3); }
      for (const b of banks) slide(o, b.img, t * b.v, b.y);
      // Specks hanging in the light.
      o.fillStyle = night ? '#a9e4ee' : '#ffffff';
      for (const q of motes) { o.globalAlpha = 0.16 + 0.3 * Math.max(0, Math.sin(t * 0.8 + q.o * 3)); o.fillRect(Math.round((q.x + t * q.v) % w), Math.round(q.y + Math.sin(t * 0.4 + q.o) * 4), 1, 1); }
      o.globalAlpha = 1;
      for (const q of kelp) {
        const bend = (i: number) => Math.round((q.x + Math.sin(beat * 0.8 + q.o + i / 17) * (i / q.n) * 6) / 1);
        // Outline first, then the stalk and its leaves over it.
        for (const pass of [0, 1])
          for (let i = 0; i < q.n; i += 2) {
            const [x, y] = [bend(i), q.y - i];
            const leaf = i % 10;
            const side = Math.floor(i / 10) % 2 ? 1 : -1;
            const len = i > q.n - 6 ? 0 : [2, 6, 7, 5, 0][leaf / 2];
            if (!pass) {
              o.fillStyle = line;
              o.fillRect(x - 1, y - 1, 5, 4);
              if (len) o.fillRect(side > 0 ? x + 2 : x - len, y - 1, len + 2, 4);
            } else {
              if (len) { o.fillStyle = weed[1]; o.fillRect(side > 0 ? x + 3 : x - len + 1, y, len - 1, 2); if (leaf === 4) { o.fillStyle = weed[2]; o.fillRect(side > 0 ? x + 3 : x - len + 1, y, len - 1, 1); } }
              o.fillStyle = weed[0];
              o.fillRect(x, y, 3, 2);
              o.fillStyle = weed[1];
              o.fillRect(x, y, 1, 2);
            }
          }
      }
      for (const s of swimmers) {
        const f = mine[s.who];
        const z = f.big ? 2 : 1;
        s.x += s.v * (f.pace ?? 1) * s.dir * dt;
        if (s.x > w + 14 * z || s.x < -14 * z) {
          s.who = next++ % mine.length;
          s.dir = Math.random() < 0.5 ? 1 : -1;
          s.x = s.dir > 0 ? -13 * z : w + 13 * z;
          s.y = lane(Math.floor(Math.random() * 8)) + Math.random() * 6;
          s.v = 7 + Math.random() * 7;
          s.dx = s.dy = 0;
        }
        const y = s.y + Math.sin(t * 0.7 + s.o) * 3;
        // They shy away from the mouse, and drift back.
        const [ax, ay] = [s.x + s.dx - m.x, y + s.dy - m.y];
        const d = Math.hypot(ax, ay) || 1;
        if (d < 22) { s.dx += (ax / d) * 1.7; s.dy += (ay / d) * 1.7; }
        s.dx *= 0.95;
        s.dy *= 0.95;
        const img = f.frames[Math.floor(t * 3.4 + s.o) % 2][s.dir > 0 ? 'right' : 'left'];
        o.save();
        o.translate(Math.round(s.x + s.dx), Math.round(y + s.dy));
        if (f.upside) o.scale(1, -1);
        if (f.faint) o.globalAlpha = 0.45 + Math.sin(t) * 0.25;
        o.drawImage(img, Math.round((-img.width * z) / 2), Math.round((-img.height * z) / 2), img.width * z, img.height * z);
        o.restore();
      }
      for (const q of waving) { const img = q.img[Math.floor(t * 1.6 + q.x * 9) % 2]; o.drawImage(img, Math.round(q.x * w - img.width / 2), at(q.x) + 4 - img.height); }
      o.drawImage(land, 0, 0);
      slide(o, front, t * 3.4, h * 0.7);
      o.globalAlpha = night ? 0.6 : 0.9;
      for (const b of bubbles) {
        const q = (t * b.v + b.o) % 1;
        const img = BUBBLE[b.r];
        o.drawImage(img, Math.round(b.x + Math.sin(beat * 1.6 + b.o * 9) * 2), Math.round(h * (0.86 - q * 0.92)));
      }
      o.globalAlpha = 1;
    };
  },
};
