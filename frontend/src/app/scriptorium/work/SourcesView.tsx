/**
 * QUELLEN PRÜFEN (2026-12-06) — der Reiter `zrodla` eines Werks.
 *
 * <code>
 *   #/workspace/scriptorium/&lt;id&gt;/&lt;projekt&gt;/zrodla[/&lt;knoten&gt;]
 * </code>
 *
 * (a) DER ÜBERBLICK je Ebene und je Einheit (Baum in Lesereihenfolge): Aussagen, mit Quelle, bestätigt, nicht
 *     gestützt, widerspricht, zu prüfen, offen, seit der Prüfung geändert, Vorschläge der KI — mit einem Balken; ein
 *     Klick öffnet die Einheit.
 * (b) EINE EINHEIT NEBENEINANDER: ihre Abschnitte in Reihenfolge (auch die des Plans, als „geplant"), je Abschnitt
 *     Wortlaut, Art, Verweise — und daneben die Quelle(n) an der Stelle (`SourcePane`). Das Urteil des Autors mit
 *     Notiz (gespeichert sofort, `verdictSig` = Gestalt jetzt), der Vorschlag der KI mit Grund: übernehmen / verwerfen.
 *     „Nächste offene Aussage" geht durch, was noch zu tun ist — auch in die nächste Einheit.
 * (c) FEHLENDE QUELLEN: Verweise, die nicht aufgehen (das Werk fehlt in der Bibliothek), und Werke ohne vollen Text —
 *     mit dem Weg, sie hinzuzufügen.
 */

import { useState } from 'react';

import { useT, type T } from '../../core/i18n';
import { str } from '../../library/libraryKinds';
import { KindChip, PassagePanel, ProposalBox, acceptProposal, rejectProposal, savePassage, stateLabel, usePassages, VerdictButtons, withVerdict } from './PassagePanel';
import { addSourcePath, entryPage, SourcePane } from './SourcePane';
import { levelOf, linear, pathOf, type Placed, type WorkNode } from './workModel';
import { NO_COUNTS, type Passage, type PassageAnalysis, type PassageCounts, type PassageStatus } from './workPassages';
import { PathPick, pathKeyOf, type WorkCtx } from './WorkView';

/** Was noch zu tun ist: offen, geändert, „zu prüfen" — oder ein Vorschlag der KI wartet. */
export const isOpenClaim = (s: PassageStatus): boolean =>
  !s.passage.plan && (s.check === 'open' || s.check === 'stale' || s.check === 'check' || s.proposalWaiting);

const openCount = (c: PassageCounts): number => c.open + c.stale + c.check + c.proposals;

/** In der Reihenfolge der Einheit: Text nach Akapit und Stelle, dann der Plan, dann Abgelöstes. */
export function unitOrder(list: readonly PassageStatus[]): PassageStatus[] {
  const rank = (s: PassageStatus) => (s.anchoring === 'plan' ? 1 : s.anchoring === 'detached' ? 2 : 0);
  return [...list].sort((a, b) => rank(a) - rank(b) || (a.para ?? 0) - (b.para ?? 0) || (a.from ?? 0) - (b.from ?? 0));
}

export function SourcesView({ ctx, selected }: { ctx: WorkCtx; selected: string | null }) {
  const t = useT();
  const { model } = ctx.work;
  const analysis = usePassages(ctx);
  const placed = linear(model, pathOf(model, pathKeyOf(ctx)));
  const node = selected === null ? undefined : model.nodes.get(selected);
  const total = analysis.overview.total;
  const kinds = model.passageKinds.length;

  return (
    <div className="ws-view">
      <div className="work-toolbar">
        <PathPick ctx={ctx} all={false} />
        {node !== undefined && <a className="wk-link-btn" href={ctx.href('zrodla')}>{t('workSources.overview.back')}</a>}
        {node !== undefined && <a className="wk-link-btn" href={ctx.href('czytanie', node.id)}>{t('workSources.overview.read')}</a>}
      </div>
      {kinds === 0 && <p className="wk-note">{t('workSources.overview.noKinds')} <a href={ctx.href('ustawienia')}>{t('workSources.panel.toSettings')}</a></p>}
      {node !== undefined && <UnitCheck ctx={ctx} node={node} analysis={analysis} placed={placed} t={t} />}
      <section className="ws-overview">
        <h2 className="wk-h2">{t('workSources.overview.title')}</h2>
        <p className="lib-meta">{t('workSources.overview.lead')}</p>
        <CountsLine counts={total} t={t} />
        {analysis.overview.levels.length > 0 && (
          <table className="ws-table ws-levels">
            <thead><CountsHead first={t('workSources.overview.level')} t={t} /></thead>
            <tbody>
              {analysis.overview.levels.map((l) => (
                <tr key={l.depth}>
                  <th scope="row">{levelOf(model, l.depth).name || t('workSources.overview.levelN', { n: l.depth + 1 })}</th>
                  <CountsCells c={l.counts} t={t} />
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <OverviewTree ctx={ctx} placed={placed} analysis={analysis} selected={selected} t={t} />
      </section>
      <MissingSources ctx={ctx} analysis={analysis} t={t} />
    </div>
  );
}

/* -- Zahlen und Balken ------------------------------------------------------------------------------ */

const COLS = ['claims', 'withSource', 'confirmed', 'unsupported', 'contradicts', 'check', 'open', 'stale', 'proposals'] as const;

function CountsHead({ first, t }: { first: string; t: T }) {
  return (
    <tr>
      <th scope="col">{first}</th>
      {COLS.map((c) => <th key={c} scope="col" className={`ws-col is-${c}`}>{t(`workSources.count.${c}`)}</th>)}
      <th scope="col" className="ws-col-bar"><span className="ws-sr">{t('workSources.overview.bar')}</span></th>
    </tr>
  );
}

function CountsCells({ c, t }: { c: PassageCounts; t: T }) {
  return (
    <>
      {COLS.map((k) => <td key={k} className={`ws-col is-${k}${c[k] > 0 && k !== 'claims' && k !== 'withSource' ? ' has' : ''}`}>{c[k] === 0 ? '' : c[k]}</td>)}
      <td className="ws-col-bar"><Bar c={c} t={t} /></td>
    </>
  );
}

/** Der Balken: bestätigt · zu prüfen/geändert · nicht gestützt/widerspricht · offen. SVG — ohne Stil im Code. */
function Bar({ c, t }: { c: PassageCounts; t: T }) {
  if (c.claims === 0) return null;
  const parts: [string, number][] = [['ok', c.confirmed], ['warn', c.check + c.stale], ['bad', c.unsupported + c.contradicts], ['open', c.open]];
  let x = 0;
  return (
    <svg className="ws-bar" viewBox="0 0 100 8" preserveAspectRatio="none" role="img"
      aria-label={t('workSources.overview.barLabel', { confirmed: c.confirmed, claims: c.claims })}>
      {parts.map(([cls, n]) => {
        const w = (n / c.claims) * 100;
        const r = <rect key={cls} className={`is-${cls}`} x={x} y={0} width={w} height={8} />;
        x += w;
        return r;
      })}
    </svg>
  );
}

function CountsLine({ counts: c, t }: { counts: PassageCounts; t: T }) {
  if (c.claims === 0) return <p className="wk-empty">{t('workSources.overview.none')}</p>;
  return (
    <div className="ws-total">
      <p>{t('workSources.overview.total', { count: c.claims, sourced: c.withSource, confirmed: c.confirmed })}</p>
      <Bar c={c} t={t} />
      <ul className="ws-total-list">
        {(['unsupported', 'contradicts', 'check', 'open', 'stale', 'proposals', 'detached'] as const).filter((k) => c[k] > 0).map((k) => (
          <li key={k} className={`ws-state is-${k}`}>{t(`workSources.count.${k}`)}: {c[k]}</li>
        ))}
      </ul>
    </div>
  );
}

/* -- (a) Der Baum ----------------------------------------------------------------------------------- */

function OverviewTree({ ctx, placed, analysis, selected, t }: { ctx: WorkCtx; placed: readonly Placed[]; analysis: PassageAnalysis; selected: string | null; t: T }) {
  const [all, setAll] = useState(false);
  const planned = (id: string) => (analysis.byNode.get(id) ?? []).filter((s) => s.passage.plan).length;
  const rows = placed.filter((p) => all || (analysis.overview.branches.get(p.node.id) ?? NO_COUNTS).claims > 0 || planned(p.node.id) > 0);
  return (
    <>
      <label className="pe-check"><input type="checkbox" checked={all} onChange={(e) => setAll(e.target.checked)} /><span>{t('workSources.overview.showAll')}</span></label>
      {rows.length > 0 && (
        <table className="ws-table ws-tree">
          <thead><CountsHead first={t('workSources.overview.unit')} t={t} /></thead>
          <tbody>
            {rows.map((p) => {
              const own = analysis.overview.nodes.get(p.node.id) ?? NO_COUNTS;
              const branch = analysis.overview.branches.get(p.node.id) ?? NO_COUNTS;
              /* Ein Knoten mit Kindern zeigt seinen Zweig, ein Blatt sich selbst. */
              const c = p.node.children.length > 0 ? branch : own;
              const plan = planned(p.node.id);
              return (
                <tr key={p.node.id} className={`is-d${Math.min(p.node.depth, 5)}${p.node.id === selected ? ' is-on' : ''}${openCount(c) > 0 ? ' has-open' : ''}`}>
                  <th scope="row">
                    <a href={ctx.href('zrodla', p.node.id)}><span className="work-num">{p.number}</span> {p.node.title || t('work.untitled')}</a>
                    {plan > 0 && <span className="lib-meta"> · {t('workSources.overview.planned', { count: plan })}</span>}
                  </th>
                  <CountsCells c={c} t={t} />
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </>
  );
}

/* -- (b) Eine Einheit nebeneinander ----------------------------------------------------------------- */

function UnitCheck({ ctx, node, analysis, placed, t }: { ctx: WorkCtx; node: WorkNode; analysis: PassageAnalysis; placed: readonly Placed[]; t: T }) {
  const list = unitOrder(analysis.byNode.get(node.id) ?? []);
  const [focus, setFocus] = useState<string | null>(null);
  const [editing, setEditing] = useState<Passage | null>(null);
  const number = placed.find((p) => p.node.id === node.id)?.number ?? '';
  const open = list.filter(isOpenClaim);
  const at = placed.findIndex((p) => p.node.id === node.id);
  const nextUnit = placed.slice(at + 1).find((p) => openCount(analysis.overview.nodes.get(p.node.id) ?? NO_COUNTS) > 0);
  const next = () => {
    const from = focus === null ? -1 : open.findIndex((s) => s.passage.id === focus);
    const target = open[from + 1];
    if (target === undefined) return;
    setFocus(target.passage.id);
    document.getElementById(`ws-item-${target.passage.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };
  const lastOpen = focus !== null && open.length > 0 && open[open.length - 1]!.passage.id === focus;

  return (
    <section className="ws-unit">
      <h2 className="wk-h2"><span className="work-num">{number}</span> {node.title || t('work.untitled')}</h2>
      <div className="wk-actions">
        <span className="lib-meta">{t('workSources.unit.counts', { count: list.filter((s) => !s.passage.plan).length, open: open.length })}</span>
        {open.length > 0 && !lastOpen && <button type="button" className="wk-btn wk-btn-small" onClick={next}>{t('workSources.unit.nextOpen')}</button>}
        {(open.length === 0 || lastOpen) && nextUnit !== undefined && (
          <a className="wk-btn wk-btn-small wk-btn-line" href={ctx.href('zrodla', nextUnit.node.id)}>{t('workSources.unit.nextUnit', { number: nextUnit.number, title: nextUnit.node.title })}</a>
        )}
      </div>
      {list.length === 0 && <p className="wk-empty">{t('workSources.unit.none')} <a href={ctx.href('czytanie', node.id)}>{t('workSources.unit.markInRead')}</a></p>}
      <ol className="ws-items">
        {list.map((s) => (
          <li key={s.passage.id} id={`ws-item-${s.passage.id}`} className={`ws-item pk-edge pk-c-${s.kind?.color ?? 'gray'}${s.passage.id === focus ? ' is-focus' : ''}${s.passage.plan ? ' is-plan' : ''}`}>
            {editing?.id === s.passage.id ? (
              <PassagePanel ctx={ctx} node={node} passage={editing} onDone={() => setEditing(null)} />
            ) : (
              <ClaimRow ctx={ctx} node={node} s={s} onEdit={() => setEditing(s.passage)} t={t} />
            )}
          </li>
        ))}
      </ol>
    </section>
  );
}

function ClaimRow({ ctx, node, s, onEdit, t }: { ctx: WorkCtx; node: WorkNode; s: PassageStatus; onEdit: () => void; t: T }) {
  const p = s.passage;
  const [note, setNote] = useState(p.verdictNote);
  const [busy, setBusy] = useState(false);
  const ro = ctx.readOnly || node.virtual;
  const save = async (next: Passage) => { setBusy(true); try { await savePassage(ctx, node.id, next, t); } finally { setBusy(false); } };
  const sources = s.refs.filter((r) => r.ref.to === 'source');
  const others = s.refs.filter((r) => r.ref.to !== 'source');
  const needs = s.kind?.source === 'required' || p.needsSource;
  return (
    <div className="ws-claim">
      <div className="ws-claim-text">
        <header className="ws-side-head">
          {s.para !== null && <span className="read-para">{t('workUi.course.para', { n: s.para + 1 })}</span>}
          <KindChip kind={s.kind} keyName={s.kindKey} t={t} />
          {p.plan ? <span className="ws-state is-plan">{t('workSources.unit.planned')}</span> : <span className={`ws-state is-${s.check}`}>{stateLabel(s.check, t)}</span>}
          {s.anchoring === 'detached' && <span className="ws-state is-detached">{t('workSources.count.detached')}</span>}
          {p.plan && s.delivered !== null && <span className={`ws-state is-${s.delivered ? 'confirmed' : 'unsupported'}`}>{s.delivered ? t('workSources.unit.delivered') : t('workSources.unit.notDelivered')}</span>}
          {!ro && <button type="button" className="wk-link-btn" onClick={onEdit}>{t('common.edit')}</button>}
        </header>
        {p.at !== '' && <blockquote className="ws-side-words">{p.at}</blockquote>}
        {p.says !== '' && <p>{p.says}</p>}
        {others.length > 0 && (
          <ul className="ws-ref-list">
            {others.map((r, i) => (
              <li key={i} className={`ws-ref is-${r.ref.to}${r.id === null ? ' is-missing' : ''}`}>
                <span className="ws-ref-to">{t(`workSources.refTo.${r.ref.to}`)}</span>{' '}
                {r.id === null ? t('workSources.panel.unresolved', { target: r.ref.target })
                  : r.ref.to === 'part' ? <a href={ctx.href('czytanie', r.id)}>{r.title}</a> : r.title}
              </li>
            ))}
          </ul>
        )}
        {!p.plan && (
          <div className="ws-claim-verdict">
            <VerdictButtons value={p.verdict} disabled={ro || busy} onPick={(v) => void save(withVerdict(p, v === p.verdict ? '' : v, note))} t={t} />
            <label className="wk-field">
              <span>{t('libraryKinds.passageItem.verdictNote.label')}</span>
              <textarea rows={2} value={note} disabled={ro || busy} onChange={(e) => setNote(e.target.value)}
                onBlur={() => { if (p.verdict !== '' && note.trim() !== p.verdictNote) void save({ ...p, verdictNote: note.trim() }); }} />
            </label>
            {p.proposal !== '' && <ProposalBox p={p} ro={ro || busy} onAccept={() => void save(acceptProposal(p))} onReject={() => void save(rejectProposal(p))} t={t} />}
          </div>
        )}
      </div>
      <div className="ws-claim-source">
        {sources.length === 0
          ? <p className={needs ? 'wk-note' : 'wk-empty'}>{needs ? t('workSources.unit.sourceMissing') : t('workSources.unit.noSource')}</p>
          : sources.map((r, i) => <SourcePane key={`${r.ref.target}-${i}`} look={ctx.store} target={r.ref.target} place={r.ref.place} note={r.ref.note} />)}
      </div>
    </div>
  );
}

/* -- (c) Fehlende Quellen --------------------------------------------------------------------------- */

interface Missing { readonly target: string; readonly count: number; readonly needed: boolean }

/** Quellen, die nicht aufgehen, und Werke ohne vollen Text (mit: verlangt ihn eine Art?). */
export function missingSources(analysis: PassageAnalysis): { unresolved: Missing[]; noText: Missing[] } {
  const unresolved = new Map<string, { count: number; needed: boolean }>();
  const noText = new Map<string, { count: number; needed: boolean }>();
  for (const s of analysis.statuses) {
    for (const r of s.refs) {
      if (r.ref.to !== 'source') continue;
      const needed = s.kind?.sourceFullText === true;
      const add = (map: Map<string, { count: number; needed: boolean }>, key: string) => {
        const was = map.get(key);
        map.set(key, { count: (was?.count ?? 0) + 1, needed: (was?.needed ?? false) || needed });
      };
      if (r.id === null) add(unresolved, r.ref.target);
      else if (r.fullText !== true && r.workId !== undefined) add(noText, r.workId);
    }
  }
  const list = (m: Map<string, { count: number; needed: boolean }>) => [...m.entries()].map(([target, v]) => ({ target, ...v }))
    .sort((a, b) => Number(b.needed) - Number(a.needed) || b.count - a.count);
  return { unresolved: list(unresolved), noText: list(noText) };
}

function MissingSources({ ctx, analysis, t }: { ctx: WorkCtx; analysis: PassageAnalysis; t: T }) {
  const { unresolved, noText } = missingSources(analysis);
  if (unresolved.length === 0 && noText.length === 0) return null;
  return (
    <section className="ws-missing">
      <h2 className="wk-h2">{t('workSources.missing.title')}</h2>
      {unresolved.length > 0 && (
        <>
          <p className="lib-meta">{t('workSources.missing.unresolvedLead')}</p>
          <ul className="ws-missing-list">
            {unresolved.map((m) => (
              <li key={m.target}>
                <code>{m.target}</code> <span className="lib-meta">{t('workSources.missing.uses', { count: m.count })}</span>{' '}
                <a className="wk-link-btn" href={addSourcePath(ctx.store)}>{t('workSources.pane.addWork')}</a>
              </li>
            ))}
          </ul>
        </>
      )}
      {noText.length > 0 && (
        <>
          <p className="lib-meta">{t('workSources.missing.noTextLead')}</p>
          <ul className="ws-missing-list">
            {noText.map((m) => {
              const work = ctx.store.get(m.target);
              const page = entryPage(work);
              const title = work === undefined ? m.target : str(work.data, 'title') || m.target;
              return (
                <li key={m.target} className={m.needed ? 'is-needed' : ''}>
                  {title} <span className="lib-meta">{t('workSources.missing.uses', { count: m.count })}{m.needed ? ` · ${t('workSources.missing.needed')}` : ''}</span>{' '}
                  {page !== undefined && <a className="wk-link-btn" href={page}>{t('workSources.pane.addText')}</a>}
                </li>
              );
            })}
          </ul>
        </>
      )}
    </section>
  );
}
