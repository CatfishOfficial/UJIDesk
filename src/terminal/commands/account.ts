import type { Command, CommandContext } from '../types';

/**
 * The account, from the terminal. Signing in never happens here (no passwords
 * typed into a terminal's scrollback): login / signup / forgot open the same
 * account window Settings does.
 */

const SYNC_WORDS = { idle: 'not synced yet', saving: 'saving…', saved: 'everything is saved to your account', offline: 'offline: changes will save when you’re back', error: 'the last save didn’t work' } as const;

function needsAccounts(ctx: CommandContext): boolean {
  const s = ctx.env.account().status;
  if (s === 'off') {
    ctx.print('Accounts aren’t set up in this copy of UJI.', 'dim');
    return true;
  }
  if (s === 'loading') {
    ctx.print('Still checking your account. Try again in a second.', 'dim');
    return true;
  }
  return false;
}

const auth = (name: string, mode: 'signIn' | 'signUp' | 'forgot', summary: string, aliases?: string[]): Command => ({
  name,
  aliases,
  group: 'account',
  summary,
  run(ctx) {
    if (needsAccounts(ctx)) return 1;
    if (ctx.env.account().status === 'signedIn' && mode !== 'forgot') return void ctx.print(`You're already signed in as ${ctx.env.account().email}.`, 'dim');
    ctx.env.openAuth(mode);
  },
});

export const accountCommands: Command[] = [
  {
    name: 'whoami',
    group: 'account',
    summary: 'Who’s signed in, and whether it’s all saved',
    run(ctx) {
      const a = ctx.env.account();
      if (a.status === 'off') return void ctx.print('guest (accounts aren’t set up in this copy of UJI)');
      if (a.status === 'loading') return void ctx.print('checking…', 'dim');
      if (a.status === 'signedOut') return void ctx.print('guest: everything is saved on this device only. "login" or "signup" to back it up.');
      ctx.printSpans([{ text: a.email ?? 'signed in', style: 'hl' }]);
      ctx.print(SYNC_WORDS[a.sync], a.sync === 'error' ? 'err' : a.sync === 'offline' ? 'warn' : 'dim');
    },
  },
  auth('login', 'signIn', 'Sign in (opens the account window)', ['signin']),
  auth('signup', 'signUp', 'Make an account (opens the account window)'),
  auth('forgot', 'forgot', 'Reset a forgotten password'),
  {
    name: 'sync',
    group: 'account',
    summary: 'Save everything to your account now',
    async run(ctx) {
      if (needsAccounts(ctx)) return 1;
      if (ctx.env.account().status !== 'signedIn') return void ctx.print('Sign in first ("login"): there’s no account to sync with.', 'dim');
      ctx.print('Syncing…', 'dim');
      try {
        await ctx.env.syncNow();
      } catch {
        /* the account's sync state says what happened */
      }
      const s = ctx.env.account().sync;
      ctx.print(s === 'saved' ? '✓ Everything is saved to your account.' : `Sync: ${SYNC_WORDS[s]}.`, s === 'saved' ? 'ok' : s === 'error' ? 'err' : 'warn');
      return s === 'saved' ? 0 : 1;
    },
  },
  {
    name: 'logout',
    aliases: ['signout'],
    group: 'account',
    summary: 'Sign out (saves first, then clears this device)',
    async run(ctx) {
      if (needsAccounts(ctx)) return 1;
      const a = ctx.env.account();
      if (a.status !== 'signedIn') return void ctx.print('You’re not signed in.', 'dim');
      if (!(await ctx.confirm(2, `Sign out of ${a.email}? Everything is saved to your account first, then this device is cleared (desks, notes, tokens, the terminal's history).`))) return 1;
      await ctx.env.signOut();
      if (ctx.env.account().status === 'signedIn') {
        ctx.print('Still signed in: your latest changes couldn’t be saved first. Try again when you’re online.', 'warn');
        return 1;
      }
    },
  },
  // BETA ONLY (see src/state/feedback.ts).
  {
    name: 'feedback',
    group: 'account',
    usage: 'feedback <message> | feedback ls [n] | feedback open',
    summary: 'Tell us what’s broken or what you’d like (beta)',
    raw: 'line',
    async run(ctx) {
      const fb = ctx.env.feedback;
      const text = ctx.rest.trim();
      const [first, second] = ctx.argv;
      if (!text || (first === 'open' && ctx.argv.length === 1)) {
        ctx.env.openWindow('feedback');
        return void ctx.print('✓ Opened the feedback window. Or type: feedback <message>', 'ok');
      }
      if (!fb.ready) {
        ctx.print('Feedback isn’t set up in this copy of UJI.', 'err');
        return 1;
      }
      if (first === 'ls' && (ctx.argv.length === 1 || (ctx.argv.length === 2 && /^\d+$/.test(second)))) {
        const r = await fb.load();
        if ('error' in r) {
          ctx.print(r.error, 'err');
          return 1;
        }
        const n = Math.min(50, Number(second) || 10);
        if (!r.entries.length) return void ctx.print('No feedback yet.', 'dim');
        for (const e of r.entries.slice(0, n)) {
          ctx.print(new Date(e.createdAt).toLocaleString(), 'dim');
          for (const l of e.body.split('\n')) ctx.print(`  ${l}`);
        }
        if (r.entries.length > n) ctx.print(`(${r.entries.length - n} more: "feedback ls ${Math.min(50, n + 20)}")`, 'dim');
        return;
      }
      if (text.length > 4000) {
        ctx.print(`That's ${text.length - 4000} characters too long (the limit is 4000).`, 'err');
        return 1;
      }
      ctx.print('Sending…', 'dim');
      const err = await fb.send(text);
      if (err) {
        ctx.print(err, 'err');
        return 1;
      }
      ctx.print('✓ Sent. Thanks!', 'ok');
    },
  },
];
