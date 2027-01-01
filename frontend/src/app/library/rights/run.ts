/**
 * MANY SOURCES CONFIRMED AT ONCE (a run), and the way back. What a run writes: one record per source (and per part), the years of death a table brought for
 * people who had none, and a receipt with everything as it was. Taking it back restores exactly that; what somebody changed since stays, and is said.
 *
 * Nothing is moved and no id changes. The record of a thing lies where one already lies, otherwise in the library of the thing.
 *
 * Pure — `scripts/app-rights-check.mjs`.
 */

import { ids, str, type EntryData, type LibEntry } from '../libraryKinds';
import { RIGHTS_KIND } from './kind';
import { readRights, rightsId, usesOf, type RightsState, type SaidBy, type Use, USES } from './rights';

export interface Choice {
  readonly state: RightsState;
  readonly why: string;
  readonly by: SaidBy;
  readonly licence?: string;
  readonly from?: string;
  readonly for?: string;
  readonly until?: string;
  /** Without them: what the state allows by itself. */
  readonly uses?: readonly Use[];
}
export interface Target { readonly of: string; readonly item?: string; /** `null`: take the record away, nothing is said any more. */ readonly choice: Choice | null }

export type Placed = LibEntry & { readonly libraryId: string };
export interface Save { readonly id: string; readonly kind: string; readonly key?: string; readonly data: EntryData }
export interface Part { readonly save: Save[]; readonly remove: string[] }
/** As it was: `null`, there was nothing. */
interface Was { readonly library: string; readonly id: string; readonly was: EntryData | null }
export interface Undo { readonly records: readonly Was[]; readonly people: readonly { readonly library: string; readonly id: string; readonly was: string; readonly now: string }[] }

export interface RunPlan {
  readonly parts: ReadonlyMap<string, Part>;
  readonly records: number;
  readonly people: number;
  /** Things in a library where I may only read. */
  readonly closed: readonly string[];
}

const sameUses = (a: readonly Use[], b: readonly Use[]): boolean => USES.every((u) => a.includes(u) === b.includes(u));

/** The fields of a record. In a library everybody reads the name of whoever gave a permission is left out. */
export function recordOf(of: string, item: string | undefined, c: Choice, on: string, run: string, open: boolean): EntryData {
  const text = (key: string, v: string | undefined): EntryData => (v === undefined || v.trim() === '' ? {} : { [key]: v.trim() });
  return {
    of, ...text('item', item), state: c.state, ...text('why', c.why), ...text('licence', c.licence), ...(open ? {} : { ...text('from', c.from), ...text('for', c.for) }), ...text('until', c.until),
    ...(c.uses === undefined || sameUses(c.uses, usesOf(c.state)) ? {} : { uses: [...c.uses] }), by: c.by, on, run
  };
}

const MEANS = ['state', 'why', 'licence', 'from', 'for', 'until'] as const;
/** Does the record already say this? Then it stays as it is, with its day. */
const says = (had: EntryData, next: EntryData): boolean =>
  MEANS.every((k) => str(had, k) === str(next, k)) && JSON.stringify([...(readRights(had)?.uses ?? [])].sort()) === JSON.stringify([...(readRights(next)?.uses ?? [])].sort());

export function planRun(q: {
  readonly targets: readonly Target[];
  /** Everything open in this tab, with the library each lies in. */
  readonly entries: readonly Placed[];
  readonly died?: ReadonlyMap<string, number>;
  readonly writes: (library: string) => boolean;
  readonly open: (library: string) => boolean;
  /** Where the receipt lies. */
  readonly home: string;
  readonly run: string;
  readonly now: Date;
}): RunPlan {
  const at = new Map(q.entries.map((e) => [e.id.toLowerCase(), e])), parts = new Map<string, Part>(), on = q.now.toISOString().slice(0, 10);
  const part = (library: string): Part => { const had = parts.get(library); if (had !== undefined) return had; const made: Part = { save: [], remove: [] }; parts.set(library, made); return made; };
  const records: Was[] = [], people: Undo['people'][number][] = [], closed: string[] = [];
  for (const target of q.targets) {
    const id = rightsId(target.of, target.item ?? ''), had = at.get(id), library = had?.libraryId ?? at.get(target.of.toLowerCase())?.libraryId;
    if (library === undefined || !q.writes(library)) { closed.push(target.of); continue; }
    if (target.choice === null) {
      if (had === undefined) continue;
      part(library).remove.push(id);
    } else {
      const data = recordOf(target.of, target.item, target.choice, on, q.run, q.open(library));
      if (had !== undefined && says(had.data, data)) continue;
      part(library).save.push({ id, kind: RIGHTS_KIND, data });
    }
    records.push({ library, id, was: had?.data ?? null });
  }
  for (const [person, year] of q.died ?? []) {
    const e = at.get(person);
    /* Only a line that is empty is filled; what somebody wrote stays. */
    if (e === undefined || e.kind !== 'person' || str(e.data, 'years').trim() !== '' || !q.writes(e.libraryId)) continue;
    const now = `† ${year}`;
    part(e.libraryId).save.push({ id: e.id, kind: e.kind, ...(e.key === undefined ? {} : { key: e.key }), data: { ...e.data, years: now } });
    people.push({ library: e.libraryId, id: e.id, was: str(e.data, 'years'), now });
  }
  if (records.length + people.length > 0) part(q.home).save.push({ id: q.run, kind: RIGHTS_KIND, data: { run: q.run, on, undo: { records, people } satisfies Undo } });
  return { parts, records: records.length, people: people.length, closed };
}

/* -- The way back --------------------------------------------------------------------------------------------------------------- */

export interface Run { readonly id: string; readonly library: string; readonly on: string; readonly undo: Undo }

/** The runs that can be taken back, the newest first. */
export const runsIn = (entries: readonly (Placed & { readonly createdAt?: string })[]): Run[] => entries
  .filter((e) => e.kind === RIGHTS_KIND && typeof e.data.undo === 'object' && e.data.undo !== null)
  .sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? ''))
  .map((e) => { const u = e.data.undo as Partial<Undo>; return { id: e.id, library: e.libraryId, on: str(e.data, 'on'), undo: { records: Array.isArray(u.records) ? u.records : [], people: Array.isArray(u.people) ? u.people : [] } }; });

export interface UndoPlan { readonly parts: ReadonlyMap<string, Part>; readonly back: number; /** Changed since the run, or in a library where I may not write any more. */ readonly stays: number }

export function planUndo(run: Run, entries: readonly Placed[], writes: (library: string) => boolean): UndoPlan {
  const at = new Map(entries.map((e) => [e.id.toLowerCase(), e])), parts = new Map<string, Part>();
  const part = (library: string): Part => { const had = parts.get(library); if (had !== undefined) return had; const made: Part = { save: [], remove: [] }; parts.set(library, made); return made; };
  let back = 0, stays = 0;
  for (const r of run.undo.records) {
    const now = at.get(r.id.toLowerCase()), mine = now === undefined ? r.was !== null : str(now.data, 'run') === run.id;
    if (!mine || !writes(now?.libraryId ?? r.library)) { stays += 1; continue; }
    back += 1;
    if (r.was !== null) part(now?.libraryId ?? r.library).save.push({ id: r.id, kind: RIGHTS_KIND, data: r.was }); else part(now!.libraryId).remove.push(r.id);
  }
  for (const p of run.undo.people) {
    const now = at.get(p.id.toLowerCase());
    if (now === undefined || str(now.data, 'years') !== p.now || !writes(now.libraryId)) { stays += 1; continue; }
    const { years: _, ...rest } = now.data;
    back += 1;
    part(now.libraryId).save.push({ id: now.id, kind: now.kind, ...(now.key === undefined ? {} : { key: now.key }), data: p.was === '' ? rest : { ...rest, years: p.was } });
  }
  if (writes(run.library)) part(run.library).remove.push(run.id);
  return { parts, back, stays };
}

/**
 * The id of a record is computed from its thing, so a record that was taken back returns under the same id, and the service still remembers the removed one
 * and refuses. Its refusal names the version it holds. `holds`: is the entry here, now that the library was read again? If it is, somebody wrote it
 * meanwhile, and the refusal stands. `null`: at least one refusal has another reason, nothing is repeated.
 */
export function broughtBack(detail: unknown, saves: readonly { readonly id: string; readonly kind: string }[], holds: (id: string) => boolean): Map<string, number> | null {
  const problems = (detail as { problems?: unknown } | null)?.problems, out = new Map<string, number>();
  if (!Array.isArray(problems) || problems.length === 0) return null;
  for (const p of problems as { entryId?: unknown; version?: unknown }[]) {
    const mine = saves.find((s) => s.kind === RIGHTS_KIND && s.id.toLowerCase() === String(p?.entryId).toLowerCase());
    if (mine === undefined || typeof p.version !== 'number' || p.version < 1 || holds(mine.id)) return null;
    out.set(mine.id, p.version);
  }
  return out;
}

/** Everything as it will be after these parts: from this the marks are counted before anything is saved. */
export function after(entries: readonly Placed[], parts: ReadonlyMap<string, Part>): Placed[] {
  const at = new Map(entries.map((e) => [e.id.toLowerCase(), e]));
  for (const [libraryId, p] of parts) {
    for (const id of p.remove) at.delete(id.toLowerCase());
    for (const s of p.save) at.set(s.id.toLowerCase(), { ...(at.get(s.id.toLowerCase()) ?? {}), ...s, libraryId } as Placed);
  }
  return [...at.values()];
}

/* -- Where a text stands -------------------------------------------------------------------------------------------------------- */

/** Import notes and the trash keep older words; they are never a place somebody reads. */
const OWN_PAPERS: ReadonlySet<string> = new Set(['importlog', 'trash', 'proposal', RIGHTS_KIND]);

export interface Stands { readonly texts: readonly Placed[]; readonly quotes: readonly Placed[]; /** Import notes and the trash of these libraries may hold older words. */ readonly papers: number }
/** The texts and quotations of a source, in every library that is open. */
export function whereItStands(work: string, entries: readonly Placed[]): Stands {
  const id = work.toLowerCase(), of = (e: Placed): boolean => ids(e.data, 'work')[0]?.toLowerCase() === id;
  return {
    texts: entries.filter((e) => (e.kind === 'sourcetext' || e.kind === 'wording') && of(e)), quotes: entries.filter((e) => e.kind === 'quote' && of(e)),
    papers: entries.filter((e) => OWN_PAPERS.has(e.kind) && e.kind !== RIGHTS_KIND).length
  };
}
