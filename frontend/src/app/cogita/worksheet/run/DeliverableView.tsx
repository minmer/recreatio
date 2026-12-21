/**
 * 2026-12-13 — DAS ERGEBNIS (documentation/cogita-workspaces/DESIGN.md §2 „Deliverable"): was am Ende steht — die GEPRÜFTEN Befunde in
 * der Reihenfolge des Ergebnisses, seine Fragen (bewertet wie jede andere), ein eigener Text (Bericht, Deutung, Entwurf — gemerkt,
 * nicht bewertet; ein Entwurf bleibt beim Verlassen), dann „Abgeben" und danach die Musterlösung. Darüber die Bewertung.
 */

import { useMemo, useState } from 'react';
import { useT } from '../../../core/i18n';
import { WsMarkup } from './LabBits';
import { DELIVERABLE } from '../../workspace/workspace';
import { taskAvailability, unlockFrontier } from '../../workspace/workspaceGraph';
import { verifiedValue, withFindings } from '../../workspace/workspaceState';
import { AssessmentView } from './AssessmentView';
import { Fold, useFolds } from './Fold';
import { DoFirst, LockReasons, ValueText } from './bits';
import { canHandIn, handIn, itemLog, positionDraft, runItems, runView } from './taskRunModel';
import { assemblySections } from '../../workspace/workspaceGraph';
import { assemblyReady, evaluateCriteria, positionAssembly, readAssembly, type Assembly } from '../../workspace/workspaceEvidence';
import { AssemblyBoard, CriteriaResults } from './evidenceBits';
import { LabAfter } from './LabAfter';
import { RunEntries, useRunState, type RunCtx } from './TaskRun';

const DRAFT = `${DELIVERABLE}:draft`;

export function DeliverableView({ ctx }: { ctx: RunCtx }) {
  const t = useT();
  const ws = ctx.whole.ws;
  const d = ws.deliverable;
  const plan = ctx.whole.deliverable;
  const handed = ctx.state.done.has(DELIVERABLE);
  const kept = ctx.state.texts.get(DELIVERABLE)?.text;
  const draft = ctx.state.texts.get(DRAFT);
  const [text, setText] = useState(() => (draft !== undefined && draft.at > (ctx.state.texts.get(DELIVERABLE)?.at ?? 0) ? draft.text : kept ?? draft?.text ?? ''));
  const [editing, setEditing] = useState(false);
  const run = useRunState();
  const log = useMemo(() => itemLog(ctx.position, DELIVERABLE), [ctx.position]);
  const items = useMemo(() => (plan === null ? [] : runItems(plan, 'steps')), [plan]);
  /* 2026-12-13 (U) — die geprüften Befunde des Ergebnisses und die Einzelheiten der Bewertung als Klappen (das erste Mal die erste). */
  const folds = useFolds('wynik', [...((d?.findings.length ?? 0) > 0 ? ['findings'] : []), 'details']);
  if (d === null || plan === null) {
    const all = ctx.whole.tasks.every((p) => ctx.state.done.has(p.id));
    return <><AssessmentView plan={ctx.whole} state={ctx.state} onOpenTask={ctx.openTask} />{all && <LabAfter ctx={ctx} />}</>;
  }
  const view = runView(items, log, { held: run.held, complete: plan.complete });
  const avail = taskAvailability(ws, ctx.state.done).get(DELIVERABLE);
  const locked = !handed && !ctx.ignoreLocks && avail?.state === 'locked';
  const open = !handed || editing;
  /* X4 — das zusammengestellte Ergebnis: jede Änderung sofort in die Stelle; abgeben erst, wenn jeder Abschnitt sein "min" hat. */
  const assembling = assemblySections(ws).length > 0;
  const assembly = readAssembly(ws, ctx.state);
  const setAssembly = (a: Assembly) => ctx.write(positionAssembly(ctx.whole, ctx.position, a, Date.now(), ws.ref));
  const ready = !assembling || assemblyReady(ws, assembly);
  const submit = () => { ctx.write(handIn(ctx.whole, ctx.position, d.write ? text.trim() : null, Date.now(), ws.ref)); setEditing(false); };
  const keepDraft = () => { if (d.write && text !== (draft?.text ?? kept ?? '') && text.trim() !== '') ctx.write(positionDraft(ctx.whole, ctx.position, text, Date.now(), ws.ref)); };

  return (
    <section className="wsp-pane" data-wsp-pane="wynik" data-wsp-deliverable={handed ? 'handed' : locked ? 'locked' : 'open'}>
      <AssessmentView plan={ctx.whole} state={ctx.state} onOpenTask={ctx.openTask} folds={folds} />
      <article className="ws-task wsp-deliverable">
        <header className="ws-task-head">
          <span className="ws-chip">{t('cogitaWorkspace.deliverable.chip')}</span>
          <h3 className={locked ? 'wsp-locked-head' : undefined}>{d.title || t('cogitaWorkspace.deliverable.title')}</h3>
        </header>
        {d.text !== undefined && <WsMarkup text={withFindings(d.text, ctx.whole, ctx.state, '…')} ws={ws} />}
        {locked && avail !== undefined ? (
          <>
            <p>{t('cogitaWorkspace.lock.deliverableSays')}</p>
            <LockReasons reasons={avail.reasons} plan={ctx.whole} onOpen={ctx.openTask} />
            <DoFirst tasks={unlockFrontier(ws, ctx.state.done, DELIVERABLE)} plan={ctx.whole} onOpen={ctx.openTask} />
          </>
        ) : (
          <>
            {d.findings.length > 0 && (
              <Fold folds={folds} id="findings" className="wsp-inputs" data={{ 'data-wsp-assembled': d.findings.length }} summary={t('cogitaWorkspace.deliverable.findings')}>
                <ul>
                  {d.findings.map((id) => {
                    const f = ws.findings.find((x) => x.id === id);
                    const v = verifiedValue(ctx.whole, ctx.state, id);
                    return (
                      <li key={id} data-wsp-assembled-finding={id}>
                        <span>{f?.name ?? id}</span>
                        {v === null ? <span className="cg-muted">{t('cogitaWorkspace.notebook.pending')}</span> : <ValueText value={v.value} />}
                      </li>
                    );
                  })}
                </ul>
              </Fold>
            )}
            {assembling && <AssemblyBoard plan={ctx.whole} state={ctx.state} assembly={assembly} readOnly={!open} ignoreLocks={ctx.ignoreLocks} onChange={setAssembly} />}
            {items.length > 0 && (
              <RunEntries ctx={ctx} task={plan} items={items} view={view} log={log} logAll={log} since={0} hints={0} round={run.round} held={run.held}
                self={false} onHold={run.hold} onRelease={run.release} />
            )}
            {d.write && (
              <label className="wsp-write">
                <span>{t('cogitaWorkspace.deliverable.write')}</span>
                <textarea rows={Math.max(4, Math.min(14, d.space))} value={text} readOnly={!open} onChange={(e) => setText(e.target.value)} onBlur={keepDraft} data-wsp-write="" />
              </label>
            )}
            {open
              ? <button type="button" className="wk-btn ws-wide" disabled={!canHandIn(view, d.write, text) || !ready} onClick={submit} data-wsp-hand-in="">{t('cogitaWorkspace.deliverable.handIn')}</button>
              : (
                <div className="ws-actions">
                  <p className="ws-finished" role="status" data-wsp-handed="">{t('cogitaWorkspace.deliverable.handed')}</p>
                  {d.write && <button type="button" className="wk-link-btn" onClick={() => setEditing(true)} data-wsp-edit-own="">{t('cogitaWorkspace.deliverable.edit')}</button>}
                </div>
              )}
            {!view.complete && open && <p className="cg-muted">{t('cogitaWorkspace.deliverable.answerFirst')}</p>}
            {!ready && open && <p className="cg-muted" data-wsp-assembly-missing="">{t('cogitaWorkspace.assembly.needMore')}</p>}
            {handed && <CriteriaResults result={evaluateCriteria(ctx.whole, ctx.state, DELIVERABLE)} ws={ws} />}
            {handed && d.model !== undefined && (
              <details className="ws-solution" open data-wsp-model="">
                <summary>{t('cogitaWorkspace.deliverable.model')}</summary>
                <WsMarkup text={withFindings(d.model, ctx.whole, ctx.state, '…')} ws={ws} />
              </details>
            )}
          </>
        )}
      </article>
      {handed && !editing && <LabAfter ctx={ctx} />}
    </section>
  );
}
