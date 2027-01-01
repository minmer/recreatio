/**
 * ORBIS IMPORT — NAMES AND NUMBERS (order section 5): JSON names things, the store numbers them. A short name means the opened layer first, then
 * the layers beneath from the top down; `handle:tower/group` says which layer. `handle:` may also stand before the group: `inertia/physics:law`.
 */

import { groupId, questionId, readInnerId, towerOf } from '../core/ids';
import type { GroupId, LayerId, QuestionId, RegionId, TowerId } from '../core/types';
import { partsOf } from '../world/stack';
import type { Model } from './model';

/** How an export names what is no longer there. The import leaves it as it is. */
export const GONE = 'gone:';

interface GroupName { readonly name: string; readonly id: GroupId | QuestionId; readonly layer: LayerId }
type Inner = 'groups' | 'questions';
interface Parts { readonly handle: string | null; readonly name: string }
export const split = (ref: string): Parts => { const at = ref.indexOf(':'); return at < 0 ? { handle: null, name: ref } : { handle: ref.slice(0, at), name: ref.slice(at + 1) }; };

export class Names {
  /** From the opened layer down. */
  readonly layers: readonly { readonly id: LayerId; readonly handle: string }[];
  private readonly towers = new Map<LayerId, Map<string, TowerId>>();
  private readonly regions = new Map<LayerId, Map<string, RegionId>>();
  private readonly lower = new Map<TowerId, Promise<Readonly<Record<Inner, readonly GroupName[]>>>>();

  constructor(private readonly model: Model) {
    const { world, L } = model;
    this.layers = [...world.layers].reverse().map((l) => ({ id: l.id, handle: l.world.handle }));
    for (const l of this.layers) { this.towers.set(l.id, new Map()); this.regions.set(l.id, new Map()); }
    for (const t of world.towers.values()) if (t.layer !== L) this.towers.get(t.layer)?.set(t.name, t.id);
    for (const r of world.regions.values()) if (r.layer !== L) this.regions.get(r.layer)?.set(r.name, r.id);
    this.own();
  }

  /** The names of the opened layer as they are to become: after new ones, renamed ones and removed ones. */
  own(): void {
    const { L, regions, rows } = this.model;
    const r = new Map<string, RegionId>();
    const t = new Map<string, TowerId>();
    for (const one of regions.values()) if (one.own !== null) r.set(one.own.name, one.id);
    for (const row of rows.values()) if (this.model.isOwn(row.id)) t.set(row.name, row.id);
    this.regions.set(L, r);
    this.towers.set(L, t);
  }

  layer(handle: string): LayerId | null { return this.layers.find((l) => l.handle === handle)?.id ?? null; }
  private find(maps: ReadonlyMap<LayerId, ReadonlyMap<string, string>>, ref: string): string | null {
    const { handle, name } = split(ref);
    if (handle !== null) { const layer = this.layer(handle); return layer === null ? null : maps.get(layer)!.get(name) ?? null; }
    for (const l of this.layers) { const id = maps.get(l.id)!.get(name); if (id !== undefined) return id; }
    return null;
  }
  tower(ref: string): TowerId | null { return this.find(this.towers, ref); }
  region(ref: string): RegionId | null { return this.find(this.regions, ref); }

  /** The groups of a tower, those of the opened layer first, then from the top down. */
  groups(tower: TowerId): Promise<readonly GroupName[]> { return this.inside(tower, 'groups'); }
  private async inside(tower: TowerId, what: Inner): Promise<readonly GroupName[]> {
    const { model } = this;
    const idOf = what === 'groups' ? groupId : questionId;
    const own = !model.home.has(tower) ? [] : (await model.content(tower))[what].map((g) => ({ name: g.name, id: idOf(tower, g.n, model.L), layer: model.L }));
    if (model.isOwn(tower)) return own;
    let below = this.lower.get(tower);
    if (below === undefined) this.lower.set(tower, below = this.below(tower));
    return [...own, ...(await below)[what]];
  }
  private async below(tower: TowerId): Promise<Readonly<Record<Inner, readonly GroupName[]>>> {
    const { world, L, state } = this.model;
    const known = world.towers.get(tower);
    const groups: GroupName[] = [], questions: GroupName[] = [];
    if (known === undefined) return { groups, questions };
    for (const { layer, entry } of partsOf(world, known.region).reverse()) {
      if (layer === L) continue;
      for (const ref of entry.packs) {
        if (!ref.towers.includes(tower)) continue;
        for (const t of (await state.file(layer, ref, 'pack')).towers) if (t.id === tower) {
          for (const g of t.groups) { const id = groupId(tower, g.n, layer); if (known.groups.includes(id)) groups.push({ name: g.name, id, layer }); }
          for (const q of t.questions) questions.push({ name: q.name, id: questionId(tower, q.n, layer), layer });
        }
      }
    }
    return { groups, questions };
  }
  private pick(groups: readonly GroupName[], ref: string): GroupId | null {
    const { handle, name } = split(ref);
    return groups.find((g) => g.name === name && (handle === null || g.layer === this.layer(handle)))?.id ?? null;
  }
  /** `law`: a group of the tower one is in; `inertia/law`: one of another tower. */
  group(ref: string, here: TowerId): Promise<GroupId | null> { return this.within(ref, here, 'groups'); }
  question(ref: string, here: TowerId): Promise<QuestionId | null> { return this.within(ref, here, 'questions'); }
  private async within(ref: string, here: TowerId, what: Inner): Promise<string | null> {
    const at = ref.indexOf('/');
    const tower = at < 0 ? here : this.tower(ref.slice(0, at));
    return tower === null || tower === '' ? null : this.pick(await this.inside(tower, what), ref.slice(at + 1));
  }

  /* -- The other way round: as short as it is unambiguous -------------------------------------------------- */

  private nameOf(layer: LayerId, name: string, short: boolean): string { return short ? name : `${this.layers.find((l) => l.id === layer)?.handle ?? '?'}:${name}`; }
  towerName(id: TowerId): string {
    const row = this.model.rows.get(id);
    const t = this.model.isOwn(id) ? row === undefined ? undefined : { name: row.name, layer: this.model.L } : this.model.world.towers.get(id);
    return t === undefined ? `${GONE}${id}` : this.nameOf(t.layer, t.name, this.tower(t.name) === id);
  }
  regionName(id: RegionId): string {
    const r = this.model.isOwn(id) ? this.model.regions.get(id)?.own : this.model.world.regions.get(id);
    return r == null ? `${GONE}${id}` : this.nameOf(id.slice(0, id.lastIndexOf(':')), r.name, this.region(r.name) === id);
  }
  /** A group, or a question. */
  async groupName(id: GroupId | QuestionId, here: TowerId): Promise<string> {
    const tower = towerOf(id);
    const parts = readInnerId(id);
    const groups = this.model.home.has(tower) || this.model.world.towers.has(tower) ? await this.inside(tower, parts?.kind === 'question' ? 'questions' : 'groups') : [];
    const g = groups.find((x) => x.id === id);
    if (g === undefined || parts === null) return `${GONE}${id}`;
    const name = this.nameOf(g.layer, g.name, this.pick(groups, g.name) === id);
    return tower === here ? name : `${this.towerName(tower)}/${name}`;
  }
}
