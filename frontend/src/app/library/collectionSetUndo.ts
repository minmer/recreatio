/**
 * 2026-12-26 — THE RECORD OF A SET IMPORT, AND TAKING IT BACK (`collectionSetRun.ts`).
 *
 * <code>
 *   head     in the narrowest circle: { at, importId, undo: { set: "<name>", parts: [], finished?: true } }
 *   part     beside what it is about, in the SAME collection (nothing of one circle is ever copied into another):
 *            { at, importId, undo: { of: "<importId>", parts: [ { libraryId, created: [id], before: [entry], after: { id: version } } ] } }
 * </code>
 * WRITTEN BEFORE the entries (what is planned), written again after them (what really changed) — so a run that breaks off can be taken
 * back, and continued: the next import of the same set goes on with the record that has no `finished`. An import that changes nothing
 * leaves no record.
 *
 * TAKING IT BACK: what the import created goes (with its files), what it changed is as before (files it attached go), what it removed is
 * there again. An entry somebody changed AFTER the import (another version than `after`) is named, and kept unless the owner says otherwise.
 * Records of 2026-12-25 (one record with every part, no `after`) are taken back the same way.
 *
 * `scripts/app-set-import-check.mjs`.
 */

import { newId } from '../core/ids';
import type { MediaRef } from '../cogita/schema';
import { readTrash, TRASH_KIND } from '../scriptorium/trash';
import { IMPORTLOG_KIND } from './forget';
import { str, type EntryData } from './libraryKinds';
import type { Entry, LibraryStore, SaveInput } from './libraryStore';

type Item = Record<string, unknown>;
const record = (v: unknown): Item => (typeof v === 'object' && v !== null && !Array.isArray(v) ? v as Item : {});
const lower = (s: string): string => s.toLowerCase();

/** One entry as it was. */
interface Before { readonly id: string; readonly kind: string; readonly key?: string; readonly version?: number; readonly data: EntryData }
interface PartRecord { readonly libraryId: string; readonly created: readonly string[]; readonly before: readonly Before[]; readonly after?: Readonly<Record<string, number>> }

const undoOf = (e: Pick<Entry, 'kind' | 'data'>): Item => (e.kind === IMPORTLOG_KIND ? record(e.data.undo) : {});
const isHead = (e: Pick<Entry, 'kind' | 'data'>): boolean => typeof undoOf(e).set === 'string';
const isRecord = (e: Pick<Entry, 'kind' | 'data'>): boolean => isHead(e) || typeof undoOf(e).of === 'string';
const partsIn = (e: Pick<Entry, 'kind' | 'data'>): PartRecord[] => {
  const parts = undoOf(e).parts;
  return (Array.isArray(parts) ? parts : []).map(record).map((p) => ({
    libraryId: str(p, 'libraryId'), created: (Array.isArray(p.created) ? p.created : []).filter((x): x is string => typeof x === 'string'),
    before: (Array.isArray(p.before) ? p.before : []).map(record).filter((b) => typeof b.id === 'string' && typeof b.kind === 'string') as unknown as Before[],
    ...(typeof p.after === 'object' && p.after !== null ? { after: p.after as Record<string, number> } : {})
  }));
};

/** A sealed entry holds at most 4 MB: the words of before go in several records. */
const RECORD_CHARS = 1_200_000;

const beforeOf = (e: Entry): Before => ({ id: e.id, kind: e.kind, ...(e.key === undefined ? {} : { key: e.key }), version: e.version, data: e.data });

function chunks(libraryId: string, created: readonly string[], before: readonly Before[], versions: ReadonlyMap<string, number> | null): PartRecord[] {
  const out: PartRecord[] = [];
  let now: Before[] = [];
  let size = 0;
  let fresh: readonly string[] = created;
  const flush = () => {
    const ids = [...fresh, ...now.map((b) => b.id)];
    out.push({ libraryId, created: fresh, before: now, ...(versions === null ? {} : { after: Object.fromEntries(ids.flatMap((id) => { const v = versions.get(id); return v === undefined ? [] : [[id, v]]; })) }) });
    now = []; size = 0; fresh = [];
  };
  for (const b of before) {
    const n = JSON.stringify(b).length;
    if (now.length > 0 && size + n > RECORD_CHARS) flush();
    now.push(b); size += n;
  }
  if (now.length > 0 || fresh.length > 0) flush();
  return out;
}

export interface Step { close(): Promise<boolean> }

/** The record of one run, kept while it runs. */
export class SetJournal {
  private importId: string;
  private headId: string | null = null;
  /** A run that broke off is continued under its own record. */
  readonly continued: boolean;

  constructor(private readonly home: LibraryStore, private readonly name: string) {
    const open = home.all().filter((e) => isHead(e) && undoOf(e).set === name && undoOf(e).finished !== true && Array.isArray(undoOf(e).parts) && (undoOf(e).parts as unknown[]).length === 0 && str(e.data, 'undoneAt') === '')
      .sort((a, b) => str(b.data, 'at').localeCompare(str(a.data, 'at')))[0];
    this.importId = open === undefined ? newId() : str(open.data, 'importId');
    this.headId = open?.id ?? null;
    this.continued = open !== undefined;
  }

  private async head(finished: boolean): Promise<void> {
    if (this.headId !== null && !finished) return;
    const had = this.headId === null ? undefined : this.home.own(this.headId);
    const entry = await this.home.save({ ...(this.headId === null ? {} : { id: this.headId }), kind: IMPORTLOG_KIND, data: { at: had === undefined ? new Date().toISOString() : str(had.data, 'at'), importId: this.importId, changes: [], undo: { set: this.name, parts: [], ...(finished ? { finished: true } : {}) } } });
    this.headId = entry.id;
  }

  /** Before a step writes: `ids` — everything it is going to touch in `store`. */
  async open(store: LibraryStore, ids: readonly string[]): Promise<Step> {
    await this.head(false);
    const was = new Map(store.all().filter((e) => !isRecord(e)).map((e) => [e.id, e] as const));
    const wanted = [...new Set(ids)];
    let mine = await this.write(store, [], wanted.filter((id) => !was.has(id)), wanted.flatMap((id) => { const e = was.get(id); return e === undefined ? [] : [beforeOf(e)]; }), null);
    return {
      close: async () => {
        const now = new Map(store.all().filter((e) => !isRecord(e)).map((e) => [e.id, e] as const));
        const created = [...now.keys()].filter((id) => !was.has(id));
        const before = [...was.values()].filter((e) => { const n = now.get(e.id); return n === undefined || n.version !== e.version; }).map(beforeOf);
        mine = await this.write(store, mine, created, before, new Map([...now].map(([id, e]) => [id, e.version] as const)));
        return created.length + before.length > 0;
      }
    };
  }

  private async write(store: LibraryStore, had: readonly string[], created: readonly string[], before: readonly Before[], versions: ReadonlyMap<string, number> | null): Promise<string[]> {
    const parts = chunks(store.libraryId, created, before, versions);
    const at = new Date().toISOString();
    const inputs: SaveInput[] = parts.map((p, i) => ({ id: had[i] ?? newId(), kind: IMPORTLOG_KIND, data: { at, importId: this.importId, changes: [], undo: { of: this.importId, parts: [p] } } }));
    if (inputs.length > 0 || had.length > parts.length) await store.saveAll(inputs, undefined, had.slice(parts.length));
    return inputs.map((i) => i.id!);
  }

  /** Every part is saved: the next import of this set begins a new record. Nothing was written: nothing is recorded. */
  async finish(): Promise<void> { if (this.headId !== null) await this.head(true); }
  get wrote(): boolean { return this.headId !== null; }
}

/** Ids the undo of an earlier import removed: the service keeps their tombstones, a new import may bring them back under the same id. */
export function expectReturns(stores: readonly LibraryStore[]): void {
  for (const s of stores) {
    const back = new Map<string, number>();
    for (const e of s.all()) if (isRecord(e)) for (const [id, v] of Object.entries(record(undoOf(e).gone))) if (typeof v === 'number') back.set(id, Math.max(v, back.get(id) ?? 0));
    if (back.size > 0) s.expectReturn(back);
  }
}

/* -- Taking it back ---------------------------------------------------------------------------------------------------------------- */

interface StoreUndo { readonly store: LibraryStore; readonly remove: readonly string[]; readonly saves: readonly SaveInput[]; readonly records: readonly Entry[] }

export interface SetUndo {
  readonly name: string;
  readonly at: string;
  readonly finished: boolean;
  /** How much goes, and how much comes back as it was. */
  readonly removes: number;
  readonly restores: number;
  /** Changed after the import (titles): kept, unless `all`. */
  readonly later: readonly string[];
  /** Collections of the import that are not open here: their part cannot be taken back now. */
  readonly closed: number;
  run(all: boolean, say?: (n: number, total: number) => void): Promise<void>;
}

const title = (e: Entry): string => str(e.data, 'title') || str(e.data, 'name') || str(e.data, 'text').slice(0, 60) || e.key || e.kind;

/** The last set import that was not taken back — in the collections that are open here. */
export function lastSetImport(stores: readonly LibraryStore[]): SetUndo | null {
  const heads = stores.flatMap((s) => s.all().filter((e) => isHead(e) && str(e.data, 'undoneAt') === '').map((e) => ({ s, e }))).sort((a, b) => str(b.e.data, 'at').localeCompare(str(a.e.data, 'at')));
  const last = heads[0];
  if (last === undefined) return null;
  const importId = str(last.e.data, 'importId');
  const records = stores.flatMap((s) => s.all().filter((e) => e.id === last.e.id ? s === last.s : undoOf(e).of === importId).map((e) => ({ s, e }))).sort((a, b) => str(a.e.data, 'at').localeCompare(str(b.e.data, 'at')));
  const by = new Map<string, { created: Set<string>; before: Map<string, Before>; after: Map<string, number> }>();
  for (const { e } of records) for (const p of partsIn(e)) {
    const id = lower(p.libraryId);
    const one = by.get(id) ?? { created: new Set<string>(), before: new Map<string, Before>(), after: new Map<string, number>() };
    by.set(id, one);
    /* The first record of an entry holds how it was before the whole import; the last one how the import left it. */
    for (const c of p.created) if (!one.before.has(c)) one.created.add(c);
    for (const b of p.before) if (!one.created.has(b.id) && !one.before.has(b.id)) one.before.set(b.id, b);
    for (const [x, v] of Object.entries(p.after ?? {})) one.after.set(x, v);
  }
  const later: string[] = [];
  let closed = 0;
  const plan = (all: boolean): StoreUndo[] => [...by].flatMap(([libraryId, one]): StoreUndo[] => {
    const store = stores.find((s) => lower(s.libraryId) === libraryId);
    if (store === undefined) return [];
    const touched = (e: Entry): boolean => { const v = one.after.get(e.id); return v !== undefined && e.version > v; };
    const remove = [...one.created].filter((id) => { const e = store.own(id); return e !== undefined && (all || !touched(e)); });
    const saves = [...one.before.values()].flatMap((b): SaveInput[] => {
      const now = store.own(b.id);
      const input = { id: b.id, kind: b.kind, ...(b.key === undefined ? {} : { key: b.key }), data: b.data };
      if (now === undefined) return [{ ...input, ...(b.version === undefined ? {} : { restoreVersion: b.version + 1 }) }];
      if (!all && touched(now)) return [];
      return JSON.stringify(now.data) === JSON.stringify(b.data) && now.key === b.key ? [] : [input];
    });
    return [{ store, remove, saves, records: records.filter((r) => r.s === store).map((r) => r.e) }];
  });
  for (const [libraryId, one] of by) {
    const store = stores.find((s) => lower(s.libraryId) === libraryId);
    if (store === undefined) { closed += 1; continue; }
    for (const id of [...one.created, ...one.before.keys()]) { const e = store.own(id); const v = one.after.get(id); if (e !== undefined && v !== undefined && e.version > v) later.push(title(e)); }
  }
  const quiet = plan(false);
  return {
    name: String(undoOf(last.e).set), at: str(last.e.data, 'at'), finished: undoOf(last.e).finished === true || partsIn(last.e).length > 0,
    removes: quiet.reduce((n, p) => n + p.remove.length, 0), restores: quiet.reduce((n, p) => n + p.saves.length, 0), later, closed,
    run: async (all, say) => {
      const plans = plan(all);
      const undoneAt = new Date().toISOString();
      const homeFirst = plans.some((p) => p.store === last.s) ? plans : [...plans, { store: last.s, remove: [], saves: [], records: [last.e] }];
      /* The head last: while it stands without `undoneAt`, a run that broke off is simply started again. */
      const ordered = [...homeFirst].sort((a, b) => Number(a.store === last.s) - Number(b.store === last.s));
      for (const [i, p] of ordered.entries()) {
        const gone = Object.fromEntries(p.remove.map((id) => [id, (p.store.own(id)?.version ?? 0) + 1]));
        const files = [...p.remove, ...p.saves.map((s) => s.id!)].flatMap((id) => filesNamed(p.store, id));
        const marks: SaveInput[] = p.records.map((r, n) => ({ id: r.id, kind: r.kind, data: { ...r.data, undoneAt, undo: { ...undoOf(r), ...(n === 0 ? { gone: { ...record(undoOf(r).gone), ...gone } } : {}) } } }));
        await p.store.saveAll([...p.saves, ...marks], undefined, p.remove, undefined, { keepFiles: true });
        const still = new Set(p.store.all().flatMap((e) => filesNamed(p.store, e.id)).map((f) => lower(f.file)));
        await p.store.removeFiles([...new Map(files.map((f) => [lower(f.file), f] as const)).values()].filter((f) => !still.has(lower(f.file))));
        say?.(i + 1, ordered.length);
      }
    }
  };
}

/** The files an entry holds: its own, a medium's of a knowledge base, those of a trash entry. */
function filesNamed(store: LibraryStore, id: string): readonly MediaRef[] {
  const e = store.own(id);
  if (e === undefined) return [];
  if (e.kind === TRASH_KIND) return readTrash(e)?.files ?? [];
  const file = e.kind === 'media' ? e.data.file : undefined;
  return [...store.filesOf(id), ...(typeof record(file).file === 'string' ? [file as MediaRef] : [])];
}
