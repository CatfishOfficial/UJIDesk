import type OpenAI from 'openai';
import { zodTextFormat } from 'openai/helpers/zod';
// .js endings: Vercel runs these files as plain ES modules, where Node won't guess extensions.
import { EMPTY_READING, toReading, type Reading } from '../src/data/reader/reading.js';
import { ReadingSchema } from '../src/data/reader/schema.js';
import { askText, instructions } from '../src/data/reader/prompt.js';
import { partialProblem } from '../src/data/reader/stream.js';
import type { RecognitionKind } from '../src/data/reader/tools.js';

/**
 * One read of one photo: the only place that calls OpenAI for the photo
 * reader, shared by api/recognize.ts and the eval (eval/reader). The model
 * copies the problem's words and its figure's facts (src/data/reader); it
 * doesn't pick shape tools or solve anything. One call, no retries, one
 * deadline. A read cut short keeps the words it had.
 */

export type Tier = 'quick' | 'careful';
/** Anything a client sends that isn't "careful" is a quick read. */
export const readTier = (t: unknown): Tier => (t === 'careful' ? 'careful' : 'quick');

export type Effort = 'none' | 'low' | 'medium' | 'high';
const EFFORTS: readonly Effort[] = ['none', 'low', 'medium', 'high'];
// gpt-6 models call no thinking 'none'; an old RECOGNIZE_EFFORT of 'minimal' still means that.
const effortFrom = (v: string | undefined, fallback: Effort): Effort => {
  const e = v === 'minimal' ? 'none' : v;
  return EFFORTS.includes(e as Effort) ? (e as Effort) : fallback;
};

/** The reader's default model. gpt-6.1-terra took over from gpt-5-mini, which OpenAI shut down on 2026-12-11. */
export const DEFAULT_MODEL = 'gpt-6.1-terra';

export interface TierSettings {
  model: string;
  effort: Effort;
  /** Reasoning counts against this too. */
  maxTokens: number;
  /** The SDK's: how long to wait for the reply to start. */
  timeout: number;
  /** The whole read, start to finish. */
  deadline: number;
}

/**
 * Every photo gets a quick read. A careful one, at more effort, follows only
 * when UJI's checks find something off, or when the student asks. The models
 * and efforts can be changed with environment variables, with no code change.
 */
export function tierSettings(tier: Tier, env: Record<string, string | undefined> = process.env): TierSettings {
  return tier === 'careful'
    ? { model: env.RECOGNIZE_MODEL_CAREFUL || DEFAULT_MODEL, effort: effortFrom(env.RECOGNIZE_EFFORT_CAREFUL, 'medium'), maxTokens: 12000, timeout: 25_000, deadline: 28_000 }
    : { model: env.RECOGNIZE_MODEL || DEFAULT_MODEL, effort: effortFrom(env.RECOGNIZE_EFFORT, 'low'), maxTokens: 6000, timeout: 15_000, deadline: 20_000 };
}

export interface ReadOptions {
  /** The photo, as a data URL. */
  image: string;
  /** The tool the student opened it from. */
  kind?: RecognitionKind;
  tier: Tier;
  /** On a careful read: what didn't add up the first time. */
  doubts?: readonly unknown[];
  /** For the eval: a model, effort or image detail other than the tier's. */
  model?: string;
  effort?: Effort;
  detail?: 'low' | 'high' | 'auto';
  /** For the eval only: other instructions to compare against (the app always sends INSTRUCTIONS). */
  instructions?: string;
  /** Stops the read (the student closed the window). */
  signal?: AbortSignal;
  /** The problem's words so far, as they arrive. */
  onProblem?: (words: string) => void;
}

export interface ReadResult {
  reading: Reading;
  /** False when the read stopped early and only the words it had were kept. */
  complete: boolean;
  /** Why it stopped early. */
  stopped?: 'deadline' | 'aborted' | 'cut off' | 'failed';
  model: string;
  effort: Effort;
  /** Milliseconds to the first words, and in all. */
  firstMs: number | null;
  totalMs: number;
  usage: { input: number; cached: number; output: number; reasoning: number } | null;
}

// Built once: the same for every read, so OpenAI can cache it.
const INSTRUCTIONS = instructions();
const FORMAT = zodTextFormat(ReadingSchema, 'reading');

export async function readPhoto(client: OpenAI, o: ReadOptions): Promise<ReadResult> {
  const t = tierSettings(o.tier);
  const model = o.model ?? t.model;
  const effort = o.effort ?? t.effort;
  const began = Date.now();
  let first: number | null = null;
  let raw = '';
  let shown = '';
  let stopped: ReadResult['stopped'];

  const stream = client.responses.stream(
    {
      model,
      // Photos of homework aren't kept on OpenAI's side after the read.
      store: false,
      reasoning: { effort },
      max_output_tokens: t.maxTokens,
      instructions: o.instructions ?? INSTRUCTIONS,
      prompt_cache_key: o.instructions ? 'uji-reader-eval' : 'uji-reader',
      input: [
        {
          role: 'user',
          content: [
            { type: 'input_text', text: askText(o.kind, o.tier === 'careful', o.doubts) },
            // Full resolution by default: letters on a figure are small, and which side a number sits beside is the whole problem.
            { type: 'input_image', image_url: o.image, detail: o.detail ?? 'high' },
          ],
        },
      ],
      text: { format: FORMAT },
    },
    { timeout: t.timeout },
  );
  const deadline = setTimeout(() => {
    stopped = 'deadline';
    stream.abort();
  }, t.deadline);
  const onAbort = () => {
    stopped ??= 'aborted';
    stream.abort();
  };
  o.signal?.addEventListener('abort', onAbort);
  stream.on('response.output_text.delta', (e) => {
    first ??= Date.now() - began;
    raw += e.delta;
    if (!o.onProblem) return;
    const { problem } = partialProblem(raw);
    if (problem && problem !== shown) {
      shown = problem;
      o.onProblem(problem);
    }
  });

  const done = (reading: Reading, complete: boolean, usage: ReadResult['usage'] = null): ReadResult => ({
    reading,
    complete,
    ...(stopped ? { stopped } : {}),
    model,
    effort,
    firstMs: first,
    totalMs: Date.now() - began,
    usage,
  });
  /** A read that stopped early: the whole reply if it's there after all, else just the words. */
  const salvage = () => {
    try {
      const whole = ReadingSchema.safeParse(JSON.parse(raw));
      if (whole.success) return done(toReading(whole.data), true);
    } catch {
      // Not complete JSON.
    }
    return done({ ...EMPTY_READING, problem: partialProblem(raw).problem.trim() }, false);
  };

  try {
    const response = await stream.finalResponse();
    const u = response.usage;
    const usage = u ? { input: u.input_tokens, cached: u.input_tokens_details?.cached_tokens ?? 0, output: u.output_tokens, reasoning: u.output_tokens_details?.reasoning_tokens ?? 0 } : null;
    if (response.output_parsed) return done(toReading(response.output_parsed), true, usage);
    stopped = 'cut off';
    return { ...salvage(), usage };
  } catch (err) {
    stopped ??= 'failed';
    if (stopped === 'failed') console.error('reader failed', err);
    return salvage();
  } finally {
    clearTimeout(deadline);
    o.signal?.removeEventListener('abort', onAbort);
  }
}
