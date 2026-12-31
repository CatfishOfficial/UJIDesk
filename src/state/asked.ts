import { toPlain, type Markup } from '../math/markup';

/**
 * "Vertex of y = x² − 4x + 1" opens the right tool, but its headline is the
 * whole parabola. The line under the type box should say the vertex, which the
 * tool has further down. This finds the row a question names.
 */

/** Rows whose names people don't type. */
const SAID: [RegExp, RegExp][] = [
  [/^crosses the y-axis$/, /y[- ]?int(?:ercept)?s?/],
  [/^crosses the x-axis$/, /x[- ]?int(?:ercept)?s?/],
  [/^parallel lines/, /(?:the )?(?:slope|gradient) of (?:a |the |any |every )?lines? (?:that (?:is|are) )?parallel|parallel slope/],
  [/^perpendicular lines/, /(?:the )?(?:slope|gradient) of (?:a |the |any |every )?lines? (?:that (?:is|are) )?perpendicular|perpendicular slope/],
  [/^all its factors$/, /(?:all )?(?:the )?factors of \d+$/],
  [/^size \(modulus\)$/, /(?:modulus|absolute value|magnitude)|(?<=^)\|[^|]*i\s*\|$/],
  [/^inflection points$/, /(?:points? of inflection|inflection points?)/],
  [/^protons$/, /protons|atomic number/],
  [/^formula$/, /(?:chemical |molecular )?formula/],
  [/^name$/, /(?:chemical |iupac |systematic )?name/],
  [/^shape$/, /shape|(?:molecular |electron )?geometry|vsepr(?: shape| structure)?|.+ (?:shape|geometry)$/],
  [/^polarity$/, /polarity|is .+ (?:non-?)?polar\b.*/],
  [/^bonding$/, /bond(?:ing)? type|type of bond(?:ing|s)?|is .+ (?:ionic|covalent|molecular)\b.*/],
  [/^bond angle$/, /bond angles?|.+ bond angles?$/],
  [/^outer shell/, /(?:number of )?(?:valence|outer(?:most)?)(?: shell)? electrons?/],
  [/^it’s 0 when$/, /(?:zeroe?s|roots?)/],
  [/^as a decimal$/, /(?!)/],
  [/^slope-intercept$/, /equation of (?:a |the )?line.*|(?:a |the )?line (?:with|through).*/],
  [/^each outside/, /(?:an? |each )?exterior angles?/],
  [/^each inside/, /(?:an? |each )?interior angles?/],
  [/^sum inside$/, /sum of (?:the |all )*(?:interior )?angles/],
  [/^new (?:vertex|corner)$/, /vertex|corner/],
  [/^the √ sign means$/, /(?:simplify\s+)?(?:sqrt|√|square root(?: of)?)\s*\(?\s*(?:-|negative).*/],
  [/^equation of the line$/, /(?:a |the )?line (?:through|between|joining|that (?:goes|passes) through|passing through).*/],
  [/^shift$/, /(?:phase|horizontal) shift/],
  [/^vertex form$/, /(?:write|put|convert|change|rewrite)?.*vertex form.*/],
  [/^as parts$/, /<[^>]*>.*/],
  [/^remainder$/, /remainder|is .+ a factor of .+/],
  [/^divided$/, /remainder(?: when .*)?|.*with (?:a |the )?remainder|\d+ mod(?:ulo)? \d+/],
  [/^correlation r$/, /(?:the )?correlation(?: coefficient)?|r[- ]value/],
  [/^balanced equation$/, /products?(?: of)?|(?:predict |write )?(?:the )?products.*/],
  [/^complete ionic equation$/, /(?:write )?(?:the )?(?:complete|total|full|overall) ionic(?: equation)?|(?<!net )ionic equation/],
  [/^precipitate$/, /.*precipitate.*/],
  [/^spectator ions$/, /.*spectator.*/],
  [/^next term$/, /(?:the )?next (?:number|term|one)s?(?: (?:in|of).*)?|what comes next.*/],
  [/^sum of (?:the )?(?:first )?\d+/, /sum of (?:the )?(?:first \d+|numbers from|integers from|\d+ to|terms).*/],
  [/^\[h⁺\]$/, /\[?h\+\]?(?: concentration)?|hydrogen ion concentration/],
  [/^\[oh⁻\]$/, /\[?oh-\]?(?: concentration)?|hydroxide(?: ion)? concentration/],
];
const LEAD = String.raw`(?:^|\b(?:what(?:'s|’s|s| is| are| does)?|find|calculate|determine|compute|give|get|state|how many|how much|number of)\s+)(?:the\s+)?(?:exact value of\s+)?`;
const safe = (t: string) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export function askedFor(question: string, rows: { label: string; value: Markup }[] | undefined): string | null {
  if (!rows?.length) return null;
  const q = question.toLowerCase().replace(/[−–]/g, '-').trim();
  if (/\bas a decimal\b/.test(q)) { const d = rows.find((r) => r.label === 'As a decimal'); if (d) return toPlain(d.value); }
  if (/\bas an? percent(?:age)?\b/.test(q)) { const d = rows.find((r) => r.label === 'As a percent'); if (d) return toPlain(d.value); }
  // The slope itself sits in the parallel row.
  if (/\b(?:slope|gradient) of\b/.test(q) && !/parallel|perpendicular/.test(q)) { const d = rows.find((r) => r.label === 'Parallel lines have slope'); if (d) return `Slope: ${toPlain(d.value).replace(/-/g, '−')}`; }
  let best: { at: number; long: number; row: { label: string; value: Markup } } | null = null;
  for (const row of rows) {
    const label = row.label.toLowerCase();
    const names = SAID.find(([re]) => re.test(label))?.[1].source ?? safe(label);
    // "Radius" isn't asked for in "circumference if the radius is 4".
    const m = new RegExp(`${LEAD}(${names})(?![\\w-])(?!\\s*(?:is|=|:)\\s*-?\\d)(?<!\\bpo?h(?=\\s*\\d))`).exec(q);
    if (m && (!best || m.index < best.at || (m.index === best.at && m[1].length > best.long))) best = { at: m.index, long: m[1].length, row };
  }
  if (!best) return null;
  const value = toPlain(best.row.value).replace(/-/g, '−');
  return value ? `${best.row.label.replace(/\s*\([^)]*\)$/, '')}: ${value}` : null;
}

/** "…, find cos A" when the answer lists several things: just that one. */
export function partAsked(question: string, answer: string | undefined): string | null {
  const m = /(?:find|solve for|what(?:'s|’s| is)|calculate|determine)\s+(?:the\s+value\s+of\s+)?(?:(sin|cos|tan|sec|csc|cot)\s*\(?\s*[a-zθ]+\s*\)?|([a-zθ])(?:_?(\d))?)\s*[?.]*$/i.exec(question.trim());
  if (!m || !answer) return null;
  const parts = answer.split(/[,;]\s+/).filter((p) => /[=≈]/.test(p));
  if (parts.length < 2) return null;
  const want = m[1] ? new RegExp(`^${m[1].toLowerCase()} `) : new RegExp(`^${m[2]}${m[3] ? '₀₁₂₃₄₅₆₇₈₉'[Number(m[3])] : ''}\\s*[=≈]`);
  const got = parts.filter((p) => want.test(p.trim()));
  return got.length === 1 ? got[0].trim() : null;
}
