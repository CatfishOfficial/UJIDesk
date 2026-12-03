import { describe, expect, it } from 'vitest';
import { rig } from './fakeEnv';
import { funCommands } from './commands/fun';

describe('effects', () => {
  it('glitter, fire and fireworks each show their effect until ended', async () => {
    for (const name of ['glitter', 'fire', 'fireworks'] as const) {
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
