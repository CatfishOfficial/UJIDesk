/*
 * The terminal's engine: a TypeScript port of UJI Core (github.com/CatfishOfficial/UJIFrame,
 * MIT License, © CatfishOfficial), the same way its own Node CLI forked it: no DOM, so
 * it runs (and is tested) anywhere. Kept from UJI Core: the command registry and help,
 * aliases, history and !n, chains, loop, wait, sudoseq, the five confirmation tiers and
 * their exact passphrases, config, purge, and the jokes. Added for UJI Desk: a queue (a
 * command typed while one runs waits its turn), Ctrl+C, readLine (a running program can
 * ask for a line, like Python's input()), and output as structured lines instead of HTML.
 */
import { afterFirstWord, firstWord, splitChain, tokenize, type RawMode } from './parse';
import { Cancelled, GROUP_TITLE, type Command, type CommandContext, type ConfirmTier, type EffectName, type EngineState, type Group, type KV, type OutputLine, type Span, type Style } from './types';
import type { DeskEnv } from './env';
import { namesTool } from './address';
import { detectProblem } from '../math/detect';
import { APP_SETTINGS, appSetting } from './appSettings';
import { wordTable } from '../state/wordTable';

/** UJI Core's confirmation passphrases: part of its personality, kept exactly. */
export const TIER_PHRASES: Record<2 | 3 | 4, string> = {
  2: 'IKnowWhatImDoing!',
  3: 'ISwearIKnowWhatImDoing!!',
  4: 'ISwearIReallyKnowWhatImDoing!!!',
};

const STORE_KEY = 'uji.terminal';
const HISTORY_MAX = 200;
const SCROLLBACK = 2000;
const LINE_MAX = 4000;
/** loop's ceiling however it's configured, so nothing can spin a laptop forever. */
const LOOP_HARD_CAP = 500;
/** sudoconfig scale's range, in percent (the plain scale command keeps to 80–150). */
const SCALE_MIN = 50;
const SCALE_MAX = 200;

export interface ConfigDef {
  values: string[];
  def: string;
  help: string;
}

/** The terminal's own settings (config). */
export const CONFIG = wordTable<ConfigDef>({
  color: { values: ['uji', 'green', 'amber', 'blue', 'purple'], def: 'uji', help: 'Terminal colors (green/amber/blue/purple are classic UJI Core)' },
  timestamps: { values: ['off', 'on'], def: 'off', help: 'Show the time beside each command' },
  confirmTimeout: { values: ['never', '30', '60', '120'], def: 'never', help: 'Seconds before an unanswered confirmation cancels' },
  maxLoop: { values: ['safe', 'freedom'], def: 'safe', help: `Most times loop can repeat (safe = 50, freedom = ${LOOP_HARD_CAP})` },
  angle: { values: ['deg', 'rad'], def: 'deg', help: 'Angles for calc' },
  glitter: { values: ['focus', 'lively', 'static'], def: 'focus', help: 'How slow things look: lively = matrix rain, purge fire and fireworks; static = a still label; focus = nothing over the output' },
});

interface Saved {
  v: 1;
  history: string[];
  aliases: Record<string, string>;
  config: Record<string, string>;
}

export interface Snapshot {
  lines: OutputLine[];
  state: EngineState;
}

export interface Engine {
  register(c: Command | Command[]): void;
  /** Enter: answers a waiting question, or runs (or queues) a command line. */
  submit(line: string): void;
  /** Runs a line as if typed, and resolves with its status. */
  run(line: string): Promise<number>;
  /** Ctrl+C: stops what's running, empties the queue, cancels a waiting question. */
  interrupt(): void;
  /** The student dismissed the effect on screen (a key or a click). */
  endEffect(): void;
  /** The purge fire has burnt down (the window drew it), so the purge can go on. */
  fireDone(): void;
  /** Fireworks number `id` have finished. */
  fireworksDone(id: number): void;
  /** Ctrl+D: ends input for a program waiting on a line. */
  eof(): void;
  clear(): void;
  welcome(): void;
  print(text?: string, style?: Style): void;
  printSpans(spans: Span[], opts?: { pre?: boolean }): void;
  /** Tab: the line with the word being typed completed as far as it can be, and the choices if several fit. */
  complete(line: string): { line: string; options: string[] };
  historyPrev(draft: string): string | null;
  historyNext(): string | null;
  getSnapshot(): Snapshot;
  subscribe(fn: () => void): () => void;
  commandNames(): string[];
  config(key: string): string;
  /** Text of the last command's output, for copy and export. */
  lastOutput(): string;
}

export interface EngineOptions {
  env: DeskEnv;
  storage: KV;
  appName?: string;
  /** Timings for config glitter, in ms (tests set them to 0). */
  fx?: Partial<typeof FX>;
}

/** UJI Core's glitter timings: how long work runs before it shows, the purge fire, and the longest the fire may take to burn down. */
const FX = { delay: 350, purge: 900, settle: 2500 };

const lineText = (l: OutputLine) => l.spans.map((s) => s.text).join('');

export function createEngine(opts: EngineOptions): Engine {
  const { env, storage } = opts;
  const appName = opts.appName ?? 'UJI CORE';
  const commands = new Map<string, Command>();

  // ─── Saved state ───
  const load = (): Saved => {
    try {
      const raw = storage.get(STORE_KEY);
      const s = raw ? (JSON.parse(raw) as Partial<Saved>) : {};
      return { v: 1, history: Array.isArray(s.history) ? s.history.filter((h) => typeof h === 'string') : [], aliases: s.aliases && typeof s.aliases === 'object' ? s.aliases : {}, config: s.config && typeof s.config === 'object' ? s.config : {} };
    } catch {
      return { v: 1, history: [], aliases: {}, config: {} };
    }
  };
  const saved = load();
  const persist = () => {
    try {
      storage.set(STORE_KEY, JSON.stringify(saved));
    } catch {
      /* Full or blocked storage: the terminal still works, it just won't remember. */
    }
  };
  const config = (key: string) => saved.config[key] ?? CONFIG[key]?.def ?? '';

  // ─── Output ───
  let lines: OutputLine[] = [];
  let seq = 1;
  let state: EngineState = { busy: false, queued: 0, awaiting: null, effect: null, loading: null, fireworks: 0 };
  let snap: Snapshot = { lines, state };
  const listeners = new Set<() => void>();
  const changed = () => {
    snap = { lines, state };
    for (const fn of listeners) fn();
  };
  /** The last line, while a program is still writing it (no newline yet). */
  let openLine: number | null = null;
  const emit = (line: Omit<OutputLine, 'id'>) => {
    openLine = null;
    const spans = line.spans.map((s) => (s.text.length > LINE_MAX ? { ...s, text: `${s.text.slice(0, LINE_MAX)}…` } : s));
    lines = [...lines, { ...line, spans, id: seq++ }];
    if (lines.length > SCROLLBACK) lines = lines.slice(lines.length - SCROLLBACK);
    changed();
  };
  /** Streamed output (Python's prints): text joins the open line until a newline closes it. */
  const write = (text: string, style?: Style) => {
    const parts = text.split('\n');
    parts.forEach((part, i) => {
      if (part) {
        const last = lines[lines.length - 1];
        if (openLine !== null && last?.id === openLine) {
          const spans = [...last.spans];
          const tail = spans[spans.length - 1];
          if (tail && tail.style === style && tail.text.length + part.length <= LINE_MAX) spans[spans.length - 1] = { ...tail, text: tail.text + part };
          else spans.push({ text: part, style });
          lines = [...lines.slice(0, -1), { ...last, spans }];
          changed();
        } else {
          emit({ spans: [{ text: part, style }] });
          openLine = lines[lines.length - 1].id;
        }
      }
      if (i < parts.length - 1) {
        // A newline: an empty line if nothing was open, and the open one is done.
        if (openLine === null && !part) emit({ spans: [{ text: '', style }] });
        openLine = null;
      }
    });
  };
  /** Takes back the unfinished line (a program's input prompt), so the answer can be echoed on it. */
  const takePartial = (): string => {
    const last = lines[lines.length - 1];
    if (openLine === null || last?.id !== openLine) return '';
    openLine = null;
    lines = lines.slice(0, -1);
    changed();
    return last.spans.map((s) => s.text).join('');
  };
  const print = (text = '', style?: Style) => {
    for (const part of String(text).split('\n')) emit({ spans: [{ text: part, style }] });
  };
  const printSpans = (spans: Span[], o: { pre?: boolean } = {}) => emit({ spans, pre: o.pre });
  const stamp = () => {
    if (config('timestamps') !== 'on') return [];
    const d = new Date(env.now());
    return [{ text: `[${[d.getHours(), d.getMinutes(), d.getSeconds()].map((n) => String(n).padStart(2, '0')).join(':')}] `, style: 'dim' as Style }];
  };
  const echo = (line: string, prompt = '> ') => printSpans([...stamp(), { text: prompt, style: 'prompt' }, { text: line, style: 'echo' }]);
  /** Name / description lists the way shells print them: names padded only to the longest in the list. */
  const rows = (list: [string, string][], width?: number) => {
    const w = width ?? Math.max(0, ...list.map(([n]) => n.length)) + 3;
    for (const [n, d] of list) printSpans([{ text: `  ${n.padEnd(w)}`, style: 'hl' }, { text: d }]);
  };
  const table = (rows: string[][], o: { head?: boolean; styles?: (Style | undefined)[] } = {}) => {
    const widths = rows.reduce<number[]>((w, r) => r.map((c, i) => Math.max(w[i] ?? 0, c.length)), []);
    rows.forEach((r, ri) => printSpans(r.map((c, i) => ({ text: i === r.length - 1 ? c : c.padEnd(widths[i] + 2), style: o.head && ri === 0 ? ('dim' as Style) : o.styles?.[i] }))));
  };
  const setState = (patch: Partial<EngineState>) => {
    state = { ...state, ...patch };
    changed();
  };

  // ─── Waiting for a line ───
  let pending: { prompt: string; mask: boolean; kind: 'line' | 'confirm'; resolve: (v: string | null) => void; reject: (e: unknown) => void } | null = null;
  const ask = (o: { prompt?: string; mask?: boolean; kind?: 'line' | 'confirm'; signal?: AbortSignal; timeoutMs?: number }): Promise<string | null> =>
    new Promise((resolve, reject) => {
      if (o.signal?.aborted) return reject(new Cancelled());
      let timer: ReturnType<typeof setTimeout> | null = null;
      const done = () => {
        if (timer) clearTimeout(timer);
        o.signal?.removeEventListener('abort', onAbort);
      };
      const onAbort = () => {
        if (pending?.resolve !== wrapped.resolve) return;
        pending = null;
        setState({ awaiting: null });
        done();
        reject(new Cancelled());
      };
      const wrapped = {
        prompt: o.prompt ?? '',
        mask: !!o.mask,
        kind: o.kind ?? 'line',
        resolve: (v: string | null) => {
          done();
          resolve(v);
        },
        reject: (e: unknown) => {
          done();
          reject(e);
        },
      };
      pending = wrapped;
      o.signal?.addEventListener('abort', onAbort);
      if (o.timeoutMs) {
        timer = setTimeout(() => {
          if (pending !== wrapped) return;
          pending = null;
          setState({ awaiting: null });
          print('Confirmation timed out — canceled.', 'warn');
          wrapped.resolve(null);
        }, o.timeoutMs);
      }
      setState({ awaiting: { kind: wrapped.kind, prompt: wrapped.prompt, mask: wrapped.mask } });
    });

  // ─── Confirmations (UJI Core's tiers) ───
  let sudo = 0;
  const autoConfirm = (phrase: string) => printSpans([{ text: '$ (sudoseq auto-confirm) ', style: 'dim' }, { text: phrase, style: 'echo' }]);
  const confirm = async (tier: ConfirmTier, what: string | undefined, signal: AbortSignal): Promise<boolean> => {
    if (what) print(what, 'warn');
    if (sudo > 0) {
      if (tier === 5) {
        autoConfirm(TIER_PHRASES[2]);
        autoConfirm(TIER_PHRASES[3]);
      } else autoConfirm(tier === 1 ? 'yes' : TIER_PHRASES[tier]);
      return true;
    }
    const timeout = config('confirmTimeout');
    const timeoutMs = timeout === 'never' ? undefined : Number(timeout) * 1000;
    const read = () => ask({ prompt: 'confirm> ', kind: 'confirm', signal, timeoutMs });
    const no = () => {
      print('Canceled.', 'dim');
      return false;
    };
    if (tier === 1) {
      print('Type "yes" to confirm or anything else to cancel.');
      const a = await read();
      if (a === null) return false;
      return a.trim().toLowerCase() === 'yes' ? true : no();
    }
    const phrase = (p: string, tail: string) => printSpans([{ text: 'Type ' }, { text: p, style: 'hl' }, { text: tail }]);
    if (tier === 5) {
      phrase(TIER_PHRASES[2], ' to confirm (1/2).');
      const a = await read();
      if (a === null) return false;
      if (a !== TIER_PHRASES[2]) return no();
      printSpans([{ text: 'Confirmed once. Type ' }, { text: TIER_PHRASES[3], style: 'hl' }, { text: ' to confirm (2/2).' }]);
      const b = await read();
      if (b === null) return false;
      return b === TIER_PHRASES[3] ? true : no();
    }
    phrase(TIER_PHRASES[tier], ' to confirm.');
    const a = await read();
    if (a === null) return false;
    return a === TIER_PHRASES[tier] ? true : no();
  };

  // ─── Running ───
  const sleep = (ms: number, signal: AbortSignal) =>
    new Promise<void>((resolve, reject) => {
      if (signal.aborted) return reject(new Cancelled());
      const t = setTimeout(() => {
        signal.removeEventListener('abort', onAbort);
        resolve();
      }, ms);
      const onAbort = () => {
        clearTimeout(t);
        reject(new Cancelled());
      };
      signal.addEventListener('abort', onAbort, { once: true });
    });

  /** A full-window effect (matrix rain) until the window says it was dismissed, or Ctrl+C. */
  let endCurrentEffect: (() => void) | null = null;
  const showEffect = (name: EffectName, label: string, signal: AbortSignal) =>
    new Promise<void>((resolve) => {
      if (signal.aborted) return resolve();
      const done = () => {
        if (endCurrentEffect !== done) return;
        endCurrentEffect = null;
        signal.removeEventListener('abort', done);
        setState({ effect: null });
        resolve();
      };
      endCurrentEffect?.();
      endCurrentEffect = done;
      signal.addEventListener('abort', done, { once: true });
      setState({ effect: { name, label } });
    });

  // ─── Loading (UJI Core's glitter) ───
  // The window decides the look from config glitter; this only says when.
  const fx = { ...FX, ...opts.fx };
  let loadDepth = 0;
  let loadLabel = '';
  let loadTimer: ReturnType<typeof setTimeout> | null = null;
  let burning = false;
  const startLoading = (label: string) => {
    if (loadDepth++ > 0) return;
    loadLabel = label;
    // Quick work never flashes: it shows only once it has taken a moment.
    loadTimer = setTimeout(() => {
      loadTimer = null;
      if (loadDepth > 0 && !burning) setState({ loading: { label: loadLabel } });
    }, fx.delay);
  };
  // Bumped when a command ends, so a late stop from it can't end a later command's loading.
  let loadGen = 0;
  const stopLoading = (all = false) => {
    if (all) loadGen++;
    if (loadDepth === 0) return;
    loadDepth = all ? 0 : loadDepth - 1;
    if (loadDepth > 0) return;
    if (loadTimer) clearTimeout(loadTimer);
    loadTimer = null;
    if (!burning && state.loading) setState({ loading: null });
  };
  const loading = (label: string) => {
    startLoading(label);
    const gen = loadGen;
    let on = true;
    return () => {
      if (on && gen === loadGen) stopLoading();
      on = false;
    };
  };

  /** UJI Core's purge fire: it burns for a moment, then burns down, and only then does the purge happen. */
  let fireOut: (() => void) | null = null;
  const purgeFire = async (signal: AbortSignal) => {
    // focus shows nothing, so there's nothing to wait for.
    if (config('glitter') === 'focus') return;
    burning = true;
    const label = 'PURGING...';
    setState({ loading: { label, fire: true } });
    try {
      await sleep(fx.purge, signal);
      setState({ loading: { label, fire: true, ending: true } });
      // The window says when it has burnt down; if it isn't drawing (minimised), don't wait long.
      await new Promise<void>((resolve) => {
        const t = setTimeout(() => fireOut?.(), fx.settle);
        fireOut = () => {
          clearTimeout(t);
          fireOut = null;
          resolve();
        };
      });
    } finally {
      burning = false;
      fireOut = null;
      setState({ loading: loadDepth > 0 && !loadTimer ? { label: loadLabel } : null });
    }
  };

  /** UJI Core's lively preview: fireworks for a moment, while the terminal carries on. */
  let fireworksSeq = 0;
  const celebrate = () => {
    const id = ++fireworksSeq;
    setState({ fireworks: id });
    // In case the window never says they're done (it was minimised).
    setTimeout(() => {
      if (state.fireworks === id) setState({ fireworks: 0 });
    }, 8000);
  };

  const lookup = (name: string) => commands.get(name);
  const isRaw = (name: string): RawMode => {
    const r = lookup(name)?.raw;
    return r === 'line' ? 'line' : r ? 'bars' : false;
  };

  const runSegment = async (text: string, depth: number, signal: AbortSignal): Promise<number> => {
    const name = firstWord(text);
    const rest = afterFirstWord(text);
    const cmd = lookup(name);
    if (!cmd) {
      const alias = Object.hasOwn(saved.aliases, name) ? saved.aliases[name] : undefined;
      if (alias !== undefined) return runLine(rest ? `${alias} ${rest}` : alias, depth + 1, signal);
      // Not a command, but UJI knows what it is: a tool's name opens it, and a problem gets solved.
      if (lookup('open') && namesTool(text, env.openables())) return runSegment(`open ${text}`, depth + 1, signal);
      if (lookup('solve') && /[\d=^√²³]/.test(text) && detectProblem(text)) return runSegment(`solve ${text}`, depth + 1, signal);
      print(`Unknown command: "${name}". Type "help" for a list.`, 'err');
      return 127;
    }
    if (cmd.practice === 'block' && env.practiceLocked()) {
      print(`${name} is paused while a practice set is going. Calc, graph, scratch paper and Python still work.`, 'warn');
      return 1;
    }
    const ctx: CommandContext = {
      name,
      argv: tokenize(rest),
      rest,
      signal,
      env,
      print,
      printSpans,
      write,
      takePartial,
      table,
      readLine: (o = {}) => ask({ ...o, signal }),
      confirm: (tier, what) => confirm(tier, what, signal),
      sleep: (ms) => sleep(ms, signal),
      effect: (name, label = 'press any key') => showEffect(name, label, signal),
      loading,
      run: (line) => runLine(line, depth + 1, signal),
      config,
    };
    try {
      const r = await cmd.run(ctx);
      return typeof r === 'number' ? r : 0;
    } catch (e) {
      if (e instanceof Cancelled) throw e;
      print(`Error: ${(e as Error)?.message ?? String(e)}`, 'err');
      return 1;
    }
  };

  const runLine = async (line: string, depth: number, signal: AbortSignal): Promise<number> => {
    if (depth > 20) {
      print("That's nested too deep (an alias calling itself?).", 'err');
      return 1;
    }
    let status = 0;
    const segs = splitChain(line, isRaw);
    // A typed chain is a sequence: UJI Core shows that it's running.
    const done = depth === 0 && segs.length > 1 ? loading('RUNNING SEQUENCE...') : null;
    try {
      for (const seg of segs) {
        if (signal.aborted) throw new Cancelled();
        if (seg.after === '&&' && status !== 0) continue;
        status = await runSegment(seg.text, depth, signal);
      }
    } finally {
      done?.();
    }
    return status;
  };

  /** !! and !n: the history entry instead (shown, so it's clear what ran). */
  const expandHistory = (line: string): string | null => {
    const t = line.trim();
    const m = /^!(!|\d+)(.*)$/.exec(t);
    if (!m) return line;
    const h = saved.history;
    const entry = m[1] === '!' ? h[h.length - 1] : h[Number(m[1]) - 1];
    if (entry === undefined) {
      print(m[1] === '!' ? 'No history yet.' : `No history entry #${m[1]}.`, 'err');
      return null;
    }
    const full = entry + m[2];
    printSpans([{ text: '→ ', style: 'dim' }, { text: full, style: 'echo' }]);
    return full;
  };

  let current: AbortController | null = null;
  const queue: string[] = [];
  let lastRun = { from: 0, to: 0 };
  // ↑/↓ through history: where we are, and what was typed before starting.
  let histAt = -1;
  let histDraft = '';

  const record = (line: string) => {
    const t = line.trim();
    if (!t || saved.history[saved.history.length - 1] === t) return;
    saved.history.push(t);
    if (saved.history.length > HISTORY_MAX) saved.history = saved.history.slice(-HISTORY_MAX);
    persist();
  };

  const start = async (line: string): Promise<number> => {
    const expanded = expandHistory(line);
    if (expanded === null) return 1;
    record(expanded);
    const ac = new AbortController();
    current = ac;
    setState({ busy: true });
    const from = seq;
    let status = 0;
    try {
      status = await runLine(expanded, 0, ac.signal);
    } catch (e) {
      status = e instanceof Cancelled ? 130 : 1;
      if (!(e instanceof Cancelled)) print(`Error: ${(e as Error)?.message ?? String(e)}`, 'err');
    } finally {
      lastRun = { from, to: seq };
      if (current === ac) current = null;
      // Nothing a command started keeps showing after it ends.
      stopLoading(true);
      setState({ busy: false, queued: queue.length });
      const next = queue.shift();
      if (next !== undefined) {
        setState({ queued: queue.length });
        void start(next);
      }
    }
    return status;
  };

  const engine: Engine = {
    register(c) {
      for (const cmd of Array.isArray(c) ? c : [c]) {
        commands.set(cmd.name.toLowerCase(), cmd);
        for (const a of cmd.aliases ?? []) commands.set(a.toLowerCase(), cmd);
      }
    },
    submit(raw) {
      if (pending) {
        const p = pending;
        pending = null;
        setState({ awaiting: null });
        echo(p.mask ? '•'.repeat(raw.length) : raw, p.prompt);
        p.resolve(raw);
        return;
      }
      histAt = -1;
      if (!raw.trim()) {
        echo('');
        return;
      }
      echo(raw);
      if (state.busy) {
        queue.push(raw);
        setState({ queued: queue.length });
        return;
      }
      void start(raw);
    },
    run(line) {
      if (state.busy) {
        return new Promise((resolve) => {
          const wait = () => {
            if (state.busy) return setTimeout(wait, 20);
            echo(line);
            resolve(start(line));
          };
          wait();
        });
      }
      echo(line);
      return start(line);
    },
    interrupt() {
      queue.length = 0;
      histAt = -1;
      if (pending) {
        const p = pending;
        pending = null;
        setState({ awaiting: null });
        p.reject(new Cancelled());
      }
      current?.abort();
      setState({ queued: 0 });
      print('^C', 'dim');
    },
    fireDone() {
      fireOut?.();
    },
    fireworksDone(id) {
      if (state.fireworks === id) setState({ fireworks: 0 });
    },
    endEffect() {
      endCurrentEffect?.();
    },
    eof() {
      if (!pending) return;
      const p = pending;
      pending = null;
      setState({ awaiting: null });
      p.resolve(null);
    },
    clear() {
      lines = [];
      changed();
    },
    welcome() {
      printSpans([{ text: appName, style: 'gold' }, { text: ' — a UJI Core terminal', style: 'dim' }]);
      print('Type "help" to see what it can do. Tab completes, ↑ brings back old commands, Ctrl+C stops one.', 'dim');
      print('');
    },
    print,
    printSpans,
    complete(line) {
      if (!line.trim()) {
        print('try typing something first', 'dim');
        return { line, options: [] };
      }
      // Only the command being typed now (after the last ; && or |).
      const segs = splitChain(line, isRaw);
      const seg = segs[segs.length - 1]?.text ?? '';
      const words = tokenize(seg);
      const typingNew = /\s$/.test(line);
      const word = typingNew ? '' : (words[words.length - 1] ?? '');
      const index = typingNew ? words.length : words.length - 1;
      let pool: string[];
      if (index <= 0) {
        pool = [...commands.entries()].filter(([n, c]) => !c.hidden || n === c.name).map(([n]) => n).concat(Object.keys(saved.aliases));
      } else {
        const cmd = lookup((words[0] ?? '').toLowerCase());
        pool = cmd?.complete?.(index - 1, words.slice(1), env) ?? [];
      }
      const lower = word.toLowerCase();
      const options = [...new Set(pool)].filter((o) => o.toLowerCase().startsWith(lower)).sort();
      if (!options.length) return { line, options: [] };
      const base = line.slice(0, line.length - word.length);
      const quote = (o: string) => (/\s/.test(o) ? `"${o}"` : o);
      if (options.length === 1) return { line: `${base}${quote(options[0])} `, options: [] };
      // As far as every option agrees.
      let common = options[0];
      for (const o of options) while (!o.toLowerCase().startsWith(common.toLowerCase())) common = common.slice(0, -1);
      return { line: common.length > word.length && !/\s/.test(common) ? `${base}${common}` : line, options };
    },
    historyPrev(draft) {
      const h = saved.history;
      if (!h.length) return null;
      if (histAt === -1) {
        histDraft = draft;
        histAt = h.length;
      }
      histAt = Math.max(0, histAt - 1);
      return h[histAt];
    },
    historyNext() {
      const h = saved.history;
      if (histAt === -1) return null;
      histAt++;
      if (histAt >= h.length) {
        histAt = -1;
        return histDraft;
      }
      return h[histAt];
    },
    getSnapshot: () => snap,
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    commandNames: () => [...commands.entries()].filter(([n, c]) => n === c.name && !c.hidden).map(([n]) => n),
    config,
    lastOutput() {
      // Everything the last command printed, without its own echo line.
      return lines
        .filter((l) => l.id >= lastRun.from && l.id < lastRun.to)
        .map(lineText)
        .join('\n');
    },
  };

  // ─── Built-in commands (UJI Core's own) ───
  const groups = Object.keys(GROUP_TITLE) as Group[];
  const visible = () => [...commands.entries()].filter(([n, c]) => n === c.name && !c.hidden).map(([, c]) => c);
  let notExit = 0;

  engine.register([
    {
      name: 'help',
      aliases: ['?', 'man'],
      group: 'shell',
      usage: 'help [command]',
      summary: 'Every command, or one in detail',
      complete: () => engine.commandNames(),
      run(ctx) {
        const want = ctx.argv[0]?.toLowerCase();
        if (want) {
          const c = lookup(want);
          if (!c) {
            if (Object.hasOwn(saved.aliases, want)) return void ctx.print(`${want} is your alias for: ${saved.aliases[want]}`);
            ctx.print(`Unknown command: "${want}". Type "help" for a list.`, 'err');
            return 1;
          }
          ctx.printSpans([{ text: 'Usage: ', style: 'dim' }, { text: c.usage ?? c.name, style: 'hl' }]);
          ctx.print(`  ${c.summary}`);
          for (const d of c.details ?? []) ctx.print(`  ${d}`, 'dim');
          if (c.aliases?.length) ctx.print(`  Also: ${c.aliases.join(', ')}`, 'dim');
          return;
        }
        ctx.print('Commands ("help <command>" for how to use one):', 'dim');
        // One column for every group, so the descriptions line up all the way down.
        const width = Math.max(...visible().map((c) => c.name.length)) + 3;
        for (const g of groups) {
          const list = visible().filter((c) => c.group === g);
          if (!list.length) continue;
          ctx.print('');
          ctx.printSpans([{ text: GROUP_TITLE[g], style: 'gold' }]);
          rows(list.map((c) => [c.name, c.summary]), width);
        }
        ctx.print('');
        ctx.printSpans([{ text: 'CHAINS', style: 'gold' }]);
        rows([
          ['a ; b', 'run both, in order (| works too)'],
          ['a && b', 'run b only if a worked'],
          ['loop 3 a', 'run a three times'],
          ['sudoseq a ; b', 'run a chain, answering every confirmation'],
          ['!n  !!', 'run history entry n again, or the last command'],
        ]);
        ctx.print('');
        ctx.print('A tool’s name on its own opens it (moles), and a problem on its own gets solved (2x + 3 = 7).', 'dim');
      },
    },
    {
      name: 'sudohelp',
      group: 'shell',
      hidden: true,
      summary: 'Hidden commands',
      run(ctx) {
        ctx.print('Hidden commands (not listed in help):', 'dim');
        rows([...commands].filter(([n, c]) => c.hidden && !c.secret && n === c.name).map(([, c]) => [c.name, c.summary]));
      },
    },
    { name: 'clear', aliases: ['cls'], group: 'shell', summary: 'Clear the terminal', run: () => engine.clear() },
    {
      name: 'exit',
      aliases: ['q'],
      group: 'shell',
      summary: 'Close the terminal',
      run() {
        notExit = 0;
        env.closeSelf();
      },
    },
    // UJI Core's typo-catchers for people who forget the command is "exit": a nudge that escalates.
    ...['quit', 'leave', 'bye', 'shutdown', 'end'].map(
      (name): Command => ({
        name,
        group: 'shell',
        hidden: true,
        secret: true,
        summary: 'its exit',
        async run(ctx) {
          notExit++;
          if (notExit === 3) ctx.print('seriously, its exit');
          else if (notExit >= 4) {
            ctx.print('fine, ill do it for you');
            await ctx.sleep(2000);
            echo('exit');
            notExit = 0;
            env.closeSelf();
          } else ctx.print('its exit');
        },
      }),
    ),
    {
      name: 'history',
      group: 'shell',
      usage: 'history [clear]',
      summary: 'Past commands (run one again with !n)',
      async run(ctx) {
        if (ctx.argv[0] === 'clear') {
          if (!(await ctx.confirm(2, 'This will permanently delete your command history.'))) return 1;
          saved.history = [];
          persist();
          ctx.print('✓ history purged.', 'ok');
          return;
        }
        if (!saved.history.length) return void ctx.print('No history yet.', 'dim');
        const width = String(saved.history.length).length;
        saved.history.forEach((h, i) => ctx.printSpans([{ text: `  ${String(i + 1).padStart(width)}  `, style: 'dim' }, { text: h, run: h }]));
      },
    },
    {
      name: 'alias',
      group: 'shell',
      usage: 'alias [name[=command]]',
      summary: 'Your own shortcut names for commands',
      raw: 'line',
      run(ctx) {
        const arg = ctx.rest.trim();
        if (!arg) {
          const names = Object.keys(saved.aliases);
          if (!names.length) return void ctx.print('No aliases defined.', 'dim');
          ctx.table(names.sort().map((n) => [n, `= ${saved.aliases[n]}`]), { styles: ['hl'] });
          return;
        }
        const eq = arg.indexOf('=');
        if (eq < 0) {
          const v = Object.hasOwn(saved.aliases, arg.toLowerCase()) ? saved.aliases[arg.toLowerCase()] : undefined;
          if (v === undefined) return void ctx.print(`No alias named "${arg}".`, 'err');
          return void ctx.print(`alias ${arg}="${v}"`);
        }
        const name = arg.slice(0, eq).trim().toLowerCase();
        const value = arg.slice(eq + 1).trim().replace(/^(["'])(.*)\1$/, '$2');
        if (!/^[a-z0-9_-]+$/.test(name) || !value) {
          ctx.print('Usage: alias name=command (e.g. alias g=open graph)', 'err');
          return 1;
        }
        if (lookup(name)) {
          ctx.print(`"${name}" is already a real command — can't alias over it.`, 'err');
          return 1;
        }
        saved.aliases[name] = value;
        persist();
        ctx.print(`✓ alias ${name}="${value}"`, 'ok');
      },
    },
    {
      name: 'unalias',
      group: 'shell',
      usage: 'unalias <name>',
      summary: 'Remove one of your aliases',
      complete: () => Object.keys(saved.aliases),
      run(ctx) {
        const name = ctx.argv[0]?.toLowerCase();
        if (!name) return void ctx.print('Usage: unalias <name>', 'err');
        if (!Object.hasOwn(saved.aliases, name)) {
          ctx.print(`No alias named "${name}".`, 'err');
          return 1;
        }
        delete saved.aliases[name];
        persist();
        ctx.print(`✓ Removed alias "${name}".`, 'ok');
      },
    },
    { name: 'echo', group: 'shell', usage: 'echo <text>', summary: 'Print some text', raw: true, run: (ctx) => ctx.print(ctx.argv.join(' ')) },
    {
      name: 'wait',
      group: 'shell',
      usage: 'wait <ms|Ns>',
      summary: 'Pause a chain, e.g. wait 2000 or wait 2s',
      async run(ctx) {
        const m = /^(\d+(?:\.\d+)?)(ms|s)?$/i.exec(ctx.argv[0] ?? '');
        const ms = m ? parseFloat(m[1]) * (m[2]?.toLowerCase() === 's' ? 1000 : 1) : NaN;
        if (!Number.isFinite(ms)) {
          ctx.print('Usage: wait <ms> or wait <N>s', 'err');
          return 1;
        }
        ctx.print(`Waiting ${ms}ms...`, 'dim');
        await ctx.sleep(ms);
      },
    },
    {
      name: 'loop',
      group: 'shell',
      usage: 'loop <n> <command>',
      summary: 'Repeat a command (or chain) n times',
      raw: 'line',
      async run(ctx) {
        const n = Number(ctx.argv[0]);
        const body = afterFirstWord(ctx.rest);
        if (!body.trim()) {
          ctx.print('Usage: loop <count> <command> [; command2 ; ...]', 'err');
          return 1;
        }
        if (!Number.isInteger(n) || n < 1) {
          ctx.print('loop count must be a positive integer.', 'err');
          return 1;
        }
        const raw = config('maxLoop');
        const max = raw === 'freedom' ? LOOP_HARD_CAP : raw === 'safe' ? 50 : Math.min(LOOP_HARD_CAP, Math.max(1, Number(raw) || 50));
        if (n > max) {
          ctx.print(`loop count ${n} exceeds the current max (${max}, maxLoop="${raw}"). Switch with "config maxLoop freedom" or "sudoconfig maxLoop <n>".`, 'err');
          return 1;
        }
        let status = 0;
        const done = ctx.loading('RUNNING SEQUENCE...');
        try {
          for (let i = 0; i < n; i++) status = await ctx.run(body);
        } finally {
          done();
        }
        return status;
      },
    },
    {
      name: 'sudoseq',
      group: 'shell',
      usage: 'sudoseq cmd1 ; cmd2',
      summary: 'Run a chain and auto-answer every confirmation in it',
      raw: 'line',
      async run(ctx) {
        const body = ctx.rest.replace(/^\s*[|;]\s*/, '');
        if (!body.trim()) {
          ctx.print('Usage: sudoseq cmd1 ; cmd2 ; ...', 'err');
          return 1;
        }
        const steps = splitChain(body, isRaw);
        ctx.print('⚠ This will run the following commands back-to-back and AUTOMATICALLY answer every "are you sure" / typed confirmation along the way — any destructive or irreversible commands in the chain will execute immediately with no pause to double check:', 'warn');
        steps.forEach((s, i) => ctx.printSpans([{ text: `  ${i + 1}. `, style: 'dim' }, { text: s.text, style: 'hl' }]));
        if (!(await ctx.confirm(4))) return 1;
        sudo++;
        const done = ctx.loading('RUNNING SEQUENCE...');
        try {
          return await ctx.run(body);
        } finally {
          sudo--;
          done();
        }
      },
    },
    {
      name: 'config',
      group: 'shell',
      usage: 'config [key] [value]',
      summary: 'View or change settings, the terminal’s and the desk’s, e.g. config theme dark',
      complete: (i, argv) => (i === 0 ? [...Object.keys(CONFIG), ...Object.keys(APP_SETTINGS)] : i === 1 ? (CONFIG[argv[0]]?.values ?? appSetting(argv[0] ?? '')?.[1].values.filter((v) => !v.includes('–')) ?? []) : []),
      run(ctx) {
        const [key, value] = ctx.argv;
        if (!key) {
          ctx.print('Terminal:', 'dim');
          ctx.table(Object.entries(CONFIG).map(([k, d]) => [k, config(k), `(${d.values.join(' | ')})`]), { styles: ['hl', 'ok', 'dim'] });
          ctx.print('Desk (the same as Settings):', 'dim');
          const now = env.settings();
          ctx.table(Object.entries(APP_SETTINGS).map(([k, d]) => [k, d.get(now), `(${d.values.join(' | ')})`]), { styles: ['hl', 'ok', 'dim'] });
          return;
        }
        // The desk's settings: theme, grid, motion, tips, scale, snapping.
        const app = CONFIG[key] ? null : appSetting(key);
        if (app) {
          const [name, d] = app;
          if (value === undefined) return void ctx.print(`${name} = ${d.get(env.settings())}   ${d.help}`);
          const change = d.set(value.toLowerCase(), env.settings());
          if (typeof change === 'string') {
            ctx.print(change, 'err');
            return 1;
          }
          env.setSettings(change);
          ctx.print(`✓ ${name} set to "${d.get(env.settings())}".`, 'ok');
          return;
        }
        const def = CONFIG[key];
        if (!def) {
          ctx.print(`"${key}" is not a config option. Type "config" to see available options.`, 'err');
          return 1;
        }
        if (value === undefined) return void ctx.print(`${key} = ${config(key)}   ${def.help}`);
        if (key === 'color' && value.toLowerCase() === 'lightmode') {
          ctx.print('who uses light mode?');
          ctx.print('boringgg~ :(', 'dim');
          ctx.print('(the desk has one, though: theme light)', 'dim');
          return 1;
        }
        if (!def.values.includes(value)) {
          ctx.print(`Invalid value. "${key}" must be one of: ${def.values.join(', ')}`, 'err');
          return 1;
        }
        const before = config(key);
        saved.config[key] = value;
        persist();
        changed();
        ctx.print(`✓ ${key} set to "${value}".`, 'ok');
        if (key === 'glitter' && value === 'lively' && before !== 'lively') celebrate();
        if (key === 'glitter' && value === 'focus' && before === 'lively') ctx.print('boringgg~ :(', 'dim');
      },
    },
    {
      name: 'sudoconfig',
      group: 'shell',
      hidden: true,
      usage: 'sudoconfig <key> <exact value>',
      summary: 'Bypass the preset list (maxLoop, color, scale)',
      run(ctx) {
        const [key, value] = ctx.argv;
        if (!key || value === undefined) return void ctx.print('Usage: sudoconfig <key> <exact value> — bypasses the preset list for keys that support it.', 'err');
        if (key === 'maxLoop') {
          const n = Number(value);
          if (!Number.isInteger(n)) return void ctx.print('maxLoop must be a positive integer (e.g. sudoconfig maxLoop 420).', 'err');
          if (n < 0) return void ctx.print('maxLoop must be positive. For negative loops, please install UJI Chronomancy.', 'err');
          if (n === 0) return void ctx.print('but why?');
          saved.config.maxLoop = String(Math.min(n, LOOP_HARD_CAP));
          persist();
          ctx.print(`✓ maxLoop set to "${saved.config.maxLoop}" (exact value via sudoconfig${n > LOOP_HARD_CAP ? `, capped at ${LOOP_HARD_CAP}` : ''}).`, 'ok');
          return;
        }
        if (key === 'color') {
          if (!/^#?[0-9a-f]{6}$/i.test(value)) return void ctx.print('color must be a 6-digit hex value (e.g. sudoconfig color ff8800).', 'err');
          saved.config.color = `#${value.replace('#', '').toLowerCase()}`;
          persist();
          changed();
          return void ctx.print(`✓ color set to "${saved.config.color}" (exact value via sudoconfig).`, 'ok');
        }
        if (key === 'scale') {
          // The whole desk's size, to the exact percent (or a tenth of one): wider than scale's 80%–150%,
          // but not so far that the desk stops fitting on a screen or its text can't be read.
          const pct = Number(value.replace(/%$/, ''));
          if (!Number.isFinite(pct)) return void ctx.print('scale must be a percent (e.g. sudoconfig scale 115 or 87.5%).', 'err');
          if (pct < SCALE_MIN || pct > SCALE_MAX) return void ctx.print(`scale goes from ${SCALE_MIN}% to ${SCALE_MAX}%: smaller can't be read, bigger doesn't fit.`, 'err');
          const next = Math.round(pct * 10) / 1000;
          env.setSettings({ uiScale: next });
          return void ctx.print(`✓ scale set to ${Math.round(next * 1000) / 10}% (exact value via sudoconfig).`, 'ok');
        }
        ctx.print(`"${key}" doesn't support exact values via sudoconfig. Supported: maxLoop, color, scale.`, 'err');
      },
    },
    {
      name: 'purge',
      group: 'shell',
      usage: 'purge <history|aliases|config|all|desks>',
      summary: 'Clear the terminal’s saved data (or every saved desk)',
      details: ['purge all clears the terminal’s own data: history, aliases and config.', 'purge desks deletes every saved desk (the board in front of you stays; the toast has Undo).'],
      complete: () => ['history', 'aliases', 'config', 'all', 'desks'],
      async run(ctx) {
        const target = ctx.argv[0];
        const targets = ['config', 'history', 'aliases'];
        if (!target) {
          ctx.print('Usage: purge config | purge history | purge aliases | purge all | purge desks', 'err');
          return 1;
        }
        if (target === 'desks') {
          const desks = env.desks();
          if (!desks.length) return void ctx.print('There are no saved desks.', 'dim');
          if (!(await ctx.confirm(3, `This will delete all ${desks.length} saved desk${desks.length === 1 ? '' : 's'} (${desks.slice(0, 4).map((d) => d.name).join(', ')}${desks.length > 4 ? ', …' : ''}), here and in your account. The board in front of you stays.`))) return 1;
          await purgeFire(ctx.signal);
          const n = env.deskOps.removeAll();
          return void ctx.print(`✓ Deleted ${n} saved desk${n === 1 ? '' : 's'}. (The toast has Undo.)`, 'ok');
        }
        if (target === 'all') {
          if (!(await ctx.confirm(3, `This will permanently delete ALL saved data for this console (${targets.join(', ')}) and reset everything to defaults.`))) return 1;
          await purgeFire(ctx.signal);
          saved.history = [];
          saved.aliases = {};
          saved.config = {};
          persist();
          changed();
          return void ctx.print('✓ Everything purged. Fresh start.', 'ok');
        }
        if (!targets.includes(target)) {
          ctx.print(`"${target}" isn't a purge target. Try one of: ${[...targets, 'all', 'desks'].join(', ')}`, 'err');
          return 1;
        }
        if (!(await ctx.confirm(target === 'config' ? 1 : 2, `This will permanently delete your saved ${target} and reset it to defaults.`))) return 1;
        await purgeFire(ctx.signal);
        if (target === 'history') saved.history = [];
        if (target === 'aliases') saved.aliases = {};
        if (target === 'config') saved.config = {};
        persist();
        changed();
        ctx.print(`✓ ${target} purged.`, 'ok');
        if (target === 'config') ctx.print('(That’s the terminal’s own settings. The desk’s, like theme and scale, stay as they are.)', 'dim');
      },
    },
    {
      name: 'find',
      group: 'shell',
      usage: 'find <text>',
      summary: 'Show the lines in the terminal that mention something',
      raw: true,
      run(ctx) {
        const q = ctx.rest.trim().toLowerCase();
        if (!q) return void ctx.print('Usage: find <text>', 'err');
        const hits = lines.filter((l) => lineText(l).toLowerCase().includes(q) && !(l.spans[0]?.style === 'prompt' && lineText(l).toLowerCase().includes(`find ${q}`)));
        if (!hits.length) return void ctx.print(`Nothing mentions "${ctx.rest.trim()}".`, 'dim');
        ctx.print(`${hits.length} matching line${hits.length !== 1 ? 's' : ''}:`, 'dim');
        for (const h of hits.slice(-50)) ctx.printSpans(h.spans, { pre: h.pre });
      },
    },
    {
      // Not "export": that saves windows (commands/export.ts), and "export log" comes here.
      name: 'log',
      group: 'shell',
      summary: 'Download everything in the terminal as a .txt file',
      run(ctx) {
        env.download('uji-terminal-log.txt', lines.map(lineText).join('\n'));
        ctx.print('Log downloaded.', 'ok');
      },
    },
    {
      name: 'copy',
      group: 'shell',
      summary: 'Copy the last command’s output',
      async run(ctx) {
        const text = engine.lastOutput();
        if (!text.trim()) return void ctx.print('That command did not print anything to copy.', 'dim');
        await env.copy(text);
        ctx.print('✓ Copied to clipboard.', 'ok');
      },
    },
    {
      name: 'settings',
      group: 'settings',
      summary: 'Open the desk’s Settings',
      run() {
        env.openSettings();
      },
    },
  ]);

  return engine;
}
