import { useEffect, useState } from 'react';

/*
 * The move to desk.uji.website: like the launch tip, along the bottom of the
 * screen, but bigger, and it stays until "Got it" is clicked (remembered on this
 * device). Much of what students make lives in the browser under the site's
 * address (even when signed in), so it won't follow the move on its own:
 * everyone gets the same warning to save what they want to keep. Never shown
 * on the new address itself.
 */

export const NEW_HOST = 'desk.uji.website';
const OLD_HOST = 'uji.cail.website';
/** December 7, 2026, local time (months count from 0). */
const MOVE_DAY = new Date(2026, 11, 7);
const KEY = 'uji.moveNotice';

function dismissed(): boolean {
  try {
    return localStorage.getItem(KEY) === 'seen';
  } catch {
    return false;
  }
}

export function MoveNotice() {
  const [show, setShow] = useState(false);
  const [leaving, setLeaving] = useState(false);

  useEffect(() => {
    if (window.location.hostname === NEW_HOST || dismissed()) return;
    // A beat after UJI opens, like the tips.
    const t = window.setTimeout(() => setShow(true), 1200);
    return () => window.clearTimeout(t);
  }, []);

  if (!show) return null;
  const moved = Date.now() >= MOVE_DAY.getTime();
  const gotIt = () => {
    try {
      localStorage.setItem(KEY, 'seen');
    } catch {
      // Blocked storage: it just shows again next time.
    }
    setLeaving(true);
    window.setTimeout(() => setShow(false), 400);
  };
  const site = (
    <a href={`https://${NEW_HOST}`} target="_blank" rel="noreferrer">
      {NEW_HOST}
    </a>
  );

  return (
    <section className={`move-notice ${leaving ? 'is-leaving' : ''}`} role="alertdialog" aria-labelledby="move-notice-title" aria-describedby="move-notice-body">
      <h2 id="move-notice-title">{moved ? `UJI has moved to ${NEW_HOST}` : 'UJI is moving on December 7'}</h2>
      <div id="move-notice-body">
        <p>
          {moved ? (
            <>
              {OLD_HOST} is now {site}.
            </>
          ) : (
            <>
              On Dec 7, {OLD_HOST} moves to {site}.
            </>
          )}{' '}
          A lot of what you make here is saved in this browser for this address only, so it won’t come with it.
        </p>
        <p>
          <strong>Save anything you want to keep {moved ? 'now' : 'before then'}</strong> (copy out your notes, code and work) so you don’t lose it.
        </p>
      </div>
      <div className="move-notice-actions">
        <button type="button" className="btn btn-primary btn-sm" onClick={gotIt}>
          Got it
        </button>
      </div>
    </section>
  );
}
