import { ArrowUpRight, Lightbulb, Plus, X } from 'lucide-react';
import type { Explanation, SolverOffer } from '../../../math/graph/explain';
import { RichText } from '../../ui/MathView';
import { KhanLinks } from '../problem/KhanLinks';

/**
 * "Explain this curve": a small card on the graph saying what the selected
 * curve is, in words, with ways to go further: a solver tool that works it
 * out step by step, or Khan Academy.
 */
export function CurveCard({
  exp,
  color,
  meets,
  paused,
  extras = [],
  onOpen,
  onClose,
}: {
  exp: Explanation;
  color: string;
  /** Other lines on the graph, for "where do they meet?" in the Systems tool. */
  meets: { id: string; text: string; linear: string }[];
  /** A Challenge set is running: solvers are off limits. */
  paused: boolean;
  /** Lines it can add to the graph: its derivative, its inverse, the area under it. */
  extras?: { label: string; title: string; onClick: () => void }[];
  onOpen: (offer: SolverOffer) => void;
  onClose: () => void;
}) {
  const offers: SolverOffer[] = [...exp.solvers];
  if (exp.linear) for (const m of meets.slice(0, 2)) offers.push({ type: 'systems', label: `Where it meets ${m.text}`, inputs: { eq1: exp.linear, eq2: m.linear } });
  return (
    <section className="gp-card" style={{ '--c': color } as React.CSSProperties} aria-label={`About this ${exp.title.toLowerCase()}`} onPointerDown={(e) => e.stopPropagation()}>
      <header className="gp-card-head">
        <Lightbulb size={14} aria-hidden="true" />
        <span className="gp-card-title">{exp.title}</span>
        <button type="button" className="btn btn-quiet btn-sm btn-icon" onClick={onClose} aria-label="Close the explanation">
          <X size={13} />
        </button>
      </header>
      <div className="gp-card-body">
        {exp.lines.map((l, i) => (
          <p key={i}>
            <RichText text={l} />
          </p>
        ))}
      </div>
      {offers.length > 0 &&
        (paused ? (
          <p className="gp-card-note">The solvers are paused while a Challenge set is running.</p>
        ) : (
          <div className="gp-card-actions">
            <span className="gp-card-label">Work it out in</span>
            {offers.map((o) => (
              <button key={o.label} type="button" className="btn btn-sm gp-card-solver" onClick={() => onOpen(o)}>
                {o.label} <ArrowUpRight size={12} aria-hidden="true" />
              </button>
            ))}
          </div>
        ))}
      {extras.length > 0 && (
        <div className="gp-card-actions">
          <span className="gp-card-label">Take it further</span>
          {extras.map((x) => (
            <button key={x.label} type="button" className="btn btn-sm gp-card-solver" onClick={x.onClick} title={x.title}>
              <Plus size={12} aria-hidden="true" /> {x.label}
            </button>
          ))}
        </div>
      )}
      {exp.khan && exp.khan.length > 0 && <KhanLinks links={exp.khan.slice(0, 2)} title="Learn more" compact />}
    </section>
  );
}
