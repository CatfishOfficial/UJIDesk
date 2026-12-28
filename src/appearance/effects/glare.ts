// Customize → Glare: React Bits GlareHover's light streak, put on UJI's own buttons without
// wrapping them. One delegated listener; a button gets its glare spans the first time
// the pointer enters it, and only animates for the length of a sweep (no idle cost).
import { ease, gradient } from '../../vendor/react-bits/GlareHover/GlareHover';
import '../../vendor/react-bits/GlareHover/GlareHover.css';

type State = { band: HTMLSpanElement; rim: HTMLSpanElement; glare: HTMLSpanElement; pos: number; reach: number; ux: number; uy: number; raf: number };
const states = new WeakMap<HTMLElement, State>();

const ANGLE = -45, SIZE = 34, DURATION = 620;

function setup(el: HTMLElement, color: string, opacity: number): State {
  let s = states.get(el);
  if (s && s.glare.isConnected) return s;
  const glare = document.createElement('span');
  glare.className = 'glare-hover__glare look-glare';
  glare.setAttribute('aria-hidden', 'true');
  const band = document.createElement('span');
  band.className = 'glare-hover__band';
  const rimWrap = document.createElement('span');
  rimWrap.className = 'glare-hover__rim';
  const rim = document.createElement('span');
  rim.className = 'glare-hover__band glare-hover__band--rim';
  rimWrap.append(rim);
  glare.append(band, rimWrap);
  glare.style.setProperty('--gh-glare', gradient(color, opacity, 'streak', 0.6));
  glare.style.setProperty('--gh-rim', gradient(color, Math.min(1, opacity * 1.8), 'streak', 0.6));
  glare.style.setProperty('--gh-blend', 'screen');
  glare.style.opacity = '0';
  el.append(glare);
  s = { band, rim, glare, pos: -1e4, reach: 0, ux: 0, uy: -1, raf: 0 };
  states.set(el, s);
  return s;
}

function measure(el: HTMLElement, s: State) {
  const w = el.clientWidth, h = el.clientHeight;
  const rad = (ANGLE * Math.PI) / 180;
  s.ux = Math.sin(rad);
  s.uy = -Math.cos(rad);
  const diag = Math.hypot(w, h);
  const band = Math.max(8, (diag * SIZE) / 100);
  s.reach = (Math.abs(w * s.ux) + Math.abs(h * s.uy)) / 2 + band / 2 + 2;
  for (const b of [s.band, s.rim]) {
    b.style.width = `${band}px`;
    b.style.height = `${diag + band}px`;
  }
}

function write(s: State) {
  const t = `translate(-50%, -50%) rotate(${ANGLE - 90}deg) translateX(${s.pos.toFixed(2)}px)`;
  s.band.style.transform = s.rim.style.transform = t;
}

function sweep(s: State, sign: number) {
  const end = sign * s.reach;
  const from = Math.abs(s.pos) < s.reach ? s.pos : -end;
  const start = performance.now();
  const duration = Math.max(120, (DURATION * Math.abs(end - from)) / (2 * s.reach));
  cancelAnimationFrame(s.raf);
  s.glare.style.opacity = '1';
  const frame = (now: number) => {
    const t = Math.min(1, (now - start) / duration);
    s.pos = from + (end - from) * ease(t);
    write(s);
    s.raf = t < 1 ? requestAnimationFrame(frame) : 0;
    // At rest the streak is hidden, so a button that later changes size can't show it parked inside.
    if (t >= 1) s.glare.style.opacity = '0';
  };
  s.raf = requestAnimationFrame(frame);
}

/** Sweeps a glare across `selector` matches as the pointer enters and leaves, in the pointer's direction. */
export function installGlare(selector: string, color = '#ffffff', opacity = 0.55) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return () => {};
  const along = (el: HTMLElement, s: State, e: PointerEvent) => {
    const r = el.getBoundingClientRect();
    return (e.clientX - (r.left + r.width / 2)) * s.ux + (e.clientY - (r.top + r.height / 2)) * s.uy;
  };
  const on = (enter: boolean) => (e: PointerEvent) => {
    const el = e.target;
    if (!(el instanceof HTMLElement) || !el.matches(selector) || (el as HTMLButtonElement).disabled) return;
    const s = setup(el, color, opacity);
    measure(el, s);
    const side = along(el, s, e) > 0 ? 1 : -1;
    // Enter: the streak travels away from where the pointer came in. Leave: it follows the pointer out.
    sweep(s, enter ? -side : side);
  };
  const enter = on(true), leave = on(false);
  document.addEventListener('pointerenter', enter, true);
  document.addEventListener('pointerleave', leave, true);
  return () => {
    document.removeEventListener('pointerenter', enter, true);
    document.removeEventListener('pointerleave', leave, true);
    document.querySelectorAll('.look-glare').forEach((g) => g.remove());
  };
}
