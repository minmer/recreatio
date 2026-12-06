/**
 * DIE ÜBERSICHT EINES WERKS (2026-12-06) — der erste Reiter (`przeglad`): oben die Führung (wo das Werk steht, EIN
 * nächster Schritt), darunter das ganze Werk als Baum vom Ganzen bis zur untersten Ebene — jeder Knoten mit seinem
 * Zustand (`workProgress.ts`: nicht begonnen · vorgeschlagen · in Besprechung · nicht zufrieden · angenommen · geändert ·
 * geschrieben · gelesen · streichen), aktiv oder ruhend, mit der Balance seines Zweigs (fertig / in Arbeit / offen);
 * die Balance je Ebene, „zuletzt bearbeitet", Filter, und von jedem Knoten ein Klick zu seiner Ebene, zum Lesen und zum
 * Gespräch. Ein Kazanie mit drei Teilen bleibt klein: ohne Balken, ohne Filter.
 *
 * Grosse Werke: gezeichnet wird nur, was aufgeklappt ist (anfangs bis zur Ebene, an der gearbeitet wird), lange Reihen
 * von Geschwistern zeigen die ersten 40 und „mehr"; Zahlen der Kinder stehen am zugeklappten Knoten.
 */

import { useMemo, useState, type ReactElement } from 'react';

import { fmtDate, useT, type T } from '../../core/i18n';
import { WorkspaceError } from '../../core/session';
import { toast } from '../../ui/dialogs';
import { Icon } from '../../ui/icons';
import { GuideBox } from './GuideBar';
import { StageChip } from './LevelView';
import { ReviewPanel } from './ReviewBox';
import { linear, pathOf, patchNode, type WorkNode } from './workModel';
import { NODE_STATES, STATE_GROUP, type Balance, type NodeProgress, type NodeState } from './workProgress';
import { standOf, type Stand } from './workStand';
import { pathKeyOf, type WorkCtx } from './WorkView';

export const OVERVIEW_FILTERS = ['all', 'active', 'again', 'notes', 'notStarted'] as const;
export type OverviewFilter = (typeof OVERVIEW_FILTERS)[number];

/** Wie viele Geschwister zuerst gezeichnet werden. */
const SIBLINGS = 40;

/** Klein: wenige Knoten auf einer Ebene (ein Kazanie mit seinen Teilen) — ohne Balken, Filter, Ebenen-Tabelle. */
export const isSmallWork = (nodes: ReadonlyMap<string, WorkNode>): boolean => {
  if (nodes.size > 12) return false;
  for (const n of nodes.values()) if (n.depth > 0) return false;
  return true;
};

function matches(filter: OverviewFilter, p: NodeProgress | undefined): boolean {
  if (filter === 'all') return true;
  if (p === undefined) return filter === 'notStarted';
  switch (filter) {
    case 'active': return p.active;
    case 'again': return p.state === 'again';
    case 'notes': return p.openNotes > 0;
    case 'notStarted': return p.state === 'notStarted';
  }
}

export function OverviewView({ ctx, stand: given }: { ctx: WorkCtx; stand?: Stand }) {
  const t = useT();
  const { work } = ctx;
  const { model } = work;
  const pathKey = pathKeyOf(ctx);
  const stand = useMemo(() => given ?? standOf(work, ctx.store, pathKey),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [given, work, ctx.store, ctx.store.revision, pathKey]);
  const { progress } = stand;
  const numbers = useMemo(() => new Map(linear(model, pathOf(model, pathKey)).map((p) => [p.node.id, p.number])), [model, pathKey]);
  const small = isSmallWork(model.nodes);
  const [filter, setFilter] = useState<OverviewFilter>('all');
  /* Auf- und zugeklappt: was der Autor geändert hat; sonst bis zur Ebene, an der gearbeitet wird. */
  const [open, setOpen] = useState<ReadonlyMap<string, boolean>>(new Map());
  const [more, setMore] = useState<ReadonlyMap<string, number>>(new Map());
  const [talk, setTalk] = useState<string | null>(null);
  const openDepth = Math.min(work.workingLevel, 3);

  /* Mit einem Filter: die passenden Knoten und der Weg zu ihnen hinunter. */
  const kept = useMemo(() => {
    if (filter === 'all') return null;
    const keep = new Set<string>();
    for (const n of model.nodes.values()) {
      if (!matches(filter, progress.nodes.get(n.id))) continue;
      for (let at: WorkNode | undefined = n; at !== undefined && !keep.has(at.id); at = at.parent === null ? undefined : model.nodes.get(at.parent)) keep.add(at.id);
    }
    return keep;
  }, [filter, model, progress]);

  /* Der Weg hinunter zu dem, was nach dem Autor ruft (nicht zufrieden, offene Notizen) — auch unter der Ebene der Arbeit. */
  const calling = useMemo(() => {
    const way = new Set<string>();
    for (const p of progress.nodes.values()) {
      if (p.state !== 'again' && p.openNotes === 0) continue;
      const n = model.nodes.get(p.node);
      for (let at = n?.parent == null ? undefined : model.nodes.get(n.parent); at !== undefined && !way.has(at.id); at = at.parent === null ? undefined : model.nodes.get(at.parent)) way.add(at.id);
    }
    return way;
  }, [model, progress]);

  const isOpen = (n: WorkNode): boolean => open.get(n.id) ?? (kept !== null ? true : n.depth < openDepth || calling.has(n.id));
  const label = (n: WorkNode) => `${numbers.get(n.id) ?? ''} ${n.title || t('workOverview.untitled')}`.trim();

  const markAgain = async (n: WorkNode) => {
    const entry = ctx.store.get(n.id);
    if (entry === undefined) return;
    try {
      await ctx.store.save(patchNode(entry, { review: 'again' }));
      toast(t('workOverview.tree.markedAgain', { title: label(n) }));
    } catch (e) {
      toast(e instanceof WorkspaceError ? e.message : t('workUi.tree.saveFailed'), { kind: 'error' });
    }
  };

  const list = (nodes: readonly WorkNode[], parent: string): ReactElement | null => {
    const shown = kept === null ? nodes : nodes.filter((n) => kept.has(n.id));
    if (shown.length === 0) return null;
    const limit = more.get(parent) ?? SIBLINGS;
    return (
      <ul className={parent === '' ? 'ov-tree' : 'ov-tree ov-sub'}>
        {shown.slice(0, limit).map((n) => row(n))}
        {shown.length > limit && (
          <li className="ov-more">
            <button type="button" className="wk-link-btn" onClick={() => setMore(new Map(more).set(parent, limit + SIBLINGS * 5))}>
              {t('workOverview.tree.showMore', { count: shown.length - limit })}
            </button>
          </li>
        )}
      </ul>
    );
  };

  const row = (n: WorkNode): ReactElement => {
    const p = progress.nodes.get(n.id);
    const state: NodeState = p?.state ?? 'notStarted';
    const has = n.children.length > 0;
    const on = has && isOpen(n);
    const branch = progress.branches.get(n.id);
    const done = STATE_GROUP[state] === 'done';
    return (
      <li key={n.id} className={`ov-node${p?.active === true ? ' is-active' : ' is-resting'}`}>
        <div className="ov-row">
          {has ? (
            <button type="button" className={on ? 'ov-toggle is-open' : 'ov-toggle'} aria-expanded={on}
              aria-label={t(on ? 'workOverview.tree.close' : 'workOverview.tree.open', { title: label(n) })}
              onClick={() => setOpen(new Map(open).set(n.id, !on))}>
              <Icon name="chevron" />
            </button>
          ) : <span className="ov-toggle-gap" />}
          <StateMark state={state} t={t} />
          {p?.active === true && <span className="ov-active-dot" title={t('workOverview.active')} aria-label={t('workOverview.active')} />}
          <a className="ov-title" href={ctx.href('poziomy', n.id)}>
            <span className="work-num">{numbers.get(n.id) ?? ''}</span> {n.title || t('workOverview.untitled')}
          </a>
          <span className="ov-meta">
            <span className={`ov-state-word is-${state}`}>{t(`workOverview.state.${state}`)}</span>
            {(p?.words ?? 0) > 0 && <span>{t('workOverview.tree.words', { count: p!.words })}</span>}
            {(p?.openNotes ?? 0) > 0 && <span className="ov-notes">{t('workOverview.tree.notes', { count: p!.openNotes })}</span>}
            {has && !on && <span>{t('workOverview.tree.children', { count: n.children.length })}</span>}
          </span>
          {!small && has && branch !== undefined && <BalanceBar balance={branch} t={t} />}
          <span className="ov-actions">
            <a href={ctx.href('poziomy', n.id)}>{t('workOverview.tree.level')}</a>
            <a href={ctx.href('czytanie', n.id)}>{t('workOverview.tree.read')}</a>
            <button type="button" className="wk-link-btn" aria-expanded={talk === n.id} onClick={() => setTalk(talk === n.id ? null : n.id)}>{t('workOverview.tree.comments')}</button>
            {!ctx.readOnly && done && !n.virtual && <button type="button" className="wk-link-btn" onClick={() => void markAgain(n)}>{t('workOverview.tree.notSatisfied')}</button>}
          </span>
        </div>
        {talk === n.id && <div className="ov-talk"><ReviewPanel ctx={ctx} node={n} paras={0} /></div>}
        {on && list(n.children, n.id)}
      </li>
    );
  };

  const presentStates = NODE_STATES.filter((s) => progress.counts[s] > 0);

  return (
    <div className={small ? 'overview is-small' : 'overview'}>
      <GuideBox ctx={ctx} stand={stand} />

      {model.nodes.size === 0 ? <p className="wk-empty">{t('workOverview.empty')}</p> : (
        <>
          <section className="ov-whole">
            <h2 className="wk-h2">
              {ctx.store.title(ctx.project)} <StageChip stage={progress.whole.stage} t={t} />
            </h2>
            {!small && <BalanceBar balance={progress.whole.balance} t={t} wide />}
          </section>

          {!small && progress.levels.length > 0 && (
            <table className="ov-levels">
              <caption>{t('workOverview.levels.title')}</caption>
              <tbody>
                {progress.levels.map((l) => (
                  <tr key={l.depth}>
                    <th scope="row">{l.name || t('workOverview.levelN', { n: l.depth + 1 })}</th>
                    <td><BalanceBar balance={l.balance} t={t} /></td>
                    <td className="ov-num">{t('workOverview.balanceShort', { done: l.balance.done, total: l.balance.total })}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          <section className="ov-tree-wrap" aria-label={t('workOverview.tree.label')}>
            {!small && (
              <div className="ov-filters" role="group" aria-label={t('workOverview.filter.label')}>
                {OVERVIEW_FILTERS.map((f) => (
                  <button key={f} type="button" aria-pressed={filter === f} className={filter === f ? 'ov-filter is-on' : 'ov-filter'} onClick={() => setFilter(f)}>
                    {t(`workOverview.filter.${f}`)}
                  </button>
                ))}
              </div>
            )}
            {list(model.roots, '') ?? <p className="wk-empty">{t('workOverview.filter.none')}</p>}
          </section>

          {!small && progress.recent.length > 0 && (
            <section className="ov-recent">
              <h2 className="wk-h2">{t('workOverview.recent.title')}</h2>
              <ol className="ov-recent-list">
                {progress.recent.map((r, i) => {
                  const n = model.nodes.get(r.node);
                  if (n === undefined) return null;
                  return (
                    <li key={`${r.node}-${i}`}>
                      <time dateTime={r.at}>{when(r.at, t)}</time>
                      <span className="ov-recent-what">{t(`workOverview.recent.${r.what}`)}</span>
                      <a href={ctx.href(r.what === 'text' ? 'czytanie' : 'poziomy', n.id)}>{label(n)}</a>
                    </li>
                  );
                })}
              </ol>
            </section>
          )}

          <ul className="ov-legend" aria-label={t('workOverview.legend')}>
            {(small ? presentStates : NODE_STATES).map((s) => (
              <li key={s}><StateMark state={s} t={t} /> {t(`workOverview.state.${s}`)}</li>
            ))}
            {!small && <li><span className="ov-active-dot" /> {t('workOverview.active')}</li>}
          </ul>
        </>
      )}

      <WorkHelp t={t} />
    </div>
  );
}

function when(at: string, t: T): string {
  const d = new Date(at);
  return Number.isNaN(d.getTime()) ? at : fmtDate(d, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }, t.lang);
}

export function StateMark({ state, t }: { state: NodeState; t: T }) {
  return <span className={`ov-mark is-${state}`} title={t(`workOverview.state.${state}`)} aria-hidden="true" />;
}

/** Fertig / in Arbeit / offen — als Balken (SVG, damit keine Gestalt im Code steht). */
export function BalanceBar({ balance, t, wide = false }: { balance: Balance; t: T; wide?: boolean }) {
  if (balance.total === 0) return null;
  const w = (n: number) => (n / balance.total) * 100;
  const says = t('workOverview.balance', { done: balance.done, working: balance.working, open: balance.open });
  return (
    <span className={wide ? 'ov-bar is-wide' : 'ov-bar'} title={says}>
      <svg viewBox="0 0 100 6" preserveAspectRatio="none" role="img" aria-label={says}>
        <rect className="ov-bar-done" x={0} y={0} width={w(balance.done)} height={6} />
        <rect className="ov-bar-working" x={w(balance.done)} y={0} width={w(balance.working)} height={6} />
        <rect className="ov-bar-open" x={w(balance.done) + w(balance.working)} y={0} width={w(balance.open)} height={6} />
      </svg>
    </span>
  );
}

/** „Wie ein Werk entsteht" — Ebene, Stufe, Annahme, der Weg; zugeklappt. */
function WorkHelp({ t }: { t: T }) {
  return (
    <details className="ov-help">
      <summary>{t('workOverview.help.title')}</summary>
      <p>{t('workOverview.help.level')}</p>
      <p>{t('workOverview.help.stage')}</p>
      <p>{t('workOverview.help.accept')}</p>
      <p>{t('workOverview.help.states')}</p>
      <ol>
        <li>{t('workOverview.help.step1')}</li>
        <li>{t('workOverview.help.step2')}</li>
        <li>{t('workOverview.help.step3')}</li>
        <li>{t('workOverview.help.step4')}</li>
        <li>{t('workOverview.help.step5')}</li>
      </ol>
    </details>
  );
}
