/**
 * Seasonal fish only bite part of the year (FishDef.season), by the student's
 * own calendar. The dates are defaults: change them here if a district's
 * break or finals fall elsewhere.
 */
export type SeasonId = 'winterBreak' | 'finals';

/** [start month, start day, end month, end day], both ends included. A range can wrap past New Year. */
type Range = [number, number, number, number];

export const SEASONS: Record<SeasonId, { label: string; ranges: Range[] }> = {
  winterBreak: { label: 'December 15 to January 5', ranges: [[12, 15, 1, 5]] },
  finals: { label: 'December 10 to 20, and May 25 to June 15', ranges: [[12, 10, 12, 20], [5, 25, 6, 15]] },
};

export function inSeason(season: SeasonId, now: Date = new Date()): boolean {
  const today = (now.getMonth() + 1) * 100 + now.getDate();
  return SEASONS[season].ranges.some(([m1, d1, m2, d2]) => {
    const from = m1 * 100 + d1;
    const to = m2 * 100 + d2;
    return from <= to ? today >= from && today <= to : today >= from || today <= to;
  });
}
