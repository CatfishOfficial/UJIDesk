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

/** A bracket with a fraction inside it, drawn tall enough to hold it. */
type Tall = { k: 'tall'; s: string };
type Node = MathNode | Tall | { k: 'sup'; base: Tall; sup: MathNode[] };

/** Pulls out the round brackets that have a fraction between them, so they can be drawn taller. */
function tallBrackets(nodes: MathNode[]): Node[] {
  if (!nodes.some((n) => n.k === 'frac')) return nodes;
  // Every bracket in order: which node it's in (a power's base counts) and where in its text.
  const open: { node: number; at: number; tall: boolean }[] = [];
  const cut = new Map<number, Set<number>>();
  const mark = (node: number, at: number) => cut.set(node, (cut.get(node) ?? new Set()).add(at));
  nodes.forEach((n, i) => {
    if (n.k === 'frac') open.forEach((o) => (o.tall = true));
    const t = n.k === 'text' ? n.s : n.k === 'sup' && n.base.k === 'text' ? n.base.s : '';
    [...t].forEach((c, at) => {
      if (c === '(') open.push({ node: i, at, tall: false });
      else if (c === ')') {
        const o = open.pop();
        if (o?.tall) {
          mark(o.node, o.at);
          mark(i, at);
        }
      }
    });
  });
  if (!cut.size) return nodes;
  return nodes.flatMap((n, i): Node[] => {
    const at = cut.get(i);
    if (!at) return [n];
    const t = n.k === 'text' ? n.s : n.k === 'sup' && n.base.k === 'text' ? n.base.s : '';
    const out: Node[] = [];
    let run = '';
    [...t].forEach((c, j) => {
      if (!at.has(j)) return void (run += c);
      if (run) out.push({ k: 'text', s: run });
      run = '';
      out.push({ k: 'tall', s: c });
    });
    if (run) out.push({ k: 'text', s: run });
    if (n.k !== 'sup') return out;
    const base = out.pop()!;
    return [...out, { k: 'sup', base, sup: n.sup } as Node];
  });
}

/** The characters of a piece of text, or of the text a power sits on. */
const textOf = (n?: Node): string => (!n ? '' : n.k === 'text' || n.k === 'tall' ? n.s : n.k === 'sup' ? textOf(n.base) : '');

const RELATION = new Set(['=', '≈', '≠', '≤', '≥', '<', '>']);

/**
 * Where a long line may break, the way a textbook does it: before a relation,
 * or if one side alone is too long, before its + − · ×, after a comma, or
 * before a joining word. Never inside brackets or a power of ten (5.4 × 10¹⁴).
 * CSS only uses these when the line doesn't fit.
 */
function lines(all: Node[]): Node[][][] {
  // Operators bring their own space, so text loses the spaces that touch one (its neighbour may land in another piece).
  const nodes = all.flatMap((n, i): Node[] => {
    if (n.k !== 'text' || n.raw) return [n];
    let t = n.s;
    if (i === 0 || all[i - 1].k === 'op') t = t.trimStart();
    if (i === all.length - 1 || all[i + 1].k === 'op') t = t.trimEnd();
    return t ? t.split(/(?<=[,:;]\s+)(?=\S)|(?<=\))(?=\()/).map((p) => ({ k: 'text', s: p })) : [];
  });
  const runs: Node[][][] = [[[]]];
  let depth = 0;
  nodes.forEach((n, i) => {
    const run = runs[runs.length - 1];
    const started = run.length > 1 || run[0].length > 0;
    const prev = nodes[i - 1];
    const arrow = n.k === 'text' && /^\s*[→⇌]/.test(n.s);
    if (depth === 0 && started && ((n.k === 'op' && RELATION.has(n.s)) || arrow)) runs.push([[]]);
    else if (depth === 0 && started && n.k === 'op' && prev?.k !== 'op' && !(n.s === '×' && /^10$/.test(textOf(nodes[i + 1]).trim()))) run.push([]);
    // "freezes at −1.86 °C, | boils at 100.51 °C", "479.4 | to 520.6", "no real | solutions" and "(3x − 2) | (2x + 1)".
    else if (depth === 0 && started && ((prev?.k === 'text' && /[,:;]\s+$/.test(prev.s)) || (n.k === 'text' && /^\s*(to|and|or|at|with)\b/.test(n.s)) || (n.k === 'text' && /^[A-Za-z]{4}/.test(n.s) && prev?.k === 'text' && /\s$/.test(prev.s)) || (n.k === 'text' && n.s.startsWith('(') && /\)$/.test(textOf(prev))))) run.push([]);
    const now = runs[runs.length - 1];
    now[now.length - 1].push(n);
    for (const c of textOf(n)) depth = Math.max(0, depth + (c === '(' || c === '[' ? 1 : c === ')' || c === ']' ? -1 : 0));
  });
  return runs;
}

/** `kept`: a piece of a longer line, whose spare spaces are already gone, so a space at its edge is a real one (10²³ particles). */
function renderNodes(raw: Node[], keyPrefix = '', kept = false): ReactNode[] {
  const nodes = tallBrackets(raw as MathNode[]);
  return nodes.map((n, i) => {
    // Spaces next to operators are handled by operator padding; others are kept.
    if (!kept && n.k === 'text' && !n.s.trim() && (i === 0 || i === nodes.length - 1 || nodes[i - 1].k === 'op' || nodes[i + 1].k === 'op')) return null;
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
          <span key={key} className={n.base.k === 'tall' ? 'm-supwrap is-tall' : 'm-supwrap'}>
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
      case 'tall':
        return <span key={key} className="m-tall">{n.s}</span>;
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
          <span key={key} className={/[A-Za-z’,] +[A-Za-z]/.test(t) || (t.trim().length > 14 && / /.test(t.trim())) ? 'm-text m-words' : 'm-text'}>
            {'raw' in n && n.raw ? t : grouped(t)}
          </span>
        );
      }
    }
  });
}

/**
 * Crisp math. Screen readers get the plain-text version. With wrap, a list of
 * values ("opp ≈ 10.8,  hyp ≈ 16.15") may wrap between its values when the
 * space is narrow. A value or equation too long for a whole line breaks before
 * its = or, failing that, before a + or ·.
 */
export function MathView({ m, className = '', size, wrap = false }: { m: string; className?: string; size?: 'sm' | 'lg' | 'xl'; wrap?: boolean }) {
  const parts = useMemo(() => (wrap ? splitMarkupList(m) : []), [wrap, m]);
  if (parts.length > 1) {
    return (
      <span className={`math-parts ${className}`}>
        {parts.map((p, i) => (
          <OneMath key={i} m={p} size={size} wrap />
        ))}
      </span>
    );
  }
  return <OneMath m={m} className={className} size={size} wrap={wrap} />;
}

function OneMath({ m, className = '', size, wrap = false }: { m: string; className?: string; size?: 'sm' | 'lg' | 'xl'; wrap?: boolean }) {
  const nodes = useMemo(() => tallBrackets(parseMarkup(m)), [m]);
  const runs = useMemo(() => (wrap ? lines(nodes) : []), [wrap, nodes]);
  const plain = useMemo(() => toPlain(m).replace(/-/g, '−'), [m]);
  return (
    <span className={`math ${wrap ? 'math-wrap' : ''} ${size ? `math-${size}` : ''} ${className}`} aria-label={plain} role="math">
      <span aria-hidden="true">
        {wrap
          ? runs.map((run, i) => (
              <span key={i} className="m-run">
                {run.map((piece, j) => (
                  <span key={j} className="m-piece">
                    {renderNodes(piece, '', true)}
                  </span>
                ))}
              </span>
            ))
          : renderNodes(nodes)}
      </span>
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
