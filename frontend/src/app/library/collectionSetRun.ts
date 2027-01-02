/**
 * 2026-12-26 — THE IMPORT OF A SET OF CIRCLES (order „Before the archive comes in"): the preview and the run are the same steps.
 *
 * <code>
 *   previewSet    every part is planned AND saved into a copy in memory (`TrialStore`), the widest circle first — so a later part finds
 *                 the names of the earlier ones, also when their collection does not exist yet: the links without a target, the counts
 *                 and the files are the ones the real run will meet. Nothing is sealed, sent or written.
 *   runSet        1. the collections that are missing, and what each belongs to
 *                 2. part by part: Library, knowledge base, Scriptorium, Liturgia — first every record that takes it back
 *                    (`collectionSetUndo.ts`), then the entries in one save, then file by file (uploaded and attached at once)
 *                 It stops where it breaks; the same set again finds what is there and goes on.
 *                 2027-01-02 — before the first write every part of the app it needs is loaded (`ready`); the copies for the assistant
 *                 wait for its end (`aiWait.ts`); `SetStopped` says what is saved and what is not.
 * </code>
 *
 * WHERE A FILE GOES: only to the circle whose document names it (`collectionSetFiles.ts`), each circle its own copy.
 * THE KNOWLEDGE BASE goes with Cogita's own planner: into a base without entries everything; into one that has them everything new and
 * every plain change — what has to be looked at there stays, and is said. `wholeWorld` never deletes here.
 * A PUBLIC AREA: what a visitor may not receive (`visitorSees.ts`) goes into the narrowest circle of the set that is not public.
 *
 * `scripts/app-set-import-check.mjs`.
 */

import { applyImport, type ImportPlan } from '../cogita/json';
import { defaultDecisions, importSession } from '../cogita/importReview';
import type { LayerMedia } from '../cogita/layers/layerChecks';
import { mediaNeeds, packageText, syncProblemText, withAttached, withSyncFiles } from '../cogita/layers/layersImport';
import { MemoryStore } from '../cogita/memoryBase';
import type { MediaDoc } from '../cogita/layers/layers';
import { CogitaLibrary, type Source } from '../cogita/store';
import { t } from '../core/i18n';
import { isObject } from '../core/jsonKit';
import { WorkspaceError } from '../core/session';
import { scriptoriumFormat } from '../scriptorium/format';
import { ScriptoriumLens } from '../scriptorium/lens';
import { attachStored, cleanPath, packageIds, preparePackage, withIds, type PackFile, type PackageReport } from '../scriptorium/sermons/package';
import { PackageStopped, runPackage } from '../scriptorium/sermons/pictures/packageRun';
import type { ScriptoriumImportPlan } from '../scriptorium/scriptoriumJson';
import { runScriptoriumImport } from '../scriptorium/work/workImport';
import { pinAdditions } from './additionImport';
import { beforeCopies } from './aiWait';
import { CIRCLE_KIND, statementData, statementEntry, statementOf } from './circles';
import { PART_KIND, widerOf, type CollectionSet, type SetPart, type SetPartDoc } from './collectionSet';
import { allotFiles, type OpenSet } from './collectionSetFiles';
import { expectReturns, SetJournal } from './collectionSetUndo';
import type { MissingLink } from './findName';
import type { HeldPart } from './heldAside';
import { saveImport } from './importSave';
import { planLibraryImport, type LibraryImportPlan } from './libraryJson';
import type { LibraryStore } from './libraryStore';
import { entitiesOf } from './liturgy/resources';
import { effectiveEntities } from './liturgy/defaults';
import { planLiturgyImport } from './liturgy/liturgyJson';
import { commitImport, entryIdFor } from './liturgy/persistence';
import { placedBase } from './namePlaces';
import { progressText } from './uploadRun';

const lower = (s: string): string => s.toLowerCase();

/** What the run needs of the app (the page gives it, the check gives stores in memory). */
export interface SetHost {
  /** The collection of this part in the circle's area, open and in step; `null`: there is none yet. */
  find(circle: string, part: SetPart): LibraryStore | null;
  /** Makes it (closed to visitors) and opens it. */
  create(circle: string, part: SetPart): Promise<LibraryStore>;
  /** Every collection this person reads, open — where a name may point. */
  around(): readonly Source[];
  isPublic(circle: string): boolean;
  /** One file of a knowledge base, sealed and sent. */
  uploadMedium(lib: CogitaLibrary, file: File, say: (done: number, total: number) => void): Promise<MediaDoc>;
  accentOf?(file: File): Promise<string>;
  /** Loads every part of the app the run is going to need: nothing is fetched for the first time once something was written. */
  ready?(): Promise<unknown>;
}

export interface SetInput { readonly set: CollectionSet; readonly docOf: (p: SetPartDoc) => unknown; readonly open: Pick<OpenSet, 'files' | 'texts' | 'take'> }

/* -- What the preview says ---------------------------------------------------------------------------------------------------------- */

export interface PartFiles {
  readonly count: number;
  readonly bytes: number;
  /** Already there. */
  readonly kept: number;
  /** Named and not among the chosen files: the path, and what names it. */
  readonly missing: readonly { readonly path: string; readonly title: string }[];
  readonly tooBig: readonly { readonly path: string; readonly size: number; readonly limit: number }[];
}
const NO_FILES: PartFiles = { count: 0, bytes: 0, kept: 0, missing: [], tooBig: [] };

export interface PartPreview {
  readonly part: SetPartDoc;
  /** The collection is made by this import. */
  readonly created: boolean;
  readonly lines: readonly string[];
  readonly warnings: readonly string[];
  readonly files: PartFiles;
  /** Nothing to save, nothing to upload. */
  readonly nothing: boolean;
  readonly error?: string;
}

export interface SetPreview {
  readonly parts: readonly PartPreview[];
  /** Every link of every part that finds no target (`MissingLinks.tsx`: one tick). */
  readonly missing: readonly MissingLink[];
  /** Files nobody names: listed, never uploaded. */
  readonly nobody: readonly string[];
  readonly failed: boolean;
  readonly nothing: boolean;
}

/* -- One part, planned --------------------------------------------------------------------------------------------------------------- */

/** How a planned part writes: with its files (the run), or only its entries (the trial). */
interface Hands { readonly say: (line: string) => void; readonly host: SetHost | null }

interface PartPlan {
  readonly lines: readonly string[];
  readonly warnings: readonly string[];
  readonly missing: readonly MissingLink[];
  readonly files: PartFiles;
  readonly nothing: boolean;
  /** What it is going to touch, per collection (its own, and the narrower one that takes what may not be public). */
  readonly touches: readonly { readonly store: LibraryStore; readonly ids: readonly string[] }[];
  readonly apply: (hands: Hands) => Promise<readonly string[]>;
}

interface World {
  readonly store: LibraryStore;
  readonly sources: readonly Source[];
  readonly isPublic: boolean;
  /** Where what may not be public goes. */
  readonly aside: LibraryStore | null;
  readonly files: readonly PackFile[];
  readonly texts: ReadonlyMap<string, string>;
  readonly take: (path: string) => Promise<File>;
}

const filesOfReport = (r: PackageReport): PartFiles => {
  const size = (path: string): number => r.files.find((f) => cleanPath(f.path) === path)?.size ?? 0;
  return {
    count: r.upload.length, bytes: r.upload.reduce((n, s) => n + size(s.path), 0), kept: r.kept.length,
    missing: r.missing.map((s) => ({ path: s.path, title: s.title })), tooBig: r.tooBig.map((s) => ({ path: s.path, size: s.size, limit: s.limit }))
  };
};

/** A Library or a Scriptorium: the entries in one save, then its files one by one — `packageRun.ts`, as in the package panel. */
function planEntries(p: SetPartDoc, doc: unknown, w: World): PartPlan | { error: string } {
  const { store } = w;
  const look = { get: (id: string) => store.own(id), byKey: (key: string) => store.ownByKey(key) };
  const idOf = packageIds(store.libraryId, doc);
  const prepared = preparePackage(pinAdditions(withIds(pinAdditions(doc, store), idOf), store), w.files, { look, texts: w.texts, strict: true });
  const ready = prepared.doc;
  const scriptorium = p.part === 'scriptorium';
  let format: ReturnType<typeof scriptoriumFormat> | null = null;
  if (scriptorium) {
    const lens = new ScriptoriumLens(store, false);
    lens.setSources(w.sources.filter((s) => s.kind !== 'writing' && s.store !== store));
    format = scriptoriumFormat(store, '', lens, w.isPublic, w.aside);
  }
  const plan = (d: unknown): LibraryImportPlan | { error: string } => (format === null ? planLibraryImport(d, placedBase(store)) : format.plan(d) as LibraryImportPlan | { error: string });
  const first = plan(ready);
  if ('error' in first) return first;
  const sp = first as ScriptoriumImportPlan & { readonly held?: HeldPart };
  const remove = sp.remove ?? [];
  const { report } = prepared;
  const attached = report.upload.flatMap((s) => { const e = attachStored(ready, s, { file: '', type: 'document' }, look); return e === null ? [] : [e.id]; });
  return {
    lines: first.lines, warnings: first.warnings, missing: first.missing ?? [], files: filesOfReport(report),
    nothing: first.drafts.length === 0 && remove.length === 0 && report.upload.length === 0 && sp.held === undefined,
    touches: [{ store, ids: [...first.drafts.map((d) => d.id), ...remove, ...attached] }, ...(sp.held === undefined ? [] : [{ store: sp.held.store, ids: sp.held.inputs.flatMap((i) => (i.id === undefined ? [] : [i.id])) }])],
    apply: async ({ say, host }) => {
      const save = async (planned: LibraryImportPlan): Promise<{ lines: string[]; warnings: string[] }> => {
        if (scriptorium) return runScriptoriumImport(store, planned as ScriptoriumImportPlan, say);
        const inputs = planned.drafts.map((d) => ({ id: d.id, kind: d.kind, ...(d.key === undefined ? {} : { key: d.key }), data: d.data }));
        const done = await saveImport(store, inputs, say, (n, total) => t('library.json.saving', { n, total }));
        return { lines: [], warnings: [...done.warnings, ...done.failed.map((f) => f.error)] };
      };
      if (host === null) { await save(first); return []; }
      /* The plan of the preview of this step is the one that is saved — its record names the ids it makes. */
      let planned: LibraryImportPlan | { error: string } | null = first;
      const result = await runPackage({
        store, doc: ready, source: doc, report, take: w.take, say, save,
        plan: (d) => { const now = planned ?? plan(d); planned = null; return now; },
        remove: (_library, file) => store.removeFiles([{ file, type: 'document' }]),
        ...(host.accentOf === undefined ? {} : { accentOf: host.accentOf })
      });
      return result.warnings.filter((x) => !first.warnings.includes(x));
    }
  };
}

/** A knowledge base, with Cogita's own planner. */
function planKnowledge(doc: unknown, w: World): PartPlan | { error: string } {
  if (!isObject(doc)) return { error: t('cogitaData.memory.notCourse') };
  const { store } = w;
  const lib = new CogitaLibrary(store, true);
  const declared = new Set(lib.settings().sources.map((s) => lower(s.id)));
  lib.setSources(w.sources.filter((s) => s.store !== store && declared.has(lower(s.store.libraryId))));
  const { wholeWorld, ...course } = doc;
  const synced = withSyncFiles(course, (path) => packageText(w.texts, path));
  const have = new Map(w.files.map((f) => [lower(cleanPath(f.path)), f] as const));
  const fileOf = (path: string): PackFile | undefined => (path === '' ? undefined : have.get(lower(cleanPath(path))));
  const media: LayerMedia = { get: (key) => (fileOf(key) === undefined ? undefined : 'ok') };
  const session = importSession(lib, synced.course, () => media);
  const planned = session.plan();
  if ('error' in planned) return planned;
  const changes = session.changes();
  /* A base without entries has nothing the owner would have to look at (a new one holds only the recommended levels). */
  const fresh = lib.entities().length === 0;
  const wanted = defaultDecisions(changes);
  const decided = session.decide(fresh ? { accepted: new Set(changes.map((c) => c.id)), edited: new Map() } : wanted);
  if ('error' in decided) return decided;
  if (decided.blocked.length > 0) return { error: decided.blocked.join('\n') };
  const plan: ImportPlan = decided.plan;
  const open = fresh ? 0 : wanted.open?.size ?? 0;
  const { needs } = withAttached(plan, planned.docs, (id) => lib.entry(id)?.data, fileOf);
  const missing = mediaNeeds(planned.docs, fileOf).filter((n) => n.file === null && n.path !== '');
  const ids = [...plan.kinds.map((k) => k.id), ...plan.entities.map((e) => e.id), ...plan.docs.map((d) => d.id), ...(plan.removals ?? []).map((r) => r.id)];
  const unnamed = (Array.isArray(course.entities) ? course.entities : []).filter((e) => isObject(e) && (typeof e.ref !== 'string' || !e.ref.includes('/'))).length;
  return {
    lines: plan.lines, missing: [],
    warnings: [
      ...(wholeWorld === true ? [t('collectionSet.knowledge.wholeWorld')] : []), ...(open > 0 ? [t('collectionSet.knowledge.open', { count: open })] : []),
      ...(unnamed > 0 && fresh ? [t('collectionSet.knowledge.unnamed', { count: unnamed })] : []), ...plan.warnings, ...decided.kept, ...synced.problems.map(syncProblemText)
    ],
    files: { count: needs.length, bytes: needs.reduce((n, x) => n + x.file.size, 0), kept: 0, missing: missing.map((m) => ({ path: m.path, title: m.name })), tooBig: [] },
    nothing: ids.length === 0 && needs.length === 0,
    touches: [{ store, ids: [...ids, ...needs.map((n) => n.id)] }],
    apply: async ({ say, host }) => {
      const warnings: string[] = [];
      if (ids.length > 0) warnings.push(...(await applyImport(lib, plan, (text) => say(text), [], media)).warnings.filter((x) => !plan.warnings.includes(x)));
      if (host === null) return warnings;
      const all = needs.reduce((n, x) => n + x.file.size, 0);
      let done = 0;
      const one = async (i: number, need: (typeof needs)[number]): Promise<void> => {
        const tell = (bytes: number) => say(progressText(i + 1, needs.length, done + bytes, all));
        tell(0);
        const up = await host.uploadMedium(lib, await w.take(need.file.path), tell);
        const had = lib.entry(need.id)?.data ?? {};
        try {
          await lib.saveBatch([{ sort: 'doc', kind: 'media', id: need.id, data: { ...had, file: up.file, mime: up.mime, ...(up.size === null ? {} : { size: up.size }), ...(up.duration === null ? {} : { duration: up.duration }) } }]);
        } catch (e) { if (up.file !== undefined) await store.removeFiles([up.file]); throw e; }
        done += need.file.size;
      };
      for (const [i, need] of needs.entries()) { try { await one(i, need); } catch (e) { throw new PackageStopped(true, i, e); } }
      return warnings;
    }
  };
}

async function planLiturgy(doc: unknown, w: World): Promise<PartPlan | { error: string }> {
  const { store } = w;
  const own = entitiesOf(store.all());
  const plan = planLiturgyImport(doc, effectiveEntities(own), own);
  if ('error' in plan) return plan;
  const touched = [...plan.create, ...plan.update.map((x) => x.after), ...plan.remove, ...plan.reset.map((x) => x.before)];
  const stored = new Map(store.all().map((e) => [String(e.data.id), e.id] as const));
  const ids = await Promise.all(touched.map(async (e) => stored.get(e.id) ?? await entryIdFor(store.libraryId, e.id)));
  return {
    lines: [t('collectionSet.ui.liturgyLine'), t('libraryData.import.counts', { created: plan.create.length, updated: plan.update.length, unchanged: 0 })], warnings: [], missing: [], files: NO_FILES,
    nothing: touched.length === 0, touches: [{ store, ids }],
    apply: async () => { await commitImport(store, doc, w.isPublic); return []; }
  };
}

const planPart = async (p: SetPartDoc, doc: unknown, w: World): Promise<PartPlan | { error: string }> => {
  try {
    return p.part === 'knowledge' ? planKnowledge(doc, w) : p.part === 'liturgy' ? await planLiturgy(doc, w) : planEntries(p, doc, w);
  } catch (e) { return { error: e instanceof Error ? e.message : String(e) }; }
};

/** The narrowest circle inside of `circle` that is not public and has this part. */
function asideFor(set: CollectionSet, circle: string, part: SetPart, isPublic: (circle: string) => boolean): string | null {
  const inside = [...set.circles].reverse().filter((c) => widerOf(set, c.id).has(circle) && !isPublic(c.id));
  return inside.find((c) => set.parts.some((p) => p.circle === c.id && p.part === part))?.id ?? null;
}

/* -- The trial ------------------------------------------------------------------------------------------------------------------------ */

/** A copy in memory that sees the other copies, and the collections beside them, as the real one would. */
export class TrialStore extends MemoryStore {
  constructor(libraryId: string, areaId: string, private readonly trialKind: string, private readonly beside: () => readonly Source[]) { super(libraryId, areaId, true); }

  override peers(): LibraryStore[] {
    if (this.trialKind !== 'books' && this.trialKind !== 'writing' && this.trialKind !== 'liturgy') return [];
    return this.beside().filter((s) => s.store !== this && (s.kind === 'books' || s.kind === 'liturgy' || (this.trialKind === 'writing' && s.kind === 'writing'))).map((s) => s.store);
  }

  override get(id: string): ReturnType<LibraryStore['get']> {
    const near = super.get(id);
    if (near !== undefined) return near;
    for (const s of this.beside()) if (s.kind === 'knowledge' && s.store !== this) { const there = s.store.own(id); if (there !== undefined) return there; }
    return undefined;
  }
}

const keyOf = (circle: string, part: SetPart): string => `${circle}\u0000${part}`;

export async function previewSet({ set, docOf, open }: SetInput, host: SetHost): Promise<SetPreview> {
  const allotted = allotFiles(set.parts.map((p) => ({ index: p.index, doc: docOf(p) })), open.files);
  const real = host.around();
  const trials = new Map<string, Source>();
  const replaced = new Set<LibraryStore>();
  const beside = (): readonly Source[] => [...trials.values(), ...real.filter((s) => !replaced.has(s.store))];
  const created = new Set<string>();
  for (const p of set.parts) {
    const kind = PART_KIND[p.part] as Source['kind'];
    const had = host.find(p.circle, p.part);
    const trial = new TrialStore(had?.libraryId ?? `trial-${p.circle}-${p.part}`, had?.areaId ?? p.circle, kind, beside);
    if (had === null) created.add(keyOf(p.circle, p.part));
    else { replaced.add(had); trial.adopt(had.all()); }
    const name = set.circles.find((c) => c.id === p.circle)?.name ?? p.circle;
    trials.set(keyOf(p.circle, p.part), { store: trial, kind, name });
  }
  const storeAt = (circle: string | null, part: SetPart): LibraryStore | null => (circle === null ? null : trials.get(keyOf(circle, part))?.store ?? null);
  const parts: PartPreview[] = [];
  const missing: MissingLink[] = [];
  for (const p of set.parts) {
    const isNew = created.has(keyOf(p.circle, p.part));
    const isPublic = host.isPublic(p.circle);
    const store = storeAt(p.circle, p.part)!;
    const said = (error: string): PartPreview => ({ part: p, created: isNew, lines: [], warnings: [], files: NO_FILES, nothing: false, error });
    if (isNew && isPublic && p.part === 'knowledge') { parts.push(said(t('collectionSet.knowledge.publicArea'))); continue; }
    const planned = await planPart(p, docOf(p), { store, sources: beside(), isPublic, aside: storeAt(asideFor(set, p.circle, p.part, host.isPublic), p.part), files: allotted.of.get(p.index) ?? [], texts: open.texts, take: open.take });
    if ('error' in planned) { parts.push(said(planned.error)); continue; }
    try { if (!planned.nothing) await planned.apply({ say: () => undefined, host: null }); } catch (e) { parts.push(said(e instanceof Error ? e.message : String(e))); continue; }
    parts.push({ part: p, created: isNew, lines: planned.lines, warnings: planned.warnings, files: planned.files, nothing: planned.nothing });
    missing.push(...planned.missing);
  }
  return { parts, missing, nobody: allotted.nobody, failed: parts.some((x) => x.error !== undefined), nothing: parts.every((x) => x.nothing && !x.created) };
}

/* -- The run --------------------------------------------------------------------------------------------------------------------------- */

const linkPrint = (m: MissingLink): string => `${m.where}\u0000${m.ref}`;

/** Where the record of the whole set lies: the Scriptorium of the narrowest circle, else what that circle has. */
export function homePart(set: CollectionSet): SetPartDoc {
  for (const c of [...set.circles].reverse()) {
    const mine = set.parts.filter((p) => p.circle === c.id);
    const best = (['scriptorium', 'library', 'liturgy', 'knowledge'] as const).map((k) => mine.find((p) => p.part === k)).find((p) => p !== undefined);
    if (best !== undefined) return best;
  }
  return set.parts[0]!;
}

/** How far a run came, in words for people ("Everyone · Scriptorium"). */
export interface SetReached {
  readonly saved: readonly string[];
  /** Here the entries are saved, and files are still missing. */
  readonly half: string | null;
  readonly left: readonly string[];
}
/** The run stopped: what is saved stays, the same set again goes on. */
export class SetStopped extends Error {
  constructor(readonly cause: unknown, readonly reached: SetReached) { super(cause instanceof Error ? cause.message : String(cause)); }
}

/** `ticked`: the preview whose missing links the owner accepted — another link that finds no target stops the run before its part. */
export function runSet(input: SetInput, ticked: Pick<SetPreview, 'missing'>, host: SetHost, say: (line: string) => void): Promise<SetRun> {
  return beforeCopies(() => runParts(input, ticked, host, say));
}

export interface SetRun { readonly changed: boolean; readonly continued: boolean; readonly warnings: readonly string[] }

async function runParts({ set, docOf, open }: SetInput, ticked: Pick<SetPreview, 'missing'>, host: SetHost, say: (line: string) => void): Promise<SetRun> {
  const allotted = allotFiles(set.parts.map((p) => ({ index: p.index, doc: docOf(p) })), open.files);
  const accepted = new Set(ticked.missing.map(linkPrint));
  const nameOf = (circle: string): string => set.circles.find((c) => c.id === circle)?.name ?? circle;
  const stores = new Map<string, LibraryStore>();
  const warnings: string[] = [];
  const headOf = (p: SetPartDoc): string => `${nameOf(p.circle)} · ${t(`collectionSet.part.${p.part}`)}`;
  let through = 0;
  try {
    await host.ready?.();
    for (const p of set.parts) {
      let store = host.find(p.circle, p.part);
      if (store === null) {
        if (p.part === 'knowledge' && host.isPublic(p.circle)) throw new WorkspaceError(t('collectionSet.knowledge.publicArea'));
        say(t('collectionSet.ui.creating', { name: nameOf(p.circle) }));
        store = await host.create(p.circle, p.part);
      }
      stores.set(keyOf(p.circle, p.part), store);
    }
    expectReturns([...stores.values()]);
    const home = homePart(set);
    const journal = new SetJournal(stores.get(keyOf(home.circle, home.part))!, set.name);

    /* What each collection belongs to: the collections of the same part in the wider circles. */
    for (const p of set.parts) {
      const store = stores.get(keyOf(p.circle, p.part))!;
      const belongs = set.circles.find((c) => c.id === p.circle)?.belongsTo ?? [];
      const wider = belongs.flatMap((c) => { const s = stores.get(keyOf(c, p.part)) ?? host.find(c, p.part); return s === null || s === undefined ? [] : [s.libraryId]; });
      const had = statementOf(store)?.wider ?? [];
      /* Another wider one, said by hand in the meantime, stays. */
      const want = statementData([...had, ...wider]);
      if (wider.length === 0 || JSON.stringify([...had].sort()) === JSON.stringify(want.wider)) continue;
      const entry = statementEntry(store);
      const step = await journal.open(store, entry === undefined ? [] : [entry.id]);
      await store.save({ ...(entry === undefined ? {} : { id: entry.id }), kind: CIRCLE_KIND, data: want });
      await step.close();
    }

    let changed = journal.wrote;
    for (const p of set.parts) {
      const store = stores.get(keyOf(p.circle, p.part))!;
      const head = headOf(p);
      say(head);
      const aside = asideFor(set, p.circle, p.part, host.isPublic);
      const planned = await planPart(p, docOf(p), { store, sources: host.around(), isPublic: host.isPublic(p.circle), aside: aside === null ? null : stores.get(keyOf(aside, p.part)) ?? null, files: allotted.of.get(p.index) ?? [], texts: open.texts, take: open.take });
      if ('error' in planned) throw new WorkspaceError([head, planned.error].join(': '));
      const lost = planned.missing.filter((m) => m.unchecked !== true && !accepted.has(linkPrint(m)));
      if (lost.length > 0) throw new WorkspaceError(t('collectionSet.ui.newMissing', { count: lost.length, list: lost.slice(0, 5).map((m) => m.ref).join(', ') }));
      if (planned.nothing) { through += 1; continue; }
      changed = true;
      const steps = [];
      for (const x of planned.touches) steps.push(await journal.open(x.store, x.ids));
      try {
        warnings.push(...(await planned.apply({ say: (line) => say(`${head} · ${line}`), host })).map((x) => `${head}: ${x}`));
      } finally {
        /* Also when it broke off: the record then says what really came in (without the network the planned one stays). */
        for (const step of steps) await step.close().catch(() => undefined);
      }
      through += 1;
    }
    await journal.finish();
    return { changed, continued: journal.continued, warnings };
  } catch (e) {
    const half = e instanceof PackageStopped && e.saved && set.parts[through] !== undefined ? headOf(set.parts[through]!) : null;
    throw new SetStopped(e instanceof PackageStopped ? e.cause : e, { saved: set.parts.slice(0, through).map(headOf), half, left: set.parts.slice(half === null ? through : through + 1).map(headOf) });
  }
}
