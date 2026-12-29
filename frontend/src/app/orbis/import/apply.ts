/**
 * ORBIS IMPORT — THE DOCUMENTS LAID ONTO THE LAYER, all of them as one: first everything that is named gets its number (regions, towers,
 * groups), then what is taken away goes, and only then references are looked up. So the documents may name each other in any order.
 */

import { NO_LIBRARY, type GroupContent, type Words, type WorldEntry } from '../content/content';
import type { GroupId, RegionId, TowerId } from '../core/types';
import { arrange } from './arrange';
import type { Report } from './findings';
import { Names, split } from './names';
import { Model, type Region } from './model';
import { MINUTE } from './shape';
import type { Doc, DocRegion, DocTower, Say } from './shape';
import { hiddenFrom, type PlanState } from './state';

export interface Said<D> { readonly doc: number; readonly d: D }
/** `list`: the region stands in the list of a world document, whose order counts. */
interface RegionItem extends Said<DocRegion> { readonly list: boolean }
/** `region`: where the document puts it, if it says so. */
interface TowerItem extends Said<DocTower> { readonly region: RegionId | undefined }
/** What was not there when a document was checked alone. */
export type Unseen = Set<string>;

/**
 * Which of the things that exist an item means: by `was`, else by its name. After a renaming the same document finds the thing under
 * its new name; a name that becomes free in the same list may be taken by another one. Two that exchange their names are refused: nobody could tell
 * the document from the same one a second time.
 */
export function pair<T, D extends { readonly name: string; readonly was?: string; readonly at: string }>(had: ReadonlyMap<string, T>, items: readonly { readonly doc: number; readonly d: D }[], report: Report): (T | undefined)[] {
  const named = new Map(items.map((i) => [i.d.name, i.d]));
  const inCircle = (d: D): boolean => { let at = named.get(d.was!); for (let n = 0; at !== undefined && at !== d && n < items.length; n += 1) at = at.was === undefined ? undefined : named.get(at.was); return at === d; };
  const freed = (name: string): boolean => items.some((i) => i.d.was === name && i.d.name !== name && !had.has(i.d.name));
  return items.map(({ doc, d }) => {
    const here = had.get(d.name);
    if (d.was === undefined || d.was === d.name) return here;
    const before = had.get(d.was);
    if (before === undefined) { if (here === undefined) report.warn(doc, `${d.at}.was`, 'wasMissing', { was: d.was, name: d.name }); return here; }
    if (here === undefined || freed(d.name)) return before;
    if (!named.has(d.was) || inCircle(d)) report.error(doc, `${d.at}.name`, 'renameTaken', { was: d.was, name: d.name });
    return here;
  });
}

const empty = (words: Words | undefined): boolean => words === undefined || (typeof words === 'string' ? words.trim() === '' : Object.values(words).every((w) => w.trim() === ''));

export class Apply {
  readonly model: Model;
  readonly names: Names;
  readonly world: { -readonly [K in keyof WorldEntry]: WorldEntry[K] };
  /** Towers the documents speak of, with what they say; the same tower stands in one document only. */
  readonly towers = new Map<TowerId, Said<DocTower>>();
  /** Where a finding about a thing belongs: the place that names it. */
  readonly places = new Map<string, { readonly doc: number; readonly path: string }>();
  readonly removedGroups: { readonly tower: TowerId; readonly id: GroupId; readonly n: number; readonly name: string; readonly doc: number; readonly path: string }[] = [];
  readonly targets: { readonly what: 'region' | 'tower' | 'group'; readonly id: string; readonly name: string; readonly doc: number; readonly path: string }[] = [];
  /** Only while a document is checked alone: things it names that nobody can see, made up so that the rest can be checked. */
  readonly madeUp = new Set<string>();
  /** Towers of which the document tells only a part, although nobody can see the rest. */
  readonly partial = new Set<TowerId>();
  /** Shelves whose collection is refused already: what names them is not said again. */
  readonly hiddenShelves = new Set<string>();

  constructor(state: PlanState, private readonly docs: readonly { readonly doc: number; readonly d: Doc }[], readonly report: Report, readonly unseen: Unseen | null) {
    this.model = new Model(state);
    this.names = new Names(this.model);
    this.world = { ...state.own.world.data };
  }

  say(doc: number): Say {
    return { error: (path, code, values) => this.report.error(doc, path, code, values), warn: (path, code, values) => this.report.warn(doc, path, code, values) };
  }

  async run(): Promise<void> {
    for (const { doc, d } of this.docs) if (d.kind === 'world') this.worldData(doc, d);
    this.regions();
    this.names.own();
    this.parents();
    this.towerNames();
    this.names.own();
    await this.groupNames();
    await this.removals();
    this.names.own();
  }

  /* -- The world ------------------------------------------------------------------------------------------- */

  private worldData(doc: number, d: Doc & { readonly kind: 'world' }): void {
    const { world } = this;
    const w = d.world;
    if (w?.title !== undefined) { if (empty(w.title)) this.report.error(doc, 'world.title', 'missing', { field: 'title' }); else world.title = w.title; }
    if (w?.language !== undefined) { if (/^[a-z]{2}(-[A-Z]{2})?$/.test(w.language)) world.language = w.language; else this.report.error(doc, 'world.language', 'wrongType', { field: 'language', want: 'language' }); }
    if (w?.audience !== undefined) world.audience = w.audience;
    if (w?.viewpoint !== undefined) world.viewpoint = w.viewpoint;
    if (w?.spacing === null) delete world.spacing;
    else if (w?.spacing !== undefined) world.spacing = { first: Math.round(w.spacing.first * MINUTE), growth: w.spacing.growth, locked: w.spacing.locked ?? world.spacing?.locked ?? false };
    const out = new Set(d.remove?.shelves ?? []);
    const had = world.shelves.filter((s) => !out.has(s.name));
    for (const name of out) if (!world.shelves.some((s) => s.name === name)) this.nothing(doc, 'remove.shelves', d.remove!.shelves!.indexOf(name), name);
    const said = (w?.shelves ?? []).filter((s) => {
      if (this.names.layer(s.name) !== null) { this.report.error(doc, `${s.at}.name`, 'handleTaken', { name: s.name }); return false; }
      if (out.has(s.name)) this.report.error(doc, s.at, 'bothWays', { name: s.name });
      return true;
    });
    const old = pair(new Map(had.map((s) => [s.name, s])), said.map((s) => ({ doc, d: s })), this.report);
    /* By the name they had; a new one by its own. */
    const now = new Map(said.map((s, i) => {
      /* Without a collection, or with the placeholder: what was chosen here stays. */
      const library = s.library === undefined || s.library === '' || s.library === NO_LIBRARY ? old[i]?.library ?? NO_LIBRARY : s.library;
      if (library === NO_LIBRARY) this.report.warn(doc, s.at, 'shelfOpen', { name: s.name });
      else if (hiddenFrom(this.model.state, library)) { this.report.error(doc, `${s.at}.library`, 'hiddenShelf', { name: s.name }); this.hiddenShelves.add(s.name); }
      return [old[i]?.name ?? `+${s.name}`, { name: s.name, library, part: s.part }];
    }));
    const before = new Map(had.map((s) => [s.name, s]));
    world.shelves = arrange([...before.keys()], [...now.keys()], (k) => k).map((k) => now.get(k) ?? before.get(k)!);
  }

  private nothing(doc: number, path: string, i: number, name: string): void { if (this.unseen === null) this.report.warn(doc, `${path}[${i}]`, 'nothingToRemove', { name }); else this.unseen.add(name); }

  /* -- Regions --------------------------------------------------------------------------------------------- */

  /** The id a name stands for when it says WHOSE thing is meant: without a handle always this layer's. `null`: said, or unseen. */
  private base(doc: number, name: string, path: string, what: 'region' | 'tower'): string | null | undefined {
    const { handle } = split(name);
    if (handle === null) return undefined;
    const layer = this.names.layer(handle);
    if (layer === this.model.L) return undefined;
    const id = this.names[what](name);
    if (id !== null) return id;
    if (this.unseen !== null) { this.unseen.add(name); return this.makeUp(name, what); }
    if (layer === null) this.report.error(doc, path, 'unknownHandle', { handle, known: this.names.layers.map((l) => l.handle).join(', ') });
    else this.report.error(doc, path, what === 'region' ? 'missingRegion' : 'missingTower', { name });
    return null;
  }

  private regionItems(): RegionItem[] {
    return this.docs.flatMap(({ doc, d }): RegionItem[] => (d.kind === 'world' ? (d.regions ?? []).map((r) => ({ doc, d: r, list: true })) : d.kind === 'region' && d.region !== undefined ? [{ doc, d: d.region, list: false }] : []));
  }

  private readonly regionOf = new Map<DocRegion, RegionId | null>();
  /** Own regions that stand in the list of a world document, in its order. */
  private listed: readonly RegionId[] = [];

  private regions(): void {
    const { model, report } = this;
    const had = new Map([...model.regions.values()].flatMap((r) => (r.own === null ? [] : [[r.own.name, r] as const])));
    const own: { readonly doc: number; readonly d: DocRegion; readonly from: DocRegion; readonly list: boolean }[] = [];
    for (const one of this.regionItems()) {
      const { doc, d } = one;
      const base = this.base(doc, d.name, `${d.at}.name`, 'region');
      if (base === undefined) { own.push({ ...one, d: { ...d, name: split(d.name).name }, from: d }); continue; }
      this.regionOf.set(d, base);
      for (const field of ['title', 'question', 'in', 'was'] as const) if (d[field] !== undefined) report.error(doc, `${d.at}.${field}`, 'baseFixed', { name: d.name, field });
    }
    const made = new Map<string, Region>();
    const old = pair(had, own, report);
    const listed: RegionId[] = [];
    own.forEach(({ doc, d, from, list }, i) => {
      let region = old[i] ?? made.get(d.name);
      if (region === undefined) {
        /* Another document of the same import may say it. */
        if (empty(d.title) && !own.some((o) => o.d.name === d.name && !empty(o.d.title))) { if (this.unseen === null) report.error(doc, `${d.at}.title`, 'missing', { field: 'title' }); else this.unseen.add(d.name); }
        const below = this.names.region(d.name);
        if (below !== null && !model.isOwn(below)) report.warn(doc, `${d.at}.name`, 'nameBelow', { name: d.name, base: this.names.regionName(below) });
        region = model.newRegion({ name: d.name, parent: null, order: Number.MAX_SAFE_INTEGER, title: d.title ?? '', question: d.question ?? '' });
        made.set(d.name, region);
      }
      if (d.title !== undefined && empty(d.title)) report.error(doc, `${d.at}.title`, 'missing', { field: 'title' });
      region.own = { ...region.own!, name: d.name, title: d.title ?? region.own!.title, question: d.question ?? region.own!.question };
      this.regionOf.set(from, region.id);
      if (!this.places.has(region.id)) this.places.set(region.id, { doc, path: d.at });
      if (list) listed.push(region.id);
    });
    this.listed = listed;
  }

  /** Where each region lies, no region within itself, and the order among neighbours. */
  private parents(): void {
    const { model, report } = this;
    for (const { doc, d } of this.regionItems()) {
      const id = this.regionOf.get(d);
      if (id == null || !model.isOwn(id) || d.in === undefined) continue;
      const region = model.regions.get(id)!;
      const parent = d.in === null || d.in === '' ? null : this.region(doc, d.in, `${d.at}.in`);
      if (parent === undefined) continue;
      region.own = { ...region.own!, parent };
    }
    /* Those a document names first: there the circle was closed. */
    for (const region of [...model.regions.values()].sort((a, b) => Number(this.places.has(b.id)) - Number(this.places.has(a.id)))) {
      if (region.own === null) continue;
      const way = [region.id];
      for (let at = region.own.parent; at !== null; at = model.regions.get(at)?.own?.parent ?? null) {
        if (!way.includes(at)) { way.push(at); continue; }
        if (at === region.id) {
          const place = this.places.get(region.id);
          report.error(place?.doc ?? 0, place === undefined ? '' : `${place.path}.in`, 'regionCircle', { ring: [...way, region.id].map((r) => this.names.regionName(r)).join(' → ') });
          region.own = { ...region.own, parent: null };
        }
        break;
      }
    }
    const kids = new Map<RegionId | null, Region[]>();
    for (const r of model.regions.values()) if (r.own !== null) kids.set(r.own.parent, [...(kids.get(r.own.parent) ?? []), r]);
    const before = (a: Region, b: Region): number => a.own!.order - b.own!.order || a.own!.n - b.own!.n;
    for (const [parent, list] of kids) {
      const now = [...list].sort(before);
      const named = this.listed.map((id) => model.regions.get(id)!).filter((r) => r.own!.parent === parent);
      /* Those that lay here already; what comes from elsewhere or is new and stands in no list comes last. */
      const stood = now.filter((r) => r.entry?.data.own !== undefined && r.entry.data.own.parent === parent);
      const laid = arrange(stood, named, (r) => r.id);
      const then = [...laid, ...now.filter((r) => !laid.includes(r))];
      /* Only those are numbered anew whose number no longer fits. */
      then.forEach((r, i) => {
        const last = then[i - 1];
        if (r.own!.order === Number.MAX_SAFE_INTEGER || (last !== undefined && before(last, r) >= 0)) r.own = { ...r.own!, order: (last?.own!.order ?? 0) + 1 };
      });
    }
  }

  /** A region somebody names; `undefined`: there is none, and that is said. */
  private region(doc: number, ref: string, path: string): RegionId | undefined {
    const id = this.names.region(ref);
    if (id !== null) return id;
    if (this.unseen !== null) { this.unseen.add(ref); return this.makeUp(ref, 'region'); }
    this.missing(doc, path, ref, 'missingRegion');
    return undefined;
  }
  missing(doc: number, path: string, ref: string, code: 'missingRegion' | 'missingTower' | 'missingGroup'): void {
    const { handle } = split(ref);
    if (handle !== null && !handle.includes('/') && this.names.layer(handle) === null) this.report.error(doc, path, 'unknownHandle', { handle, known: this.names.layers.map((l) => l.handle).join(', ') });
    else this.report.error(doc, path, code, { name: ref });
  }

  /* -- Towers ---------------------------------------------------------------------------------------------- */

  private towerNames(): void {
    const { model, report } = this;
    const items = this.docs.flatMap(({ doc, d }): TowerItem[] => (d.kind === 'region' ? (d.towers ?? []).map((t) => ({ doc, d: t, region: d.region === undefined ? undefined : this.regionOf.get(d.region) ?? undefined }))
      : d.kind === 'tower' && d.tower !== undefined ? [{ doc, d: d.tower, region: d.region === undefined ? undefined : this.region(doc, d.region, 'region') }] : []));
    const own: (TowerItem & { readonly i: number })[] = [];
    /** By the place in the import, base towers and own ones together. */
    const found: { readonly one: TowerItem; readonly id: TowerId }[] = [];
    items.forEach((one, i) => {
      const { doc, d, region } = one;
      const id = this.base(doc, d.name, `${d.at}.name`, 'tower');
      if (id === undefined) { own.push({ ...one, i, d: { ...d, name: split(d.name).name } }); return; }
      if (id === null) return;
      found[i] = { one, id };
      for (const field of ['title', 'minutes', 'was'] as const) if (d[field] !== undefined) report.error(doc, `${d.at}.${field}`, 'baseFixed', { name: d.name, field });
      if (this.madeUp.has(id)) { this.partial.add(id); return; }
      const stands = model.world.towers.get(id)!.region;
      if (region !== undefined && region !== stands) report.error(doc, d.at, 'baseRegion', { name: d.name, region: this.names.regionName(stands) });
      model.adding(id, stands);
    });
    const rows = new Map([...model.rows.values()].filter((r) => model.isOwn(r.id)).map((r) => [r.name, r.id]));
    const made = new Map<string, TowerId>();
    pair(rows, own, report).forEach((had, k) => {
      const one = own[k]!;
      const { doc, d, region } = one;
      let id = had ?? made.get(d.name);
      if (id === undefined) {
        const whole = !empty(d.title);
        if (!whole && this.unseen === null) report.error(doc, `${d.at}.title`, 'missing', { field: 'title' });
        if (region === undefined && this.unseen === null && !report.has(doc, 'region')) report.error(doc, 'region', 'missing', { field: 'region' });
        const below = this.names.tower(d.name);
        if (below !== null && !model.isOwn(below)) report.warn(doc, `${d.at}.name`, 'nameBelow', { name: d.name, base: this.names.towerName(below) });
        id = model.newTower(region ?? this.nowhere(), { name: d.name, title: d.title ?? '', ways: [], groups: [], x: 0, y: 0, height: 0, minutes: d.minutes ?? 0 });
        made.set(d.name, id);
        if (this.unseen !== null && (!whole || d.groups === undefined || d.entrances === undefined)) { this.partial.add(id); this.unseen.add(d.name); }
      } else {
        if (d.title !== undefined && empty(d.title)) report.error(doc, `${d.at}.title`, 'missing', { field: 'title' });
        const row = model.rows.get(id)!;
        model.rows.set(id, { ...row, name: d.name, title: d.title ?? row.title, minutes: d.minutes ?? row.minutes });
        if (region !== undefined) model.place(id, region);
      }
      found[one.i] = { one, id };
    });
    const order = new Map<number, TowerId[]>();
    for (const { one: { doc, d }, id } of Object.values(found)) {
      const had = this.towers.get(id);
      if (had !== undefined) { report.error(doc, d.at, 'twice', { name: d.name, first: had.d.at }); continue; }
      this.towers.set(id, { doc, d });
      this.places.set(id, { doc, path: d.at });
      order.set(doc, [...(order.get(doc) ?? []), id]);
    }
    /* One document after the other, from what stood here before. */
    const laid = new Map<Region, readonly TowerId[]>();
    for (const list of order.values()) {
      const region = model.regions.get(model.home.get(list[0]!)!);
      if (region === undefined) continue;
      const here = new Set(region.towers);
      laid.set(region, arrange(laid.get(region) ?? region.towers.filter((t) => model.wasHome.get(t) === region.id), list.filter((t) => here.has(t)), (t) => t));
    }
    for (const [region, towers] of laid) region.towers = [...towers, ...region.towers.filter((t) => !towers.includes(t))];
  }
  /** For a tower whose region was not said or not found: only so that the rest can be checked too. */
  private nowhere(): RegionId { return this.makeUp('?', 'region'); }

  /** Made up while checking: a tower on the ground, or a region. */
  private makeUp(name: string, what: 'region' | 'tower'): string {
    const { model } = this;
    const known = what === 'region' ? [...model.regions.values()].find((r) => r.own?.name === `?${name}`)?.id : [...model.rows.values()].find((r) => r.name === `?${name}`)?.id;
    if (known !== undefined) return known;
    const id = what === 'region' ? model.newRegion({ name: `?${name}`, parent: null, order: Number.MAX_SAFE_INTEGER, title: '', question: '' }).id
      : model.newTower(this.makeUp('?', 'region'), { name: `?${name}`, title: '', ways: [[model.newInner()]], groups: [], x: 0, y: 0, height: 0, minutes: 0 });
    this.madeUp.add(id);
    return id;
  }

  tower(doc: number, ref: string, path: string): TowerId | null {
    const id = this.names.tower(ref);
    if (id !== null) return id;
    if (this.unseen !== null) { this.unseen.add(ref); return this.makeUp(ref, 'tower'); }
    this.missing(doc, path, ref, 'missingTower');
    return null;
  }

  async group(doc: number, ref: string, here: TowerId, path: string): Promise<GroupId | null> {
    const id = await this.names.group(ref, here);
    if (id !== null) return id;
    if (this.unseen !== null) {
      const at = ref.indexOf('/');
      const tower = at < 0 ? here : this.names.tower(ref.slice(0, at)) ?? this.makeUp(ref.slice(0, at), 'tower');
      if (this.madeUp.has(tower) || this.partial.has(tower)) { this.unseen.add(ref); return this.madeUpGroup(tower, ref.slice(at + 1)); }
    }
    this.missing(doc, path, ref, 'missingGroup');
    return null;
  }
  private async madeUpGroup(tower: TowerId, name: string): Promise<GroupId> {
    const { model } = this;
    const content = await model.content(tower);
    const had = content.groups.find((g) => g.name === `?${name}`);
    const n = had?.n ?? model.newInner();
    if (had === undefined) model.contents.set(tower, { ...content, groups: [...content.groups, { n, name: `?${name}`, title: '' }] });
    this.madeUp.add(`${tower}#${n}`);
    return `${tower}#${n}`;
  }

  /* -- Groups ---------------------------------------------------------------------------------------------- */

  private async groupNames(): Promise<void> {
    const { model, report } = this;
    for (const [id, { doc, d }] of this.towers) {
      const out = d.remove?.groups ?? [];
      if (d.groups === undefined && out.length === 0) continue;
      const content = await model.content(id);
      const below = model.isOwn(id) ? [] : (await this.names.groups(id)).filter((g) => g.layer !== model.L).map((g) => g.name);
      const had = new Map(content.groups.map((g) => [g.name, g]));
      const items = (d.groups ?? []).filter((g) => {
        if (out.includes(g.name)) report.error(doc, g.at, 'bothWays', { name: g.name });
        if (!below.includes(g.name) || had.has(g.name)) return true;
        report.error(doc, g.at, 'baseItem', { name: g.name, tower: d.name });
        return false;
      });
      const old = pair(had, items.map((g) => ({ doc, d: g })), report);
      const named = items.map((g, i): GroupContent => {
        if (old[i] === undefined ? empty(g.title) : g.title !== undefined && empty(g.title)) report.error(doc, `${g.at}.title`, 'missing', { field: 'title' });
        return { n: old[i]?.n ?? model.newInner(), name: g.name, title: g.title ?? old[i]?.title ?? '' };
      });
      out.forEach((name, i) => {
        const path = `${d.remove!.at}.groups[${i}]`;
        const g = had.get(name);
        if (g !== undefined) this.removedGroups.push({ tower: id, id: this.groupIdOf(id, g.n), n: g.n, name, doc, path });
        else if (below.includes(name)) report.error(doc, path, 'baseRemove', { name });
        else this.nothing(doc, `${d.remove!.at}.groups`, i, name);
      });
      const gone = new Set(this.removedGroups.filter((g) => g.tower === id).map((g) => g.n));
      model.contents.set(id, { ...content, groups: arrange(content.groups.filter((g) => !gone.has(g.n)), named, (g) => g.n) });
      items.forEach((g, i) => this.places.set(this.groupIdOf(id, named[i]!.n), { doc, path: g.at }));
    }
    for (const g of this.removedGroups) this.targets.push({ what: 'group', id: g.id, name: `${this.names.towerName(g.tower)}/${g.name}`, doc: g.doc, path: g.path });
  }
  private groupIdOf(tower: TowerId, n: number): GroupId { return this.model.isOwn(tower) ? `${tower}#${n}` : `${tower}#${this.model.L}:${n}`; }

  /* -- Taking away ----------------------------------------------------------------------------------------- */

  private async removals(): Promise<void> {
    const { model, names, report } = this;
    const foreign = (doc: number, name: string, path: string): boolean => {
      const { handle } = split(name);
      if (handle === null || names.layer(handle) === model.L) return false;
      report.error(doc, path, 'baseRemove', { name });
      return true;
    };
    for (const { doc, d } of this.docs) {
      if (d.kind === 'region') d.remove?.towers?.forEach((name, i) => {
        const path = `remove.towers[${i}]`;
        if (foreign(doc, name, path)) return;
        const id = names.tower(name);
        if (id === null || !model.isOwn(id)) { if (id !== null && this.unseen === null) report.error(doc, path, 'baseRemove', { name }); else this.nothing(doc, 'remove.towers', i, name); return; }
        if (this.towers.has(id)) { report.error(doc, path, 'bothWays', { name }); return; }
        const here = d.region === undefined ? undefined : this.regionOf.get(d.region);
        const stands = model.home.get(id)!;
        if (here !== undefined && here !== stands) { report.error(doc, path, 'removeElsewhere', { name, region: names.regionName(stands) }); return; }
        this.targets.push({ what: 'tower', id, name, doc, path });
        model.dropTower(id);
      });
      if (d.kind === 'world') d.remove?.regions?.forEach((name, i) => {
        const path = `remove.regions[${i}]`;
        if (foreign(doc, name, path)) return;
        const id = names.region(name);
        if (id === null || !model.isOwn(id)) { if (id !== null && this.unseen === null) report.error(doc, path, 'baseRemove', { name }); else this.nothing(doc, 'remove.regions', i, name); return; }
        if (this.places.has(id)) { report.error(doc, path, 'bothWays', { name }); return; }
        const all = [id];
        for (const at of all) for (const r of model.regions.values()) if (r.own?.parent === at && !all.includes(r.id)) all.push(r.id);
        const inside = all.flatMap((r) => model.regions.get(r)?.towers ?? []);
        const said = inside.find((t) => this.towers.has(t)) ?? all.find((r) => r !== id && this.places.has(r));
        if (said !== undefined) { report.error(doc, path, 'bothWays', { name: this.towers.has(said) ? names.towerName(said) : names.regionName(said) }); return; }
        if (inside.length > 0 || all.length > 1) report.warn(doc, path, 'regionWithAll', { name, towers: inside.length, regions: all.length - 1 });
        for (const r of all) this.targets.push({ what: 'region', id: r, name: names.regionName(r), doc, path });
        for (const t of inside) { this.targets.push({ what: 'tower', id: t, name: names.towerName(t), doc, path }); model.dropTower(t); }
        for (const r of all) model.dropRegion(r);
      });
    }
  }
}
