// Customize → Title effect → Decode, after React Bits DecryptedText (sequential reveal
// from the start, random glyphs ahead of the cursor). A window's title scrambles and
// resolves whenever that window takes focus or opens.
import { playSound } from '../../vendor/react-bits/sounds/react-bits-sound';
import scrambleSound from '../../vendor/react-bits/sounds/scramble';
import { sfxOn } from './sound';

const GLYPHS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789#$%&*+=<>?';
const STEP = 34; // ms per revealed character
const running = new WeakMap<Text, number>();

function decode(title: Element) {
  const node = title.firstChild;
  if (!(node instanceof Text)) return;
  const prev = running.get(node);
  if (prev) cancelAnimationFrame(prev);
  const text = (title as HTMLElement).dataset.lookText ?? node.data;
  (title as HTMLElement).dataset.lookText = text;
  const start = performance.now();
  let written = node.data;
  const frame = (now: number) => {
    // React renamed the window mid-decode: let its text win.
    if (node.data !== written) {
      running.delete(node);
      delete (title as HTMLElement).dataset.lookText;
      return;
    }
    const shown = Math.floor((now - start) / STEP);
    let out = '';
    for (let i = 0; i < text.length; i++)
      out += i < shown || text[i] === ' ' ? text[i] : GLYPHS[(Math.random() * GLYPHS.length) | 0];
    node.data = written = out;
    if (shown < text.length) running.set(node, requestAnimationFrame(frame));
    else {
      running.delete(node);
      delete (title as HTMLElement).dataset.lookText;
    }
  };
  running.set(node, requestAnimationFrame(frame));
  if (sfxOn()) void playSound(scrambleSound, { volume: -16 }).catch(() => {});
}

export function installTitleDecode() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return () => {};
  const titleOf = (win: Element) => win.querySelector(':scope > .win-titlebar .win-title, .win-title');
  const mo = new MutationObserver((list) => {
    for (const m of list) {
      if (m.type === 'attributes') {
        const el = m.target as Element;
        if (el.classList.contains('win') && el.classList.contains('is-focused') && !(m.oldValue ?? '').includes('is-focused')) {
          const t = titleOf(el);
          if (t) decode(t);
        }
      } else
        for (const n of m.addedNodes)
          if (n instanceof HTMLElement) {
            const win = n.matches('.win') ? n : n.querySelector('.win');
            const t = win && titleOf(win);
            if (t) decode(t);
          }
    }
  });
  mo.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['class'], attributeOldValue: true });
  return () => mo.disconnect();
}
