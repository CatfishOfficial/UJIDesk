import { layer, type Pointer } from './kit';
import { clamp, type Noise } from './paint';

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((n) => (n + 0.5) / 16);

/** A curtain of light: how low it hangs, how tall it is, how it folds. */
const CURTAINS = [
  { y: 0.5, tall: 0.46, wave: 0.1, len: 118, speed: 0.11, o: 0.6, k: 1 },
  { y: 0.7, tall: 0.5, wave: 0.09, len: 86, speed: -0.08, o: 3.1, k: 0.85 },
  { y: 0.33, tall: 0.3, wave: 0.07, len: 150, speed: 0.06, o: 5.2, k: 0.55 },
];

/**
 * Northern lights, w wide and h tall. The curtains hang like cloth: pass the mouse through and a wave
 * runs along them both ways. It's a slow, slight one: they are a long way off.
 */
export function aurora(w: number, h: number, dark: boolean, n: Noise) {
  const img = new ImageData(w, h);
  const [canvas, g] = layer(w, h);
  // Worked out on every other row; the dots are still one each.
  const H = Math.ceil(h / 2) + 1;
  const low = new Float32Array(w * H), high = new Float32Array(w * H);
  // The cloth, one point every four dots.
  const N = Math.ceil(w / 4) + 2;
  const bend = new Float32Array(N), speed = new Float32Array(N), warm = new Float32Array(N);
  let was: Pointer | null = null;

  const stir = (m: Pointer) => {
    const inside = m.x >= 0 && m.x < w && m.y >= 0 && m.y < h * 1.05;
    if (inside && was) {
      const dx = clamp(m.x - was.x, -30, 30), dy = clamp(m.y - was.y, -20, 20);
      const at = m.x / 4;
      for (let i = Math.max(1, Math.floor(at - 14)); i < Math.min(N - 1, at + 14); i++) {
        const u = (i - at) / 6;
        const k = Math.exp(-u * u);
        speed[i] += (dy * 0.022 - dx * 0.018 * u) * k;
        warm[i] = Math.min(0.3, warm[i] + k * (0.004 + (Math.abs(dx) + Math.abs(dy)) * 0.0022));
      }
    }
    was = inside ? { x: m.x, y: m.y } : null;
    for (let s = 0; s < 3; s++) {
      for (let i = 1; i < N - 1; i++) speed[i] = (speed[i] + (bend[i - 1] + bend[i + 1] - 2 * bend[i]) * 0.3 - bend[i] * 0.006) * 0.985;
      for (let i = 1; i < N - 1; i++) bend[i] = clamp(bend[i] + speed[i], -h * 0.06, h * 0.06);
    }
    for (let i = 0; i < N; i++) warm[i] *= 0.972;
  };

  return (t: number, m: Pointer): HTMLCanvasElement => {
    stir(m);
    low.fill(0);
    high.fill(0);
    for (const c of CURTAINS)
      for (let x = 0; x < w; x++) {
        const i = x >> 2, f = (x & 3) / 4;
        const push = bend[i] + (bend[i + 1] - bend[i]) * f;
        const hot = warm[i] + (warm[i + 1] - warm[i]) * f;
        // The hem folds back and forth, so rays bunch up at the turns.
        const fold = x / c.len + t * c.speed + c.o;
        const hem = h * (c.y + c.wave * (Math.sin(fold * 2.1) + 0.6 * Math.sin(fold * 4.7 + t * 0.13))) + push;
        const rays = n(x * 0.16 + t * 0.5 * c.speed * 10, c.o * 9 + t * 0.12) * 0.6 + n(x * 0.045 - t * 0.12, c.o * 5) * 0.75 - 0.18;
        const patch = clamp((n(x * 0.0095 + t * 0.022, c.o * 3 + t * 0.018) - 0.24) * 2);
        const bright = clamp(rays * patch * c.k * (1.2 + hot * 1.1) + hot * 0.26);
        if (bright < 0.03) continue;
        const tall = h * c.tall * (0.65 + n(x * 0.07 + 40, t * 0.1 + c.o) * 0.7) * (1 + hot * 0.25);
        const from = Math.max(0, Math.floor(hem - tall)), to = Math.min(h - 1, Math.ceil(hem + 7));
        for (let j = from >> 1; j <= to >> 1; j++) {
          const y = j * 2;
          const u = (hem - y) / tall;
          const v = bright * (u < 0 ? Math.max(0, 1 - (y - hem) / 8) : Math.max(0, 1 - u) ** 1.7);
          const o = j * w + x;
          const top = Math.min(1, u < 0 ? hot * 0.6 : u * 1.5 + hot * 0.55);
          low[o] += v * (1 - top);
          high[o] += v * top;
        }
      }
    const d = img.data;
    for (let y = 0, p = 0; y < h; y++)
      for (let x = 0, o = (y >> 1) * w; x < w; x++, o++, p += 4) {
        if (low[o] + high[o] < 0.004) { d[p + 3] = 0; continue; }
        const b = BAYER[(y & 3) * 4 + (x & 3)];
        const a = Math.min(7, Math.floor(low[o] * 6.5 + b)) / 7, z = Math.min(7, Math.floor(high[o] * 7.5 + b)) / 7;
        if (dark) {
          // Light on a black sky: added to what is there.
          d[p] = a * 34 + z * 176;
          d[p + 1] = a * 226 + z * 72;
          d[p + 2] = a * 142 + z * 206;
          d[p + 3] = 255;
        } else {
          const all = a + z;
          d[p] = all ? (a * 128 + z * 226) / all : 0;
          d[p + 1] = all ? (a * 240 + z * 156) / all : 0;
          d[p + 2] = all ? (a * 206 + z * 232) / all : 0;
          d[p + 3] = Math.min(0.82, all * 0.95) * 255;
        }
      }
    g.putImageData(img, 0, 0);
    return canvas;
  };
}
