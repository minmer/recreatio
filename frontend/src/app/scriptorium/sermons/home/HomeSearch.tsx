/**
 * SZUKAJ (2026-12-23) — one search across titles, summaries and core sentences, plan points, bodies and transcripts of every text
 * of the archive. A transcript hit opens the sermon with that delivery in the view Transkrypt, at the point spoken there and at
 * that second: `sermonPath(…, 'transkrypt', point, delivery)` + `?t=<seconds>` (read on the sermon page with `hashQuery()`).
 * `szukaj/<words>[/<list>]` — `-` for no words; a list (`kazania`, `bez-nagrania` …) is what a count on the home stands for.
 */

import { useMemo, useState, type FormEvent } from 'react';

import { useT } from '../../../core/i18n';
import { timeText } from '../../sermon';
import { viewPath } from '../../../routes';
import { homePath, sermonPath } from '../modes';
import { withMoment } from '../page/pageModel';
import type { SermonDesk } from '../useSermonDesk';
import { itemHref, ItemRow } from './HomeBits';
import { isCountFilter, itemsFor, searchArchive, type ArchiveItem, type SearchHit } from './homeModel';

/** The address of a hit: a transcript hit with its delivery, point and second. */
export function hitHref(libraryId: string, hit: SearchHit): string {
  if (hit.where !== 'transcript' || hit.delivery === null || hit.item.sermon === null) return itemHref(libraryId, hit.item);
  /* The sermon page (C) reads `?t=`: opens Transkrypt, scrolls there and starts the player (`page/pageModel.ts`). */
  return withMoment(sermonPath(libraryId, hit.item.id, 'transkrypt', null, hit.delivery), hit.at);
}

export function HomeSearch({ desk, items, words, filter }: { desk: SermonDesk; items: readonly ArchiveItem[]; words: string; filter: string }) {
  const t = useT();
  const id = desk.library.libraryId;
  const given = words === '-' ? '' : words;
  const [query, setQuery] = useState(given);
  const list = isCountFilter(filter) ? filter : null;
  const pool = useMemo(() => (list === null ? items : itemsFor(list, items, desk.states)), [list, items, desk.states]);
  const hits = useMemo(() => searchArchive(query, pool), [query, pool]);
  const go = (e: FormEvent) => { e.preventDefault(); window.location.hash = homePath(id, 'szukaj', query.trim() === '' ? '-' : query.trim(), ...(list === null ? [] : [list])); };
  return (
    <div className="sh-search">
      <form className="sh-search-bar" role="search" onSubmit={go}>
        <input type="search" value={query} placeholder={t('sermonHome.search.placeholder')} aria-label={t('sermonHome.search.label')} onChange={(e) => setQuery(e.target.value)} />
        <button type="submit" className="wk-btn wk-btn-small">{t('sermonHome.search.go')}</button>
      </form>
      {/* 2026-12-26 — the other mode of the one search; it lives on the shelf, over every collection */}
      <p className="sm-links"><a className="wk-link" href={viewPath('library', 'polka', 'zdanie')} data-home-sentence="">{t('sentence.entrance')}</a></p>
      {list !== null && (
        <p className="sh-facts" data-search-list={list}>{t(`sermonHome.search.list.${list}`, { count: pool.length })}{' '}
          <a className="wk-link" href={homePath(id, 'szukaj', query.trim() === '' ? '-' : query.trim())}>{t('sermonHome.search.everything')}</a></p>
      )}
      {query.trim() === '' ? (
        list === null ? <p className="wk-empty">{t('sermonHome.search.hint')}</p>
          : <ul className="sh-rows">{pool.map((i) => <li key={i.id}><ItemRow desk={desk} item={i} /></li>)}</ul>
      ) : hits.length === 0 ? <p className="wk-empty">{t('sermonHome.search.none')}</p> : (
        <ul className="sh-hits" data-search-hits={hits.length}>
          {hits.map((h, i) => (
            <li key={`${h.item.id}-${i}`} className="sh-hit">
              <a className="sh-row" href={hitHref(id, h)} data-hit-where={h.where}>
                <span className="sh-row-title">{h.item.title || t('common.untitled')}</span>
                <span className="sh-hit-where">{h.where === 'transcript' && h.at !== null ? t('sermonHome.search.atTime', { time: timeText(h.at) }) : t(`sermonHome.search.where.${h.where}`)}</span>
                <span className="sh-hit-snippet">{h.snippet}</span>
              </a>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
