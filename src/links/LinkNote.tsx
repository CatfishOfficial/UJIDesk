import { Link2 } from 'lucide-react';
import type { GraphEquation } from '../components/tools/bridge';
import { TOOLS } from '../data/tools';
import { useWorkspace } from '../state/store';
import { useFeed } from './feed';
import { useSourcesOf } from './links';
import { drawsOnGraph } from './ports';
import { canDraw } from './sync';

/**
 * One quiet line in a graph's list when it's linked to a tool that has drawn
 * nothing, so an empty graph never looks broken. Gone once anything is drawn.
 */
export function LinkNote({ winId, rows }: { winId: string; rows: GraphEquation[] }) {
  const partners = useSourcesOf(winId);
  const windows = useWorkspace((s) => s.windows);
  const feeds = useFeed((s) => s.feeds);
  const quiet = partners.find((p) => windows[p] && drawsOnGraph(windows[p].type) && !rows.some((e) => e.link?.from === p) && !(feeds[p] && (canDraw(feeds[p]) || feeds[p].series.length)));
  if (!quiet) return null;
  const feed = feeds[quiet];
  const name = feed?.title ?? TOOLS[windows[quiet].type].title;
  const waiting = !feed || feed.empty;
  const text = windows[quiet].type === 'simulation' ? 'Linked to the Physics Sandbox. Put a probe on something there, and how it moves shows up here.' : waiting ? `Linked to ${name}. Solve something there and it shows up here.` : feed.quantities.length ? `Nothing to draw from this ${name} answer, but you can use its letters here.` : `Nothing to draw from this ${name} answer.`;
  return (
    <p className="gp-link-note" role="status">
      <Link2 size={13} aria-hidden="true" />
      {text}
    </p>
  );
}
