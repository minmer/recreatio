/**
 * ORBIS — THE CONTENT ON DEMAND: a region, or only the packs of some towers, merged from all layers; and from it what the learner's values
 * need of a question (`Known`). A few regions stay in the memory; the files behind them have a store of their own (`store/openStack.ts`).
 */

import { groupId, readInnerId } from '../core/ids';
import type { Facts } from '../core/knowing';
import type { QuestionId, Reach, RegionId, TowerId } from '../core/types';
import type { Fault } from '../store/faults';
import type { Contents, Part } from '../store/openStack';
import type { PackFile, ReachFile } from '../content/content';
import { Afresh } from '../world/afresh';
import { mergeRegion, partsOf } from '../world/stack';
import type { RegionContent, RegionFiles, World } from '../world/world';
import { breathe, PIECE } from './pieces';

export interface Loaded {
  readonly content: RegionContent;
  readonly files: readonly RegionFiles[];
  /** Files that could not be read: what they hold is missing. */
  readonly faults: readonly Fault[];
  /** For these towers every pack of every layer is in it, so `silent` is right for them. */
  readonly of: ReadonlySet<TowerId>;
  /** The finished lists were computed here, because those stored hold no longer (`world/afresh.ts`). */
  readonly afresh: boolean;
}

const KEEP = 16;
/** Up to so many packs a region is loaded as a whole for one tower: then questions that connect towers are found too. */
export const SMALL = 3;

export class Shelf {
  private readonly held = new Map<string, Promise<Loaded>>();
  /** Told of everything that was loaded. */
  onLoaded: (loaded: Loaded) => void = () => undefined;

  private readonly afresh: Afresh<Fault>;

  constructor(readonly world: World, readonly contents: Contents) {
    let since = performance.now();
    this.afresh = new Afresh<Fault>(world, async (region, what) => {
      const { parts, faults } = what === 'packs' ? await contents.packs(region) : await contents.reach(region);
      return { files: filesOf(what === 'packs' ? { packs: parts as readonly Part<PackFile>[] } : { reach: parts as readonly Part<ReachFile>[] }), faults: faults.filter((f) => f.code !== 'part') };
    }, async () => { if (performance.now() - since > PIECE) { await breathe(); since = performance.now(); } });
  }
  /** Regions whose finished lists are computed here. */
  get affected(): ReadonlySet<RegionId> { return this.afresh.affected; }

  /** Everything in the background is computed. */
  rest(): void { this.afresh.forget(); }

  region(id: RegionId): Promise<Loaded> {
    return this.keep(id, async () => {
      if (this.affected.has(id)) {
        const [packs, now] = await Promise.all([this.contents.packs(id), this.afresh.lists(id)]);
        return this.merged(id, packs, { parts: [], faults: now.faults }, new Set(this.world.regions.get(id)!.towers), now.reach);
      }
      const [packs, reach] = await Promise.all([this.contents.packs(id), this.contents.reach(id)]);
      return this.merged(id, packs, reach, new Set(this.world.regions.get(id)?.towers ?? []));
    });
  }

  /** What is needed for one tower: its region if that is small, else only its packs. */
  about(tower: TowerId): Promise<Loaded> {
    const region = this.regionOf(tower);
    if (this.packs(region) <= SMALL || this.held.has(region) || this.affected.has(region)) return this.region(region);
    return this.keep(tower, async () => {
      const [packs, reach] = await Promise.all([this.contents.tower(region, tower), this.contents.reach(region)]);
      return this.merged(region, packs, reach, new Set([tower]));
    });
  }

  regionOf(tower: TowerId): RegionId {
    const region = this.world.towers.get(tower)?.region;
    if (region === undefined) throw new Error(`Orbis: no tower "${tower}".`);
    return region;
  }

  private packs(region: RegionId): number { return partsOf(this.world, region).reduce((n, { entry }) => n + entry.packs.length, 0); }

  /** Loaded once; what came incomplete is loaded again the next time. */
  private keep(key: string, load: () => Promise<Loaded>): Promise<Loaded> {
    const had = this.held.get(key);
    if (had !== undefined) { this.held.delete(key); this.held.set(key, had); return had; }
    const mine = load().then((loaded) => {
      if (loaded.faults.some((f) => f.code !== 'part')) this.held.delete(key);
      this.onLoaded(loaded);
      return loaded;
    }, (e: unknown) => { this.held.delete(key); throw e; });
    this.held.set(key, mine);
    for (const old of this.held.keys()) { if (this.held.size <= KEEP) break; this.held.delete(old); }
    return mine;
  }

  private merged(region: RegionId, packs: { readonly parts: readonly Part<PackFile>[]; readonly faults: readonly Fault[] }, reach: { readonly parts: readonly Part<ReachFile>[]; readonly faults: readonly Fault[] }, of: ReadonlySet<TowerId>, now?: ReadonlyMap<QuestionId, Reach>): Loaded {
    const files = filesOf({ packs: packs.parts, reach: reach.parts });
    const faults = [...packs.faults, ...reach.faults];
    return { content: mergeRegion(this.world, region, files, now), files, faults, afresh: now !== undefined, of: packs.faults.some((f) => f.code !== 'part') ? new Set() : of };
  }

  clear(): void { this.held.clear(); }
}

const filesOf = (from: { readonly packs?: readonly Part<PackFile>[]; readonly reach?: readonly Part<ReachFile>[] }): RegionFiles[] => [
  ...(from.packs ?? []).map((p): RegionFiles => ({ layer: p.layer, packs: [p.value] })), ...(from.reach ?? []).map((p): RegionFiles => ({ layer: p.layer, packs: [], reach: p.value }))
];

/* -- What has to be known of an answered question ------------------------------------------------------------ */

/** `sign`: the files it was taken from. A question that is gone has no direct groups. */
export interface Known extends Facts { readonly sign: string }

/**
 * FROM WHICH FILES THE FACTS OF A TOWER'S QUESTIONS COME. As long as the sign is the same, they are; so after a change of a base only the
 * regions it touched are read again.
 */
export class Signs {
  private readonly of = new Map<RegionId, ReadonlyMap<TowerId, string>>();
  /** `afresh`: regions whose lists come from other files than their own too. Then only the same state of all layers says that they are the same. */
  constructor(private readonly world: World, private readonly stand: string, private readonly afresh: ReadonlySet<RegionId> = new Set()) {}

  tower(id: TowerId): string {
    const region = this.world.towers.get(id)?.region;
    if (region === undefined) return '-';
    let signs = this.of.get(region);
    if (signs === undefined) this.of.set(region, signs = this.region(region));
    return signs.get(id) ?? '/';
  }

  private region(id: RegionId): ReadonlyMap<TowerId, string> {
    const packs = new Map<TowerId, string>();
    let reach = '/';
    for (const { entry } of partsOf(this.world, id)) {
      for (const pack of entry.packs) for (const t of pack.towers) packs.set(t, `${packs.get(t) ?? ''}${pack.hash.slice(0, 10)}.`);
      if (entry.reach !== undefined && !this.afresh.has(id)) reach += `${entry.reach.hash.slice(0, 10)}.`;
    }
    if (this.afresh.has(id)) reach = `/~${this.stand}`;
    return new Map([...packs].map(([t, sign]) => [t, sign + reach]));
  }

  /** Something it refers to is missing in this state of the layers: another state, looked at again. */
  torn(sign: string): string { return `${sign.split('!')[0]!}!${this.stand}`; }
  fits(sign: string, tower: TowerId): boolean { return sign === this.tower(tower) || (sign !== '' && sign === this.torn(this.tower(tower))); }
}

export function knownFrom(world: World, signs: Signs, loaded: Loaded, question: QuestionId): Known {
  const { tower, n, layer } = readInnerId(question)!;
  const sign = signs.tower(tower);
  const q = loaded.content.questions.get(question);
  if (q === undefined) {
    const there = loaded.files.some((f) => f.layer === layer && f.packs.some((p) => p.towers.some((t) => t.id === tower && t.questions.some((x) => x.n === n))));
    return { direct: [], mistakes: [], reach: [], sign: there ? signs.torn(sign) : sign };
  }
  const list = [...loaded.files].reverse().find((f) => f.reach?.reach[question] !== undefined)?.reach?.reach[question];
  const missing = !loaded.afresh && list?.some(([g]) => {
    const p = readInnerId(g);
    return p === null || world.towers.get(p.tower)?.groups.includes(groupId(p.tower, p.n, p.layer)) !== true;
  }) === true || loaded.content.problems.some((p) => p.at === question);
  return { direct: q.direct, mistakes: q.mistakes, reach: q.reach, sign: missing ? signs.torn(sign) : sign };
}
