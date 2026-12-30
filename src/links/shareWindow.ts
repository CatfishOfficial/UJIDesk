import { useEffect, useRef } from 'react';
import { sameFeed, useFeed } from './feed';
import type { Quantity } from './types';
import type { Thing } from './things';

/** Shares a small tool's numbers (Timer, Ruler) with the windows it's linked to, for as long as it's open. */
export function useShare(winId: string, title: string, quantities: Quantity[], things: Thing[] = []) {
  const feed = { title, quantities, things, series: [] };
  const sent = useRef<typeof feed>();
  useEffect(() => {
    if (sameFeed(sent.current, feed)) return;
    sent.current = feed;
    useFeed.getState().publish(winId, feed);
  });
  useEffect(
    () => () => {
      sent.current = undefined;
      useFeed.getState().clear(winId);
    },
    [winId],
  );
}
