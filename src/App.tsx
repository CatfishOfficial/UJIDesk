import { lazy, Suspense, useEffect, useState } from 'react';
import { isPracticeRunning, useWorkspace } from './state/store';
import { useUI } from './state/ui';
import { useApplyTheme } from './state/theme';
import { useApplyUIScale } from './state/uiScale';
import { useApplyUIFont } from './state/uiFont';
import { AppearanceBackdrop, AppearanceFx, useApplyAppearance } from './appearance/apply';
import { Boundary } from './components/ui/Boundary';
import { MotionRoot } from './components/ui/motion';
import { Tooltips } from './components/ui/Tooltips';
import { WindowLayer } from './components/windows/WindowLayer';
import { LinkLayer } from './links/LinkLayer';
import { ValueDrag } from './links/ValueDrag';
import { BackpackButton } from './components/backpack/BackpackButton';
import { BackpackOverlay } from './components/backpack/BackpackOverlay';
import { Toasts } from './components/Toasts';
import { Screensaver } from './screensaver/Screensaver';
import { StickerLayer } from './components/StickerLayer';
import { InkLayer, DrawingSurface } from './components/drawing/DrawingLayer';
import { GuideLayer } from './components/windows/GuideLayer';
import { BoardMenu } from './components/BoardMenu';
import { AuthDialog } from './components/account/AuthDialog';
import { startAccount } from './state/account';
import { startSync } from './state/sync';
import { DEFAULT_ARRANGE } from './state/snap';
import { handleUndoKey } from './state/undo';
import { deskKey, listenOnDesk } from './state/deskKeys';
import { openTerminal } from './terminal/open';
import type { CSSProperties } from 'react';

/** Dev only: going through the new looks one by one. A real build leaves it out. */
const LookReview = import.meta.env.DEV ? lazy(() => import('./dev/LookReview')) : null;

function useCompact() {
  const query = '(max-width: 720px), (max-height: 520px)';
  const [compact, setCompact] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const mq = window.matchMedia(query);
    const on = () => setCompact(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  return compact;
}

const isTyping = (el: Element | null) => !!el && (el.matches('input, textarea, select, [contenteditable="true"]') || !!el.closest('[contenteditable="true"]'));

/** ↑↑↓↓←→←→BA on the desk opens the Terminal: UJI Core's own way in. Never while typing in a box. */
const KONAMI = ['arrowup', 'arrowup', 'arrowdown', 'arrowdown', 'arrowleft', 'arrowright', 'arrowleft', 'arrowright', 'b', 'a'];
/** How much of it has been pressed: near the end, its letters aren't the start of a problem. */
let konamiAt = 0;
function useKonami(onDone: () => void) {
  useEffect(() => {
    let at = 0;
    const onKey = (e: KeyboardEvent) => {
      if (isTyping(e.target as Element) || e.ctrlKey || e.metaKey || e.altKey) {
        at = konamiAt = 0;
        return;
      }
      const k = e.key.toLowerCase();
      if (k === KONAMI[at]) {
        at++;
        if (at === KONAMI.length) {
          at = 0;
          // The final "a" would otherwise land in the Terminal's input, which takes focus as it opens.
          e.preventDefault();
          onDone();
        }
      } else at = k === KONAMI[0] ? 1 : 0;
      konamiAt = at;
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
}

export default function App() {
  const compact = useCompact();
  useKonami(openTerminal);
  const grid = useWorkspace((s) => s.settings.grid);
  const motion = useWorkspace((s) => s.settings.motion);
  // The easter egg's filters, only while its buttons can be seen: resetting the collection can't leave a page stuck inverted.
  const eggFound = useWorkspace((s) => s.progress.fishOwned.includes('squished'));
  const invert = useWorkspace((s) => s.settings.invert) && eggFound;
  const grayscale = useWorkspace((s) => s.settings.grayscale) && eggFound;
  const background = useWorkspace((s) => s.settings.appearance);
  const bagOpen = useUI((s) => s.backpackOpen);
  const drawMode = useUI((s) => s.drawMode);
  const arranging = useUI((s) => s.arranging);
  const downUnder = useUI((s) => s.downUnder);
  const arrange = useWorkspace((s) => s.settings.arrange ?? DEFAULT_ARRANGE);
  const [boardMenu, setBoardMenu] = useState<{ x: number; y: number } | null>(null);
  useApplyTheme();
  useApplyUIScale();
  useApplyUIFont();
  useApplyAppearance();

  // Very first visit: open the backpack once so the way in is obvious.
  // After that the board starts empty, with the backpack as the way in.
  useEffect(() => {
    const ws = useWorkspace.getState();
    if (!ws.seenWelcome) {
      useUI.getState().setBackpack(true, 'home');
      ws.setSeenWelcome();
      // Everything is new on a first visit: no "what's new" card until the next update.
      ws.markUpdatesSeen();
    }
    ws.clampAll();
    startAccount();
    startSync();
  }, []);

  // Keep every window reachable when the screen size changes.
  useEffect(() => {
    let t = 0;
    const on = () => {
      window.clearTimeout(t);
      t = window.setTimeout(() => useWorkspace.getState().clampAll(), 120);
    };
    window.addEventListener('resize', on);
    return () => window.removeEventListener('resize', on);
  }, []);

  useEffect(() => {
    document.documentElement.dataset.motion = motion;
  }, [motion]);

  // The backpack easter egg's filters. On the root element, a filter doesn't change how fixed things are placed.
  useEffect(() => {
    document.documentElement.style.filter = [invert && 'invert(1)', grayscale && 'grayscale(1)'].filter(Boolean).join(' ');
  }, [invert, grayscale]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey;
      const ui = useUI.getState();
      if (handleUndoKey(e)) return;
      if (mod && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        ui.setBackpack(true, 'catalog');
      } else if (mod && e.key.toLowerCase() === 'b') {
        e.preventDefault();
        ui.setBackpack(!ui.backpackOpen);
      } else if (e.key === 'Escape') {
        if (ui.backpackOpen) ui.setBackpack(false);
        else if (ui.drawMode) ui.setDrawMode(false);
        else if (ui.selectedSticker && !isTyping(document.activeElement)) ui.selectSticker(null);
      } else if (konamiAt < KONAMI.length - 2) deskKey(e);
    };
    window.addEventListener('keydown', onKey);
    const stop = listenOnDesk();
    return () => {
      window.removeEventListener('keydown', onKey);
      stop();
    };
  }, []);

  return (
    <MotionRoot>
    <div
      className={`workspace ${grid ? 'has-grid' : ''} ${arrange.grid ? 'snap-grid' : ''} ${drawMode ? 'is-drawing' : ''} ${compact ? 'is-compact' : ''} ${arranging ? 'is-arranging' : ''} ${downUnder ? 'is-down-under' : ''}`}
      style={{ '--snap': `${arrange.gridSize}px` } as CSSProperties}
      // The board never scrolls (see .workspace); this catches browsers without overflow: clip.
      onScroll={(e) => {
        e.currentTarget.scrollTop = 0;
        e.currentTarget.scrollLeft = 0;
      }}
    >
      {/* Everything below scales together via --ui-scale: a transform (GPU-composited,
          doesn't force layout) rather than `zoom` (a layout property — forces the
          whole page through layout/paint every frame, which read as "dead" transitions
          on a big screen with more pixels to redo that work for). ContextMenu's portal
          and InventoryGrid's drag ghost target this element by class so they scale too. */}
      <div className="stage">
        <h1 className="sr-only">UJI workspace</h1>
        <Boundary on={background}><AppearanceBackdrop /></Boundary>
        <div
          className="board"
          onPointerDown={() => {
            useUI.getState().selectSticker(null);
            useUI.getState().setFocused(null);
          }}
          onDoubleClick={() => !compact && !isPracticeRunning(useWorkspace.getState().windows) && useUI.getState().startTyping('')}
          onContextMenu={(e) => {
            // Phones show one window at a time, so there's nothing to arrange there.
            if (compact) return;
            e.preventDefault();
            setBoardMenu({ x: e.clientX, y: e.clientY });
          }}
        />
        <InkLayer />
        <StickerLayer />
        <main className="desk" aria-label="Whiteboard">
          <Boundary><LinkLayer compact={compact} /></Boundary>
          <ValueDrag />
          <WindowLayer compact={compact} />
          <GuideLayer />
        </main>
        {boardMenu && <BoardMenu x={boardMenu.x} y={boardMenu.y} onClose={() => setBoardMenu(null)} />}
        <DrawingSurface />
        <BackpackButton compact={compact} />
        <Boundary on={bagOpen}><BackpackOverlay compact={compact} /></Boundary>
        <AuthDialog />
        <Toasts />
        <Tooltips />
        <Boundary><Screensaver /></Boundary>
      </div>
      {/* Outside .stage: click sparks are drawn at the pointer, unscaled. */}
      <Boundary on={background}><AppearanceFx /></Boundary>
      {LookReview && <Suspense><LookReview /></Suspense>}
    </div>
    </MotionRoot>
  );
}
