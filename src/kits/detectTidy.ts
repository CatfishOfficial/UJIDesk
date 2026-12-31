/**
 * Questions typed in a hurry: "power of 120v at 2a", "sin 30 degrees", "0 to 60
 * mph". This writes them the way the readers expect, and leaves everything it
 * isn't sure about alone. It only ever changes how something is written.
 */

/** Units people type in lowercase. Only right after a number, or where a unit is asked for ("how many ml"). */
const CASED: [RegExp, string][] = [
  [/(?<=\d\s*)hz\b/g, 'Hz'], [/(?<=\d\s*)khz\b/g, 'kHz'], [/(?<=\d\s*)mhz\b/g, 'MHz'], [/(?<=\d\s*)ghz\b/g, 'GHz'],
  [/(?<=(?:\d|\/|\b(?:many|in|to|into|of))\s*)ml\b/g, 'mL'], [/(?<=(?:\d|\/|\b(?:many|in|to|into|of))\s*)kj\b/g, 'kJ'],
  [/(?<=(?:\d|\b(?:many|in|to|into))\s*)kpa\b/g, 'kPa'], [/(?<=\d\s*)pa\b/g, 'Pa'], [/(?<=\d\s*)mpa\b/g, 'MPa'], [/(?<=\d\s*)ev\b/g, 'eV'],
  [/(?<=\d\s*)kv\b/g, 'kV'], [/(?<=\d\s*)kw\b/g, 'kW'], [/(?<=\d\s*)mw\b/g, 'mW'], [/(?<=\d\s*)(?:uf|μf|µf)\b/g, 'µF'], [/(?<=\d\s*)nf\b/g, 'nF'], [/(?<=\d\s*)uc\b/g, 'µC'], [/(?<=\d\s*)nc\b/g, 'nC'],
];
const CIRCUIT = /\b(?:power|current|voltage|resist\w*|volts?|amps?|ohms?|battery|circuit|bulb|watts?)\b|Ω/i;
const SPEEDS = String.raw`(?:mph|km\/h|kph|kmh|m\/s|ft\/s|miles per hour|kilomet(?:er|re)s per hour|met(?:er|re)s per second)`;

/** "Product of 6 and 7", "7 less than 20", "twice 18": two numbers and a word, written as a sum. */
function plainSum(t: string): string {
  const N = String.raw`(-?\d+(?:,\d{3})*(?:\.\d+)?(?:\/\d+)?)`;
  const m = (body: string) => new RegExp(String.raw`^\s*(?:(?:what(?:'s|’s| is)|find|calculate|work out)\s+)?(?:the\s+)?${body}\s*\??\s*$`, 'i').exec(t)?.slice(1).map((x) => (x.includes('/') ? `(${x})` : x));
  let g: string[] | undefined;
  if ((g = m(`sum of ${N} (?:and|plus) ${N}`))) return `${g[0]} + ${g[1]}`;
  if ((g = m(`(?:positive )?difference (?:between|of) ${N} and ${N}`))) return `${g[0]} - ${g[1]}`;
  if ((g = m(`product of ${N} and ${N}`))) return `${g[0]} * ${g[1]}`;
  if ((g = m(`quotient of ${N} and ${N}`))) return `${g[0]} / ${g[1]}`;
  if ((g = m(`${N} (?:less|fewer) than ${N}`))) return `${g[1]} - ${g[0]}`;
  if ((g = m(`${N} more than ${N}`))) return `${g[1]} + ${g[0]}`;
  if ((g = m(`(?:twice|double) ${N}`))) return `2 * ${g[0]}`;
  if ((g = m(`(?:triple|three times) ${N}`))) return `3 * ${g[0]}`;
  if ((g = m(`square of ${N}`))) return `(${g[0]})^2`;
  if ((g = m(`cube of ${N}`))) return `(${g[0]})^3`;
  return t;
}

/** "al + o2 -> al2o3": capitals for each element, two-letter ones first unless they spell two common ones. */
const TWO = new Set('he li be ne na mg al si cl ar ca sc ti cr mn fe ni cu zn ga ge as se br kr rb sr zr nb mo ag cd in sn sb te xe ba au hg pb bi pt'.split(' '));
const ONE = new Set('h b c n o f p s k i'.split(' '));
function capitals(formula: string): string | null {
  const read = (s: string): string | null => {
    if (!s) return '';
    const tail = /^[\d()]+/.exec(s);
    if (tail) { const r = read(s.slice(tail[0].length)); return r === null ? null : tail[0] + r; }
    const two = s.slice(0, 2);
    if (TWO.has(two)) { const r = read(s.slice(2)); if (r !== null) return two[0].toUpperCase() + two[1] + r; }
    if (ONE.has(s[0])) { const r = read(s.slice(1)); if (r !== null) return s[0].toUpperCase() + r; }
    return null;
  };
  return read(formula);
}
function reaction(t: string): string {
  const m = /^(\s*(?:(?:please\s+)?balance(?:\s+(?:the\s+)?(?:equation|reaction))?\s*:?\s+)?)([a-z\d()\s+]+?(?:-+>|=+>|→|=)[a-z\d()\s+]+)$/.exec(t);
  if (!m || !(/balance/.test(m[1]) || />|→/.test(m[2])) || !/\+/.test(m[2])) return t;
  let ok = true;
  const eq = m[2].replace(/(\d*\s*)([a-z(][a-z\d()]*)/g, (_all, k: string, f: string) => { const c = capitals(f); if (c === null) ok = false; return `${k}${c ?? f}`; });
  return ok ? m[1] + eq : t;
}

export function tidy(raw: string): string {
  if (!raw || raw.length > 1200) return raw;
  let t = reaction(raw);
  for (const [re, to] of CASED) t = t.replace(re, to);
  t = plainSum(t);
  // "Work 50 n 10 m": newtons, when the question is about pushing.
  if (/\b(?:work|force|push\w*|pull\w*|torque|friction|newtons?|weight|impulse|spring)\b/i.test(t) && !/[=^]/.test(t)) t = t.replace(/(?<=\d\s*)n\b(?!\s*[-+*\/(])/g, 'N');
  if (CIRCUIT.test(t) && !/=/.test(t)) t = t.replace(/(?<=\d\s?)v\b/g, 'V').replace(/(?<=\d\s?)a\b(?!\s+[a-z]{3})/g, 'A').replace(/(?<=\d\s?)w\b/g, 'W').replace(/(?<=\d\s?)ma\b/g, 'mA');

  // "0 to 60 mph": the unit belongs to both.
  t = t.replace(new RegExp(String.raw`(?<![\d.])(\d+(?:\.\d+)?)\s*(to|-|–)\s*(\d+(?:\.\d+)?)\s*(${SPEEDS})(?![a-z])`, 'gi'), (all: string, a: string, _to: string, b: string, u: string) => (/accelerat|speeds? up|slow|brak|car|bike|truck|train|goes|go\b|gets?\b/i.test(t) ? `from ${a} ${u} to ${b} ${u}` : all)).replace(/\bfrom\s+from\b/gi, 'from');
  // "From 20 to 50 C": both are temperatures.
  t = t.replace(/(?<![\d.])(-?\d+(?:\.\d+)?)\s*(to|-|–)\s*(-?\d+(?:\.\d+)?)\s*(?:°\s*|degrees?\s*|deg\s*)?(C|F|K|celsius|fahrenheit|kelvin)(?![a-zA-Z])/g, (_all, a: string, _to: string, b: string, u: string) => { const k = u[0].toUpperCase(); const d = k === 'K' ? 'K' : `°${k}`; return `${a} ${d} to ${b} ${d}`; });
  // "Resistors 2, 3 and 6 in parallel": ohms, when nothing says otherwise.
  t = t.replace(/^(.*?\bresistors?\s*(?:of|:)?\s*)((?:\d+(?:\.\d+)?\s*(?:,|and|&|\s)\s*(?:and\s+)?)+\d+(?:\.\d+)?)(\s+(?:are\s+)?(?:connected\s+)?in\s+(?:parallel|series))/i, (_all, lead: string, list: string, end: string) => `${lead}${(list.match(/\d+(?:\.\d+)?/g) ?? []).map((d) => `${d} ohms`).join(', ')}${end}`);
  t = t.replace(/^\s*factor\s+(?:by|using)\s+grouping\s*:?\s*/i, 'factor ');
  // "3 resistors 2, 3 and 6 ohms": the 3 counts them, and all three are in ohms.
  t = t.replace(/\b((?:\d+|two|three|four|five)\s+(?:resistors|capacitors|bulbs))\s+(?=\d)/gi, '$1: ');
  t = t.replace(/(?<![\d.])((?:\d+(?:\.\d+)?\s*,\s*)*\d+(?:\.\d+)?\s*,?\s*(?:and|&)\s*)(\d+(?:\.\d+)?)\s*(k?ohms?|kΩ|Ω|MΩ|µF|nF|pF)(?![a-zA-Z])/gi, (_all, lead: string, last: string, u: string) => `${lead.replace(/\d+(?:\.\d+)?/g, (d) => `${d} ${u}`)}${last} ${u}`);

  // Trig, logs and roots in words.
  t = t.replace(/\b(?:inverse|arc) ?(sine|cosine|tangent)\s+(?:of\s+)?\(?(-?\d*\.?\d+(?:\/\d+)?)\)?/gi, (_a, f: string, v: string) => `arc${f.slice(0, 3).toLowerCase()}(${v})`);
  t = t.replace(/\b(sine|cosine|tangent)\s+of\s+(?=-?\d)/gi, (_a, f: string) => `${f.slice(0, 3).toLowerCase()} `)
    .replace(/\b(sin|cos|tan|sec|csc|cot)\s+(?:of\s+)?\(?(-?\d+(?:\.\d+)?)\)?\s*(?:degrees?|deg)\b/gi, (_a, f: string, d: string) => `${f.toLowerCase()}(${d}°)`)
    .replace(/\b(sin|cos|tan|sec|csc|cot)\s+of\s+(-?\d+(?:\.\d+)?)(?=\s*(?:\?|$))/gi, (_a, f: string, d: string) => `${f.toLowerCase()}(${d})`)
    .replace(/\blog\s?_?(\d+)\s+of\s+(\d+(?:\.\d+)?(?:\/\d+)?)(?![\d.a-z^(])/gi, 'log_$1($2)')
    .replace(/^((?:what(?:'s| is)|find|evaluate|calculate)\s+)?(?:the\s+)?cube root (?:of\s+)?(\d+(?:\.\d+)?)\s*\??$/i, 'cbrt($2)')
    .replace(/^((?:what(?:'s| is)|find|evaluate|calculate)\s+)?(?:the\s+)?(?:square root|sqrt) (?:of\s+)?(\d+(?:\.\d+)?)\s*\??$/i, 'sqrt($2)')
    .replace(/^(.+?),?\s+(?:simplified|in simplest (?:radical )?form)\s*\??$/i, (_a, e: string) => `simplify ${e.replace(/^(?:what(?:'s| is)|write)\s+/i, '')}`);

  // Things people word their own way.
  const commas = (list: string) => list.trim().replace(/\s*,\s*|\s+/g, ', ');
  t = t.replace(/^(?:what(?:'s| is| comes)\s+)?(?:the\s+)?next\s+(?:number|term)?s?\s*(?:in\s+(?:the\s+|this\s+)?(?:sequence|pattern|series|list))?\s*:?\s*((?:-?\d+(?:\.\d+)?(?:\s*,\s*|\s+)){2,}-?\d+(?:\.\d+)?)\s*,?\s*(?:\.{3}|…)?\s*\??$/i, (_a, l: string) => `next term of ${commas(l)}`)
    .replace(/^((?:find\s+|what(?:'s| is)\s+)?(?:the\s+)?sum\s+of\s+(?:the\s+)?first\s+\d+\s+terms\s+of\s+)((?:-?\d+(?:\.\d+)?\s+){2,}-?\d+(?:\.\d+)?)\s*(?:\.{3}|…)?\s*\??$/i, (_a, lead: string, l: string) => `${lead}${commas(l)}`)
    .replace(/^((?:find\s+|what(?:'s| is)\s+)?(?:the\s+)?sum\s+(?:of|from)\s+)(\d+)\s+(?:to|through)\s+(\d+)\s*\??$/i, 'sum of the numbers from $2 to $3')
    .replace(/^scientific\s+notation\s+(?:of\s+|for\s+)?(-?[\d.,]+)$/i, '$1 in scientific notation')
    .replace(/^(?:what(?:'s| is)\s+(?:a\s+)?)?tip\s+(\d+(?:\.\d+)?)\s*%\s+(?:on|of|for)\s+(?:an?\s+)?\$?(\d+(?:\.\d+)?)(?:\s+bill)?$/i, '$1% tip on $$$2')
    .replace(/^(?:find\s+)?(?:the\s+)?(?:point\s+of\s+)?intersection\s+(?:point\s+)?(?:of|between|for)\s+(?:the\s+lines\s+)?(.+=.+?)\s+(?:and|with|,)\s+(.+=.+)$/i, '$1 and $2')
    .replace(/^factor\s+(?:out\s+)?(?:the\s+)?(?:gcf|greatest common factor)\s+(?:of|from|out of)\s+/i, 'factor ');

  // "Sin of 30 plus cos of 60", and the quadratic formula handed only its letters.
  t = t.replace(/\b(sin|cos|tan)\s+of\s+(?=\d)/gi, '$1 ');
  const abc = /^(?:use\s+|solve\s+(?:with|using)\s+)?(?:the\s+)?(quadratic formula|discriminant)\s*(?:with|for|of|when|if|where|:)?\s*(?:a\s*=\s*)?(-?\d+(?:\.\d+)?)\s*,?\s*(?:and\s+)?(?:b\s*=\s*)?(-?\d+(?:\.\d+)?)\s*,?\s*(?:and\s+)?(?:c\s*=\s*)?(-?\d+(?:\.\d+)?)\s*$/i.exec(t.replace(/[−–]/g, '-'));
  if (abc && Number(abc[2])) t = `${/disc/i.test(abc[1]) ? 'discriminant of ' : ''}${abc[2]}x^2 ${abc[3].startsWith('-') ? '-' : '+'} ${abc[3].replace('-', '')}x ${abc[4].startsWith('-') ? '-' : '+'} ${abc[4].replace('-', '')} = 0`;

  // "Derivative of t^2": the tools write their one letter as x.
  const calc = /^((?:(?:find|what(?:'s| is)|calculate|evaluate)\s+)?(?:the\s+)?(?:(?:first|second|third)\s+)?(?:anti-?)?(?:derivative|integral)\s+of\s+)([-+\d\s.*/^()²³]*([a-wz])[-+\d\s.*/^()²³a-wz]*)$/.exec(t);
  if (calc && calc[3] !== 'e' && !/[a-z]{2}/.test(calc[2]) && new Set(calc[2].match(/[a-z]/g)).size === 1) t = calc[1] + calc[2].replaceAll(calc[3], 'x');
  // "… with respect to x" when x is the only letter there is.
  t = t.replace(/^((?=.*(?:deriv|differentiate|integra)).*?)\s*,?\s+with respect to ([a-z])\s*\??$/i, (all, e: string, v: string) => (new RegExp(`\\b\\d*${v}\\b|${v}\\^`).test(e) && !new RegExp(`\\b\\d*[^\\W\\d${v}](?:\\^|\\b)`).test(e.replace(/\b(?:a|the|of|find|derivative|integral)\b/gi, ' ')) ? e : all));

  // "dH = -100 kJ", with the triangle left out, and a temperature with no unit beside it.
  if (/\bd[HSG]\s*=/.test(t)) t = t.replace(/\bd([HSG])\s*=/g, 'Δ$1 =').replace(/\bT\s*=\s*(\d+(?:\.\d+)?)(?![\d.]|\s*(?:K|C|°))/g, 'T = $1 K');
  t = t.replace(/(?<![\d.])(\d+(?:\.\d+)?)\s+and\s+(\d+(?:\.\d+)?)\s*(k?Hz)\b/g, '$1 $3 and $2 $3');
  // "F = ma m = 5 a = 3": commas between the pieces.
  if ((t.match(/=/g) ?? []).length > 1 && /^[A-Za-z]\w?\s*=\s*[^=]*[A-Za-z]/.test(t) && !/,|;|\n/.test(t)) t = t.replace(/(?<=[\w)²³])(?<![-+*/]\s*\d*\.?\d+)\s+(?=[A-Za-z]\w?\s*=\s*-?[\d.])/g, ', ');

  // Weather reports leave the ° off.
  if (/wind ?chill|heat index|dew ?point|relative humidity|wet[- ]bulb/i.test(t)) t = t.replace(/(-?\d+(?:\.\d+)?)\s*([FC])\b/gi, (_a, d: string, u: string) => `${d}°${u.toUpperCase()}`);
  // Money with no $ sign.
  if (/interest|invest|deposit|loan|borrow|compounded/i.test(t) && !/[$€£]/.test(t)) t = t.replace(/\b((?:interest(?:\s+(?:on|of|for))?|invest(?:s|ed|ing)?|deposit(?:s|ed|ing)?(?:\s+of)?|borrow(?:s|ed|ing)?|loan of|principal(?:\s+(?:of|is))?)\s+)(\d[\d,]*(?:\.\d+)?)(?![\d,.]*\s*(?:%|percent|years?|months?|yrs?))/i, '$1$$$2');
  // pH, and formulas named before their numbers.
  t = t.replace(/\bph(?=\s*(?:=|is|of)?\s*\d)/g, 'pH').replace(/\bpH\s+(\d+(?:\.\d+)?)\s+(?=to\b|in\b|h\+|\[?H)/i, 'pH = $1 ')
    .replace(/^\s*(?:use\s+|using\s+)?p\s*v\s*=\s*n\s*r\s*t\s*[,:;]?\s*(?=.*\d)/i, 'ideal gas: ').replace(/^(ideal gas:.*)$/, (l) => l.replace(/\bn\s*=\s*(\d+(?:\.\d+)?)(?!\s*(?:mol|g\b|[\d.]))/g, '$1 mol').replace(/\b([PVnT])\s*=\s*(?=\d)/g, ''));
  // "f(x)=x+1 g(x)=x^2 find f(g(2))": commas where one thing ends and the next starts.
  t = t.replace(/(?<=[\dx)])\s+(?=[fgh]\s*\(x\)\s*=)/g, ', ').replace(/(?<=[=].*[\dx)])\s+(?=(?:find|what(?:'s| is))\s+[fgh]\s*\()/gi, ', ');
  return t;
}
