import type { ReactNode } from 'react';
import { MathView } from '../components/ui/MathView';
import type { Markup } from '../math/markup';
import { canGrab, grabbable, splitAnswer, type GrabOpts } from './grabText';

/** A value drawn its own way that can be picked up. */
export function Grab({ text, children, className = '', ...o }: { text: string; children: ReactNode; className?: string } & GrabOpts) {
  return (
    <span className={`grab-one ${className}`} {...grabbable(text, o)}>
      {children}
    </span>
  );
}

/** An answer as math, each value in it ready to copy or drag. "x = 3 or x = −2" is two of them. */
export function GrabMath({ m, size, name }: { m: Markup; size?: 'sm' | 'lg' | 'xl'; name?: string }) {
  const parts = splitAnswer(m);
  if (!parts.some((p) => canGrab(p.read))) return <MathView m={m} size={size} wrap />;
  // One long line of working still wraps by itself.
  if (parts.length === 1) return <Grab text={parts[0].read.say} name={parts[0].read.name ?? name}><MathView m={m} size={size} wrap /></Grab>;
  return (
    <span className="grab-list">
      {parts.map((p, i) => (
        <span key={i} className="grab-one">
          {canGrab(p.read) ? <Grab text={p.read.say} name={p.read.name ?? name}><MathView m={p.m} size={size} wrap /></Grab> : <MathView m={p.m} size={size} wrap />}
          {p.sep && <span className={p.sep === ',' ? 'grab-sep' : 'grab-sep is-word'}>{p.sep === ',' ? <MathView m="," size={size} /> : <MathView m={`"${p.sep}"`} size={size} className="grab-word" />}</span>}
        </span>
      ))}
    </span>
  );
}
