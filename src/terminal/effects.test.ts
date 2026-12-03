import { describe, expect, it } from 'vitest';
import { rig } from './fakeEnv';
import { funCommands } from './commands/fun';
import { TIER_PHRASES } from './engine';
import type { Command, EngineState } from './types';

const tick = () => new Promise((r) => setTimeout(r, 0));

/** Every loading state the terminal goes through while `fn` runs. */
async function watchLoading(eng: ReturnType<typeof rig>['eng'], fn: () => Promise<unknown>) {
  const seen: EngineState['loading'][] = [];
  const off = eng.subscribe(() => {
    const l = eng.getSnapshot().state.loading;
    if (seen[seen.length - 1] !== l) seen.push(l);
  });
  await fn();
  off();
  return seen;
}

describe('effects', () => {
  it('fire and fireworks previews show until ended', async () => {
    for (const name of ['fire', 'fireworks'] as const) {
      const { eng } = rig({}, funCommands);
      const running = eng.run(name);
      await Promise.resolve();
      expect(eng.getSnapshot().state.effect).toEqual({ name, label: 'press any key' });
      eng.endEffect();
      expect(await running).toBe(0);
      expect(eng.getSnapshot().state.effect).toBeFalsy();
    }
  });
});

describe('config glitter (UJI Core)', () => {
  it('is focus by default, and glitter is short for config glitter', async () => {
    const { eng, out } = rig({}, funCommands);
    expect(eng.config('glitter')).toBe('focus');
    await eng.run('glitter static');
    expect(eng.config('glitter')).toBe('static');
    expect(out()).toContain('✓ glitter set to "static".');
  });

  it('switching to lively sets off fireworks, and back to focus is boring', async () => {
    const { eng, out } = rig();
    await eng.run('config glitter lively');
    const id = eng.getSnapshot().state.fireworks;
    expect(id).toBeGreaterThan(0);
    eng.fireworksDone(id);
    expect(eng.getSnapshot().state.fireworks).toBe(0);
    // Already lively: no second show.
    await eng.run('config glitter lively');
    expect(eng.getSnapshot().state.fireworks).toBe(0);
    await eng.run('config glitter focus');
    expect(out()).toContain('boringgg~ :(');
  });

  it('a chain shows it is running, and nothing is left showing after', async () => {
    const { eng } = rig();
    const seen = await watchLoading(eng, () => eng.run('wait 5 ; wait 5'));
    expect(seen.some((l) => l?.label === 'RUNNING SEQUENCE...')).toBe(true);
    expect(eng.getSnapshot().state.loading).toBeNull();
  });

  it('one command on its own is not a sequence', async () => {
    const { eng } = rig();
    const seen = await watchLoading(eng, () => eng.run('wait 5'));
    expect(seen.filter(Boolean)).toEqual([]);
  });

  it('a purge burns first when lively, then burns down before it purges', async () => {
    const { eng, out } = rig();
    await eng.run('config glitter lively');
    const seen = await watchLoading(eng, async () => {
      const p = eng.run('purge history');
      await tick();
      eng.submit(TIER_PHRASES[2]);
      expect(await p).toBe(0);
    });
    expect(seen.filter(Boolean)).toEqual([
      { label: 'PURGING...', fire: true },
      { label: 'PURGING...', fire: true, ending: true },
    ]);
    expect(out()).toContain('✓ history purged.');
    expect(eng.getSnapshot().state.loading).toBeNull();
  });

  it('focus purges straight away, with nothing over the output', async () => {
    const { eng } = rig();
    const seen = await watchLoading(eng, async () => {
      const p = eng.run('purge aliases');
      await tick();
      eng.submit(TIER_PHRASES[2]);
      expect(await p).toBe(0);
    });
    expect(seen.filter(Boolean)).toEqual([]);
  });

  it('a late stop from a finished command can’t end a later one’s loading', async () => {
    let lateStop: () => void = () => {};
    const slow: Command = {
      name: 'slow',
      group: 'shell',
      summary: 't',
      run: (ctx) => {
        lateStop = ctx.loading('LOADING');
      },
    };
    const hold: Command = { name: 'hold', group: 'shell', summary: 't', run: (ctx) => ctx.sleep(30) };
    const { eng } = rig({}, [slow, hold]);
    await eng.run('slow');
    const running = eng.run('hold ; hold');
    await tick();
    await tick();
    expect(eng.getSnapshot().state.loading?.label).toBe('RUNNING SEQUENCE...');
    lateStop();
    expect(eng.getSnapshot().state.loading?.label).toBe('RUNNING SEQUENCE...');
    await running;
    expect(eng.getSnapshot().state.loading).toBeNull();
  });
});
