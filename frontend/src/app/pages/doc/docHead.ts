/** 2026-12-29 — WHAT THE HEAD OF A DOCUMENT SAYS, from the parts and what they answered. Pure; `DocHead` in `PageDoc.tsx` draws it. */

import { weekdaysIn } from '../../core/weekday';
import type { DraftPart } from '../page';
import { text } from '../part';
import { hoursOf, typedContent } from './docContent';
import type { Face, Next, Seen } from './docLive';
import { docOrder } from './docModel';
import { openNow } from './docWords';

export type HeadPost =
  | { readonly kind: 'join'; readonly partId: string }
  | { readonly kind: 'mass' | 'date'; readonly partId: string; readonly next: Next }
  | { readonly kind: 'hours'; readonly partId: string; readonly title: string; readonly value: string; readonly open: boolean }
  /** The way down to the contact; not one of the three, it never comes in their place. */
  | { readonly kind: 'contact'; readonly partId: string; readonly value: string };

/** The event this page is about: its main page is this address — or the page bears its name (a second page, a copy). */
export function ownEvent(parts: readonly DraftPart[], path: string, seen: ReadonlyMap<string, Seen>, name: string | null = null): { readonly partId: string; readonly face: Face } | null {
  for (const part of docOrder(parts)) {
    if (part.kind !== 'event') continue;
    const face = seen.get(part.id)?.faces?.[0];
    if (face !== undefined && (face.path === path || (name !== null && name.trim() !== '' && name.trim() === face.title.trim()))) return { partId: part.id, face };
  }
  return null;
}

/** How many things may stand before the contact, so that it is seen without a signpost. */
const NEAR = 2;

/** The contact, when it lies further down and says something. */
function contactPost(ordered: readonly DraftPart[]): readonly HeadPost[] {
  const at = ordered.findIndex((p) => p.kind === 'contact' && typedContent(p) === true);
  if (at < NEAR) return [];
  const raw = ordered[at].config;
  return [{ kind: 'contact', partId: ordered[at].id, value: text(raw, 'phone') || text(raw, 'email') || text(raw, 'address') }];
}

/** The contact comes last; before it at most three, in the order of their weight: signing up, the next Mass, the next date, the office today. */
export function headPosts(parts: readonly DraftPart[], path: string, seen: ReadonlyMap<string, Seen>, now: Date, name: string | null = null): readonly HeadPost[] {
  const own = ownEvent(parts, path, seen, name);
  const ordered = docOrder(parts);
  const out: HeadPost[] = [];

  const form = ordered.find((p) => p.kind === 'form' && seen.get(p.id)?.state === 'there');
  if (form !== undefined && !(own !== null && (own.face.ended || own.face.cancelled))) out.push({ kind: 'join', partId: form.id });

  const nexts = ordered.flatMap((p) => {
    const next = p.id === own?.partId ? null : seen.get(p.id)?.next;
    return next == null || next.at.getTime() < now.getTime() - 24 * 3_600_000 ? [] : [{ kind: p.kind === 'masses' ? 'mass' as const : 'date' as const, partId: p.id, next }];
  });
  const soonest = (list: typeof nexts) => [...list].sort((a, b) => a.next.at.getTime() - b.next.at.getTime())[0];
  const mass = soonest(nexts.filter((n) => n.kind === 'mass'));
  if (mass !== undefined) out.push(mass);
  /* On the page of an event the program is that event itself: the head has its day already. */
  const ownAt = own?.face.item?.startsAt == null ? null : new Date(own.face.item.startsAt).getTime();
  const date = soonest(nexts.filter((n) => n.kind === 'date' && n.next.at.getTime() !== ownAt && n.next.href !== path && (own === null || n.next.href !== own.face.path)));
  if (date !== undefined) out.push(date);

  for (const part of ordered) {
    if (part.kind !== 'hours' || out.length >= 3) continue;
    const row = hoursOf(part.config).find((r) => r.value !== null && weekdaysIn(r.label).has(now.getDay()));
    if (row === undefined) continue;
    const open = openNow(row.value!, now);
    if (open === null) continue;
    out.push({ kind: 'hours', partId: part.id, title: text(part.config, 'title'), value: row.value!, open });
    break;
  }
  return [...out.slice(0, 3), ...contactPost(ordered)];
}

/** How many signposts may still come: the kinds whose answer is not there yet. */
export function expectedPosts(parts: readonly DraftPart[], seen: ReadonlyMap<string, Seen>): number {
  const waits = (kinds: readonly string[]) => parts.some((p) => kinds.includes(p.kind) && !seen.has(p.id));
  return Math.min(3, Number(waits(['form'])) + Number(waits(['masses'])) + Number(waits(['calendar', 'events', 'program'])));
}

/** What a visitor is not shown: over, empty, gone, not set. A cancelled date and a closed form are said, they are news. */
export function shownToVisitors(part: Pick<DraftPart, 'kind'>, seen: Seen | undefined): boolean {
  if (seen === undefined) return true;
  switch (seen.state) {
    case 'there': case 'cancelled': case 'closed': case 'unreachable': return true;
    case 'past': return part.kind === 'event' && (seen.faces?.[0]?.after ?? null) !== null;
    default: return false;
  }
}
