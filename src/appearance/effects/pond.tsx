// Customize → Background → Pond. ReactDrops Fluid Ripples in typing mode — it draws
// nothing while the water is still, so an idle desk costs nothing — fed from what you
// do on the desk: clicks, keystrokes (at the caret), calculator keys, windows opening,
// and a bigger splash when you drop a window you were dragging.
import { useEffect, useRef } from 'react';
import { FluidRipples, type FluidRipplesHandle } from '../../vendor/reactdrops/fluid-ripples/fluid-ripples';

const TYPABLE = 'input, textarea, [contenteditable]:not([contenteditable="false"])';

/** Roughly where the caret sits in a text field, in client px. */
function caretPoint(el: HTMLElement): [number, number] {
  const r = el.getBoundingClientRect();
  if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) {
    const font = parseFloat(getComputedStyle(el).fontSize) || 14;
    const at = el.selectionStart ?? el.value.length;
    const line = el.value.slice(0, at).split('\n');
    const col = line[line.length - 1].length;
    const x = r.left + Math.min(r.width - 8, 10 + col * font * 0.55);
    const y = el instanceof HTMLTextAreaElement ? Math.min(r.bottom - 8, r.top + 12 + (line.length - 1) * font * 1.4) : r.top + r.height / 2;
    return [x, y];
  }
  const sel = getSelection();
  const range = sel && sel.rangeCount ? sel.getRangeAt(0).getBoundingClientRect() : null;
  return range && range.width + range.height > 0 ? [range.right, range.top + range.height / 2] : [r.left + 16, r.top + 16];
}

export default function PondWater({ dark = false }: { dark?: boolean }) {
  const water = useRef<FluidRipplesHandle>(null);

  useEffect(() => {
    const drop = (x: number, y: number, strength: number, size: number) =>
      water.current?.rippleAt(x / innerWidth, y / innerHeight, strength, size);
    const center = (el: Element) => {
      const r = el.getBoundingClientRect();
      return [r.left + r.width / 2, r.top + r.height / 2] as const;
    };

    let carried: HTMLElement | null = null;
    const onDown = (e: PointerEvent) => {
      if (e.button !== 0 || (e.target as Element).closest?.('.look-switcher')) return;
      const t = e.target as Element;
      const inWin = t.closest?.('.win, .backpack-panel');
      // Bare water takes a proper drop; taps on windows send a smaller ring out from under them.
      drop(e.clientX, e.clientY, inWin ? 1.1 : 1.7, inWin ? 0.9 : 1.7);
      carried = t.closest?.('.win-titlebar') ? (t.closest('.win') as HTMLElement) : null;
    };
    const onUp = () => {
      if (carried?.isConnected) {
        const [x, y] = center(carried);
        drop(x, y, 2, 2.6);
      }
      carried = null;
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
      if (e.key.length !== 1 && e.key !== 'Backspace' && e.key !== 'Enter') return;
      const active = document.activeElement as HTMLElement | null;
      if (active?.matches(TYPABLE)) {
        const [x, y] = caretPoint(active);
        drop(x, y, 1.3, e.key === 'Enter' ? 1.4 : 0.8);
        return;
      }
      // Typing into the calculator: ripple from the matching key, else from the window.
      const win = document.querySelector('.win.is-focused');
      if (!win) return;
      const key = Array.from(win.querySelectorAll('.calc-key')).find((k) => k.textContent?.trim() === e.key);
      const [x, y] = center(key ?? win);
      drop(x, y, 1.3, 0.8);
    };
    // A window opening lands like a stone.
    const mo = new MutationObserver((list) => {
      for (const m of list)
        for (const n of m.addedNodes)
          if (n instanceof HTMLElement) {
            const win = n.matches('.win') ? n : n.querySelector('.win');
            if (win)
              requestAnimationFrame(() => {
                const [x, y] = center(win);
                drop(x, y, 1.6, 2);
              });
          }
    });
    mo.observe(document.body, { childList: true, subtree: true });
    window.addEventListener('pointerdown', onDown, true);
    window.addEventListener('pointerup', onUp, true);
    window.addEventListener('keydown', onKey, true);
    return () => {
      mo.disconnect();
      window.removeEventListener('pointerdown', onDown, true);
      window.removeEventListener('pointerup', onUp, true);
      window.removeEventListener('keydown', onKey, true);
    };
  }, []);

  return (
    <FluidRipples
      ref={water}
      typing
      interactive={false}
      theme={dark ? 'dark' : 'light'}
      palette={dark ? 'aurora' : 'glacier'}
      rippleCount={14}
      refraction={1.05}
      distortion={0.02}
      resolutionScale={0.75}
      maxDpr={1}
      maxPixels={900000}
      borderRadius={0}
      height="100%"
      style={{ position: 'absolute', inset: 0 }}
    />
  );
}
