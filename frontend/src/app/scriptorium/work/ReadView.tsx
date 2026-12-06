/**
 * LESEN UND KOMMENTIEREN (2026-12-06) — eine Einheit (oder das ganze Werk entlang eines Weges) als fortlaufender Text,
 * zusammengesetzt aus den Texten der Knoten darunter, in Lesereihenfolge. Neben jedem Akapit: am ersten Akapit eines
 * Knotens sein Zweck, seine Rolle und sein Kernsatz; je Akapit, welche Begriffe es einführt oder definiert (und wie),
 * die offenen Kommentare, ein Knopf für einen neuen (zur KI); am Knoten seine offenen Befunde. Ein Knoten ohne Prosa
 * zeigt seinen Plan. Ein Text lässt sich mit einer früheren Fassung vergleichen.
 *
 * <code>
 *   #/workspace/scriptorium/&lt;id&gt;/&lt;projekt&gt;/czytanie[/&lt;knoten&gt;]
 * </code>
 */

import { useEffect, useMemo, useState } from 'react';

import { fmtDate, useT, type T } from '../../core/i18n';
import { WorkspaceError } from '../../core/session';
import { loadVersions, type VersionRow } from '../../cogita/versions';
import { MARK_HOW, MARK_ROLES, str } from '../../library/libraryKinds';
import { Blocks, countNotes } from '../../library/markupView';
import { Icon } from '../../ui/icons';
import { entityLabel } from './EntityPick';
import { ParaNotes, ReviewPanel } from './ReviewBox';
import { StageChip } from './LevelView';
import { textOf, unitsOf } from './workMarks';
import { linear, nodeStage, pathOf, roleLabel, type Placed } from './workModel';
import { PathPick, pathKeyOf, type WorkCtx } from './WorkView';

export function ReadView({ ctx, selected }: { ctx: WorkCtx; selected: string | null }) {
  const t = useT();
  const { model } = ctx.work;
  const pathKey = pathKeyOf(ctx);
  const placed = useMemo(() => linear(model, pathOf(model, pathKey)), [model, pathKey]);
  const start = selected === null ? -1 : placed.findIndex((p) => p.node.id === selected);
  const shown: Placed[] = [];
  if (start < 0) shown.push(...placed);
  else { shown.push(placed[start]); for (let i = start + 1; i < placed.length && placed[i].node.depth > placed[start].node.depth; i += 1) shown.push(placed[i]); }
  const root = start < 0 ? undefined : placed[start].node;
  const base = root?.depth ?? 0;
  const findings = ctx.work.report(pathKey)?.findings ?? [];

  return (
    <div className="read-view">
      <div className="work-toolbar">
        <PathPick ctx={ctx} all={false} />
        {root !== undefined && <a className="wk-link-btn" href={ctx.href('czytanie')}>{t('workUi.read.whole')}</a>}
        {root !== undefined && root.parent !== null && <a className="wk-link-btn" href={ctx.href('czytanie', root.parent)}>{t('workUi.read.up')}</a>}
      </div>
      <h1 className="wk-h1 read-title">{root === undefined ? str(ctx.project.data, 'title') || t('work.untitled') : root.title || t('work.untitled')}</h1>
      {shown.length === 0 ? <p className="wk-empty">{t('workUi.read.empty')}</p> : (
        <div className="read-flow">
          {shown.map((p) => <NodeRead key={p.node.id} ctx={ctx} at={p} depth={p.node.depth - base} findings={findings.filter((f) => f.node === p.node.id)} t={t} />)}
        </div>
      )}
    </div>
  );
}

function NodeRead({ ctx, at, depth, findings, t }: { ctx: WorkCtx; at: Placed; depth: number; findings: readonly { readonly id: string; readonly message: string; readonly weight: string }[]; t: T }) {
  const { store, work, lens } = ctx;
  const { model, knowledge, occurrences } = work;
  const node = at.node;
  const [comment, setComment] = useState<number | undefined>(undefined);
  const [compare, setCompare] = useState(false);
  const units = unitsOf(node, store);
  const text = textOf(node, store);
  const prose = units.some((u) => u.kind !== 'point');
  const blocks = useMemo(() => units.map((u) => u.blocks), [units]);
  const notes = useMemo(() => countNotes(blocks, store), [blocks, store]);
  const H = depth <= 0 ? 'h2' : depth === 1 ? 'h3' : 'h4';
  const here = occurrences.filter((o) => o.node === node.id && o.source !== 'plan' && (o.role === 'intro' || o.role === 'def' || o.role === 'ex'));
  const markRole = (r: string) => MARK_ROLES.find((m) => m.value === r)?.label ?? r;
  const howLabel = (h: string) => MARK_HOW.find((m) => m.value === h)?.label ?? h;
  const label = (id: string) => entityLabel(id, knowledge, lens) ?? t('work.check.someEntry');
  const head = (
    <div className="read-margin-head">
      <StageChip stage={nodeStage(node, store)} t={t} />
      {node.role !== '' && <span className="work-role">{roleLabel(model, node.role)}</span>}
      {node.purpose !== '' && <p><strong>{t('libraryKinds.node.fields.purpose.label')}:</strong> {node.purpose}</p>}
      {node.synopsis !== '' && <p><strong>{t('libraryKinds.node.fields.synopsis.label')}:</strong> {node.synopsis}</p>}
      {findings.length > 0 && (
        <ul className="read-findings">{findings.slice(0, 5).map((f) => <li key={f.id} className={`is-${f.weight}`}>{f.message}</li>)}</ul>
      )}
    </div>
  );

  return (
    <section className={`read-node is-d${Math.min(depth, 4)}`} id={`read-${node.id}`}>
      <H className="read-heading">
        <span className="work-num">{at.number}</span> {node.title || t('work.untitled')}
        <a className="wk-link-btn read-edit" href={ctx.href('struktura', node.id)} aria-label={t('workUi.levels.edit')}><Icon name="edit" /></a>
        {node.children.length > 0 && <a className="wk-link-btn read-edit" href={ctx.href('czytanie', node.id)}>{t('workUi.read.only')}</a>}
      </H>
      {!prose ? (
        <div className="read-row">
          <div className="read-text read-plan">
            {node.synopsis !== '' || node.purpose !== '' ? <p>{node.synopsis || node.purpose}</p> : null}
            {units.length > 0 && <ol className="work-plain">{units.map((u) => <li key={u.index}>{u.plain}</li>)}</ol>}
            {node.children.length === 0 && <p className="wk-empty">{t('workUi.read.notWritten')}</p>}
          </div>
          <aside className="read-margin">{head}</aside>
        </div>
      ) : units.map((u, i) => {
        const concepts = here.filter((o) => o.para === u.index);
        return (
          <div key={u.index} className={`read-row is-${u.kind}`} id={`read-${node.id}-${u.index}`}>
            <div className="read-text">
              <Blocks blocks={u.blocks} look={store} notes={notes} prefix={`r${node.id.slice(-6)}-`} />
            </div>
            <aside className="read-margin">
              {i === 0 && head}
              <span className="read-para">{t('workUi.course.para', { n: u.index + 1 })}</span>
              {concepts.length > 0 && (
                <ul className="read-concepts">
                  {concepts.map((o, k) => <li key={`${o.entity}-${k}`}><span className={`course-word is-${o.role}`}>{label(o.entity)}</span> <span className="lib-meta">{markRole(o.role)}{o.how === undefined ? '' : ` · ${howLabel(o.how)}`}</span></li>)}
                </ul>
              )}
              <ParaNotes node={node} para={u.index} t={t} />
              {!ctx.readOnly && !node.virtual && (
                <button type="button" className="wk-link-btn read-comment" onClick={() => setComment(comment === u.index ? undefined : u.index)}><Icon name="chat" />{t('workUi.read.comment')}</button>
              )}
            </aside>
            {comment === u.index && <div className="read-comment-panel"><ReviewPanel ctx={ctx} node={node} paras={units.length} para={u.index} /></div>}
          </div>
        );
      })}
      {prose && text !== undefined && (
        <div className="read-tools">
          <button type="button" className="wk-link-btn" aria-expanded={compare} onClick={() => setCompare(!compare)}>{t('workUi.read.compare')}</button>
          {compare && <VersionCompare ctx={ctx} textId={text.id} body={str(text.data, 'body')} t={t} />}
        </div>
      )}
    </section>
  );
}

/* -- Eine frühere Fassung ------------------------------------------------------------------------- */

/** Die Absätze eines Zapis, wie sie dastehen (leere Zeilen trennen). */
const parasOf = (body: string): string[] => body.split(/\n\s*\n/u).map((s) => s.trim()).filter((s) => s !== '');

function VersionCompare({ ctx, textId, body, t }: { ctx: WorkCtx; textId: string; body: string; t: T }) {
  const [versions, setVersions] = useState<readonly VersionRow[] | null | undefined>(undefined);
  const [old, setOld] = useState<{ version: number; body: string } | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    void loadVersions(ctx.store.libraryId, textId).then((r) => { if (alive) setVersions(r.versions); }, () => { if (alive) setVersions([]); });
    return () => { alive = false; };
  }, [ctx.store.libraryId, textId]);
  const open = async (row: VersionRow) => {
    setFailed(null);
    try {
      const doc = await ctx.store.version(textId, row);
      if (doc === null) throw new Error(t('workUi.read.versionUnreadable'));
      setOld({ version: row.version, body: typeof doc.data.body === 'string' ? doc.data.body : '' });
    } catch (e) {
      setFailed(e instanceof WorkspaceError || e instanceof Error ? e.message : t('workUi.read.versionUnreadable'));
    }
  };
  const now = parasOf(body);
  const before = old === null ? [] : parasOf(old.body);
  return (
    <div className="read-versions">
      {versions === null || versions === undefined ? <p className="wk-note">{t('common.loading')}</p>
        : versions.length === 0 ? <p className="wk-empty">{t('workUi.read.noVersions')}</p> : (
          <ul className="read-version-list">
            {versions.map((v) => (
              <li key={v.version}>
                <button type="button" className={`wk-link-btn${old?.version === v.version ? ' is-on' : ''}`} onClick={() => void open(v)}>
                  {t('workUi.read.version', { n: v.version, at: fmtDate(new Date(v.writtenAt), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }, t.lang) })}
                </button>
              </li>
            ))}
          </ul>
        )}
      {failed !== null && <p className="wk-error">{failed}</p>}
      {old !== null && (
        <ol className="read-diff">
          {now.map((p, i) => <li key={`n${i}`} className={before.includes(p) ? 'is-same' : 'is-new'}>{p}</li>)}
          {before.filter((p) => !now.includes(p)).map((p, i) => <li key={`o${i}`} className="is-gone">{p}</li>)}
        </ol>
      )}
      {old !== null && <p className="wk-note">{t('workUi.read.diffLegend', { added: now.filter((p) => !before.includes(p)).length, removed: before.filter((p) => !now.includes(p)).length })}</p>}
    </div>
  );
}
