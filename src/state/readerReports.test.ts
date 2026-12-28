import { describe, expect, it } from 'vitest';
import { EMPTY_READING } from '../data/reader/reading';
import { REPORT_PHOTO_MAX, explainReportError, reportRow, sendReport } from './readerReports';

const photo = 'data:image/jpeg;base64,/9j/4AAQ';

describe('misread reports', () => {
  it('sends the photo, the reading, the fix and a tidied note, and nothing about who sent it', () => {
    const reading = { ...EMPTY_READING, problem: 'Solve for x.' };
    const r = reportRow({ photo, reading, fixed: { type: 'pythag', inputs: { a: '8' } }, note: '  the 12 is\n the hypotenuse ', model: 'gpt-6.1-terra' });
    expect(r).toEqual({ ok: true, row: { photo, reading, fixed: { type: 'pythag', inputs: { a: '8' } }, note: 'the 12 is the hypotenuse', model: 'gpt-6.1-terra' } });
    expect(reportRow({ photo, reading: null })).toEqual({ ok: true, row: { photo, reading: null, fixed: null, note: null, model: null } });
  });

  it('only photos, and not too large ones', () => {
    expect(reportRow({ photo: 'data:image/png;base64,AAAA', reading: null })).toMatchObject({ ok: false });
    expect(reportRow({ photo: photo + 'A'.repeat(REPORT_PHOTO_MAX), reading: null })).toMatchObject({ ok: false, reason: 'That photo is too large to send.' });
  });

  it('a long note is cut to fit', () => {
    const r = reportRow({ photo, reading: null, note: 'x'.repeat(900) });
    expect(r.ok && (r.row.note as string).length).toBe(500);
  });

  it('explains what went wrong in words a student can act on', () => {
    expect(explainReportError({ code: 'PGRST205' })).toBe("Sending photos isn't switched on yet.");
    expect(explainReportError({ code: 'P0001', message: 'reader reports: full' })).toMatch(/Try again tomorrow/);
    expect(explainReportError({ message: 'TypeError: Failed to fetch' })).toMatch(/connection/);
    expect(explainReportError({ code: '23514' })).toMatch(/Something went wrong/);
  });

  it('a build without accounts can’t send', async () => {
    expect(await sendReport({ photo, reading: null })).toBe("Sending photos isn't set up in this build.");
  });
});
