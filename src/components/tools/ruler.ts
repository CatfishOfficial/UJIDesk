import { linkUnit } from '../../links/units';
import { fromSI, toSI } from '../../math/formula/units';
import { shownValue } from '../../links/shown';
import type { NamedOffer } from '../../links/linkedNames';

export type RulerUnit = 'cm' | 'in';
/** CSS reference pixels per unit. Screens vary, so these are "screen" units. */
export const PX: Record<RulerUnit, number> = { cm: 96 / 2.54, in: 96 };

/** Linked lengths at true size, up to four: where each goes on the ruler, and the ones too long for it. */
export function lengthMarks(offers: NamedOffer[], unit: RulerUnit, room: number): { marks: { at: number; name: string; title: string }[]; long: string[] } {
  const u = linkUnit(unit)!;
  const marks: { at: number; name: string; title: string }[] = [];
  const long: string[] = [];
  for (const o of offers) {
    const from = o.unit ? linkUnit(o.unit) : null;
    if (!from || from.angle || !(o.value > 0)) continue;
    let at: number;
    try {
      at = fromSI(toSI(o.value, from), u);
    } catch {
      continue; // Not a length.
    }
    const name = o.symbol ?? o.label;
    if (at > room) long.push(`${name} = ${shownValue(o)}`);
    else if (marks.length < 4 && !marks.some((m) => Math.abs(m.at - at) < 1e-9)) marks.push({ at, name, title: `${o.label}: ${shownValue(o)}, from ${o.title}` });
  }
  return { marks, long };
}
