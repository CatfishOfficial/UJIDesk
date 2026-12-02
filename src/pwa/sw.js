/*
 * UJI's service worker: lets the installed app open without a connection.
 *
 * vite.config.ts fills in VERSION and PRECACHE from the finished build, so a
 * build that changes anything ships a new worker, which keeps its own copy of
 * every file and drops the last one.
 *
 * - Opening the app asks the network first, so it's current whenever it's
 *   online, and falls back to the kept copy when there's no reply in time.
 * - Our other files (scripts, styles, fonts, icons) come from the kept copy,
 *   which a new version of any of them replaces along with the worker.
 * - Other sites (accounts and sync) and the photo reader (/api) go straight
 *   to the network.
 */

const VERSION = __VERSION__;
const PRECACHE = __PRECACHE__;
const CACHE = `uji-${VERSION}`;
/**
 * Python's runtime (several megabytes, /pyodide/<version>/) is kept apart from the
 * app's files: fetched the first time a student runs Python, then kept across app
 * updates, since it only changes when the Pyodide version does.
 */
const PY_CACHE = `uji-py-${__PYODIDE_VERSION__}`;
/** How long opening the app waits on the network before using the kept copy. */
const NETWORK_WAIT = 3000;

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(PRECACHE.map((url) => new Request(url, { cache: 'reload' }))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('uji-') && k !== CACHE && k !== PY_CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;
  if (url.pathname.startsWith('/pyodide/')) return event.respondWith(kept(request, PY_CACHE));
  event.respondWith(request.mode === 'navigate' ? openApp(request) : kept(request));
});

/**
 * The page itself. Only the copy kept at install is used offline, never one
 * fetched later: a newer page could name files this worker doesn't have.
 */
async function openApp(request) {
  const network = fetch(request);
  const slow = new Promise((resolve) => setTimeout(resolve, NETWORK_WAIT));
  try {
    const res = await Promise.race([network, slow]);
    if (res) return res;
  } catch {
    // Offline: use the kept copy below.
  }
  const copy = await (await caches.open(CACHE)).match('/');
  return copy ?? network;
}

async function kept(request, name = CACHE) {
  const cache = await caches.open(name);
  const copy = await cache.match(request);
  if (copy) return copy;
  const res = await fetch(request);
  if (res.ok) cache.put(request, res.clone());
  return res;
}
