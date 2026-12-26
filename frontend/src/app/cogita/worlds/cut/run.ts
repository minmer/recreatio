/**
 * 2026-12-26 — THE PLAN CARRIED OUT (documentation/COGITA-WORLDS.md, 4d): cutting a world, or joining two again, against the service
 * (`POST /workspace/library/move-together`). What goes where says `plan.ts` / `join.ts`; here it is sealed IN THE BROWSER, sent, and gone on with
 * wherever it stopped. The service sees ids, kinds, versions and sealed text; never a name, a text or a key.
 *
 * <code>
 *   1 record   an `importlog` entry in the old base: what was asked for and the ids of everything new (state 'planned')
 *   2 seal     every changed and new entry, with the newest key of the area, in memory. Nobody sees anything yet
 *   3 make     the empty bases, with the ids of the record — right before the commit: for others they exist, empty, for these seconds only
 *   4 commit   all moves and changes in one transaction; it carries the record with the state 'moved'. All or nothing
 *   5 finish   what was written in the old base between the last look and the commit follows (`late.ts`) · the classes that learn with the old world get the new one, too · height maps · the copy for AI · the record says 'done'
 * </code>
 * STORED are only 'planned', 'moved' and 'done': what lies between is seen in the bases themselves. So it goes on from the record alone, on
 * another device, too: 'planned' → a new plan with the same ids (`replan`), 'moved' → `finish`. Everything may be done twice.
 *   · The answer to the commit is lost: the old base is read again; its record says whether it happened. Sent once more, the service refuses
 *     (`stale`): nothing can happen twice.
 *   · Somebody changed an entry since: `CutStopped('stale')`, nothing has moved; the screen shows the plan anew. So does a NEW entry the plan
 *     does not know (a remark of a learner, a question to a tower that goes): it would be left behind. Looked for right before the commit.
 *   · `giveUp`: only while nothing has moved. The record goes first, and with it every commit that is still on its way; then the empty bases.
 * The old base is never deleted: the answers given in it are read from there (`from.ts`).
 * Checked in a drive through the real service (26 December 2026: stopped after every step, on two devices, with lost answers); the plan and the
 * record in `scripts/app-worlds-cut-check.mjs`, the page in `scripts/app-worlds-cut-page-check.mjs`.
 */

import type { Ring } from '../../../core/keys';
import { WorkspaceError } from '../../../core/session';
import { createLibraryAs, deleteLibrary, loadLibraries, moveTogether, newest, openLibraries, sealEntry, type OpenLibrary, type PutEntryRow } from '../../../library/library';
import { cleanData, loadedStores, storeOf, type LibraryStore } from '../../../library/libraryStore';
import type { CogitaLibrary } from '../../store';
import { COMPUTED_KINDS } from '../../worldIndex';
import { lateOf } from './late';
import { planCut, planJoin, type CutChoice, type CutPlan, type JoinPlan, type NewIds, type RefusalCode } from './plan';
import { recordsOf, unfinished, type CutRecord } from './records';

export { recordsOf, unfinished, type CutRecord } from './records';

export type CutPlanned = CutPlan | JoinPlan;
/** What the person sees: where it is. */
export type RunStep = 'record' | 'seal' | 'make' | 'send' | 'finish';

export interface RunWith {
  readonly ring: Ring;
  /** The old world; joining: the one that will hold everything. Loaded whole, with its sources. */
  readonly lib: CogitaLibrary;
  /** Joining: the other one. */
  readonly other?: CogitaLibrary;
  readonly step?: (step: RunStep, done: number, total: number) => void;
  /** Asked with a plan that was made anew, before anything of it is done: it may throw (`goOn`). */
  readonly check?: (plan: CutPlanned) => Promise<void>;
}

/** A plan nobody may carry out. */
export class PlanRefused extends Error { constructor(readonly code: RefusalCode) { super(code); } }
/** Nothing has moved. `stale`: somebody changed something since the plan was made (`count` entries). `other`: another one is not finished yet. */
export class CutStopped extends Error { constructor(readonly why: 'stale' | 'other', readonly count = 0) { super(why); } }

/* -- What a plan needs to know of the world ------------------------------------------------------------------------------------------ */

async function rowsNow(ring: Ring): Promise<OpenLibrary[]> { return openLibraries(ring, (await loadLibraries()).libraries); }
const optionsOf = (rows: readonly OpenLibrary[], lib: CogitaLibrary) => {
  const row = rows.find((r) => r.libraryId === lib.libraryId);
  return {
    name: row?.name ?? '', mayWrite: (id: string) => rows.find((r) => r.libraryId === id)?.writes === true,
    /* An open world that was never confirmed as such: the service would refuse (`rule`). */
    settled: !(row?.areaPublic === true && row.areaRuleAt == null)
  };
};

/** The plan for a new cut, with everything the rows of the bases say. `commonName`: how the common base is called, in the language of the world. */
export async function planCutNow(w: RunWith, choice: CutChoice, commonName?: string, newIds?: NewIds): Promise<CutPlan> {
  return planCut(w.lib, choice, { ...optionsOf(await rowsNow(w.ring), w.lib), ...(commonName === undefined ? {} : { commonName }), ...(newIds === undefined ? {} : { newIds }) });
}
export async function planJoinNow(w: RunWith, newIds?: NewIds): Promise<JoinPlan> {
  const rows = await rowsNow(w.ring), other = w.other!;
  return planJoin(w.lib, other, { nameA: optionsOf(rows, w.lib).name, nameB: optionsOf(rows, other).name, mayWrite: optionsOf(rows, w.lib).mayWrite, ...(newIds === undefined ? {} : { newIds }) });
}
/** The plan of a record that waits, made anew: the same choice and the same ids. The day is that of now: the cut happens now. */
export async function replan(w: RunWith, r: CutRecord): Promise<CutPlanned> {
  await freshen([w.lib.store, ...(w.other === undefined ? [] : [w.other.store])]);
  const rows = await rowsNow(w.ring);
  if (r.what === 'join') return planJoin(w.lib, w.other!, { nameA: optionsOf(rows, w.lib).name, nameB: optionsOf(rows, w.other!).name, newIds: r.newIds, mayWrite: optionsOf(rows, w.lib).mayWrite });
  return planCut(w.lib, r.choice!, { ...optionsOf(rows, w.lib), newIds: r.newIds, ...(r.common === undefined ? {} : { commonName: r.common.name }) });
}

const freshen = async (stores: readonly LibraryStore[]): Promise<void> => { await Promise.all(stores.map((s) => s.sync())); };
const statusOf = (e: unknown): number => (e as { readonly status?: number } | null)?.status ?? 0;

/* -- Carrying out -------------------------------------------------------------------------------------------------------------------------- */

/** THE PLAN, CARRIED OUT. It comes back when everything is done; thrown, the record says where it stands. */
export async function carryOut(plan: CutPlanned, w: RunWith): Promise<void> {
  if (plan.refused.length > 0) throw new PlanRefused(plan.refused[0]!.code);
  const { store } = w.lib;
  const step = w.step ?? (() => undefined);
  /* The record may be there already (its answer was lost, another device wrote it). */
  await freshen([store]);
  const waiting = unfinished(w.lib);
  if (waiting !== null && waiting.id !== plan.record.id) throw new CutStopped('other');

  /* -- 1. The record -- */
  step('record', 0, 1);
  const had = store.own(plan.record.id) ?? (await store.saveAll([{ id: plan.record.id, kind: plan.record.kind, data: plan.record.data }]))[0]!;
  if (had.data.state !== 'planned') { await finish(w, recordsOf(w.lib).find((r) => r.id === plan.record.id)!); return; }

  /* -- 2. Sealed, here -- */
  const { epoch, key } = await newest(w.ring, store.areaId);
  const keys = new Map([w.lib, ...(w.other === undefined ? [] : [w.other])].flatMap((l) => [l.store, ...l.sourceList().map((s) => s.store)]).flatMap((s) => s.all().map((e) => [e.id, e.key] as const)));
  /* The youngest entry the plan knew: what is younger after the commit came in between (`late.ts`). */
  const seen = [store, ...(w.other === undefined ? [] : [w.other.store])].flatMap((s) => s.all()).reduce((at, e) => (Date.parse(e.createdAt) > Date.parse(at) ? e.createdAt : at), had.createdAt);
  const total = plan.parts.reduce((n, p) => n + p.save.length, 0);
  let done = 0;
  step('seal', 0, total);
  const parts: { libraryId: string; entries: PutEntryRow[]; remove: { entryId: string; version: number }[] }[] = [];
  for (const p of plan.parts) {
    const entries: PutEntryRow[] = [];
    for (let i = 0; i < p.save.length; i += 200) {
      entries.push(...await Promise.all(p.save.slice(i, i + 200).map(async (s): Promise<PutEntryRow> => {
        const name = s.key ?? keys.get(s.id);
        const sealed = await sealEntry(key, { v: 1, id: s.id, kind: s.kind, ...(name === undefined ? {} : { key: name }), data: cleanData(s.id === plan.record.id ? { ...s.data, seen } : s.data, s.kind) });
        return { entryId: s.id, kind: s.kind, epoch, sealed, version: s.id === plan.record.id ? had.version : s.version };
      })));
      done = Math.min(total, done + 200);
      step('seal', done, total);
    }
    const versions = new Map((p.library === store.libraryId ? store : w.other?.store)?.all().map((e) => [e.id, e.version] as const) ?? []);
    parts.push({ libraryId: p.library, entries, remove: p.remove.map((id) => ({ entryId: id, version: versions.get(id) ?? 0 })) });
  }

  /* -- 3. The empty bases: one that is there already is ours -- */
  step('make', 0, plan.newBases.length);
  for (const [i, b] of plan.newBases.entries()) {
    await createLibraryAs(w.ring, store.areaId, b.id, b.name, 'knowledge').catch((e: unknown) => { if (statusOf(e) !== 409) throw e; });
    step('make', i + 1, plan.newBases.length);
  }

  await freshen([store, ...(w.other === undefined ? [] : [w.other.store])]);
  const left = plan.what === 'cut' ? store.all().filter((e) => !plan.homes.has(e.id)) : w.other!.store.all().filter((e) => !plan.read.has(e.id));
  const unread = left.filter((e) => e.id !== plan.record.id && e.kind !== 'importlog' && e.kind !== 'worldmap' && !COMPUTED_KINDS.has(e.kind)).length;
  if (unread > 0) throw new CutStopped('stale', unread);

  /* -- 4. One commit -- */
  const send = () => moveTogether(plan.moves, parts, (n, of) => step('send', n, of + 1));
  step('send', 0, 1);
  try {
    /* The uploaded pieces live one hour: once more, if they are gone. */
    await send().catch((e: unknown) => { if (statusOf(e) !== 409 || (e as WorkspaceError).verdict !== null) throw e; return send(); });
  } catch (e) {
    await store.sync();
    const state = recordsOf(w.lib).find((r) => r.id === plan.record.id)?.state;
    if (state !== 'moved' && state !== 'done') {
      if (!(e instanceof WorkspaceError) || (e.verdict !== 'stale' && e.verdict !== 'conflict')) throw e;
      await freshen(loadedStores().filter((s) => s.areaId === store.areaId));
      const problems = (e.detail as { readonly problems?: unknown } | null)?.problems;
      throw new CutStopped('stale', Array.isArray(problems) ? problems.length : 0);
    }
  }
  await store.sync();
  await finish(w, recordsOf(w.lib).find((r) => r.id === plan.record.id)!);
}

/** GO ON WITH A RECORD: from the beginning with the same ids, or with what is left after the commit. */
export async function goOn(w: RunWith, r: CutRecord): Promise<void> {
  await freshen([w.lib.store]);
  const now = recordsOf(w.lib).find((x) => x.id === r.id);
  if (now === undefined) return;
  if (now.state !== 'planned') { await finish(w, now); return; }
  const plan = await replan(w, now);
  if (plan.refused.length === 0) await w.check?.(plan);
  await carryOut(plan, w);
}

/** What is left when everything has moved. Each piece may be done again. */
async function finish(w: RunWith, r: CutRecord): Promise<void> {
  const { ring, lib: { store } } = w;
  const step = w.step ?? (() => undefined);
  if (r.state === 'done') return;
  const area = store.areaId;
  const worlds = r.what === 'cut' ? [r.here!.id, r.there!.id] : [r.into!.id];
  const total = worlds.length + 4;
  let done = 0;
  const next = () => { done += 1; step('finish', done, total); };
  step('finish', 0, total);

  /* The list of bases and what the tab knew about them are of before. */
  const { basesOf, nearOf } = await import('../near');
  await basesOf({ ring }, true);
  const open = async (libraryId: string): Promise<LibraryStore> => { const s = storeOf(ring, { libraryId, areaId: area }); await s.sync(); return s; };
  next();

  await carryLate(w, r, open);
  next();

  /* Who learnt with the old world learns with the new one, too: his answers go where the class reads them (`classes.ts` classOfBase). */
  const { forgetClasses, myClasses } = await import('../../classes/classes');
  const { baseKey } = await import('../../../areas/courseBases');
  const { saveImportKeys } = await import('../../../areas/profile');
  const was = r.what === 'cut' ? r.here!.id : r.gone!.id, also = r.what === 'cut' ? r.there!.id : r.into!.id;
  for (const c of await myClasses(true, was, true)) {
    if (!c.bases.some((b) => b.libraryId.toLowerCase() === also.toLowerCase())) await saveImportKeys(c.areaId, [{ kind: 'library', key: baseKey(also), refId: also, refText: null }]);
  }
  forgetClasses();
  next();

  /* What was computed of the old state: anew, and nothing of an empty base (others would look for its towers there). */
  const { rebuildIndex } = await import('../../worldIndexKeeper');
  for (const id of worlds) { await rebuildIndex(await open(id)); await nearOf({ me: { ring } }, id, true); next(); }
  if (r.what === 'join') {
    const left = await open(r.gone!.id);
    const old = left.all().filter((e) => COMPUTED_KINDS.has(e.kind)).map((e) => e.id);
    if (old.length > 0) await left.saveAll([], undefined, old);
    await nearOf({ me: { ring } }, r.gone!.id, true);
  }
  const { aiCollectionAdded } = await import('../../../aiAccess/aiAccess');
  if (r.what === 'cut') for (const b of [r.there!, ...(r.common === undefined ? [] : [r.common])]) aiCollectionAdded(ring, area, b.id);

  await store.sync();
  const last = store.own(r.id);
  if (last !== undefined && last.data.state !== 'done') await store.saveAll([{ id: r.id, kind: 'importlog', data: { ...last.data, state: 'done' } }]);
  next();
}

/** What was written in the old base between the last look and the commit goes where its towers are now. Again: there is nothing left. */
async function carryLate(w: RunWith, r: CutRecord, open: (libraryId: string) => Promise<LibraryStore>): Promise<void> {
  const from = r.what === 'cut' ? r.here!.id : r.gone!.id, to = r.what === 'cut' ? r.there!.id : r.into!.id;
  for (let round = 0; ; round += 1) {
    const old = await open(from), next = await open(to);
    const late = lateOf(r, old.all(), next.all(), { old: from, next: to });
    if (late.length === 0) return;
    const { epoch, key } = await newest(w.ring, old.areaId);
    const entries = await Promise.all(late.filter((x) => x.data !== x.entry.data).map(async ({ entry: e, data }): Promise<PutEntryRow> => ({
      entryId: e.id, kind: e.kind, epoch, sealed: await sealEntry(key, { v: 1, id: e.id, kind: e.kind, ...(e.key === undefined ? {} : { key: e.key }), data: cleanData(data, e.kind) }), version: e.version
    })));
    try {
      await moveTogether(late.map(({ entry: e }) => ({ entryId: e.id, from, to, version: e.version })), entries.length === 0 ? [] : [{ libraryId: to, entries, remove: [] }]);
      await freshen([old, next]);
      return;
    } catch (e) {
      /* Whoever wrote it writes on, or another device carries it, too: look again. */
      if (round >= 3 || !(e instanceof WorkspaceError) || (e.verdict !== 'stale' && e.verdict !== 'conflict')) throw e;
    }
  }
}

/** NOTHING OF IT AFTER ALL — only while nothing has moved (`false`: it has). */
export async function giveUp(w: Pick<RunWith, 'ring' | 'lib'>, r: CutRecord): Promise<boolean> {
  const { store } = w.lib;
  await store.sync();
  const now = recordsOf(w.lib).find((x) => x.id === r.id);
  if (now === undefined) return true;
  if (now.state !== 'planned') return false;
  /* With its version: a commit that came first makes this stale, and one that comes later finds no record. */
  try { await store.saveAll([], undefined, [r.id]); } catch (e) {
    if (e instanceof WorkspaceError && e.verdict === 'stale') return giveUp(w, r);
    throw e;
  }
  const mine = new Set([now.newIds.there, now.newIds.common].filter((id) => id !== '' && id !== store.libraryId));
  if (now.what === 'cut') for (const row of (await loadLibraries()).libraries) if (mine.has(row.libraryId) && row.entries === 0) await deleteLibrary(row.libraryId).catch(() => undefined);
  return true;
}
