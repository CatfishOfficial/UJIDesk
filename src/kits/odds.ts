/** Counting ways: what two dice or one card can do, for the Probability tool. Null when the wording has a part this can't count. */

const NUM = String.raw`(\d+)`;
const PRIMES = [2, 3, 5, 7, 11];

/** What a total has to be, in words: "7 or 11", "at least 10", "even", "less than 5". */
function totalIs(t: string): ((n: number) => boolean) | null {
  const at = (re: string) => { const m = new RegExp(re).exec(t); return m ? Number(m[1]) : null; };
  let v: number | null;
  if ((v = at(String.raw`(?:at least|no less than)\s+${NUM}`))) return (n) => n >= v!;
  const or = new RegExp(String.raw`${NUM} or (?:more|higher|greater|above)`).exec(t);
  if (or) return (n) => n >= Number(or[1]);
  const under = new RegExp(String.raw`${NUM} or (?:less|lower|fewer|below)`).exec(t);
  if (under) return (n) => n <= Number(under[1]);
  if ((v = at(String.raw`(?:at most|no more than)\s+${NUM}`))) return (n) => n <= v!;
  if ((v = at(String.raw`(?:greater|more|higher|bigger|larger) than\s+${NUM}`) ?? at(String.raw`\b(?:over|above)\s+${NUM}`))) return (n) => n > v!;
  if ((v = at(String.raw`(?:less|lower|fewer|smaller) than\s+${NUM}`) ?? at(String.raw`\b(?:under|below)\s+${NUM}`))) return (n) => n < v!;
  const list = new RegExp(String.raw`^\D*?\b${NUM}(?:\s*,\s*${NUM})?(?:\s*,?\s+or\s+(?:an?\s+)?(?:sum of\s+)?${NUM})?\b`).exec(t);
  const kind = /\bprime\b/.test(t) ? (n: number) => PRIMES.includes(n) : /\beven\b/.test(t) ? (n: number) => n % 2 === 0 : /\bodd\b/.test(t) ? (n: number) => n % 2 === 1 : null;
  if (kind) return list ? null : kind;
  if (/between/.test(t) || !list) return null;
  const set = list.slice(1).filter(Boolean).map(Number);
  return (n) => set.includes(n);
}

/** Two dice: how many of the 36 rolls fit. */
export function diceOdds(s0: string): [number, number] | null {
  if (!/\b2 (?:fair |six-sided |6-sided |standard )*dice\b|pair of (?:fair )?dice|\bdie\b[^.]*\btwice\b/.test(s0) || /given|\bknow|\bif (?:one|1|the first)|\btimes\b|difference|first|second|between/.test(s0)) return null;
  // Only the question's own words: "two dice" isn't a 2.
  const s = s0.replace(/\b2 (?:fair |six-sided |6-sided |standard )*dice\b|six-sided|6-sided/g, 'dice');
  const count = (f: (a: number, b: number) => boolean): [number, number] | null => {
    let k = 0;
    for (let a = 1; a <= 6; a++) for (let b = 1; b <= 6; b++) if (f(a, b)) k++;
    return k ? [k, 36] : null;
  };
  const ask = s.slice(Math.max(0, s.search(/probab|chance|likely|odds/)));
  const no = /\bnot\b|n't\b/.test(ask);
  const flip = (f: (a: number, b: number) => boolean) => count(no ? (a, b) => !f(a, b) : f);
  if (/\bdoubles?\b|\bpair\b(?! of)|same number/.test(ask)) return /sum|total|\d/.test(ask) ? null : flip((a, b) => a === b);
  const sum = /\b(?:sum|total|add(?:s|ing)? (?:up )?(?:to)?)\b/.exec(ask);
  const product = /\bproduct\b/.exec(ask);
  if (sum && product) return null;
  if (sum || product) {
    const m = (sum ?? product)!;
    const near = ask.slice(m.index + m[0].length);
    const f = totalIs(near) ?? (/\b(even|odd|prime)\s*$/.test(ask.slice(0, m.index)) ? totalIs(ask.slice(0, m.index)) : null);
    if (!f || /\band\b/.test(near)) return null;
    return flip((a, b) => f(sum ? a + b : a * b));
  }
  const any = /at least (?:1|one)\s+(?:is (?:an?\s+)?)?(\d)\b/.exec(ask);
  if (any && !no) return count((a, b) => a === Number(any[1]) || b === Number(any[1]));
  return null;
}

/** One card from a full deck: how many of the 52 fit. */
export function cardsOdds(s: string): [number, number] | null {
  if (!/\bdeck\b|\bcards?\b|\b(?:aces?|kings?|queens?|jacks?|hearts?|spades?)\b/.test(s) || !/draw|pick|pull|get|deal|choos|select/.test(s) || /given|\bthen\b|\bboth\b|\b[2-9] cards|cards are|two cards|twice|in a row|without replac|with replac|at least|exactly|\bhands?\b|joker|followed|all\b|greater|less|between|more|even|odd|number|marble|ball/.test(s)) return null;
  const ask = s.slice(Math.max(0, s.search(/probab|chance|likely|odds/))).replace(/\b(?:from|in|out of)\s+(?:an?|the)?\s*(?:standard |full |shuffled |regular |normal |well-shuffled |52[- ]card )*(?:deck|pack)\b.*$/, '');
  if (/\b(?:aces|kings|queens|jacks|hearts|spades|clubs|diamonds|face cards)\b/.test(ask) && /\b\d\s+(?:red |black )?(?:aces|kings|queens|jacks|hearts|spades|clubs|diamonds|face|red|black)/.test(ask)) return null;
  const no = /\bnot\b|\bisn't\b|\bneither\b/.test(ask);
  const RANK: Record<string, number> = { ace: 1, jack: 11, queen: 12, king: 13 };
  const SUIT: Record<string, number> = { heart: 0, diamond: 1, spade: 2, club: 3 };
  // "A king or a heart": either part will do. A bare "red king" needs both.
  const parts = ask.split(/\bor\b|,|\bnor\b/).map((p) => {
    const rank = /\b(ace|jack|queen|king)s?\b/.exec(p)?.[1];
    const num = /\b(?:an?|the)\s+(?:red |black )?(10|[2-9])\b|\b(10|[2-9]) of\b/.exec(p);
    const suit = /\b(heart|diamond|spade|club)s?\b/.exec(p)?.[1];
    const color = /\b(red|black)\b/.exec(p)?.[1];
    const face = /face card/.test(p);
    if (!rank && !num && !suit && !color && !face) return null;
    return (r: number, u: number) => (!rank || r === RANK[rank]) && (!num || r === Number(num[1] ?? num[2])) && (!face || r > 10) && (!suit || u === SUIT[suit]) && (!color || (color === 'red' ? u < 2 : u > 1));
  });
  if (!parts.length || parts.some((p) => !p)) return null;
  let k = 0;
  for (let u = 0; u < 4; u++) for (let r = 1; r <= 13; r++) if (parts.some((p) => p!(r, u)) !== no) k++;
  return k ? [k, 52] : null;
}
