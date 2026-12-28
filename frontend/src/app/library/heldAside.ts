/**
 * 2026-12-26 — WHAT MAY NOT LIE IN A PUBLIC AREA GOES ASIDE (`visitorSees.ts` decides what): into the addition of my narrowest circle
 * nobody else reads, beside the thing it belongs to.
 *
 * <code>
 *   privateCircleOf(store)     the narrowest collection of the set I write in that lies in no public area; `null`: there is none
 *   joinAside(...)             the addition with what comes into it (nothing twice, answered points stay answered)
 *   planAside(entries, to)     for all entries at once: the entries without it, and the additions with it — two saves that go together
 *   holdBackPlan(plan, …)      an import into a public area: the plan without it. Without a narrower circle it is left out, and said
 * </code>
 */

import { t } from '../core/i18n';
import { newId } from '../core/ids';
import { bareItem } from '../scriptorium/sermons/proposals';
import { ADDITION_KIND, additionData, ownAddition } from './additions';
import { joinList } from './additionImport';
import { setsOfStores } from './circles';
import { openedLibraryNames, openedLibraryRow } from './library';
import { str, type EntryData, type LibEntry } from './libraryKinds';
import type { ImportDraft, LibraryImportPlan } from './libraryJson';
import { loadedStores, saveTogether, type LibraryStore, type SaveInput } from './libraryStore';
import { heldBack, type HeldBack } from './visitorSees';

type Item = Record<string, unknown>;
const record = (v: unknown): Item => (typeof v === 'object' && v !== null && !Array.isArray(v) ? v as Item : {});
const listOf = (v: unknown): Item[] => (Array.isArray(v) ? v.filter((x): x is Item => typeof x === 'object' && x !== null) : []);

/** `opening`: an area that is about to be opened for everyone — nothing in it is a private place any more. */
export function privateCircleOf(store: Pick<LibraryStore, 'libraryId'>, opening?: string): LibraryStore | null {
  const here = store.libraryId.toLowerCase();
  const narrower = setsOfStores(loadedStores()).places.get(here)?.narrower ?? [];
  const mine = loadedStores().filter((s) => { const row = openedLibraryRow(s.libraryId); return row?.writes === true && row.areaPublic !== true && row.areaId !== opening; });
  return [...narrower].reverse().map((id) => mine.find((s) => s.libraryId.toLowerCase() === id)).find((s) => s !== undefined) ?? null;
}

const said = (list: string, i: Item): string => (list === 'questions' ? str(i, 'text').trim().replace(/\s+/g, ' ').toLowerCase() : bareItem(i));

const SAME_THING: ReadonlySet<string> = new Set(['passages', 'boards', 'issues']);

/**
 * Items that come from the wider entry get ids of their own here („w…"): „q1" of the sermon and „q1" of my addition are two points, also
 * for the next import of either. The same words are the same item; a point whose words were changed in the file is known by its id.
 */
function ownIds(list: string, had: readonly Item[], coming: readonly Item[]): Item[] {
  /* 2026-12-27 — a passage, a board, an issue is the same thing on both sides: passages need each other by id. */
  if (SAME_THING.has(list)) return [...coming];
  const taken = new Set(had.map((x) => str(x, 'id')).filter((x) => x !== ''));
  let n = 1;
  return coming.map((item) => {
    const twin = had.find((x) => said(list, x) === said(list, item));
    if (twin !== undefined) return str(twin, 'id') === '' ? item : { ...item, id: str(twin, 'id') };
    if (list === 'questions' && str(item, 'id') !== '') return { ...item, id: `w${str(item, 'id')}` };
    while (taken.has(`w${n}`)) n += 1;
    taken.add(`w${n}`);
    return { ...item, id: `w${n}` };
  });
}

/** The addition to `of` with what was held back joined into it. */
export function joinAside(of: string, had: EntryData | undefined, aside: Pick<HeldBack, 'items' | 'fields'>): EntryData {
  const items: Record<string, unknown[]> = Object.fromEntries(Object.entries(record(had?.items)).map(([k, v]) => [k, Array.isArray(v) ? v : []]));
  for (const [list, coming] of Object.entries(aside.items)) { const was = listOf(items[list]); items[list] = joinList(list, was, ownIds(list, was, listOf(coming))); }
  const fields: Item = { ...record(had?.fields) };
  for (const [k, v] of Object.entries(aside.fields)) {
    const was = fields[k];
    /* the times of a recording are one table, never two behind each other */
    if (k === 'cues') { fields[k] = v; continue; }
    fields[k] = was === undefined || was === '' || was === v ? v : typeof was === 'string' && typeof v === 'string' ? (was.includes(v) ? was : `${was}\n\n${v}`) : was;
  }
  return additionData(of, { fields, items, fill: record(had?.fill), note: str(had ?? {}, 'note') });
}

const inputOf = (e: LibEntry, data: EntryData): SaveInput => ({ id: e.id, kind: e.kind, ...(e.key === undefined ? {} : { key: e.key }), data });
/** The thing an entry's held-back pieces belong to: itself, or (for an addition) the thing it adds to. */
const thingOf = (kind: string, id: string, data: EntryData): string => (kind === ADDITION_KIND ? str(data, 'of').toLowerCase() : id.toLowerCase());

export interface AsidePlan { readonly here: readonly SaveInput[]; readonly there: readonly SaveInput[]; readonly pieces: number }

/** The mark „improved by the import" names no field that went aside (else every import would mark it anew). */
function unmarked(data: EntryData, before: EntryData | undefined, aside: Pick<HeldBack, 'items' | 'fields'>): EntryData {
  const gone = new Set([...Object.keys(aside.items), ...Object.keys(aside.fields)]);
  const names = str(data, 'aiFields').split(',').map((x) => x.trim()).filter((x) => x !== '');
  if (!names.some((x) => gone.has(x))) return data;
  const left = names.filter((x) => !gone.has(x));
  const { aiFields: _f, aiUnchecked: _u, ...rest } = data;
  const marks: Item = left.length === 0 ? {} : { aiUnchecked: 'yes', aiFields: left.join(', ') };
  const next: Item = { ...rest, ...marks };
  return before === undefined ? next : Object.fromEntries([...Object.keys(before).filter((k) => k in next), ...Object.keys(next).filter((k) => !(k in before))].map((k) => [k, next[k]]));
}

export function planAside(entries: readonly LibEntry[], to: Pick<LibraryStore, 'all' | 'libraryId'>): AsidePlan {
  const here: SaveInput[] = [];
  const there = new Map<string, SaveInput>();
  let pieces = 0;
  for (const e of entries) {
    const aside = heldBack(e.kind, e.data);
    if (aside === null) continue;
    pieces += aside.privateCount + aside.proposedCount;
    here.push(inputOf(e, aside.keep));
    const of = thingOf(e.kind, e.id, e.data);
    const had = there.get(of) ?? ownAddition(to, of);
    there.set(of, { ...(had?.id === undefined ? {} : { id: had.id }), kind: ADDITION_KIND, data: joinAside(of, had?.data, aside) });
  }
  return { here, there: [...there.values()], pieces };
}

/** Everything held back of these entries into the narrower circle, both collections in ONE save. */
export async function moveAside(store: LibraryStore, entries: readonly LibEntry[], to: LibraryStore): Promise<number> {
  const plan = planAside(entries, to);
  if (plan.pieces === 0) return 0;
  await saveTogether([await store.prepareSave(plan.here), await to.prepareSave(plan.there)]);
  return plan.pieces;
}

/** What an import writes beside its own collection. */
export interface HeldPart { readonly store: LibraryStore; readonly inputs: readonly SaveInput[]; readonly pieces: number }

/**
 * AN IMPORT INTO A PUBLIC AREA: the drafts without what a visitor may not receive; it goes with the same save into `to`. Without a
 * narrower circle the new pieces are left out (what lies there already stays — the area's page lists it), and the preview says so.
 */
export function holdBackPlan<P extends LibraryImportPlan & { readonly changes?: readonly { readonly id: string }[] }>(plan: P, store: Pick<LibraryStore, 'own'>, to: LibraryStore | null): P & { readonly held?: HeldPart } {
  const drafts: ImportDraft[] = [];
  const there = new Map<string, SaveInput>();
  const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
  let pieces = 0;
  for (const d of plan.drafts) {
    const aside = heldBack(d.kind, d.data);
    if (aside === null) { drafts.push(d); continue; }
    const before = store.own(d.id)?.data;
    if (to === null) {
      const was = before === undefined ? null : heldBack(d.kind, before);
      const stays = (list: string) => listOf(was?.items[list]);
      const data: Item = { ...d.data };
      for (const [list, coming] of Object.entries(aside.items)) {
        const old = stays(list);
        const fresh = listOf(coming).filter((c) => !old.some((o) => o.id === c.id));
        pieces += fresh.length;
        if (d.kind === ADDITION_KIND) { const lists = { ...record(data.items) }; lists[list] = [...listOf(lists[list]).filter((x) => !fresh.includes(x))]; data.items = Object.fromEntries(Object.entries(lists).filter(([, v]) => !(Array.isArray(v) && v.length === 0))); continue; }
        /* 2026-12-27 — new words over an accepted item: the accepted ones stay */
        const left = listOf(data[list]).flatMap((x) => (!fresh.includes(x) ? [x] : Object.keys(record(x.before)).length > 0 ? [record(x.before)] : []));
        if (left.length === 0) delete data[list]; else data[list] = left;
      }
      for (const [k, v] of Object.entries(aside.fields)) if (!same(before?.[k], v)) { pieces += 1; if (before?.[k] === undefined) delete data[k]; else data[k] = before[k]; }
      if (!d.existing || !same(before, data)) drafts.push({ ...d, data });
      continue;
    }
    const of = thingOf(d.kind, d.id, d.data);
    const had = there.get(of) ?? ownAddition(to, of);
    const joined = joinAside(of, had?.data, aside);
    if (!same(had?.data, joined)) {
      pieces += aside.privateCount + aside.proposedCount;
      there.set(of, { id: had?.id ?? newId(), kind: ADDITION_KIND, data: joined });
    }
    const keep = unmarked(aside.keep, before, aside);
    if (!d.existing || !same(before, keep)) drafts.push({ ...d, data: keep });
  }
  const kept = new Set(drafts.map((d) => d.id));
  const gone = new Set(plan.drafts.filter((d) => !kept.has(d.id)).map((d) => d.id));
  const name = to === null ? '' : openedLibraryNames().get(to.libraryId) ?? '';
  return {
    ...plan, drafts,
    ...(plan.changes === undefined ? {} : { changes: plan.changes.filter((c) => !gone.has(c.id)) }),
    lines: pieces === 0 || to === null ? plan.lines : [...plan.lines, t('visitorSees.import.aside', { count: pieces, name })],
    warnings: pieces === 0 || to !== null ? plan.warnings : [t('visitorSees.import.leftOut', { count: pieces }), ...plan.warnings],
    ...(to === null || there.size === 0 ? {} : { held: { store: to, inputs: [...there.values()], pieces } })
  };
}
