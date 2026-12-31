import { pixelRects, silhouette, stamp, type Palette } from './pixel';
import { FourDArt, FourDSpin } from './fourD';
import { BLACKHOLE_FRAMES, BlackHoleArt, BlackHoleSpin } from './blackHoleArt';
import { SEASONS, type SeasonId } from './seasons';
import { useEffect, useMemo, useState } from 'react';
import { OUTFIT_MS, outfitSlot, wornFish } from './fishBehavior';

/**
 * Every fish that can be caught on da Ship, plus the secret ones. Ids are
 * forever: a fish that replaces another keeps its id, so catches carry over
 * (the Koi, Eel and Anglerfish slots began as placeholders). The roster's
 * pick list is docs/FISH-IDEAS.md.
 */
export type Accessory = 'tote' | 'fringe' | 'vest' | 'monocle' | 'cap' | 'phone' | 'goggles' | 'headset' | 'beret' | 'guitar' | 'beanie';
/** One accessory, or several worn together (drawn in order, so later ones go on top). */
export type Outfit = Accessory | readonly Accessory[];
/** 'wacky' is the tier above legendary: fish with their own format and a big click. */
export type Rarity = 'common' | 'uncommon' | 'rare' | 'legendary' | 'wacky';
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
  accessory?: Outfit;
  /** Catching it for the first time unlocks these (ids from data/decor). */
  unlocks?: { food?: string[]; decor?: string[] };
  placeholder?: boolean;
  /** Never bites on da Ship, and stays out of every list until it's owned: found another way. */
  secret?: true;
  /** Only bites on da Ship part of the year (data/seasons.ts). */
  season?: SeasonId;
  /** A body other than the usual one. */
  shape?: 'squished' | 'fractal' | 'calculator' | 'bus' | 'crockpot' | 'blackhole' | 'fourd' | 'hydra' | 'mikoi' | 'paper' | 'highlighter' | 'tired' | 'master';
  /** What it does in the bowl besides swimming back and forth (FishbowlTool). */
  behavior?: FishBehavior;
}

/** A fish's gimmick in the bowl. Everything is optional; most fish have none. */
export interface FishBehavior {
  /** Swim cycle length as a multiple of the usual 20 s: 0.5 swims twice as fast. */
  pace?: number;
  /** How it gets around: a circle, along the bottom, jumping from spot to spot, or drifting up and down as it goes. */
  swim?: 'circle' | 'bottom' | 'jump' | 'guard' | 'offbeat' | 'drift' | 'hover';
  /** Puts a little "GO TO BED" sign in the bowl late at night (isBedtime in fishBehavior.ts). */
  bedtime?: true;
  /** Lines for each click, in turn (the first is usually the quip). */
  quips?: string[];
  /** The quip scrolls past like a ticker instead of fitting in its bubble. */
  ticker?: boolean;
  /** How it looks: fading in and out, flickering now and then, glowing like a neon sign, lighting a dark bowl, or swimming upside down. */
  look?: 'ghost' | 'flicker' | 'neon' | 'lamp' | 'rgb' | 'vibrate' | 'maybe' | 'blurry' | 'void' | 'sway' | 'upsidedown';
  /**
   * What a click does besides the quip ('still': not even a wiggle; 'flash': its light goes to full).
   * The wacky ones: 'honk' flashes its lights, 'wiggle' shakes the whole bowl's worth of fish, 'lid' lifts
   * its lid, 'spin' turns it faster through the fourth dimension, 'split' pops out two more of it for a
   * moment, 'concert' puts on a show, and 'devour' offers to let it eat the desk (asking twice).
   * 'restyle' changes into its next outfit (`outfits`) in a puff of smoke. 'downunder' turns the whole
   * desk upside down for a few seconds (flipScreen in state/ui.ts).
   */
  click?:
    | 'flip'
    | 'speedrun'
    | 'sink'
    | 'microwave'
    | 'vanish'
    | 'still'
    | 'flash'
    | 'notes'
    | 'solo'
    | 'record'
    | 'ball'
    | 'rec'
    | 'string'
    | 'ramen'
    | 'turnaway'
    | 'zoom'
    | 'focus'
    | 'snake'
    | 'honk'
    | 'wiggle'
    | 'lid'
    | 'spin'
    | 'split'
    | 'concert'
    | 'devour'
    | 'restyle'
    | 'downunder';
  /**
   * How it takes food: ignores it, complains first, charges up for this many
   * seconds, eats only one food and refuses the rest with a line, gets a
   * boost from one food (then crashes), makes the flakes smoke, pulls the
   * flakes in, or does a happy flip for its favourite.
   */
  feed?: { ignore?: true; complain?: string; charge?: number; only?: string; refuse?: string; boost?: string; smoke?: true; pull?: true; fave?: { food: string; line: string } };
  /** Too big for the bowl: it fills it, and can't quite turn around. */
  big?: true;
  /** Tuck its bowl away (or close it) and two more bowls show up, until you switch fish (store.ts). */
  hydra?: true;
  /** Leaves charcoal smudges on the glass as it swims. */
  smudge?: true;
  /** Changes into the next of these every two minutes (OUTFIT_MS in fishBehavior.ts). */
  outfits?: Outfit[];
  /** Leaves the bowl now and then to wander across the desk (the Hall Pass Fish). */
  roam?: true;
}

const OUTLINE = '#2a2932';
const EYE = { w: '#ffffff', e: '#1c1b22', K: OUTLINE };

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
    name: 'Old Money Koi',
    description: 'Has never said the word "budget." The pond has been in the family since 1840.',
    quip: "it was my grandfather's pond",
    rarity: 'legendary',
    time: 'day',
    palette: { ...EYE, o: '#fbfbf6', b: '#ffffff', f: '#e5533d' },
    unlocks: { food: ['caviar'], decor: ['fountain'] },
    // Never in a hurry, and only eats caviar.
    behavior: { pace: 1.4, feed: { only: 'caviar', refuse: 'is this… flakes?' } },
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
    behavior: { quips: ['what this taught me about B2B sales', 'humbled to share I ate today', 'agree?', "excited to announce I'm swimming left now", 'open to new tanks'] },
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
    id: 'units',
    name: 'Units Fish',
    description: "The answer is 12. Twelve what? It doesn't know either.",
    quip: 'just 12',
    rarity: 'common',
    time: 'day',
    // Ruler wood.
    palette: { ...EYE, o: '#e3b973', b: '#f6e3bd', f: '#b5803a' },
    behavior: { quips: ['just 12', '12 meters', '12 seconds', '12 fish', '12 what?', '12. final answer.'] },
  },
  {
    id: 'hype',
    name: 'Hype Fish',
    description: 'Says "let\'s go" when you get a C. Means it.',
    quip: "let's goooo",
    rarity: 'common',
    time: 'day',
    palette: { ...EYE, o: '#9b6bff', b: '#dccfff', f: '#6a3fd6' },
    behavior: { pace: 0.8, click: 'flip' },
  },
  {
    id: 'thrift',
    name: 'Thrift Fish',
    description: 'Paid $40 for a shirt the store got for 50 cents. Calls it a find.',
    quip: "it's vintage",
    rarity: 'uncommon',
    time: 'day',
    // Colours for every piece it might have on: tote, cap, vest, monocle, fringe, beret, beanie, goggles.
    palette: {
      ...EYE,
      o: '#c99a5b',
      b: '#efdcbc',
      f: '#8f6a3a',
      T: '#e8dcc0',
      t: '#a8916a',
      s: '#6b5a40',
      C: '#5d7a4e',
      c: '#7f9c6d',
      D: '#3f5535',
      V: '#7a4e6b',
      W: '#f2ead8',
      G: '#c9a227',
      H: '#6b4a32',
      J: '#8a3b3b',
      j: '#5e2626',
      B: '#d98c3a',
      P: '#f2e2c4',
      R: '#b5692a',
      S: '#4a4a55',
      g: '#9fd3e6',
    },
    behavior: {
      // Never more than one thing on its head. Body pieces first, the monocle last so it sits on top.
      outfits: [
        ['tote'],
        ['vest', 'cap'],
        ['vest', 'tote', 'monocle'],
        ['tote', 'fringe'],
        ['beret', 'monocle'],
        ['vest', 'tote', 'beanie'],
        ['tote', 'cap', 'monocle'],
        ['vest', 'fringe'],
        ['tote', 'goggles'],
        ['vest', 'tote', 'beret', 'monocle'],
      ],
      click: 'restyle',
      quips: ["it's vintage", 'new fit. thrifted, obviously.', 'this one was 50 cents', "you wouldn't get it, it's archival", 'ok wait, one more'],
    },
  },
  {
    id: 'grumpy',
    name: 'Grumpy Old Fish',
    description: 'Says the bowl used to be all gravel.',
    quip: 'nobody wants to swim anymore',
    rarity: 'uncommon',
    time: 'day',
    palette: { ...EYE, o: '#8d8578', b: '#c9c2b5', f: '#5f584d' },
    behavior: { swim: 'bottom', pace: 1.6, feed: { complain: 'these flakes used to be bigger' } },
  },
  {
    id: 'speedrun',
    name: 'Speedrun Fish',
    description: 'Got out of the net in 4.2 seconds using a glitch. Submitted the run.',
    quip: 'any% no castle',
    rarity: 'rare',
    time: 'day',
    palette: { ...EYE, o: '#3ddc84', b: '#c3f5d8', f: '#1f9d55' },
    behavior: { pace: 0.5, click: 'speedrun' },
  },
  {
    id: 'pi',
    name: 'Pi Fish',
    description: 'Memorized 300 digits. Uses them as an icebreaker.',
    quip: '3.1415926535 8979323846 2643383279 5028841971 6939937510 5820974944 5923078164 0628620899 8628034825 3421170679…',
    rarity: 'rare',
    time: 'day',
    palette: { ...EYE, o: '#6f7fd6', b: '#c9d0f3', f: '#4554a8' },
    behavior: { swim: 'circle', ticker: true },
  },
  {
    id: 'electron',
    name: 'Electron Fish',
    description: 'Never where you left it. Probably nearby.',
    quip: 'probably here',
    rarity: 'rare',
    time: 'night',
    palette: { ...EYE, o: '#5ad1f0', b: '#c9f1fb', f: '#2a9cc0' },
    behavior: { swim: 'jump' },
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
  {
    id: 'labgoggles',
    name: 'Lab Goggles Fish',
    description: 'Wore its goggles on its forehead for the whole lab. Everyone saw.',
    quip: "they're on",
    rarity: 'common',
    time: 'day',
    palette: { ...EYE, o: '#a3c9a8', b: '#e0efe2', f: '#6f9a75', S: '#3a3f4a', g: '#6cc6ec' },
    accessory: 'goggles',
    behavior: { feed: { smoke: true, complain: 'that was supposed to turn blue' } },
  },
  {
    id: 'grilldad',
    name: 'Grill Dad Fish',
    description: "Stands next to the grill. Doesn't cook. Guards it.",
    quip: 'five more minutes',
    rarity: 'common',
    time: 'day',
    palette: { ...EYE, o: '#c96f4a', b: '#f0cdb8', f: '#8f4a2e' },
    unlocks: { decor: ['grill'] },
    behavior: { swim: 'guard', pace: 0.5 },
  },
  {
    id: 'pickleball',
    name: 'Pickleball Dad Fish',
    description: 'Started last summer. Has opinions about paddles now.',
    quip: "it's the fastest-growing sport",
    rarity: 'uncommon',
    time: 'day',
    // Khaki, with a visor.
    palette: { ...EYE, o: '#c2b280', b: '#ece4c8', f: '#8f8256', C: '#3fa7d6', c: '#7cc4e6', D: '#2a6f94' },
    accessory: 'cap',
    unlocks: { decor: ['paddle'] },
    behavior: { click: 'ball', quips: ["it's the fastest-growing sport", 'kitchen!', "you'd love it, it's so social", 'dink', "I'm rated 4.0. self-rated."] },
  },
  {
    id: 'artkid',
    name: 'Art Kid Fish',
    description: 'Charcoal on every fin. The sketchbook is private.',
    quip: "don't look at that page",
    rarity: 'uncommon',
    time: 'day',
    palette: { ...EYE, o: '#e9e4d8', b: '#faf8f2', f: '#3a3640' },
    behavior: { smudge: true, click: 'turnaway' },
  },
  {
    id: 'hallpass',
    name: 'Hall Pass Fish',
    description: 'Left for the bathroom in second period. Back by lunch.',
    quip: 'the line was long',
    rarity: 'common',
    time: 'day',
    palette: { ...EYE, o: '#9fc5e8', b: '#dcebf7', f: '#5d8db8' },
    behavior: { roam: true },
  },
  {
    id: 'graphcalc',
    name: 'Graphing Calculator Fish',
    description: "Has a game on it. Hasn't done math on it since September.",
    quip: "it's for school",
    rarity: 'legendary',
    time: 'day',
    // Calculator grey, an LCD screen (L) and buttons (u).
    palette: { ...EYE, o: '#5b5f6b', b: '#3f424c', f: '#2f323a', L: '#b9c6a3', l: '#8e9c78', u: '#d7d9de', U: '#e07a5f' },
    shape: 'calculator',
    behavior: { click: 'snake' },
  },
  {
    id: 'fractal',
    name: 'Fractal Fish',
    description: 'Zoom in. More fish.',
    quip: 'keep going',
    rarity: 'legendary',
    time: 'day',
    // A fish inside a fish inside a fish: rings 1 (outside) to 4 (middle). Ring colour 5 only shows while it zooms.
    // o and b (the usual body colours) for anything that wants a plain colour for it.
    palette: { ...EYE, o: '#3b2d7a', b: '#45c4b0', f: '#5a3fb5', '1': '#3b2d7a', '2': '#5a3fb5', '3': '#2f8fb0', '4': '#45c4b0', '5': '#b7f0c8' },
    shape: 'fractal',
    behavior: { click: 'zoom' },
  },
  // Wacky: the tier above legendary.
  {
    id: 'schoolbus',
    name: 'School Bus Fish',
    description: 'Just a school bus. Nobody knows how it got in the bowl. Running eleven minutes late.',
    quip: 'With the frizz? No way!',
    rarity: 'wacky',
    time: 'day',
    // Drawn with o (yellow) and b (the darker yellow). Its lights flash on a honk (--bus-r and --bus-a in tools.css).
    palette: { ...EYE, o: '#f2c230', b: '#d9a51f', f: '#2a2932', w: '#bfe3f2', R: 'var(--bus-r, #d64545)', A: 'var(--bus-a, #f29b30)', H: '#fff3b8', g: '#55535f', D: '#a9a7b2', s: '#d8d6e0' },
    shape: 'bus',
    behavior: { swim: 'drift', pace: 2, click: 'honk', quips: ['With the frizz? No way!'] },
  },
  {
    id: 'bigfish',
    name: 'Big Fish',
    description: "Takes up the whole bowl. Has been told. Doesn't care.",
    quip: "it's not that I'm big. the bowl is small.",
    rarity: 'wacky',
    time: 'day',
    palette: { ...EYE, o: '#3f6fb5', b: '#a8c8ee', f: '#2d4f8a' },
    behavior: { big: true, click: 'wiggle', quips: ["it's not that I'm big. the bowl is small.", "I can't turn around. I've made peace with it.", 'excuse me', 'could someone get a bigger bowl'] },
  },
  {
    id: 'crockpot',
    name: 'Crockpot Fish',
    description: 'Just a crockpot. Has been on low since 6 a.m. Smells incredible.',
    quip: 'low and slow',
    rarity: 'wacky',
    time: 'day',
    palette: { ...EYE, o: '#8c4a3a', b: '#a8634f', f: '#6e3a2e', k: '#55535f', g: '#cfe3ea', G: '#f4fbfd', d: '#c9c6d6', D: '#55535f', L: '#ff6a3d', s: '#ffffff' },
    shape: 'crockpot',
    behavior: {
      swim: 'bottom',
      pace: 2.5,
      click: 'lid',
      quips: ['low and slow', "don't lift the lid. that's twenty more minutes.", "it's chili. it's always chili.", '(simmering)'],
      feed: { complain: 'into the pot it goes' },
    },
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
    // The old placeholder eel's slot: anyone who caught the eel has this fish.
    name: 'Midwest Emo Fish',
    description: 'Twinkly guitar. Songs about a porch. Has never been to the Midwest.',
    quip: 'you said the porch light would stay on but the bulb already burned out',
    rarity: 'uncommon',
    time: 'night',
    palette: { ...EYE, o: '#6d86a6', b: '#c3d0e0', f: '#46607f', H: '#2a2932' },
    accessory: 'fringe',
    behavior: { click: 'sink', ticker: true },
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
    name: 'Screen Light Anglerfish',
    description: 'Lit entirely by a phone at full brightness. Alarm set for 6:45.',
    quip: 'if I fall asleep now I get four hours',
    rarity: 'legendary',
    time: 'night',
    palette: { ...EYE, o: '#3f4466', b: '#6b7099', f: '#2a2d48', e: '#f6e27a', L: '#fffbe0' },
    accessory: 'phone',
    behavior: { look: 'lamp', click: 'flash' },
  },
  {
    // Bites at night: it's daytime where it's from.
    id: 'aussie',
    name: 'Australian Fish',
    description: "Lives down under. Swims upside down. Thinks you're the one who's upside down.",
    quip: "g'day",
    rarity: 'legendary',
    time: 'night',
    // Green and gold.
    palette: { ...EYE, o: '#2e8b57', b: '#f5c542', f: '#1f6b40' },
    behavior: {
      look: 'upsidedown',
      click: 'downunder',
      quips: ["g'day", "you're the one upside down, mate", 'no worries', "this water's not even trying to kill me"],
    },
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
  {
    id: 'lowbattery',
    name: 'Low Battery Fish',
    description: 'At 2% all day, every day. Has never owned a charger.',
    quip: 'anyone have a charger',
    rarity: 'common',
    time: 'night',
    palette: { ...EYE, o: '#9a8f8f', b: '#d6cfcf', f: '#c0392b' },
    behavior: { pace: 2, look: 'flicker', feed: { charge: 30 } },
  },
  {
    id: 'microwave',
    name: 'Microwave Burrito Fish',
    description: 'Frozen in the middle. Surface of the sun on the edges. Eats it anyway.',
    quip: "it's fine",
    rarity: 'common',
    time: 'night',
    // Red-hot on top, still frozen underneath.
    palette: { ...EYE, o: '#e8553a', b: '#d4ecfa', f: '#9fc9e6' },
    behavior: { click: 'microwave' },
  },
  {
    id: 'ghost',
    name: 'Ghost Fish',
    description: 'Left everyone on read in 2022. Still watches their stories.',
    quip: '(viewed)',
    rarity: 'rare',
    time: 'night',
    palette: { ...EYE, o: '#e8eef7', b: '#ffffff', f: '#b9c6d8' },
    behavior: { look: 'ghost', click: 'vanish' },
  },
  {
    id: 'noblegas',
    name: 'Noble Gas Fish',
    description: "Doesn't react to anything. Full outer shell. The other fish find this insufferable.",
    quip: "I'm good, thanks",
    rarity: 'rare',
    time: 'night',
    // Neon orange, like the sign.
    palette: { ...EYE, o: '#ff8a5c', b: '#ffd2bf', f: '#e0532b' },
    behavior: { look: 'neon', click: 'still', feed: { ignore: true } },
  },
  {
    id: 'acoustic',
    name: 'Acoustic Fish',
    description: 'Brings a guitar to everything. Knows four chords. You know which song.',
    quip: 'anyone know Wonderwall?',
    rarity: 'common',
    time: 'night',
    palette: { ...EYE, o: '#e3c19a', b: '#f7ead8', f: '#b3804a', G: '#d9822b', g: '#2a2932', n: '#a8743f', N: '#5a3a1e' },
    accessory: 'guitar',
    behavior: { click: 'notes' },
  },
  {
    id: 'podcast',
    name: 'Podcast Fish',
    description: 'Started a podcast. Episode 1 is two hours of "so, yeah."',
    quip: 'link in bio',
    rarity: 'common',
    time: 'night',
    palette: { ...EYE, o: '#7a9e7e', b: '#cfe0d1', f: '#4f6f53' },
    unlocks: { decor: ['mic'] },
    behavior: { click: 'rec', quips: ['link in bio', 'so, yeah', "we'll cut that out", 'this episode is sponsored by nobody yet', 'smash that subscribe'] },
  },
  {
    id: 'ramen',
    name: 'Instant Ramen Fish',
    description: 'Has never once waited the full three minutes.',
    quip: 'crunchy is a texture',
    rarity: 'common',
    time: 'night',
    palette: { ...EYE, o: '#f3d27a', b: '#fff3d6', f: '#c98a2e' },
    unlocks: { food: ['noodles'] },
    behavior: { click: 'ramen' },
  },
  {
    id: 'vinyl',
    name: 'Vinyl Fish',
    description: 'Owns 200 records. No record player.',
    quip: 'it sounds warmer',
    rarity: 'uncommon',
    time: 'night',
    palette: { ...EYE, o: '#b5838d', b: '#e5cdd1', f: '#6d4c55' },
    unlocks: { decor: ['records'] },
    behavior: { click: 'record', quips: ['it sounds warmer', "you wouldn't know this one", 'the b-side is better', 'I had this before the reissue'] },
  },
  {
    id: 'jazz',
    name: 'Jazz Fish',
    description: 'Played an eleven-minute solo. Says it was short.',
    quip: "you're not listening to the rests",
    rarity: 'uncommon',
    time: 'night',
    palette: { ...EYE, o: '#8e5572', b: '#d9b8c8', f: '#5c3349', J: '#2a2730', j: '#2a2730' },
    accessory: 'beret',
    behavior: { swim: 'offbeat', click: 'solo' },
  },
  {
    id: 'conspiracy',
    name: 'Conspiracy Fish',
    description: 'Has a corkboard and red string. Thinks the filter is listening.',
    quip: "they don't want you to know",
    rarity: 'uncommon',
    time: 'night',
    palette: { ...EYE, o: '#9c8f6a', b: '#d8d0b8', f: '#6b6045' },
    unlocks: { decor: ['corkboard'] },
    behavior: { click: 'string', quips: ["they don't want you to know", 'the filter is listening', 'the bubbles are a signal', 'follow the flakes', 'the castle is empty. ask why.'] },
  },
  {
    id: 'energydrink',
    name: 'Energy Drink Fish',
    description: "Third can before first period. Says it doesn't even feel it. Vibrating.",
    quip: "I don't even feel it",
    rarity: 'uncommon',
    time: 'night',
    // Can colours, and very awake eyes.
    palette: { ...EYE, o: '#2d4fa3', b: '#c9ced6', f: '#d93a3a', e: '#f2c94c' },
    unlocks: { decor: ['can'], food: ['energy'] },
    behavior: { look: 'vibrate', feed: { boost: 'energy' } },
  },
  {
    id: 'gamer',
    name: 'Gamer Fish',
    description: "4,000 hours in one game. Says it isn't even that good.",
    quip: 'I only play ranked',
    rarity: 'rare',
    time: 'night',
    // RGB fins and ear cups: the colour cycles in the bowl (--rgb).
    palette: { ...EYE, o: '#4a4e69', b: '#9a8c98', f: 'var(--rgb, #ff3b6b)', H: '#2a2932', C: 'var(--rgb, #ff3b6b)' },
    accessory: 'headset',
    behavior: { look: 'rgb' },
  },
  {
    id: 'schrodinger',
    name: "Schrödinger's Fish",
    description: 'The catch log lists it as "maybe."',
    quip: "don't open the lid",
    rarity: 'legendary',
    time: 'night',
    palette: { ...EYE, o: '#7d7a8c', b: '#c9c6d6', f: '#4d4a5c' },
    behavior: { look: 'maybe' },
  },
  {
    id: 'cryptid',
    name: 'Cryptid Fish',
    description: 'Three blurry photos. One forum post from 2009.',
    quip: '(grainy footage)',
    rarity: 'legendary',
    time: 'night',
    // Murky, with eyes that catch the flash.
    palette: { ...EYE, o: '#4d4b3f', b: '#6e6b58', f: '#33322a', w: '#f2e14c', e: '#f2e14c' },
    behavior: { look: 'blurry', click: 'focus' },
  },
  // Wacky.
  {
    id: 'blackhole',
    name: 'Black Hole Fish',
    description: 'Used to be a fish. Now it is just a black hole. The bowl is next.',
    quip: '(silence)',
    rarity: 'wacky',
    time: 'night',
    // Not a fish any more: the hole (v) and its disk, coolest (D) to hottest (W). See blackHoleArt.tsx. o, b and f are its disk colours wherever a fish colour is needed.
    palette: { ...EYE, o: '#ffa94d', b: '#ffd36b', f: '#7a2d52', v: '#05030a', W: '#fff6dc', Y: '#ffd36b', O: '#ffa94d', R: '#e8572a', D: '#7a2d52' },
    shape: 'blackhole',
    behavior: { swim: 'hover', pace: 3, look: 'void', click: 'devour', feed: { pull: true } },
  },
  {
    id: 'fourd',
    name: '4D Fish',
    description: "Exists in four dimensions. You're only seeing part of it. That part is doing great.",
    quip: "I'm also behind you",
    rarity: 'wacky',
    time: 'night',
    // o: the nearer copy, b: the farther one, f: the lines joining them (data/fourD.tsx).
    palette: { ...EYE, o: '#2fd3c4', b: '#a35cff', f: '#7a8cff' },
    shape: 'fourd',
    behavior: { click: 'spin', quips: ["I'm also behind you", 'turn left. now turn the other left.', "you're seeing about 75% of me", "it's roomier in here than it looks"] },
  },
  {
    // An homage (the pun, the twin tails, the leek), not the official character art.
    id: 'mikoi',
    name: 'Hatsune Mikoi',
    description: 'Sold out the whole reef. Twin tails down to its fins. Nobody knows where the leek came from.',
    quip: 'thank you, reef!',
    rarity: 'wacky',
    time: 'night',
    palette: { ...EYE, o: '#f4f7f6', b: '#ffffff', f: '#39c5bb', q: '#39c5bb', Q: '#2a9d95', p: '#e85d9e', g: '#7cc65a', G: '#4f9a3c', L: '#f4f1ea' },
    shape: 'mikoi',
    unlocks: { food: ['leek'], decor: ['glowstick'] },
    behavior: { look: 'sway', click: 'concert', quips: ['thank you, reef!', 'one more song!', 'this next one is about plankton', '(spins the leek)'], feed: { fave: { food: 'leek', line: 'LEEK!' } } },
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
  {
    id: 'gapyear',
    name: 'Gap Year Fish',
    description: 'Took a year off to find itself. Found a bowl in Bali. Will tell you about it.',
    quip: 'it really changed my perspective',
    rarity: 'rare',
    time: 'any',
    palette: { ...EYE, o: '#f4a259', b: '#fde3c8', f: '#d1603d' },
    unlocks: { decor: ['palm'] },
    behavior: { quips: ['it really changed my perspective', 'have you ever just… been present?', 'the fish there are so much more real', "I'm not lost, I'm wandering", 'anyway. back to Bali.'] },
  },
  {
    id: 'hydra',
    name: 'Hydra Fish',
    description: 'Tuck its bowl away and two more show up. Switching to another fish is the only thing that calms it down.',
    quip: 'we heard that',
    rarity: 'wacky',
    time: 'any',
    palette: { ...EYE, o: '#4f9a64', b: '#a9d8a0', f: '#2f6b44' },
    shape: 'hydra',
    behavior: { hydra: true, click: 'split', quips: ['we heard that', 'which one of us are you talking to?', 'hi. hi. hi.', 'the left one started it'] },
  },
  // ── Seasonal (data/seasons.ts): only bite part of the year ──
  {
    id: 'finals',
    name: 'Finals Fish',
    description: 'Made a color-coded study schedule. Spent all the study time on the schedule.',
    quip: 'the color coding took a while',
    rarity: 'common',
    time: 'any',
    season: 'finals',
    // Highlighter stripes, one colour per subject: y, p, g and u.
    palette: { ...EYE, o: '#fff06a', b: '#9ff07a', f: '#8c8799', y: '#fff06a', p: '#ff9ccf', g: '#9ff07a', u: '#8fd3ff' },
    shape: 'highlighter',
  },
  {
    id: 'winterbreak',
    name: 'Winter Break Fish',
    description: 'Out-of-office reply on. Has not looked at the group chat since the 14th.',
    quip: "I'll get back to you in January",
    rarity: 'uncommon',
    time: 'any',
    season: 'winterBreak',
    palette: { ...EYE, o: '#b9a7e0', b: '#e4dcf5', f: '#8f7cc0', B: '#2f9e8f', R: '#23786d', P: '#ffffff' },
    accessory: 'beanie',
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
  {
    // Found by getting all ten of a ten-question practice set right on the first try (ChallengeTool).
    id: 'perfectset',
    name: 'Perfect Set Fish',
    description: 'Ten questions. Ten first tries. Asked if there was extra credit anyway.',
    quip: 'no notes',
    rarity: 'legendary',
    time: 'any',
    // Lined paper (l) with a red margin (m) and a gold star (S).
    palette: { ...EYE, o: '#fbfaf5', b: '#fbfaf5', f: '#e0dccf', l: '#a9cbe8', m: '#e98a8a', S: '#f2b830' },
    secret: true,
    shape: 'paper',
  },
  {
    // Found by starting a trip on da Ship between 2 and 4 AM (TripOnDaShip).
    id: 'insomniac',
    name: 'Insomniac Fish',
    description: 'Went to bed at 10. Got up to check one thing. It is now 3 AM.',
    quip: 'go to bed',
    rarity: 'rare',
    time: 'night',
    // Red-eyed (w) with bags under its eyes (z).
    palette: { ...EYE, o: '#46507a', b: '#7d88b5', f: '#2f3656', w: '#f0c4cc', z: '#8a6fb0' },
    secret: true,
    shape: 'tired',
    behavior: { bedtime: true, quips: ['go to bed', 'seriously', 'it is a school night'] },
  },
  {
    // Found by getting a perfect practice set of ten or more in every topic (ChallengeTool, masteredTopics).
    id: 'master',
    name: 'Master Fish',
    description: 'Every topic. Ten in a row. First try. Still showed its work.',
    quip: "I'd like to thank my calculator",
    rarity: 'legendary',
    time: 'any',
    // Royal purple with scales (s), gold fins, a mortarboard (m, C) and tassel (T, g), a medal (G, Y) on a ribbon (r).
    palette: { ...EYE, o: '#3b2a7a', s: '#5a46a8', b: '#a596e6', f: '#f2c94c', m: '#1c1b22', C: '#2f2d3a', T: '#f2c94c', g: '#f2c94c', G: '#e0a91c', Y: '#fff3b0', r: '#d64545' },
    secret: true,
    shape: 'master',
    // A click tosses its cap in the air: a flip and a burst of confetti.
    behavior: { click: 'flip', quips: ["I'd like to thank my calculator", 'and my pencil', 'no further questions', 'show your work. I did.'] },
  },
];

/** When a fish bites, in words: its season, or its time of day. */
export const bitesWhen = (f: FishDef) => (f.season ? SEASONS[f.season].label : f.time === 'any' ? 'any time' : f.time);

const RARITY_RANK: Record<Rarity, number> = { common: 0, uncommon: 1, rare: 2, legendary: 3, wacky: 4 };

/** Common first, legendary last, for lists of fish. Roster order within a tier (the sort is stable). */
export const byRarity = <T extends { rarity: Rarity }>(list: readonly T[]): T[] => [...list].sort((a, b) => RARITY_RANK[a.rarity] - RARITY_RANK[b.rarity]);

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

/*
 * The Fractal Fish: the usual body drawn as rings that follow its outline
 * inward, so it's a fish inside a fish inside a fish. Each body pixel gets its
 * step count from the edge (1 at the edge, up to 4 in the middle).
 */
const RINGS_IN = (() => {
  const inside = (x: number, y: number) => 'obwe'.includes(BASE[y]?.[x] ?? '.');
  const ring: number[][] = BASE.map((r, y) => [...r].map((_, x) => (inside(x, y) && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => !inside(x + dx, y + dy)) ? 1 : 0)));
  for (let d = 1; d < 4; d++) {
    BASE.forEach((r, y) =>
      [...r].forEach((_, x) => {
        if (inside(x, y) && !ring[y][x] && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => ring[y + dy]?.[x + dx] === d)) ring[y][x] = d + 1;
      }),
    );
  }
  return ring;
})();
const FRACTAL = BASE.map((r, y) => [...r].map((c, x) => (c === 'o' || c === 'b' ? String(RINGS_IN[y][x] || 4) : c)).join(''));

/* The Graphing Calculator Fish: an LCD screen on its side and rows of buttons on its belly. */
const CALCULATOR = stamp(stamp(BASE, ['KKKKKKK', 'KLLLLlK', 'KLlLLLK', 'KKKKKKK'], 6, 4), ['u.u.u.U', '.u.u.u.'], 7, 9);

/* The Perfect Set Fish: lined paper with a red margin and a gold star. */
const PAPER = stamp(
  BASE.map((r, y) => [...r].map((c, x) => ('ob'.includes(c) ? (x === 7 ? 'm' : y % 2 === 1 ? 'l' : 'o') : c)).join('')),
  ['..S..', 'SSSSS', '.SSS.', '.S.S.'],
  8,
  6,
);

/* The Finals Fish: highlighter stripes, colour-coded. */
const HIGHLIGHTER = BASE.map((r, y) => [...r].map((c) => ('ob'.includes(c) ? (y <= 5 ? 'y' : y <= 7 ? 'p' : y <= 9 ? 'g' : 'u') : c)).join(''));

/*
 * The Master Fish: royal purple with a scale pattern (s), gold fins, a
 * mortarboard (m on top, C underneath) with its gold tassel (T, g) hanging
 * off the front, and a gold medal (G, Y) on a red ribbon (r).
 */
const MASTER = stamp(
  stamp(
    BASE.map((r, y) => [...r].map((c, x) => (c === 'o' && (x + 2 * y) % 4 === 0 ? 's' : c)).join('')),
    ['KKKKKKKKKKK.', 'KmmmmmmmmmKT', 'KKKKCCCCKKKT', '...KCCCCK..g', '...........g'],
    7,
    0,
  ),
  ['r...r', '.r.r.', '..G..', '.GYG.', '..G..'],
  8,
  6,
);

/* The Insomniac Fish: bags under its eyes. */
const TIRED = stamp(BASE, ['zz'], 14, 7);

/* The Black Hole Fish isn't fish-shaped at all: a black hole and its glowing disk (blackHoleArt.tsx). This is its still picture. */
const BLACKHOLE = BLACKHOLE_FRAMES[0];

/* The School Bus Fish, drawn with the fish palette's o (yellow) and b (darker yellow). R and A are its warning lights. */
const BUS = [
  '....................',
  '....................',
  '....................',
  '.KKKKKKKKKKKKKKKKKK.',
  '.KRAooooooooooooARK.',
  '.KowwKwwKwwKwwKwwoK.',
  '.KowwKwwKwwKwwKwwoK.',
  '.KooooooooooooooooK.',
  '.KKKKKKKKKKKKKKKKKK.',
  '.KoooooooooooooooHK.',
  '.KbbbbbbbbbbbbbbbbK.',
  '.KKKgDgKKKKKKgDgKKK.',
  '....KKK......KKK....',
  '....................',
  '....................',
];

/* The Crockpot Fish: glass lid, stoneware pot (o, b), the dial with its light on. Steam for a tail. */
const CROCKPOT = [
  '....................',
  '....................',
  '.........KK.........',
  '........KkkK........',
  '.....KKKKKKKKKK.....',
  '....KGgggggggggK....',
  '...KKKKKKKKKKKKKK...',
  '..KooooooooooooooK..',
  'KKKobooooooooooooKKK',
  '..KobooKKKKKKooooK..',
  '..KobooKdLdDKooooK..',
  '..KooooKKKKKKooooK..',
  '..KooooooooooooooK..',
  '...KKKKKKKKKKKKKK...',
  '....KK........KK....',
];
/* Its lid lifted, steam pouring out. */
const CROCKPOT_OPEN = ['.........KK.........', '........KkkK........', '.....KKKKKKKKKK.....', '....KGgggggggggK....', '...s..s..s..s..s....', '....s..s..s..s..s...', ...CROCKPOT.slice(6)];

/* The Hydra Fish: three heads on three necks, one eye each. */
const HYDRA = [
  '..............KKKK..',
  '.............KooweoK',
  '............KoooooK.',
  '......KKKK.KooKKKK..',
  '.....KffffKooK......',
  '.....KoooooooKKKK...',
  '.....KooooooooooweoK',
  '.....KooooooooooooK.',
  '.....KbbbbbbbbbKKK..',
  '.....KbbbbbbbbbbK...',
  '.....KKbbbbbKbbK....',
  '......KKffKKKbbKKKK.',
  '............KbbbwebK',
  '.............KbbbbK.',
  '..............KKKK..',
];

/* Hatsune Mikoi: teal bangs and a leek. Its tail fins are twin tails (q, Q) tied with pink (p), in two frames of flow. */
const MIKOI = stamp(stamp(BASE, ['.g.', 'gGg', '.G.', '.G.', '.L.', '.L.', '.L.'], 17, 0), ['qqq', '.qq'], 11, 4);
const TWIN_A = ['..qQ..', '.qqQ..', '.qQ...', '..qQp.', '...pK.', '....K.', '....K.', '....K.', '...pK.', '..qQp.', '.qQ...', '.qqQ..', '..qQ..'];
const TWIN_B = ['.qQ...', '.qqQ..', '..qQ..', '..qQp.', '...pK.', '....K.', '....K.', '....K.', '...pK.', '..qQp.', '..qQ..', '.qqQ..', '.qQ...'];

interface Shape {
  body: string[];
  tailA: string[];
  tailB: string[];
  /** Where the tail frames go. A tail at x 0 has columns 0–4 of its rows cleared from the body first, unless keepBody. */
  tailX?: number;
  tailY: number;
  keepBody?: true;
  /** Each eye's top-left pixel, for blinking. */
  eyes: [number, number][];
}

const SHAPES: Record<NonNullable<FishDef['shape']> | 'normal' | 'crockpotOpen', Shape> = {
  normal: { body: BASE, tailA: TAIL_A, tailB: TAIL_B, tailY: TAIL_Y, eyes: [EYE_AT] },
  squished: { body: SQUISHED, tailA: SQUISHED_TAIL_A, tailB: SQUISHED_TAIL_B, tailY: 8, eyes: [] },
  fractal: { body: FRACTAL, tailA: TAIL_A, tailB: TAIL_B, tailY: TAIL_Y, eyes: [EYE_AT] },
  calculator: { body: CALCULATOR, tailA: TAIL_A, tailB: TAIL_B, tailY: TAIL_Y, eyes: [EYE_AT] },
  paper: { body: PAPER, tailA: TAIL_A, tailB: TAIL_B, tailY: TAIL_Y, eyes: [EYE_AT] },
  highlighter: { body: HIGHLIGHTER, tailA: TAIL_A, tailB: TAIL_B, tailY: TAIL_Y, eyes: [EYE_AT] },
  tired: { body: TIRED, tailA: TAIL_A, tailB: TAIL_B, tailY: TAIL_Y, eyes: [EYE_AT] },
  master: { body: MASTER, tailA: TAIL_A, tailB: TAIL_B, tailY: TAIL_Y, eyes: [EYE_AT] },
  // A void doesn't blink.
  blackhole: { body: BLACKHOLE, tailA: [], tailB: [], tailY: 0, keepBody: true, eyes: [] },
  // Exhaust puffs out the back.
  bus: { body: BUS, tailA: ['s', 's'], tailB: ['.', 's'], tailY: 9, keepBody: true, eyes: [] },
  crockpot: { body: CROCKPOT, tailA: ['.s...s.', 's...s..'], tailB: ['s...s..', '.s...s.'], tailX: 6, tailY: 0, keepBody: true, eyes: [] },
  crockpotOpen: { body: CROCKPOT_OPEN, tailA: [], tailB: [], tailY: 0, keepBody: true, eyes: [] },
  hydra: {
    body: HYDRA,
    tailA: TAIL_A,
    tailB: TAIL_B,
    tailY: TAIL_Y,
    eyes: [
      [16, 1],
      [16, 6],
      [16, 12],
    ],
  },
  mikoi: { body: MIKOI, tailA: TWIN_A, tailB: TWIN_B, tailY: 1, eyes: [EYE_AT] },
  // Drawn as lines instead (data/fourD.tsx); this is only a fallback.
  fourd: { body: BASE, tailA: TAIL_A, tailB: TAIL_B, tailY: TAIL_Y, eyes: [EYE_AT] },
};

const ACCESSORIES: Record<Accessory, { patch: string[]; x: number; y: number; hidesEye?: boolean }> = {
  tote: { patch: ['..t..', '.t.t.', 'KTTTK', 'KTsTK', 'KKKKK'], x: 9, y: 10 },
  fringe: { patch: ['HHHH..', '.HHHHH', '..HHHH'], x: 11, y: 4, hidesEye: true },
  vest: { patch: ['VWWV', 'VVWV', 'VVVV', 'VVVV', 'VVVV'], x: 7, y: 5 },
  monocle: { patch: ['.GG.', 'G..G', '.GG.', '...G', '...G'], x: 13, y: 5 },
  cap: { patch: ['..KKK....', '.KcCcK...', '.KCcCcK..', '..DDDDDDD'], x: 11, y: 2 },
  // A phone held up in front of its face, screen at full brightness.
  phone: { patch: ['KKK', 'KLK', 'KLK', 'KKK'], x: 17, y: 2 },
  // Up on its forehead, never over its eyes.
  goggles: { patch: ['.SSSSSSS', 'SSgwSgwS', '.SSS.SSS'], x: 9, y: 3 },
  // Side on: the band over its head, one ear cup, and a mic for callouts.
  headset: { patch: ['.HHH..', 'H...H.', 'H...H.', 'H.....', 'CC....', 'CC....', 'CCHH..', '....HH'], x: 11, y: 1 },
  beret: { patch: ['...j...', '.JJJJJ.', 'JJJJJJJ'], x: 9, y: 1 },
  guitar: { patch: ['..........NN', '.GGGnnnnnn..', 'GGGG........', 'GgGG........', '.GG.........'], x: 7, y: 8 },
  // A knit beanie with a pom-pom, pulled down to its brim (R).
  beanie: { patch: ['.....PP.', '...BBBB.', '..BBBBBB', '.RRRRRRRR'], x: 5, y: 0 },
};

type ShapeName = keyof typeof SHAPES;

/** The pieces of an outfit, in the order they're put on. */
const pieces = (outfit?: Outfit): readonly Accessory[] => (outfit === undefined ? [] : typeof outfit === 'string' ? [outfit] : outfit);

function grid(accessory?: Outfit, shape: ShapeName = 'normal'): string[] {
  let rows = SHAPES[shape].body;
  for (const piece of pieces(accessory)) {
    const a = ACCESSORIES[piece];
    rows = stamp(rows, a.patch, a.x, a.y);
  }
  return rows;
}

/** A fish's pixels with its outfit on (no tail split off), for checking its colours. */
export const fishGrid = (fish: Pick<FishDef, 'accessory' | 'shape'>): string[] => grid(fish.accessory, fish.shape ?? 'normal');

/**
 * Which two-minute stretch it is while `on`, moving on as each one ends, so
 * whatever shows a fish that changes outfits keeps up with it.
 */
export function useOutfitSlot(on: boolean) {
  const [slot, setSlot] = useState(() => outfitSlot());
  useEffect(() => {
    if (!on) return;
    let t = 0;
    const tick = () => {
      setSlot(outfitSlot());
      t = window.setTimeout(tick, OUTFIT_MS - (Date.now() % OUTFIT_MS) + 50);
    };
    tick();
    return () => window.clearTimeout(t);
  }, [on]);
  return slot;
}

/** Every body grid, for checking they all fit the 20×15 canvas. */
export const SHAPE_GRIDS = Object.fromEntries(Object.entries(SHAPES).map(([k, s]) => [k, s.body]));

/** Fish sprite as rects, for embedding in a larger pixel scene. `shape` overrides the fish's own (the crockpot with its lid up). */
export function fishLayers(fish: { palette: Palette; accessory?: Outfit; shape?: FishDef['shape'] }, opts: { silhouette?: boolean; ox?: number; oy?: number; shape?: ShapeName } = {}) {
  const pal = opts.silhouette ? silhouette(fish.palette) : fish.palette;
  const ox = opts.ox ?? 0;
  const oy = opts.oy ?? 0;
  const name = opts.shape ?? fish.shape ?? 'normal';
  const shape = SHAPES[name];
  const g = grid(fish.accessory, name);
  // Clear the tail area from the body; tails are drawn as separate frames.
  const body = shape.keepBody ? g : g.map((r, y) => (y >= shape.tailY && y < shape.tailY + shape.tailA.length ? '.....' + r.slice(5) : r));
  const tx = ox + (shape.tailX ?? 0);
  const hidesEye = pieces(fish.accessory).some((p) => ACCESSORIES[p].hidesEye);
  return {
    body: pixelRects(body, pal, ox, oy, 'b'),
    tailA: pixelRects(shape.tailA, pal, tx, oy + shape.tailY, 'ta'),
    tailB: pixelRects(shape.tailB, pal, tx, oy + shape.tailY, 'tb'),
    blink: hidesEye || opts.silhouette ? [] : shape.eyes.flatMap(([x, y], i) => pixelRects(['KK'], pal, ox + x, oy + y, `bl${i}-`)),
  };
}

/** A fish's two swimming frames as pixel rows, for drawing it on a canvas (the Reef background). */
export function fishFrames(fish: Pick<FishDef, 'accessory' | 'shape'>): [string[], string[]] {
  const shape = SHAPES[fish.shape ?? 'normal'];
  const whole = grid(fish.accessory, fish.shape ?? 'normal');
  const body = shape.keepBody ? whole : whole.map((r, y) => (y >= shape.tailY && y < shape.tailY + shape.tailA.length ? '.....' + r.slice(5) : r));
  const wear = (tail: string[]) => stamp(body, tail, shape.tailX ?? 0, shape.tailY);
  return [wear(shape.tailA), wear(shape.tailB)];
}

/**
 * A standalone fish. Animated sprites flick their tail and blink now and then.
 * The 4D Fish is drawn in lines (turning, when animated), the Black Hole's disk
 * goes round, and the Big Fish is too big for its own picture. A fish that
 * changes outfits wears the current one, unless `dressed` says it's already got
 * one on (the bowl's, which a click can change).
 */
export function FishSprite({ fish: plain, scale = 3, animated, silhouette: sil, dressed }: { fish: FishDef; scale?: number; animated?: boolean; silhouette?: boolean; dressed?: boolean }) {
  const slot = useOutfitSlot(!dressed && !!plain.behavior?.outfits);
  const fish = useMemo(() => (dressed ? plain : wornFish(plain)), [plain, dressed, slot]);
  const cls = `pixel fish-sprite ${animated ? 'is-animated' : ''} ${fish.behavior?.look === 'blurry' && !sil ? 'is-blurry' : ''}`;
  if (fish.shape === 'blackhole') {
    return (
      <svg width={20 * scale} height={15 * scale} viewBox="0 0 20 15" aria-hidden="true" className={cls}>
        {animated && !sil ? <BlackHoleSpin palette={fish.palette} /> : <BlackHoleArt palette={sil ? silhouette(fish.palette) : fish.palette} />}
      </svg>
    );
  }
  if (fish.shape === 'fourd') {
    return (
      <svg width={20 * scale} height={15 * scale} viewBox="0 0 20 15" aria-hidden="true" className={cls}>
        {animated ? <FourDSpin palette={fish.palette} /> : <FourDArt palette={sil ? silhouette(fish.palette) : fish.palette} />}
      </svg>
    );
  }
  const l = fishLayers(fish, { silhouette: sil });
  return (
    <svg
      width={20 * scale}
      height={15 * scale}
      viewBox={fish.behavior?.big ? '3 1.5 15 11.25' : '0 0 20 15'}
      style={fish.behavior?.big ? { overflow: 'hidden' } : undefined}
      shapeRendering="crispEdges"
      aria-hidden="true"
      className={cls}
    >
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
