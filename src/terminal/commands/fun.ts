import type { Command } from '../types';

/*
 * cowsay, the logo and the hints come from UJI Core (UJIFrame, MIT License,
 * © CatfishOfficial), kept as they are, with a few hints pointed at UJI Desk.
 */

const HINTS = [
  'have you tried the konami code?',
  'sudo makes things... interesting.',
  'not everything is in the help menu.',
  'try pressing tab sometime.',
  'this terminal remembers more than you would think.',
  'you can teach it new tricks. look into alias.',
  'math class flashbacks? try solving something.',
  'exclamation marks are more useful than you would think.',
  'some commands only answer to sudo.',
];

/** UJI Core's cow: words wrapped at 38, then the bubble, then the cow. */
export function cowsay(msg: string): string {
  const maxW = 38;
  const lines: string[] = [];
  let cur = '';
  for (const w of msg.split(' ')) {
    if (cur && cur.length + 1 + w.length > maxW) {
      lines.push(cur);
      cur = w;
    } else cur = cur ? `${cur} ${w}` : w;
  }
  if (cur) lines.push(cur);
  const width = Math.max(...lines.map((l) => l.length));
  let bubble = ` ${'_'.repeat(width + 2)}\n`;
  lines.forEach((line, i) => {
    const padded = line.padEnd(width);
    if (lines.length === 1) bubble += `< ${padded} >\n`;
    else if (i === 0) bubble += `/ ${padded} \\\n`;
    else if (i === lines.length - 1) bubble += `\\ ${padded} /\n`;
    else bubble += `| ${padded} |\n`;
  });
  bubble += ` ${'-'.repeat(width + 2)}`;
  const cow = ['        \\   ^__^', '         \\  (oo)\\_______', '            (__)\\       )\\/\\', '                ||----w |', '                ||     ||'].join('\n');
  return `${bubble}\n${cow}`;
}

export const UJI_LOGO = [
  '     ___            ___               ',
  '    /\\__\\          /\\  \\        ___   ',
  '   /:/  /          \\:\\  \\      /\\  \\  ',
  '  /:/  /       ___ /::\\__\\     \\:\\  \\ ',
  ' /:/  /  ___  /\\  /:/\\/__/     /::\\__\\',
  '/:/__/  /\\__\\ \\:\\/:/  /     __/:/\\/__/',
  '\\:\\  \\ /:/  /  \\::/  /     /\\/:/  /   ',
  ' \\:\\  /:/  /    \\/__/      \\::/__/    ',
  '  \\:\\/:/  /                 \\:\\__\\    ',
  '   \\::/  /                   \\/__/    ',
  '    \\/__/                             ',
].join('\n');

const FORTUNES = [
  'A circle is just a polygon that never stopped adding sides.',
  'There are as many even numbers as whole numbers. Infinity is weird.',
  'The angles of a triangle add to 180°, unless you draw it on a ball.',
  '0.999… repeating is exactly 1. Not almost. Exactly.',
  '111111111 × 111111111 = 12345678987654321.',
  'A googol is 10^100. Google was named after a typo of it.',
  'Every whole number above 1 is a product of primes in exactly one way.',
  'π has been computed to trillions of digits. You need about 40 to measure the universe to an atom.',
  'In a room of 23 people, it’s more likely than not that two share a birthday.',
  'The word "hundred" comes from an old word that meant 120.',
  'Zero was a hard-won idea: many ancient number systems had no symbol for it.',
  'Shuffle a deck well and that order has almost certainly never existed before.',
];

const pick = <T,>(xs: T[]) => xs[Math.floor(Math.random() * xs.length)];

export const funCommands: Command[] = [
  {
    name: 'cowsay',
    group: 'fun',
    usage: 'cowsay [message]',
    summary: 'The important one',
    raw: true,
    run(ctx) {
      const text = cowsay(ctx.rest.trim() || pick(HINTS));
      ctx.printSpans([{ text }], { pre: true });
    },
  },
  {
    name: 'uji',
    aliases: ['logo'],
    group: 'fun',
    hidden: true,
    summary: 'Print the UJI Core logo',
    run: (ctx) => ctx.printSpans([{ text: UJI_LOGO, style: 'ok' }], { pre: true }),
  },
  { name: 'sudo', group: 'fun', hidden: true, summary: 'do superuser', run: (ctx) => ctx.print('superuser did') },
  { name: 'fortune', group: 'fun', summary: 'A math fact', run: (ctx) => ctx.print(pick(FORTUNES), 'gold') },
  // UJI Core's rain, until any key or click (src/components/tools/terminal/MatrixRain.tsx draws it).
  { name: 'matrix', group: 'fun', summary: 'You know what this does', run: (ctx) => ctx.effect('matrix') },
  // UJI Core's other animations (src/components/tools/terminal/Effects.tsx).
  // Glitter is a setting, as in UJI Core: "config glitter lively" brings the rain, the purge fire and the fireworks.
  {
    name: 'glitter',
    group: 'fun',
    hidden: true,
    usage: 'glitter [lively|focus|static]',
    summary: 'Short for config glitter',
    run: (ctx) => ctx.run(`config glitter${ctx.argv[0] ? ` ${ctx.argv[0]}` : ''}`),
  },
  // Previews of the purge fire and the lively fireworks, until a key or click (UJI Core's startpurge / startglitter).
  { name: 'fire', group: 'fun', hidden: true, summary: 'Preview the purge fire', run: (ctx) => ctx.effect('fire') },
  { name: 'fireworks', group: 'fun', hidden: true, summary: 'Preview the lively fireworks', run: (ctx) => ctx.effect('fireworks') },
  {
    name: 'blub',
    group: 'fun',
    hidden: true,
    summary: 'blub',
    run(ctx) {
      ctx.print('><((((º>   blub.', 'hl');
      ctx.print('(the fish in the bowl say hi. "open bowl" to visit.)', 'dim');
    },
  },
  { name: 'date', group: 'shell', summary: 'Today’s date', run: (ctx) => ctx.print(new Date(ctx.env.now()).toLocaleDateString(undefined, { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })) },
  { name: 'time', group: 'shell', summary: 'The time right now', run: (ctx) => ctx.print(new Date(ctx.env.now()).toLocaleTimeString()) },
  { name: 'version', group: 'shell', summary: 'Which terminal this is', run: (ctx) => ctx.print('UJI Core for UJI Desk (ported from UJIFrame, MIT)', 'dim') },
];
