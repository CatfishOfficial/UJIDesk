import { useState } from 'react';
import { ChevronLeft, ChevronRight, Orbit, Pause, Play, Search, Table2 } from 'lucide-react';
import { useWindowData, useWorkspace } from '../state/store';
import { CATEGORY_LABEL, guessElement, type Element } from './elements';
import { atomFacts } from './bohr';
import { AtomCanvas } from './AtomCanvas';

/**
 * The atom viewer: one element as a Bohr model, electrons circling the
 * nucleus shell by shell. Only the element is saved; the motion is local.
 */

interface AtomData extends Record<string, unknown> {
  z: number;
}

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
  const facts = atomFacts(z)!;
  const [q, setQ] = useState('');
  const [paused, setPaused] = useState(false);
  const [miss, setMiss] = useState(false);
  const go = (next: number) => update({ z: Math.min(118, Math.max(1, next)) }, { record: false });
  // Jumps to the best match as you type: "c" is carbon, "ca" calcium, "11" sodium.
  const find = (raw: string) => {
    setQ(raw);
    const el = guessElement(raw);
    setMiss(!el && !!raw.trim());
    if (el) go(el.z);
  };
  const { el } = facts;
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
      {miss && (
        <p className="atom-miss" role="status">
          No element matches “{q}”.
        </p>
      )}
      <div className="atom-stage">
        <AtomCanvas z={z} paused={paused} />
        <button type="button" className="btn btn-quiet btn-sm btn-icon atom-pause" onClick={() => setPaused(!paused)} aria-label={paused ? 'Start the electrons moving' : 'Hold the electrons still'} aria-pressed={paused}>
          {paused ? <Play size={13} /> : <Pause size={13} />}
        </button>
      </div>
      <div className="atom-facts">
        <div className={`atom-name cat-${el.category}`}>
          <span className="atom-sym">{el.symbol}</span>
          <span>
            <b>{el.name}</b>
            <span className="muted small"> · {CATEGORY_LABEL[el.category]}</span>
          </span>
        </div>
        <dl>
          <dt>Nucleus</dt>
          <dd>
            <span className="atom-dot is-proton" aria-hidden="true" /> {facts.protons} proton{facts.protons === 1 ? '' : 's'} · <span className="atom-dot is-neutron" aria-hidden="true" /> {facts.neutrons} neutron{facts.neutrons === 1 ? '' : 's'}
            {!el.stable && <span className="muted small"> (longest-lived isotope)</span>}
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
          <dt>Outer shell</dt>
          <dd>
            <span className="atom-dot is-outer" aria-hidden="true" /> {facts.outer} electron{facts.outer === 1 ? '' : 's'}
            {facts.outer === 8 || (z === 2 && facts.outer === 2) ? <span className="muted small"> (full, so it hardly reacts)</span> : null}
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
