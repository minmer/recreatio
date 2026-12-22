/**
 * THE HOME OF THE SERMONS AND THE WHOLE ARCHIVE (2026-12-23) — entries Droga (the way by places of service), Kalendarz, Cykle
 * (structures along and across, a structure's page), Tematy, Bloki (building blocks; a block's page), Szukaj. Every entry ends on
 * the one sermon page (`sermonPath`); other texts (articles, meditations …) open in their editor.
 *
 * Above the entries: the counts that say what they count (each a way to its list), the review queue, and the five ways of
 * working of C56 (Zapis · Pisanie · Opis · Porządek · Publikacja) — still at their addresses, reached from here.
 */

import { useEffect, useMemo } from 'react';

import { useT } from '../../../core/i18n';
import { homePath, HOME_ENTRIES, keepHome, reviewPath, SERMON_MODES, sermonsPath, type HomeEntry } from '../modes';
import type { SermonDesk } from '../useSermonDesk';
import { BlockPage } from '../blockPage/BlockPage';
import { CountsLine } from './HomeBits';
import { archiveItems, homeCounts } from './homeModel';
import { HomeCalendar } from './HomeCalendar';
import { HomeCycles } from './HomeCycles';
import { HomeDroga } from './HomeDroga';
import { HomeSearch } from './HomeSearch';
import { HomeBlocks, HomeTopics } from './HomeTopics';
import { tasksLeft, reviewQueue } from '../review/reviewModel';

export function SermonHome({ desk, entry, arg }: { desk: SermonDesk; entry: HomeEntry; arg: readonly string[] }) {
  const t = useT();
  const id = desk.library.libraryId;
  useEffect(() => { keepHome(entry); }, [entry]);
  const revision = desk.store.revision;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const items = useMemo(() => archiveItems(desk.sermons, desk.texts, desk.store), [desk.sermons, desk.texts, desk.store, revision]);
  const counts = useMemo(() => homeCounts(items, desk.structures, desk.states, desk.blocks.length), [items, desk.structures, desk.states, desk.blocks.length]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const left = useMemo(() => tasksLeft(reviewQueue(desk.sermons, desk.structures, desk.store)), [desk.sermons, desk.structures, desk.store, revision]);

  return (
    <div className="sh-home" data-home-entry={entry}>
      <header className="sh-head">
        <CountsLine desk={desk} counts={counts} />
        <nav className="sh-ways" aria-label={t('sermonHome.ways.label')}>
          <a className={left > 0 ? 'wk-btn wk-btn-small' : 'wk-btn wk-btn-small wk-btn-line'} href={reviewPath(id)} data-home-review={left}>
            {left > 0 ? t('sermonHome.ways.review', { count: left }) : t('sermonHome.ways.reviewNone')}
          </a>
          <details className="sh-modes">
            <summary className="wk-link-btn">{t('sermonHome.ways.modes')}</summary>
            <ul className="sh-modes-list">
              {SERMON_MODES.map((m) => <li key={m}><a className="wk-link" href={sermonsPath(id, m)} title={t(`sermons.modeSays.${m}`)}>{t(`sermons.modes.${m}`)}</a></li>)}
            </ul>
          </details>
        </nav>
      </header>
      <nav className="wk-seg sh-entries" aria-label={t('sermonHome.entries.label')}>
        {HOME_ENTRIES.map((e) => (
          <a key={e} className={e === entry ? 'wk-seg-opt wk-seg-on' : 'wk-seg-opt'} aria-current={e === entry ? 'page' : undefined} href={homePath(id, e)} title={t(`sermonHome.entries.says.${e}`)}>
            {t(`sermonHome.entries.${e}`)}
          </a>
        ))}
      </nav>
      <div className="sh-body">
        {entry === 'droga' ? <HomeDroga desk={desk} items={items} />
          : entry === 'kalendarz' ? <HomeCalendar desk={desk} items={items} at={arg[0] ?? ''} />
          : entry === 'cykle' ? <HomeCycles desk={desk} items={items} structure={arg[0] ?? ''} />
          : entry === 'tematy' ? <HomeTopics desk={desk} items={items} topic={arg[0] ?? ''} />
          : entry === 'bloki' ? (arg[0] !== undefined && arg[0] !== '' ? <BlockPage desk={desk} blockId={arg[0]} /> : <HomeBlocks desk={desk} />)
          : <HomeSearch key={(arg[0] ?? '') + '|' + (arg[1] ?? '')} desk={desk} items={items} words={arg[0] ?? ''} filter={arg[1] ?? ''} />}
      </div>
    </div>
  );
}
