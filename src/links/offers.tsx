import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { Link2 } from 'lucide-react';
import { fromSI, toSI, dimEq } from '../math/formula/units';
import { linkUnit } from './units';
import { useFeed } from './feed';
import { useLinksOf } from './links';
import type { Feed, Quantity } from './types';
import { asText, type Kind, type Thing, type ThingText } from './things';
import { linkFlowInto } from './fx';

/**
 * Values linked windows offer to this one's fields: "v₀ = 12 m/s from
 * Kinematics". A field shows the ones that fit it (same kind of quantity)
 * while it has focus; one click fills it in, in the field's own unit.
 */
export interface Offer extends Quantity {
  from: string;
  title: string;
}

const OffersContext = createContext<Offer[]>([]);

/** Every value the windows linked to this one share right now. */
export function useLinkOffers(winId: string): Offer[] {
  const partners = useLinksOf(winId);
  const feeds = useFeed((s) => s.feeds);
  return useMemo(
    () => partners.flatMap((p) => (feeds[p] ? feeds[p].quantities.map((q) => ({ ...q, from: p, title: feeds[p].title })) : [])),
    [partners, feeds],
  );
}

/** Everything in a feed that isn't one number. Points marked on its curve count too. */
export function thingsIn(feed: Pick<Feed, 'things' | 'graph'>): Thing[] {
  const marked = feed.graph?.points?.filter((p) => p.every(Number.isFinite)) ?? [];
  return [...(feed.things ?? []), ...(marked.length ? [{ kind: 'points' as const, key: 'marked', label: 'Marked on its graph', at: marked }] : [])];
}

interface ThingFrom {
  thing: Thing;
  from: string;
  title: string;
}
const ThingsContext = createContext<ThingFrom[]>([]);

export function LinkOffers({ winId, children }: { winId: string; children: ReactNode }) {
  const offers = useLinkOffers(winId);
  const partners = useLinksOf(winId);
  const feeds = useFeed((s) => s.feeds);
  const things = useMemo(() => partners.flatMap((p) => (feeds[p] ? thingsIn(feeds[p]).map((thing) => ({ thing, from: p, title: feeds[p].title })) : [])), [partners, feeds]);
  return (
    <OffersContext.Provider value={offers}>
      <ThingsContext.Provider value={things}>{children}</ThingsContext.Provider>
    </OffersContext.Provider>
  );
}

export interface ThingOffer extends ThingText {
  from: string;
  title: string;
}

/** The points (or whatever a box wants) that linked windows can put in it. The same point twice is offered once. */
export function useThingOffers(wants: Kind | undefined, max = 4): ThingOffer[] {
  const things = useContext(ThingsContext);
  return useMemo(() => {
    if (!wants) return [];
    const out: ThingOffer[] = [];
    for (const { thing, from, title } of things) for (const t of asText(thing, wants)) if (!out.some((o) => o.text === t.text)) out.push({ ...t, from, title });
    return out.slice(0, max);
  }, [things, wants, max]);
}

/** The same chips as OfferChips, for things: "A (1, 2)". */
export function ThingChips({ items, onPick }: { items: ThingOffer[]; onPick: (text: string) => void }) {
  if (!items.length) return null;
  return (
    <div className="link-chips" role="group" aria-label="From linked windows">
      {items.map((i) => (
        <button
          key={`${i.from}:${i.key}`}
          type="button"
          className="link-chip"
          onMouseDown={(e) => e.preventDefault()}
          onClick={(e) => {
            onPick(i.text);
            linkFlowInto(e.currentTarget, i.from);
          }}
          title={`${i.label}, from ${i.title}`}
        >
          <Link2 size={11} aria-hidden="true" />
          <span>{i.say}</span>
        </button>
      ))}
    </div>
  );
}

export const useOffers = () => useContext(OffersContext);

export interface FieldOffer {
  offer: Offer;
  /** The number to put in the field, in the field's unit. */
  text: string;
  /** The unit it's shown in, if any. */
  unit?: string;
}

/** A percent is a plain number too: 25% is 0.25 anywhere that isn't asking for a percent. */
const percent = (unit: string | null | undefined) => unit === '%';

/** Four significant figures, no float dust, a plain minus a field can read. */
export const fieldNumber = (n: number) => {
  const r = Math.abs(n) < 1e-12 ? 0 : Number(n.toPrecision(4));
  return Math.abs(r) >= 1e6 || (Math.abs(r) < 1e-4 && r !== 0) ? r.toExponential(3).replace('e+', 'e') : String(r);
};

/**
 * The offers that fit a field. With a unit, only quantities of the same kind
 * (converted to that unit) and plain numbers; without one, plain numbers only.
 * The same kind of quantity comes first, then ones whose symbol is in the
 * field's label: volts go before a volume in a box for volts, both called V.
 */
export function offersFor(offers: Offer[], unit: string | null, label: string, max = 4): FieldOffer[] {
  const fu = unit ? linkUnit(unit) : null;
  const out: (FieldOffer & { rank: number })[] = [];
  for (const o of offers) {
    let value: number | null = null;
    if (percent(o.unit)) value = percent(unit) ? o.value : o.value / 100;
    else if (!o.unit) value = percent(unit) && o.dim === 'fraction' ? o.value * 100 : o.value;
    else if (fu) {
      const ou = linkUnit(o.unit);
      if (ou && dimEq(ou.dim, fu.dim) && !!ou.angle === !!fu.angle) value = fromSI(toSI(o.value, ou), fu);
    }
    if (value === null || !Number.isFinite(value)) continue;
    // A zero (nothing typed yet, often) goes last.
    const rank = (fu && o.unit ? 0 : 2) + (o.symbol && label.includes(o.symbol) ? 0 : 1) + (value === 0 ? 4 : 0);
    out.push({ offer: o, text: fieldNumber(value), unit: o.unit && unit ? unit : undefined, rank });
  }
  return out.sort((a, b) => a.rank - b.rank).slice(0, max);
}

const LENGTH = linkUnit('m')!;

/**
 * Offers for a value typed on a figure (a shape's side, a triangle's angle).
 * Angle boxes take angles in degrees. Length boxes have no unit of their own
 * (the shape's unit is picked separately), so they take plain numbers and
 * lengths as they're given ("12 m" offers 12).
 */
export function figureOffers(offers: Offer[], angle: boolean, label: string, max = 4): FieldOffer[] {
  if (angle) return offersFor(offers, '°', label, max);
  const plain = offers.map((o) => {
    const u = o.unit ? linkUnit(o.unit) : null;
    return u && !u.angle && dimEq(u.dim, LENGTH.dim) ? { ...o, unit: undefined, label: `${o.label} (${o.unit})` } : o;
  });
  return offersFor(plain, null, label, max);
}

export function OfferChips({ items, onPick }: { items: FieldOffer[]; onPick: (text: string, item: FieldOffer) => void }) {
  if (!items.length) return null;
  return (
    <div className="link-chips" role="group" aria-label="Values from linked windows">
      {items.map((i) => (
        <button
          key={`${i.offer.from}:${i.offer.key}`}
          type="button"
          className="link-chip"
          // Keep focus in the field, so the chips stay put after a click.
          onMouseDown={(e) => e.preventDefault()}
          onClick={(e) => {
            onPick(i.text, i);
            linkFlowInto(e.currentTarget, i.offer.from);
          }}
          title={`${i.offer.label}, from ${i.offer.title}`}
        >
          <Link2 size={11} aria-hidden="true" />
          <span className="link-chip-name">{i.offer.symbol ?? i.offer.label}</span>
          <span>
            = {i.text.replace('-', '−')}
            {i.unit ? `${i.unit === '°' ? '' : ' '}${i.unit.replace('^2', '²')}` : ''}
          </span>
        </button>
      ))}
    </div>
  );
}
