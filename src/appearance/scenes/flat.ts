import { alpha, layer, mix, rgb, type Frame, type Scene } from './kit';
import { noiseOf } from './paint';
import { SQUARE } from '../effects/square';

/* ─── Shapes: a wall of tiles that turn ─── */

export const shapes: Scene = {
  unit: 1,
  fps: 30,
  still: 0,
  setup(w, h, c, rand) {
    const S = Math.max(84, Math.min(132, Math.round(w / 13)));
    const [cols, rows] = [Math.ceil(w / S), Math.ceil(h / S)];
    // The paint, a little sunk into the wall so windows stay in front.
    const soft = c.dark ? 0.44 : 0.64;
    const paint = [c.accent, c.pop, c.tints[1], c.tints[2], c.ink].map((x) => mix(x, c.board, x === c.ink ? soft * 0.8 : soft));
    const ground = [c.board, c.board, mix(c.tints[0], c.board, 0.5), mix(c.tints[3], c.board, 0.45)];
    const any = <T,>(a: T[]) => a[Math.floor(rand() * a.length)];
    const fresh = () => {
      const a = any(paint);
      return { kind: Math.floor(rand() * 10), a, b: any(paint.filter((x) => x !== a)), bg: any(ground), turn: Math.floor(rand() * 4), from: 0, at: -9 };
    };
    const tiles = Array.from({ length: cols * rows }, fresh);
    const paintTile = (g: CanvasRenderingContext2D, i: number, turn: number) => {
      const q = tiles[i];
      const [x, y, r] = [(i % cols) * S, Math.floor(i / cols) * S, S / 2];
      g.save();
      g.beginPath();
      g.rect(x, y, S, S);
      g.clip();
      g.fillStyle = q.bg;
      g.fillRect(x, y, S, S);
      g.translate(x + r, y + r);
      g.rotate((turn * Math.PI) / 2);
      g.fillStyle = q.a;
      g.beginPath();
      if (q.kind === 0) g.moveTo(-r, -r), g.arc(-r, -r, S, 0, Math.PI / 2);
      else if (q.kind === 1) g.arc(0, -r, r, 0, Math.PI);
      else if (q.kind === 2) g.arc(0, 0, r * 0.62, 0, 7);
      else if (q.kind === 3) g.moveTo(-r, -r), g.lineTo(r, -r), g.lineTo(-r, r);
      else if (q.kind === 4) for (let k = 0; k < 4; k++) g.rect(-r, -r + (k * S) / 4, S, S / 8);
      else if (q.kind === 5) g.moveTo(-r, -r), g.arc(-r, -r, r, 0, Math.PI / 2), g.moveTo(r, r), g.arc(r, r, r, Math.PI, Math.PI * 1.5);
      else if (q.kind === 6) g.rect(-r, -r, r, S);
      g.fill();
      g.fillStyle = q.b;
      g.beginPath();
      if (q.kind === 0) g.moveTo(-r, -r), g.arc(-r, -r, r * 0.9, 0, Math.PI / 2);
      else if (q.kind === 1) g.arc(0, r, r, Math.PI, Math.PI * 2);
      else if (q.kind === 2) g.arc(0, 0, r * 0.26, 0, 7);
      else if (q.kind === 6) g.arc(0, 0, r * 0.5, 0, 7);
      g.fill();
      g.restore();
    };
    const [wall, g] = layer(w, h);
    tiles.forEach((q, i) => paintTile(g, i, q.turn));
    let next = 1.2;
    let last = -1;
    const spin = (i: number, t: number) => {
      const q = tiles[i];
      if (!q || t - q.at < 1.2) return;
      q.from = q.turn;
      q.turn += 1;
      q.at = t;
    };
    const draw: Frame = (o, t, p) => {
      if (t > next) {
        next = t + 0.5 + Math.random() * 0.7;
        spin(Math.floor(Math.random() * tiles.length), t);
      }
      const over = p.x >= 0 && p.y >= 0 && p.x < w && p.y < h ? Math.floor(p.x / S) + Math.floor(p.y / S) * cols : -1;
      if (over !== last) {
        last = over;
        if (over >= 0) spin(over, t);
      }
      const moving: number[] = [];
      tiles.forEach((q, i) => {
        const k = (t - q.at) / 0.7;
        if (k < 1) moving.push(i);
        else if (q.from !== q.turn && q.at > 0) {
          q.turn %= 4;
          q.from = q.turn;
          paintTile(g, i, q.turn);
        }
      });
      o.drawImage(wall, 0, 0);
      for (const i of moving) {
        const q = tiles[i];
        const k = Math.max(0, (t - q.at) / 0.7);
        // A little past the mark, and back.
        const e = 1 + 2.2 * (k - 1) ** 3 + 1.2 * (k - 1) ** 2;
        paintTile(o, i, q.from + (q.turn - q.from) * e);
      }
    };
    return draw;
  },
};

/* ─── Sand: a raked garden, with nothing to disturb the lines. The mouse blows dust over it (a separate layer). ─── */

export const sand: Scene = {
  unit: 1,
  fps: 20,
  still: 2,
  setup(w, h, c, rand) {
    const n = noiseOf(rand);
    const small = Math.min(w, h);
    const stones = [
      { x: 0.2 * w, y: 0.7 * h, r: small * 0.092 },
      { x: 0.2 * w + small * 0.145, y: 0.745 * h, r: small * 0.05 },
      { x: 0.82 * w, y: 0.25 * h, r: small * 0.068 },
    ];
    const gap = 21;
    const reach = gap * 4;
    // How far a spot is from the nearest stone: rings hug the stones, and straight lines run everywhere else.
    const near = (x: number, y: number) => {
      let d = 1e9;
      for (const s of stones) {
        const q = Math.hypot(x - s.x, (y - s.y) * 1.18) - s.r;
        // Two neighbours share one soft outline.
        const k = Math.max(0, 1 - Math.abs(d - q) / 46);
        d = Math.min(d, q) - k * k * 11;
      }
      return d;
    };
    const [r0, g0, b0] = rgb(c.board);
    const [dark, light] = c.dark ? [30, 24] : [38, 20];
    // Worked out at half size and smoothed up: soft sand doesn't need every pixel.
    const [sw, sh] = [Math.ceil(w / 2), Math.ceil(h / 2)];
    const img = new ImageData(sw, sh);
    for (let j = 0; j < sh; j++)
      for (let i = 0; i < sw; i++) {
        const [x, y] = [i * 2, j * 2];
        const d = near(x, y);
        const line = y + Math.sin(x / 260 + 0.6) * 15 + Math.sin(x / 113) * 3;
        const ring = 1 - Math.min(1, Math.max(0, (d - reach) / 5));
        // A furrow is a smooth wave, lit from above and a little to the left: how much it faces the light gives the shading.
        let wave = Math.sin((line / gap) * Math.PI * 2) * (1 - ring);
        if (ring > 0) {
          const [gx, gy] = [near(x + 1, y) - d, near(x, y + 1) - d];
          wave += Math.sin((d / gap) * Math.PI * 2) * (gy * 0.94 + gx * 0.42) * ring;
        }
        const soft = (n(x / 210, y / 160) - 0.5) * 9;
        const grain = (n(x * 0.9, y * 0.9) - 0.5) * (c.dark ? 7 : 8);
        // The stones' shadows.
        let shade = 0;
        for (const s of stones) shade = Math.max(shade, 1 - Math.min(1, Math.max(0, Math.hypot(x - s.x - s.r * 0.2, (y - s.y - s.r * 0.26) * 1.12) / s.r - 0.72) / 0.5));
        const v = (wave > 0 ? wave * light * 0.62 : wave * dark * 0.46) + soft + grain - shade * shade * (c.dark ? 26 : 58);
        const o = (j * sw + i) * 4;
        img.data[o] = r0 + v;
        img.data[o + 1] = g0 + v * 0.98;
        img.data[o + 2] = b0 + v * 0.92;
        img.data[o + 3] = 255;
      }
    const [half, hg] = layer(sw, sh);
    hg.putImageData(img, 0, 0);
    const [bed, g] = layer(w, h);
    g.imageSmoothingQuality = 'high';
    g.drawImage(half, 0, 0, sw * 2, sh * 2);
    // Smooth river stones: one soft light, no specks.
    for (const s of stones) {
      const [a, b, d] = c.dark ? ['#7d869c', '#434a5c', '#232836'] : ['#c2c0b8', '#868680', '#57585a'];
      const l = g.createRadialGradient(s.x - s.r * 0.36, s.y - s.r * 0.42, s.r * 0.05, s.x - s.r * 0.1, s.y - s.r * 0.1, s.r * 1.2);
      l.addColorStop(0, a);
      l.addColorStop(0.55, b);
      l.addColorStop(1, d);
      g.fillStyle = l;
      g.beginPath();
      g.ellipse(s.x, s.y, s.r, s.r * 0.8, -0.12, 0, 7);
      g.fill();
    }
    return (o) => o.drawImage(bed, 0, 0);
  },
};

/* ─── Blueprint paper: a grid, heavier every fifth line. The squares light up in a separate layer. ─── */

export const drafting: Scene = {
  unit: 1,
  fps: 1,
  still: 0,
  setup(w, h, c) {
    const [paper, g] = layer(w, h);
    const l = g.createRadialGradient(w * 0.5, h * 0.42, 0, w * 0.5, h * 0.42, Math.hypot(w, h) * 0.6);
    l.addColorStop(0, mix(c.dark ? '#2a66b8' : '#ffffff', c.board, c.dark ? 0.24 : 0.6));
    l.addColorStop(1, mix(c.dark ? '#04142e' : '#bcd6f2', c.board, c.dark ? 0.4 : 0.55));
    g.fillStyle = l;
    g.fillRect(0, 0, w, h);
    const line = c.dark ? '#a9cffc' : '#2f6fc4';
    for (let i = 0; i * SQUARE <= Math.max(w, h); i++) {
      g.fillStyle = alpha(line, i % 5 ? (c.dark ? 0.1 : 0.12) : c.dark ? 0.24 : 0.27);
      g.fillRect(i * SQUARE, 0, 1, h);
      g.fillRect(0, i * SQUARE, w, 1);
    }
    return (o) => o.drawImage(paper, 0, 0);
  },
};
