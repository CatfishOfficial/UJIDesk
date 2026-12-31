import { box, layer, rgb, type Scene } from './kit';
import { clamp, fbm, haze, hazy, lamp, noiseOf, Painting, ramp, slide, smooth, UNIT } from './paint';

/* ─── Rainy city: towers across a river, and every window is a light of its own ─── */

interface Pane {
  x: number; y: number; w: number; h: number;
  row: number;
  /** Its own colour, whether it's on, and how strongly it can shine through the haze. */
  color: number; on: boolean; a: number;
  tower: number; floor: number;
  /** How brightly the mouse has lit it. */
  heat: number;
  shown: number;
}

/** Window colours: five lamps, then the accents for signs and lit-up towers. Neon at night, a few quiet ones by day. */
const LAMPS = ['#ffd591', '#ffbd66', '#ffe9bd', '#b9d8ff', '#ff9f6b'];
const NEON = ['#ff5fa2', '#ff9a4d', '#ffd36b', '#4de8c2', '#4db8ff', '#9b7bff'];
const QUIET = ['#e88a9c', '#ffb066', '#86c5cf'];
const STEPS = 6;

export const city: Scene = {
  unit: UNIT,
  fps: 24,
  setup(w, h, c, rand) {
    const night = c.dark;
    const SHOW = night ? NEON : QUIET;
    const COLORS = [...LAMPS, ...SHOW];
    const n = noiseOf(rand);
    const shore = Math.round(h * 0.76);
    // Low cloud, lit from under by the city: warm in places, pink and teal in others.
    const p = new Painting(w, h);
    const cloud = ramp(night ? ['#080a1c', '#10142e', '#1c2145', '#322e5f', '#574170', '#8c567a'] : ['#7b89a1', '#94a1b6', '#afb8c8', '#c9ccd5', '#e0dada', '#f1e6d9'], 14);
    const teal = ramp(night ? ['#133852', '#1f6076'] : ['#a9c0cc', '#c8d8da'], 3);
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const s = 0.45 + y / h;
        const a = fbm(n, x * 0.0085 * s + 4, y * 0.024 * s + 4, 5), b = fbm(n, x * 0.0085 * s + 4.25, y * 0.024 * s + 4.4, 5);
        p.put(x, y, cloud, 0.1 + (y / shore) * 0.66 + (a - 0.5) * 0.55 + (a - b) * 1.6);
        const t = smooth(0.55, 0.78, fbm(n, x * 0.006 + 70, y * 0.012 + 30, 3)) * smooth(h * 0.1, h * 0.5, y) * 0.6;
        const q = Math.floor(t * 5 + (Painting.dot(x, y, (t * 5) % 1) ? 1 : 0)) / 5;
        if (q > 0) p.put(x, y, teal, a, q);
      }
    const sky = p.canvas();

    const air = night ? '#524a76' : '#d3d3da';
    const town = new Painting(w, h);
    const owner = new Uint16Array(w * h);
    const panes: Pane[] = [];
    const towers: { x: number; w: number; top: number; row: number; show: number; o: number; hue: number }[] = [];
    const beacons: [number, number][] = [];
    const rows = [
      { far: 0.7, low: 0.2, high: 0.52, min: 14, max: 30, on: 0.24, gap: 2 },
      { far: 0.42, low: 0.14, high: 0.42, min: 20, max: 42, on: 0.32, gap: 3 },
      { far: 0.12, low: 0.06, high: 0.26, min: 30, max: 62, on: 0.38, gap: 4 },
    ];
    const face = night ? ['#080b1e', '#121836', '#212850', '#39406e'] : ['#4d5d84', '#64749a', '#8390b1', '#a9b2ca'];
    rows.forEach((r, ri) => {
      const c0 = ramp(hazy(face, air, r.far), 8);
      for (let x0 = -Math.floor(rand() * 12); x0 < w; ) {
        const bw = Math.round(r.min + rand() * (r.max - r.min));
        const tall = h * (r.low + rand() ** 1.6 * (r.high - r.low));
        const top = Math.round(shore - tall);
        const kind = rand();
        // Towers step in near the top; one side faces the light.
        const inset = kind < 0.4 && tall > h * 0.2 ? Math.round(bw * 0.18) : 0;
        const corner = Math.round(bw * (0.62 + rand() * 0.2));
        const [gx, gy] = [r.gap + (rand() < 0.35 ? 0 : 1), r.gap + 1 + Math.floor(rand() * 2)];
        const busy = r.on * (0.5 + rand());
        const id = towers.length + 1;
        // Most towers just have people home. Some have a light show, more of them at night.
        towers.push({ x: x0, w: bw, top, row: ri, show: rand() < (night ? 0.24 : 0.1) ? 1 + Math.floor(rand() * 3) : 0, o: rand() * 50, hue: Math.floor(rand() * SHOW.length) });
        const stepAt = (y: number) => (y < top + tall * 0.2 ? inset : 0);
        for (let y = top; y < shore; y++) {
          const step = stepAt(y);
          const mist = smooth(shore - h * 0.3, shore, y) * (0.12 + r.far * 0.4);
          for (let x = Math.max(0, x0 + step); x < Math.min(w, x0 + bw - step); x++) {
            const u = x - x0, v = y - top;
            const pane = v > 4 && u % gx !== 0 && v % gy !== 0 && v % gy !== gy - 1 && u > 1 && u < bw - 2;
            town.put(x, y, c0, (u > corner ? 0.2 : 0.52) + mist * 0.7 + (v < 2 ? 0.22 : 0) + (n(x * 0.2, y * 0.05) - 0.5) * 0.1 - (pane ? 0.13 : 0));
            owner[y * w + x] = id;
          }
        }
        // Its windows.
        for (let j = 1; j * gy < tall - 2; j++)
          for (let i = 0; i * gx < bw; i++) {
            const [u, v] = [i * gx + 1, j * gy + 1];
            const [x, y] = [x0 + u, top + v];
            if (v <= 4 || u < 2 || u + gx - 1 > bw - 2 || x < stepAt(y) + x0 + 1 || x + gx > x0 + bw - stepAt(y)) continue;
            const mist = smooth(shore - h * 0.24, shore, y) * (0.45 - ri * 0.17);
            panes.push({ x, y, w: gx - 1, h: Math.max(1, gy - 2), row: ri, color: rand() < 0.86 ? Math.floor(rand() * 3) : 3 + Math.floor(rand() * 2), on: rand() < busy, a: (u > corner ? 0.5 : 0.95) * (0.62 + ri * 0.17) * (1 - mist), tower: id - 1, floor: j, heat: 0, shown: 0 });
          }
        if (kind > 0.72) {
          const mx = x0 + Math.round(bw / 2);
          const m = Math.round(h * 0.03 + rand() * h * 0.05);
          for (let i = 0; i < m; i++) town.put(mx, top - i, c0, 0.3);
          if (ri < 2) beacons.push([mx, top - m]);
        } else if (kind > 0.55) for (let y = -7; y < 0; y++) for (let x = 0; x < 8; x++) if (y > -5 || (x > 1 && x < 6)) town.put(x0 + 4 + x, top + y, c0, x > 4 ? 0.15 : 0.45);
        x0 += bw + (rand() < 0.25 ? Math.floor(rand() * 8) : 0);
      }
      // Mist lies between the rows, only where there is a building to hide.
      const fog = ramp([air, air], 2);
      for (let y = Math.round(shore - h * 0.24); y < shore; y++)
        for (let x = 0; x < w; x++) {
          if (!owner[y * w + x]) continue;
          const k = smooth(shore - h * 0.24, shore, y) * (0.66 - ri * 0.17) * (0.5 + fbm(n, x * 0.02 + ri * 9, y * 0.06, 3));
          const q = Math.floor(k * 6 + (Painting.dot(x, y, (k * 6) % 1) ? 1 : 0)) / 6;
          if (q > 0) town.put(x, y, fog, 1, Math.min(0.9, q * 0.85));
        }
    });
    // A window behind a nearer tower doesn't count.
    const mine = (q: Pane, x: number, y: number) => x >= 0 && x < w && owner[y * w + x] === q.tower + 1;
    const seen = panes.filter((q) => mine(q, q.x, q.y) && mine(q, q.x + q.w - 1, q.y + q.h - 1) && mine(q, q.x, q.y + q.h - 1) && mine(q, q.x + q.w - 1, q.y));

    // The quay: a dark wall with lamps along it.
    const wall = ramp(night ? ['#05070f', '#151930', '#2c3050'] : ['#43506f', '#5d6b8a', '#8591aa'], 6);
    for (let y = shore - 5; y < shore; y++) for (let x = 0; x < w; x++) town.put(x, y, wall, (y === shore - 5 ? 0.85 : 0.35) + (n(x * 0.3, y) - 0.5) * 0.2);
    const posts: number[] = [];
    for (let x = 16; x < w; x += 46) {
      posts.push(x);
      for (let i = 0; i < 13; i++) town.put(x, shore - 5 - i, wall, 0.1);
      for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) town.put(x + a - 1, shore - 20 + b, ramp(['#ffe9b8', '#fff8e4'], 2), 1);
    }
    const built = town.canvas();

    // Neon signs down the sides of some near towers.
    const signs = towers.filter((q) => q.row === 2 && q.top < shore - 34 && q.x > 0 && q.x + q.w < w).filter((_, i) => i % 2 === 0).slice(0, Math.ceil(w / (night ? 90 : 200))).map((q, i) => {
      const tall = Math.min(26, shore - q.top - 20);
      return { x: q.x + (i % 2 ? 2 : q.w - 7), y: q.top + 6, h: tall, c: SHOW[(i * 5 + 1) % SHOW.length], o: rand() * 40, glyphs: Array.from({ length: Math.floor((tall - 2) / 5) }, () => Array.from({ length: 12 }, () => rand() < 0.62)) };
    });
    const halo = Object.fromEntries(SHOW.map((x) => [x, lamp(22, x, 0.75)]));
    const street = lamp(14, '#ffb964', 0.8);
    const red = lamp(6, '#ff4d5e', 0.9);
    // What the mouse carries: a light in the haze.
    const torch = lamp(46, night ? '#c79bff' : '#ffcf94', night ? 0.3 : 0.16);

    const deep = h - shore;
    const [view, v] = layer(w, shore);
    const [lit, l] = layer(w, shore);
    // The lights again, tiny and soft, to spread through the wet air.
    const [bw, bh] = [Math.ceil(w / 7), Math.ceil(shore / 7)];
    const [bloom, bg] = layer(bw, bh);
    const paint = COLORS.map((x) => { const [r, g, b] = rgb(x); return (a: number) => `rgba(${r},${g},${b},${a})`; });
    const banks = [
      { img: haze(Math.round(w * 1.25), Math.round(h * 0.34), night ? '#665993' : '#e9e6e8', n, { seed: 12, core: 0.7, strength: night ? 0.62 : 0.66 }), y: shore - h * 0.31, v: 2.6 },
      { img: haze(Math.round(w * 1.1), Math.round(h * 0.26), night ? '#40688f' : '#dfe5ec', n, { seed: 55, size: 0.016, core: 0.75, strength: night ? 0.5 : 0.5 }), y: shore - h * 0.21, v: -4.2 },
    ];
    const low = haze(Math.round(w * 1.15), Math.round(h * 0.16), night ? '#7568a2' : '#efecec', n, { seed: 90, core: 0.5, strength: night ? 0.4 : 0.55 });

    const cars = Array.from({ length: Math.round(w / 34) }, (_, i) => ({ x: rand() * (w + 40), v: (i % 2 ? 1 : -1) * (13 + rand() * 9) }));
    const roofs = towers.filter((q) => q.row === 0 && q.top < h * 0.4).sort((a, b) => a.x - b.x);
    const beams = [0.18, 0.55, 0.86].map((k, i) => { const q = roofs[Math.min(roofs.length - 1, Math.floor(k * roofs.length))]; return { x: q ? q.x + q.w / 2 : w * k, y: q ? q.top : h * 0.4, a: 0, o: i * 2.1, c: night ? [NEON[4], '#fff1cf', NEON[0]][i] : '#f4ecdc' }; });
    const drops = Array.from({ length: Math.round((w * h) / 620) }, () => { const z = rand() ** 2; return { x: rand() * w, y: rand() * h, z, v: 150 + z * 190, l: Math.round(3 + z * 9) }; });
    const rings = Array.from({ length: Math.round(w / 12) }, () => ({ x: rand() * w, y: shore + 5 + rand() * (deep - 8), at: -rand() }));
    const far = night ? 'rgba(178,190,236,0.17)' : 'rgba(255,255,255,0.32)', near = night ? 'rgba(212,220,255,0.34)' : 'rgba(255,255,255,0.62)';

    const R = 44;
    let tick = 0;
    return (o, t, m) => {
      tick++;
      const over = m.x > -99 && m.y > -99;
      // Over the river, the mouse lights what is reflected there.
      const my = m.y > shore ? shore - (m.y - shore) * 1.5 : m.y;
      // People come and go.
      for (let i = 0; i < 4; i++) {
        const q = seen[Math.floor(Math.random() * seen.length)];
        if (q) q.on = Math.random() < rows[q.row].on * 0.95;
      }
      for (const q of seen) {
        const dx = q.x - m.x, dy = q.y - my;
        const d = over ? dx * dx + dy * dy : 1e9;
        if (d < R * R) {
          // Everyone near the mouse switches a light on. At night, colour runs through them.
          const k = 1 - Math.sqrt(d) / R;
          if (k * 1.5 > q.heat) q.heat = Math.min(1, q.heat + 0.22 * (0.4 + k));
        } else q.heat *= 0.968;
        let level = q.on ? 0.86 : 0;
        let color = q.color;
        const s = towers[q.tower];
        if (s.show === 1) {
          // Bands of light climb the tower.
          const k = Math.sin(q.floor * 0.42 - t * 1.5 + s.o);
          if (k > 0.35) { level = 0.35 + k * 0.6; color = LAMPS.length + s.hue; }
        } else if (s.show === 2) {
          // One colour washes into the next.
          const k = (t * 0.09 + s.o + q.floor * 0.012) % SHOW.length;
          if (q.on || (q.floor + q.x) % 3 === 0) { level = 0.75; color = LAMPS.length + Math.floor(k); }
        } else if (s.show === 3 && !q.on && n(q.x * 1.7 + Math.floor(t * 1.4) * 3.1, q.y * 1.3) > 0.8) level = 0.8;
        if (q.heat > 0.12 && q.heat > level * 0.35) { level = Math.max(level * 0.6, q.heat); color = night ? LAMPS.length + (((Math.floor(q.x * 0.03 + q.y * 0.025 - t * 0.9) % NEON.length) + NEON.length) % NEON.length) : q.color; }
        const step = Math.round(level * STEPS);
        const key = step ? step * 100 + color : 0;
        if (key === q.shown) continue;
        q.shown = key;
        l.clearRect(q.x, q.y, q.w, q.h);
        if (!step) continue;
        l.fillStyle = paint[color]((step / STEPS) * q.a);
        l.fillRect(q.x, q.y, q.w, q.h);
      }
      if (tick % 3 === 1) {
        bg.clearRect(0, 0, bw, bh);
        bg.imageSmoothingEnabled = true;
        bg.drawImage(lit, 0, 0, bw, bh);
      }

      v.drawImage(sky, 0, 0);
      // Searchlights in the cloud. They swing on their own, and look round for the mouse.
      v.globalCompositeOperation = 'lighter';
      for (const q of beams) {
        const want = over && my < q.y ? clamp(Math.atan2(m.x - q.x, q.y - my), -1.1, 1.1) : Math.sin(t * 0.16 + q.o) * 0.6;
        q.a += (want - q.a) * 0.045;
        const [ex, ey] = [q.x + Math.sin(q.a) * h * 0.62, q.y - Math.cos(q.a) * h * 0.62];
        const [nx, ny] = [Math.cos(q.a) * h * 0.055, Math.sin(q.a) * h * 0.055];
        const f = v.createLinearGradient(q.x, q.y, ex, ey);
        const [r, g, b] = rgb(q.c);
        f.addColorStop(0, `rgba(${r},${g},${b},${night ? 0.27 : 0.2})`);
        f.addColorStop(1, `rgba(${r},${g},${b},0)`);
        v.fillStyle = f;
        v.beginPath();
        v.moveTo(q.x - 1, q.y);
        v.lineTo(ex - nx, ey - ny);
        v.lineTo(ex + nx, ey + ny);
        v.lineTo(q.x + 1, q.y);
        v.fill();
      }
      v.globalCompositeOperation = 'source-over';
      v.drawImage(built, 0, 0);
      v.drawImage(lit, 0, 0);
      for (const s of signs) {
        // Neon: steady, with a stutter now and then.
        const on = Math.sin(t * 0.7 + s.o) > -0.93 || Math.sin(t * 31) > 0;
        box(v, night ? '#0c0f22' : '#46506e', s.x, s.y, 5, s.h);
        if (!on) continue;
        v.fillStyle = s.c;
        s.glyphs.forEach((k, i) => k.forEach((x, j) => { if (x) v.fillRect(s.x + 1 + (j % 3), s.y + 1 + i * 5 + Math.floor(j / 3), 1, 1); }));
        v.globalCompositeOperation = 'lighter';
        v.globalAlpha = night ? 0.6 : 0.35;
        v.drawImage(halo[s.c], s.x - 20, Math.round(s.y + s.h / 2 - 22));
        v.globalAlpha = 1;
        v.globalCompositeOperation = 'source-over';
      }
      for (const b of banks) slide(v, b.img, t * b.v, b.y);
      v.globalCompositeOperation = 'lighter';
      v.imageSmoothingEnabled = true;
      v.globalAlpha = night ? 0.75 : 0.13;
      v.drawImage(bloom, 0, 0, bw * 7, bh * 7);
      v.globalAlpha = 1;
      if (over) {
        v.drawImage(torch, Math.round(m.x) - 46, Math.round(my) - 46);
      }
      if (night) for (const x of posts) v.drawImage(street, x - 14, shore - 33);
      for (const [x, y] of beacons) if (Math.sin(t * 1.6 + x) > 0.2) v.drawImage(red, x - 6, y - 6);
      v.globalCompositeOperation = 'source-over';

      // A train along the quay now and then, and cars in front of it.
      const tx = Math.round(w + 40 - ((t * 34) % (w * 2.4 + 300)));
      for (let k = 0; k < 5; k++) {
        const x = tx + k * 37;
        if (x > w || x < -40) continue;
        box(v, night ? '#1c2348' : '#e6e4ec', x, shore - 15, 35, 9);
        box(v, night ? '#39407a' : '#fbf8f8', x, shore - 15, 35, 1);
        box(v, c.accent, x, shore - 8, 35, 1);
        for (let j = 0; j < 6; j++) box(v, night ? '#ffe3a6' : '#8794b4', x + 3 + j * 5, shore - 13, 4, 3);
      }
      for (const q of cars) {
        const x = Math.round((((q.x + t * q.v) % (w + 40)) + w + 40) % (w + 40)) - 20;
        box(v, q.v > 0 ? '#ff4d5e' : '#fff3cf', x, shore - 7, 2, 1);
        box(v, q.v > 0 ? '#fff3cf' : '#ff4d5e', x + 6, shore - 7, 2, 1);
      }

      o.drawImage(view, 0, 0);
      // The river: the same picture upside down, each row sliding a little.
      for (let y = 0; y < deep; y++) {
        const s = Math.sin(y * 0.9 + t * 1.7) * (0.6 + y * 0.035) + Math.sin(y * 0.37 - t * 1.1) * (0.5 + y * 0.03);
        o.drawImage(view, 0, Math.max(0, Math.round(shore - 1 - y * 1.5)), w, 1, Math.round(s) - 5, shore + y, w + 10, 1);
      }
      o.fillStyle = night ? 'rgba(10,14,40,0.42)' : 'rgba(112,128,166,0.34)';
      o.fillRect(0, shore, w, deep);
      // Bright lights run down the water in long streaks.
      o.globalCompositeOperation = 'lighter';
      o.imageSmoothingEnabled = true;
      o.globalAlpha = night ? 0.58 : 0.08;
      o.save();
      o.translate(0, shore);
      o.scale(1, -1);
      o.drawImage(bloom, 0, bh * 0.45, bw, bh * 0.55, 0, -deep, w, deep);
      o.restore();
      o.imageSmoothingEnabled = false;
      if (night) for (const x of posts) for (let y = 0; y < deep * 0.75; y += 1) { o.globalAlpha = 0.42 * (1 - y / (deep * 0.75)); box(o, '#ffb35c', x - 1 + Math.round((n(y * 0.6 - t * 1.5, x) - 0.5) * 5), shore + y, 2 + Math.round(n(y, x) * 2)); }
      o.globalAlpha = 1;
      o.globalCompositeOperation = 'source-over';
      for (let y = 1; y < deep; y += 3) { o.fillStyle = night ? 'rgba(160,165,225,0.12)' : 'rgba(255,255,255,0.22)'; const x = ((y * 97 + t * (4 + (y % 5))) % (w + 60)) - 30; o.fillRect(Math.round(x), shore + y, 14 + (y % 7) * 3, 1); o.fillRect(Math.round((x + w * 0.45) % w), shore + y, 9 + (y % 5) * 3, 1); }
      slide(o, low, t * 3, shore - h * 0.07);
      // Rings where the rain lands.
      o.fillStyle = night ? 'rgba(200,210,255,0.42)' : 'rgba(255,255,255,0.7)';
      for (const r of rings) {
        r.at += 0.055;
        if (r.at > 1) { r.at = -Math.random() * 0.5; r.x = Math.random() * w; r.y = shore + 4 + Math.random() ** 0.8 * (deep - 6); }
        if (r.at < 0) continue;
        const size = 1 + r.at * (2 + ((r.y - shore) / deep) * 5);
        const q = Math.round(size);
        const flat = Math.max(1, Math.round(size * 0.35));
        o.globalAlpha = 1 - r.at;
        o.fillRect(Math.round(r.x) - q, Math.round(r.y), 1, 1);
        o.fillRect(Math.round(r.x) + q, Math.round(r.y), 1, 1);
        o.fillRect(Math.round(r.x) - q + 1, Math.round(r.y) - flat, q * 2 - 1, 1);
        o.fillRect(Math.round(r.x) - q + 1, Math.round(r.y) + flat, q * 2 - 1, 1);
      }
      o.globalAlpha = 1;
      for (const d of drops) {
        const y = (d.y + t * d.v) % (h + 16);
        const x = (d.x + w * 9 - y * 0.12 - t * 6) % w;
        o.fillStyle = d.z > 0.45 ? near : far;
        o.fillRect(Math.round(x), Math.round(y), 1, Math.ceil(d.l / 2));
        o.fillRect(Math.round(x + 0.12 * d.l), Math.round(y - d.l / 2), 1, Math.ceil(d.l / 2));
      }
    };
  },
};
