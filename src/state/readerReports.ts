import { supabase } from './supabase';
import type { Reading } from '../data/reader/reading';

/**
 * Misread reports: a photo the reader got wrong, sent so it can become an eval
 * case (eval/reader/import-reports.ts). Send-only and anonymous: nothing
 * about who sent it is stored, and nobody can read reports back through the
 * app (supabase/migrations/0004_reader_reports.sql). Until that file has been
 * run on the project, sending says it isn't switched on yet.
 */

/** The same caps as the table's checks. */
export const REPORT_PHOTO_MAX = 700_000;
export const REPORT_NOTE_MAX = 500;

export interface ReaderReport {
  /** The photo as the reader saw it: a JPEG data URL. */
  photo: string;
  reading: Reading | null;
  /** The tool and its inputs after the student fixed them, when sent from the tool. */
  fixed?: { type: string; inputs: Record<string, string> } | null;
  /** The student's own words on what went wrong. */
  note?: string;
  model?: string;
}

/** Whether this build can send reports at all (it needs the Supabase project accounts use). */
export const reportsReady = supabase !== null;

/** The row as it'll be saved, or why it can't be sent. */
export function reportRow(r: ReaderReport): { ok: true; row: Record<string, unknown> } | { ok: false; reason: string } {
  if (!r.photo.startsWith('data:image/jpeg;base64,')) return { ok: false, reason: 'Only photos can be sent.' };
  if (r.photo.length > REPORT_PHOTO_MAX) return { ok: false, reason: 'That photo is too large to send.' };
  const note = r.note?.replace(/\s+/g, ' ').trim().slice(0, REPORT_NOTE_MAX) || null;
  return { ok: true, row: { photo: r.photo, reading: r.reading, fixed: r.fixed ?? null, note, model: r.model?.slice(0, 80) || null } };
}

/** A sentence a student can act on. The details go to the console for whoever's debugging. */
export function explainReportError(error: { code?: string; message?: string }): string {
  // PostgREST's "no such table": 0004_reader_reports.sql hasn't been run on this project.
  if (error.code === 'PGRST205' || error.code === '42P01') return "Sending photos isn't switched on yet.";
  // The table's cap (an hour's worth, or full until the team clears it out).
  if (error.code === 'P0001') return 'Lots of photos have been sent lately. Try again tomorrow.';
  if (/fetch|network|load failed/i.test(error.message ?? '')) return "Couldn't reach the server. Check your connection and try again.";
  return 'Something went wrong. Try again in a moment.';
}

/** Sends one report. Null when it was saved, otherwise what went wrong. */
export async function sendReport(r: ReaderReport): Promise<string | null> {
  const checked = reportRow(r);
  if (!checked.ok) return checked.reason;
  if (!supabase) return "Sending photos isn't set up in this build.";
  const { error } = await supabase.from('reader_reports').insert(checked.row);
  if (!error) return null;
  console.warn('Sending a reader report failed:', error);
  return explainReportError(error);
}
