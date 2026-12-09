import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { useWorkspace } from '../../state/store';
import { FISH, FISH_BY_ID, FishSprite, byRarity, fishLayers, useOutfitSlot, visibleFish, type FishDef } from '../../data/fish';
import { DECOR, DECOR_BY_ID, FOOD_BY_ID } from '../../data/decor';
import { BOOST_MS, CRASH_MS, RAMEN_RUN_MS, RINGS, zoomPalette, batteryBars, clock, feedReaction, isBedtime, jumpSpot, msToWall, quipFor, ramenLeft, swimMs, wornFish } from '../../data/fishBehavior';
import { RARITY } from '../../game/ship';
import { useUI } from '../../state/ui';
import { reducedMotion } from '../../state/motion';
import { pixelRects } from '../../data/pixel';
import { FourDSpin } from '../../data/fourD';
import { BlackHoleSpin } from '../../data/blackHoleArt';
import { BigFishArt } from '../../data/bigFishArt';
import { BOWL_H, BOWL_W, insideBowl } from '../../data/bowlShape';
import { rng } from '../../math/challenge';
import { ContextMenu, MenuChip, MenuChips, MenuLabel, MenuSeparator } from '../ui/ContextMenu';
import { ArmedButton } from '../ui/ArmedButton';
import { PixelIcon } from '../ui/pixel-icons/PixelIcon';
import { ItemMenuFooter } from '../../items/ItemMenu';
import { CalcScreen } from './CalcScreen';
import { HallPassRoam } from './HallPassRoam';
import { devourDesk } from './blackHole';

const W = BOWL_W;
const H = BOWL_H;

/** Every bowl color is a theme token, so the bowl has its own night skin. */
const BOWL_PALETTE = {
  o: 'var(--bowl-glass)',
  r: 'var(--bowl-rim)',
  a: 'var(--bowl-air)',
  s: 'var(--bowl-surface)',
  '1': 'var(--bowl-water-1)',
  '2': 'var(--bowl-water-2)',
  '3': 'var(--bowl-water-3)',
  h: 'var(--bowl-glint)',
  g: 'var(--bowl-gravel-1)',
  G: 'var(--bowl-gravel-2)',
  n: 'var(--bowl-gravel-3)',
  N: 'var(--bowl-gravel-4)',
  S: 'var(--bowl-shadow)',
};

/** Generates the bowl pixel by pixel: glass outline, air, banded water, gravel, glint, and a soft shadow. */
function buildBowl(): string[] {
  const inside = insideBowl;
  const shadow = (x: number, y: number) => ((x + 0.5 - 40) / 26) ** 2 + ((y + 0.5 - 56.6) / 1.4) ** 2 <= 1;
  const r = rng(7);
  const rows: string[] = [];
  for (let y = 0; y < H; y++) {
    let row = '';
    for (let x = 0; x < W; x++) {
      if (!inside(x, y)) {
        row += shadow(x, y) ? 'S' : '.';
        continue;
      }
      const edge = !inside(x - 1, y) || !inside(x + 1, y) || !inside(x, y - 1) || !inside(x, y + 1);
      if (edge || y === 8) row += 'o';
      else if (y === 9) row += 'r';
      else if (y < 14) row += 'a';
      else if (y === 14) row += 's';
      else if (y >= 47 - ((x * 7) % 3 === 0 ? 1 : 0)) row += 'gGnN'[Math.floor(r() * 4)];
      else if (y < 26 || (y === 26 && (x + y) % 2 === 0)) row += '1';
      else if (y < 38 || (y === 38 && (x + y) % 2 === 0)) row += '2';
      else row += '3';
    }
    rows.push(row);
  }
  for (let y = 16; y < 34; y++) {
    const x0 = rows[y].search(/[^.S]/);
    if (x0 >= 0) rows[y] = rows[y].slice(0, x0 + 2) + 'h' + rows[y].slice(x0 + 3);
  }
  return rows;
}

const BOWL_ROWS = buildBowl();
/** The water and gravel, pixel for pixel (no glass, rim or air): the part of the bowl that can go dark. */
const WATER_ROWS = BOWL_ROWS.map((r, y) => (y < 14 ? '' : r.replace(/[oS]/g, '.').replace(/[^.]/g, 'w')));
/** Everything inside the glass, the air above the water included: the Big Fish's back fin sticks up out of the water. */
const INSIDE_ROWS = BOWL_ROWS.map((r, y) => (y <= 8 ? '' : r.replace(/[oS]/g, '.').replace(/[^.]/g, 'w')));
const INSIDE_CLIP = pixelRects(INSIDE_ROWS, { w: '#000' }, 0, 0, 'ic');

/**
 * The Screen Light Anglerfish's dark bowl, in the fish's own coordinates: dark
 * everywhere except a stepped circle of light, centred on the fish. It moves
 * with the fish, and the lamp-swing animation (tools.css) holds it over the
 * phone, swinging it across in a few steps when the fish turns around.
 */
const LAMP_AT = { x: 10.5, y: 4 };
const LAMP_RECTS = (() => {
  const rects: JSX.Element[] = [];
  const left = -64;
  const right = 84;
  const push = (x0: number, x1: number, y: number, opacity: number) => {
    if (x1 > x0) rects.push(<rect key={`${x0},${y}`} x={x0} y={y} width={x1 - x0} height={1} fill="#0b0d1a" opacity={opacity} />);
  };
  for (let y = -40; y < 50; y++) {
    const dy = y + 0.5 - LAMP_AT.y;
    const half = (r: number) => (r * r > dy * dy ? Math.round(Math.sqrt(r * r - dy * dy)) : -1);
    const outer = half(16);
    const inner = half(10);
    const c = Math.round(LAMP_AT.x);
    if (outer < 0) {
      push(left, right, y, 0.84);
      continue;
    }
    push(left, c - outer, y, 0.84);
    if (inner < 0) push(c - outer, c + outer, y, 0.5);
    else {
      push(c - outer, c - inner, y, 0.5);
      push(c + inner, c + outer, y, 0.5);
    }
    push(c + outer, right, y, 0.84);
  }
  return rects;
})();

const PLANT_A = ['..p...', '.pP...', '.pP...', '..pP..', '..pP..', '.pP...', '.pP...', '..pP..', '..pP..', '.pP..p', '.pP.pP', '..pPP.', '..pP..', '.pP...', '.pP...', '..pP..'];
const PLANT_B = PLANT_A.map((r, i) => (i < 8 ? '.' + r.slice(0, -1) : r));
const PLANT_PAL = { p: 'var(--bowl-plant-1)', P: 'var(--bowl-plant-2)' };

const CONFETTI = ['#f2c94c', '#e07a5f', '#5c62c4', '#7fae64', '#ee8c95', '#5ad1f0'];

/** The timed effects a fish can have going at once. */
type Effect =
  | 'sink'
  | 'microwave'
  | 'gone'
  | 'charged'
  | 'flip'
  | 'flash'
  | 'turn'
  | 'smoke'
  | 'notes'
  | 'solo'
  | 'record'
  | 'ball'
  | 'rec'
  | 'string'
  | 'ramen'
  | 'boost'
  | 'crash'
  | 'zoom'
  | 'focus'
  | 'honk'
  | 'wiggle'
  | 'lid'
  | 'spin'
  | 'split'
  | 'concert'
  | 'devour';

/** How long the Australian Fish keeps the desk upside down. */
const DOWN_UNDER_MS = 5000;

/** How long each click gimmick lasts (ms), including any time its result stays on screen. */
const CLICK_MS: Record<string, number> = {
  vanish: 4000,
  flip: 700,
  sink: 8000,
  microwave: 11_500,
  flash: 700,
  notes: 1800,
  solo: 11_000,
  record: 5000,
  ball: 4300,
  rec: 9000,
  string: 5000,
  ramen: RAMEN_RUN_MS + 2000,
  turnaway: 2500,
  zoom: 3000,
  focus: 1000,
  honk: 2400,
  wiggle: 1200,
  lid: 3000,
  spin: 2500,
  split: 1600,
  concert: 10_000,
  // How long the Black Hole Fish's offer stays up.
  devour: 6000,
};

/** A little "honk!" in a 3×4 lowercase pixel font, for the School Bus Fish. 17×4, drawn at half size. */
const HONK = [
  ['h..', 'hhh', 'hh.', 'h..', 'h'],
  ['hhh', 'h.h', 'h.h', 'h.h', 'h'],
  ['h.h', 'h.h', 'h.h', 'hh.', '.'],
  ['h.h', 'hhh', 'h.h', 'h.h', 'h'],
].map((letters) => letters.join('.'));
const HONK_PAL = { h: '#2a2932' };

/* The Insomniac Fish's sign, stuck in the sand late at night: a board (scale 1) with "GO TO BED" on it at half size. */
const BED_GLYPHS: Record<string, string[]> = {
  G: ['ttt', 't..', 't.t', 't.t', 'ttt'],
  O: ['ttt', 't.t', 't.t', 't.t', 'ttt'],
  T: ['ttt', '.t.', '.t.', '.t.', '.t.'],
  B: ['tt.', 't.t', 'tt.', 't.t', 'tt.'],
  E: ['ttt', 't..', 'tt.', 't..', 'ttt'],
  D: ['tt.', 't.t', 't.t', 't.t', 'tt.'],
};
const BED_TEXT = [0, 1, 2, 3, 4].map((i) => ['GO', 'TO', 'BED'].map((w) => [...w].map((c) => BED_GLYPHS[c][i]).join('.')).join('...'));
const BED_SIGN = ['KKKKKKKKKKKKKKKKKKK', ...Array(4).fill('KwwwwwwwwwwwwwwwwwK'), 'KKKKKKKKKKKKKKKKKKK', ...Array(3).fill('........pp.........')];
const BED_PAL = { K: '#5a3d22', w: '#d9b27a', p: '#8a6238', t: '#3b2a1a' };
const BED_AT = { x: 41, y: 39 };

/** Whether it's late enough for the sign, checked once a minute (only for a fish that has one). */
function useBedtime(on: boolean) {
  const [late, setLate] = useState(() => on && isBedtime());
  useEffect(() => {
    if (!on) return setLate(false);
    const check = () => setLate(isBedtime());
    check();
    const t = window.setInterval(check, 60_000);
    return () => window.clearInterval(t);
  }, [on]);
  return late;
}

/** Hatsune Mikoi's concert: spotlights (x, colour), glowsticks rising (x, colour, delay in s), notes (x, y, colour). */
const BEAMS: [number, string][] = [
  [22, '#39c5bb'],
  [40, '#f2e14c'],
  [58, '#e85d9e'],
];
const GLOWSTICKS: [number, string, number][] = [
  [14, '#39c5bb', 0],
  [24, '#e85d9e', 0.9],
  [33, '#f2e14c', 0.4],
  [47, '#39c5bb', 1.3],
  [55, '#e85d9e', 0.2],
  [64, '#39c5bb', 1.7],
];
const CONCERT_NOTES: [number, number, string][] = [
  [16, 24, '#39c5bb'],
  [30, 18, '#e85d9e'],
  [50, 20, '#39c5bb'],
  [62, 26, '#e85d9e'],
];

/** What a new Hydra bowl says as it shows up. */
const HEAD_LINES = ['you cut one off. this happens.', 'hi again', "we're not going anywhere", 'two for one'];

const NOTE = ['.KK', '.K.', '.K.', 'KK.', 'KK.'];
const NOTE_PAL = { K: '#2a2932' };
const SMOKE = [
  [11, 2],
  [13, 0],
  [9, -1],
  [14, -3],
  [11, -4],
];
const RECORD = ['..KKK..', '.KKgKK.', 'KKKKKgK', 'KgKrKKK', 'KKKKKgK', '.KgKKK.', '..KKK..'];
const RECORD_PAL = { K: '#2a2932', g: '#6b6878', r: '#e07a5f' };
/** Where the conspiracy string goes when there isn't enough decor in the bowl to connect. */
const SPARE_PINS = [
  [18, 40],
  [34, 18],
  [46, 42],
  [61, 22],
  [26, 28],
  [54, 33],
];

/** m:ss.cc, for the speedrun timer. */
const runTime = (ms: number) => `${Math.floor(ms / 60000)}:${String(Math.floor((ms / 1000) % 60)).padStart(2, '0')}.${String(Math.floor((ms % 1000) / 10)).padStart(2, '0')}`;

/**
 * A frameless fishbowl that sits on the desk. Right-click (or long-press, or
 * the menu key) opens the tank options. Idle motion stays inside the bowl
 * and stops for reduced motion. Fish with a gimmick (`behavior` in
 * data/fish.tsx) swim, look and react their own way; the timed parts of a
 * gimmick only run after a click or a feed.
 */
export function FishbowlTool({ winId }: { winId: string }) {
  const owned = useWorkspace((s) => s.progress.fishOwned);
  const selected = useWorkspace((s) => s.progress.fishSelected);
  const decorOwned = useWorkspace((s) => s.progress.decorOwned);
  const decorShown = useWorkspace((s) => s.progress.decorShown);
  const foods = useWorkspace((s) => s.progress.foods);
  const toggleDecor = useWorkspace((s) => s.toggleDecor);
  const openWindow = useWorkspace((s) => s.openWindow);
  const setBackpack = useUI((s) => s.setBackpack);
  const selectFish = useWorkspace((s) => s.selectFish);
  const [beat, setBeat] = useState(0);
  const [said, setSaid] = useState('');
  const [hop, setHop] = useState(true);
  const [food, setFood] = useState<{ at: number; color: string; to?: { x: number; y: number } } | null>(null);
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null);
  const press = useRef<{ t: number; x: number; y: number } | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const pathRef = useRef<SVGGElement>(null);
  const clicks = useRef(0);
  // The gimmicks' timed effects, each running "until" a time (the speedrun has a start and end).
  const [now, setNow] = useState(() => Date.now());
  const [run, setRun] = useState<{ start: number; end: number } | null>(null);
  const [fx, setFx] = useState<Partial<Record<Effect, number>>>({});
  const [smudges, setSmudges] = useState<{ x: number; y: number }[]>([]);
  // Schrödinger's fish is in the bowl or it isn't, decided each time you look.
  const [here, setHere] = useState(() => Math.random() < 0.5);
  // The Graphing Calculator Fish's game is open, and the Hall Pass Fish is out on the desk.
  const [calc, setCalc] = useState(false);
  const [roaming, setRoaming] = useState(false);
  const [roamTry, setRoamTry] = useState(0);
  const roamed = useRef(false);
  // The bowl starts empty; fish arrive from da Ship.
  const fish = owned.includes(selected) ? FISH_BY_ID[selected] : owned.length ? FISH_BY_ID[owned[0]] : undefined;
  const b = fish?.behavior ?? {};
  const [jump, setJump] = useState(() => jumpSpot(Math.random));
  const uid = winId.replace(/[^a-z0-9]/gi, '');

  const bowl = useMemo(() => pixelRects(BOWL_ROWS, BOWL_PALETTE, 0, 0, 'bowl'), []);
  const waterClip = useMemo(() => pixelRects(WATER_ROWS, { w: '#000' }, 0, 0, 'wc'), []);
  // The Thrift Fish's outfit: the current one, moved on one for each click since it last changed
  // (a new fish or its next change starts over). It changes by itself every two minutes, in a puff of smoke.
  const slot = useOutfitSlot(!!b.outfits);
  const [restyle, setRestyle] = useState({ key: '', tries: 0 });
  const restyleKey = `${fish?.id}:${slot}`;
  const tries = restyle.key === restyleKey ? restyle.tries : 0;
  const worn = useMemo(() => (fish ? wornFish(fish, new Date(), tries) : undefined), [fish, slot, tries]);
  const lastSlot = useRef(slot);
  useEffect(() => {
    if (slot === lastSlot.current) return;
    lastSlot.current = slot;
    if (b.outfits) start('smoke', 1600);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when the outfit changes
  }, [slot]);
  const layers = useMemo(() => (worn ? fishLayers(worn) : null), [worn]);
  // The Fractal Fish's zoom: the same fish with its ring colours shifted one more step outward each frame.
  const zoomFrames = useMemo(() => (worn?.behavior?.click === 'zoom' ? RINGS.map((_, s) => fishLayers({ ...worn, palette: zoomPalette(worn.palette, s) })) : null), [worn]);
  // The Crockpot Fish with its lid up.
  const lidLayers = useMemo(() => (worn?.behavior?.click === 'lid' ? fishLayers(worn, { shape: 'crockpotOpen' }) : null), [worn]);
  // A bowl the Hydra Fish grew (store.ts growHeads).
  const head = useWorkspace((s) => !!s.windows[winId]?.data.head);
  const bedtime = useBedtime(!!b.bedtime);
  const closeMenu = useCallback(() => setMenu(null), []);

  // A different fish starts with a clean slate.
  useEffect(() => {
    clicks.current = 0;
    setBeat(0);
    setRun(null);
    setFx({});
    setSmudges([]);
    setHere(Math.random() < 0.5);
    setCalc(false);
    setRoaming(false);
    roamed.current = false;
  }, [fish?.id]);

  // The Hall Pass Fish leaves now and then: the first time soon after it's put in, then every minute or two.
  // Not while the bowl is tucked away or the tab is hidden (it waits for the next chance), and never with reduced motion.
  useEffect(() => {
    if (!b.roam || roaming || reducedMotion()) return;
    const wait = (roamed.current ? 60 + Math.random() * 60 : 20 + Math.random() * 20) * 1000;
    const t = setTimeout(() => {
      const r = rootRef.current?.getBoundingClientRect();
      if (document.visibilityState === 'visible' && r && r.width > 40) setRoaming(true);
      else setRoamTry((n) => n + 1);
    }, wait);
    return () => clearTimeout(t);
  }, [b.roam, roaming, roamTry]);

  // A new Hydra bowl says hi as it shows up.
  useEffect(() => {
    if (!head || !b.hydra) return;
    const t = setTimeout(() => say(HEAD_LINES[Math.floor(Math.random() * HEAD_LINES.length)], true), 500);
    return () => clearTimeout(t);
    // Once, when the bowl appears.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (b.look !== 'maybe') return;
    const look = () => document.visibilityState === 'visible' && setHere(Math.random() < 0.5);
    document.addEventListener('visibilitychange', look);
    return () => document.removeEventListener('visibilitychange', look);
  }, [b.look]);

  // The art kid leaves charcoal on the glass wherever it has been.
  useEffect(() => {
    if (!b.smudge) return;
    const t = setInterval(() => {
      const el = pathRef.current;
      if (!el) return;
      const m = new DOMMatrixReadOnly(getComputedStyle(el).transform);
      const spot = { x: Math.round(m.e + 3 + Math.random() * 14), y: Math.round(m.f + 4 + Math.random() * 8) };
      setSmudges((list) => [...list, spot].slice(-14));
    }, 5000);
    return () => clearInterval(t);
  }, [b.smudge]);

  const tickerMs = b.ticker ? said.length * 110 + 1800 : 0;
  useEffect(() => {
    if (!beat) return;
    const t = setTimeout(() => setBeat(0), Math.max(3200, tickerMs));
    return () => clearTimeout(t);
  }, [beat, tickerMs]);

  useEffect(() => {
    if (!food) return;
    const t = setTimeout(() => setFood(null), 3400);
    return () => clearTimeout(t);
  }, [food]);

  // An electron-ish fish turns up somewhere new every couple of seconds.
  useEffect(() => {
    if (b.swim !== 'jump' || reducedMotion()) return;
    const t = setInterval(() => setJump(jumpSpot(Math.random)), 2200);
    return () => clearInterval(t);
  }, [b.swim]);

  // Keep time while something timed is going on, faster while a timer is ticking fast on screen.
  const on = (k: Effect) => now < (fx[k] ?? 0);
  const showingRun = !!run && now < run.end + 2500;
  const fast = showingRun || on('ramen') || on('zoom');
  const busy = fast || Object.values(fx).some((t) => t > now);
  useEffect(() => {
    if (!busy) return;
    const t = setInterval(() => setNow(Date.now()), fast ? 50 : 400);
    return () => clearInterval(t);
  }, [busy, fast]);

  const charged = on('charged');
  const boosted = on('boost');
  const crashed = !boosted && on('crash');
  const cycle = (fish ? swimMs(fish, charged) : 20_000) / (boosted ? 3 : 1);
  const sunk = on('sink') || crashed;
  const microwaving = on('microwave');
  const gone = on('gone');
  const flipping = on('flip');
  const flashing = on('flash');
  const turned = on('turn');
  const absent = b.look === 'maybe' && !here;

  /** Starts a timed effect for ms from now. */
  const start = (k: Effect, ms: number) => {
    const t = Date.now();
    setNow(t);
    setFx((f) => ({ ...f, [k]: t + ms }));
  };

  const openMenuAtCenter = () => {
    const r = rootRef.current?.getBoundingClientRect();
    if (r) setMenu({ x: r.left + r.width / 2, y: r.top + r.height / 2 });
  };

  const say = (text: string, wiggle: boolean) => {
    setSaid(text);
    setHop(wiggle);
    setBeat(Date.now());
  };

  const startRun = (t: number) => {
    const elapsed = Number(pathRef.current?.getAnimations?.()[0]?.currentTime ?? 0);
    setRun({ start: t, end: t + (reducedMotion() ? 4210 : msToWall(elapsed, cycle)) });
  };

  const sayHi = () => {
    if (!fish) return;
    if (absent) return say(fish.quip, false);
    if (b.look === 'maybe') return say('oh. you looked.', false);
    if (roaming) return say('back in 5', false);
    if (b.click === 'snake') setCalc(true);
    const click = b.click;
    const len = CLICK_MS[click ?? ''];
    if (click && len) start(click === 'vanish' ? 'gone' : click === 'turnaway' ? 'turn' : (click as Effect), len);
    if (click === 'speedrun') startRun(Date.now());
    // The Australian Fish: now you're the one upside down.
    if (click === 'downunder') useUI.getState().flipScreen(DOWN_UNDER_MS);
    // Lifting the crockpot's lid lets a puff of steam out.
    if (click === 'lid') start('smoke', 2200);
    // The Thrift Fish ducks behind a puff of smoke and comes out in its next outfit.
    if (click === 'restyle') {
      setRestyle({ key: restyleKey, tries: tries + 1 });
      start('smoke', 1600);
    }
    const line = quipFor(fish, clicks.current++);
    // Instant ramen: the timer runs (badly) first, then it talks.
    if (click === 'ramen') setTimeout(() => say(line, true), RAMEN_RUN_MS);
    else say(line, click !== 'still' && click !== 'flip' && click !== 'turnaway');
  };

  const feed = (foodId: string) => {
    // A black hole pulls the flakes in, toward wherever it is right now.
    const m = b.feed?.pull && pathRef.current ? new DOMMatrixReadOnly(getComputedStyle(pathRef.current).transform) : null;
    setFood({ at: Date.now(), color: FOOD_BY_ID[foodId]?.color ?? '#c98a5a', to: m ? { x: m.e + 10, y: m.f + 7 } : undefined });
    if (!fish || absent) return;
    const r = feedReaction(fish, foodId);
    const fave = b.feed?.fave;
    if (r.eats && fave?.food === foodId) {
      setTimeout(() => {
        start('flip', CLICK_MS.flip);
        say(fave.line, false);
      }, 900);
      return;
    }
    if (r.eats && b.feed?.charge) start('charged', b.feed.charge * 1000);
    if (r.eats && b.feed?.smoke) setTimeout(() => start('smoke', 2200), 700);
    if (r.eats && b.feed?.boost === foodId) {
      start('boost', BOOST_MS);
      start('crash', BOOST_MS + CRASH_MS);
      setTimeout(() => say("LET'S GOOO", true), 900);
      return;
    }
    if (r.says) setTimeout(() => say(r.says!, false), 900);
    else if (r.eats) setTimeout(() => say(quipFor(fish, clicks.current), true), 900);
  };

  // An energy drink wears off all at once.
  const crashAt = fx.boost ?? 0;
  useEffect(() => {
    const wait = crashAt - Date.now();
    if (wait <= 0) return;
    const t = setTimeout(() => say('i need a nap', false), wait);
    return () => clearTimeout(t);
  }, [crashAt]);

  const goFishing = () => {
    openWindow('tripOnDaShip');
    setBackpack(false);
  };

  const cancelPress = () => {
    if (press.current) window.clearTimeout(press.current.t);
    press.current = null;
  };

  const pathClass = [
    'bowl-fish-path',
    b.swim ? `swim-${b.swim}` : '',
    beat && hop ? 'is-beat' : '',
    sunk || microwaving || turned || calc ? 'is-paused' : '',
  ].join(' ');
  const pathStyle = { '--swim': `${cycle}ms`, ...(b.swim === 'jump' ? { transform: `translate(${jump.x}px, ${jump.y}px)` } : {}) } as CSSProperties;
  const flipClass = ['bowl-fish-flip', microwaving ? 'is-turntable' : sunk ? 'is-paused' : b.swim === 'hover' ? 'is-rumble' : ''].join(' ');
  // The 4D Fish turns around its own way (through the fourth dimension), so it never flips. Hovering ones rumble instead (is-rumble).
  const flipStyle = b.swim === 'jump' ? { animation: 'none', transform: jump.flip ? 'scaleX(-1)' : 'none' } : fish?.shape === 'fourd' ? { animation: 'none' } : undefined;
  // The string connects whatever decor is in the bowl (it's all connected), by way of a few spots in the water.
  const pins = decorShown
    .map((id) => DECOR_BY_ID[id])
    .filter(Boolean)
    .flatMap((dd, i) => [[dd.x + Math.floor(dd.rows[0].length / 2), dd.y + 1], SPARE_PINS[(i * 2 + 1) % SPARE_PINS.length]]);
  if (pins.length < 4) pins.push(...SPARE_PINS.slice(0, 6 - pins.length));
  const sinkClass = [
    'bowl-fish-sink',
    b.look === 'rgb' ? 'look-rgb' : '',
    b.look === 'vibrate' && !crashed ? (boosted ? 'look-vibrate is-boost' : 'look-vibrate') : '',
    b.look === 'blurry' && !on('focus') ? 'look-shaky' : '',
    b.look === 'void' ? 'look-void' : '',
    on('honk') ? 'is-honk' : '',
    on('concert') ? 'is-concert' : '',
  ].join(' ');
  const blurred = b.look === 'blurry' && !on('focus');
  // Diving into the Fractal Fish: a new ring colour comes out of the middle every 120 ms (none of it with reduced motion).
  const zoomStep = on('zoom') && !reducedMotion() ? Math.floor((now - ((fx.zoom ?? 0) - CLICK_MS.zoom)) / 120) : 0;
  const shown = zoomFrames && zoomStep ? zoomFrames[zoomStep % zoomFrames.length] : lidLayers && on('lid') ? lidLayers : layers;
  const art =
    fish?.shape === 'fourd' ? (
      <FourDSpin palette={fish.palette} speed={on('spin') ? 5 : 1} />
    ) : fish?.shape === 'blackhole' ? (
      <BlackHoleSpin palette={fish.palette} speed={on('devour') ? 4 : 1} />
    ) : (
      shown && (
        <>
          <g>{shown.body}</g>
          <g className="fish-tail-a">{shown.tailA}</g>
          <g className="fish-tail-b">{shown.tailB}</g>
          <g className="fish-blink">{shown.blink}</g>
        </>
      )
    );
  const hitClass = [
    'bowl-fish-hit',
    b.look === 'ghost' ? 'look-ghost' : '',
    b.look === 'sway' ? 'look-sway' : '',
    b.look === 'flicker' && !charged ? 'look-flicker' : '',
    crashed ? 'is-crashed' : '',
    gone ? 'is-gone' : '',
    flipping ? 'is-flip' : '',
    turned ? 'is-turned' : '',
  ].join(' ');
  const bars = b.feed?.charge ? batteryBars(fx.charged ?? 0, now, b.feed.charge * 1000) : 0;

  let hud: string | null = null;
  const microwaveEnd = (fx.microwave ?? 0) - 1500;
  const ramenEnd = (fx.ramen ?? 0) - 2000;
  if (showingRun && run) hud = now >= run.end ? `PB ${runTime(run.end - run.start)}` : runTime(now - run.start);
  else if (microwaving) hud = now < microwaveEnd ? `0:${String(Math.ceil((microwaveEnd - now) / 1000)).padStart(2, '0')}` : 'BEEP BEEP';
  else if (on('ramen')) hud = clock(ramenLeft(now, ramenEnd));
  else if (on('rec')) hud = `● REC ${clock(Math.floor((now - (fx.rec! - CLICK_MS.rec)) / 1000))}`;
  else if (on('concert')) hud = '● LIVE';

  return (
    <div
      ref={rootRef}
      className="bowl-object"
      tabIndex={0}
      title="Right-click to switch fish"
      aria-label={`${fish ? `${fish.name} in a fishbowl${b.look === 'maybe' ? ', maybe' : ''}` : 'An empty fishbowl'}. Enter says hi; the menu key or Shift+F10 opens tank options; arrow keys move it.`}
      onContextMenu={(e) => {
        e.preventDefault();
        setMenu({ x: e.clientX, y: e.clientY });
      }}
      onKeyDown={(e) => {
        if (e.key === 'ContextMenu' || (e.shiftKey && e.key === 'F10')) {
          e.preventDefault();
          openMenuAtCenter();
        } else if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          sayHi();
        }
      }}
      onPointerDown={(e) => {
        // Long-press opens the menu on touch screens.
        if (e.pointerType !== 'touch') return;
        const { clientX: x, clientY: y } = e;
        press.current = { x, y, t: window.setTimeout(() => setMenu({ x, y }), 550) };
      }}
      onPointerMove={(e) => {
        if (press.current && Math.hypot(e.clientX - press.current.x, e.clientY - press.current.y) > 6) cancelPress();
      }}
      onPointerUp={cancelPress}
      onPointerCancel={cancelPress}
    >
      <svg viewBox={`0 0 ${W} ${H}`} shapeRendering="crispEdges" className="pixel bowl-svg" aria-hidden="true">
        <defs>
          <clipPath id={`water-${uid}`}>
            {waterClip}
          </clipPath>
          <clipPath id={`inside-${uid}`}>{INSIDE_CLIP}</clipPath>
          <filter id={`neon-${uid}`} x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur in="SourceAlpha" stdDeviation="0.9" result="blur" />
            <feFlood floodColor="#ff6a3d" />
            <feComposite in2="blur" operator="in" result="glow" />
            <feMerge>
              <feMergeNode in="glow" />
              <feMergeNode in="glow" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
          <filter id={`blur-${uid}`} x="-30%" y="-30%" width="160%" height="160%">
            <feGaussianBlur stdDeviation="0.7" />
          </filter>
        </defs>
        {bowl}
        <g className="plant-a">{pixelRects(PLANT_A, PLANT_PAL, 14, 31, 'pa')}</g>
        <g className="plant-b">{pixelRects(PLANT_B, PLANT_PAL, 14, 31, 'pb')}</g>
        <g className="plant-a">{pixelRects(PLANT_A.slice(6), PLANT_PAL, 63, 37, 'qa')}</g>
        <g className="plant-b">{pixelRects(PLANT_B.slice(6), PLANT_PAL, 63, 37, 'qb')}</g>
        {decorShown.map((id) => {
          const dd = DECOR_BY_ID[id];
          return dd ? <g key={id}>{pixelRects(dd.rows, dd.palette, dd.x, dd.y, id)}</g> : null;
        })}
        {bedtime && (
          <g className="bowl-bedtime" pointerEvents="none">
            {pixelRects(BED_SIGN, BED_PAL, BED_AT.x, BED_AT.y, 'bed')}
            <g transform={`translate(${BED_AT.x + 1.75} ${BED_AT.y + 1.75}) scale(0.5)`}>{pixelRects(BED_TEXT, BED_PAL, 0, 0, 'bedt')}</g>
          </g>
        )}
        <rect className="bubble b1" x="56" y="40" width="1" height="1" fill="#fff" />
        <rect className="bubble b2" x="58" y="42" width="1" height="1" fill="#fff" />
        <rect className="bubble b3" x="24" y="43" width="1" height="1" fill="#fff" />
        {food && (
          <g className={`food-flakes ${food.to ? 'is-pull' : ''}`} key={`food-${food.at}`}>
            {[28, 34, 39, 45, 50].map((x, i) => (
              <rect
                key={x}
                x={x}
                y={11}
                width="1"
                height="1"
                fill={food.color}
                style={{ animationDelay: `${i * 0.12}s`, ...(food.to ? { '--dx': `${food.to.x - x}px`, '--dy': `${food.to.y - 11}px` } : {}) } as CSSProperties}
              />
            ))}
          </g>
        )}
        {on('string') && (
          <g className="bowl-string" key={`string-${fx.string}`} pointerEvents="none">
            <polyline points={pins.map((p) => p.join(',')).join(' ')} fill="none" stroke="#d64545" strokeWidth={0.6} pathLength={1} />
            {pins.map(([x, y]) => (
              <rect key={`${x}-${y}`} x={x} y={y} width={1} height={1} fill="#f2c94c" />
            ))}
          </g>
        )}
        {on('record') && (
          <g className="bowl-record" key={`record-${fx.record}`}>
            {pixelRects(RECORD, RECORD_PAL, 58, 17, 'vinyl')}
          </g>
        )}
        {b.swim === 'jump' && layers && <ProbabilityCloud x={jump.x + 10} y={jump.y + 7} />}
        {/* A fish that brings its own light: the water goes dark except around its phone.
            Same swim and turn as the fish, started in the same render, so they never drift apart.
            Drawn under the fish, which is lit by its own screen. */}
        {b.look === 'lamp' && layers && (
          <g key={`lamp-${fish?.id}`} clipPath={`url(#water-${uid})`} className={`bowl-dark ${flashing ? 'is-flash' : ''}`} pointerEvents="none">
            <g className={pathClass.replace('is-beat', '')} style={pathStyle}>
              <g className={`bowl-lamp-swing ${sunk || microwaving ? 'is-paused' : ''}`}>{LAMP_RECTS}</g>
            </g>
          </g>
        )}
        {/* Hatsune Mikoi's concert: the house lights go down, spotlights sweep, glowsticks and notes go up. Under the fish, which is the show. */}
        {on('concert') && (
          <g key={`concert-${fx.concert}`} clipPath={`url(#water-${uid})`} className="bowl-concert" pointerEvents="none">
            <rect x={0} y={14} width={W} height={H - 14} fill="#0b0d1a" opacity={0.8} />
            {BEAMS.map(([x, c], i) => (
              <polygon key={i} className={`bowl-beam beam-${i}`} points={`${x},14 ${x - 9},50 ${x + 9},50`} fill={c} opacity={0.28} style={{ transformOrigin: `${x}px 14px` }} />
            ))}
            {GLOWSTICKS.map(([x, c, d]) => (
              <rect key={x} className="bowl-glowstick" x={x} y={44} width={1} height={3} fill={c} style={{ animationDelay: `${d}s` }} />
            ))}
            {CONCERT_NOTES.map(([x, y, c], i) => (
              <g key={x} className="bowl-concert-note" style={{ animationDelay: `${i * 0.45}s` }}>
                {pixelRects(NOTE, { K: c }, x, y, `cn${i}`)}
              </g>
            ))}
          </g>
        )}
        {/* Nobody home (maybe): the empty water still answers. */}
        {absent && <rect className="bowl-lid" x={8} y={15} width={64} height={31} fill="transparent" onClick={sayHi} />}
        {/* The Big Fish fills the bowl, pressed into the glass all round, and doesn't swim: it can't. */}
        {layers && !absent && b.big && (
          <g key={`big-${fish?.id}`} clipPath={`url(#inside-${uid})`}>
            <g className={`bowl-big ${on('wiggle') ? 'is-wiggle' : ''}`}>
              <g className={hitClass} onClick={sayHi}>
                <rect x={3} y={10} width={74} height={40} fill="transparent" />
                <BigFishArt palette={worn?.palette ?? fish!.palette} />
              </g>
            </g>
          </g>
        )}
        {layers && !absent && !roaming && !b.big && (
          // Keyed by fish: a new fish starts its swim fresh, in step with its light (below).
          <g key={`fish-${fish?.id}`} ref={pathRef} className={pathClass} style={pathStyle}>
            <g className={sinkClass} style={{ transform: sunk ? 'translateY(12px)' : undefined }}>
              <g className={flipClass} style={flipStyle}>
                {/* The Hydra Fish, clicked: two more of it pop out for a moment and fold back in. */}
                {on('split') && (
                  <g className="bowl-split" key={`split-${fx.split}`} pointerEvents="none">
                    <g className="split-up">{art}</g>
                    <g className="split-down">{art}</g>
                  </g>
                )}
                <g className={hitClass} onClick={sayHi}>
                  <rect width="20" height="15" fill="transparent" />
                  <g filter={b.look === 'neon' ? `url(#neon-${uid})` : blurred ? `url(#blur-${uid})` : undefined}>
                    {/* The Australian Fish swims belly up: from where it's from, that's the right way. */}
                    {b.look === 'upsidedown' ? <g transform="matrix(1 0 0 -1 0 15)">{art}</g> : art}
                  </g>
                </g>
              </g>
            </g>
            {flipping && (
              <g className="bowl-confetti" key={`flip-${fx.flip}`}>
                {CONFETTI.concat(CONFETTI).map((c, i) => {
                  const a = (i / 12) * Math.PI * 2;
                  return <rect key={i} x={10} y={5} width="1" height="1" fill={c} style={{ '--dx': `${Math.round(Math.cos(a) * 11)}px`, '--dy': `${Math.round(Math.sin(a) * 8)}px` } as CSSProperties} />;
                })}
              </g>
            )}
            {on('honk') && (
              <g key={`honk-${fx.honk}`} transform="translate(6 -0.5) scale(0.5)">
                <g className="bowl-honk">{pixelRects(HONK, HONK_PAL, 0, 0, 'honk')}</g>
              </g>
            )}
            {/* Its battery floats over its head, like a status bar in a game. */}
            {bars > 0 && (
              <g className="bowl-battery" transform="translate(5 -7)">
                <rect width={9} height={5} fill="#2a2932" />
                <rect x={9} y={1} width={1} height={3} fill="#2a2932" />
                <rect x={1} y={1} width={7} height={3} fill="#f4f1ea" />
                {Array.from({ length: bars }, (_, i) => (
                  <rect key={i} x={1 + i * 2} y={1} width={1} height={3} fill={bars === 1 ? '#d64545' : '#4caf6a'} />
                ))}
              </g>
            )}
            {(on('notes') || on('solo')) && (
              <g className={`bowl-notes ${on('solo') ? 'is-solo' : ''}`} key={`notes-${fx.solo ?? fx.notes}`}>
                {[0, 1, 2].map((i) => (
                  <g key={i} style={{ animationDelay: `${i * 0.35}s` }}>
                    {pixelRects(NOTE, NOTE_PAL, 12 + i * 3, -3 - (i % 2), `note${i}`)}
                  </g>
                ))}
              </g>
            )}
            {on('smoke') && (
              <g className="bowl-smoke" key={`smoke-${fx.smoke}`}>
                {SMOKE.map(([x, y], i) => (
                  <rect key={i} x={x} y={y} width={2} height={2} fill="#c9c6d6" style={{ animationDelay: `${i * 0.15}s` }} />
                ))}
              </g>
            )}
          </g>
        )}
        {on('ball') && <rect className="bowl-ball" key={`ball-${fx.ball}`} width={2} height={2} fill="#e6e25a" />}
        {smudges.length > 0 && (
          <g clipPath={`url(#water-${uid})`} pointerEvents="none">
            {smudges.map((m, i) => (
              // Older smudges have faded more.
              <rect key={i} x={m.x} y={m.y} width={2} height={1} fill="#3a3640" opacity={0.08 + (0.3 * (i + 1)) / smudges.length} />
            ))}
          </g>
        )}
      </svg>
      {hud && <div className="bowl-hud">{hud}</div>}
      {roaming && fish && (
        <>
          <div className="bowl-note" aria-hidden="true">
            back in 5
          </div>
          <HallPassRoam
            fish={fish}
            bowl={rootRef.current!}
            onBack={(caught) => {
              roamed.current = true;
              setRoaming(false);
              say(caught ? 'ok ok ok I was right there' : fish.quip, true);
            }}
          />
        </>
      )}
      {calc && <CalcScreen keysFrom={rootRef} onClose={() => setCalc(false)} />}
      {/* The Black Hole Fish, clicked: it offers to eat the desk, and asks twice (like Close every window, with an Undo after). */}
      {on('devour') && (
        <div className="bowl-devour">
          <ArmedButton label="Let it eat the desk" icon={null} onConfirm={() => rootRef.current && devourDesk(rootRef.current)} />
        </div>
      )}
      {beat > 0 && fish && (
        <p className={`bowl-quip ${b.ticker ? 'is-ticker' : ''}`} role="status">
          {b.ticker ? <span style={{ animationDuration: `${tickerMs}ms` }}>{said}</span> : said}
        </p>
      )}

      {menu && (
        <ContextMenu x={menu.x} y={menu.y} label="Fish tank options" onClose={closeMenu} className="ctx-bowl">
          {fish && worn ? (
            <div className="ctx-head">
              <FishSprite fish={worn} scale={2} dressed />
              <div>
                <div className="ctx-head-name">{fish.name}</div>
                <div className="ctx-head-meta">
                  <span className="rarity-dot" style={{ background: RARITY[fish.rarity].color }} /> {RARITY[fish.rarity].label}
                </div>
                <div className="ctx-head-desc">{fish.description}</div>
              </div>
            </div>
          ) : (
            <div className="ctx-head">
              <div>
                <div className="ctx-head-name">An empty bowl</div>
                <div className="ctx-head-desc">Fish come from Trip on da Ship. Tickets cost tokens; tokens come from practice.</div>
              </div>
            </div>
          )}
          <MenuChips label="Things to do">
            {fish && <MenuChip onSelect={() => (sayHi(), closeMenu())}>Say hi</MenuChip>}
            {foods.map((f) => (
              <MenuChip key={f} onSelect={() => (feed(f), closeMenu())} title={`Feed ${FOOD_BY_ID[f]?.name.toLowerCase() ?? f}`}>
                Feed{foods.length > 1 ? ` ${(FOOD_BY_ID[f]?.name ?? f).replace(/^fish /i, '').toLowerCase()}` : ''}
              </MenuChip>
            ))}
            <MenuChip icon={<PixelIcon name="boat" size={16} />} onSelect={() => (goFishing(), closeMenu())} title="Go fishing on da Ship">
              Fishing
            </MenuChip>
          </MenuChips>
          {owned.length > 0 && (
            <>
              <MenuSeparator />
              <MenuLabel>
                Fish · {owned.length} of {visibleFish(owned).length}
              </MenuLabel>
              <FishPicker owned={owned} current={fish} onPick={(id) => (selectFish(id, winId), closeMenu())} />
            </>
          )}
          {decorOwned.length > 0 && (
            <>
              <MenuLabel>Decor</MenuLabel>
              <MenuChips label="Decor">
                {DECOR.filter((dd) => decorOwned.includes(dd.id)).map((dd) => (
                  <MenuChip key={dd.id} kind="menuitemcheckbox" checked={decorShown.includes(dd.id)} onSelect={() => toggleDecor(dd.id)}>
                    {dd.name}
                  </MenuChip>
                ))}
              </MenuChips>
            </>
          )}
          <ItemMenuFooter winId={winId} onClose={closeMenu} />
        </ContextMenu>
      )}
    </div>
  );
}

/** Faint dots where a jumping fish might turn up (it's never quite where you look). */
function ProbabilityCloud({ x, y }: { x: number; y: number }) {
  const r = rng(x * 97 + y);
  return (
    <g className="bowl-cloud" aria-hidden="true">
      {Array.from({ length: 14 }, (_, i) => (
        <rect key={i} x={Math.round(x + (r() - 0.5) * 26)} y={Math.round(y + (r() - 0.5) * 14)} width="1" height="1" fill="#ffffff" opacity={0.35 + r() * 0.3} />
      ))}
    </g>
  );
}

const GROUPS: { key: string; label: string; has: (f: FishDef) => boolean }[] = [
  { key: 'day', label: 'Day', has: (f) => !f.secret && f.time === 'day' },
  { key: 'night', label: 'Night', has: (f) => !f.secret && f.time === 'night' },
  { key: 'any', label: 'Any time', has: (f) => !f.secret && !f.season && f.time === 'any' },
  { key: 'seasonal', label: 'Seasonal', has: (f) => !!f.season },
  { key: 'found', label: 'Found', has: (f) => !!f.secret },
];

/**
 * Choosing a fish for the bowl: grouped like the catch log, big enough to
 * tell apart, scrolling once the collection is long, with a search box and
 * a line naming whichever fish is pointed at.
 */
function FishPicker({ owned, current, onPick }: { owned: string[]; current?: FishDef; onPick: (id: string) => void }) {
  const [query, setQuery] = useState('');
  const [pointed, setPointed] = useState<FishDef | null>(null);
  const mine = byRarity(FISH.filter((f) => owned.includes(f.id)));
  const q = query.trim().toLowerCase();
  const shown = q ? mine.filter((f) => f.name.toLowerCase().includes(q)) : mine;
  const info = pointed ?? current;
  return (
    <div className="ctx-fish">
      {mine.length > 12 && (
        <input
          className="field ctx-fish-search"
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Find a fish"
          aria-label="Find a fish"
          onKeyDown={(e) => e.key === 'Enter' && shown.length === 1 && onPick(shown[0].id)}
        />
      )}
      <div className="ctx-fish-scroll" onMouseLeave={() => setPointed(null)}>
        {GROUPS.map((g) => {
          const list = shown.filter(g.has);
          if (!list.length) return null;
          return (
            <div key={g.key} className="ctx-fish-group">
              <div className="ctx-fish-group-name">{g.label}</div>
              <div className="ctx-fish-grid" role="group" aria-label={`${g.label} fish`}>
                {list.map((f) => (
                  <MenuChip key={f.id} kind="menuitemradio" checked={f.id === current?.id} title={f.name} icon={<FishSprite fish={f} scale={2} />} onSelect={() => onPick(f.id)} onHover={() => setPointed(f)} />
                ))}
              </div>
            </div>
          );
        })}
        {!shown.length && <p className="ctx-fish-empty">No fish by that name yet.</p>}
      </div>
      {info && (
        <div className="ctx-fish-info" aria-hidden="true">
          <span className="rarity-dot" style={{ background: RARITY[info.rarity].color }} />
          <span className="ctx-fish-info-name">{info.name}</span>
          {info.id === current?.id && <span className="muted">in the bowl</span>}
        </div>
      )}
    </div>
  );
}
