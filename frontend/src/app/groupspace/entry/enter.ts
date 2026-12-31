/**
 * ENTERING A GROUP (0170, documentation/recreatio/GROUP-RULES.md): the answers of one person, sealed for whom each of them is meant, and
 * the way in, all in one request. Either everything is there afterwards or nothing (`Entry.Enter.cs`).
 *
 * The place of the person is made in this browser before anything is sent and stays the same when it is sent again: if the connection broke
 * after the service had already written it, the second attempt says so ("already") instead of entering twice.
 */

import { areaKeys, newestKey, setMemberName } from '../../chat/chat';
import { fromBase64Url, KEY_SIZE, seal, sealText, sha256, toBase64Url, wrapKey } from '../../core/crypto';
import { newId } from '../../core/ids';
import type { Ring, SealedRole } from '../../core/keys';
import { nameText, sealName, seatNameAad, seatOwnNameAad } from '../../core/names';
import { call, Unreachable } from '../../core/session';
import { consentGiven, fullNameOf, valueAad, type OpenField } from '../../forms/form';
import { linkForPerson, openLinkRole, type LinkInfo } from '../../links/linkAccess';
import { markLinkEntered } from '../../links/linkKeep';
import { openSeatRoles, seatRoleAad } from '../../roles/memberRole';
import { isChallenge, loadPortal, newLink, openPortal, seatAad, type Link } from '../../seats/seat';
import { sealLink } from '../../seats/seatCheck';
import { announceSeats, forget, heldSeats, recall, remember } from '../../seats/seatKeep';
import { shownAad } from './members';
import { loadSeatDescription, type Asked, type Entrance, type OwnEntry } from './model';

/* -- The questions ------------------------------------------------------------------------------------------------- */

export type Answers = Readonly<Record<string, string>>;

/** The questions of a description as `FormFlow` draws them. What an answer is for stands in the overview above. */
export const fieldsOf = (d: Pick<Entrance, 'entries'>, minorOnly: string): Map<string, OpenField> =>
  new Map(d.entries.map((e, position): [string, OpenField] => [e.id, {
    fieldId: e.id, kind: e.kind, position, label: e.label, options: e.options ?? [], identityRole: e.identity,
    help: e.kind !== 'consent' && e.when === 'minor' ? [e.help, minorOnly].filter((x) => x !== null && x !== '').join(' ') : e.help,
    isRequired: e.required && e.when === null, isHalfWidth: false, selfEdit: true, personOnly: false, linkCheck: false,
    areaId: '', labelAreaId: '', labelEpoch: 0, epoch: 0, labelSealed: '', helpSealed: null, optionsSealed: null
  }]));

/** Under 18 by the birthday that was typed; `null`: the group does not ask for it, or nothing is typed yet. */
export function isMinor(entries: readonly Asked[], answers: Answers, today: Date): boolean | null {
  const born = entries.find((e) => e.identity === 'born' && e.kind === 'date');
  const said = born === undefined ? null : /^(\d{4})-(\d{2})-(\d{2})$/.exec((answers[born.id] ?? '').trim());
  if (said === null) return null;
  return new Date(Number(said[1]) + 18, Number(said[2]) - 1, Number(said[3])) > today;
}

/** The questions somebody still has to answer. What only a minor has to say is asked of them as soon as the birthday tells. */
export const missingOf = (entries: readonly Asked[], answers: Answers, today = new Date()): readonly Asked[] =>
  entries.filter((e) => e.required && (e.when === null || isMinor(entries, answers, today) === true)
    && (e.kind === 'consent' ? !consentGiven(answers[e.id]) : (answers[e.id] ?? '').trim() === ''));

/** The name of a person, or of the group that enters. */
const nameIn = (entries: readonly Asked[], answers: Answers): string | null => {
  const group = entries.find((e) => e.about === 'name');
  if (group !== undefined) return (answers[group.id] ?? '').trim() || null;
  return fullNameOf(entries.map((e) => ({ fieldId: e.id, identityRole: e.identity })), (id) => answers[id]);
};

/** What the others may see if the person agrees. */
export const shownOf = (d: Pick<Entrance, 'entries'>): readonly Asked[] => d.entries.filter((e) => e.shown);

/** The name the others would see: only from what the description shows them. */
export const shownName = (entries: readonly Asked[], answers: Answers): string | null => nameIn(entries.filter((e) => e.shown), answers);

const NAMES: readonly string[] = ['given_name', 'surname', 'nickname'];
/** Part of a name: of a person, or of the group that enters. */
export const isName = (e: Asked): boolean => NAMES.includes(e.identity) || e.about === 'name';

/** Does the group show the others a name at all? */
export const showsName = (d: Pick<Entrance, 'entries'>): boolean => d.entries.some((e) => e.shown && isName(e));

/** The own name can be shown as it is: every part of a name the group asks for is one it shows. */
export const showsWholeName = (entries: readonly Asked[]): boolean => {
  const names = entries.filter(isName);
  return names.length > 0 && names.every((e) => e.shown);
};

/** The name of the account, or of the group that enters, put into the fields it answers; whoever sends it sees it there and can change it. */
export function prefilled(entries: readonly Asked[], name: string | null): Record<string, string> {
  const words = (name ?? '').trim().split(/\s+/).filter((w) => w !== '');
  const of = (role: string) => entries.find((e) => e.identity === role);
  const given = of('given_name'), surname = of('surname');
  const out: Record<string, string> = {};
  if (words.length === 0) return out;
  const group = entries.find((e) => e.about === 'name');
  if (group !== undefined) return { [group.id]: words.join(' ') };
  if (given !== undefined) out[given.id] = words.length === 1 ? words[0]! : words.slice(0, -1).join(' ');
  if (surname !== undefined && words.length > 1) out[surname.id] = words[words.length - 1]!;
  return out;
}

/** Typed answers live on through a changed description, as far as the questions are still there. */
export const keptAnswers = (entries: readonly Asked[], answers: Answers): Record<string, string> =>
  Object.fromEntries(Object.entries(answers).filter(([id]) => entries.some((e) => e.id === id)));

/* -- Sending ----------------------------------------------------------------------------------------------------------- */

export interface Person {
  readonly ring: Ring; readonly role: SealedRole;
  /** A whole group enters: this one. `role` is then the role of those who lead it. */
  readonly groupId?: string;
}

/** By which way somebody enters. Without a `person` it is a personal link that this browser keeps. */
export type Way =
  | { readonly kind: 'link'; readonly token: string; readonly info: LinkInfo; readonly person: Person | null }
  | { readonly kind: 'ask'; readonly person: Person | null }
  /** Somebody who lets people in fills it in for a person who is standing beside them; `roleId`: what that person gets. */
  | { readonly kind: 'hand'; readonly ring: Ring; readonly byRoleId: string; readonly roleId: string };

export interface NewPlace { readonly seatId: string; readonly link: Link; readonly linkKey: Uint8Array; readonly seatKey: Uint8Array }

export function newPlace(): NewPlace {
  const { link, key: linkKey } = newLink();
  return { seatId: newId(), link, linkKey, seatKey: crypto.getRandomValues(new Uint8Array(KEY_SIZE)) };
}

/** Each answer under a key of its own; that key for whoever may read the part, and for the person themselves. */
export async function sealedValues(d: Pick<Entrance, 'entries' | 'keys'>, seatKey: Uint8Array, answers: Answers): Promise<object[]> {
  return Promise.all(d.entries.filter((e) => (answers[e.id] ?? '').trim() !== '').map(async (e) => {
    const publicKey = d.keys?.[e.kept];
    if (publicKey === undefined) throw new Error('no key for this answer');
    const key = crypto.getRandomValues(new Uint8Array(KEY_SIZE));
    const label = valueAad(e.id);
    return {
      fieldId: e.id, sealed: toBase64Url(await sealText(key, label, answers[e.id]!.trim())),
      wrappedKey: toBase64Url(await wrapKey(fromBase64Url(publicKey), label, key)), seatKeySealed: toBase64Url(await seal(seatKey, label, key))
    };
  }));
}

/** The answers and the place they belong to, sealed for the group `d` describes and for whoever sends them. */
export async function sentOf(d: Entrance, place: NewPlace, answers: Answers, holder: SealedRole | null): Promise<object> {
  const { seatId, link, linkKey, seatKey } = place;
  const label = seatAad(seatId);
  const personKey = d.parts.find((p) => p.part === 'person')?.key;
  const intake = personKey === undefined ? undefined : d.keys?.[personKey];
  if (intake === undefined) throw new Error('no key for the personal part');
  const name = nameIn(d.entries, answers);
  return {
    version: d.version, stamp: d.stamp,
    values: await sealedValues(d, seatKey, answers),
    seat: {
      seatId, tokenSha256: toBase64Url(await sha256(link.token)),
      seatKeySealed: toBase64Url(await seal(linkKey, label, seatKey)),
      seatKeyForIntake: toBase64Url(await wrapKey(fromBase64Url(intake), label, seatKey)),
      linkSealed: await sealLink(seatId, seatKey, link),
      ownNameSealed: name === null ? null : await sealName(seatKey, seatOwnNameAad(seatId), name)
    },
    holder: holder === null ? null : { roleId: holder.id, seatKeySealed: toBase64Url(await wrapKey(fromBase64Url(holder.wrapPublicKey), label, seatKey)) }
  };
}

export async function entryRequest(d: Entrance, place: NewPlace, answers: Answers, agreed: boolean, way: Way): Promise<object> {
  const { seatId, seatKey } = place;
  const person = way.kind === 'hand' ? null : way.person;
  const forPlace = async (roleId: string, roleKey: Uint8Array) => toBase64Url(await seal(seatKey, seatRoleAad(seatId, roleId), roleKey));

  let byLink: object | null = null;
  if (way.kind === 'link') {
    if (person === null) {
      const { proof, roleKey } = await openLinkRole(way.token, way.info);
      byLink = { proof, roleKeySealed: await forPlace(way.info.roleId, roleKey) };
    } else byLink = await linkForPerson(person.ring, person.role, way.token, way.info);
  }
  return {
    ...await sentOf(d, place, answers, person?.role ?? null),
    agreed: agreed && way.kind !== 'hand', groupId: person?.groupId ?? null,
    link: byLink,
    office: way.kind !== 'hand' ? null : { byRoleId: way.byRoleId, roleId: way.roleId, roleKeySealed: await forPlace(way.roleId, way.ring.keyOf(way.roleId)) }
  };
}

/** The word of the service for a refusal, or `offline`. */
export function whyNot(e: unknown): { readonly code: string | null; readonly status?: number } {
  if (e instanceof Unreachable) return { code: 'offline' };
  const { status, detail } = e as { status?: number; detail?: { code?: unknown } | null };
  return { status, code: typeof detail?.code === 'string' ? detail.code : status === 410 ? 'gone' : null };
}

/** What came of it: in, waiting to be let in, or a "no" — by the word of the service for it, `offline` or `failed`. */
export type Outcome = { readonly state: 'in' | 'waiting' } | { readonly state: 'no'; readonly why: string; readonly text: string | null };

/** The refusals this page has words of its own for (`groupEntry.enter.no.*`). */
export const REFUSALS: readonly string[] = ['changed', 'closed', 'missing', 'enough', 'full', 'who', 'role', 'other', 'shared', 'gone', 'leads', 'itself', 'class', 'brought', 'ended', 'nothing', 'behindGroup', 'partStays', 'leadsBoth', 'have', 'address'];

/** How `EnterForm` sends what was typed: `enter`, or a member's own answers to another group. */
export type Send = (d: Entrance, place: NewPlace, answers: Answers, agreed: boolean) => Promise<Outcome>;

export async function enter(d: Entrance, place: NewPlace, answers: Answers, agreed: boolean, way: Way): Promise<Outcome> {
  const mine = way.kind !== 'hand' && way.person === null;
  /* Kept first: if this browser is closed before the answer arrives, the way in is still here. A key without a place opens nothing. */
  if (mine) remember(place.link.token, place.linkKey, null);
  const inside = (): Outcome => {
    if (mine) { if (way.kind === 'link') markLinkEntered(way.token); announceSeats(); }
    return { state: 'in' };
  };
  try {
    const { letIn } = await call<{ letIn: boolean }>(`/area/${encodeURIComponent(d.areaId)}/entry`, {
      method: 'POST', body: JSON.stringify(await entryRequest(d, place, answers, agreed, way))
    });
    if (letIn) return inside();
    if (mine) announceSeats();
    return { state: 'waiting' };
  } catch (e) {
    const { code, status } = whyNot(e);
    if (code === 'offline') return { state: 'no', why: 'offline', text: null };
    /* It had arrived the first time. */
    if (code === 'waiting') return { state: 'waiting' };
    if (code === 'already') return way.kind === 'ask' && mine ? { state: 'waiting' } : inside();
    if (mine && status !== undefined && status < 500) forget(place.link.token);
    if (code !== null && REFUSALS.includes(code)) return { state: 'no', why: code, text: null };
    /* A rule between two people has its own sentence (core/session.ts); everything else is said in the words of this page. */
    return { state: 'no', why: 'failed', text: code === 'undelivered' || code === 'contact-rule' ? (e as Error).message : null };
  }
}

/* -- One's own entry later --------------------------------------------------------------------------------------------------- */

/** Who says something about their own entry: an account, or a personal link of this browser. */
export type Self = { readonly kind: 'account'; readonly ring: Ring } | { readonly kind: 'seat'; readonly token: string };

export const at = (self: Self, areaId: string): string =>
  self.kind === 'seat' ? `/seat/${encodeURIComponent(self.token)}/entry/${encodeURIComponent(areaId)}` : `/area/${encodeURIComponent(areaId)}/entry`;
export const post = (path: string, body: object): Promise<unknown> => call(path, { method: 'POST', body: JSON.stringify(body) });

/** Yes or no to showing the name, now or later. A "no" takes the name away from the others at the same moment. */
export const setAgreed = (self: Self, areaId: string, entry: Pick<OwnEntry, 'registrationId'>, version: number, agreed: boolean): Promise<unknown> =>
  post(`${at(self, areaId)}/agree`, { registrationId: entry.registrationId, version, agreed });

export const leaveGroup = (self: Self, areaId: string, entry: Pick<OwnEntry, 'registrationId'>): Promise<unknown> =>
  post(`${at(self, areaId)}/leave`, { registrationId: entry.registrationId });

/** The keys of a group that a personal link opens. */
async function seatKeysOf(token: string, areaId: string): Promise<{ readonly seatId: string; readonly keys: ReadonlyMap<number, Uint8Array> } | null> {
  const held = recall(token);
  const portal = held === null ? null : await loadPortal(token);
  if (held === null || portal === null || isChallenge(portal)) return null;
  const { areaKeys: open } = await openSeatRoles(portal.seatId, await openPortal(portal, held), portal.roles);
  const keys = [...open].find(([id]) => id.toLowerCase() === areaId.toLowerCase())?.[1];
  return keys === undefined ? null : { seatId: portal.seatId, keys };
}

/**
 * Write one's name down for the others. Only the person themselves does it, after saying yes; the service refuses it otherwise. `shown`: what
 * they see besides (`mine.ts`); a personal link writes both together, because they lie under one key.
 */
export async function writeName(self: Self, areaId: string, entry: Pick<OwnEntry, 'registrationId' | 'roleId'>, name: string, shown: string | null = null): Promise<void> {
  const words = nameText(name);
  if (words === '' && (self.kind === 'account' || shown === null)) return;
  if (self.kind === 'account') {
    if (entry.roleId !== null) await setMemberName(areaId, await areaKeys(self.ring, areaId, true), entry.roleId, words, entry.roleId);
    return;
  }
  const seat = await seatKeysOf(self.token, areaId);
  const newest = seat === null ? null : newestKey(seat.keys);
  if (seat === null || newest === null) return;
  await post(`${at(self, areaId)}/shown`, {
    registrationId: entry.registrationId, epoch: newest.epoch,
    nameSealed: words === '' ? null : await sealName(newest.key, seatNameAad(seat.seatId), words),
    shownSealed: shown === null ? null : toBase64Url(await sealText(newest.key, shownAad(entry.registrationId), shown))
  });
}

/** A personal link of this browser with which somebody entered this group already, or waits to be let in. */
export async function heldEntry(areaId: string): Promise<{ readonly token: string; readonly description: Entrance; readonly entry: OwnEntry } | null> {
  let waiting = null;
  for (const token of heldSeats()) {
    const description = await loadSeatDescription(token, areaId).catch((e: unknown) => { if (e instanceof Unreachable) throw e; return null; });
    const entry = description?.mine[0];
    if (description === null || entry === undefined) continue;
    if (entry.letIn) return { token, description, entry };
    waiting ??= { token, description, entry };
  }
  return waiting;
}
