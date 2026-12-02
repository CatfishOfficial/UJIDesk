import { describe, expect, it } from 'vitest';
import { FEEDBACK_MAX, checkFeedback, explainFeedbackError } from './feedback';

describe('beta feedback', () => {
  it('trims what gets sent and refuses blank feedback', () => {
    expect(checkFeedback('  the graph tool froze \n')).toEqual({ ok: true, body: 'the graph tool froze' });
    expect(checkFeedback('   \n\t ')).toMatchObject({ ok: false });
  });

  it('allows exactly the limit and says how far over it is', () => {
    expect(checkFeedback('a'.repeat(FEEDBACK_MAX))).toMatchObject({ ok: true });
    const over = checkFeedback('a'.repeat(FEEDBACK_MAX + 3));
    expect(over).toMatchObject({ ok: false });
    expect(!over.ok && over.reason).toContain('3 characters');
  });

  it('tells a missing table apart from a dropped connection', () => {
    expect(explainFeedbackError({ code: 'PGRST205', message: "Could not find the table 'public.beta_feedback'" })).toMatch(/switched on/);
    expect(explainFeedbackError({ message: 'TypeError: Failed to fetch' })).toMatch(/connection/);
    expect(explainFeedbackError({ code: '23514', message: 'violates check constraint' })).toMatch(/went wrong/);
  });
});
