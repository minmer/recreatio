/** THE PAGE "RIGHTS" AT WORK: what is open in this tab, what the service holds, and one save for records and marks together. */

import { newId } from '../../core/ids';
import { WorkspaceError } from '../../core/session';
import { libraryKindOf, openedLibraryRow } from '../library';
import { loadedStores, saveTogether, type LibraryStore, type PreparedSave } from '../libraryStore';
import { declared } from '../voices/consent';
import { voiceFilesOf } from '../voices/lines';
import { knownFrom, type Known } from './known';
import { FULL_KINDS, RIGHTS_KIND } from './kind';
import { goesFurther, markOf, marksToSend, NO_MARK, shifts, type Held, type Mark, type Shift } from './marks';
import { after, broughtBack, planRun, planUndo, type Part, type Placed, type Run, type RunPlan, type Target } from './run';
import { loadGuard, type GuardSaid } from './service';

/** The libraries of which this page speaks: sources and the Liturgia. Own texts and knowledge only point at them. */
export const keepsSources = (s: LibraryStore): boolean => { const row = openedLibraryRow(s.libraryId); return row !== undefined && ['books', 'liturgy'].includes(libraryKindOf(row)); };
export const mayWrite = (libraryId: string): boolean => openedLibraryRow(libraryId)?.writes === true;
export const openToAll = (libraryId: string): boolean => openedLibraryRow(libraryId)?.areaPublic === true;

export const everything = (): Placed[] => loadedStores().filter(keepsSources).flatMap((s) => s.all() as unknown as Placed[]);

/** What the service holds of one library, and the singers who agreed. */
export interface HeldThere { readonly store: LibraryStore; readonly guard: GuardSaid; readonly agreed: ReadonlySet<string> }
export async function askService(store: LibraryStore): Promise<HeldThere | null> {
  const guard = await loadGuard(store.libraryId);
  if (!guard.known) return null;
  return { store, guard, agreed: await declared(store.libraryId).catch(() => new Set<string>()) };
}

interface Files { readonly entry: string; readonly voice: boolean }
const filesIn = (store: LibraryStore): Map<string, Files> => {
  const out = new Map<string, Files>();
  for (const e of store.all()) {
    const files = store.filesOf(e.id);
    if (files.length === 0) continue;
    const voices = new Set(voiceFilesOf(e.kind, e.data));
    for (const f of files) out.set(f.file.toLowerCase(), { entry: e.id, voice: voices.has(f.file.toLowerCase()) });
  }
  return out;
};
export const filesOfEntry = (e: Placed): { file: string; voice: boolean }[] => {
  const store = loadedStores().find((s) => s.libraryId === e.libraryId);
  if (store === undefined) return [];
  const voices = new Set(voiceFilesOf(e.kind, e.data));
  return store.filesOf(e.id).map((f) => ({ file: f.file, voice: voices.has(f.file.toLowerCase()) }));
};

/**
 * What the service should hold for each thing of a library, as the records say. A whole text or a file that no entry names (a chapter whose table of contents
 * does not know it, a file left over) loses its mark: nobody can say any more why it was open, so a library that keeps rights holds it back.
 */
export function wantedIn(there: Pick<HeldThere, 'store' | 'guard'>, entries: readonly Placed[], known: Known): { readonly held: readonly Held[]; readonly wanted: (one: Held) => Mark } {
  const texts = new Map<string, string>(), files = filesIn(there.store), mine = new Set(there.guard.things.map((x) => (x.entryId ?? '').toLowerCase())), more: Held[] = [];
  for (const e of entries) {
    if (e.kind === 'sourcetext' && Array.isArray(e.data.parts)) for (const p of e.data.parts as { id?: unknown }[]) if (typeof p?.id === 'string') texts.set(p.id.toLowerCase(), e.id);
    /* The service lists whole texts and what has a mark; tables of contents and the records themselves are added here. */
    if (e.libraryId === there.store.libraryId && (e.kind === 'sourcetext' || e.kind === RIGHTS_KIND) && !mine.has(e.id.toLowerCase()) && there.store.own(e.id) !== undefined)
      more.push({ entryId: e.id, kind: e.kind, said: null, until: null, assistant: null, reach: 4 });
  }
  const now = (one: Held): Mark => ({ reach: one.said as Mark['reach'], until: one.until, assistant: one.assistant });
  const wanted = (one: Held): Mark => {
    if (one.fileId != null) { const at = files.get(one.fileId.toLowerCase()); return at === undefined ? NO_MARK : markOf(known.file(at.entry, one.fileId, at.voice)); }
    const id = one.entryId!;
    if (one.kind === RIGHTS_KIND) return { reach: 1, until: null, assistant: false };
    if (one.kind === 'sourcepart') { const text = texts.get(id.toLowerCase()); return text === undefined ? NO_MARK : { ...markOf(known.part(text, id)), assistant: null }; }
    if (one.kind === 'sourcetext') {
      const parts = [...texts].filter(([, text]) => text === id).map(([p]) => p), rights = known.whole(id, parts);
      return rights === null ? NO_MARK : { reach: null, until: null, assistant: rights.uses.has('assistant') };
    }
    return FULL_KINDS.has(one.kind) ? markOf(known.of(id)) : now(one);
  };
  return { held: [...there.guard.things, ...more], wanted };
}

export const knownOf = (entries: readonly Placed[], agreed?: ReadonlySet<string>): Known => knownFrom({ entries, ...(agreed === undefined ? {} : { agreed }) });

/** What the records let go further than the members and the service does not yet: it waits for whoever leads the group. */
export function waiting(there: HeldThere, entries: readonly Placed[]): Shift[] {
  const { held, wanted } = wantedIn(there, entries, knownOf(entries, there.agreed));
  return held.flatMap((one) => { const mark = wanted(one); return goesFurther(one, mark) ? [{ one, from: one.reach, to: mark.reach! }] : []; });
}
const nameOf = (one: Pick<Held, 'entryId' | 'fileId'>): string => (one.entryId ?? one.fileId ?? '').toLowerCase();
const namesOf = (list: readonly Shift[]): ReadonlySet<string> => new Set(list.map((s) => nameOf(s.one)));

/**
 * What would go further or less far in this library, if these were its entries. `keeps`: as if it kept rights (or as it does). What waits already does not
 * go along with something else; and whoever does not lead opens nothing further than to the members.
 */
export function moved(there: HeldThere, entries: readonly Placed[], keeps = there.guard.keeps, waits: ReadonlySet<string> = keeps && there.guard.keeps ? namesOf(waiting(there, everything())) : new Set()): Shift[] {
  const { held, wanted } = wantedIn(there, entries, knownOf(entries, there.agreed));
  const now = (one: Held): Mark => { const mark = wanted(one); return !there.guard.leads && goesFurther(one, mark) ? { ...mark, reach: one.reach > 1 ? one.reach as Mark['reach'] : 1 } : mark; };
  return shifts(held.filter((h) => h.kind !== RIGHTS_KIND && h.kind !== 'sourcetext' && !waits.has(nameOf(h))), now, (k) => FULL_KINDS.has(k), keeps);
}
/** How many marks do not say what the records say (a text that came in another way, a singer who agreed later), besides what waits. */
export function behind(there: HeldThere, entries: readonly Placed[]): number {
  const { held, wanted } = wantedIn(there, entries, knownOf(entries, there.agreed));
  return marksToSend(held.filter((one) => !goesFurther(one, wanted(one))), wanted).length;
}

export interface Prepared { readonly plan: RunPlan; readonly after: readonly Placed[] }
export function prepareRun(home: string, targets: readonly Target[], died: ReadonlyMap<string, number>): Prepared {
  const entries = everything();
  const plan = planRun({ targets, entries, died, writes: mayWrite, open: openToAll, home, run: newId(), now: new Date() });
  return { plan, after: after(entries, plan.parts) };
}

/**
 * Records and marks in ONE transaction, over every library they touch: the libraries of the records, and each writable library that holds a text of one of
 * these sources. The service is asked again right before, so nothing is counted from an old answer.
 */
async function send(parts: ReadonlyMap<string, Part>, through = false): Promise<void> {
  try { await sendOnce(parts, through); } catch (e) {
    if (!(e instanceof WorkspaceError) || e.verdict !== 'stale') throw e;
    const stores = loadedStores().filter((s) => parts.has(s.libraryId));
    /* Read again first, and not silently: without it a record of somebody else would look like a removed one. */
    await Promise.all(stores.map((s) => s.sync()));
    const back = broughtBack(e.detail, [...parts.values()].flatMap((p) => p.save), (id) => stores.some((s) => s.own(id) !== undefined));
    if (back === null) throw e;
    for (const s of stores) s.expectReturn(new Map([...back].filter(([id]) => parts.get(s.libraryId)!.save.some((x) => x.id === id))));
    await sendOnce(parts, through);
  }
}
/** `through`: also what waits for whoever leads. Otherwise it goes on waiting, whatever else is saved. */
async function sendOnce(parts: ReadonlyMap<string, Part>, through: boolean): Promise<void> {
  const stores = loadedStores().filter((s) => keepsSources(s) && mayWrite(s.libraryId));
  for (const id of parts.keys()) if (!stores.some((s) => s.libraryId === id)) throw new Error('library not open');
  const was = everything(), all = after(was, parts), ready: PreparedSave[] = [];
  for (const store of stores) {
    const part = parts.get(store.libraryId), there = await askService(store);
    if (there === null) throw new Error('service without marks');
    const { held, wanted } = wantedIn(there, all, knownOf(all, there.agreed)), gone = new Set((part?.remove ?? []).map((x) => x.toLowerCase())), waits = through ? new Set<string>() : namesOf(waiting(there, was));
    const reach = marksToSend(held.filter((h) => !gone.has((h.entryId ?? '').toLowerCase()) && !(waits.has(nameOf(h)) && goesFurther(h, wanted(h)))), wanted);
    /* New records are not in the list of the service yet. */
    for (const s of part?.save ?? []) if (s.kind === RIGHTS_KIND && store.own(s.id) === undefined) reach.push({ entryId: s.id, reach: 1, until: null, assistant: false });
    if (part === undefined && reach.length === 0) continue;
    ready.push(await store.prepareSave(part?.save ?? [], part?.remove ?? [], undefined, { reach }));
  }
  await saveTogether(ready);
}

export const runIt = (p: Prepared): Promise<void> => send(p.plan.parts);
export const undoIt = async (run: Run): Promise<{ back: number; stays: number }> => { const plan = planUndo(run, everything(), mayWrite); await send(plan.parts); return plan; };
/** Only the marks: the records are right, the service does not know it yet. */
export const catchUp = (): Promise<void> => send(new Map());
/** The same, and what waited goes out: only whoever leads the group. */
export const letThrough = (): Promise<void> => send(new Map(), true);
