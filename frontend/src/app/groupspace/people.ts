/**
 * 2026-12-29 — WHO IS IN A GROUP, as far as this caller may see it: names the group itself shows its members, never more.
 *
 * Groups are often groups of children. Whoever only reads (a candidate, a parent) sees by name who leads and themselves, and of everybody
 * else only how many there are. This is what the entrance shows and opens, not a right: the service gives a reader the same as before.
 */

import { loadMembers } from '../areas/area';
import { areaKeysFor, loadAreaNames, loadChats, loadChatSeats, openNames, type ChatSeat } from '../chat/chat';
import { wordOf } from '../communities/community';
import { readBlueprint } from '../groups/groupPlan';
import { linkChats, loadLinkChat, personFor } from '../links/linkPerson';
import { isNo } from '../orbis/store/faults';
import { loadSeatChats } from '../seats/seatChat';
import { entryFeatures, offersEntry } from './entry/model';
import { groupDocOf, linkCaller, same, type Caller, type GroupDoc } from './caller';

/** THE ONE PLACE THAT DECIDES IT: `writers` — everybody's names for those who write or lead; `readers` — for everybody in the group. */
export const NAMES_FOR = 'writers' as 'writers' | 'readers';

/** Does this caller see everybody by name? */
export const seesNames = (caller: Pick<Caller, 'kind' | 'level'> & { readonly area?: { readonly mayCertify?: boolean } }): boolean =>
  NAMES_FOR === 'readers' || caller.level !== 'read' || (caller.kind === 'account' && caller.area?.mayCertify === true);

export interface GroupPerson {
  readonly key: string; readonly name: string; readonly word: string | null; readonly leads: boolean; readonly me: boolean;
  /** 0170 — what this person lets the others see besides the name. */
  readonly shown?: readonly { readonly label: string; readonly value: string }[];
}
export interface GroupPeople {
  readonly people: readonly GroupPerson[];
  /** Members whose name this caller does not see. */
  readonly unnamed: number;
  /** Everybody this caller sees only as a number, per position in the word of the group; `null`: without a position. */
  readonly counts: readonly { readonly word: string | null; readonly count: number }[];
  /** 0170 — a group that says what it asks for: the names here are of those who agreed to be seen, and of whoever leads. */
  readonly agreed?: boolean;
  /** 0170 — everybody who leads it is among them by name, so a page may say so. */
  readonly leadersNamed?: boolean;
  /** 0170 — the person of this account who leads here and has not written down the name the others see. */
  readonly nameFor?: string | null;
}

const NOBODY: GroupPeople = { people: [], unnamed: 0, counts: [] };

/** How many there are, named or not: whether there is something to show. */
export const howMany = (who: GroupPeople | null): number => (who === null ? 0 : who.people.length + who.unnamed + who.counts.reduce((n, c) => n + c.count, 0));

/** The positions of a group with their role and their word in this language. */
export interface HeldPosition {
  readonly key: string; readonly roleId: string | null; readonly word: string; readonly leads: boolean;
  /** Its word in every language: a link keeps the one of whoever made the group. */
  readonly words: readonly string[];
}
export function positionsOf(doc: GroupDoc, lang: string): readonly HeldPosition[] {
  if (doc.view !== null) return doc.view.positions.map((p) => ({ key: p.key, roleId: p.roleId, word: p.name, leads: p.rights === 'lead', words: [p.name] }));
  if (doc.group === null) return [];
  const read = readBlueprint(doc.group.blueprint, 'device');
  if ('error' in read) return [];
  const roles = doc.group.roles;
  return read.blueprint.positions.filter((p) => roles[p.key] !== undefined).map((p) => ({ key: p.key, roleId: roles[p.key]!, word: wordOf(p.words, p.name, lang), leads: p.rights === 'lead', words: [p.name, ...Object.values(p.words ?? {})] }));
}

/**
 * What this caller is here, in the words of the group: "Animator", "Parent". Empty: the group has no words for it. Whoever made a group holds
 * every role of it (they hand them on); of these only the ones that lead say something about them.
 */
export function myWords(caller: Caller, doc: GroupDoc, lang: string): string[] {
  const positions = positionsOf(doc, lang).filter((p) => p.leads || caller.level !== 'admin');
  if (caller.kind === 'seat') {
    const held = new Set((caller.portal.roles?.held ?? []).map((r) => r.roleId.toLowerCase()));
    return positions.filter((p) => p.roleId !== null && held.has(p.roleId.toLowerCase())).map((p) => p.word);
  }
  const mine = caller.kind === 'account' ? new Set(caller.me.roles.map((r) => r.id.toLowerCase())) : new Set(caller.held.roles.map((r) => r.roleId.toLowerCase()));
  const words = positions.filter((p) => p.roleId !== null && mine.has(p.roleId.toLowerCase())).map((p) => p.word);
  const row = doc.view?.people.find((p) => (p.linkRoleId !== null && mine.has(p.linkRoleId.toLowerCase())) || (p.links ?? []).some((id) => mine.has(id.toLowerCase())));
  for (const key of row?.positions ?? []) {
    const word = positions.find((p) => p.key === key)?.word;
    if (word !== undefined && !words.includes(word)) words.push(word);
  }
  return words;
}

/** What one link makes of somebody in a group, and who leads it, in the words of the group. Only without an account: a session hides links. */
export async function linkGroupWords(areaId: string, token: string, lang: string): Promise<{ readonly mine: readonly string[]; readonly leads: readonly string[] }> {
  const caller = await linkCaller(areaId);
  if (caller === null) return { mine: [], leads: [] };
  const doc = await groupDocOf(caller);
  const only = { ...caller, held: { ...caller.held, roles: caller.held.roles.filter((r) => r.token === token) } };
  return { mine: myWords(only, doc, lang), leads: positionsOf(doc, lang).filter((p) => p.leads).map((p) => p.word) };
}

const byName = (lang: string) => (a: GroupPerson, b: GroupPerson) => Number(b.leads) - Number(a.leads) || a.name.localeCompare(b.name, lang, { sensitivity: 'base' });

type Positions = readonly HeldPosition[];

/** The position of somebody who came by a link: the link names it ("Candidates · Group"). */
const heldBy = (seat: Pick<ChatSeat, 'via'>, positions: Positions): Positions[number] | undefined => {
  const via = seat.via?.split(' · ')[0]?.trim().toLowerCase();
  return via === undefined ? undefined : positions.find((p) => p.words.some((w) => w.toLowerCase() === via));
};

/** The people who came by a link and said their name in the conversation. */
function byTheirLink(seats: readonly ChatSeat[], positions: Positions): GroupPerson[] {
  return seats.flatMap((s) => {
    if (s.name === null) return [];
    const held = heldBy(s, positions);
    return [{ key: s.seatId, name: s.name, word: held?.word ?? null, leads: held?.leads ?? false, me: false }];
  });
}

/** For an account: the conversation of the group already names them to every member who reads it. */
async function seatsFor(areaId: string, opens: (seat: ChatSeat) => boolean = () => true): Promise<readonly ChatSeat[]> {
  try {
    const row = (await loadChats()).chats.find((c) => c.kind === 'area' && same(c.areaId, areaId) && c.seats > 0);
    return row === undefined ? [] : await loadChatSeats(row.chatId, opens);
  } catch (e) { if (isNo(e)) return []; throw e; }
}

/** Numbers per position, in the order of the group; those without one last. */
function counted(words: readonly (string | null)[], positions: Positions): GroupPeople['counts'] {
  const many = new Map<string | null, number>();
  for (const word of words) many.set(word, (many.get(word) ?? 0) + 1);
  const order = (word: string | null): number => (word === null ? positions.length : positions.findIndex((p) => p.word === word));
  return [...many].map(([word, count]) => ({ word, count })).sort((a, b) => order(a.word) - order(b.word));
}

/** For whoever only reads: who leads and oneself by name, everybody else as a number. No other name is opened. */
async function numbersOf(caller: Exclude<Caller, { kind: 'seat' }>, doc: GroupDoc, lang: string): Promise<GroupPeople> {
  const positions = positionsOf(doc, lang);
  const mine = new Set((caller.kind === 'account' ? caller.me.roles.map((r) => r.id) : caller.held.roles.map((r) => r.roleId)).map((id) => id.toLowerCase()));
  const myWord = myWords(caller, doc, lang).join(', ') || null;

  if (doc.view !== null && doc.view.people.length > 0) {
    const people: GroupPerson[] = [];
    const others: (string | null)[] = [];
    doc.view.people.forEach((p, i) => {
      const held = positions.filter((x) => p.positions.includes(x.key));
      const leads = held.some((x) => x.leads);
      const me = [p.linkRoleId, ...(p.links ?? [])].some((id) => id !== null && mine.has(id.toLowerCase()));
      if (leads || me) people.push({ key: `unit:${i}`, name: p.name, word: held.map((x) => x.word).join(', ') || null, leads, me });
      else others.push(held[0]?.word ?? null);
    });
    return { people: people.sort(byName(lang)), unnamed: 0, counts: counted(others, positions) };
  }

  const link = caller.kind === 'link' ? (await linkChats()).find((c) => same(c.areaId, caller.areaId)) : undefined;
  /* The person of this browser, if they have said who they are. */
  const self = link === undefined ? null : await personFor(link.chatId).catch(() => null);
  const mySeat = self === null ? null : await loadSeatChats(self.token).then((r) => r.seatId, () => null);
  const opens = (s: ChatSeat): boolean => heldBy(s, positions)?.leads === true || same(s.seatId, mySeat);
  const [{ members }, { names }, seats] = await Promise.all([
    loadMembers(caller.areaId), loadAreaNames(caller.areaId),
    caller.kind === 'account' ? seatsFor(caller.areaId, opens) : link === undefined ? [] : loadLinkChat(link.chatId, opens).then((d) => d?.seats ?? [])
  ]);

  const persons = members.filter((m) => m.kind === 'person');
  const leading = new Set(persons.filter((m) => m.capabilities.includes('admin')).map((m) => m.roleId.toLowerCase()));
  const roles = new Set(members.filter((m) => m.kind !== 'person' && m.kind !== 'account').map((m) => m.roleId.toLowerCase()));
  const shown = names.filter((n) => leading.has(n.roleId.toLowerCase()) || (!roles.has(n.roleId.toLowerCase()) && mine.has(n.roleId.toLowerCase())));
  const keys = caller.kind === 'account' ? await areaKeysFor(caller.me.ring, caller.areaId, shown.map((n) => n.epoch)) : caller.held.areaKeys.get(caller.areaId) ?? new Map<number, Uint8Array>();
  const opened = await openNames(keys, caller.areaId, shown);

  const people: GroupPerson[] = [...opened].map(([id, name]) => {
    const me = mine.has(id.toLowerCase());
    return { key: id.toLowerCase(), name, word: me ? myWord : null, leads: leading.has(id.toLowerCase()), me };
  });
  const others: (string | null)[] = [];
  /* Everybody known by name or by right, each once: by position where the link says it, without one otherwise. */
  for (const id of new Set([...persons.map((m) => m.roleId.toLowerCase()), ...names.map((n) => n.roleId.toLowerCase())])) {
    if (roles.has(id) || people.some((p) => p.key === id)) continue;
    if (mine.has(id) && caller.kind === 'account') {
      const name = caller.me.names.get(caller.me.roles.find((r) => same(r.id, id))!.id);
      if (name !== undefined) { people.push({ key: id, name, word: myWord, leads: false, me: true }); continue; }
    }
    others.push(null);
  }
  for (const s of seats) {
    const held = heldBy(s, positions);
    if (s.name !== null && opens(s)) people.push({ key: s.seatId, name: s.name, word: held?.word ?? null, leads: held?.leads ?? false, me: same(s.seatId, mySeat) });
    else others.push(held?.word ?? null);
  }
  return { people: people.sort(byName(lang)), unnamed: 0, counts: counted(others, positions) };
}

/**
 * 0170 — a group that says what it asks for shows whoever agreed to it by name, and counts the others: the promise of its description, kept
 * the same way for an account, a link and a personal link. `null`: any other group. Whoever leads keeps the longer list they have.
 */
async function agreedOf(caller: Caller, doc: GroupDoc, lang: string): Promise<GroupPeople | null> {
  if (!offersEntry(await entryFeatures())) return null;
  const { entryMembers } = await import('./entry/members');
  const seen = await entryMembers(caller);
  if (seen === null) return null;

  const had = caller.kind !== 'seat' && seesNames(caller) ? await namesOf(caller, doc, lang) : null;
  const people = new Map((had?.people ?? []).map((p) => [p.key.toLowerCase(), p]));
  let nameless = 0, inGroups = 0;
  for (const one of seen.people) {
    const was = people.get(one.key);
    /* Oneself by the name this browser knows, also without a yes: it is only on this screen. */
    const own = !one.me ? null : caller.kind === 'seat' ? caller.name : caller.kind === 'account' ? caller.me.names.get(caller.me.roles.find((r) => r.id.toLowerCase() === one.key)?.id ?? '') ?? null : null;
    const name = one.name ?? was?.name ?? own;
    if (name === null) { nameless += 1; continue; }
    /* A whole group stands here with its name, for all who lead it. */
    if (one.group) inGroups += one.people - 1;
    people.set(one.key, {
      key: one.key, name, word: was?.word ?? (one.me ? myWords(caller, doc, lang).join(', ') || null : null), leads: one.leads || was?.leads === true, me: one.me || was?.me === true,
      ...(one.shown.length === 0 ? {} : { shown: one.shown })
    });
  }
  const others = Math.max(nameless, seen.total - people.size - inGroups);
  return {
    people: [...people.values()].sort(byName(lang)), agreed: true, leadersNamed: seen.leadersNamed, nameFor: seen.nameFor,
    ...(had !== null ? { unnamed: others, counts: [] } : { unnamed: 0, counts: others === 0 ? [] : [{ word: null, count: others }] })
  };
}

export async function peopleOf(caller: Caller, doc: GroupDoc, lang: string): Promise<GroupPeople> {
  /* A unit of a community names its people itself. */
  const units = doc.view !== null && doc.view.people.length > 0;
  return (units ? null : await agreedOf(caller, doc, lang)) ?? namesOf(caller, doc, lang);
}

async function namesOf(caller: Caller, doc: GroupDoc, lang: string): Promise<GroupPeople> {
  if (caller.kind !== 'seat' && !seesNames(caller)) return numbersOf(caller, doc, lang);

  /* A unit of a community names its people itself. */
  if (doc.view !== null && doc.view.people.length > 0) {
    const positions = positionsOf(doc, lang);
    const mine = caller.kind === 'link' ? new Set(caller.held.roles.map((r) => r.roleId.toLowerCase())) : new Set<string>();
    return {
      unnamed: 0, counts: [],
      people: doc.view.people.map((p, i): GroupPerson => {
        const held = positions.filter((x) => p.positions.includes(x.key));
        return { key: `unit:${i}`, name: p.name, word: held.map((x) => x.word).join(', ') || null, leads: held.some((x) => x.leads), me: p.linkRoleId !== null && mine.has(p.linkRoleId.toLowerCase()) };
      }).sort(byName(lang))
    };
  }

  if (caller.kind === 'account') {
    const [{ members }, { names }, seats] = await Promise.all([loadMembers(caller.areaId), loadAreaNames(caller.areaId), seatsFor(caller.areaId)]);
    const opened = await openNames(await areaKeysFor(caller.me.ring, caller.areaId, names.map((n) => n.epoch)), caller.areaId, names);
    const nameOf = new Map([...opened].map(([id, name]) => [id.toLowerCase(), name]));
    const roles = new Set(members.filter((m) => m.kind !== 'person' && m.kind !== 'account').map((m) => m.roleId.toLowerCase()));
    const people: GroupPerson[] = [];
    let unnamed = 0;
    for (const m of members) {
      if (m.kind !== 'person') continue;
      const id = m.roleId.toLowerCase();
      const me = caller.me.roles.some((r) => same(r.id, id));
      const name = nameOf.get(id) ?? (me ? caller.me.names.get(m.roleId) : undefined);
      nameOf.delete(id);
      if (name === undefined) { unnamed += 1; continue; }
      people.push({ key: id, name, word: null, leads: m.capabilities.includes('admin'), me });
    }
    /* Whoever is here through a position and has said their name (in the conversation, say). */
    for (const [id, name] of nameOf) if (!roles.has(id)) people.push({ key: id, name, word: null, leads: false, me: caller.me.roles.some((r) => same(r.id, id)) });
    people.push(...byTheirLink(seats, positionsOf(doc, lang)));
    return { people: people.sort(byName(lang)), unnamed, counts: [] };
  }

  if (caller.kind === 'link') {
    const chat = (await linkChats()).find((c) => same(c.areaId, caller.areaId));
    const detail = chat === undefined ? null : await loadLinkChat(chat.chatId);
    if (detail === null) return NOBODY;
    const positions = positionsOf(doc, lang);
    const roles = new Set(positions.map((p) => p.roleId?.toLowerCase()));
    const opened = await openNames(caller.held.areaKeys.get(caller.areaId) ?? new Map(), caller.areaId, detail.names);
    return {
      unnamed: 0, counts: [],
      people: [
        ...[...opened].filter(([id]) => !roles.has(id.toLowerCase())).map(([id, name]) => ({ key: id, name, word: null, leads: false, me: false })),
        ...byTheirLink(detail.seats, positions)
      ].sort(byName(lang))
    };
  }
  /* The service names nobody to a seat but in the conversation. */
  return NOBODY;
}

/** As `peopleOf`, but a refusal is nobody. */
export const peopleFor = (caller: Caller, doc: GroupDoc, lang: string): Promise<GroupPeople> =>
  peopleOf(caller, doc, lang).catch((e: unknown) => { if (isNo(e)) return NOBODY; throw e; });
