import { Fragment, useMemo, type ReactNode } from 'react';
import { parseMarkup, splitMarkupList, toPlain, type MathNode } from '../../math/markup';

/** The √ sign, drawn so it stretches to whatever is under it (a letter √ can't cover a tall fraction). */
export function Radical({ className }: { className: string }) {
  return (
    <span className={className} aria-hidden="true">
      <svg viewBox="0 0 10 20" preserveAspectRatio="none">
        <path className="thin" d="M0.4 12.6 L2.3 11.3" />
        <path className="thick" d="M2.3 11.3 L4.9 19" />
        <path className="thin" d="M4.9 19 L10 0" />
      </svg>
    </span>
  );
}

/** 581000 → 581,000, for reading. Four digits stay as they are, and so does anything after a decimal point. */
export const grouped = (t: string) => t.replace(/(?<![\d.,])\d{5,}(?!\d)/g, (d) => d.replace(/\B(?=(\d{3})+$)/g, ','));

function renderNodes(nodes: MathNode[], keyPrefix = ''): ReactNode[] {
  return nodes.map((n, i) => {
    // Spaces next to operators are handled by operator padding; others are kept.
    if (n.k === 'text' && !n.s.trim() && (i === 0 || i === nodes.length - 1 || nodes[i - 1].k === 'op' || nodes[i + 1].k === 'op')) return null;
    const key = `${keyPrefix}${i}`;
    switch (n.k) {
      case 'var':
        return <i key={key} className="m-var">{n.s}</i>;
      case 'op':
        return <span key={key} className={n.s === '=' ? 'm-eq' : 'm-op'}>{n.s}</span>;
      case 'sub':
        return (
          <span key={key} className="m-subwrap">
            {renderNodes([n.base], `${key}b`)}
            <sub className="m-sub">{n.sub}</sub>
          </span>
        );
      case 'sup':
        return (
          <span key={key} className="m-supwrap">
            {renderNodes([n.base], `${key}b`)}
            <sup className="m-sup">{renderNodes(n.sup, `${key}s`)}</sup>
          </span>
        );
      case 'sqrt':
        return (
          <span key={key} className="m-sqrt">
            <Radical className="m-radical" />
            <span className="m-radicand">{renderNodes(n.inner, `${key}r`)}</span>
          </span>
        );
      case 'nuc':
        // Nuclide notation: mass number above, atomic number below, both left of the symbol.
        return (
          <span key={key} className="m-nuc">
            <span className="m-nuc-scripts">
              <span className="m-nuc-a">{n.a}</span>
              <span className="m-nuc-z">{n.z.replace('-', '−')}</span>
            </span>
            <span className="m-nuc-sym">{n.sym}</span>
          </span>
        );
      case 'frac':
        return (
          <span key={key} className="m-frac" role="presentation">
            <span className="m-num">{renderNodes(n.num, `${key}n`)}</span>
            <span className="m-den">{renderNodes(n.den, `${key}d`)}</span>
          </span>
        );
      default: {
        // Operators carry their own padding, so trim spaces that touch them.
        let t = n.s;
        if (nodes[i - 1]?.k === 'op') t = t.trimStart();
        if (nodes[i + 1]?.k === 'op') t = t.trimEnd();
        return (
          <span key={key} className="m-text">
            {grouped(t)}
          </span>
        );
      }
    }
  });
}

/**
 * Crisp math. Screen readers get the plain-text version. With wrap, a list of
 * values ("opp ≈ 10.8,  hyp ≈ 16.15") may wrap between its values when the
 * space is narrow; each value still stays on one line.
 */
export function MathView({ m, className = '', size, wrap = false }: { m: string; className?: string; size?: 'sm' | 'lg' | 'xl'; wrap?: boolean }) {
  const parts = useMemo(() => (wrap ? splitMarkupList(m) : []), [wrap, m]);
  if (parts.length > 1) {
    return (
      <span className={`math-parts ${className}`}>
        {parts.map((p, i) => (
          <MathView key={i} m={p} size={size} />
        ))}
      </span>
    );
  }
  return <OneMath m={m} className={className} size={size} />;
}

function OneMath({ m, className = '', size }: { m: string; className?: string; size?: 'sm' | 'lg' | 'xl' }) {
  const nodes = useMemo(() => parseMarkup(m), [m]);
  const plain = useMemo(() => toPlain(m).replace(/-/g, '−'), [m]);
  return (
    <span className={`math ${size ? `math-${size}` : ''} ${className}`} aria-label={plain} role="math">
      <span aria-hidden="true">{renderNodes(nodes)}</span>
    </span>
  );
}

/** Prose with inline $math$ and **bold**. */
export function RichText({ text, className }: { text: string; className?: string }) {
  const parts = useMemo(() => text.split(/(\$[^$]+\$|\*\*[^*]+\*\*)/g).filter(Boolean), [text]);
  return (
    <span className={className}>
      {parts.map((p, i) =>
        p.startsWith('$') ? (
          <MathView key={i} m={p.slice(1, -1)} className="math-inline" />
        ) : p.startsWith('**') ? (
          <strong key={i}>{p.slice(2, -2)}</strong>
        ) : (
          <Fragment key={i}>{p}</Fragment>
        ),
      )}
    </span>
  );
}

/** Plain text where names like v_max or θ_c get a real subscript. Anything that isn't such text comes back as it was. */
export function subs(text: ReactNode): ReactNode {
  if (typeof text !== 'string' || !text.includes('_')) return text;
  return text.split(/([A-Za-zΑ-Ωα-ω]_[A-Za-z0-9]+)/).map((p, i) => {
    if (i % 2 === 0) return p;
    const [a, b] = p.split('_');
    return (
      <span key={i} className="sub-name">
        {a}
        <sub>{b}</sub>
      </span>
    );
  });
}
