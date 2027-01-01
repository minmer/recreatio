/**
 * LESEN UND KOMMENTIEREN (2026-12-06) — eine Einheit (oder das ganze Werk entlang eines Weges) als fortlaufender Text,
 * zusammengesetzt aus den Texten der Knoten darunter, in Lesereihenfolge. Neben jedem Akapit: am ersten Akapit eines
 * Knotens sein Zweck, seine Rolle und sein Kernsatz; je Akapit, welche Begriffe es einführt oder definiert (und wie),
 * die offenen Kommentare, ein Knopf für einen neuen (zur KI); am Knoten seine offenen Befunde. Ein Knoten ohne Prosa
 * zeigt seinen Plan. Ein Text lässt sich mit einer früheren Fassung vergleichen.
 *
 * 2026-12-06 — LESEN MIT DEN ARTEN DER ABSCHNITTE (`workPassages.ts`): der Wortlaut jedes Abschnitts leise in der
 * Farbe seiner Art hinterlegt (CSS Custom Highlight API, `passageHighlight.ts`; ohne sie ein Balken am Rand), das
 * Zeichen der Art am Rand; Marken abschaltbar; Filter: alles / nur eine Art (die anderen Akapity gedämpft oder
 * ausgeblendet). Die Spalte rechts FOLGT dem Akapit, das man liest (IntersectionObserver; j / k: nächster / voriger
 * Abschnitt) und zeigt je Verweis: die Quelle an ihrer Stelle (`SourcePane`), den früheren Teil mit Nummer und
 * Wortlaut, den Eintrag des Wissens mit Definition und erster Einführung. Ein Begriff im Text (oder am Rand) zeigt
 * dasselbe. Text auswählen → „Abschnitt markieren" (`PassagePanel`). „Gelesen" je Einheit (`readAt`, `readSig`).
 *
 * <code>
 *   #/workspace/scriptorium/&lt;id&gt;/&lt;projekt&gt;/czytanie[/&lt;knoten&gt;]
 * </code>
 */

import { useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

import { fmtDate, useT, type T } from '../../core/i18n';
import { useRemembered } from '../../core/prefs';
import { WorkspaceError } from '../../core/session';
import { loadVersions, type VersionRow } from '../../cogita/versions';
import { MARK_HOW, MARK_ROLES, str } from '../../library/libraryKinds';
import { useCiteHow } from '../../library/cite/how';
import { Blocks, countNotes, MarkupLinks, type MarkupLinkTo } from '../../library/markupView';
import { toast } from '../../ui/dialogs';
import { Icon } from '../../ui/icons';
import { entityLabel } from './EntityPick';
import { ParaNotes, ReviewPanel } from './ReviewBox';
import { StageChip } from './LevelView';
import { highlightSupported, registerHighlights, type HighlightSpan } from './passageHighlight';
import { blankPassage, anchorFromSelection, colorOf, KindChip, markOf, PassagePanel, stateLabel, usePassages, verdictLabel } from './PassagePanel';
import { SourcePane } from './SourcePane';
import { textOf, unitsOf, type Register } from './workMarks';
import { linear, nodeStage, pathOf, patchNode, roleLabel, type Placed, type WorkNode } from './workModel';
import { type Passage, type PassageAnalysis, type PassageRef, type PassageStatus } from './workPassages';
import { textSig } from './workProgress';
import { PathPick, pathKeyOf, type WorkCtx } from './WorkView';

/** Was die Leseansicht unter ihren Teilen teilt. */
interface ReadState {
  readonly analysis: PassageAnalysis;
  readonly marks: boolean;
  /** '' alle; sonst der Schlüssel einer Art. */
  readonly filter: string;
  readonly hide: boolean;
  readonly focus: string | null;
  readonly setFocus: (status: PassageStatus) => void;
  readonly setTerm: (id: string) => void;
  readonly draft: { readonly node: string; readonly para: number; readonly text: string } | null;
  readonly setDraft: (d: { node: string; para: number; text: string } | null) => void;
  readonly startEdit: (node: WorkNode, passage: Passage) => void;
}

const byPlace = (a: PassageStatus, b: PassageStatus): number => (a.para ?? -1) - (b.para ?? -1) || (a.from ?? -1) - (b.from ?? -1);

/** Die Abschnitte eines Knotens in Lesereihenfolge. */
const statusesOf = (analysis: PassageAnalysis, node: string): PassageStatus[] => analysis.statuses.filter((s) => s.node === node).sort(byPlace);

export function ReadView({ ctx, selected, filter: initialFilter = '' }: {
  ctx: WorkCtx;
  selected: string | null;
  /** Der Filter beim Öffnen (eine Art) — sonst alles. */
  filter?: string;
}) {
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
  const report = ctx.work.report(pathKey);
  const findings = report?.findings ?? [];
  const analysis = usePassages(ctx);

  const [marksPref, setMarksPref] = useRemembered('scriptorium.work.read.marks', 'on');
  const marks = marksPref !== 'off';
  const [filter, setFilter] = useState(initialFilter);
  const [hide, setHide] = useState(false);
  const [focus, setFocusId] = useState<string | null>(null);
  const [current, setCurrent] = useState<{ node: string; para: number } | null>(null);
  const [term, setTerm] = useState<string | null>(null);
  const [draft, setDraft] = useState<ReadState['draft']>(null);
  const [editing, setEditing] = useState<{ node: WorkNode; passage: Passage } | null>(null);
  const flow = useRef<HTMLDivElement | null>(null);

  /* Alle verankerten Abschnitte der gezeigten Knoten, in Lesereihenfolge (für j / k). */
  const order = useMemo(() => shown.flatMap((p) => statusesOf(analysis, p.node.id))
    .filter((s) => s.para !== null && (filter === '' || s.passage.kind === filter)),
  // eslint-disable-next-line react-hooks/exhaustive-deps
  [analysis, filter, shown.map((p) => p.node.id).join(',')]);
  const focusStatus = focus === null ? undefined : analysis.statuses.find((s) => s.passage.id === focus);
  const goTo = (s: PassageStatus) => {
    setFocusId(s.passage.id);
    setTerm(null);
    if (s.para !== null) {
      setCurrent({ node: s.node, para: s.para });
      document.getElementById(`read-${s.node}-${s.para}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  };
  const step = (dir: 1 | -1) => {
    if (order.length === 0) return;
    const at = focusStatus === undefined ? -1 : order.findIndex((s) => s.passage.id === focusStatus.passage.id);
    let next: PassageStatus | undefined;
    if (at >= 0) next = order[(at + dir + order.length) % order.length];
    else if (current !== null) {
      const pos = (s: PassageStatus) => [placed.findIndex((p) => p.node.id === s.node), s.para ?? 0] as const;
      const here = [placed.findIndex((p) => p.node.id === current.node), current.para] as const;
      const after = (s: PassageStatus) => { const [n, a] = pos(s); return n > here[0] || (n === here[0] && a >= here[1]); };
      next = dir === 1 ? order.find(after) : [...order].reverse().find((s) => !after(s));
    }
    goTo(next ?? (dir === 1 ? order[0]! : order[order.length - 1]!));
  };
  const stepRef = useRef(step);
  stepRef.current = step;

  /* j / k: nächster / voriger Abschnitt — nicht beim Schreiben. */
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (e.ctrlKey || e.metaKey || e.altKey || el?.closest('input, textarea, select, [contenteditable="true"]')) return;
      if (e.key === 'j') { e.preventDefault(); stepRef.current(1); }
      if (e.key === 'k') { e.preventDefault(); stepRef.current(-1); }
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, []);

  /* Die Spalte folgt dem Akapit, das gerade gelesen wird (das oberste im mittleren Band des Fensters). */
  const shownKey = shown.map((p) => p.node.id).join(',');
  useEffect(() => {
    const box = flow.current;
    if (box === null || typeof IntersectionObserver === 'undefined') return undefined;
    const seen = new Map<Element, boolean>();
    const observer = new IntersectionObserver((list) => {
      for (const e of list) seen.set(e.target, e.isIntersecting);
      const top = [...seen.entries()].filter(([, v]) => v).map(([el]) => el as HTMLElement)
        .sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top)[0];
      const node = top?.dataset.node;
      const para = top?.dataset.para;
      if (node !== undefined && para !== undefined) setCurrent((was) => (was?.node === node && was.para === Number(para) ? was : { node, para: Number(para) }));
    }, { rootMargin: '-25% 0px -55% 0px' });
    box.querySelectorAll('.read-row[data-para]').forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [shownKey, filter, hide]);

  const rs: ReadState = {
    analysis, marks, filter, hide, focus,
    setFocus: (s) => { setFocusId(s.passage.id); setTerm(null); if (s.para !== null) setCurrent({ node: s.node, para: s.para }); },
    setTerm: (id) => setTerm(id), draft, setDraft,
    startEdit: (node, passage) => { setEditing({ node, passage }); setDraft(null); }
  };
  /* In der Spalte: der gewählte Abschnitt, sonst die des Akapit, das gelesen wird. */
  const sideList = focusStatus !== undefined ? [focusStatus]
    : current === null ? [] : statusesOf(analysis, current.node).filter((s) => s.para === current.para && (filter === '' || s.passage.kind === filter));
  const currentNode = current === null ? undefined : model.nodes.get(current.node);

  /* Begriffe im Text öffnen die Karte daneben — Einträge des Wissens; andere Links bleiben, wie sie sind. */
  const parent = useContext(MarkupLinks);
  const links: MarkupLinkTo = {
    ...parent,
    hrefOf: (e, at) => (ctx.work.knowledge.get(e.id) !== undefined ? undefined : parent.hrefOf?.(e, at)),
    open: (e) => { if (ctx.work.knowledge.get(e.id) !== undefined || parent.open === undefined) setTerm(e.id); else parent.open(e); }
  };

  return (
    <div className="read-view">
      <div className="work-toolbar">
        <PathPick ctx={ctx} all={false} />
        {root !== undefined && <a className="wk-link-btn" href={ctx.href('czytanie')}>{t('workUi.read.whole')}</a>}
        {root !== undefined && root.parent !== null && <a className="wk-link-btn" href={ctx.href('czytanie', root.parent)}>{t('workUi.read.up')}</a>}
        <label className="pe-check"><input type="checkbox" checked={marks} onChange={(e) => setMarksPref(e.target.checked ? 'on' : 'off')} /><span>{t('workSources.read.marks')}</span></label>
        {model.passageKinds.length > 0 && (
          <label className="wk-field ws-filter">
            <span>{t('workSources.read.filter')}</span>
            <select value={filter} onChange={(e) => { setFilter(e.target.value); setFocusId(null); }}>
              <option value="">{t('workSources.read.filterAll')}</option>
              {model.passageKinds.map((k) => <option key={k.key} value={k.key}>{t('workSources.read.filterKind', { kind: k.name })}</option>)}
            </select>
          </label>
        )}
        {filter !== '' && <label className="pe-check"><input type="checkbox" checked={hide} onChange={(e) => setHide(e.target.checked)} /><span>{t('workSources.read.hideOthers')}</span></label>}
      </div>
      <h1 className="wk-h1 read-title">{root === undefined ? str(ctx.project.data, 'title') || t('work.untitled') : root.title || t('work.untitled')}</h1>
      {shown.length === 0 ? <p className="wk-empty">{t('workUi.read.empty')}</p> : (
        <div className="read-columns">
          <MarkupLinks.Provider value={links}>
            <div className="read-flow" ref={flow}>
              {shown.map((p) => <NodeRead key={p.node.id} ctx={ctx} at={p} depth={p.node.depth - base} findings={findings.filter((f) => f.node === p.node.id)} rs={rs} t={t} />)}
            </div>
          </MarkupLinks.Provider>
          <aside className="read-side" aria-label={t('workSources.side.label')}>
            <div className="read-side-nav">
              <button type="button" className="wk-link-btn" disabled={order.length === 0} title={t('workSources.side.prevKey')} onClick={() => step(-1)}>{t('workSources.side.prev')}</button>
              <span className="lib-meta">{t('workSources.side.count', { count: order.length })}</span>
              <button type="button" className="wk-link-btn" disabled={order.length === 0} title={t('workSources.side.nextKey')} onClick={() => step(1)}>{t('workSources.side.next')}</button>
              {focusStatus !== undefined && <button type="button" className="wk-link-btn" onClick={() => setFocusId(null)}>{t('workSources.side.follow')}</button>}
            </div>
            {editing !== null ? (
              <PassagePanel key={editing.passage.id} ctx={ctx} node={editing.node} passage={editing.passage} onDone={() => setEditing(null)} />
            ) : (
              <>
                {term !== null && <TermCard ctx={ctx} id={term} register={report?.register} placed={placed} onClose={() => setTerm(null)} t={t} />}
                {sideList.length === 0 && term === null && (
                  <p className="wk-empty">{currentNode === undefined ? t('workSources.side.empty') : t('workSources.side.nonePara', { para: (current?.para ?? 0) + 1 })} {!ctx.readOnly && t('workSources.side.selectHint')}</p>
                )}
                {sideList.map((s) => (
                  <PassageSide key={s.passage.id} ctx={ctx} status={s} placed={placed} analysis={analysis} report={report?.register}
                    onEdit={() => { const n = model.nodes.get(s.node); if (n !== undefined) setEditing({ node: n, passage: s.passage }); }} onTerm={setTerm} t={t} />
                ))}
              </>
            )}
          </aside>
        </div>
      )}
    </div>
  );
}

/* -- Ein Knoten im Lesefluss ------------------------------------------------------------------------ */

function NodeRead({ ctx, at, depth, findings, rs, t }: { ctx: WorkCtx; at: Placed; depth: number; findings: readonly { readonly id: string; readonly message: string; readonly weight: string }[]; rs: ReadState; t: T }) {
  const { store, work, lens } = ctx;
  const { model, knowledge, occurrences } = work;
  const node = at.node;
  const [comment, setComment] = useState<number | undefined>(undefined);
  const [compare, setCompare] = useState(false);
  const units = unitsOf(node, store);
  const text = textOf(node, store);
  const prose = units.some((u) => u.kind !== 'point');
  const blocks = useMemo(() => units.map((u) => u.blocks), [units]);
  const how = useCiteHow(ctx.project, store);
  const notes = useMemo(() => countNotes(blocks, store, how), [blocks, store, how]);
  const H = depth <= 0 ? 'h2' : depth === 1 ? 'h3' : 'h4';
  const here = occurrences.filter((o) => o.node === node.id && o.source !== 'plan' && (o.role === 'intro' || o.role === 'def' || o.role === 'ex'));
  const markRole = (r: string) => MARK_ROLES.find((m) => m.value === r)?.label ?? r;
  const howLabel = (h: string) => MARK_HOW.find((m) => m.value === h)?.label ?? h;
  const label = (id: string) => entityLabel(id, knowledge, lens) ?? t('work.check.someEntry');
  const statuses = statusesOf(rs.analysis, node.id);
  const planned = statuses.filter((s) => s.anchoring === 'plan');
  const detached = statuses.filter((s) => s.anchoring === 'detached');
  const body = text === undefined ? '' : str(text.data, 'body');
  const read = node.readAt !== '' && node.readSig === textSig(body);
  const readChanged = node.readAt !== '' && !read;
  const supported = highlightSupported();

  const markRead = async () => {
    const entry = store.get(node.id);
    if (entry === undefined) return;
    try {
      await store.save(patchNode(entry, read ? { readAt: '', readSig: '' } : { readAt: new Date().toISOString(), readSig: textSig(body) }));
    } catch (e) {
      toast(e instanceof WorkspaceError ? e.message : t('workSources.read.saveFailed'), { kind: 'error' });
    }
  };

  const statusLine = (s: PassageStatus) => (
    <li key={s.passage.id}>
      <button type="button" className="wk-link-btn ws-side-pick" onClick={() => (ctx.readOnly ? rs.setFocus(s) : rs.startEdit(node, s.passage))}>
        <KindChip kind={s.kind} keyName={s.passage.kind} t={t} />
      </button>{' '}
      <span>{s.passage.plan ? s.passage.says || t('workSources.read.noSays') : s.passage.at}</span>
    </li>
  );
  const head = (
    <div className="read-margin-head">
      <StageChip stage={nodeStage(node, store)} t={t} />
      {node.role !== '' && <span className="work-role">{roleLabel(model, node.role, t.lang)}</span>}
      {node.purpose !== '' && <p><strong>{t('libraryKinds.node.fields.purpose.label')}:</strong> {node.purpose}</p>}
      {node.synopsis !== '' && <p><strong>{t('libraryKinds.node.fields.synopsis.label')}:</strong> {node.synopsis}</p>}
      {findings.length > 0 && (
        <ul className="read-findings">{findings.slice(0, 5).map((f) => <li key={f.id} className={`is-${f.weight}`}>{f.message}</li>)}</ul>
      )}
      {planned.length > 0 && (
        <div className="ws-planned">
          <span className="lib-meta">{t('workSources.read.planned', { count: planned.length })}</span>
          <ul className="read-concepts">{planned.map(statusLine)}</ul>
        </div>
      )}
      {detached.length > 0 && (
        <div className="ws-detached">
          <span className="lib-meta">{t('workSources.read.detached', { count: detached.length })}</span>
          <ul className="read-concepts">{detached.map(statusLine)}</ul>
        </div>
      )}
    </div>
  );

  return (
    <section className={`read-node is-d${Math.min(depth, 4)}`} id={`read-${node.id}`}>
      <H className="read-heading">
        <span className="work-num">{at.number}</span> {node.title || t('work.untitled')}
        <a className="wk-link-btn read-edit" href={ctx.href('struktura', node.id)} aria-label={t('workUi.levels.edit')}><Icon name="edit" /></a>
        {node.children.length > 0 && <a className="wk-link-btn read-edit" href={ctx.href('czytanie', node.id)}>{t('workUi.read.only')}</a>}
        {statuses.length > 0 && <a className="wk-link-btn read-edit" href={ctx.href('zrodla', node.id)}>{t('workSources.read.check')}</a>}
        {read && <span className="ws-read-chip">{t('workSources.read.readOn', { at: fmtDate(new Date(node.readAt), { day: 'numeric', month: 'short' }, t.lang) })}</span>}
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
        const onPara = statuses.filter((s) => s.para === u.index && s.anchoring !== 'detached' && s.anchoring !== 'plan');
        const matching = rs.filter === '' ? onPara : onPara.filter((s) => s.passage.kind === rs.filter);
        /* Unmarkiertes zählt als die Art für Unmarkiertes. */
        const inFilter = rs.filter === '' || matching.length > 0 || (onPara.length === 0 && rs.filter === model.defaultKind);
        if (!inFilter && rs.hide) return null;
        const spans: HighlightSpan[] = rs.marks ? matching.filter((s) => s.from !== null && s.to !== null)
          .map((s) => ({ from: s.from!, to: s.to!, color: colorOf(s.kind) })) : [];
        const first = matching[0];
        const bar = rs.marks && !supported && first !== undefined ? ` pk-bar pk-bar-${colorOf(first.kind)}` : '';
        const isDraft = rs.draft !== null && rs.draft.node === node.id && rs.draft.para === u.index;
        return (
          <div key={u.index} className={`read-row is-${u.kind}${inFilter ? '' : ' is-dimmed'}${bar}${matching.some((s) => s.passage.id === rs.focus) ? ' is-focus' : ''}`}
            id={`read-${node.id}-${u.index}`} data-node={node.id} data-para={u.index}>
            <ParaText owner={`${node.id}-${u.index}`} plain={u.plain} spans={spans}
              onSelect={ctx.readOnly || node.virtual ? undefined : (s) => rs.setDraft(s === '' ? null : { node: node.id, para: u.index, text: s })}>
              <Blocks blocks={u.blocks} look={store} notes={notes} prefix={`r${node.id.slice(-6)}-`} />
            </ParaText>
            <aside className="read-margin">
              {i === 0 && head}
              <span className="read-para">{t('workUi.course.para', { n: u.index + 1 })}</span>
              {rs.marks && matching.length > 0 && (
                <ul className="ws-para-marks">
                  {matching.map((s) => (
                    <li key={s.passage.id}>
                      <button type="button" className={`pk-mark pk-c-${colorOf(s.kind)}${s.passage.id === rs.focus ? ' is-on' : ''}`} title={s.kind?.name ?? s.passage.kind} onClick={() => rs.setFocus(s)}>
                        <span aria-hidden="true">{markOf(s.kind, s.passage.kind)}</span>
                        <span className="ws-mark-name">{s.kind?.name ?? s.passage.kind}</span>
                        {s.check !== 'open' && <span className={`ws-state is-${s.check}`}>{stateLabel(s.check, t)}</span>}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              {concepts.length > 0 && (
                <ul className="read-concepts">
                  {concepts.map((o, k) => <li key={`${o.entity}-${k}`}><button type="button" className={`course-word is-${o.role} ws-term-btn`} onClick={() => rs.setTerm(o.entity)}>{label(o.entity)}</button> <span className="lib-meta">{markRole(o.role)}{o.how === undefined ? '' : ` · ${howLabel(o.how)}`}</span></li>)}
                </ul>
              )}
              <ParaNotes node={node} para={u.index} t={t} />
              {isDraft && (
                <button type="button" className="wk-btn wk-btn-small ws-mark-btn"
                  onClick={() => rs.startEdit(node, blankPassage(model.defaultKind || model.passageKinds[0]?.key || '', anchorFromSelection(rs.draft!.text)))}>
                  {t('workSources.read.markPassage')}
                </button>
              )}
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
          <div className="wk-actions">
            {!ctx.readOnly && !node.virtual && (
              <button type="button" className={`wk-btn wk-btn-small${read ? ' wk-btn-line' : ''}`} aria-pressed={read} onClick={() => void markRead()}>
                {read ? t('workSources.read.unmarkRead') : t('workSources.read.markRead')}
              </button>
            )}
            {readChanged && <span className="lib-meta">{t('workSources.read.changedSince', { at: fmtDate(new Date(node.readAt), { day: 'numeric', month: 'short' }, t.lang) })}</span>}
            <button type="button" className="wk-link-btn" aria-expanded={compare} onClick={() => setCompare(!compare)}>{t('workUi.read.compare')}</button>
          </div>
          {compare && <VersionCompare ctx={ctx} textId={text.id} body={body} t={t} />}
        </div>
      )}
    </section>
  );
}

/** Der Text eines Akapit — mit den hinterlegten Abschnitten; eine Auswahl darin wird gemeldet. */
function ParaText({ owner, plain, spans, onSelect, children }: {
  owner: string;
  plain: string;
  spans: readonly HighlightSpan[];
  onSelect?: (text: string) => void;
  children: ReactNode;
}) {
  const el = useRef<HTMLDivElement | null>(null);
  const key = spans.map((s) => `${s.from}-${s.to}-${s.color}`).join(',');
  useEffect(() => registerHighlights(owner, el.current, plain, spans),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [owner, plain, key]);
  const pick = () => {
    if (onSelect === undefined) return;
    const sel = window.getSelection();
    const box = el.current;
    if (sel === null || box === null || sel.isCollapsed || !box.contains(sel.anchorNode) || !box.contains(sel.focusNode)) { onSelect(''); return; }
    onSelect(sel.toString());
  };
  return <div className="read-text" ref={el} onMouseUp={pick} onKeyUp={pick}>{children}</div>;
}

/* -- Die Spalte daneben ----------------------------------------------------------------------------- */

function PassageSide({ ctx, status, placed, analysis, report, onEdit, onTerm, t }: {
  ctx: WorkCtx;
  status: PassageStatus;
  placed: readonly Placed[];
  analysis: PassageAnalysis;
  report: Register | undefined;
  onEdit: () => void;
  onTerm: (id: string) => void;
  t: T;
}) {
  const p = status.passage;
  const node = ctx.work.model.nodes.get(status.node);
  const num = placed.find((x) => x.node.id === status.node)?.number;
  return (
    <article className={`ws-side-item pk-edge pk-c-${colorOf(status.kind)}`}>
      <header className="ws-side-head">
        <KindChip kind={status.kind} keyName={p.kind} t={t} />
        <span className={`ws-state is-${status.check}`}>{stateLabel(status.check, t)}</span>
        {num !== undefined && status.para !== null && <span className="lib-meta">{t('workSources.side.where', { number: num, para: status.para + 1 })}</span>}
        {!ctx.readOnly && node !== undefined && !node.virtual && <button type="button" className="wk-link-btn" onClick={onEdit}>{t('common.edit')}</button>}
      </header>
      {status.kind?.says !== undefined && status.kind.says !== '' && <p className="lib-meta">{status.kind.says}</p>}
      {p.at !== '' && <blockquote className="ws-side-words">{p.at}</blockquote>}
      {p.says !== '' && <p><strong>{t('libraryKinds.passageItem.says.label')}:</strong> {p.says}</p>}
      {status.anchoring === 'detached' && <p className="wk-note">{t('workSources.side.detached')}</p>}
      {status.anchoring === 'moved' && <p className="lib-meta">{t('workSources.side.moved')}</p>}
      {p.verdictNote !== '' && <p className="lib-meta">{p.verdictNote}</p>}
      {p.proposal !== '' && <p className="ws-proposal-line"><span className="review-note-by">{t('workSources.proposal.by')}</span> {verdictLabel(p.proposal, t)}{p.proposalNote === '' ? '' : ` — ${p.proposalNote}`}</p>}
      {p.refs.length === 0 && <p className="wk-empty">{t('workSources.panel.noRefs')}</p>}
      {p.refs.map((r, i) => <RefView key={`${r.to}-${r.target}-${i}`} ctx={ctx} r={r} placed={placed} analysis={analysis} report={report} onTerm={onTerm} t={t} />)}
    </article>
  );
}

function RefView({ ctx, r, placed, analysis, report, onTerm, t }: {
  ctx: WorkCtx;
  r: PassageRef;
  placed: readonly Placed[];
  analysis: PassageAnalysis;
  report: Register | undefined;
  onTerm: (id: string) => void;
  t: T;
}) {
  if (r.to === 'source') {
    return <section className="ws-ref-view is-source"><h4 className="ws-ref-head">{t('workSources.refTo.source')}</h4><SourcePane look={ctx.store} target={r.target} place={r.place} note={r.note} /></section>;
  }
  if (r.to === 'part') return <PartRef ctx={ctx} r={r} placed={placed} analysis={analysis} t={t} />;
  const id = r.target.replace(/^@/u, '');
  return (
    <section className="ws-ref-view is-entry">
      <h4 className="ws-ref-head">{t('workSources.refTo.entry')}</h4>
      <EntryFacts ctx={ctx} id={id} register={report} placed={placed} t={t} />
      {r.note !== '' && <p className="lib-meta">{r.note}</p>}
      <button type="button" className="wk-link-btn" onClick={() => onTerm(id)}>{t('workSources.side.followTerm')}</button>
    </section>
  );
}

/** Ein früherer Teil: Nummer, Titel, und der Wortlaut (der genannte Abschnitt, sonst der Anfang). */
function PartRef({ ctx, r, placed, analysis, t }: { ctx: WorkCtx; r: PassageRef; placed: readonly Placed[]; analysis: PassageAnalysis; t: T }) {
  const node = ctx.work.model.nodes.get(r.target);
  if (node === undefined) return <section className="ws-ref-view is-part is-missing"><p className="wk-empty">{t('workSources.panel.unresolved', { target: r.target })}</p></section>;
  const num = placed.find((x) => x.node.id === node.id)?.number;
  const named = r.place === '' ? undefined : analysis.statuses.find((s) => s.node === node.id && s.passage.id === r.place);
  const units = unitsOf(node, ctx.store);
  const para = named?.para ?? null;
  const words = named !== undefined ? (named.passage.at || named.passage.says)
    : node.synopsis || node.purpose || (units[0]?.plain ?? '');
  const clip = (s: string) => (s.length > 360 ? `${s.slice(0, 359)}…` : s);
  return (
    <section className="ws-ref-view is-part">
      <h4 className="ws-ref-head">{t('workSources.refTo.part')}</h4>
      <p><a href={ctx.href('czytanie', node.id)}><span className="work-num">{num ?? ''}</span> {node.title || t('work.untitled')}</a>
        {para !== null && <span className="lib-meta"> · {t('workUi.course.para', { n: para + 1 })}</span>}</p>
      {words !== '' && <blockquote className="ws-side-words">{clip(words)}</blockquote>}
      {r.note !== '' && <p className="lib-meta">{r.note}</p>}
    </section>
  );
}

/** Ein Eintrag des Wissens: Name, Art, Definition, wo und wie er eingeführt wird. */
function EntryFacts({ ctx, id, register, placed, t }: { ctx: WorkCtx; id: string; register: Register | undefined; placed: readonly Placed[]; t: T }) {
  const e = ctx.work.knowledge.get(id);
  const label = entityLabel(id, ctx.work.knowledge, ctx.lens);
  const reg = register?.byEntity.get(id);
  const first = reg?.first ?? null;
  const def = reg?.roles.def[0];
  const where = (node: string, para: number | undefined) => {
    const p = placed.find((x) => x.node.id === node);
    return p === undefined ? null : (
      <a href={ctx.href('czytanie', node)}>{p.number} {p.node.title || t('work.untitled')}{para === undefined ? '' : ` · ${t('workUi.course.para', { n: para + 1 })}`}</a>
    );
  };
  const how = first?.how === undefined ? undefined : MARK_HOW.find((m) => m.value === first.how)?.label;
  return (
    <div className="ws-entry">
      <p><strong>{label ?? t('work.check.someEntry')}</strong>{e?.kind !== undefined && e.kind !== '' && <span className="lib-meta"> · {e.kind}</span>}</p>
      {e !== undefined && (e.definition || e.description) !== '' && <p>{e.definition || e.description}</p>}
      {e === undefined && <p className="lib-meta">{t('workSources.term.notKnowledge')}</p>}
      {first !== null ? <p className="lib-meta">{t('workSources.term.introduced')} {where(first.node, first.para)}{how === undefined ? '' : ` · ${how}`}</p>
        : <p className="lib-meta">{t('workSources.term.notIntroduced')}</p>}
      {def !== undefined && (def.node !== first?.node || def.para !== first?.para) && <p className="lib-meta">{t('workSources.term.defined')} {where(def.node, def.para)}</p>}
      {reg !== undefined && <p className="lib-meta">{t('workSources.term.uses', { count: reg.roles.use.length + reg.roles.recall.length })}</p>}
    </div>
  );
}

function TermCard({ ctx, id, register, placed, onClose, t }: { ctx: WorkCtx; id: string; register: Register | undefined; placed: readonly Placed[]; onClose: () => void; t: T }) {
  return (
    <article className="ws-side-item ws-term">
      <header className="ws-side-head">
        <span className="lib-meta">{t('workSources.term.title')}</span>
        <button type="button" className="wk-link-btn" aria-label={t('common.close')} onClick={onClose}>×</button>
      </header>
      <EntryFacts ctx={ctx} id={id} register={register} placed={placed} t={t} />
    </article>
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
