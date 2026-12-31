import { box, layer, mix, type Scene } from './kit';
import { fbm, glow, hazy, noiseOf, Painting, ramp, smooth, UNIT } from './paint';

/* ─── Rainy city: a skyline across the water, its lights in the river ─── */

export const city: Scene = {
  unit: UNIT,
  fps: 24,
  setup(w, h, c, rand) {
    const night = c.dark;
    const n = noiseOf(rand);
    const shore = Math.round(h * 0.76);
    const p = new Painting(w, h);
    // Heavy cloud, lit from under by the city.
    const cloud = ramp(night ? ['#070b18', '#0f1629', '#1b2640', '#30395a', '#594f70', '#8a6a78'] : ['#73848f', '#8e9ea8', '#a9b6bd', '#c3ccd0', '#d9dddc', '#eae8e1'], 14);
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const s = 0.45 + y / h;
        const a = fbm(n, x * 0.0085 * s + 4, y * 0.024 * s + 4, 5), b = fbm(n, x * 0.0085 * s + 4.25, y * 0.024 * s + 4.4, 5);
        p.put(x, y, cloud, 0.12 + (y / shore) * 0.62 + (a - 0.5) * 0.55 + (a - b) * 1.6);
      }
    const air = night ? '#4a4a6c' : '#c6ced2';
    const lamps = night ? ['#ffd591', '#ffbd66', '#ffe9bd', '#b9d8ff', '#ffc77d'] : ['#ffe7b3', '#ffdc9a', '#f3f6f4'];
    const blink: [number, number][] = [];
    const flicker: { x: number; y: number; c: string; o: number }[] = [];
    const rows = [
      { far: 0.72, low: 0.2, high: 0.5, min: 14, max: 30, on: 0.16, gap: 2 },
      { far: 0.46, low: 0.14, high: 0.42, min: 20, max: 42, on: 0.26, gap: 3 },
      { far: 0.16, low: 0.06, high: 0.27, min: 30, max: 62, on: 0.34, gap: 4 },
    ];
    const face = night ? ['#080c1a', '#121a30', '#1f2a47', '#334061'] : ['#4c5f6d', '#647885', '#8193a0', '#a3b2bb'];
    rows.forEach((r, ri) => {
      const c0 = ramp(hazy(face, air, r.far), 8);
      const lit = lamps.map((x) => ramp([mix(x, air, 0.75 - r.far * 0.5), mix(x, '#ffffff', 0.9 - r.far * 0.2)], 3));
      for (let x0 = -Math.floor(rand() * 12); x0 < w; ) {
        const bw = Math.round(r.min + rand() * (r.max - r.min));
        const tall = h * (r.low + rand() ** 1.6 * (r.high - r.low));
        const top = Math.round(shore - tall);
        const kind = rand();
        // Towers step in near the top; one side faces the light.
        const inset = kind < 0.4 && tall > h * 0.2 ? Math.round(bw * 0.18) : 0;
        const corner = Math.round(bw * (0.62 + rand() * 0.2));
        const strips = rand() < 0.35;
        const [gx, gy] = [r.gap + (strips ? 0 : 1), r.gap + 1 + Math.floor(rand() * 2)];
        const busy = r.on * (0.5 + rand());
        for (let y = top; y < shore; y++) {
          const step = y < top + tall * 0.2 ? inset : 0;
          const mist = smooth(shore - h * 0.3, shore, y) * (0.12 + r.far * 0.4);
          for (let x = Math.max(0, x0 + step); x < Math.min(w, x0 + bw - step); x++) {
            const u = x - x0, v = y - top;
            const side = u > corner;
            let s = (side ? 0.2 : 0.52) + mist * 0.7 - (v < 2 ? -0.22 : 0) + (n(x * 0.2, y * 0.05) - 0.5) * 0.1;
            // Floors and window bays.
            const pane = v > 4 && u % gx !== 0 && v % gy !== 0 && v % gy !== gy - 1 && u > 1 && u < bw - 2;
            if (pane) {
              const id = n(Math.floor(u / gx) * 7.3 + x0 + 0.5, Math.floor(v / gy) * 5.1 + ri * 31 + 0.5);
              const id2 = n(Math.floor(u / gx) * 3.7 + 90.5, Math.floor(v / gy) * 9.1 + x0 + 0.5);
              if (id * 0.5 + id2 * 0.5 > 1 - (0.28 + busy * 0.55)) { p.put(x, y, lit[Math.floor(id * 97) % lit.length], side ? 0.3 : 0.75); continue; }
              s -= 0.13;
            }
            p.put(x, y, c0, s);
          }
        }
        if (kind > 0.72) {
          // A mast, or a water tank.
          const mx = x0 + Math.round(bw / 2);
          const m = Math.round(h * 0.03 + rand() * h * 0.05);
          for (let i = 0; i < m; i++) p.put(mx, top - i, c0, 0.3);
          if (ri < 2) blink.push([mx, top - m]);
        } else if (kind > 0.55) for (let y = -7; y < 0; y++) for (let x = 0; x < 8; x++) if (y > -5 || (x > 1 && x < 6)) p.put(x0 + 4 + x, top + y, c0, x > 4 ? 0.15 : 0.45);
        x0 += bw + (rand() < 0.25 ? Math.floor(rand() * 8) : 0);
      }
      // Mist lies between the rows.
      const fog = ramp([air, air], 2);
      for (let y = Math.round(shore - h * 0.2); y < shore; y++)
        for (let x = 0; x < w; x++) {
          const k = smooth(shore - h * 0.2, shore, y) * (0.5 - ri * 0.14) * (0.5 + fbm(n, x * 0.02 + ri * 9, y * 0.06, 3));
          const q = Math.floor(k * 6 + (Painting.dot(x, y, (k * 6) % 1) ? 1 : 0)) / 6;
          if (q > 0) p.put(x, y, fog, 1, q * 0.8);
        }
    });
    // The quay: a dark wall with lamps along it.
    const wall = ramp(night ? ['#05070f', '#141a2b', '#2a3148'] : ['#3a4852', '#566772', '#7e8e97'], 6);
    for (let y = shore - 5; y < shore; y++) for (let x = 0; x < w; x++) p.put(x, y, wall, (y === shore - 5 ? 0.85 : 0.35) + (n(x * 0.3, y) - 0.5) * 0.2);
    const posts: number[] = [];
    for (let x = 16; x < w; x += 46) {
      posts.push(x);
      for (let i = 0; i < 13; i++) p.put(x, shore - 5 - i, wall, 0.1);
      if (night) glow(p, x, shore - 19, 13, '#ffc274', 0.85);
      for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) p.put(x + a - 1, shore - 20 + b, ramp(['#ffe9b8', '#fff8e4'], 2), 1);
    }
    const back = p.canvas();
    for (let i = 0; i < 26; i++) flicker.push({ x: rand() * w, y: shore - h * (0.08 + rand() * 0.2), c: lamps[Math.floor(rand() * lamps.length)], o: rand() * 99 });

    // The river: the same picture upside down, darker, its lights drawn out long.
    const deep = h - shore;
    const [river, rg] = layer(w, deep);
    rg.save();
    rg.scale(1, -1);
    rg.drawImage(back, 0, shore - deep * 2.2, w, deep * 2.2, 0, -deep, w, deep);
    rg.restore();
    rg.globalAlpha = night ? 0.34 : 0.42;
    rg.fillStyle = night ? '#0a1224' : '#7f929d';
    rg.fillRect(0, 0, w, deep);
    rg.globalAlpha = 1;
    if (night) for (const x of posts) for (let y = 0; y < deep * 0.8; y++) { rg.globalAlpha = 0.5 * (1 - y / (deep * 0.8)); box(rg, '#ffc274', x - 1 + Math.round((n(y * 0.6, x) - 0.5) * 5), y, 2 + Math.round(n(y, x) * 2)); }
    rg.globalAlpha = 1;

    const drops = Array.from({ length: Math.round((w * h) / 420) }, () => { const z = rand() ** 2; return { x: rand() * w, y: rand() * h, z, v: 150 + z * 190, l: Math.round(3 + z * 9) }; });
    const rings = Array.from({ length: Math.round(w / 9) }, () => ({ x: 0, y: 0, at: -rand() }));
    const far = night ? 'rgba(168,190,232,0.2)' : 'rgba(255,255,255,0.32)', near = night ? 'rgba(206,222,255,0.42)' : 'rgba(255,255,255,0.68)';
    return (o, t, m) => {
      o.drawImage(back, 0, 0);
      // A light goes on or off somewhere.
      for (const f of flicker) if (Math.sin(t * 0.13 + f.o) > 0.55) box(o, f.c, f.x, f.y, 2, 2);
      if (night) for (const [x, y] of blink) if (Math.sin(t * 1.6 + x) > 0.3) box(o, '#ff5a5a', x, y);
      // A train along the quay now and then, with its windows lit.
      const run = (t * 34) % (w * 2.4 + 300);
      const tx = Math.round(w + 40 - run);
      for (let k = 0; k < 5; k++) {
        const x = tx + k * 37;
        if (x > w || x < -40) continue;
        box(o, night ? '#1c2742' : '#dfe5e6', x, shore - 15, 35, 9);
        box(o, night ? '#34436a' : '#f6f8f7', x, shore - 15, 35, 1);
        box(o, c.accent, x, shore - 8, 35, 1);
        for (let j = 0; j < 6; j++) box(o, night ? '#ffe3a6' : '#7d94a3', x + 3 + j * 5, shore - 13, 4, 3);
      }
      // Each row of the river slides a little.
      for (let y = 0; y < deep; y++) {
        const s = Math.sin(y * 0.9 + t * 1.7) * (0.6 + y * 0.035) + Math.sin(y * 0.37 - t * 1.1) * (0.5 + y * 0.03);
        o.drawImage(river, 0, y, w, 1, Math.round(s), shore + y, w, 1);
        if (s > 0) o.drawImage(river, 0, y, 8, 1, Math.round(s) - 8, shore + y, 8, 1);
      }
      for (let y = 1; y < deep; y += 3) { o.fillStyle = night ? 'rgba(150,175,225,0.13)' : 'rgba(255,255,255,0.22)'; const x = ((y * 97 + t * (4 + (y % 5))) % (w + 60)) - 30; o.fillRect(Math.round(x), shore + y, 14 + (y % 7) * 3, 1); o.fillRect(Math.round((x + w * 0.45) % w), shore + y, 9 + (y % 5) * 3, 1); }
      // Rings where the rain lands.
      o.fillStyle = night ? 'rgba(196,214,255,0.5)' : 'rgba(255,255,255,0.75)';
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
      // The rain itself. It runs off the mouse as if there were an umbrella over it.
      for (const d of drops) {
        const y = (d.y + t * d.v) % (h + 16);
        let x = (d.x + w * 9 - y * 0.12 - t * 6) % w;
        const [dx, dy] = [x - m.x, y - m.y];
        const roof = 26 + Math.max(0, dy) * 0.1;
        if (Math.abs(dx) < roof && dy > -16 + (dx * dx) / 44) {
          if (dy > 12) continue;
          x += Math.sign(dx || 1) * (roof - Math.abs(dx)) * 0.8;
        }
        o.fillStyle = d.z > 0.45 ? near : far;
        const l = d.l;
        o.fillRect(Math.round(x), Math.round(y), 1, Math.ceil(l / 2));
        o.fillRect(Math.round(x + 0.12 * l), Math.round(y - l / 2), 1, Math.ceil(l / 2));
      }
      if (m.x > 0 && m.y > 0) {
        o.fillStyle = near;
        for (let i = -25; i <= 25; i++) if (Math.sin(t * 16 + i * 2.3) > -0.1) o.fillRect(Math.round(m.x) + i, Math.round(m.y - 16 + (i * i) / 44), 1, 1);
      }
    };
  },
};
