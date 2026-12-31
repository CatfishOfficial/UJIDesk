/** Words the unit reader doesn't fold on its own ("m/s/s", "kg*m/s", "meters per second", "feet"). */
export const easier = (raw: string) =>
  raw
    // The full stop after "2 m/s²." isn't part of the unit.
    .replace(/([a-zA-Z²³\d])\.(?=\s|$)/g, '$1 .')
    .replace(/\bmet(?:er|re)s? per second (?:squared|per second)\b|\bm\/s\/s\b|\bm\/s²|\bm\/s\s?\^\s?2/gi, 'm/s^2')
    .replace(/\bmet(?:er|re)s? per second\b/gi, 'm/s')
    .replace(/\bkilomet(?:er|re)s? per hour\b|\bkph\b|\bkmh\b|\bkm\/hr\b/gi, 'km/h')
    .replace(/\bmiles? per hour\b|\bmi\/hr?\b/gi, 'mph')
    .replace(/\bfeet\b|\bfoot\b/gi, 'ft')
    .replace(/\bmiles?\b/gi, 'mi')
    .replace(/\binch(?:es)?\b/gi, 'in')
    .replace(/(\d)-(?=(?:kg|g|m|cm|km|ft|N|J|s|lb)\b)/g, '$1 ');

/** How hard gravity pulls in other places, in m/s². */
const WORLDS: Record<string, string> = { moon: '1.62', mars: '3.71', venus: '8.87', mercury: '3.7', jupiter: '24.79', saturn: '10.44', uranus: '8.87', neptune: '11.15', pluto: '0.62' };
const GIVEN_G = /[,(]?\s*\b(?:(?:use|using|take|taking|assume|assuming|where|with|if|and)\s+)?(?:the\s+)?(?:gravity|acceleration due to gravity|g)\s*(?:is|=|as|of|to be|≈)\s*(\d+(?:\.\d+)?)\s*(?:m\s*\/\s*s\s*(?:\^\s*2|²)|m\/s\/s|N\s*\/\s*kg)\s*\)?,?|[,(]?\s*\b(?:use|using|take|taking|assume|assuming)\s+g\s*(?:=|as|to be|≈)\s*(\d+(?:\.\d+)?)(?![\d.]*\s*[a-z/])\s*\)?/i;

/**
 * "Use g = 10 m/s²", or "on the moon": the gravity a problem asks for, and the
 * problem without that line, so its number isn't taken for something else.
 * `two` means it compares two places.
 */
export function gravityIn(raw: string): { text: string; g: string; two: boolean } {
  const given = GIVEN_G.exec(raw);
  const text = given ? raw.replace(given[0], ' ').replace(/\s{2,}/g, ' ').trim() : raw;
  if (given) return { text, g: given[1] ?? given[2], two: false };
  const places = [...new Set([...raw.toLowerCase().matchAll(/\bon (?:the )?(?:surface of (?:the )?)?(earth|moon|mars|venus|mercury|jupiter|saturn|uranus|neptune|pluto)\b/g)].map((m) => m[1]))];
  return { text, g: places.length === 1 ? WORLDS[places[0]] ?? '' : '', two: places.length > 1 };
}
