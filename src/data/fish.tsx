import { pixelRects, silhouette, stamp, type Palette } from './pixel';

/**
 * Every fish that can be caught on da Ship. Placeholder pixel art; entries
 * marked `placeholder` are stand-ins until the real roster (and jokes) exist.
 */
export type Accessory = 'tote' | 'fringe' | 'vest' | 'monocle' | 'cap';
export type Rarity = 'common' | 'uncommon' | 'rare' | 'legendary';
export type FishTime = 'day' | 'night' | 'any';

export interface FishDef {
  id: string;
  name: string;
  description: string;
  quip: string;
  rarity: Rarity;
  /** When this fish bites on da Ship. */
  time: FishTime;
  palette: Palette;
  accessory?: Accessory;
  /** Catching it for the first time unlocks these (ids from data/decor). */
  unlocks?: { food?: string[]; decor?: string[] };
  placeholder?: boolean;
  /** Never bites on da Ship, and stays out of every list until it's owned: found another way. */
  secret?: true;
  /** A body other than the usual one. */
  shape?: 'squished';
}

const OUTLINE = '#2a2932';
const EYE = { w: '#ffffff', e: '#1c1b22', K: OUTLINE };
const PLACEHOLDER = 'Placeholder fish. A real one with a real joke goes here.';

export const FISH: FishDef[] = [
  // ── Day ──
  {
    id: 'performative',
    name: 'Performative Male Fish',
    description: 'Reads in public. Has opinions about tote bags. Drinks matcha he does not enjoy.',
    quip: 'currently reading bell hooks',
    rarity: 'common',
    time: 'day',
    palette: { ...EYE, o: '#8cc29c', b: '#cbe7d2', f: '#5b9a6f', T: '#f2e9d2', t: '#c9b98f', s: '#7c6f55' },
    accessory: 'tote',
    unlocks: { food: ['matcha'], decor: ['books'] },
  },
  {
    id: 'guppy',
    name: 'Freshman Guppy',
    description: 'Bought an elevator pass from a senior. There is no elevator.',
    quip: 'it was five dollars',
    rarity: 'common',
    time: 'day',
    palette: { ...EYE, o: '#f2b45c', b: '#fbe0b0', f: '#d18a2e' },
  },
  {
    id: 'financebro',
    name: 'Finance Bro Fish',
    description: 'Vest. Has a thesis on plankton futures. Will explain it.',
    quip: "let's circle back on the castle",
    rarity: 'uncommon',
    time: 'day',
    palette: { ...EYE, o: '#9db8d4', b: '#d7e3ef', f: '#6f8fb3', V: '#2d3e5c', W: '#f6f6f6' },
    accessory: 'vest',
  },
  {
    id: 'snapper',
    name: 'Streak Snapper',
    description: "Has a 900-day streak with a fish it hasn't spoken to since seventh grade.",
    quip: '(sends a photo of the ceiling)',
    rarity: 'uncommon',
    time: 'day',
    palette: { ...EYE, o: '#e9776a', b: '#f8c6bd', f: '#b8483c' },
  },
  {
    id: 'basspro',
    name: 'Bass Pro Shops Fish',
    description: 'Lives in a pyramid somewhere in Memphis. Camouflage is aspirational.',
    quip: 'you should see the other pyramid',
    rarity: 'rare',
    time: 'day',
    palette: { ...EYE, o: '#7fa062', b: '#d0dcb4', f: '#5a7a44', C: '#666a39', c: '#8f8b4e', D: '#45472a' },
    accessory: 'cap',
  },
  {
    id: 'koi',
    name: 'Placeholder Koi',
    description: PLACEHOLDER,
    quip: '...',
    rarity: 'legendary',
    time: 'day',
    palette: { ...EYE, o: '#fbfbf6', b: '#ffffff', f: '#e5533d' },
    placeholder: true,
  },
  {
    id: 'freefood',
    name: 'Free Food Fish',
    description: "Showed up to a club it isn't in. Left with three slices.",
    quip: 'is this the meeting?',
    rarity: 'common',
    time: 'day',
    palette: { ...EYE, o: '#f2c35b', b: '#fbe7b0', f: '#c9542f' },
  },
  {
    id: 'npc',
    name: 'NPC Fish',
    description: 'Has three lines of dialogue. Will repeat them.',
    quip: 'have you heard of the lighthouse up north?',
    rarity: 'common',
    time: 'day',
    palette: { ...EYE, o: '#9ea3a8', b: '#d5d8db', f: '#73787e' },
  },
  {
    id: 'source',
    name: 'Source? Fish',
    description: 'Replies to every post with one word.',
    quip: 'source?',
    rarity: 'common',
    time: 'day',
    palette: { ...EYE, o: '#b59b7c', b: '#e6d9c8', f: '#86694b', G: '#2a2932' },
    accessory: 'monocle',
  },
  {
    id: 'showwork',
    name: 'Show Your Work Fish',
    description: 'Got it right. Lost points. Appealed. Lost the appeal.',
    quip: 'it was in my head',
    rarity: 'common',
    time: 'day',
    // Lined paper, red-pen fins.
    palette: { ...EYE, o: '#d3dff0', b: '#fbfcff', f: '#d23b3b' },
  },
  {
    id: 'substitute',
    name: 'Substitute Fish',
    description: 'Put on a movie. Wrong movie. Nobody is saying anything.',
    quip: "your teacher didn't leave instructions",
    rarity: 'uncommon',
    time: 'day',
    palette: { ...EYE, o: '#c8b79a', b: '#ece3d0', f: '#9a8565', V: '#8a6d4b', W: '#efe6d2' },
    accessory: 'vest',
  },
  {
    id: 'linkedin',
    name: 'LinkedIn Fish',
    description: 'Thrilled to announce it has accepted a new position in the tank.',
    quip: 'what this taught me about B2B sales',
    rarity: 'uncommon',
    time: 'day',
    palette: { ...EYE, o: '#5b8fd1', b: '#cfe0f4', f: '#36659f', V: '#4a525c', W: '#ffffff' },
    accessory: 'vest',
  },
  {
    id: 'groupaunt',
    name: 'Group Text Aunt Fish',
    description: 'Forwards every article. Thinks "lol" means "lots of love."',
    quip: 'thinking of u lol',
    rarity: 'uncommon',
    time: 'day',
    palette: { ...EYE, o: '#6cc4b8', b: '#cdeee9', f: '#3d978b' },
  },
  {
    id: 'sigfigs',
    name: 'Sig Figs Fish',
    description: 'Corrects 4.0 to 4.00. Every time.',
    quip: "that's three sig figs",
    rarity: 'uncommon',
    time: 'day',
    palette: { ...EYE, o: '#b6d36a', b: '#e5f0c4', f: '#84a33c' },
  },
  {
    id: 'senior',
    name: 'Senior Fish',
    description: 'Senioritis since October of junior year. Already got in.',
    quip: "what's the worst that could happen",
    rarity: 'rare',
    time: 'day',
    // School colours, on the cap too.
    palette: { ...EYE, o: '#e8c25a', b: '#f7e6b0', f: '#b8902e', C: '#7a1f2b', c: '#a83242', D: '#5c1620' },
    accessory: 'cap',
  },
  {
    id: 'crypto',
    name: 'Crypto Fish',
    description: "Bought at the top. Still says it's early.",
    quip: 'zoom out',
    rarity: 'rare',
    time: 'day',
    // Laser eyes.
    palette: { ...EYE, o: '#f2a33a', b: '#fbd9a0', f: '#c47a17', e: '#ff2d2d' },
  },
  // ── Night ──
  {
    id: 'sardine',
    name: 'Group Chat Sardine',
    description: "400 unread. Muted. Still won't leave.",
    quip: 'who added me',
    rarity: 'common',
    time: 'night',
    palette: { ...EYE, o: '#a9b7c6', b: '#e3e9ef', f: '#75879a' },
  },
  {
    id: 'shoegaze',
    name: 'Shoegaze Fish',
    description: 'Stares at the gravel. Very into reverb. Swims slightly out of focus.',
    quip: '(inaudible, but beautiful)',
    rarity: 'uncommon',
    time: 'night',
    palette: { ...EYE, o: '#b2aaee', b: '#ddd9fb', f: '#8981d2', H: '#5a5395' },
    accessory: 'fringe',
  },
  {
    id: 'eel',
    name: 'Placeholder Eel',
    description: PLACEHOLDER,
    quip: '...',
    rarity: 'uncommon',
    time: 'night',
    palette: { ...EYE, o: '#5e7d6a', b: '#a9c4b2', f: '#3f5a4a' },
    placeholder: true,
  },
  {
    id: 'philosopher',
    name: 'Philosopher Fish',
    description: 'Wonders whether the bowl is the bowl, or merely bowl-shaped.',
    quip: 'is water wet, or are we?',
    rarity: 'rare',
    time: 'night',
    palette: { ...EYE, o: '#e3c18c', b: '#f5e2c0', f: '#b98f52', G: '#d9a82a' },
    accessory: 'monocle',
  },
  {
    id: 'angler',
    name: 'Placeholder Anglerfish',
    description: PLACEHOLDER,
    quip: '...',
    rarity: 'legendary',
    time: 'night',
    palette: { ...EYE, o: '#3f4466', b: '#6b7099', f: '#2a2d48', e: '#f6e27a' },
    placeholder: true,
  },
  {
    id: 'lastminute',
    name: '11:59 Fish',
    description: 'Submitted at 11:59:58. Considers this a skill.',
    quip: 'it counts',
    rarity: 'common',
    time: 'night',
    palette: { ...EYE, o: '#5d6bb0', b: '#a9b3e0', f: '#3b4785' },
  },
  {
    id: 'first',
    name: 'First! Fish',
    description: 'Has commented "first" on 9,000 videos. Was second on most of them.',
    quip: 'first',
    rarity: 'common',
    time: 'night',
    // Silver. Second place.
    palette: { ...EYE, o: '#cfd3da', b: '#f1f3f6', f: '#9aa0aa' },
  },
  {
    id: 'overthinker',
    name: 'Overthinker Fish',
    description: 'Said "you too" when the waiter said "enjoy your meal." Still thinking about it.',
    quip: 'you too',
    rarity: 'common',
    time: 'night',
    palette: { ...EYE, o: '#8fb3b0', b: '#d4e6e4', f: '#5f8783' },
  },
  {
    id: 'filmbro',
    name: 'Film Bro Fish',
    description: "Has seen every movie you haven't. Disappointed in you.",
    quip: "have you seen the director's cut",
    rarity: 'uncommon',
    time: 'night',
    palette: { ...EYE, o: '#a46a5a', b: '#e3c3b8', f: '#764438', H: '#3a2c24' },
    accessory: 'fringe',
  },
  {
    id: 'sixaps',
    name: 'Six APs Fish',
    description: 'Taking six APs. Totally fine. Has not eaten a vegetable since August.',
    quip: "I'll sleep in college",
    rarity: 'uncommon',
    time: 'night',
    palette: { ...EYE, o: '#b3aac6', b: '#e3def0', f: '#857b9e' },
  },
  {
    id: 'theaterkid',
    name: 'Theater Kid Fish',
    description: 'Was in the ensemble. Describes it like it was the lead.',
    quip: "it's actually a very important role",
    rarity: 'uncommon',
    time: 'night',
    palette: { ...EYE, o: '#e07bb5', b: '#f7cfe4', f: '#b04787' },
  },
  {
    id: 'lore',
    name: 'Lore Fish',
    description: 'Knows the full timeline of a game it has never played.',
    quip: 'so this actually ties into the first one',
    rarity: 'rare',
    time: 'night',
    palette: { ...EYE, o: '#3f8f8f', b: '#a6d6d4', f: '#296666' },
  },
  {
    id: 'gatekeeper',
    name: 'Gatekeeper Fish',
    description: "Liked the castle before it was popular. Doesn't like it now.",
    quip: "you wouldn't know them",
    rarity: 'rare',
    time: 'night',
    palette: { ...EYE, o: '#6e6a80', b: '#b8b4c8', f: '#4a4659', T: '#3b3a42', t: '#2a2932', s: '#c9c5bb' },
    accessory: 'tote',
  },
  {
    id: 'gassushi',
    name: 'Gas Station Sushi Fish',
    description: 'Has seen things.',
    quip: 'two for five dollars',
    rarity: 'rare',
    time: 'night',
    // Salmon, rice, nori.
    palette: { ...EYE, o: '#f08a6c', b: '#fbf6ea', f: '#2f4a3a' },
  },
  // ── Any time ──
  {
    id: 'introvert',
    name: 'Introvert Fish',
    description: "Rehearsed the phone call. They didn't pick up. Relief.",
    quip: "I'll just email",
    rarity: 'common',
    time: 'any',
    palette: { ...EYE, o: '#c9a3a8', b: '#ecd8da', f: '#9c7479' },
  },
  {
    id: 'rounding',
    name: 'Rounding Error Fish',
    description: 'Is 0.999… of a fish. Has the proof ready if you say otherwise.',
    quip: "it's literally equal",
    rarity: 'uncommon',
    time: 'any',
    palette: { ...EYE, o: '#c7c2b8', b: '#ebe8e1', f: '#9b968b' },
  },
  {
    id: 'snowday',
    name: 'Snow Day Fish',
    description: 'Pajamas inside out. Spoon under the pillow. Refreshed the district website 40 times.',
    quip: "it's happening",
    rarity: 'legendary',
    time: 'any',
    palette: { ...EYE, o: '#d6ecfa', b: '#ffffff', f: '#8fbfe0' },
  },
  // ── Secret ──
  {
    // Found by slamming the backpack's scroll bar (BackpackOverlay), never caught.
    id: 'squished',
    name: 'Squished Fish',
    description: 'Got slammed by a scroll bar. Five times. Doing fine, honestly.',
    quip: 'flat out vibing',
    rarity: 'legendary',
    time: 'any',
    palette: { ...EYE, o: '#e9a3ad', b: '#f8d6da', f: '#c46f7d' },
    secret: true,
    shape: 'squished',
  },
];

/** The roster as this student sees it: secret fish only once they own them. */
export const visibleFish = (owned: readonly string[]) => FISH.filter((f) => !f.secret || owned.includes(f.id));

export const FISH_BY_ID = Object.fromEntries(FISH.map((f) => [f.id, f]));

/* 20×15 canvas, facing right. Tail occupies columns 0–4 of rows 4–10. */
const BASE = [
  '....................',
  '....................',
  '........KKKK........',
  '......KKffffK.......',
  '.....KKooooooKK.....',
  '.....KooooooooooK...',
  '....KoooooooooweoK..',
  '....KoooooooooooooK.',
  '....KbbbbbbbbbbbKK..',
  '.....KbbbbbbbbbbK...',
  '.....KKbbbbbbbKK....',
  '......KKffKKKKK.....',
  '........KK..........',
  '....................',
  '....................',
].map((r) => r.slice(0, 20).padEnd(20, '.'));

/* Forked tail, two frames for a gentle flick. */
const TAIL_A = ['KK...', 'KfK..', 'KffKK', '.KffK', 'KffKK', 'KfK..', 'KK...'];
const TAIL_B = ['.....', '.KK..', '.KfKK', '..KfK', '.KfKK', '.KK..', '.....'];
const TAIL_Y = 4;
const EYE_AT: [number, number] = [14, 6];

/* The Squished Fish: the same canvas, flattened to five rows, with X eyes (so no blinking). */
const SQUISHED = [
  '....................',
  '....................',
  '....................',
  '....................',
  '....................',
  '....................',
  '....................',
  '......KKKKKKKKKKK...',
  '....KKoooooooooeoeK.',
  '....KoooooooooooeooK',
  '....KbbbbbbbbbbebeK.',
  '....KKbbbbbbbbbbbK..',
  '......KKKKKKKKKKK...',
  '.........KffK.......',
  '..........KK........',
];
const SQUISHED_TAIL_A = ['KK..K', 'KfffK', 'KfffK', 'KK..K'];
const SQUISHED_TAIL_B = ['....K', '.KffK', '.KffK', '....K'];

const SHAPES = {
  normal: { body: BASE, tailA: TAIL_A, tailB: TAIL_B, tailY: TAIL_Y, eye: EYE_AT as [number, number] | null },
  squished: { body: SQUISHED, tailA: SQUISHED_TAIL_A, tailB: SQUISHED_TAIL_B, tailY: 8, eye: null },
};

const ACCESSORIES: Record<Accessory, { patch: string[]; x: number; y: number; hidesEye?: boolean }> = {
  tote: { patch: ['..t..', '.t.t.', 'KTTTK', 'KTsTK', 'KKKKK'], x: 9, y: 10 },
  fringe: { patch: ['HHHH..', '.HHHHH', '..HHHH'], x: 11, y: 4, hidesEye: true },
  vest: { patch: ['VWWV', 'VVWV', 'VVVV', 'VVVV', 'VVVV'], x: 7, y: 5 },
  monocle: { patch: ['.GG.', 'G..G', '.GG.', '...G', '...G'], x: 13, y: 5 },
  cap: { patch: ['..KKK....', '.KcCcK...', '.KCcCcK..', '..DDDDDDD'], x: 11, y: 2 },
};

function grid(accessory?: Accessory, shape: keyof typeof SHAPES = 'normal'): string[] {
  let rows = SHAPES[shape].body;
  if (accessory) {
    const a = ACCESSORIES[accessory];
    rows = stamp(rows, a.patch, a.x, a.y);
  }
  return rows;
}

/** Fish sprite as rects, for embedding in a larger pixel scene. */
export function fishLayers(fish: { palette: Palette; accessory?: Accessory; shape?: FishDef['shape'] }, opts: { silhouette?: boolean; ox?: number; oy?: number } = {}) {
  const pal = opts.silhouette ? silhouette(fish.palette) : fish.palette;
  const ox = opts.ox ?? 0;
  const oy = opts.oy ?? 0;
  const shape = SHAPES[fish.shape ?? 'normal'];
  const g = grid(fish.accessory, fish.shape);
  // Clear the tail area from the body; tails are drawn as separate frames.
  const body = g.map((r, y) => (y >= shape.tailY && y < shape.tailY + shape.tailA.length ? '.....' + r.slice(5) : r));
  const hidesEye = !!fish.accessory && ACCESSORIES[fish.accessory].hidesEye;
  return {
    body: pixelRects(body, pal, ox, oy, 'b'),
    tailA: pixelRects(shape.tailA, pal, ox, oy + shape.tailY, 'ta'),
    tailB: pixelRects(shape.tailB, pal, ox, oy + shape.tailY, 'tb'),
    blink: hidesEye || opts.silhouette || !shape.eye ? [] : pixelRects(['KK'], pal, ox + shape.eye[0], oy + shape.eye[1], 'bl'),
  };
}

/** A standalone fish. Animated sprites flick their tail and blink now and then. */
export function FishSprite({ fish, scale = 3, animated, silhouette: sil }: { fish: FishDef; scale?: number; animated?: boolean; silhouette?: boolean }) {
  const l = fishLayers(fish, { silhouette: sil });
  return (
    <svg width={20 * scale} height={15 * scale} viewBox="0 0 20 15" shapeRendering="crispEdges" aria-hidden="true" className={`pixel fish-sprite ${animated ? 'is-animated' : ''}`}>
      <g>{l.body}</g>
      <g className="fish-tail-a">{l.tailA}</g>
      {animated && <g className="fish-tail-b">{l.tailB}</g>}
      {animated && <g className="fish-blink">{l.blink}</g>}
    </svg>
  );
}

/** Plain orange fish used by the sticker sheet. */
export const STICKER_FISH = { palette: { ...EYE, o: '#f0975a', b: '#fbd0a8', f: '#cc6b34' } };
export const FISH_ROWS = grid();
export const FISH_TAIL_A = TAIL_A;
export const FISH_TAIL_Y = TAIL_Y;
