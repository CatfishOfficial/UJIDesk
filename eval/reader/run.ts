import { mkdirSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import OpenAI from 'openai';
import type { WindowType } from '../../src/state/types';
import { routeReading, type Route } from '../../src/data/reader/route';
import { factText, findText, type Reading } from '../../src/data/reader/reading';
import { RECOGNIZABLE_TOOLS } from '../../src/data/reader/tools';
import { DEFAULT_MODEL, readPhoto, tierSettings, type Effort, type ReadResult } from '../../api/_reader';
import { readBaseline } from './baseline/read';
import { previousInstructions } from './baseline/previousPrompt';
import { GROUPS, makeCases, type Case } from './cases';
import { OUT, ROOT, dataUrl, renderPage } from './render';
import { answerFor, sameAnswer } from './score';

/**
 * The photo reader's eval: worksheet pages drawn from practice problems (see
 * cases.ts), read by the real reader, routed, solved, and checked against the
 * answer each page was drawn from.
 *
 *   npm run eval:reader -- --dry               draw the pages and check the answer key (free)
 *   npm run eval:reader                        the new reader, as the app runs it
 *   npm run eval:reader -- --reader baseline   the reader from before the rebuild
 *   npm run eval:reader -- --prompt previous   the new reader with the longer prompt from 2026-12-28
 *
 * Flags: --model, --effort (none, low, medium, high), --careful-model,
 * --careful-effort, --px (image width: 1024 or 1536), --detail (high, low,
 * auto), --n (practice problems per figure topic, default 8), --only (groups or
 * case ids, comma-separated: pythag,classic,text-ladder), --jobs (reads at
 * once, default 4), --seed, --no-reread (quick reads only), --from-tool (read
 * as if opened from the right tool, not the backpack). Confirmed misread reports
 * (import-reports.ts) join as the reported group: --only reported.
 *
 * It reads OPENAI_API_KEY from .env.local and never prints it. A run of the
 * default 90 or so pages costs about a dollar on gpt-6.1-terra. The pages,
 * a JSON report and an HTML report (each page beside what was read) go to
 * eval/reader/out/, which git ignores.
 */

// ─── Flags ──────────────────────────────────────────────────────────

const argv = process.argv.slice(2);
const flag = (name: string) => argv.includes(`--${name}`);
const value = (name: string, fallback: string) => {
  const i = argv.indexOf(`--${name}`);
  return i >= 0 && argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[i + 1] : fallback;
};
const EFFORTS = ['none', 'low', 'medium', 'high'];
const effortFlag = (name: string, fallback: Effort): Effort => {
  const e = value(name, fallback);
  if (!EFFORTS.includes(e)) throw new Error(`--${name} takes ${EFFORTS.join(', ')}`);
  return e as Effort;
};

const quick = tierSettings('quick', {});
const careful = tierSettings('careful', {});
const opts = {
  reader: value('reader', 'new') as 'new' | 'baseline',
  prompt: value('prompt', 'current') as 'current' | 'previous',
  model: value('model', DEFAULT_MODEL),
  effort: effortFlag('effort', quick.effort),
  carefulModel: value('careful-model', value('model', DEFAULT_MODEL)),
  carefulEffort: effortFlag('careful-effort', careful.effort),
  px: Number(value('px', '1024')),
  detail: value('detail', 'high') as 'high' | 'low' | 'auto',
  n: Number(value('n', '8')),
  only: value('only', '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
  jobs: Number(value('jobs', '4')),
  seed: Number(value('seed', '1')),
  reread: !flag('no-reread'),
  fromTool: flag('from-tool'),
  dry: flag('dry'),
};
if (!['new', 'baseline'].includes(opts.reader)) throw new Error('--reader is new or baseline');
if (!['current', 'previous'].includes(opts.prompt)) throw new Error('--prompt is current or previous');
const promptOverride = opts.prompt === 'previous' ? previousInstructions() : undefined;

// Dollars per million tokens. Cached input for gpt-6-luna isn't listed, so it's charged in full here (an upper bound).
const PRICES: Record<string, { input: number; cached: number; output: number }> = {
  'gpt-6.1-terra': { input: 1, cached: 0.05, output: 5 },
  'gpt-6-luna': { input: 0.1, cached: 0.1, output: 0.5 },
};
const cost = (model: string, u: ReadResult['usage']) => {
  const p = PRICES[model];
  if (!p || !u) return null;
  return ((u.input - u.cached) * p.input + u.cached * p.cached + u.output * p.output) / 1e6;
};

// ─── Cases ──────────────────────────────────────────────────────────

const all = makeCases({ perTopic: opts.n, seed: opts.seed });
const cases = opts.only.length ? all.filter((c) => opts.only.some((o) => c.group === o || c.id.startsWith(o))) : all;
if (!cases.length) throw new Error(`No cases match --only ${opts.only.join(',')}. Groups: ${GROUPS.join(', ')}`);

async function pool<T, R>(items: T[], jobs: number, fn: (t: T, slot: number) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.max(1, Math.min(jobs, items.length)) }, async (_, slot) => {
      while (next < items.length) {
        const i = next++;
        out[i] = await fn(items[i], slot);
      }
    }),
  );
  return out;
}

/** The photo the reader is sent: a reported case's own, or the drawn page. */
const imageFor = (c: Case, slot: number) => (c.photo ? Promise.resolve(c.photo) : renderPage(c.page!, opts.px, slot));

/** The tool the student opened the import from: the right one with --from-tool, else none (the backpack). */
const kindFor = (type: WindowType) => (opts.fromTool ? RECOGNIZABLE_TOOLS.find((t) => t.type === type)?.kind : undefined);

const pct = (k: number, n: number) => (n ? `${Math.round((100 * k) / n)}%` : '-');
const quantile = (xs: number[], q: number) => {
  if (!xs.length) return NaN;
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor(q * s.length))];
};
const secs = (ms: number) => (Number.isFinite(ms) ? (ms / 1000).toFixed(1) : '-');
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const shortAnswer = (a: string | null) => (a === null ? '(none)' : a.length > 40 ? `${a.slice(0, 40)}…` : a);

// ─── Dry run: draw the pages and check the answer key ───────────────

if (opts.dry) {
  const started = Date.now();
  const images = await pool(cases, opts.jobs, (c, slot) => imageFor(c, slot));
  console.log(`Drew ${cases.length} pages in ${secs(Date.now() - started)} s.`);
  let bad = 0;
  const cards: string[] = [];
  cases.forEach((c, i) => {
    const want = answerFor(c.expect.type, c.expect.inputs);
    let check = '';
    if (want === null) {
      bad++;
      check = 'the expected inputs have no answer';
    } else if (c.perfect) {
      const route = routeReading(c.perfect, kindFor(c.expect.type));
      const got = route ? answerFor(route.type, route.inputs) : null;
      if (!sameAnswer(want, got)) {
        bad++;
        check = `a perfect reading routes to ${route?.type ?? 'nothing'} (${shortAnswer(got)})`;
      }
    }
    if (check) console.log(`  ✗ ${c.id}: ${check}; want ${c.expect.type} (${shortAnswer(want)})`);
    cards.push(
      `<figure${check ? ' class="bad"' : ''}><img src="${relative(OUT, images[i])}" loading="lazy"><figcaption><b>${c.id}</b> → ${c.expect.type}: ${esc(shortAnswer(want))}<br><span>${esc(c.notes.join(', '))}</span>${check ? `<br><em>${esc(check)}</em>` : ''}</figcaption></figure>`,
    );
  });
  mkdirSync(OUT, { recursive: true });
  const sheet = join(OUT, 'cases.html');
  writeFileSync(sheet, sheetHtml(`${cases.length} pages, seed ${opts.seed}`, cards.join('\n')));
  console.log(bad ? `${bad} case(s) don't check out (above).` : 'Every case checks out: its answer key solves, and a perfect reading routes to it.');
  console.log(`Contact sheet: ${sheet}`);
  process.exit(bad ? 1 : 0);
}

// ─── Reading ────────────────────────────────────────────────────────

try {
  process.loadEnvFile(join(ROOT, '.env.local'));
} catch {
  // No .env.local: the key may be in the environment already.
}
if (!process.env.OPENAI_API_KEY) {
  console.error('No OPENAI_API_KEY. Add it to .env.local (git ignores that file), then run this again.');
  process.exit(1);
}
// No retries, as in the app: a retry would hide a slow or failed read.
const client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY, maxRetries: 0 });

interface Outcome {
  id: string;
  group: string;
  notes: string[];
  want: { type: WindowType; answer: string | null };
  got: { type: WindowType | null; answer: string | null; from: string | null; inputs: Record<string, string> | null };
  right: boolean;
  toolRight: boolean;
  sure: boolean;
  doubts: string[];
  reread: boolean;
  stopped: string[];
  firstMs: number | null;
  totalMs: number;
  cost: number | null;
  tokens: { input: number; cached: number; output: number; reasoning: number } | null;
  reading: { problem: string; facts: string[]; find: string; tool: string } | string;
  image: string;
}

const addUsage = (a: Outcome['tokens'], b: ReadResult['usage']) => (a && b ? { input: a.input + b.input, cached: a.cached + b.cached, output: a.output + b.output, reasoning: a.reasoning + b.reasoning } : (a ?? b));
const shown = (r: Reading) => ({ problem: r.problem, facts: r.facts.map(factText), find: findText(r.find), tool: r.tool });

async function readCase(c: Case, slot: number): Promise<Outcome> {
  const file = await imageFor(c, slot);
  const image = dataUrl(file);
  const kind = kindFor(c.expect.type);
  const want = { type: c.expect.type, answer: answerFor(c.expect.type, c.expect.inputs) };
  const began = Date.now();
  // What the app would open: the new reader's route (from figure, tool or text), or the old one's (guess or text).
  let route: (Pick<Route, 'type' | 'inputs' | 'sure' | 'doubts'> & { from: string }) | null;
  let reading: Outcome['reading'];
  let firstMs: number | null;
  let tokens: Outcome['tokens'] = null;
  let spent: number | null = 0;
  const stopped: string[] = [];
  let reread = false;
  if (opts.reader === 'baseline') {
    const b = await readBaseline(client, { image, kind, model: opts.model, effort: opts.effort, detail: opts.detail });
    route = b.route && { ...b.route, doubts: [] };
    reading = b.text;
    firstMs = b.firstMs;
    tokens = b.usage;
    spent = cost(opts.model, b.usage);
    if (b.stopped) stopped.push(b.stopped);
  } else {
    const q = await readPhoto(client, { image, kind, tier: 'quick', instructions: promptOverride, model: opts.model, effort: opts.effort, detail: opts.detail });
    route = routeReading(q.reading, kind);
    reading = shown(q.reading);
    firstMs = q.firstMs;
    tokens = q.usage;
    spent = cost(q.model, q.usage);
    if (q.stopped) stopped.push(`quick ${q.stopped}`);
    // As the import window does: a reading that doesn't add up, or fits nothing, gets one careful look.
    if (opts.reread && (!route || route.doubts.length)) {
      reread = true;
      const k = await readPhoto(client, { image, kind, tier: 'careful', instructions: promptOverride, doubts: route?.doubts ?? [], model: opts.carefulModel, effort: opts.carefulEffort, detail: opts.detail });
      const again = routeReading(k.reading, kind);
      tokens = addUsage(tokens, k.usage);
      const more = cost(k.model, k.usage);
      spent = spent === null || more === null ? null : spent + more;
      if (k.stopped) stopped.push(`careful ${k.stopped}`);
      if (again) {
        route = again;
        reading = shown(k.reading);
      }
    }
  }
  const totalMs = Date.now() - began;
  const answer = route ? answerFor(route.type, route.inputs) : null;
  return {
    id: c.id,
    group: c.group,
    notes: c.notes,
    want,
    got: { type: route?.type ?? null, answer, from: route?.from ?? null, inputs: route?.inputs ?? null },
    right: sameAnswer(want.answer, answer),
    toolRight: route?.type === want.type,
    sure: !!route?.sure,
    doubts: route?.doubts ?? [],
    reread,
    stopped,
    firstMs,
    totalMs,
    cost: spent,
    tokens,
    reading,
    image: file,
  };
}

const label = `${opts.reader} ${opts.model} ${opts.effort}${opts.reader === 'new' && opts.reread ? ` (careful: ${opts.carefulModel} ${opts.carefulEffort})` : ''}, ${opts.px} px, detail ${opts.detail}${opts.fromTool ? ', from the tool' : ''}`;
console.log(`Reading ${cases.length} pages: ${label}`);
let done = 0;
const results = await pool(cases, opts.jobs, async (c, slot) => {
  const o = await readCase(c, slot).catch(
    (err: Error): Outcome => ({
      id: c.id,
      group: c.group,
      notes: c.notes,
      want: { type: c.expect.type, answer: answerFor(c.expect.type, c.expect.inputs) },
      got: { type: null, answer: null, from: null, inputs: null },
      right: false,
      toolRight: false,
      sure: false,
      doubts: [],
      reread: false,
      stopped: [`crashed: ${err.message.slice(0, 160)}`],
      firstMs: null,
      totalMs: 0,
      cost: null,
      tokens: null,
      reading: '',
      image: '',
    }),
  );
  done++;
  const mark = o.right ? '✓' : o.sure ? '✗!' : '✗';
  const why = o.right ? '' : ` got ${o.got.type ?? 'nothing'} (${shortAnswer(o.got.answer)}), want ${o.want.type} (${shortAnswer(o.want.answer)})`;
  console.log(`${String(done).padStart(3)}/${cases.length} ${mark} ${o.id} ${secs(o.totalMs)} s${o.reread ? ' reread' : ''}${o.stopped.length ? ` [${o.stopped.join('; ')}]` : ''}${why}`);
  return o;
});

// ─── Results ────────────────────────────────────────────────────────

function summary(rows: Outcome[]) {
  const times = rows.map((o) => o.totalMs).filter((t) => t > 0);
  const costs = rows.map((o) => o.cost).filter((x): x is number => x !== null);
  return {
    n: rows.length,
    right: rows.filter((o) => o.right).length,
    toolRight: rows.filter((o) => o.toolRight).length,
    sure: rows.filter((o) => o.sure).length,
    sureWrong: rows.filter((o) => o.sure && !o.right).length,
    reread: rows.filter((o) => o.reread).length,
    p50: quantile(times, 0.5),
    p90: quantile(times, 0.9),
    firstP50: quantile(rows.map((o) => o.firstMs).filter((t): t is number => t !== null), 0.5),
    costPerRead: costs.length ? costs.reduce((a, b) => a + b, 0) / costs.length : null,
  };
}
type Summary = ReturnType<typeof summary>;
const row = (name: string, s: Summary) =>
  [name.padEnd(16), String(s.n).padStart(3), pct(s.right, s.n).padStart(6), pct(s.toolRight, s.n).padStart(6), pct(s.sure, s.n).padStart(6), String(s.sureWrong).padStart(6), pct(s.reread, s.n).padStart(7), secs(s.firstP50).padStart(7), secs(s.p50).padStart(6), secs(s.p90).padStart(6), (s.costPerRead === null ? '-' : (s.costPerRead * 100).toFixed(2)).padStart(6)].join(' ');
const header = ['group'.padEnd(16), '  n', ' right', '  tool', '  sure', 'sure✗', ' reread', 'first50', '   p50', '   p90', '  ¢/pg'].join(' ');

const groups = GROUPS.filter((g) => results.some((o) => o.group === g));
const bySummary = Object.fromEntries(groups.map((g) => [g, summary(results.filter((o) => o.group === g))]));
const figures = results.filter((o) => o.group !== 'text');
const overall = summary(results);
console.log(`\n${label}`);
console.log(header);
for (const g of groups) console.log(row(g, bySummary[g]));
if (figures.length && figures.length !== results.length) console.log(row('all figures', summary(figures)));
console.log(row('all', overall));
console.log('right: the tool opens with the right answer. sure✗: opened without a second look, and wrong. Times in seconds, from sending the photo to the tool opening.');

const noteNames = [...new Set(results.flatMap((o) => o.notes))].sort();
const byNote = Object.fromEntries(noteNames.map((n) => [n, summary(results.filter((o) => o.notes.includes(n)))]));
console.log(`\nBy condition (right / n): ${noteNames.map((n) => `${n} ${byNote[n].right}/${byNote[n].n}`).join(', ')}`);
const failed = results.filter((o) => o.stopped.some((s) => /failed|crashed/.test(s)));
if (failed.length) console.log(`\n${failed.length} read(s) failed outright: ${failed.map((o) => `${o.id} [${o.stopped.join('; ')}]`).join(', ')}`);

mkdirSync(OUT, { recursive: true });
const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
const base = join(OUT, `report-${opts.reader}-${opts.model}-${opts.effort}-${opts.px}-${stamp}`);
writeFileSync(`${base}.json`, JSON.stringify({ label, opts, overall, groups: bySummary, conditions: byNote, results }, null, 2));
const cards = results.map((o) => {
  const r = typeof o.reading === 'string' ? esc(o.reading) : `${esc(o.reading.problem)}<br>${o.reading.facts.map(esc).join('<br>')}${o.reading.find ? `<br>${esc(o.reading.find)}` : ''}${o.reading.tool ? `<br>tool: ${esc(o.reading.tool)}` : ''}`;
  return `<figure class="${o.right ? 'ok' : o.sure ? 'bad sure' : 'bad'}"><img src="${o.image ? relative(OUT, o.image) : ''}" loading="lazy"><figcaption><b>${o.id}</b> ${o.right ? '✓' : '✗'} ${secs(o.totalMs)} s${o.reread ? ', read twice' : ''}<br>want ${o.want.type}: ${esc(shortAnswer(o.want.answer))}<br>got ${o.got.type ?? 'nothing'}: ${esc(shortAnswer(o.got.answer))}${o.got.from ? ` (${o.got.from})` : ''}<br><small>${r}</small>${o.doubts.length ? `<br><em>${o.doubts.map(esc).join('<br>')}</em>` : ''}</figcaption></figure>`;
});
writeFileSync(`${base}.html`, sheetHtml(label, cards.join('\n')));
console.log(`\nReport: ${base}.json and .html`);

function sheetHtml(title: string, body: string) {
  return `<!doctype html><meta charset="utf-8"><title>${esc(title)}</title><style>
body { font: 14px system-ui, sans-serif; margin: 16px; background: #f4f4f4; }
main { display: grid; grid-template-columns: repeat(auto-fill, minmax(360px, 1fr)); gap: 14px; }
figure { margin: 0; background: #fff; border: 2px solid #ddd; border-radius: 8px; overflow: hidden; }
figure.bad { border-color: #e0a0a0; } figure.sure { border-color: #c00; } figure.ok { border-color: #9c9; }
img { width: 100%; display: block; } figcaption { padding: 8px 10px; line-height: 1.4; } span, small { color: #555; } em { color: #a40; }
</style><h1>${esc(title)}</h1><main>${body}</main>`;
}
