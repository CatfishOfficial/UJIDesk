import { beforeEach, describe, expect, it } from 'vitest';

// Window placement reads the screen size; a plain object is enough here.
(globalThis as { window?: unknown }).window ??= { innerWidth: 1280, innerHeight: 800, setTimeout, clearTimeout };
const { useWorkspace, initialProgress, HYDRA_MAX } = await import('./store');
const { undo } = await import('./history');

const ws = () => useWorkspace.getState();
const bowls = () => Object.values(ws().windows).filter((w) => w.type === 'fishbowl');
const showing = () => bowls().filter((w) => !w.minimized);

beforeEach(() => {
  useWorkspace.setState({ windows: {}, zTop: 10, progress: { ...initialProgress, fishOwned: ['hydra', 'guppy'], fishSelected: 'hydra' } });
});

describe('the Hydra Fish', () => {
  it('grows two bowls when its bowl is tucked away', () => {
    const first = ws().openWindow('fishbowl');
    ws().minimize(first);
    expect(showing()).toHaveLength(2);
    expect(showing().every((w) => w.data.head === true)).toBe(true);
    // The tucked-away bowl is still there, in the bag.
    expect(ws().windows[first].minimized).toBe(true);
  });

  it('grows two more for each one closed, up to the limit', () => {
    ws().openWindow('fishbowl');
    for (let i = 0; i < 10; i++) ws().closeWindow(showing()[0].id);
    expect(showing()).toHaveLength(HYDRA_MAX);
  });

  it('calms down when you switch fish: only the bowl you picked in stays', () => {
    const first = ws().openWindow('fishbowl');
    ws().minimize(first);
    const pickedIn = showing()[1].id;
    ws().selectFish('guppy', pickedIn);
    expect(bowls().map((w) => w.id)).toEqual([pickedIn]);
    expect(ws().windows[pickedIn].data.head).toBeUndefined();
    // And now the bowl is one per desk again.
    ws().minimize(pickedIn);
    expect(bowls()).toHaveLength(1);
  });

  it('keeps the original bowl when the switch comes from somewhere else (da Ship)', () => {
    const first = ws().openWindow('fishbowl');
    ws().minimize(first);
    ws().selectFish('guppy');
    expect(bowls().map((w) => w.id)).toEqual([first]);
  });

  it("doesn't grow anything for other fish, or while undo replays a step", () => {
    useWorkspace.setState({ progress: { ...ws().progress, fishSelected: 'guppy' } });
    const first = ws().openWindow('fishbowl');
    ws().minimize(first);
    expect(bowls()).toHaveLength(1);

    useWorkspace.setState({ windows: {}, progress: { ...ws().progress, fishSelected: 'hydra' } });
    const again = ws().openWindow('fishbowl');
    ws().closeWindow(again);
    const grown = showing().length;
    // Undoing the close brings the bowl back without growing more heads.
    undo({});
    expect(showing()).toHaveLength(grown + 1);
  });
});
