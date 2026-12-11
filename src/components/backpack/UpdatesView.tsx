import { useEffect, useState } from 'react';
import { useWorkspace } from '../../state/store';
import { UPDATES, unseenUpdates, updateDate, type Update } from '../../data/updates';

/** How many updates show in full; the rest fold up under "Older updates". */
const OPEN = 4;

function Entry({ u, isNew }: { u: Update; isNew: boolean }) {
  return (
    <article className="update">
      <header className="update-head">
        <span className="update-date">{updateDate(u.date)}</span>
        <span className="update-title">{u.title}</span>
        {isNew && <span className="update-new">New</span>}
      </header>
      <ul className="about-list small">
        {u.items.map((t) => (
          <li key={t}>{t}</li>
        ))}
      </ul>
    </article>
  );
}

/** The backpack's What's new page: every update to UJI, newest first (data/updates.ts). */
export function UpdatesView() {
  // Noted before this visit marks everything seen, so the new ones keep their badge while the page is open.
  const [fresh] = useState(() => new Set(unseenUpdates(useWorkspace.getState().lastSeenUpdate).map((u) => u.id)));
  useEffect(() => useWorkspace.getState().markUpdatesSeen(), []);

  return (
    <div className="bag-view updates">
      <h3 className="bag-h3">What’s new</h3>
      {UPDATES.slice(0, OPEN).map((u) => (
        <Entry key={u.id} u={u} isNew={fresh.has(u.id)} />
      ))}
      {UPDATES.length > OPEN && (
        <details className="updates-older">
          <summary>Older updates</summary>
          {UPDATES.slice(OPEN).map((u) => (
            <Entry key={u.id} u={u} isNew={fresh.has(u.id)} />
          ))}
        </details>
      )}
    </div>
  );
}
