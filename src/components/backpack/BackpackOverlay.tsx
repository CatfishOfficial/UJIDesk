import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { X } from 'lucide-react';
import { useWorkspace } from '../../state/store';
import { SANDBOX_VIEWS, useUI, type BagView } from '../../state/ui';
import { PixelIcon, type PixelIconName } from '../ui/pixel-icons/PixelIcon';
import { RecognitionDialog } from '../tools/problem/RecognitionDialog';
import { detectProblem } from '../../math/detect';
import { dropPhoto, keepPhoto } from '../../state/importPhoto';
import { BUTTON, DEFAULT_POS, buttonXY } from './geometry';
import type { EdgePosition } from '../../state/types';
import { ArcadeView, CatalogView, HomeView, SettingsView, StickersView, StuffView } from './views';
import { DesksView } from './DesksView';
import { NotesView } from './NotesView';
import { UpdatesView } from './UpdatesView';
import { SandboxExperimentsView, SandboxInventoryView, SandboxSettingsView } from '../tools/sandbox/BagViews';
import { createSlamDetector } from '../../state/slam';
import { reducedMotion } from '../../state/motion';
import { RollingNumber } from '../ui/controls/RollingNumber';

/** Opens toward the middle of the screen from wherever the button sits. */
function panelStyle(pos: EdgePosition, panelH: number, uiScale: number): CSSProperties {
  const vw = window.innerWidth / uiScale;
  const vh = window.innerHeight / uiScale;
  const { x, y } = buttonXY(pos, vw, vh);
  const gap = 10;
  const s: CSSProperties = {};
  const leftHalf = x + BUTTON / 2 < vw / 2;
  const topHalf = y + BUTTON / 2 < vh / 2;
  if (pos.edge === 'left' || pos.edge === 'right') {
    if (pos.edge === 'left') s.left = x + BUTTON + gap;
    else s.right = vw - x + gap;
    const h = Math.min(panelH || 480, vh - 24);
    s.top = Math.min(Math.max(12, y + BUTTON / 2 - h / 2), vh - h - 12);
    s.maxHeight = vh - 24;
  } else {
    if (pos.edge === 'bottom') {
      s.bottom = vh - y + gap;
      s.maxHeight = y - gap - 12;
    } else {
      s.top = y + BUTTON + gap;
      s.maxHeight = vh - (s.top as number) - 12;
    }
    if (leftHalf) s.left = Math.max(12, x);
    else s.right = Math.max(12, vw - x - BUTTON);
  }
  s.transformOrigin = `${leftHalf ? 'left' : 'right'} ${topHalf ? 'top' : 'bottom'}`;
  return s;
}

/** The bag's top bar. Views switch in place; activities open their own windows. */
const BAR: { id: BagView | 'challenge' | 'trip' | 'casino'; icon: PixelIconName; label: string }[] = [
  { id: 'home', icon: 'backpack', label: 'Backpack' },
  { id: 'catalog', icon: 'mathTools', label: 'Math tools (Ctrl+K)' },
  { id: 'desks', icon: 'desks', label: 'Desks' },
  { id: 'notes', icon: 'scratchpad', label: 'Notes' },
  { id: 'challenge', icon: 'challenge', label: 'Challenge practice' },
  { id: 'trip', icon: 'boat', label: 'Trip on da Ship' },
  { id: 'casino', icon: 'casino', label: 'Lucky River Casino' },
  { id: 'stuff', icon: 'myStuff', label: 'My stuff' },
  { id: 'settings', icon: 'settings', label: 'Settings' },
];

/** The bag's top bar while the Physics Sandbox has the screen: it's the sandbox's inventory. */
const SANDBOX_BAR: { id: BagView; icon: PixelIconName; label: string }[] = [
  { id: 'sbx-inventory', icon: 'backpack', label: 'Inventory' },
  { id: 'sbx-experiments', icon: 'simulation', label: 'Experiments' },
  { id: 'settings', icon: 'settings', label: 'Settings' },
];

/*
 * Easter egg: drag the bag's scroll bar hard into an end and the bag shakes.
 * The fifth slam this visit finds the Squished Fish, and owning it shows the
 * colour filter buttons at the bottom of Home (views.tsx). Only the scroll bar
 * counts, never the wheel, a trackpad or touch.
 */
const slams = createSlamDetector();

/** Whether a press lands on the scroll bar: past the content's width, or (for scroll bars drawn over the content) a mouse at the very right edge. */
function onScrollBar(el: HTMLElement, clientX: number, pointerType: string) {
  const r = el.getBoundingClientRect();
  // Back into the element's own pixels, in case the page is zoomed (the UI size setting).
  const x = ((clientX - r.left) * el.offsetWidth) / (r.width || 1);
  return x >= el.clientLeft + el.clientWidth || (pointerType === 'mouse' && el.scrollHeight > el.clientHeight && x >= el.offsetWidth - 14);
}
let slamCount = 0;
export const SLAMS_TO_FIND = 5;

function slammed(panel: HTMLElement | null) {
  slamCount++;
  if (panel && !reducedMotion() && typeof panel.animate === 'function') {
    panel.getAnimations().forEach((a) => a.id === 'slam' && a.cancel());
    // The translate property, so it doesn't fight the panel's own transform.
    const shake = panel.animate(
      [{ translate: '0 0' }, { translate: '-7px 1px' }, { translate: '6px -1px' }, { translate: '-4px 0' }, { translate: '3px 0' }, { translate: '0 0' }],
      { duration: 360, easing: 'ease-out' },
    );
    shake.id = 'slam';
  }
  if (slamCount >= SLAMS_TO_FIND && useWorkspace.getState().findSecretFish('squished')) {
    useUI.getState().toast('You found the Squished Fish! It’s in My stuff, and there’s something new at the bottom of the backpack.');
  }
}

/**
 * The backpack is the whole menu: an inventory that pops out of its button.
 * Closing it never touches what's on the board.
 */
export function BackpackOverlay({ compact }: { compact: boolean }) {
  const open = useUI((s) => s.backpackOpen);
  const asked = useUI((s) => s.backpackView);
  // In the Physics Sandbox the bag is its inventory; on the desk, the sandbox's views aren't there.
  const inSandbox = useWorkspace((s) => s.inSandbox);
  const view: BagView = inSandbox ? (SANDBOX_VIEWS.includes(asked) ? asked : 'sbx-inventory') : SANDBOX_VIEWS.includes(asked) && asked !== 'settings' ? 'home' : asked;
  const setBackpack = useUI((s) => s.setBackpack);
  const setDrawMode = useUI((s) => s.setDrawMode);
  const openWindow = useWorkspace((s) => s.openWindow);
  const nudge = useWorkspace((s) => s.nudge);
  const setNudge = useWorkspace((s) => s.setNudge);
  const tokens = useWorkspace((s) => s.progress.tokens);
  const pos = useWorkspace((s) => s.settings.backpackPos) ?? DEFAULT_POS;
  // Subscribed (not just read via currentScale()) so the panel re-renders at its
  // new position/size the moment Text size changes.
  const uiScale = useWorkspace((s) => s.settings.uiScale) ?? 1;
  // In the UI store, so the terminal's `import` can open it too.
  const importing = useUI((s) => s.importOpen);
  const setImporting = useUI((s) => s.setImportOpen);
  const [nudged, setNudged] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);
  const [panelH, setPanelH] = useState(0);
  const returnFocus = useRef<HTMLElement | null>(null);
  const [, bumpViewport] = useState(0);
  /** Whether the scroll bar is held right now (for the easter egg). */
  const holdingBar = useRef(false);

  useEffect(() => {
    const letGo = () => (holdingBar.current = false);
    window.addEventListener('pointerup', letGo, true);
    window.addEventListener('pointercancel', letGo, true);
    window.addEventListener('blur', letGo);
    return () => {
      window.removeEventListener('pointerup', letGo, true);
      window.removeEventListener('pointercancel', letGo, true);
      window.removeEventListener('blur', letGo);
    };
  }, []);

  useLayoutEffect(() => {
    const h = panelRef.current?.offsetHeight ?? 0;
    if (h && Math.abs(h - panelH) > 1) setPanelH(h);
  });

  useEffect(() => {
    if (open) {
      returnFocus.current = document.activeElement as HTMLElement;
      // Opening the bag answers the "what next?" dot; remember it for the greeting.
      setNudged(nudge);
      if (nudge) setNudge(false);
    } else {
      setImporting(false);
      if (returnFocus.current?.isConnected && panelRef.current?.contains(document.activeElement)) returnFocus.current.focus();
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const on = () => bumpViewport((n) => n + 1);
    window.addEventListener('resize', on);
    return () => window.removeEventListener('resize', on);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      const t = e.target as HTMLElement;
      // The account dialog opens from Settings; using it shouldn't close the bag behind it.
      if (panelRef.current?.contains(t) || t.closest('.bp-button, .auth-backdrop, .select-pop, .sbx-slot.is-more')) return;
      setBackpack(false);
    };
    window.addEventListener('pointerdown', onDown);
    return () => window.removeEventListener('pointerdown', onDown);
  }, [open, setBackpack]);

  if (!open) return null;

  const pick = (id: (typeof BAR)[number]['id']) => {
    if (id === 'challenge') {
      openWindow('challenge');
      setBackpack(false);
    } else if (id === 'trip') {
      openWindow('tripOnDaShip');
      setBackpack(false);
    } else if (id === 'casino') {
      openWindow('casino');
      setBackpack(false);
    } else setBackpack(true, id);
  };

  return (
    <div className={`backpack ${compact ? 'is-sheet' : ''}`} id="backpack">
      <div
        ref={panelRef}
        className="backpack-panel"
        style={compact ? undefined : panelStyle(pos, panelH, uiScale)}
        role="dialog"
        aria-label={inSandbox ? 'Inventory' : 'Backpack'}
        onKeyDown={(e) => {
          if (e.key === 'Escape' && !importing) setBackpack(false);
        }}
      >
        {inSandbox ? (
          <header className="bag-bar">
            <nav className="bag-tabs" aria-label="Inventory sections">
              {SANDBOX_BAR.map((b) => (
                <button
                  key={b.id}
                  type="button"
                  className={`bag-tab ${view === b.id ? 'is-active' : ''}`}
                  onClick={() => setBackpack(true, b.id)}
                  title={b.label}
                  aria-label={b.label}
                  aria-current={view === b.id ? 'page' : undefined}
                >
                  <PixelIcon name={b.icon} size={32} />
                </button>
              ))}
            </nav>
            <div className="bag-bar-end">
              <button type="button" className="btn btn-sm" onClick={() => useWorkspace.getState().leaveSandbox()} title="Back to the desk (the sandbox keeps everything)">
                Back to the desk
              </button>
              <button type="button" className="btn btn-quiet btn-sm btn-icon" onClick={() => setBackpack(false)} aria-label="Close the inventory">
                <X size={15} />
              </button>
            </div>
          </header>
        ) : (
        <header className="bag-bar">
          <nav className="bag-tabs" aria-label="Backpack sections">
            {BAR.map((b) => (
              <button
                key={b.id}
                type="button"
                className={`bag-tab ${view === b.id || (b.id === 'home' && (view === 'stickers' || view === 'updates')) ? 'is-active' : ''}`}
                onClick={() => pick(b.id)}
                title={b.label}
                aria-label={b.label}
                aria-current={view === b.id ? 'page' : undefined}
              >
                <PixelIcon name={b.icon} size={32} />
              </button>
            ))}
          </nav>
          <div className="bag-bar-end">
            <button type="button" className="bag-tab" onClick={() => setDrawMode(true)} title="Draw on the whiteboard" aria-label="Draw on the whiteboard">
              <PixelIcon name="pen" size={32} />
            </button>
            <button type="button" className="btn btn-quiet btn-sm btn-icon" onClick={() => setBackpack(false)} aria-label="Close backpack">
              <X size={15} />
            </button>
          </div>
        </header>
        )}
        {!inSandbox && (
          <div className="bag-tokens" title="Tokens: earned in Challenge practice, spent on tickets for da Ship">
            <PixelIcon name="token" size={16} /> <RollingNumber value={tokens} />
          </div>
        )}

        <div
          className="backpack-scroll"
          onPointerDown={(e) => (holdingBar.current = onScrollBar(e.currentTarget, e.clientX, e.pointerType))}
          onWheel={() => (holdingBar.current = false)}
          onKeyDown={() => (holdingBar.current = false)}
          onScroll={(e) => {
            const el = e.currentTarget;
            // In thumb pixels: the thumb is the visible share of the page, so it moves that share of the scroll.
            const share = el.clientHeight / el.scrollHeight;
            if (slams.scroll(e.timeStamp, el.scrollTop * share, (el.scrollHeight - el.clientHeight) * share, holdingBar.current)) slammed(panelRef.current);
          }}
        >
          {view === 'home' && <HomeView compact={compact} nudged={nudged} onImport={() => setImporting(true)} />}
          {view === 'catalog' && <CatalogView />}
          {view === 'desks' && <DesksView />}
          {view === 'notes' && <NotesView />}
          {view === 'arcade' && <ArcadeView />}
          {view === 'stuff' && <StuffView />}
          {view === 'settings' && (inSandbox ? <SandboxSettingsView /> : <SettingsView />)}
          {view === 'stickers' && <StickersView compact={compact} />}
          {view === 'updates' && <UpdatesView />}
          {view === 'sbx-inventory' && <SandboxInventoryView compact={compact} />}
          {view === 'sbx-experiments' && <SandboxExperimentsView />}
        </div>

        {importing && (
          <RecognitionDialog
            kind="any"
            onClose={() => setImporting(false)}
            onUse={(result) => {
              const target = result.structured ?? detectProblem(result.text);
              // Nothing recognizes it: the dialog stays open and asks which tool it's for.
              if (!target) return false;
              setImporting(false);
              const id = openWindow(target.type, { data: { inputs: target.inputs, autoSolve: true } });
              // The photo goes with the problem; typed text leaves none behind.
              if (result.photo) keepPhoto(id, result.photo);
              else dropPhoto(id);
              setBackpack(false);
              return true;
            }}
          />
        )}
      </div>
    </div>
  );
}
