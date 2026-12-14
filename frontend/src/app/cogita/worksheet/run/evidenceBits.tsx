/**
 * 2026-12-13 (X1–X4, documentation/cogita-workspaces/DECISIONS.md) — BELEGE IM ARBEITSRAUM, für Heft, Aufgabe und Ergebnis:
 * <code>
 *   StatusLine        Erkenntnisstand (Hypothese … Schluss), Sicherheit, ± Unsicherheit eines Befunds
 *   ProvenanceChain   worauf ein Befund beruht, als Kette zum Aufklappen (Befunde, Material, Aufgaben, Stellen, Quellen); Widersprüche
 *   CriteriaResults   die Kriterien eines Teils nach dem Erledigen: je erfüllt / nicht, mit Rückmeldung, bestanden oder nicht
 *   AssemblyBoard     das Ergebnis zusammenstellen: Karten (nur geprüfte Befunde, offenes Material) antippen → in einen Abschnitt,
 *                     ↑ ↓ × zum Ordnen — fürs Telefon ohne Ziehen; jede Änderung geht sofort in die Stelle
 * </code>
 */

import { fmtNumber, useT, type T } from '../../../core/i18n';
import { statusOf, type Finding, type Workspace } from '../../workspace/workspace';
import { assemblySections, type FromRef } from '../../workspace/workspaceGraph';
import {
  conflictsOf, fits, moveCard, placeCard, poolCards, provenanceTree, removeCard, type Assembly, type CriteriaResult, type ProvNode
} from '../../workspace/workspaceEvidence';
import type { WorkspacePlan } from '../../workspace/workspacePlan';
import { verifiedValue, type WorkspaceState } from '../../workspace/workspaceState';
import { taskName, ValueText } from './bits';
import { WsMarkup } from './LabBits';

/** Wie ein Verweis der Herkunft heisst. */
function refName(t: T, ws: Workspace, plan: WorkspacePlan, r: FromRef): string {
  switch (r.kind) {
    case 'finding': return ws.findings.find((f) => f.id === r.id)?.name ?? r.id;
    case 'resource': return ws.resources.find((x) => x.id === r.id)?.name || r.id;
    case 'task': return taskName(t, plan, r.id);
    case 'method': return ws.methods.find((m) => m.id === r.id)?.name ?? r.id;
    case 'passage': return r.locator === '' ? r.work : t('cogitaWorkspace.evidence.passage', { work: r.work, locator: r.locator });
    case 'source': return r.ref;
    default: return r.id;
  }
}

/** Stand, Sicherheit, Unsicherheit — nichts, wenn nichts gesetzt ist. */
export function StatusLine({ finding }: { finding: Finding }) {
  const t = useT();
  const st = statusOf(finding.status);
  const c = finding.confidence;
  if (st === null && c === undefined && finding.uncertainty === undefined) return null;
  return (
    <span className="wsp-status-line" data-wsp-status={st ?? undefined}>
      {st !== null && <span className={`wsp-chip is-status-${st}`}>{t(`cogitaWorkspace.status.${st}`)}</span>}
      {finding.uncertainty !== undefined && <span className="wsp-chip" data-wsp-uncertainty="">{t('cogitaWorkspace.evidence.uncertainty', { value: fmtNumber(finding.uncertainty, { maximumFractionDigits: 6 }, t.lang), unit: finding.unit ?? '' })}</span>}
      {c !== undefined && <span className="wsp-chip is-confidence" data-wsp-confidence="">{typeof c === 'number' ? t('cogitaWorkspace.confidence.share', { n: fmtNumber(Math.round(c * 100), {}, t.lang) }) : t(`cogitaWorkspace.confidence.${c}`)}</span>}
    </span>
  );
}

function ChainNodes({ nodes, plan, state, onOpenTask }: { nodes: readonly ProvNode[]; plan: WorkspacePlan; state: WorkspaceState; onOpenTask: (task: string) => void }) {
  const t = useT();
  const ws = plan.ws;
  return (
    <ul className="wsp-chain">
      {nodes.map((n, i) => {
        const r = n.ref;
        const v = r.kind === 'finding' ? verifiedValue(plan, state, r.id) : null;
        return (
          <li key={i} data-wsp-from={r.kind}>
            <span className="wsp-kind">{t(`cogitaWorkspace.evidence.kind.${r.kind === 'unknown' ? 'source' : r.kind}`)}</span>{' '}
            {r.kind === 'task'
              ? <button type="button" className="wk-link-btn" onClick={() => onOpenTask(r.id)}>{refName(t, ws, plan, r)}</button>
              : <span>{refName(t, ws, plan, r)}</span>}
            {v !== null && <> · <ValueText value={v.value} /></>}
            {n.note !== undefined && <span className="cg-muted"> — {n.note}</span>}
            {n.loop === true && <span className="cg-muted"> {t('cogitaWorkspace.evidence.loop')}</span>}
            {n.children.length > 0 && <ChainNodes nodes={n.children} plan={plan} state={state} onOpenTask={onOpenTask} />}
          </li>
        );
      })}
    </ul>
  );
}

/** Worauf ein Befund beruht — eine Kette, die man bis zu den Quellen aufklappt; dazu, was ihm widerspricht. */
export function ProvenanceChain({ finding, plan, state, onOpenTask }: { finding: Finding; plan: WorkspacePlan; state: WorkspaceState; onOpenTask: (task: string) => void }) {
  const t = useT();
  const nodes = provenanceTree(plan.ws, finding.id);
  const against = conflictsOf(plan.ws, finding.id);
  if (nodes.length === 0 && against.length === 0) return null;
  return (
    <div className="wsp-provenance" data-wsp-provenance={nodes.length} data-wsp-conflicts={against.length || undefined}>
      {nodes.length > 0 && (
        <details>
          <summary>{t('cogitaWorkspace.evidence.from', { count: nodes.length })}</summary>
          <ChainNodes nodes={nodes} plan={plan} state={state} onOpenTask={onOpenTask} />
        </details>
      )}
      {against.length > 0 && (
        <p className="wsp-conflict">{t('cogitaWorkspace.evidence.conflicts', { list: against.map((id) => plan.ws.findings.find((f) => f.id === id)?.name ?? id).join(', ') })}</p>
      )}
    </div>
  );
}

/** Die Kriterien eines Teils — erst nach dem Erledigen (vorher verraten sie die Lösung). */
export function CriteriaResults({ result, ws }: { result: CriteriaResult | null; ws?: Workspace }) {
  const t = useT();
  if (result === null || !result.evaluated) return null;
  return (
    <section className="wsp-criteria" data-wsp-criteria={result.owner} data-wsp-criteria-passed={result.passed}>
      <h4>{t('cogitaWorkspace.criteria.title')}</h4>
      <p className={`wsp-chip is-${result.passed ? 'right' : 'partly'}`} role="status">
        {result.passed ? t('cogitaWorkspace.criteria.passed') : t('cogitaWorkspace.criteria.failed')} · {t('cogitaWorkspace.criteria.score', { met: result.met, count: result.results.length })}
      </p>
      <ul>
        {result.results.map((r) => (
          <li key={r.id} className={r.met ? 'is-met' : 'is-unmet'} data-wsp-criterion={r.id} data-wsp-met={r.met}>
            <span aria-hidden="true">{r.met ? '✓' : '○'}</span> <strong>{r.name}</strong>
            {r.required && <span className="cg-muted"> · {t('cogitaWorkspace.criteria.required')}</span>}
            <span className="cg-muted"> — {r.met ? t('cogitaWorkspace.criteria.met') : t('cogitaWorkspace.criteria.unmet')}</span>
            {r.feedback !== undefined && <WsMarkup text={r.feedback} {...(ws === undefined ? {} : { ws })} />}
          </li>
        ))}
      </ul>
    </section>
  );
}

/**
 * DAS ERGEBNIS ZUSAMMENSTELLEN. Oben die Abschnitte mit ihren Karten (↑ ↓ ×), darunter die Karten zur Wahl: eine geprüfte Karte
 * antippen legt sie in den Abschnitt (gibt es mehrere passende, je ein Knopf). Noch nicht geprüfte Befunde stehen grau da.
 */
export function AssemblyBoard({ plan, state, assembly, readOnly, ignoreLocks, onChange }: {
  plan: WorkspacePlan; state: WorkspaceState; assembly: Assembly; readOnly: boolean; ignoreLocks: boolean; onChange: (a: Assembly) => void;
}) {
  const t = useT();
  const ws = plan.ws;
  const sections = assemblySections(ws);
  const placed = new Set([...assembly.values()].flat());
  const cards = poolCards(plan, state, ignoreLocks).filter((c) => !placed.has(c.id));
  const cardName = (id: string) => ws.findings.find((f) => f.id === id)?.name ?? ws.resources.find((r) => r.id === id)?.name ?? id;
  const CardBody = ({ id }: { id: string }) => {
    const f = ws.findings.find((x) => x.id === id);
    const v = f === undefined ? null : verifiedValue(plan, state, id);
    return (
      <span className="wsp-card-body">
        <strong>{cardName(id)}</strong>
        {f !== undefined && <StatusLine finding={f} />}
        {v !== null && <ValueText value={v.value} />}
        {f === undefined && <span className="wsp-kind">{t('cogitaWorkspace.evidence.kind.resource')}</span>}
      </span>
    );
  };
  return (
    <section className="wsp-assembly" data-wsp-assembly={sections.length}>
      <h4>{t('cogitaWorkspace.assembly.title')}</h4>
      <p className="cg-muted">{t('cogitaWorkspace.assembly.lede')}</p>
      {sections.map((s) => {
        const ids = assembly.get(s.id) ?? [];
        return (
          <div key={s.id} className="wsp-section" data-wsp-section={s.id} data-wsp-section-count={ids.length}>
            <h5>{s.title || t('cogitaWorkspace.assembly.main')}{s.min !== undefined && s.min > 0 && <span className="cg-muted"> · {t('cogitaWorkspace.assembly.min', { n: ids.length, min: s.min })}</span>}</h5>
            {s.text !== undefined && <WsMarkup text={s.text} ws={ws} />}
            {ids.length === 0 ? <p className="cg-muted">{t('cogitaWorkspace.assembly.empty')}</p> : (
              <ol className="wsp-cards">
                {ids.map((id, i) => (
                  <li key={id} className="wsp-card is-placed" data-wsp-placed={id}>
                    <CardBody id={id} />
                    {!readOnly && (
                      <span className="wsp-card-tools">
                        <button type="button" className="wsp-tool" disabled={i === 0 && sections[0]?.id === s.id} onClick={() => onChange(moveCard(assembly, id, -1))} aria-label={t('cogitaWorkspace.assembly.up', { name: cardName(id) })} data-wsp-up={id}>↑</button>
                        <button type="button" className="wsp-tool" disabled={i === ids.length - 1 && sections[sections.length - 1]?.id === s.id} onClick={() => onChange(moveCard(assembly, id, 1))} aria-label={t('cogitaWorkspace.assembly.down', { name: cardName(id) })} data-wsp-down={id}>↓</button>
                        <button type="button" className="wsp-tool" onClick={() => onChange(removeCard(assembly, id))} aria-label={t('cogitaWorkspace.assembly.remove', { name: cardName(id) })} data-wsp-remove={id}>×</button>
                      </span>
                    )}
                  </li>
                ))}
              </ol>
            )}
          </div>
        );
      })}
      {!readOnly && (
        <div className="wsp-pool" data-wsp-pool={cards.length}>
          <h5>{t('cogitaWorkspace.assembly.pool')}</h5>
          {cards.length === 0 && <p className="cg-muted">{t('cogitaWorkspace.assembly.poolEmpty')}</p>}
          <ul className="wsp-cards">
            {cards.map((c) => {
              const targets = sections.filter((s) => fits(ws, s.accepts, c.id) && (s.max === undefined || (assembly.get(s.id)?.length ?? 0) < s.max));
              return (
                <li key={c.id} className={`wsp-card${c.ready ? '' : ' is-waiting'}`} data-wsp-card={c.id} data-wsp-card-ready={c.ready}>
                  <CardBody id={c.id} />
                  {!c.ready ? <span className="cg-muted">{t('cogitaWorkspace.assembly.notReady')}</span> : (
                    <span className="wsp-card-tools">
                      {targets.map((s) => (
                        <button key={s.id} type="button" className="wk-btn wk-btn-line wsp-place" onClick={() => onChange(placeCard(assembly, s.id, c.id))} data-wsp-place={`${c.id}>${s.id}`}>
                          {sections.length === 1 ? t('cogitaWorkspace.assembly.add') : t('cogitaWorkspace.assembly.addTo', { section: s.title || t('cogitaWorkspace.assembly.main') })}
                        </button>
                      ))}
                      {targets.length === 0 && <span className="cg-muted">{t('cogitaWorkspace.assembly.noFit')}</span>}
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </section>
  );
}
