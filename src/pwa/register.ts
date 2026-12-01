/**
 * Lets the installed app open offline (see sw.js). Only built copies get the
 * service worker: under `npm run dev` it would keep serving stale files.
 */
export function registerServiceWorker() {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {
      // No worker just means no offline copy; the app itself is unaffected.
    });
  });
}
