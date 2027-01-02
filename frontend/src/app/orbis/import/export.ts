/**
 * ORBIS — THE EXPORT: the same documents the import reads, with only what the opened layer says itself. Names are as short as they are
 * unambiguous; in the place where something is defined, `handle:name` says that it belongs to a base and is only added to.
 */

import type { Slide, TowerContent } from '../content/content';
import type { RegionId, TowerId } from '../core/types';
import { filterJson } from './filters';
import { FORMAT_OF, ORBIS_PART, ORBIS_VERSION, type DocKind } from './formats';
import { Model } from './model';
import { Names } from './names';
import { questionJson } from './question';
import { MINUTE } from './shape';
import type { PlanState } from './state';

export type OrbisDocument = Readonly<Record<string, unknown>>;

/** What lists of the export have in common: what is empty is left out, except where empty says something (`needs`). */
const some = <X>(key: string, list: readonly X[]): Record<string, readonly X[]> => (list.length === 0 ? {} : { [key]: list });

class Exporter {
  readonly model: Model;
  readonly names: Names;
  constructor(private readonly state: PlanState) { this.model = new Model(state); this.names = new Names(this.model); }

  head(kind: DocKind): Record<string, unknown> {
    const { data } = this.state.own.world;
    return { format: FORMAT_OF[kind], version: ORBIS_VERSION, part: ORBIS_PART, collection: data.handle, state: data.state };
  }

  /** The name where a thing is defined: a base's always with its handle. */
  private defined(layer: string, name: string): string { return layer === this.model.L ? name : `${this.names.layers.find((l) => l.id === layer)?.handle ?? '?'}:${name}`; }

  region(id: RegionId): Record<string, unknown> {
    const own = this.model.regions.get(id)?.own;
    if (own == null) { const r = this.state.world.regions.get(id); if (r === undefined) throw new Error('Orbis: this region is not in the opened world.'); return { name: this.defined(r.layer, r.name) }; }
    return { name: own.name, in: own.parent === null ? null : this.names.regionName(own.parent), title: own.title, ...(own.question === '' ? {} : { question: own.question }) };
  }

  /** Every tower of which this layer says something in a region, where it stands now. */
  towersOf(id: RegionId): TowerId[] {
    const { model, state } = this;
    const at = (t: TowerId): RegionId | undefined => (model.isOwn(t) ? model.home.get(t) : state.world.towers.get(t)?.region);
    const here = (model.regions.get(id)?.towers ?? []).filter((t) => at(t) === id);
    const kept = [...model.home].filter(([t, home]) => home !== id && !model.isOwn(t) && at(t) === id).map(([t]) => t);
    return [...here, ...kept];
  }

  async tower(id: TowerId): Promise<Record<string, unknown> | null> {
    const { model, names } = this;
    const c = await model.content(id);
    const row = model.rows.get(id);
    if (!model.isOwn(id)) {
      const t = this.state.world.towers.get(id);
      const lists = await this.lists(id, c);
      return t === undefined || Object.keys(lists).length === 0 ? null : { name: this.defined(t.layer, t.name), ...lists };
    }
    if (row === undefined) return null;
    return { name: names.towerName(id).replace(/^.*:/, ''), title: row.title, ...(row.minutes > 0 ? { minutes: row.minutes } : {}), ...await this.lists(id, c) };
  }

  private async lists(id: TowerId, c: TowerContent): Promise<Record<string, unknown>> {
    const { names } = this;
    /* Asked for beforehand, so that the slides themselves need not wait. */
    const groups = new Map<string, string>();
    for (const s of [...c.slides, ...c.entrances.flatMap((e) => e.slides), ...c.bridges.flatMap((b) => b.slides)]) for (const g of s.groups ?? []) if (!groups.has(g)) groups.set(g, await names.groupName(g, id));
    const slide = (s: Slide): Record<string, unknown> => ({
      name: s.name, ...(s.picture === undefined ? {} : { picture: s.picture }), ...(s.says === undefined ? { text: s.text } : { says: s.says }), ...(s.drawing === undefined ? {} : { drawing: s.drawing }), ...(s.image === undefined ? {} : { image: { alt: s.image.alt } }), ...some('groups', (s.groups ?? []).map((g) => groups.get(g)!))
    });
    const questions: Record<string, unknown>[] = [];
    for (const q of c.questions) questions.push(await questionJson(q, (g) => names.groupName(g, id)));
    return {
      ...some('pictures', (c.pictures ?? []).map((p) => ({ name: p.name, board: p.board }))),
      ...some('slides', c.slides.map(slide)),
      ...some('entrances', c.entrances.map((e) => ({ name: e.name, ...(e.title === undefined ? {} : { title: e.title }), needs: e.needs.map((t) => names.towerName(t)), ...some('slides', e.slides.map(slide)) }))),
      ...some('groups', c.groups.map((g) => ({ name: g.name, title: g.title }))),
      ...some('questions', questions),
      ...some('bridges', c.bridges.map((b) => ({ name: b.name, to: names.towerName(b.to), ...some('slides', b.slides.map(slide)) }))),
      ...some('rests', c.rests ?? [])
    };
  }
}

/** The world and all regions this layer has itself, each after the one it lies in. */
export function exportWorld(state: PlanState): OrbisDocument {
  const x = new Exporter(state);
  const { title, language, audience, viewpoint, spacing, cityLevel, shelves } = state.own.world.data;
  const own = [...x.model.regions.values()].flatMap((r) => (r.own === null ? [] : [{ id: r.id, own: r.own }])).sort((a, b) => a.own.order - b.own.order || a.own.n - b.own.n);
  const regions: Record<string, unknown>[] = [];
  const put = (parent: RegionId | null): void => { for (const r of own) if (r.own.parent === parent) { regions.push(x.region(r.id)); put(r.id); } };
  put(null);
  /* Regions inside one of a base, and any whose parent is gone. */
  for (const r of own) if (r.own.parent !== null && !own.some((o) => o.id === r.own.parent)) { regions.push(x.region(r.id)); put(r.id); }
  return { ...x.head('world'), world: { title, language, ...(audience === '' ? {} : { audience }), ...(viewpoint === '' ? {} : { viewpoint }), ...(spacing === undefined ? {} : { spacing: { ...spacing, first: spacing.first / MINUTE } }), ...(cityLevel === undefined ? {} : { cityLevel }), ...some('shelves', shelves) }, ...some('regions', regions) };
}

export async function exportRegion(state: PlanState, id: RegionId): Promise<OrbisDocument> {
  const x = new Exporter(state);
  const towers: Record<string, unknown>[] = [];
  for (const t of x.towersOf(id)) { const one = await x.tower(t); if (one !== null) towers.push(one); }
  return { ...x.head('region'), region: x.region(id), ...some('towers', towers) };
}

/** `null`: this layer says nothing about the tower. */
export async function exportTower(state: PlanState, id: TowerId): Promise<OrbisDocument | null> {
  const x = new Exporter(state);
  const tower = x.model.home.has(id) ? await x.tower(id) : null;
  if (tower === null) return null;
  const region = x.model.isOwn(id) ? x.model.home.get(id) : state.world.towers.get(id)?.region;
  return { ...x.head('tower'), ...(region === undefined ? {} : { region: x.names.regionName(region) }), tower };
}

/** All filters of the opened layer, in the order of their making; `only`: these alone. `null`: there are none. */
export async function exportFilters(state: PlanState, only?: readonly string[]): Promise<OrbisDocument | null> {
  const x = new Exporter(state), filters: Record<string, unknown>[] = [];
  for (const [id, { data }] of state.own.filters) if (only === undefined || only.includes(id)) filters.push(await filterJson(x.names, data));
  return filters.length === 0 ? null : { ...x.head('filter'), filters };
}

/** The regions of which an export has something to say, in the order of the map. */
export function exportedRegions(state: PlanState): RegionId[] {
  const x = new Exporter(state);
  return [...state.world.regions.keys()].filter((id) => x.towersOf(id).length > 0);
}
