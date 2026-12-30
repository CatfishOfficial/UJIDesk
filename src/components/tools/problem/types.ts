import type { ReactNode } from 'react';
import type { Markup } from '../../../math/markup';
import type { Step } from '../../../math/steps';
import type { Accepted, LessonDecision } from '../../../math/lessons';
import type { LessonGuide } from '../../../math/teaching';
import type { FeedSheet, Fills, Quantity, Series } from '../../../links/types';
import type { Thing } from '../../../links/things';

export type Inputs = Record<string, string>;

export type SolvedView =
  | {
      ok: true;
      answer: Markup;
      answerPlain: string;
      /** Long answers (several values) read better a size smaller. */
      answerSize?: 'lg' | 'xl';
      /** Drawn in place of `answer` on screen (rolling digits); `answer` still feeds everything else. */
      answerView?: ReactNode;
      caption?: string;
      steps: Step[];
      workHeader: string;
      /** Something the graph window can plot, plus any points to mark (and extra curves). */
      graph?: { text: string; points?: [number, number][]; more?: string[]; domain?: { min?: string; max?: string }; /** Corners of what should be in view, for a curve that isn't y = … (a circle). */ around?: [number, number][] };
      /** A diagram (triangle, shape, dot plot), shown with the answer and in lessons. */
      figure?: ReactNode;
      /** Secondary results under the answer, like the vertex or other forms. */
      details?: { label: string; value: Markup }[];
      decisions: (accepted: Accepted) => LessonDecision[];
      /** The teaching around the lesson: goal, idea, plan, how to check, Khan Academy links. */
      guide?: LessonGuide;
      /** Plain description of the problem, for history. */
      label: string;
      /** Named values linked windows can use (src/links). Without it, numbers in the answer are shared. */
      quantities?: Quantity[];
      /** Points and shapes linked windows can draw or use (links/things.ts). */
      things?: Thing[];
      /** Values over time, for "Graph over time" on a linked graph. */
      series?: Series[];
      /** The formulas used, with the givens, for a linked Formula window. */
      sheet?: FeedSheet;
    }
  | { ok: false; error: string; field?: string };

export interface LessonState {
  step: number;
  accepted: Accepted;
  log: Record<string, { feedback?: string; shown?: boolean; skipped?: boolean }>;
  hints: number;
  draft: string;
  feedback: { ok: boolean; text: string } | null;
  done: boolean;
}

export interface HistoryEntry {
  id: string;
  inputs: Inputs;
  label: string;
  answerPlain: string;
  ts: number;
}

export interface ProblemData extends Record<string, unknown> {
  inputs: Inputs;
  /** The inputs that were last solved. Results always reflect these. */
  solved: Inputs | null;
  history: HistoryEntry[];
  showWork: boolean;
  lesson: LessonState | null;
  previous: { label: string; answerPlain: string } | null;
  /** Set when the tool is opened with a problem already typed (e.g. from the backpack). */
  autoSolve?: boolean;
  /** Which boxes were filled from linked windows (links/offers.tsx). */
  fills?: Fills;
}

export const freshLesson = (): LessonState => ({ step: 0, accepted: {}, log: {}, hints: 0, draft: '', feedback: null, done: false });
