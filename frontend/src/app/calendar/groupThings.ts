/**
 * §9 Gruppenfenster, Dinge — DIE KALENDER und DIE NÄCHSTEN TREFFEN DIESER GRUPPE: die Kalender des Bereichs und die
 * drei nächsten Termine der kommenden 30 Tage, die der Betrachter in seiner Agenda hat (geöffnet wie dort).
 */

import { fmtDate, t } from '../core/i18n';
import { registerGroupThings, THING_ORDER } from '../people/things';
import { areasNow, ringNow } from '../people/sheetData';
import { viewPath } from '../routes';
import { loadAgenda, openAgenda } from './agenda';
import { loadCalendars } from './calendar';

const DAYS = 30;
const SHOWN = 3;

const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

registerGroupThings({
  id: 'meetings',
  order: THING_ORDER.meetings,
  load: async (areaId) => {
    const now = new Date();
    const { occurrences } = await loadAgenda(now, new Date(now.getTime() + DAYS * 86_400_000));
    const next = occurrences
      .filter((o) => same(o.areaId, areaId) && o.status !== 'cancelled' && new Date(o.endsAt) > now && o.parentItemId == null)
      .sort((a, b) => a.startsAt.localeCompare(b.startsAt))
      .slice(0, SHOWN);
    const ring = await ringNow();
    if (next.length === 0 || ring === null) return [];
    const opened = await openAgenda(ring, next, await areasNow());
    return opened.map((o) => ({
      key: `meeting:${o.occurrence.itemId}:${o.occurrence.occurrenceAt}`,
      icon: 'clock' as const,
      label: o.title,
      href: viewPath('calendar'),
      note: o.occurrence.allDay
        ? fmtDate(new Date(o.occurrence.startsAt), { weekday: 'short', day: 'numeric', month: 'short' })
        : fmtDate(new Date(o.occurrence.startsAt), { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
    }));
  }
});

registerGroupThings({
  id: 'calendar',
  order: THING_ORDER.calendar,
  load: async (areaId) => {
    const { calendars } = await loadCalendars();
    return calendars
      .filter((c) => same(c.areaId, areaId))
      .map((c) => ({ key: `calendar:${c.calendarId}`, icon: 'calendar' as const, label: c.title, href: viewPath('calendar'), note: t('people.things.calendar') }));
  }
});
