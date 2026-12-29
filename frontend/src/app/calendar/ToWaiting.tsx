/**
 * `calendar/zapisy/<calendar>` — where the alert "waiting at an appointment" leads: to the day of the first appointment of that
 * calendar that has something waiting. The digest names only the calendar; the day is in the agenda.
 */

import { useEffect } from 'react';

import { useT } from '../core/i18n';
import { keyOf } from '../core/dayMath';
import { viewPath } from '../routes';
import { Loading } from '../ui/Loading';
import { loadAgenda } from './agenda';

const AHEAD = 370 * 86_400_000;

export function ToWaiting({ calendarId }: { calendarId: string }) {
  const t = useT();
  useEffect(() => {
    let alive = true;
    const now = new Date();
    void loadAgenda(now, new Date(now.getTime() + AHEAD)).then(({ occurrences }) => {
      const found = occurrences
        .filter((o) => o.calendarId.toLowerCase() === calendarId.toLowerCase() && Object.values(o.records ?? {}).some((r) => r.waiting > 0))
        .sort((a, b) => a.startsAt.localeCompare(b.startsAt))[0];
      return found === undefined ? viewPath('calendar') : viewPath('calendar', keyOf(new Date(found.startsAt)));
    }, () => viewPath('calendar')).then((to) => { if (alive) window.location.replace(to); });
    return () => { alive = false; };
  }, [calendarId]);
  return <Loading label={t('common.loading')} />;
}
