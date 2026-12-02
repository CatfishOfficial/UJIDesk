import { useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { FEEDBACK_MAX, checkFeedback, feedbackReady, loadFeedback, sendFeedback, type FeedbackEntry } from '../../state/feedback';
import { ago } from '../backpack/DesksView';

/*
 * BETA ONLY: remove before launch (see src/state/feedback.ts for every piece).
 * Its own window: a box for testers to write in at the top, and everyone's
 * feedback below it, scrolling inside the window however long it gets.
 */

/** Kept outside the component, so closing the window doesn't lose a half-written note. */
let draft = '';

type Listing = { state: 'loading' } | { state: 'error'; error: string } | { state: 'ready'; entries: FeedbackEntry[] };

export function FeedbackTool() {
  const [text, setText] = useState(draft);
  const [sending, setSending] = useState(false);
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null);
  const [listing, setListing] = useState<Listing>({ state: 'loading' });

  const edit = (v: string) => {
    draft = v;
    setText(v);
    if (status) setStatus(null);
  };

  const refresh = async () => {
    setListing({ state: 'loading' });
    const r = await loadFeedback();
    setListing('error' in r ? { state: 'error', error: r.error } : { state: 'ready', entries: r.entries });
  };

  // Everyone's feedback is right there when the window opens.
  useEffect(() => {
    if (feedbackReady) void refresh();
  }, []);

  const send = async () => {
    if (sending) return;
    const checked = checkFeedback(text);
    if (!checked.ok) return setStatus({ ok: false, text: checked.reason });
    setSending(true);
    const error = await sendFeedback(checked.body);
    setSending(false);
    if (error) return setStatus({ ok: false, text: error });
    edit('');
    setStatus({ ok: true, text: 'Thanks! Your feedback was sent.' });
    void refresh();
  };

  if (!feedbackReady)
    return (
      <div className="fb">
        <p className="muted small">Feedback isn't set up in this build (it needs the same Supabase project accounts use).</p>
      </div>
    );

  return (
    <div className="fb">
      <div className="fb-compose">
        <p className="muted small fb-intro">
          <span className="feedback-beta">beta</span> UJI is still being tested. Tell us what's confusing, what broke, or what you wish it did. No account needed. Everyone testing can read what's sent here, so leave out anything private.
        </p>
        <textarea
          className="field feedback-input"
          rows={4}
          maxLength={FEEDBACK_MAX}
          placeholder="What happened, and what were you trying to do? Add your name if you'd like us to know it's you."
          aria-label="Your feedback"
          value={text}
          onChange={(e) => edit(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
              e.preventDefault();
              void send();
            }
          }}
          disabled={sending}
        />
        <div className="fb-actions">
          <button type="button" className="btn btn-primary btn-sm" onClick={send} disabled={sending || !text.trim()}>
            {sending ? 'Sending…' : 'Send feedback'}
          </button>
          <p className={`small feedback-status ${status && !status.ok ? 'is-error' : 'muted'}`} role="status" aria-live="polite">
            {status?.text}
          </p>
          {text.length > FEEDBACK_MAX - 500 && (
            <span className="muted small feedback-count">
              {text.length} / {FEEDBACK_MAX}
            </span>
          )}
        </div>
      </div>

      <section className="fb-list" aria-label="All feedback">
        <div className="feedback-list-head">
          <div className="inv-group-name">All feedback{listing.state === 'ready' && ` (${listing.entries.length})`}</div>
          <button type="button" className="btn btn-quiet btn-sm btn-icon" onClick={refresh} disabled={listing.state === 'loading'} title="Refresh" aria-label="Refresh feedback">
            <RefreshCw size={13} />
          </button>
        </div>
        {listing.state === 'loading' && <p className="muted small">Loading…</p>}
        {listing.state === 'error' && <p className="small feedback-status is-error">{listing.error}</p>}
        {listing.state === 'ready' &&
          (listing.entries.length === 0 ? (
            <p className="muted small">Nothing yet. Be the first!</p>
          ) : (
            <ul className="feedback-entries">
              {listing.entries.map((f) => (
                <li key={f.id} className="feedback-entry">
                  <p className="feedback-body">{f.body}</p>
                  <time className="muted small" dateTime={new Date(f.createdAt).toISOString()} title={new Date(f.createdAt).toLocaleString()}>
                    {ago(f.createdAt)}
                  </time>
                </li>
              ))}
            </ul>
          ))}
      </section>
    </div>
  );
}
