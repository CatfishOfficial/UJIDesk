/**
 * Shapes asked backwards: the area is known and a side is wanted. "The
 * perimeter of a square is 36 cm, find its area", "a circle has an area of 50,
 * what's the radius". The area tool only goes from the sides to the area, so
 * these are lines for the Formula window.
 */

const N = String.raw`(\d+(?:\.\d+)?)`;
const U = String.raw`(?:\s*(?:square\s+|sq\.?\s+)?(mm|cm|km|in|ft|yd|mi|m|inches|inch|feet|foot|meters?|metres?|centimeters?|centimetres?|yards?|miles?)\b\.?(?:\s*(?:\^\s*2|²|squared))?)?`;
const SHAPE = String.raw`(?:circle|square|rectangle|triangle|garden|room|field|circular \w+|rectangular \w+|square \w+)`;
const GIVEN = new RegExp(String.raw`\b(area|perimeter|circumference)\s*(?:(?:of\s+(?:a|an|the|this|its)\s+(?:\w+\s+)?${SHAPE}\s*)(?:is|=|equals)\s*|(?:is|of|=|:|equals)?\s*)${N}${U}`);
const SHORT: Record<string, string> = { inch: 'in', inches: 'in', foot: 'ft', feet: 'ft', meter: 'm', metre: 'm', centimeter: 'cm', centimetre: 'cm', yard: 'yd', mile: 'mi' };

/** Is the area or the distance around already known? */
export const knowsArea = (s: string) => GIVEN.test(s);

export function shapeBack(s: string): string | null {
  const m = GIVEN.exec(s);
  if (!m || /cylinder|cone|sphere|prism|pyramid|\bcube|trapez|parallelogram|rhombus|semi|quarter|sector|similar|scale|twice|half|times|more than|less than|longer|shorter|wider|equal to|same|double|triple|increas|decreas|rate|°|deg/.test(s)) return null;
  const around = m[1] !== 'area';
  const unit = (w?: string) => (w ? SHORT[w.replace(/s$/, '')] ?? SHORT[w] ?? w : '');
  const u = unit(m[3]);
  const know = `${around ? 'P' : 'A'} = ${m[2]}${u ? ` ${u}${around ? '' : '^2'}` : ''}`;
  const rest = s.replace(m[0], ' ');
  const other = new RegExp(String.raw`\b(radius|diameter|length|width|base|height|sides?|long|wide)\s*(?:is|of|=|:)?\s*${N}${U}|${N}${U}\s*(long|wide|tall|high)\b`).exec(rest);
  const word = (w: string) => ({ long: 'length', wide: 'width', tall: 'height', high: 'height', side: 'length', sides: 'length' })[w] ?? w;
  const left = other ? rest.replace(other[0], ' ') : rest;
  if (/\d/.test(left)) return null;
  const ask = left.slice(Math.max(0, left.search(/\b(?:what|how|find|calculate|determine)\b/)));
  const wants = [...new Set((ask.match(/\b(?:area|perimeter|circumference|radius|diameter|sides?|length|width|base|height|wide|long|tall)\b/g) ?? []).map((w) => (/^sides?$/.test(w) ? 'side' : w === 'circumference' ? 'perimeter' : word(w))))];
  const want = wants.filter((w) => !(w === 'length' && wants.includes('side')));
  if (want.length !== 1) return null;
  const w = want[0];
  const line = (f?: string) => (f ? `${f}\n${know}` : null);
  if (/circle|circular/.test(s)) {
    if (other) return null;
    return line(around ? { radius: 'r = P / (2 pi)', diameter: 'd = P / pi', area: 'A = P^2 / (4 pi)' }[w] : { radius: 'r = sqrt(A / pi)', diameter: 'd = 2 sqrt(A / pi)', perimeter: 'C = 2 sqrt(pi A)' }[w]);
  }
  if (/\bsquare\b(?!\s*(?:cm|m|mm|km|in|ft|yd|mi|inch|feet|foot|met|centi|yard|mile))/.test(s) && !/rectang|triang/.test(s)) {
    if (other) return null;
    const side = w === 'length' || w === 'width' ? 'side' : w;
    return line(around ? { side: 's = P / 4', area: 'A = (P / 4)^2' }[side] : { side: 's = sqrt(A)', perimeter: 'P = 4 sqrt(A)' }[side]);
  }
  if (!other) return /equilateral/.test(s) && around && w === 'side' ? line('s = P / 3') : null;
  const [has, v, vu] = other[1] ? [word(other[1]), other[2], unit(other[3])] : [word(other[6]), other[4], unit(other[5])];
  const tail = (k: string) => `\n${k} = ${v}${vu || u ? ` ${vu || u}` : ''}`;
  if (/rectang/.test(s) && /^(?:length|width)$/.test(has)) {
    const [k, o] = has === 'length' ? ['l', 'w'] : ['w', 'l'];
    const missing = w === (has === 'length' ? 'width' : 'length') || w === 'side';
    const f = missing ? (around ? `${o} = P / 2 - ${k}` : `${o} = A / ${k}`) : around && w === 'area' ? `A = ${k} (P / 2 - ${k})` : !around && w === 'perimeter' ? `P = 2 ${k} + 2 A / ${k}` : '';
    return f ? `${f}\n${know}${tail(k)}` : null;
  }
  if (/triangle/.test(s) && !around && /^(?:base|height)$/.test(has) && w === (has === 'base' ? 'height' : 'base')) return has === 'base' ? `h = 2 A / b\n${know}${tail('b')}` : `b = 2 A / h\n${know}${tail('h')}`;
  return null;
}
