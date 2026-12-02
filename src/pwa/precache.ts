/**
 * Which built files the service worker keeps for opening offline (see
 * vite.config.ts and sw.js). Not source maps; only .woff2 fonts (every browser
 * with service workers reads those); and not Python, whose runtime is several
 * megabytes that only students who use Python should download. It's fetched on
 * first use and kept in a cache of its own instead (sw.js).
 */
export function shouldPrecache(name: string): boolean {
  if (name.endsWith('.map') || name.endsWith('.woff')) return false;
  if (name.startsWith('pyodide/') || name.startsWith('/pyodide/')) return false;
  return true;
}
