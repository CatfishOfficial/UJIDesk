import { describe, expect, it } from 'vitest';
import { FISH_BY_ID } from '../data/fish';
import { fishPool } from '../game/ship';
import { ALL_TOPICS, masteredAll, masteredBy, type SetResult } from '../math/challenge';
import { mergeProgress } from './syncMerge';

(globalThis as { window?: unknown }).window ??= { innerWidth: 1280, innerHeight: 800, setTimeout, clearTimeout };
const { initialProgress, useWorkspace } = await import('./store');

describe('the Master Fish (a perfect ten in every topic)', () => {
  const right: SetResult = { attempts: 1, topic: 'trig' };
  const ten = Array.from({ length: 10 }, () => right);

  it('is secret, and never bites on da Ship', () => {
    expect(FISH_BY_ID.master.secret).toBe(true);
    expect([...fishPool('day'), ...fishPool('night')].some((f) => f.id === 'master')).toBe(false);
  });

  it('masters a topic only with a perfect generated set of ten or more', () => {
    expect(masteredBy(ten, false, 10)).toEqual(['trig']);
    expect(masteredBy([...ten, ...ten], false, 20)).toEqual(['trig']);
    expect(masteredBy(ten.slice(0, 5), false, 5)).toEqual([]);
    expect(masteredBy(ten, true, 10)).toEqual([]);
    expect(masteredBy([...ten.slice(0, 9), { ...right, attempts: 2 }], false, 10)).toEqual([]);
    expect(masteredBy([...ten.slice(0, 9), { ...right, revealed: true }], false, 10)).toEqual([]);
  });

  it('counts every topic, once each, and says when they’re all done', () => {
    useWorkspace.setState({ progress: initialProgress });
    const ws = useWorkspace.getState();
    const [last, ...rest] = ALL_TOPICS;
    expect(ws.masterTopics(rest)).toEqual({ added: rest, mastered: rest.length, all: false });
    expect(ws.masterTopics([rest[0]])).toEqual({ added: [], mastered: rest.length, all: false });
    expect(ws.masterTopics([last])).toEqual({ added: [last], mastered: ALL_TOPICS.length, all: true });
    expect(masteredAll(useWorkspace.getState().progress.masteredTopics ?? [])).toBe(true);
    expect(ws.findSecretFish('master')).toBe(true);
  });

  it('keeps topics mastered on either device through a sync', () => {
    const p = initialProgress;
    const merged = mergeProgress(p, { ...p, masteredTopics: ['trig'] }, { ...p, masteredTopics: ['slope', 'trig'] });
    expect(merged.masteredTopics).toEqual(['slope', 'trig']);
    expect(mergeProgress(p, p, p).masteredTopics).toBeUndefined();
  });
});
