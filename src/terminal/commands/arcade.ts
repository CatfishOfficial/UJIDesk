import type { Command, CommandContext } from '../types';
import type { ArcadeInfo } from '../env';

/**
 * The arcade from the terminal: tokens, fish, decor and stickers. Read-only,
 * plus choosing among things already owned. Nothing here gives anything
 * away: no tokens, tickets, fish, decor or stickers.
 */

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** An item by its number in the list, its id, or (the start of) its name. */
function pick<T extends { id: string; name: string }>(list: T[], ref: string): T | null {
  const r = ref.trim().replace(/^#/, '').toLowerCase();
  if (!r) return null;
  if (/^\d+$/.test(r)) return list[Number(r) - 1] ?? null;
  return list.find((x) => x.id.toLowerCase() === r) ?? list.find((x) => x.name.toLowerCase() === r) ?? (list.filter((x) => x.name.toLowerCase().startsWith(r)).length === 1 ? list.find((x) => x.name.toLowerCase().startsWith(r))! : null);
}

function showFish(ctx: CommandContext, a: ArcadeInfo) {
  const owned = a.fish.filter((f) => f.owned).length;
  ctx.print(`${owned} of ${a.fish.length} fish caught.`, 'hl');
  ctx.table(
    a.fish.map((f, i) => (f.owned ? [`#${i + 1}`, f.name, f.rarity, `caught ×${f.caught}`, f.selected ? 'in the bowl' : ''] : [`#${i + 1}`, '???', '', '', ''])),
    { styles: [undefined, undefined, 'dim', 'dim', 'ok'] },
  );
  if (owned) ctx.print('"fish pick <number or name>" puts one in the bowl.', 'dim');
  else ctx.print('No fish yet: catch one on da Ship ("ship").', 'dim');
}

export const arcadeCommands: Command[] = [
  {
    name: 'tokens',
    aliases: ['stats'],
    group: 'arcade',
    summary: 'Your tokens, tickets and how much you have practised',
    run(ctx) {
      const a = ctx.env.arcade();
      ctx.table(
        [
          ['tokens', `${a.tokens}`, `${a.tokensEarned} earned in all`],
          ['problems solved', `${a.solved}`, ''],
          ['sets finished', `${a.setsFinished}`, ''],
          ['trips on da Ship', `${a.trips}`, ''],
          ['tickets', `${a.tickets.day} day · ${a.tickets.night} night`, ''],
          ['fish caught', `${a.fish.filter((f) => f.owned).length} of ${a.fish.length}`, ''],
          ['stickers', `${a.stickers.filter((s) => s.have).length} of ${a.stickers.length}`, ''],
        ],
        { styles: ['dim', 'hl', 'dim'] },
      );
      ctx.print('Tokens come from Challenge practice. The terminal can look, but it can’t add any.', 'dim');
    },
  },
  {
    name: 'fish',
    group: 'arcade',
    summary: 'Your fish collection, and which one is in the bowl',
    usage: 'fish [pick <number or name>]',
    complete: (i, _argv, env) => (i === 0 ? ['pick'] : i === 1 ? env.arcade().fish.filter((f) => f.owned).map((f) => f.id) : []),
    run(ctx) {
      const a = ctx.env.arcade();
      const [sub, ...rest] = ctx.argv;
      if (!sub) return void showFish(ctx, a);
      if (sub.toLowerCase() !== 'pick') {
        ctx.print(`fish doesn't know "${sub}". Try "fish" or "fish pick <name>".`, 'err');
        return 1;
      }
      const ref = rest.join(' ');
      if (!ref) {
        ctx.print('Which fish? Give its number or name from "fish".', 'err');
        return 1;
      }
      const f = pick(a.fish, ref);
      if (!f) {
        ctx.print(`No fish matches "${ref}". "fish" lists them.`, 'err');
        return 1;
      }
      if (!f.owned) {
        ctx.print("You haven't caught that one yet. Fish for it on da Ship.", 'err');
        return 1;
      }
      if (f.selected) return void ctx.print(`${f.name} is already in the bowl.`, 'dim');
      if (!ctx.env.arcadeOps.pickFish(f.id)) {
        ctx.print("You haven't caught that one yet.", 'err');
        return 1;
      }
      ctx.print(`✓ ${f.name} is in the bowl now.`, 'ok');
      if (!ctx.env.windows().some((w) => w.type === 'fishbowl')) ctx.print('"bowl" puts the fishbowl on the desk.', 'dim');
    },
  },
  {
    name: 'decor',
    group: 'arcade',
    summary: 'Your bowl decor, and what is in the bowl',
    usage: 'decor [toggle <number or name>]',
    complete: (i, _argv, env) => (i === 0 ? ['toggle'] : i === 1 ? env.arcade().decor.filter((d) => d.owned).map((d) => d.id) : []),
    run(ctx) {
      const a = ctx.env.arcade();
      const owned = a.decor.filter((d) => d.owned);
      const [sub, ...rest] = ctx.argv;
      if (!sub) {
        if (!owned.length) return void ctx.print('No decor yet. Some fish bring decor the first time you catch them, and some turns up on trips.', 'dim');
        ctx.table(
          owned.map((d) => [`#${owned.indexOf(d) + 1}`, d.name, d.shown ? 'in the bowl' : '']),
          { styles: [undefined, undefined, 'ok'] },
        );
        ctx.print(`${owned.length} of ${a.decor.length} found. "decor toggle <number or name>" puts one in the bowl or takes it out.`, 'dim');
        return;
      }
      if (sub.toLowerCase() !== 'toggle') {
        ctx.print(`decor doesn't know "${sub}". Try "decor" or "decor toggle <name>".`, 'err');
        return 1;
      }
      const ref = rest.join(' ');
      // Numbers count through what you own, the way "decor" lists it.
      const d = /^#?\d+$/.test(ref.trim()) ? pick(owned, ref) : pick(a.decor, ref);
      if (!d) {
        ctx.print(ref ? `No decor matches "${ref}". "decor" lists yours.` : 'Which decor? Give its number or name from "decor".', 'err');
        return 1;
      }
      if (!d.owned || !ctx.env.arcadeOps.toggleDecor(d.id)) {
        ctx.print("You don't have that one yet.", 'err');
        return 1;
      }
      ctx.print(d.shown ? `✓ Took ${d.name} out of the bowl.` : `✓ Put ${d.name} in the bowl.`, 'ok');
    },
  },
  {
    name: 'bowl',
    group: 'arcade',
    summary: 'Put the fishbowl on the desk',
    run(ctx) {
      if (!ctx.env.arcade().fish.some((f) => f.owned)) {
        ctx.print('The bowl is empty: catch a fish on da Ship first ("ship").', 'dim');
        return 1;
      }
      const open = ctx.env.windows().find((w) => w.type === 'fishbowl' && !w.minimized);
      if (open) {
        ctx.env.focus(open.id);
        ctx.env.pulse(open.id);
        return void ctx.print('✓ There’s the bowl.', 'ok');
      }
      ctx.env.openWindow('fishbowl');
      ctx.print('✓ Put the fishbowl on the desk.', 'ok');
    },
  },
  {
    name: 'ship',
    group: 'arcade',
    summary: 'Go to the ticket shop for a trip on da Ship',
    run(ctx) {
      ctx.env.openWindow('tripOnDaShip');
      const t = ctx.env.arcade().tickets;
      ctx.print(`✓ Opened da Ship. You have ${plural(t.day, 'day ticket')} and ${plural(t.night, 'night ticket')}.`, 'ok');
    },
  },
  {
    name: 'casino',
    aliases: ['luckyriver', 'gamble'],
    group: 'arcade',
    summary: 'Open Lucky River Casino (pretend tokens, no cash value)',
    run(ctx) {
      ctx.env.openWindow('casino');
      ctx.print(`✓ Opened Lucky River Casino. You have ${plural(ctx.env.arcade().tokens, 'token')} to play with. Pretend tokens only.`, 'ok');
    },
  },
  {
    name: 'stickers',
    aliases: ['sticker'],
    group: 'arcade',
    summary: 'Your stickers, and stick one on the desk',
    usage: 'stickers [place <name>]',
    complete: (i, _argv, env) => (i === 0 ? ['place'] : i === 1 ? env.arcade().stickers.filter((s) => s.have).map((s) => s.kind) : []),
    run(ctx) {
      const a = ctx.env.arcade();
      const [sub, ...rest] = ctx.argv;
      const list = a.stickers.map((s) => ({ ...s, id: s.kind }));
      if (!sub) {
        ctx.table(
          list.map((s, i) => [`#${i + 1}`, s.have ? s.name : '???', s.have ? (s.earn ? 'earned' : 'sticker sheet') : `earn it: ${s.earn}`]),
          { styles: [undefined, undefined, 'dim'] },
        );
        ctx.print('"stickers place <number or name>" sticks one on the desk.', 'dim');
        return;
      }
      if (sub.toLowerCase() !== 'place') {
        ctx.print(`stickers doesn't know "${sub}". Try "stickers" or "stickers place <name>".`, 'err');
        return 1;
      }
      const ref = rest.join(' ');
      const s = pick(list, ref);
      if (!s) {
        ctx.print(ref ? `No sticker matches "${ref}". "stickers" lists them.` : 'Which sticker? Give its number or name from "stickers".', 'err');
        return 1;
      }
      if (!s.have || !ctx.env.arcadeOps.placeSticker(s.kind)) {
        ctx.print(`You haven't earned that one yet${s.earn ? `: ${s.earn.charAt(0).toLowerCase()}${s.earn.slice(1)}` : ''}.`, 'err');
        return 1;
      }
      ctx.print(`✓ Stuck ${s.name} on the desk. Drag it wherever you like.`, 'ok');
    },
  },
];
