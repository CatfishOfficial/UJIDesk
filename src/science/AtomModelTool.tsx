import { useState } from 'react';
import { ChevronLeft, ChevronRight, Minus, Orbit, Pause, Play, Plus, Search, Table2 } from 'lucide-react';
import { useWindowData, useWorkspace } from '../state/store';
import { CATEGORY_LABEL, guessElement, type Element } from './elements';
import { commonCharge, ionFacts, valenceOf } from './bohr';
import { speciesLabel } from './electrons';
import { ionName } from './chem/names';
import { AtomCanvas } from './AtomCanvas';
import { ChemChips, useShareChem } from './ShareChem';
import { substance } from '../links/sets';

/**
 * The atom viewer: one element (or one of its ions) as a Bohr model,
 * electrons circling the nucleus shell by shell. The element and charge are
 * saved; the motion is local.
 */

interface AtomData extends Record<string, unknown> {
  z: number;
  /** 0 for the neutral atom; +1 for Na⁺, −1 for Cl⁻. */
  charge?: number;
}

const ELECTRON_NAMES = (n: number) => `${n} electron${n === 1 ? '' : 's'}`;
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

const SHELL_NAMES = ['K', 'L', 'M', 'N', 'O', 'P', 'Q'];

/** Sends an element to another science tool, reusing an open one. */
export function sendElement(type: 'electronConfig' | 'periodicTable', el: Element, near?: string) {
  const ws = useWorkspace.getState();
  const existing = Object.values(ws.windows).find((w) => w.type === type);
  if (type === 'electronConfig') {
    const form = ((existing?.data.inputs as Record<string, string> | undefined)?.form ?? 'long') as string;
    const data = { inputs: { el: el.symbol, charge: '', form }, autoSolve: true };
    if (existing) {
      ws.updateData(existing.id, data);
      ws.restore(existing.id);
    } else ws.openWindow('electronConfig', { data, near });
    return;
  }
  if (existing) {
    ws.updateData(existing.id, { selected: [el.z] });
    ws.restore(existing.id);
  } else ws.openWindow('periodicTable', { data: { selected: [el.z] }, near });
}

export function AtomModelTool({ winId }: { winId: string }) {
  const [data, update] = useWindowData<AtomData>(winId);
  const z = Math.min(118, Math.max(1, Math.round(Number(data.z) || 6)));
  const charge = Math.round(Number(data.charge) || 0);
  // A charge that can't be (H²⁺ has no electrons) falls back to the atom.
  const facts = ionFacts(z, charge) ?? ionFacts(z, 0)!;
  const usual = commonCharge(facts.el);
  const valence = valenceOf(facts.el);
  const setCharge = (c: number) => {
    if (ionFacts(z, c)) update({ charge: c });
  };
  const [q, setQ] = useState('');
  const [paused, setPaused] = useState(false);
  const [miss, setMiss] = useState(false);
  // A new element starts neutral.
  const go = (next: number) => update({ z: Math.min(118, Math.max(1, next)), charge: 0 }, { record: false });
  // Jumps to the best match as you type: "c" is carbon, "ca" calcium, "11" sodium.
  const find = (raw: string) => {
    setQ(raw);
    const el = guessElement(raw);
    setMiss(!el && !!raw.trim());
    if (el) go(el.z);
  };
  const { el } = facts;
  useShareChem(
    winId,
    'Atom model',
    [substance(el.symbol, el.mass, { charge: facts.charge || undefined })],
    [
      { key: 'Z', label: 'Protons', symbol: 'Z', value: facts.protons },
      { key: 'e', label: 'Electrons', value: facts.electrons },
      { key: 'N', label: 'Neutrons', symbol: 'N', value: facts.neutrons },
      ...(facts.charge ? [{ key: 'charge', label: 'Charge', value: facts.charge }] : []),
    ],
  );
  return (
    <div className="atom">
      <div className="atom-top">
        <button type="button" className="btn btn-quiet btn-sm btn-icon" onClick={() => go(z - 1)} disabled={z <= 1} aria-label="Previous element">
          <ChevronLeft size={15} />
        </button>
        <form
          className="inv-search atom-search"
          onSubmit={(e) => {
            e.preventDefault();
            if (!miss) setQ('');
          }}
        >
          <Search size={14} aria-hidden="true" />
          <input value={q} onChange={(e) => find(e.target.value)} onBlur={() => !miss && setQ('')} placeholder="Element: Na, sodium or 11" aria-label="Find an element by symbol, name or atomic number" spellCheck={false} />
        </form>
        <button type="button" className="btn btn-quiet btn-sm btn-icon" onClick={() => go(z + 1)} disabled={z >= 118} aria-label="Next element">
          <ChevronRight size={15} />
        </button>
      </div>
      <ChemChips winId={winId} type="atomModel" shows={{ z, charge: facts.charge }} onPick={update} />
      {miss && (
        <p className="atom-miss" role="status">
          No element matches “{q}”.
        </p>
      )}
      <div className="atom-stage">
        <AtomCanvas z={z} charge={facts.charge} paused={paused} />
        <button type="button" className="btn btn-quiet btn-sm btn-icon atom-pause" onClick={() => setPaused(!paused)} aria-label={paused ? 'Start the electrons moving' : 'Hold the electrons still'} title={paused ? 'Start the electrons moving' : 'Hold the electrons still'} aria-pressed={paused}>
          {paused ? <Play size={13} /> : <Pause size={13} />}
        </button>
      </div>
      <div className="atom-facts">
        <div className={`atom-name cat-${el.category}`}>
          <span className="atom-sym">{facts.label}</span>
          <span>
            <b>{facts.charge ? cap(ionName(el, facts.charge)) : el.name}</b>
            <span className="muted small"> · {CATEGORY_LABEL[el.category]}</span>
          </span>
        </div>
        <dl>
          <dt>Nucleus</dt>
          <dd>
            <span className="atom-dot is-proton" aria-hidden="true" /> {facts.protons} proton{facts.protons === 1 ? '' : 's'} · <span className="atom-dot is-neutron" aria-hidden="true" /> {facts.neutrons} neutron{facts.neutrons === 1 ? '' : 's'}
            {!el.stable && <span className="muted small"> (longest-lived isotope)</span>}
          </dd>
          <dt>Charge</dt>
          <dd className="atom-charge">
            <span className="atom-stepper" role="group" aria-label="Charge">
              <button type="button" className="btn btn-quiet btn-sm btn-icon" onClick={() => setCharge(charge - 1)} disabled={!ionFacts(z, charge - 1)} aria-label="Add an electron (charge down by 1)" title="Add an electron">
                <Minus size={12} />
              </button>
              <b className="atom-charge-value">{charge > 0 ? `+${charge}` : charge < 0 ? `−${-charge}` : '0'}</b>
              <button type="button" className="btn btn-quiet btn-sm btn-icon" onClick={() => setCharge(charge + 1)} disabled={!ionFacts(z, charge + 1)} aria-label="Take an electron away (charge up by 1)" title="Take an electron away">
                <Plus size={12} />
              </button>
            </span>
            <span className="muted small">
              {charge === 0
                ? 'neutral: as many electrons as protons'
                : `${charge > 0 ? 'lost' : 'gained'} ${ELECTRON_NAMES(Math.abs(charge))}${facts.likeNoble ? `, now arranged like ${facts.likeNoble.name.toLowerCase()}` : ''}`}
            </span>
            {usual !== null && usual !== 0 && usual !== charge ? (
              <button type="button" className="btn btn-sm atom-ion-btn" onClick={() => setCharge(usual)} title={`The ion ${el.name.toLowerCase()} usually forms`}>
                Usual ion: {speciesLabel(el, usual)}
              </button>
            ) : charge !== 0 ? (
              <button type="button" className="btn btn-sm atom-ion-btn" onClick={() => setCharge(0)}>
                Back to neutral
              </button>
            ) : null}
          </dd>
          <dt>Electrons</dt>
          <dd>
            {facts.electrons}, in shells{' '}
            {facts.shells.map((n, k) => (
              <span key={k} className={k === facts.shells.length - 1 ? 'atom-outer' : ''} title={`Shell ${k + 1} (${SHELL_NAMES[k]})`}>
                {k > 0 && ' · '}
                {n}
              </span>
            ))}
          </dd>
          <dt>Valence electrons</dt>
          <dd>
            <span className="atom-dot is-outer" aria-hidden="true" /> {valence.count}
            <span className="muted small"> {valence.note ?? 'in the outer shell: the ones that bond'}{charge ? ', as a neutral atom' : ''}</span>
          </dd>
          <dt>Outer shell</dt>
          <dd>
            {ELECTRON_NAMES(facts.outer)}
            {facts.outer === 8 || (facts.shells.length === 1 && facts.outer === 2) ? <span className="muted small"> (full{charge ? '' : ', so it hardly reacts'})</span> : null}
          </dd>
        </dl>
        <p className="atom-note muted small">The Bohr model is a simple picture: real electrons spread out in clouds called orbitals.{z >= 104 ? ' For an element this heavy, the shells are predicted.' : ''}</p>
        <div className="atom-actions">
          <button type="button" className="btn btn-sm" onClick={() => sendElement('electronConfig', el, winId)} title="Its electron configuration, with steps and orbital boxes">
            <Orbit size={13} /> Electron configuration
          </button>
          <button type="button" className="btn btn-sm" onClick={() => sendElement('periodicTable', el, winId)} title="Find it in the periodic table">
            <Table2 size={13} /> Periodic table
          </button>
        </div>
      </div>
    </div>
  );
}
