/**
 * ORBIS IMPORT — WHAT A DOCUMENT CHANGES, in things a person knows: by comparing what was with what is to be. So a document that says what is
 * there already changes nothing, however it is written.
 */

import { t as say, type T } from '../../core/i18n';
import type { BridgeContent, EntranceContent, PictureContent, QuestionContent, Slide, TowerContent, Words } from '../content/content';
import { readInnerId, towerOf } from '../core/ids';
import type { GroupId, RegionId, TowerId } from '../core/types';
import type { Apply } from './apply';
import { emptyContent } from './model';
import { same } from './same';

export type Act = 'new' | 'changed' | 'deleted' | 'renamed' | 'moved';
export type ThingKind = 'filter' | 'story' | 'step' | 'medium' | 'world' | 'shelf' | 'region' | 'tower' | 'group' | 'question' | 'entrance' | 'bridge' | 'slide' | 'picture';
export interface PlanChange {
  readonly act: Act;
  readonly kind: ThingKind;
  readonly name: string;
  readonly title: string;
  /** The tower it is part of, or the region a tower stands in. */
  readonly within: string;
  /** `changed`: the fields of the document that are different. `order`: the things in it stand in another order. */
  readonly fields: readonly string[];
  /** `renamed`: the name before. `moved`: from where. */
  readonly from: string;
  /** `new` and `deleted`: what comes or goes with it. */
  readonly holds: Readonly<Partial<Record<'regions' | 'towers' | 'groups' | 'questions' | 'entrances' | 'slides' | 'bridges' | 'steps' | 'media', number>>>;
  /** `changed`: fields that are empty now, with the names of what stood there. A document that says `[]` takes away, and that is to be read. */
  readonly removes?: Readonly<Record<string, readonly string[]>>;
  /** The other way round, for a filter: what it names more. */
  readonly adds?: Readonly<Record<string, readonly string[]>>;
}

export const said = (words: Words | undefined, language: string): string => (words === undefined ? '' : typeof words === 'string' ? words : words[language] ?? Object.values(words)[0] ?? '');
const allSlides = (c: TowerContent): readonly Slide[] => [...c.slides, ...c.entrances.flatMap((e) => e.slides), ...c.bridges.flatMap((b) => b.slides)];

export class Changes {
  readonly list: PlanChange[] = [];
  readonly touched = new Set<TowerId>();
  /** Something of the world, a region or an order changed. */
  other = false;

  constructor(private readonly a: Apply) {}

  put(act: Act, kind: ThingKind, name: string, more: Partial<PlanChange> = {}): void {
    this.list.push({ act, kind, name, title: '', within: '', fields: [], from: '', holds: {}, ...more });
    this.other = true;
  }

  async run(): Promise<void> {
    await this.goneRegions();
    this.world();
    this.regions();
    const { model } = this.a;
    const touched = new Set([...this.a.towers.keys(), ...model.fresh.towers]);
    for (const id of touched) if (model.home.has(id) && !this.a.madeUp.has(id)) await this.tower(id);
    for (const [id, home] of model.gone.towers) {
      const row = model.wasRows.get(id);
      if (row === undefined) continue;
      const was = await model.wasContent(id) ?? emptyContent(id);
      this.touched.add(id);
      this.put('deleted', 'tower', row.name, { title: said(row.title, this.a.world.language), within: this.regionWas(home), holds: this.holds(was) });
    }
    this.order();
    await this.a.filters.changes(this);
    await this.a.stories.changes(this);
  }

  /** The first lines of all: a region goes with everything in it, and how much that is stands there. */
  private async goneRegions(): Promise<void> {
    const { regions, towers } = this.a.model.gone;
    const counts = new Map<RegionId, { towers: number; questions: number }>();
    const top = (id: RegionId): RegionId => { let at = id; for (let up = regions.get(at)?.own?.parent; up != null && regions.has(up); up = regions.get(at)?.own?.parent) at = up; return at; };
    for (const r of regions.values()) if (r.own !== null) counts.set(top(r.id), { towers: 0, questions: 0 });
    for (const [id, home] of towers) {
      const one = regions.has(home) ? counts.get(top(home)) : undefined;
      if (one === undefined) continue;
      one.towers += 1;
      one.questions += (await this.a.model.wasContent(id))?.questions.length ?? 0;
    }
    const all = [...regions.values()].filter((r) => r.own !== null);
    for (const r of [...all.filter((x) => counts.has(x.id)), ...all.filter((x) => !counts.has(x.id))]) this.put('deleted', 'region', r.own!.name, { title: said(r.own!.title, this.a.world.language), holds: counts.get(r.id) ?? {} });
  }

  private holds(c: TowerContent): PlanChange['holds'] {
    return { groups: c.groups.length, questions: c.questions.length, entrances: c.entrances.length, slides: allSlides(c).length, bridges: c.bridges.length };
  }
  private regionWas(id: string): string { return this.a.model.gone.regions.get(id)?.own?.name ?? this.a.names.regionName(id); }

  private world(): void {
    const { world, model } = this.a;
    const was = model.state.own.world.data;
    const fields = (['title', 'language', 'audience', 'viewpoint', 'spacing', 'cityLevel'] as const).filter((f) => !same(world[f], was[f]));
    if (fields.length > 0) this.put('changed', 'world', was.handle, { title: said(world.title, world.language), fields });
    const had = new Map(was.shelves.map((s) => [s.name, s]));
    for (const s of world.shelves) {
      const old = had.get(s.name);
      if (old === undefined) this.put('new', 'shelf', s.name); else if (!same(old, s)) this.put('changed', 'shelf', s.name, { fields: (['part', 'library'] as const).filter((f) => old[f] !== s[f]) });
    }
    for (const s of was.shelves) if (!world.shelves.some((x) => x.name === s.name)) this.put('deleted', 'shelf', s.name);
    if (!same(world.shelves.map((s) => s.name), was.shelves.map((s) => s.name))) this.other = true;
  }

  private regions(): void {
    const { model, names, world, madeUp } = this.a;
    const parent = (id: string | null): string => (id === null ? '' : names.regionName(id));
    for (const r of model.regions.values()) {
      if (r.own === null || madeUp.has(r.id)) continue;
      const was = r.entry?.data.own;
      const { own } = r;
      const title = said(own.title, world.language);
      if (was === undefined) { this.put('new', 'region', own.name, { title, within: parent(own.parent) }); continue; }
      if (was.name !== own.name) this.put('renamed', 'region', own.name, { title, from: was.name });
      if (was.parent !== own.parent) this.put('moved', 'region', own.name, { title, within: parent(own.parent), from: was.parent === null ? '' : this.regionWas(was.parent) });
      const fields: string[] = (['title', 'question'] as const).filter((f) => !same(was[f], own[f]));
      if (fields.length > 0) this.put('changed', 'region', own.name, { title, fields });
    }
  }

  /** Neighbours that change places: once for each list. */
  private order(): void {
    const { model, names, madeUp } = this.a;
    const mixed = (now: readonly string[], was: readonly string[]): boolean => { const both = now.filter((x) => was.includes(x)); return !same(both, was.filter((x) => now.includes(x))); };
    const own = [...model.regions.values()].filter((r) => r.own !== null && !madeUp.has(r.id));
    const kids = (of: (r: (typeof own)[number]) => { readonly parent: string | null; readonly order: number } | undefined): Map<string, string[]> => {
      const out = new Map<string, string[]>();
      for (const r of own.filter((x) => of(x) !== undefined).sort((x, y) => of(x)!.order - of(y)!.order || x.own!.n - y.own!.n)) { const key = of(r)!.parent ?? ''; out.set(key, [...(out.get(key) ?? []), r.id]); }
      return out;
    };
    const was = kids((r) => r.entry?.data.own);
    for (const [parent, list] of kids((r) => r.own!)) {
      if (!mixed(list, was.get(parent) ?? [])) continue;
      if (parent === '') this.put('changed', 'world', model.state.own.world.data.handle, { fields: ['order'] }); else this.put('changed', 'region', names.regionName(parent), { fields: ['order'] });
    }
    const top = model.world.layers[model.world.layers.length - 1]!;
    const seen = new Set([...this.a.towers.keys()].flatMap((t) => model.home.get(t) ?? []));
    for (const id of seen) {
      const region = model.regions.get(id)!;
      const before = (top.skeleton[id] ?? []).map((r) => r.id);
      if (before.length < 2 || !mixed(region.towers.filter((t) => model.rows.has(t)), before)) continue;
      this.put('changed', 'region', names.regionName(id), { fields: ['order'] });
      this.reordered.add(id);
    }
  }
  /** Regions whose towers changed places. */
  readonly reordered = new Set<RegionId>();

  private async emptied(tower: TowerId, field: 'needs' | 'covers', was: readonly string[], now: readonly unknown[]): Promise<Pick<PlanChange, 'removes'>> {
    if (now.length > 0 || was.length === 0) return {};
    const { names, model } = this.a;
    /* What goes in the same import still has its name. */
    const name = (id: TowerId): string => (model.home.has(id) || !model.isOwn(id) ? names.towerName(id) : model.wasRows.get(id)?.name ?? names.towerName(id));
    const group = async (id: GroupId): Promise<string> => {
      const at = towerOf(id), parts = readInnerId(id);
      const old = parts === null || parts.layer !== model.L ? undefined : (await model.wasContent(at))?.groups.find((g) => g.n === parts.n);
      const gone = old !== undefined && (!model.home.has(at) && model.isOwn(at) || !(await model.content(at)).groups.some((g) => g.n === old.n));
      return gone ? (at === tower ? old.name : `${name(at)}/${old.name}`) : names.groupName(id, tower);
    };
    return { removes: { [field]: await Promise.all(was.map((x) => (field === 'needs' ? name(x) : group(x)))) } };
  }

  private async tower(id: TowerId): Promise<void> {
    const { model, names, world, madeUp } = this.a;
    const now = await model.content(id);
    const row = model.rows.get(id);
    const own = model.isOwn(id);
    const name = names.towerName(id);
    const home = model.home.get(id)!;
    const title = said(own ? row?.title : model.world.towers.get(id)?.title, world.language);
    if (own && model.fresh.towers.has(id)) {
      this.touched.add(id);
      this.put('new', 'tower', name, { title, within: madeUp.has(home) ? '' : names.regionName(home), holds: this.holds(now) });
      return;
    }
    const was = await model.wasContent(id) ?? emptyContent(id);
    const old = model.wasRows.get(id);
    const before = this.list.length;
    const fields: string[] = [];
    if (own && old !== undefined && row !== undefined) {
      if (old.name !== row.name) this.put('renamed', 'tower', name, { title, from: old.name });
      if (!same(old.title, row.title)) fields.push('title');
      if (old.minutes !== row.minutes) fields.push('minutes');
    }
    if (own && model.wasHome.get(id) !== home) this.put('moved', 'tower', name, { title, within: names.regionName(home), from: this.regionWas(model.wasHome.get(id)!) });
    if (!same(was.rests ?? [], now.rests ?? [])) fields.push('rests');
    const language = world.language;
    const place = (c: TowerContent, n: number): string => (c.slides.some((s) => s.n === n) ? '' : `e${c.entrances.find((e) => e.slides.some((s) => s.n === n))?.n ?? ''}b${c.bridges.find((b) => b.slides.some((s) => s.n === n))?.n ?? ''}`);
    const lists: [ThingKind, string, readonly Item[], readonly Item[], (x: Item, y: Item) => string[]][] = [
      ['slide', 'slides', allSlides(was), allSlides(now), (x, y) => [...differ(x as Slide, y as Slide, (y as Slide).says === undefined ? ['text', 'says', 'drawing', 'image', 'audio', 'groups', 'picture'] : ['says', 'drawing', 'image', 'audio', 'groups', 'picture']), ...(place(was, x.n) === place(now, y.n) ? [] : ['place'])]],
      ['entrance', 'entrances', was.entrances, now.entrances, (x, y) => differ(x as EntranceContent, y as EntranceContent, ['title', 'needs'])],
      ['group', 'groups', was.groups, now.groups, (x, y) => differ(x as Item & { title: Words }, y as Item & { title: Words }, ['title'])],
      ['question', 'questions', was.questions, now.questions, (x, y) => differ(x as QuestionContent, y as QuestionContent, ['direct', 'covers', 'ask', 'audio', 'mistakes']).map((f) => (f === 'direct' ? 'groups' : f))],
      ['bridge', 'bridges', was.bridges, now.bridges, (x, y) => differ(x as BridgeContent, y as BridgeContent, ['to'])],
      ['picture', 'pictures', was.pictures ?? [], now.pictures ?? [], (x, y) => differ(x as PictureContent, y as PictureContent, ['board'])]
    ];
    for (const [kind, key, had, has, compare] of lists) {
      const by = new Map(had.map((x) => [x.n, x]));
      const more = (x: Item): Partial<PlanChange> => ({ within: name, title: said((x as { title?: Words }).title, language) });
      for (const x of has) {
        const o = by.get(x.n);
        if (o === undefined) { this.put('new', kind, x.name, more(x)); continue; }
        if (o.name !== x.name) this.put('renamed', kind, x.name, { ...more(x), from: o.name });
        const diff = compare(o, x);
        const removes = kind === 'entrance' ? await this.emptied(id, 'needs', (o as EntranceContent).needs, (x as EntranceContent).needs) : kind === 'question' ? await this.emptied(id, 'covers', (o as QuestionContent).covers.map(([g]) => g), (x as QuestionContent).covers) : {};
        if (diff.length > 0) this.put('changed', kind, x.name, { ...more(x), fields: diff, ...removes });
      }
      const left = new Set(has.map((x) => x.n));
      for (const o of had) if (!left.has(o.n)) this.put('deleted', kind, o.name, more(o));
      if (!same(has.filter((x) => by.has(x.n)).map((x) => x.n), had.filter((x) => left.has(x.n)).map((x) => x.n)) && !(kind === 'slide' && has.some((x) => by.has(x.n) && place(was, x.n) !== place(now, x.n)))) fields.push(key);
    }
    if (fields.length > 0) this.put('changed', 'tower', name, { title, fields });
    if (this.list.length > before || !same(was, now)) this.touched.add(id);
  }
}
interface Item { readonly n: number; readonly name: string }
const differ = <X extends object>(a: X, b: X, keys: readonly (keyof X & string)[]): string[] => keys.filter((k) => !same(a[k] ?? null, b[k] ?? null));

/** One line for a person: "New: tower “Inertia” (inertia), in newton: 2 questions, 1 group". */
export function changeLine(c: PlanChange, t: T | typeof say = say): string {
  const thing = c.title === '' ? t('orbisImport.change.name', { kind: t(`orbisImport.kind.${c.kind}`), name: c.name }) : t('orbisImport.change.titled', { kind: t(`orbisImport.kind.${c.kind}`), name: c.name, title: c.title });
  const holds = Object.entries(c.holds).filter(([, n]) => n > 0).map(([what, count]) => t(`orbisImport.count.${what}`, { count })).join(', ');
  const parts = [
    c.within === '' && c.act !== 'moved' ? '' : t('orbisImport.change.within', { within: c.within || t('orbisImport.change.world') }), c.act === 'moved' ? t('orbisImport.change.from', { from: c.from || t('orbisImport.change.world') }) : c.from === '' ? '' : t('orbisImport.change.was', { from: c.from }),
    c.fields.filter((f) => c.removes?.[f] === undefined && c.adds?.[f] === undefined).map((f) => t(`orbisImport.field.${f}`)).join(', '),
    ...Object.entries(c.adds ?? {}).map(([f, list]) => t('orbisImport.change.adds', { what: t(`orbisImport.field.${f}`), list: list.join(', ') })),
    ...Object.entries(c.removes ?? {}).map(([f, list]) => t('orbisImport.change.removes', { what: t(`orbisImport.field.${f}`), list: list.join(', ') })), holds
  ].filter((x) => x !== '');
  return t('orbisImport.change.line', { act: t(`orbisImport.act.${c.act}`), thing, more: parts.length === 0 ? '' : ` · ${parts.join(' · ')}` });
}
