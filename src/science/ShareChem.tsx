import { useEffect, useMemo } from 'react';
import { Link2 } from 'lucide-react';
import { useFeed } from '../links/feed';
import { linkFlowInto } from '../links/fx';
import { useSourcesOf } from '../links/links';
import type { Thing } from '../links/things';
import type { Quantity } from '../links/types';
import { chemOffers, type ChemWindow } from './share';

/** Shares what a chemistry window shows with the windows linked to it, for as long as it's open. */
export function useShareChem(winId: string, title: string, things: Thing[], quantities: Quantity[]) {
  const what = JSON.stringify([things, quantities]);
  useEffect(() => {
    const [t, q] = JSON.parse(what) as [Thing[], Quantity[]];
    useFeed.getState().publish(winId, { title, things: t, quantities: q, series: [] });
  }, [winId, title, what]);
  useEffect(() => () => useFeed.getState().clear(winId), [winId]);
}

/** "Fe from Electron configuration": what linked windows could show here. It never changes by itself, only with a click. */
export function ChemChips({ winId, type, shows, onPick }: { winId: string; type: ChemWindow; /** What it shows now, by the same names as an offer's data. */ shows: Record<string, unknown>; onPick: (data: Record<string, unknown>) => void }) {
  const partners = useSourcesOf(winId);
  const feeds = useFeed((s) => s.feeds);
  const items = useMemo(() => {
    const all = partners.flatMap((p) => (feeds[p] ? chemOffers(type, feeds[p].things ?? []).map((o) => ({ ...o, from: p, title: feeds[p].title })) : []));
    return all.filter((o, i) => all.findIndex((x) => x.say === o.say) === i);
  }, [partners, feeds, type]);
  const news = items.filter((o) => !Object.entries(o.data).every(([k, v]) => k === 'highlight' || JSON.stringify(v ?? null) === JSON.stringify(shows[k] ?? null))).slice(0, 4);
  if (!news.length) return null;
  return (
    <div className="link-chips is-sets is-chem" role="group" aria-label="From linked windows">
      {news.map((o) => (
        <button
          key={`${o.from}:${o.key}`}
          type="button"
          className="link-chip"
          onClick={(e) => {
            linkFlowInto(e.currentTarget, o.from);
            onPick(o.data);
          }}
          title={`Show ${o.say}, from ${o.title}`}
        >
          <Link2 size={11} aria-hidden="true" />
          <span className="link-chip-name">{o.say}</span>
          <span>from {o.title}</span>
        </button>
      ))}
    </div>
  );
}
