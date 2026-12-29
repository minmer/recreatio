/**
 * TRANSFER INTO ORBIS — THE REAL STEP AND ITS WAY BACK. A new layer is made and filled in ONE transaction: until its world entry is there nobody
 * sees anything of it, and whatever stops before that is taken away again. The earlier world is only read.
 *
 * Where an old thing stands now is kept with the layer: an entry `orbis-origin` that names the earlier collection by its id (never by its name)
 * and a sealed file with the way from every old id to the new one.
 */

import { forgetOnLeaving } from '../../core/leaving';
import { newId } from '../../core/ids';
import { isObject, str } from '../../core/jsonKit';
import { t } from '../../core/i18n';
import type { Ring } from '../../core/keys';
import { copiesOf, wasCopy } from '../../core/copies';
import { whoNow } from '../../core/session';
import { putFileBytes } from '../../cogita/files';
import type { Holder } from '../../cogita/learn';
import { createLibraryAs, deleteLibrary, ORBIS_KIND, orbisRows } from '../../library/library';
import { partPath } from '../../routes';
import { newFile, type Change } from '../content/change';
import { ORIGIN_KIND, WORLD_KIND, type PackFile, type SkeletonFile, type Slide, type TowerContent } from '../content/content';
import { groupId, questionId, towerOf } from '../core/ids';
import type { LayerId, TowerId } from '../core/types';
import type { ImportError, ImportWarning } from '../import/findings';
import { accessTo, memberAccess } from '../store/access';
import { faultText, several } from '../store/faults';
import { AT_ONCE, readJson } from '../store/files';
import { layerFrom, myLayers, openLayer, type Layer, type RawEntry } from '../store/layer';
import { OrbisLearner } from '../store/learner';
import { Contents, openStack } from '../store/openStack';
import { commit } from '../store/save';
import { calmly } from './calm';
import type { Draft, Print, WantedPicture } from './map';
import { descendantsOf, originEntryOf, type Descendant, type OriginEntry } from './memory';
import { planBeside } from './planBeside';
import { stateFor } from './planDraft';
import type { EarlierPicture } from './read';

export { ORIGIN_KIND, originEntryOf, type OriginEntry };

/** Where the things of an earlier world stand in a layer. By old id. */
export interface Origin {
  readonly v: 1;
  /** The earlier collection. */
  readonly from: LayerId;
  readonly at: string;
  /** Only complete towers were taken along: a later comparison asks the same way. */
  readonly complete: boolean;
  /** Only what came along stands here, in every list: nothing about what stayed behind. */
  readonly towers: Readonly<Record<string, TowerId>>;
  readonly groups: Readonly<Record<string, string>>;
  readonly questions: Readonly<Record<string, string>>;
  /** `<tower id>/<number of the slide>` */
  readonly slides: Readonly<Record<string, readonly string[]>>;
  readonly refs: Readonly<Record<string, string>>;
  readonly prints: Readonly<Record<string, Print>>;
}
/** With the layer it was read from: it leads only there. */
export interface OriginRead extends Origin { readonly library: LayerId }

const same = (a: string, b: string): boolean => a.toLowerCase() === b.toLowerCase();

/* -- The trial ------------------------------------------------------------------------------------------------------- */

export interface Trial { readonly errors: readonly ImportError[]; readonly warnings: readonly ImportWarning[] }

/** What the import would say to the draft. Writes nothing and asks nobody. */
export async function trial(draft: Draft): Promise<Trial> {
  const planned = await planBeside({ ...draft, library: 'new', worldId: 'world' });
  /* The pictures come along by themselves. */
  return { errors: planned.errors, warnings: planned.warnings.filter((w) => w.code !== 'pictureMissing') };
}

/* -- Interrupted attempts ----------------------------------------------------------------------------------------------- */

/*
 * What is being made is noted on this device, per account, so that a later attempt can clear away what an interrupted one left. Another tab may
 * still be at work on it: one lock per earlier world (`navigator.locks`), held for the whole transfer. It goes with its tab, so whoever holds it
 * knows that a note is a leftover. Without locks only time tells: a note younger than `STALE_AFTER` is taken for a tab at work.
 */
const KEY = 'recreatio.orbis.transfer';
const STALE_AFTER = 10 * 60 * 1000;
interface Note { readonly library: LayerId; readonly at: number }
const noteKey = (): string => `${KEY}:${whoNow()?.accountId ?? copiesOf()?.accountId ?? ''}`;
const notes = (): Record<string, Note> => {
  try {
    const v: unknown = JSON.parse(globalThis.localStorage?.getItem(noteKey()) ?? '{}');
    return isObject(v) ? Object.fromEntries(Object.entries(v).flatMap(([k, n]) => (isObject(n) && str(n.library) !== '' ? [[k, { library: str(n.library), at: Number(n.at) || 0 }]] : []))) : {};
  } catch { return {}; }
};
function note(from: LayerId, library: LayerId | null): void {
  const { [from]: _old, ...rest } = notes();
  try { globalThis.localStorage?.setItem(noteKey(), JSON.stringify(library === null ? rest : { ...rest, [from]: { library, at: Date.now() } })); } catch { /* A locked storage remembers nothing. */ }
}
const young = (n: Note): boolean => Date.now() - n.at < STALE_AFTER;
/** An attempt on this device that did not come to its end (yet). */
export const interrupted = (from: LayerId): LayerId | null => notes()[from]?.library ?? null;

const lockOf = (from: LayerId): string => `${KEY}:${from.toLowerCase()}`;
const locksNow = (): LockManager | undefined => (globalThis.navigator as Navigator | undefined)?.locks;
/** Only one tab at a time works on what comes out of this earlier world. `sure`: no other tab does. */
function alone<X>(from: LayerId, run: (sure: boolean) => Promise<X>, busy: () => X): Promise<X> {
  const locks = locksNow();
  return locks === undefined ? run(false) : locks.request(lockOf(from), { ifAvailable: true }, (lock) => (lock === null ? busy() : run(true))) as Promise<X>;
}
/** Is a transfer of this world going on in another tab, or did one stop on the way? */
export async function attemptOf(from: LayerId): Promise<'running' | 'left' | 'none'> {
  const locks = locksNow(), had = notes()[from];
  if (locks !== undefined && (await locks.query()).held?.some((l) => l.name === lockOf(from)) === true) return 'running';
  return had === undefined ? 'none' : locks === undefined && young(had) ? 'running' : 'left';
}

/**
 * DELETE A COLLECTION AS LONG AS NOTHING STANDS IN IT, looked up at the service right before. A transfer saves all its entries at once, so one
 * entry, readable or not, says that it is finished (or somebody else's): then it stays. Throws when nobody can say it now.
 */
async function removeEmpty(ring: Ring, library: LayerId): Promise<'gone' | 'holds'> {
  const access = await accessTo(ring, library);
  if (access === null) {
    if (wasCopy('/workspace/libraries')) throw new Error(t('orbisStore.save.offline'));
    return 'gone';
  }
  if ((await access.entries(null)).entries.some((e) => e.deletedAt === null)) return 'holds';
  await deleteLibrary(library).catch((e: unknown) => { if ((e as { status?: unknown }).status !== 404) throw e; });
  return 'gone';
}

/** Take away what an interrupted attempt left. `false`: another tab may be at work on it, so it stays. */
export const clearInterrupted = (ring: Ring, from: LayerId): Promise<boolean> => alone(from, (sure) => clearLeft(ring, from, sure), () => false);
async function clearLeft(ring: Ring, from: LayerId, sure: boolean): Promise<boolean> {
  const left = notes()[from];
  if (left === undefined) return true;
  if (!sure && young(left)) return false;
  await removeEmpty(ring, left.library);
  note(from, null);
  return true;
}

/* -- The real step --------------------------------------------------------------------------------------------------------- */

export interface TransferInput {
  readonly draft: Draft;
  readonly areaId: string;
  /** What the new collection is called. */
  readonly name: string;
  /** The bytes of a picture of the earlier world; `null`: they cannot be read. */
  readonly bytesOf: (picture: EarlierPicture) => Promise<Uint8Array | null>;
}
export type Transferred =
  | { readonly ok: true; readonly layer: Layer; readonly missing: readonly WantedPicture[] }
  /** `untouched`: certainly nothing is left. Otherwise nobody knows whether the last request arrived. */
  | { readonly ok: false; readonly message: string; readonly untouched: boolean; /** Certainly not saved, but its empty collection may still be there; the next attempt takes it away. */ readonly empty?: true; readonly errors: readonly ImportError[] };

type Picture = NonNullable<Slide['image']>;
const slidesIn = (tower: TowerContent): Slide[] => [...tower.slides, ...tower.entrances.flatMap((e) => e.slides), ...tower.bridges.flatMap((b) => b.slides)];
const pictured = (tower: TowerContent, of: (slide: Slide) => Slide): TowerContent => ({
  ...tower, slides: tower.slides.map(of), entrances: tower.entrances.map((e) => ({ ...e, slides: e.slides.map(of) })), bridges: tower.bridges.map((b) => ({ ...b, slides: b.slides.map(of) }))
});

const running = (): Transferred => ({ ok: false, message: t('orbisTransfer.fault.running'), untouched: true, errors: [] });
/** THE TRANSFER: a new layer in this area, everything or nothing. `progress`: pictures copied, of how many, and one more for the saving. */
export const transfer = (ring: Ring, input: TransferInput, progress: (done: number, total: number) => void = () => undefined): Promise<Transferred> =>
  alone(input.draft.from, (sure) => transferAlone(ring, input, progress, sure), running);

async function transferAlone(ring: Ring, input: TransferInput, progress: (done: number, total: number) => void, sure: boolean): Promise<Transferred> {
  const { draft } = input;
  const library = newId(), worldId = newId();
  const planned = await planBeside({ ...draft, library, worldId });
  if (planned.change === null) return { ok: false, message: t('orbisTransfer.fault.errors'), untouched: true, errors: planned.errors };
  if (!await clearLeft(ring, draft.from, sure)) return running();

  note(draft.from, library);
  let unsure = false;
  try {
    await createLibraryAs(ring, input.areaId, library, input.name.trim() || draft.title || 'Orbis', ORBIS_KIND);
    const access = await accessTo(ring, library);
    if (access === null) throw new Error(t('orbisTransfer.fault.notThere'));

    /* The pictures, each file once. */
    const newest = await access.newest();
    const wanted = new Map(draft.pictures.map((p) => [p.picture.key, p.picture] as const));
    const total = wanted.size + 1;
    const copied = new Map<string, string>();
    let done = 0;
    /* A refused one stops the rest, but nothing is taken away while another is still on its way. */
    const trouble: unknown[] = [];
    progress(0, total);
    await several([...wanted.values()], AT_ONCE, async (p) => {
      if (trouble.length > 0) return;
      const bytes = await input.bytesOf(p).catch(() => null);
      if (bytes !== null && bytes.length > 0) { const id = newId(); try { await putFileBytes(library, newest, id, bytes); copied.set(p.key, id); } catch (e) { trouble.push(e); } }
      progress(done += 1, total);
      /* Still at work: for tabs that know it only by the time. */
      note(draft.from, library);
    });
    if (trouble.length > 0) throw trouble[0];

    const pause = calmly();
    const change = await withPictures(planned.change, draft, copied);
    const placed = await towersIn(change);
    await pause(0);
    const resolved = resolve(draft, placed);
    await pause(0);
    const raw = new Map<string, RawEntry>([[worldId, { id: worldId, kind: WORLD_KIND, version: 0, epoch: newest.epoch, data: stateFor({ ...draft, library, worldId }).own.world.data as unknown as Record<string, unknown> }]]);
    const start = layerFrom({ access, name: input.name, offline: false, now: '', raw, files: new Map(), rowFaults: [] });
    if (start === null) throw new Error(t('orbisTransfer.fault.notThere'));
    const whole = withOrigin({ ...change, what: t('orbisTransfer.what', { name: draft.title }) }, resolved, 1);
    await pause(0);
    const saved = await commit(start, whole);
    if (!saved.ok) { unsure = saved.why === 'unsure'; throw new Error(saved.message); }
    note(draft.from, null);
    progress(total, total);
    return { ok: true, layer: saved.layer, missing: draft.pictures.filter((p) => !copied.has(p.picture.key)) };
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    if (unsure) return { ok: false, message, untouched: false, errors: [] };
    /* Not gone now: the note stays, and the next attempt takes it away. */
    const now = await removeEmpty(ring, library).catch(() => null);
    if (now !== null) note(draft.from, null);
    return { ok: false, message, untouched: now === 'gone', ...(now === null ? { empty: true as const } : {}), errors: [] };
  }
}

interface Placed { readonly name: string; readonly content: TowerContent }
const contentFiles = async (change: Change): Promise<{ packs: [string, PackFile][]; names: Map<TowerId, string> }> => {
  const packs: [string, PackFile][] = [], names = new Map<TowerId, string>(), pause = calmly();
  for (const [name, text] of change.files ?? []) {
    await pause(0);
    const file = JSON.parse(text) as Partial<PackFile> & Partial<SkeletonFile>;
    if (Array.isArray(file.towers)) packs.push([name, file as PackFile]);
    else if (isObject(file.regions)) for (const rows of Object.values(file.regions as SkeletonFile['regions'])) for (const row of rows) names.set(row.id, row.name);
  }
  return { packs, names };
};
async function towersIn(change: Change): Promise<Placed[]> {
  const { packs, names } = await contentFiles(change);
  return packs.flatMap(([, pack]) => pack.towers.map((content) => ({ name: names.get(content.id) ?? '', content })));
}

/** The planned content with the copied pictures on their slides. */
async function withPictures(change: Change, draft: Draft, copied: ReadonlyMap<string, string>): Promise<Change> {
  const at = new Map(draft.pictures.flatMap((p): [string, Picture][] => { const file = copied.get(p.picture.key); return file === undefined ? [] : [[`${p.tower}/${p.slide}`, { file, mime: p.picture.mime, alt: p.picture.alt }]]; }));
  if (at.size === 0) return change;
  const { packs, names } = await contentFiles(change);
  const files = new Map(change.files), pause = calmly();
  for (const [name, pack] of packs) {
    await pause(0);
    files.set(name, JSON.stringify({ ...pack, towers: pack.towers.map((one) => pictured(one, (s) => { const image = at.get(`${names.get(one.id) ?? ''}/${s.name}`); return image === undefined ? s : { ...s, image }; })) }));
  }
  return { ...change, files };
}

/** From names to lasting ids. What is not there (it was taken out by hand) has no new place. */
function resolve(draft: Draft, placed: readonly Placed[]): Origin {
  const by = new Map(placed.map((p) => [p.name, p.content] as const));
  const inner = (path: string): { tower: TowerContent; name: string } | null => { const cut = path.indexOf('/'), tower = by.get(path.slice(0, cut)); return tower === undefined ? null : { tower, name: path.slice(cut + 1) }; };
  const each = <X>(of: Readonly<Record<string, X>>, to: (x: X) => string | readonly string[] | null): Record<string, never> => Object.fromEntries(Object.entries(of).flatMap(([id, x]) => { const got = to(x); return got === null || got.length === 0 ? [] : [[id, got]]; })) as Record<string, never>;
  const { mapping } = draft;
  const towers: Record<string, string> = each(mapping.towers, (name) => by.get(name)?.id ?? null);
  const questions: Record<string, string> = each(mapping.questions, (path) => { const at = inner(path), q = at?.tower.questions.find((x) => x.name === at.name); return q === undefined ? null : questionId(at!.tower.id, q.n); });
  const came = (id: string): boolean => towers[id] !== undefined || questions[id] !== undefined;
  return {
    v: 1, from: draft.from, at: new Date().toISOString(), complete: draft.complete, towers, questions,
    refs: Object.fromEntries(Object.entries(draft.refs).filter(([, id]) => came(id))), prints: Object.fromEntries(Object.entries(draft.prints).filter(([id]) => came(id))),
    groups: each(mapping.groups, (path) => { const at = inner(path), g = at?.tower.groups.find((x) => x.name === at.name); return g === undefined ? null : groupId(at!.tower.id, g.n); }),
    slides: each(mapping.slides, (paths) => paths.flatMap((path) => { const at = inner(path), s = at === null ? undefined : slidesIn(at.tower).find((x) => x.name === at.name); return s === undefined ? [] : [`${at!.tower.id}/${s.n}`]; }))
  };
}

const ORIGIN_FILE = 'origin';
const withOrigin = (change: Change, origin: Origin, state: number, connected = false): Change => {
  const entry: OriginEntry = { v: 1, from: origin.from, at: origin.at, state, ...(connected ? { connected: true as const } : {}), ...newFile(ORIGIN_FILE) };
  return { ...change, write: [...change.write, { kind: ORIGIN_KIND, data: entry }], files: new Map([...change.files ?? [], [ORIGIN_FILE, JSON.stringify(origin)]]) };
};

/* -- What came from where ------------------------------------------------------------------------------------------------------ */

const texts = (v: unknown): Record<string, string> => (isObject(v) ? Object.fromEntries(Object.entries(v).filter((x): x is [string, string] => typeof x[1] === 'string')) : {});
function readOriginFile(v: unknown): Origin | null {
  if (!isObject(v) || str(v.from) === '') return null;
  const lists = isObject(v.slides) ? Object.fromEntries(Object.entries(v.slides).map(([k, x]) => [k, Array.isArray(x) ? x.filter((y): y is string => typeof y === 'string') : []])) : {};
  const prints = isObject(v.prints) ? Object.fromEntries(Object.entries(v.prints).filter((x): x is [string, Record<string, unknown>] => isObject(x[1])).map(([k, x]): [string, Print] => [k, { kind: x.kind === 'tower' ? 'tower' : 'question', name: str(x.name), sign: str(x.sign) }])) : {};
  return { v: 1, from: str(v.from), at: str(v.at), complete: v.complete === true, towers: texts(v.towers), groups: texts(v.groups), questions: texts(v.questions), slides: lists, refs: texts(v.refs), prints };
}

/** The way from old to new of a layer that came out of an earlier world — `null`: it did not, or it cannot be read now. */
export async function originOf(layer: Layer): Promise<OriginRead | null> {
  const entry = originEntryOf(layer);
  if (entry === null) return null;
  const got = await readJson(layer.access, entry.data, readOriginFile, entry.epoch);
  return 'fault' in got || !same(got.value.from, entry.data.from) ? null : { ...got.value, library: layer.library };
}

/** Every layer this person can read that came out of this earlier world, the newest first. */
export async function transfersOf(ring: Ring, from: LayerId): Promise<Layer[]> {
  await myLayers(ring);
  const opened = await several(await descendantsOf(ring, orbisRows(), from), AT_ONCE, (one) => openIndex(ring, one.library));
  return opened.flatMap((o) => ('fault' in o || originEntryOf(o.layer) === null ? [] : [o.layer]));
}
/** By the row of the last list, which is not asked for again. */
const openIndex = (ring: Ring, library: LayerId): ReturnType<typeof openLayer> => {
  const row = orbisRows().find((r) => same(r.libraryId, library));
  return openLayer(ring, library, { index: true, ...(row === undefined ? {} : { access: memberAccess(ring, row) }) });
};

export interface NewPlace { readonly kind: 'tower' | 'question' | 'slide'; readonly library: LayerId; readonly tower: TowerId; readonly question?: string; readonly address: string }
/** WHERE AN OLD TOWER, QUESTION OR SLIDE STANDS NOW. `old`: its id, or its lasting name with or without `@`. `null`: it did not come along, or
    the way leads into another layer than the one it was read from. */
export function movedTo(origin: OriginRead, old: string): NewPlace | null {
  const id = origin.refs[old.replace(/^@/, '')] ?? old;
  const question = origin.questions[id];
  const slide = origin.slides[id]?.[0];
  const tower = origin.towers[id] ?? (question !== undefined ? towerOf(question) : slide?.slice(0, slide.lastIndexOf('/')));
  if (tower === undefined) return null;
  const library = tower.slice(0, tower.lastIndexOf(':'));
  if (!same(library, origin.library) || (question !== undefined && towerOf(question) !== tower)) return null;
  return { kind: origin.towers[id] !== undefined ? 'tower' : question !== undefined ? 'question' : 'slide', library, tower, ...(question === undefined ? {} : { question }), address: partPath('orbis', library, 'tower', tower) };
}

/** The ways from old to new this tab has read, per layer and version. */
const ways = new Map<LayerId, { readonly version: string; readonly origin: Promise<OriginRead | null> }>();
function wayOf(ring: Ring, one: Descendant): Promise<OriginRead | null> {
  const had = ways.get(one.library);
  if (had !== undefined && had.version === one.version) return had.origin;
  const origin = openIndex(ring, one.library).then((o) => ('fault' in o ? null : originOf(o.layer))).then((o) => (o === null ? null : { ...o, prints: {} })).catch(() => null);
  ways.set(one.library, { version: one.version, origin });
  void origin.then((o) => { if (o === null) ways.delete(one.library); });
  return origin;
}

export interface Place extends NewPlace { readonly world: Descendant }
/** THE NEW PLACES OF AN OLD ADDRESS in the worlds that came out of the earlier one. `parts`: the parts of the address; the last one that came along counts. */
export async function newPlacesOf(ring: Ring, worlds: readonly Descendant[], parts: readonly string[]): Promise<readonly Place[]> {
  const found = await several(worlds, AT_ONCE, async (world): Promise<Place | null> => {
    const origin = await wayOf(ring, world);
    for (let i = parts.length - 1; origin !== null && i >= 0; i -= 1) { const at = movedTo(origin, parts[i]!); if (at !== null) return { ...at, world }; }
    return null;
  });
  return found.filter((x): x is Place => x !== null);
}

/* -- A corrected draft that came in by the import page ------------------------------------------------------------------------------ */

/** Alike: more than half of the towers have the same name, seen from either side. */
const alike = (same: number, drafted: number, there: number): boolean => same * 2 > drafted && same * 2 > there;
const sharedWith = (draft: Draft, layer: Layer): { readonly same: number; readonly of: number; readonly alike: boolean } => {
  const names = new Set(Object.values(draft.mapping.towers)), there = [...layer.skeleton.values()].flat();
  const shared = there.filter((row) => names.has(row.name)).length;
  return { same: shared, of: there.length, alike: alike(shared, names.size, there.length) };
};
/** `same` of the `of` towers in it have the name of a tower of the draft. */
export interface Candidate { readonly layer: Layer; readonly same: number; readonly of: number }

/** Own worlds with the name of the draft that hold most of its towers and do not say yet where they came from. */
export async function candidatesFor(ring: Ring, draft: Draft): Promise<Candidate[]> {
  const rows = (await myLayers(ring)).filter((r) => r.writes);
  const opened = await several(rows, AT_ONCE, (row) => openLayer(ring, row.libraryId));
  return opened.flatMap((o) => {
    if ('fault' in o || o.layer.world.data.handle !== draft.handle || o.layer.world.data.base !== undefined || originEntryOf(o.layer) !== null) return [];
    const shared = sharedWith(draft, o.layer);
    return shared.alike ? [{ layer: o.layer, same: shared.same, of: shared.of }] : [];
  });
}

/** Connect such a world with the earlier one, by the names of the draft. */
export async function connect(ring: Ring, library: LayerId, draft: Draft): Promise<{ readonly ok: true; readonly layer: Layer } | { readonly ok: false; readonly message: string }> {
  const got = await openStack(ring, library);
  if ('fault' in got) return { ok: false, message: faultText(got.fault) };
  const { top } = got.stack;
  if (originEntryOf(top) !== null || !sharedWith(draft, top).alike) return { ok: false, message: t('orbisTransfer.fault.unlike') };
  const contents = new Contents(got.stack);
  const names = new Map([...top.skeleton.values()].flatMap((rows) => rows.map((r) => [r.id, r.name] as const)));
  const placed: Placed[] = [];
  for (const region of top.regions.keys()) {
    const { parts, faults } = await contents.packs(region);
    if (faults.length > 0) return { ok: false, message: faultText(faults[0]!) };
    for (const part of parts) for (const content of part.value.towers) placed.push({ name: names.get(content.id) ?? '', content });
  }
  const saved = await commit(top, withOrigin({ what: t('orbisTransfer.connected', { name: draft.title }), write: [] }, resolve(draft, placed), top.world.data.state + 1, true));
  return saved.ok ? { ok: true, layer: saved.layer } : { ok: false, message: saved.message };
}

/* -- The way back --------------------------------------------------------------------------------------------------------------------- */

export interface Losses {
  /** The world was changed since the transfer. */
  readonly changed: boolean;
  /** Own answers in it; `null`: they could not be counted now. */
  readonly answers: number | null;
  /** Worlds this person can read that lie on it: while there is one, it stays. */
  readonly above: readonly string[];
  /** Layers that could not be opened, so nobody knows whether they lie on it. */
  readonly unseen: number;
}

/** WHAT WOULD BE LOST if the layer went. Asks only. */
export async function lossesOf(ring: Ring, layer: Layer, holder: Holder | null): Promise<Losses> {
  const others = (await myLayers(ring)).filter((r) => !same(r.libraryId, layer.library));
  const opened = await several(others, AT_ONCE, (r) => openLayer(ring, r.libraryId, { index: true }));
  const above = opened.flatMap((o) => ('fault' in o || o.layer.world.data.base === undefined || !same(o.layer.world.data.base.library, layer.library) ? [] : [o.layer.name]));
  let answers: number | null = null;
  if (holder !== null) {
    const learner = new OrbisLearner(layer.library, [layer.library], holder);
    await learner.load().catch(() => undefined);
    answers = learner.whole ? learner.answers.size : null;
  }
  return {
    changed: layer.world.data.state !== (originEntryOf(layer)?.data.state ?? layer.world.data.state), answers, above,
    unseen: opened.filter((o) => 'fault' in o && o.fault.code !== 'noWorld').length
  };
}

/** Was this world there before, and only connected with the earlier one? */
export const onlyConnected = (layer: Layer): boolean => originEntryOf(layer)?.data.connected === true;

/**
 * TAKE THE TRANSFER BACK: the layer goes with everything in it. Refused as long as another world lies on it. The earlier world is not touched. A
 * world that was only connected stays as it is, and only the connection goes.
 */
export async function undo(ring: Ring, layer: Layer): Promise<{ readonly ok: true } | { readonly ok: false; readonly message: string }> {
  if (!layer.writes) return { ok: false, message: t('orbisTransfer.fault.readOnly') };
  /* As it is now, not as it was when the page was opened. */
  const now = await openLayer(ring, layer.library);
  if ('fault' in now) return { ok: false, message: faultText(now.fault) };
  const entry = originEntryOf(now.layer);
  if (entry === null) return { ok: false, message: t('orbisTransfer.fault.notThere') };
  if (entry.data.connected === true) {
    const saved = await commit(now.layer, { what: t('orbisTransfer.separated'), write: [], remove: [entry.id] });
    return saved.ok ? { ok: true } : { ok: false, message: saved.message };
  }
  const { above } = await lossesOf(ring, layer, null);
  if (above.length > 0) return { ok: false, message: t('orbisTransfer.fault.above', { names: above.join(', ') }) };
  try { await deleteLibrary(layer.library); return { ok: true }; } catch (e) { return { ok: false, message: e instanceof Error ? e.message : String(e) }; }
}

/* Leaving the account (core/leaving.ts). */
forgetOnLeaving(() => {
  ways.clear();
});
