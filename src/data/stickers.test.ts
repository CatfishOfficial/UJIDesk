import { describe, expect, it } from 'vitest';

// Earning stickers shows a message, which schedules a timer.
(globalThis as { window?: unknown }).window ??= { innerWidth: 1280, innerHeight: 800, setTimeout, clearTimeout };

const { STICKER_BY_KIND, SUBJECT_STICKERS, subjectStickerKind, milestoneStickers, MATCHA_SOLVED, GOLDSTAR_SETS, BASS_POINTS } = await import('./stickers');
const { ALL_TOPICS, subjectStickersFor } = await import('../math/challenge');
const { useWorkspace } = await import('../state/store');

describe('subject stickers', () => {
  it('every practice topic has its own sticker, made from its icon', () => {
    for (const t of ALL_TOPICS) {
      const def = STICKER_BY_KIND[subjectStickerKind(t)];
      expect(def, t).toBeTruthy();
      expect(def.earn).toBeTruthy();
      expect(def.render(48)).toBeTruthy();
    }
    expect(SUBJECT_STICKERS).toHaveLength(ALL_TOPICS.length);
  });

  it('only a perfect set earns stickers: all answered, first try, no answer shown', () => {
    const perfect = [
      { topic: 'slope' as const, attempts: 1 },
      { topic: 'area' as const, attempts: 1 },
      { topic: 'slope' as const, attempts: 1 },
    ];
    expect(subjectStickersFor(perfect, false, 3)).toEqual(['slope', 'area']);
    // Hints that don't give the answer away are fine.
    expect(subjectStickersFor(perfect.map((r) => ({ ...r, revealed: false })), false, 3)).toEqual(['slope', 'area']);
    // A wrong attempt, a shown answer, a skip, an unfinished set, or your own problems: nothing.
    expect(subjectStickersFor([...perfect.slice(0, 2), { topic: 'slope' as const, attempts: 2 }], false, 3)).toEqual([]);
    expect(subjectStickersFor([...perfect.slice(0, 2), { topic: 'slope' as const, attempts: 1, revealed: true }], false, 3)).toEqual([]);
    expect(subjectStickersFor([...perfect.slice(0, 2), { topic: 'slope' as const, skipped: true }], false, 3)).toEqual([]);
    expect(subjectStickersFor(perfect.slice(0, 2), false, 3)).toEqual([]);
    expect(subjectStickersFor(perfect, true, 3)).toEqual([]);
  });

  it('earning is once only', () => {
    useWorkspace.setState((s) => ({ progress: { ...s.progress, stickersEarned: [] } }));
    const earn = useWorkspace.getState().earnStickers;
    expect(earn(['subject-slope', 'subject-area', 'subject-slope'])).toEqual(['subject-slope', 'subject-area']);
    expect(earn(['subject-slope'])).toEqual([]);
    expect(useWorkspace.getState().progress.stickersEarned).toEqual(['subject-slope', 'subject-area']);
  });
});

describe('stickers earned over time', () => {
  const none = { solved: 0, setsFinished: 0, tokensEarned: 0 };

  it('are spaced out, not all in the first set', () => {
    // A first 10-question set, all first try: 10 solved, 1 set, 100 points.
    expect(milestoneStickers({ solved: 10, setsFinished: 1, tokensEarned: 100 }).length).toBeLessThanOrEqual(1);
    expect(milestoneStickers({ solved: 5, setsFinished: 1, tokensEarned: 50 })).toEqual([]);
    expect(GOLDSTAR_SETS * 5).toBeGreaterThan(MATCHA_SOLVED);
    // Short sets, all first try, reach the gold star before the bass.
    expect(BASS_POINTS).toBeGreaterThan(GOLDSTAR_SETS * 5 * 10);
  });

  it('each comes at its own milestone', () => {
    expect(milestoneStickers({ ...none, solved: MATCHA_SOLVED - 1 })).toEqual([]);
    expect(milestoneStickers({ ...none, solved: MATCHA_SOLVED })).toEqual(['matcha']);
    expect(milestoneStickers({ ...none, setsFinished: GOLDSTAR_SETS })).toEqual(['goldstar']);
    expect(milestoneStickers({ ...none, tokensEarned: BASS_POINTS })).toEqual(['bass']);
  });

  it('are given by solving and finishing sets, once', () => {
    useWorkspace.setState((s) => ({ progress: { ...s.progress, solved: 0, setsFinished: 0, tokensEarned: 0, stickersEarned: [] } }));
    const ws = () => useWorkspace.getState();
    ws().recordSolve();
    expect(ws().progress.stickersEarned).toEqual([]);
    useWorkspace.setState((s) => ({ progress: { ...s.progress, solved: MATCHA_SOLVED - 1, setsFinished: GOLDSTAR_SETS - 1 } }));
    ws().recordSolve();
    expect(ws().progress.stickersEarned).toEqual(['matcha']);
    ws().finishSet();
    ws().recordSolve();
    expect(ws().progress.stickersEarned).toEqual(['matcha', 'goldstar']);
  });
});
