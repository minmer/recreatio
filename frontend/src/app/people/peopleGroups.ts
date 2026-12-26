/**
 * THE PEOPLE OF ONE GROUP, WITH EVERYTHING (2026-12-26) — the model behind `PeopleGroup.tsx` and `PersonPage.tsx`.
 *
 * A group is where people come from:
 * <code>
 *   folder:<id>   a group of forms (0096) — the people of all its main forms together
 *   form:<id>     one form outside a group — the people who filled it in, by a link or an account
 *   area:<id>     a group whose members (or personal links) this account sees, when no form there brings them
 * </code>
 * Sub-forms, steps, tasks and chosen dates come with the form (`forms/entryDesk.ts`); another form can be laid beside
 * the group to filter by it. Entries are one person when they came over the same link or account, when the own notes
 * say so, or when the full name AND a phone number are equal — only for this view, nothing is stored or connected.
 *
 * Pure (`app-people-group-check`), except the groups' order, which is kept in the account's sealed state.
 */

import type { FormGroup, ModuleRow } from '../modules/module';
import { folded, stepMatches, type DeskRow, type EntryDesk, type Numbered } from '../forms/entryDesk';
import type { StepState } from '../steps/steps';
import type { NotePair } from './notesDoc';
import type { PeopleRow } from './peopleList';
import { personRef, refKey, uniqueRefs, type PersonRef } from './refs';

/* -- Groups ------------------------------------------------------------------------------------------------------ */

export interface PeopleGroup {
  readonly key: string;
  readonly kind: 'folder' | 'form' | 'area';
  readonly name: string;
  /** The main forms whose people it holds — none for `area`. */
  readonly forms: readonly ModuleRow[];
  /** Entries as the service counts them (`area`: people of the list). */
  readonly count: number;
}

/** Main forms with entries — a form without any brings nobody. */
export const mainForms = (modules: readonly ModuleRow[]): ModuleRow[] =>
  modules.filter((m) => m.kind === 'form' && m.extendsId === null && m.entries > 0 && m.nameLocked !== true);

export function groupsFrom(modules: readonly ModuleRow[], folders: readonly FormGroup[], people: readonly PeopleRow[], lang = 'en'): PeopleGroup[] {
  const forms = mainForms(modules);
  const out: PeopleGroup[] = [];
  const inFolder = new Set<string>();
  for (const folder of folders) {
    const own = forms.filter((m) => m.groupId === folder.groupId).sort((a, b) => (a.groupPosition ?? 0) - (b.groupPosition ?? 0) || a.name.localeCompare(b.name, lang));
    if (own.length === 0 || folder.nameLocked === true) continue;
    for (const m of own) inFolder.add(m.moduleId);
    out.push({ key: `folder:${folder.groupId}`, kind: 'folder', name: folder.name, forms: own, count: own.reduce((n, m) => n + m.entries, 0) });
  }
  for (const m of forms) if (!inFolder.has(m.moduleId)) out.push({ key: `form:${m.moduleId}`, kind: 'form', name: m.name, forms: [m], count: m.entries });

  const withForm = new Set(forms.map((m) => m.areaId).filter((id): id is string => id !== null));
  const areas = new Map<string, { name: string; count: number }>();
  for (const row of people) {
    const seen = new Set<string>();
    for (const f of row.from) {
      if ((f.kind !== 'member' && f.kind !== 'seat') || f.areaId === undefined || seen.has(f.areaId)) continue;
      if (f.kind === 'seat' && withForm.has(f.areaId)) continue;
      seen.add(f.areaId);
      areas.set(f.areaId, { name: f.group, count: (areas.get(f.areaId)?.count ?? 0) + 1 });
    }
  }
  for (const [areaId, a] of areas) out.push({ key: `area:${areaId}`, kind: 'area', name: a.name, forms: [], count: a.count });
  return out.sort((a, b) => a.name.localeCompare(b.name, lang, { sensitivity: 'base' }) || a.key.localeCompare(b.key));
}

/* -- When a group was opened last ---------------------------------------------------------------------------------- */

/** The scope in the account's sealed state (`core/prefs.ts`): `{ "<group>": "<ISO time>" }` — the same on every device. */
export const OPENED_SCOPE = 'people:groups:opened';
const OPENED_MAX = 60;

export function openedOf(text: string): ReadonlyMap<string, string> {
  try {
    const raw = JSON.parse(text) as unknown;
    if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) return new Map();
    return new Map(Object.entries(raw).filter((e): e is [string, string] => typeof e[1] === 'string' && !Number.isNaN(Date.parse(e[1]))));
  } catch {
    return new Map();
  }
}

/** The state with this group opened now; the oldest fall out. */
export function withOpened(text: string, key: string, now = new Date()): string {
  const all = new Map(openedOf(text));
  all.set(key, now.toISOString());
  return JSON.stringify(Object.fromEntries([...all].sort((a, b) => b[1].localeCompare(a[1])).slice(0, OPENED_MAX)));
}

/** Opened last first; the never opened after them, as they came (by name). */
export const byOpened = <T extends { readonly key: string }>(groups: readonly T[], opened: ReadonlyMap<string, string>): T[] =>
  [...groups].sort((a, b) => (opened.get(b.key) ?? '').localeCompare(opened.get(a.key) ?? ''));

/* -- People ---------------------------------------------------------------------------------------------------------- */

/** One entry of a person, in the office of its form. */
export interface GroupEntry { readonly desk: EntryDesk; readonly row: DeskRow }

export interface GroupPerson {
  /** The first entry's id — or, without an entry, the row's key of „Osoby". */
  readonly key: string;
  readonly name: string;
  readonly refs: readonly PersonRef[];
  readonly entries: readonly GroupEntry[];
  readonly phones: readonly Numbered[];
  readonly states: readonly StepState[];
  /** Every entry is hidden or withdrawn. */
  readonly away: boolean;
  readonly areaId: string | null;
}

const refsOfEntry = (row: DeskRow): PersonRef[] => uniqueRefs([personRef('seat', row.s.seatId), personRef('person', row.s.roleId)]);

/** What makes two entries one person. The nickname in „…" does not count. */
function marksOf(row: DeskRow): string[] {
  const name = folded(row.name.replace(/\s*\(„.*"\)\s*$/, '')).replace(/\s+/g, ' ').trim();
  return [...refsOfEntry(row).map(refKey), ...(name.includes(' ') ? row.phones.filter((p) => !p.orphan).map((p) => `tel:${p.dial}|${name}`) : [])];
}

/** Pure — the people of several forms, one row each, sorted by name. `pairs`: the own notes („the same person"). */
export function peopleOf(desks: readonly EntryDesk[], pairs: readonly Pick<NotePair, 'a' | 'b' | 'verdict'>[], lang = 'en'): GroupPerson[] {
  const all = desks.flatMap((desk) => desk.rows.map((row): GroupEntry => ({ desk, row })));
  const parent = new Map<string, string>();
  const root = (k: string): string => { let at = k; while (parent.has(at) && parent.get(at) !== at) at = parent.get(at)!; return at; };
  const join = (a: string, b: string) => { const [x, y] = [root(a), root(b)]; if (x !== y) parent.set(y, x); };
  for (const e of all) for (const mark of marksOf(e.row)) join(`e:${e.row.s.registrationId}`, mark);
  for (const p of pairs) if (p.verdict === 'same') join(p.a, p.b);

  const groups = new Map<string, GroupEntry[]>();
  for (const e of all) {
    const r = root(`e:${e.row.s.registrationId}`);
    groups.set(r, [...(groups.get(r) ?? []), e]);
  }
  return [...groups.values()].map((entries): GroupPerson => {
    const live = entries.filter((e) => !e.row.s.hidden && e.row.s.withdrawnAt === null);
    const lead = live[0] ?? entries[0]!;
    const phones = new Map(entries.flatMap((e) => e.row.phones.map((p) => [p.dial, p] as const)));
    return {
      key: lead.row.s.registrationId,
      name: lead.row.name,
      refs: uniqueRefs(entries.flatMap((e) => refsOfEntry(e.row))),
      entries,
      phones: [...phones.values()],
      states: (live.length > 0 ? live : entries).flatMap((e) => e.row.states),
      away: live.length === 0,
      areaId: lead.desk.module?.areaId ?? null
    };
  }).sort((a, b) => a.name.localeCompare(b.name, lang, { sensitivity: 'base' }) || a.key.localeCompare(b.key));
}

/** The people of a group without forms — rows of „Osoby". */
export const peopleOfArea = (rows: readonly PeopleRow[], areaId: string): GroupPerson[] =>
  rows.filter((r) => r.from.some((f) => (f.kind === 'member' || f.kind === 'seat') && f.areaId === areaId))
    .map((r) => ({ key: r.key, name: r.name, refs: r.refs, entries: [], phones: [], states: [], away: false, areaId }));

/** The entries of this person in another form (the same rule as above). */
export const entriesOfPerson = (person: Pick<GroupPerson, 'refs' | 'entries'>, desk: EntryDesk, pairs: readonly Pick<NotePair, 'a' | 'b' | 'verdict'>[] = []): GroupEntry[] => {
  const marks = new Set([...person.refs.map(refKey), ...person.entries.flatMap((e) => marksOf(e.row))]);
  for (let grown = true; grown;) {
    grown = false;
    for (const p of pairs) {
      if (p.verdict !== 'same' || marks.has(p.a) === marks.has(p.b)) continue;
      marks.add(p.a); marks.add(p.b); grown = true;
    }
  }
  return desk.rows.filter((row) => marksOf(row).some((m) => marks.has(m))).map((row) => ({ desk, row }));
};

/* -- The filter --------------------------------------------------------------------------------------------------------- */

export const STATES = ['', 'open', 'overdue', 'done', 'unread'] as const;
export type GroupState = (typeof STATES)[number];

export interface GroupFilter {
  readonly q: string;
  /** How far they are, or who wrote. */
  readonly state: GroupState;
  /** One step, sub-form, task or date (`stepMatches`): `done:<step>`, `todo:<step>`, … */
  readonly step: string;
  /** Another form: `in:<form>` — filled it in; `out:<form>` — did not. */
  readonly form: string;
  /** Also those whose entry is hidden or withdrawn. */
  readonly away: boolean;
}

export const NO_GROUP_FILTER: GroupFilter = { q: '', state: '', step: '', form: '', away: false };
export const groupFiltered = (f: GroupFilter): boolean => f.q.trim() !== '' || f.state !== '' || f.step !== '' || f.form !== '' || f.away;

export const formOfFilter = (form: string): string | null => /^(?:in|out):(.+)$/.exec(form)?.[1] ?? null;

/** Everything a search finds: the name, the numbers, every answer — of the form and of its sub-forms. */
function wordsOf(p: GroupPerson): string {
  const texts = [p.name, ...p.phones.flatMap((n) => [n.shown, n.dial])];
  for (const { desk, row } of p.entries) {
    texts.push(...(row.values?.values() ?? []));
    for (const data of desk.extData.values()) {
      for (const r of data.registrations) if (r.baseId === row.s.registrationId) texts.push(...(data.opened.get(r.registrationId)?.values() ?? []));
    }
  }
  return folded(texts.join(' \n '));
}

export interface FilterWith {
  /** Unread messages of this person. */
  readonly unread: (p: GroupPerson) => number;
  /** The people of the form in `filter.form`: is this one among them? `null`: that form is not read yet. */
  readonly inForm: ((p: GroupPerson) => boolean) | null;
}

export function stateMatches(state: GroupState, p: GroupPerson, unread: (p: GroupPerson) => number): boolean {
  return state === 'unread' ? unread(p) > 0 : stepMatches(state, p.states);
}

export function filterGroup(people: readonly GroupPerson[], filter: GroupFilter, by: FilterWith, now = new Date()): GroupPerson[] {
  const words = folded(filter.q).split(/\s+/).filter((w) => w !== '');
  return people.filter((p) => {
    if (p.away && !filter.away) return false;
    if (!stateMatches(filter.state, p, by.unread) || !stepMatches(filter.step, p.states, now)) return false;
    if (filter.form !== '' && by.inForm !== null && by.inForm(p) !== filter.form.startsWith('in:')) return false;
    if (words.length === 0) return true;
    const hay = wordsOf(p);
    const digits = hay.replace(/[^\d\n]/g, '');
    return words.every((w) => hay.includes(w) || (/^\+?\d+$/.test(w) && digits.includes(w.replace(/\D/g, ''))));
  });
}

/* -- The address -------------------------------------------------------------------------------------------------------- */

/** The filter stands in the address, so that ◀ ▶, a reload and a link all keep it. */
export function readGroupFilter(hash: string): GroupFilter {
  const at = hash.indexOf('?');
  const p = new URLSearchParams(at < 0 ? '' : hash.slice(at + 1));
  const state = p.get('state') ?? '';
  return {
    q: p.get('q') ?? '',
    state: (STATES as readonly string[]).includes(state) ? state as GroupState : '',
    step: p.get('step') ?? '',
    form: formOfFilter(p.get('form') ?? '') === null ? '' : p.get('form')!,
    away: p.get('away') === '1'
  };
}

export function groupFilterText(f: GroupFilter): string {
  const p = new URLSearchParams();
  if (f.q.trim() !== '') p.set('q', f.q);
  if (f.state !== '') p.set('state', f.state);
  if (f.step !== '') p.set('step', f.step);
  if (f.form !== '') p.set('form', f.form);
  if (f.away) p.set('away', '1');
  const text = p.toString();
  return text === '' ? '' : `?${text}`;
}

/** The one before and the one after in the filtered list; someone who left the filter keeps the place by name. */
export function around(all: readonly GroupPerson[], shown: readonly GroupPerson[], key: string): { prev: GroupPerson | null; next: GroupPerson | null; at: number } {
  const order = new Map(all.map((p, i) => [p.key, i]));
  const here = order.get(key) ?? -1;
  const before = shown.filter((p) => order.get(p.key)! < here);
  return { prev: before[before.length - 1] ?? null, next: shown.find((p) => order.get(p.key)! > here) ?? null, at: shown.findIndex((p) => p.key === key) + 1 };
}
