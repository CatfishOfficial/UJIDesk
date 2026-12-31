import { box, disc, ditherGlow, ditherSky, fillRidge, flipped, layer, mix, ridge, sprite, type Scene } from './kit';

/** Clouds made of discs with a flat bottom. */
function cloud(w: number, light: string, shade: string, rand: () => number): HTMLCanvasElement {
  const h = Math.round(w * 0.42);
  const [c, g] = layer(w, h);
  const puffs = Array.from({ length: 5 }, (_, i) => ({ x: w * (0.16 + i * 0.17), r: Math.round(h * (0.24 + rand() * 0.2 + (i === 2 ? 0.14 : 0))) }));
  for (const p of puffs) disc(g, shade, p.x, h - p.r * 0.9, p.r);
  for (const p of puffs) disc(g, light, p.x - 1, h - p.r * 0.9 - 2, Math.max(1, p.r - 1));
  g.clearRect(0, h - 2, w, 2);
  return c;
}

/* ─── Rainy city ─── */
export const city: Scene = {
  unit: 4,
  fps: 20,
  setup(w, h, c, rand) {
    const night = c.dark;
    const [back, g] = layer(w, h);
    ditherSky(g, w, h, night ? ['#0b1020', '#10182d', '#1a2540', '#2b3354', '#463d5e'] : ['#93a5b6', '#a3b4c2', '#b6c4ce', '#c9d2d6', '#dcdcd6']);
    const lit = night ? ['#ffd27a', '#ffb85c', '#ffe6a8', '#9fd6ff'] : ['#ffe9b0', '#ffdf96', '#f4f7f7'];
    const windows: { x: number; y: number; w: number; h: number; c: string; o: number; dark: string }[] = [];
    const rows = [
      { color: night ? '#1d2745' : '#a5b4c0', dark: night ? '#25305180' : '#97a7b4', low: 0.42, high: 0.72, min: 14, max: 30, lights: 0.12 },
      { color: night ? '#141c35' : '#8497a6', dark: night ? '#1d2745' : '#74889a', low: 0.28, high: 0.58, min: 18, max: 38, lights: 0.3 },
      { color: night ? '#0b1124' : '#5f7485', dark: night ? '#141c35' : '#50667a', low: 0.12, high: 0.38, min: 26, max: 52, lights: 0.42 },
    ];
    const beacons: [number, number][] = [];
    rows.forEach((r, ri) => {
      for (let x = -Math.floor(rand() * 10); x < w; ) {
        const bw = Math.round(r.min + rand() * (r.max - r.min));
        const top = Math.round(h * (1 - r.low - rand() * (r.high - r.low)));
        box(g, r.color, x, top, bw, h - top);
        const kind = rand();
        if (kind < 0.25) box(g, r.color, x + 3, top - 4, bw - 6, 4);
        else if (kind < 0.45) {
          box(g, r.color, x + (bw >> 1), top - 12, 1, 12);
          if (ri === 1) beacons.push([x + (bw >> 1), top - 13]);
        } else if (kind < 0.6 && ri > 0) {
          // A water tower.
          const wx = x + 4;
          box(g, r.color, wx, top - 10, 9, 7);
          box(g, r.color, wx + 2, top - 12, 5, 2);
          box(g, r.color, wx + 1, top - 3, 1, 3);
          box(g, r.color, wx + 7, top - 3, 1, 3);
        }
        const [ww, wh, gx, gy] = ri === 2 ? [3, 4, 6, 8] : ri === 1 ? [2, 3, 5, 6] : [1, 2, 4, 5];
        for (let yy = top + 5; yy < h - 6; yy += gy)
          for (let xx = x + 3; xx < x + bw - ww - 1; xx += gx) {
            const on = rand() < r.lights;
            const color = on ? lit[Math.floor(rand() * lit.length)] : r.dark;
            box(g, on && ri === 0 ? mix(color, r.color, 0.5) : color, xx, yy, ww, wh);
            if (ri && rand() < 0.05) windows.push({ x: xx, y: yy, w: ww, h: wh, c: lit[Math.floor(rand() * lit.length)], o: rand() * 60, dark: r.dark });
          }
        x += bw + (rand() < 0.3 ? 2 : 0);
      }
      // Mist between the rows.
      if (ri < 2) {
        const mist = night ? '#2b3354' : '#c3ced4';
        g.fillStyle = mist;
        for (let y = Math.round(h * 0.62); y < h; y++)
          for (let x = (y % 2) * 2; x < w; x += 4) if ((y - h * 0.62) / h > ((x * 7 + y * 3) % 16) / 40) g.fillRect(x, y, 1, 1);
      }
    });
    // An elevated line across the front, with a train now and then.
    const rail = Math.round(h * 0.87);
    const steel = night ? '#060a17' : '#46596a';
    box(g, steel, 0, rail, w, 3);
    for (let x = 6; x < w; x += 22) box(g, steel, x, rail, 3, h - rail);
    for (let x = 0; x < w; x += 6) box(g, night ? '#1d2745' : '#6d8294', x, rail - 1, 3, 1);
    const drops = Array.from({ length: Math.round((w * h) / 420) }, () => ({ x: rand() * w, y: rand() * h, v: 90 + rand() * 90, l: 3 + Math.floor(rand() * 4), near: rand() < 0.4 }));
    const [far, near] = night ? ['rgba(150,180,230,0.28)', 'rgba(190,214,255,0.5)'] : ['rgba(255,255,255,0.5)', 'rgba(255,255,255,0.9)'];
    const glow = ditherGlow(9, night ? '#ff5a5a' : '#e0564e', 0.7);
    return (o, t, p) => {
      o.drawImage(back, 0, 0);
      for (const q of windows) {
        const on = Math.sin((t + q.o) / 5) > 0;
        box(o, on ? q.c : q.dark, q.x, q.y, q.w, q.h);
      }
      beacons.forEach(([x, y], i) => {
        if ((t + i * 0.7) % 2.4 > 1.2) return;
        if (night) o.drawImage(glow, x - 9, y - 8);
        box(o, '#ff6a5e', x, y);
      });
      // The train: five cars, every forty seconds.
      const k = (t + 24) % 40;
      if (k < 9) {
        const x0 = Math.round((k / 9) * (w + 190) - 150);
        for (let i = 0; i < 5; i++) {
          const x = x0 + i * 29;
          box(o, night ? '#2b3a5e' : '#d8dfe2', x, rail - 10, 28, 9);
          box(o, night ? c.accent : c.accent, x, rail - 4, 28, 1);
          for (let j = 0; j < 5; j++) box(o, night ? '#ffe6a8' : '#5f7485', x + 2 + j * 5, rail - 8, 3, 3);
        }
        box(o, '#fff3c4', x0 + 145, rail - 5, 2, 2);
      }
      for (const d of drops) {
        const y = (d.y + t * d.v) % (h + 10);
        const x = (d.x + w * 4 - y * 0.16) % w;
        // It stays dry under the mouse.
        if (Math.abs(x - p.x) < 9 && y > p.y - 2) continue;
        o.fillStyle = d.near ? near : far;
        o.fillRect(Math.round(x), Math.round(y), 1, d.l);
        if (d.near) {
          o.fillRect(Math.round(x) + 1, Math.round(y) - d.l, 1, d.l);
          if (y > rail - 4 && y < rail) o.fillRect(Math.round(x) - 1 + Math.floor(rand() * 3), rail - 2, 1, 1);
        }
      }
      // An umbrella of dry air, drawn.
      if (p.x > 0 && p.y > 8) {
        o.fillStyle = night ? 'rgba(190,214,255,0.7)' : 'rgba(255,255,255,0.95)';
        for (let i = -8; i <= 8; i += 2) if (Math.sin(t * 20 + i * 5) > 0) o.fillRect(Math.round(p.x) + i, Math.round(p.y - 7 + (i * i) / 12), 1, 1);
      }
    };
  },
};

/* ─── Meadow ─── */
export const meadow: Scene = {
  unit: 4,
  fps: 20,
  setup(w, h, c, rand) {
    const night = c.dark;
    const [back, g] = layer(w, h);
    ditherSky(g, w, h, night ? ['#101638', '#182052', '#232c68', '#343a7c', '#4b4688'] : ['#8fcdf2', '#a6dbf6', '#bfe8f7', '#d9f2f2', '#f4f8e4']);
    if (night) for (let i = 0; i < w / 3; i++) box(g, rand() < 0.2 ? '#ffe9b0' : '#aab4ec', rand() * w, rand() * h * 0.55);
    // The moon, or a round sun.
    const [mx, my] = [Math.round(w * 0.78), Math.round(h * 0.2)];
    g.drawImage(ditherGlow(26, night ? '#6f78c8' : '#fff7cf', 0.8), mx - 26, my - 26);
    disc(g, night ? '#fdf3d0' : '#fff1a8', mx, my, 8);
    if (night) disc(g, '#232c68', mx + 4, my - 2, 7);
    const hills = night ? ['#2b3a72', '#26406a', '#214a5c', '#1c4a4a'] : ['#a9d9b8', '#8fcf92', '#74bf74', '#5cae5c'];
    const tops = hills.map((_, i) => ridge(w, h * (0.6 + i * 0.09), h * (0.12 - i * 0.015), rand));
    tops.forEach((top, i) => {
      fillRidge(g, top, h, hills[i]);
      // A lighter edge, and tufts further down.
      const edge = mix(hills[i], night ? '#6f8fd0' : '#ffffff', 0.72);
      top.forEach((y, x) => box(g, edge, x, y, 1, 1));
      for (let n = 0; n < w / (3 - i * 0.4); n++) {
        const x = Math.floor(rand() * w);
        box(g, mix(hills[i], '#0d2a2a', night ? 0.8 : 0.86), x, top[x] + 3 + rand() * h * 0.2, 2, 1);
      }
      if (i === 1 || i === 2)
        // Round trees along the ridge.
        for (let n = 0; n < w / 34; n++) {
          const x = Math.floor(rand() * w);
          const y = top[x] + 3 + Math.floor(rand() * 6);
          const r = 4 + Math.floor(rand() * 4) + i;
          const leaf = night ? ['#16324a', '#1f4460'] : ['#4c9a5c', '#66b46c'];
          box(g, night ? '#10203a' : '#7a5a3c', x, y - 4, 2, 5);
          disc(g, leaf[0], x, y - 4 - r, r);
          disc(g, leaf[1], x - 1, y - 5 - r, r - 2);
        }
    });
    // The cottage.
    const hx = Math.round(w * 0.3);
    const hy = tops[2][hx] + 5;
    const wall = night ? '#4a4f7a' : '#fdf1da';
    const roof = night ? '#3a2b52' : '#d9694f';
    box(g, wall, hx - 9, hy - 10, 20, 11);
    for (let i = 0; i < 8; i++) box(g, i % 2 ? roof : mix(roof, '#000000', 0.88), hx - 11 + i, hy - 11 - i, 24 - i * 2, 1);
    box(g, night ? '#2c2140' : '#a8503d', hx + 5, hy - 20, 3, 6);
    const pane = night ? '#ffd27a' : '#8fc7e0';
    box(g, pane, hx - 6, hy - 7, 4, 4);
    box(g, pane, hx + 5, hy - 7, 4, 4);
    box(g, night ? '#2c2140' : '#8a5a3a', hx, hy - 7, 4, 8);
    if (night) { g.drawImage(ditherGlow(12, '#ffb85c', 0.5), hx - 16, hy - 16); box(g, pane, hx - 6, hy - 7, 4, 4); }
    // A path down to the front, and a fence.
    for (let i = 0; i < h - hy; i++) box(g, night ? '#2f5560' : '#e6d6a4', hx + 1 + Math.sin(i / 9) * 5 - i * 0.12, hy + 1 + i, 3 + i / 9, 1);
    for (let x = Math.round(w * 0.5); x < w; x += 9) {
      const y = tops[3][x] + 1;
      box(g, night ? '#3f4a78' : '#fff8ea', x, y - 6, 2, 8);
      box(g, night ? '#3f4a78' : '#fff8ea', x, y - 4, 9, 1);
    }
    const puffs = Array.from({ length: night ? 3 : 6 }, () => ({ img: cloud(30 + Math.floor(rand() * 40), night ? '#3a438a' : '#ffffff', night ? '#2f3778' : '#d3e8f4', rand), x: rand() * w, y: rand() * h * 0.32, v: 0.6 + rand() * 1.4 }));
    const petals = night ? ['#8f86d8', '#c79ad8', '#7fb0e0'] : ['#ff7f9f', '#ffd24a', '#ffffff', '#b184e8', '#ff9a4a'];
    const blades = Array.from({ length: Math.round(w * 0.9) }, (_, i) => ({ x: Math.round((i / (w * 0.9)) * w), n: 3 + Math.floor(rand() * 8), y: h + 1 - Math.floor(rand() * 7), f: rand() < 0.2 ? petals[Math.floor(rand() * petals.length)] : '', c: Math.floor(rand() * 3) })).sort((a, b) => a.y - b.y);
    const greens = night ? ['#123c40', '#17484a', '#1f5a56'] : ['#3f9450', '#4ea65a', '#63b866'];
    const wing = [sprite(['aa.aa.', 'aaaaa.', '.a.a..'], { a: '#ffffff' }), sprite(['......', '.aaa..', '.a.a..'], { a: '#ffffff' })];
    const tint = (img: HTMLCanvasElement, color: string) => { const [k, q] = layer(6, 3); q.drawImage(img, 0, 0); q.globalCompositeOperation = 'source-in'; q.fillStyle = color; q.fillRect(0, 0, 6, 3); return k; };
    const flies = Array.from({ length: night ? 26 : 7 }, (_, i) => ({ x: rand() * w, y: h * (0.55 + rand() * 0.38), o: rand() * 99, img: wing.map((q) => tint(q, ['#ff8fb0', '#ffb347', '#ffffff', '#8fa8ff'][i % 4])) }));
    const spark = ditherGlow(4, '#ffe27a', 0.8);
    return (o, t, p) => {
      o.drawImage(back, 0, 0);
      for (const q of puffs) o.drawImage(q.img, Math.round(((q.x + t * q.v) % (w + 80)) - 75), Math.round(q.y));
      // Smoke from the chimney.
      for (let i = 0; i < 7; i++) {
        const k = (t * 0.22 + i / 7) % 1;
        if (k < 0.85) disc(o, night ? '#4b5290' : '#f4f4ee', hx + 6 + k * 14 + Math.sin(k * 9 + i) * 2, hy - 21 - k * 26, Math.round(1 + k * 2.4));
      }
      for (const b of blades) {
        const wind = Math.sin(t * 1.3 + b.x / 22) * 1.2 + Math.sin(t * 0.5 + b.x / 70);
        const near = p.y > h - 34 && Math.abs(p.x - b.x) < 12 ? Math.sign(b.x - p.x) * (12 - Math.abs(p.x - b.x)) * 0.4 : 0;
        const lean = wind + near;
        o.fillStyle = greens[b.c];
        for (let i = 0; i < b.n; i++) o.fillRect(b.x + Math.round((lean * i * i) / (b.n * b.n)), b.y - i, 1, 1);
        if (b.f) {
          const [x, y] = [b.x + Math.round(lean), b.y - b.n];
          o.fillStyle = b.f;
          o.fillRect(x - 1, y, 3, 1);
          o.fillRect(x, y - 1, 1, 3);
          box(o, night ? '#ffe9b0' : '#8a5a1c', x, y);
        }
      }
      for (const f of flies) {
        const x = f.x + Math.sin(t * 0.31 + f.o) * 34 + Math.sin(t * 1.3 + f.o) * 5;
        const y = f.y + Math.cos(t * 0.43 + f.o * 2) * 14 + Math.sin(t * 2.1 + f.o) * 2;
        if (night) {
          if (Math.sin(t * 1.1 + f.o * 5) < -0.1) continue;
          o.drawImage(spark, Math.round(x) - 4, Math.round(y) - 4);
          box(o, '#fff6c4', x, y);
        } else {
          o.drawImage(f.img[Math.floor(t * 7 + f.o) % 2], Math.round(x), Math.round(y));
          box(o, '#3a2a3a', Math.round(x) + 2, y, 1, 3);
        }
      }
    };
  },
};

/* ─── Reef: fish, kelp and jellyfish. The light above it comes from a separate layer. ─── */
const FISH = [
  ['..aaaa...a', '.abbbba.aa', 'aebbbbbaaa', '.abbbba.aa', '..aaaa...a'],
  ['..aa...', 'aebba.a', '.bbbbaa', 'aabba.a', '..aa...'],
  ['.....a.....', '...aaaa....', '.aabcbca..a', 'aebbcbcbaaa', '.aabcbca..a', '...aaaa....', '.....a.....'],
];
export const reef: Scene = {
  unit: 4,
  fps: 20,
  setup(w, h, c, rand) {
    const night = c.dark;
    const [bed, g] = layer(w, h);
    const sandy = night ? ['#0b2a42', '#0f3550', '#15425e'] : ['#6cc3cf', '#e0cf9a', '#f2e4b4'];
    const far = ridge(w, h * 0.84, h * 0.08, rand);
    fillRidge(g, far, h, sandy[0]);
    const floor = ridge(w, h * 0.91, h * 0.04, rand);
    fillRidge(g, floor, h, sandy[1]);
    floor.forEach((y, x) => box(g, sandy[2], x, y, 1, 1));
    for (let i = 0; i < w / 2; i++) { const x = Math.floor(rand() * w); box(g, sandy[2], x, floor[x] + 2 + rand() * 20, 2, 1); }
    // Coral: fans, tubes and domes.
    const corals = night ? ['#a8486e', '#c0683f', '#7a56b8', '#2f8f8a'] : ['#ff7f8f', '#ff9f5a', '#b48af0', '#2fb8a8'];
    for (let n = 0; n < w / 24; n++) {
      const x = Math.floor(rand() * w);
      const y = floor[x] + 2;
      const col = corals[Math.floor(rand() * corals.length)];
      const kind = rand();
      if (kind < 0.35) {
        const r = 4 + Math.floor(rand() * 5);
        disc(g, col, x, y, r);
        for (let i = 0; i < r * 2; i++) box(g, mix(col, '#ffffff', 0.7), x - r + 1 + rand() * r * 1.6, y - r + 1 + rand() * r);
      } else if (kind < 0.7) for (let i = 0; i < 4; i++) { const t = 6 + Math.floor(rand() * 10); box(g, i % 2 ? col : mix(col, '#000000', 0.86), x + i * 3, y - t, 2, t + 2); box(g, mix(col, '#ffffff', 0.6), x + i * 3, y - t, 2, 1); }
      else {
        const grow = (a: number, b: number, d: number, len: number) => {
          for (let i = 0; i < len; i++) box(g, col, a + Math.cos(d) * i, b + Math.sin(d) * i);
          if (len > 3) for (const s of [-0.5, 0.45]) grow(a + Math.cos(d) * len, b + Math.sin(d) * len, d + s, len * 0.7);
        };
        grow(x, y, -Math.PI / 2, 7 + rand() * 4);
      }
      for (let yy = y; yy < Math.min(h, y + 10); yy++) box(g, sandy[1], x - 9, Math.max(yy, floor[Math.max(0, x - 9)]), 0, 1);
    }
    const kelp = Array.from({ length: Math.round(w / 13) }, () => { const x = Math.floor(rand() * w); return { x, y: floor[x] + 2, n: Math.round(h * (0.12 + rand() * 0.34)), o: rand() * 9, near: rand() < 0.4 }; });
    const weed = night ? ['#0f4a4c', '#166058'] : ['#3aa58c', '#2a8a70'];
    const schools = night
      ? [{ a: '#2f86c0', b: '#5fc6ee', c: '#e6f6ff' }, { a: '#b86a2f', b: '#ffae5a', c: '#fff2d6' }, { a: '#8a56c8', b: '#c79aff', c: '#ffffff' }]
      : [{ a: '#e0672f', b: '#ff9a4a', c: '#ffffff' }, { a: '#2468c0', b: '#4f9af0', c: '#ffe27a' }, { a: '#d6a800', b: '#ffdc4a', c: '#3a3a4a' }];
    const fish = Array.from({ length: Math.max(3, Math.round(w / 70)) }, (_, i) => {
      const kind = Math.floor(rand() * 3);
      const img = sprite(FISH[kind], { ...schools[i % 3], e: night ? '#06121f' : '#1c2a3a' });
      const n = kind === 1 ? 7 + Math.floor(rand() * 6) : 1 + Math.floor(rand() * 2);
      return { left: img, right: flipped(img), y: h * (0.14 + rand() * 0.6), v: 5 + rand() * 9, dir: rand() < 0.5 ? 1 : -1, x: rand() * w, n, at: Array.from({ length: n }, () => ({ x: rand() * 38, y: rand() * 22, o: rand() * 9, dx: 0, dy: 0 })) };
    });
    const jellies = Array.from({ length: Math.max(1, Math.round(w / 210)) }, () => ({ x: rand() * w, y: h * (0.2 + rand() * 0.4), o: rand() * 9, c: rand() < 0.5 ? (night ? '#ff9ad0' : '#ffffff') : night ? '#8fd8ff' : '#ffc4de' }));
    const halo = ditherGlow(16, night ? '#4a6fd0' : '#ffffff', 0.35);
    const bubbles = Array.from({ length: Math.round(w / 14) }, () => ({ x: rand() * w, o: rand(), v: 0.05 + rand() * 0.08, r: rand() < 0.3 ? 2 : 1 }));
    return (o, t, p) => {
      o.clearRect(0, 0, w, h);
      const strand = (k: (typeof kelp)[number]) => {
        o.fillStyle = weed[k.near ? 1 : 0];
        for (let i = 0; i < k.n; i++) {
          const x = k.x + Math.round(Math.sin(t * 0.8 + k.o + i / 13) * (i / k.n) * 6);
          o.fillRect(x, k.y - i, 2, 1);
          if (i % 6 === 3) o.fillRect(x + ((i / 6) % 2 < 1 ? -2 : 2), k.y - i, 2, 1);
        }
      };
      kelp.filter((k) => !k.near).forEach(strand);
      o.drawImage(bed, 0, 0);
      kelp.filter((k) => k.near).forEach(strand);
      for (const j of jellies) {
        const beat = Math.sin(t * 1.6 + j.o);
        const [x, y] = [Math.round(j.x + Math.sin(t * 0.16 + j.o) * 24), Math.round(j.y - Math.sin(t * 0.1 + j.o) * h * 0.14 + beat * 2)];
        const r = 6 + Math.round(beat);
        o.drawImage(halo, x - 16, y - 16);
        o.globalAlpha = 0.75;
        o.fillStyle = j.c;
        for (let i = -r; i <= 0; i++) { const half = Math.floor(Math.sqrt(r * r - i * i)); o.fillRect(x - half, y + i, half * 2 + 1, 1); }
        for (let k = -2; k <= 2; k++) for (let i = 1; i < 13 - Math.abs(k) * 2; i++) if (i % 5 !== 4) o.fillRect(x + k * 2 + Math.round(Math.sin(t * 2 + i / 3 + k) * 1.2), y + i, 1, 1);
        o.globalAlpha = 1;
      }
      for (const f of fish) {
        const span = w + 90;
        const lead = ((((f.x + t * f.v * f.dir) % span) + span) % span) - 45;
        for (const m of f.at) {
          const [x, y] = [lead + m.x, f.y + m.y + Math.sin(t * 0.9 + m.o) * 2];
          // They get out of the way of the mouse, and drift back.
          const [dx, dy] = [x + m.dx - p.x, y + m.dy - p.y];
          const d = Math.hypot(dx, dy) || 1;
          if (d < 26) { m.dx += (dx / d) * 2.4; m.dy += (dy / d) * 2.4; }
          m.dx *= 0.95;
          m.dy *= 0.95;
          o.drawImage(f.dir > 0 ? f.right : f.left, Math.round(x + m.dx), Math.round(y + m.dy));
        }
      }
      o.fillStyle = night ? 'rgba(170,220,255,0.55)' : 'rgba(255,255,255,0.85)';
      for (const b of bubbles) {
        const k = (t * b.v + b.o) % 1;
        const [x, y] = [Math.round(b.x + Math.sin(t * 2 + b.o * 9) * 2), Math.round(h * (0.95 - k))];
        if (b.r === 1) o.fillRect(x, y, 1, 1);
        else { o.fillRect(x, y - 1, 2, 1); o.fillRect(x, y + 2, 2, 1); o.fillRect(x - 1, y, 1, 2); o.fillRect(x + 2, y, 1, 2); }
      }
    };
  },
};

/* ─── Pines: mountains, a cabin and snowy trees. The snow falls in a separate layer. ─── */
export const pines: Scene = {
  unit: 4,
  fps: 8,
  setup(w, h, c, rand) {
    const night = c.dark;
    const [back, g] = layer(w, h);
    ditherSky(g, w, h, night ? ['#0c1430', '#121d42', '#1b2a56', '#2a3c6c', '#40547f'] : ['#a9cdea', '#bfdcf0', '#d5e8f4', '#e9f2f6', '#fbf4ee']);
    if (night) for (let i = 0; i < w / 4; i++) box(g, '#8fa4d8', rand() * w, rand() * h * 0.4);
    const rock = night ? ['#24365f', '#1b2b50'] : ['#b3c9dc', '#9ab5cc'];
    const snow = night ? '#8fa6d0' : '#ffffff';
    [0, 1].forEach((k) => {
      // Peaks as a zigzag, with snow on their shoulders.
      const pts: [number, number][] = [[-10, h * 0.7]];
      for (let x = 0; x < w + 60; x += 34 + rand() * 40) pts.push([x, h * (k ? 0.5 + rand() * 0.12 : 0.3 + rand() * 0.16)], [x + 20 + rand() * 24, h * (0.62 + rand() * 0.06)]);
      const top = Array.from({ length: w }, (_, x) => { let i = 1; while (i < pts.length - 1 && pts[i][0] < x) i++; const [a, b] = [pts[i - 1], pts[i]]; return Math.round(a[1] + ((b[1] - a[1]) * (x - a[0])) / (b[0] - a[0] || 1) + Math.sin(x * 0.9) * 1.2); });
      fillRidge(g, top, h, rock[k]);
      top.forEach((y, x) => {
        const cap = Math.round(Math.max(0, h * (k ? 0.6 : 0.5) - y) * 0.45 + (x % 3));
        if (cap > 2) box(g, snow, x, y, 1, cap);
        if (top[Math.min(w - 1, x + 2)] > y) box(g, mix(rock[k], '#1b2b50', 0.86), x, y + cap, 1, 14 + (x % 4));
      });
    });
    const ground = [ridge(w, h * 0.74, h * 0.06, rand), ridge(w, h * 0.85, h * 0.05, rand)];
    const field = night ? ['#4a6391', '#6880ad'] : ['#dfeaf3', '#f7fafc'];
    const pine = (x: number, y: number, s: number, near: boolean) => {
      const [leaf, dark] = night ? (near ? ['#143348', '#0d2436'] : ['#1f4560', '#17354f']) : near ? ['#3d7a66', '#2c6152'] : ['#6fa394', '#5b9082'];
      box(g, night ? '#1c1a30' : '#6d4c3a', x, y - 2, 2, 4);
      for (let k = 0; k < 3; k++) {
        const base = y - 3 - k * s * 0.55;
        const half = s * (0.62 - k * 0.15);
        for (let i = 0; i < s * 0.75; i++) {
          const q = Math.round(half * (1 - i / (s * 0.75)));
          box(g, leaf, x - q, base - i, q * 2 + 2, 1);
          box(g, dark, x + 1, base - i, q + 1, 1);
          if (i > s * 0.3 || (x + i) % 3 === 0) box(g, night ? '#b9cbea' : '#ffffff', x - q, base - i, Math.max(1, Math.round(q * 0.8)), 1);
        }
      }
    };
    fillRidge(g, ground[0], h, field[0]);
    for (let n = 0; n < w / 7; n++) { const x = Math.floor(rand() * w); pine(x, ground[0][x] + 2, 6 + rand() * 6, false); }
    // The cabin sits in a gap.
    const cx = Math.round(w * 0.64);
    const cy = ground[1][cx] - 1;
    fillRidge(g, ground[1], h, field[1]);
    box(g, night ? '#3a2a34' : '#8a5a3c', cx - 11, cy - 10, 24, 12);
    for (let i = 0; i < 12; i += 3) box(g, night ? '#2c1f29' : '#744a30', cx - 11, cy - 10 + i, 24, 1);
    for (let i = 0; i < 9; i++) box(g, i > 6 ? field[1] : night ? '#c4d3ee' : '#ffffff', cx - 14 + i * 1.6, cy - 11 - i, 30 - i * 3.2, 1);
    box(g, night ? '#2c1f29' : '#5f5a5a', cx + 6, cy - 21, 4, 7);
    box(g, night ? '#c4d3ee' : '#ffffff', cx + 5, cy - 22, 6, 1);
    const pane = night ? '#ffcb6b' : '#ffe6a8';
    for (const x of [cx - 8, cx + 7]) { box(g, pane, x, cy - 7, 4, 4); box(g, night ? '#3a2a34' : '#744a30', x + 2, cy - 7, 1, 4); }
    box(g, night ? '#1f1620' : '#5a3a26', cx - 1, cy - 7, 4, 9);
    if (night) { const q = ditherGlow(20, '#ffb04a', 0.42); g.drawImage(q, cx - 19, cy - 20); for (const x of [cx - 8, cx + 7]) box(g, pane, x, cy - 7, 4, 4); }
    for (let n = 0; n < w / 16; n++) { const x = Math.floor(rand() * w); if (Math.abs(x - cx) > 26) pine(x, ground[1][x] + 3 + rand() * 6, 11 + rand() * 12, true); }
    for (let n = 0; n < w / 2; n++) { const x = Math.floor(rand() * w); box(g, night ? '#7f96c0' : '#d6e4ef', x, ground[1][x] + 6 + rand() * h * 0.12, 3, 1); }
    return (o, t) => {
      o.drawImage(back, 0, 0);
      for (let i = 0; i < 6; i++) {
        const k = (t * 0.16 + i / 6) % 1;
        if (k < 0.88) disc(o, night ? '#5a6fa0' : '#eef3f6', cx + 8 + k * 16 + Math.sin(k * 8 + i) * 2, cy - 23 - k * 30, Math.round(1 + k * 3));
      }
    };
  },
};

/* ─── Lanterns over a night market ─── */
export const lanterns: Scene = {
  unit: 4,
  fps: 20,
  setup(w, h, c, rand) {
    const night = c.dark;
    const [back, g] = layer(w, h);
    ditherSky(g, w, h, night ? ['#170d24', '#22112e', '#331737', '#4c1f3c', '#6b2c3c'] : ['#ffd9b0', '#ffe2bd', '#ffeaca', '#fff1da', '#fff6e8']);
    // Rooftops behind.
    const wall = night ? ['#1d1029', '#120a1c'] : ['#e8b48c', '#cf8a68'];
    [0, 1].forEach((k) => {
      for (let x = -10; x < w; ) {
        const bw = 34 + Math.floor(rand() * 40);
        const top = Math.round(h * (k ? 0.7 : 0.55) + rand() * h * 0.08);
        box(g, wall[k], x, top, bw, h - top);
        for (let i = 0; i < 6; i++) box(g, wall[k], x - 4 + i * 2, top - i, bw + 8 - i * 4, 1);
        for (let yy = top + 6; yy < h; yy += 9) for (let xx = x + 5; xx < x + bw - 6; xx += 9) if (rand() < 0.4) box(g, night ? mix('#ffb04a', wall[k], k ? 0.7 : 0.4) : mix('#fff6e0', wall[k], 0.7), xx, yy, 4, 5);
        x += bw + 3;
      }
    });
    // Stalls along the front: striped awnings, counters, bowls.
    const fy = Math.round(h * 0.86);
    const cloth = night ? [['#c23b4a', '#f0d9c0'], ['#1f7a7a', '#f0d9c0'], ['#c9822f', '#5a2140']] : [['#e8505a', '#fff6ea'], ['#1f9a94', '#fff6ea'], ['#f2a83a', '#c9446a']];
    const steam: number[] = [];
    for (let x = 4, i = 0; x < w; x += 78, i++) {
      const [a, b] = cloth[i % 3];
      if (night) g.drawImage(ditherGlow(34, '#ffb04a', 0.5), x - 4, fy - 26);
      box(g, night ? '#3a1c2a' : '#a8603f', x + 2, fy, 2, h - fy);
      box(g, night ? '#3a1c2a' : '#a8603f', x + 58, fy, 2, h - fy);
      box(g, night ? '#ffcf7a' : '#ffe9c4', x + 4, fy, 54, h - fy);
      box(g, night ? '#5a2c30' : '#c07a4c', x + 2, h - 10, 58, 10);
      for (let k = 0; k < 6; k++) { box(g, k % 2 ? '#ffffff' : a, x + 8 + k * 8, h - 13, 5, 3); }
      for (let s = 0; s < 8; s++) for (let y = 0; y < 8; y++) box(g, s % 2 ? b : a, x - 1 + s * 8 - (y >> 2) + (s < 4 ? 1 : 0), fy - 8 + y, 8, 1);
      for (let s = 0; s < 8; s++) disc(g, s % 2 ? b : a, x + 3 + s * 8, fy, 3);
      steam.push(x + 12, x + 40);
    }
    const shades = night ? ['#ff5a4a', '#ff8a3a', '#ffc24a', '#ff6f8f', '#4fc4b8'] : ['#f0483e', '#f58a2c', '#f7b733', '#ee6a8a', '#2fa89c'];
    const lamp = (r: number, color: string) => {
      const [k, q] = layer(r * 2 + 3, r * 2 + 9);
      const [hi, lo] = [mix(color, '#fff2c0', night ? 0.35 : 0.65), mix(color, '#5a1020', 0.82)];
      disc(q, lo, r + 1, r + 3, r);
      disc(q, color, r + 1, r + 2, r - 1);
      disc(q, hi, r + 1, r + 3, Math.max(1, r - 3));
      for (let y = 3; y < r * 2 + 2; y += 3) { q.fillStyle = 'rgba(90,16,32,0.22)'; q.fillRect(2, y, r * 2 - 1, 1); }
      box(q, night ? '#3a1420' : '#7a2a30', r - 1, 1, 5, 2);
      box(q, night ? '#3a1420' : '#7a2a30', r - 1, r * 2 + 3, 5, 1);
      box(q, color, r + 1, r * 2 + 4, 1, 5);
      return k;
    };
    // Three rows of strings, from far and small to near and big.
    const strings = [0, 1, 2].flatMap((row) => {
      const r = 4 + row * 2;
      const span = 120 + row * 46;
      return Array.from({ length: Math.ceil(w / span) + 1 }, (_, i) => ({
        row,
        r,
        x: i * span - rand() * 40 - 20,
        w: span,
        y: h * (0.06 + row * 0.1) + rand() * 8,
        sag: 12 + row * 5,
        lamps: Array.from({ length: 4 + (row === 0 ? 1 : 0) }, (_, k) => ({ k: (k + 0.7) / (4.4 + (row === 0 ? 1 : 0)), img: lamp(r, shades[Math.floor(rand() * shades.length)]), o: rand() * 9, push: 0 })),
      }));
    });
    const glows = [0, 1, 2].map((row) => ditherGlow(12 + row * 6, night ? '#ff9a4a' : '#fff6d0', night ? 0.5 : 0.7));
    const embers = Array.from({ length: night ? 20 : 8 }, () => ({ x: rand() * w, o: rand(), v: 0.03 + rand() * 0.05 }));
    return (o, t, p) => {
      o.drawImage(back, 0, 0);
      steam.forEach((x, i) => { for (let k = 0; k < 4; k++) { const q = (t * 0.3 + k / 4 + i * 0.13) % 1; o.globalAlpha = 0.4 * (1 - q); box(o, '#ffffff', x + Math.sin(q * 7 + i) * 3, h - 15 - q * 22, 2, 2); } });
      o.globalAlpha = 1;
      for (const s of strings) {
        const sag = s.sag + Math.sin(t * 0.6 + s.x) * 1.4;
        o.fillStyle = night ? '#5a2c40' : '#a8604a';
        for (let x = 0; x < s.w; x++) { const k = x / s.w; o.fillRect(Math.round(s.x + x), Math.round(s.y + 4 * sag * k * (1 - k)), 1, 1); }
        for (const l of s.lamps) {
          const x = s.x + s.w * l.k;
          const y = s.y + 4 * sag * l.k * (1 - l.k);
          const near = Math.hypot(p.x - x, p.y - y - s.r) < 20 + s.r;
          l.push += ((near ? 3.4 : 0) - l.push) * 0.08;
          const sway = Math.sin(t * (1.1 + l.push * 0.6) + l.o) * (0.8 + l.push);
          const gl = glows[s.row];
          const [lx, ly] = [Math.round(x + sway), Math.round(y)];
          o.drawImage(gl, lx - gl.width / 2, ly + s.r - gl.height / 2);
          o.drawImage(l.img, lx - s.r - 1, ly);
        }
      }
      for (const e of embers) { const k = (t * e.v + e.o) % 1; box(o, night ? '#ffb04a' : '#ffffff', e.x + Math.sin(t + e.o * 20) * 6, h * (0.95 - k * 0.9)); }
    };
  },
};

/* ─── Flying pencils, in the spirit of old screensavers ─── */
const PENCIL = ['...........oo...', '..........oppo..', '.........okkpo..', '........oykko...', '.......oyyyo....', '......oyyyo.....', '.....oyyyo......', '....oyyyo.......', '...oyyyo........', '..owyyo.........', '.owwwo..........', '.okwo...........', 'okoo............', 'oo..............'];
const WINGS = [
  ['.....www', '...wwwgw', '.wwwwgw.', 'wwwggw..', '.gggw...', '...w....'],
  ['........', '.....www', 'wwwwwwgw', '.gwwwggw', '...gggw.', '........'],
  ['........', '........', '...wwwww', '.wwwwwgw', 'wwwgggw.', 'ggw.....', 'w.......'],
];
const SUM = ['oooooooooo', 'ommmmmmmmo', 'omLLLLLLmo', 'omLLLLLLmo', 'ommmmmmmmo', 'omkmkmkmro', 'ommmmmmmmo', 'omkmkmkmro', 'ommmmmmmmo', 'omkmkmkmeo', 'ommmmmmmmo', 'oooooooooo'];
export const pencils: Scene = {
  unit: 4,
  fps: 20,
  setup(w, h, c, rand) {
    const night = c.dark;
    const [back, g] = layer(w, h);
    g.fillStyle = c.board;
    g.fillRect(0, 0, w, h);
    if (night) for (let i = 0; i < (w * h) / 700; i++) box(g, ['#ffffff', '#8f95c0', '#5a5f8a'][Math.floor(rand() * 3)], rand() * w, rand() * h);
    else {
      // The old desktop weave.
      const weave = mix(c.board, '#ffffff', 0.9);
      for (let y = 0; y < h; y += 4) for (let x = (y / 4) % 2 ? 2 : 0; x < w; x += 4) box(g, weave, x, y);
    }
    const o0 = night ? '#05050c' : '#14223a';
    const pencil = sprite(PENCIL, { o: o0, p: '#ff8fae', k: '#c9ccd6', y: '#ffcf3a', w: '#f6d9a8' });
    // The lead.
    const [body, b] = layer(16, 14);
    b.drawImage(pencil, 0, 0);
    box(b, '#2a2a34', 1, 11, 2, 2);
    const calc = sprite(SUM, { o: o0, m: '#dcdfe8', L: '#a8d8a0', k: '#6d7488', r: '#ff8a4a', e: '#4f8ff0' });
    const wings = WINGS.map((q) => sprite(q, { w: '#ffffff', g: '#c4ccdf' }));
    const backs = wings.map(flipped);
    const flock = Array.from({ length: Math.max(7, Math.round((w * h) / 6400)) }, () => ({ x: rand(), y: rand(), v: 16 + rand() * 22, o: rand() * 9, calc: rand() < 0.24 })).sort((a, b2) => a.v - b2.v);
    return (o, t, p) => {
      o.drawImage(back, 0, 0);
      for (const f of flock) {
        // Down and to the left, forever.
        const run = t * f.v;
        const x = w + 20 - ((f.x * (w + 60) + run) % (w + 60));
        const y = ((f.y * (h + 50) + run * 0.5) % (h + 50)) - 25;
        const near = Math.hypot(p.x - x, p.y - y) < 30;
        const beat = [0, 1, 2, 1][Math.floor(t * (near ? 16 : 8) + f.o) % 4];
        const [px, py] = [Math.round(x), Math.round(y + Math.sin(t * 3 + f.o) * 1.5)];
        if (f.calc) {
          o.drawImage(backs[beat], px + 7, py - 3);
          o.drawImage(calc, px, py);
          o.drawImage(wings[beat], px - 5, py - 3);
        } else {
          o.drawImage(backs[beat], px + 7, py - 1);
          o.drawImage(body, px, py);
          o.drawImage(wings[beat], px - 2, py - 1);
        }
      }
    };
  },
};
