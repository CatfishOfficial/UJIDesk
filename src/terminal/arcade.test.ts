import { describe, expect, it } from 'vitest';
import { rig, win } from './fakeEnv';
import { arcadeCommands } from './commands/arcade';

const setup = (over = {}) => rig(over, arcadeCommands);
const acted = (calls: [string, ...unknown[]][]) => calls.filter((c) => ['pickFish', 'toggleDecor', 'placeSticker', 'openWindow'].includes(c[0]));

describe('arcade commands', () => {
  it('shows tokens and progress, read-only', async () => {
    const { eng, desk, out } = setup();
    expect(await eng.run('tokens')).not.toBe(1);
    expect(out()).toMatch(/tokens\s+42\s+120 earned in all/);
    expect(out()).toMatch(/tickets\s+1 day · 0 night/);
    expect(out()).toMatch(/fish caught\s+2 of 3/);
    await eng.run('stats');
    expect(acted(desk.calls)).toEqual([]);
  });

  it('lists fish, hiding the ones not caught yet', async () => {
    const { eng, out } = setup();
    await eng.run('fish');
    expect(out()).toContain('Performative Male Fish');
    expect(out()).toContain('in the bowl');
    expect(out()).toContain('???');
    expect(out()).not.toContain('Secret Fish');
  });

  it('picks an owned fish, by number or name', async () => {
    const { eng, desk, out } = setup();
    expect(await eng.run('fish pick gold')).not.toBe(1);
    expect(desk.calls).toContainEqual(['pickFish', 'gold']);
    expect(out()).toContain('Goldie is in the bowl now');
    expect(out()).toContain('"bowl" puts the fishbowl on the desk');
    await eng.run('fish pick 2');
    expect(desk.calls.filter((c) => c[0] === 'pickFish')).toHaveLength(2);
  });

  it('refuses a fish that is not caught yet, without asking the desk', async () => {
    const { eng, desk, out } = setup();
    expect(await eng.run('fish pick 3')).toBe(1);
    expect(await eng.run('fish pick secret')).toBe(1);
    expect(await eng.run('fish pick Secret Fish')).toBe(1);
    expect(out()).toContain("haven't caught that one yet");
    expect(acted(desk.calls)).toEqual([]);
    expect(await eng.run('fish pick nobody')).toBe(1);
  });

  it('toggles owned decor only', async () => {
    const { eng, desk, out } = setup();
    await eng.run('decor');
    expect(out()).toContain("Women's literature");
    expect(out()).not.toContain('Castle');
    expect(await eng.run('decor toggle 1')).not.toBe(1);
    expect(desk.calls).toContainEqual(['toggleDecor', 'books']);
    expect(out()).toContain("Put Women's literature in the bowl");
    expect(await eng.run('decor toggle castle')).toBe(1);
    expect(desk.calls.filter((c) => c[0] === 'toggleDecor')).toHaveLength(1);
  });

  it('places stickers you have, and says how to earn the rest', async () => {
    const { eng, desk, out } = setup();
    await eng.run('stickers');
    expect(out()).toContain('earn it: Finish 3 sets');
    expect(await eng.run('sticker place nice')).not.toBe(1);
    expect(desk.calls).toContainEqual(['placeSticker', 'nice']);
    expect(await eng.run('stickers place streak')).toBe(1);
    expect(out()).toContain("haven't earned that one yet: finish 3 sets");
    expect(desk.calls.filter((c) => c[0] === 'placeSticker')).toHaveLength(1);
  });

  it('opens the bowl (only with a fish) and da Ship, never buying anything', async () => {
    const { eng, desk } = setup();
    await eng.run('bowl');
    await eng.run('ship');
    expect(desk.calls.filter((c) => c[0] === 'openWindow').map((c) => c[1])).toEqual(['fishbowl', 'tripOnDaShip']);
    const none = setup();
    none.desk.arcadeState.fish.forEach((f) => (f.owned = false));
    expect(await none.eng.run('bowl')).toBe(1);
    // An open bowl is brought forward instead.
    const open = setup({ wins: [win('b1', 'fishbowl')] });
    await open.eng.run('bowl');
    expect(open.desk.calls).toContainEqual(['focus', 'b1']);
  });
});
