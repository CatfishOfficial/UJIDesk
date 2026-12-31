import { askNum, askPick, choiceOf, fail, has, khan, n, np, num, pick, stepList, text, type Inputs, type KitDef, type KitField, type KitOk, type Rng } from '../kit';
import { Bars } from '../figures';
import { Flaps } from '../toys';

/** DNA to protein: pairing, transcription, translation with the codon table, and what a mutation does. */

/** The standard genetic code, in U C A G order for each of the three letters. */
const CODE = 'FFLLSSSSYY**CC*WLLLLPPPPHHQQRRRRIIIMTTTTNNKKSSRRVVVVAAAADDEEGGGG';
const AMINO: Record<string, [short: string, name: string]> = { F: ['Phe', 'phenylalanine'], L: ['Leu', 'leucine'], S: ['Ser', 'serine'], Y: ['Tyr', 'tyrosine'], C: ['Cys', 'cysteine'], W: ['Trp', 'tryptophan'], P: ['Pro', 'proline'], H: ['His', 'histidine'], Q: ['Gln', 'glutamine'], R: ['Arg', 'arginine'], I: ['Ile', 'isoleucine'], M: ['Met', 'methionine'], T: ['Thr', 'threonine'], N: ['Asn', 'asparagine'], K: ['Lys', 'lysine'], V: ['Val', 'valine'], A: ['Ala', 'alanine'], D: ['Asp', 'aspartic acid'], E: ['Glu', 'glutamic acid'], G: ['Gly', 'glycine'], '*': ['Stop', 'stop'] };
export const translate = (codon: string) => CODE['UCAG'.indexOf(codon[0]) * 16 + 'UCAG'.indexOf(codon[1]) * 4 + 'UCAG'.indexOf(codon[2])];
const nameOf = (a: string) => AMINO[a][0];

const PAIR: Record<string, string> = { A: 'T', T: 'A', G: 'C', C: 'G', U: 'A' };
const flipDna = (s: string) => [...s].map((c) => PAIR[c]).join('');
const rna = (s: string) => s.replace(/T/g, 'U');
const threes = (s: string) => s.match(/.{1,3}/g) ?? [];
const spaced = (s: string, at = 0) => [...(at % 3 ? [s.slice(0, at % 3)] : []), ...threes(s.slice(at % 3))].join(' ');

type Kind = 'template' | 'coding' | 'mrna';
const KINDS = [{ id: 'template', label: 'the template strand' }, { id: 'coding', label: 'the coding strand' }, { id: 'mrna', label: 'mRNA' }];
/** Letters only, from anything typed: "5'-ATG GCC-3'" → "ATGGCC". */
function readStrand(raw: string, key: string): string {
  const s = raw.toUpperCase().replace(/[53]\s*['’′]?\s*[-–—]?|[-–—]\s*[53]\s*['’′]?/g, (m) => (/[53]/.test(m) ? '' : m)).replace(/[^A-Z]/g, '');
  const bad = [...s].find((c) => !'ATGCU'.includes(c));
  if (bad) fail(`${bad} isn’t a base. Use A, T, G and C (or U for RNA).`, key);
  if (s.includes('T') && s.includes('U')) fail('T is only in DNA and U is only in RNA, so a strand can’t have both.', key);
  if (!s) fail('Type a strand, like TAC GGA CTT ATT.', key);
  if (s.length > 180) fail('Up to 180 letters at a time.', key);
  return s;
}
const toMrna = (s: string, kind: Kind) => (s.includes('U') || kind === 'mrna' ? rna(s) : kind === 'coding' ? rna(s) : rna(flipDna(s)));

/** Codons from the start on, stopping at a stop. */
function read(m: string, start: string): { at: number; codons: string[]; acids: string[]; stopped: boolean } {
  const at = start === 'first' ? 0 : m.indexOf('AUG');
  if (at < 0) return { at, codons: [], acids: [], stopped: false };
  const codons: string[] = [];
  const acids: string[] = [];
  for (let j = at; j + 3 <= m.length; j += 3) {
    const c = m.slice(j, j + 3);
    codons.push(c);
    acids.push(translate(c));
    if (translate(c) === '*') return { at, codons, acids, stopped: true };
  }
  return { at, codons, acids, stopped: false };
}
const chain = (acids: string[]) => acids.filter((a) => a !== '*').map(nameOf).join('–') || 'nothing';

/** The strands lined up, one column for each codon. */
function Ribbon({ dna, codons, acids, lit }: { dna?: string[]; codons: string[]; acids: string[]; lit?: (j: number) => boolean }) {
  return (
    <div className="kit-codons" role="img" aria-label={`Codons: ${codons.map((c, j) => `${c} is ${AMINO[acids[j]][1]}`).join(', ')}`}>
      {codons.map((c, j) => (
        <div key={j} className={`kit-codon ${lit?.(j) ? 'is-lit' : ''}`} data-stop={acids[j] === '*' || undefined} style={{ animationDelay: `${Math.min(j, 14) * 50}ms` }}>
          {dna && <span className="kit-bases">{[...(dna[j] ?? '')].map((b, k) => <i key={k} data-base={b}>{b}</i>)}</span>}
          <span className="kit-bases">{[...c].map((b, k) => <i key={k} data-base={b}>{b}</i>)}</span>
          <b title={AMINO[acids[j]][1]}>{nameOf(acids[j])}</b>
        </div>
      ))}
    </div>
  );
}

function protein(i: Inputs): KitOk {
  const s = readStrand(text(i, 's', 'Type a strand, like TAC GGA CTT ATT.'), 's');
  const kind: Kind = s.includes('U') ? 'mrna' : (i.c_s as Kind);
  const m = toMrna(s, kind);
  if (m.length < 3) fail('It takes three letters to make one codon, so give at least three.', 's');
  let start = i.c_start;
  const noAug = start !== 'first' && !m.includes('AUG');
  if (noAug) start = 'first';
  const r = read(m, start);
  const dna = kind === 'mrna' ? undefined : threes(s.slice(r.at));
  const { steps, add } = stepList();
  const asks: KitOk['asks'] = [];
  if (kind === 'template') {
    add('Copy it into mRNA', `"DNA: ${spaced(s, r.at)}",   "mRNA: ${spaced(m, r.at)}"`, 'A pairs with U, T with A, G with C, C with G.', 'rna');
    const three = m.slice(r.at, r.at + 3);
    const src = s.slice(r.at, r.at + 3);
    asks.push(askPick({ id: 'rna', teach: 'The template is read by **pairing**: T→A, G→C, C→G. RNA has no T, so A pairs with **U**.', prompt: `The DNA says ${src}. What does the mRNA say?`, options: [three, flipDna(src), rna(src), [...three].reverse().join('')].filter((x, j, a) => a.indexOf(x) === j), why: 'Pair up each letter.', after: `"${src} → ${three}"` }));
  } else if (kind === 'coding') {
    add('Swap T for U', `"DNA: ${spaced(s, r.at)}",   "mRNA: ${spaced(m, r.at)}"`, 'The coding strand already matches the mRNA, apart from T and U.', 'rna');
    asks.push(askPick({ id: 'rna', teach: 'The **coding** strand reads just like the mRNA. The only difference is that RNA uses U where DNA has T.', prompt: 'So how do you get the mRNA?', options: ['change every T to U', 'pair up every letter', 'read it backwards'], why: 'It already matches.', after: `"${spaced(m)}"` }));
  }
  if (start !== 'first') {
    add('Find the start', r.at ? `"${m.slice(0, r.at)}" → "AUG"` : '"AUG"', r.at ? `The first ${np(r.at)} letter${r.at > 1 ? 's' : ''} before AUG aren’t read.` : 'It begins right away with AUG, the start codon.', 'start');
    asks.push(askPick({ id: 'start', teach: 'The ribosome looks for the **start codon**, and reads in threes from there.', prompt: 'Which codon means start?', options: ['AUG', 'UAA', 'GUA'], why: 'AUG is also methionine, so proteins begin with Met.', after: '"AUG" = "Met"' }));
  }
  add('Look up each codon', r.codons.map((c, j) => `"${c}": "${nameOf(r.acids[j])}"`).join(',   '), r.stopped ? 'A stop codon ends it. It doesn’t add an amino acid.' : undefined, 'aa');
  const j = Math.max(0, r.acids.findIndex((a, k) => k > 0 && a !== '*'));
  const right = r.acids[j];
  if (right) asks.push(askPick({ id: 'aa', teach: 'Three letters make a **codon**, and each codon stands for one amino acid. Look it up in the codon table.', prompt: `What does ${r.codons[j]} make?`, options: [cap1(AMINO[right][1]), ...['leucine', 'glycine', 'serine', 'proline'].filter((x) => x !== AMINO[right][1]).slice(0, 3).map(cap1)], hint: 'First letter down the side, second along the top, third inside the box.', why: 'That’s what the table says.', after: `"${r.codons[j]}" = "${nameOf(right)}"` }));
  const made = r.acids.filter((a) => a !== '*').length;
  const out = chain(r.acids);
  const left = (m.length - r.at) % 3;
  return {
    ok: true, answer: `"${out}"`, answerPlain: out, answerSize: 'lg', steps, label: `Protein from ${s.length > 15 ? `${s.slice(0, 15)}…` : s}`,
    caption: noAug ? 'There’s no AUG in it, so UJI read it from the first letter.' : r.stopped ? `${np(made)} amino acid${made === 1 ? '' : 's'}, then stop.` : `${np(made)} amino acid${made === 1 ? '' : 's'}. There’s no stop codon${left ? `, and ${left} letter${left > 1 ? 's are' : ' is'} left over` : ''}.`,
    details: [{ label: 'mRNA', value: `"${spaced(m, r.at)}"` }, ...(kind !== 'mrna' ? [{ label: 'The other DNA strand', value: `"${spaced(flipDna(s), r.at)}"` }] : []), { label: 'One-letter names', value: `"${r.acids.filter((a) => a !== '*').join('')}"` }],
    figure: <Ribbon dna={dna} codons={r.codons} acids={r.acids} />,
    asks,
    guide: { goal: 'Read a gene and build its protein.', idea: 'DNA is the master recipe. **mRNA** is the copy that gets taken to the kitchen, and the ribosome reads it **three letters at a time**. Each three-letter word is one amino acid.', plan: [...(kind === 'mrna' ? [] : ['DNA → mRNA.']), 'Find AUG and start there.', 'Split into threes.', 'Look each one up until a stop.'], watch: ['RNA has U where DNA has T.', 'Look up the **mRNA** codon, not the DNA or the tRNA.'], check: 'A protein that started properly begins with Met.' },
  };
}
const cap1 = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

function mutate(i: Inputs): KitOk {
  const [a, b] = [readStrand(text(i, 's1', 'Give the original strand.'), 's1'), readStrand(text(i, 's2', 'Give the changed strand too.'), 's2')];
  const kind: Kind = a.includes('U') || b.includes('U') ? 'mrna' : (i.c_s as Kind);
  const [ma, mb] = [toMrna(a, kind), toMrna(b, kind)];
  if (ma === mb) fail('Those two are the same. Change a letter in the second one.', 's2');
  const start = ma.includes('AUG') && mb.includes('AUG') ? 'aug' : 'first';
  const [ra, rb] = [read(ma, start), read(mb, start)];
  if (!ra.codons.length) fail('It takes three letters to make one codon, so give at least three.', 's1');
  const d = b.length - a.length;
  let at = 0;
  while (at < Math.min(a.length, b.length) && a[at] === b[at]) at++;
  const diffs = d === 0 ? [...a].filter((c, j) => c !== b[j]).length : Math.abs(d);
  const [pa, pb] = [chain(ra.acids), chain(rb.acids)];
  const how = d === 0 ? (diffs === 1 ? 'substitution' : `${diffs} substitutions`) : d > 0 ? 'insertion' : 'deletion';
  const lenA = ra.acids.filter((x) => x !== '*').length;
  const lenB = rb.acids.filter((x) => x !== '*').length;
  const lostStart = ma.includes('AUG') && ma.indexOf('AUG') === ra.at && !mb.includes('AUG') && ra.stopped;
  const type = d !== 0 && Math.abs(d) % 3 !== 0 ? 'frameshift' : pa === pb && ra.stopped === rb.stopped ? 'silent' : d !== 0 ? 'in-frame' : rb.stopped && lenB < lenA ? 'nonsense' : ra.stopped && !rb.stopped && lenB > lenA ? 'stop-lost' : 'missense';
  const NAMES: Record<string, [string, string]> = {
    silent: ['silent mutation', 'The letters changed, but the protein didn’t.'],
    missense: ['missense mutation', diffs === 1 ? 'One amino acid is swapped for another.' : 'The amino acids changed.'],
    nonsense: ['nonsense mutation', 'It makes a stop too early, so the protein is cut short.'],
    frameshift: ['frameshift mutation', 'Everything after it is read in the wrong threes.'],
    'in-frame': [`in-frame ${how}`, `Whole codons were ${d > 0 ? 'added' : 'lost'}, so the rest still reads right.`],
    'stop-lost': ['stop-loss mutation', 'The stop is gone, so it keeps on going.'],
  };
  const [name, what] = NAMES[type];
  const { steps, add } = stepList();
  add('What changed', d === 0 ? `"${a[at]} → ${b[at]} at letter ${at + 1}"` : `"${Math.abs(d)} letter${Math.abs(d) > 1 ? 's' : ''} ${d > 0 ? 'added' : 'missing'} at letter ${at + 1}"`, `That’s ${/^\d/.test(how) ? how : `a${/^[aeiou]/.test(how) ? 'n' : ''} ${how}`}.`, 'kind');
  add('The original protein', `"${pa}"`, ra.codons.join(' '), undefined);
  add('The new protein', `"${pb}"`, rb.codons.join(' '), 'type');
  add('Compare', `"${name}"`, what, 'type');
  const others = ['silent', 'missense', 'nonsense', 'frameshift'].filter((x) => x !== type);
  const from = type === 'frameshift' ? Math.floor(Math.max(0, at - rb.at) / 3) : -1;
  return {
    ok: true, answer: `"${name}"`, answerPlain: name, answerSize: 'lg', steps, label: `${cap1(how)} at letter ${at + 1}`, caption: lostStart ? 'The start codon is gone, so this protein may not get made at all.' : what,
    details: [{ label: 'Before', value: `"${pa}"` }, { label: 'After', value: `"${pb}"` }],
    figure: <div className="kit-codon-pair"><span>Before</span><Ribbon codons={ra.codons} acids={ra.acids} lit={(j) => ra.codons[j] !== rb.codons[j]} /><span>After</span><Ribbon codons={rb.codons} acids={rb.acids} lit={(j) => (from >= 0 ? j >= from : ra.codons[j] !== rb.codons[j])} /></div>,
    asks: [
      askPick({ id: 'kind', teach: 'Letters can be **swapped** (substitution), **added** (insertion) or **lost** (deletion).', prompt: 'What happened here?', options: [d === 0 ? 'a substitution' : d > 0 ? 'an insertion' : 'a deletion', ...['a substitution', 'an insertion', 'a deletion'].filter((x) => x !== (d === 0 ? 'a substitution' : d > 0 ? 'an insertion' : 'a deletion'))], hint: 'Compare how long they are.', why: d === 0 ? 'Same length, different letter.' : d > 0 ? 'It got longer.' : 'It got shorter.', after: `"${how}"` }),
      askPick({ id: 'type', teach: '**Silent**: same protein. **Missense**: a different amino acid. **Nonsense**: an early stop. **Frameshift**: the threes slide over.', prompt: `${pa} became ${pb}. Which kind is it?`, options: [name, ...others.map((x) => NAMES[x][0]).filter((x) => x !== name)], why: what, after: `"${name}"` }),
    ],
    guide: { goal: 'Work out what a mutation does to the protein.', idea: 'Think of a sentence made only of three-letter words: THE CAT ATE THE RAT. Swap a letter and one word is odd. **Lose** a letter and every word after it is nonsense.', plan: ['Find the letter that changed.', 'Translate both.', 'Compare the proteins.'], watch: ['A changed letter doesn’t always change the protein: many codons mean the same thing.', 'Adding or losing 3 letters doesn’t shift the frame.'], check: 'Only insertions and deletions can cause a frameshift.' },
  };
}

const TO: Extract<KitField, { kind: 'choice' }> = { kind: 'choice', key: 'c_to', label: 'Write', options: [{ id: 'dna', label: 'the other DNA strand' }, { id: 'mrna', label: 'the mRNA' }] };
/** Just the copy: the strand across from it, or the mRNA made from it. */
function copy(i: Inputs): KitOk {
  const s = readStrand(text(i, 's', 'Type a strand, like TAC GGA CTT ATT.'), 's');
  const kind: Kind = s.includes('U') ? 'mrna' : (i.c_s as Kind);
  const want = choiceOf(TO, i);
  if (kind === 'mrna' && want === 'mrna') fail('That already is RNA. Pick the DNA strand to go back to DNA.', 's');
  const out = want === 'mrna' ? toMrna(s, kind) : flipDna(s);
  const swap = want === 'mrna' && kind === 'coding';
  const { steps, add } = stepList();
  add('The rule', swap ? '"T → U"' : want === 'mrna' ? '"A → U,  T → A,  G → C,  C → G"' : kind === 'mrna' ? '"A → T,  U → A,  G → C,  C → G"' : '"A → T,  T → A,  G → C,  C → G"', swap ? 'The coding strand already matches the mRNA. RNA just uses U where DNA has T.' : want === 'mrna' ? 'Every base pairs with its partner, and RNA has no T, so A gets a U.' : 'Every base pairs with its partner.', 'rule');
  add('Go letter by letter', `"${spaced(s)}" → "${spaced(out)}"`, swap ? undefined : 'If your class marks the ends, 5′ sits across from 3′: a strand written 5′ to 3′ gets a copy that runs 3′ to 5′.', 'go');
  const three = s.slice(0, 3);
  const right = out.slice(0, 3);
  const wrong = [...new Set([rna(flipDna(three)), flipDna(three), three, [...right].reverse().join(''), rna(three)])].filter((x) => x !== right).slice(0, 3);
  return {
    ok: true, answer: `"${spaced(out)}"`, answerPlain: spaced(out), answerSize: 'lg', steps, label: `${want === 'mrna' ? 'mRNA' : 'Other strand'} for ${s.length > 15 ? `${s.slice(0, 15)}…` : s}`,
    details: [{ label: 'Letters', value: String(s.length) }],
    figure: <div className="kit-codons" role="img" aria-label={`${s} across from ${out}`}>{threes(s).map((c, j) => <div key={j} className="kit-codon" style={{ animationDelay: `${Math.min(j, 14) * 50}ms` }}><span className="kit-bases">{[...c].map((b, k) => <i key={k} data-base={b}>{b}</i>)}</span><span className="kit-bases">{[...threes(out)[j]].map((b, k) => <i key={k} data-base={b}>{b}</i>)}</span></div>)}</div>,
    asks: [askPick({ id: 'go', teach: swap ? 'The coding strand reads just like the mRNA, with T where RNA has U.' : `**A pairs with ${want === 'mrna' ? 'U' : 'T'}** and **G pairs with C**.${want === 'mrna' ? ' RNA has no T.' : ''}`, prompt: `It starts ${three}. What does the copy start with?`, options: [right, ...wrong], why: swap ? 'Every T turns into a U.' : 'Pair up each letter.', after: `"${spaced(out)}"` })],
    guide: { goal: want === 'mrna' ? 'Copy the DNA into mRNA.' : 'Write the strand on the other side.', idea: 'DNA is a ladder and every rung is a pair. If you know one side, you know the other.', plan: ['Write down the pairs.', 'Go one letter at a time.'], watch: want === 'mrna' ? ['RNA never has a T. Every A in the template gets a U.'] : ['A never faces G or C.'], check: 'Do it again to the copy, and you should get the first one back.' },
  };
}

const BASES = ['A', 'T', 'G', 'C'] as const;
function chargaff(i: Inputs): KitOk {
  const b = (BASES.find((x) => x === i.c_b) ?? 'A') as (typeof BASES)[number];
  const x = num(i, 'pct', 'the percent', { min: 0, max: 50 });
  const mate = PAIR[b];
  const other = Number(((100 - 2 * x) / 2).toFixed(6));
  const [o1, o2] = BASES.filter((y) => y !== b && y !== mate);
  const len = has(i, 'len') ? num(i, 'len', 'the number of base pairs', { above: 0, int: true }) : null;
  const v = (y: string) => (y === b || y === mate ? x : other);
  const { steps, add } = stepList();
  add(`${b} pairs with ${mate}`, `"${mate}" = "${b}" = ${n(x)}%`, 'Every one sits across from its partner, so there are just as many.', 'mate');
  add('What’s left', `100% - 2 · ${n(x)}% = ${n(100 - 2 * x)}%`, undefined, 'rest');
  add(`Split it between ${o1} and ${o2}`, `{${n(100 - 2 * x)}%/2} = ${n(other)}%`, `${o1} and ${o2} pair up, so they share it evenly.`, 'rest');
  const h = len ? Math.round(len * ((2 * v('A')) / 100)) * 2 + (len - Math.round(len * ((2 * v('A')) / 100))) * 3 : 0;
  if (len) add('Count them', BASES.map((y) => `"${y}": ${n(Math.round((v(y) / 100) * 2 * len))}`).join(',   '), `${np(len)} base pairs is ${np(2 * len)} bases.`);
  const answer = BASES.filter((y) => y !== b).map((y) => `"${y}": ${n(v(y))}%`).join(',  ');
  return {
    ok: true, answer, answerPlain: answer.replace(/"/g, '').replace(/ {2}/g, ' '), answerSize: 'lg', steps, label: `${np(x)}% ${b}`, caption: `G–C pairs hold on with 3 bonds and A–T with 2, so ${v('G') > v('A') ? 'this DNA is harder to pull apart than most' : v('G') < v('A') ? 'this DNA comes apart a bit more easily than most' : 'this is a middle-of-the-road strand'}.`,
    quantities: [...BASES.map((y) => ({ key: y, label: `Percent ${y}`, value: v(y), unit: '%' })), { key: 'gc', label: 'Percent G + C', value: 2 * v('G'), unit: '%' }, ...(len ? [{ key: 'h', label: 'Hydrogen bonds', value: h }] : [])],
    details: [{ label: 'G + C', value: `${n(2 * v('G'))}%` }, ...(len ? [{ label: 'Hydrogen bonds', value: n(h) }] : [])],
    figure: <Bars label="How much of each base" unit="%" items={BASES.map((y) => ({ label: y, value: v(y), lit: y === b, tone: y === b || y === mate ? 'accent' : 'coral' }))} />,
    asks: [
      askNum({ id: 'mate', teach: 'In double-stranded DNA, **A always faces T** and **G always faces C**.', prompt: `What percent is ${mate}?`, answer: x, why: `One ${mate} for every ${b}.`, after: `"${mate}" = ${n(x)}%` }),
      askNum({ id: 'rest', teach: `The other two share what’s left, evenly.`, prompt: `What percent is ${o1}?`, context: `{100 - 2 · ${n(x)}/2}`, answer: other, slip: [[100 - 2 * x, 'That’s both of them together. Split it in half.'], [100 - x, 'Take away both partners first, not just one.']], why: 'Half of what’s left.', after: `"${o1}" = ${n(other)}%` }),
    ],
    guide: { goal: 'Find how much of each base there is.', idea: 'DNA is a ladder and every rung is a pair: A–T or G–C. So A = T and G = C, always. That’s **Chargaff’s rule**.', plan: ['Its partner is the same.', 'Take both away from 100%.', 'Halve what’s left.'], watch: ['This only works for **double**-stranded DNA.'], check: 'All four should add up to 100%.' },
  };
}

/** The copy being made as you type, on little flaps like a station board. */
function Copy({ i }: { i: Inputs }) {
  const s = (i.s ?? '').toUpperCase().replace(/[^ATGCU]/g, '').slice(0, 24);
  if (s.length < 2 || (s.includes('U') && s.includes('T'))) return null;
  const kind = (s.includes('U') ? 'mrna' : i.c_s || 'template') as Kind;
  if (kind === 'mrna') return null;
  return (
    <div className="kit-transcribe">
      <span>mRNA</span>
      {threes(toMrna(s, kind)).map((c, j) => <Flaps key={j} text={c} size={16} />)}
    </div>
  );
}

const STRAND = { kind: 'choice' as const, key: 'c_s' as const, label: 'This is', options: KINDS };
/** A made-up gene: Met, a few amino acids, stop. */
function gene(r: Rng, len: number): string {
  const all = 'UCAG'.split('').flatMap((a) => 'UCAG'.split('').flatMap((b) => 'UCAG'.split('').map((c) => a + b + c))).filter((c) => translate(c) !== '*' && c !== 'AUG');
  return `AUG${Array.from({ length: len }, () => pick(r, all)).join('')}${pick(r, ['UAA', 'UAG', 'UGA'])}`;
}
const asKind = (m: string, kind: string) => { const d = m.replace(/U/g, 'T'); return kind === 'mrna' ? spaced(m) : kind === 'coding' ? spaced(d) : spaced(flipDna(d)); };
const kit: KitDef = {
  modes: [
    { id: 'protein', label: 'Protein', title: 'From a strand to amino acids', solve: protein, live: (i) => <Copy i={i} />, fields: [STRAND, { kind: 'choice', key: 'c_start', label: 'Start at', options: [{ id: 'aug', label: 'the first AUG' }, { id: 'first', label: 'the first letter' }] }, { kind: 'expr', key: 's', label: 'The strand', placeholder: 'TAC GGA CTT ATT' }], examples: [{ s: 'TAC CGG AAA CTT ATT', c_s: 'template' }, { s: 'AUG GCU UAC GGC UGA', c_s: 'mrna' }, { s: 'CC ATG TTT CAC TAA GG', c_s: 'coding' }], make: (r, c) => ({ s: asKind(gene(r, 2 + Math.floor(r() * 3)), c.c_s || 'template') }) },
    { id: 'copy', label: 'Copy', title: 'The other strand, or the mRNA', solve: copy, fields: [STRAND, TO, { kind: 'expr', key: 's', label: 'The strand', placeholder: 'ATT GCC GTA' }], examples: [{ s: 'ATT GCC GTA', c_s: 'template', c_to: 'dna' }, { s: 'TAC GGA CTT', c_s: 'template', c_to: 'mrna' }, { s: 'AUG CCU GAA', c_s: 'mrna', c_to: 'dna' }], make: (r, c) => { const g = gene(r, 2); const k = c.c_s || 'template'; return { s: asKind(g, k), c_s: k, c_to: k === 'mrna' ? 'dna' : c.c_to || 'dna' }; } },
    { id: 'mutate', label: 'Mutations', title: 'What does this change do?', solve: mutate, fields: [STRAND, { kind: 'expr', key: 's1', label: 'Original', placeholder: 'AUG GAG UAC UGA' }, { kind: 'expr', key: 's2', label: 'Changed', placeholder: 'AUG GUG UAC UGA' }], examples: [{ s1: 'ATG GAG TAC TGA', s2: 'ATG GTG TAC TGA', c_s: 'coding' }, { s1: 'AUG UAC GGU UAA', s2: 'AUG UAA GGU UAA', c_s: 'mrna' }, { s1: 'AUG GCU UAC GGC UGA', s2: 'AUG GCC UAC GGC UGA', c_s: 'mrna' }, { s1: 'AUG GCU UAC GGC UGA', s2: 'AUG GUU ACG GCU GA', c_s: 'mrna' }], make: (r, c) => { const k = c.c_s || 'template'; for (;;) { const g = gene(r, 3); const at = 3 + Math.floor(r() * 9); const roll = r(); const b = roll < 0.65 ? g.slice(0, at) + pick(r, 'UCAG'.split('')) + g.slice(at + 1) : roll < 0.82 ? g.slice(0, at) + g.slice(at + 1) : g.slice(0, at) + pick(r, 'UCAG'.split('')) + g.slice(at); if (b !== g) return { s1: asKind(g, k), s2: asKind(b, k) }; } } },
    { id: 'pairs', label: 'Base pairs', title: 'Chargaff’s rule: how much of each base', solve: chargaff, fields: [{ kind: 'choice', key: 'c_b', label: 'You know', options: BASES.map((b) => ({ id: b, label: b })) }, { kind: 'num', key: 'pct', label: 'How much of it', suffix: '%' }, { kind: 'num', key: 'len', label: 'Base pairs', optional: true }], examples: [{ c_b: 'A', pct: '30' }, { c_b: 'G', pct: '21', len: '1000' }], make: (r) => ({ c_b: pick(r, BASES), pct: String(12 + Math.floor(r() * 26)) }) },
  ],
  khan: [khan('unit', 'Gene expression and regulation', 'https://www.khanacademy.org/science/ap-biology/gene-expression-and-regulation')],
};
export default kit;
