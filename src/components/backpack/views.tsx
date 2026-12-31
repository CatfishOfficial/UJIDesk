import { useMemo } from 'react';
import { ChevronRight, Contrast, Droplets, MessageSquareText, Sparkles, Undo2 } from 'lucide-react';
import { SOLVER_TYPES, useWorkspace, usePracticeLock } from '../../state/store';
import { useUI } from '../../state/ui';
import { MATH_CATALOG, BACKPACK_ITEMS, type BackpackItem } from '../../data/catalog';
import { STICKERS } from '../../data/stickers';
import { FISH_BY_ID, FishSprite, bitesWhen, byRarity, visibleFish } from '../../data/fish';
import { DECOR } from '../../data/decor';
import { ARCADE } from '../../data/arcade';
import { LATEST_UPDATE, UPDATES, updateDate } from '../../data/updates';
import { TOOLS } from '../../data/tools';
import { RARITY } from '../../game/ship';
import { InventoryGrid, type InventoryItem } from '../ui/InventoryGrid';
import { AccountSection } from '../account/AccountSection';
import { ArmedButton } from '../ui/ArmedButton';
import { ModeSwitch } from '../ModeSwitch';
import { PixelIcon } from '../ui/pixel-icons/PixelIcon';
import { TOOL_ICONS } from '../ui/icons';
import { HandUnderline } from '../ui/HandDrawn';
import { Pixel } from '../../data/pixel';
import { windowLabel } from '../windows/windowLabel';
import { QuickProblem, shortName } from './QuickProblem';
import { readerNow, useQuickReader } from '../../state/quickReader';
import { localPoint, windowAt } from '../StickerLayer';
import { undoEntry } from '../../state/history';
import { RollingNumber } from '../ui/controls/RollingNumber';

const PROBLEM_TYPES = new Set<string>([...SOLVER_TYPES, 'challenge']);
const pausedDuringPractice = (id: string) => (SOLVER_TYPES as string[]).includes(id);

/** The subject last picked in the bag, so it opens where you left it. */
let bagSubject: string | null = null;

/* ── Home: the bag itself ───────────────────────── */

export function HomeView({ compact, nudged, onImport }: { compact: boolean; nudged: boolean; onImport: () => void }) {
  const windows = useWorkspace((s) => s.windows);
  const recent = useWorkspace((s) => s.recent);
  const closed = useWorkspace((s) => s.recentlyClosed);
  const openWindow = useWorkspace((s) => s.openWindow);
  const restore = useWorkspace((s) => s.restore);
  const reopenClosed = useWorkspace((s) => s.reopenClosed);
  const focusedId = useUI((s) => s.focusedId);
  const setBackpack = useUI((s) => s.setBackpack);
  const setDrawMode = useUI((s) => s.setDrawMode);
  const updatesUnseen = useWorkspace((s) => s.lastSeenUpdate !== LATEST_UPDATE);

  const practicing = usePracticeLock();
  const all = Object.values(windows).sort((a, b) => b.z - a.z);
  const problemOpen = practicing || all.some((w) => PROBLEM_TYPES.has(w.type) && !w.minimized);
  const toast = useUI((s) => s.toast);
  const items: InventoryItem[] = practicing ? BACKPACK_ITEMS.map((i) => (pausedDuringPractice(i.id) ? { ...i, status: 'locked', badge: 'Paused', tip: 'Paused while a practice set is going' } : i)) : BACKPACK_ITEMS;
  const desk = compact ? all : all.filter((w) => w.minimized);
  const last = recent[0];

  const activate = (item: BackpackItem, at?: { x: number; y: number }) => {
    if (practicing && pausedDuringPractice(item.id)) return toast('Solvers are paused while a practice set is going.');
    const a = item.action;
    if (a.kind === 'open') {
      // Place helpers beside the window you're working in, so nothing gets covered.
      const near = !at && focusedId && a.type !== 'sticky' ? focusedId : undefined;
      openWindow(a.type, { at, near, data: a.data });
      setBackpack(false);
    } else if (a.kind === 'draw') setDrawMode(true);
    else setBackpack(true, 'stickers');
  };

  const resume = () => {
    if (!last) return;
    const w = windows[last.windowId];
    if (w) restore(w.id);
    else if (closed.some((c) => c.id === last.windowId)) reopenClosed(last.windowId);
    else openWindow(last.type, { data: { inputs: last.input, solved: last.input } });
    setBackpack(false);
  };

  return (
    <>
      {!problemOpen && (
        <h2 className="bag-hello">
          {nudged ? (
            <>
              nice work. <span className="bag-hello-mark">what next?<HandUnderline tone="green" width={92} /></span>
            </>
          ) : (
            <>
              let's get <span className="bag-hello-mark">started.<HandUnderline tone="accent" width={70} /></span>
            </>
          )}
        </h2>
      )}
      {/* Always here: type a problem from anywhere. Paused (but visible) during practice. */}
      <QuickProblem onImport={onImport} paused={practicing} />
      {!problemOpen && last && (
        <button type="button" className="bag-resume" onClick={resume}>
          {(() => {
            const I = TOOL_ICONS[last.type];
            return <I size={16} />;
          })()}
          <span className="bag-resume-text">
            <span className="muted small">Pick up where you left off</span>
            <span className="bag-resume-label">{last.label}</span>
          </span>
          <ChevronRight size={15} />
        </button>
      )}
      <div className="bag-news">
        {/* BETA ONLY: opens the Feedback window (see src/state/feedback.ts). */}
        <button
          type="button"
          className="bag-resume"
          title="UJI is in beta: say what’s good, what’s broken, or read what others said"
          onClick={() => {
            openWindow('feedback');
            setBackpack(false);
          }}
        >
          <MessageSquareText size={15} />
          <span>Send feedback</span>
        </button>
        <button type="button" className="bag-resume" title={`${updateDate(UPDATES[0].date)}: ${UPDATES[0].title}`} onClick={() => setBackpack(true, 'updates')}>
          <Sparkles size={15} />
          <span>What’s new</span>
          {updatesUnseen && <span className="bag-updates-dot" role="img" aria-label="Something you haven’t seen" />}
        </button>
      </div>
      <div className="backpack-mode">
        <span className="backpack-mode-label">Help style</span>
        <ModeSwitch />
      </div>
      {(desk.length > 0 || closed.length > 0) && (
        <div className="bp-desk">
          <div className="inv-group-name">{compact ? 'Open windows' : 'On your desk'}</div>
          <div className="bp-desk-list">
            {desk.map((w) => {
              const I = TOOL_ICONS[w.type];
              return (
                <button
                  key={w.id}
                  type="button"
                  className="tray-chip"
                  onClick={() => {
                    restore(w.id);
                    setBackpack(false);
                  }}
                  title={`Bring back ${TOOLS[w.type].title}`}
                >
                  <I size={16} />
                  <span>{windowLabel(w)}</span>
                </button>
              );
            })}
            {closed.slice(0, 3).map((w) => {
              const I = TOOL_ICONS[w.type];
              return (
                <button
                  key={w.id}
                  type="button"
                  className="tray-chip is-closed"
                  onClick={() => {
                    reopenClosed(w.id);
                    setBackpack(false);
                  }}
                  title="Reopen with its contents"
                >
                  <I size={16} />
                  <span>{windowLabel(w)}</span>
                  <Undo2 size={12} />
                </button>
              );
            })}
          </div>
        </div>
      )}
      <InventoryGrid
        items={items}
        variant="slots"
        sections
        chips
        startSubject={bagSubject}
        onSubject={(s) => (bagSubject = s)}
        label="Tools in your backpack"
        onActivate={(i) => activate(i as BackpackItem)}
        onDrop={compact ? undefined : (i, at) => activate(i as BackpackItem, at)}
      />
      <p className="backpack-foot">
        {compact ? 'Tap to place.' : 'Click to place, or drag onto the board.'} Taking things out never empties the bag.
        {!compact && ' Drag the backpack itself to move it.'}
      </p>
      <SquishedButtons />
    </>
  );
}

/** The easter egg's reward (see BackpackOverlay): colour filters, once the Squished Fish is found. */
function SquishedButtons() {
  const found = useWorkspace((s) => s.progress.fishOwned.includes('squished'));
  const invert = useWorkspace((s) => s.settings.invert);
  const grayscale = useWorkspace((s) => s.settings.grayscale);
  const setSettings = useWorkspace((s) => s.setSettings);
  if (!found) return null;
  return (
    <div className="squished-row">
      <button type="button" className={`btn btn-sm ${invert ? 'is-on' : ''}`} aria-pressed={invert} onClick={() => setSettings({ invert: !invert })} title="Flip every color on the page">
        <Contrast size={13} /> Invert colors
      </button>
      <button type="button" className={`btn btn-sm ${grayscale ? 'is-on' : ''}`} aria-pressed={grayscale} onClick={() => setSettings({ grayscale: !grayscale })} title="Show the page in black and white">
        <Droplets size={13} /> Black &amp; white
      </button>
      <span className="squished-fish" title="The Squished Fish says hi">
        <FishSprite fish={FISH_BY_ID.squished} scale={2} animated />
      </span>
    </div>
  );
}

/* ── The tool library ───────────────────────────── */

const LEAD = 'typed:';
/** A whole problem typed into the search: offer to solve it, not just to find a tool. */
function quickLead(typed: string): InventoryItem | null {
  // Plain words are a search ("quadratic"). A problem has a number, an equals sign or a question in it.
  if (!/[\d=?²³√^]/.test(typed)) return null;
  const route = readerNow()?.quickRoute(typed);
  if (!route) return null;
  const as = (type: keyof typeof TOOL_ICONS, name: string, description: string): InventoryItem => {
    const I = TOOL_ICONS[type];
    return { id: LEAD + typed, name, description, icon: <I size={32} />, badge: 'Enter' };
  };
  switch (route.kind) {
    case 'tool':
      return as(route.detected.type, `Solve it in ${shortName(route.detected.type)}`, 'Opens with your problem filled in.');
    case 'graph':
      return as('graph', 'Graph it', 'Draws it on graph paper.');
    case 'calc':
      return as('calculator', `${route.calc.expr} = ${route.calc.value}`, 'Puts it on the calculator.');
    case 'formula':
      return as('formula', route.formula.solved ? `Formulas: ${route.formula.answer}` : 'Open it in Formulas', route.formula.solved ? 'Shows how it was worked out.' : 'Fill in the letters there.');
    case 'ask':
      return as('terminal', 'Ask the AI', 'It reads the word problem, and UJI does the math.');
  }
}

export function CatalogView() {
  // Drawn again when it arrives, so a problem typed straight away still gets its answer.
  useQuickReader();
  const practicing = usePracticeLock();
  const openWindow = useWorkspace((s) => s.openWindow);
  const focusedId = useUI((s) => s.focusedId);
  const setBackpack = useUI((s) => s.setBackpack);
  const toast = useUI((s) => s.toast);
  return (
    <div className="bag-view is-library">
      <h3 className="bag-h3">All tools</h3>
      <InventoryGrid
        items={practicing ? MATH_CATALOG.map((c) => (pausedDuringPractice(c.id) ? { ...c, status: 'locked', badge: 'Paused' } : c)) : MATH_CATALOG}
        variant="cards"
        search
        chips
        autoFocus
        searchPlaceholder="Search, or type a problem"
        emptyText={practicing ? 'Nothing matches that. Solvers are paused while you practice.' : 'Nothing matches that. Try a topic, or type the whole problem.'}
        lead={practicing ? undefined : quickLead}
        label="Tool library"
        onActivate={(item) => {
          if (item.id.startsWith(LEAD)) {
            const reader = readerNow();
            const route = reader?.quickRoute(item.id.slice(LEAD.length));
            if (route) reader?.runQuick(route);
            return setBackpack(false);
          }
          const c = MATH_CATALOG.find((x) => x.id === item.id)!;
          if (!c.opens) return toast(`${c.name} is planned. It isn't built yet.`);
          if (practicing && pausedDuringPractice(c.id)) return toast('Solvers are paused while a practice set is going.');
          openWindow(c.opens, { near: focusedId ?? undefined, data: c.data });
          setBackpack(false);
        }}
      />
    </div>
  );
}

/* ── Arcade ─────────────────────────────────────── */

export function ArcadeView() {
  const openWindow = useWorkspace((s) => s.openWindow);
  const setBackpack = useUI((s) => s.setBackpack);
  return (
    <div className="bag-view">
      <h3 className="bag-h3">Arcade</h3>
      <p className="muted small">Small and optional. The math never depends on any of this.</p>
      <ul className="arcade-list">
        {ARCADE.map((a) => (
          <li key={a.id}>
            <button
              type="button"
              className={`arcade-card ${a.ready ? 'is-ready' : ''}`}
              disabled={!a.ready || !a.opens}
              onClick={() => {
                if (!a.opens) return;
                openWindow(a.opens);
                setBackpack(false);
              }}
            >
              <span className="arcade-art" aria-hidden="true">
                {a.art}
              </span>
              <span>
                <span className="arcade-name">
                  {a.name} {!a.ready && <span className="tag">Coming later</span>}
                </span>
                <span className="arcade-desc">{a.desc}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

/* ── My stuff ───────────────────────────────────── */

export function StuffView() {
  const progress = useWorkspace((s) => s.progress);
  const openWindow = useWorkspace((s) => s.openWindow);
  const setBackpack = useUI((s) => s.setBackpack);
  const stickerItems: InventoryItem[] = STICKERS.filter((s) => s.earn).map((s) => {
    const has = progress.stickersEarned.includes(s.kind);
    return {
      id: s.kind,
      name: has || s.subject ? s.name : '???',
      description: has ? s.description : s.earn,
      icon: <span className={has ? '' : 'sticker-locked'}>{s.render(32)}</span>,
      status: has ? 'ready' : 'locked',
    };
  });
  const roster = byRarity(visibleFish(progress.fishOwned));
  const caught = roster.filter((f) => progress.fishOwned.includes(f.id)).length;
  return (
    <div className="bag-view">
      <h3 className="bag-h3">My stuff</h3>
      <div className="stuff-stats">
        <div>
          <span className="stuff-num">
            <PixelIcon name="token" size={16} /> <RollingNumber value={progress.tokens} />
          </span>
          <span className="muted small">tokens</span>
        </div>
        <div>
          <span className="stuff-num">
            <PixelIcon name="ticket" size={16} /> {progress.tickets.day + progress.tickets.night}
          </span>
          <span className="muted small">tickets</span>
        </div>
        <div>
          <span className="stuff-num">{progress.solved}</span>
          <span className="muted small">practice solved</span>
        </div>
      </div>
      <p className="muted small">Tokens come from Challenge practice and buy tickets for da Ship. They're pretend and stay in this browser. Never anything real.</p>

      <div className="inv-group-name">
        Fish caught · {caught} of {roster.length}
      </div>
      <div className="stuff-fish">
        {roster.map((f) => {
          const has = progress.fishOwned.includes(f.id);
          return (
            <span key={f.id} className="stuff-fish-item" title={has ? `${f.name} · ${RARITY[f.rarity].label} · ${f.secret ? 'found' : `caught ${progress.catches[f.id] ?? 0}×`}` : `Not caught yet · ${bitesWhen(f)} · ${RARITY[f.rarity].label}`}>
              <FishSprite fish={f} scale={2} silhouette={!has} />
              <span className="stuff-fish-dot" style={{ background: RARITY[f.rarity].color }} />
            </span>
          );
        })}
      </div>
      <div className="bag-row">
        <button
          type="button"
          className="btn btn-sm"
          onClick={() => {
            openWindow('tripOnDaShip');
            setBackpack(false);
          }}
        >
          <PixelIcon name="boat" size={16} /> Go to the ticket shop
        </button>
        {progress.fishOwned.length > 0 && (
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => {
              openWindow('fishbowl');
              setBackpack(false);
            }}
          >
            <PixelIcon name="fishbowl" size={16} /> Fishbowl
          </button>
        )}
      </div>

      <div className="inv-group-name">Bowl decor</div>
      <div className="stuff-decor">
        {DECOR.map((d) => {
          const has = progress.decorOwned.includes(d.id);
          return (
            <span key={d.id} className={`stuff-decor-item ${has ? '' : 'sticker-locked'}`} title={has ? `${d.name}: ${d.description}` : d.from === 'fish' ? 'Unlocked by a particular fish' : `A ${d.rarity} find on da Ship`}>
              <Pixel rows={d.rows} palette={d.palette} size={d.rows[0].length * 3} />
            </span>
          );
        })}
      </div>

      <div className="inv-group-name">Earned stickers</div>
      <InventoryGrid items={stickerItems} variant="slots" label="Earned stickers" onActivate={(i) => i.status === 'ready' && setBackpack(true, 'stickers')} />
    </div>
  );
}

/* ── Settings ───────────────────────────────────── */

export function SettingsView() {
  const reset = useWorkspace((s) => s.reset);
  const addTokens = useWorkspace((s) => s.addTokens);
  const toast = useUI((s) => s.toast);
  const undoable = (step: number | null, text: string) => toast(text, step == null ? undefined : { label: 'Undo', run: () => undoEntry(step) });

  return (
    <div className="bag-view">
      <h3 className="bag-h3">Settings</h3>
      <AccountSection />
      <CustomizeLink />

      <div className="inv-group-name">Clear &amp; reset</div>
      <p className="muted small">Each of these asks twice. Nothing else gets touched.</p>
      <div className="reset-list">
        <ArmedButton label="Clear whiteboard drawing" onConfirm={() => undoable(reset('drawing'), 'Drawing cleared.')} />
        <ArmedButton label="Peel off all stickers" onConfirm={() => undoable(reset('stickers'), 'Stickers removed.')} />
        <ArmedButton label="Close every window" onConfirm={() => undoable(reset('windows'), 'Desk cleared.')} />
        <ArmedButton label="Reset tokens and collection" onConfirm={() => (reset('progress'), toast('Progress reset.'))} />
        <ArmedButton label="Reset everything" danger onConfirm={() => (reset('everything'), toast('Fresh start.'))} />
      </div>

      {import.meta.env.DEV && (
        <>
          <div className="inv-group-name">Developer</div>
          <button type="button" className="btn btn-sm" onClick={() => (addTokens(100), toast('+100 tokens (dev only).'))}>
            <PixelIcon name="token" size={16} /> Give 100 tokens
          </button>{' '}
          <button type="button" className="btn btn-sm" onClick={() => window.dispatchEvent(new Event('uji:review-looks'))}>
            Review the new looks
          </button>
        </>
      )}

      <div className="inv-group-name">About this prototype</div>
      <ul className="about-list small">
        <li>Everything is saved in this browser. Signing in also keeps it in your account, for any device.</li>
        <li>Photos are read by an AI reader that only transcribes. When it's sure of every number the tool opens with what it read, ready to fix; when it isn't, you check it first.</li>
        <li>More fish are on the way.</li>
      </ul>
      <button type="button" className="btn btn-sm" onClick={() => useUI.getState().setBackpack(true, 'updates')}>
        <Sparkles size={14} /> See what’s new
      </button>
    </div>
  );
}

/* ── Sticker sheet ──────────────────────────────── */

export function StickersView({ compact }: { compact: boolean }) {
  const earned = useWorkspace((s) => s.progress.stickersEarned);
  const placeSticker = useWorkspace((s) => s.placeSticker);
  const setBackpack = useUI((s) => s.setBackpack);
  const items: InventoryItem[] = useMemo(
    () =>
      STICKERS.map((s) => {
        const locked = !!s.earn && !earned.includes(s.kind);
        return {
          id: s.kind,
          category: s.subject ? 'Subjects' : s.earn ? 'Earned' : 'Sticker sheet',
          name: locked && !s.subject ? '???' : s.name,
          description: locked ? s.earn : s.description,
          tip: locked ? `Earn it: ${s.earn}` : s.description,
          icon: <span className={locked ? 'sticker-locked' : ''}>{s.render(44)}</span>,
          status: locked ? 'locked' : 'ready',
          badge: !locked && s.earn ? 'Earned' : undefined,
        };
      }),
    [earned],
  );
  return (
    <div className="bag-view">
      <h3 className="bag-h3">Stickers</h3>
      <p className="backpack-sub">Stick one anywhere, or drop it on a window to stick it there. Drag to move; select it to turn or resize it.</p>
      <InventoryGrid
        items={items}
        variant="slots"
        sections
        label="Sticker sheet"
        autoFocus
        onActivate={(i) => {
          if (i.status === 'locked') return;
          placeSticker(i.id);
          setBackpack(false);
        }}
        onDrop={
          compact
            ? undefined
            : (i, at) => {
                if (i.status === 'locked') return;
                // Dropped onto a window or item: it sticks there.
                const win = windowAt(at.x, at.y);
                placeSticker(i.id, at, win?.dataset.windowId ? { winId: win.dataset.windowId, local: localPoint(win, at.x, at.y) } : undefined);
                setBackpack(false);
              }
        }
      />
    </div>
  );
}

/** Settings → Customize: every look-and-feel option lives in the Customize window. */
function CustomizeLink() {
  const openWindow = useWorkspace((s) => s.openWindow);
  const setBackpack = useUI((s) => s.setBackpack);
  return (
    <button
      type="button"
      className="bag-resume cz-link"
      onClick={() => {
        openWindow('customize');
        setBackpack(false);
      }}
    >
      <PixelIcon name="palette" size={22} />
      <span className="bag-resume-text">
        <span className="bag-updates-label">Customize the desk</span>
        <span className="muted small">Light or dark, colors, fonts, text size, motion, windows, screensaver</span>
      </span>
      <ChevronRight size={15} />
    </button>
  );
}

