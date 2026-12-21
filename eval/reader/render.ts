import { createHash } from 'node:crypto';
import { execFile } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { drawScene, fontFamily } from './draw';
import type { Page, Problem } from './cases';

/**
 * Turns a page into the photo the reader is sent: an HTML page (the words,
 * the figure as SVG, the paper, the light and the angle the phone was held at),
 * screenshotted by headless Chromium as a JPEG. Each image is kept in
 * eval/reader/out/img and reused while its page doesn't change.
 */

export const HERE = fileURLToPath(new URL('.', import.meta.url));
export const OUT = join(HERE, 'out');
export const ROOT = join(HERE, '..', '..');
const CHROMIUM = process.env.CHROMIUM || '/usr/bin/chromium';

// The fonts go inside each page, so nothing loads from disk while it's drawn.
const font = (file: string) => `url(data:font/woff2;base64,${readFileSync(join(ROOT, 'node_modules', file)).toString('base64')}) format('woff2')`;
let fontCss = '';
const fonts = () =>
  (fontCss ||= [
    `@font-face { font-family: 'Caveat'; font-weight: 400; src: ${font('@fontsource/caveat/files/caveat-latin-400-normal.woff2')}; }`,
    `@font-face { font-family: 'Caveat'; font-weight: 700; src: ${font('@fontsource/caveat/files/caveat-latin-700-normal.woff2')}; }`,
    `@font-face { font-family: 'STIX Two Text'; font-weight: 400; src: ${font('@fontsource/stix-two-text/files/stix-two-text-latin-400-normal.woff2')}; }`,
    `@font-face { font-family: 'STIX Two Text'; font-weight: 700; src: ${font('@fontsource/stix-two-text/files/stix-two-text-latin-700-normal.woff2')}; }`,
    `@font-face { font-family: 'Inter Variable'; font-weight: 100 900; src: ${font('@fontsource-variable/inter/files/inter-latin-wght-normal.woff2')}; }`,
  ].join('\n'));

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** The page as HTML, 1000 × 750 CSS pixels. */
export function pageHtml(page: Page): string {
  const { style, look } = page;
  const hand = style.font === 'hand';
  // The figure gets the room the words leave: the sheet's inside is 868 × 650.
  const fontPx = hand ? 36 : 27;
  const lineH = fontPx * 1.35;
  const lines = (p: Problem) => Math.max(1, Math.ceil(((p.words.length + 4) * fontPx * (hand ? 0.4 : 0.48)) / 868));
  const wordsH = lines(page.target) * lineH + (page.other ? lines(page.other) * lineH + 40 : 0) + (page.other?.place === 'before' ? 20 : 0);
  const [figW, figH] = [820, Math.max(260, Math.min(560, 650 - wordsH - 40))];
  const block = (p: Problem, circled: boolean) => {
    const figure = p.scene ? `<div class="fig">${drawScene(p.scene, style, figW, figH)}</div>` : '';
    const words = `<div class="words"><b class="num">${esc(p.number)}.</b> ${esc(p.words)}</div>`;
    return `<div class="problem${circled ? ' circled' : ''}">${words}${figure}</div>`;
  };
  const other = page.other && block(page.other, false);
  const target = block(page.target, page.other?.place === 'before');
  const body = page.other?.place === 'before' ? other + target : target + (other ?? '');
  const [rx, ry, rz] = look.tilt;
  const ruled = look.lined ? 'background-image: repeating-linear-gradient(to bottom, transparent 0 35px, rgba(90, 130, 200, 0.35) 35px 36px);' : '';
  return `<!doctype html><html><head><meta charset="utf-8"><style>
${fonts()}
html, body { margin: 0; width: 1000px; height: 750px; overflow: hidden; background: #8d877c; }
.sheet { position: absolute; inset: 16px 20px; box-sizing: border-box; padding: 34px 46px; background-color: ${look.paper}; ${ruled}
  color: ${style.ink}; font-family: ${fontFamily(style.font)}; box-shadow: 0 6px 20px rgba(0, 0, 0, 0.3);
  transform: perspective(1500px) rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg) rotate(${rz.toFixed(2)}deg); filter: blur(${look.blur.toFixed(2)}px); }
.shade { position: absolute; inset: 0; background: linear-gradient(${(rz * 20 + 120).toFixed(0)}deg, rgba(0, 0, 0, 0) 30%, rgba(0, 0, 0, ${look.shade.toFixed(2)})); }
.problem { margin-bottom: 18px; }
.words { font-size: ${hand ? 36 : 27}px; line-height: 1.35; }
.num { font-weight: 700; margin-right: 6px; }
.fig svg { display: block; margin: 4px auto 0; }
.circled { border: 3px solid ${hand ? '#c0392b' : '#2a4fb0'}; border-radius: 46% / 38%; padding: 10px 24px; margin-left: -24px; margin-right: -24px; }
</style></head><body><div class="sheet">${body}<div class="shade"></div></div></body></html>`;
}

const run = (args: string[]) =>
  new Promise<void>((resolve, reject) =>
    execFile(CHROMIUM, args, { timeout: 60_000 }, (err, _out, stderr) => (err ? reject(new Error(`${err.message}\n${stderr.slice(-400)}`)) : resolve())),
  );

/**
 * The page as a JPEG `px` pixels wide (750/1000 of that tall), rendered once
 * and then reused. Returns the file's path.
 */
export async function renderPage(page: Page, px: number, slot = 0): Promise<string> {
  const html = pageHtml(page);
  const key = createHash('sha1').update(html).update(String(px)).digest('hex').slice(0, 16);
  const img = join(OUT, 'img', `${key}-${px}.jpeg`);
  if (existsSync(img)) return img;
  mkdirSync(join(OUT, 'img'), { recursive: true });
  mkdirSync(join(OUT, 'html'), { recursive: true });
  const file = join(OUT, 'html', `${key}.html`);
  writeFileSync(file, html);
  await run([
    '--headless',
    '--no-sandbox',
    '--disable-gpu',
    '--hide-scrollbars',
    '--mute-audio',
    `--user-data-dir=${join(OUT, 'chromium', String(slot))}`,
    `--force-device-scale-factor=${(px / 1000).toFixed(3)}`,
    '--window-size=1000,750',
    '--virtual-time-budget=3000',
    `--screenshot=${img}`,
    `file://${file}`,
  ]);
  if (!existsSync(img)) throw new Error(`Chromium wrote no screenshot for ${file}`);
  return img;
}

/** The image as a data URL, the way the app sends a photo. */
export const dataUrl = (file: string) => `data:image/jpeg;base64,${readFileSync(file).toString('base64')}`;
