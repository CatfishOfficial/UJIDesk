import { supabase } from './supabase';

/*
 * BETA ONLY: tester feedback, no account needed. Remove before launch together with
 * the Feedback window (components/tools/FeedbackTool.tsx, the 'feedback' window type
 * and its TOOLS entry, icon and WindowLayer case), the beta card on the bag's Home,
 * the .feedback and .fb styles, and supabase/migrations/0003_beta_feedback.sql (drop
 * the table too; that file says how). Searching the source for "BETA ONLY" finds
 * every piece. Saved boards and desks can hold an open Feedback window, so the
 * store's migration should drop windows of type 'feedback' when the type goes.
 */

/** Same cap as the table's check constraint. */
export const FEEDBACK_MAX = 4000;

export interface FeedbackEntry {
  id: string;
  body: string;
  createdAt: number;
}

/** Whether this build can send feedback at all (it needs the Supabase project accounts use). */
export const feedbackReady = supabase !== null;

/** The text as it'll be saved, or why it can't be sent. */
export function checkFeedback(text: string): { ok: true; body: string } | { ok: false; reason: string } {
  const body = text.trim();
  if (!body) return { ok: false, reason: 'Write something first.' };
  if (body.length > FEEDBACK_MAX) return { ok: false, reason: `That's ${body.length - FEEDBACK_MAX} characters too long (the limit is ${FEEDBACK_MAX}).` };
  return { ok: true, body };
}

/** A sentence a tester can act on. The details go to the console for whoever's debugging. */
export function explainFeedbackError(error: { code?: string; message?: string }): string {
  // PostgREST's "no such table": 0003_beta_feedback.sql hasn't been run on this project.
  if (error.code === 'PGRST205' || error.code === '42P01') return "Feedback isn't switched on yet.";
  if (/fetch|network|load failed/i.test(error.message ?? '')) return "Couldn't reach the server. Check your connection and try again.";
  return 'Something went wrong. Try again in a moment.';
}

/** Sends one piece of feedback. Null when it was saved, otherwise what went wrong. */
export async function sendFeedback(body: string): Promise<string | null> {
  if (!supabase) return "Feedback isn't set up in this build.";
  const { error } = await supabase.from('beta_feedback').insert({ body });
  if (!error) return null;
  console.warn('Sending feedback failed:', error);
  return explainFeedbackError(error);
}

/** Everyone's feedback, newest first. */
export async function loadFeedback(): Promise<{ entries: FeedbackEntry[] } | { error: string }> {
  if (!supabase) return { error: "Feedback isn't set up in this build." };
  const { data, error } = await supabase.from('beta_feedback').select('id, body, created_at').order('created_at', { ascending: false }).limit(500);
  if (error) {
    console.warn('Loading feedback failed:', error);
    return { error: explainFeedbackError(error) };
  }
  return { entries: (data ?? []).map((r) => ({ id: r.id as string, body: r.body as string, createdAt: Date.parse(r.created_at as string) })) };
}
