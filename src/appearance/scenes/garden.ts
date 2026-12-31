import { layer, sprite, type Scene } from './kit';
import { clamp, fbm, haze, noiseOf, Painting, ramp, slide, smooth, UNIT, type Noise, type Ramp } from './paint';

/* ─── Sand garden: raked sand that gives under the mouse and flows back, and real, craggy rocks ─── */

/** One lump of ground: how high it stands at a spot, in dots. 0 or less is outside it. */
type Lump = (x: number, y: number) => number;

/** A rock is a block with its sides broken off at odd angles, then weathered. */
function crag(r: number, tall: number, n: Noise, rand: () => number): Lump {
  const seed = rand() * 200;
  const turn = rand() * 6.28;
  const sides = Array.from({ length: 8 }, (_, i) => { const a = turn + (i / 8) * Math.PI * 2 + (rand() - 0.5) * 0.6; return { x: Math.cos(a), y: Math.sin(a), at: r * (0.8 + rand() * 0.25), steep: 1.3 + rand() * 2.2 }; });
  const lids = Array.from({ length: 3 }, () => ({ x: (rand() - 0.5) * 0.75, y: (rand() - 0.5) * 0.75, z: tall * (0.84 + rand() * 0.26) }));
  return (x, y) => {
    const wob = (fbm(n, x * 0.13 + seed, y * 0.13 + seed, 4) - 0.5) * r * 0.42;
    let z = 1e9;
    for (const s of sides) z = Math.min(z, (s.at + wob * 0.6 - x * s.x - y * s.y) * s.steep);
    for (const s of lids) z = Math.min(z, s.z + x * s.x + y * s.y + wob);
    // Cracks.
    const crack = Math.abs(n(x * 0.11 + seed + 40, y * 0.11 + seed + z * 0.05) - 0.5);
    return z - smooth(0.035, 0, crack) * 2.2;
  };
}

/** Draws a lump seen from above at a slant, back to front, lit from the upper left. */
function raise(p: Painting, cx: number, cy: number, r: number, lump: Lump, paint: (x: number, y: number, z: number, light: number, up: number) => [Ramp, number]) {
  for (let v = -r * 1.3; v < r * 1.3; v += 0.5)
    for (let u = Math.floor(-r * 1.3); u < r * 1.3; u++) {
      const z = lump(u, v);
      if (z <= 0) continue;
      const [gx, gy] = [lump(u + 1, v) - lump(u - 1, v), lump(u, v + 1) - lump(u, v - 1)];
      const len = Math.hypot(gx, gy, 2);
      const up = 2 / len;
      const light = (gx * 0.5 + gy * 0.34 + 2 * 0.8) / len;
      const [c, k] = paint(u, v, z, light, up);
      const foot = Math.round(cy + v * 0.74);
      for (let y = Math.round(cy + v * 0.74 - z * 0.72); y <= foot; y++) p.put(Math.round(cx + u), y, c, k);
    }
}

const LEAF = [
  ['...a...', '.a.a.a.', '.aabaa.', 'aababaa', '..aba..', '.a.b.a.', '...b...'],
  ['a..a...', '.aaa.a.', 'aabaaa.', '.aabaaa', '.aaaba.', '..a..b.', '......b'],
  ['.....a.', 'a.a.aa.', 'aaabaa.', '.aabaaa', 'aabaa..', '.b..a..', 'b......'],
];

export const sand: Scene = {
  unit: UNIT,
  fps: 24,
  still: 2,
  setup(w, h, c, rand) {
    const night = c.dark;
    const n = noiseOf(rand);
    const S = Math.min(w * 1.05, h);
    const isles = [
      { x: 0.19 * w, y: 0.7 * h, r: S * 0.185 },
      { x: 0.84 * w, y: 0.27 * h, r: S * 0.115 },
    ];
    const gap = 7;
    const rings = gap * 4;
    // How far a spot is from the moss, along a gently uneven edge.
    const near = (x: number, y: number) => {
      let d = 1e9;
      for (const s of isles) { const [dx, dy] = [x - s.x, (y - s.y) * 1.36]; const a = Math.atan2(dy, dx); d = Math.min(d, Math.hypot(dx, dy) - s.r * (1 + 0.12 * Math.sin(a * 2 + s.x) + 0.05 * Math.sin(a * 3 + 1))); }
      return d;
    };
    // The light on every dot of sand, once. A pushed spot shows the light from where its sand came from.
    const bed = new Float32Array(w * h);
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const d = near(x, y);
        const line = y + Math.sin(x / 87 + 0.6) * 5 + Math.sin(x / 38) * 1;
        const ring = 1 - clamp((d - rings) / 2.5);
        let wave = Math.sin((line / gap) * Math.PI * 2) * (1 - ring);
        if (ring > 0) { const [gx, gy] = [near(x + 1, y) - d, near(x, y + 1) - d]; wave += Math.sin((d / gap) * Math.PI * 2) * (gy * 0.8 + gx * 0.5) * ring; }
        let v = 0.6 + wave * 0.165 + (fbm(n, x * 0.012, y * 0.017, 3) - 0.5) * 0.26 + (n(x * 0.93, y * 0.93) - 0.5) * 0.1;
        for (const s of isles) v -= smooth(1.32, 0.86, Math.hypot(x - s.x - s.r * 0.13, (y - s.y - s.r * 0.1) * 1.36) / s.r) * 0.3;
        bed[y * w + x] = v;
      }
    const tone = ramp(night ? ['#0b0f1d', '#151b30', '#232c47', '#374262', '#566386'] : ['#8d7350', '#b89a6c', '#d9c094', '#eedcb6', '#fbf1d8'], 11);
    const ground = new Painting(w, h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) ground.put(x, y, tone, bed[y * w + x]);
    const [floor, fg] = layer(w, h);
    fg.putImageData(ground.img, 0, 0);

    // Moss first, then the rocks standing in it.
    const top = new Painting(w, h);
    const moss = ramp(night ? ['#0a1a20', '#12302e', '#1f4a3e', '#3c7358'] : ['#2a3d1a', '#46602a', '#6d8a38', '#a3b85a'], 9);
    const stone = ramp(night ? ['#0c101c', '#1c2335', '#343d56', '#5a6580', '#8d98b0'] : ['#2f2e30', '#54524f', '#7d7a73', '#a8a397', '#d6d0c0'], 12);
    const rust = ramp(night ? ['#141826', '#2a2f42', '#4a4f64', '#747a90'] : ['#40362c', '#6b5a45', '#94806a', '#c4b194'], 9);
    isles.forEach((s, k) => {
      const seed = k * 60;
      raise(top, s.x, s.y, s.r, (x, y) => { const d = -near(s.x + x, s.y + y / 1.0); return d <= 0 ? 0 : Math.min(1, d / 5) * (2 + fbm(n, x * 0.12 + seed, y * 0.12 + seed, 3) * 6) + n(x * 0.8, y * 0.8) * 1.1; }, (x, y, _z, light) => [moss, light * 0.62 + (n(x * 0.7 + 9, y * 0.7) - 0.5) * 0.34 - 0.05]);
      const rocks = k
        ? [{ x: -0.14, y: -0.12, r: 0.46, t: 0.62 }, { x: 0.46, y: 0.26, r: 0.23, t: 0.24 }]
        : [{ x: -0.22, y: -0.24, r: 0.4, t: 1.15 }, { x: 0.36, y: -0.06, r: 0.32, t: 0.44 }, { x: -0.3, y: 0.42, r: 0.17, t: 0.16 }];
      for (const q of rocks) {
        const r = q.r * s.r;
        const [cx, cy] = [s.x + q.x * s.r, s.y + (q.y * s.r) / 1.36];
        // Its shadow on the moss.
        for (let y = -r; y < r * 1.2; y++) for (let x = -r; x < r * 2; x++) { const d = Math.hypot((x - r * 0.45) / (r * 1.35), (y - r * 0.2) / (r * 0.8)); const o = (Math.round(cy + y) * w + Math.round(cx + x)) * 4; if (d < 1 && top.img.data[o + 3] && Painting.dot(Math.round(cx + x), Math.round(cy + y), (1 - d) * 2)) for (let j = 0; j < 3; j++) top.img.data[o + j] *= 0.6; }
        const lump = crag(r, q.t * s.r, n, rand);
        const u = rand() * 90;
        raise(top, cx, cy, r, lump, (x, y, z, light, up) => {
          const grain = (n(x * 0.8 + u, y * 0.8 + z * 0.7) - 0.5) * 0.24;
          // Moss creeps up from the foot and sits on flat ledges.
          if (z < 2.5 + n(x * 0.3 + u, y * 0.3) * 7 && n(x * 0.16 + u, y * 0.16 + 5) > 0.45) return [moss, light * 0.62 + grain];
          if (up > 0.72 && n(x * 0.13 + u + 30, y * 0.13) > 0.66) return [moss, light * 0.7 + grain];
          const v = (light - 0.5) * 1.25 + 0.42 + grain + (n(x * 0.05 + u, z * 0.34) - 0.5) * 0.26 + clamp(z / (q.t * s.r)) * 0.1;
          return [n(x * 0.09 + u, y * 0.09 + z * 0.06) > 0.63 ? rust : stone, v];
        });
      }
    });
    const rocks = top.canvas();

    // Red maple leaves lie about; the mouse sends them skittering.
    const reds = night ? [['#8a4a5c', '#5c3046'], ['#9a6a58', '#6a4244'], ['#73405e', '#4a2a44']] : [['#c2432c', '#7e2418'], ['#d9772e', '#96461a'], ['#a8322f', '#6c1c1e']];
    const leaves = [[0.3, 0.55], [0.36, 0.83], [0.62, 0.38], [0.71, 0.74], [0.93, 0.6], [0.09, 0.3], [0.5, 0.9]].map(([x, y], i) => ({ x: x * w, y: y * h, vx: 0, vy: 0, turn: i, imgs: LEAF.map((r) => sprite(r, { a: reds[i % 3][0], b: reds[i % 3][1] })) }));
    // The shade of a tree somewhere above, moving a little.
    const shade = haze(Math.round(w * 1.4), h, night ? '#05070f' : '#7d6440', n, { seed: 140, size: 0.017, core: 0.35, strength: night ? 0.34 : 0.17 });

    // How far the sand has been pushed, one point every four dots.
    const Q = 4;
    const [cols, rowsN] = [Math.ceil(w / Q) + 2, Math.ceil(h / Q) + 2];
    const px = new Float32Array(cols * rowsN), py = new Float32Array(cols * rowsN);
    const touched = new Uint8Array(cols * rowsN);
    let was: { x: number; y: number } | null = null;
    const press = (x: number, y: number, dx: number, dy: number) => {
      const r = 20;
      for (let j = Math.max(1, Math.floor((y - r * 2) / Q)); j < Math.min(rowsN - 1, (y + r * 2) / Q); j++)
        for (let i = Math.max(1, Math.floor((x - r * 2) / Q)); i < Math.min(cols - 1, (x + r * 2) / Q); i++) {
          const [ax, ay] = [i * Q - x, j * Q - y];
          const d = Math.hypot(ax, ay) || 1;
          const k = Math.exp(-(d * d) / (r * r * 0.7));
          // Aside from the mouse, and a little along with it.
          const o = j * cols + i;
          const side = (d / r) * k * 13;
          const [tx, ty] = [(ax / d) * side + dx * k * 0.7, (ay / d) * side + dy * k * 0.7];
          const f = Math.min(1, k * 1.4) * 0.3;
          px[o] += (tx - px[o]) * f;
          py[o] += (ty - py[o]) * f;
          touched[o] = 1;
        }
    };
    const redraw = () => {
      let [x0, y0, x1, y1] = [w, h, 0, 0];
      for (let j = 0; j < rowsN - 1; j++)
        for (let i = 0; i < cols - 1; i++) {
          const o = j * cols + i;
          if (!(touched[o] | touched[o + 1] | touched[o + cols] | touched[o + cols + 1])) continue;
          x0 = Math.min(x0, i * Q); y0 = Math.min(y0, j * Q); x1 = Math.max(x1, i * Q + Q); y1 = Math.max(y1, j * Q + Q);
          const [a, b, d, e] = [px[o], px[o + 1], px[o + cols], px[o + cols + 1]];
          const [A, B, D, E] = [py[o], py[o + 1], py[o + cols], py[o + cols + 1]];
          // Sand heaped up toward the light is bright; its far side is not.
          const heap = clamp((b - a + (e - d)) * 0.022 + (D - A + (E - B)) * 0.034, -0.24, 0.24);
          for (let y = 0; y < Q; y++)
            for (let x = 0; x < Q; x++) {
              const [X, Y] = [i * Q + x, j * Q + y];
              if (X >= w || Y >= h) continue;
              const [u, v] = [x / Q, y / Q];
              const sx = clamp(X - ((a + (b - a) * u) * (1 - v) + (d + (e - d) * u) * v), 0, w - 1.01);
              const sy = clamp(Y - ((A + (B - A) * u) * (1 - v) + (D + (E - D) * u) * v), 0, h - 1.01);
              const [cx, cy] = [Math.floor(sx), Math.floor(sy)];
              const [fx, fy] = [sx - cx, sy - cy];
              const k = cy * w + cx;
              const t0 = bed[k] + (bed[k + 1] - bed[k]) * fx;
              const below = Math.min(k + w, w * h - 2);
              const t1 = bed[below] + (bed[below + 1] - bed[below]) * fx;
              ground.put(X, Y, tone, t0 + (t1 - t0) * fy + heap);
            }
        }
      // It flows back, slowly, until every line is where it was.
      for (let o = 0; o < px.length; o++) if (touched[o]) { px[o] *= 0.986; py[o] *= 0.986; if (Math.abs(px[o]) + Math.abs(py[o]) < 0.06) { const last = px[o] || py[o]; px[o] = py[o] = 0; if (!last) touched[o] = 0; } }
      if (x1) fg.putImageData(ground.img, 0, 0, x0, y0, x1 - x0, y1 - y0);
    };
    return (o, t, m) => {
      if (m.x > -99 && m.y > -99) {
        const from = was ?? m;
        const [dx, dy] = [m.x - from.x, m.y - from.y];
        const far = Math.hypot(dx, dy);
        const many = far < 200 ? Math.max(1, Math.ceil(far / 5)) : 1;
        if (far > 0.3) for (let i = 1; i <= many; i++) press(from.x + (dx * i) / many, from.y + (dy * i) / many, clamp(dx, -9, 9), clamp(dy, -9, 9));
        for (const q of leaves) { const d = Math.hypot(q.x - m.x, q.y - m.y); if (d < 18 && far > 1) { q.vx += ((q.x - m.x) / (d || 1)) * 0.7 + clamp(dx, -8, 8) * 0.12; q.vy += ((q.y - m.y) / (d || 1)) * 0.7 + clamp(dy, -8, 8) * 0.12; } }
        was = { x: m.x, y: m.y };
      } else was = null;
      redraw();
      o.drawImage(floor, 0, 0);
      for (const q of leaves) {
        q.x = clamp(q.x + q.vx, 4, w - 4);
        q.y = clamp(q.y + q.vy, 4, h - 4);
        // The rocks and moss stop them.
        const d = near(q.x, q.y);
        if (d < 3) { const [gx, gy] = [near(q.x + 1, q.y) - d, near(q.x, q.y + 1) - d]; q.x += gx * (3 - d); q.y += gy * (3 - d); q.vx *= 0.4; q.vy *= 0.4; }
        q.turn += Math.hypot(q.vx, q.vy) * 0.16;
        q.vx *= 0.9;
        q.vy *= 0.9;
        o.globalAlpha = 0.3;
        o.fillStyle = '#000000';
        o.fillRect(Math.round(q.x) - 1, Math.round(q.y) + 2, 4, 2);
        o.globalAlpha = 1;
        o.drawImage(q.imgs[Math.floor(q.turn) % 3], Math.round(q.x) - 3, Math.round(q.y) - 3);
      }
      o.drawImage(rocks, 0, 0);
      slide(o, shade, Math.sin(t * 0.21) * 9 + t * 0.5, 0);
    };
  },
};
