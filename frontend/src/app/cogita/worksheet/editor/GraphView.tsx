/**
 * 2026-12-13 — DER GRAPH DER AUFGABEN IM EDITOR (DESIGN.md §3, §8 P2): Stufen von links nach rechts (`graphLayout` — jede Aufgabe
 * eine Stufe hinter der spätesten, die sie braucht), Kanten nach Art (Aufgabe durchgezogen, Befund gestrichelt, Material gepunktet),
 * Knoten mit Problemen rot (must) oder gelb (should), Kreise rot in der letzten Stufe. Ein Klick öffnet die Aufgabe. Darunter dasselbe
 * als Liste (auch für schmale Schirme und Vorleser): je Aufgabe, was sie sperrt, und alle Probleme der Prüfung, die live mitlaufen.
 */

import { useT } from '../../../core/i18n';
import { DELIVERABLE, type Workspace } from '../../workspace/workspace';
import type { WorkspaceProblem } from '../../workspace/workspaceGraph';
import { graphLayout, problemsAt, sortedProblems, worstLevel, type GraphEdge, type GraphNode } from './editModel';
import { placeName, problemText, reasonText } from './pickers';

const W = 168;
const H = 48;
const GAP_X = 56;
const GAP_Y = 16;
const PAD = 12;

const short = (s: string, n = 22) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

export function GraphView({ ws, problems, onOpen }: { ws: Workspace; problems: readonly WorkspaceProblem[]; onOpen: (id: string) => void }) {
  const t = useT();
  const g = graphLayout(ws);
  const at = new Map(g.nodes.map((n) => [n.id, n] as const));
  const x = (n: GraphNode) => PAD + n.level * (W + GAP_X);
  const y = (n: GraphNode) => PAD + n.row * (H + GAP_Y);
  const width = PAD * 2 + Math.max(1, g.levels) * W + Math.max(0, g.levels - 1) * GAP_X;
  const height = PAD * 2 + Math.max(1, g.rows) * H + Math.max(0, g.rows - 1) * GAP_Y;
  const path = (e: GraphEdge): string => {
    const a = at.get(e.from)!;
    const b = at.get(e.to)!;
    const x1 = x(a) + W;
    const y1 = y(a) + H / 2;
    const x2 = x(b);
    const y2 = y(b) + H / 2;
    /* Rückwärts (ein Kreis) oder in derselben Stufe: ein Bogen unter den Knoten. */
    if (x2 <= x1) { const low = Math.max(y(a), y(b)) + H + GAP_Y / 2; return `M ${x(a) + W / 2} ${y(a) + H} C ${x(a) + W / 2} ${low}, ${x2 + W / 2} ${low}, ${x2 + W / 2} ${y(b) + H}`; }
    const mid = (x1 + x2) / 2;
    return `M ${x1} ${y1} C ${mid} ${y1}, ${mid} ${y2}, ${x2} ${y2}`;
  };
  const sorted = sortedProblems(problems);
  const edgeTitle = (e: GraphEdge) => t(`cogitaWorkspaceEditor.graph.edge.${e.kind}`, { from: placeName(t, ws, e.from), to: placeName(t, ws, e.to), via: e.via === undefined ? '' : placeName(t, ws, e.via) });
  return (
    <div className="wse-section wse-graph" data-wse-section="graph" data-wse-graph-nodes={g.nodes.length} data-wse-graph-edges={g.edges.length}>
      <p className="cg-muted">{t('cogitaWorkspaceEditor.graph.says')}</p>
      <ul className="wse-legend" aria-label={t('cogitaWorkspaceEditor.graph.legend')}>
        <li><svg width="28" height="8" aria-hidden="true"><line x1="0" y1="4" x2="28" y2="4" className="wse-edge is-task" /></svg> {t('cogitaWorkspaceEditor.graph.kind.task')}</li>
        <li><svg width="28" height="8" aria-hidden="true"><line x1="0" y1="4" x2="28" y2="4" className="wse-edge is-finding" /></svg> {t('cogitaWorkspaceEditor.graph.kind.finding')}</li>
        <li><svg width="28" height="8" aria-hidden="true"><line x1="0" y1="4" x2="28" y2="4" className="wse-edge is-resource" /></svg> {t('cogitaWorkspaceEditor.graph.kind.resource')}</li>
      </ul>
      {g.nodes.length === 0 ? <p className="wk-empty">{t('cogitaWorkspaceEditor.graph.empty')}</p> : (
        <div className="wse-graph-scroll">
          <svg className="wse-graph-svg" width={width} height={height + (g.edges.some((e) => at.get(e.to)!.level <= at.get(e.from)!.level) ? GAP_Y + H / 2 : 0)} role="img" aria-label={t('cogitaWorkspaceEditor.graph.title')}>
            <defs>
              <marker id="wse-arrow" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M 0 0 L 8 4 L 0 8 z" className="wse-arrow" /></marker>
            </defs>
            {g.edges.map((e, i) => (
              <path key={i} d={path(e)} className={`wse-edge is-${e.kind}`} markerEnd="url(#wse-arrow)" data-wse-edge={`${e.from}>${e.to}`}><title>{edgeTitle(e)}</title></path>
            ))}
            {g.nodes.map((n) => {
              const here = problemsAt(problems, n.id);
              const level = n.cyclic ? 'must' : worstLevel(here);
              /* X5 — eine Aufgabe, die nie aufgeht (hängt an einem Kreis, an einer leeren Aufgabe, an einem Befund ohne Aufgabe). */
              const unreachable = here.some((p) => p.code === 'workspace.unreachable' && p.at === n.id);
              const name = placeName(t, ws, n.id);
              const sub = unreachable ? t('cogitaWorkspaceEditor.graph.never') : n.id === DELIVERABLE ? t('cogitaWorkspaceEditor.deliverable.heading') : n.reasons.length === 0 ? t('cogitaWorkspaceEditor.graph.open') : t('cogitaWorkspaceEditor.graph.needsCount', { count: n.reasons.length });
              return (
                <g key={n.id} className={`wse-node${level === null ? '' : ` is-${level}`}${unreachable ? ' is-unreachable' : ''}${n.id === DELIVERABLE ? ' is-deliverable' : ''}`} transform={`translate(${x(n)} ${y(n)})`}
                  role="button" tabIndex={0} aria-label={name} data-wse-node={n.id} {...(unreachable ? { 'data-wse-unreachable': '' } : {})}
                  onClick={() => onOpen(n.id)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onOpen(n.id); } }}>
                  <title>{[name, ...n.reasons.map((r) => reasonText(t, ws, r)), ...here.map((p) => problemText(t, ws, p))].join('\n')}</title>
                  <rect width={W} height={H} rx="8" />
                  <text x="10" y="20" className="wse-node-name">{short(name)}</text>
                  <text x="10" y="38" className="wse-node-sub">{short(sub, 26)}</text>
                </g>
              );
            })}
          </svg>
        </div>
      )}
      <ol className="wse-graph-list">
        {g.nodes.slice().sort((a, b) => a.level - b.level || a.row - b.row).map((n) => {
          const here = problemsAt(problems, n.id);
          return (
            <li key={n.id} data-wse-graph-row={n.id}>
              <button type="button" className="wk-link-btn" onClick={() => onOpen(n.id)}>{placeName(t, ws, n.id)}</button>
              <span className="cg-muted"> — {n.cyclic ? t('cogitaWorkspaceEditor.graph.inCycle') : here.some((p) => p.code === 'workspace.unreachable' && p.at === n.id) ? t('cogitaWorkspaceEditor.graph.never') : n.reasons.length === 0 ? t('cogitaWorkspaceEditor.graph.openFromStart') : t('cogitaWorkspaceEditor.task.opensAfter', { list: n.reasons.map((r) => reasonText(t, ws, r)).join('; ') })}</span>
              {here.length > 0 && <span className={here.some((p) => p.level === 'must') ? 'wse-bad' : 'cg-muted'}> · {t('cogitaWorkspaceEditor.problems.count', { count: here.length })}</span>}
            </li>
          );
        })}
      </ol>
      <h3 className="wse-h">{t('cogitaWorkspaceEditor.problems.heading')}</h3>
      {sorted.length === 0 ? <p className="cg-muted" data-wse-clean="">{t('cogitaWorkspaceEditor.problems.none')}</p> : (
        <ul className="wse-problems" data-wse-problems={sorted.length}>
          {sorted.map((p, i) => (
            <li key={i} className={`wse-problem is-${p.level}`} data-wse-problem={p.code}>
              <span className="wse-level">{t(`cogitaWorkspaceEditor.level.${p.level}`)}</span> {problemText(t, ws, p)}
              {p.at !== '' && <> <button type="button" className="wk-link-btn" onClick={() => onOpen(p.at)}>{t('cogitaWorkspaceEditor.problems.show')}</button></>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
