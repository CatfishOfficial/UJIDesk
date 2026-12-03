import { describe, expect, it } from 'vitest';
import { rig } from './fakeEnv';
import { TIER_PHRASES } from './engine';
import type { Command } from './types';

const tick = () => new Promise((r) => setTimeout(r, 0));

/** A command that asks for two lines, like a program using input(). */
const asker: Command = {
  name: 'ask',
  group: 'shell',
  summary: 'test',
  async run(ctx) {
    const a = await ctx.readLine({ prompt: 'name? ' });
    const b = await ctx.readLine({ prompt: 'age? ' });
    ctx.print(`hello ${a} (${b})`);
  },
};
const slow: Command = { name: 'slow', group: 'shell', summary: 'test', run: (ctx) => ctx.sleep(10_000) };

describe('the terminal engine', () => {
  it('runs commands and explains unknown ones', async () => {
    const { eng, out } = rig();
    expect(await eng.run('echo hi there')).toBe(0);
    expect(out()).toContain('hi there');
    expect(await eng.run('nope')).toBe(127);
    expect(out()).toContain('Unknown command: "nope". Type "help" for a list.');
  });

  it('help lists commands by group, and explains one', async () => {
    const { eng, out } = rig();
    await eng.run('help');
    expect(out()).toMatch(/SHELL[\s\S]*alias/);
    await eng.run('help loop');
    expect(out()).toContain('Repeat a command (or chain) n times');
    await eng.run('sudohelp');
    expect(out()).toContain('Hidden commands');
    // The exit nags are easter eggs: in neither list.
    expect(out()).not.toMatch(/^\s+(quit|leave|bye|shutdown|end)\s/m);
    expect(out()).toMatch(/^\s+sudoconfig\s/m);
  });

  it('chains: ; always goes on, && stops at the first failure', async () => {
    const { eng, out } = rig();
    await eng.run('echo one ; nope ; echo two');
    expect(out()).toMatch(/one[\s\S]*Unknown[\s\S]*two/);
    await eng.run('nope && echo three');
    expect(out()).not.toMatch(/^three$/m);
  });

  it('aliases expand, can’t shadow real commands, and can’t loop forever', async () => {
    const { eng, out } = rig();
    await eng.run('alias hi=echo hello');
    await eng.run('hi world');
    expect(out()).toContain('hello world');
    expect(await eng.run('alias echo=help')).toBe(1);
    expect(out()).toContain('"echo" is already a real command');
    await eng.run('alias a=b');
    await eng.run('alias b=a');
    expect(await eng.run('a')).toBe(1);
    expect(out()).toContain('nested too deep');
  });

  it('remembers history, re-runs with !n and !!, and saves it', async () => {
    const { eng, out, store } = rig();
    await eng.run('echo first');
    await eng.run('echo second');
    await eng.run('!1');
    expect(out()).toMatch(/→ echo first\n.*first$/m);
    await eng.run('!!');
    // !1 runs (and remembers) echo first again; !! repeats that, which isn't a new entry.
    expect(JSON.parse(store.get('uji.terminal')!).history).toEqual(['echo first', 'echo second', 'echo first']);
    expect(eng.historyPrev('')).toBe('echo first');
    expect(eng.historyPrev('')).toBe('echo second');
    expect(eng.historyNext()).toBe('echo first');
    expect(eng.historyNext()).toBe('');
  });

  it('a running program can ask for lines; answers never go in history', async () => {
    const { eng, out, store } = rig({}, [asker]);
    const done = eng.run('ask');
    await tick();
    expect(eng.getSnapshot().state.awaiting).toMatchObject({ kind: 'line', prompt: 'name? ' });
    eng.submit('Ada');
    await tick();
    eng.submit('15');
    await done;
    expect(out()).toContain('hello Ada (15)');
    expect(JSON.parse(store.get('uji.terminal')!).history).toEqual(['ask']);
  });

  it('Ctrl+D ends input; Ctrl+C stops a program and empties the queue', async () => {
    const { eng, out } = rig({}, [asker, slow]);
    const a = eng.run('ask');
    await tick();
    eng.eof();
    await tick();
    eng.eof();
    await a;
    expect(out()).toContain('hello null (null)');

    eng.submit('slow');
    await tick();
    eng.submit('echo queued');
    expect(eng.getSnapshot().state).toMatchObject({ busy: true, queued: 1 });
    eng.interrupt();
    await tick();
    await tick();
    expect(eng.getSnapshot().state).toMatchObject({ busy: false, queued: 0 });
    expect(out()).toContain('^C');
    expect(out()).not.toMatch(/^queued$/m);
  });

  it('a command typed while another runs waits its turn', async () => {
    const quick: Command = { name: 'nap', group: 'shell', summary: 't', run: (ctx) => ctx.sleep(5) };
    const { eng, out } = rig({}, [quick]);
    eng.submit('nap');
    eng.submit('echo after');
    expect(eng.getSnapshot().state.queued).toBe(1);
    await new Promise((r) => setTimeout(r, 30));
    expect(out()).toMatch(/^after$/m);
  });

  it('keeps UJI Core’s confirmation tiers exactly', async () => {
    const { eng, out } = rig();
    const tryPurge = async (target: string, ...answers: string[]) => {
      const p = eng.run(`purge ${target}`);
      for (const a of answers) {
        await tick();
        eng.submit(a);
      }
      return p;
    };
    expect(await tryPurge('config', 'yes')).toBe(0);
    expect(await tryPurge('history', 'IKnowWhatImDoing')).toBe(1);
    expect(out()).toContain('Cancelled.');
    expect(await tryPurge('history', TIER_PHRASES[2])).toBe(0);
    expect(await tryPurge('all', TIER_PHRASES[3])).toBe(0);
    expect(out()).toContain('Everything purged. Fresh start.');
  });

  it('sudoseq answers every confirmation in its chain, after its own tier-4 check', async () => {
    const { eng, out } = rig();
    const p = eng.run('sudoseq purge history ; purge aliases');
    await tick();
    eng.submit(TIER_PHRASES[4]);
    expect(await p).toBe(0);
    expect(out()).toContain(`$ (sudoseq auto-confirm) ${TIER_PHRASES[2]}`);
    expect(out()).toContain('✓ aliases purged.');
  });

  it('loop repeats, up to its limit', async () => {
    const { eng, out } = rig();
    await eng.run('loop 3 echo x');
    expect(out().match(/^x$/gm)).toHaveLength(3);
    expect(await eng.run('loop 51 echo x')).toBe(1);
    expect(out()).toContain('exceeds the current max (50');
    await eng.run('sudoconfig maxLoop 9999');
    expect(out()).toContain('capped at 500');
  });

  it('sudoconfig scale sets the exact size, within reason', async () => {
    const { eng, desk, out } = rig();
    await eng.run('sudoconfig scale 87.5%');
    expect(desk.settings().uiScale).toBe(0.875);
    await eng.run('sudoconfig scale 175');
    expect(desk.settings().uiScale).toBe(1.75);
    await eng.run('sudoconfig scale 20');
    expect(out()).toContain('from 50% to 200%');
    expect(desk.settings().uiScale).toBe(1.75);
    await eng.run('sudoconfig scale big');
    expect(desk.settings().uiScale).toBe(1.75);
  });

  it('config: shows, sets, refuses, and has opinions about light mode', async () => {
    const { eng, out } = rig();
    await eng.run('config color amber');
    expect(eng.config('color')).toBe('amber');
    expect(await eng.run('config color pink')).toBe(1);
    await eng.run('config color lightmode');
    expect(out()).toContain('who uses light mode?');
    expect(await eng.run('config nope 1')).toBe(1);
  });

  it('pauses practice-blocked commands during a Challenge set', async () => {
    const blocked: Command = { name: 'cheat', group: 'problems', summary: 't', practice: 'block', run: (ctx) => ctx.print('ran') };
    const { eng, desk, out } = rig({}, [blocked]);
    desk.locked = true;
    expect(await eng.run('cheat')).toBe(1);
    expect(out()).toContain('paused while a practice set is going');
    desk.locked = false;
    await eng.run('cheat');
    expect(out()).toMatch(/^ran$/m);
  });

  it('Tab completes commands and their arguments', () => {
    const { eng } = rig();
    expect(eng.complete('cowsa').line).toBe('cowsa'); // not registered in the bare engine
    expect(eng.complete('his').line).toBe('history ');
    expect(eng.complete('config co')).toMatchObject({ line: 'config co', options: ['color', 'confirmTimeout'] });
    expect(eng.complete('config color am').line).toBe('config color amber ');
    expect(eng.complete('echo hi ; his').line).toBe('echo hi ; history ');
  });

  it('an effect (matrix) shows until dismissed, or until Ctrl+C', async () => {
    const fx: Command = { name: 'fx', group: 'fun', summary: 't', run: (ctx) => ctx.effect('matrix') };
    const { eng } = rig({}, [fx]);
    const a = eng.run('fx');
    await tick();
    expect(eng.getSnapshot().state.effect).toEqual({ name: 'matrix', label: 'press any key' });
    eng.endEffect();
    expect(await a).toBe(0);
    expect(eng.getSnapshot().state.effect).toBeNull();
    const b = eng.run('fx');
    await tick();
    eng.interrupt();
    await b;
    expect(eng.getSnapshot().state.effect).toBeNull();
  });

  it('copy takes the last command’s output; exit closes the window; the nags escalate', async () => {
    const { eng, desk } = rig();
    await eng.run('echo copy me');
    await eng.run('copy');
    expect(desk.calls).toContainEqual(['copy', 'copy me']);
    await eng.run('exit');
    expect(desk.calls).toContainEqual(['closeSelf']);
  });
});
