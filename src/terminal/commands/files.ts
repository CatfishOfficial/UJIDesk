import type { Command, CommandContext } from '../types';
import type { NoteInfo } from '../env';

/**
 * Saved desks and notes. Both are named by their number in the list ("desks",
 * "notes") or by name: exactly, or the start of one name.
 */

const ago = (ms: number, now: number) => {
  const s = Math.max(0, Math.round((now - ms) / 1000));
  if (s < 60) return 'just now';
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} h ago`;
  const d = Math.round(h / 24);
  return d === 1 ? 'yesterday' : `${d} days ago`;
};

/** One item from a list, by number or name; null after saying why not. */
export function pickNamed<T extends { id: string; name: string }>(ctx: CommandContext, list: T[], ref: string, kind: string): T | null {
  const r = ref.trim().replace(/^#/, '');
  if (!r) {
    ctx.print(`Which ${kind}? Give its number or name ("${kind}s" lists them).`, 'err');
    return null;
  }
  if (/^\d+$/.test(r)) {
    const it = list[Number(r) - 1];
    if (!it) ctx.print(`There's no ${kind} #${r}. There ${list.length === 1 ? 'is 1' : `are ${list.length}`}.`, 'err');
    return it ?? null;
  }
  const q = r.toLowerCase();
  const exact = list.filter((x) => x.name.toLowerCase() === q);
  if (exact.length === 1) return exact[0];
  const starts = exact.length ? exact : list.filter((x) => x.name.toLowerCase().startsWith(q));
  if (starts.length === 1) return starts[0];
  if (!starts.length) {
    ctx.print(`No ${kind} called "${ref}".`, 'err');
    return null;
  }
  ctx.print(`"${ref}" could be:`, 'err');
  for (const x of starts.slice(0, 8)) ctx.print(`  #${list.indexOf(x) + 1}  ${x.name}`, 'dim');
  return null;
}

const DESK_SUBS = ['save', 'saveas', 'open', 'new', 'rename', 'dup', 'rm'];
const NOTE_SUBS = ['open', 'rename', 'dup', 'rm'];

const lines = (s: string) => s.split('\n').filter((l) => l.trim()).length;
const noteKind = (n: NoteInfo) => {
  const parts: string[] = [];
  if (n.code?.trim()) parts.push(`${lines(n.code)} line${lines(n.code) === 1 ? "" : "s"} of Python`);
  if (n.text.trim()) parts.push(`${lines(n.text)} line${lines(n.text) === 1 ? '' : 's'}`);
  return parts.join(', ') || 'a sketch';
};

function listNotes(ctx: CommandContext, notes: NoteInfo[], all: NoteInfo[], empty: string) {
  if (!notes.length) return void ctx.print(empty, 'dim');
  ctx.table(
    notes.map((n) => [`#${all.indexOf(n) + 1}`, n.name, noteKind(n)]),
    { styles: ['dim', 'hl', 'dim'] },
  );
}

export const fileCommands: Command[] = [
  {
    name: 'desks',
    group: 'files',
    summary: 'Your saved desks',
    run(ctx) {
      const desks = ctx.env.desks();
      if (!desks.length) return void ctx.print('No saved desks yet. "desk save" saves this one.', 'dim');
      const now = ctx.env.now();
      ctx.table(
        desks.map((d, i) => [`${d.current ? '*' : ' '}#${i + 1}`, d.name, `${d.windows} window${d.windows === 1 ? '' : 's'}`, ago(d.updatedAt, now)]),
        { styles: ['dim', 'hl', 'dim', 'dim'] },
      );
      if (desks.some((d) => d.current)) ctx.print('* is the desk you’re on.', 'dim');
    },
  },
  {
    name: 'desk',
    group: 'files',
    usage: 'desk save [name] | saveas [name] | open <n> | new | rename <n> <name> | dup <n> | rm <n>',
    summary: 'Save, switch, rename or delete desks',
    details: ['desk save           saves this board into its desk (or as a new one)', 'desk open 2         switches desks (this board is saved first)', 'desk new            a clean board (this one is saved first)', 'desk rm "Bio"       deletes a saved desk (you can undo)'],
    complete: (i, a, env) => (i === 0 ? DESK_SUBS : i === 1 && ['open', 'rename', 'dup', 'rm'].includes(a[0]) ? env.desks().map((d) => d.name) : []),
    async run(ctx) {
      const [sub = '', ...rest] = ctx.argv;
      const env = ctx.env;
      const desks = env.desks();
      switch (sub.toLowerCase()) {
        case 'save':
          return void ctx.print(`✓ Saved as ${env.deskOps.save(rest.join(' ') || undefined)}.`, 'ok');
        case 'saveas':
          return void ctx.print(`✓ Saved as a new desk: ${env.deskOps.saveAs(rest.join(' ') || undefined)}.`, 'ok');
        case 'new':
          env.deskOps.create();
          env.reopenTerminal();
          return void ctx.print('✓ Fresh desk (the last board was saved first).', 'ok');
        case 'open': {
          const d = pickNamed(ctx, desks, rest.join(' '), 'desk');
          if (!d) return 1;
          if (d.current) return void ctx.print(`You're already on ${d.name}.`, 'dim');
          env.deskOps.open(d.id);
          env.reopenTerminal();
          return void ctx.print(`✓ Switched to ${d.name}.`, 'ok');
        }
        case 'rename': {
          const d = pickNamed(ctx, desks, rest[0] ?? '', 'desk');
          const name = rest.slice(1).join(' ').trim();
          if (!d) return 1;
          if (!name) { ctx.print('Usage: desk rename <n> <new name>', 'err'); return 1; }
          env.deskOps.rename(d.id, name);
          return void ctx.print(`✓ Renamed to ${name.slice(0, 60)}.`, 'ok');
        }
        case 'dup': {
          const d = pickNamed(ctx, desks, rest.join(' '), 'desk');
          if (!d) return 1;
          env.deskOps.duplicate(d.id);
          return void ctx.print(`✓ Made ${d.name} copy.`, 'ok');
        }
        case 'rm': {
          const d = pickNamed(ctx, desks, rest.join(' '), 'desk');
          if (!d) return 1;
          if (!(await ctx.confirm(2, `This deletes the saved desk "${d.name}" (${d.windows} window${d.windows === 1 ? '' : 's'}). The board in front of you stays.`))) return 1;
          env.deskOps.remove(d.id);
          return void ctx.print(`✓ Deleted ${d.name}. (The toast has Undo.)`, 'ok');
        }
        default:
          ctx.print(`Usage: desk ${DESK_SUBS.join(' | ')}   ("desks" lists them)`, 'err');
          return 1;
      }
    },
  },
  {
    name: 'notes',
    group: 'files',
    usage: 'notes [search]',
    summary: 'Your saved notes (search by name or contents)',
    run(ctx) {
      const all = ctx.env.notes();
      const q = ctx.argv.join(' ').toLowerCase();
      const shown = q ? all.filter((n) => n.name.toLowerCase().includes(q) || n.text.toLowerCase().includes(q) || !!n.code?.toLowerCase().includes(q)) : all;
      listNotes(ctx, shown, all, q ? `No notes match "${q}".` : 'No saved notes yet. Save a scratchpad to make one.');
    },
  },
  {
    name: 'scripts',
    group: 'files',
    summary: 'Saved notes with Python in them ("py <name>" runs one)',
    run(ctx) {
      const all = ctx.env.notes();
      listNotes(ctx, all.filter((n) => n.code?.trim()), all, 'No scripts yet. Write some Python in a scratchpad (the </> button) and save it.');
    },
  },
  {
    name: 'note',
    group: 'files',
    usage: 'note open <n> | rename <n> <name> | dup <n> | rm <n>',
    summary: 'Open, rename, copy or delete a saved note',
    complete: (i, _a, env) => (i === 0 ? NOTE_SUBS : i === 1 ? env.notes().map((n) => n.name) : []),
    async run(ctx) {
      const [sub = '', ...rest] = ctx.argv;
      const env = ctx.env;
      const notes = env.notes();
      const s = sub.toLowerCase();
      if (!NOTE_SUBS.includes(s)) {
        ctx.print(`Usage: note ${NOTE_SUBS.join(' | ')}   ("notes" lists them)`, 'err');
        return 1;
      }
      const n = pickNamed(ctx, notes, s === 'rename' ? (rest[0] ?? '') : rest.join(' '), 'note');
      if (!n) return 1;
      if (s === 'open') {
        env.noteOps.open(n.id);
        return void ctx.print(`✓ Opened ${n.name}.`, 'ok');
      }
      if (s === 'rename') {
        const name = rest.slice(1).join(' ').trim();
        if (!name) { ctx.print('Usage: note rename <n> <new name>', 'err'); return 1; }
        env.noteOps.rename(n.id, name);
        return void ctx.print(`✓ Renamed to ${name.slice(0, 60)}.`, 'ok');
      }
      if (s === 'dup') {
        env.noteOps.duplicate(n.id);
        return void ctx.print(`✓ Made ${n.name} copy.`, 'ok');
      }
      if (!(await ctx.confirm(1, `This deletes the note "${n.name}".`))) return 1;
      env.noteOps.remove(n.id);
      ctx.print(`✓ Deleted ${n.name}. (The toast has Undo.)`, 'ok');
    },
  },
  {
    name: 'edit',
    group: 'files',
    usage: 'edit <note>',
    summary: 'Open a saved note (scripts open in Code mode)',
    complete: (i, _a, env) => (i === 0 ? env.notes().map((n) => n.name) : []),
    run(ctx) {
      const n = pickNamed(ctx, ctx.env.notes(), ctx.argv.join(' '), 'note');
      if (!n) return 1;
      ctx.env.noteOps.open(n.id);
      ctx.print(`✓ Opened ${n.name}.`, 'ok');
    },
  },
  {
    name: 'cat',
    group: 'files',
    usage: 'cat <note>',
    summary: 'Print a saved note’s text (and code)',
    complete: (i, _a, env) => (i === 0 ? env.notes().map((n) => n.name) : []),
    run(ctx) {
      const n = pickNamed(ctx, ctx.env.notes(), ctx.argv.join(' '), 'note');
      if (!n) return 1;
      if (n.text.trim()) for (const l of n.text.split('\n')) ctx.print(l);
      if (n.code?.trim()) {
        if (n.text.trim()) ctx.print('');
        for (const l of n.code.split('\n')) ctx.print(l, 'stdout');
      }
      if (!n.text.trim() && !n.code?.trim()) ctx.print('(Only sketches: "edit" opens it.)', 'dim');
    },
  },
];
