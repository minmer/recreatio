/**
 * ORBIS — FINISHED COVERS OF A WORLD WHOSE BASE HAS CHANGED since the layers above it computed (`firm.ts`). Nothing is stored here: whoever
 * opens the world computes for himself what he needs, region by region, until the author has looked through it (`confirmBase`).
 *
 * The stored lists of the layers that hold (`World.firm`) are used wherever no other layer has a say: a region is AFFECTED if one of the
 * others has an entry for it, or if it covers something in an affected region. For an affected one the regions it covers are opened, as far as
 * they are affected too, and finished from the bottom up. What a region hands on (`common`) stays in the memory, so each is opened once, until
 * `forget`: for a large world that is hundreds of MB, worth it only while many regions are computed one after the other.
 */

import { finishCovers, isIndependent } from '../core/covers';
import { towerOf } from '../core/ids';
import type { Cover, GroupId, Question, QuestionId, Reach, RegionId } from '../core/types';
import { PackedLists } from './packed';
import { rings } from './rings';
import { entriesOf, mergeRegion, ofWorld } from './stack';
import type { RegionFiles, World } from './world';

type Asked = Pick<Question, 'id' | 'direct' | 'covers'>;
interface Open { readonly home: readonly Asked[]; readonly cross: readonly Asked[]; readonly on: readonly RegionId[] }
/** `F`: what could not be read; then nothing is said about the region. */
export interface Read<F> { readonly files: readonly RegionFiles[]; readonly faults: readonly F[] }
export interface Finished<F> { readonly reach: ReadonlyMap<QuestionId, Reach>; readonly faults: readonly F[] }

const AT_ONCE = 8;

/** The regions whose stored lists do not hold. */
export function affectedIn(world: World): ReadonlySet<RegionId> {
  const out = new Set<RegionId>();
  if (world.firm >= world.layers.length) return out;
  const inverse = new Map<RegionId, RegionId[]>();
  const old = new Set(world.layers.slice(world.firm).map((l) => l.id));
  world.layers.forEach((layer, i) => {
    for (const [id, entry] of entriesOf(layer)) {
      if (i >= world.firm) { if (world.regions.has(id)) out.add(id); } else for (const to of entry.uses) { const list = inverse.get(to); if (list === undefined) inverse.set(to, [id]); else list.push(id); }
    }
  });
  for (const [region, list] of world.elsewhere) if (list.some((e) => old.has(e.layer))) out.add(region);
  for (const id of out) for (const up of inverse.get(id) ?? []) if (world.regions.has(up)) out.add(up);
  return out;
}

export class Afresh<F> {
  /** Empty: everything stored holds. */
  readonly affected: ReadonlySet<RegionId>;
  private readonly rank: ReadonlyMap<string, number>;
  /** What the groups of a region hand on. */
  private readonly common = new Map<RegionId, PackedLists>();

  /** `load`: the files of a region from all layers. `rest`: called between two pieces of work. */
  constructor(private readonly world: World, private readonly load: (region: RegionId, what: 'packs' | 'reach') => Promise<Read<F>>, private readonly rest: () => Promise<void> = () => Promise.resolve()) {
    this.affected = affectedIn(world);
    this.rank = new Map(world.layers.map((l, i) => [l.id, i]));
  }

  /** Let go of what was kept; what is asked for later is read again. Never while something is being computed with it. */
  forget(): void { if (this.running === 0) this.common.clear(); else this.leaving = true; }

  /** The finished lists of every question that stands in an affected region. */
  async lists(region: RegionId): Promise<Finished<F>> {
    this.running += 1;
    try { return await this.finish(region); } finally {
      this.running -= 1;
      if (this.leaving && this.running === 0) { this.leaving = false; this.common.clear(); }
    }
  }
  private running = 0;
  private leaving = false;

  private async finish(region: RegionId): Promise<Finished<F>> {
    const { world } = this;
    const faults: F[] = [];
    const opened = new Map<RegionId, Open>();
    let wanted: RegionId[] = [region];
    const asked = new Set(wanted);
    while (wanted.length > 0) {
      const next = new Set<RegionId>();
      for (let i = 0; i < wanted.length; i += AT_ONCE) {
        await Promise.all(wanted.slice(i, i + AT_ONCE).map(async (id) => {
          if (!this.affected.has(id)) { const got = await this.load(id, 'reach'); faults.push(...got.faults); if (got.faults.length === 0) this.common.set(id, new PackedLists(this.stored(got.files))); return; }
          const got = await this.load(id, 'packs');
          faults.push(...got.faults);
          const one = this.sorted(id, got.files);
          opened.set(id, one);
          for (const to of one.on) if (!this.common.has(to) && !asked.has(to)) { asked.add(to); next.add(to); }
        }));
        await this.rest();
      }
      wanted = [...next];
    }
    if (faults.length > 0) return { reach: new Map(), faults };

    const commonOf = (g: GroupId): Reach | undefined => this.common.get(world.towers.get(towerOf(g))?.region ?? '')?.get(g);
    const reach = new Map<QuestionId, Reach>();
    for (const knot of upwards(opened)) {
      const todo = knot.filter((id) => !this.common.has(id));
      if (todo.length > 0) {
        const groups = todo.flatMap((id) => world.regions.get(id)!.towers.flatMap((t) => world.towers.get(t)!.groups));
        const got = finishCovers({ questions: todo.flatMap((id) => opened.get(id)!.home), groups, commonOf });
        /* A circle that a change beneath has closed: the author is told on the next import. Until then what is written there counts, no further. */
        for (const id of todo) this.common.set(id, new PackedLists(world.regions.get(id)!.towers.flatMap((t) => world.towers.get(t)!.groups.flatMap((g): [GroupId, Reach][] => { const list = got.common.get(g); return list === undefined || list.length === 0 ? [] : [[g, list]]; }))));
      }
      if (knot.includes(region)) {
        /* Now that everything it covers is finished; a question of the same region covers groups there too. */
        const { home, cross } = opened.get(region)!;
        for (const [q, list] of finishCovers({ questions: [...home, ...cross], groups: [], commonOf }).reach) reach.set(q, list);
      }
      await this.rest();
    }
    return { reach, faults };
  }

  private sorted(id: RegionId, files: readonly RegionFiles[]): Open {
    const { world } = this;
    const content = mergeRegion(world, id, files);
    const home: Asked[] = [], cross: Asked[] = [];
    const on = new Set<RegionId>();
    for (const [tower, t] of content.towers) for (const said of t.questions) {
      const { direct, covers } = content.questions.get(said.id)!;
      (isIndependent({ direct }) && towerOf(direct[0]!) === tower ? home : cross).push({ id: said.id, direct, covers });
      for (const c of covers) on.add(world.towers.get(towerOf(c.group))!.region);
    }
    return { home, cross, on: [...on].filter((r) => r !== id) };
  }

  /** What the highest layer that holds has stored. */
  private stored(files: readonly RegionFiles[]): ReadonlyMap<GroupId, Reach> {
    const { world, rank } = this;
    const out = new Map<GroupId, Reach>();
    for (const f of [...files].filter((x) => (rank.get(x.layer) ?? Infinity) < world.firm).sort((a, b) => rank.get(a.layer)! - rank.get(b.layer)!)) {
      for (const [g, list] of Object.entries(f.reach?.common ?? {})) out.set(g, list.flatMap(([x, share]): Cover[] => { const group = ofWorld(world, x); return group === null ? [] : [{ group, share }]; }));
    }
    return out;
  }
}

/** The regions so that each comes after those it covers; those that cover each other in a circle come together. */
function upwards(opened: ReadonlyMap<RegionId, Open>): RegionId[][] {
  const next = (id: RegionId): readonly RegionId[] => (opened.get(id)?.on ?? []).filter((r) => opened.has(r));
  const knots = rings(new Map([...opened.keys()].map((id) => [id, [{ id: '', needs: next(id) }]])));
  const members = new Map<RegionId | readonly RegionId[], RegionId[]>();
  const knotOf = (id: RegionId): RegionId | readonly RegionId[] => knots?.of.get(id) ?? id;
  for (const id of opened.keys()) { const k = knotOf(id), list = members.get(k); if (list === undefined) members.set(k, [id]); else list.push(id); }
  const done = new Set<RegionId | readonly RegionId[]>();
  const out: RegionId[][] = [];
  for (const start of members.keys()) {
    if (done.has(start)) continue;
    done.add(start);
    const path = [{ knot: start, to: members.get(start)!.flatMap(next), at: 0 }];
    while (path.length > 0) {
      const one = path[path.length - 1]!;
      if (one.at >= one.to.length) { out.push(members.get(one.knot)!); path.pop(); continue; }
      const to = knotOf(one.to[one.at]!);
      one.at += 1;
      if (!done.has(to)) { done.add(to); path.push({ knot: to, to: members.get(to)!.flatMap(next), at: 0 }); }
    }
  }
  return out;
}
