import { useMemo, useRef, useState } from 'react';
import { CornerDownLeft } from 'lucide-react';
import { launchProblem } from '../../state/problems';
import { quickRoute, runQuick } from '../../state/quickAnswer';
import { useUI } from '../../state/ui';
import { extractPoints, type DetectedProblem } from '../../math/detect';
import { LayoutGrid } from 'lucide-react';
import { PixelIcon } from '../ui/pixel-icons/PixelIcon';
import { PixelFire } from '../ui/PixelFire';
import { TOOL_ICONS } from '../ui/icons';
import { TOOLS } from '../../data/tools';
import { UI_EXAMPLES } from '../../data/reader/tools';
import type { WindowType } from '../../state/types';
import { toPlain } from '../../math/markup';

type ProblemTool = DetectedProblem['type'];
const PINNED: ProblemTool[] = ['standardToSlope', 'slopeFromPoints'];

const SHORT: Record<string, string> = {
  standardToSlope: 'Standard → y = mx + b',
  slopeFromPoints: 'Slope from two points',
  nuclearDecay: 'Nuclear decay',
  electronConfig: 'Electron configuration',
  pointSlope: 'Point-slope form',
  systems: 'Systems of equations',
  quadratic: 'Quadratic formula',
  factoring: 'Factoring',
  pythag: 'Pythagorean theorem',
  area: 'Area & perimeter',
  trig: 'Right-triangle trig',
  midsegment: 'Triangle midsegments',
  isosceles: 'Isosceles triangles',
  linearEq: 'Solve for x',
  triangleAngles: 'Triangle angles',
  centroid: 'Centroids',
  stats: 'Mean, median, mode',
  sequences: 'Sequences & series',
};
export const shortName = (t: ProblemTool) => SHORT[t] ?? TOOLS[t].title;

/**
 * "Just type it": always at the top of the backpack. The problem type is
 * detected from what's typed; students can also pick a tool. If that tool is
 * already open, the problem loads into it instead of opening another window.
 * A line with nothing left to solve (y = 3x + 9, y = sin(x)) goes on a graph.
 * When no tool fits, formulas UJI can work out open in the Formula window, and
 * word problems go to the AI in the Terminal (state/quickAnswer.ts).
 */
export function QuickProblem({ onImport, paused }: { onImport: () => void; paused?: boolean }) {
  const setBackpack = useUI((s) => s.setBackpack);
  const [text, setText] = useState('');
  const [unsure, setUnsure] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const route = useMemo(() => quickRoute(text), [text]);
  const graphText = route?.kind === 'graph';
  const calc = route?.kind === 'calc' ? route.calc : null;
  const formula = route?.kind === 'formula' ? route.formula : null;
  const wordy = route?.kind === 'ask';
  const detected = route?.kind === 'tool' ? route.detected : null;

  const launch = (type: WindowType, inputs?: Record<string, string>) => {
    launchProblem(type, inputs);
    setText('');
    setBackpack(false);
  };

  const go = () => {
    if (!route) return;
    runQuick(route);
    setText('');
    setBackpack(false);
  };

  const pick = (type: ProblemTool) => {
    const t = text.trim();
    if (!t) return launch(type);
    if (detected?.type === type) return launch(type, detected.inputs);
    // Hand over what was typed even if it doesn't parse yet; the tool explains what's wrong.
    if (type === 'standardToSlope') return launch(type, { eq: t });
    if (type === 'slopeFromPoints') return launch(type, extractPoints(t) ?? undefined);
    return launch(type);
  };
  // The two classics stay put; a detected tool joins them so the row shows what Enter will do.
  const shown: ProblemTool[] = detected && !PINNED.includes(detected.type) ? [detected.type, ...PINNED] : PINNED;

  return (
    <section className={`quick ${paused ? 'is-paused' : ''}`} aria-label="Start a problem">
      <form
        className="quick-form"
        onSubmit={(e) => {
          e.preventDefault();
          if (route) go();
          else if (text.trim()) setUnsure(true);
          else inputRef.current?.focus();
        }}
      >
        <input
          ref={inputRef}
          className="field field-math quick-input"
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setUnsure(false);
          }}
          placeholder={paused ? 'Paused while you practice' : 'Type a problem…'}
          disabled={paused}
          aria-label="Type a problem, like 3x + 4y = 12, x² − 5x + 6 = 0, or (2, 3) and (4, 7)"
          autoComplete="off"
          spellCheck={false}
          autoFocus={!paused}
        />
        <button type="button" className="quick-import glisten" disabled={paused} onClick={onImport} title="Photo, upload, or paste a screenshot" aria-label="Import a problem from a photo or screenshot">
          <PixelIcon name="camera" size={24} />
        </button>
        <button type="submit" className="btn btn-primary quick-go" disabled={paused || !text.trim()} aria-label="Solve">
          <CornerDownLeft size={15} />
        </button>
      </form>

      <p className="quick-hint" aria-live="polite">
        {paused ? (
          <span className="muted">Solvers are taking a break until your practice set is done.</span>
        ) : graphText ? (
          <>
            {(() => {
              const I = TOOL_ICONS.graph;
              return <I size={16} />;
            })()}
            <span>
              Nothing to solve: Enter <strong>graphs it</strong>
            </span>
          </>
        ) : detected ? (
          <>
            {(() => {
              const I = TOOL_ICONS[detected.type];
              return <I size={16} />;
            })()}
            <span>
              Enter opens <strong>{shortName(detected.type)}</strong>
            </span>
          </>
        ) : calc ? (
          <>
            {(() => {
              const I = TOOL_ICONS.calculator;
              return <I size={16} />;
            })()}
            <span>
              <strong className="quick-calc">
                {calc.expr} = {calc.value}
                {calc.exact && ` (exactly ${toPlain(calc.exact)})`}
              </strong>{' '}
              · Enter puts it on the calculator
            </span>
          </>
        ) : formula ? (
          <>
            {(() => {
              const I = TOOL_ICONS.formula;
              return <I size={16} />;
            })()}
            {formula.solved ? (
              <span>
                Enter works it out in <strong>Formulas</strong>: {formula.answer}
              </span>
            ) : (
              <span>
                Enter opens it in <strong>Formulas</strong>, to fill in the letters
              </span>
            )}
          </>
        ) : wordy ? (
          <>
            {(() => {
              const I = TOOL_ICONS.terminal;
              return <I size={16} />;
            })()}
            <span>
              Word problem: Enter asks the <strong>AI</strong>, and UJI does the math
            </span>
          </>
        ) : unsure ? (
          <span className="hand quick-unsure">Not sure which tool that is. Pick one:</span>
        ) : (
          <span className="muted">Like {UI_EXAMPLES.bag}. Or pick a tool:</span>
        )}
      </p>

      <div className="quick-tools">
        {graphText && (
          <button type="button" className="quick-tool is-match" disabled={paused} onClick={go} title="Draw it on graph paper">
            {(() => {
              const I = TOOL_ICONS.graph;
              return <I size={26} />;
            })()}
            <span>Graph it</span>
          </button>
        )}
        {calc && (
          <button type="button" className="quick-tool is-match" disabled={paused} onClick={go} title={TOOLS.calculator.description}>
            {(() => {
              const I = TOOL_ICONS.calculator;
              return <I size={26} />;
            })()}
            <span>Calculator</span>
          </button>
        )}
        {formula && (
          <button type="button" className="quick-tool is-match" disabled={paused} onClick={go} title={TOOLS.formula.description}>
            {(() => {
              const I = TOOL_ICONS.formula;
              return <I size={26} />;
            })()}
            <span>Formulas</span>
          </button>
        )}
        {wordy && (
          <button type="button" className="quick-tool is-match" disabled={paused} onClick={go} title="The AI reads the problem; UJI's formula engine and tools do the math">
            {(() => {
              const I = TOOL_ICONS.terminal;
              return <I size={26} />;
            })()}
            <span>Ask the AI</span>
          </button>
        )}
        {shown.map((t) => {
          const I = TOOL_ICONS[t];
          return (
            <button key={t} type="button" className={`quick-tool ${detected?.type === t ? 'is-match' : ''}`} disabled={paused} onClick={() => pick(t)} title={TOOLS[t].description}>
              <I size={26} />
              <span>{shortName(t)}</span>
            </button>
          );
        })}
        <button type="button" className="quick-tool has-fire" onClick={() => launch('challenge')} title={TOOLS.challenge.description}>
          <span className="fire-behind" aria-hidden="true">
            <PixelFire phase={1} />
            <PixelFire />
            <PixelFire phase={2} flip />
          </span>
          <PixelIcon name="challenge" size={26} />
          <span>Practice</span>
        </button>
        {shown.length + (graphText || calc || formula || wordy ? 1 : 0) < 3 && (
          <button type="button" className="quick-tool is-more" onClick={() => setBackpack(true, 'catalog')} title="Every tool, searchable">
            <LayoutGrid size={20} aria-hidden="true" />
            <span>All tools</span>
          </button>
        )}
      </div>
    </section>
  );
}
