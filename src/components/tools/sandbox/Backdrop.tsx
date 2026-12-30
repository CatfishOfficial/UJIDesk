/**
 * What each map looks like behind (and in front of) the things in it: stars,
 * clouds, grass, craters. All pixel squares, like the icons, and drawn in
 * stage pixels, so they stay crisp at any zoom. The same place always looks
 * the same: everything comes from its position, nothing is random.
 */
import { memo } from 'react';
import type { MapId } from '../../../physics/sandbox/model';
import type { Camera } from './camera';

/** 0 to 1, always the same for the same numbers. */
const noise = (a: number, b: number) => {
  const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return s - Math.floor(s);
};
const sq = (x: number, y: number, w: number, h = w) => `M${Math.round(x)} ${Math.round(y)}h${w}v${h}h${-w}z`;

/** Repeats a drawing over the stage in tiles, moving `depth` as fast as the things in front. */
function tiles(cam: Camera, w: number, h: number, size: number, depth: number, draw: (x: number, y: number, i: number, j: number) => string): string {
  // Far away things don't grow when you zoom, they only drift by.
  const ox = -cam.cx * 80 * depth;
  const oy = cam.cy * 80 * depth;
  let d = '';
  for (let i = Math.floor(-ox / size) - 1; i * size + ox < w; i++) for (let j = Math.floor(-oy / size) - 1; j * size + oy < h; j++) d += draw(i * size + ox, j * size + oy, i, j);
  return d;
}

const star = (salt: number) => (x: number, y: number, i: number, j: number) => {
  const n = noise(i + salt, j);
  if (n < 0.45) return '';
  const cx = x + noise(j, i + salt) * 90;
  const cy = y + noise(i, j + salt + 9) * 90;
  // A few twinkle: a plus instead of a dot.
  return n > 0.93 ? sq(cx - 2, cy, 6, 2) + sq(cx, cy - 2, 2, 6) : sq(cx, cy, n > 0.75 ? 3 : 2);
};
const cloud = (x: number, y: number, i: number, j: number) => {
  if (noise(i, j + 3) < 0.55) return '';
  const cx = x + noise(j, i) * 160;
  const cy = y + noise(i + 5, j) * 160;
  return sq(cx, cy + 16, 96, 16) + sq(cx + 16, cy + 8, 56, 8) + sq(cx + 32, cy, 24, 8);
};

interface At extends Camera {
  map: MapId;
  w: number;
  h: number;
}

/** Behind everything. */
export const Backdrop = memo(function Backdrop({ map, w, h, ...cam }: At) {
  if (map === 'field')
    return (
      <g className="sbx-scenery" aria-hidden>
        <path className="sbx-cloud" d={tiles(cam, w, h, 340, 0.12, cloud)} />
        <Edge map={map} w={w} h={h} {...cam} />
      </g>
    );
  if (map === 'space' || map === 'moon')
    return (
      <g className="sbx-scenery" aria-hidden>
        <path className="sbx-stars is-far" d={tiles(cam, w, h, 110, 0.04, star(0))} />
        <path className="sbx-stars" d={tiles(cam, w, h, 210, 0.1, star(40))} />
      </g>
    );
  return null;
});

/** Grass along the top of the ground: about one tuft a metre, more or less as you zoom. */
function Edge({ w, h, cx, cy, scale }: At) {
  const ground = h / 2 + cy * scale;
  if (ground < 0 || ground > h + 10) return null;
  const step = 2 ** Math.round(Math.log2(70 / scale));
  let d = '';
  for (let i = Math.floor((cx - w / 2 / scale) / step); i * step < cx + w / 2 / scale; i++) {
    const n = noise(i, step);
    if (n < 0.35) continue;
    const x = w / 2 + ((i + noise(step, i) * 0.7) * step - cx) * scale;
    d += sq(x, ground - 4, 2, 4) + sq(x + 3, ground - 8, 2, 8) + sq(x + 6, ground - 5, 2, 5);
    if (n > 0.75) d += sq(x + 9, ground - 3, 2, 3);
  }
  return <path className="sbx-grass" d={d} />;
}

/** On the ground's face: craters on the moon, a few stones in the field. */
export const GroundFace = memo(function GroundFace({ map, w, h, cx, cy, scale }: At) {
  const ground = h / 2 + cy * scale;
  if ((map !== 'moon' && map !== 'field') || ground > h) return null;
  const moon = map === 'moon';
  const step = 2 ** Math.round(Math.log2(150 / scale));
  let d = '';
  for (let i = Math.floor((cx - w / 2 / scale) / step) - 1; i * step < cx + w / 2 / scale; i++)
    for (let j = 0; j < 6; j++) {
      const n = noise(i + 11, j + step);
      if (n < 0.4) continue;
      const x = w / 2 + ((i + noise(j, i)) * step - cx) * scale;
      const y = ground + 16 + j * 46 + noise(i, j + 7) * 20;
      if (y > h) break;
      const r = moon ? 14 + Math.round(n * 12) * 2 : 4 + Math.round(n * 3) * 2;
      d += moon ? sq(x + 4, y, r, 2) + sq(x, y + 2, r + 8, 4) + sq(x + 4, y + 6, r, 2) : sq(x, y, r, 4);
    }
  return <path className="sbx-craters" d={d} aria-hidden pointerEvents="none" />;
});
