import { beforeEach, describe, expect, it } from 'vitest';

(globalThis as { window?: unknown }).window ??= { innerWidth: 1280, innerHeight: 800, setTimeout, clearTimeout };
const { useWorkspace } = await import('./store');
const { clearHistory, undo, redo } = await import('./history');
const { MATH_TOPICS, topicOfType } = await import('../data/mathTopics');
const { TOOLS } = await import('../data/tools');

const ws = () => useWorkspace.getState();

beforeEach(() => {
  useWorkspace.setState({ windows: {}, zTop: 10, stickers: [], strokes: [], recentlyClosed: [] });
  clearHistory();
});

describe('one window per math topic', () => {
  it('every topic mode is a solver, and each solver is in one topic', () => {
    const types = MATH_TOPICS.flatMap((t) => t.modes.map((m) => m.type));
    expect(new Set(types).size).toBe(types.length);
    for (const t of types) expect(TOOLS[t]?.isTask, t).toBe(true);
    expect(topicOfType('slopeFromPoints')?.title).toBe('Lines');
    expect(topicOfType('calculator')).toBeUndefined();
  });

  it('switching modes keeps each mode’s work and the links', () => {
    const id = ws().openWindow('standardToSlope');
    ws().updateData(id, { inputs: { eq: '2x + 3y = 6' }, links: ['g1'] });
    ws().switchMode(id, 'slopeFromPoints');
    const w = ws().windows[id];
    expect(w.type).toBe('slopeFromPoints');
    expect(w.data.links).toEqual(['g1']);
    expect((w.data.inputs as Record<string, string>).eq).toBeUndefined();
    ws().updateData(id, { inputs: { ...(w.data.inputs as object), x1: '1' } });
    ws().switchMode(id, 'standardToSlope');
    expect(ws().windows[id].data.inputs).toEqual({ eq: '2x + 3y = 6' });
    ws().switchMode(id, 'slopeFromPoints');
    expect((ws().windows[id].data.inputs as Record<string, string>).x1).toBe('1');
    // The other mode's typing counts as content (so closing asks first).
    ws().updateData(id, { inputs: {} }, { record: false });
    expect(TOOLS.slopeFromPoints.hasContent?.(ws().windows[id].data)).toBe(true);
  });

  it('a switch is one undo step', () => {
    const id = ws().openWindow('quadratic');
    clearHistory();
    ws().switchMode(id, 'factoring');
    undo({ win: id, contentOnly: true });
    expect(ws().windows[id].type).toBe('quadratic');
    redo({ win: id, contentOnly: true });
    expect(ws().windows[id].type).toBe('factoring');
  });
});
