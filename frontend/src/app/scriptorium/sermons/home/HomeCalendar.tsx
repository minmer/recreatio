/**
 * KALENDARZ (2026-12-23) — by date: year → month → day. Each day shows its liturgical name and what was held or written on it: a
 * sermon once, with its deliveries of that day under it by time (a click opens the sermon with that delivery chosen); several
 * sermons of one day (the same day for other audiences) stand together. Filters for kind, audience, structure and topic. The
 * archive before 2027 is patchy: empty months simply are not there. `kalendarz/<yyyy>` or `kalendarz/<yyyy-mm>`.
 */

import { useMemo, useState } from 'react';

import { useT } from '../../../core/i18n';
import { str } from '../../../library/libraryKinds';
import { dateWords } from '../../sermon';
import { litDayName } from '../litDay';
import { homePath, sermonPath } from '../modes';
import { audienceLabel, kindLabel } from '../sermonModel';
import type { SermonDesk } from '../useSermonDesk';
import { itemHref, placeWords, StatusMark } from './HomeBits';
import { monthName } from './HomeCycles';
import { calendarOf, calendarYears, NO_CALENDAR_FILTER, passes, statusOf, type ArchiveItem, type CalendarFilter } from './homeModel';
import { clockOf, timeInWords } from './folderMatch';

export function HomeCalendar({ desk, items, at }: { desk: SermonDesk; items: readonly ArchiveItem[]; at: string }) {
  const t = useT();
  const id = desk.library.libraryId;
  const [filter, setFilter] = useState<CalendarFilter>(NO_CALENDAR_FILTER);
  const shown = useMemo(() => items.filter((i) => passes(i, filter)), [items, filter]);
  const months = useMemo(() => calendarOf(shown), [shown]);
  const years = useMemo(() => calendarYears(calendarOf(items)), [items]);
  const now = String(new Date().getFullYear());
  const year = /^\d{4}/.test(at) ? at.slice(0, 4) : years.includes(now) ? now : years[0] ?? now;
  const month = /^\d{4}-\d{2}$/.test(at) ? at : '';
  const inYear = months.filter((m) => m.month.startsWith(year) && (month === '' || m.month === month));
  const choices = (key: 'kinds' | 'audience' | 'topics') => [...new Set(items.flatMap((i) => i[key]))].sort((a, b) => a.localeCompare(b));
  const select = (key: keyof CalendarFilter, label: string, options: readonly { value: string; label: string }[]) => (
    <label className="lib-filter"><span>{label}</span>
      <select value={filter[key]} onChange={(e) => setFilter({ ...filter, [key]: e.target.value })}>
        <option value="">{t('sermonHome.calendar.all')}</option>
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </label>
  );

  return (
    <div className="sh-calendar">
      <nav className="sh-years" aria-label={t('sermonHome.calendar.years')}>
        {years.length === 0 && <span className="wk-empty">{t('sermonHome.calendar.none')}</span>}
        {years.map((y) => <a key={y} className={y === year ? 'ui-tag is-on' : 'ui-tag'} aria-current={y === year ? 'page' : undefined} href={homePath(id, 'kalendarz', y)}>{y}</a>)}
      </nav>
      <div className="lib-filters sh-filters">
        {select('kind', t('sermonHome.calendar.kind'), choices('kinds').map((k) => ({ value: k, label: kindLabel(k) })))}
        {select('audience', t('sermonHome.calendar.audience'), choices('audience').map((k) => ({ value: k, label: audienceLabel(k) })))}
        {desk.structures.length > 0 && select('structure', t('sermonHome.calendar.structure'), desk.structures.map((m) => ({ value: m.project.id, label: str(m.project.data, 'title') || t('common.untitled') })))}
        {select('topic', t('sermonHome.calendar.topic'), choices('topics').map((k) => ({ value: k, label: k })))}
      </div>
      {month !== '' && <p><a className="wk-link" href={homePath(id, 'kalendarz', year)}>{t('sermonHome.calendar.wholeYear', { year })}</a></p>}
      {inYear.length === 0 ? <p className="wk-empty">{t('sermonHome.calendar.emptyYear')}</p> : inYear.map((m) => (
        <section key={m.month} className="sh-cal-month" aria-label={monthName(m.month, t)} data-cal-month={m.month}>
          <h3 className="sh-month-name"><a href={homePath(id, 'kalendarz', m.month)}>{monthName(m.month, t)}</a> <span className="lib-meta">{t('sermonHome.calendar.inMonth', { count: m.count })}</span></h3>
          <ol className="sh-days">
            {m.days.map((d) => {
              const lit = desk.dayOf(d.date);
              return (
                <li key={d.date} className="sh-day" data-cal-day={d.date}>
                  <p className="sh-day-head"><span className="sh-day-date">{dateWords(d.date, t.lang)}</span>{lit !== null && <span className="sh-day-lit">{litDayName(lit.key, lit.title, t.lang)}</span>}</p>
                  <ul className="sh-day-items">
                    {d.entries.map((e) => (
                      <li key={e.item.id} className="sh-day-item">
                        <a className="sh-row-title" href={itemHref(id, e.item)}>{e.item.title || t('common.untitled')}</a>
                        <span className="sh-row-meta">{[...(e.item.sermon === null ? e.item.kinds.map(kindLabel) : []), ...e.item.audience.map(audienceLabel), placeWords(desk, e.item, t)].filter((x) => x !== '').join(' · ')}</span>
                        {e.item.sermon !== null && <StatusMark status={statusOf(e.item.sermon, desk.states)} />}
                        {e.deliveries.length > 0 && (
                          <span className="sh-day-deliveries">
                            {e.deliveries.map((x) => (
                              <a key={x.entry.id} className="ui-tag" href={sermonPath(id, e.item.id, null, null, x.entry.id)} data-cal-delivery={x.entry.id}>
                                {[timeInWords(str(x.entry.data, 'occasion')) === null ? clockOf(x.minute) : '', str(x.entry.data, 'occasion')].filter((w) => w !== '').join(' · ') || t('sermonHome.calendar.delivery')}
                              </a>
                            ))}
                          </span>
                        )}
                      </li>
                    ))}
                  </ul>
                </li>
              );
            })}
          </ol>
        </section>
      ))}
    </div>
  );
}
