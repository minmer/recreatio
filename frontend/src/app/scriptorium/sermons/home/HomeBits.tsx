/**
 * SMALL PIECES OF THE HOME (2026-12-23): one row for a sermon or another text (title, date, day, audience, deliveries, ONE status
 * mark), the status mark itself, the counts that say what they count, and the address of an item.
 */

import { useT, type T } from '../../../core/i18n';
import { str } from '../../../library/libraryKinds';
import { dateWords } from '../../sermon';
import { litDayName } from '../litDay';
import { isBlock } from '../blocks';
import { blockPath, homePath, reviewPath, sermonPath } from '../modes';
import { audienceLabel, kindLabel } from '../sermonModel';
import type { SermonDesk } from '../useSermonDesk';
import { placeOfItem, statusOf, type ArchiveItem, type HomeCounts, type Status } from './homeModel';

/** A sermon opens on the one sermon page; another text in its editor. */
/** 2026-12-25 (package 8) — every text opens on the one page (its views follow what it has); the editor is reached from there. */
export const itemHref = (libraryId: string, item: ArchiveItem): string =>
  isBlock(item.entry) ? blockPath(libraryId, item.id) : sermonPath(libraryId, item.id);

export function StatusMark({ status }: { status: Status }) {
  const t = useT();
  return <span className="sh-mark" data-status={status} title={t(`sermonHome.status.says.${status}`)}>{t(`sermonHome.status.${status}`)}</span>;
}

/** "11 marca 2026 · III niedziela Wielkiego Postu · dorośli · 2 wygłoszenia". */
export function itemMeta(item: ArchiveItem, t: T, extra: readonly string[] = []): string {
  const s = item.sermon;
  return [
    isBlock(item.entry) ? str(item.entry.data, 'summary').trim() : item.date === '' ? t('sermonHome.row.noDate') : dateWords(item.date, t.lang),
    s !== null && s.litDay !== '' ? litDayName(s.litDay, s.litTitle, t.lang) : '',
    ...(!item.preached ? item.kinds.map(kindLabel) : []),
    ...item.audience.map(audienceLabel),
    s !== null && s.deliveries.length > 0 ? t('sermonHome.row.deliveries', { count: s.deliveries.length }) : '',
    ...extra
  ].filter((x) => x !== '').join(' · ');
}

/** Where it was said, when it is derived from the place of service. */
/**
 * 2026-12-25 (package 6) — what a row and the way need of a desk: the Library's shelf builds the same from a Scriptorium it only
 * reads (`library/shelf/useShelf.ts`), without the workshop's parts.
 */
export type HomeLook = Pick<SermonDesk, 'library' | 'store' | 'stations' | 'structures' | 'byId' | 'states'>;

export function placeWords(desk: Pick<SermonDesk, 'stations'>, item: ArchiveItem, t: T): string {
  const w = placeOfItem(item, desk.stations);
  return w.place === '' ? '' : w.derived ? t('sermonHome.row.derivedPlace', { place: w.place }) : w.place;
}

export function ItemRow({ desk, item, label, showPlace = false }: { desk: Pick<SermonDesk, 'library' | 'stations' | 'states'>; item: ArchiveItem; label?: string; showPlace?: boolean }) {
  const t = useT();
  const place = showPlace ? placeWords(desk, item, t) : '';
  return (
    <a className="sh-row" href={itemHref(desk.library.libraryId, item)} data-home-item={item.id}>
      <span className="sh-row-title">{label !== undefined && <span className="sh-row-label">{label}</span>}{item.title || t('common.untitled')}</span>
      <span className="sh-row-meta">{itemMeta(item, t, place === '' ? [] : [place])}</span>
      {item.sermon !== null && <StatusMark status={statusOf(item.sermon, desk.states)} />}
    </a>
  );
}

/** "24 kazania · 27 wygłoszeń · 4 cykle · 3 bez nagrania · 2 do sprawdzenia" — every number a way to the list it counts. */
export function CountsLine({ desk, counts }: { desk: SermonDesk; counts: HomeCounts }) {
  const t = useT();
  const id = desk.library.libraryId;
  const list = (filter: string) => homePath(id, 'szukaj', '-', filter);
  const parts: { key: string; text: string; href: string }[] = [
    { key: 'sermons', text: t('sermonHome.counts.sermons', { count: counts.sermons }), href: list('kazania') },
    ...(counts.deliveries > 0 ? [{ key: 'deliveries', text: t('sermonHome.counts.deliveries', { count: counts.deliveries }), href: list('wygloszenia') }] : []),
    ...(counts.structures > 0 ? [{ key: 'structures', text: t('sermonHome.counts.structures', { count: counts.structures }), href: homePath(id, 'cykle') }] : []),
    ...(counts.unrecorded > 0 ? [{ key: 'unrecorded', text: t('sermonHome.counts.unrecorded', { count: counts.unrecorded }), href: list('bez-nagrania') }] : []),
    ...(counts.toCheck > 0 ? [{ key: 'toCheck', text: t('sermonHome.counts.toCheck', { count: counts.toCheck }), href: reviewPath(id) }] : []),
    ...(counts.public > 0 ? [{ key: 'public', text: t('sermonHome.counts.public', { count: counts.public }), href: list('publiczne') }] : []),
    ...(counts.others > 0 ? [{ key: 'others', text: t('sermonHome.counts.others', { count: counts.others }), href: list('teksty') }] : []),
    ...(counts.blocks > 0 ? [{ key: 'blocks', text: t('sermonHome.counts.blocks', { count: counts.blocks }), href: homePath(id, 'bloki') }] : [])
  ];
  return (
    <p className="sh-counts" data-home-counts="">
      {parts.map((p, i) => <span key={p.key}>{i > 0 && <span className="sh-dot" aria-hidden> · </span>}<a className="sh-count" data-count={p.key} href={p.href}>{p.text}</a></span>)}
    </p>
  );
}
