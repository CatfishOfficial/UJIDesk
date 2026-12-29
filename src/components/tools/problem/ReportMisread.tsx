import { useEffect, useRef, useState } from 'react';
import { Flag, Loader2 } from 'lucide-react';
import type { Reading } from '../../../data/reader/reading';
import { REPORT_NOTE_MAX, REPORT_PHOTO_MAX, reportsReady, sendReport } from '../../../state/readerReports';
import { encodeImage } from './image';

interface Props {
  /** The photo as the reader saw it. */
  photo: string;
  reading: Reading | null;
  model?: string;
  /** The tool and its inputs now, when sent from the tool after fixing them. */
  fixed?: { type: string; inputs: Record<string, string> } | null;
}

type Phase = 'closed' | 'open' | 'sending' | 'sent';

/**
 * "Wrong? Send this photo": sends a misread photo to the UJI team, so it can
 * become a test the reader has to pass. Says first what's sent and who sees
 * it. Nothing shows when this build has no accounts project to send to.
 */
export function ReportMisread({ photo, reading, model, fixed }: Props) {
  const [phase, setPhase] = useState<Phase>('closed');
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const thanks = useRef<HTMLParagraphElement>(null);
  // The send button goes away once it's sent; focus moves to the thanks, so it stays in the window (and Escape still closes it).
  useEffect(() => {
    if (phase === 'sent') thanks.current?.focus();
  }, [phase]);
  if (!reportsReady) return null;

  const send = async () => {
    setPhase('sending');
    setError(null);
    try {
      // A busy photo can come out large; a smaller copy still shows the misread.
      const small = photo.length > REPORT_PHOTO_MAX ? await encodeImage(photo, 768) : photo;
      const failed = await sendReport({ photo: small, reading, fixed, note, model });
      setError(failed);
      setPhase(failed ? 'open' : 'sent');
    } catch {
      setError("Couldn't get the photo ready to send.");
      setPhase('open');
    }
  };

  if (phase === 'sent') {
    return (
      <p ref={thanks} className="small muted report-sent" role="status" tabIndex={-1}>
        Sent. Thanks for helping the reader get better!
      </p>
    );
  }
  if (phase === 'closed') {
    return (
      <button type="button" className="btn btn-quiet btn-sm report-open" onClick={() => setPhase('open')}>
        <Flag size={13} aria-hidden="true" /> Wrong? Send this photo to help fix the reader
      </button>
    );
  }
  return (
    <div className="report" role="group" aria-label="Send this photo">
      <p className="small">
        This sends the photo{fixed ? ', what UJI read and how you fixed it' : ' and what UJI read'} to the UJI team, so the reader gets better. Only the team can see it, and it isn't linked to you. Don't send a photo with a name or a face in it.
      </p>
      <input
        className="field"
        value={note}
        maxLength={REPORT_NOTE_MAX}
        placeholder="What did it get wrong? (optional)"
        onChange={(e) => setNote(e.target.value)}
        onKeyDown={(e) => {
          // Enter sends; it mustn't submit the import window's own form.
          if (e.key !== 'Enter') return;
          e.preventDefault();
          if (phase === 'open') void send();
        }}
        aria-label="What did it get wrong? (optional)"
      />
      {error && <p className="field-error">{error}</p>}
      <div className="recog-row">
        <button type="button" className="btn btn-primary btn-sm" disabled={phase === 'sending'} onClick={() => void send()}>
          {phase === 'sending' ? <Loader2 size={14} className="spin" aria-hidden="true" /> : <Flag size={14} aria-hidden="true" />} Send photo
        </button>
        <button type="button" className="btn btn-quiet btn-sm" disabled={phase === 'sending'} onClick={() => setPhase('closed')}>
          Cancel
        </button>
      </div>
    </div>
  );
}
