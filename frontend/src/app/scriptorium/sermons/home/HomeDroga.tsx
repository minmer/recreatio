/**
 * DROGA (2026-12-23) — the author's way: a timeline by places of service (kind `station`). Under each station the structures held
 * there (one picture card per series), the free sermons by year, the articles, devotions and other texts, and what was said there
 * as a guest elsewhere. A text without its own place belongs to the station of its date (derived, never stored).
 */

import { useCallback, useMemo } from 'react';

import type { MediaRef } from '../../../cogita/schema';
import { useT, type T } from '../../../core/i18n';
import { STATION_ROLES, str } from '../../../library/libraryKinds';
import { viewPath } from '../../../routes';
import { dateWords } from '../../sermon';
import type { WorkModel } from '../../work/workModel';
import { structurePath } from '../modes';
import { pictureOfPlace } from '../picture';
import { AccentScope, SeriesPicture } from '../pictures/SeriesPicture';
import { stationName, type Station } from '../stations';
import { ItemRow, type HomeLook } from './HomeBits';
import { factsWords } from './HomeCycles';
import { drogaOf, structureFacts, type ArchiveItem } from './homeModel';

const yearOf = (d: string): string => d.slice(0, 4);

function stationTime(s: Station, t: T): string {
  if (s.from === '' && s.to === '') return '';
  if (s.to === '') return t('sermonHome.droga.since', { from: yearOf(s.from) });
  return yearOf(s.from) === yearOf(s.to) ? yearOf(s.from) : t('sermonHome.droga.span', { from: yearOf(s.from), to: yearOf(s.to) });
}

/** `structures` (2026-12-25): which series to show as cards — the shelf's filters of Droga leave them out for booklets, articles, films. */
export function HomeDroga({ desk, items, structures = desk.structures }: { desk: HomeLook; items: readonly ArchiveItem[]; structures?: readonly WorkModel[] }) {
  const t = useT();
  const id = desk.library.libraryId;
  const parts = useMemo(() => drogaOf(desk.stations, items, structures), [desk.stations, items, structures]);
  const openFile = useCallback((ref: MediaRef) => desk.store.openFile(ref), [desk.store]);
  return (
    <div className="sh-droga">
      {desk.stations.length === 0 && (
        <p className="wk-note" data-droga-empty="">{t('sermonHome.droga.noStations')}{' '}
          {desk.library.writes && <a className="wk-link" href={viewPath('scriptorium', id, 'nowy', 'station')}>{t('sermonHome.droga.addStation')}</a>}</p>
      )}
      <ol className="sh-way">
        {[...parts.filter((x) => x.station !== null).reverse(), ...parts.filter((x) => x.station === null)].map((p) => {
          const role = p.station === null ? '' : STATION_ROLES.find((r) => r.value === p.station!.role)?.label ?? p.station.role;
          const count = p.structures.length + p.sermons.reduce((n, y) => n + y.count, 0) + p.texts.length + p.guest.length;
          return (
            <li key={p.station?.id ?? 'none'} className={p.station === null ? 'sh-station is-none' : 'sh-station'} data-station={p.station?.id ?? ''}>
              <div className="sh-station-head">
                <span className="sh-station-dot" aria-hidden />
                <div>
                  <h3 className="sh-station-name">
                    {p.station === null ? t('sermonHome.droga.noStation') : <a href={viewPath('scriptorium', id, p.station.id)}>{stationName(p.station) || t('common.untitled')}</a>}
                  </h3>
                  <p className="sh-row-meta">{[p.station === null ? '' : stationTime(p.station, t), role, t('sermonHome.droga.count', { count })].filter((x) => x !== '').join(' · ')}</p>
                  {p.station !== null && p.station.note !== '' && <p className="sh-intro">{p.station.note}</p>}
                </div>
              </div>
              {p.structures.length > 0 && (
                <ul className="sh-cards">
                  {p.structures.map((m) => <li key={m.project.id}><SeriesCard desk={desk} model={m} openFile={openFile} /></li>)}
                </ul>
              )}
              {p.sermons.map((y) => (
                <details key={y.year} className="sh-year">
                  <summary><span className="sh-year-name">{y.year === '' ? t('sermonHome.row.noDate') : y.year}</span> <span className="lib-meta">{t('sermonHome.counts.sermons', { count: y.count })}</span></summary>
                  <ul className="sh-rows">{y.months.flatMap((m) => m.items).map((it) => <li key={it.id}><ItemRow desk={desk} item={it} /></li>)}</ul>
                </details>
              ))}
              {p.texts.length > 0 && (
                <details className="sh-year">
                  <summary><span className="sh-year-name">{t('sermonHome.droga.texts')}</span> <span className="lib-meta">{t('sermonHome.counts.texts', { count: p.texts.length })}</span></summary>
                  <ul className="sh-rows">{p.texts.map((it) => <li key={it.id}><ItemRow desk={desk} item={it} /></li>)}</ul>
                </details>
              )}
              {p.guest.length > 0 && (
                <details className="sh-year">
                  <summary><span className="sh-year-name">{t('sermonHome.droga.guest')}</span> <span className="lib-meta">{t('sermonHome.counts.sermons', { count: p.guest.length })}</span></summary>
                  <ul className="sh-rows">{p.guest.map((it) => <li key={it.id}><ItemRow desk={desk} item={it} showPlace /></li>)}</ul>
                </details>
              )}
            </li>
          );
        })}
      </ol>
    </div>
  );
}

/** One series on the way: its picture as a card, title, time, what it holds. */
function SeriesCard({ desk, model, openFile }: { desk: HomeLook; model: WorkModel; openFile: (ref: MediaRef) => Promise<string | null> }) {
  const t = useT();
  const picture = pictureOfPlace({ model, path: [] }, desk.store);
  const facts = structureFacts(model, desk.store, desk.byId, desk.states);
  const href = structurePath(desk.library.libraryId, model.project.id);
  return (
    <AccentScope at={picture} className="sh-card">
      <a className="sh-card-link" href={href} data-droga-structure={model.project.id}>
        <SeriesPicture at={picture} size="card" openFile={openFile} title={str(model.project.data, 'title')} />
        <span className="sh-card-title">{str(model.project.data, 'title') || t('common.untitled')}</span>
        <span className="sh-row-meta">{[facts.first === '' ? '' : dateWords(facts.first, t.lang), ...factsWords(facts, t).slice(0, 2)].filter((x) => x !== '').join(' · ')}</span>
      </a>
    </AccentScope>
  );
}
