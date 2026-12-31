import { useEffect, useMemo, useState } from 'react';
import { Orbit, Table2 } from 'lucide-react';
import { useWindowData, useWorkspace } from '../state/store';
import { Seg } from '../components/tools/problem/fields';
import { analyze, type Analysis } from './chem/analyze';
import { subscript } from './chem/formula';
import { single } from './chem/vsepr';
import { howNamed } from './chem/nomenclature';
import { enOf } from './chem/atoms';
import { CovalentLewis, IonicLewis } from './bonding/LewisDiagram';
import { MoleculeCanvas } from './bonding/MoleculeCanvas';
import type { Element } from './elements';
import { ChemChips, useShareChem } from './ShareChem';
import { substance } from '../links/sets';

/**
 * Bonding: type a formula (H2O, NaCl) or some elements (Na, Cl) and see how
 * they bond. Ionic: the metal's electrons move to the nonmetal (a Lewis dot
 * diagram, before and after) and the charges set the formula. Covalent: the
 * Lewis structure, a 3D model, the shape and whether it's polar.
 */

export interface BondData extends Record<string, unknown> {
  input: string;
  /** A transition metal's charge, when it has several (iron +2 or +3). */
  charge?: number;
  dipoles?: boolean;
}

const EXAMPLES = ['H2O', 'CO2', 'NH3', 'CH4', 'C2H4', 'HCN', 'NaCl', 'MgCl2', 'Al2O3'];
const plus = (c: number) => (c > 0 ? `+${c}` : `−${-c}`);
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Opens (or reuses) a window, sending it data. */
function sendTo(type: 'atomModel' | 'periodicTable', data: Record<string, unknown>, near: string) {
  const ws = useWorkspace.getState();
  const existing = Object.values(ws.windows).find((w) => w.type === type);
  if (existing) {
    ws.updateData(existing.id, data, { record: false });
    ws.restore(existing.id);
  } else ws.openWindow(type, { data, near });
}

/** Sends elements (or a formula) to the bonding window, reusing an open one. */
export function sendToBonding(input: string, near?: string) {
  const ws = useWorkspace.getState();
  const existing = Object.values(ws.windows).find((w) => w.type === 'bonding');
  if (existing) {
    ws.updateData(existing.id, { input, charge: undefined });
    ws.restore(existing.id);
  } else ws.openWindow('bonding', { data: { input }, near });
}

export function BondingTool({ winId }: { winId: string }) {
  const [d, update] = useWindowData<BondData>(winId);
  const [draft, setDraft] = useState(d.input ?? '');
  // Follow the input when something else sets it (the periodic table's Bond button).
  useEffect(() => setDraft(d.input ?? ''), [d.input]);
  // Work it out once typing pauses: big formulas try many skeletons.
  useEffect(() => {
    if (draft === (d.input ?? '')) return;
    const t = window.setTimeout(() => update({ input: draft, charge: undefined }, { merge: `bond-${winId}` }), 450);
    return () => window.clearTimeout(t);
  }, [draft]);

  const a = useMemo(() => analyze(d.input ?? '', { charge: d.charge }), [d.input, d.charge]);
  // Picked elements: show the compound they most likely make, with the others as choices.
  const shown: Analysis = useMemo(() => (a.kind === 'elements' && a.guess ? analyze(a.guess, { charge: d.charge }) : a), [a, d.charge]);
  const go = (input: string) => {
    setDraft(input);
    update({ input, charge: undefined });
  };

  const found = shown.kind === 'ionic' || shown.kind === 'covalent' || shown.kind === 'facts' ? shown : null;
  useShareChem(winId, 'Bonding', found ? [substance(found.formula.text, found.mass)] : [], found ? [{ key: 'M', label: 'Molar mass', symbol: 'M', value: Number(found.mass.toFixed(2)), unit: 'g/mol' }] : []);

  const elements: Element[] = shown.kind === 'ionic' || shown.kind === 'covalent' || shown.kind === 'facts' ? shown.formula.parts.map((p) => p.el) : a.kind === 'elements' ? a.elements : [];

  return (
    <div className="bond">
      <form
        className="bond-form"
        onSubmit={(e) => {
          e.preventDefault();
          update({ input: draft, charge: undefined });
        }}
      >
        <input className="field field-math" value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="H2O, calcium phosphate, or C, H, O" aria-label="A formula, a name, or elements separated by commas" spellCheck={false} autoComplete="off" />
      </form>
      <ChemChips winId={winId} type="bonding" shows={{ input: d.input ?? '' }} onPick={(data) => go(String(data.input))} />

      {!(d.input ?? '').trim() ? (
        <div className="bond-empty">
          <p className="muted small">Type a formula or a name to see how its atoms bond, or pick elements in the periodic table and press Bond. Try one:</p>
          <div className="bond-chips">
            {EXAMPLES.map((x) => (
              <button key={x} type="button" className="chip-btn" onClick={() => go(x)}>
                {subscript(x)}
              </button>
            ))}
          </div>
          <div className="landing-pad bond-pad" aria-hidden="true">
            <span className="landing-pad-dots">
              <i />
              <i />
              <i />
            </span>
            <span className="hand">the molecule shows up here: dots, bonds, and a 3D model to spin</span>
          </div>
        </div>
      ) : (
        <>
          {a.kind === 'elements' && (
            <div className="bond-picks">
              <span className="muted small">
                {a.suggestions.length ? `Compounds of ${a.elements.map((e) => e.symbol).join(', ')}:` : a.guess ? '' : `${a.elements.map((e) => e.name).join(' and ')} don’t make a simple compound here.`}
              </span>
              <div className="bond-chips">
                {a.suggestions.slice(0, 8).map((s) => (
                  <button key={s.formula} type="button" className={`chip-btn ${a.guess === s.formula ? 'is-on' : ''}`} onClick={() => go(s.formula)} title={s.name}>
                    {subscript(s.formula)} <span className="muted">{s.name.split(' (')[0]}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
          {shown.kind === 'error' ? (
            <p className="bond-error" role="alert">
              {shown.message}
            </p>
          ) : shown.kind === 'elements' ? null : (
            <Result a={shown} winId={winId} charge={d.charge} dipoles={!!d.dipoles} onCharge={(c) => update({ charge: c })} onDipoles={(v) => update({ dipoles: v }, { record: false })} />
          )}
          {elements.length > 0 && (
            <div className="bond-actions">
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => {
                  const ion = shown.kind === 'ionic' ? shown.ionic : null;
                  sendTo('atomModel', { z: (ion?.cation ?? elements[0]).z, charge: ion?.cationCharge ?? 0 }, winId);
                }}
                title="See an atom (or ion) of it as a Bohr model"
              >
                <Orbit size={13} /> See the atoms
              </button>
              <button type="button" className="btn btn-sm" onClick={() => sendTo('periodicTable', { selected: elements.map((e) => e.z), q: '' }, winId)} title="Pick these elements in the periodic table">
                <Table2 size={13} /> Periodic table
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}

function Result({ a, winId, charge, dipoles, onCharge, onDipoles }: { a: Exclude<Analysis, { kind: 'elements' | 'error' }>; winId: string; charge?: number; dipoles: boolean; onCharge: (c: number) => void; onDipoles: (v: boolean) => void }) {
  void winId;
  const kind = a.kind === 'facts' ? a.bond : a.kind;
  const naming = howNamed(a.formula.text);
  return (
    <>
      <div className="bond-head">
        <div className="bond-formula">{a.pretty}</div>
        <div className="bond-head-text">
          <div className="bond-name">{a.name ? cap(a.name) : 'A compound'}</div>
          <div className="muted small">{a.mass.toFixed(2)} g/mol</div>
        </div>
        <span className={`bond-kind is-${kind}`}>{cap(kind)}</span>
      </div>

      {a.kind === 'ionic' && (
        <>
          <p className="bond-why small">
            A metal and a nonmetal{a.ionic.deltaEN !== null ? ` (electronegativities ${a.ionic.deltaEN.toFixed(2)} apart)` : ''}: the metal’s electrons move to the nonmetal, and the ions’ opposite charges hold them together.
          </p>
          {a.ionic.choices.length > 0 && (
            <div className="bond-charge">
              <span className="small">{a.ionic.cation.name}’s charge:</span>
              <Seg value={String(charge && a.ionic.choices.includes(charge) ? charge : a.ionic.cationCharge)} options={a.ionic.choices.map((c) => ({ id: String(c), label: plus(c) }))} onChange={(v) => onCharge(Number(v))} label={`${a.ionic.cation.name}'s charge`} className="seg-sm" />
            </div>
          )}
          <figure className="bond-figure">
            <IonicLewis r={a.ionic} label={`Lewis dot diagram: ${a.ionic.pretty}`} />
            <figcaption className="muted small">The colored dots are the electrons that moved.</figcaption>
          </figure>
          <ol className="bond-steps small">
            {a.ionic.steps.map((s, k) => (
              <li key={k}>{s}</li>
            ))}
          </ol>
        </>
      )}

      {a.kind === 'covalent' && <Covalent a={a} dipoles={dipoles} onDipoles={onDipoles} />}

      {a.kind === 'facts' && <p className="bond-why small">{a.why}</p>}
      {a.kind !== 'ionic' && naming.length > 0 && (
        <>
          <p className="bond-why small">
            <b>How the name works</b>
          </p>
          <ol className="bond-steps small">
            {naming.map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ol>
        </>
      )}

      <details className="bond-comp">
        <summary className="small">Composition by mass</summary>
        <table>
          <tbody>
            {a.composition.map((c) => (
              <tr key={c.el.symbol}>
                <td>{c.el.name}</td>
                <td className="muted">
                  {c.n} × {c.el.mass}
                </td>
                <td>{c.grams.toFixed(2)} g</td>
                <td>
                  <b>{c.percent.toFixed(1)}%</b>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </>
  );
}

function Covalent({ a, dipoles, onDipoles }: { a: Extract<Analysis, { kind: 'covalent' }>; dipoles: boolean; onDipoles: (v: boolean) => void }) {
  const { lewis, geometry, polarity } = a;
  const spread = lewis.bonds.reduce((m, b) => Math.max(m, Math.abs((enOf(lewis.atoms[b.a].el) ?? 0) - (enOf(lewis.atoms[b.b].el) ?? 0))), 0);
  return (
    <>
      <p className="bond-why small">Nonmetals share electrons in pairs (covalent bonds){spread >= 0.4 ? ', unequally where electronegativities differ' : ''}.</p>
      <div className="bond-panels">
        <figure className="bond-figure">
          <CovalentLewis lewis={lewis} label={`Lewis structure of ${a.pretty}`} />
          <figcaption className="muted small">
            Lewis structure · {lewis.electrons} valence electrons
          </figcaption>
        </figure>
        <figure className="bond-figure bond-3d">
          <MoleculeCanvas lewis={lewis} geometry={geometry} polarity={polarity} dipoles={dipoles} label={`3D model of ${a.pretty}: ${geometry.summary}`} />
          <figcaption className="muted small">
            <label className="bond-toggle">
              <input type="checkbox" role="switch" checked={dipoles} onChange={(e) => onDipoles(e.target.checked)} /> Show dipoles
            </label>{' '}
            · drag to turn
          </figcaption>
        </figure>
      </div>
      <dl className="bond-facts">
        <dt>Shape</dt>
        <dd>
          <b>{geometry.summary}</b>
          {geometry.shapes.length === 1 && geometry.shapes[0].angle && <span className="muted"> · {geometry.shapes[0].angle}</span>}
          {geometry.shapes.length === 1 && geometry.shapes[0].lonePairs > 0 && (
            <div className="muted small">
              {geometry.shapes[0].bonded} bonds and {single(lewis, geometry.shapes[0].atom) ? '1 lone electron' : `${geometry.shapes[0].lonePairs} lone pair${geometry.shapes[0].lonePairs === 1 ? '' : 's'}`} on {lewis.atoms[geometry.shapes[0].atom].el.symbol}: the electrons are arranged {geometry.shapes[0].electronGeometry}, the atoms {geometry.shapes[0].name}.
            </div>
          )}
        </dd>
        <dt>Polarity</dt>
        <dd>
          <span className={`bond-polar ${polarity.polar ? 'is-polar' : ''}`}>{polarity.polar ? 'Polar' : 'Nonpolar'}</span> <span className="small">{polarity.reason}</span>
        </dd>
      </dl>
      {lewis.notes.length > 0 && (
        <ul className="bond-notes small">
          {lewis.notes.map((n) => (
            <li key={n}>{n}</li>
          ))}
        </ul>
      )}
    </>
  );
}
