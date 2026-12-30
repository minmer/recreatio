/**
 * „OSOBY" (package 6) — the people of this account in one list, and only those it may see (PEOPLE-AND-GROUPS §13.3):
 * <code>
 *   contact   the own address book                                   contact:<id>
 *   role      the people behind the roles this account leads         person:<id>   (signed, as in the group window)
 *   seat      the personal links of the groups this account leads   seat:<id>
 *   member    members whose name the group gave — only in groups this account leads or writes in, never in a
 *             group it only reads                                     person:<id>
 * </code>
 * People joined as „the same person" (the own notes) stand there once. The register keeps its own place (Kartoteka).
 *
 * With 14 classes and 80 candidates this is computed from many groups — so the list is kept SEALED on this device from
 * the start (`core/copies.ts` `keepText`, under the device's and the account's key; nothing in the strict mode), shown
 * at once next time and replaced by what the service says.
 *
 * A one-line note per row and its words in the search come from whoever keeps the notes about people
 * (`registerPersonLines`); until someone does, the rows have no line. The notes are never a search source of Ctrl K.
 */

import { forgetOnLeaving } from '../core/leaving';
import { isPart, type AreaRow } from '../areas/area';
import { keepText, keptText } from '../core/copies';
import { appLang, t } from '../core/i18n';
import { keysFor } from '../core/ringOf';
import { whoNow } from '../core/session';
import { mayAct } from '../roles/roleAct';
import { loadHoldersOf, personsOf } from '../roles/roles';
import { loadSeats } from '../seats/seat';
import { contactPeople } from './knownPeople';
import { namesFor } from './names';
import { notesNow } from './notes';
import type { NotePair } from './notesDoc';
import { personRef, refKey, type PersonRef } from './refs';
import { areasNow, membersNow } from './sheetData';

/* -- Rows, pure ------------------------------------------------------------------------------------------------- */

/** Why someone is in the list — already in words where it names a group or role. */
export type FromTag =
  | { readonly kind: 'contact' }
  | { readonly kind: 'role'; readonly name: string | null }
  | { readonly kind: 'seat'; readonly group: string; readonly areaId?: string }
  | { readonly kind: 'member'; readonly group: string; readonly areaId?: string };

/** One find: an entry, its name, where it came from. */
export interface Found {
  readonly ref: PersonRef;
  readonly name: string;
  readonly from: FromTag;
  readonly areaId: string | null;
}

export interface PeopleRow {
  /** The key of the first entry — stable while the person stays. */
  readonly key: string;
  readonly refs: readonly PersonRef[];
  readonly name: string;
  readonly from: readonly FromTag[];
  readonly areaId: string | null;
}

const tagKey = (f: FromTag): string => (f.kind === 'contact' ? 'c' : f.kind === 'role' ? `r:${f.name ?? ''}` : `${f.kind}:${f.areaId ?? f.group}`);

/**
 * The rows: every entry once, people joined as „the same person" in one row (the own notes), sorted by name. Pure.
 * `pairs`: the verdicts of the own notes; only `same` joins.
 */
export function mergePeople(found: readonly Found[], pairs: readonly Pick<NotePair, 'a' | 'b' | 'verdict'>[], lang = 'en'): PeopleRow[] {
  const parent = new Map<string, string>();
  const root = (k: string): string => {
    let at = k;
    while (parent.has(at) && parent.get(at) !== at) at = parent.get(at)!;
    return at;
  };
  const byKey = new Map<string, Found[]>();
  for (const f of found) {
    const k = refKey(f.ref);
    if (!byKey.has(k)) { byKey.set(k, []); parent.set(k, k); }
    byKey.get(k)!.push(f);
  }
  for (const p of pairs) {
    if (p.verdict !== 'same' || !byKey.has(p.a) || !byKey.has(p.b)) continue;
    const [x, y] = [root(p.a), root(p.b)];
    if (x !== y) parent.set(x > y ? x : y, x > y ? y : x);
  }
  const groups = new Map<string, string[]>();
  for (const k of byKey.keys()) {
    const r = root(k);
    if (!groups.has(r)) groups.set(r, []);
    groups.get(r)!.push(k);
  }
  const rows: PeopleRow[] = [];
  for (const keys of groups.values()) {
    keys.sort();
    const all = keys.flatMap((k) => byKey.get(k)!);
    const tags = new Map<string, FromTag>();
    for (const f of all) tags.set(tagKey(f.from), f.from);
    /* A name the person was given in a group comes before the address book's. */
    const named = all.find((f) => f.from.kind !== 'contact' && f.name.trim() !== '') ?? all.find((f) => f.name.trim() !== '') ?? all[0]!;
    rows.push({ key: keys[0]!, refs: keys.map((k) => byKey.get(k)![0]!.ref), name: named.name.trim(), from: [...tags.values()], areaId: all.find((f) => f.areaId !== null)?.areaId ?? null });
  }
  return rows.sort((a, b) => a.name.localeCompare(b.name, lang, { sensitivity: 'base' }) || a.key.localeCompare(b.key));
}

/** Why the row is there, in words („Address book · Leaders · Group Choir"). */
export function fromWords(from: readonly FromTag[]): string {
  return from.map((f) => {
    if (f.kind === 'contact') return t('peopleList.from.contact');
    if (f.kind === 'role') return f.name === null ? t('peopleList.from.roleUnnamed') : t('peopleList.from.role', { name: f.name });
    if (f.kind === 'seat') return t('peopleList.from.seat', { group: f.group });
    return t('peopleList.from.member', { group: f.group });
  }).join(' · ');
}

/** Rows whose name, origin or note line has every word of `query`. Pure. */
export function filterPeople(rows: readonly PeopleRow[], query: string, words: ReadonlyMap<string, string> = new Map(), lang = 'en'): PeopleRow[] {
  const fold = (s: string) => s.toLocaleLowerCase(lang).normalize('NFD').replace(/\p{M}/gu, '');
  const parts = fold(query).split(/\s+/).filter(Boolean);
  if (parts.length === 0) return [...rows];
  return rows.filter((row) => {
    const text = fold([row.name, ...row.from.map((f) => (f.kind === 'role' ? f.name ?? '' : f.kind === 'contact' ? '' : f.group)), ...row.refs.map((r) => words.get(refKey(r)) ?? '')].join(' '));
    return parts.every((p) => text.includes(p));
  });
}

/* -- The notes about people (a place for whoever keeps them) ------------------------------------------------------ */

export interface PersonLines {
  /** By `refKey`: the one line a row shows, and the words its search also finds. */
  readonly lines: ReadonlyMap<string, string>;
  readonly words: ReadonlyMap<string, string>;
}

let linesSource: (() => Promise<PersonLines>) | null = null;

/** Whoever keeps notes about people gives „Osoby" its lines (Cogita's notes about people). Only one at a time. */
export function registerPersonLines(load: () => Promise<PersonLines>): () => void {
  linesSource = load;
  return () => { if (linesSource === load) linesSource = null; };
}

const NO_LINES: PersonLines = { lines: new Map(), words: new Map() };

/** The lines — none while nobody keeps notes, or when they do not open. */
export async function personLines(): Promise<PersonLines> {
  if (linesSource === null) return NO_LINES;
  try { return await linesSource(); } catch { return NO_LINES; }
}

/** The line of a row: the first of its entries that has one. Pure. */
export const lineOf = (row: Pick<PeopleRow, 'refs'>, lines: ReadonlyMap<string, string>): string | null => {
  for (const ref of row.refs) { const line = lines.get(refKey(ref)); if (line !== undefined && line.trim() !== '') return line.trim(); }
  return null;
};

/* -- Gathering -------------------------------------------------------------------------------------------------- */

export interface PeopleList {
  readonly rows: readonly PeopleRow[];
  /** Groups and roles that could not be looked at (too many, or they did not open) — by name. */
  readonly missing: readonly string[];
  readonly at: number;
}

/** So many groups and roles are looked at; the rest is named as missing. */
export const PEOPLE_AT_MOST = 80;
const AT_ONCE = 4;
const KEEP_MS = 3 * 60_000;
const SLOT = 'people:v1';

const isGroup = (a: AreaRow): boolean => a.personal !== true && a.ownChat !== 'direct' && !isPart(a);

async function inTurns<T>(items: readonly T[], work: (item: T) => Promise<void>): Promise<void> {
  for (let at = 0; at < items.length; at += AT_ONCE) await Promise.all(items.slice(at, at + AT_ONCE).map(work));
}

async function gather(): Promise<PeopleList> {
  const who = whoNow();
  if (who === null) return { rows: [], missing: [], at: Date.now() };
  const [keys, areas, contacts, notes] = await Promise.all([
    keysFor(who).catch(() => null), areasNow(), contactPeople().catch(() => ({ people: [], missing: [] })), notesNow().catch(() => null)
  ]);
  const ring = keys?.ring ?? null;
  const graph = keys?.graph ?? null;
  const me = new Set<string>();
  if (graph !== null) {
    if (graph.personRoleId !== null) me.add(graph.personRoleId.toLowerCase());
    for (const p of personsOf(graph)) me.add(p.id.toLowerCase());
  }

  const found: Found[] = [];
  const missing: string[] = [];
  for (const c of contacts.people) found.push({ ref: c.ref, name: c.name, from: { kind: 'contact' }, areaId: null });

  const groups = areas.filter(isGroup);
  const led = groups.filter((a) => a.myLevel === 'admin');
  const written = groups.filter((a) => a.myLevel === 'admin' || a.myLevel === 'write');
  const roles = ring === null || graph === null ? [] : graph.roles.filter((r) => (r.kind === 'role' || r.kind === 'group') && !r.isPersonal && mayAct(ring, r.id));

  const budget = { left: PEOPLE_AT_MOST };
  const take = <T,>(list: readonly T[], name: (x: T) => string): T[] => {
    const now = list.slice(0, budget.left);
    budget.left -= now.length;
    for (const x of list.slice(now.length)) missing.push(name(x));
    return now;
  };
  const areaName = (a: AreaRow) => a.name || t('whoReads.thisGroup');

  /* Members whose name the group gave — in groups this account leads or writes in. */
  await inTurns(take(written, areaName), async (area) => {
    const members = await membersNow(area.areaId);
    if (members === null) { missing.push(areaName(area)); return; }
    const people = members.filter((m) => (m.kind === 'person' || m.kind === 'account') && !me.has(m.roleId.toLowerCase())).map((m) => m.roleId.toLowerCase());
    if (people.length === 0) return;
    const names = await namesFor(people, [area.areaId]).catch(() => new Map<string, string>());
    for (const id of people) {
      const ref = personRef('person', id);
      const name = names.get(id);
      if (ref !== null && name !== undefined && name.trim() !== '') found.push({ ref, name, from: { kind: 'member', group: areaName(area), areaId: area.areaId }, areaId: area.areaId });
    }
  });

  /* The personal links of the groups this account leads. */
  await inTurns(take(led, areaName), async (area) => {
    try {
      const { seats } = await loadSeats(area.areaId);
      for (const s of seats) {
        if (s.revokedAt !== null) continue;
        const ref = personRef('seat', s.seatId);
        if (ref !== null && s.recipientName !== null && s.recipientName.trim() !== '') found.push({ ref, name: s.recipientName, from: { kind: 'seat', group: areaName(area), areaId: area.areaId }, areaId: area.areaId });
      }
    } catch { missing.push(areaName(area)); }
  });

  /* The people behind the roles this account leads. */
  const roleNames = new Map<string, string | null>();
  await Promise.all(roles.map(async (r) => { roleNames.set(r.id, await ring!.name(r.id).catch(() => null)); }));
  const near = written.map((a) => a.areaId);
  await inTurns(take(roles, (r) => roleNames.get(r.id) ?? t('whoReads.chain.aRole')), async (role) => {
    try {
      const { holders } = await loadHoldersOf(ring!, role.id);
      const people = holders.filter((h) => h.link === null && (h.kind === 'person' || h.kind === 'account') && !me.has(h.roleId.toLowerCase())).map((h) => h.roleId.toLowerCase());
      if (people.length === 0) return;
      const names = await namesFor(people, near).catch(() => new Map<string, string>());
      for (const id of people) {
        const ref = personRef('person', id);
        const name = names.get(id);
        if (ref !== null && name !== undefined && name.trim() !== '') found.push({ ref, name, from: { kind: 'role', name: roleNames.get(role.id) ?? null }, areaId: null });
      }
    } catch { missing.push(roleNames.get(role.id) ?? t('whoReads.chain.aRole')); }
  });

  return { rows: mergePeople(found, notes?.doc.pairs ?? [], appLang()), missing: [...new Set(missing)], at: Date.now() };
}

let held: { accountId: string; at: number; value: Promise<PeopleList> } | null = null;
let last: { accountId: string; list: PeopleList } | null = null;
const listeners = new Set<() => void>();

/** The list, kept three minutes in this tab; a fresh one is kept sealed on the device. */
export function peopleNow(fresh = false): Promise<PeopleList> {
  const who = whoNow();
  if (who === null) return Promise.resolve({ rows: [], missing: [], at: Date.now() });
  if (!fresh && held !== null && held.accountId === who.accountId && Date.now() - held.at < KEEP_MS) return held.value;
  const value = gather();
  held = { accountId: who.accountId, at: Date.now(), value };
  value.then((list) => {
    last = { accountId: who.accountId, list };
    for (const l of listeners) l();
    void keepText(SLOT, JSON.stringify(list)).catch(() => undefined);
  }, () => { if (held?.value === value) held = null; });
  return value;
}

/** What this tab already has — `null`: nothing yet. */
export const peopleHere = (): PeopleList | null => {
  const who = whoNow();
  return who !== null && last !== null && last.accountId === who.accountId ? last.list : null;
};

/** What this device kept from last time — `null`: nothing kept (or the strict mode keeps nothing). */
export async function keptPeople(): Promise<PeopleList | null> {
  try {
    const text = await keptText(SLOT);
    if (text === null) return null;
    const raw = JSON.parse(text) as Partial<PeopleList>;
    return Array.isArray(raw.rows) && Array.isArray(raw.missing) ? { rows: raw.rows, missing: raw.missing, at: typeof raw.at === 'number' ? raw.at : 0 } : null;
  } catch {
    return null;
  }
}

/** Called when a fresh list arrived. */
export function onPeople(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

/** For the check and after a sign-out. */
export function forgetPeople(): void { held = null; last = null; }

/* Leaving the account (core/leaving.ts). */
forgetOnLeaving(() => {
  forgetPeople(); for (const l of listeners) l(); /* held, last */
});
