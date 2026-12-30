import type { WindowType } from '../state/types';
// .js on purpose: the photo reader's server code loads this file as a plain ES module.
import { KITS, type KitMeta, type KitType } from '../kits/meta.js';

export interface ToolMeta {
  type: WindowType;
  title: string;
  description: string;
  /** Tooltip copy. A little wit is allowed here. */
  tip: string;
  size: { w: number; h: number };
  /** A different starting size depending on what it opens with (e.g. a calculator model). */
  sizeFor?: (data: Record<string, unknown>) => { w: number; h: number } | undefined;
  min: { w: number; h: number };
  resizable: boolean;
  /** Only one instance; opening again focuses it. */
  singleton?: boolean;
  /** Counts as active work for "what next?" suggestions. */
  isTask?: boolean;
  /**
   * 'bare' marks an *item*: a frameless, interactable object on the desk (the
   * fishbowl, the clock), drawn as itself with its own right-click menu.
   * 'casino' and 'ship' are normal windows painted in their game's colours, bar and all
   * (gold and lacquer for the casino, soft sky and sea blues for da Ship).
   */
  chrome?: 'default' | 'sticky' | 'clear' | 'bare' | 'casino' | 'ship';
  /** Locked width/height ratio for bare objects. */
  aspect?: number;
  initialData: () => Record<string, unknown>;
  /** Whether closing would lose something worth an undo. */
  hasContent: (data: Record<string, unknown>) => boolean;
  /** false: changes inside it aren't undoable (a game, a test). Moving it around still is. */
  undo?: false;
  /** Closing it is for good: no Ctrl+Z brings it back. */
  closeIsFinal?: true;
}

const nonEmpty = (v: unknown) => typeof v === 'string' && v.trim().length > 0;
const hasArray = (v: unknown) => Array.isArray(v) && v.length > 0;

/** Shared shape for problem instruments built on ProblemShell. */
const problemTool = (type: WindowType, title: string, description: string, tip: string, inputs: Record<string, string>, size = { w: 440, h: 580 }): ToolMeta => ({
  type,
  title,
  description,
  tip,
  size,
  min: { w: 320, h: 300 },
  resizable: true,
  isTask: true,
  initialData: () => ({ inputs: { ...inputs }, solved: null, history: [], showWork: true, lesson: null, previous: null }),
  // Settings like a chosen shape or unit don't count as content on their own. A math topic
  // window also keeps its other modes' work (store.switchMode), which counts too.
  hasContent: (d) => hasArray(d.history) || Object.entries((d.inputs as Record<string, string>) ?? {}).some(([k, v]) => !['shape', 'unit', 'mode', 'link', 'form'].includes(k) && nonEmpty(v)),
});

/**
 * A mechanics topic window. Its menus (situation, find, g, units, choices like
 * the shape) are settings; only typed numbers count as content.
 */
const physicsTool = (type: WindowType, title: string, description: string, tip: string, inputs: Record<string, string>): ToolMeta => ({
  ...problemTool(type, title, description, tip, { ...inputs, g: '9.8' }, { w: 460, h: 640 }),
  hasContent: (d) =>
    hasArray(d.history) ||
    Object.entries((d.inputs as Record<string, string>) ?? {}).some(([k, v]) => !['mode', 'find', 'g', 'kind', 'shape'].includes(k) && !k.endsWith('U') && nonEmpty(v)),
});

/**
 * The Pythagorean tool's boxes: one triangle (a, b, c); two sharing a side
 * (triangle 2 is a2, b2, c2, and link says which of its sides is the shared
 * one); a right trapezoid (h1, h2, w, s). Matches PYTHAG_EMPTY in
 * math/pythagMulti.ts, written out here so this file stays free of solver imports for api/.
 */
const PYTHAG_INPUTS = { mode: 'one', form: '', a: '', b: '', c: '', a2: '', b2: '', c2: '', link: '', h1: '', h2: '', w: '', s: '' };
/** Matches PYTHAG_SIZE in PythagTool.tsx. */
const PYTHAG_SIZES: Record<string, { w: number; h: number }> = { two: { w: 440, h: 600 }, trap: { w: 440, h: 580 } };

/** A subject from src/kits. Its settings (mode, menus starting with c_, units) don't count as content. */
const kitTool = (k: KitMeta): ToolMeta => ({
  ...problemTool(k.type as KitType, k.title, k.description, k.tip, {}, k.size ?? { w: 470, h: 660 }),
  hasContent: (d) =>
    hasArray(d.history) ||
    Object.entries((d.inputs as Record<string, string>) ?? {}).some(([key, v]) => !['mode', 'find', 'g', 'kind', 'shape'].includes(key) && !key.startsWith('c_') && !key.endsWith('U') && nonEmpty(v)),
});

export const TOOLS: Record<WindowType, ToolMeta> = {
  ...(Object.fromEntries(KITS.map((k) => [k.type, kitTool(k)])) as Record<KitType, ToolMeta>),
  standardToSlope: {
    type: 'standardToSlope',
    title: 'Standard → slope-intercept',
    description: 'Rewrite Ax + By = C as y = mx + b, with steps.',
    tip: 'LineShift, all grown up. Turns Ax + By = C into y = mx + b.',
    size: { w: 440, h: 720 },
    min: { w: 320, h: 300 },
    resizable: true,
    isTask: true,
    initialData: () => ({ inputs: { eq: '' }, solved: null, history: [], showWork: true, lesson: null, previous: null }),
    hasContent: (d) => hasArray(d.history) || Object.values((d.inputs as Record<string, string>) ?? {}).some(nonEmpty),
  },
  slopeFromPoints: {
    type: 'slopeFromPoints',
    title: 'Slope from two points',
    description: 'Rise over run from (x₁, y₁) and (x₂, y₂).',
    tip: 'RiseRun, now with feelings about vertical lines.',
    size: { w: 440, h: 740 },
    min: { w: 320, h: 300 },
    resizable: true,
    isTask: true,
    initialData: () => ({ inputs: { x1: '', y1: '', x2: '', y2: '' }, solved: null, history: [], showWork: true, lesson: null, previous: null }),
    hasContent: (d) => hasArray(d.history) || Object.values((d.inputs as Record<string, string>) ?? {}).some(nonEmpty),
  },
  calculator: {
    type: 'calculator',
    title: 'Calculator',
    description: 'A basic calculator that remembers its tape.',
    tip: 'Does arithmetic. Will not do your taxes.',
    // Every key, plus about four lines of tape (CalculatorTool's MODEL_SIZE matches).
    size: { w: 300, h: 556 },
    sizeFor: (d) => ({ scientific: { w: 320, h: 712 } })[d.model as string],
    min: { w: 240, h: 380 },
    resizable: true,
    initialData: () => ({ model: 'basic', expr: '', tape: [] }),
    hasContent: (d) => hasArray(d.tape),
  },
  graph: {
    type: 'graph',
    title: 'Graph',
    description: 'Graph anything: curves, circles, inequalities, sliders, tables and regressions.',
    tip: 'Graph paper that never runs out of squares.',
    size: { w: 760, h: 520 },
    min: { w: 360, h: 300 },
    resizable: true,
    initialData: () => ({ equations: [], view: { cx: 0, cy: 0, scale: 32 } }),
    hasContent: (d) => hasArray(d.equations),
  },
  scratchpad: {
    type: 'scratchpad',
    title: 'Scratchpad',
    description: 'Lined paper for typing or sketching work.',
    tip: 'For the work that happens between the problem and the answer.',
    // Wide enough for Code mode's whole toolbar (Input, Run, Terminal) with nothing squeezed.
    size: { w: 480, h: 400 },
    min: { w: 240, h: 200 },
    resizable: true,
    initialData: () => ({ text: '', strokes: [], mode: 'type', brackets: true }),
    hasContent: (d) => nonEmpty(d.text) || hasArray(d.strokes) || nonEmpty(d.code),
  },
  sticky: {
    type: 'sticky',
    title: 'Sticky note',
    description: 'A small note. Make as many as you like.',
    tip: 'Infinite supply. Physics was not consulted.',
    size: { w: 220, h: 200 },
    min: { w: 160, h: 140 },
    resizable: true,
    chrome: 'sticky',
    initialData: () => ({ text: '', color: 'sun' }),
    hasContent: (d) => nonEmpty(d.text),
  },
  reference: {
    type: 'reference',
    title: 'Formulas',
    description: 'Slope, lines, geometry and more at a glance.',
    tip: 'The cheat sheet your teacher would actually allow.',
    size: { w: 380, h: 680 },
    min: { w: 280, h: 260 },
    resizable: true,
    initialData: () => ({ topic: 'lines', q: '' }),
    hasContent: () => false,
  },
  timer: {
    type: 'timer',
    title: 'Timer',
    description: 'A quiet countdown or stopwatch.',
    tip: 'Counts down without counting on you.',
    size: { w: 260, h: 280 },
    min: { w: 220, h: 220 },
    resizable: true,
    initialData: () => ({ mode: 'countdown', duration: 300, endAt: null, remaining: 300, startedAt: null, elapsed: 0 }),
    hasContent: (d) => d.endAt != null || d.startedAt != null,
  },
  ruler: {
    type: 'ruler',
    title: 'Ruler',
    description: 'A see-through ruler for measuring on screen.',
    tip: 'Measures in screen centimeters, which are close enough.',
    size: { w: 460, h: 104 },
    min: { w: 200, h: 104 },
    resizable: true,
    chrome: 'clear',
    initialData: () => ({ unit: 'cm' }),
    hasContent: () => false,
  },
  fishbowl: {
    type: 'fishbowl',
    title: 'Fishbowl',
    description: 'Your selected fish, idling quietly. Right-click the bowl to switch fish.',
    tip: 'Low maintenance. Emotionally, medium maintenance.',
    size: { w: 300, h: 225 },
    min: { w: 140, h: 105 },
    resizable: true,
    chrome: 'bare',
    aspect: 80 / 60,
    // One bowl per desk: it shows your one collection.
    singleton: true,
    initialData: () => ({}),
    hasContent: () => false,
    undo: false,
  },
  challenge: {
    type: 'challenge',
    title: 'Challenge',
    description: 'Practice sets with unlimited attempts and hints.',
    tip: 'Practice with no punishment, only points.',
    size: { w: 440, h: 560 },
    min: { w: 320, h: 380 },
    resizable: true,
    isTask: true,
    initialData: () => ({ phase: 'setup', mix: 'slope', difficulty: 'regular', count: 5 }),
    // Closing a set ends it (no undo), so it can't be closed, solved elsewhere, and reopened.
    hasContent: () => false,
    closeIsFinal: true,
    // A test: answers can't be taken back with Ctrl+Z.
    undo: false,
  },
  tripOnDaShip: {
    type: 'tripOnDaShip',
    title: 'Trip on da Ship',
    description: 'Buy a ticket, sail out, and catch fish for your bowl.',
    tip: 'Tickets cost tokens. Tokens come from practice. Fish come from patience.',
    // Sky and sea blues edge to edge, titlebar included.
    chrome: 'ship',
    size: { w: 480, h: 520 },
    min: { w: 340, h: 360 },
    resizable: true,
    singleton: true,
    initialData: () => ({ phase: 'shop' }),
    hasContent: (d) => d.phase === 'trip',
    // Tickets and catches are real: no undoing a purchase or a cast.
    undo: false,
  },
  casino: {
    type: 'casino',
    title: 'Lucky River Casino',
    description: 'Roulette, slots and high card, low card, played with tokens. Pretend tokens only: no cash value.',
    tip: 'Click a table on the casino floor to sit down.',
    // Its own colours edge to edge, titlebar included.
    chrome: 'casino',
    size: { w: 340, h: 520 },
    min: { w: 340, h: 440 },
    resizable: true,
    singleton: true,
    initialData: () => ({ phase: 'lobby', pile: [10] }),
    // A spin or a hand in play has its bet on the table.
    hasContent: (d) => !!d.busy,
    // Bets and payouts are real tokens: no undoing a spin.
    undo: false,
  },
  clock: {
    type: 'clock',
    title: 'Clock',
    description: 'A desk clock: 80s LED or modern. Right-click to switch.',
    tip: 'Tells time. Judges nothing.',
    size: { w: 240, h: 102 },
    min: { w: 120, h: 51 },
    resizable: true,
    chrome: 'bare',
    aspect: 80 / 34,
    initialData: () => ({ look: 'retro', h24: false }),
    hasContent: () => false,
  },
  periodicTable: {
    type: 'periodicTable',
    title: 'Periodic table',
    description: 'All 118 elements, with masses and electron configurations.',
    tip: 'Every element, alphabetized by physics.',
    size: { w: 840, h: 540 },
    min: { w: 520, h: 380 },
    resizable: true,
    initialData: () => ({ selected: [], q: '', highlight: [], overlay: 'category', compare: 'radius' }),
    hasContent: () => false,
  },
  nuclearDecay: {
    type: 'nuclearDecay',
    title: 'Nuclear decay',
    description: 'Alpha, beta and positron decay, balanced step by step.',
    tip: 'Atoms, but make it dramatic.',
    size: { w: 460, h: 600 },
    min: { w: 330, h: 320 },
    resizable: true,
    isTask: true,
    initialData: () => ({ inputs: { el: '', a: '', type: '' }, solved: null, history: [], showWork: true, lesson: null, previous: null }),
    hasContent: (d) => hasArray(d.history) || Object.values((d.inputs as Record<string, string>) ?? {}).some(nonEmpty),
  },
  electronConfig: {
    type: 'electronConfig',
    title: 'Electron configuration',
    description: 'Atoms and ions, long form and noble-gas short form, with steps.',
    tip: 'Where every electron lives, and why it moved in there.',
    size: { w: 480, h: 660 },
    min: { w: 340, h: 340 },
    resizable: true,
    isTask: true,
    initialData: () => ({ inputs: { el: '', charge: '', form: 'long' }, solved: null, history: [], showWork: true, lesson: null, previous: null }),
    // The Long/Short choice is a setting, not content.
    hasContent: (d) => hasArray(d.history) || Object.entries((d.inputs as Record<string, string>) ?? {}).some(([k, v]) => k !== 'form' && nonEmpty(v)),
  },
  atomModel: {
    type: 'atomModel',
    title: 'Atom model',
    description: 'Any element as a Bohr model: the nucleus, and electrons circling in shells.',
    tip: 'Electrons doing laps.',
    size: { w: 420, h: 560 },
    min: { w: 300, h: 420 },
    resizable: true,
    initialData: () => ({ z: 6 }),
    hasContent: () => false,
  },
  bonding: {
    type: 'bonding',
    title: 'Bonding',
    description: 'How atoms bond: ionic or covalent, with Lewis dot diagrams, a 3D model, the shape and polarity.',
    tip: 'Atoms, holding hands (or stealing electrons).',
    size: { w: 540, h: 660 },
    min: { w: 360, h: 420 },
    resizable: true,
    initialData: () => ({ input: '' }),
    hasContent: (d) => nonEmpty(d.input),
  },
  pointSlope: problemTool(
    'pointSlope',
    'Point-slope form',
    'y − y₁ = m(x − x₁) from a point and a slope, or two points.',
    'For when the line gives you one point and an attitude.',
    { mode: 'slope', x1: '', y1: '', m: '', x2: '', y2: '' },
    { w: 440, h: 740 },
  ),
  systems: problemTool('systems', 'Systems of equations', 'Where two lines meet, by elimination or substitution.', 'Two lines walk into a graph. Usually they meet.', { eq1: '', eq2: '' }, { w: 460, h: 780 }),
  quadratic: problemTool('quadratic', 'Quadratic formula', 'Roots of ax² + bx + c = 0, exact and simplified.', 'The song you learned it to still works.', { eq: '' }, { w: 460, h: 620 }),
  factoring: problemTool('factoring', 'Factoring', 'ax² + bx + c into brackets: GCF, then the AC method.', 'Un-multiplying, with receipts.', { expr: '' }),
  pythag: {
    ...problemTool('pythag', 'Pythagorean theorem', 'The missing side of a right triangle, or of two that share a side, or check if it is one.', 'a² + b² = c², since roughly 500 BC.', PYTHAG_INPUTS, { w: 440, h: 540 }),
    sizeFor: (d) => PYTHAG_SIZES[(d.inputs as Record<string, string> | undefined)?.mode ?? ''],
  },
  area: problemTool('area', 'Area & perimeter', 'Rectangles, triangles, trapezoids, circles, with units.', 'How much paint, and how much tape.', { shape: 'rectangle', unit: '', l: '', w: '', s: '', b: '', h: '', s1: '', s2: '', b1: '', b2: '', r: '', d: '' }, { w: 460, h: 560 }),
  trig: problemTool('trig', 'Right-triangle trig', 'SOH CAH TOA: missing sides and angles.', 'Some Old Horse Caught Another Horse Taking Oats Away.', { angle: '', opp: '', adj: '', hyp: '' }, { w: 460, h: 580 }),
  midsegment: problemTool(
    'midsegment',
    'Triangle midsegments',
    'Midpoints joined: parallel, half as long, and the angles they copy.',
    'Connect the dots halfway. Get a tiny triangle with big opinions.',
    { mode: 'angles', tri: '', mid1: '', mid2: '', mid3: '', ang1: '', ang2: '', ang3: '', side1: '', side2: '', side3: '', seg1: '', seg2: '', seg3: '', find: '' },
    { w: 480, h: 580 },
  ),
  isosceles: problemTool(
    'isosceles',
    'Isosceles & equilateral',
    'Matching sides, matching angles: a missing side or angle, x, or the perimeter.',
    'Two sides the same, two angles the same. Never one without the other.',
    { marked: 'angles', tri: '', same: '', ang1: '', ang2: '', ang3: '', side1: '', side2: '', side3: '', find: '' },
    { w: 480, h: 620 },
  ),
  linearEq: problemTool(
    'linearEq',
    'Solve for x',
    'One-variable equations, x on both sides, brackets and fractions: step by step, with a check.',
    'Whatever you do to one side, do to the other.',
    { eq: '' },
    { w: 440, h: 600 },
  ),
  // Matches TRI_ANGLE_EMPTY in math/triangleAngles.ts (written out: this file stays import-free).
  triangleAngles: problemTool(
    'triangleAngles',
    'Triangle angles',
    'Angle sum and exterior angles: a missing angle, or x in the angles.',
    'Three corners, one straight line, 180° every time.',
    { mode: 'sum', tri: '', ang1: '', ang2: '', ang3: '', ext: '' },
    { w: 460, h: 600 },
  ),
  // Matches CENTROID_EMPTY in math/centroid.ts (written out: this file stays import-free).
  centroid: problemTool(
    'centroid',
    'Centroids',
    'Where the medians cross: the average of the corners, a missing corner, and the 2 : 1 split along a median.',
    'The balance point. Put a pencil there and it balances. Probably.',
    { mode: 'coords', tri: '', cen: '', mid: '', p1x: '', p1y: '', p2x: '', p2y: '', p3x: '', p3y: '', gx: '', gy: '', vg: '', gm: '', vm: '', find: '' },
    { w: 460, h: 640 },
  ),
  kinematics: {
    ...problemTool('kinematics', 'Kinematics', 'Motion with constant acceleration: free fall, projectiles and river crossings, with units and every step.', 'Everything falls at the same rate. Mostly.', { mode: 'suvat', find: 'v', g: '9.8' }, { w: 460, h: 640 }),
    // Units, the kind of motion and g are settings; only typed numbers are content. Matches KIN_FIELDS in physics/kinematics.ts.
    hasContent: (d) => hasArray(d.history) || ['v0', 'v', 'a', 't', 'd', 'h', 'angle', 'y0', 'vb', 'vc', 'w'].some((k) => nonEmpty((d.inputs as Record<string, string> | undefined)?.[k])),
  },
  // The mechanics topics (physics/topics, all drawn by PhysicsTopicTool). Starting inputs match the first mode of each.
  forces: physicsTool('forces', 'Forces', 'Newton’s laws: net force, friction, ramps, pulleys and elevators, with free-body arrows.', 'Push it and it pushes back. Rude.', { mode: 'newton', find: 'a' }),
  energy: physicsTool('energy', 'Energy', 'Kinetic and potential energy, work, drops, springs and power, with energy bars.', 'Energy is never lost. It just goes somewhere annoying.', { mode: 'ke', find: 'KE' }),
  momentum: physicsTool('momentum', 'Momentum', 'Momentum, impulse, collisions (sticky or bouncy), explosions and the center of mass.', 'What goes bump must add up.', { mode: 'p', find: 'p' }),
  circular: physicsTool('circular', 'Circular motion', 'Centripetal force, banked curves, loops, Newton’s gravity and orbits.', 'Always falling, never landing.', { mode: 'centripetal', find: 'F' }),
  rotation: physicsTool('rotation', 'Rotation', 'Torque, balancing a seesaw, moments of inertia, spinning, and rolling races.', 'Use a longer wrench.', { mode: 'torque', find: 'tau' }),
  oscillations: physicsTool('oscillations', 'Oscillations', 'Springs and pendulums: period, frequency, top speed and energy, bouncing in real time.', 'Back and forth. And back. And forth.', { mode: 'spring', find: 'T' }),
  fluids: physicsTool('fluids', 'Fluids', 'Density, pressure under water, buoyancy (does it float?), and flow through pipes.', 'Ice floats. You’re welcome.', { mode: 'density', find: 'rho' }),
  stats: problemTool('stats', 'Mean, median, mode', 'Summary statistics for a list of numbers.', 'Three kinds of average walk into a bar. They disagree.', { list: '' }),
  sequences: problemTool('sequences', 'Sequences & series', 'Arithmetic and geometric: next term, nth term, sums.', 'Spot the pattern before it spots you.', { terms: '', n: '' }),
  // A UJI Core command line (src/terminal/). What it shows lives in the session, never in window
  // data (which is saved and synced on every change), so its data stays empty.
  formula: {
    type: 'formula',
    title: 'Formula',
    description: 'Type any formula, give the letters values with units, and UJI works it out with every step.',
    tip: 'Plug and chug, minus the chug.',
    size: { w: 480, h: 620 },
    min: { w: 340, h: 320 },
    resizable: true,
    isTask: true,
    // Matches EMPTY_SHEET in math/formula/sheet.ts, written out so this file stays free of solver imports for api/.
    initialData: () => ({ lines: '', values: {}, find: [], sigFigs: 3, angle: 'deg', ran: null, showWork: true, formulaId: null }),
    hasContent: (d) => nonEmpty(d.lines),
  },
  simulation: {
    type: 'simulation',
    title: 'Physics Sandbox',
    description: 'Drop in balls, blocks, springs, fans and magnets and play with them while time runs. Freeze it, slow it down, and measure anything.',
    tip: 'The lab where nothing breaks. Except the laws of physics, if you ask nicely.',
    size: { w: 780, h: 560 },
    min: { w: 480, h: 400 },
    resizable: true,
    singleton: true,
    // What's in it is saved in `setup` (physics/sandbox/model.ts); old windows' scenes still open.
    initialData: () => ({}),
    hasContent: (d) => !!(d.setup as { els?: unknown[] } | undefined)?.els?.length,
  },
  terminal: {
    type: 'terminal',
    title: 'Terminal',
    description: 'A command line that can drive the whole desk: open tools, solve, graph, and more.',
    tip: 'Type help. Or the Konami code, if you’re that kind of person.',
    size: { w: 640, h: 400 },
    min: { w: 320, h: 200 },
    resizable: true,
    singleton: true,
    undo: false,
    initialData: () => ({}),
    hasContent: () => false,
  },
  customize: {
    type: 'customize',
    title: 'Customize',
    description: 'Colors, backgrounds, fonts, text size, buttons, motion, windows and the screensaver.',
    tip: 'Make the desk yours. The math stays the same.',
    size: { w: 780, h: 640 },
    min: { w: 520, h: 420 },
    resizable: true,
    singleton: true,
    initialData: () => ({}),
    hasContent: () => false,
    // Its picks are settings, saved as they change; undo doesn't step through them.
    undo: false,
  },
  // BETA ONLY (see src/state/feedback.ts): tester feedback, opened from the bag's beta card.
  feedback: {
    type: 'feedback',
    title: 'Feedback',
    description: 'Tell us what broke or what you wish UJI did, and read what other testers said.',
    tip: 'Be honest. Be kind. Be specific.',
    size: { w: 420, h: 560 },
    min: { w: 300, h: 320 },
    resizable: true,
    singleton: true,
    // Nothing in it is worth a Ctrl+Z (the draft is a text box, which has its own).
    undo: false,
    initialData: () => ({}),
    hasContent: () => false,
  },
};

// A math topic window keeps its other modes' work under `modes` (store.switchMode): that counts as content too,
// judged by each mode's own tool.
for (const meta of Object.values(TOOLS)) {
  if (!meta.isTask) continue;
  const own = meta.hasContent;
  meta.hasContent = (d) => own(d) || Object.entries((d.modes as Record<string, Record<string, unknown>> | undefined) ?? {}).some(([t, md]) => !!TOOLS[t as WindowType]?.hasContent(md));
}
