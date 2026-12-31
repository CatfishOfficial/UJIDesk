import { box, layer, mix, seeded, sprite, type Scene } from './kit';
import { clamp, fbm, glow, haze, hazy, moon, noiseOf, Painting, puffs, ramp, sky, slide, smooth, stars, UNIT, type Noise, type Puff, type Ramp } from './paint';
import { drifting, smoke } from './land';

/* ─── Meadow: a real valley, seen from a rise. The ground is a height map walked into the distance. ─── */

/** An oak: many small lumps in a broad, uneven crown that comes down nearly to the grass. */
function oak(size: number, c: Ramp, bark: string, n: Noise, rand: () => number, sun: [number, number]): HTMLCanvasElement {
  const w = Math.max(3, Math.round(size * (0.95 + rand() * 0.45)));
  const list: Puff[] = [];
  const many = size < 10 ? 5 : 20;
  for (let i = 0; i < many; i++) {
    // Lumps fill a dome: wide in the middle, narrower on top, ragged underneath.
    const a = rand() * Math.PI * 2, d = Math.sqrt(rand());
    const y = 0.45 + Math.sin(a) * d * 0.3;
    list.push({ x: w * (0.5 + Math.cos(a) * d * (y < 0.4 ? 0.26 : 0.34)), y: size * y, r: size * (size < 10 ? 0.26 : 0.1 + rand() * 0.09) });
  }
  const crown = puffs(w, size, list, c, n, { sun, rough: 0.9, grain: Math.max(0.3, 5 / size), floor: size * 0.9, dark: 0.5, seed: rand() * 200 });
  const [k, g] = layer(w, size);
  const t = Math.max(1, Math.round(size / 17));
  g.fillStyle = bark;
  g.fillRect(Math.round(w / 2 - t / 2), Math.round(size * 0.55), t, size);
  if (size > 26) { g.fillRect(Math.round(w / 2 - t * 1.6), Math.round(size * 0.62), t, Math.round(size * 0.14)); g.fillRect(Math.round(w / 2 + t * 0.8), Math.round(size * 0.58), t, Math.round(size * 0.16)); }
  g.drawImage(crown, 0, 0);
  return k;
}

/** A stone cottage, small and far enough off to need no outlines. */
function cottage(c: { lit: string; shade: string; roof: string; roofDark: string; pane: string }, n: Noise): HTMLCanvasElement {
  const p = new Painting(26, 19);
  const [lit, shade, roof, side] = [ramp([mix('#000000', c.lit, 0.24), c.lit], 5), ramp([mix('#000000', c.shade, 0.24), c.shade], 5), ramp([c.roofDark, c.roof], 5), ramp([mix('#000000', c.roofDark, 0.3), c.roofDark], 4)];
  for (let y = 0; y < 19; y++)
    for (let x = 0; x < 26; x++) {
      const g = n(x * 0.9 + 3, y * 0.9);
      const slope = 4 + Math.abs(x - 4.5) * 1.15;
      if (y >= 10 && x > 8 && x < 25) p.put(x, y, lit, 0.55 + g * 0.5 - (y === 10 ? 0.5 : 0));
      else if (y >= slope && x < 9 && x > 0) p.put(x, y, shade, 0.4 + g * 0.5);
      else if (y >= 4 && y < 10 && x >= 4 + (y - 4) * 0.85 && x < 20 + (y - 4) * 0.95) p.put(x, y, roof, 0.4 + g * 0.6 - (y % 2 ? 0.12 : 0));
      else if (y >= slope - 1.6 && x < 5 && y < 11) p.put(x, y, side, 0.4 + g * 0.5);
    }
  const k = p.canvas();
  const g = k.getContext('2d')!;
  box(g, mix('#000000', c.shade, 0.15), 15, 1, 3, 5);
  box(g, mix('#000000', c.shade, 0.4), 17, 1, 1, 5);
  for (const x of [11, 20]) box(g, c.pane, x, 13, 2, 3);
  box(g, c.pane, 4, 13, 1, 2);
  box(g, mix('#000000', c.roofDark, 0.45), 15, 13, 3, 6);
  return k;
}

export const meadow: Scene = {
  unit: UNIT,
  fps: 24,
  glide: true,
  setup(w, h, c, rand) {
    const night = c.dark;
    const L = Math.max(w, h * 1.5);
    const n = noiseOf(rand);
    const sun: [number, number] = [0.62, -0.62];
    const air = night ? '#3a4684' : '#cfe0ea';
    const horizon = h * 0.5;

    // Sky.
    const p = new Painting(w, h);
    sky(p, night ? ['#080c26', '#0f173e', '#1b2759', '#313d7a', '#565a9a'] : ['#3f86cf', '#6ba6de', '#9cc5e9', '#cbdfea', '#f6ead0'], h * 0.56);
    const [mx, my] = [Math.min(w * 0.86, L * 0.8), h * 0.17];
    if (night) {
      stars(p, (w * h) / 260, h * 0.5, rand, '#e6e9ff');
      glow(p, mx, my, h * 0.36, '#8f93e6', 0.5);
      moon(p, mx, my, Math.round(h * 0.038), n);
    } else {
      glow(p, mx, my, h * 0.66, '#fff3cf', 0.85);
      glow(p, mx, my, h * 0.1, '#ffffff', 2.4);
    }
    const back = p.canvas();

    // Clouds, each its own shape and at its own pace: big ones hang near and move faster, small ones crawl along the horizon.
    const puff = ramp(night ? ['#28315f', '#3f4a86', '#6870b0', '#a3a9dc'] : ['#93a9c4', '#bccbdc', '#e6ecf1', '#fffdf6', '#ffffff'], 10);
    const cloud = (cw: number, ch: number, seed: number) => {
      const q = new Painting(cw, ch);
      const k = 1.5 / ch;
      const thick = (x: number, y: number) => {
        const [u, v] = [(x / cw) * 2 - 1, y / ch];
        // Heaped in the middle, thin at the ends, and nearly flat underneath.
        const heap = 1 - u * u * 1.15 - Math.max(0, 0.62 - v) ** 2 * 3.2 - Math.max(0, v - 0.62) ** 2 * 16;
        return fbm(n, x * k + seed, y * k * 1.5 + seed, 6) - 0.76 + heap * 0.36;
      };
      for (let y = 0; y < ch; y++)
        for (let x = 0; x < cw; x++) {
          const edge = smooth(0, 5, Math.min(x, cw - 1 - x, y, ch - 1 - y));
          const d = thick(x, y) - (1 - edge) * 0.1;
          if (d < -0.02) continue;
          const a = smooth(-0.02, 0.06, d);
          const f = Math.floor(a * 6 + (Painting.dot(x, y, (a * 6) % 1) ? 1 : 0)) / 6;
          // Thin edges toward the sun glow; thick middles and undersides are grey.
          if (f > 0) q.put(x, y, puff, 0.66 + (d - thick(x + 4, y - 4)) * 4.2 - smooth(0.08, 0.3, d) * 0.22 - smooth(0.5, 0.85, y / ch) * 0.2, f * 0.96);
        }
      return q.canvas();
    };
    const own = seeded(29);
    const clouds = drifting(w, [[0.12, 0.98, 0.02, 3.1], [0.62, 0.74, 0.1, 2.2], [0.9, 0.5, 0.03, 2.7], [0.36, 0.42, 0.24, 1.25], [0.8, 0.36, 0.28, 0.95], [0.08, 0.3, 0.33, 0.7], [0.52, 0.24, 0.37, 0.42], [0.27, 0.18, 0.41, 0.28]].map(([x, size, y, v], i) => {
      const cw = Math.round(h * size * 0.8);
      return { img: cloud(cw, Math.round(cw * (0.34 + own() * 0.1)), 30 + i * 23.7), x, y: h * y, v };
    }));

    // The land. x runs right, z into the distance; both in the same units as height.
    const F = h * 1.05;
    const bank = (z: number) => Math.sin(z * 0.34 + 0.5) * (1.1 + z * 0.09) + Math.sin(z * 0.13) * 2.2 + 1.2;
    const height = (x: number, z: number) => {
      const off = Math.abs(x - bank(z));
      const valley = smooth(0.3, 9 + z * 0.1, off);
      return (fbm(n, x * 0.115 + 50, z * 0.115 + 50, 3) - 0.42) * 2.3 * valley + valley * 0.95 + smooth(16, 52, z) * (0.8 + 5.2 * fbm(n, x * 0.042 + 9, z * 0.05 + 3, 3) ** 1.5) * smooth(0, 14, off) - 0.75;
    };
    const eye = 1.75;
    const land = new Painting(w, h);
    const depth = new Float32Array(w * h).fill(1e9);
    const LEVELS = 9;
    const greens = night ? ['#0a1c2c', '#12303a', '#1e4a48', '#37705c', '#6aa287'] : ['#2c5a2a', '#47772f', '#6c9a3c', '#97b950', '#cdd67c'];
    const dry = night ? ['#141f34', '#24354a', '#3d5562', '#66827c', '#92aa98'] : ['#5b6a2c', '#83893a', '#aeaa50', '#d0c670', '#ebe0a0'];
    const water = night ? ['#141d48', '#27346e', '#4a5597', '#9aa4dc', '#dfe4ff'] : ['#4b7fa4', '#76a8c8', '#a9cde0', '#dcebf0', '#ffffff'];
    const by = (keys: string[], steps: number) => Array.from({ length: LEVELS }, (_, i) => ramp(hazy(keys, air, (i / (LEVELS - 1)) * 0.86), steps));
    const [G, D, W] = [by(greens, 12), by(dry, 12), by(water, 8)];
    const glints: { x: number; y: number; o: number; z: number }[] = [];
    const steps: number[] = [];
    for (let z = 1.15; z < 64; z *= 1 + 0.01 + 0.004 * smooth(3, 30, z)) steps.push(z);
    for (let x = 0; x < w; x++) {
      let top = h;
      let was = steps[0];
      for (const z of steps) {
        const wx = ((x - w / 2) / F) * z;
        const y0 = height(wx, z);
        const wide = 0.22 + z * 0.012;
        const off = Math.abs(wx - bank(z)) / wide;
        const y = Math.round(horizon + ((eye - y0) / z) * F * 0.62);
        if (y < top) {
          const e = 0.05 + z * 0.012;
          const sx = (height(wx + e, z) - y0) / e, sz = (height(wx, z + e) - y0) / e;
          // Light comes from the right and a little behind the hills.
          const lit = 0.5 - sx * 0.92 + sz * 0.1;
          const shade = smooth(0.45, 0.63, fbm(n, wx * 0.16 + 80, z * 0.16 + 80, 3));
          const field = fbm(n, wx * 0.3 + 120, z * 0.3 + 20, 3);
          const mist = clamp(1 - Math.exp(-(z - 2) / 24));
          const wet = off < 1;
          for (let i = Math.max(0, y); i < top; i++) {
            const at = z + (was - z) * ((i - y) / (top - y));
            const m = Math.min(LEVELS - 1, Math.floor(mist * (LEVELS - 1) + (Painting.dot(x, i, (mist * (LEVELS - 1)) % 1) ? 1 : 0)));
            depth[i * w + x] = at;
            if (wet) {
              const ripple = n(wx * 3, z * 9) * 0.35 + n(x * 0.12, i * 0.9) * 0.4;
              land.put(x, i, W[m], 0.36 + ripple - smooth(0.72, 1, off) * 0.5);
              if (rand() < 0.03) glints.push({ x, y: i, o: rand() * 40, z: depth[i * w + x] });
              continue;
            }
            // Tufts: fine in the distance, long streaks up close.
            const near = smooth(9, 1.5, z);
            const tuft = n(x * (0.95 - near * 0.2), i * (0.8 - near * 0.45) + x * 0.07) - 0.5;
            const clump = fbm(n, wx * 2.4 + 7, z * 2.4 + 7, 3) - 0.5;
            const v = lit + 0.1 - shade * 0.2 + tuft * (0.12 + near * 0.26) + clump * (0.3 + near * 0.25) - smooth(1.7, 1, off) * 0.22;
            land.put(x, i, field + tuft * 0.16 * (1 - near) + (rand() - 0.5) * 0.09 * near > 0.57 ? D[m] : G[m], v);
          }
          top = Math.max(0, y);
        }
        was = z;
      }
      // Two blue ranges behind everything.
      for (const [k, tall, at] of [[1, 0.085, 5], [0.72, 0.05, 90]] as const) {
        const crest = horizon + h * 0.03 - h * tall * (0.35 + 1.15 * fbm(n, (x / L) * 7 * (1.6 - k) + at, at, 5));
        const range = ramp(hazy(night ? ['#1c2858', '#31407a'] : ['#6f93b4', '#a2bdd0'], air, 0.86 - k * 0.3 + 0.12), 6);
        for (let y = Math.round(crest); y < top; y++) if (depth[y * w + x] > 1e8) {
          const [dx, dy] = [fbm(n, x * 0.05 + at, y * 0.05, 4), fbm(n, x * 0.05 + at + 0.12, y * 0.05 - 0.06, 4)];
          land.put(x, y, range, 0.42 + (dy - dx) * 4 + smooth(crest, horizon + h * 0.06, y) * 0.35);
          if (k === 0.72) depth[y * w + x] = 1e7;
        }
      }
    }

    // Trees, near ones hiding far ones, each kept behind the hills in front of it.
    const leaf = night ? ['#06121f', '#0e2833', '#1b4245', '#356a5f'] : ['#17361f', '#2b562a', '#4f7f36', '#93b254'];
    const olive = night ? ['#0a1524', '#16283a', '#2a444c', '#4a6f68'] : ['#2b3a1c', '#4d5e28', '#7a8a3a', '#b7bd62'];
    const SIZES = Array.from({ length: 15 }, (_, i) => 3 * 1.27 ** i);
    const made = new Map<string, ImageData>();
    const kindOf = (size: number, z: number, k: number) => {
      const s = SIZES.reduce((a, b) => (Math.abs(b - size) < Math.abs(a - size) ? b : a));
      const m = Math.round(clamp(1 - Math.exp(-(z - 2) / 24)) * 7);
      const id = `${s}/${m}/${k}`;
      let img = made.get(id);
      if (!img) {
        const far = (m / 7) * 0.84;
        const can = oak(Math.round(s), ramp(hazy(k === 2 ? olive : leaf, air, far), 9), mix(air, night ? '#0b1020' : '#3d3226', far), n, rand, sun);
        img = can.getContext('2d')!.getImageData(0, 0, can.width, can.height);
        made.set(id, img);
      }
      return img;
    };
    const px = land.img.data;
    const blit = (img: ImageData, x: number, y: number, z: number) => {
      for (let j = 0; j < img.height; j++)
        for (let i = 0; i < img.width; i++) {
          const [a, b] = [x + i, y + j];
          if (a < 0 || b < 0 || a >= w || b >= h) continue;
          const s = (j * img.width + i) * 4, o = (b * w + a) * 4;
          if (img.data[s + 3] < 128 || depth[b * w + a] < z - 0.12) continue;
          px[o] = img.data[s]; px[o + 1] = img.data[s + 1]; px[o + 2] = img.data[s + 2]; px[o + 3] = 255;
          depth[b * w + a] = z;
        }
    };
    const foot = (x: number, z: number): [number, number] => [w / 2 + (x / z) * F, horizon + ((eye - height(x, z)) / z) * F * 0.62];
    const plants: { x: number; z: number; tall: number; k: number }[] = [];
    // Where the cottage stands: on the left, off the river.
    const home = { x: -2.7 * Math.min(1, w / 520), z: 9.5 };
    const grow = (x: number, z: number, tall: number, k: number) => {
      if (Math.abs(x - bank(z)) < 0.5 + z * 0.02) return;
      if (Math.abs(x - home.x - 0.2) < 1 && z < home.z + 0.3 && z > 4) return;
      plants.push({ x, z, tall, k });
    };
    for (let i = 0; i < 2600; i++) {
      const z = 7 + rand() ** 0.8 * 50;
      const x = (rand() - 0.5) * (w / F) * z * 1.1;
      const wood = fbm(n, x * 0.2 + 200, z * 0.2 + 200, 3);
      if (wood > 0.565 || (wood > 0.5 && rand() < 0.06)) grow(x, z, 0.55 + rand() * 0.5, Math.floor(rand() * 3));
    }
    // Willows and bushes keep to the river.
    for (let i = 0; i < 90; i++) { const z = 5 + rand() * 30; grow(bank(z) + (rand() < 0.5 ? -1 : 1) * (0.55 + z * 0.022 + rand() * 0.5), z, 0.2 + rand() * 0.5, 2); }
    // A few by hand: a grove by the cottage, and two big ones that frame the view.
    grow(home.x - 0.75, home.z + 0.4, 1.15, 0);
    grow(home.x + 1.15, home.z + 0.9, 0.95, 1);
    grow(home.x - 1.5, home.z + 1.2, 0.9, 2);
    const edge = w / 2 / F;
    grow(edge * 4.6 * 0.88, 4.6, 1.1, 1);
    grow(edge * 6.2 * 0.72, 6.2, 0.95, 0);
    grow(-edge * 5.4 * 0.93, 5.4, 1.05, 0);
    plants.sort((a, b) => b.z - a.z);
    // Shadows first, long and to the left. Two on one spot are no darker than one.
    const shaded = new Uint8Array(w * h);
    for (const q of plants) {
      const [sx, sy] = foot(q.x, q.z);
      const r = (q.tall / q.z) * F * 0.5;
      if (r < 1.2) continue;
      for (let y = Math.floor(sy - r * 0.2); y <= sy + r * 0.24; y++)
        for (let x = Math.floor(sx - r * 2); x < sx + r * 0.7; x++) {
          if (x < 0 || y < 0 || x >= w || y >= h || Math.abs(depth[y * w + x] - q.z) > q.z * 0.2) continue;
          const d = ((x - sx + r * 0.65) / (r * 1.3)) ** 2 + ((y - sy) / (r * 0.22)) ** 2;
          if (d > 1 || !Painting.dot(x, y, (1 - d) * 2.2)) continue;
          if (shaded[y * w + x]) continue;
          shaded[y * w + x] = 1;
          const o = (y * w + x) * 4;
          const k = 0.34 * Math.exp(-(q.z - 4) / 26);
          px[o] *= 1 - k; px[o + 1] *= 1 - k * 0.88; px[o + 2] *= 1 - k * 0.6;
        }
    }
    const hut = cottage(night ? { lit: '#7d7ea8', shade: '#494a78', roof: '#4e4a74', roofDark: '#322f58', pane: '#ffd27a' } : { lit: '#efe3cb', shade: '#b7a68c', roof: '#a9674a', roofDark: '#74452f', pane: '#40525c' }, n);
    const hutImg = hut.getContext('2d')!.getImageData(0, 0, hut.width, hut.height);
    const [hx, hy] = foot(home.x, home.z).map(Math.round);
    let built = false;
    for (const q of plants) {
      if (!built && q.z < home.z) { blit(hutImg, hx - 10, hy - 18, home.z - 0.4); built = true; }
      const [sx, sy] = foot(q.x, q.z);
      const img = kindOf((q.tall / q.z) * F, q.z, q.k);
      blit(img, Math.round(sx - img.width / 2), Math.round(sy - img.height) + 1, q.z);
    }
    if (night) glow(land, hx + 2, hy - 4, 26, '#ffb85c', 0.5, 1.3);
    const scene = land.canvas();
    const g = scene.getContext('2d')!;
    if (night) for (const x of [11, 20, 4]) box(g, '#ffe09a', hx - 10 + x, hy - 5, x === 4 ? 1 : 2, x === 4 ? 2 : 3);
    const mist = haze(Math.round(w * 1.3), Math.round(h * 0.17), night ? '#7f8ccc' : '#fbf6e6', n, { seed: 33, core: 0.6, strength: night ? 0.42 : 0.5 });

    // The grass in front bends in the wind, and away from the mouse.
    const petals = night ? ['#9c93e8', '#c9b4f0', '#8fc0f0'] : ['#f3efe2', '#f3efe2', '#e9c53c', '#d8506a', '#9a83d6'];
    const tones = (night
      ? [['#0b1f2c', '#1a3d42'], ['#102b36', '#27564f'], ['#173a40', '#3b7462'], ['#1a2c40', '#4d6f70']]
      : [['#26481f', '#4f7f2c'], ['#355f25', '#77a23a'], ['#487a2c', '#a5c356'], ['#6b6a2c', '#cdbf6c']]) as [string, string][];
    const blades = Array.from({ length: Math.round(w * 2) }, () => {
      const y = h + 3 - rand() ** 1.4 * h * 0.1;
      const kind = rand();
      return { x: rand() * w, y, n: Math.round(h * (0.028 + rand() * 0.05) * (kind < 0.1 ? 1.35 : 1)), f: kind < 0.055 ? petals[Math.floor(rand() * petals.length)] : '', seed: kind > 0.9, c: kind > 0.9 ? 3 : Math.floor(rand() ** 1.2 * 3), bow: (rand() - 0.5) * 0.5, push: 0 };
    }).sort((a, d) => a.y - d.y);
    const WINGS = [sprite(['aa.aa', 'aa.aa', '.a.a.'], { a: '#ffffff' }), sprite(['.a.a.', '.a.a.', '.a.a.'], { a: '#ffffff' })];
    const tinted = (img: HTMLCanvasElement, color: string) => { const [k, q] = layer(5, 3); q.drawImage(img, 0, 0); q.globalCompositeOperation = 'source-in'; q.fillStyle = color; q.fillRect(0, 0, 5, 3); return k; };
    const flies = Array.from({ length: night ? 34 : 5 }, (_, i) => ({ x: rand() * w, y: h * (0.68 + rand() * 0.26), o: rand() * 99, img: WINGS.map((q) => tinted(q, ['#f2efe4', '#e8a13c', '#f6f4ec', '#7f9fd8'][i % 4])) }));
    const spark = (() => { const q = new Painting(17, 17); glow(q, 8, 8, 8, '#ffe27a', 0.9); return q.canvas(); })();
    // A few glints at a time wander over the water.
    const open = glints.filter((q) => depth[q.y * w + q.x] === q.z && depth[q.y * w + q.x + 1] < 1e6);
    const shine = open.filter((_, i) => i % Math.max(1, Math.floor(open.length / 130)) === 0);
    return (o, t, m2) => {
      o.drawImage(back, 0, 0);
      clouds(o, t);
      o.drawImage(scene, 0, 0);
      o.fillStyle = night ? '#e6eaff' : '#ffffff';
      for (const q of shine) if (Math.sin(t * 1.3 + q.o) > 0.72) o.fillRect(q.x, q.y, 2, 1);
      slide(o, mist, t * 1.4, horizon + h * 0.015);
      smoke(o, t, hx + 6, hy - 18, night ? '#9aa0d8' : '#ffffff');
      for (const q of blades) {
        const away = q.x - m2.x;
        const reach = 30;
        const want = m2.y > h * 0.82 && Math.abs(away) < reach ? Math.sign(away || 1) * (1 - Math.abs(away) / reach) * q.n * 0.9 : 0;
        q.push += (want - q.push) * (want ? 0.35 : 0.07);
        const lean = (Math.sin(t * 1.2 + q.x / 34) + Math.sin(t * 0.47 + q.x / 90) * 1.2 + q.bow * 3) * q.n * 0.09 + q.push;
        const up = q.n - Math.abs(q.push) * 0.35;
        const turn = up * 0.55;
        o.fillStyle = tones[q.c][0];
        // One stroke per column the blade crosses, not one per pixel. The top catches the light.
        let [from, at, lit] = [0, Math.round(q.x), false];
        for (let i = 1; i <= up; i++) {
          const x = Math.round(q.x + (lean * i * i) / (q.n * q.n));
          const flip = !lit && i > turn;
          if (x === at && i < up - 1 && !flip) continue;
          o.fillRect(at, Math.round(q.y) - i + 1, 1, i - from);
          from = i;
          at = x;
          if (flip) { lit = true; o.fillStyle = tones[q.c][1]; }
        }
        const [x, y] = [Math.round(q.x + lean), Math.round(q.y - up)];
        if (q.f) {
          o.fillStyle = q.f;
          o.fillRect(x - 1, y, 3, 2);
          o.fillRect(x, y - 1, 1, 1);
          box(o, night ? '#ffe9b0' : mix('#7a4b14', q.f, 0.5), x, y + 1);
        } else if (q.seed) o.fillRect(x, y - 2, 1, 4);
      }
      for (const q of flies) {
        const x = q.x + Math.sin(t * 0.31 + q.o) * 44 + Math.sin(t * 1.3 + q.o) * 6;
        const y = q.y + Math.cos(t * 0.43 + q.o * 2) * 17 + Math.sin(t * 2.1 + q.o) * 2;
        if (night) {
          const k = Math.sin(t * 1.1 + q.o * 5);
          if (k < -0.1) continue;
          o.globalAlpha = Math.min(1, (k + 0.1) * 3);
          o.drawImage(spark, Math.round(x) - 8, Math.round(y) - 8);
          box(o, '#fffbe0', x, y);
          o.globalAlpha = 1;
        } else {
          o.drawImage(q.img[Math.floor(t * 9 + q.o) % 2], Math.round(x), Math.round(y));
          box(o, '#33283a', Math.round(x) + 2, y, 1, 3);
        }
      }
    };
  },
};
