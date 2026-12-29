/**
 * ORBIS — WHAT IS COMPUTED ONCE FOR EVERYBODY (order 4.1, 4.2), after a change of one layer, the top one of `world`:
 * heights, finished covers (`reach`), what a group's questions have in common (`common`), and which regions refer to which (`uses`).
 *
 * Only what is affected is opened and computed, and the result is the same as computing everything anew:
 *   - a height can only change above a tower whose entrances changed;
 *   - the lists of a region depend on its own questions and on `common` of the groups they cover. So the changed regions are computed,
 *     and as long as a `common` comes out different, the regions covering that group follow, until nothing changes.
 *
 * A layer never writes below. Where something beneath has another value in this world, because this layer added an entrance or a
 * question, the value is stored with this layer (its `over` region); where it is the same, nothing is stored.
 *
 * `common` counts the questions of the group's own tower alone. So one that tests only another tower than the one it stands in would
 * be overlooked, and is an error. Questions across several towers take no part in finishing (`core/covers.ts`); so a circle through
 * them does no harm, and only circles through the others are errors.
 */

import type { ReachFile, RegionEntry } from '../content/content';
import { coverCircle, finishCovers, isIndependent, sameReach } from '../core/covers';
import { heights as standings, type Standing } from '../core/graph';
import { layerOf, questionId, towerOf } from '../core/ids';
import type { Cover, GroupId, LayerId, Question, QuestionId, Reach, RegionId, TowerId } from '../core/types';
import { firmOf } from './firm';
import { PackedLists } from './packed';
import { rings } from './rings';
import { entriesOf, mergeRegion, ofWorld } from './stack';
import { usesOf } from './uses';
import type { Problem, RegionFiles, World, WorldTower } from './world';

export type DeriveError =
  /** Each tower needs the next, the last one the first. */
  | { readonly code: 'need-circle'; readonly towers: readonly TowerId[] }
  /** Questions on each group cover the next, those on the last one the first. */
  | { readonly code: 'cover-circle'; readonly groups: readonly GroupId[] }
  /** A group without a question that depends on no other tower. */
  | { readonly code: 'no-own-question'; readonly group: GroupId }
  /** A question that tests only another tower than the one it stands in. */
  | { readonly code: 'stray-question'; readonly question: QuestionId; readonly tower: TowerId };

export interface DeriveInput {
  /** With the changed layer on top, its new entries and skeleton in it; the new files need not be named yet. */
  readonly world: World;
  /**
   * The same layers before the change. `null`: compute the whole layer anew — its first import, or a layer beneath has changed since
   * this one was computed (`base-changed`).
   */
  readonly before: World | null;
  /** Regions in which this layer changed, added or deleted something, also by moving a tower in or out. Not needed with `before: null`. */
  readonly changed: Iterable<RegionId>;
  /**
   * The files of a region from all layers (`partsOf`): `packs` as they are after the change, asked at most once for each region, and `reach` as
   * stored until now, asked again if the region is computed again.
   */
  readonly load: (region: RegionId, what: 'packs' | 'reach') => Promise<readonly RegionFiles[]>;
}
export interface Derived {
  /** With a circle the rest stays empty. */
  readonly errors: readonly DeriveError[];
  /** What of this layer's questions fell away in the regions opened, as `mergeRegion` says it. */
  readonly problems: readonly Problem[];
  /**
   * Only new values: for the layer's own towers into their rows; for lower ones into a row of the lower region (`OpenLayer`).
   * `same`: as in the layers beneath, so a row that says nothing else can go.
   */
  readonly heights: ReadonlyMap<TowerId, { readonly height: number; readonly same: boolean }>;
  /** Only files (`ReachFile`) that are other than the stored ones, as JSON: that takes the least room; `null`: none is needed any more. */
  readonly reach: ReadonlyMap<RegionId, string | null>;
  /** Only lists that are other than those in the entries of `world`. */
  readonly uses: ReadonlyMap<RegionId, readonly RegionId[]>;
}

const AT_ONCE = 8;
type Asked = Pick<Question, 'id' | 'direct' | 'covers'>;
type Lists = ReachFile['reach'];

/** The questions of a region, sorted out. */
interface Region {
  /** Those that finish a group of their own tower, and those across towers. */
  readonly home: readonly Asked[];
  readonly cross: readonly Asked[];
  readonly covered: ReadonlySet<GroupId>;
  readonly refs: readonly RegionId[];
  /** Questions of this layer that are not to be seen now: their lists stay as they are. */
  readonly hidden: readonly QuestionId[];
}
/** The stored lists of a region: of the layers beneath, and of this one. */
interface Stored { readonly below: { readonly reach: Lists; readonly common: Lists }; readonly mine: { readonly reach: Lists; readonly common: Lists } | null }

export async function derive(input: DeriveInput): Promise<Derived> {
  const { world, before, load } = input;
  const L = world.id;
  const errors: DeriveError[] = [];
  const problems: Problem[] = [];
  const none = { problems, heights: new Map(), reach: new Map(), uses: new Map() };

  const named = new Set<readonly TowerId[]>();
  for (const p of world.problems) if (p.layer === L && p.ring !== undefined && !named.has(p.ring)) { named.add(p.ring); errors.push({ code: 'need-circle', towers: p.ring }); }

  const top = world.layers[world.layers.length - 1];
  const entries = top === undefined ? new Map<RegionId, RegionEntry>() : entriesOf(top);
  const seeds = new Set(before === null ? entries.keys() : input.changed);
  /*
   * Layers beneath that have not looked themselves since something under them changed: their lists are not to be computed with, only compared
   * with, because whoever reads this world takes this layer's list or else theirs. So their regions are computed anew too.
   */
  const lower = world.layers.slice(0, -1);
  const anew = new Set(before === null ? [...lower.slice(firmOf(lower)).map((l) => l.id), L] : []);
  if (before === null) {
    for (const l of lower) if (anew.has(l.id)) for (const region of entriesOf(l).keys()) seeds.add(region);
    /* Additions that lie under an earlier region of their tower belong to where it stands now. */
    for (const [region, list] of world.elsewhere) if (list.some((e) => anew.has(e.layer))) seeds.add(region);
  }
  const first = [...seeds].filter((r) => world.regions.has(r));

  /* -- What is opened, once each ------------------------------------------------------------------------ */

  const regions = new Map<RegionId, Region>();
  /** Region → the opened ones that cover something in it. */
  const covering = new Map<RegionId, RegionId[]>();
  /** What this layer's part of a region refers to: taken at once, so that no pack is held (100,000 towers do not fit into the memory). */
  const refers = new Map<RegionId, readonly RegionId[]>();
  const open = async (id: RegionId): Promise<void> => {
    if (regions.has(id)) return;
    const files = await load(id, 'packs');
    const content = mergeRegion(world, id, files);
    problems.push(...content.problems.filter((p) => p.layer === L));
    const home: Asked[] = [];
    const cross: Asked[] = [];
    const covered = new Set<GroupId>();
    const refs = new Set<RegionId>();
    for (const [tower, t] of content.towers) for (const said of t.questions) {
      const q = content.questions.get(said.id)!;
      if (!isIndependent(q)) cross.push(q);
      else if (towerOf(q.direct[0]!) === tower) home.push(q);
      else { cross.push(q); if (said.layer === L) errors.push({ code: 'stray-question', question: q.id, tower: towerOf(q.direct[0]!) }); }
      for (const c of q.covers) { covered.add(c.group); refs.add(world.towers.get(towerOf(c.group))!.region); }
      const self = said.layer !== L ? undefined : said.covers.find(([g]) => said.direct.includes(g));
      if (self !== undefined) errors.push({ code: 'cover-circle', groups: [self[0]] });
    }
    const mine = files.filter((f) => f.layer === L).flatMap((f) => f.packs);
    const hidden = mine.flatMap((p) => p.towers.flatMap((t) => t.questions.map((q) => questionId(t.id, q.n, L)))).filter((q) => !content.questions.has(q));
    if (seeds.has(id)) for (const g of content.silent) if (groupLayer(g) === L) errors.push({ code: 'no-own-question', group: g });
    for (const r of refs) { const list = covering.get(r); if (list === undefined) covering.set(r, [id]); else list.push(id); }
    if (seeds.has(id)) {
      const needs = world.regions.get(id)!.towers.flatMap((t) => {
        const tower = world.towers.get(t)!;
        return tower.entrances.filter((e) => tower.layer === L || e.id.startsWith(`${L}:`)).flatMap((e) => e.needs);
      });
      const list = usesOf(world, id, needs, mine);
      if ([...(entries.get(id)?.uses ?? [])].sort().join(' ') !== list.join(' ')) refers.set(id, list);
    }
    regions.set(id, { home, cross, covered, refs: [...refs], hidden });
  };
  /** What the groups of a region have in common, as far as computed: only this is held, the files are read again when they are needed. */
  const commons = new Map<RegionId, PackedLists>();
  const openLists = async (id: RegionId): Promise<Stored> => {
    const rank = new Map(world.layers.map((l, i) => [l.id, i]));
    const files = [...await load(id, 'reach')].filter((f) => rank.has(f.layer)).sort((a, b) => rank.get(a.layer)! - rank.get(b.layer)!);
    const all = (from: (layer: LayerId) => boolean, part: 'reach' | 'common'): Lists => Object.assign({}, ...files.filter((f) => from(f.layer)).map((f) => f.reach?.[part] ?? {})) as Lists;
    const beneath = (l: LayerId): boolean => l !== L, own = (l: LayerId): boolean => l === L;
    const below = { reach: all(beneath, 'reach'), common: all(beneath, 'common') };
    const mine = files.some((f) => f.layer === L && f.reach !== undefined) ? { reach: all(own, 'reach'), common: all(own, 'common') } : null;
    if (!commons.has(id)) {
      const common = new Map<GroupId, Reach>();
      for (const [g, list] of Object.entries(all((l) => !anew.has(l), 'common'))) common.set(ofWorld(world, g) ?? g, clean(list));
      commons.set(id, new PackedLists(common));
    }
    return { below, mine };
  };
  const clean = (list: Lists[string]): Reach => list.flatMap(([g, share]): Cover[] => { const group = ofWorld(world, g); return group === null ? [] : [{ group, share }]; });
  const each = async (ids: readonly RegionId[], one: (id: RegionId) => Promise<unknown>): Promise<void> => {
    for (let i = 0; i < ids.length; i += AT_ONCE) await Promise.all(ids.slice(i, i + AT_ONCE).map(one));
  };

  await each(first, open);

  /* -- Circles: one can only run through regions that refer to each other in a circle ------------------- */

  const uses = new Map<RegionId, Set<RegionId>>();
  for (const l of world.layers) for (const [id, e] of entriesOf(l)) uses.set(id, new Set([...(uses.get(id) ?? []), ...e.uses]));
  const refsOf = (id: RegionId): readonly RegionId[] => regions.get(id)?.refs ?? [...(uses.get(id) ?? [])];
  const knots = rings(new Map([...world.regions.keys()].map((id) => [id, [{ id: '', needs: refsOf(id).filter((r) => r !== id) }]])));
  if (knots !== null) {
    const touched = new Set(first.flatMap((id) => { const k = knots.of.get(id); return k === undefined ? [] : [k]; }));
    await each([...knots.of].filter(([, k]) => touched.has(k)).map(([id]) => id), open);
  }
  const covers = new Map<GroupId, Set<GroupId>>();
  for (const r of regions.values()) for (const q of r.home) for (const g of q.direct) {
    const list = covers.get(g) ?? new Set<GroupId>();
    covers.set(g, list);
    for (const c of q.covers) list.add(c.group);
  }
  const circle = coverCircle(first.flatMap((r) => regions.get(r)!.home.flatMap((q) => q.direct)), (g) => [...(covers.get(g) ?? [])]);
  if (circle !== null) errors.push({ code: 'cover-circle', groups: circle });
  if (errors.some((e) => e.code === 'need-circle' || e.code === 'cover-circle')) return { ...none, errors };

  /* -- Finished lists ------------------------------------------------------------------------------------ */

  const inverse = new Map<RegionId, RegionId[]>();
  for (const [id, list] of uses) for (const to of list) { const had = inverse.get(to); if (had === undefined) inverse.set(to, [id]); else had.push(id); }
  /** Regions with a cover on one of these groups of `region`; not yet opened ones on suspicion. */
  const follow = (region: RegionId, groups: readonly GroupId[]): RegionId[] => [...new Set([...(inverse.get(region) ?? []), ...(covering.get(region) ?? [])])]
    .filter((r) => r !== region && world.regions.has(r) && (regions.get(r) === undefined || groups.some((g) => regions.get(r)!.covered.has(g))));
  /** The file this layer is to have for a region; `undefined`: the one it has. */
  function fileOf(lists: ReadonlyMap<QuestionId, Reach>, common: ReadonlyMap<GroupId, Reach>, hidden: readonly QuestionId[], { below, mine }: Stored): string | null | undefined {
    const now = { reach: other(lists, (q) => groupLayer(q) === L, below.reach), common: other(common, (g) => groupLayer(g) === L, below.common) };
    let late = false;
    for (const q of hidden) { const kept = mine?.reach[q]; if (kept !== undefined) { now.reach[q] = kept; late = true; } }
    const file: ReachFile = { v: 1, reach: late ? byKey(now.reach) : now.reach, common: now.common };
    if (Object.keys(file.reach).length === 0 && Object.keys(file.common).length === 0) return mine === null ? undefined : null;
    return mine === null || JSON.stringify([byKey(mine.reach), byKey(mine.common)]) !== JSON.stringify([file.reach, file.common]) ? JSON.stringify(file) : undefined;
  }
  const queue = new Set(inOrder(first, refsOf));
  for (const r of seeds) if (!world.regions.has(r)) for (const next of inverse.get(r) ?? []) if (world.regions.has(next)) queue.add(next);
  const reach = new Map<RegionId, string | null>();
  const commonOf = (g: GroupId): Reach | undefined => commons.get(world.towers.get(towerOf(g))?.region ?? '')?.get(g);
  for (const id of queue) {
    queue.delete(id);
    await open(id);
    const region = regions.get(id)!;
    const [stored] = await Promise.all([openLists(id), each(region.refs.filter((r) => r !== id && !commons.has(r)), openLists)]);
    const groups = world.regions.get(id)!.towers.flatMap((t) => world.towers.get(t)!.groups);
    const own = finishCovers({ questions: region.home, groups, commonOf });
    const mine = new Map(commons.get(id)!);
    const there = new Set(groups);
    const vanished = [...mine].filter(([g, list]) => !there.has(g) && list.length > 0).map(([g]) => g);
    for (const g of [...mine.keys()]) if (!there.has(g)) mine.delete(g);
    for (const [g, list] of own.common) mine.set(g, list);
    commons.set(id, new PackedLists(mine));
    /* Only now: these may cover groups of this very region. */
    const across = finishCovers({ questions: region.cross, groups: [], commonOf });
    const file = fileOf(new Map([...own.reach, ...across.reach]), mine, region.hidden, stored);
    if (file === undefined) reach.delete(id); else reach.set(id, file);
    const changed = [...own.changed, ...vanished];
    /* A region that has to come again goes to the end of the queue; without a circle this ends. */
    if (changed.length > 0) for (const next of follow(id, changed)) { queue.delete(next); queue.add(next); }
  }

  return { errors, problems, heights: newHeights(world, before), reach, uses: refers };
}

/** The layer a group or question comes from; the same as `readInnerId(id).layer` for ids in their one spelling. */
function groupLayer(id: GroupId | QuestionId): LayerId {
  const inner = id.slice(towerOf(id).length + 1);
  const at = inner.lastIndexOf(':');
  return at < 0 ? layerOf(towerOf(id)) : inner.slice(0, at);
}
const byKey = (lists: Lists): Lists => Object.fromEntries(Object.entries(lists).sort(([a], [b]) => (a < b ? -1 : 1)));

/** What this layer has to store, sorted by id: its own lists, and lower ones that are other than beneath. */
function other(lists: ReadonlyMap<string, Reach>, own: (id: string) => boolean, below: Lists): Record<string, Lists[string]> {
  const out: Record<string, Lists[string]> = {};
  for (const id of [...lists.keys()].sort()) {
    const list = lists.get(id)!;
    const had = below[id];
    if (own(id) || !sameReach(list, (had ?? []).map(([group, share]) => ({ group, share })))) out[id] = list.map((c) => [c.group, c.share] as const);
  }
  return out;
}

/** What one refers to before what refers to it, as far as possible: then most regions are computed only once. */
function inOrder(ids: readonly RegionId[], next: (id: RegionId) => readonly RegionId[]): RegionId[] {
  const wanted = new Set(ids);
  const seen = new Set<RegionId>();
  const out: RegionId[] = [];
  for (const start of ids) {
    if (seen.has(start)) continue;
    seen.add(start);
    const path = [{ id: start, to: next(start), at: 0 }];
    while (path.length > 0) {
      const one = path[path.length - 1]!;
      if (one.at >= one.to.length) { out.push(one.id); path.pop(); continue; }
      const to = one.to[one.at]!;
      one.at += 1;
      if (wanted.has(to) && !seen.has(to)) { seen.add(to); path.push({ id: to, to: next(to), at: 0 }); }
    }
  }
  return out;
}

/* -- Heights ---------------------------------------------------------------------------------------------- */

function newHeights(world: World, before: World | null): Map<TowerId, { readonly height: number; readonly same: boolean }> {
  const L = world.id;
  const below = new Map<TowerId, number>();
  for (const l of world.layers) if (l.id !== L) for (const rows of Object.values(l.skeleton)) for (const row of rows) below.set(row.id, row.height);
  /* `null` with lower layers whose own heights do not hold: nothing is known before. */
  const lower = world.layers.slice(0, -1);
  const blind = before === null && firmOf(lower) < lower.length;
  const known = new Map<TowerId, number>();
  const changed = new Set<TowerId>();
  const alike = (a: WorldTower, b: WorldTower): boolean => a.entrances.length === b.entrances.length && a.entrances.every((e, i) => {
    const o = b.entrances[i]!;
    return e.id === o.id && e.needs.length === o.needs.length && e.needs.every((n, k) => n === o.needs[k]);
  });
  for (const t of world.towers.values()) {
    const was = before === null ? (t.layer === L || blind ? undefined : below.get(t.id)) : before.towers.get(t.id)?.height;
    if (was === undefined) { changed.add(t.id); continue; }
    known.set(t.id, was);
    if (before === null ? t.entrances.some((e) => e.id.startsWith(`${L}:`)) : !alike(before.towers.get(t.id)!, t)) changed.add(t.id);
  }
  if (before !== null) for (const id of before.towers.keys()) if (!world.towers.has(id)) changed.add(id);
  const now = standings([...world.towers.values()], known.size === 0 ? undefined : { of: standing(world, known, changed), changed });
  const out = new Map<TowerId, { readonly height: number; readonly same: boolean }>();
  for (const [id, { height }] of now.of) if (height !== world.towers.get(id)!.height) out.set(id, { height, same: below.get(id) === height });
  return out;
}

/**
 * Stored are only heights, while `heights` also wants to know which entrance gave them. That is asked only for towers right beneath
 * a change; it is found again there: the first entrance whose set has the size of the stored height.
 */
function standing(world: World, known: ReadonlyMap<TowerId, number>, changed: ReadonlySet<TowerId>): Map<TowerId, Standing> {
  const stale = new Set(changed);
  for (const id of stale) for (const up of world.above.get(id) ?? []) stale.add(up);
  const chosen = new Map<TowerId, number>();
  const wayOf = (id: TowerId): readonly TowerId[] => world.towers.get(id)?.entrances[chosen.get(id) ?? 0]?.needs ?? [];
  const size = (needs: readonly TowerId[]): number => { const set = new Set(needs); for (const id of set) for (const n of wayOf(id)) set.add(n); return set.size; };
  const choose = (start: TowerId): void => {
    if (chosen.has(start)) return;
    const all = new Set([start]);
    for (const id of all) if (!chosen.has(id)) for (const e of world.towers.get(id)!.entrances) for (const n of e.needs) all.add(n);
    /* Whatever a tower needs is lower than itself, so from the lowest one up every choice beneath is known. */
    const open = [...all].filter((id) => !chosen.has(id)).sort((a, b) => known.get(a)! - known.get(b)!);
    for (const id of open) {
      const { entrances } = world.towers.get(id)!;
      const at = entrances.length < 2 ? 0 : entrances.findIndex((e) => size(e.needs) === known.get(id));
      chosen.set(id, Math.max(0, at));
    }
  };
  const of = new Map<TowerId, Standing>();
  for (const [id, height] of known) {
    of.set(id, stale.has(id) ? { height, entrance: null } : { height, get entrance() { choose(id); return world.towers.get(id)?.entrances[chosen.get(id)!]?.id ?? null; } });
  }
  return of;
}
