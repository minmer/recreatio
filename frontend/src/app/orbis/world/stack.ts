/**
 * ORBIS — MERGING A STACK OF LAYERS (order section 5), from the base up.
 *
 * Each layer is read against what is finished beneath it. A reference counts only if it points to the same layer or a lower one, and
 * nothing of a layer is ever written onto a lower one except what the types allow to add. So the layers beneath look the same in
 * every world, whatever an upper one holds, and what is missing can only take away things of the layer that refers to it.
 *
 * What refers to something missing falls away with all that hangs on it, until nothing changes, and is listed (`Problem`). Nothing
 * is deleted: as soon as the missing thing is there again, everything is.
 */

import type { Circle, QuestionContent, RegionEntry, SkeletonRow } from '../content/content';
import { isIndependent } from '../core/covers';
import { heights } from '../core/graph';
import { groupId, layerOf, questionId, readInnerId, readTowerId, towerOf } from '../core/ids';
import type { Cover, Entrance, GroupId, LayerId, Mistake, Question, QuestionId, Reach, RegionId, TowerId } from '../core/types';
import { showUpper } from '../place/aside';
import { changedBelow, firmOf } from './firm';
import { rings } from './rings';
import type {
  From, Layers, OpenLayer, OverRegion, Problem, RegionContent, RegionFiles, World, WorldFilter, WorldRegion, WorldStory, WorldTower, WorldTowerContent
} from './world';

type Open<T> = { -readonly [K in keyof T]: T[K] };
type OpenTower = Open<Omit<WorldTower, 'entrances' | 'groups'>> & { entrances: Entrance[]; groups: GroupId[] };
type OpenRegionOf = Open<Omit<WorldRegion, 'land' | 'regions' | 'towers'>> & { land: Circle[]; regions: RegionId[]; towers: TowerId[] };

/** An entrance: `<n>`; one that an upper layer added: `<layer>:<n>`. */
export const entranceId = (tower: TowerId, n: number, layer: LayerId): string => (layerOf(tower) === layer ? String(n) : `${layer}:${n}`);
const compare = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);
/** Broken numbers must not send a search into the void. */
const sane = (n: number): number => (Number.isFinite(n) && Math.abs(n) < 1e8 ? n : 0);
const landOf = (land: readonly Circle[] | undefined): Circle[] => (land ?? []).filter((c) => sane(c.x) === c.x && sane(c.y) === c.y && sane(c.r) === c.r && c.r > 0);
const push = <K, V>(map: Map<K, V[]>, key: K, value: V): void => { const list = map.get(key); if (list === undefined) map.set(key, [value]); else list.push(value); };

/** The ways a layer opens: for its own towers all of them, for lower ones the added ones. */
interface Ways { readonly id: TowerId; readonly own: boolean; ways: Entrance[] }
interface Own extends Ways { readonly row: SkeletonRow; readonly region: RegionId }
interface Addition extends Ways { readonly groups: GroupId[]; height: number | null }

export function mergeWorld(layers: Layers): World {
  const regions = new Map<RegionId, OpenRegionOf>();
  const towers = new Map<TowerId, OpenTower>();
  const top: RegionId[] = [];
  const problems: Problem[] = [];
  const elsewhere = new Map<RegionId, { layer: LayerId; region: RegionId }[]>();
  const done: OpenLayer[] = [];

  for (const layer of layers) {
    if (done.some((l) => l.id === layer.id)) { problems.push({ code: 'twice', layer: layer.id, of: 'layer', at: layer.id, target: layer.id }); continue; }
    checkBase(layer, done, problems);
    addLayer(layer, done.length > 0, { regions, towers, top, problems, elsewhere });
    done.push(layer);
  }

  /* The stored heights hold no longer: the map is to show the right ones at once and never jump. */
  const firm = firmOf(done);
  if (firm < done.length) for (const [id, { height }] of heights([...towers.values()]).of) towers.get(id)!.height = height;

  const above = new Map<TowerId, TowerId[]>();
  for (const t of towers.values()) for (const e of t.entrances) for (const n of e.needs) {
    const list = above.get(n);
    if (list === undefined) above.set(n, [t.id]); else if (list[list.length - 1] !== t.id) list.push(t.id);
  }
  const opened = done[done.length - 1];
  return {
    id: opened?.id ?? '', title: opened?.world.title ?? '', language: opened?.world.language ?? '', layers: done, firm, regions, top, towers, above, problems, elsewhere, filters: done.flatMap(filtersOf), stories: done.flatMap(storiesOf)
  };
}

export const storiesOf = (layer: Pick<OpenLayer, 'id' | 'stories'>): WorldStory[] => (layer.stories ?? []).map(({ id, entry }) => ({ ...entry, id, layer: layer.id }));

/** A filter names what it wants; what is not there any more, `core/filters.ts` passes over. */
export const filtersOf = (layer: Pick<OpenLayer, 'id' | 'filters'>): WorldFilter[] => (layer.filters ?? []).map(({ id, entry }) => {
  const { v: _, curriculum, subject, class: at, ...rest } = entry;
  return { ...rest, id, layer: layer.id, ...(curriculum === undefined || subject === undefined || at === undefined ? {} : { curriculum: curriculum.name, subject: subject.name, class: at, track: { curriculum: curriculum.title, subject: subject.title } }) };
});

function checkBase(layer: OpenLayer, lower: readonly OpenLayer[], problems: Problem[]): void {
  const { base } = layer.world;
  const below = lower[lower.length - 1];
  const say = (code: Problem['code'], target: string): void => { problems.push({ code, layer: layer.id, of: 'layer', at: layer.id, target }); };
  if (below === undefined) { if (base !== undefined) say('base-missing', base.library); return; }
  if (base === undefined || base.library.toLowerCase() !== below.id.toLowerCase()) say('base-missing', base?.library ?? below.id);
  else {
    /* Also when only a layer further down is another one. A layer without anything in it has nothing to look through again. */
    const changed = layer.regions.length > 0 ? changedBelow(layer.world, lower) : base.state < below.world.state ? below.id : null;
    if (changed !== null) say('base-changed', changed);
  }
}

interface Merged {
  readonly regions: Map<RegionId, OpenRegionOf>;
  readonly towers: Map<TowerId, OpenTower>;
  readonly top: RegionId[];
  readonly problems: Problem[];
  readonly elsewhere: Map<RegionId, { layer: LayerId; region: RegionId }[]>;
}

/** Everything in `into` belongs to the layers beneath until the last step. */
function addLayer(layer: OpenLayer, upper: boolean, into: Merged): void {
  const { regions, towers } = into;
  const L = layer.id;
  const say = (code: Problem['code'], of: Problem['of'], at: string, target: string, follows = false, ring?: readonly TowerId[]): void => {
    into.problems.push({ code, layer: L, of, at, target, ...(follows ? { follows: true } : {}), ...(ring === undefined ? {} : { ring }) });
  };

  /* 1. Its own regions: those from which one gets up to the world itself. */
  const entries = new Map<RegionId, NonNullable<RegionEntry['own']>>();
  const over: { readonly region: RegionId; readonly land: Circle[]; readonly towers: ReadonlySet<TowerId> }[] = [];
  for (const entry of layer.regions) {
    if (entry.own !== undefined) {
      const id = `${L}:${entry.own.n}`;
      if (entries.has(id)) say('twice', 'region', id, id); else entries.set(id, entry.own);
    } else if (entry.over !== undefined) {
      const { region, land }: OverRegion = entry.over;
      over.push({ region, land: landOf(land), towers: new Set(entry.packs.flatMap((p) => p.towers.filter((t) => layerOf(t) !== L))) });
    }
  }
  const stands = new Map<RegionId, boolean>();
  /** The parents before their subregions. */
  const outside: RegionId[] = [];
  for (const start of entries.keys()) {
    const path: RegionId[] = [];
    const onPath = new Set<RegionId>();
    let at: RegionId | null = start;
    while (at !== null && entries.has(at) && !stands.has(at) && !onPath.has(at)) { path.push(at); onPath.add(at); at = entries.get(at)!.parent; }
    const loop = at !== null && onPath.has(at) ? path.indexOf(at) : -1;
    const ok = loop < 0 && (at === null || (entries.has(at) ? stands.get(at)! : regions.has(at)));
    for (let i = path.length - 1; i >= 0; i -= 1) {
      const id = path[i]!;
      stands.set(id, ok);
      if (ok) { outside.push(id); continue; }
      const parent = entries.get(id)!.parent ?? '';
      if (loop >= 0 && i >= loop) say('circle', 'region', id, parent); else say('missing-region', 'region', id, parent, entries.has(parent));
    }
  }
  const has = (region: RegionId): boolean => stands.get(region) ?? regions.has(region);

  /* 2. What it says about towers. */
  const own = new Map<TowerId, Own>();
  const added = new Map<TowerId, Addition>();
  const raw = new Set<TowerId>();
  const under = new Map<TowerId, RegionId>();
  const foreign = (id: TowerId, region: RegionId): Addition | null => {
    const tower = towers.get(id);
    if (tower === undefined) { if (!under.has(id)) { under.set(id, region); say('missing-tower', 'tower', id, id, !has(region)); } return null; }
    let one = added.get(id);
    if (one === undefined) added.set(id, one = { id, own: false, ways: [], groups: [], height: null });
    if (tower.region !== region) {
      const list = into.elsewhere.get(tower.region) ?? [];
      if (!list.some((e) => e.layer === L && e.region === region)) into.elsewhere.set(tower.region, [...list, { layer: L, region }]);
    }
    return one;
  };
  const emptied = new Set<RegionId>();
  for (const region of Object.keys(layer.skeleton).sort(compare)) for (const row of layer.skeleton[region]!) {
    const parts = readTowerId(row.id);
    if (parts === null) continue;
    const mine = parts.layer === L;
    const ways: Entrance[] = [];
    for (const [n, ...needs] of row.ways) {
      const id = mine ? String(n) : `${L}:${n}`;
      if (!ways.some((w) => w.id === id)) ways.push({ id, needs });
    }
    if (mine) {
      if (raw.has(row.id)) { say('twice', 'tower', row.id, row.id); continue; }
      raw.add(row.id);
      if (has(region)) own.set(row.id, { id: row.id, own: true, ways, row, region });
      else { emptied.add(region); say('missing-region', 'tower', row.id, region, entries.has(region) || over.some((o) => o.region === region)); }
      continue;
    }
    const one = foreign(row.id, region);
    if (one === null) continue;
    one.ways.push(...ways.filter((w) => !one.ways.some((x) => x.id === w.id)));
    for (const n of new Set(row.groups)) { const g = groupId(row.id, n, L); if (!one.groups.includes(g)) one.groups.push(g); }
    one.height = row.height;
  }
  for (const o of over) {
    for (const id of o.towers) foreign(id, o.region);
    if (!has(o.region) && (emptied.has(o.region) || [...o.towers].some((t) => under.has(t)))) say('missing-region', 'region', o.region, o.region);
  }

  /* 3. Entrances without what they need, towers without an entrance, circles: until nothing changes. */
  const exists = (id: TowerId): boolean => own.has(id) || towers.has(id);
  let dependants: Map<TowerId, Ways[]> | null = null;
  /** Whether it lost one. */
  const lack = (one: Ways): boolean => {
    if (one.ways.every((w) => w.needs.every(exists))) return false;
    one.ways = one.ways.filter((w) => {
      const need = w.needs.find((n) => !exists(n));
      if (need !== undefined) say('missing-tower', 'tower', one.id, need, raw.has(need));
      return need === undefined;
    });
    return true;
  };
  const settle = (): void => {
    const lost: TowerId[] = [];
    const drop = (one: Ways, before: boolean): void => {
      if (!one.own || one.ways.length > 0 || !own.delete(one.id)) return;
      say('no-entrance', 'tower', one.id, one.id, before);
      lost.push(one.id);
    };
    for (const one of [...own.values()]) { const before = one.ways.length > 0 || one.row.ways.length > 0; lack(one); drop(one, before); }
    for (const one of added.values()) lack(one);
    for (let id = lost.pop(); id !== undefined; id = lost.pop()) {
      if (dependants === null) {
        dependants = new Map();
        for (const one of [...own.values(), ...added.values()]) for (const w of one.ways) for (const n of w.needs) push(dependants, n, one);
      }
      for (const one of dependants.get(id) ?? []) if (lack(one)) drop(one, true);
    }
  };
  settle();
  /*
   * Beneath there is no circle, and lower towers need nothing of this layer except through an entrance it added to one. So first those
   * entrances go that close a circle through lower towers; what is left are circles among its own towers alone.
   */
  const cut = (list: ReadonlyMap<TowerId, Ways>, nodes: ReadonlyMap<TowerId, readonly Entrance[]>): void => {
    const found = rings(nodes);
    if (found === null) return;
    for (const [id, ring] of found.of) {
      const one = list.get(id);
      if (one === undefined) continue;
      one.ways = one.ways.filter((w) => {
        const need = w.needs.find((n) => found.of.get(n) === ring);
        if (need !== undefined) say('circle', 'tower', id, need, false, ring);
        return need === undefined;
      });
    }
    settle();
  };
  const upward = [...added.values()].filter((a) => a.ways.length > 0);
  if (upward.length > 0) {
    const nodes = new Map<TowerId, readonly Entrance[]>();
    for (const t of towers.values()) nodes.set(t.id, t.entrances);
    for (const one of own.values()) nodes.set(one.id, one.ways);
    for (const one of upward) nodes.set(one.id, [...nodes.get(one.id)!, ...one.ways]);
    cut(added, nodes);
  }
  cut(own, new Map([...own].map(([id, one]) => [id, one.ways])));

  /* 4. Where it is shown. */
  const kept = outside.map((id) => { const e = entries.get(id)!; return { id, parent: e.parent, land: landOf(e.land) }; });
  const shown = !upper ? null : showUpper({ regions, top: into.top, towers }, {
    regions: kept, further: over.filter((o) => o.land.length > 0 && regions.has(o.region)),
    towers: [...own.values()].filter((t) => regions.has(t.region)).map((t) => ({ id: t.id, region: t.region, x: sane(t.row.x), y: sane(t.row.y) }))
  });

  /* 5. Now it becomes part of the world. */
  const newIn = new Map<RegionId | null, RegionId[]>();
  for (const { id, parent, land } of kept) {
    const e = entries.get(id)!;
    const by = shown?.aside.get(id);
    regions.set(id, {
      id, layer: L, name: e.name, parent, order: e.order, title: e.title, question: e.question,
      land: by === undefined ? land : land.map((c) => ({ x: c.x + by.x, y: c.y + by.y, r: c.r })), regions: [], towers: [], ...(by === undefined ? {} : { aside: by })
    });
    push(newIn, parent, id);
  }
  for (const [parent, list] of newIn) {
    list.sort((a, b) => entries.get(a)!.order - entries.get(b)!.order || entries.get(a)!.n - entries.get(b)!.n);
    (parent === null ? into.top : regions.get(parent)!.regions).push(...list);
  }
  if (shown !== null) for (const [region, land] of shown.further) regions.get(region)!.land.push(...land);
  for (const t of own.values()) {
    const region = regions.get(t.region)!;
    const at = shown?.towers.get(t.id);
    const by = region.layer === L ? region.aside : undefined;
    region.towers.push(t.id);
    towers.set(t.id, {
      id: t.id, region: t.region, layer: L, name: t.row.name, title: t.row.title, entrances: t.ways, groups: [...new Set(t.row.groups)].map((n) => groupId(t.id, n)),
      x: at?.x ?? sane(t.row.x) + (by?.x ?? 0), y: at?.y ?? sane(t.row.y) + (by?.y ?? 0), height: t.row.height, minutes: t.row.minutes
    });
  }
  for (const a of added.values()) {
    const t = towers.get(a.id)!;
    t.entrances.push(...a.ways);
    t.groups.push(...a.groups);
    if (a.height !== null) t.height = a.height;
  }
}

/** The entries of a layer by region; a layer that is open never changes. */
const indexes = new WeakMap<OpenLayer, ReadonlyMap<RegionId, RegionEntry>>();
export function entriesOf(layer: OpenLayer): ReadonlyMap<RegionId, RegionEntry> {
  const had = indexes.get(layer);
  if (had !== undefined) return had;
  const index = new Map<RegionId, RegionEntry>();
  for (const e of layer.regions) { const id = e.own === undefined ? e.over?.region : `${layer.id}:${e.own.n}`; if (id !== undefined && !index.has(id)) index.set(id, e); }
  indexes.set(layer, index);
  return index;
}

/** All entries to open for a region, from the base up: those of the region itself and those that `elsewhere` names. */
export function partsOf(world: World, region: RegionId): { readonly layer: LayerId; readonly entry: RegionEntry }[] {
  const moved = world.elsewhere.get(region) ?? [];
  return world.layers.flatMap((l) => {
    const wanted = new Set([region, ...moved.filter((m) => m.layer === l.id).map((m) => m.region)]);
    return [...wanted].flatMap((r) => { const entry = entriesOf(l).get(r); return entry === undefined ? [] : [{ layer: l.id, entry }]; });
  });
}

/* -- One region ------------------------------------------------------------------------------------------- */

const share = (n: number): number => (Number.isFinite(n) ? Math.max(0, Math.min(1, n)) : 0);

/** The id as the world holds it; `null`: there is no such group. */
export function ofWorld(world: Pick<World, 'towers'>, id: GroupId, tower: TowerId = towerOf(id)): GroupId | null {
  const groups = world.towers.get(tower)?.groups;
  return groups?.[groups.indexOf(id)] ?? null;
}

/**
 * The content of a region from the packs given. With only some of the packs (on entering one tower) only their towers are in it, and
 * `silent` says nothing. Finished lists: those of `afresh` (`afresh.ts`), else the one of the highest layer that holds and has any; without one
 * the covers as written.
 */
export function mergeRegion(world: World, regionId: RegionId, files: readonly RegionFiles[], afresh?: ReadonlyMap<QuestionId, Reach>): RegionContent {
  const rank = new Map(world.layers.map((l, i) => [l.id, i]));
  const sorted = files.filter((f) => rank.has(f.layer)).sort((a, b) => rank.get(a.layer)! - rank.get(b.layer)!);
  const problems: Problem[] = [];
  const towers = new Map<TowerId, WorldTowerContent>();
  const questions = new Map<QuestionId, Question & { readonly reach: Reach }>();
  const byGroup = new Map<GroupId, QuestionId[]>();
  const spoken = new Set<GroupId>();

  /** The group in its one spelling, if it is there for somebody in the layer `from`. */
  const group = (id: string, from: number): GroupId | null => {
    const p = readInnerId(id);
    if (p === null || p.kind !== 'group' || (rank.get(p.layer) ?? Infinity) > from || (rank.get(layerOf(p.tower)) ?? Infinity) > from) return null;
    /* The world's own string, not the one just made: a large world has millions of them. */
    return ofWorld(world, groupId(p.tower, p.n, p.layer), p.tower);
  };
  const reachOf = (id: QuestionId, direct: readonly GroupId[], covers: readonly Cover[]): Reach => {
    const now = afresh?.get(id);
    if (now !== undefined) return now;
    for (let i = sorted.length - 1; i >= 0; i -= 1) {
      const list = sorted[i]!.reach?.reach[id];
      if (list === undefined || rank.get(sorted[i]!.layer)! >= world.firm) continue;
      return list.flatMap(([g, s]) => { const one = group(g, Infinity); return one === null || direct.includes(one) || !(share(s) > 0) ? [] : [{ group: one, share: share(s) }]; });
    }
    return [...covers].sort((a, b) => compare(a.group, b.group));
  };

  const seen = new Set<string>();
  for (const { layer, packs } of sorted) for (const pack of packs) for (const said of pack.towers) {
    const tower = world.towers.get(said.id);
    if (tower === undefined || tower.region !== regionId || seen.has(`${layer} ${said.id}`)) continue;
    if (rank.get(tower.layer)! > rank.get(layer)!) continue;
    seen.add(`${layer} ${said.id}`);
    const from: From = { layer };
    const say = (code: Problem['code'], of: Problem['of'], at: string, target: string): void => { problems.push({ code, layer, of, at, target }); };
    let t = towers.get(tower.id) as Lists | undefined;
    if (t === undefined) towers.set(tower.id, t = { id: tower.id, name: tower.name, title: tower.title, slides: [], entrances: [], groups: [], questions: [], bridges: [], pictures: [], rests: [] });
    t.slides.push(...said.slides.map((s) => ({ ...s, ...from })));
    for (const e of said.entrances) {
      const id = entranceId(tower.id, e.n, layer);
      const way = tower.entrances.find((w) => w.id === id);
      if (way !== undefined && !t.entrances.some((x) => x.id === id)) t.entrances.push({ ...e, needs: way.needs, ...from, id });
    }
    for (const g of said.groups) {
      const id = groupId(tower.id, g.n, layer);
      if (tower.groups.includes(id) && !t.groups.some((x) => x.id === id)) t.groups.push({ ...g, ...from, id });
    }
    for (const b of said.bridges) {
      if (world.towers.has(b.to) && (rank.get(layerOf(b.to)) ?? Infinity) <= rank.get(layer)!) t.bridges.push({ ...b, ...from }); else say('missing-tower', 'tower', tower.id, b.to);
    }
    t.pictures.push(...(said.pictures ?? []).map((p) => ({ ...p, ...from })));
    t.rests.push(...(said.rests ?? []).map((r) => ({ ...r, ...from })));
    for (const q of said.questions) {
      const id = questionId(tower.id, q.n, layer);
      if (questions.has(id)) continue;
      const got = ready(id, q, (g) => group(g, rank.get(layer)!), (code, target) => say(code, 'question', id, target));
      if (got === null) continue;
      questions.set(id, { ...got, reach: reachOf(id, got.direct, got.covers) });
      t.questions.push({ ...q, ...from, id });
      for (const g of got.direct) {
        push(byGroup, g, id);
        if (towerOf(g) === tower.id && isIndependent(got)) spoken.add(g);
      }
    }
  }
  const order = (ids: readonly string[]) => (a: { readonly id: string }, b: { readonly id: string }): number => ids.indexOf(a.id) - ids.indexOf(b.id);
  const silent: GroupId[] = [];
  for (const [id, t] of towers) {
    const tower = world.towers.get(id)!;
    (t as Lists).groups.sort(order(tower.groups));
    silent.push(...tower.groups.filter((g) => !spoken.has(g)));
  }
  return { id: regionId, towers, questions, byGroup, silent, problems };
}
type Lists = { -readonly [K in keyof WorldTowerContent]: WorldTowerContent[K] extends readonly (infer X)[] ? X[] : WorldTowerContent[K] };

/** A question for the core; `null`: it falls away. A cover that is missing only falls out of the list. */
function ready(id: QuestionId, q: QuestionContent, group: (id: string) => GroupId | null, say: (code: Problem['code'], target: string) => void): Question | null {
  const direct: GroupId[] = [];
  for (const g of q.direct) {
    const one = group(g);
    if (one === null) { say('missing-group', g); return null; }
    if (!direct.includes(one)) direct.push(one);
  }
  if (direct.length === 0) return null;
  const covers = new Map<GroupId, number>();
  for (const [g, s] of q.covers) {
    const one = group(g);
    if (one === null) say('missing-group', g);
    else if (!direct.includes(one) && share(s) > (covers.get(one) ?? 0)) covers.set(one, share(s));
  }
  const mistakes = q.mistakes.map((m): Mistake => ({
    answer: m.answer,
    loss: Object.fromEntries(Object.entries(m.loss).flatMap(([g, l]): [GroupId, number][] => { const one = group(g); return one !== null && direct.includes(one) ? [[one, share(l)]] : []; }))
  }));
  return { id, direct, covers: [...covers].map(([g, s]): Cover => ({ group: g, share: s })), mistakes };
}

