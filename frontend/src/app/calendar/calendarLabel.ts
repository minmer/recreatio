/**
 * Wie ein Kalender heisst, wo man ihn auswählt: „Terminy · Parafia › Schola",
 * der eigene „(tylko ja)".
 *
 * 2026-10-17 — aus `EventDialog.tsx` hierher: der
 * Kalender brauchte nur diese Zeile und lud dafür den ganzen Dialog mit.
 */

import { areaPath, type AreaRow } from '../areas/area';
import type { CalendarRow } from './calendar';
import { t } from '../core/i18n';
import { splitPath } from '../ui/pathName';

const OWN = ' · ';

/** The short form for a narrow place: its own title, or the last part of the group's way. The whole label belongs into `title`. */
export const shortCalendar = (label: string): string => (label.includes(OWN) ? label.slice(0, label.indexOf(OWN)) : splitPath(label).last);

export function calendarLabel(areas: readonly AreaRow[], calendar: CalendarRow): string {
  const area = areas.find((a) => a.areaId === calendar.areaId);
  if (area?.personal === true) return t('calendarApp.label.personal', { title: calendar.title });
  const group = area !== undefined ? areaPath(areas, area.areaId).full : calendar.areaName;
  return calendar.title === calendar.areaName || calendar.title === group ? group : `${calendar.title}${OWN}${group}`;
}
