/**
 * Photos for the reader: shrunk before they're sent, and cut down to one
 * problem when the student draws a box around it. A crop is taken from the
 * photo as it came in, at full size, so a small problem on a big worksheet
 * still arrives sharp. Drawing through a canvas also leaves the photo's
 * metadata (EXIF, GPS) behind.
 */

/** A part of an image, as fractions of its width and height (0 to 1). */
export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

/**
 * The box two corners span, kept inside the image. Null for a box too small
 * to read (a tap, or a slip of the finger).
 */
export function normalizeBox(a: { x: number; y: number }, b: { x: number; y: number }, min = 0.04): Box | null {
  const x0 = clamp01(Math.min(a.x, b.x));
  const y0 = clamp01(Math.min(a.y, b.y));
  const x1 = clamp01(Math.max(a.x, b.x));
  const y1 = clamp01(Math.max(a.y, b.y));
  if (x1 - x0 < min || y1 - y0 < min) return null;
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

/** The pixels a box covers on a w × h image: whole pixels, at least one each way, never past the edge. */
export function cropRect(box: Box, w: number, h: number): { sx: number; sy: number; sw: number; sh: number } {
  const sx = Math.min(w - 1, Math.max(0, Math.floor(box.x * w)));
  const sy = Math.min(h - 1, Math.max(0, Math.floor(box.y * h)));
  const sw = Math.max(1, Math.min(w - sx, Math.ceil((box.x + box.w) * w) - sx));
  const sh = Math.max(1, Math.min(h - sy, Math.ceil((box.y + box.h) * h) - sy));
  return { sx, sy, sw, sh };
}

/** The size that fits within maxEdge on the long edge. Never larger than it was. */
export function fitSize(w: number, h: number, maxEdge: number): { w: number; h: number } {
  const scale = Math.min(1, maxEdge / Math.max(w, h, 1));
  return { w: Math.max(1, Math.round(w * scale)), h: Math.max(1, Math.round(h * scale)) };
}

/** Tells photos apart cheaply (a key for React), without hashing a whole data URL. */
export const photoKey = (dataUrl: string) => `${dataUrl.length}:${dataUrl.slice(-32)}`;

function loadImage(src: string): Promise<HTMLImageElement> {
  const img = new Image();
  return new Promise((resolve, reject) => {
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('image failed to load'));
    img.src = src;
  });
}

/**
 * The image (any data: or blob: URL), or the part of it in `box`, as a JPEG
 * data URL at most maxEdge pixels on its long edge.
 */
export async function encodeImage(src: string, maxEdge = 1024, box?: Box | null): Promise<string> {
  const img = await loadImage(src);
  const r = box ? cropRect(box, img.naturalWidth, img.naturalHeight) : { sx: 0, sy: 0, sw: img.naturalWidth, sh: img.naturalHeight };
  const { w, h } = fitSize(r.sw, r.sh, maxEdge);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('no canvas');
  // White behind a screenshot's see-through parts, which JPEG would otherwise turn black.
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(img, r.sx, r.sy, r.sw, r.sh, 0, 0, w, h);
  return canvas.toDataURL('image/jpeg', 0.82);
}
