/**
 * THE DATES OF CALENDARS AS THIS READER MAY SEE THEM (0058, 0073; out of `CalendarPart.tsx` on 2026-12-29, when the document pages needed the
 * same): what is openly posted, what the seat chosen on the page opens, what the held links read, and — with a ring — what the account reads.
 * The ways add up. A calendar that did not come is named in `lost`, with the reason: gone is not the same as not reached.
 */

import { areaReader } from '../areas/areaRead';
import { areaKeys } from '../chat/chat';
import { fromBase64Url, openText } from '../core/crypto';
import { t } from '../core/i18n';
import type { Ring } from '../core/keys';
import { heldProofs } from '../links/linkAccess';
import { emptyTexts, ITEM_LABEL, itemFieldAad, loadItems, loadPublic, putText, type Days, type ItemKind, type ItemTexts } from './calendar';
import type { CalEvent } from './calendarModel';

export interface DateDetail { readonly location: string | null; readonly notes: string | null; readonly link: string | null; readonly linkLabel: string | null }

export interface ShownDates {
  readonly events: readonly CalEvent[];
  readonly details: ReadonlyMap<string, DateDetail>;
  readonly days: readonly Days[];
  readonly links: readonly string[];
  readonly lost: readonly { readonly calendarId: string; readonly error: unknown }[];
}

export async function loadShownDates({ ids, from, to, ring, seat }: {
  ids: readonly string[]; from: Date; to: Date; ring: Ring | null; seat?: string;
}): Promise<ShownDates> {
  /* 0073 — die Links mit Zugang, die dieser Browser hält: IMMER, auch angemeldet. */
  const links = await heldProofs().catch(() => []);
  const lost: { calendarId: string; error: unknown }[] = [];
  const days = (await Promise.all(ids.map((id) => (ring !== null
    ? loadItems(id, from, to, undefined, seat, links)
    : loadPublic(id, from, to, undefined, seat, links)).catch((error: unknown) => { lost.push({ calendarId: id, error }); return null; }))))
    .filter((d): d is Days => d !== null);

  /*
   * Die Schlüssel: meine (einmal je Tab ausgepackt) — sonst die offen ausgehängten, sonst die der Links in diesem Browser. Der Leser fragt
   * das Konto nicht noch einmal: das ist oben schon geschehen.
   */
  const reader = areaReader(null);
  const keyOf = async (areaId: string, epoch: number): Promise<Uint8Array | null> => {
    if (ring !== null) {
      const mine = (await areaKeys(ring, areaId).catch(() => null))?.get(epoch);
      if (mine !== undefined) return mine;
    }
    return (await reader.key(areaId, epoch)) ?? null;
  };

  const events: CalEvent[] = [];
  const details = new Map<string, DateDetail>();
  /* Je Termin EINMAL geöffnet — auch für sein zweites, drittes Vorkommen (vorher blieben dort Ort und Notiz leer). */
  const texts = new Map<string, ItemTexts>();

  for (const day of days) {
    for (const o of day.occurrences) {
      let found = texts.get(o.itemId);
      if (found === undefined) {
        found = emptyTexts();
        for (const f of o.fields) {
          try {
            const key = await keyOf(f.areaId, f.epoch);
            if (key !== null) putText(found, f.field, await openText(key, itemFieldAad(o.itemId, f.field), fromBase64Url(f.sealed)));
          } catch { /* nicht für mich */ }
        }
        texts.set(o.itemId, found);
      }
      const key = `p:${o.itemId}:${o.occurrenceAt}`;
      details.set(key, { location: found.location, notes: found.notes, link: found.link, linkLabel: found.linkLabel });
      events.push({
        key,
        source: 'item',
        /* Ohne eigenen Titel: der Name des Kalenders („Spotkania z kandydatami") — nicht bloss die Art. */
        title: found.title ?? o.titlePublic ?? day.title ?? ITEM_LABEL[o.kind as ItemKind] ?? t('calendarApp.part.item'),
        start: new Date(o.startsAt),
        end: new Date(o.endsAt),
        allDay: o.allDay,
        areaId: o.visibilityAreaId,
        calendarId: day.calendarId,
        cancelled: o.status === 'cancelled',
        /* 0074 — Teile stehen in ihrem Ganzen, auch hier. */
        program: { itemId: o.itemId, parentItemId: o.parentItemId ?? null, position: o.position ?? null },
        ...(found.link === null ? {} : { link: { url: found.link, label: found.linkLabel } })
      });
    }
  }

  events.sort((a, b) => a.start.getTime() - b.start.getTime());
  return { events, details, days, links, lost };
}
