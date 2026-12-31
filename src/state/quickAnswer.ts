import { detectProblem, type DetectedProblem } from '../math/detect';
import { askedToGraph, graphInstead } from '../math/graph/quickGraph';
import { everydayFormula } from '../kits/detectEveryday';
import { tidy } from '../kits/detectTidy';
import { looksLikeWordProblem, quickCalc, typedFormula, type QuickCalc, type TypedFormula } from '../math/quickRoute';
import { sendToGraph } from '../components/tools/bridge';
import { openTerminal } from '../terminal/open';
import { launchProblem } from './problems';
import { uid, useWorkspace } from './store';
import { useUI } from './ui';

/**
 * What a typed line gets: the first of these that fits. The backpack's "Type a
 * problem" box and the tool library's search both ask here, so the same words
 * always do the same thing.
 */
export type QuickRoute =
  /** One curve a line. */
  | { kind: 'graph'; eq: string }
  | { kind: 'tool'; detected: DetectedProblem }
  | { kind: 'calc'; calc: QuickCalc }
  | { kind: 'formula'; formula: TypedFormula }
  | { kind: 'ask'; question: string };

export function quickRoute(typed: string): QuickRoute | null {
  if (!typed.trim()) return null;
  // Hurried typing, written out properly. The AI still gets the words as typed.
  const text = tidy(typed);
  const drawn = askedToGraph(text);
  if (drawn) return { kind: 'graph', eq: drawn };
  const detected = detectProblem(text);
  const eq = graphInstead(text, detected);
  if (eq) return { kind: 'graph', eq };
  if (detected) return { kind: 'tool', detected };
  const calc = quickCalc(text);
  if (calc) return { kind: 'calc', calc };
  const formula = typedFormula(text) ?? typedFormula(everydayFormula(text) ?? '');
  if (formula) return { kind: 'formula', formula };
  if (looksLikeWordProblem(typed)) return { kind: 'ask', question: typed.trim().replace(/\s+/g, ' ') };
  return null;
}

/** Go where the line leads. */
export function runQuick(route: QuickRoute) {
  const ws = useWorkspace.getState();
  switch (route.kind) {
    case 'graph': {
      // Onto the front graph (or a new one), which gets the keyboard.
      for (const eq of route.eq.split('\n')) sendToGraph('', eq);
      const g = Object.values(useWorkspace.getState().windows)
        .filter((w) => w.type === 'graph')
        .sort((a, b) => b.z - a.z)[0];
      if (g) useUI.getState().setFocused(g.id);
      return;
    }
    case 'tool':
      launchProblem(route.detected.type, route.detected.inputs);
      return;
    case 'calc': {
      // Onto the tape of the front calculator (or a new one), with the answer showing.
      const { calc } = route;
      const entry = { id: uid('t'), expr: calc.expr, result: calc.value };
      const front = Object.values(ws.windows)
        .filter((w) => w.type === 'calculator')
        .sort((a, b) => b.z - a.z)[0];
      if (front) {
        const tape = Array.isArray(front.data?.tape) ? (front.data.tape as unknown[]) : [];
        ws.updateData(front.id, { expr: calc.value, fresh: true, tape: [entry, ...tape].slice(0, 30), ...(calc.rad ? { angle: 'rad' } : {}) });
        ws.restore(front.id);
        ws.focusWindow(front.id);
      } else {
        const scientific = /[a-zπ√!]/i.test(calc.expr);
        ws.openWindow('calculator', { data: { model: scientific ? 'scientific' : 'basic', expr: calc.value, fresh: true, tape: [entry], ...(calc.rad ? { angle: 'rad' } : {}) } });
      }
      return;
    }
    case 'formula':
      // Into a new Formula window, worked out as it opens.
      ws.openWindow('formula', { data: { ...route.formula.sheet, ran: null, showWork: false, formulaId: null, runOnOpen: true } });
      return;
    case 'ask': {
      // To the AI in the Terminal. It hands the math back to UJI, which shows its own result.
      openTerminal();
      const id = Object.values(useWorkspace.getState().windows).find((w) => w.type === 'terminal')?.id;
      void import('../terminal/session').then(({ terminal }) => {
        const eng = terminal(id);
        // A question the terminal is waiting on would take this as its answer: stop it first.
        if (eng.getSnapshot().state.awaiting) eng.interrupt();
        eng.submit(`ai ${route.question}`);
      });
    }
  }
}

// For whoever got here through quickReader.ts.
export { detectProblem, extractPoints } from '../math/detect';
