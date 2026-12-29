/**
 * 2026-12-29 — WHAT A LIVE PART OF A DOCUMENT HAS TO SAY RIGHT NOW, asked once and used three times: by the head of the page ("what comes
 * next"), by the part itself, and by the notes for the author ("this date has passed").
 *
 * <b>Seven answers, never mixed</b>: there · empty · past · cancelled · closed · gone · unreachable (and `unset`: nothing chosen yet).
 * "Not reached" is never shown as "there is nothing" — a visitor would believe it.
 *
 * Every loader is fetched only when a page has such a part: a page of texts loads none of this.
 */

import { forgetOnLeaving } from '../../core/leaving';
import type { ProfileKind } from '../../areas/profile';
import type { DateDetail } from '../../calendar/shownDates';
import type { CalEvent } from '../../calendar/calendarModel';
import type { ProgramNode } from '../../calendar/program';
import { addDays, startOfDay } from '../../core/dayMath';
import type { Ring } from '../../core/keys';
import type { EventCard, EventWhen } from '../../events/events';
import type { PublicMass } from '../../masses/mass';
import { ownName, type MassSpot } from './docMass';
import { flag, idsOf, maybeNumber, text, type RawConfig } from '../part';

export type SeenState = 'there' | 'empty' | 'past' | 'cancelled' | 'closed' | 'gone' | 'unreachable' | 'unset';

/** One thing that comes, for the signposts of the head. */
export interface Next {
  readonly title: string;
  readonly at: Date;
  readonly end: Date | null;
  readonly allDay: boolean;
  readonly place: string | null;
  readonly href: string | null;
  /** The group (or its calendar), for its colour. */
  readonly areaId: string | null;
}

/** A card of an event or a group, opened in this browser. */
export interface Face {
  readonly areaId: string;
  readonly type: ProfileKind;
  readonly title: string;
  readonly lead: string | null;
  readonly place: string | null;
  readonly item: EventCard['item'];
  readonly path: string | null;
  readonly after: string | null;
  readonly imageId: string | null;
  readonly category: string | null;
  readonly organiser: string | null;
  readonly open: boolean;
  readonly ended: boolean;
  readonly cancelled: boolean;
}

export interface Seen {
  readonly state: SeenState;
  readonly next?: Next | null;
  readonly masses?: readonly PublicMass[];
  /** Name and place from the entries themselves, by `massKey`. */
  readonly spots?: ReadonlyMap<string, MassSpot>;
  readonly dates?: readonly CalEvent[];
  readonly details?: ReadonlyMap<string, DateDetail>;
  readonly program?: ProgramNode;
  readonly faces?: readonly Face[];
  /** Calendars that no longer exist (or that this reader has no part in), beside others that came. */
  readonly lost?: readonly string[];
}

export interface Reader { readonly ring: Ring | null; readonly seat?: string }
export const VISITOR: Reader = { ring: null };

/** The kinds this file answers for. Everything else has its content in itself, or answers in its own view. */
const LIVE: ReadonlySet<string> = new Set(['masses', 'calendar', 'program', 'form', 'events', 'event']);
export const isLive = (kind: string): boolean => LIVE.has(kind);

export interface Asked { readonly kind: string; readonly config: RawConfig; readonly moduleId: string }

const HOLD_MS = 4 * 60_000;
const held = new Map<string, { readonly at: number; readonly answer: Promise<Seen> }>();
export const forgetSeen = (): void => held.clear();

const readers = new WeakMap<Ring, number>();
let rings = 0;
const ringNo = (ring: Ring | null): number => {
  if (ring === null) return 0;
  let n = readers.get(ring);
  if (n === undefined) { n = ++rings; readers.set(ring, n); }
  return n;
};

/** `null`: not a live part. The answer never throws. */
export function seen(part: Asked, who: Reader = VISITOR): Promise<Seen> | null {
  const ask = LOADERS[part.kind];
  if (ask === undefined) return null;
  /* Only dates come differently to somebody who holds keys. */
  const reader = part.kind === 'calendar' || part.kind === 'program' ? who : VISITOR;
  const key = `${ringNo(reader.ring)}|${reader.seat ?? ''}|${part.kind}|${part.moduleId}|${JSON.stringify(part.config)}`;
  const had = held.get(key);
  if (had !== undefined && Date.now() - had.at < HOLD_MS) return had.answer;
  const answer = ask(part, reader).catch(async (e: unknown): Promise<Seen> => ({ state: await reasonOf(e) }));
  held.set(key, { at: Date.now(), answer });
  /* A failure is asked again the next time. */
  void answer.then((a) => { if (a.state === 'unreachable') held.delete(key); });
  return answer;
}

/** A clear no of the service (404, 410, 403): gone for this reader. Everything else did not reach us. */
export async function reasonOf(e: unknown): Promise<'gone' | 'unreachable'> {
  const status = typeof e === 'object' && e !== null ? (e as { status?: unknown }).status : undefined;
  return typeof status === 'number' && status >= 400 && status < 500 && status !== 429 ? 'gone' : 'unreachable';
}

const ahead = (end: Date | null, start: Date, now: Date): boolean => (end ?? start).getTime() > now.getTime();
const filled = (s: string | null | undefined): string | null => { const v = (s ?? '').trim(); return v === '' ? null : v; };

/* -- Masses ---------------------------------------------------------------------------------------- */

export const MASS_DAYS = 7;
export const massKey = (m: Pick<PublicMass, 'itemId' | 'occurrenceAt'>): string => `${m.itemId}|${new Date(m.occurrenceAt).getTime()}`;

export const nameOf = (m: PublicMass, spots: Seen['spots']): string => m.title ?? spots?.get(massKey(m))?.name ?? '';

/** Extra words: without them the week still stands. At most eight calendars. */
async function spotsOf(list: readonly PublicMass[], from: Date, to: Date): Promise<ReadonlyMap<string, MassSpot>> {
  const out = new Map<string, MassSpot>();
  const ids = [...new Set(list.map((m) => m.calendarId))].slice(0, 8);
  try {
    const { loadShownDates } = await import('../../calendar/shownDates');
    const got = ids.length === 0 ? null : await loadShownDates({ ids, from, to, ring: null });
    for (const e of got?.events ?? []) {
      const at = e.key.slice(e.key.indexOf(':', 2) + 1);
      out.set(`${e.program?.itemId}|${new Date(at).getTime()}`, { name: e.title, place: got?.details.get(e.key)?.location ?? '' });
    }
  } catch { /* the times are enough */ }
  return out;
}

async function masses(part: Asked): Promise<Seen> {
  const { loadPlan } = await import('../../masses/mass');
  const from = startOfDay(new Date());
  const days = Math.max(1, Math.min(31, maybeNumber(part.config, 'days') ?? MASS_DAYS));
  const plan = await loadPlan(text(part.config, 'calendar') || undefined, from, addDays(from, days));
  const now = new Date();
  const spots = await spotsOf(plan.masses, from, addDays(from, days));
  const next = plan.masses.find((m) => m.status !== 'cancelled' && m.kind === 'mass' && new Date(m.endsAt).getTime() > now.getTime());
  return {
    state: plan.masses.some((m) => new Date(m.endsAt).getTime() > now.getTime()) ? 'there' : 'empty',
    masses: plan.masses, spots,
    next: next === undefined ? null : {
      title: ownName(nameOf(next, spots), next.calendarTitle) === '' ? '' : nameOf(next, spots), at: new Date(next.startsAt), end: new Date(next.endsAt), allDay: false,
      place: filled(spots.get(massKey(next))?.place), href: null, areaId: next.calendarId
    }
  };
}

/* -- Dates of calendars ----------------------------------------------------------------------------- */

/** How far a list of dates looks. A small group may meet once in a season. */
const DATE_DAYS = 120;

async function calendar(part: Asked, reader: Reader): Promise<Seen> {
  const ids = idsOf(text(part.config, 'calendars'));
  if (ids.length === 0) return { state: 'unset' };
  const { loadShownDates } = await import('../../calendar/shownDates');
  const from = startOfDay(new Date());
  const got = await loadShownDates({ ids, from, to: addDays(from, DATE_DAYS), ring: reader.ring, seat: reader.seat });
  const reasons = await Promise.all(got.lost.map((l) => reasonOf(l.error)));
  if (got.lost.length === ids.length) return { state: reasons.includes('unreachable') ? 'unreachable' : 'gone' };
  const now = new Date();
  /* A part of a program stands in its whole. */
  const here = new Set(got.events.map((e) => e.program?.itemId));
  const dates = got.events.filter((e) => e.end.getTime() > now.getTime() && !(e.program?.parentItemId != null && here.has(e.program.parentItemId)));
  /* For the head: what happens once says more than what is every week — unless it is far away. */
  const times = new Map<string, number>();
  for (const e of dates) times.set(e.program?.itemId ?? e.key, (times.get(e.program?.itemId ?? e.key) ?? 0) + 1);
  const comes = dates.filter((e) => !e.cancelled);
  const once = comes.find((e) => times.get(e.program?.itemId ?? e.key) === 1 && e.start.getTime() - now.getTime() < 21 * 24 * 3_600_000);
  const first = once ?? comes[0];
  return {
    state: dates.length === 0 ? 'empty' : 'there',
    dates, details: got.details,
    lost: got.lost.filter((_, i) => reasons[i] === 'gone').map((l) => l.calendarId),
    next: first === undefined ? null : {
      title: first.title, at: first.start, end: first.end, allDay: first.allDay,
      place: got.details.get(first.key)?.location ?? null, href: null, areaId: first.calendarId ?? first.areaId
    }
  };
}

/* -- One date with its program ----------------------------------------------------------------------- */

async function program(part: Asked, reader: Reader): Promise<Seen> {
  const item = text(part.config, 'item');
  if (item === '') return { state: 'unset' };
  const { loadProgram, openProgram } = await import('../../calendar/program');
  const got = await loadProgram(item);
  const node = await openProgram(got.items, reader.ring);
  if (node === null) return { state: 'gone' };
  const state: SeenState = node.cancelled ? 'cancelled' : node.end.getTime() <= Date.now() ? 'past' : 'there';
  return {
    state, program: node,
    next: state !== 'there' ? null : { title: node.title, at: node.start, end: node.end, allDay: node.allDay, place: node.location, href: null, areaId: got.calendarId }
  };
}

/* -- A form ------------------------------------------------------------------------------------------ */

async function form(part: Asked): Promise<Seen> {
  const { loadForm } = await import('../../forms/form');
  const got = await loadForm(part.moduleId);
  return { state: got.closed ? 'closed' : 'there' };
}

/* -- Events and groups -------------------------------------------------------------------------------- */

async function faceOf(card: EventCard): Promise<Face> {
  const [{ openCard }, profile] = await Promise.all([import('../../events/events'), import('../../areas/profile')]);
  const [face, texts] = await Promise.all([
    card.card == null ? null : profile.openCard(card.card, card.areaId, null).catch(() => null),
    openCard({ ...card, card: null }).catch(() => ({ title: null, location: null }))
  ]);
  return {
    areaId: card.areaId,
    type: card.type ?? 'event',
    title: filled(face?.title) ?? filled(card.page.title) ?? filled(texts.title) ?? card.name,
    lead: filled(face?.lead) ?? filled(card.page.lead),
    place: filled(texts.location),
    item: card.item,
    path: filled(card.page.path),
    after: card.after?.path ?? null,
    imageId: card.page.imageId,
    category: card.kind,
    organiser: card.organiser,
    open: card.open,
    ended: card.ended === true,
    cancelled: card.item?.status === 'cancelled'
  };
}

const nextOfFace = (face: Face): Next | null => {
  if (face.item?.startsAt == null || face.cancelled) return null;
  const at = new Date(face.item.startsAt);
  const end = face.item.endsAt === null ? null : new Date(face.item.endsAt);
  if (!ahead(end, at, new Date())) return null;
  return { title: face.title, at, end, allDay: face.item.allDay, place: face.place, href: face.path, areaId: face.areaId };
};

const TYPES: readonly ProfileKind[] = ['event', 'group', 'organisation', 'course', 'school', 'class'];
export const eventsType = (config: RawConfig): ProfileKind => {
  const said = text(config, 'type');
  return (TYPES as readonly string[]).includes(said) ? said as ProfileKind : 'event';
};

async function events(part: Asked): Promise<Seen> {
  const { loadEvents } = await import('../../events/events');
  const when = text(part.config, 'when');
  const got = await loadEvents({
    areas: idsOf(text(part.config, 'areas')), type: eventsType(part.config), deep: flag(part.config, 'deep', true), kind: text(part.config, 'kind'),
    when: (when === 'past' || when === 'all' ? when : 'coming') as EventWhen, limit: Math.max(1, Math.min(200, maybeNumber(part.config, 'limit') ?? 24)), module: part.moduleId
  });
  const faces = await Promise.all(got.events.map(faceOf));
  const nexts = faces.map(nextOfFace).filter((n): n is Next => n !== null).sort((a, b) => a.at.getTime() - b.at.getTime());
  return { state: faces.length === 0 ? 'empty' : 'there', faces, next: nexts[0] ?? null };
}

/** `?wydarzenie=<area>`: a page that shows whichever event the address names. */
const fromAddress = (): string => {
  const hash = typeof window === 'undefined' ? '' : window.location.hash;
  const at = hash.indexOf('?');
  return at < 0 ? '' : (new URLSearchParams(hash.slice(at + 1)).get('wydarzenie') ?? '').trim(); // i18n-ignore
};

async function event(part: Asked): Promise<Seen> {
  const areaId = text(part.config, 'area') || fromAddress();
  if (areaId === '') return { state: 'unset' };
  const [{ loadEvent }, { loadPublicProfile }] = await Promise.all([import('../../events/events'), import('../../areas/profile')]);
  const [profile, listed] = await Promise.all([loadPublicProfile(areaId), loadEvent(areaId).then((one) => one.event, () => null)]);
  const face = await faceOf({
    areaId, type: profile.kind, kind: profile.category, name: filled(profile.name) ?? '', organiser: listed?.organiser ?? null,
    page: {
      path: profile.main?.path ?? listed?.page.path ?? '', title: listed?.page.title ?? null, lead: listed?.page.lead ?? null,
      imageId: profile.imageId ?? listed?.page.imageId ?? null
    },
    card: profile.card, after: profile.after, ended: profile.ended,
    item: profile.item === null ? null : { ...profile.item, status: profile.item.status ?? listed?.item?.status ?? null },
    open: profile.forms.length > 0, via: 'rule'
  });
  return { state: face.cancelled ? 'cancelled' : face.ended ? 'past' : 'there', faces: [face], next: nextOfFace(face) };
}

const LOADERS: Readonly<Record<string, (part: Asked, reader: Reader) => Promise<Seen>>> = { masses, calendar, program, form, events, event };

/* Leaving the account (core/leaving.ts). */
forgetOnLeaving(() => {
  held.clear();
});
