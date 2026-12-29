/**
 * APPOINTMENTS AT THE PERSON (package 3): the next ones and the last ones that name this person (the sealed field
 * `people`, 0153) or pin them (`calendar_presence`), from the own calendars and from those of groups the viewer leads.
 * Calendars the viewer only reads are not looked at unless asked: the section names them and one button looks there
 * too (rule 10). Only appointments that name or pin someone are opened at all.
 *
 * Also the calendar's source of "last contact" (joint 6): the past ones.
 */

import { forgetOnLeaving } from '../core/leaving';
import { useState } from 'react';

import { keyOf } from '../core/dayMath';
import { fmtDate, t as tr, useT, type Lang } from '../core/i18n';
import type { AreaRow } from '../areas/area';
import { closeSheet } from '../people/personStore';
import { refKey, type PersonRef } from '../people/refs';
import { PERSON_ORDER, registerPersonSection, type SectionResult } from '../people/sections';
import { areasNow, ringNow } from '../people/sheetData';
import { registerTraces } from '../people/traces';
import { viewPath } from '../routes';
import { loadAgenda, openAgenda, type AgendaOccurrence, type OpenedItem } from './agenda';
import { namesAny } from './namedPeople';
import { Missing } from '../ui/Missing';

/** So far back and ahead the calendars are looked at. */
export const BACK_DAYS = 365;
export const AHEAD_DAYS = 180;
/** So many of each are shown. */
const SHOWN = 3;

export interface Appointment {
  readonly key: string;
  readonly title: string;
  readonly startsAt: string;
  readonly allDay: boolean;
  readonly open: string;
}

export interface Appointments {
  readonly next: readonly Appointment[];
  readonly last: readonly Appointment[];
  /** Calendars this account reads, not led by it, with appointments that name or pin someone: not looked at. */
  readonly notLooked: readonly string[];
}

/** Does this occurrence pin one of these entries (a person role at a duty)? */
const pins = (o: AgendaOccurrence, refs: readonly PersonRef[]): boolean =>
  (o.people ?? []).some((p) => refs.some((r) => r.kind === 'person' && r.id === p.roleId.toLowerCase()));

/** Could it name anyone at all (it has the sealed field), or does it pin one of them? Pure. */
export const mayName = (o: AgendaOccurrence, refs: readonly PersonRef[]): boolean =>
  o.status !== 'cancelled' && (o.fields.some((f) => f.field === 'people') || pins(o, refs));

/** Led by the viewer: the own (personal) area, or one where the viewer writes. Pure. */
export const ledArea = (area: Pick<AreaRow, 'personal' | 'myLevel'> | undefined): boolean =>
  area !== undefined && (area.personal === true || area.myLevel === 'write' || area.myLevel === 'admin');

/** The opened ones that really name or pin this person, split into next and last around `now`. Pure. */
export function appointmentsOf(opened: readonly OpenedItem[], refs: readonly PersonRef[], now: Date, shown: number = SHOWN): { next: Appointment[]; last: Appointment[] } {
  const hits = opened
    .filter((o) => pins(o.occurrence, refs) || namesAny(o.namedPeople, refs))
    .map((o): Appointment => ({
      key: `${o.occurrence.itemId}:${o.occurrence.occurrenceAt}`,
      title: o.title,
      startsAt: o.occurrence.startsAt,
      allDay: o.occurrence.allDay,
      open: viewPath('calendar', keyOf(new Date(o.occurrence.startsAt)))
    }));
  const at = now.getTime();
  return {
    next: hits.filter((h) => Date.parse(h.startsAt) >= at).sort((a, b) => a.startsAt.localeCompare(b.startsAt)).slice(0, shown),
    last: hits.filter((h) => Date.parse(h.startsAt) < at).sort((a, b) => b.startsAt.localeCompare(a.startsAt)).slice(0, shown)
  };
}

const KEEP_MS = 30_000;
const held = new Map<string, { at: number; value: Promise<Appointments> }>();

/** The appointments of this person — `everywhere`: also in calendars the viewer only reads. Kept 30 seconds. */
export function appointmentsAt(refs: readonly PersonRef[], everywhere: boolean): Promise<Appointments> {
  const key = `${everywhere ? 'all' : 'led'}|${refs.map(refKey).sort().join(',')}`;
  const was = held.get(key);
  if (was !== undefined && Date.now() - was.at < KEEP_MS) return was.value;
  const value = (async (): Promise<Appointments> => {
    const now = new Date();
    /* The service gives at most 400 days at once (`Calendar.MaxWindow`): back and ahead are two questions. */
    const [back, ahead, areas, ring] = await Promise.all([
      loadAgenda(new Date(now.getTime() - BACK_DAYS * 86_400_000), now),
      loadAgenda(now, new Date(now.getTime() + AHEAD_DAYS * 86_400_000)),
      areasNow(),
      ringNow()
    ]);
    /* What runs just now stands in both. */
    const occurrences = [...new Map([...back.occurrences, ...ahead.occurrences].map((o) => [`${o.itemId}|${o.occurrenceAt}`, o])).values()];
    if (ring === null) return { next: [], last: [], notLooked: [] };
    const byArea = new Map(areas.map((a) => [a.areaId, a]));
    const candidates = occurrences.filter((o) => mayName(o, refs) && o.parentItemId == null);
    const looked = candidates.filter((o) => everywhere || ledArea(byArea.get(o.areaId)));
    const notLooked = everywhere ? [] : [...new Set(candidates.filter((o) => !ledArea(byArea.get(o.areaId)))
      .map((o) => byArea.get(o.areaId)?.name ?? tr('people.appointments.calendar')))];
    const opened = looked.length === 0 ? [] : await openAgenda(ring, looked, areas);
    return { ...appointmentsOf(opened, refs, now), notLooked };
  })();
  held.set(key, { at: Date.now(), value });
  value.catch(() => held.delete(key));
  return value;
}

interface SectionData {
  refs: readonly PersonRef[];
  found: Appointments;
}

function when(a: Appointment, lang: Lang): string {
  const day = new Date(a.startsAt);
  return a.allDay
    ? fmtDate(day, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }, lang)
    : fmtDate(day, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }, lang);
}

function AppointmentList({ list, label }: { list: readonly Appointment[]; label: string }) {
  const t = useT();
  if (list.length === 0) return null;
  return (
    <>
      <h4 className="wk-side-sub">{label}</h4>
      <ul className="wk-side-list">
        {list.map((a) => (
          <li key={a.key}>
            <span className="wk-side-main"><a className="wk-link" href={a.open} onClick={closeSheet}>{a.title}</a></span>
            <span className="wk-side-quiet">{when(a, t.lang)}</span>
          </li>
        ))}
      </ul>
    </>
  );
}

function AppointmentsView({ data }: { data: SectionData }) {
  const t = useT();
  const [found, setFound] = useState(data.found);
  const lookEverywhere = async () => {
    try { setFound(await appointmentsAt(data.refs, true)); } catch { /* stays as it is */ }
  };
  return (
    <div data-person-appointments="">
      <AppointmentList list={found.next} label={t('people.appointments.next')} />
      <AppointmentList list={found.last} label={t('people.appointments.last')} />
      {found.next.length === 0 && found.last.length === 0 && <p className="wk-side-quiet">{t('people.appointments.none')}</p>}
      <Missing stores={found.notLooked.map((name) => ({ name }))} onOpen={lookEverywhere} />
    </div>
  );
}

registerPersonSection<SectionData>({
  id: 'appointments',
  order: PERSON_ORDER.meeting,
  title: 'people.section.appointments',
  load: async (input): Promise<SectionResult<SectionData>> => {
    const found = await appointmentsAt(input.refs, false);
    if (found.next.length === 0 && found.last.length === 0 && found.notLooked.length === 0) return { state: 'none' };
    return { state: 'shown', data: { refs: input.refs, found }, locked: false };
  },
  View: AppointmentsView
});

registerTraces({
  id: 'calendar',
  load: async (refs) => {
    const found = await appointmentsAt(refs, false);
    return {
      lines: found.last.map((a) => ({ at: new Date(a.startsAt), what: tr('people.trace.appointment', { title: a.title }), open: a.open })),
      missing: found.notLooked
    };
  }
});

/* Leaving the account (core/leaving.ts). */
forgetOnLeaving(() => {
  held.clear();
});
