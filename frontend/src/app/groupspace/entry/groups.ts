/**
 * A WHOLE GROUP ENTERS ANOTHER ONE (0170, GROUP-RULES.md section 6; `Entry.Group.cs`): what the pages of both groups ask the service.
 *
 *   the leader of the small group    brings it in with the role of those who lead it, and sees who has not answered yet, never what
 *   a member of the small group      reads at the entrance of their own group where it goes, and sends their data themselves, or not
 *   the administrators of the large  read what was sent, and which group it came with; who has not answered, or how many there are, they
 *                                    are not told
 *
 * "small" and "large" are only words for the two sides; any group can be either.
 */

import type { AreaRow } from '../../areas/area';
import { areaKeysFor, loadAreaNames, openNames } from '../../chat/chat';
import type { SealedRole } from '../../core/keys';
import { openSeatName } from '../../core/names';
import { call, LINKS_HEADER, Unreachable } from '../../core/session';
import { heldProofs } from '../../links/linkAccess';
import { fromBase64Url, open as unseal, unwrapKey } from '../../core/crypto';
import { seatAad } from '../../seats/seat';
import { announceSeats, forget, heldSeats, keyTextOf, remember } from '../../seats/seatKeep';
import { splitPath } from '../../ui/pathName';
import { dayWords } from '../bits';
import { isGroup, same, type AccountCaller, type Caller } from '../caller';
import { REFUSALS, sentOf, whyNot, type Answers, type NewPlace, type Outcome, type Self } from './enter';
import { controllerMark, openMine, type News } from './mine';
import type { Description, Entrance } from './model';

/** Its page: `#/moje/<group>/grupy`. */
export const GROUPS_PAGE = 'grupy';

/** The day of a moment, in words. */
export const dayOf = (at: string, locale: string): string => dayWords(at.slice(0, 10), locale);

/* -- For the members ------------------------------------------------------------------------------------------------- */

export interface Answered {
  readonly memberId: string;
  readonly at: string;
  /** `gone`: it was sent, and the large group has put it aside. */
  readonly state: 'nothing' | 'sent' | 'gone';
  /** The large group asks something new since, or says something else about a question or about who answers for the data; `news`: what. */
  readonly again: boolean;
  readonly news: News;
  /** What still lies there of it, in the copy only this person can open, under the words they answered to. */
  readonly sent?: SentCopy | null;
}
export interface SentCopy {
  readonly seatId: string;
  /** The key of the place: for the person of an account, or for the link this browser kept when it was sent. */
  readonly forPerson: string | null; readonly forLink: string | null;
  readonly values: readonly { readonly fieldId: string; readonly label: string | null; readonly kind: string | null; readonly identity: string | null; readonly sealed: string; readonly seatKeySealed: string | null }[];
}

/** One group this group goes to, as a member reads it. No questions: nothing is asked about the members. */
export interface Going extends Pick<Description, 'areaId' | 'version' | 'entries' | 'parts' | 'places' | 'controller'> {
  readonly entryId: string;
  readonly name: string;
  readonly since: string;
  readonly open: boolean;
  readonly stamp: string;
  readonly keys: Entrance['keys'];
  /** What the persons of this account, or this personal link, have answered. */
  readonly mine: readonly Answered[];
}

export interface GoingList {
  readonly areaId: string;
  /** Who of this account belongs here; the personal link itself. Empty: a link of the group, which is nobody yet. */
  readonly members: readonly string[];
  readonly going: readonly Going[];
  readonly ended: readonly { readonly entryId: string; readonly name: string; readonly endedAt: string; readonly sent: boolean }[];
}

/** Whoever answers here, with what they read. `self: null`: this browser only has the link of the group, so it can read and not answer. */
export interface Mine { readonly self: Self | null; readonly list: GoingList }

/** Without the groups it lies in: "Summer retreat", not "Parish › Summer retreat". */
const plain = <G extends { readonly name: string | null }>(g: G): G => (g.name === null ? g : { ...g, name: splitPath(g.name).last });
const named = (l: GoingList): GoingList => ({ ...l, going: l.going.map(plain), ended: l.ended.map(plain) });
const seatGoing = (token: string, small: string): Promise<GoingList> => call<GoingList>(`/seat/${encodeURIComponent(token)}/going/${encodeURIComponent(small)}`).then(named);
const no = (e: unknown): null => { if (e instanceof Unreachable) throw e; return null; };

/** Where this group goes. For a link of the group one request; only if something is asked, the person of this browser is looked for. */
export async function loadGoing(caller: Caller): Promise<Mine> {
  const { areaId } = caller;
  if (caller.kind === 'seat') return { self: { kind: 'seat', token: caller.token }, list: await seatGoing(caller.token, areaId) };
  const links = caller.kind === 'link' ? await heldProofs() : [];
  const list = named(await call<GoingList>(`/area/${encodeURIComponent(areaId)}/going`, {}, links.length === 0 ? {} : { [LINKS_HEADER]: links.join(',') }));
  if (caller.kind === 'account') return { self: { kind: 'account', ring: caller.me.ring }, list };
  if (list.going.some((g) => g.entries.length > 0) || list.ended.length > 0) {
    for (const token of heldSeats()) {
      const mine = await seatGoing(token, areaId).catch(no);
      if (mine !== null && mine.members.length > 0) return { self: { kind: 'seat', token }, list: mine };
    }
  }
  return { self: null, list };
}

/** Does this person still have to say something about this group? */
export const open = (g: Going, memberId: string): boolean => {
  const said = g.mine.find((m) => same(m.memberId, memberId));
  return g.open && g.entries.length > 0 && (said === undefined || said.again);
};

/** What somebody sent, by question; `null`: this browser has no key to it (it was sent from another one). */
export async function openSent(self: Self, memberId: string, copy: SentCopy): Promise<Map<string, string> | null> {
  const label = seatAad(copy.seatId);
  if (self.kind === 'account') {
    if (copy.forPerson === null) return null;
    return openMine(copy, await unwrapKey(await self.ring.wrapPrivate(memberId), label, fromBase64Url(copy.forPerson)));
  }
  if (copy.forLink === null) return null;
  /* Which of the links it was is not written anywhere: the one that opens it. */
  for (const token of heldSeats()) {
    const text = keyTextOf(token);
    const key = text === null ? null : await unseal(fromBase64Url(text), label, fromBase64Url(copy.forLink)).catch(() => null);
    if (key !== null) return openMine(copy, key);
  }
  return null;
}

/* Somebody with only the link of the group is nobody the service knows: "nothing" is remembered in this browser, until something new is asked. */
const QUIET = 'recreatio.group.nothing.';
const asked = (g: Pick<Going, 'version' | 'controller'>): string => `${g.version} ${controllerMark(g) ?? ''}`;
export const quietHere = (g: Going): boolean => { try { return window.localStorage.getItem(QUIET + g.entryId) === asked(g); } catch { return false; } };
export const stayQuiet = (g: Going): void => { try { window.localStorage.setItem(QUIET + g.entryId, asked(g)); } catch { /* asked again the next time */ } };

/** Has one of them sent something that is still there? */
export const sentThere = (g: Pick<Going, 'mine'>): boolean => g.mine.some((m) => m.state === 'sent');

/** The large group as `EnterForm` draws it: only the questions about a member. */
export const asEntrance = (g: Going): Entrance => ({ ...g, asking: 'no', who: 'persons', roles: null, members: null, mine: [] });

const refused = (e: unknown): Outcome => {
  const { code } = whyNot(e);
  return { state: 'no', why: code === 'offline' || (code !== null && REFUSALS.includes(code)) ? code : 'failed', text: null };
};
const goingPath = (self: Self, small: string, entryId: string): string =>
  `${self.kind === 'seat' ? `/seat/${encodeURIComponent(self.token)}/going/${encodeURIComponent(small)}` : `/area/${encodeURIComponent(small)}/going`}/${encodeURIComponent(entryId)}`;

/** One's own data to the large group. It makes no way into it: the place holds only these answers, and this person can open them. */
export async function sendMine(self: Self, small: string, g: Going, d: Entrance, place: NewPlace, answers: Answers, person: SealedRole | null): Promise<Outcome> {
  /* Without an account the way to these answers is kept in this browser, before anything is sent. */
  if (self.kind === 'seat') remember(place.link.token, place.linkKey, null);
  try {
    await call(goingPath(self, small, g.entryId), { method: 'POST', body: JSON.stringify(await sentOf(d, place, answers, person)) });
    if (self.kind === 'seat') announceSeats();
    return { state: 'in' };
  } catch (e) {
    const { code, status } = whyNot(e);
    /* It had arrived the first time. */
    if (code === 'already') return { state: 'in' };
    if (self.kind === 'seat' && status !== undefined && status < 500) forget(place.link.token);
    return refused(e);
  }
}

/** Nothing for this group. What was sent before is over there with it. Who answers for the data goes back as it stood on the page: read. */
export async function sendNothing(self: Self, small: string, g: Pick<Going, 'entryId' | 'version' | 'controller'>, memberId: string): Promise<Outcome> {
  try {
    await call(`${goingPath(self, small, g.entryId)}/nothing`, { method: 'POST', body: JSON.stringify({ version: g.version, controller: controllerMark(g), roleId: self.kind === 'account' ? memberId : null }) });
    return { state: 'in' };
  } catch (e) { return refused(e); }
}

/** What is new has been read, and what was sent stays as it is. */
export async function keepMine(self: Self, small: string, g: Pick<Going, 'entryId' | 'version' | 'stamp'>, memberId: string): Promise<Outcome> {
  try {
    await call(`${goingPath(self, small, g.entryId)}/keep`, { method: 'POST', body: JSON.stringify({ version: g.version, stamp: g.stamp, roleId: self.kind === 'account' ? memberId : null }) });
    return { state: 'in' };
  } catch (e) { return refused(e); }
}

/* -- For whoever leads the small group ---------------------------------------------------------------------------------- */

export interface OurGoing {
  readonly entryId: string;
  readonly areaId: string;
  /** `null` while it waits: who only asks is not told the name. */
  readonly name: string | null;
  readonly letIn: boolean;
  readonly since: string;
  readonly endedAt: string | null;
  /** This account holds the role the group entered with, so it can take the group out. */
  readonly mine: boolean;
  /** The role has more there than the way in, and that ends when the group leaves. */
  readonly more?: boolean;
  /** Through another role its leaders go on reading that group afterwards; with `endedAt`: they still do. */
  readonly stays?: boolean;
  /** How many people lead this group with that role now: they are all there. */
  readonly people?: number | null;
  /** The questions its members are asked. */
  readonly asks: readonly string[];
  /** Who has answered. Not what. */
  readonly answered: readonly string[];
}
interface OurPerson { readonly memberId: string; readonly place: boolean; readonly nameSealed: string | null; readonly nameEpoch: number | null; readonly nameAreaId: string | null }
/**
 * A role that leads the group: how many people come in with it, and whether it leads or reads other groups too. `open`: a link that needs no
 * account, a personal link or another role leads to it, so nobody can say who would come in; the service does not take it.
 */
export interface LeadingRole { readonly roleId: string; readonly people: number; readonly elsewhere: boolean; readonly open: boolean }
export interface Ours { readonly areaId: string; readonly going: readonly OurGoing[]; readonly people: readonly OurPerson[]; readonly roles: readonly LeadingRole[] }

export const loadOurs = (small: string): Promise<Ours> => call<Ours>(`/workspace/area/${encodeURIComponent(small)}/going`).then((o) => ({ ...o, going: o.going.map(plain) }));

/** The groups this account could bring along: those it leads, without the large one itself. The service decides once more. */
export const ledGroups = (areas: readonly AreaRow[], large: string): readonly AreaRow[] =>
  areas.filter((a) => a.myLevel === 'admin' && isGroup(a) && !same(a.areaId, large));

/** With which role the group enters: one that leads nothing else, held by the most people; so nobody comes along unawares. */
export const bestRole = (roles: readonly LeadingRole[], holds: (id: string) => boolean): LeadingRole | null =>
  [...roles].filter((r) => !r.open && holds(r.roleId)).sort((a, b) => Number(a.elsewhere) - Number(b.elsewhere) || b.people - a.people || a.roleId.localeCompare(b.roleId))[0] ?? null;

/** Who has not answered yet, by name; `unnamed`: how many have no name here. */
export async function silentOf(caller: AccountCaller, ours: Ours, one: OurGoing): Promise<{ readonly names: readonly string[]; readonly unnamed: number }> {
  const silent = ours.people.filter((p) => !one.answered.some((id) => same(id, p.memberId)));
  if (silent.length === 0) return { names: [], unnamed: 0 };
  const { names: sealed } = await loadAreaNames(caller.areaId);
  const keys = await areaKeysFor(caller.me.ring, caller.areaId, sealed.map((n) => n.epoch));
  const known = new Map([...await openNames(keys, caller.areaId, sealed)].map(([id, name]) => [id.toLowerCase(), name]));
  const names = await Promise.all(silent.map(async (p) => {
    const written = known.get(p.memberId.toLowerCase()) ?? null;
    if (written !== null || !p.place) return written ?? caller.me.names.get(p.memberId) ?? null;
    return openSeatName({ seatId: p.memberId, areaId: p.nameAreaId, nameSealed: p.nameSealed, nameEpoch: p.nameEpoch }).catch(() => null);
  }));
  const found = names.filter((n): n is string => n !== null && n.trim() !== '');
  return { names: found.sort((a, b) => a.localeCompare(b)), unnamed: names.length - found.length };
}

