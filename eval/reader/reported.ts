import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { WindowType } from '../../src/state/types';
import type { Reading } from '../../src/data/reader/reading';

/**
 * Real photos students sent from "Wrong? Send this photo", brought in by
 * import-reports.ts. They live in eval/reader/reported/, which git ignores:
 * they're students' homework. Only the ones you've confirmed join the eval.
 */

export const REPORTED = fileURLToPath(new URL('./reported/', import.meta.url));
export const REPORTED_FILE = join(REPORTED, 'cases.json');

export interface ReportedCase {
  /** The report's id in the table. */
  id: string;
  /** The photo's file name in eval/reader/reported/. */
  photo: string;
  /** When it was sent. */
  sent: string;
  /** The student's words on what went wrong. */
  note: string | null;
  /** The model that misread it. */
  model: string | null;
  /** What the reader read then. */
  read: Reading | null;
  /** The tool and inputs a right reading opens: the student's fix, when they sent one. Yours to check. */
  expect: { type: WindowType; inputs: Record<string, string> } | null;
  /** True once you've looked at the photo and `expect` is right. */
  confirmed: boolean;
}

/** The confirmed reports, ready to read: an id, the photo's path and the answer. */
export function confirmedReports(): { id: string; file: string; expect: NonNullable<ReportedCase['expect']>; note: string | null }[] {
  if (!existsSync(REPORTED_FILE)) return [];
  const all = JSON.parse(readFileSync(REPORTED_FILE, 'utf8')) as ReportedCase[];
  return all
    .filter((c) => c.confirmed && c.expect && existsSync(join(REPORTED, c.photo)))
    .map((c) => ({ id: `reported-${c.id.slice(0, 8)}`, file: join(REPORTED, c.photo), expect: c.expect!, note: c.note }));
}

/** RFC 4180 CSV, as the Supabase dashboard exports it: quoted fields can hold commas, newlines and doubled quotes. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') {
        field += '"';
        i++;
      } else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') {
      row.push(field);
      field = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else field += c;
  }
  if (field || row.length) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((r) => r.some((f) => f !== ''));
}
