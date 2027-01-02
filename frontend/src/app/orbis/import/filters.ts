/**
 * ORBIS IMPORT — THE FILTERS OF THE DOCUMENTS (documentation/orbis/FILTERS-DESIGN.md): which regions, towers, groups and questions they name and
 * leave out, laid onto the stored ones. As everywhere in the import a list adds and only `remove` takes away, so a curriculum can come region by
 * region. What this import deletes goes out of the filters by itself. `filterCheck.ts` says what is wrong with them.
 */

import { newId } from '../../core/ids';
import { FILTER_KIND, type FilterEntry, type FilterThings, type Named, type Words } from '../content/content';
import { Filters, groupsAsked, type Laid } from '../core/filters';
import { towerOf } from '../core/ids';
import type { GroupId, RegionId, TowerId } from '../core/types';
import { storedFilter } from '../store/readFilter';
import { filtersOf } from '../world/stack';
import type { RegionContent, World } from '../world/world';
import type { Apply, Said } from './apply';
import { pair } from './arrange';
import { said, type Changes } from './changes';
import type { WarningCode } from './findings';
import { THINGS } from './formats';
import { GONE, type Names } from './names';
import { same } from './same';
import type { Doc, DocFilter, DocThings, DocTitled, Listed } from './shape';

/** What this import deletes, by id: regions, towers, groups and questions. */
export async function goneIds({ model, targets, towers }: Apply): Promise<Set<string>> {
  const gone = new Set<string>(targets.map((x) => x.id));
  for (const [id, { d }] of towers) if (d.remove?.questions !== undefined) {
    const left = new Set((await model.content(id)).questions.map((q) => q.n));
    for (const q of (await model.wasContent(id))?.questions ?? []) if (!left.has(q.n)) gone.add(model.isOwn(id) ? `${id}?${q.n}` : `${id}?${model.L}:${q.n}`);
  }
  return gone;
}

export type OpenRegion = (region: RegionId) => Promise<RegionContent>;
const AT_ONCE = 8;
/** The contents of these regions, a few asked for at a time: a curriculum may touch thousands, and each is a request. None is kept. */
export async function* opened<T>(regions: ReadonlyMap<RegionId, T>, open: OpenRegion): AsyncGenerator<readonly [RegionContent, T]> {
  const all = [...regions];
  for (let i = 0; i < all.length; i += AT_ONCE) yield* await Promise.all(all.slice(i, i + AT_ONCE).map(async ([region, its]) => [await open(region), its] as const));
}
/** Names said in one line; more are only counted. */
const NAMES = 12;
export const shortList = (names: readonly string[], most = NAMES): string => names.slice(0, most).join(', ') + (names.length > most ? ' …' : '');

const NOTHING: FilterThings = { regions: [], towers: [], groups: [], questions: [] };
const each = async (make: (key: Listed) => Promise<readonly string[]> | readonly string[]): Promise<FilterThings> => ({ regions: await make('regions'), towers: await make('towers'), groups: await make('groups'), questions: await make('questions') });
export const nameOf = (names: Names, key: Listed, id: string): Promise<string> | string => (key === 'regions' ? names.regionName(id) : key === 'towers' ? names.towerName(id) : names.groupName(id, ''));

/** The document of one filter. `seen`: only what can be named here; what somebody may not read is left out without a word. */
export async function filterJson(names: Names, f: FilterThings & Partial<FilterEntry> & { readonly name: string }, seen = false): Promise<Record<string, unknown>> {
  const lists = async (things: FilterThings): Promise<Record<string, unknown>> => {
    const out: Record<string, unknown> = {};
    for (const key of THINGS) {
      const all: string[] = [];
      for (const id of things[key]) all.push(await nameOf(names, key, id));
      const its = seen ? all.filter((n) => !n.includes(GONE)) : all;
      if (its.length > 0) out[key] = its;
    }
    return out;
  };
  const except = await lists(f.except ?? NOTHING);
  return {
    name: f.name, title: f.title ?? '', ...(f.for === undefined ? {} : { for: f.for }), ...(f.curriculum === undefined ? {} : { curriculum: f.curriculum, subject: f.subject, class: f.class, ...(f.since === undefined ? {} : { since: f.since }) }),
    ...await lists(f), ...(Object.keys(except).length === 0 ? {} : { except })
  };
}

export class FilterDocs {
  /** The filters of the opened layer as they are to be, by the id of their entry, in the order of their making. */
  readonly now = new Map<string, FilterEntry>();
  /** Those a document speaks of. */
  readonly said = new Map<string, Said<DocFilter>>();
  /** Checked alone: they name something nobody can see. */
  readonly unsure = new Set<string>();
  private readonly fresh = new Set<string>();
  private readonly was: ReadonlyMap<string, { readonly data: FilterEntry }>;

  /** `own`: the filters to begin with; those of the opened layer. */
  constructor(private readonly a: Apply, own: ReadonlyMap<string, { readonly data: FilterEntry }>) {
    this.was = own;
    for (const [id, { data }] of own) this.now.set(id, data);
  }

  async run(docs: readonly { readonly doc: number; readonly d: Doc }[]): Promise<void> {
    const { a, now } = this;
    const items: Said<DocFilter>[] = [], first = new Map<string, string>();
    const out = new Map<string, { readonly doc: number; readonly path: string }>();
    for (const { doc, d } of docs) if (d.kind === 'filter') {
      d.remove?.filters?.forEach((name, i) => out.set(name, { doc, path: `remove.filters[${i}]` }));
      for (const f of d.filters ?? []) {
        const at = first.get(f.name);
        if (at !== undefined) { a.report.error(doc, f.at, 'twice', { name: f.name, first: at }); continue; }
        first.set(f.name, f.at);
        items.push({ doc, d: f });
      }
    }
    if (items.length > 0 || out.size > 0) {
      const byName = new Map([...now].map(([id, f]) => [f.name, id]));
      for (const [name, { doc, path }] of out) {
        const id = byName.get(name);
        if (first.has(name)) a.report.error(doc, path, 'bothWays', { name });
        else if (id !== undefined) now.delete(id);
        else if (a.unseen === null) a.report.warn(doc, path, 'nothingToRemove', { name }); else a.unseen.add(name);
      }
      const at = Date.now();
      const old = pair(byName, items, a.report);
      for (const [i, one] of items.entries()) {
        /* New ones made together keep the order of the document: ids are as old as their time. */
        const id = old[i] ?? newId(new Date(at + i));
        if (old[i] === undefined) this.fresh.add(id);
        this.said.set(id, one);
        now.set(id, await this.lay(one, id, now.get(id)));
      }
      this.titles();
      this.steps();
    }
    await this.tidy();
  }

  /* -- One filter ---------------------------------------------------------------------------------------------- */

  private async lay({ doc, d }: Said<DocFilter>, id: string, old: FilterEntry | undefined): Promise<FilterEntry> {
    const { a } = this, say = a.say(doc);
    for (const field of ['title', 'for'] as const) {
      const words = d[field];
      if (words !== undefined ? said(words, '').trim() !== '' : old !== undefined) continue;
      if (words === undefined && a.unseen !== null) a.unseen.add(d.name); else say.error(`${d.at}.${field}`, 'missing', { field });
    }
    const found = async (things: DocThings | undefined, had: FilterThings): Promise<FilterThings> => each(async (key) => {
      const ids: string[] = [];
      for (const [i, ref] of (things?.[key] ?? []).entries()) { const one = await this.find(doc, key, ref, `${things!.at}.${key}[${i}]`, had[key], id); if (one !== null && !ids.includes(one)) ids.push(one); }
      return ids;
    });
    const had = old ?? { ...NOTHING, except: NOTHING };
    const all = await each((key) => [...had[key], ...had.except[key]]);
    const named = await found(d, all), except = await found(d.except, all), out = await found(d.remove, all);
    for (const key of THINGS) {
      const both = async (list: readonly string[], against: readonly string[], path: string): Promise<void> => { for (const x of list) if (against.includes(x)) say.error(path, 'filterBothWays', { name: await nameOf(a.names, key, x) }); };
      await both(except[key], named[key], `${d.except?.at}.${key}`);
      await both(out[key], [...named[key], ...except[key]], `${d.remove?.at}.${key}`);
      for (const x of out[key]) if (!all[key].includes(x)) say.warn(`${d.remove!.at}.${key}`, 'nothingToRemove', { name: await nameOf(a.names, key, x) });
    }
    /* Named now and left out before, or the other way round: what is said now holds. */
    const lay = (was: FilterThings, plus: FilterThings, minus: FilterThings): Promise<FilterThings> => each((key) => {
      const less = new Set([...out[key], ...minus[key]]);
      return [...new Set([...was[key].filter((x) => !less.has(x)), ...plus[key]])];
    });
    return {
      v: 1, name: d.name, title: d.title ?? old?.title ?? '', for: d.for ?? old?.for ?? '', ...this.step(doc, d, old), ...await lay(had, named, except), except: await lay(had.except, except, named),
      ...(old?.more === undefined ? {} : { more: old.more }), ...(old?.less === undefined ? {} : { less: old.less })
    };
  }

  private async find(doc: number, key: Listed, ref: string, path: string, had: readonly string[], filter: string): Promise<string | null> {
    const { a } = this, { names, report } = a;
    /* `gone:` stands before the id, for a group or a question whole. */
    if (ref.startsWith(GONE) && had.includes(ref.slice(GONE.length))) { report.warn(doc, path, 'goneKept', { ref }); return ref.slice(GONE.length); }
    const id = key === 'regions' ? names.region(ref) : key === 'towers' ? names.tower(ref) : !ref.includes('/') ? null : key === 'groups' ? await names.group(ref, '') : await names.question(ref, '');
    if (id !== null) return id;
    const inner = key === 'groups' || key === 'questions';
    if (a.unseen !== null && (!inner || ref.includes('/'))) {
      const tower = inner ? names.tower(ref.slice(0, ref.indexOf('/'))) : null;
      if (tower === null || a.partial.has(tower) || a.madeUp.has(tower)) { a.unseen.add(ref); this.unsure.add(filter); return null; }
    }
    a.missing(doc, path, ref, key === 'regions' ? 'missingRegion' : key === 'towers' ? 'missingTower' : key === 'groups' ? 'missingGroup' : 'missingQuestion');
    return null;
  }

  /** Curriculum, subject and class: all three, or none. `curriculum: null` makes an extra of it. */
  private step(doc: number, d: DocFilter, old: FilterEntry | undefined): Pick<FilterEntry, 'curriculum' | 'subject' | 'class' | 'since'> {
    const { a } = this;
    if (d.curriculum === null) {
      for (const field of ['subject', 'class', 'since'] as const) if (d[field] != null) a.report.error(doc, `${d.at}.${field}`, 'filterBothWays', { name: field });
      return {};
    }
    if (d.curriculum === undefined && d.subject === undefined && d.class === undefined && d.since == null && old?.curriculum === undefined) return {};
    const named = (x: DocTitled | undefined, before: Named | undefined): Named | undefined => (x === undefined ? before : { name: x.name, title: x.title ?? (before?.name === x.name ? before.title : '') });
    const curriculum = named(d.curriculum, old?.curriculum), subject = named(d.subject, old?.subject), at = d.class ?? old?.class;
    const since = d.since === null ? undefined : d.since ?? old?.since;
    if (curriculum !== undefined && subject !== undefined && at !== undefined) return { curriculum, subject, class: at, ...(since === undefined ? {} : { since }) };
    for (const [field, value] of [['curriculum', curriculum], ['subject', subject], ['class', at]] as const) {
      if (value !== undefined || a.report.has(doc, `${d.at}.${field}`)) continue;
      if (a.unseen !== null && old === undefined && d.title === undefined) a.unseen.add(d.name); else a.report.error(doc, `${d.at}.${field}`, 'missing', { field });
    }
    return {};
  }

  /** A curriculum and a subject have one title in all filters: the one said last; one that says none takes what is known. */
  private titles(): void {
    const key = (c: string, s?: string): string => JSON.stringify([c, s ?? null]);
    const known = new Map<string, Words>();
    for (const f of this.a.model.world.filters) if (f.track !== undefined) { known.set(key(f.curriculum!), f.track.curriculum); known.set(key(f.curriculum!, f.subject), f.track.subject); }
    for (const f of this.now.values()) if (f.curriculum !== undefined) { if (f.curriculum.title !== '') known.set(key(f.curriculum.name), f.curriculum.title); if (f.subject!.title !== '') known.set(key(f.curriculum.name, f.subject!.name), f.subject!.title); }
    for (const [id, { d }] of this.said) {
      const f = this.now.get(id)!;
      if (f.curriculum === undefined) continue;
      if (d.curriculum?.title !== undefined) known.set(key(f.curriculum.name), d.curriculum.title);
      if (d.subject?.title !== undefined) known.set(key(f.curriculum.name, f.subject!.name), d.subject.title);
    }
    for (const [id, f] of this.now) if (f.curriculum !== undefined) {
      const curriculum = { name: f.curriculum.name, title: known.get(key(f.curriculum.name)) ?? f.curriculum.name };
      const subject = { name: f.subject!.name, title: known.get(key(f.curriculum.name, f.subject!.name)) ?? f.subject!.name };
      if (!same([curriculum, subject], [f.curriculum, f.subject])) this.now.set(id, { ...f, curriculum, subject });
    }
  }

  private steps(): void {
    const by = new Map<string, string>();
    for (const [id, f] of [...this.now].sort((x, y) => Number(this.said.has(x[0])) - Number(this.said.has(y[0])))) if (f.curriculum !== undefined) {
      const key = JSON.stringify([f.curriculum.name, f.subject!.name, f.class]), other = by.get(key);
      if (other === undefined) { by.set(key, f.name); continue; }
      const one = this.said.get(id);
      if (one !== undefined) this.a.report.error(one.doc, `${one.d.at}.class`, 'filterStepTwice', { name: f.name, other, curriculum: f.curriculum.name, subject: f.subject!.name, class: f.class! });
    }
  }

  /** What this import deletes, no filter names any more. */
  private async tidy(): Promise<void> {
    const gone = await goneIds(this.a);
    if (gone.size === 0) return;
    const clean = (x: FilterThings): Promise<FilterThings> => each((key) => (x[key].some((id) => gone.has(id) || gone.has(towerOf(id))) ? x[key].filter((id) => !gone.has(id) && !gone.has(towerOf(id))) : x[key]));
    for (const [id, f] of this.now) { const next = { ...f, ...await clean(f), except: await clean(f.except) }; if (!same(next, f)) this.now.set(id, next); }
  }

  /* -- What changes --------------------------------------------------------------------------------------------- */

  async changes(to: Changes): Promise<void> {
    const { model, names, world } = this.a, { language } = world;
    const once = async (key: Listed, id: string): Promise<string> => {
      const now = await nameOf(names, key, id);
      if (!now.includes(GONE)) return now;
      /* What goes with this import still has its name. */
      if (key === 'regions') return model.gone.regions.get(id)?.own?.name ?? now;
      const row = model.wasRows.get(towerOf(id));
      if (key === 'towers' || row === undefined) return row?.name ?? now;
      const inner = (await model.wasContent(towerOf(id)))?.[key].find((x) => id.endsWith(`${key === 'groups' ? '#' : '?'}${x.n}`));
      return inner === undefined ? now : `${row.name}/${inner.name}`;
    };
    const list = async (key: Listed, ids: readonly string[]): Promise<string[]> => { const out: string[] = []; for (const id of ids.slice(0, NAMES)) out.push(await once(key, id)); return ids.length > NAMES ? [...out, `… (${ids.length})`] : out; };
    for (const [id, f] of this.now) {
      const title = said(f.title, language), old = this.was.get(id)?.data;
      if (old === undefined) { to.put('new', 'filter', f.name, { title, holds: { regions: f.regions.length, towers: f.towers.length, groups: f.groups.length, questions: f.questions.length } }); continue; }
      if (f === old) continue;
      if (f.name !== old.name) to.put('renamed', 'filter', f.name, { title, from: old.name });
      const fields: string[] = (['title', 'for', 'curriculum', 'subject', 'class', 'since'] as const).filter((k) => !same(f[k] ?? null, old[k] ?? null));
      const adds: Record<string, readonly string[]> = {}, removes: Record<string, readonly string[]> = {};
      const compare = async (field: string, now: FilterThings, was: FilterThings, keys: readonly Listed[]): Promise<void> => {
        const more: string[] = [], less: string[] = [];
        for (const key of keys) {
          const [a, b] = [new Set(now[key]), new Set(was[key])];
          more.push(...await list(key, now[key].filter((x) => !b.has(x))));
          less.push(...await list(key, was[key].filter((x) => !a.has(x))));
        }
        if (more.length > 0) adds[field] = more;
        if (less.length > 0) removes[field] = less;
        if (more.length + less.length > 0) fields.push(field);
      };
      for (const key of THINGS) await compare(FIELD[key], f, old, [key]);
      await compare('except', f.except, old.except, THINGS);
      if (fields.length > 0) to.put('changed', 'filter', f.name, { title, fields, ...(Object.keys(adds).length === 0 ? {} : { adds }), ...(Object.keys(removes).length === 0 ? {} : { removes }) });
    }
    for (const [id, { data }] of this.was) if (!this.now.has(id)) to.put('deleted', 'filter', data.name, { title: said(data.title, language) });
  }

  /* -- What follows from the questions ---------------------------------------------------------------------------- */

  get entries(): { readonly id: string; readonly entry: FilterEntry }[] { return [...this.now].map(([id, entry]) => ({ id, entry })); }

  /**
   * Which groups are there although no name says it, and which named ones are not, because of their questions (`FilterEntry.more`, `less`). Only
   * towers named in part are looked at; of a filter that stays as it was only the ones in `touched`. `all`: something beneath has changed too.
   */
  async derive(world: World, open: OpenRegion, touched: ReadonlySet<TowerId>, all: boolean): Promise<void> {
    if (this.now.size === 0) return;
    const todo = new Map<RegionId, { readonly laid: Laid; readonly tower: TowerId }[]>();
    const lists = new Map<string, { more: GroupId[]; less: GroupId[] }>();
    for (const laid of new Filters(world, this.entries.flatMap(({ id, entry }) => filtersOf({ id: world.id, filters: [{ id, entry }] }))).each()) {
      const { id } = laid.filter, f = this.now.get(id)!;
      const towers = new Set(laid.open()), anew = all || !same(plain(f), plain(this.was.get(id)?.data));
      const stays = (g: GroupId): boolean => !anew && towers.has(towerOf(g)) && !touched.has(towerOf(g));
      lists.set(id, { more: (f.more ?? []).filter(stays), less: (f.less ?? []).filter(stays) });
      for (const tower of towers) if (anew || touched.has(tower)) { const { region } = world.towers.get(tower)!; todo.set(region, [...(todo.get(region) ?? []), { laid, tower }]); }
    }
    for await (const [content, its] of opened(todo, open)) {
      for (const { laid, tower } of its) {
        const asked = groupsAsked(tower, (content.towers.get(tower)?.questions ?? []).flatMap((q) => content.questions.get(q.id) ?? []), laid.asks);
        const named = new Set(laid.named(tower)), to = lists.get(laid.filter.id)!;
        to.more.push(...[...asked].filter((g) => !named.has(g)));
        to.less.push(...[...named].filter((g) => !asked.has(g)));
      }
    }
    for (const [id, { more, less }] of lists) {
      const { more: _, less: __, ...f } = this.now.get(id)!;
      this.now.set(id, { ...f, ...(more.length === 0 ? {} : { more: more.sort() }), ...(less.length === 0 ? {} : { less: less.sort() }) });
    }
  }

  /** The entries to write and to remove. */
  written(): { readonly write: { readonly kind: string; readonly id: string; readonly data: object }[]; readonly remove: string[] } {
    const { L } = this.a.model;
    return {
      write: [...this.now].filter(([id, f]) => !same(f, this.was.get(id)?.data)).map(([id, f]) => ({ kind: FILTER_KIND, id, data: storedFilter(f, L) })),
      remove: [...this.was.keys()].filter((id) => !this.now.has(id))
    };
  }
  warn(id: string, code: WarningCode, values: Record<string, string | number>): void { const one = this.said.get(id); this.a.report.warn(one?.doc ?? 0, one?.d.at ?? '', code, { name: this.now.get(id)!.name, ...values }); }
}
/** Beside the fields of a tower, where “questions” means their order. */
const FIELD: Readonly<Record<Listed, string>> = { regions: 'theRegions', towers: 'theTowers', groups: 'theGroups', questions: 'theQuestions' };
const plain = (f: FilterEntry | undefined): unknown => (f === undefined ? null : { ...f, more: undefined, less: undefined });
