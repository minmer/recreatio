/**
 * WHAT IS DIFFERENT SINCE SOMEBODY READ IT LAST (0170), one line each: other words, another purpose, needed now, kept longer, somebody else who
 * answers for the data. For a person inside (`MyData.tsx`), and for a member whose group is in another one (`ForMembers.tsx`), who may have
 * sent nothing there: `there` is the name of that group, and no line speaks of an answer.
 */

import { useT } from '../../core/i18n';
import type { News } from './mine';
import { listed, saidDay, type Entrance } from './model';

export function Told({ d, news, needed = news.required, there }: {
  readonly d: Pick<Entrance, 'entries' | 'controller'>; readonly news: News;
  /** Which of the questions that are needed now are only told; the others are asked. */
  readonly needed?: readonly string[];
  readonly there?: string;
}) {
  const t = useT();
  const of = (ids: readonly string[]) => d.entries.filter((e) => ids.includes(e.id));
  const oldWords = new Map(news.wording.map((x) => [x.id, x.before]));
  return (
    <>
      {of([...oldWords.keys()]).map((e) => <p key={e.id} className="ge-who" data-news-wording={e.id}>{t('groupEntry.news.wording', { before: oldWords.get(e.id)!, what: e.label })}</p>)}
      {of(news.purpose).map((e) => <p key={e.id} className="ge-who" data-news-purpose={e.id}>{t('groupEntry.news.purpose', { what: e.label, purpose: e.purpose })}</p>)}
      {of(news.details).map((e) => <p key={e.id} className="ge-who" data-news-details={e.id}>{t('groupEntry.news.details', { what: e.label })}{e.help !== null && e.help !== '' && <> {e.help}</>}{e.options !== null && e.options.length > 0 && <> {t('groupEntry.news.options', { list: listed(e.options, t.locale) })}</>}</p>)}
      {of(needed).map((e) => <p key={e.id} className="ge-who">{t('groupEntry.news.required', { what: e.label })}</p>)}
      {of(news.until).map((e) => (
        <p key={e.id} className="ge-who" data-news-until={e.id}>
          {there !== undefined ? t('groupGoing.member.until', { group: there, what: e.label })
            : e.until === null ? t('groupEntry.news.untilNone', { what: e.label })
              : typeof e.until === 'string' ? t('groupEntry.news.untilDay', { what: e.label, day: saidDay(e.until, t.locale) }) : t('groupEntry.news.untilAfter', { what: e.label })}
        </p>
      ))}
      {news.controller && d.controller !== null && (
        <p className="ge-who" data-news-controller="">{there === undefined ? t('groupEntry.news.controller', { name: d.controller.name }) : t('groupGoing.member.controller', { group: there, name: d.controller.name })}</p>
      )}
    </>
  );
}
