import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Reading } from '../../src/data/reader/reading';
import { parseCsv, REPORTED, REPORTED_FILE, type ReportedCase } from './reported';

/**
 * Turns misread reports into eval cases. Export the reader_reports table from
 * the Supabase dashboard (Table editor → reader_reports → Export → CSV), then:
 *
 *   npm run eval:reader:import -- ~/Downloads/reader_reports_rows.csv
 *
 * Each report's photo goes to eval/reader/reported/<id>.jpg, and its details to
 * eval/reader/reported/cases.json. When the student fixed the tool before
 * sending, their fix is the suggested answer. Nothing counts until you look at
 * the photo, check (or write) `expect`, and set `confirmed: true`. Running it
 * again adds only reports it hasn't seen, and keeps your edits.
 *
 * The photos are students' homework, so the folder stays out of git.
 */

const file = process.argv[2];
if (!file || !existsSync(file)) {
  console.error('Give the CSV export of reader_reports: npm run eval:reader:import -- path/to/reader_reports.csv');
  process.exit(1);
}

const json = <T,>(s: string | undefined): T | null => {
  if (!s || s === 'null') return null;
  try {
    return JSON.parse(s) as T;
  } catch {
    return null;
  }
};

const [head, ...rows] = parseCsv(readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
const col = (name: string) => head.indexOf(name);
for (const need of ['id', 'photo']) {
  if (col(need) < 0) {
    console.error(`That CSV has no "${need}" column. Export the reader_reports table itself.`);
    process.exit(1);
  }
}

mkdirSync(REPORTED, { recursive: true });
const known: ReportedCase[] = existsSync(REPORTED_FILE) ? JSON.parse(readFileSync(REPORTED_FILE, 'utf8')) : [];
const seen = new Set(known.map((c) => c.id));
let added = 0;
let suggested = 0;
let skipped = 0;
for (const r of rows) {
  const get = (name: string) => (col(name) >= 0 ? r[col(name)] : undefined);
  const id = get('id')!;
  const photo = get('photo') ?? '';
  if (seen.has(id)) continue;
  const prefix = 'data:image/jpeg;base64,';
  if (!id || !photo.startsWith(prefix)) {
    skipped++;
    continue;
  }
  const short = id.slice(0, 8);
  writeFileSync(join(REPORTED, `${short}.jpg`), Buffer.from(photo.slice(prefix.length), 'base64'));
  const fixed = json<ReportedCase['expect']>(get('fixed'));
  if (fixed) suggested++;
  known.push({
    id,
    photo: `${short}.jpg`,
    sent: get('created_at') ?? '',
    note: get('note') || null,
    model: get('model') || null,
    read: json<Reading>(get('reading')),
    expect: fixed,
    confirmed: false,
  });
  seen.add(id);
  added++;
}
writeFileSync(REPORTED_FILE, `${JSON.stringify(known, null, 2)}\n`);

const waiting = known.filter((c) => !c.confirmed).length;
console.log(`Added ${added} report(s)${skipped ? `, skipped ${skipped} without a photo` : ''}. ${suggested} came with the student's fix as a suggested answer.`);
console.log(`${known.length - waiting} confirmed, ${waiting} waiting. Open ${REPORTED_FILE}, look at each photo, check its "expect", and set "confirmed": true.`);
console.log('Then: npm run eval:reader -- --only reported');
