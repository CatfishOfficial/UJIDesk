import { useLayoutEffect, useRef, useState } from 'react';
import { BOWL_H, BOWL_W, insideBowl } from '../../data/bowlShape';
import { pixelPaths } from '../../data/pixel';
import { rng } from '../../math/challenge';
import { useQuality } from '../../appearance/quality';

/**
 * The fishbowl as pixel glass, after React Bits' GlassSurface (its material, not its
 * renderer): the desk behind the bowl is bent by a displacement map (pulled toward the
 * middle, hardest at the rim, the way a round bowl of water magnifies), with a slight
 * colour split on Max. The bowl itself stays pixel art, but see-through: water in
 * dithered bands, every rim pixel shaded by how it faces the light (lit top left, shade
 * bottom right), and a stepped gleam along the lit side, drawn in front of the fish.
 *
 * Bending what's behind needs `backdrop-filter: url()`, which only Chromium draws; other
 * browsers get a soft frost, and Lite gets none (no backdrop work at all).
 */

const W = BOWL_W;
const H = BOWL_H;
const RIM = 8;
const SURFACE = 14;

const edgeAt = (x: number, y: number) => insideBowl(x, y) && (!insideBowl(x - 1, y) || !insideBowl(x + 1, y) || !insideBowl(x, y - 1) || !insideBowl(x, y + 1));
const grid = (f: (x: number, y: number) => string) => Array.from({ length: H }, (_, y) => Array.from({ length: W }, (_, x) => f(x, y)).join(''));
const inner = (x: number, y: number) => insideBowl(x, y) && !edgeAt(x, y) && y > RIM;

/** The bowl's soft shadow on the desk, pixel by pixel. */
const SHADOW = grid((x, y) => (!insideBowl(x, y) && ((x + 0.5 - 40) / 27) ** 2 + ((y + 0.5 - 56.8) / 1.6) ** 2 <= 1 ? 'S' : '.'));

/** The water in three layers: all of it, then the deeper bands laid over it (dithered where they start), so nothing can gap. */
const WATER = grid((x, y) => (inner(x, y) && y > SURFACE ? 'w' : '.'));
const DEEP = grid((x, y) => (inner(x, y) && (y > 26 || (y === 26 && (x + y) % 2 === 0)) ? 'd' : '.'));
const DEEPER = grid((x, y) => (inner(x, y) && (y > 38 || (y === 38 && (x + y) % 2 === 0)) ? 'e' : '.'));
const SURFACE_ROW = grid((x, y) => (inner(x, y) && y === SURFACE ? 's' : '.'));

/** Gravel across the bottom; the glass in front of it covers its outer pixels. */
export const GRAVEL = (() => {
  const r = rng(7);
  return grid((x, y) => (insideBowl(x, y) && !edgeAt(x, y) && y >= 47 - ((x * 7) % 3 === 0 ? 1 : 0) ? 'gGnN'[Math.floor(r() * 4)] : '.'));
})();

/**
 * The glass, drawn over the fish. Rim pixels take the light by their facing (GlassSurface's
 * lightAngle, from the top left): L lit, o plain, D shade. The lip of the opening is lit.
 * h is the sharp gleam, k the soft one round it and the faint catch on the far side.
 */
const GLASS = (() => {
  const lx = -0.6;
  const ly = -0.8;
  const rows = grid((x, y) => {
    if (!insideBowl(x, y)) return '.';
    if (y === RIM) return x < 56 ? 'L' : 'o';
    if (!edgeAt(x, y)) return y === RIM + 1 ? 'r' : '.';
    // The outward normal of the oval here, against the light.
    const nx = (x + 0.5 - 40) / 37 ** 2;
    const ny = (y + 0.5 - 30) / 25.5 ** 2;
    const f = (nx * lx + ny * ly) / Math.hypot(nx, ny);
    return f > 0.45 ? 'L' : f < -0.5 ? 'D' : 'o';
  }).map((r) => r.split(''));
  const left = (y: number) => rows[y].findIndex((c) => c !== '.');
  const right = (y: number) => rows[y].length - 1 - [...rows[y]].reverse().findIndex((c) => c !== '.');
  const put = (x: number, y: number, c: string) => {
    if (rows[y]?.[x] === '.' || rows[y]?.[x] === 'r') rows[y][x] = c;
  };
  // The gleam follows the curve, two pixels in from the lit side.
  for (let y = 12; y <= 31; y++) {
    const x0 = left(y);
    if (x0 < 0) continue;
    put(x0 + 2, y, y === 12 || y === 31 ? 'k' : 'h');
    if (y >= 15 && y <= 27) put(x0 + 3, y, 'k');
  }
  // A short dash above it, where the curve turns toward the top.
  for (let x = 13; x <= 16; x++) put(x, 11, 'k');
  // The far side catches a little back.
  for (let y = 33; y <= 43; y++) {
    const x1 = right(y);
    if (x1 > 0) put(x1 - 2, y, 'k');
  }
  return rows.map((r) => r.join(''));
})();

const PALETTE = {
  S: 'var(--bowl-shadow)',
  w: 'var(--bowl-water-1)',
  d: 'var(--bowl-water-2)',
  e: 'var(--bowl-water-3)',
  s: 'var(--bowl-surface)',
  L: 'var(--bowl-rim-lit)',
  o: 'var(--bowl-rim)',
  D: 'var(--bowl-rim-shade)',
  r: 'var(--bowl-inner-rim)',
  h: 'var(--bowl-glint)',
  k: 'var(--bowl-glint-soft)',
};

/** Under the fish: shadow and water. Drawn once (the same for every bowl). */
export const BOWL_BACK = [...pixelPaths(SHADOW, PALETTE, 'sh'), ...pixelPaths(WATER, PALETTE, 'w1'), ...pixelPaths(DEEP, PALETTE, 'w2'), ...pixelPaths(DEEPER, PALETTE, 'w3'), ...pixelPaths(SURFACE_ROW, PALETTE, 'sf')];
/** Over the fish: the glass and its light. */
export const BOWL_FRONT = pixelPaths(GLASS, PALETTE, 'gl');

/** Every pixel of the bowl (glass included), as a mask: the refraction stops exactly at the pixel outline. */
const MASK = (() => {
  const d: string[] = [];
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      if (!insideBowl(x, y)) continue;
      let run = 1;
      while (x + run < W && insideBowl(x + run, y)) run++;
      d.push(`M${x} ${y}h${run}v1h${-run}z`);
      x += run - 1;
    }
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" shape-rendering="crispEdges"><path d="${d.join('')}"/></svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
})();

let mapUrl: string | null = null;
/**
 * The displacement map, drawn once over the bowl's whole grid: red is the x shift, green
 * the y shift, 128 is none. Inside the oval everything leans a little toward the middle
 * (magnifying); within the outer band it leans hard, easing in like GlassSurface's bend.
 */
function displacementMap(): string {
  if (mapUrl !== null) return mapUrl;
  const k = 2;
  const w = W * k;
  const h = H * k;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (!ctx) return (mapUrl = '');
  const img = ctx.createImageData(w, h);
  const band = 0.24;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const u = ((x + 0.5) / k - 40) / 37;
      const v = ((y + 0.5) / k - 30) / 25.5;
      const r = Math.hypot(u, v);
      let dx = 0;
      let dy = 0;
      if (r < 1 && r > 0) {
        dx = -u * 0.22;
        dy = -v * 0.22;
        const t = (1 - r) / band;
        if (t < 1) {
          const bend = (1 - t) ** 2.2;
          dx -= (u / r) * bend * 0.78;
          dy -= (v / r) * bend * 0.78;
        }
      }
      const i = (y * w + x) * 4;
      img.data[i] = Math.round(128 + Math.max(-1, Math.min(1, dx)) * 127);
      img.data[i + 1] = Math.round(128 + Math.max(-1, Math.min(1, dy)) * 127);
      img.data[i + 2] = 128;
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return (mapUrl = c.toDataURL());
}

const chromium = typeof navigator !== 'undefined' && /Chrome\//.test(navigator.userAgent);

/** Under the pixel bowl: the desk behind it, bent by the glass. */
export function BowlGlass({ uid }: { uid: string }) {
  const quality = useQuality();
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setWidth(el.offsetWidth));
    ro.observe(el);
    setWidth(el.offsetWidth);
    return () => ro.disconnect();
  }, []);

  if (quality === 'lite') return null;
  const bend = chromium && width > 0;
  const id = `bowl-refract-${uid}`;
  // The map spans the whole grid; the oval is 74 of its 80 columns wide.
  const scale = Math.round(width * 0.1);
  const split = quality === 'max';
  const backdrop = bend ? `url(#${id}) saturate(1.2) brightness(1.03)` : 'blur(1.5px) saturate(1.2)';

  return (
    <>
      {bend && (
        <svg className="bowl-filter" width="0" height="0" aria-hidden="true">
          <filter id={id} x="0" y="0" width="100%" height="100%" colorInterpolationFilters="sRGB">
            <feImage href={displacementMap()} x="0" y="0" width="100%" height="100%" preserveAspectRatio="none" result="map" />
            {split ? (
              <>
                <feDisplacementMap in="SourceGraphic" in2="map" scale={scale} xChannelSelector="R" yChannelSelector="G" result="dr" />
                <feColorMatrix in="dr" type="matrix" values="1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0" result="r" />
                <feDisplacementMap in="SourceGraphic" in2="map" scale={scale * 0.93} xChannelSelector="R" yChannelSelector="G" result="dg" />
                <feColorMatrix in="dg" type="matrix" values="0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0" result="g" />
                <feDisplacementMap in="SourceGraphic" in2="map" scale={scale * 0.86} xChannelSelector="R" yChannelSelector="G" result="db" />
                <feColorMatrix in="db" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0" result="b" />
                <feBlend in="r" in2="g" mode="screen" result="rg" />
                <feBlend in="rg" in2="b" mode="screen" />
              </>
            ) : (
              <feDisplacementMap in="SourceGraphic" in2="map" scale={scale} xChannelSelector="R" yChannelSelector="G" />
            )}
          </filter>
        </svg>
      )}
      <div ref={ref} className="bowl-glass" aria-hidden="true" style={{ backdropFilter: backdrop, WebkitBackdropFilter: backdrop, maskImage: MASK, WebkitMaskImage: MASK }} />
    </>
  );
}
