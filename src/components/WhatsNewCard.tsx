import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { useWorkspace } from '../state/store';
import { useUI } from '../state/ui';
import { LATEST_UPDATE, launchNotice, unseenUpdates, updateDate } from '../data/updates';

/**
 * The first visit after an update: a small card along the bottom of the screen
 * with what's new, in place of that visit's tip (launchNotice decides). It stays
 * until it's closed or the backpack's What's new page is opened, and once seen
 * anywhere (here, that page, another tab, another device) it goes away.
 */
export function WhatsNewCard() {
  // Read before App's first-visit effect runs, as LaunchTip does.
  const [unseen] = useState(() => {
    const ws = useWorkspace.getState();
    return launchNotice(ws) === 'whatsNew' ? unseenUpdates(ws.lastSeenUpdate) : [];
  });
  const seen = useWorkspace((s) => s.lastSeenUpdate === LATEST_UPDATE);
  const [phase, setPhase] = useState<'waiting' | 'shown' | 'leaving' | 'gone'>('waiting');

  useEffect(() => {
    if (!unseen.length) return;
    const t = window.setTimeout(() => setPhase((p) => (p === 'waiting' ? 'shown' : p)), 1200);
    return () => window.clearTimeout(t);
  }, [unseen]);

  useEffect(() => {
    if (seen && unseen.length) setPhase((p) => (p === 'gone' ? p : 'leaving'));
  }, [seen, unseen]);

  useEffect(() => {
    if (phase !== 'leaving') return;
    const t = window.setTimeout(() => setPhase('gone'), 400);
    return () => window.clearTimeout(t);
  }, [phase]);

  if (!unseen.length || phase === 'waiting' || phase === 'gone') return null;
  const latest = unseen[0];
  const more = unseen.length - 1;
  return (
    <section className={`whats-new ${phase === 'leaving' ? 'is-leaving' : ''}`} aria-label="What’s new in UJI">
      <div className="whats-new-head">
        <span className="whats-new-kicker">New in UJI · {updateDate(latest.date)}</span>
        <button type="button" className="launch-tip-x" onClick={() => useWorkspace.getState().markUpdatesSeen()} aria-label="Hide what’s new">
          <X size={12} />
        </button>
      </div>
      <strong className="whats-new-title">{latest.title}</strong>
      <ul className="whats-new-items">
        {latest.items.slice(0, 3).map((t) => (
          <li key={t}>{t}</li>
        ))}
      </ul>
      <div className="whats-new-foot">
        {more > 0 && (
          <span className="muted small">
            +{more} more update{more === 1 ? '' : 's'} since you were last here
          </span>
        )}
        {/* The page marks everything seen once it has noted what was new. */}
        <button type="button" className="btn btn-sm btn-primary" onClick={() => useUI.getState().setBackpack(true, 'updates')}>
          See what’s new
        </button>
      </div>
    </section>
  );
}
