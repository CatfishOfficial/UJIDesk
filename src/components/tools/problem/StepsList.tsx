import type { Step } from '../../../math/steps';
import { MathView, subs } from '../../ui/MathView';

export function StepsList({ steps, onWhy }: { steps: Step[]; onWhy?: (lessonId: string) => void }) {
  return (
    <ol className="steps">
      {steps.map((s, i) => (
        <li key={s.id} className="step">
          <span className="step-n" aria-hidden="true">
            {i + 1}
          </span>
          <div className="step-body">
            <div className="step-title">
              <span>{subs(s.title)}</span>
              {onWhy && s.lesson && (
                <button type="button" className="why-link" onClick={() => onWhy(s.lesson!)} title="Walk through this step in Lesson mode">
                  why?
                </button>
              )}
            </div>
            <div className="step-eq">
              <MathView m={s.eq} wrap />
            </div>
            {s.note && <p className="step-note">{subs(s.note)}</p>}
          </div>
        </li>
      ))}
    </ol>
  );
}
