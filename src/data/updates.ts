/**
 * The update log: what changed in UJI, newest first. The backpack's What's new
 * page lists all of it, and the first visit after a new entry shows a small card
 * along the bottom of the screen (WhatsNewCard).
 *
 * Adding to it: every change a student would notice gets a line. Changes on the
 * same day join that day's entry. Write for students, the way the tips are
 * written. Secrets are hinted at, never explained ("something new is hiding in
 * the grapher", not how to find it). Leave out behind-the-scenes work.
 */
export interface Update {
  /** The date, or the date with -b, -c… if a day ever needs a second entry. */
  id: string;
  /** YYYY-MM-DD. An entry covering a few days carries the last one. */
  date: string;
  title: string;
  /** One to six short, plain sentences. */
  items: string[];
}

export const UPDATES: Update[] = [
  {
    id: '2026-12-31-g',
    date: '2026-12-31',
    title: 'Binary, hex and split fractions',
    items: [
      'Fractions & factors has a Binary tab. It goes between binary, octal, decimal and hex, and shows the dividing. Or just type “25 to binary”.',
      'Rational expressions has a Split up tab for partial fractions, like (3x + 5)/((x + 1)(x + 2)).',
      'Arcs and sectors take radians: type 2 rad or π/3 for the angle.',
      'Type “monthly payment 20000 loan 6% 5 years”. Interest and payments go to the cent.',
      'Ask for a perpendicular bisector, the vertex of y = |x − 3| + 2, or 0.1666… as a fraction.',
    ],
  },
  {
    id: '2026-12-31-f',
    date: '2026-12-31',
    title: 'Net ionic, and more factoring',
    items: [
      'Balancing equations has a Net ionic tab. Type what you’re mixing, like AgNO3 + NaCl, and it finds the products, what dissolves, and which ions only watch.',
      'Ask “is PbI2 soluble in water” or “what happens when you mix vinegar and baking soda”.',
      'End a typed formula with the unit you want: “KE = 1/2 m v^2, m = 2 kg, v = 30 m/s, KE in kJ”.',
      'Polynomials factors with more than one letter, like ax + ay + bx + by.',
      'Type “graph y = x^2 and y = 2x + 1” and both go on the graph.',
      'Short physics and chemistry questions work too, like “how long does it take a ball to fall 20 m”.',
    ],
  },
  {
    id: '2026-12-31-e',
    date: '2026-12-31',
    title: 'Best-fit lines, and range',
    items: [
      'Data has a Best-fit line tab under Spread: slope, intercept, how strong the pattern is, and a prediction.',
      'Functions gives the range next to the domain.',
      'sin(π/3) is worked out in radians. The calculator offers to switch when it’s set to degrees.',
      'Type “reflect (3, 4) over the x axis”, “remainder when x^3 − 2x + 1 is divided by x − 2” or “95% confidence interval mean 50 sd 10 n 25”.',
      'When UJI can’t tell which tool you need, it offers to ask the AI.',
      'UJI opens faster.',
    ],
  },
  {
    id: '2026-12-31-d',
    date: '2026-12-31',
    title: 'Names and formulas',
    items: [
      'Type “name CuSO4” or “formula of calcium phosphate”. Bonding shows how the charges build the name.',
      'Any tool that wants a formula takes a name now: molar mass of iron(III) nitrate.',
      'Ask for the shape of CH4, or whether water is polar.',
      'Sequences finds patterns like 1, 4, 9, 16 and 1, 1, 2, 3, 5.',
      'Lines lists the slope of every parallel and perpendicular line.',
      'Rearrange anything in one line: solve d = rt for t.',
    ],
  },
  {
    id: '2026-12-31-c',
    date: '2026-12-31',
    title: 'Simplify, and type in a hurry',
    items: [
      'Polynomials has a Simplify tab: open the brackets and join like terms, with any letters. 3(2x − 5) + 4x, or 5a + 2b − 3a.',
      'It has a Factor tab too, for cubes, four terms and higher powers.',
      'Derivatives does the second and third one.',
      'DNA has a Copy tab for the other strand or the mRNA.',
      'Short questions work: “torque of 20 N at 0.5 m”, “y intercept of 2x + 3y = 12”, “power of 120v at 2a”.',
      'The line under the type box answers what you asked. “Vertex of…” gives the vertex.',
    ],
  },
  {
    id: '2026-12-31-b',
    date: '2026-12-31',
    title: 'Paste the whole question',
    items: [
      'The type box reads a lot more word problems the way homework words them, and shows the answer while you type. It grows to fit a long one.',
      'Word problems has a new tab, Two numbers: “the sum is 31 and one is 5 less than 3 times the other”. It does rectangles too.',
      '“On the moon” and “use g = 10” count now.',
      'Ask it backwards: the radius from the area, or the price before the discount.',
      'Dice and cards: “a sum of 7 or 11”, “an ace or a heart”.',
      'Integrals finds the average height of a curve.',
    ],
  },
  {
    id: '2026-12-31-a',
    date: '2026-12-31',
    title: 'Type math the way you write it',
    items: [
      'sin 2x, cos²x, 3tan 2x, ln 3x and log₂x all mean what they mean on paper, in every tool and the calculator. sin 2x used to come out as sin(2) times x.',
      'Type “dy/dx = 2x” or “f(x) = x³, find f′(2)” in the type box.',
      'Absolute Value solves problems with bars anywhere, like |x − 1| + |x + 2| = 5.',
      'Logarithms solves ln(x) + ln(x − 3) = 2 and keeps the e in the answer.',
      'More answers stay exact: x⁴ − 5x² + 6 gives ±√2 and ±√3, and tangent lines keep their π, √ and ln.',
    ],
  },
  {
    id: '2026-12-30-h',
    date: '2026-12-30',
    title: '15 new looks',
    items: [
      'Open Customize → Looks. They’re sorted into Quiet, Down to work, Somewhere else and Loud.',
      'Quiet ones: Sand Garden, where the mouse is a rake, Satin, Rainy Day and Snow Day.',
      'For working: Blueprint, Chalk, Transit and Terminal.',
      'Go somewhere: Meadow, Deep End and Night Market. Meadow has fireflies at night.',
      'Loud ones: Varsity, Primary, Forge and Desktop ’98.',
      'Every background, window style and button in them can be mixed with the rest.',
    ],
  },
  {
    id: '2026-12-30-g',
    date: '2026-12-30',
    title: 'Just start typing',
    items: [
      'Type or paste a problem anywhere on an empty bit of desk. The answer shows while you type.',
      'The box in your backpack finds tools by name too, even misspelled.',
      'It reads more everyday homework, like “15% of 80” or “momentum of a 2 kg ball at 3 m/s”.',
      'New tools: Fractions & factors, and Limits. Right-click the desk to put any tool right there.',
      '“Fits these too” under an answer lists every tool that can use it. If nothing is left to type, it’s solved when it opens.',
      'Lessons and practice take your answer however you write it: 36 ft², = 36, 8.95 × 10^2 or 17/4.',
    ],
  },
  {
    id: '2026-12-30-f',
    date: '2026-12-30',
    title: 'Pick up any answer',
    items: [
      'Click an answer to copy it. The next box you click into offers to paste it, already in that box’s unit.',
      'Or drag the answer into a box, a calculator, a graph or your notes. It goes in as a plain number.',
      'Hold Shift while you drag to keep the two linked. You’ll see a cord when it will stay tied.',
      'Two answers, like x = 3 or x = −2, pick up one at a time. A calculator’s answer works too.',
      'Drag onto a window that’s partly covered and wait a moment: it comes to the front.',
      'Fixed: very small numbers like 9.11e-31 no longer turn into 0, and long answers aren’t cut off in small windows.',
    ],
  },
  {
    id: '2026-12-30-e',
    date: '2026-12-30',
    title: 'Name anything in the Scratchpad',
    items: [
      'Type <a=5> to name a number, then use {a} below it. Change a and everything that uses it follows.',
      'Drag a result from your notes onto a solver’s box to copy it. Hold Shift, or click Link after, and the box and its answer keep up.',
      'Point at a result, or tap it, to see where it came from and send it somewhere.',
      'Give a window a nickname from its link button. Then {rocket.v/car.v} compares two of them.',
      'Type <a=5,0..10,0.5> for a slider right in your notes.',
      'Make your own function with <double(x)=2*x>, or let {if(a>10,"High","Low")} pick the words.',
    ],
  },
  {
    id: '2026-12-30-d',
    date: '2026-12-30',
    title: 'A Scratchpad that keeps up',
    items: [
      'Link a solver to the Scratchpad and type [v] to put in its v as it is now, or {v} for one that changes when the solver does.',
      'Both do math. {f*λ} multiplies, {v-[v]} shows how much v has changed, and {v>20 m/s} turns green, yellow or red.',
      'Name a number to use it again: <start=[v]>, then {v-start}.',
      'Pick how it looks: {v:2} for decimals, {v->mph} for another unit.',
      'Click a result to see its letters. Double-click to change it, freeze it or make it live.',
      'Letters in your notes don’t light up on their own now. Type one by itself and UJI offers to put it in. The { } button has the whole list.',
    ],
  },
  {
    id: '2026-12-30-c',
    date: '2026-12-30',
    title: 'Tools that work together',
    items: [
      'Graph it now asks where: a new graph, or one that’s already open. Each open graph shows its number so you can tell which is which.',
      'New on every answer: Use this in…, which opens a tool that goes with it, linked and filled in. If a number you used changes, its box shows the new one.',
      'Send a ramp, throw, spring, pendulum, pulley or crash to the Physics Sandbox and watch it happen. Link a graph to draw what its probes read.',
      'Link Distance, Vectors, Circles or lots of others to a graph to see their points and shapes. Click a crossing there to use it in a solver.',
      'Equations, triangles, vectors, lists and lab readings move in one click. So do balanced reactions and how many moles you have.',
      'Type ans in any box linked to a Calculator, then Enter or Space. Its last answer drops in, glows, and is just a number from then on.',
    ],
  },
  {
    id: '2026-12-30-b',
    date: '2026-12-30',
    title: 'Small tools join in',
    items: [
      'The stopwatch has laps now, and shows hundredths when you pause it. Link it to a solver to use your times.',
      'Click or drag on the Ruler to measure. Link it to a solver and it marks the answer at its real size.',
      'Write a list like x = 3, 5, 8 in the Scratchpad and linked tools can use it.',
      'Use this in… can put just the answer on a sticky note.',
      'In the Terminal, calc can use numbers from linked windows. Type linked to see them.',
    ],
  },
  {
    id: '2026-12-30',
    date: '2026-12-30',
    title: 'A lot more solvers',
    items: [
      'Nearly 100 new solvers, for physics, chemistry, biology, earth science, calculus, statistics and the rest of high school math. All with steps and lessons.',
      'Lots of their pictures move. Turn solids, drag corners, tip lenses, pour acid, or flip a million coins.',
      'New: Physics Sandbox. Build something out of balls, ramps, springs, magnets and fans, and see what it does.',
      'New: Formula. Type any formula with units and UJI works it out.',
      'Type or snap a problem and UJI picks the right solver, for the new ones too.',
      'The backpack is sorted by subject now, and Triangles is split into smaller tools you type right on. x + 45 works too. Can’t find one? Search for it.',
    ],
  },
  {
    id: '2026-12-28-b',
    date: '2026-12-28',
    title: 'Under the stars',
    items: [
      'New background: Stars. The Milky Way drifts by in pixels, twinkles, and sparkles under your cursor.',
      'New look: Stargazer. Purple glass windows under the stars, buttons with a star running round the edge, and soft night sounds.',
    ],
  },
  {
    id: '2026-12-28',
    date: '2026-12-28',
    title: 'Make the desk yours',
    items: [
      'New: Customize, in Settings. Change colors, backgrounds, fonts, windows, buttons, motion and sounds, or pick one of six ready-made looks.',
      'Switches, sliders, menus and windows all move more smoothly. If your computer struggles, Settings → Effects turns things down.',
      'Step away for 5 minutes and the desk dims to a screensaver with the time and a tip. Change the wait or add your weather in Customize.',
      'The photo reader checks again when it isn’t sure, crops worksheets, and lets you tell UJI when it read your photo wrong.',
      'The fishbowl is real glass now, and the send button on Feedback has a trick.',
      'The exam calculator is gone. Scientific does everything it did.',
    ],
  },
  {
    // -b: the fonts joined this entry after its first version was already out, so it shows again.
    id: '2026-12-23-b',
    date: '2026-12-23',
    title: 'UJI’s own fonts',
    items: [
      'UJI has its own fonts now: Dreamdrunk for menus and buttons, a serif for math, and a finer one for small print.',
      'Pick a different main font in Settings → Font.',
      'Something hidden in the Terminal got a cleaner look.',
    ],
  },
  {
    id: '2026-12-11',
    date: '2026-12-11',
    title: 'What’s new',
    items: [
      'This page! Every update to UJI is listed here, newest first. Find it on the backpack’s first page.',
      'Lucky River Casino: gambler’s grace comes back after any win, not just once.',
      'High card, low card now pays 3x for three right calls.',
      'Something new is hiding in the grapher.',
    ],
  },
  {
    id: '2026-12-10',
    date: '2026-12-10',
    title: 'Duck Derby',
    items: [
      'New at Lucky River Casino: Duck Derby. Pick one of five ducks. 1st pays 3x, 2nd 1.2x and 3rd 0.6x.',
      'The casino lobby is now a two-by-two grid of games.',
      'Slots pay a pair about 18% of the time and three alike about 2.5%, and quietly warm up after a long dry spell.',
      'Roulette’s green pays 10x.',
      'Big bets no longer push the play button off the table, and long totals shrink to fit.',
      'Chips flying through the air don’t get stuck on screen anymore.',
    ],
  },
  {
    id: '2026-12-09',
    date: '2026-12-09',
    title: 'Master Fish & unlimited practice',
    items: [
      'Practice has an Unlimited length that keeps going until you end the set.',
      'Sticky notes know how to party.',
      'Australian Fish: a night legendary that swims upside down. Try clicking it.',
      'Master Fish: a secret legendary with a cap, a tassel and a gold medal. Master every practice topic to find it.',
      'Gambler’s grace: down to 1 to 4 tokens, you’re rounded up to 5 for one more play.',
      'Roulette pays 2x for red or black.',
    ],
  },
  {
    id: '2026-12-08',
    date: '2026-12-08',
    title: 'Lucky River Casino opens',
    items: [
      'Lucky River Casino: spend your tokens on slots, cards and roulette, all in red, black and pixel art. It’s in the backpack’s top bar.',
      'Trip on da Ship has new harbor colors.',
    ],
  },
  {
    id: '2026-12-07',
    date: '2026-12-07',
    title: 'Centroids & Thrift Fish',
    items: [
      'New tool: Centroids. Find where a triangle’s medians cross, on a grid or along a median.',
      'Thrift Fish wears several outfits at once and changes them every two minutes. Click it for a new look.',
      'Big Fish looks like its icon in the bowl, and the wackiest fish are now labeled Mythical.',
    ],
  },
  {
    id: '2026-12-06',
    date: '2026-12-06',
    title: 'A whole lot of fish',
    items: [
      'Dozens of new fish to catch on da Ship, many with their own tricks in the bowl.',
      'Wacky fish like Black Hole Fish, 4D Fish, Fractal Fish and a School Bus.',
      'Secret fish you find in other ways, and seasonal fish that only bite at certain times of year.',
      'Fish are sorted by rarity wherever they’re listed.',
      'Tickets bought at the other time of day’s price have better odds.',
    ],
  },
  {
    id: '2026-12-05',
    date: '2026-12-05',
    title: 'Lewis dots',
    items: [
      'The periodic table shows each element’s Lewis dot structure.',
      'Notes are backed up to your account, and UJI says so when they aren’t.',
      'Something is hiding in the backpack. Don’t be gentle with it.',
    ],
  },
  {
    id: '2026-12-04',
    date: '2026-12-04',
    title: 'Bonding & molecules',
    items: [
      'New Bonding window: ionic and covalent bonds, Lewis diagrams, polarity and a 3D molecule you can spin.',
      'The periodic table has compounds and a Bond button, and the Atom model shows valence electrons and charge.',
      'New tools: Solve for x and Triangle angles. Pythagorean problems can now take more than one step.',
      'The calculator gives exact answers with roots and π.',
      'Line solvers draw a live graph, and you type values straight onto the figure in the shape solvers.',
      'A Small text size in Settings, and every AI answer comes back within 30 seconds.',
    ],
  },
  {
    id: '2026-12-03',
    date: '2026-12-03',
    title: 'The Terminal',
    items: [
      'The Terminal: a command line on your desk that can open tools, solve problems and change settings.',
      'Run Python in the Terminal, or in the scratchpad’s new Code mode.',
      'Ask the AI anything with ai, and save any window as data with export.',
      'Glitter, fire and fireworks, if you know where to look.',
      'UJI moved to desk.uji.website on December 7.',
    ],
  },
  {
    id: '2026-12-02',
    date: '2026-12-02',
    title: 'The new grapher',
    items: [
      'The graph paper is now a full grapher, and it replaces the graphing calculator.',
      'Fit a curve to a table: nine kinds of regression, with R² and residuals.',
      'Limits, inverse functions, shaded areas, and holes in rational curves.',
      'Ctrl+Z and Ctrl+Y undo and redo across the whole app.',
      'Beta feedback has its own window at the top of the backpack.',
    ],
  },
  {
    id: '2026-12-01',
    date: '2026-12-01',
    title: 'Smarter photo reader',
    items: [
      'New tools: Triangle midsegments, and Isosceles & equilateral triangles.',
      'The photo reader reads the numbers on a figure, shows what it’s reading as it goes, and can read more carefully if it got it wrong.',
      'When the reader is sure of every number, the tool opens straight away.',
      'Install UJI as an app, and open it without the internet.',
      'Beta testers can send feedback and read what everyone else said.',
    ],
  },
  {
    id: '2026-10-22',
    date: '2026-10-22',
    title: 'Chemistry',
    items: [
      'New tool: Electron configuration, linked from the periodic table.',
      'Pick several elements at once with Shift+click or a typed list, then color the table by block or a trend.',
      'Windows always open fully on screen.',
    ],
  },
  {
    id: '2026-10-16',
    date: '2026-10-16',
    title: 'Accounts',
    items: [
      'Sign in to keep your tokens, fish, settings and desks on every device.',
      'Save scratchpad pages as notes, with a Notes tab to find them again.',
      'A tip along the bottom of the screen each time UJI opens.',
    ],
  },
  {
    id: '2026-10-15',
    date: '2026-10-15',
    title: 'UJI opens',
    items: [
      'A math whiteboard with a backpack full of tools, lessons and Challenge practice.',
      'Earn tokens and stickers, and spend tokens on tickets for Trip on da Ship.',
      'Snap a photo of a problem and UJI opens the right tool.',
      'Windows snap into place, and Tidy up arranges them all.',
      'Text size in Settings makes everything bigger.',
    ],
  },
];

export const LATEST_UPDATE = UPDATES[0].id;

/** The updates newer than the last one seen, newest first. Nothing seen yet means just the newest. */
export function unseenUpdates(lastSeen: string | null | undefined): Update[] {
  if (!lastSeen) return UPDATES.slice(0, 1);
  return UPDATES.filter((u) => u.id > lastSeen);
}

/**
 * What UJI shows along the bottom of the screen as it opens: nothing on the very
 * first visit (the backpack opens instead), the What's new card after an update,
 * and otherwise the next tip. One at a time, so they never stack.
 */
export function launchNotice(s: { seenWelcome: boolean; lastSeenUpdate?: string | null }): 'none' | 'whatsNew' | 'tip' {
  if (!s.seenWelcome) return 'none';
  return unseenUpdates(s.lastSeenUpdate).length ? 'whatsNew' : 'tip';
}

const MONTHS =['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "Dec 10", with the year only when it isn't this year. */
export function updateDate(date: string, now = new Date()): string {
  const [y, m, d] = date.split('-').map(Number);
  const short = `${MONTHS[m - 1]} ${d}`;
  return y === now.getFullYear() ? short : `${short}, ${y}`;
}
