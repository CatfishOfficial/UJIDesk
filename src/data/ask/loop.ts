// .js on purpose: api/ask.ts runs these files as plain ES modules.
import { runAskTool, type ToolOutcome } from './tools.js';

/**
 * The conversation between the AI and UJI's tools, for one question: the
 * model answers or asks for a tool; UJI runs the tool and hands back the
 * result; repeat until it answers in words. Pure, with the model call passed
 * in, so it's tested with a pretend model (loop.test.ts) and api/ask.ts
 * plugs in OpenAI.
 */

export interface ModelCall {
  call_id: string;
  name: string;
  arguments: string;
}

export interface ModelTurn {
  /** The function calls it asked for, if any. */
  calls: ModelCall[];
  /** Everything it output this turn, to send back with the results (the API needs its own calls in the history). */
  items: unknown[];
  /** It stopped early (out of tokens). */
  incomplete: boolean;
}

export interface LoopOptions {
  question: string;
  /** One model turn: its words stream to onText inside; `final` means it must answer in words now. */
  callModel: (input: unknown[], final: boolean) => Promise<ModelTurn>;
  /** Each tool result the terminal should show. */
  onTool: (line: NonNullable<ToolOutcome['line']>) => void;
  /** Turns that may call tools. After these, one more turn must answer in words. Default 3. */
  maxToolRounds?: number;
  /** Failed calls the model may try to fix. Default 2. */
  maxCorrections?: number;
}

export interface LoopResult {
  incomplete: boolean;
  toolCalls: number;
  failedCalls: number;
}

export async function askLoop(o: LoopOptions): Promise<LoopResult> {
  const maxRounds = o.maxToolRounds ?? 3;
  const maxFixes = o.maxCorrections ?? 2;
  const input: unknown[] = [{ role: 'user', content: o.question }];
  let toolCalls = 0;
  let failed = 0;
  for (let round = 0; ; round++) {
    // Out of rounds, or out of fixes: this turn has to answer in words.
    const final = round >= maxRounds || failed > maxFixes;
    const turn = await o.callModel(input, final);
    if (!turn.calls.length || final) return { incomplete: turn.incomplete, toolCalls, failedCalls: failed };
    input.push(...turn.items);
    for (const call of turn.calls) {
      toolCalls++;
      const r = runAskTool(call.name, call.arguments, o.question);
      if (r.failed) failed++;
      if (r.line) o.onTool(r.line);
      input.push({ type: 'function_call_output', call_id: call.call_id, output: r.output });
    }
  }
}
