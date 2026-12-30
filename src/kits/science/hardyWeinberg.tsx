import { dataList } from '../../links/sets';
import type { Markup } from '../../math/markup';
import { askNum, askPick, eqn, fail, has, int, khan, n, np, num, pick, stepList, type Inputs, type KitDef, type KitOk } from '../kit';
import { Bars } from '../figures';
import { Wave } from '../toys';
import { plain } from '../math/geo';
import { Scene, T } from './sci';

/** Hardy–Weinberg: allele and genotype frequencies, and whether a population fits them. */

const r4 = (v: number) => Number(v.toFixed(4));
const pc = (v: number) => `${np(Number((v * 100).toPrecision(v >= 0.1 ? 3 : 2)))}%`;
const KNOW = [{ id: 'aff', label: 'show the recessive trait' }, { id: 'dom', label: 'show the dominant trait' }, { id: 'q', label: 'recessive alleles (q)' }, { id: 'p', label: 'dominant alleles (p)' }];
/** q from whatever is known. */
const qOf = (know: string, x: number) => (know === 'aff' ? Math.sqrt(x) : know === 'dom' ? Math.sqrt(1 - x) : know === 'p' ? 1 - x : x);

/** "16%", "0.16" or "1/2500" as a share of 1. */
function share(i: Inputs): number {
  const raw = (i.x ?? '').trim();
  const percent = raw.endsWith('%');
  const v = num({ ...i, x: raw.replace(/%$/, '') }, 'x', 'how many', { min: 0 }) / (percent ? 100 : 1);
  if (!percent && v > 1 && v <= 100) fail(`Is that ${raw}%? Write the % sign, or a decimal under 1.`, 'x');
  if (v > 1) fail('That’s more than everyone. It should be under 1 (or 100%).', 'x');
  return v;
}

/** A hundred of them, coloured by what they carry. */
function Crowd({ q }: { q: number }) {
  const [aa, Aa] = [Math.round(q * q * 100), Math.round(2 * q * (1 - q) * 100)];
  // Mixed up the same way every time, like a real crowd.
  const at = Array.from({ length: 100 }, (_, k) => (k * 37 + 11) % 100);
  return (
    <Scene label={`Out of 100: about ${100 - aa - Aa} AA, ${Aa} Aa and ${aa} aa`} w={300} h={132}>
      {at.map((spot, k) => {
        const tone = k < aa ? 'coral' : k < aa + Aa ? 'mix' : 'accent';
        const [cx, cy] = [20 + (spot % 20) * 13.7, 12 + Math.floor(spot / 20) * 18];
        return (
          <g key={spot} className="sci-person" data-kind={tone}>
            <circle cx={cx} cy={cy} r={3} />
            <path d={`M${cx - 4.4},${cy + 10} a4.4,5.6 0 0 1 8.8,0 z`} />
          </g>
        );
      })}
      {([['accent', 'AA', 100 - aa - Aa, 60], ['mix', 'Aa', Aa, 150], ['coral', 'aa', aa, 240]] as const).map(([kind, name, c, x]) => (
        <g key={name} className="sci-person" data-kind={kind}>
          <circle cx={x - 34} cy={118} r={4} />
          <T x={x - 26} y={122} small anchor="start">{`${name}: ${c} in 100`}</T>
        </g>
      ))}
    </Scene>
  );
}

function freq(i: Inputs): KitOk {
  const x = share(i);
  const know = i.c_know;
  const q = qOf(know, x);
  const p = 1 - q;
  const [AA, Aa, aa] = [p * p, 2 * p * q, q * q];
  const people = has(i, 'N') ? num(i, 'N', 'the population', { above: 0, int: true }) : null;
  const { steps, add } = stepList();
  const asks: KitOk['asks'] = [];
  if (know === 'dom') add('Everyone else shows the recessive trait', `q^2 = 1 - ${n(x)} = ${n(r4(1 - x))}`, 'You can’t square-root the dominant group: it mixes AA and Aa.', 'q2');
  if (know === 'aff') add('They have to be aa', `q^2 = ${n(x)}`, 'The recessive trait only shows with two copies.', 'q2');
  if (know === 'aff' || know === 'dom') {
    asks.push(know === 'aff' ? askPick({ id: 'q2', teach: 'The recessive trait only shows with **two** copies, aa. The dominant one shows with AA or Aa.', prompt: `${pc(x)} show the recessive trait. Which part of the equation is that?`, options: ['q²', 'q', 'p²', '2pq'], why: 'aa is q × q.', after: `q^2 = ${n(x)}` }) : askNum({ id: 'q2', teach: 'The dominant trait covers AA **and** Aa, so it doesn’t give you p directly. But everyone else is aa.', prompt: 'What share is aa?', answer: 1 - x, why: 'One minus the ones that show the dominant trait.', after: `q^2 = ${n(r4(1 - x))}` }));
    add('Square root for q', `q = √{${n(r4(q * q))}} ${eqn(r4(q))}`, undefined, 'q');
    asks.push(askNum({ id: 'q', teach: 'aa is **q × q**, so take the square root to get back to q.', prompt: 'What’s q?', context: `q = √{${n(r4(q * q))}}`, calc: `sqrt(${r4(q * q)})`, answer: q, places: 2, slip: [[x, 'That’s q². Take its square root.']], why: 'The square root undoes q².', after: `q ${eqn(r4(q))}` }));
  }
  if (know === 'p') { add('The two alleles make up everything', `q = 1 - ${n(x)} = ${n(r4(q))}`, 'p + q = 1', 'p'); asks.push(askNum({ id: 'p', teach: 'There are only two alleles, so **p + q = 1**.', prompt: 'What’s q?', answer: q, why: '1 − p.', after: `q = ${n(r4(q))}` })); }
  else { add('The two alleles make up everything', `p = 1 - ${n(r4(q))} = ${n(r4(p))}`, 'p + q = 1', 'p'); asks.push(askNum({ id: 'p', teach: 'There are only two alleles, so **p + q = 1**.', prompt: 'What’s p?', answer: p, places: 2, why: '1 − q.', after: `p = ${n(r4(p))}` })); }
  add('Now the three genotypes', `"AA" = p^2 ${eqn(r4(AA))},   "Aa" = 2 p q ${eqn(r4(Aa))},   "aa" = q^2 ${eqn(r4(aa))}`, 'They add up to 1.', 'het');
  asks.push(askNum({ id: 'het', teach: 'You can get Aa two ways: A from the mother or A from the father. That’s where the **2** comes from.', prompt: 'What share are carriers (Aa)?', context: `2 · ${n(r4(p))} · ${n(r4(q))}`, answer: Aa, places: 2, slip: [[p * q, 'Don’t forget the 2.']], why: '2 × p × q.', after: `2 p q ${eqn(r4(Aa))}` }));
  const counts = people ? [AA, Aa, aa].map((v) => Math.round(v * people)) : null;
  if (people) { add('Times the population', `"AA": ${n(counts![0])},   "Aa": ${n(counts![1])},   "aa": ${n(counts![2])}`, `Each share × ${np(people)}.`, 'num'); asks.push(askNum({ id: 'num', teach: 'A share times how many there are gives a head count.', prompt: `How many of the ${np(people)} are carriers?`, answer: counts![1], context: `${n(r4(Aa))} · ${n(people)}`, places: 0, why: '2pq × the population.', after: `${n(counts![1])}` })); }
  const answer: Markup = `p ${eqn(r4(p))},  q ${eqn(r4(q))}`;
  return {
    ok: true, answer, answerPlain: plain(answer), answerSize: 'lg', steps, label: `Hardy–Weinberg from ${(i.x ?? '').trim()} ${KNOW.find((k) => k.id === know)?.label ?? ''}`, caption: `${pc(Aa)} carry it without showing it${Aa > 0 && Aa <= 0.5 ? `: about 1 in ${np(Math.round(1 / Aa))}` : ''}.`,
    details: [{ label: 'AA', value: `${pc(AA)}${counts ? ` "(${np(counts[0])})"` : ''}` }, { label: 'Aa, carriers', value: `${pc(Aa)}${counts ? ` "(${np(counts[1])})"` : ''}` }, { label: 'aa, show it', value: `${pc(aa)}${counts ? ` "(${np(counts[2])})"` : ''}` }],
    figure: <Crowd q={q} />,
    things: AA > 0 && aa > 0 ? [dataList('geno', 'Expected AA, Aa and aa', [['Expected', [AA, Aa, aa]]], { as: 'ratio' })] : [],
    quantities: [{ key: 'p', label: 'Dominant alleles', symbol: 'p', value: p }, { key: 'q', label: 'Recessive alleles', symbol: 'q', value: q }, { key: 'Aa', label: 'Carriers', symbol: '2pq', value: Aa }],
    asks,
    guide: { goal: 'Find the allele and genotype frequencies.', idea: 'Put every allele in one big bag, and draw two for each baby. If a share **q** of the bag is a, then aa happens q × q of the time. That’s all Hardy–Weinberg is.', plan: ['Start from aa: it’s the only group you can see for sure.', '$q = √{q^2}$, then $p = 1 - q$.', '$p^2 + 2pq + q^2 = 1$.'], watch: ['People who show the dominant trait are AA **or** Aa.', 'q² is people, q is alleles.'], check: `${pc(AA)} + ${pc(Aa)} + ${pc(aa)} should be about 100%.` },
  };
}

function counts(i: Inputs): KitOk {
  const o = [num(i, 'AA', 'the number of AA', { min: 0, int: true }), num(i, 'Aa', 'the number of Aa', { min: 0, int: true }), num(i, 'aa', 'the number of aa', { min: 0, int: true })];
  const N = o[0] + o[1] + o[2];
  if (!N) fail('Count at least one of them.', 'AA');
  const p = (2 * o[0] + o[1]) / (2 * N);
  const q = 1 - p;
  const e = [p * p * N, 2 * p * q * N, q * q * N];
  const flat = p === 0 || p === 1;
  const chi = flat ? 0 : o.reduce((s, v, j) => s + (v - e[j]) ** 2 / e[j], 0);
  const fits = chi < 3.841;
  const { steps, add } = stepList();
  add('Count the A’s', `p = {2 · ${n(o[0])} + ${n(o[1])}/2 · ${n(N)}} ${eqn(r4(p))}`, 'Each AA has two, each Aa has one. Everyone carries two alleles.', 'p');
  add('The rest are a’s', `q = 1 - ${n(r4(p))} = ${n(r4(q))}`);
  add('What you’d expect', `"AA": ${n(Number(e[0].toFixed(1)))},   "Aa": ${n(Number(e[1].toFixed(1)))},   "aa": ${n(Number(e[2].toFixed(1)))}`, `p², 2pq and q², each times ${np(N)}.`, 'e');
  if (!flat) {
    add('How far off is it?', `χ^2 = ${o.map((v, j) => `{(${n(v)} - ${n(Number(e[j].toFixed(1)))})^2/${n(Number(e[j].toFixed(1)))}}`).join(' + ')} ${eqn(Number(chi.toFixed(2)))}`, undefined, 'chi');
    add('Compare with 3.84', `${n(Number(chi.toFixed(2)))} ${fits ? '<' : '>'} 3.84`, `That’s the cutoff for 1 degree of freedom at the 5% level. ${fits ? 'So the difference could easily be chance.' : 'So something besides chance is going on.'}`, 'fit');
  }
  const answer = `p ${eqn(r4(p))},  q ${eqn(r4(q))}`;
  return {
    ok: true, answer, answerPlain: `${plain(answer)}; ${fits ? 'fits' : 'doesn’t fit'} Hardy–Weinberg`, answerSize: 'lg', steps, label: `${np(o[0])} AA, ${np(o[1])} Aa, ${np(o[2])} aa`, caption: flat ? 'There’s only one allele here, so nothing can change.' : fits ? 'It fits Hardy–Weinberg: no sign of evolution here.' : `It doesn’t fit: there are ${o[1] < e[1] ? 'fewer' : 'more'} carriers than you’d expect.`,
    details: [{ label: 'Expected AA, Aa, aa', value: e.map((v) => n(Number(v.toFixed(1)))).join(', ') }, { label: 'χ²', value: n(Number(chi.toFixed(2))) }],
    figure: <Bars label="Counted and expected" items={(['AA', 'Aa', 'aa'] as const).flatMap((g, j) => [{ label: `${g} counted`, value: o[j], lit: true }, { label: 'expected', value: Number(e[j].toFixed(1)), tone: 'ink' as const }])} />,
    asks: [
      askNum({ id: 'p', teach: 'Count **alleles**, not people. Everyone has two, so there are twice as many alleles as people.', prompt: 'What’s p, the share that are A?', context: `{2 · ${n(o[0])} + ${n(o[1])}/${n(2 * N)}}`, answer: p, places: 2, slip: [[o[0] / N, 'That’s the share of AA people. Count the A’s in the Aa group too.']], why: 'Two from each AA, one from each Aa.', after: `p ${eqn(r4(p))}` }),
      askNum({ id: 'e', teach: 'Now pretend the alleles were drawn at random: 2pq of them should be Aa.', prompt: `How many Aa would you expect out of ${np(N)}?`, context: `2 · ${n(r4(p))} · ${n(r4(q))} · ${n(N)}`, answer: e[1], places: 1, why: '2pq × everyone.', after: n(Number(e[1].toFixed(1))) }),
      ...(flat ? [] : [
        askNum({ id: 'chi', teach: 'For each group: how far off, squared, over what you expected. Then add them up.', prompt: 'What’s χ²?', answer: chi, places: 1, why: 'Add the three pieces.', after: `χ^2 ${eqn(Number(chi.toFixed(2)))}` }),
        askPick({ id: 'fit', teach: 'If χ² is **under 3.84**, chance alone could explain the difference.', prompt: 'So does it fit?', options: fits ? ['yes, it could be chance', 'no, something’s going on'] : ['no, something’s going on', 'yes, it could be chance'], why: `${np(Number(chi.toFixed(2)))} is ${fits ? 'under' : 'over'} 3.84.`, after: `χ^2 ${fits ? '<' : '>'} 3.84` }),
      ]),
    ],
    guide: { goal: 'See whether a real population is in Hardy–Weinberg balance.', idea: 'Hardy–Weinberg is what you’d see if **nothing** was happening: no selection, no mixing in, random mating. If the real counts are far off, something is.', plan: ['Count alleles to get p and q.', 'Work out what p², 2pq and q² predict.', 'Compare with χ².'], watch: ['Expected numbers don’t have to be whole.', 'Don’t square-root the aa group here: you have real counts, so use them.'], check: `The three expected numbers should add up to ${np(N)}.` },
  };
}

function Slider({ i, set }: { i: Inputs; set: (p: Inputs) => void }) {
  const raw = (i.x ?? '').trim();
  let x = 0;
  try { x = raw ? share(i) : 0; } catch { return null; }
  return <Wave label={KNOW.find((k) => k.id === i.c_know)?.label.replace(/^show the /, '') ?? 'recessive trait'} value={Number((x * 100).toFixed(2))} min={0} max={100} step={1} format={(v) => `${np(v)}%`} onChange={(v) => set({ x: `${v}%` })} />;
}

const kit: KitDef = {
  modes: [
    { id: 'freq', label: 'Frequencies', title: 'From one share to all of them', solve: freq, live: (i, set) => <Slider i={i} set={set} />, fields: [{ kind: 'choice', key: 'c_know', label: 'You know how many', options: KNOW }, { kind: 'expr', key: 'x', label: 'What share', placeholder: '16%, 0.16 or 1/2500' }, { kind: 'num', key: 'N', label: 'Population', optional: true }], examples: [{ x: '16%', c_know: 'aff', N: '500' }, { x: '1/2500', c_know: 'aff' }, { x: '0.3', c_know: 'q' }, { x: '91%', c_know: 'dom', N: '1000' }], make: (r, c) => ({ x: c.c_know === 'p' || c.c_know === 'q' ? (int(r, 1, 18) / 20).toFixed(2) : c.c_know === 'dom' ? `${100 - int(r, 1, 8) ** 2}%` : `${pick(r, [1, 4, 9, 16, 25, 36, 49])}%`, N: String(pick(r, [100, 200, 500, 1000, 2000])) }) },
    { id: 'counts', label: 'Real counts', title: 'Does this population fit?', solve: counts, fields: [{ kind: 'num', key: 'AA', label: 'AA' }, { kind: 'num', key: 'Aa', label: 'Aa' }, { kind: 'num', key: 'aa', label: 'aa' }], examples: [{ AA: '298', Aa: '489', aa: '213' }, { AA: '60', Aa: '20', aa: '20' }], make: (r) => { const q = 0.2 + r() * 0.5; const N = int(r, 4, 20) * 50; const lean = r() < 0.5 ? 1 : 0.7; const Aa = Math.round(2 * q * (1 - q) * N * lean); const aa = Math.round(q * q * N + (r() - 0.5) * 8); return { AA: String(N - Aa - aa), Aa: String(Aa), aa: String(aa) }; } },
  ],
  khan: [khan('unit', 'Hardy–Weinberg equilibrium', 'https://www.khanacademy.org/science/ap-biology/natural-selection/hardy-weinberg-equilibrium')],
};
export default kit;
