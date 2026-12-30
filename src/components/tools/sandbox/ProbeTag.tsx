/** A probe's readings, in a small tag that stays beside its body, with a graph of the last ten seconds if asked. */
import type { MouseEvent } from 'react';
import type { ProbeEl } from '../../../physics/sandbox/model';
import { CHANNELS, type ChannelKey } from '../../../physics/sandbox/probes';
import type { Reading } from '../../../physics/sandbox/session';
import { PROBE_READS } from '../../../links/sandboxFeed';
import { fmtN } from './draw';

export const PROBE_SHOWS: ChannelKey[] = PROBE_READS;
const SPAN = 10;
const W = 168;
const H = 56;
const channel = (k: ChannelKey) => CHANNELS.find((c) => c.key === k)!;
/** Dust round zero reads as 0. */
const tidy = (v: number) => fmtN(Math.abs(v) < 5e-3 ? 0 : v);

function Graph({ list, k, now }: { list: Reading[]; k: ChannelKey; now: number }) {
  const from = now - SPAN;
  const seen = list.filter((x) => x.t >= from);
  if (seen.length < 2) return <div className="sbx-graph-wait">Let time run to draw it.</div>;
  let lo = Math.min(...seen.map((x) => x.r[k]));
  let hi = Math.max(...seen.map((x) => x.r[k]));
  // A steady value is a flat line across the middle, not magnified dust.
  const least = Math.max(0.1, Math.abs(hi) * 0.02);
  if (hi - lo < least) {
    const mid = (hi + lo) / 2;
    lo = mid - least / 2;
    hi = mid + least / 2;
  }
  const every = Math.max(1, Math.floor(seen.length / W));
  const pts = seen.filter((_, i) => i % every === 0 || i === seen.length - 1).map((x) => `${(((x.t - from) / SPAN) * W).toFixed(1)},${(H - 3 - ((x.r[k] - lo) / (hi - lo)) * (H - 6)).toFixed(1)}`);
  const c = channel(k);
  return (
    <figure className="sbx-graph">
      <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} role="img" aria-label={`${c.label} over the last ${SPAN} seconds, from ${tidy(lo)} to ${tidy(hi)} ${c.unit}`}>
        {lo < 0 && hi > 0 && <line className="sbx-graph-zero" x1={0} x2={W} y1={H - 3 - (-lo / (hi - lo)) * (H - 6)} y2={H - 3 - (-lo / (hi - lo)) * (H - 6)} />}
        <polyline points={pts.join(' ')} />
      </svg>
      <figcaption>
        <span>
          {c.label}, {tidy(lo)} to {tidy(hi)} {c.unit}
        </span>
        <span>{SPAN} s</span>
      </figcaption>
    </figure>
  );
}

export function ProbeTag({ probe, name, x, y, r, list, now, selected, onOpen }: { probe: ProbeEl; name: string; x: number; y: number; r: Record<ChannelKey, number> | null; list: Reading[]; now: number; selected: boolean; onOpen: (at: MouseEvent<HTMLElement>) => void }) {
  return (
    <button type="button" className={`sbx-tag${selected ? ' is-on' : ''}`} style={{ transform: `translate(${x}px, ${y}px) translateY(-100%)` }} onClick={onOpen} onContextMenu={(e) => (e.preventDefault(), onOpen(e))} title="Choose what it reads">
      <span className="sbx-tag-name">{name}</span>
      {(probe.show ?? PROBE_SHOWS).map((k) => {
        const c = channel(k);
        return (
          <span key={k} className="sbx-tag-row">
            <span>{c.label}</span>
            <b>
              {r && (k !== 'a' || list.length) ? tidy(r[k]) : '–'} {c.unit}
            </b>
          </span>
        );
      })}
      {probe.graph && <Graph list={list} k={probe.graph} now={now} />}
    </button>
  );
}
