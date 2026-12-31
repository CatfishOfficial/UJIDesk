import { toPlain, type Markup } from '../../math/markup';
import { askNum, askPick, fail, int, nz, pick, stepList, text, type Inputs, type KitMode, type KitOk, type Rng } from '../kit';
import { join, line, MOST, nameOf, readParts, times } from './like';

/**
 * Open the brackets and join like terms, with any letters: 3(2a − b) + 4b − a.
 * Terms stay apart until the last step, so every step can show what was joined.
 */

const plain = (m: Markup) => toPlain(m).replace(/-/g, '−');
const wordFor = (name: string) => (name ? `${plain(name)} terms` : 'plain numbers');

function simplify(i: Inputs): KitOk {
  const raw = text(i, 'e', 'Type the expression first.');
  const parts = readParts(raw);
  const all = parts.flatMap((p) => p.list);
  if (all.length > MOST) fail(`That opens up to more than ${MOST} terms, which is too many to show.`, 'e');
  const groups = join(all);
  const answer = line(groups.map((g) => ({ ...g.of[0], c: g.sum })));
  const typed = parts.map((p, k) => `${p.minus ? (k ? ' - ' : '-') : k ? ' + ' : ''}${p.src}`).join('');
  const { steps, add } = stepList();
  const opening = parts.filter((p) => p.opens);
  for (const p of opening) {
    const flips = p.front ? p.front.k.c.isNegative() : p.minus;
    const only = p.front && p.front.k.c.abs().isOne() && !nameOf(p.front.k);
    add('Open the bracket', `${p.minus ? '-' : ''}${p.src} = ${line(p.list)}`, only ? (flips ? 'The minus belongs to every term inside, so every sign flips.' : 'Nothing in front, so the bracket just comes off.') : p.front ? `Multiply every term inside by ${plain(line([p.front.k]))}.${flips ? ' Watch the signs.' : ''}` : /\)\^/.test(p.src) ? 'A power on a bracket means the whole bracket times itself, so every term meets every term.' : 'Every term in one bracket multiplies every term in the other.', 'open');
  }
  if (opening.length && parts.length > 1) add('Now it’s one long line', line(all));
  const alike = groups.filter((g) => g.of.length > 1);
  for (const g of alike.slice(0, 8)) add(`Join the ${wordFor(g.name)}`, `${line(g.of)} = ${line([{ ...g.of[0], c: g.sum }])}`, g.sum.isZero() ? 'They cancel out.' : undefined, 'like');
  if (!opening.length && !alike.length) add('Nothing to join', answer, 'Every term has different letters or a different power, so this is as short as it gets.', 'like');
  else add('Write what’s left', answer, 'Highest power first.');

  const asks: KitOk['asks'] = [];
  const o = opening.find((p) => p.front) ?? opening[0];
  if (o?.front) {
    const { k, inside } = o.front;
    const only1 = [times(k, inside[0]), ...inside.slice(1)];
    const slip = o.list.map((m, j) => (j === o.list.length - 1 ? { ...m, c: m.c.neg() } : m));
    const right = plain(line(o.list));
    asks.push(askPick({ id: 'open', teach: 'What stands in front of a bracket multiplies **every** term inside, not just the first one. Its sign comes along too.', prompt: `What does ${o.minus ? '−' : ''}${plain(o.src)} open up to?`, options: [right, plain(line(only1)), plain(line(slip))], why: 'Every term inside gets multiplied.', after: line(o.list) }));
  } else if (o) {
    asks.push(askNum({ id: 'open', teach: 'Each term in one bracket multiplies **every** term in the other.', prompt: `Before joining anything, how many terms does ${o.minus ? '−' : ''}${plain(o.src)} open up to?`, answer: o.list.length, why: 'Count one for every pair: a term from one bracket with a term from the other.', after: line(o.list) }));
  }
  const g = alike[0];
  if (g) asks.push(askNum({ id: 'like', teach: '**Like terms** have the same letters to the same powers. Add the numbers in front; the letters stay the same.', prompt: g.name ? `What number goes in front of ${plain(g.name)} once they’re joined?` : 'What do the plain numbers add up to?', context: line(all), answer: g.sum.toNumber(), why: `${plain(line(g.of))} is ${plain(line([{ ...g.of[0], c: g.sum }]))}.`, after: answer }));
  else asks.push(askPick({ id: 'like', teach: 'Like terms have the same letters to the same powers.', prompt: 'Are there any like terms here?', context: line(all), options: ['No, that’s as short as it gets', 'Yes'], why: 'Every term is a different kind.', after: answer }));

  const letters = [...new Set(all.flatMap((m) => Object.keys(m.v)))];
  const one = letters[0];
  return {
    ok: true, answer, answerPlain: plain(answer), answerSize: answer.length > 26 ? 'lg' : 'xl', steps, label: plain(typed),
    details: [{ label: 'Terms', value: `${all.length} → ${groups.filter((q) => !q.sum.isZero()).length || 1}` }],
    graph: letters.length === 1 && one === 'x' ? { text: `y = ${answer.replace(/\{(\d+)\/(\d+)\}/g, '($1/$2)')}` } : undefined,
    asks,
    guide: {
      goal: `Write ${plain(typed)} as short as it goes.`,
      idea: 'Think of the letters as things in a bag: 3 apples and 2 apples make 5 apples, but 3 apples and 2 oranges stay apart. x and x² are different things too.',
      plan: [...(opening.length ? ['Open the brackets: multiply every term inside.'] : []), 'Find the terms with the same letters.', 'Add the numbers in front.', 'Write what’s left.'],
      watch: ['The sign in front of a term belongs to it. Move them together.', ...(opening.length ? ['A minus in front of a bracket flips **every** sign inside.'] : [])],
      check: letters.length ? `Put ${letters.map((l) => `${l} = 1`).join(' and ')} into both: they should give the same number.` : 'There are no letters left, so work out the line as typed and compare.',
    },
  };
}

const v1 = (r: Rng) => pick(r, ['x', 'x', 'y', 'a', 'n']);
const s = (k: number, t = '') => `${k < 0 ? '−' : '+'} ${Math.abs(k) === 1 && t ? '' : Math.abs(k)}${t}`;
export const SIMPLIFY: KitMode = {
  id: 'tidy', label: 'Simplify', title: 'Open brackets, join like terms', solve: simplify,
  fields: [{ kind: 'expr', key: 'e', label: 'Expression', placeholder: '3(2x − 5) + 4x', hint: 'Any letters. Brackets are fine.', reads: (raw) => { try { const p = readParts(raw); return p.length ? p.map((q, k) => `${q.minus ? (k ? ' - ' : '-') : k ? ' + ' : ''}${q.src}`).join('') : null; } catch { return null; } } }],
  examples: [{ e: '3(2x − 5) + 4x' }, { e: '5a + 2b − 3a + 6b' }, { e: '7 − 2(x − 4)' }, { e: '4x² + 3x − x² + 7' }, { e: '(x + 2)(x − 6) + 5x' }],
  make: (r, cur) => {
    const v = v1(r);
    if (new Set((cur.e ?? '').match(/[a-z]/gi)).size > 1) return { e: `${int(r, 2, 9)}a ${s(nz(r, -9, 9), 'b')} ${s(nz(r, -9, 9), 'a')} ${s(nz(r, -9, 9), 'b')}` };
    if (/\)\s*\(/.test(cur.e ?? '')) return { e: `(${v} ${s(nz(r, -8, 8))})(${v} ${s(nz(r, -8, 8))}) ${s(nz(r, -9, 9), v)}` };
    if (/\(/.test(cur.e ?? '')) return r() < 0.5 ? { e: `${int(r, 2, 6)}(${int(r, 2, 5)}${v} ${s(nz(r, -9, 9))}) ${s(nz(r, -9, 9), v)}` } : { e: `${int(r, 3, 15)} − ${int(r, 2, 5)}(${v} ${s(nz(r, -9, 9))})` };
    return { e: `${int(r, 2, 9)}${v}² ${s(nz(r, -9, 9), v)} ${s(nz(r, -9, 9), `${v}²`)} ${s(nz(r, -12, 12))}` };
  },
};
