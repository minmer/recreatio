/**
 * 2026-12-25 — REPLACE PUBLIC EDITIONS BY MOVING (order „Circles", package 4). Editions made by copy (`publication`, publish.ts)
 * keep working. Here, in a Scriptorium that belongs to a wider one, each edition of one of its texts or structures can be replaced:
 * the original goes to the edition's place (same id, so the old public address `?lo=<text>` / `?ls=<structure>` opens the right
 * page), what may not go along stays here as the addition, and the edition is removed. One by one or all; nothing happens on its own.
 */

import { useState } from 'react';

import { useT } from '../../core/i18n';
import { circleName, sayError, useCircles } from '../../library/CircleUi';
import { moveOutWithAddition, unreadableLinks } from '../../library/CircleMove';
import { leaveLinksOut, planMoveOut } from '../../library/movePlan';
import { openedLibraryRow, type OpenLibrary } from '../../library/library';
import { loadedStores, type Entry, type LibraryStore } from '../../library/libraryStore';
import { toast } from '../../ui/dialogs';
import { publicationsIn, type Publication } from './publish';

const lower = (id: string) => id.toLowerCase();

/** The originals an edition stands for, in this store: the text and its deliveries, or the structure and its nodes. */
export function originalsOf(p: Pick<Publication, 'content'>): string[] {
  const c = p.content;
  return 'text' in c ? [...c.deliveries.map((d) => d.id), c.text.id] : [...c.nodes.map((n) => n.id), c.project.id];
}

export function ReplaceEditions({ store, library }: { store: LibraryStore; library: OpenLibrary }) {
  const t = useT();
  const sets = useCircles(store);
  const here = lower(library.libraryId);
  const place = sets.places.get(here);
  const [busy, setBusy] = useState(false);
  if (place === undefined || !library.writes) return null;
  const wider = loadedStores().filter((s) => place.wider.includes(lower(s.libraryId)) && openedLibraryRow(s.libraryId)?.writes === true);
  const editions = [...publicationsIn(wider).values()].filter((p) => store.own(p.source) !== undefined);
  if (editions.length === 0) return null;

  const replace = async (p: Publication): Promise<boolean> => {
    const to = loadedStores().find((x) => lower(x.libraryId) === lower(p.libraryId));
    if (to === undefined) return false;
    const toId = lower(to.libraryId);
    const moving = originalsOf(p).filter((id) => store.own(id) !== undefined);
    const plans = moving.map((id) => { const e = store.own(id)!; return { e, plan: planMoveOut(e) }; });
    if (plans.some((x) => x.plan.refused !== null)) { toast(t('circles.editions.refused', { title: store.title(store.own(p.source)!) })); return false; }
    for (const { e, plan } of plans) {
      const flagged = unreadableLinks(store, plan.keep, toId, sets.wider).filter((id) => !moving.includes(id));
      await moveOutWithAddition(store, to, e as Entry, leaveLinksOut(plan, flagged));
    }
    await to.remove(p.entry.id);
    return true;
  };

  const run = async (list: readonly Publication[]) => {
    setBusy(true);
    let done = 0;
    try { for (const p of list) if (await replace(p)) done++; toast(t('circles.editions.done', { count: done })); }
    catch (e) { sayError(e); } finally { setBusy(false); }
  };

  return (
    <section className="lib-circle-editions" data-circle-editions={editions.length}>
      <h3 className="wk-h3">{t('circles.editions.title')}</h3>
      <p className="wk-note">{t('circles.editions.lede')}</p>
      <ul className="wk-list">
        {editions.map((p) => (
          <li key={p.entry.id} data-circle-edition={p.source}>
            {store.title(store.own(p.source)!)} · {circleName(p.libraryId) || t('circles.unnamed')}{' '}
            <button type="button" className="wk-btn wk-btn-quiet" disabled={busy} onClick={() => void run([p])}>{t('circles.editions.one')}</button>
          </li>
        ))}
      </ul>
      {editions.length > 1 && <button type="button" className="wk-btn" disabled={busy} onClick={() => void run(editions)} data-circle-editions-all="">{t('circles.editions.all', { count: editions.length })}</button>}
    </section>
  );
}
