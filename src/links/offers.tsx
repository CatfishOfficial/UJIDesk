import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { Link2 } from 'lucide-react';
import { fromSI, toSI, dimEq } from '../math/formula/units';
import { linkUnit, sameKind } from './units';
import { useFeed } from './feed';
import { useSourcesOf } from './links';
import type { Feed, Fill, Fills, Quantity } from './types';
import { asText, type Kind, type Thing, type ThingText } from './things';
import { linkFlowInto } from './fx';
import { lightUp } from './ans';
import { ansText, isOnce } from './linkedNames';
import { canBeTiny, fieldNumber } from './shown';
export { fieldNumber };
import { FIRST_BOX, setsFor, setWorks } from './sets';
import type { WindowType } from '../state/types';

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
  const partners = useSourcesOf(winId);
  const feeds = useFeed((s) => s.feeds);
  return useMemo(
    () => partners.flatMap((p) => (feeds[p] ? feeds[p].quantities.filter((q) => !q.via?.includes(winId)).map((q) => ({ ...q, from: p, title: feeds[p].title })) : [])),
    [partners, feeds, winId],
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
/** The windows this one gets values from. */
const PartnersContext = createContext<string[]>([]);

export function LinkOffers({ winId, children }: { winId: string; children: ReactNode }) {
  const offers = useLinkOffers(winId);
  const partners = useSourcesOf(winId);
  const feeds = useFeed((s) => s.feeds);
  const things = useMemo(() => partners.flatMap((p) => (feeds[p] ? thingsIn(feeds[p]).map((thing) => ({ thing, from: p, title: feeds[p].title })) : [])), [partners, feeds]);
  return (
    <OffersContext.Provider value={offers}>
      <ThingsContext.Provider value={things}>
        <PartnersContext.Provider value={partners}>{children}</PartnersContext.Provider>
      </ThingsContext.Provider>
    </OffersContext.Provider>
  );
}

/** Which boxes were filled from links, and how a box says it just was. The window keeps it (ProblemShell). */
export const FillContext = createContext<{
  fills: Fills;
  /** Its window remembers links, so a box in it can stay linked. */
  linkable: boolean;
  /** Links a box to what it was filled with, from then on (or to what was just dropped in it). */
  link: (name: string, fill?: Fill) => void;
  /** Stops following. The number stays. */
  unlink: (name: string) => void;
  /** A linked value changed: into the box, and the answer with it. */
  follow: (name: string, fill: Fill) => void;
  mark: (name: string, fill: Fill) => void;
  /** Whether the solver could use this line of math in that box. */
  reads: (name: string, text: string) => boolean;
}>({ fills: {}, linkable: false, link: () => undefined, unlink: () => undefined, follow: () => undefined, mark: () => undefined, reads: () => true });

export interface BoxKind {
  unit?: string | null;
  wants?: Kind;
  /** On a drawing, where a length is a plain number. */
  figure?: boolean;
}

/**
 * Where a box's value came from, and what that is now if it has changed there
 * since. It's over once the student types something else, unless the box is
 * linked: that lasts until it's unlinked. `lost` says why a linked box has
 * nothing to follow right now.
 */
export function useFill(name: string | undefined, current: string, box: BoxKind): { fill: Fill | null; now: Fill | null; lost?: string } {
  const { fills, reads } = useContext(FillContext);
  const offers = useContext(OffersContext);
  const things = useContext(ThingsContext);
  const partners = useContext(PartnersContext);
  const giver = useFeed((s) => (name && fills[name]?.live ? s.feeds[fills[name].from] : undefined));
  const f = name ? fills[name] : undefined;
  const unit = box.unit || null;
  if (!f || (!f.live && (f.text !== current.trim() || (f.unit ?? null) !== unit))) return { fill: null, now: null };
  const from = offers.filter((o) => !isOnce(o) && o.from === f.from && o.key === f.key && (f.fixed || o.label === f.label));
  const now = box.wants
    ? things.filter((t) => t.from === f.from).flatMap((t) => asText(t.thing, box.wants!, (text) => reads(name!, text))).find((t) => t.key === f.key && t.label === f.label)?.text
    : (box.figure ? figureOffers(from, unit === '°', '', 1) : offersFor(from, unit, '', 1))[0]?.text;
  // A solver between problems, or a name that can't be worked out right now, comes back by itself.
  const lost = !f.live || now !== undefined ? undefined : !giver || !partners.includes(f.from) ? `${f.name ?? f.label} isn’t linked any more, so this is the last value it had.` : from.length ? `${f.name ?? f.label} is a different kind of value now.` : giver.hidden?.some((q) => q.key === f.key) ? `${giver.title} doesn’t share ${f.name ?? f.label} any more.` : giver.empty ? undefined : `${f.name ?? f.label} has no value right now, so this is the last one it had.`;
  const changed = now !== undefined && (now !== f.text || (f.live && (now !== current.trim() || (f.unit ?? null) !== unit)));
  const { unit: _, ...rest } = f;
  return { fill: f, now: changed ? { ...rest, text: now, ...(unit ? { unit } : {}) } : null, ...(lost ? { lost } : {}) };
}
/** Only what it is now, for a box that can't stay linked. */
export const useNow = (name: string | undefined, current: string, box: BoxKind): Fill | null => useFill(name, current, box).now;

/** A full-precision number, short enough to read on a chip. */
const short = (text: string) => (/^-?\d*\.?\d+(?:e-?\d+)?$/.test(text) && text.length > 8 ? fieldNumber(Number(text)) : text);

/** "now 14": the only way a filled box ever changes is by clicking this. */
export function NowChip({ now, onPick }: { now: Fill; onPick: (now: Fill) => void }) {
  return (
    <button
      type="button"
      className="link-chip is-now"
      onMouseDown={(e) => e.preventDefault()}
      onClick={(e) => {
        onPick(now);
        linkFlowInto(e.currentTarget, now.from);
      }}
      title={`${now.label} changed since you filled this in. Click to use the new value.`}
    >
      <Link2 size={11} aria-hidden="true" />
      <span className="link-chip-name">now</span>
      <span>
        {short(now.text).replace(/-/g, '−')}
        {now.unit ? `${now.unit === '°' ? '' : ' '}${now.unit.replace('^2', '²')}` : ''}
      </span>
    </button>
  );
}

export interface ThingOffer extends ThingText {
  from: string;
  title: string;
}

/** The points (or whatever a box wants) that linked windows can put in it. The same point twice is offered once. */
export function useThingOffers(wants: Kind | undefined, name?: string, max = 4): ThingOffer[] {
  const things = useContext(ThingsContext);
  const { reads } = useContext(FillContext);
  return useMemo(() => {
    if (!wants) return [];
    const out: ThingOffer[] = [];
    for (const { thing, from, title } of things) for (const t of asText(thing, wants, (text) => !name || reads(name, text))) if (!out.some((o) => o.text === t.text)) out.push({ ...t, from, title });
    return out.slice(0, max);
  }, [things, wants, name, max, reads]);
}

/** The same chips as OfferChips, for things: "A (1, 2)". */
export function ThingChips({ items, onPick }: { items: ThingOffer[]; onPick: (item: ThingOffer) => void }) {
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
            onPick(i);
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

/** In a box, 1500000 is easier to read and to change than 1.5e6. Past that it's better short. */
const written = (text: string) => {
  const v = Number(text);
  if (!text.includes('e') || !Number.isInteger(v) || Math.abs(v) >= 1e10) return text;
  return String(v);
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
      if (ou && sameKind(o.unit, unit)) value = fromSI(toSI(o.value, ou), fu);
    }
    if (value === null || !Number.isFinite(value)) continue;
    // A zero (nothing typed yet, often) goes last.
    const rank = (fu && o.unit ? 0 : 2) + (o.symbol && label.includes(o.symbol) ? 0 : 1) + (value === 0 ? 4 : 0);
    out.push({ offer: o, text: written(isOnce(o) || o.exact ? ansText(value) : fieldNumber(value, canBeTiny(o.unit))), unit: o.unit && unit ? unit : undefined, rank });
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

/** What to remember about a chip that was put in a box. */
export const fillOf = (i: FieldOffer, unit?: string | null): Fill => ({ from: i.offer.from, key: i.offer.key, label: i.offer.label, text: i.text, ...(i.offer.symbol && i.offer.symbol !== i.offer.label ? { name: i.offer.symbol } : {}), ...(i.offer.fixed ? { fixed: true } : {}), ...(unit ? { unit } : {}), ...(isOnce(i.offer) ? { once: true } : {}) });
export const fillOfThing = (i: ThingOffer): Fill => ({ from: i.from, key: i.key, label: i.label, text: i.text });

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
            // The keyboard is still in the box it went into.
            if (isOnce(i.offer)) lightUp(document.activeElement);
            else linkFlowInto(e.currentTarget, i.offer.from);
          }}
          title={isOnce(i.offer) ? `The last answer in the linked ${i.offer.title}. Typing ans puts it in too.` : `${i.offer.label}, from ${i.offer.title}`}
        >
          <Link2 size={11} aria-hidden="true" />
          <span className="link-chip-name">{i.offer.symbol ?? i.offer.label}</span>
          <span>
            = {short(i.text).replace('-', '−')}
            {i.unit ? `${i.unit === '°' ? '' : ' '}${i.unit.replace('^2', '²')}` : ''}
          </span>
        </button>
      ))}
    </div>
  );
}

/** Tries a line of math in a box: it works, or something else is what's missing. */
export function canUse(solve: (i: Record<string, string>) => { ok: boolean; field?: string }, inputs: Record<string, string>, key: string, text: string): boolean {
  try {
    const r = solve({ ...inputs, [key]: text });
    return r.ok || (!!r.field && r.field !== key);
  } catch {
    return false;
  }
}

/**
 * Whole sets from linked windows, above the boxes: "Triangle from SOH CAH
 * TOA" fills them all at once, on the tab that's open. It's gone while the
 * boxes already say the same, and comes back when the source has changed.
 */
export function SetChips({ winId, type, inputs, empty, solved, solve, onFill }: { winId: string; type: WindowType; solved: Record<string, string> | null; inputs: Record<string, string>; empty: Record<string, string>; solve: (i: Record<string, string>) => { ok: boolean; field?: string }; onFill: (next: Record<string, string>) => void }) {
  const things = useContext(ThingsContext);
  // A window that was just opened hasn't picked a tab yet: it shows the first one.
  const tab = inputs.mode || empty.mode || '';
  const first = inputs[FIRST_BOX[type] ?? ''] ?? '';
  const items = useMemo(() => {
    const from = [...new Set(things.map((t) => t.from))];
    return from.flatMap((id) => {
      const own = things.filter((t) => t.from === id);
      return setsFor(type, own.map((t) => t.thing), inputs)
        .filter((s) => (!s.mode || s.mode === tab) && setWorks(solve, { ...empty, ...inputs, ...(tab ? { mode: tab } : {}) }, s))
        .map((s) => ({ ...s, from: id, title: own[0].title }));
    });
  }, [things, type, tab, first]); // eslint-disable-line react-hooks/exhaustive-deps
  // What it already shows isn't news either: the triangle it sent out, coming back from the next window.
  const feed = useFeed((s) => s.feeds[winId]);
  const own = useMemo(() => (feed && solved ? setsFor(type, thingsIn(feed), solved) : []).map((s) => JSON.stringify([s.mode, s.inputs])), [feed, solved, type]);
  const asSolved = !!solved && Object.keys(inputs).every((k) => (inputs[k] ?? '') === (solved[k] ?? ''));
  const news = items.filter((s) => !(asSolved && own.includes(JSON.stringify([s.mode, s.inputs]))) && Object.entries(s.inputs).some(([k, v]) => (inputs[k] ?? '').trim() !== v)).slice(0, 3);
  if (!news.length) return null;
  return (
    <div className="link-chips is-sets" role="group" aria-label="Fill the boxes from linked windows">
      {news.map((s) => (
        <button
          key={`${s.from}:${s.key}`}
          type="button"
          className="link-chip"
          onClick={(e) => {
            linkFlowInto(e.currentTarget, s.from);
            onFill({ ...empty, ...inputs, ...s.inputs });
          }}
          title={`Fill in the boxes with this, from ${s.title}`}
        >
          <Link2 size={11} aria-hidden="true" />
          <span className="link-chip-name">{s.say}</span>
          <span>from {s.title}</span>
        </button>
      ))}
    </div>
  );
}
