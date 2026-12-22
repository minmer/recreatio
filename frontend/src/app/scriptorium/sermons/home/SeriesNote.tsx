/**
 * A SERIES IS NOT A BOOK (2026-12-23) — what a sermon structure shows where a book shows its workflow (the work view, the list of
 * works): places filled / free, recorded, to check, public — and the way to its page in the sermons home (`cykle/<id>`).
 */

import { useMemo } from 'react';

import { useT } from '../../../core/i18n';
import { str, type LibEntry } from '../../../library/libraryKinds';
import type { LibraryStore } from '../../../library/libraryStore';
import { structurePath } from '../modes';
import { sermonsIn, structuresOf } from '../sermonModel';
import { factsWords } from './HomeCycles';
import { structureFacts } from './homeModel';

/** Facts of one sermon structure, from the store alone (no desk). */
export function useSeriesFacts(store: LibraryStore, project: LibEntry) {
  const revision = store.revision;
  return useMemo(() => {
    const model = structuresOf(store).find((m) => m.project.id === project.id);
    if (model === undefined) return null;
    const sermons = sermonsIn(store);
    return structureFacts(model, store, new Map(sermons.map((s) => [s.id, s])), null);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [store, revision, project.id]);
}

export function SeriesNote({ store, libraryId, project }: { store: LibraryStore; libraryId: string; project: LibEntry }) {
  const t = useT();
  const facts = useSeriesFacts(store, project);
  if (facts === null) return null;
  return (
    <section className="sh-series-note" aria-label={t('sermonHome.series.label')} data-series-note={project.id}>
      <p><strong>{str(project.data, 'title') || t('common.untitled')}</strong> — {t('sermonHome.series.says')}</p>
      <p className="sh-facts">{factsWords(facts, t).join(' · ')}</p>
      <p><a className="wk-btn wk-btn-small" href={structurePath(libraryId, project.id)}>{t('sermonHome.series.open')}</a></p>
    </section>
  );
}

/** The sermon structures of a Scriptorium, where the list of works stands — with what they hold, never the book workflow. */
export function SeriesList({ store, libraryId }: { store: LibraryStore; libraryId: string }) {
  const t = useT();
  const revision = store.revision;
  const rows = useMemo(() => {
    const sermons = sermonsIn(store);
    const byId = new Map(sermons.map((s) => [s.id, s]));
    return structuresOf(store).map((model) => ({ model, facts: structureFacts(model, store, byId, null) }));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [store, revision]);
  if (rows.length === 0) return null;
  return (
    <section className="sh-series-list" aria-label={t('sermonHome.series.listTitle')} data-series-list={rows.length}>
      <h2 className="wk-h2">{t('sermonHome.series.listTitle')}</h2>
      <p className="lib-meta">{t('sermonHome.series.listSays')}</p>
      <ul className="works-list">
        {rows.map(({ model, facts }) => (
          <li key={model.project.id} className="works-item">
            <a className="works-title" href={structurePath(libraryId, model.project.id)}>{str(model.project.data, 'title') || t('common.untitled')}</a>
            <span className="lib-row-meta">{factsWords(facts, t).join(' · ')}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
