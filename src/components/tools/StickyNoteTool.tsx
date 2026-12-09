import { useEffect, useRef } from 'react';
import { useWindowData } from '../../state/store';

const PAPERS = ['sun', 'rose', 'mint', 'lilac'] as const;

export function stickyPaper(color: unknown) {
  return `var(--paper-${PAPERS.includes(color as never) ? color : 'sun'})`;
}

/** The easter egg: a note that says "party time!!" (any case, any spacing) flashes through all four colours. */
export const isPartyTime = (text: unknown) => typeof text === 'string' && /party\s*time\s*!!/i.test(text);

export function StickyNoteTool({ winId }: { winId: string }) {
  const [data, update] = useWindowData<{ text: string; color: string }>(winId);
  const textRef = useRef<HTMLTextAreaElement>(null);

  // A new note is ready to type in, without the browser scrolling anything to show it.
  useEffect(() => {
    if (!data.text) textRef.current?.focus({ preventScroll: true });
  }, []);

  // The party only changes how it looks: its own colour stays picked, for when the party's over.
  return (
    <div className={`sticky ${isPartyTime(data.text) ? 'is-party' : ''}`} style={{ background: stickyPaper(data.color) }}>
      <textarea
        ref={textRef}
        className="sticky-text hand"
        value={data.text ?? ''}
        onChange={(e) => update({ text: e.target.value })}
        placeholder="note to self…"
        aria-label="Sticky note"
      />
      <div className="sticky-colors" role="radiogroup" aria-label="Note color">
        {PAPERS.map((p) => (
          <button
            key={p}
            type="button"
            role="radio"
            aria-checked={(data.color ?? 'sun') === p}
            aria-label={p}
            className="sticky-color"
            style={{ background: `var(--paper-${p})` }}
            onClick={() => update({ color: p })}
          />
        ))}
      </div>
    </div>
  );
}
