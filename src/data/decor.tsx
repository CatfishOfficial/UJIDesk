import type { Palette } from './pixel';
import type { Rarity } from './fish';

/**
 * Fishbowl decor and fish food. Decor is either unlocked by catching a
 * particular fish (`from: 'fish'`) or found as a rare drop on da Ship.
 * Sprites are placed on the bowl's 80×60 pixel grid at (x, y).
 */
export interface DecorDef {
  id: string;
  name: string;
  description: string;
  from: 'fish' | 'drop';
  /** Drops only: how rare, and on which trips it can turn up. */
  rarity?: Rarity;
  time?: 'day' | 'night' | 'any';
  rows: string[];
  palette: Palette;
  x: number;
  y: number;
}

const K = '#2a2932';

export const DECOR: DecorDef[] = [
  {
    id: 'books',
    name: "Women's literature",
    description: 'A carefully arranged stack. The spines face outward, for visibility.',
    from: 'fish',
    rows: ['.RRRRRRRR.', '.RrrrrrrR.', '..BBBBBBBB', '..BbbbbbbB', 'YYYYYYYY..', 'YyyyyyyY..'],
    palette: { R: '#c4503a', r: '#e88b74', B: '#4b51a8', b: '#8f95e6', Y: '#c99a22', y: '#f3d27a' },
    x: 50,
    y: 41,
  },
  {
    id: 'castle',
    name: 'Tiny castle',
    description: 'Every bowl needs one. Nobody knows why. The fish do not live in it.',
    from: 'drop',
    rarity: 'rare',
    time: 'any',
    rows: [
      '.K.K.KK.K.K.',
      'KmKmKmmKmKmK',
      'KmmmmmmmmmmK',
      'KmmMmmmmMmmK',
      'KmmmmmmmmmmK',
      '.KmmmmmmmmK.',
      '.KmmmDDmmmK.',
      '.KmmDDDDmmK.',
      '.KmmDDDDmmK.',
      '.KKKKKKKKKK.',
    ],
    palette: { K, m: '#c3bfd3', M: '#8d88a0', D: '#4a4458' },
    x: 20,
    y: 37,
  },
  {
    id: 'coral',
    name: 'Pink coral',
    description: 'Grown in good faith. Mildly judgmental.',
    from: 'drop',
    rarity: 'uncommon',
    time: 'day',
    rows: ['P.P..P', 'PP.PPP', '.PPPP.', '..PP.P', '..PPP.', '..PP..'],
    palette: { P: '#ee8c95' },
    x: 32,
    y: 41,
  },
  {
    id: 'chest',
    name: 'Treasure chest',
    description: 'Contains one (1) receipt.',
    from: 'drop',
    rarity: 'legendary',
    time: 'any',
    rows: ['.KKKKKK.', 'KtttttTK', 'KYYYYYYK', 'KtttYttK', 'KtttttTK', 'KKKKKKKK'],
    palette: { K, t: '#b97a3f', T: '#7d4a1c', Y: '#e7c35a' },
    x: 39,
    y: 42,
  },
  {
    id: 'lantern',
    name: 'Sea lantern',
    description: 'Fished up after dark. Still warm, somehow.',
    from: 'drop',
    rarity: 'rare',
    time: 'night',
    rows: ['..K..', '.KKK.', 'KyuyK', 'KyuyK', 'KyyyK', '.KKK.'],
    palette: { K, y: '#f3c94c', u: '#fff3b8' },
    x: 46,
    y: 41,
  },
  {
    id: 'fountain',
    name: 'Marble fountain',
    description: 'An heirloom. Do not touch it. Do not look at it for too long.',
    from: 'fish',
    rows: ['..u..u..', '.u.uu.u.', '..KmmK..', 'KmmmmmmK', 'KMuuuuMK', '.KmmmmK.', '..KmmK..', '.KmmmmK.', 'KKKKKKKK'],
    palette: { K, m: '#ece9f2', M: '#b8b2c8', u: '#8fd3f4' },
    x: 59,
    y: 37,
  },
  {
    id: 'grill',
    name: 'Kettle grill',
    description: 'Nobody else is allowed to touch it.',
    from: 'fish',
    rows: ['..s.s....', '...s.s...', '..KKKKK..', '.KgGgggK.', 'KgggggggK', 'KKKKKKKKK', '.KrrrrrK.', '..KrrrK..', '..K...K..'],
    palette: { K, g: '#55535f', G: '#8d8a99', r: '#3a3844', s: '#c9c6d6' },
    x: 16,
    y: 38,
  },
  {
    id: 'paddle',
    name: 'Pickleball paddle',
    description: "Graphite face. He'll tell you what it weighs.",
    from: 'fish',
    rows: ['.PPPP...', 'PPpPPP..', 'PpPPPP..', 'PPPPPP..', '.PPPP...', '..hh....', '..hh..yy', '..hh..yy'],
    palette: { P: '#3fa7d6', p: '#7cc4e6', h: '#2a2932', y: '#e6e25a' },
    x: 57,
    y: 39,
  },
  {
    id: 'mic',
    name: 'Podcast mic',
    description: 'Cost more than the laptop. Two listeners.',
    from: 'fish',
    rows: ['.KKK.', 'KmMmK', 'KmmmK', 'KmMmK', '.KKK.', '..K..', '..K..', '..K..', 'KKKKK'],
    palette: { K, m: '#8d8a99', M: '#c9c6d6' },
    x: 35,
    y: 38,
  },
  {
    id: 'records',
    name: 'Rare pressing',
    description: 'Still in the shrink wrap. Will never be played.',
    from: 'fish',
    rows: ['..KKK..', '.KKgKK.', 'KKKKKgK', 'KgKrKKK', 'KKKKKgK', '.KgKKK.', '..KKK..'],
    palette: { K, g: '#55535f', r: '#e07a5f' },
    x: 47,
    y: 40,
  },
  {
    id: 'corkboard',
    name: 'Corkboard',
    description: 'The red string connects the castle to the flakes. Obviously.',
    from: 'fish',
    rows: ['WWWWWWWWW', 'WpcccccyW', 'WcrccrrcW', 'WccrrcpcW', 'WycrcccrW', 'WcccpcccW', 'WWWWWWWWW', '.W.....W.', '.W.....W.'],
    palette: { W: '#7d4a1c', c: '#c9a26b', p: '#f4f1ea', y: '#f2c94c', r: '#d64545' },
    x: 25,
    y: 38,
  },
  {
    id: 'palm',
    name: 'Tiny palm tree',
    description: 'A souvenir from Bali. You will hear about Bali.',
    from: 'fish',
    rows: ['.GG...GG.', 'GGGG.GGGG', 'G..GGG..G', '...GtG...', '....t....', '....t....', '...t.....', '...t.....', '..ttt....', '.sssss...'],
    palette: { G: '#3d9a5b', t: '#9a6b3f', s: '#e9d8a6' },
    x: 53,
    y: 37,
  },
  {
    id: 'can',
    name: 'Energy drink can',
    description: 'Empty. Still buzzing, somehow.',
    from: 'fish',
    rows: ['.ssss.', 'SSSSSS', 'BbBBBB', 'BbrBBB', 'BbryBB', 'BbBrBB', 'BbBBBB', 'SSSSSS'],
    palette: { B: '#2d4fa3', b: '#4a6fc7', S: '#9aa1ad', s: '#c9ced6', r: '#d93a3a', y: '#f2c94c' },
    x: 41,
    y: 39,
  },
  {
    id: 'glowstick',
    name: 'Glowstick',
    description: 'From the front row. Still glowing a week later.',
    from: 'fish',
    rows: ['....kk', '...gu.', '..gu..', '.gu...', 'gu....', 'k.....'],
    palette: { k: K, g: '#39c5bb', u: '#c8fff8' },
    x: 12,
    y: 41,
  },
];

export const DECOR_BY_ID = Object.fromEntries(DECOR.map((d) => [d.id, d]));

export interface FoodDef {
  id: string;
  name: string;
  color: string;
}

export const FOODS: FoodDef[] = [
  { id: 'flakes', name: 'Fish flakes', color: '#c98a5a' },
  { id: 'matcha', name: 'Matcha', color: '#7fae64' },
  { id: 'caviar', name: 'Caviar', color: '#1c1b22' },
  { id: 'energy', name: 'Energy drink', color: '#c8e04a' },
  { id: 'noodles', name: 'Noodles', color: '#f3d27a' },
  { id: 'leek', name: 'Leek', color: '#7cc65a' },
];

export const FOOD_BY_ID = Object.fromEntries(FOODS.map((f) => [f.id, f]));
