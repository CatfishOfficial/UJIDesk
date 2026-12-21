import type OpenAI from 'openai';
import { zodTextFormat } from 'openai/helpers/zod';
import type { WindowType } from '../../../src/state/types';
import { detectProblem } from '../../../src/math/detect';
import { blankInputs } from '../../../src/data/reader/check';
import { RecognizeResult, askText, instructions, type RecognizeReply } from './recognitionPrompt';
import { guessFromFields, isOwnExample, locateUncertain, partialReading, settleGuess, withFigure, type RecognitionKind } from './recognitionSchema';

/**
 * The photo reader as it was before the rebuild, for comparison: the prompt
 * and schema frozen from src/data/recognition*.ts at 8eecab2, the quick tier's
 * settings from api/recognize.ts at 85758e2, and what the browser did with the
 * reply. One call transcribes the problem, describes the figure, picks a tool
 * and fills its fields; the app opened that guess once checked, or else routed
 * the words through detectProblem. No reasoning summaries (they need a
 * verified OpenAI organization, and change nothing about the reading).
 */

const INSTRUCTIONS = instructions();
const FORMAT = zodTextFormat(RecognizeResult, 'recognition');
const ASK = 'Read the problem in this photo.';

export interface BaselineResult {
  /** The tool and inputs the app would open, or null when nothing fit. */
  route: { type: WindowType; inputs: Record<string, string>; from: 'guess' | 'text'; sure: boolean } | null;
  text: string;
  complete: boolean;
  stopped?: string;
  firstMs: number | null;
  totalMs: number;
  usage: { input: number; cached: number; output: number; reasoning: number } | null;
}

export async function readBaseline(
  client: OpenAI,
  o: { image: string; kind?: RecognitionKind; model: string; effort: 'none' | 'low' | 'medium' | 'high'; detail?: 'low' | 'high' | 'auto' },
): Promise<BaselineResult> {
  const began = Date.now();
  let first: number | null = null;
  let raw = '';
  let stopped: string | undefined;
  const stream = client.responses.stream(
    {
      model: o.model,
      store: false,
      reasoning: { effort: o.effort },
      max_output_tokens: 5000,
      instructions: INSTRUCTIONS,
      prompt_cache_key: 'uji-recognize',
      input: [
        {
          role: 'user',
          content: [
            { type: 'input_text', text: askText(ASK, o.kind) },
            { type: 'input_image', image_url: o.image, detail: o.detail ?? 'high' },
          ],
        },
      ],
      text: { format: FORMAT },
    },
    { timeout: 20_000 },
  );
  const deadline = setTimeout(() => {
    stopped = 'deadline';
    stream.abort();
  }, 27_000);
  stream.on('response.output_text.delta', (e) => {
    first ??= Date.now() - began;
    raw += e.delta;
  });

  /** What the endpoint sent, then what the import window did with it. */
  const finish = (parsed: RecognizeReply, complete: boolean, usage: BaselineResult['usage'] = null): BaselineResult => {
    const notMath = parsed.notMath || isOwnExample(parsed.text);
    const text = notMath ? '' : withFigure(parsed.text, parsed.figure);
    const uncertain = locateUncertain(text, parsed.uncertain);
    const guess = notMath ? null : guessFromFields(parsed.tool, parsed.fields);
    const settled = guess ? settleGuess({ ...guess, setup: parsed.setup }, text, uncertain.length) : { guess: null, sure: false };
    let route: BaselineResult['route'] = null;
    if (settled.guess) route = { type: settled.guess.type as WindowType, inputs: { ...blankInputs(settled.guess.type as WindowType), ...settled.guess.inputs }, from: 'guess', sure: settled.sure };
    else if (text) {
      const d = detectProblem(text);
      if (d) route = { type: d.type as WindowType, inputs: { ...blankInputs(d.type as WindowType), ...d.inputs }, from: 'text', sure: false };
    }
    return { route, text, complete, ...(stopped ? { stopped } : {}), firstMs: first, totalMs: Date.now() - began, usage };
  };
  const salvage = (): BaselineResult => {
    try {
      const whole = RecognizeResult.safeParse(JSON.parse(raw));
      if (whole.success) return finish(whole.data, true);
    } catch {
      // Not complete JSON.
    }
    const p = partialReading(raw);
    return finish({ text: p.text, figure: p.figure, tool: '', fields: [], setup: '', uncertain: [], notMath: false }, false);
  };

  try {
    const response = await stream.finalResponse();
    const u = response.usage;
    const usage = u ? { input: u.input_tokens, cached: u.input_tokens_details?.cached_tokens ?? 0, output: u.output_tokens, reasoning: u.output_tokens_details?.reasoning_tokens ?? 0 } : null;
    if (response.output_parsed) return finish(response.output_parsed, true, usage);
    stopped = 'cut off';
    return { ...salvage(), usage };
  } catch (err) {
    stopped ??= `failed: ${(err as Error).message?.slice(0, 160)}`;
    return salvage();
  } finally {
    clearTimeout(deadline);
  }
}
