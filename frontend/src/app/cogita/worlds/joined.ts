/**
 * 2026-12-26 — A HOME AND ONE ADDITION AS ONE WORLD (documentation/COGITA-WORLDS.md, 4a), for one learner who reads both, in this tab only.
 * <code>
 *   JOINED_ON        THE ONE SWITCH: `false`, and an addition opens by itself, as whoever reads only it sees it
 *   mayJoin          when it is done: the home is lent to the addition (`home.ts`), both are loaded whole
 *   additionPart     what of an addition comes along: its own entries, kinds, templates, paths, stories, laboratories, drawings, media. Never
 *                    what counts for all (settings, views, looks, rules, values, rewards, reviews, changed built-in kinds), and nothing by which
 *                    a thing of the home would need, contain or prove something of the addition
 *   JoinedLibrary    a library to look at and to learn from, never to write: the home first, then that part. Cards are made by each base for
 *                    itself, so a question is the same card with the same fingerprint as in its own world
 *   homeKnows        what the home knows by itself, for the guard of the learner's records (`homeGuard.ts`, `joinedLearner.ts`)
 * </code>
 * ITS IDENTITY IS THE ADDITION'S (`libraryId`, `areaId`): whatever leaves it by a way nobody thought of — a report, a goal, a key in this
 * browser — goes to the closed side. The home's own address always shows the home alone.
 *
 * Checked in `scripts/app-worlds-joined-check.mjs` (nothing of the home changes) and `scripts/app-worlds-trace-check.mjs` (no trace).
 */

import { WorkspaceError } from '../../core/session';
import { t } from '../../core/i18n';
import { isObject } from '../../core/jsonKit';
import { LibraryStore, type Entry } from '../../library/libraryStore';
import { mediaOf } from '../../library/music';
import type { Card } from '../cardBasics';
import type { GenWorld } from '../generator';
import type { Dependency } from '../knowness';
import { entityOf } from '../kinds';
import { prerequisiteGraph, type PrerequisiteGraph } from '../prerequisites';
import { fieldsOf, type MediaRef } from '../schema';
import { CogitaLibrary, type CardSet, type CogitaSettings, type Origin, type Source, type WorldRef } from '../store';
import { readWorld } from '../worldmap/wmGraph';
import { worldInputOf } from '../worldmap/wmInput';
import type { WorldInput } from '../worldmap/wmTypes';
import { INDEX_KIND } from '../worldIndex';
import { isId, mapRefs, ownIdOf, type RefTo } from './cut/refs';
import { homeIdOf } from './home';
import type { HomeKnows } from './homeGuard';
import { crossOf } from './outerRefs';
import { HEIGHT_KIND } from './types';

/** THE ONE SWITCH of the joined view. */
export const JOINED_ON = true;

export interface JoinedParts {
  readonly home: CogitaLibrary;
  readonly addition: CogitaLibrary;
  /** This person writes in the home: then they are in no class of it. */
  readonly homeWrites?: boolean;
}

/* -- When ------------------------------------------------------------------------------------------------------------------------ */

/** The home of this addition, when the two can be shown as one; `null`: the addition alone. */
export function homeSource(addition: CogitaLibrary): Source | null {
  if (!JOINED_ON || addition.store.partial) return null;
  const id = homeIdOf(addition.store);
  const home = id === null ? undefined : addition.sourceList().find((s) => s.store.libraryId === id);
  /* A home that is a source by the settings is learned here already; another world learned here could not be told apart from the home. */
  if (home === undefined || home.lent !== true || home.store.partial || addition.sourceList().some((s) => s.kind === 'knowledge' && s.lent !== true)) return null;
  return home;
}

/* -- What of the addition comes along -------------------------------------------------------------------------------------------- */

/** Documents that come along; of everything else only entries (`entityOf`). */
const COMES: ReadonlySet<string> = new Set(['kind', 'template', 'flow', 'episode', 'worksheet', 'graphic', 'kit', 'media', 'collection', 'merge', 'board']);
/** Things of the home one walks through: they stay a way into it ("@@home:…"), with their own places. */
const WALKED: ReadonlySet<string> = new Set(['flow', 'episode', 'worksheet', 'revision', 'view']);
/** What of the home belongs to classes and authors, or was computed for the home alone. */
const STAYS_HOME: ReadonlySet<string> = new Set(['circle', 'classsession', 'contribution', 'feedback', 'benchshow', INDEX_KIND, HEIGHT_KIND]);

const word = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');

/** The worlds both name: the home's names stay, one of the addition that means another world there gets another. */
export function joinedWorlds(home: readonly WorldRef[], addition: readonly WorldRef[]): { readonly worlds: readonly WorldRef[]; readonly renamed: ReadonlyMap<string, string> } {
  const worlds = [...home];
  const renamed = new Map<string, string>();
  for (const w of addition) {
    const same = worlds.find((x) => x.handle === w.handle);
    if (same === undefined) { worlds.push(w); continue; }
    if (same.id === w.id) continue;
    let handle = w.handle;
    for (let n = 2; worlds.some((x) => x.handle === handle) || addition.some((x) => x.handle === handle); n += 1) handle = `${w.handle.slice(0, 36)}-${n}`;
    renamed.set(w.handle, handle);
    worlds.push({ ...w, handle });
  }
  return { worlds, renamed };
}

/** An entry of the home, or of what the home itself draws from. */
const inHome = (home: CogitaLibrary, id: string): Entry | undefined => home.store.own(id) ?? home.sourceList().map((s) => s.store.own(id)).find((e) => e !== undefined);

/** A group of question variants of the addition that is called like one of the home is another group. */
const apart = (name: string, addition: CogitaLibrary): string => `${name}~${addition.libraryId.slice(0, 8)}`;

export function additionPart(home: CogitaLibrary, addition: CogitaLibrary): Entry[] {
  const own = ownIdOf(addition);
  const settings = addition.settings();
  const handles = new Map(settings.worlds.map((w) => [w.handle, w.id] as const));
  const { renamed } = joinedWorlds(home.settings().worlds, settings.worlds);
  const atHome = (id: string): boolean => inHome(home, id) !== undefined;
  const homeNamed = (ref: string): Entry | undefined => (isId(ref) ? inHome(home, ref) : home.namedAnywhere(ref, 'entity') ?? home.namedAnywhere(ref));
  const homeGroups = new Set(home.store.all().map((e) => word(e.data.group)).filter((g) => g !== ''));
  const out: Entry[] = [];
  for (const entry of addition.store.all()) {
    if (atHome(entry.id)) continue;
    const entity = entityOf(entry);
    if (entity === null && !COMES.has(entry.kind)) continue;
    const d = entry.data;
    if (entry.kind === 'kind' && word(d.builtin) !== '') continue;
    if (entry.kind === 'merge' && (atHome(word(d.from)) || addition.store.own(word(d.to)) === undefined)) continue;
    /* What this token means in the home (`null`: nothing of the home). */
    const meant = (token: string): string | null => {
      const cross = crossOf(token);
      if (cross !== null) return handles.get(cross.handle) === home.libraryId ? homeNamed(cross.ref)?.id ?? null : null;
      const byId: boolean = isId(token);
      if (byId) return atHome(token) ? token : null;
      return token.startsWith('@') && own(token) === undefined ? homeNamed(token)?.id ?? null : null;
    };
    /* A story that plays a path of the home would make it a story there; a question of a story of the home would be asked in it. */
    if (entry.kind === 'episode' && meant(word(d.flow)) !== null) continue;
    if (entity !== null && word(d.owner) !== '' && meant(word(d.owner)) !== null) continue;
    /* Fields by which a thing of the home would need, contain, prove or answer something here. */
    const cut = new Set<string>(entry.kind === 'flow' ? ['unit'] : []);
    if (entity !== null) for (const f of fieldsOf(entity, addition.look)) if (f.type === 'ref' && (f.prerequisite === 'down' || f.part !== undefined || f.structure === 'down' || f.key === 'covers')) cut.add(f.key);
    const to = (token: string, field: string, key: string): RefTo => {
      const there = meant(token);
      if (there !== null) {
        if (cut.has(field)) return null;
        return crossOf(token) === null || WALKED.has(inHome(home, there)?.kind ?? '') ? undefined : there;
      }
      const cross = crossOf(token);
      if (cross !== null) { const as = renamed.get(cross.handle); return as === undefined ? undefined : `@@${as}:${cross.ref}`; }
      /* A name both have: here the addition's thing is meant. */
      return token.startsWith('@') && homeNamed(token) !== undefined ? own(token, key) : undefined;
    };
    let data: Readonly<Record<string, unknown>> = mapRefs(d, (r) => to(r.token, r.field, r.key));
    const set = (patch: Record<string, unknown>) => { data = { ...data, ...patch }; };
    if (word(d.group) !== '' && homeGroups.has(word(d.group))) set({ group: apart(word(d.group), addition) });
    if (word(d._ref) !== '' && home.namedAnywhere(word(d._ref)) !== undefined) { const { _ref, ...rest } = data; data = rest; }
    if (Array.isArray(d._refs) && d._refs.some((n) => typeof n === 'string' && home.namedAnywhere(n) !== undefined)) set({ _refs: d._refs.filter((n) => typeof n === 'string' && home.namedAnywhere(n) === undefined) });
    const { key, ...rest } = entry;
    out.push({ ...rest, data, ...(key === undefined || home.store.ownByKey(key) !== undefined ? {} : { key }) });
  }
  return out;
}

/** The cards of both: the home's as they are; those of the addition count for nothing of the home. */
export function joinCards(home: CardSet, add: CardSet, parts: JoinedParts): CardSet {
  const keys = new Set([...home.cards, ...home.context].map((c) => c.key));
  const facts = new Set(home.cards.flatMap((c) => c.facts ?? []));
  const groups = new Set([...home.cards, ...home.context].map((c) => c.group).filter((g): g is string => g !== undefined));
  const mine = (list: readonly Card[]): Card[] => list.filter((c) => !keys.has(c.key)).map((c) => {
    const { about, facts: asks, group, ...rest } = c;
    const left = about?.filter((id) => inHome(parts.home, id) === undefined);
    return {
      ...rest, ...(left === undefined ? {} : { about: left }),
      ...(asks === undefined || asks.some((f) => facts.has(f)) ? {} : { facts: asks }),
      ...(group === undefined ? {} : { group: groups.has(group) ? apart(group, parts.addition) : group })
    };
  });
  return { cards: [...home.cards, ...mine(add.cards)], context: [...home.context, ...mine(add.context)], problems: new Map([...add.problems, ...home.problems]) };
}

/* -- The store and the library ----------------------------------------------------------------------------------------------------- */

interface StoreInside { put(entry: Entry): void; drop(id: string): void; changed(): void }

/** Everything that would write, move, copy or keep something of a joined store. */
export const JOINED_REFUSES = ['save', 'saveMany', 'saveAll', 'prepareSave', 'remove', 'removeMany', 'removeFiles', 'forget', 'moveTo', 'moveHeavyTo', 'mergeInto', 'markDistinct', 'pinCitations', 'withdraw', 'writeKeyNow'] as const;

/** Both in one, in the memory of this tab: never on the bus, never on the device, never in a snapshot; keys and files are asked of the base that has them. */
class JoinedStore extends LibraryStore {
  constructor(private readonly of: JoinedParts) {
    super(of.addition.store.account, { libraryId: of.addition.libraryId, areaId: of.addition.areaId }, 'aside');
    this.loaded = true;
    const no = (): Promise<never> => Promise.reject(new WorkspaceError(t('cogitaMedia.errors.readOnly')));
    for (const name of JOINED_REFUSES) (this as unknown as Record<string, unknown>)[name] = no;
  }

  fill(next: readonly Entry[]): void {
    const inside = this as unknown as StoreInside;
    const had = this.all();
    /* The home stands first: when things came or went, everything is laid anew. */
    if (had.length !== next.length || had.some((e, i) => e.id !== next[i]!.id)) for (const e of had) inside.drop(e.id);
    for (const e of next) if (this.own(e.id) !== e) inside.put(e);
    inside.changed();
  }

  private files: { readonly at: number; readonly ids: ReadonlySet<string> } | null = null;
  /** The base a file lies in: the addition's own files are looked up, everything else is the home's. */
  baseOf(ref: MediaRef): CogitaLibrary {
    if (ref.library !== undefined) return ref.library === this.libraryId ? this.of.addition : this.of.home;
    if (this.files === null || this.files.at !== this.revision) {
      const ids = new Set<string>();
      const walk = (v: unknown): void => {
        if (Array.isArray(v)) { for (const x of v) walk(x); return; }
        if (!isObject(v)) return;
        const file = mediaOf(v);
        if (file !== null) ids.add(file.file);
        for (const x of Object.values(v)) walk(x);
      };
      for (const e of this.of.addition.store.all()) walk(e.data);
      this.files = { at: this.revision, ids };
    }
    return this.files.ids.has(ref.file) ? this.of.addition : this.of.home;
  }

  private at(id: string): LibraryStore { return this.of.addition.store.ownsHeavy(id) ? this.of.addition.store : this.of.home.store; }
  override ready(): Promise<void> { return Promise.resolve(); }
  override async sync(): Promise<void> { await Promise.all([this.of.home.store.sync(), this.of.addition.store.sync()]); }
  override ownsHeavy(id: string): boolean { return this.at(id).ownsHeavy(id); }
  override heavy(id: string): Promise<Entry | null> { return this.at(id).heavy(id); }
  override heavyMany(ids: readonly string[], progress?: (done: number, total: number) => void): Promise<(Entry | null)[]> {
    return Promise.all(ids.map((id) => this.heavy(id))).then((list) => { progress?.(ids.length, ids.length); return list; });
  }
  override keysOf(epochs: readonly number[]): ReturnType<LibraryStore['keysOf']> { return this.of.addition.store.keysOf(epochs); }
  override openFile(ref: MediaRef): Promise<string | null> { return this.baseOf(ref).store.openFile(ref); }
  override fileBlob(ref: MediaRef): Promise<Blob | null> { return this.baseOf(ref).store.fileBlob(ref); }
  override keepFileHere(ref: MediaRef, onProgress?: (done: number, total: number) => void): Promise<boolean> { return this.baseOf(ref).store.keepFileHere(ref, onProgress); }
  override writeCopy(): Promise<boolean> { return Promise.resolve(false); }
  override dropCopy(): void { /* there is none */ }
  override hasCopy(): Promise<boolean> { return Promise.resolve(false); }
  override keepMade(): Promise<boolean> { return Promise.resolve(false); }
  override refreshAiNow(): Promise<null> { return Promise.resolve(null); }
}

export class JoinedLibrary extends CogitaLibrary {
  private at = '';
  private last: { readonly seed: string; readonly at: string; readonly home: CardSet; readonly add: CardSet; readonly set: CardSet } | null = null;
  private making: { readonly seed: string; readonly at: string; readonly made: Promise<CardSet> } | null = null;

  constructor(private readonly both: JoinedParts) {
    super(new JoinedStore(both), false);
    this.python = both.addition.python;
    this.refresh();
  }

  override get parts(): JoinedParts { return this.both; }
  private get joinedStore(): JoinedStore { return this.store as JoinedStore; }
  private stampOf(): string { return `${this.both.home.revision}|${this.both.addition.revision}`; }

  /** Take what changed in either base (`true`: something did). */
  refresh(): boolean {
    const { home, addition } = this.both;
    const at = this.stampOf();
    if (at === this.at) return false;
    this.at = at;
    const books = addition.sourceList().filter((s) => s.lent !== true && s.kind !== 'knowledge' && !home.sourceList().some((x) => x.store.libraryId === s.store.libraryId));
    this.setSources([...home.sourceList(), ...books]);
    this.joinedStore.fill([...home.store.all().filter((e) => !STAYS_HOME.has(e.kind)), ...additionPart(home, addition)]);
    return true;
  }

  isHome(id: string): boolean { return inHome(this.both.home, id) !== undefined; }
  private baseOf(id: string | undefined): CogitaLibrary { return id !== undefined && this.isHome(id) ? this.both.home : this.both.addition; }
  /** The base that made this card. */
  private ofCard(card: Card): CogitaLibrary { return this.baseOf(card.template ?? card.question.split(':')[0]); }

  /* -- What is the home's -- */
  private said: { readonly at: string; readonly settings: CogitaSettings } | null = null;
  override settings(): CogitaSettings {
    if (this.said?.at !== this.at) {
      const { storageAreaId: _s, contributionLibraryId: _c, handle: _h, groups: _g, joinPage: _j, ...rest } = this.both.home.settings();
      this.said = { at: this.at, settings: { ...rest, offline: [], worlds: joinedWorlds(rest.worlds, this.both.addition.settings().worlds).worlds } };
    }
    return this.said.settings;
  }
  override members(id: string): ReadonlySet<string> | undefined { return this.baseOf(id).members(id); }
  /** With "known along the way" on, a right answer of the addition says nothing about the ground of the home. */
  override dependencies(): Dependency[] {
    const all = super.dependencies();
    return this.settings().implied === undefined ? all : all.filter((d) => !this.isHome(d.parent) || this.isHome(d.child));
  }
  private graph: { readonly at: string; readonly graph: PrerequisiteGraph } | null = null;
  override prerequisites(): PrerequisiteGraph {
    if (this.settings().implied === undefined) return super.prerequisites();
    if (this.graph?.at !== this.at) this.graph = { at: this.at, graph: prerequisiteGraph(this.dependencies()) };
    return this.graph.graph;
  }
  /** What a tower is stays decided by the home; the addition adds only kinds of its own. */
  override shapeWorld(input: WorldInput): WorldInput {
    if (this.last === null) return input;
    const { home, addition } = this.both;
    const kindsOf = (lib: CogitaLibrary, set: CardSet, given?: readonly string[]): ReadonlySet<string> => readWorld(worldInputOf(lib, set.cards, given === undefined ? {} : { placeKinds: given })).placeKinds;
    const used = new Set(home.entities().flatMap((e) => e.kinds));
    return { ...input, placeKinds: [...new Set([...kindsOf(home, this.last.home, input.placeKinds), ...[...kindsOf(addition, this.last.add)].filter((k) => !used.has(k))])] };
  }

  /* -- Where a thing stands -- */
  override isOwn(id: string): boolean { return this.both.addition.isOwn(id); }
  override origin(id: string): Origin | undefined { return this.baseOf(id).origin(id); }
  override areaOf(libraryId: string): string | undefined { return libraryId === this.both.home.libraryId ? this.both.home.areaId : super.areaOf(libraryId); }
  override fileOwner(ref: MediaRef): string { return ref.library ?? this.joinedStore.baseOf(ref).libraryId; }

  /* -- Cards -- */
  override cards(seed = '', o: { readonly quiet?: boolean } = {}): Promise<CardSet> {
    const at = this.stampOf();
    if (this.making !== null && this.making.seed === seed && this.making.at === at) return this.making.made;
    const { home, addition } = this.both;
    const made = Promise.all([home.cards(seed, o), addition.cards(seed, o)]).then(([h, a]) => {
      const set = joinCards(h, a, this.both);
      this.last = { seed, at, home: h, add: a, set };
      return set;
    });
    this.making = { seed, at, made };
    made.catch(() => { if (this.making?.made === made) this.making = null; });
    return made;
  }
  override cardsReady(seed = ''): Card[] | undefined { return this.last !== null && this.last.seed === seed && this.last.at === this.stampOf() ? this.last.set.cards : undefined; }
  override redrawn(card: Card, seed: string): Promise<Card> { return this.ofCard(card).redrawn(card, seed); }
  override genWorldFor(card: Card): GenWorld { return this.ofCard(card).genWorld(); }
}

/* -- What the home knows by itself --------------------------------------------------------------------------------------------------- */

const SPLIT = /[^\p{L}\p{N}_-]+/u;
/** Keys whose value names a step, a goal, a task, a part of a drawing. */
const NAMES_A_PART: ReadonlySet<string> = new Set(['id', 'key', 'ref', '_ref', '_refs', 'out', 'goal', 'task', 'segment', 'step']);

function wordsOf(store: LibraryStore, all: boolean): Set<string> {
  const out = new Set<string>();
  const add = (text: string) => { for (const w of text.split(SPLIT)) if (w !== '') out.add(w); };
  const walk = (v: unknown, named: boolean): void => {
    if (typeof v === 'string') { if (named) add(v); return; }
    if (Array.isArray(v)) { for (const x of v) walk(x, named); return; }
    if (isObject(v)) for (const [k, x] of Object.entries(v)) { if (all) add(k); walk(x, all || NAMES_A_PART.has(k)); }
  };
  for (const e of store.all()) walk(e.data, all);
  return out;
}

export function homeKnows({ home, addition }: JoinedParts): HomeKnows {
  let made: { readonly at: string; readonly words: ReadonlySet<string> } | null = null;
  const named = (lib: CogitaLibrary, name: string) => lib.namedAnywhere(name.replace(/^@+/, ''));
  return {
    id: (id) => inHome(home, id) !== undefined,
    name: (name) => named(home, name) !== undefined && addition.byImportRef(name.replace(/^@+/, '')) === undefined,
    theirs: (x) => addition.store.own(x) !== undefined || addition.byImportRef(x.replace(/^@+/, '')) !== undefined || x.toLowerCase() === addition.libraryId.toLowerCase(),
    word: (w) => {
      const at = `${home.revision}|${addition.revision}`;
      if (made?.at !== at) { const theirs = wordsOf(addition.store, false), here = wordsOf(home.store, true); made = { at, words: new Set([...theirs].filter((x) => !here.has(x))) }; }
      return made.words.has(w);
    },
    says: (entry, text) => { const e = inHome(home, entry); return e !== undefined && JSON.stringify(e.data).includes(JSON.stringify(text)); }
  };
}
