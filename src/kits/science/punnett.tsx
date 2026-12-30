import { dataList } from '../../links/sets';
import { useState } from 'react';
import type { Markup } from '../../math/markup';
import { askNum, askPick, fail, has, khan, np, pick, stepList, text, type Inputs, type KitDef, type KitOk, type Rng } from '../kit';
import { MathGrid, Stack, type Tone } from '../figures';

/** Punnett squares: one to three genes, traits on the X, and blood types. */

/** One kind of offspring: how it's written, what it looks like, and how many boxes it fills. */
interface Kid { geno: string; plain: string; look: string; n: number }
const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);
const lowest = (ns: number[]) => { const g = ns.reduce(gcd); return ns.map((v) => v / g); };
const pct = (v: number) => `${np(Number((v * 100).toFixed(2)))}%`;
const TONES: Tone[] = ['accent', 'coral', 'green', 'ink'];
/** "3 purple : 1 white", or "all purple". */
function ratio(rows: [string, number][]): { m: Markup; plain: string } {
  if (rows.length === 1) return { m: `"all ${rows[0][0]}"`, plain: `all ${rows[0][0]}` };
  const low = lowest(rows.map((r) => r[1]));
  return { m: rows.map(([l], j) => `${low[j]} "${l}"`).join(' : '), plain: rows.map(([l], j) => `${low[j]} ${l}`).join(' : ') };
}
function tally<T>(xs: T[], key: (x: T) => string): [string, number][] {
  const m = new Map<string, number>();
  for (const x of xs) m.set(key(x), (m.get(key(x)) ?? 0) + 1);
  return [...m];
}

/** The chance of each kind, for a linked window. */
const chances = (looks: [string, number][]) => { const all = looks.reduce((s, l) => s + l[1], 0); return looks.slice(0, 8).map(([l, k], j) => ({ key: `l${j}`, label: `Chance of ${l}`, value: k / all, dim: 'fraction' as const })); };

/** The square, with a box for rolling real offspring under it: chance is lumpy until you roll a lot. */
function Square({ top, side, cells, looks, all }: { top: Markup[]; side: Markup[]; cells: Kid[][]; looks: string[]; all: [string, number][] }) {
  const tone = (l: string) => TONES[Math.min(looks.indexOf(l), 3)];
  return (
    <Stack>
      <MathGrid label="Punnett square" top={top} side={side} cells={cells.map((r) => r.map((c) => c.geno))} tones={cells.map((r) => r.map((c) => tone(c.look)))} />
      <Roll looks={all} />
    </Stack>
  );
}
function Roll({ looks }: { looks: [string, number][] }) {
  const [got, setGot] = useState<number[]>(() => looks.map(() => 0));
  const total = looks.reduce((s, l) => s + l[1], 0);
  const done = got.reduce((a, b) => a + b, 0);
  const roll = (k: number) => {
    const next = done >= 2000 ? looks.map(() => 0) : [...got];
    for (let j = 0; j < k; j++) { let x = Math.random() * total; let at = 0; while (at < looks.length - 1 && x >= looks[at][1]) x -= looks[at++][1]; next[at]++; }
    setGot(next);
  };
  return (
    <div className="kit-roll">
      {looks.map(([l, n], j) => (
        <div key={l} className="kit-roll-row" data-tone={TONES[Math.min(j, 3)]}>
          <span>{l}</span>
          <span className="kit-roll-track"><i style={{ width: `${done ? (got[j] / done) * 100 : 0}%` }} /><b style={{ left: `${(n / total) * 100}%` }} /></span>
          <output>{done ? got[j] : '–'}</output>
        </div>
      ))}
      <p>
        <button type="button" className="btn btn-sm" onClick={() => roll(10)}>Have 10 offspring</button>
        <button type="button" className="btn btn-sm" onClick={() => roll(100)}>Have 100</button>
        <span>{done ? `${np(done)} so far. The marks show what’s expected.` : 'Real families don’t match the ratio exactly.'}</span>
      </p>
    </div>
  );
}

// ─── One to three genes ────────────────────────────────────────────────

/** "aABb" → [["A","a"],["B","b"]], capitals first. */
function parent(i: Inputs, key: string): [string, string][] {
  const raw = text(i, key, 'Give both parents, like Aa and Aa.').replace(/[\s,]/g, '');
  if (!/^[A-Za-z]+$/.test(raw)) fail('Write a parent with letters only, like Aa or AaBb.', key);
  if (raw.length % 2) fail('Every gene needs two letters, one from each parent, like Aa.', key);
  const out: [string, string][] = [];
  for (let j = 0; j < raw.length; j += 2) {
    const [a, b] = [raw[j], raw[j + 1]];
    if (a.toLowerCase() !== b.toLowerCase()) fail(`${a} and ${b} aren’t the same gene. Keep each pair together, like AaBb.`, key);
    out.push(a <= b ? [a, b] : [b, a]);
  }
  if (out.length > 3) fail('Up to three genes here.', key);
  if (new Set(out.map((p) => p[0].toLowerCase())).size < out.length) fail('Each gene needs its own letter.', key);
  return out;
}
const gametes = (p: [string, string][]): string[] => p.reduce<string[]>((acc, pair) => acc.flatMap((g) => pair.map((x) => g + x)), ['']);
const join = (a: string, b: string) => [...a].map((x, j) => (x <= b[j] ? x + b[j] : b[j] + x)).join('');
const isCap = (c: string) => c !== c.toLowerCase();

function cross(i: Inputs): KitOk {
  const [p, q] = [parent(i, 'a'), parent(i, 'b')];
  const genes = p.length;
  if (genes !== q.length || p.some((x, j) => x[0].toLowerCase() !== q[j][0].toLowerCase())) fail('Both parents need the same genes, in the same order.', 'b');
  const how = genes === 1 ? i.c_how : 'dom';
  const words = has(i, 't') ? i.t.split(/[;,/]|\band\b/i).map((w) => w.trim()).filter(Boolean) : [];
  if (words.length && words.length !== genes * 2) fail(`Give ${genes * 2} looks: ${Array.from({ length: genes }, () => 'dominant, recessive').join('; ')}.`, 't');
  const L = p.map((x) => x[0].toUpperCase());
  /** What a genotype looks like. */
  const look = (g: string): string => {
    if (how !== 'dom') {
      const [d, r] = words.length ? words : ['', ''];
      if (g[0] === g[1]) return isCap(g[0]) ? d || g : r || g;
      return !words.length ? g : how === 'both' ? `${d} and ${r}` : `in between`;
    }
    const parts = L.map((_, j) => (isCap(g[2 * j]) ? words[2 * j] ?? `${L[j]}_` : words[2 * j + 1] ?? L[j].toLowerCase().repeat(2)));
    return words.length ? parts.join(', ') : parts.join('');
  };
  const [gp, gq] = [gametes(p), gametes(q)];
  const kid = (a: string, b: string): Kid => { const g = join(a, b); return { geno: `"${g}"`, plain: g, look: look(g), n: 1 }; };
  const cells = gq.map((b) => gp.map((a) => kid(a, b)));
  const flat = cells.flat();
  const genos = tally(flat, (k) => k.plain).sort((x, y) => (x[0] < y[0] ? -1 : 1));
  const caps = (g: string) => L.reduce((s, _, j) => s + (isCap(g[2 * j]) ? 2 ** (genes - j) : 0) + (isCap(g[2 * j + 1]) ? 0.01 : 0), 0);
  const order = new Map(flat.map((k) => [k.look, caps(k.plain)] as const));
  const looks = tally(flat, (k) => k.look).sort((x, y) => order.get(y[0])! - order.get(x[0])!);
  const [A, B] = [p.map((x) => x.join('')).join(''), q.map((x) => x.join('')).join('')];
  const uniq = (g: string[]) => [...new Set(g)];
  const { steps, add } = stepList();
  add('What each parent can pass on', `"${A}": "${uniq(gp).join(', ')}",   "${B}": "${uniq(gq).join(', ')}"`, genes > 1 ? 'One letter of each gene, in every combination.' : 'Just one of the two letters.', 'gam');
  add('Fill in the square', genos.length === 1 ? `"all ${genos[0][0]}"` : genos.map(([g, c]) => `${c} "${g}"`).join(',  '), `${flat.length} boxes, all equally likely.${genes > 2 ? ' That’s a lot to draw, so it’s quicker to do each gene by itself and multiply.' : ''}`, 'geno');
  const out = ratio(looks);
  add(how === 'dom' ? 'One capital is enough to show' : how === 'both' ? 'Both show at once' : 'One of each is in between', out.m, how === 'dom' ? 'The recessive look needs two small letters.' : how === 'both' ? 'That’s codominance.' : 'That’s incomplete dominance: neither one wins.', 'look');
  let [answer, answerPlain] = [out.m, out.plain];
  const asks: KitOk['asks'] = [
    askPick({ id: 'gam', teach: 'A parent has two letters for each gene, but passes on only **one**. It’s a coin flip which.', prompt: `What can ${A} pass on?`, options: [uniq(gp).join(' or '), A, ...(genes === 1 ? [uniq(gp).length > 1 ? `only ${gp[0]}` : `${L[0]} or ${L[0].toLowerCase()}`] : [`${L.join('')} or ${L.join('').toLowerCase()}`, L.map((l) => l + l.toLowerCase()).join(' or ')])].filter((x, j, all) => all.indexOf(x) === j), why: genes > 1 ? 'Every mix of one letter from each gene.' : 'One letter at a time.', after: `"${uniq(gp).join(', ')}"` }),
    askNum({ id: 'geno', teach: 'Each box gets one gamete from the top and one from the side.', prompt: `How many of the ${flat.length} boxes are ${genos[genos.length - 1][0]}?`, answer: genos[genos.length - 1][1], hint: genes > 1 ? 'Count for one gene at a time, then multiply.' : 'Fill the boxes in and count.', why: 'Count them in the square.', after: `${genos[genos.length - 1][1]} "of ${flat.length}"` }),
  ];
  if (looks.length > 1) asks.push(askPick({ id: 'look', teach: how === 'dom' ? 'A **dominant** trait shows with just one capital letter. A recessive one needs two small ones.' : how === 'both' ? 'With **codominance** you see both traits at once, like spots of each color.' : 'With **incomplete dominance** one of each gives something in between, like pink from red and white.', prompt: 'What’s the ratio of looks?', options: [out.plain, ratio([...looks.map(([l], j) => [l, j ? 1 : looks.length === 2 ? 5 : 7] as [string, number])]).plain, ratio([...looks].map(([l], j) => [l, looks.length - j + (j === looks.length - 1 ? 2 : 0)] as [string, number])).plain], why: 'Count the boxes that look the same.', after: out.m }));
  const details = [...(genos.length < 5 ? [{ label: 'Genotypes', value: ratio(genos).m }] : []), ...looks.map(([l, c]) => ({ label: l, value: `${pct(c / flat.length)}` }))];
  if (has(i, 'want')) {
    const w = i.want.replace(/[\s,-]/g, (c) => (c === '-' ? '_' : ''));
    const re = w.length === genes * 2 && L.every((l, j) => [l, l.toLowerCase(), '_'].includes(w[2 * j]) && [l, l.toLowerCase(), '_'].includes(w[2 * j + 1]));
    if (!re) fail(`Write it like the parents: ${L.map((l) => l.toLowerCase().repeat(2)).join('')} or ${L.map((l) => `${l}_`).join('')}.`, 'want');
    const fits = (g: string) => L.every((_, j) => { const [x, y] = [w[2 * j], w[2 * j + 1]]; const pr = [g[2 * j], g[2 * j + 1]]; const ok = (a: string, b: string) => a === '_' || a === b; return (ok(x, pr[0]) && ok(y, pr[1])) || (ok(x, pr[1]) && ok(y, pr[0])); });
    const c = flat.filter((k) => fits(k.plain)).length;
    const g = gcd(c, flat.length) || 1;
    answer = `P("${w}") = ${c === 0 ? '0' : c === flat.length ? '1' : `{${c / g}/${flat.length / g}} = ${pct(c / flat.length)}`}`;
    answerPlain = `P(${w}) = ${c === 0 ? '0' : c === flat.length ? '1' : `${c / g}/${flat.length / g} (${pct(c / flat.length)})`}`;
    add(`Chance of ${w}`, `{${c}/${flat.length}}${g > 1 && c ? ` = {${c / g}/${flat.length / g}}` : ''}`, `${c} of the ${flat.length} boxes fit.${w.includes('_') ? ' The blank can be either letter.' : ''}`, 'want');
    details.unshift({ label: 'Looks', value: out.m });
    asks.push(askNum({ id: 'want', teach: 'The chance is just boxes that fit, over all the boxes.', prompt: `What’s the chance of ${w}?`, answer: c / flat.length, why: `${c} out of ${flat.length}.`, after: `{${c}/${flat.length}}` }));
  }
  return {
    ok: true, answer, answerPlain, answerSize: 'lg', steps, label: `${A} × ${B}`, caption: has(i, 'want') ? undefined : `Each offspring has the same chance, every time.`, details,
    things: looks.length > 1 ? [dataList('cross', 'The ratio', [['Offspring', lowest(looks.map((l) => l[1]))]], { as: 'ratio' })] : [],
    quantities: chances(looks),
    figure: genes < 3 ? <Square top={gp.map((g) => `"${g}"`)} side={gq.map((g) => `"${g}"`)} cells={cells} looks={looks.map((l) => l[0])} all={looks} /> : <Roll looks={looks} />,
    asks,
    guide: { goal: `Cross ${A} with ${B}.`, idea: 'Every parent flips a coin for each gene, and the child gets one letter from each side. The square just lists **every way the coins can land**.', plan: ['Write what each parent can pass on.', 'One parent along the top, the other down the side.', 'Fill in the boxes and count.'], watch: ['A gamete carries **one** letter of each gene, never two.', ...(genes > 1 ? ['For AaBb the gametes are AB, Ab, aB, ab. Not Aa.'] : [])], check: `The boxes should add up to ${flat.length}.` },
  };
}

// ─── On the X ──────────────────────────────────────────────────────────

const TRAITS = [{ id: 'color', label: 'Color blindness', l: 'B', look: 'color blind' }, { id: 'hemo', label: 'Hemophilia', l: 'H', look: 'hemophilia' }, { id: 'eye', label: 'White eyes (flies)', l: 'R', look: 'white-eyed' }, { id: 'other', label: 'Another one', l: 'A', look: 'affected' }];
const Y = '"Y"';
function sexLinked(i: Inputs): KitOk {
  const t = TRAITS.find((x) => x.id === i.c_tr) ?? TRAITS[0];
  const [D, r] = [`"X"^{${t.l}}`, `"X"^{${t.l.toLowerCase()}}`];
  const mum = { none: [D, D], carrier: [D, r], has: [r, r] }[i.c_mum] ?? [D, r];
  const dad = [i.c_dad === 'has' ? r : D, Y];
  const fly = t.id === 'eye';
  const [girls, boys] = fly ? ['females', 'males'] : ['daughters', 'sons'];
  const kid = (m: string, d: string): Kid => {
    const boy = d === Y;
    const sick = m === r && (boy || d === r);
    const pair = !boy && m === r && d === D ? [d, m] : [m, d];
    return { geno: pair.join(' '), plain: pair.join('').replace(/[\^{}"]/g, ''), look: `${sick ? t.look : !boy && (m === r || d === r) ? 'carrier' : 'unaffected'} ${boy ? boys : girls}`, n: 1 };
  };
  const cells = dad.map((d) => mum.map((m) => kid(m, d)));
  const flat = cells.flat();
  const looks = tally(flat, (k) => k.look);
  const share = (boy: boolean) => flat.filter((k) => k.look === `${t.look} ${boy ? boys : girls}`).length / 2;
  const [sons, daughters] = [share(true), share(false)];
  const say = (v: number) => (v === 0 ? 'none' : v === 1 ? 'all' : 'half');
  const answer = `"${say(sons)} of the ${boys}, ${say(daughters)} of the ${girls}"`;
  const { steps, add } = stepList();
  const name = `${mum.join(' ')} × ${dad.join(' ')}`;
  add('Write the parents', name, `The gene is on the X. Y doesn’t carry it, so ${boys} have only one copy.`, 'boy');
  add('Fill in the square', tally(flat, (k) => k.geno).map(([g, n]) => `${n} · ${g}`).join(',   ').replace(/\b1 · /g, ''), `${cap2(boys)} get their X from the mother and Y from the father.`, 'mom');
  add(`Who has it?`, answer, daughters === 0 && looks.some(([l]) => l.startsWith('carrier')) ? `Some ${girls} are carriers: one copy, but it doesn’t show.` : undefined, 'sons');
  return {
    ok: true, answer, answerPlain: answer.replace(/"/g, ''), answerSize: 'lg', steps, label: `${t.label}: ${{ none: 'no copies', carrier: 'carrier', has: 'affected' }[i.c_mum] ?? 'carrier'} mother, ${i.c_dad === 'has' ? 'affected' : 'unaffected'} father`, caption: `That’s who’d be ${t.look === 'hemophilia' ? 'born with hemophilia' : t.look}.`,
    details: [{ label: `Any one of the ${fly ? 'offspring' : 'children'}`, value: pct((sons + daughters) / 2) }, { label: `Carrier ${girls}`, value: `"${say(flat.filter((k) => k.look === `carrier ${girls}`).length / 2)}"` }],
    figure: <Square top={mum} side={dad} cells={cells} looks={looks.map((l) => l[0])} all={looks} />,
    asks: [
      askPick({ id: 'boy', teach: `Females have two X’s, males have **one X and a Y**. This gene is on the X.`, prompt: `How many copies of this gene do ${boys} have?`, options: ['one', 'two', 'none'], why: 'Only the X carries it.', after: name }),
      askPick({ id: 'mom', teach: 'A father gives his Y to a son and his X to a daughter.', prompt: `Where do ${boys} get their X?`, options: ['from the mother', 'from the father', 'from either one'], why: 'The father gave the Y.', after: `"${boys}": ${cells[1].map((c) => c.geno).filter((x, j, a) => a.indexOf(x) === j).join('  "or"  ')}` }),
      askPick({ id: 'sons', teach: `One recessive copy is enough to show in ${boys}, because there’s no second X to cover for it.`, prompt: `How many of the ${boys} have it?`, options: [say(sons), ...['all', 'half', 'none'].filter((x) => x !== say(sons))], why: 'Look along the Y row.', after: answer }),
    ],
    guide: { goal: 'Follow a trait that’s carried on the X.', idea: `${cap2(boys)} have only one X. So whatever’s on it **shows**, with nothing to cover for it. That’s why these traits turn up more in males.`, plan: ['Put the letters on the X’s. Y stays bare.', 'Fill in the square.', `Count ${boys} and ${girls} separately.`], watch: ['Fathers can’t pass X-linked traits to sons.', 'A carrier has one copy and doesn’t show it.'], check: `Each ${fly ? 'offspring' : 'child'} is a girl half the time and a boy half the time.`.replace('girl', fly ? 'female' : 'girl').replace('boy', fly ? 'male' : 'boy') },
  };
}
const cap2 = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

// ─── Blood types ───────────────────────────────────────────────────────

const GENO: Record<string, [string, string][]> = { A: [['A', 'A'], ['A', 'O']], B: [['B', 'B'], ['B', 'O']], AB: [['A', 'B']], O: [['O', 'O']], AA: [['A', 'A']], AO: [['A', 'O']], BB: [['B', 'B']], BO: [['B', 'O']] };
const BLOOD = [{ id: 'A', label: 'A (AA or AO)' }, { id: 'AO', label: 'A, for sure AO' }, { id: 'AA', label: 'A, for sure AA' }, { id: 'B', label: 'B (BB or BO)' }, { id: 'BO', label: 'B, for sure BO' }, { id: 'BB', label: 'B, for sure BB' }, { id: 'AB', label: 'AB' }, { id: 'O', label: 'O' }];
const typeOf = (a: string, b: string) => { const s = [a, b].filter((x) => x !== 'O').sort().join(''); return s === '' ? 'O' : s === 'AA' ? 'A' : s === 'BB' ? 'B' : s; };
const allele = (x: string): Markup => (x === 'O' ? 'i' : `I^{${x}}`);
function blood(i: Inputs): KitOk {
  const [m, f] = [GENO[i.c_m] ?? GENO.AO, GENO[i.c_f] ?? GENO.BO];
  // "A" could be AA or AO: the possible children come from every way it could be, and the square shows the most mixed one.
  const can = new Set(m.flatMap((x) => f.flatMap((y) => x.flatMap((a) => y.map((b) => typeOf(a, b))))));
  const [x, y] = [m[m.length - 1], f[f.length - 1]];
  const unsure = m.length > 1 || f.length > 1;
  const cells = y.map((b) => x.map((a): Kid => { const [p, q] = [a, b].sort((s, t) => 'ABO'.indexOf(s) - 'ABO'.indexOf(t)); return { geno: `${allele(p)} ${allele(q)}`, plain: p + q, look: `type ${typeOf(a, b)}`, n: 1 }; }));
  const looks = tally(cells.flat(), (k) => k.look).sort((a, b) => ['type A', 'type B', 'type AB', 'type O'].indexOf(a[0]) - ['type A', 'type B', 'type AB', 'type O'].indexOf(b[0]));
  const yes = ['A', 'B', 'AB', 'O'].filter((t) => can.has(t));
  const no = ['A', 'B', 'AB', 'O'].filter((t) => !can.has(t));
  const list = (v: string[]) => (v.length < 2 ? v.join('') : `${v.slice(0, -1).join(', ')} or ${v[v.length - 1]}`);
  const answer = unsure ? `"${yes.length === 4 ? 'any type: ' : ''}${list(yes)}"` : ratio(looks).m;
  const { steps, add } = stepList();
  add('Turn the types into letters', `${x.map(allele).join(' ')} × ${y.map(allele).join(' ')}`, `I^A and I^B both show. i is recessive, so type O needs two of them.${unsure ? ' Where a parent could be either, take the one with an i.' : ''}`.replace('I^A', 'Iᴬ').replace('I^B', 'Iᴮ'), 'let');
  add('Fill in the square', cells.flat().map((c) => c.geno).join(',   '), 'One from each parent.', 'ab');
  add('Read off the types', looks.map(([l, n]) => `"${l}": ${pct(n / 4)}`).join(',   '), unsure ? 'Those chances are for the square drawn here.' : undefined, 'can');
  const types = [i.c_m, i.c_f].map((t) => typeOf(...(GENO[t] ?? GENO.AO)[0]));
  return {
    ok: true, answer, answerPlain: answer.replace(/"/g, ''), answerSize: 'lg', steps, label: `Blood types: ${types[0]} × ${types[1]}`, caption: no.length ? `Never type ${list(no)}.` : 'Nothing is ruled out.',
    details: [{ label: 'The parents’ letters', value: `${m.map((g) => g.map(allele).join(' ')).join(' "or" ')}  ×  ${f.map((g) => g.map(allele).join(' ')).join(' "or" ')}` }],
    ...(unsure ? { things: [] } : { things: looks.length > 1 ? [dataList('types', 'The ratio', [['Types', lowest(looks.map((l) => l[1]))]], { as: 'ratio' as const })] : [], quantities: chances(looks) }),
    figure: <Square top={x.map(allele)} side={y.map(allele)} cells={cells} looks={looks.map((l) => l[0])} all={looks} />,
    asks: [
      askPick({ id: 'let', teach: 'Blood type has three letters: **Iᴬ** and **Iᴮ** both show, and **i** hides behind either one.', prompt: 'What does type O have to be?', options: ['ii', 'Iᴬi', 'IᴬIᴮ'], why: 'i only shows when there’s nothing to hide behind.', after: '"type O" = i i' }),
      askPick({ id: 'ab', teach: 'Iᴬ and Iᴮ are **codominant**: neither hides the other.', prompt: 'What type is IᴬIᴮ?', options: ['AB', 'A', 'O'], why: 'Both show up.', after: '"type AB" = I^{A} I^{B}' }),
      askPick({ id: 'can', teach: 'Now read the types out of the boxes.', prompt: no.length ? 'Which type can’t happen?' : 'Can they have a child with type O?', options: no.length ? [no[0], ...yes] : ['yes', 'no'], why: no.length ? 'It’s in none of the boxes.' : 'Both parents can pass on an i.', after: answer }),
    ],
    guide: { goal: 'Find the blood types a child could have.', idea: 'Blood type mixes two ideas: A and B are **codominant** (both show), and O is **recessive** (it hides). So two parents with A and B can still have a child with O.', plan: ['Turn each type into its letters.', 'Fill in the square.', 'Read the types back.'], watch: ['Type A can be IᴬIᴬ or Iᴬi. You can’t tell from the outside.', 'Type O only comes from ii.'], check: 'Every letter in a child has to be in one of the parents.' },
  };
}

const LOOKS: [string, string, string][] = [['P', 'purple', 'white'], ['T', 'tall', 'short'], ['R', 'round', 'wrinkled'], ['Y', 'yellow', 'green'], ['B', 'brown', 'black'], ['F', 'freckles', 'no freckles']];
const geneOf = (r: Rng, l: string) => pick(r, [l + l.toLowerCase(), l + l.toLowerCase(), l + l, l.toLowerCase().repeat(2)]);
const kit: KitDef = {
  modes: [
    { id: 'cross', label: 'Cross', title: 'One, two or three genes', solve: cross, fields: (i) => [{ kind: 'expr', key: 'a', label: 'One parent', placeholder: 'Aa or AaBb' }, { kind: 'expr', key: 'b', label: 'The other parent', placeholder: 'Aa or AaBb' }, ...((i.a ?? '').replace(/\s/g, '').length > 2 ? [] : [{ kind: 'choice' as const, key: 'c_how' as const, label: 'One of each', options: [{ id: 'dom', label: 'shows the dominant' }, { id: 'blend', label: 'is in between' }, { id: 'both', label: 'shows both' }], below: true }]), { kind: 'expr', key: 't', label: 'What they look like', placeholder: 'purple, white', optional: true, hint: 'Dominant first. For two genes: tall, short; purple, white.' }, { kind: 'expr', key: 'want', label: 'Chance of one kind', placeholder: 'aa, or A_bb', optional: true }], examples: [{ a: 'Pp', b: 'Pp', t: 'purple, white' }, { a: 'AaBb', b: 'AaBb' }, { a: 'Rr', b: 'Rr', c_how: 'blend', t: 'red, white' }, { a: 'TtYy', b: 'ttYy', t: 'tall, short; yellow, green', want: 'ttyy' }], make: (r, c): Inputs => { const g = Math.min(2, Math.max(1, Math.floor((c.a ?? 'Aa').replace(/\s/g, '').length / 2))); const picks = [...LOOKS].sort(() => r() - 0.5).slice(0, g); const one = () => picks.map((x) => geneOf(r, x[0])).join(''); let [a, b] = [one(), one()]; if (a === b && !/[A-Z][a-z]/.test(a)) [a, b] = [a, picks.map((x) => x[0] + x[0].toLowerCase()).join('')]; return { a, b, t: g === 1 && c.c_how === 'both' ? 'black, white' : picks.map((x) => `${x[1]}, ${x[2]}`).join('; '), ...(g === 1 && c.c_how ? { c_how: c.c_how } : {}), want: has(c, 'want') ? picks.map((x) => x[0].toLowerCase().repeat(2)).join('') : '' }; } },
    { id: 'sex', label: 'On the X', title: 'Traits carried on the X chromosome', solve: sexLinked, fields: [{ kind: 'choice', key: 'c_tr', label: 'The trait', options: TRAITS.map(({ id, label }) => ({ id, label })) }, { kind: 'choice', key: 'c_mum', label: 'Mother', options: [{ id: 'carrier', label: 'carrier' }, { id: 'none', label: 'no copies' }, { id: 'has', label: 'has it' }] }, { kind: 'choice', key: 'c_dad', label: 'Father', options: [{ id: 'no', label: 'doesn’t have it' }, { id: 'has', label: 'has it' }] }], examples: [{ c_tr: 'color', c_mum: 'carrier', c_dad: 'no' }, { c_tr: 'hemo', c_mum: 'carrier', c_dad: 'has' }, { c_tr: 'eye', c_mum: 'has', c_dad: 'no' }], make: (r) => ({ c_tr: pick(r, TRAITS).id, c_mum: pick(r, ['carrier', 'carrier', 'none', 'has']), c_dad: pick(r, ['no', 'has']) }) },
    { id: 'blood', label: 'Blood types', title: 'Which blood types are possible?', solve: blood, fields: [{ kind: 'choice', key: 'c_m', label: 'One parent', options: BLOOD }, { kind: 'choice', key: 'c_f', label: 'The other parent', options: BLOOD }], examples: [{ c_m: 'AO', c_f: 'BO' }, { c_m: 'AB', c_f: 'O' }, { c_m: 'A', c_f: 'B' }], make: (r) => ({ c_m: pick(r, BLOOD).id, c_f: pick(r, BLOOD).id }) },
  ],
  khan: [khan('unit', 'Inheritance and variation of traits', 'https://www.khanacademy.org/science/hs-bio/x230b3ff252126bb6:inheritance-and-variation-of-traits')],
};
export default kit;
