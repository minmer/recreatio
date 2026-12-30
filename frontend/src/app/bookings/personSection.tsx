/**
 * BOOKINGS AT THE PERSON (2026-12-30): what is certainly theirs — taken with their account or their link, or noted by hand by the
 * office (0169). Never found by a name. The service gives only bookings of groups the viewer reads (`Where.cs`), and only what still
 * counts; what was declined or given back does not appear. Mass intentions are no bookings: they stay in the Mass book.
 */

import { fmtDate, t as tr, useT, type Lang } from '../core/i18n';
import { closeSheet } from '../people/personStore';
import { PERSON_ORDER, registerPersonSection, type SectionResult } from '../people/sections';
import { registerTraces } from '../people/traces';
import { whereOfAll, whereOfThing, type WhereItem } from '../people/where';
import { viewPath } from '../routes';

/** So many of each are shown. */
const SHOWN = 5;

export interface PersonBooking {
  readonly id: string;
  readonly name: string;
  readonly at: Date;
  readonly until: Date | null;
  readonly state: 'confirmed' | 'pending';
  /** The office said so — the booking itself carries only a name. */
  readonly byHand: boolean;
  readonly open: string;
}

/** Every booking once (a person can be reached over several entries), split around `now`. What is asked for but past counts no more. Pure. */
export function personBookings(items: readonly WhereItem[], now: Date, shown: number = SHOWN): { next: PersonBooking[]; last: PersonBooking[] } {
  const all = new Map<string, PersonBooking>();
  for (const item of whereOfThing(items, 'booking').open) {
    const at = new Date(item.at ?? '');
    if (item.id === null || item.moduleId === null || Number.isNaN(at.getTime())) continue;
    const was = all.get(item.id);
    const until = item.until === null ? null : new Date(item.until);
    all.set(item.id, {
      id: item.id, name: item.name ?? tr('bookings.dialog.reservation'), at, until, state: item.kind === 'confirmed' ? 'confirmed' : 'pending',
      byHand: item.origin === 'hand' && was?.byHand !== false, open: viewPath('bookings', item.moduleId)
    });
  }
  const over = (b: PersonBooking) => (b.until ?? b.at).getTime() <= now.getTime();
  const list = [...all.values()].sort((a, b) => a.at.getTime() - b.at.getTime());
  return { next: list.filter((b) => !over(b)).slice(0, shown), last: list.filter((b) => over(b) && b.state === 'confirmed').reverse().slice(0, shown) };
}

const day = (at: Date, lang: Lang) => fmtDate(at, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }, lang);
const time = (at: Date, lang: Lang) => fmtDate(at, { hour: '2-digit', minute: '2-digit' }, lang);

/** One day with its hours, or from one day to another. */
function when(b: PersonBooking, lang: Lang): string {
  if (b.until === null || b.until.toDateString() === b.at.toDateString()) return `${day(b.at, lang)}, ${time(b.at, lang)}`;
  return `${day(b.at, lang)} – ${day(b.until, lang)}`;
}

function BookingList({ list, label }: { list: readonly PersonBooking[]; label: string }) {
  const t = useT();
  if (list.length === 0) return null;
  return (
    <>
      <h4 className="wk-side-sub">{label}</h4>
      <ul className="wk-side-list">
        {list.map((b) => (
          <li key={b.id} data-booking={b.id}>
            <span className="wk-side-main"><a className="wk-link" href={b.open} onClick={closeSheet}>{b.name}</a></span>
            <span className="wk-side-quiet">
              {[when(b, t.lang), b.state === 'pending' ? t('bookings.open.status.pending') : null, b.byHand ? t('bookings.whose.byHand') : null].filter(Boolean).join(' · ')}
            </span>
          </li>
        ))}
      </ul>
    </>
  );
}

interface Found { readonly next: readonly PersonBooking[]; readonly last: readonly PersonBooking[] }

registerPersonSection<Found>({
  id: 'bookings',
  order: PERSON_ORDER.bookings,
  title: 'people.section.bookings',
  load: async (input): Promise<SectionResult<Found>> => {
    const found = personBookings(input.where, new Date());
    return found.next.length + found.last.length === 0 ? { state: 'none' } : { state: 'shown', data: found, locked: false };
  },
  View: ({ data }) => {
    const t = useT();
    return (
      <div data-person-bookings="">
        <BookingList list={data.next} label={t('people.appointments.next')} />
        <BookingList list={data.last} label={t('people.appointments.last')} />
      </div>
    );
  }
});

/* Also a trace of "last contact": a booking that took place. */
registerTraces({
  id: 'bookings',
  load: async (refs) => ({
    lines: personBookings(await whereOfAll(refs), new Date()).last.map((b) => ({ at: b.at, what: tr('people.trace.booking', { name: b.name }), open: b.open }))
  })
});
