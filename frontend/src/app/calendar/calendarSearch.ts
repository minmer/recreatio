/**
 * APPOINTMENTS IN CTRL K (package 6, joint 8) — the appointments of the last month and the next half year, their titles
 * opened in this browser (`openAgenda`, nothing asked of the service by word). Each appointment once: its next time,
 * else its last. A hit opens its day in the calendar.
 */

import { forgetOnLeaving } from '../core/leaving';
import { fmtDate, t } from '../core/i18n';
import { keyOf } from '../core/dayMath';
import { viewPath } from '../routes';
import type { SearchEntry } from '../shell/search';
import { registerSearch } from '../shell/searchSources';
import { ringNow, areasNow } from '../people/sheetData';
import { loadAgenda, openAgenda, type OpenedItem } from './agenda';

const BACK_DAYS = 30;
const AHEAD_DAYS = 180;
const KEEP_MS = 60_000;

/** Pure — each appointment once: the next time from `now`, else the last one. */
export function appointmentHits(opened: readonly Pick<OpenedItem, 'occurrence' | 'title'>[], now: Date): SearchEntry[] {
  const at = now.getTime();
  const best = new Map<string, Pick<OpenedItem, 'occurrence' | 'title'>>();
  for (const o of opened) {
    if (o.occurrence.status === 'cancelled') continue;
    const had = best.get(o.occurrence.itemId);
    const time = Date.parse(o.occurrence.startsAt);
    if (had === undefined) { best.set(o.occurrence.itemId, o); continue; }
    const was = Date.parse(had.occurrence.startsAt);
    const better = time >= at ? (was < at || time < was) : (was < at && time > was);
    if (better) best.set(o.occurrence.itemId, o);
  }
  return [...best.values()].map((o) => {
    const day = new Date(o.occurrence.startsAt);
    return {
      id: `event:${o.occurrence.itemId}`,
      label: o.title,
      kind: t('shell.search.kind.appointment'),
      href: viewPath('calendar', keyOf(day)),
      hint: fmtDate(day, o.occurrence.allDay ? { day: 'numeric', month: 'short', year: 'numeric' } : { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
    };
  });
}

let held: { at: number; value: Promise<SearchEntry[]> } | null = null;

function appointmentsNow(): Promise<SearchEntry[]> {
  if (held !== null && Date.now() - held.at < KEEP_MS) return held.value;
  const value = (async () => {
    const ring = await ringNow();
    if (ring === null) return [];
    const now = new Date();
    const from = new Date(now.getTime() - BACK_DAYS * 86_400_000);
    const to = new Date(now.getTime() + AHEAD_DAYS * 86_400_000);
    const [{ occurrences }, areas] = await Promise.all([loadAgenda(from, to), areasNow()]);
    return appointmentHits(await openAgenda(ring, occurrences.filter((o) => o.status !== 'cancelled'), areas), now);
  })();
  held = { at: Date.now(), value };
  value.catch(() => { if (held?.value === value) held = null; });
  return value;
}

registerSearch({ id: 'appointments', order: 20, load: () => appointmentsNow() });

/* Leaving the account (core/leaving.ts). */
forgetOnLeaving(() => {
  held = null;
});
