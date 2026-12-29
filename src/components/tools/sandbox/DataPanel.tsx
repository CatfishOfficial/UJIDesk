/**
 * Under the stage: what the probes read now, the photogates' times, and for a
 * starter, what the run measured beside what its solver works out.
 */
import { isBody, type ProbeEl, type Setup } from '../../../physics/sandbox/model';
import { CHANNELS, read, type ChannelKey, type GateHit } from '../../../physics/sandbox/probes';
import type { Check } from '../../../physics/sandbox/presets';
import type { Frame, SandboxWorld } from '../../../physics/sandbox/world';
import { fmtN } from './draw';
import { labelOf } from './kinds';

const SHOWN: ChannelKey[] = ['y', 'speed', 'vx', 'vy', 'a', 'KE', 'PE'];

export interface StarterTable {
  title: string;
  solver: string;
  checks: Check[];
  note?: string;
  /** Why there's no comparison (the setup was changed by hand, a law was edited). */
  off?: string;
  /** The solver said no, and why. */
  error?: string;
  busy?: boolean;
}

export function DataPanel({ setup, world, frame, gates, table, onSelect, selected }: { setup: Setup; world: SandboxWorld | null; frame: Frame | null; gates: GateHit[]; table: StarterTable | null; onSelect: (id: string) => void; selected: string | null }) {
  const probes = setup.els.filter((e): e is ProbeEl => e.kind === 'probe');
  const byId = new Map(setup.els.map((e) => [e.id, e]));
  const gateIds = setup.els.filter((e) => e.kind === 'gate').map((e) => e.id);
  const hits = gates.filter((g) => gateIds.includes(g.gate));
  return (
    <div className="sbx-data">
      {table && (
        <section className="sbx-panel sbx-checks" aria-label="Measured and the solver">
          <h3>
            {table.title} <span className="sbx-sub">beside {table.solver}</span>
          </h3>
          {table.off ? (
            <p className="sbx-hint">{table.off}</p>
          ) : table.error ? (
            <p className="sbx-hint">{table.solver} can't work this one out: {table.error}</p>
          ) : (
            <table>
              <thead>
                <tr>
                  <th />
                  <th>Measured</th>
                  <th>{table.solver}</th>
                </tr>
              </thead>
              <tbody>
                {table.checks.map((c) => (
                  <tr key={c.key} className={c.measuredText && c.measuredText === c.formulaText ? 'is-same' : ''}>
                    <th scope="row">
                      {c.label} <i>{c.symbol.replace(/_(\w+)/, '$1')}</i>
                    </th>
                    <td>{table.busy ? '…' : (c.measuredText ?? '–')}</td>
                    <td>{c.formulaText ?? '–'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {table.note && <p className="sbx-hint">{table.note}</p>}
        </section>
      )}

      <section className="sbx-panel sbx-probes" aria-label="Probes">
        <h3>Probes</h3>
        {!probes.length ? (
          <p className="sbx-hint">Put a probe on a body to read its height, speed and energy here.</p>
        ) : (
          <table>
            <thead>
              <tr>
                <th />
                {SHOWN.map((k) => {
                  const c = CHANNELS.find((x) => x.key === k)!;
                  return (
                    <th key={k} title={c.label}>
                      <i>{c.symbol}</i> <span className="sbx-unit">{c.unit}</span>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {probes.map((p) => {
                const r = world && frame ? read(world, frame, p) : null;
                const b = byId.get(p.body);
                return (
                  <tr key={p.id} className={p.id === selected ? 'is-selected' : ''} onClick={() => onSelect(p.id)}>
                    <th scope="row">{b && isBody(b) ? labelOf(b) : labelOf(p)}</th>
                    {SHOWN.map((k) => (
                      <td key={k}>{r ? fmtN(Math.abs(r[k]) < 1e-9 ? 0 : r[k]) : '–'}</td>
                    ))}
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </section>

      {gateIds.length > 0 && (
        <section className="sbx-panel sbx-gates" aria-label="Photogates">
          <h3>Photogates</h3>
          {!hits.length ? (
            <p className="sbx-hint">Nothing has passed through a gate yet.</p>
          ) : (
            <ol>
              {hits.slice(-8).map((g, i, all) => {
                const prev = i > 0 ? all[i - 1] : null;
                const b = byId.get(g.body);
                return (
                  <li key={`${g.gate}-${g.t}`}>
                    {labelOf({ id: g.gate, kind: 'gate' })}: {b ? labelOf(b) : g.body} at <b>{fmtN(g.t)} s</b>, going {fmtN(g.speed)} m/s
                    {prev && prev.body === g.body && prev.gate !== g.gate && <span className="sbx-sub"> · {fmtN(g.t - prev.t)} s after {labelOf({ id: prev.gate, kind: 'gate' })}</span>}
                  </li>
                );
              })}
            </ol>
          )}
        </section>
      )}
    </div>
  );
}
