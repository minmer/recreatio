/**
 * DIE STUFEN EINES WERKS (2026-12-06) — die Ansicht, in der der Autor prüft, was die KI (oder er selbst) für eine Ebene
 * festgehalten hat. Sie liest sich wie ein Dokument: oben das Ganze (was das Werk ist, für wen, warum, wie gebaut), dann
 * wie weit jede Ebene ist, dann die Einheiten der gewählten Ebene, jede mit Zweck, Kernsatz, warum sie hier steht,
 * Rolle, Umfang, den geplanten Begriffen der Reihe nach (und WIE sie eingeführt werden), Quellen, Entscheidungen,
 * offenen Fragen — mit Annehmen / Überarbeiten / Streichen und dem Gespräch mit der KI. Eine Ebene tiefer: dasselbe
 * für die Kinder einer Einheit. Was der letzte Import geändert hat, steht dabei; ein Import für diese Ebene auch.
 *
 * <code>
 *   #/workspace/scriptorium/&lt;id&gt;/&lt;projekt&gt;/poziomy[/&lt;knoten&gt;]
 * </code>
 */

import { useMemo, useState } from 'react';

import { fmtDate, useT, type T } from '../../core/i18n';
import { WorkspaceError } from '../../core/session';
import { itemsOf, MARK_HOW, MARK_ROLES, str, type EntryData } from '../../library/libraryKinds';
import { JsonPanel } from '../../ui/JsonPanel';
import { toast } from '../../ui/dialogs';
import { Icon } from '../../ui/icons';
import { scriptoriumFormat } from '../format';
import type { ScriptoriumImportPlan } from '../scriptoriumJson';
import { entityLabel } from './EntityPick';
import { ReviewPanel, reviewIcon } from './ReviewBox';
import { ShapePick } from './ShapePick';
import { runScriptoriumImport } from './workImport';
import { hasProse } from './workMarks';
import {
  acceptPatch, ancestors, linear, nodeStage, openNotes, pathOf, patchNode, readDecisions, readQuestions, readReview, readThread, roleLabel,
  stageOf, subtree, targetOf, wordsOf, type ReviewState, type Stage, type WorkNode
} from './workModel';
import { PathPick, pathKeyOf, type WorkCtx } from './WorkView';

/** Ein Zeichen für die Stufe einer Beschreibung. */
export function StageChip({ stage, t }: { stage: Stage; t: T }) {
  return <span className={`stage-chip is-${stage}`}>{t(`workUi.stage.${stage}`)}</span>;
}

export function LevelView({ ctx, selected }: { ctx: WorkCtx; selected: string | null }) {
  const t = useT();
  const { store, work } = ctx;
  const { model } = work;
  const pathKey = pathKeyOf(ctx);
  const numbers = useMemo(() => new Map(linear(model, pathOf(model, pathKey)).map((p) => [p.node.id, p.number])), [model, pathKey]);
  const current = selected === null ? undefined : model.nodes.get(selected);
  const children = current === undefined ? model.roots : current.children;
  const findings = work.report(pathKey)?.findings ?? [];
  const changes = new Map(itemsOf(work.lastImport?.data ?? {}, 'changes').map((c) => [str(c, 'id'), c]));

  if (model.nodes.size === 0) {
    return (
      <div className="level-view">
        <Whole ctx={ctx} />
        <section className="level-empty">
          <h2 className="wk-h2">{t('workUi.levels.emptyTitle')}</h2>
          <p className="wk-note">{t('workUi.levels.emptyLead')}</p>
          <ShapePick ctx={ctx} />
        </section>
        <LevelImport ctx={ctx} node={undefined} />
      </div>
    );
  }

  /* Über dieser Ebene nicht angenommen, oder seit der Annahme geändert: planen geht, aber sichtbar. */
  const above = current === undefined ? [] : [current, ...ancestors(model, current)];
  const unsettled = above.find((n) => nodeStage(n, store) !== 'accepted');
  const changedAbove = above.find((n) => nodeStage(n, store) === 'changed');

  return (
    <div className="level-view">
      <Whole ctx={ctx} />
      <Progress ctx={ctx} />
      <LastImport ctx={ctx} />

      <section className="level-units" aria-label={t('workUi.levels.unitsLabel')}>
        <div className="work-toolbar">
          <PathPick ctx={ctx} all={false} />
        </div>
        <nav className="level-crumbs" aria-label={t('workUi.levels.crumbs')}>
          <a href={ctx.href('poziomy')}>{t('workUi.levels.whole')}</a>
          {[...above].reverse().map((n) => (
            <span key={n.id}> › <a href={ctx.href('poziomy', n.id)}>{numbers.get(n.id) ?? ''} {n.title || t('work.untitled')}</a> <StageChip stage={nodeStage(n, store)} t={t} /></span>
          ))}
        </nav>
        {current !== undefined && <UnitBlock ctx={ctx} node={current} number={numbers.get(current.id)} findings={findings.filter((f) => f.node === current.id).length} change={changes.get(current.id)} self />}
        {changedAbove !== undefined
          ? <p className="level-flag is-changed"><Icon name="alert" /> {t('workUi.levels.changedAbove', { title: changedAbove.title || t('work.untitled') })}</p>
          : unsettled !== undefined && <p className="level-flag"><Icon name="alert" /> {t('workUi.levels.unsettledAbove', { title: unsettled.title || t('work.untitled') })}</p>}
        <h2 className="wk-h2">
          {current === undefined ? t('workUi.levels.topLevel', { level: model.levels[0]?.name || t('workUi.levels.level', { n: 1 }) })
            : t('workUi.levels.childLevel', { level: model.levels[current.depth + 1]?.name || t('workUi.levels.level', { n: current.depth + 2 }), count: children.length })}
        </h2>
        {children.length === 0 ? <p className="wk-empty">{t('workUi.levels.noChildren')}</p> : (
          <ol className="level-list">
            {children.map((c) => (
              <li key={c.id}>
                <UnitBlock ctx={ctx} node={c} number={numbers.get(c.id)} findings={findings.filter((f) => f.node === c.id).length} change={changes.get(c.id)} />
              </li>
            ))}
          </ol>
        )}
      </section>

      <LevelImport ctx={ctx} node={current} />
    </div>
  );
}

/* -- Das Ganze ------------------------------------------------------------------------------------ */

const WHOLE_FIELDS = ['description', 'audience', 'purpose', 'synopsis', 'approach'] as const;

function Whole({ ctx }: { ctx: WorkCtx }) {
  const t = useT();
  const d = ctx.project.data;
  const [open, setOpen] = useState(false);
  const review = readReview(d);
  const thread = readThread(d);
  const stage = stageOf(review, str(d, 'acceptedSig'), d);
  const decisions = readDecisions(d);
  const questions = readQuestions(d).filter((q) => !q.done);
  const ro = ctx.readOnly;
  return (
    <section className="level-whole" aria-label={t('workUi.levels.whole')}>
      <header className="level-head">
        <h2 className="wk-h2">{str(d, 'title') || t('work.untitled')}</h2>
        <StageChip stage={stage} t={t} />
        <button type="button" className="wk-link-btn" aria-expanded={open} onClick={() => setOpen(!open)}>
          <Icon name="chat" />{thread.filter((n) => !n.done).length > 0 ? t('workUi.review.notesCount', { count: thread.filter((n) => !n.done).length }) : t('workUi.review.open')}
        </button>
      </header>
      <dl className="level-fields">
        {WHOLE_FIELDS.map((k) => (
          <div key={k}>
            <dt>{t(`libraryKinds.project.fields.${k}.label`)}</dt>
            <dd>
              {ro ? (str(d, k) || <span className="wk-empty">{t('workUi.levels.missing')}</span>)
                : <textarea rows={k === 'description' || k === 'approach' ? 3 : 2} value={str(d, k)} aria-label={t(`libraryKinds.project.fields.${k}.label`)} onChange={(e) => ctx.setProject({ [k]: e.target.value })} />}
            </dd>
          </div>
        ))}
      </dl>
      <WholeMarks ctx={ctx} />
      {decisions.length > 0 && (
        <div className="level-sub">
          <h3 className="work-h4">{t('workUi.levels.decisions')}</h3>
          <ul className="work-plain">{decisions.map((x, i) => <li key={i}>{x.text}{x.why !== '' && <span className="lib-meta"> — {x.why}</span>}</li>)}</ul>
        </div>
      )}
      {questions.length > 0 && (
        <div className="level-sub">
          <h3 className="work-h4">{t('workUi.levels.questions')}</h3>
          <ul className="work-plain">{questions.map((x, i) => <li key={i}>{x.text}</li>)}</ul>
        </div>
      )}
      {open && (
        <ReviewPanel ctx={ctx} node={{ id: ctx.project.id, review, thread, virtual: false }} paras={0}
          save={(data) => { ctx.setProject(data); return true; }} dataOf={() => ctx.project.data} />
      )}
    </section>
  );
}

/**
 * 2026-12-06 — DER KERNWORTSCHATZ DES GANZEN (`marks` am Projekt, `wholeMarks`): die zentralen Begriffe, Personen, Orte
 * der Reihe nach, wie die geplanten Begriffe eines Teils. Hat das Werk eine Baza wiedzy, aber noch keinen Kern, sagt
 * es das (der nächste Schritt „Kern benennen" führt hierher).
 */
function WholeMarks({ ctx }: { ctx: WorkCtx }) {
  const t = useT();
  const { model, knowledge } = ctx.work;
  const marks = model.wholeMarks;
  if (marks.length === 0) {
    return model.bases.length === 0 ? null : <p className="wk-note level-sub">{t('workUi.levels.wholeMarksNone')}</p>;
  }
  const label = (id: string) => entityLabel(id, knowledge, ctx.lens) ?? t('work.check.someEntry');
  const markRole = (r: string) => MARK_ROLES.find((m) => m.value === r)?.label ?? r;
  const howLabel = (h: string) => MARK_HOW.find((m) => m.value === h)?.label ?? h;
  return (
    <div className="level-sub">
      <h3 className="work-h4">{t('workUi.levels.wholeMarks', { count: marks.length })}</h3>
      <ol className="level-concepts">
        {marks.map((m, i) => (
          <li key={`${m.entry}-${i}`}>
            <span className={`course-word is-${m.role}`}>{label(m.entry)}</span>
            <span className="lib-meta"> {markRole(m.role)}{m.how === undefined ? '' : ` · ${howLabel(m.how)}`}{m.note === undefined ? '' : ` — ${m.note}`}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

/* -- Wie weit jede Ebene ist ---------------------------------------------------------------------- */

function Progress({ ctx }: { ctx: WorkCtx }) {
  const t = useT();
  const { stages, workingLevel, model } = ctx.work;
  if (stages.length === 0) return null;
  return (
    <section className="level-progress" aria-label={t('workUi.levels.progress')}>
      <table className="work-progress">
        <caption>{t('workUi.levels.progress')}</caption>
        <thead>
          <tr>
            <th>{t('workUi.levels.colLevel')}</th>
            <th>{t('workUi.levels.colUnits')}</th>
            <th>{t('workUi.levels.colDescribed')}</th>
            <th>{t('workUi.stage.accepted')}</th>
            <th>{t('workUi.stage.discussion')}</th>
            <th>{t('workUi.stage.changed')}</th>
            <th>{t('workUi.stage.proposed')}</th>
            <th>{t('workUi.stage.remove')}</th>
          </tr>
        </thead>
        <tbody>
          {stages.map((s) => (
            <tr key={s.depth} className={s.depth === workingLevel ? 'is-working' : undefined}>
              <td>{s.name || t('workUi.levels.level', { n: s.depth + 1 })}{s.depth === workingLevel && <span className="stage-chip is-discussion"> {t('workUi.levels.working')}</span>}</td>
              <td>{s.nodes}</td>
              <td className={s.described < s.nodes ? 'is-open' : undefined}>{s.described}</td>
              <td>{s.accepted}</td>
              <td>{s.discussion}</td>
              <td className={s.changed > 0 ? 'is-open' : undefined}>{s.changed}</td>
              <td>{s.proposed}</td>
              <td>{s.remove}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="wk-note">
        {workingLevel >= stages.length
          ? t('workUi.levels.allAccepted', { next: model.levels[stages.length]?.name || t('workUi.levels.level', { n: stages.length + 1 }) })
          : t('workUi.levels.workingOn', { level: stages[workingLevel]?.name || t('workUi.levels.level', { n: workingLevel + 1 }) })}
      </p>
    </section>
  );
}

/* -- Was der letzte Import geändert hat ------------------------------------------------------------ */

function LastImport({ ctx }: { ctx: WorkCtx }) {
  const t = useT();
  const [open, setOpen] = useState(true);
  const log = ctx.work.lastImport;
  if (log === undefined) return null;
  const items = itemsOf(log.data, 'changes');
  const at = str(log.data, 'at');
  const group = (change: string) => items.filter((c) => str(c, 'change') === change);
  const link = (c: Record<string, unknown>) => {
    const id = str(c, 'id');
    const title = str(c, 'title') || t('work.untitled');
    const parent = ctx.work.model.nodes.get(id)?.parent ?? null;
    return str(c, 'kind') === 'node' && ctx.work.model.nodes.has(id)
      ? <a href={parent === null ? ctx.href('poziomy') : ctx.href('poziomy', parent)}>{title}</a>
      : <span>{title}</span>;
  };
  return (
    <section className="level-import-log" aria-label={t('workUi.levels.lastImport')}>
      <header className="level-head">
        <h2 className="wk-h2">{t('workUi.levels.lastImport')}</h2>
        {at !== '' && <span className="lib-meta">{fmtDate(new Date(at), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }, t.lang)}</span>}
        <button type="button" className="wk-link-btn" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? t('workUi.levels.hide') : t('workUi.levels.show')}</button>
      </header>
      {open && (
        <div className="level-changes">
          {(['new', 'changed', 'removed'] as const).map((k) => group(k).length === 0 ? null : (
            <div key={k}>
              <h3 className="work-h4">{t(`workUi.levels.change.${k}`, { count: group(k).length })}</h3>
              <ul className="work-plain">
                {group(k).slice(0, 200).map((c, i) => (
                  <li key={`${str(c, 'id')}-${i}`}>
                    {link(c)} <span className="lib-meta">{t(`libraryKinds.${str(c, 'kind') === 'unittemplate' ? 'unitTemplate' : str(c, 'kind')}.label`)}</span>
                    {str(c, 'fields') !== '' && k === 'changed' && <span className="level-fields-changed"> {t('workUi.levels.fieldsChanged', { fields: str(c, 'fields') })}</span>}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

/* -- Eine Einheit ---------------------------------------------------------------------------------- */

function UnitBlock({ ctx, node, number, findings, change, self = false }: {
  ctx: WorkCtx;
  node: WorkNode;
  number: string | undefined;
  findings: number;
  change: Record<string, unknown> | undefined;
  self?: boolean;
}) {
  const t = useT();
  const { store, work, lens } = ctx;
  const { model, knowledge, analysis } = work;
  const [comments, setComments] = useState(false);
  const [busy, setBusy] = useState(false);
  const stage = nodeStage(node, store);
  const role = node.role === '' ? '' : roleLabel(model, node.role);
  const target = targetOf(node);
  const words = subtree(node).reduce((n, x) => n + wordsOf(x, store), 0);
  const open = openNotes(node).length;
  const undelivered = analysis.undelivered.filter((u) => u.node === node.id);
  const label = (id: string) => entityLabel(id, knowledge, lens) ?? t('work.check.someEntry');
  const markRole = (r: string) => MARK_ROLES.find((m) => m.value === r)?.label ?? r;
  const howLabel = (h: string) => MARK_HOW.find((m) => m.value === h)?.label ?? h;
  const setReview = (value: ReviewState) => {
    const entry = store.get(node.id);
    if (entry === undefined || node.virtual) return;
    const patch: EntryData = value === node.review ? { review: '', acceptedSig: '' } : value === 'accepted' ? acceptPatch(entry.data) : { review: value };
    setBusy(true);
    void store.save(patchNode(entry, patch))
      .catch((e) => toast(e instanceof WorkspaceError ? e.message : t('workUi.review.saveFailed'), { kind: 'error' }))
      .finally(() => setBusy(false));
  };
  const budget = [
    target === null ? '' : t('workUi.levels.budgetWords', { count: target }),
    node.targetMinutes === null ? '' : t('workUi.levels.budgetMinutes', { count: node.targetMinutes }),
    node.targetPages === null ? '' : t('workUi.levels.budgetPages', { count: node.targetPages })
  ].filter((s) => s !== '');

  return (
    <article className={`level-unit is-${stage}${self ? ' is-self' : ''}${change !== undefined ? ' is-imported' : ''}`}>
      <header className="level-unit-head">
        {number !== undefined && <span className="work-num">{number}</span>}
        <h3 className="level-unit-title">{node.title || t('work.untitled')}</h3>
        {model.levels[node.depth]?.name !== undefined && model.levels[node.depth].name !== '' && <span className="work-level">{model.levels[node.depth].name}</span>}
        {role !== '' && <span className="work-role">{role}</span>}
        <StageChip stage={stage} t={t} />
        {change !== undefined && (
          <span className="level-import-badge" title={str(change, 'fields')}>
            {t(`workUi.levels.badge.${str(change, 'change') === 'new' ? 'new' : 'changed'}`)}{str(change, 'fields') !== '' && str(change, 'change') === 'changed' ? `: ${str(change, 'fields')}` : ''}
          </span>
        )}
        {findings > 0 && <span className="work-count is-should">{t('workUi.levels.findings', { count: findings })}</span>}
      </header>
      <dl className="level-fields">
        <Line t={t} k="purpose" v={node.purpose} />
        <Line t={t} k="synopsis" v={node.synopsis} />
        <Line t={t} k="why" v={node.why} />
        {node.brings !== '' && <Line t={t} k="brings" v={node.brings} />}
        {budget.length > 0 && <div><dt>{t('workUi.levels.budget')}</dt><dd>{budget.join(' · ')}</dd></div>}
        {words > 0 && <div><dt>{t('workUi.levels.prose')}</dt><dd>{t('workUi.levels.proseWords', { count: words })}{hasProse(node, store) ? '' : ` ${t('workUi.levels.proseBelow')}`}</dd></div>}
      </dl>
      {node.marks.length > 0 && (
        <div className="level-sub">
          <h4 className="work-h4">{t('workUi.levels.concepts')}</h4>
          <ol className="level-concepts">
            {node.marks.map((m, i) => (
              <li key={`${m.entry}-${i}`}>
                <span className={`course-word is-${m.role}${undelivered.some((u) => u.entity === m.entry && u.role === m.role) ? ' is-early' : ''}`}>{label(m.entry)}</span>
                <span className="lib-meta"> {markRole(m.role)}{m.how === undefined ? '' : ` · ${howLabel(m.how)}`}{m.note === undefined ? '' : ` — ${m.note}`}</span>
              </li>
            ))}
          </ol>
          {undelivered.length > 0 && <p className="level-flag">{t('workUi.levels.undelivered', { list: undelivered.map((u) => label(u.entity)).join(', ') })}</p>}
        </div>
      )}
      {node.sources.length > 0 && (
        <div className="level-sub">
          <h4 className="work-h4">{t('libraryKinds.node.fields.sources.label')}</h4>
          <ul className="work-plain">
            {node.sources.map((s, i) => {
              const src = s.source === '' ? undefined : store.get(s.source);
              return <li key={i}>{src === undefined ? '' : store.title(src)}{s.locator !== '' && `, ${s.locator}`}{s.note !== '' && <span className="lib-meta"> {s.note}</span>}</li>;
            })}
          </ul>
        </div>
      )}
      {node.decisions.length > 0 && (
        <div className="level-sub">
          <h4 className="work-h4">{t('workUi.levels.decisions')}</h4>
          <ul className="work-plain">{node.decisions.map((x, i) => <li key={i}>{x.text}{x.why !== '' && <span className="lib-meta"> — {x.why}</span>}</li>)}</ul>
        </div>
      )}
      {node.questions.some((q) => !q.done) && (
        <div className="level-sub">
          <h4 className="work-h4">{t('workUi.levels.questions')}</h4>
          <ul className="work-plain">{node.questions.filter((q) => !q.done).map((x, i) => <li key={i}>{x.text}</li>)}</ul>
        </div>
      )}
      <div className="level-unit-actions">
        {!ctx.readOnly && !node.virtual && (
          <div className="review-states" role="group" aria-label={t('workUi.review.stateLabel')}>
            {(['accepted', 'revise', 'again', 'remove'] as const).map((r) => (
              <button key={r} type="button" disabled={busy} aria-pressed={node.review === r} className={`review-state is-${r}${node.review === r ? ' is-on' : ''}`} onClick={() => setReview(r)}
                title={r === 'again' ? t('workUi.levels.verdictAgainHint') : undefined}>
                <Icon name={reviewIcon(r)} />{t(`workUi.levels.verdict.${r}`)}
              </button>
            ))}
          </div>
        )}
        <button type="button" className="wk-link-btn" aria-expanded={comments} onClick={() => setComments(!comments)}>
          <Icon name="chat" />{open > 0 ? t('workUi.review.notesCount', { count: open }) : t('workUi.levels.comment')}
        </button>
        {!self && node.children.length > 0 && <a className="wk-link-btn" href={ctx.href('poziomy', node.id)}>{t('workUi.levels.lower', { count: node.children.length })}</a>}
        <a className="wk-link-btn" href={ctx.href('czytanie', node.id)}>{t('workUi.levels.read')}</a>
        <a className="wk-link-btn" href={ctx.href('struktura', node.id)}>{t('workUi.levels.edit')}</a>
      </div>
      {comments && <ReviewPanel ctx={ctx} node={node} paras={0} />}
    </article>
  );
}

function Line({ t, k, v }: { t: T; k: string; v: string }) {
  return (
    <div>
      <dt>{t(`libraryKinds.node.fields.${k}.label`)}</dt>
      <dd>{v === '' ? <span className="level-missing">{t('workUi.levels.missing')}</span> : v}</dd>
    </div>
  );
}

/* -- Ein Import für diese Ebene ---------------------------------------------------------------------- */

function LevelImport({ ctx, node }: { ctx: WorkCtx; node: WorkNode | undefined }) {
  const t = useT();
  const { store, library, lens, work } = ctx;
  const format = scriptoriumFormat(store, library.name, lens);
  /* Was diese Ebene ist — in derselben Gestalt, in der die KI schreibt (der Rücklauf). */
  const entries = () => {
    const nodes = node === undefined ? work.model.roots : [node, ...node.children];
    const out = nodes.map((n) => store.get(n.id)).filter((e) => e !== undefined);
    if (node === undefined) { const p = store.get(ctx.project.id); if (p !== undefined) out.unshift(p); }
    return out;
  };
  return (
    <section className="level-json" aria-label={t('workUi.levels.importTitle')}>
      <JsonPanel
        summary={t('workUi.levels.importTitle')}
        lead={t('workUi.levels.importLead')}
        fileName={`poziom-${(node?.key ?? node?.id ?? ctx.project.key ?? 'dzielo').slice(0, 40)}.json`}
        exportDoc={() => format.exportDoc(entries())}
        description={format.describe}
        preview={(doc) => {
          const planned = format.plan(doc);
          return 'error' in planned ? planned : { lines: planned.lines, warnings: planned.warnings };
        }}
        importLabel={t('workUi.levels.importButton')}
        onImport={async (doc, stage) => {
          if (ctx.readOnly) throw new WorkspaceError(t('scriptorium.view.json.readOnly'));
          const planned = format.plan(doc);
          if ('error' in planned) throw new WorkspaceError(planned.error);
          return runScriptoriumImport(store, planned as ScriptoriumImportPlan, stage);
        }}
      />
    </section>
  );
}
