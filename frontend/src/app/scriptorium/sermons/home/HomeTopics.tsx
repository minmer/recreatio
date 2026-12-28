/**
 * TEMATY AND BLOKI (2026-12-23) — topics (tags) and the Cogita entries texts point at, with what uses them: a topic's page lists its
 * building blocks, its sermons (one line each, its deliveries under it: „wygłoszone 3×" with dates and places) and the other
 * texts. Bloki: every building block with „użyty w N", the most used first; a block's page is `blockPage/BlockPage.tsx`.
 */

import { useMemo } from 'react';

import type { NamedIssue } from '../../../cogita/boards/issuesFor';
import { useIssues } from '../../../cogita/boards/useIssues';
import { useT } from '../../../core/i18n';
import { str } from '../../../library/libraryKinds';
import { viewPath } from '../../../routes';
import { dateWords } from '../../sermon';
import { blockPath, homePath, sermonPath, topicPath } from '../modes';
import type { SermonDesk } from '../useSermonDesk';
import { ItemRow } from './HomeBits';
import { blockUses, topicOf, topicsOf, type ArchiveItem } from './homeModel';

const topicName = (desk: SermonDesk, key: string, fallback: string, issues: readonly NamedIssue[] = []): string => (key.startsWith('@') ? issues.find((i) => `@${i.id}` === key)?.name ?? desk.nameOf(key.slice(1)) ?? fallback : key);

export function HomeTopics({ desk, items, topic }: { desk: SermonDesk; items: readonly ArchiveItem[]; topic: string }) {
  const t = useT();
  const id = desk.library.libraryId;
  const issues = useIssues(items);
  const topics = useMemo(() => topicsOf(items, desk.blocks, issues), [items, desk.blocks, issues]);
  const chosen = topic === '' ? undefined : topicOf(topics, topic);
  if (chosen === undefined) {
    return (
      <div className="sh-topics">
        {topics.length === 0 ? <p className="wk-empty">{t('sermonHome.topics.none')}</p> : (
          <ul className="sh-topic-list">
            {topics.map((x) => (
              <li key={x.key}>
                <a className={x.key.startsWith('@') ? 'ui-tag is-own' : 'ui-tag'} href={topicPath(id, x.key)} data-topic={x.key}>
                  {topicName(desk, x.key, t('sermonHome.topics.entry'), issues)} <small>{t('sermonHome.topics.uses', { count: x.items.length + x.blocks.length })}</small>
                </a>
              </li>
            ))}
          </ul>
        )}
      </div>
    );
  }
  const issue = issues.find((i) => `@${i.id}` === chosen.key);
  const sermons = chosen.items.filter((i) => i.preached);
  const others = chosen.items.filter((i) => !i.preached);
  return (
    <div className="sh-topic">
      <p className="sh-crumbs"><a className="wk-link" href={homePath(id, 'tematy')}>{t('sermonHome.entries.tematy')}</a></p>
      <h2 className="wk-h2">{topicName(desk, chosen.key, t('sermonHome.topics.entry'), issues)}</h2>
      {issue !== undefined && <p><a className="wk-link" href={viewPath('knowledge', issue.library, 'tablice', 'z', issue.id)} data-topic-issue="">{t('sermonHome.topics.answers')}</a></p>}
      <p className="sh-facts">{[sermons.length > 0 ? t('sermonHome.counts.sermons', { count: sermons.length }) : '', chosen.blocks.length > 0 ? t('sermonHome.counts.blocks', { count: chosen.blocks.length }) : '', others.length > 0 ? t('sermonHome.counts.others', { count: others.length }) : ''].filter((x) => x !== '').join(' · ')}</p>
      {chosen.blocks.length > 0 && (
        <section className="sh-section" aria-label={t('sermonHome.entries.bloki')}>
          <h3 className="sh-sub">{t('sermonHome.entries.bloki')}</h3>
          <ul className="sh-rows">{chosen.blocks.map((b) => <li key={b.id}><a className="sh-row" href={blockPath(id, b.id)}><span className="sh-row-title">{str(b.data, 'title') || t('common.untitled')}</span></a></li>)}</ul>
        </section>
      )}
      {sermons.length > 0 && (
        <section className="sh-section" aria-label={t('sermonHome.topics.sermons')}>
          <h3 className="sh-sub">{t('sermonHome.topics.sermons')}</h3>
          <ul className="sh-rows">
            {sermons.map((i) => (
              <li key={i.id} className="sh-held">
                <ItemRow desk={desk} item={i} />
                {(i.sermon?.deliveries.length ?? 0) > 1 && (
                  <p className="sh-held-list">{t('sermonHome.topics.held', { count: i.sermon!.deliveries.length })}{' '}
                    {i.sermon!.deliveries.map((d) => (
                      <a key={d.id} className="ui-tag" href={sermonPath(id, i.id, null, null, d.id)}>{[str(d.data, 'date') === '' ? '' : dateWords(str(d.data, 'date'), t.lang), str(d.data, 'place'), str(d.data, 'occasion')].filter((x) => x !== '').join(' · ') || t('sermonHome.calendar.delivery')}</a>
                    ))}
                  </p>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
      {others.length > 0 && (
        <section className="sh-section" aria-label={t('sermonHome.cycles.others')}>
          <h3 className="sh-sub">{t('sermonHome.cycles.others')}</h3>
          <ul className="sh-rows">{others.map((i) => <li key={i.id}><ItemRow desk={desk} item={i} /></li>)}</ul>
        </section>
      )}
    </div>
  );
}

export function HomeBlocks({ desk }: { desk: SermonDesk }) {
  const t = useT();
  const id = desk.library.libraryId;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const uses = useMemo(() => blockUses(desk.blocks, desk.store), [desk.blocks, desk.store, desk.store.revision]);
  if (uses.length === 0) return <p className="wk-empty">{t('sermonHome.blocks.none')}</p>;
  return (
    <ul className="sh-rows sh-blocks">
      {uses.map((u) => (
        <li key={u.block.id}>
          <a className="sh-row" href={blockPath(id, u.block.id)} data-home-block={u.block.id}>
            <span className="sh-row-title">{str(u.block.data, 'title') || t('common.untitled')}</span>
            <span className="sh-row-meta">{[u.count === 0 ? t('sermonHome.blocks.unused') : t('sermonHome.blocks.used', { count: u.count }), str(u.block.data, 'summary').trim()].filter((x) => x !== '').join(' · ')}</span>
          </a>
        </li>
      ))}
    </ul>
  );
}
