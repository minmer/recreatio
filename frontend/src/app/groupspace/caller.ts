/**
 * 2026-12-29 — WHO STANDS AT THE ENTRANCE OF A GROUP (`#/moje/<area>`), and by which way this browser reads it:
 *
 *   account   somebody signed in whose roles reach the area
 *   link      nobody is signed in, and a held access link reads it (a link counts for the service only without a session)
 *   seat      a person without an account: the place of a form or of a link, held in this browser
 *
 * Everything else about the entrance asks this caller and not the account. The service decides each time; what it refuses is absent
 * here, and only a missing network is an error (`Unreachable`).
 */

import { isPart, loadAreas, type AreaRow } from '../areas/area';
import { areaKeyAt } from '../chat/chat';
import type { GraphLike } from '../chat/chatAuthor';
import type { StoredGroup } from '../groups/groupPlan';
import type { UnitView } from '../communities/communityJson';
import { loadSetup } from '../communities/communityStore';
import { loadMe, loadMeNow, type Me } from '../core/me';
import { openWith, seatOwnNameAad } from '../core/names';
import { keysFor } from '../core/ringOf';
import { knowWho, sessionNow, Unreachable, whoNow, type Who } from '../core/session';
import { heldAreaKey, heldLinkKeys, type HeldKeys } from '../links/linkAccess';
import { linkMe } from '../links/linkMe';
import { openSeatRoles } from '../roles/memberRole';
import { rememberSeatAreaKeys, seatAreaKey } from '../roles/roleBundle';
import { isChallenge, loadPortal, openGrants, openPortal, type Portal } from '../seats/seat';
import { heldSeats, recall } from '../seats/seatKeep';

export type Level = 'read' | 'write' | 'admin';

interface Common {
  readonly areaId: string;
  readonly areaName: string;
  readonly level: Level;
  /** The key of one epoch of an area — `undefined`: this browser does not hold it. */
  readonly key: (areaId: string, epoch: number) => Promise<Uint8Array | undefined>;
}
export interface AccountCaller extends Common {
  readonly kind: 'account';
  readonly who: Who;
  readonly me: Me;
  readonly graph: GraphLike;
  readonly area: AreaRow;
  readonly areas: readonly AreaRow[];
}
export interface LinkCaller extends Common {
  readonly kind: 'link';
  readonly me: Me;
  readonly token: string;
  readonly label: string | null;
  readonly held: HeldKeys;
}
export interface SeatCaller extends Common {
  readonly kind: 'seat';
  readonly token: string;
  readonly seatId: string;
  readonly seatKey: Uint8Array;
  readonly name: string | null;
  readonly portal: Portal;
  readonly calendars: readonly { readonly calendarId: string; readonly title: string }[];
  /** Somebody is signed in all the same: this place belongs to another person, or is not in the account yet. */
  readonly who: Who | null;
}
export type Caller = AccountCaller | LinkCaller | SeatCaller;

/** Nobody the group knows: what this browser may say without giving anything away. */
export interface Stranger {
  readonly kind: 'stranger';
  readonly who: Who | null;
  /** Signed in, but the keys of the account are closed in this tab. */
  readonly locked: boolean;
  /** A held link would open the group once it is in the account. */
  readonly linkToAdd: string | null;
  /** 0170 — a held link leads into the group through its questions. */
  readonly linkThatAsks: string | null;
  /** This browser holds something personal: links or places, for whatever. */
  readonly holds: boolean;
}

/** Who it is, so that a page can tell that somebody else stands there now. */
export const callerId = (c: Caller | Stranger): string =>
  c.kind === 'account' ? `account:${c.who.accountId}` : c.kind === 'link' ? `link:${c.token}` : c.kind === 'seat' ? `seat:${c.token}` : `stranger:${c.who?.accountId ?? ''}`;

/** The part of a group's own document that says who does what: positions with their words, people where the group shows them. */
export interface GroupDoc { readonly view: UnitView | null; readonly group: StoredGroup | null }

export const same = (a: string | null | undefined, b: string | null | undefined): boolean =>
  a != null && b != null && a.toLowerCase() === b.toLowerCase();

const RANK: Readonly<Record<string, number>> = { read: 1, write: 2, admin: 3 };
const higher = (a: string, b: string): boolean => (RANK[a] ?? 0) > (RANK[b] ?? 0);
const levelOf = (word: string): Level => (word === 'admin' || word === 'write' ? word : 'read');

/** A refusal is no answer about this group; a missing network is. */
const orNull = (e: unknown): null => { if (e instanceof Unreachable) throw e; return null; };

/* -- Signed in ---------------------------------------------------------------------------------- */

/** A group one belongs to: not one's own area, not the hidden area of a conversation, not a protected part of a group (0170). */
export const isGroup = (a: Pick<AreaRow, 'myLevel' | 'personal' | 'ownChat' | 'partOf'>): boolean => a.myLevel !== null && a.personal !== true && a.ownChat == null && !isPart(a);

/**
 * What this device has kept is good while the service says the same. Whoever has only just come in holds more than that: with the older ring
 * the group would stay without names and without one's own role until the next visit.
 */
export const freshest = async (kept: Me | null, ring: Me['ring'] | null, now: () => Promise<Me | null>): Promise<Me | null> =>
  (kept !== null && (ring === null || kept.ring === ring) ? kept : now());

/** The account behind this tab as a caller — also for the window of a group (`people/thingsSection.tsx`). */
export async function accountCaller(areaId: string, given?: { readonly who: Who; readonly areas: readonly AreaRow[] }): Promise<AccountCaller | null> {
  const who = given?.who ?? whoNow();
  if (who === null) return null;
  const areas = given?.areas ?? (await loadAreas()).areas;
  const area = areas.find((a) => same(a.areaId, areaId));
  if (area === undefined || area.myLevel === null) return null;
  const [kept, keys] = await Promise.all([loadMe(who), keysFor(who)]);
  const me = await freshest(kept, keys.ring, () => loadMeNow(who));
  if (me === null) return null;
  return {
    kind: 'account', who, me, graph: keys.graph, area, areas, areaId: area.areaId, areaName: area.name, level: area.myLevel,
    key: async (id, epoch) => await areaKeyAt(me.ring, id, epoch).catch(() => undefined) ?? undefined
  };
}

/* -- A link ------------------------------------------------------------------------------------------ */

interface LinkPlace { readonly areaId: string; readonly name: string; readonly level: Level; readonly token: string; readonly label: string | null }

function linkPlaces(held: HeldKeys): LinkPlace[] {
  const out = new Map<string, LinkPlace>();
  for (const role of held.roles) {
    for (const a of role.areas) {
      const had = out.get(a.areaId.toLowerCase());
      if (had !== undefined && !higher(a.capability, had.level)) continue;
      out.set(a.areaId.toLowerCase(), { areaId: a.areaId, name: a.name || had?.name || '', level: levelOf(a.capability), token: role.token, label: role.label });
    }
  }
  return [...out.values()];
}

export async function linkCaller(areaId: string): Promise<LinkCaller | null> {
  const held = await heldLinkKeys().catch(orNull);
  const place = held === null ? undefined : linkPlaces(held).find((p) => same(p.areaId, areaId));
  if (held === null || place === undefined) return null;
  /* From here on the proofs travel with every question. */
  const me = await linkMe().catch(orNull);
  if (me === null) return null;
  return {
    kind: 'link', me, held, token: place.token, label: place.label, areaId: place.areaId, areaName: place.name, level: place.level,
    key: async (id, epoch) => await heldAreaKey(id, epoch) ?? undefined
  };
}

/* -- A seat ------------------------------------------------------------------------------------------ */

interface OpenSeat {
  readonly token: string;
  readonly portal: Portal;
  readonly seatKey: Uint8Array;
  readonly name: string | null;
  readonly areas: readonly { readonly areaId: string; readonly name: string; readonly calendars: readonly { readonly calendarId: string; readonly title: string }[] }[];
}

/** One held place, opened — `null`: taken back, waiting for its first question, or its key does not fit. */
export async function openSeat(token: string): Promise<OpenSeat | null> {
  const held = recall(token);
  if (held === null) return null;
  const portal = await loadPortal(token).catch(orNull);
  if (portal === null || isChallenge(portal)) return null;
  try {
    const seatKey = await openPortal(portal, held);
    const grants = await openGrants(portal.grants, seatKey);
    rememberSeatAreaKeys(new Map([...grants].map(([id, one]) => [id, new Map([[one.epoch, one.key]])])));
    const roles = await openSeatRoles(portal.seatId, seatKey, portal.roles).catch(() => null);
    const areas = new Map<string, { areaId: string; name: string; calendars: { calendarId: string; title: string }[] }>();
    const add = (id: string, name: string, calendars: readonly { readonly calendarId: string; readonly title: string }[]) => {
      const had = areas.get(id.toLowerCase()) ?? { areaId: id, name, calendars: [] };
      for (const c of calendars) if (!had.calendars.some((x) => x.calendarId === c.calendarId)) had.calendars.push(c);
      areas.set(id.toLowerCase(), had);
    };
    for (const g of portal.grants) if (grants.has(g.areaId)) add(g.areaId, g.areaName, g.calendars);
    for (const a of roles?.areas ?? []) add(a.areaId, a.name, a.calendars);
    const name = portal.ownNameSealed == null ? null : await openWith(seatKey, seatOwnNameAad(portal.seatId), portal.ownNameSealed);
    return { token, portal, seatKey, name, areas: [...areas.values()] };
  } catch {
    return null;
  }
}

async function seatCaller(areaId: string, who: Who | null): Promise<SeatCaller | null> {
  for (const token of heldSeats()) {
    const seat = await openSeat(token);
    const place = seat?.areas.find((a) => same(a.areaId, areaId));
    if (seat === null || place === undefined) continue;
    return {
      kind: 'seat', token, seatId: seat.portal.seatId, seatKey: seat.seatKey, name: seat.name, portal: seat.portal, calendars: place.calendars, who,
      areaId: place.areaId, areaName: place.name, level: 'read',
      key: async (id, epoch) => seatAreaKey(id, epoch) ?? undefined
    };
  }
  return null;
}

/* -- Who it is ----------------------------------------------------------------------------------------- */

/** Who stands at this entrance. Throws `Unreachable` when nobody can be asked. */
export async function findCaller(areaId: string): Promise<Caller | Stranger> {
  const session = await sessionNow();
  if (!session.reached) throw new Unreachable();
  const who = session.who;
  let locked = false;
  if (who !== null) {
    knowWho(who);
    const areas = (await loadAreas()).areas;
    const mine = await accountCaller(areaId, { who, areas });
    if (mine !== null) return mine;
    locked = areas.some((a) => same(a.areaId, areaId) && a.myLevel !== null);
  } else {
    const linked = await linkCaller(areaId);
    if (linked !== null) return linked;
  }
  const seated = await seatCaller(areaId, who);
  if (seated !== null) return seated;
  const links = await heldLinkKeys().catch(orNull);
  const held = who === null ? null : links;
  return {
    kind: 'stranger', who, locked, linkThatAsks: links?.links.find((l) => l.asks !== undefined && same(l.asks, areaId))?.token ?? null,
    linkToAdd: (held === null ? undefined : linkPlaces(held).find((p) => same(p.areaId, areaId)))?.token ?? null,
    holds: heldSeats().length > 0 || links?.links.some((l) => l.info !== null || l.asks !== undefined) === true
  };
}

/** The group's own document, as far as this caller may read it. */
export async function groupDocOf(caller: Caller): Promise<GroupDoc> {
  const none: GroupDoc = { view: null, group: null };
  if (caller.kind === 'seat') return none;
  const row = await loadSetup(caller.kind === 'account' ? caller.me.ring : null, caller.areaId).catch(orNull);
  const stored = row?.stored ?? null;
  if (stored === null) return none;
  return stored.kind === 'group' ? { view: null, group: stored } : { view: stored.view ?? null, group: null };
}

/* -- All my groups --------------------------------------------------------------------------------------- */

export interface Place {
  readonly areaId: string;
  readonly name: string;
  readonly by: 'account' | 'link' | 'seat';
  readonly level: Level;
  /** Through a link: the group's own document, which names the unit and the position. */
  readonly doc: GroupDoc;
}
export interface Places {
  readonly who: Who | null;
  readonly me: Me | null;
  readonly locked: boolean;
  readonly places: readonly Place[];
  /** The links of this browser, for their other conversations. */
  readonly links: readonly { readonly token: string; readonly invitationId: string; readonly roleId: string }[];
}

const NO_DOC: GroupDoc = { view: null, group: null };

/** Every group this browser reaches, each once: through the account first, then a link, then a seat. */
export async function myPlaces(): Promise<Places> {
  const session = await sessionNow();
  if (!session.reached) throw new Unreachable();
  const who = session.who;
  const out = new Map<string, Place>();
  const put = (p: Place) => { if (!out.has(p.areaId.toLowerCase())) out.set(p.areaId.toLowerCase(), p); };

  let me: Me | null = null;
  if (who !== null) {
    knowWho(who);
    const [areas, mine] = await Promise.all([loadAreas().then((r) => r.areas), loadMe(who).catch(orNull)]);
    me = mine;
    for (const a of areas) if (isGroup(a)) put({ areaId: a.areaId, name: a.name, by: 'account', level: a.myLevel!, doc: NO_DOC });
  }

  const held = await heldLinkKeys().catch(orNull);
  if (who === null && held !== null && held.roles.length > 0) {
    me = await linkMe().catch(orNull);
    const found = await Promise.all(linkPlaces(held).map(async (p): Promise<Place> => {
      const row = await loadSetup(null, p.areaId).catch(orNull);
      const stored = row?.stored ?? null;
      const doc: GroupDoc = stored === null ? NO_DOC : stored.kind === 'group' ? { view: null, group: stored } : { view: stored.view ?? null, group: null };
      return { areaId: p.areaId, name: doc.view?.unit.name ?? p.name, by: 'link', level: p.level, doc };
    }));
    /* A link of a community opens helping areas too (whoever answers "write to us"): only its units are groups. */
    const units = found.filter((p) => p.doc.view !== null);
    for (const p of units.length > 0 ? [...units, ...found.filter((x) => x.doc.group !== null)] : found) put(p);
  }
  for (const token of heldSeats()) {
    const seat = await openSeat(token);
    for (const a of seat?.areas ?? []) put({ areaId: a.areaId, name: a.name, by: 'seat', level: 'read', doc: NO_DOC });
  }
  return {
    who, me, locked: who !== null && me === null, places: [...out.values()],
    links: (held?.links ?? []).flatMap((l) => (l.info === null ? [] : [{ token: l.token, invitationId: l.info.invitationId, roleId: l.info.roleId }]))
  };
}
