import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { currentScale } from '../../state/scale';
import { reducedMotion } from '../../state/motion';
import { currentQuality } from '../../appearance/quality';

/**
 * A small right-click menu, rendered at the pointer (clamped on screen).
 * Arrow keys move between items, Escape or an outside click closes it.
 * One highlight glides between items (pointer or keyboard), and on close a copy of the
 * menu shrinks back toward where it opened, since React has already taken it away.
 */
export function ContextMenu({ x, y, label, onClose, children, className = '' }: { x: number; y: number; label: string; onClose: () => void; children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const glide = useRef<HTMLSpanElement>(null);
  const [pos, setPos] = useState({ x, y, up: false });

  // Keep the whole menu on screen: measured before it paints, and again
  // whenever its size or the window changes. x/y arrive as real pointer
  // coordinates; the menu itself renders through the page zoom, so its
  // position (and the viewport it's being fit into) needs to be logical.
  // offsetWidth/Height are already logical: they're the menu's own box,
  // not a viewport-relative measurement.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const fit = () => {
      const scale = currentScale();
      const lx = x / scale;
      const ly = y / scale;
      const vw = window.innerWidth / scale;
      const vh = window.innerHeight / scale;
      const w = el.offsetWidth;
      const h = el.offsetHeight;
      const m = 8;
      const nx = lx + w > vw - m ? Math.max(m, vw - w - m) : Math.max(m, lx);
      // Not enough room below: open upwards from the pointer if that fits better.
      let ny = ly;
      if (ly + h > vh - m) ny = ly - h >= m ? ly - h : vh - h - m;
      setPos({ x: nx, y: Math.max(m, ny), up: ny < ly });
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    window.addEventListener('resize', fit);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', fit);
    };
  }, [x, y]);

  useLayoutEffect(() => {
    ref.current?.querySelector<HTMLElement>('[role^="menuitem"]:not([aria-disabled="true"])')?.focus({ preventScroll: true });
  }, []);

  // The exit: still in the page while this cleanup runs, so copy it and let the copy go.
  useLayoutEffect(() => {
    const el = ref.current;
    return () => {
      if (!el?.isConnected || reducedMotion()) return;
      const copy = el.cloneNode(true) as HTMLElement;
      copy.removeAttribute('role');
      copy.setAttribute('aria-hidden', 'true');
      copy.inert = true;
      copy.style.pointerEvents = 'none';
      copy.style.animation = 'none';
      el.after(copy);
      const lite = currentQuality() === 'lite';
      const anim = copy.animate(lite ? [{ opacity: 1 }, { opacity: 0 }] : [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'scale(0.96)' }], {
        duration: lite ? 80 : 120,
        easing: 'cubic-bezier(0.4, 0, 1, 1)',
        fill: 'forwards',
      });
      const done = () => copy.remove();
      anim.onfinish = done;
      anim.oncancel = done;
      window.setTimeout(done, 400);
    };
  }, []);

  // The highlight follows the pointer, and keyboard focus (not the quiet focus a mouse-opened menu starts with).
  const glideTo = (target: EventTarget | null, keyboard = false) => {
    const g = glide.current;
    const item = (target as HTMLElement | null)?.closest?.<HTMLElement>('.ctx-item');
    if (!g) return;
    if (!item || item.getAttribute('aria-disabled') === 'true' || (keyboard && !item.matches(':focus-visible'))) {
      if (!keyboard) g.classList.remove('is-on');
      return;
    }
    const first = !g.classList.contains('is-on');
    g.classList.toggle('is-instant', first);
    g.style.top = `${item.offsetTop}px`;
    g.style.height = `${item.offsetHeight}px`;
    g.style.left = `${item.offsetLeft}px`;
    g.style.width = `${item.offsetWidth}px`;
    g.classList.add('is-on');
  };

  // Items can come and go while it's open ("More that fit"): the highlight mustn't stay behind on what took their place.
  useLayoutEffect(() => {
    const g = glide.current;
    if (!g?.classList.contains('is-on')) return;
    const under = [...(ref.current?.querySelectorAll<HTMLElement>('.ctx-item') ?? [])].some((i) => i.offsetTop === g.offsetTop && i.getAttribute('aria-disabled') !== 'true');
    if (!under) g.classList.remove('is-on');
  }, [children]);

  useEffect(() => {
    const onDown = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) onClose();
    };
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('pointerdown', onDown, true);
    window.addEventListener('keydown', onKey);
    window.addEventListener('blur', onClose);
    return () => {
      window.removeEventListener('pointerdown', onDown, true);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('blur', onClose);
    };
  }, [onClose]);

  return createPortal(
    <div
      ref={ref}
      className={`ctx-menu ${className}`}
      role="menu"
      aria-label={label}
      data-from={pos.up ? 'below' : 'above'}
      style={{ left: pos.x, top: pos.y }}
      onPointerOver={(e) => glideTo(e.target)}
      onPointerLeave={() => glideTo(ref.current?.querySelector('.ctx-item:focus-visible') ?? null)}
      onFocus={(e) => glideTo(e.target, true)}
      onContextMenu={(e) => {
        e.preventDefault();
        e.stopPropagation();
      }}
      // React events bubble through portals; keep the menu's gestures and keys
      // from reaching the object it belongs to (which would drag or move it).
      onPointerDown={(e) => e.stopPropagation()}
      onPointerMove={(e) => e.stopPropagation()}
      onPointerUp={(e) => e.stopPropagation()}
      onKeyDown={(e) => {
        e.stopPropagation();
        // The stopPropagation above keeps keys from the window listener too, so Escape is handled here.
        if (e.key === 'Escape') return onClose();
        if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
        e.preventDefault();
        const items = [...(ref.current?.querySelectorAll<HTMLElement>('[role^="menuitem"]:not([aria-disabled="true"])') ?? [])];
        const i = items.indexOf(document.activeElement as HTMLElement);
        items[(i + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length]?.focus();
      }}
    >
      <span ref={glide} className="ctx-glide" aria-hidden="true" />
      {children}
    </div>,
    // Into .stage, not document.body: it needs to scale with everything else,
    // and its x/y (and offsetWidth/Height in the effect above) are logical,
    // meaning they only render correctly inside the scaled stage.
    document.querySelector('.stage') ?? document.body,
  );
}

export function MenuItem({
  children,
  onSelect,
  checked,
  disabled,
  icon,
  hint,
}: {
  children: ReactNode;
  onSelect?: () => void;
  checked?: boolean;
  disabled?: boolean;
  icon?: ReactNode;
  hint?: string;
}) {
  return (
    <button
      type="button"
      className={`ctx-item ${checked ? 'is-checked' : ''}`}
      role={checked === undefined ? 'menuitem' : 'menuitemradio'}
      aria-checked={checked}
      aria-disabled={disabled || undefined}
      tabIndex={-1}
      onClick={() => !disabled && onSelect?.()}
    >
      <span className="ctx-icon">{icon}</span>
      <span className="ctx-label">{children}</span>
      {hint && <span className="ctx-hint">{hint}</span>}
    </button>
  );
}

/** A row of small chip buttons inside a menu, for compact choices. */
export function MenuChips({ children, label }: { children: ReactNode; label?: string }) {
  return (
    <div className="ctx-chips" role="group" aria-label={label}>
      {children}
    </div>
  );
}

export function MenuChip({
  children,
  onSelect,
  checked,
  icon,
  title,
  kind = 'menuitem',
  onHover,
}: {
  children?: ReactNode;
  onSelect: () => void;
  checked?: boolean;
  icon?: ReactNode;
  title?: string;
  kind?: 'menuitem' | 'menuitemradio' | 'menuitemcheckbox';
  /** Pointed at or focused (to show what it is somewhere else). */
  onHover?: () => void;
}) {
  return (
    <button
      type="button"
      className={`ctx-chip ${checked ? 'is-checked' : ''} ${children ? '' : 'is-icon'}`}
      role={kind}
      aria-checked={kind === 'menuitem' ? undefined : !!checked}
      aria-label={children ? undefined : title}
      title={title}
      tabIndex={-1}
      onClick={onSelect}
      onMouseEnter={onHover}
      onFocus={onHover}
    >
      {icon}
      {children}
    </button>
  );
}

export function MenuLabel({ children }: { children: ReactNode }) {
  return <div className="ctx-section">{children}</div>;
}

export function MenuSeparator() {
  return <div className="ctx-sep" role="separator" />;
}
