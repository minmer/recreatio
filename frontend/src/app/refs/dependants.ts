/**
 * REFERENCES — WHO BUILDS ON THIS (2026-12-29, order sections 5 and 6): before something is deleted, moved or removed by an import, everything
 * the author can read is asked who points at it: entries of the Bibliotheca, the Lexicon, the Scriptorium and the Cantorium (`refsOf`, which
 * also sees what a layer adds to an entry), and Orbis: slides, what a tower rests on, shelves, and the layers above (`buildsOn`).
 *
 * `lookFor` works on what a `Readers` hands it, so it runs without a browser; `browser.ts` is the one of the app. What is open is asked
 * first, each collection reports as soon as it is done (`onUpdate`), and what cannot be read is named, never waited for. Nothing is stored.
 */

import type { FileRef, PackFile, RegionEntry, TowerContent, Words } from '../orbis/content/content';
import { layerOf, towerOf } from '../orbis/core/ids';
import { buildsOn, type Building } from '../orbis/world/uses';
import type { OpenLayer } from '../orbis/world/world';
import { refsOf, SKIP_KINDS } from '../library/refIndex';
import { crossNamesIn, joinedIds, nameBook, namesIn, readCross, readShelfRef, refsInWords, worldsNamed, type NamedEntry } from './names';
import type { Part } from './parts';

/** What is about to change. A plain list of ids is enough: an entry, or in Orbis a tower or a group. */
export interface Targets {
  readonly entries?: readonly string[];
  /** Whole collections: all their entries, and everything that names the collection itself. */
  readonly collections?: readonly string[];
  readonly regions?: readonly string[];
  readonly towers?: readonly string[];
  readonly groups?: readonly string[];
}
export function targetsOf(given: readonly string[] | Targets): Targets {
  if (!Array.isArray(given)) return given as Targets;
  const ids = given as readonly string[];
  return { entries: ids.filter((i) => !i.includes(':')), towers: ids.filter((i) => i.includes(':') && !i.includes('#')), groups: ids.filter((i) => i.includes('#')) };
}

/** One collection the author can read. */
export interface Collection { readonly library: string; readonly name: string; readonly part: Part; readonly open: boolean }
/** The entries of one collection (`LibraryStore` through `browser.ts`). */
export interface Shelf {
  readonly library: string;
  entries(): Iterable<NamedEntry>;
  ownByKey(key: string): { readonly id: string } | undefined;
  title(entry: NamedEntry): string;
  href(entry: NamedEntry): string;
}
/** One layer of Orbis: its index, its packs one by one. */
export interface LayerShelf {
  readonly layer: OpenLayer;
  pack(region: RegionEntry, file: FileRef): Promise<PackFile>;
  href(kind: 'tower' | 'region' | 'world', id: string): string;
}
export interface Readers {
  collections(): Promise<readonly Collection[]>;
  shelf(one: Collection): Promise<Shelf>;
  /** `whole`: with its towers by region (`skeleton`), for the layer a target lies in. */
  layer(one: Collection, whole: boolean): Promise<LayerShelf>;
  /** Gives the page a moment between two slices of work. */
  pause?(): Promise<void>;
}

export type Way =
  /** An entry points at it: a field, a text. */
  | 'entry'
  /** Something was added to it (a circle, a layer of a Lexicon). */
  | 'addition'
  /** The collection as a whole is used: as a source, as a shelf, as the base of a layer. */
  | 'source' | 'shelf' | 'layer'
  /** Orbis: a slide names it, a tower rests on it. */
  | 'slide' | 'rest'
  /** Orbis: what `buildsOn` finds. */
  | Building['kind'];
export interface Dependant {
  readonly part: Part;
  readonly library: string;
  readonly collection: string;
  readonly way: Way;
  /** The entry, tower, region or question that builds on it. */
  readonly id: string;
  /** Empty where it only stands in a layer beneath (an addition to a tower). */
  readonly title: string;
  readonly target: string;
  readonly place: string;
  readonly field: string;
  readonly href: string;
}
export type Why = 'offline' | 'locked' | 'failed';
export interface Unchecked { readonly library: string; readonly name: string; readonly part: Part; readonly why: Why }
export interface Dependants {
  readonly found: readonly Dependant[];
  /** Still looking in these; empty when done. */
  readonly looking: readonly Collection[];
  readonly unchecked: readonly Unchecked[];
  /** The list of collections itself could not be read: nobody can say what is missing. */
  readonly blind: boolean;
  readonly done: boolean;
}

/** Collections on their way at once. */
const AT_ONCE = 3;
const SLICE_MS = 8;
const low = (s: string): string => s.toLowerCase();
/** Thrown by readers: why a collection could not be read. */
export class CannotRead extends Error { constructor(readonly why: Why) { super(why); } }
const whyOf = (e: unknown): Why => (e instanceof CannotRead ? e.why : 'failed');

export const wordsIn = (w: Words | undefined, language = ''): string => (w === undefined ? '' : typeof w === 'string' ? w : w[language] ?? Object.values(w)[0] ?? '');
const allWords = (w: Words): string[] => (typeof w === 'string' ? [w] : Object.values(w));

/** The entries that are asked about, with every name something may use for them: `names` anywhere, `namesAt` by their collection. */
interface Asked {
  readonly ids: ReadonlySet<string>; readonly names: ReadonlyMap<string, string>; readonly namesAt: ReadonlyMap<string, ReadonlyMap<string, string>>;
  /** What their collections are called today. */
  readonly handles: ReadonlyMap<string, ReadonlySet<string>>; readonly whole: ReadonlySet<string>;
}

const ADDS = new Set(['of']);
/** The collections an entry names as a whole: what a base draws from, the worlds it knows, a circle, the base of a work. */
function collectionsIn(e: NamedEntry): ReadonlyMap<string, string> {
  const out = new Map<string, string>();
  for (const field of ['sources', 'worlds']) {
    const list = e.kind === 'settings' ? e.data[field] : undefined;
    if (Array.isArray(list)) for (const s of list as readonly { readonly id?: unknown }[]) if (typeof s?.id === 'string') out.set(s.id, field);
  }
  for (const r of refsOf(e, () => undefined)) if (!out.has(r.target)) out.set(r.target, r.field);
  return out;
}
/** What one collection says about the targets. */
async function inShelf(shelf: Shelf, one: Collection, asked: Asked, pause: () => Promise<void>): Promise<Dependant[]> {
  const out: Dependant[] = [];
  const at = (e: NamedEntry, way: Way, target: string, place = '', field = ''): Dependant =>
    ({ part: one.part, library: one.library, collection: one.name, way, id: e.id, title: shelf.title(e), target, place, field, href: shelf.href(e) });
  const resolve = (token: string): string | undefined => shelf.ownByKey(token)?.id ?? asked.names.get(low(token));
  /* "@@physics:…" means what THIS base calls "physics" (its settings); only a name it does not know is taken as what a base is called today. */
  const worlds = worldsNamed(shelf.entries(), one.library);
  const cross = (token: string): string | undefined => {
    const said = readCross(token);
    if (said === null) return undefined;
    for (const library of worlds.get(said.handle) ?? asked.handles.get(said.handle) ?? []) {
      const id = asked.namesAt.get(library)?.get(said.name);
      if (id !== undefined) return id;
    }
    return undefined;
  };
  const own = asked.whole.has(low(one.library));
  let since = Date.now();
  for (const e of shelf.entries()) {
    if (Date.now() - since > SLICE_MS) { await pause(); since = Date.now(); }
    if (own || asked.ids.has(low(e.id))) continue;
    if (asked.whole.size > 0) for (const [library, field] of collectionsIn(e)) if (asked.whole.has(low(library))) out.push(at(e, 'source', library, '', field));
    /* the note about an import names what it brought; nothing breaks in it */
    if (SKIP_KINDS.has(e.kind) || e.kind === 'importlog') continue;
    const seen = new Set<string>();
    for (const r of refsOf(e, resolve, cross)) {
      /* An id may be one the target had before it was joined with another entry. */
      const target = asked.names.get(low(r.target)) ?? r.target;
      if (!asked.ids.has(low(target)) || seen.has(`${target}|${r.locator}`)) continue;
      seen.add(`${target}|${r.locator}`).add(target);
      out.push(at(e, ADDS.has(r.field) ? 'addition' : 'entry', target, r.locator, r.field));
    }
    /* A name in another base counts wherever it stands, also where no reference is read (in a block of code). */
    for (const { token, field } of crossNamesIn(e.data)) {
      const target = cross(token);
      if (target === undefined || seen.has(target)) continue;
      seen.add(target);
      out.push(at(e, 'entry', target, '', field));
    }
  }
  return out;
}

/** What the slides and towers of one layer say about entries. `shelves`: the collections of the targets it can name, by shelf. */
function inPack(pack: PackFile, language: string, targetOf: (ref: string) => string | undefined, say: (way: Way, tower: TowerContent, target: string, place: string, language: string) => void): void {
  for (const tower of pack.towers) {
    for (const r of tower.rests ?? []) { const target = targetOf(r.on); if (target !== undefined) say('rest', tower, target, r.place ?? '', language); }
    const seen = new Set<string>();
    for (const slide of [...tower.slides, ...tower.entrances.flatMap((e) => e.slides), ...tower.bridges.flatMap((b) => b.slides)]) {
      for (const text of allWords(slide.text)) for (const { ref, place } of refsInWords(text)) {
        const target = targetOf(ref);
        if (target === undefined || seen.has(`${target}|${place}`)) continue;
        seen.add(`${target}|${place}`);
        say('slide', tower, target, place, language);
      }
    }
  }
}

/** Every shelf a layer can use: its own and those of the layers beneath it (`null`: one beneath could not be read). */
function shelvesOf(layer: OpenLayer, layers: ReadonlyMap<string, OpenLayer>): { readonly name: string; readonly library: string }[] {
  const out: { name: string; library: string }[] = [];
  const seen = new Set<string>();
  for (let at: OpenLayer | undefined = layer; at !== undefined && !seen.has(at.id); at = at.world.base === undefined ? undefined : layers.get(low(at.world.base.library))) {
    seen.add(at.id);
    for (const s of at.world.shelves) if (!out.some((x) => x.name === low(s.name))) out.push({ name: low(s.name), library: s.library });
  }
  return out;
}

export interface LookOptions {
  readonly onUpdate?: (now: Dependants) => void;
  readonly signal?: AbortSignal;
  /** Only what these parts say. */
  readonly parts?: readonly Part[];
}

/** Looks everywhere. Never throws and never hangs on one collection that cannot be read. */
export async function lookFor(given: readonly string[] | Targets, readers: Readers, options: LookOptions = {}): Promise<Dependants> {
  const targets = targetsOf(given);
  const pause = readers.pause ?? (() => new Promise<void>((done) => { setTimeout(done, 0); }));
  const found: Dependant[] = [];
  const unchecked: Unchecked[] = [];
  const stopped = (): boolean => options.signal?.aborted === true;
  let all: readonly Collection[];
  const asks = (c: Collection): boolean => options.parts === undefined || options.parts.includes(c.part);
  try { all = await readers.collections(); } catch { return tell([], true, true); }
  function tell(looking: readonly Collection[], done: boolean, blind = false): Dependants {
    const now: Dependants = { found: [...found], looking, unchecked: [...unchecked], blind, done };
    if (!stopped()) options.onUpdate?.(now);
    return now;
  }

  const waiting = new Map(all.filter(asks).map((c) => [c.library, c]));
  const over = (c: Collection, why?: Why): void => {
    waiting.delete(c.library);
    if (why !== undefined) unchecked.push({ library: c.library, name: c.name, part: c.part, why });
    tell([...waiting.values()], false);
  };
  tell([...waiting.values()], false);

  const wholeIds = new Set((targets.collections ?? []).map(low));
  const wanted = new Set((targets.entries ?? []).map(low));
  /* Open ones first: they answer at once. Those that hold the targets before all others, because names come from them. */
  const books = [...all].filter((c) => c.part !== 'orbis').sort((a, b) => Number(wholeIds.has(low(b.library))) - Number(wholeIds.has(low(a.library))) || Number(b.open) - Number(a.open));
  const read = new Map<string, Promise<Shelf>>();
  const shelf = (c: Collection): Promise<Shelf> => { const had = read.get(c.library) ?? readers.shelf(c); read.set(c.library, had); return had; };

  /* 1. Who are the targets? The names something may use for them stand in their own collection. */
  const homes = new Set<string>();
  const names = new Map<string, string>();
  const namesAt = new Map<string, ReadonlyMap<string, string>>();
  const handles = new Map<string, Set<string>>();
  const byName = new Map<string, (name: string) => string | undefined>();
  const learn = (from: Shelf): void => {
    const mine: NamedEntry[] = [];
    let handle = '';
    for (const e of from.entries()) {
      if (e.kind === 'settings' && typeof e.data.handle === 'string') handle = low(e.data.handle.trim());
      if (wholeIds.has(low(from.library)) || wanted.has(low(e.id))) mine.push(e);
    }
    if (mine.length === 0) return;
    for (const e of mine) { wanted.add(low(e.id)); homes.add(low(e.id)); }
    const here = namesIn(mine, joinedIds(from.entries()));
    namesAt.set(low(from.library), here);
    for (const [n, id] of here) if (!names.has(n)) names.set(n, id);
    if (handle !== '') handles.set(handle, (handles.get(handle) ?? new Set()).add(low(from.library)));
    byName.set(low(from.library), nameBook(from.entries()));
  };
  const missingHome = (): boolean => [...wanted].some((id) => !homes.has(id)) || [...wholeIds].some((id) => !byName.has(id) && books.some((c) => low(c.library) === id));
  for (const c of books) {
    if (stopped() || !missingHome()) break;
    if (!c.open && wholeIds.size > 0 && !wholeIds.has(low(c.library)) && wanted.size === 0) continue;
    try { learn(await shelf(c)); } catch { /* named below, when it is looked through */ }
  }
  const asked: Asked = { ids: wanted, names, namesAt, handles, whole: wholeIds };

  /* 2. The entries. */
  if (wanted.size > 0 || wholeIds.size > 0) {
    let next = 0;
    await Promise.all(Array.from({ length: AT_ONCE }, async () => {
      while (next < books.length && !stopped()) {
        const c = books[next++]!;
        if (!asks(c)) continue;
        try { found.push(...await inShelf(await shelf(c), c, asked, pause)); over(c); } catch (e) { over(c, whyOf(e)); }
      }
    }));
  } else for (const c of books) waiting.delete(c.library);

  /* 3. Orbis: the index of every layer, then the content of those that can name a target at all. */
  const orbis = all.filter((c) => c.part === 'orbis' && asks(c));
  const orbisIds = [...targets.regions ?? [], ...targets.towers ?? [], ...targets.groups ?? []];
  const owners = new Set([...orbisIds.map((id) => low(layerOf(towerOf(id)))), ...wholeIds]);
  const open = new Map<string, LayerShelf>();
  const failed = new Set<string>();
  for (const c of orbis) {
    if (stopped()) break;
    try { open.set(low(c.library), await readers.layer(c, owners.has(low(c.library)))); } catch (e) { failed.add(c.library); over(c, whyOf(e)); }
  }
  const layers = new Map([...open].map(([id, l]) => [id, l.layer]));
  const nameOf = new Map(all.map((c) => [low(c.library), c.name]));
  const orbisFound = (layer: OpenLayer, way: Way, id: string, title: string, target: string, place: string, href: string): void => {
    found.push({ part: 'orbis', library: layer.id, collection: nameOf.get(low(layer.id)) ?? wordsIn(layer.world.title, layer.world.language), way, id, title, target, place, field: '', href });
  };
  for (const c of orbis) {
    const here = open.get(low(c.library));
    if (here === undefined) continue;
    if (stopped()) break;
    const { layer } = here;
    if (wholeIds.has(low(layer.id))) { over(c); continue; }
    const title = wordsIn(layer.world.title, layer.world.language) || c.name;
    if (layer.world.base !== undefined && wholeIds.has(low(layer.world.base.library))) orbisFound(layer, 'layer', layer.id, title, layer.world.base.library, '', here.href('world', layer.id));
    for (const s of layer.world.shelves) if (wholeIds.has(low(s.library))) orbisFound(layer, 'shelf', layer.id, title, s.library, s.name, here.href('world', layer.id));
    const shelves = new Map(shelvesOf(layer, layers).filter((s) => byName.has(low(s.library))).map((s) => [s.name, low(s.library)]));
    try {
      if (wanted.size > 0 && shelves.size > 0) {
        const targetOf = (ref: string): string | undefined => {
          const r = readShelfRef(ref);
          const library = r === null ? undefined : shelves.get(r.shelf);
          const id = library === undefined ? undefined : byName.get(library)!(r!.entry);
          return id !== undefined && wanted.has(low(id)) ? id : undefined;
        };
        for (const region of layer.regions) for (const file of region.packs) {
          if (stopped()) break;
          inPack(await here.pack(region, file), layer.world.language, targetOf, (way, tower, target, place, language) => {
            orbisFound(layer, way, tower.id, wordsIn(tower.title, language) || tower.name || '', target, place, here.href('tower', tower.id));
          });
        }
      }
      /* a tower made in the app or by an import has its title in the index of the world, not in its pack: read only where something was found */
      if (found.some((f) => f.part === 'orbis' && f.library === layer.id && f.title === '')) {
        const known = titlesInIndex(here.layer), titles = known.size > 0 ? known : titlesInIndex((await readers.layer(c, true)).layer);
        found.forEach((f, i) => { if (f.part === 'orbis' && f.library === layer.id && f.title === '') found[i] = { ...f, title: titles.get(f.id) ?? '' }; });
      }
      over(c);
    } catch (e) { over(c, whyOf(e)); }
  }
  if (orbisIds.length > 0 && !stopped()) {
    const load = async (id: string, entry: RegionEntry): Promise<readonly PackFile[]> => Promise.all(entry.packs.map((f) => open.get(low(id))!.pack(entry, f)));
    try {
      const built = await buildsOn([...layers.values()], { regions: targets.regions, towers: targets.towers, groups: targets.groups }, load);
      const titles = await titlesOf(built, open);
      for (const c of orbis) {
        const here = open.get(low(c.library));
        if (here === undefined || titlesInIndex(here.layer).size > 0 || !built.some((b) => low(b.layer) === low(c.library) && b.kind !== 'region' && !titles.has(towerOf(b.at)))) continue;
        for (const [tower, title] of titlesInIndex((await readers.layer(c, true)).layer)) if (!titles.has(tower)) titles.set(tower, title);
      }
      for (const b of built) {
        const { layer } = open.get(low(b.layer))!;
        orbisFound(layer, b.kind, b.at, titles.get(b.at) ?? titles.get(towerOf(b.at)) ?? '', b.target, '', open.get(low(b.layer))!.href(b.kind === 'region' ? 'region' : 'tower', b.kind === 'region' ? b.at : towerOf(b.at)));
      }
    } catch (e) {
      for (const c of orbis) if (!failed.has(c.library) && !unchecked.some((u) => u.library === c.library)) unchecked.push({ library: c.library, name: c.name, part: 'orbis', why: whyOf(e) });
    }
  }
  waiting.clear();
  return tell([], !stopped());
}

const titlesInIndex = ({ skeleton, world }: OpenLayer): Map<string, string> => new Map(Object.values(skeleton).flat().map((r) => [r.id, wordsIn(r.title, world.language) || r.name]));

/** The titles of the towers and regions `buildsOn` names: they stand in the packs and region entries it has just read. */
async function titlesOf(built: readonly Building[], open: ReadonlyMap<string, LayerShelf>): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  const wanted = new Set(built.map((b) => `${low(b.layer)}|${b.region}`));
  for (const [id, one] of open) for (const entry of one.layer.regions) {
    const here = entry.own === undefined ? entry.over!.region : `${one.layer.id}:${entry.own.n}`;
    const { language } = one.layer.world;
    if (!wanted.has(`${id}|${here}`)) continue;
    const towers = new Set(built.filter((b) => b.kind !== 'region').map((b) => towerOf(b.at)));
    for (const [tower, title] of titlesInIndex(one.layer)) if (towers.has(tower) && title !== '') out.set(tower, title);
    if (entry.own !== undefined && built.some((b) => b.kind === 'region' && b.at === here)) out.set(here, wordsIn(entry.own.title, language) || entry.own.name);
    for (const file of entry.packs) {
      if (!file.towers.some((t) => towers.has(t))) continue;
      for (const t of (await one.pack(entry, file)).towers) if (towers.has(t.id)) { const title = wordsIn(t.title, language) || t.name; if (title !== undefined && title !== '') out.set(t.id, title); }
    }
  }
  return out;
}
