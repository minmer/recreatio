/**
 * WHO READS THIS, AND WHY (package 6, joint 7) — one line at every thing („Only you", „The 14 people of the choir, because it
 * lies in this group"), the chain behind it on request, and the question the other way round: „Can she read this?".
 *
 * A thing lies in a group (an area); whoever reads the group reads the thing. The service inherits nothing — only what
 * stands at the group itself counts:
 * <code>
 *   public    the group is public: everyone (as soon as it lies open)
 *   person    a person with a live membership: reads, writes or leads
 *   role      a role with a live membership: whoever holds it — who that is, only its leader sees (decision 3)
 *   seat      a personal link of the group: reads along when the group lets its links read, else only its own entry
 *   class     a class of another group that learns with an Orbis world of this one: it opens this world and nothing else
 * </code>
 * Nothing is asked that this browser does not get anyway: the members (every reader gets them), the names (what this
 * browser can open), the holders of roles this account leads (signed, as in the group window), and the history — since
 * when and by whom — only for whoever leads the group.
 *
 * The pure part (`readersWords`, `readersChain`, `canRead`) is measured by `app-who-reads-check`; `whoReads(areaId)`
 * gathers the facts, `whoReadsNow(areaId)` gives what is already known in this tab.
 */

import { forgetOnLeaving } from '../core/leaving';
import type { AreaRow, Member, MemberGuest } from '../areas/area';
import { t, type T } from '../core/i18n';
import { keysFor } from '../core/ringOf';
import { whoNow } from '../core/session';
import { mayAct } from '../roles/roleAct';
import { loadHoldersOf, personsOf } from '../roles/roles';
import { loadSeatRows } from '../seats/seat';
import { historyOf } from './groupData';
import { namesFor } from './names';
import type { PersonRef } from './refs';
import { areasNow, guestsNow, membersNow, ringNow } from './sheetData';

/* -- The facts ------------------------------------------------------------------------------------------------- */

export type Level = 'read' | 'write' | 'admin' | 'certify';

export interface Holder {
  readonly id: string;
  /** `person` (or account), a `role` that holds the role, or the role of a `link`. */
  readonly kind: 'person' | 'role' | 'link';
  readonly name: string | null;
  readonly you: boolean;
  readonly since: string | null;
}

export interface ReaderMember {
  readonly id: string;
  readonly kind: 'person' | 'role';
  readonly name: string | null;
  readonly how: Level;
  /** One of my own persons — or a role I hold. */
  readonly you: boolean;
  /** Only for whoever leads the group (its history): when it came in, and who let it in. */
  readonly since: string | null;
  readonly byName: string | null;
  /** A role: who holds it — `null`: only its leader sees that. */
  readonly holders: readonly Holder[] | null;
}

export interface ReaderFacts {
  readonly areaId: string;
  readonly name: string | null;
  readonly personal: boolean;
  readonly open: 'none' | 'read' | 'write';
  /** Public by choice, but nothing lies open yet. */
  readonly openWaiting: boolean;
  readonly seatLevel: 'own' | 'read' | 'write';
  readonly seats: readonly string[];
  /** `null`: the list could not be read (offline, or this browser does not read the group). */
  readonly members: readonly ReaderMember[] | null;
  /** Classes that open a world of this group and nothing else. */
  readonly guests?: readonly Pick<MemberGuest, 'classes'>[];
  /** Since when and by whom are known (the viewer leads the group). */
  readonly dates: boolean;
}

/* -- Words, pure ------------------------------------------------------------------------------------------------ */

/** A sentence still to be said: its key and its values — a value may be a sentence of its own. */
export interface Words {
  readonly key: string;
  readonly values?: Readonly<Record<string, string | number | Words>>;
}

const isWords = (v: unknown): v is Words => typeof v === 'object' && v !== null && typeof (v as Words).key === 'string';

/** Say it in the language of this place. */
export function wordsText(words: Words, tt: T | typeof t = t): string {
  const values: Record<string, string | number> = {};
  for (const [k, v] of Object.entries(words.values ?? {})) values[k] = isWords(v) ? wordsText(v, tt) : v;
  return (tt as (key: string, values?: Record<string, string | number>) => string)(words.key, values);
}

const groupWord = (f: Pick<ReaderFacts, 'name'>): string | Words => f.name ?? { key: 'whoReads.thisGroup' };

/** How many people are known to read, and how many roles hide theirs. Pure. */
export function readerCount(f: ReaderFacts): { people: number; roles: number; onlyYou: boolean } {
  const people = new Set<string>();
  let roles = 0;
  let others = false;
  /* Who may only let others in does not read (`certify` stands beside the ladder). */
  for (const m of (f.members ?? []).filter((x) => x.how !== 'certify')) {
    if (m.kind === 'person') { people.add(m.id); if (!m.you) others = true; continue; }
    if (m.holders === null) { roles += 1; others = true; continue; }
    for (const h of m.holders) {
      if (h.kind === 'role') { roles += 1; others = true; } else { people.add(h.id); if (!h.you) others = true; }
    }
  }
  if (f.seatLevel !== 'own') for (const s of f.seats) { people.add(`seat:${s}`); others = true; }
  return { people: people.size, roles, onlyYou: !others && people.size > 0 };
}

/** The one line. Pure. */
export function readersWords(f: ReaderFacts): Words {
  if (f.personal) return { key: 'whoReads.line.onlyYou' };
  const name = groupWord(f);
  if (f.open !== 'none') return { key: f.openWaiting ? 'whoReads.line.publicSoon' : 'whoReads.line.public', values: { name } };
  if (f.members === null) return { key: 'whoReads.line.groupUnknown', values: { name } };
  const { people, roles, onlyYou } = readerCount(f);
  if (onlyYou) return { key: 'whoReads.line.onlyYou' };
  if (people === 0 && roles === 0) return { key: 'whoReads.line.nobody', values: { name } };
  if (roles === 0) return { key: 'whoReads.line.group', values: { name, count: people } };
  if (people === 0) return { key: 'whoReads.line.rolesOnly', values: { name, count: roles } };
  return { key: 'whoReads.line.groupRoles', values: { name, count: people, roles } };
}

/** Who opens a world here without belonging, one sentence each. Pure. */
export function guestWords(classes: MemberGuest['classes']): Words[] {
  if (classes.length === 0) return [{ key: 'areas.page.guestLeft' }];
  return classes.map((name) => (name === null ? { key: 'areas.page.guestClassNoName' } : { key: 'areas.page.guestClass', values: { name } }));
}
export function besideWords(f: ReaderFacts, tt: T | typeof t = t): string[] {
  if (f.personal || (f.open !== 'none' && !f.openWaiting)) return [];
  return [...new Set((f.guests ?? []).filter((g) => g.classes.length > 0).flatMap((g) => guestWords(g.classes)).map((w) => wordsText(w, tt)))];
}

/* -- The chain, pure -------------------------------------------------------------------------------------------- */

export type ChainRow =
  | { readonly kind: 'public'; readonly waiting: boolean }
  | { readonly kind: 'member'; readonly member: ReaderMember }
  | { readonly kind: 'seats'; readonly count: number; readonly reads: boolean };

const RANK: Record<string, number> = { admin: 4, write: 3, read: 2, certify: 1 };

/** Everything that lets someone read here, the strongest first. Pure. */
export function readersChain(f: ReaderFacts, lang = 'en'): ChainRow[] {
  if (f.personal) return [];
  const out: ChainRow[] = [];
  if (f.open !== 'none') out.push({ kind: 'public', waiting: f.openWaiting });
  const members = [...(f.members ?? [])].sort((a, b) =>
    (a.kind === b.kind ? 0 : a.kind === 'person' ? -1 : 1)
    || (RANK[b.how] ?? 0) - (RANK[a.how] ?? 0)
    || (a.name ?? '\uffff').localeCompare(b.name ?? '\uffff', lang));
  for (const member of members) out.push({ kind: 'member', member });
  if (f.seats.length > 0) out.push({ kind: 'seats', count: f.seats.length, reads: f.seatLevel !== 'own' });
  return out;
}

/* -- Can she read this? Pure ------------------------------------------------------------------------------------ */

export type Verdict =
  | { readonly answer: 'yes'; readonly why: 'public' }
  | { readonly answer: 'yes'; readonly why: 'member'; readonly member: ReaderMember }
  | { readonly answer: 'yes'; readonly why: 'role'; readonly member: ReaderMember }
  | { readonly answer: 'yes'; readonly why: 'seat' }
  | { readonly answer: 'own' }
  | { readonly answer: 'soon' }
  | { readonly answer: 'maybe'; readonly roles: readonly (string | null)[] }
  | { readonly answer: 'no'; readonly why: 'personal' | 'noAccount' }
  | { readonly answer: 'no'; readonly why: 'missing'; readonly roles: readonly (string | null)[] }
  | { readonly answer: 'unknown' };

/** Whether the person made of `refs` reads what lies here, and why. Pure. */
export function canRead(f: ReaderFacts, refs: readonly PersonRef[]): Verdict {
  const ids = new Set(refs.filter((r) => r.kind === 'person' || r.kind === 'link').map((r) => r.id));
  const seats = new Set(refs.filter((r) => r.kind === 'seat').map((r) => r.id));
  /* Who may only let others in does not read (`certify` stands beside the ladder). */
  const members = (f.members ?? []).filter((m) => m.how !== 'certify');

  if (f.personal) {
    return members.some((m) => m.kind === 'person' && ids.has(m.id)) ? { answer: 'yes', why: 'member', member: members.find((m) => ids.has(m.id))! } : { answer: 'no', why: 'personal' };
  }
  if (f.open !== 'none' && !f.openWaiting) return { answer: 'yes', why: 'public' };

  const direct = members.find((m) => ids.has(m.id));
  if (direct !== undefined) return direct.kind === 'person' ? { answer: 'yes', why: 'member', member: direct } : { answer: 'yes', why: 'role', member: direct };
  const byRole = members.find((m) => m.kind === 'role' && (m.holders ?? []).some((h) => ids.has(h.id)));
  if (byRole !== undefined) return { answer: 'yes', why: 'role', member: byRole };
  if (f.seats.some((s) => seats.has(s))) return f.seatLevel === 'own' ? { answer: 'own' } : { answer: 'yes', why: 'seat' };
  if (f.open !== 'none') return { answer: 'soon' };
  if (f.members === null) return { answer: 'unknown' };
  if (ids.size === 0 && seats.size === 0) return { answer: 'no', why: 'noAccount' };

  const hidden = members.filter((m) => m.kind === 'role' && (m.holders === null || m.holders.some((h) => h.kind === 'role')));
  if (ids.size > 0 && hidden.length > 0) return { answer: 'maybe', roles: hidden.map((m) => m.name) };
  return { answer: 'no', why: 'missing', roles: members.filter((m) => m.kind === 'role').map((m) => m.name) };
}

/** A list of role names — a role without a name says „a role". */
const roleList = (roles: readonly (string | null)[]): string => roles.map((r) => r ?? t('whoReads.chain.aRole')).join(', ');

/** The answer in words. */
export function verdictWords(v: Verdict, f: ReaderFacts, who: string): Words {
  const name = groupWord(f);
  switch (v.answer) {
    case 'yes':
      if (v.why === 'public') return { key: 'whoReads.ask.public', values: { name } };
      if (v.why === 'seat') return { key: 'whoReads.ask.seat', values: { who, name } };
      if (v.why === 'member') return { key: `whoReads.ask.member.${v.member.how}`, values: { who, name } };
      return { key: 'whoReads.ask.role', values: { who, name, role: v.member.name ?? t('whoReads.chain.aRole') } };
    case 'own': return { key: 'whoReads.ask.own', values: { who, name } };
    case 'soon': return { key: 'whoReads.ask.soon', values: { name } };
    case 'maybe': return { key: 'whoReads.ask.maybe', values: { who, name, roles: roleList(v.roles) } };
    case 'unknown': return { key: 'whoReads.ask.unknown', values: { name } };
    case 'no':
      if (v.why === 'personal') return { key: 'whoReads.ask.personal' };
      if (v.why === 'noAccount') return { key: 'whoReads.ask.noAccount', values: { who } };
      {
        const roles = 'roles' in v ? v.roles : [];
        return roles.length === 0
          ? { key: 'whoReads.ask.missing', values: { who, name } }
          : { key: 'whoReads.ask.missingRoles', values: { who, name, roles: roleList(roles) } };
      }
  }
}

/* -- Gathering the facts ---------------------------------------------------------------------------------------- */

const LEVELS: readonly Level[] = ['admin', 'write', 'read', 'certify'];
const levelOf = (m: Member): Level => LEVELS.find((l) => m.capabilities.includes(l)) ?? 'read';

/** Pure — the facts from what was loaded (the loader and the check use the same). */
export function factsOf(input: {
  area: Pick<AreaRow, 'areaId' | 'name' | 'personal' | 'publicLevel' | 'seatLevel' | 'publishedEpochs'> | null;
  areaId: string;
  members: readonly Member[] | null;
  names: ReadonlyMap<string, string>;
  mine: ReadonlySet<string>;
  holders: ReadonlyMap<string, readonly Holder[]>;
  seats: readonly string[];
  joined: ReadonlyMap<string, { at: string; by: string | null }> | null;
  guests?: ReaderFacts['guests'];
}): ReaderFacts {
  const { area } = input;
  const named = (id: string | null) => (id === null ? null : input.names.get(id) ?? null);
  return {
    areaId: input.areaId,
    name: area?.name ?? null,
    personal: area?.personal === true,
    open: area?.publicLevel ?? 'none',
    openWaiting: area !== null && area.publicLevel !== 'none' && area.publishedEpochs === 0,
    seatLevel: area?.seatLevel ?? 'own',
    seats: input.seats,
    guests: input.guests ?? [],
    members: input.members === null ? null : input.members.map((m): ReaderMember => {
      const id = m.roleId.toLowerCase();
      const role = m.kind === 'role' || m.kind === 'group';
      const joined = input.joined?.get(id) ?? null;
      return {
        id, kind: role ? 'role' : 'person', name: named(id), how: levelOf(m), you: input.mine.has(id),
        since: joined?.at ?? null, byName: named(joined?.by ?? null),
        holders: role ? input.holders.get(id) ?? null : null
      };
    }),
    dates: input.joined !== null
  };
}

const KEEP_MS = 3 * 60_000;
const kept = new Map<string, { at: number; value: Promise<ReaderFacts> }>();
const known = new Map<string, ReaderFacts>();

/** The facts about who reads the group `areaId` — kept three minutes in this tab. */
export function whoReads(areaId: string): Promise<ReaderFacts> {
  const id = areaId.toLowerCase();
  const had = kept.get(id);
  if (had !== undefined && Date.now() - had.at < KEEP_MS) return had.value;
  const value = gather(id);
  kept.set(id, { at: Date.now(), value });
  value.then((f) => { known.set(id, f); }, () => { kept.delete(id); });
  return value;
}

/** Who is in this group, or what they may do, has changed: worked out anew at the next question. */
export const forgetWhoReads = (areaId: string): void => { kept.delete(areaId.toLowerCase()); };

/** What this tab already knows about `areaId` — `null`: nothing yet (ask `whoReads`). */
export const whoReadsNow = (areaId: string | null | undefined): ReaderFacts | null =>
  (areaId == null ? null : known.get(areaId.toLowerCase()) ?? null);

async function gather(areaId: string): Promise<ReaderFacts> {
  const areas = await areasNow();
  const area = areas.find((a) => a.areaId.toLowerCase() === areaId) ?? null;
  const empty = { areaId, members: null, names: new Map<string, string>(), mine: new Set<string>(), holders: new Map(), seats: [], joined: null };
  if (area === null) return factsOf({ ...empty, area: null });
  if (area.personal === true) return factsOf({ ...empty, area, members: [] });

  const who = whoNow();
  const [members, guests, ring, graph, seats, history] = await Promise.all([
    membersNow(areaId),
    guestsNow(areaId),
    ringNow(),
    who === null ? Promise.resolve(null) : keysFor(who).then((k) => k.graph).catch(() => null),
    loadSeatRows(areaId).then((r) => r.seats.filter((s) => s.revokedAt === null).map((s) => s.seatId.toLowerCase())).catch(() => [] as string[]),
    area.myLevel === 'admin' ? historyOf(areaId).catch(() => null) : Promise.resolve(null)
  ]);

  const mine = new Set<string>();
  if (graph !== null) {
    if (graph.personRoleId !== null) mine.add(graph.personRoleId.toLowerCase());
    for (const p of personsOf(graph)) mine.add(p.id.toLowerCase());
  }
  for (const m of members ?? []) if (ring?.has(m.roleId.toLowerCase()) === true) mine.add(m.roleId.toLowerCase());

  /* Who holds the roles I lead — the same signed question as in the group window. */
  const holders = new Map<string, Holder[]>();
  const led = (members ?? []).filter((m) => (m.kind === 'role' || m.kind === 'group') && mayAct(ring, m.roleId.toLowerCase()));
  await Promise.all(led.map(async (m) => {
    try {
      const got = await loadHoldersOf(ring!, m.roleId.toLowerCase());
      holders.set(m.roleId.toLowerCase(), got.holders.map((h): Holder => {
        const id = h.roleId.toLowerCase();
        return { id, kind: h.link !== null ? 'link' : h.kind === 'role' || h.kind === 'group' ? 'role' : 'person', name: null, you: mine.has(id), since: h.since ?? null };
      }));
    } catch { /* left as „only its leader sees" */ }
  }));

  const joined = history === null || history === 'locked' ? null : new Map<string, { at: string; by: string | null }>();
  if (joined !== null && history !== null && history !== 'locked') {
    for (const item of history.items) {
      if (item.kind !== 'joined') continue;
      const id = item.roleId.toLowerCase();
      const had = joined.get(id);
      if (had === undefined || item.at < had.at) joined.set(id, { at: item.at, by: item.byRoleId?.toLowerCase() ?? null });
    }
  }

  const ids = new Set<string>();
  for (const m of members ?? []) ids.add(m.roleId.toLowerCase());
  for (const list of holders.values()) for (const h of list) ids.add(h.id);
  for (const j of joined?.values() ?? []) if (j.by !== null) ids.add(j.by);
  const names = await namesFor([...ids], [areaId]).catch(() => new Map<string, string>());
  const named = new Map([...holders].map(([k, list]) => [k, list.map((h) => ({ ...h, name: names.get(h.id) ?? null }))]));

  return factsOf({ area, areaId, members, names, mine, holders: named, seats, joined, guests });
}

/* Leaving the account (core/leaving.ts). */
forgetOnLeaving(() => {
  kept.clear(); known.clear();
});
