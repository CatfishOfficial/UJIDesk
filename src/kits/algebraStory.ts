/**
 * The word problems algebra class is made of. Two numbers with a total, and
 * rectangles, fill in the Word problems tool. People's ages and things shared
 * out become one equation with one unknown for the Formula window, the way it's
 * done on paper, then a line for the other person. Only the clear shapes:
 * anything with a number left over stays null.
 */

/** The boxes of the Word problems tool's Two numbers tab. */
type Two = { c_two: string; S: string; k?: string; d?: string; P?: string };

const WORD: Record<string, string> = { one: '1', two: '2', three: '3', four: '4', five: '5', six: '6', seven: '7', eight: '8', nine: '9', ten: '10', eleven: '11', twelve: '12', twice: '2 times', double: '2 times', triple: '3 times', thrice: '3 times', half: '0.5 times' };
const N = String.raw`(\d+(?:\.\d+)?)`;
const words = (s: string) => s.replace(/\b(?:one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|twice|double|triple|thrice)\b/g, (w) => WORD[w]);
/** The numbers in some text, to check that every one of them was used. */
const count = (s: string) => (s.match(/\d+(?:\.\d+)?/g) ?? []).length;

/** "3 more than 2 times", "5 less than", "4 times", "6 greater than": what's done to the other number. */
const REL = String.raw`(?:${N}\s*(?:years?|cm|m|ft|feet|in|inches|meters?|units?|dollars|\$)?\s*(more|less|greater|larger|bigger|smaller|fewer|longer|shorter|wider|older|younger|taller)\s+(?:than\s+)?(?:${N}\s*times\s+(?:as (?:many|much|long|wide|old|big) as\s+)?)?|${N}\s*times\s+(?:as (?:many|much|long|wide|old|big|large) as\s+)?)`;
const LESS = /less|smaller|fewer|shorter|younger/;
/** What REL's four groups say, as the tool's two boxes: k times, plus d. */
const boxes = (add?: string, dir?: string, by?: string, times?: string) => ({ k: by ?? times ?? '', d: add ? `${LESS.test(dir!) ? '-' : ''}${add}` : '' });

function numbers(s0: string): Two | null {
  // The 2 in "the sum of 2 numbers" isn't one of the numbers.
  const s = s0.replace(/\bof (?:the )?2 (?:positive |whole )?(numbers|integers)\b/, 'of $1');
  if (!/\b2 (?:positive |whole |consecutive )?(?:numbers|integers)\b|\bof (?:numbers|integers)\b|\bone number\b|\b1 number\b/.test(s) || /consecutive/.test(s)) return null;
  const sum = new RegExp(String.raw`\bsum\b[^\d.]*(?:2 (?:positive |whole )?(?:numbers|integers)\s*)?(?:is|equals|=|of)\s*${N}|\b(?:add(?:s|ing)? (?:up )?to|total(?:s)?)\s*${N}`).exec(s);
  const S = sum?.[1] ?? sum?.[2];
  const diff = new RegExp(String.raw`\bdifference\b[^\d.]*(?:is|equals|=|of)\s*${N}`).exec(s)?.[1];
  const prod = new RegExp(String.raw`\bproduct\b[^\d.]*(?:is|equals|=|of)\s*${N}`).exec(s)?.[1];
  const rel = new RegExp(String.raw`\b(?:1|the (?:larger|smaller|first|second|other|bigger|greater))(?: number| one| of them)?\s*(?:is|=|equals)\s*${REL}(?:the\s+)?(?:other|smaller|larger|first|second|bigger|1)`).exec(s);
  const used = count(s.replace(/\b(?:2|1) (?:positive |whole )?(?:numbers?|integers|of them|is|equals|the)\b|\bthe (?:other )?1\b/g, ''));
  if (S && diff && !rel && !prod && used === 2) return { c_two: 'sum', S, k: '', d: diff };
  if (S && prod && !rel && !diff && used === 2) return { c_two: 'both', S, P: prod };
  if (rel && used === [rel[1], rel[3], rel[4]].filter(Boolean).length + 1) {
    const how = boxes(rel[1], rel[2], rel[3], rel[4]);
    if (S && !diff && !prod) return { c_two: 'sum', S, ...how };
    if (diff && !S && !prod && !rel[1]) return { c_two: 'diff', S: diff, ...how };
    if (prod && !S && !diff) return { c_two: 'prod', S: prod, ...how };
  }
  return null;
}

function rectangle(s: string): Two | null {
  if (!/rectang|garden|field|\broom\b|\byard\b|\blot\b/.test(s) || /fenc|maxim|largest|border|path|diagonal|triang/.test(s)) return null;
  const rel = new RegExp(String.raw`\b(length|width)\s*(?:of [a-z ]+?\s*)?(?:is|=|equals|that is|which is)\s*${REL}(?:its |the |of the |of its )?(length|width)\b|\b(?:is|are)\s*${N}\s*times as (long|wide) as (?:it is|it's) (?:wide|long)`).exec(s);
  const [P, A] = [new RegExp(String.raw`\bperimeter\b[^\d.]*?(?:is|of|=|equals)\s*${N}`).exec(s)?.[1], new RegExp(String.raw`\barea\b[^\d.]*?(?:is|of|=|equals)\s*${N}`).exec(s)?.[1]];
  if (!rel || !!P === !!A || (rel[1] && rel[1] === rel[6])) return null;
  const used = [rel[2], rel[4], rel[5], rel[7]].filter(Boolean).length + 1;
  if (count(s.replace(/\^\s*2|\b2 dimensions/g, '')) !== used) return null;
  const long = rel[1] ? rel[1] === 'length' : rel[8] === 'long';
  const how = rel[1] ? boxes(rel[2], rel[3], rel[4], rel[5]) : { k: rel[7], d: '' };
  // The tool writes the length from the width. "2 less than its length" is turned around: the length is 2 more.
  if (!long && how.k && how.k !== '1') return null;
  const d = long || !how.d ? how.d : how.d.startsWith('-') ? how.d.slice(1) : `-${how.d}`;
  return { c_two: P ? 'per' : 'area', S: (P ?? A)!, k: how.k, d };
}

/** "Tom has twice as many as Jane, 18 together", and ages now, later or before. */
function people(raw: string): Two | string | null {
  const NAME = String.raw`([A-Z][a-z]+)`;
  const low = words(raw.replace(/\b(?:One|Two|Three|Twice|Half)\b/g, (w) => w.toLowerCase()).replace(/(\d),(\d{3})/g, '$1$2'));
  const m = new RegExp(String.raw`${NAME}(?:'s age)?\s+(?:is|has|had|sold|read|scored|ate|picked|collected|earned|saved)\s+(?:\$\s?)?(?:${N}\s*(?:years?|dollars|points|times)?\s*(?:more|less|fewer|older|younger|as (?:many|much|old))[a-z\s]*?(?:than|as))\s+(?:${N}\s*times\s+)?${NAME}`).exec(low);
  if (!m || m[1] === m[4]) return null;
  const rel = m[0];
  const times = /\btimes\s+as\b/.test(rel);
  const less = /\bless\b|\bfewer\b|\byounger\b/.test(rel);
  // x is the one they're compared with.
  const other = times ? `${m[2]} x` : `${m[3] ? `${m[3]} ` : ''}x ${less ? '-' : '+'} ${m[2]}`;
  const rest = low.replace(rel, ' ').toLowerCase();
  const T = new RegExp(String.raw`(?:sum of their ages|together|in (?:all|total)|altogether|a total of|combined|their ages (?:add up|sum))[^\d]*(?:is|be|was|have|had|to|=|of|they have|sold|read)?\s*\$?${N}|have\s+\$?${N}[a-z\s]*(?:together|altogether|in total|in all|combined)`).exec(rest);
  const total = T?.[1] ?? T?.[2];
  if (!total || /product|ratio|average/.test(rest)) return null;
  const age = /\bage|\bold/i.test(raw);
  const later = age ? /\bin (\d+) years?|(\d+) years? (?:from now|later)/.exec(rest) : null;
  const ago = age ? /(\d+) years? ago/.exec(rest) : null;
  if (count(rest) !== 1 + (later ? 1 : 0) + (ago ? 1 : 0) || (later && ago)) return null;
  if (!later && !ago) return { c_two: 'sum', S: total, k: times ? m[2] : (m[3] ?? ''), d: times ? '' : `${less ? '-' : ''}${m[2]}` };
  const shift = later ? ` + ${later[1] ?? later[2]}` : ` - ${ago![1]}`;
  return `(${other}${shift}) + (x${shift}) = ${total}\ny = ${other}`;
}

/** More hands, less time; and machines that each make the same. */
function sharing(s: string): string | null {
  const m = new RegExp(String.raw`^(?:if\s+)?(\d+)\s+(workers|people|men|painters|machines|pumps|pipes|students|robots)\b[^\d.?]*?\bin\s+${N}\s+(hours?|days?|minutes?|weeks?)\b[^\d]*(?:how (?:long|many (?:hours|days|minutes|weeks)))[^\d]*(\d+)\s+(?:\2|of them)\b[^\d]*$`).exec(s);
  if (m) return `t = ${m[1]} * ${m[3]} / ${m[5]}`;
  const made = new RegExp(String.raw`(\d+)\s+(machines|workers|people|robots|printers|students|hens|ovens)\s+(?:can\s+)?(?:make|produce|print|build|pick|bake|lay)\s+${N}\s+([a-z]+)\s+in\s+${N}\s+(hours?|days?|minutes?)\b\D*?how many\s+\4\D*?(\d+)\s+\2\D*?${N}\s+(hours?|days?|minutes?)`).exec(s);
  if (made && made[6].replace(/s$/, '') === made[9].replace(/s$/, '')) return `each = ${made[3]} / (${made[1]} * ${made[5]})\ntotal = ${made[7]} * ${made[8]} each`;
  // A tank that empties or fills at a steady rate.
  const tank = new RegExp(String.raw`(?:holds?|has|contains?|with)\s+${N}\s*(l|liters?|litres?|gallons?|gal|ml)\b[^\d]*(?:drain|leak|empt|fill|pump|flow)[^\d]*${N}\s*(l|liters?|litres?|gallons?|gal|ml)\s*(?:per|\/|an?|every|each)\s*(minute|min|hour|h|second|s|day)\b[^\d]*how long[^\d]*$`).exec(s);
  if (tank && tank[2][0] === tank[4][0]) return `t = V / r\nV = ${tank[1]}\nr = ${tank[3]}`;
  // The average speed of a trip in two parts: all the distance over all the time.
  if (/average speed/.test(s)) {
    const v = [...s.matchAll(new RegExp(String.raw`${N}\s*(?:mph|km\/h|m\/s|miles per hour|kilometers per hour)`, 'g'))].map((x) => x[1]);
    const t = [...s.matchAll(new RegExp(String.raw`${N}\s*(?:hours?|hrs?|h|minutes?|min|seconds?|s)\b`, 'g'))].map((x) => x[1]);
    const d = [...s.matchAll(new RegExp(String.raw`${N}\s*(?:miles?|mi|km|kilometers?|m|meters?)\b(?!\s*(?:\/|per))`, 'g'))].map((x) => x[1]);
    if (v.length === 2 && t.length === 2 && !d.length && count(s) === 4) return `v = (${v[0]} * ${t[0]} + ${v[1]} * ${t[1]}) / (${t[0]} + ${t[1]})`;
    if (v.length === 2 && d.length === 2 && !t.length && count(s) === 4) return `v = (${d[0]} + ${d[1]}) / (${d[0]} / ${v[0]} + ${d[1]} / ${v[1]})`;
  }
  return null;
}

const lower = (raw: string) => words(raw.toLowerCase().replace(/[−–]/g, '-').replace(/(\d),(?=\d{3}(?!\d))/g, '$1'));
const story = (raw: string) => (raw.match(/[A-Za-z]{2,}/g) ?? []).length >= 6;

/** Two numbers, or a rectangle's sides, for the Word problems tool. */
export function twoStory(raw: string): Two | null {
  if (!story(raw)) return null;
  const s = lower(raw);
  const who = people(raw);
  return numbers(s) ?? rectangle(s) ?? (who && typeof who !== 'string' ? who : null);
}

/** Lines for the Formula window. */
export function algebraStory(raw: string): string | null {
  if (!story(raw)) return null;
  const s = lower(raw);
  const who = people(raw);
  return typeof who === 'string' ? who : sharing(s);
}
