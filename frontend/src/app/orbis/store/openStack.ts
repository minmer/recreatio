/**
 * ORBIS STORE — A WORLD AS ITS LAYERS: the opened layer and every base beneath it, each opened by whatever way this person has to it. A base
 * that cannot be read is a named fault; what lies above it is there all the same. How they are merged is `world/stack.ts`.
 */

import type { Ring } from '../../core/keys';
import type { FileRef, PackFile, ReachFile, RegionEntry } from '../content/content';
import type { LayerId, RegionId } from '../core/types';
import { mergeWorld, partsOf } from '../world/stack';
import type { Layers, World } from '../world/world';
import type { Fault } from './faults';
import { several } from './faults';
import { AT_ONCE, readJson } from './files';
import { openLayer, type Layer, type OpenOptions } from './layer';
import { readPack, readReach } from './readContent';

/** So many layers one world may have. */
export const STACK_MAX = 20;

export interface Stack {
  /** The last base first, the opened layer last. Below a fault nothing is known. */
  readonly layers: readonly Layer[];
  readonly top: Layer;
  /** What ended the way down before the last base (`null`: it was reached). */
  readonly cut: Fault | null;
  /** Everything that is wrong, of all layers. */
  readonly faults: readonly Fault[];
}
export type StackOpened = { readonly stack: Stack } | { readonly fault: Fault };

const same = (a: string, b: string): boolean => a.toLowerCase() === b.toLowerCase();

export async function openStack(ring: Ring | null, library: LayerId, options: OpenOptions = {}): Promise<StackOpened> {
  const first = await openLayer(ring, library, options);
  return 'fault' in first ? first : { stack: await stackOn(ring, first.layer, options) };
}

/** The same with a layer that is open already (after a save): only what lies beneath it is opened. */
export async function stackOn(ring: Ring | null, top: Layer, options: OpenOptions = {}): Promise<Stack> {
  const down: Layer[] = [top];
  let cut: Fault | null = null;
  for (let at = top.world.data.base; at !== undefined; at = down[down.length - 1]!.world.data.base) {
    const { library } = at;
    if (down.some((l) => same(l.library, library))) { cut = { code: 'baseCircle', library }; break; }
    if (down.length >= STACK_MAX) { cut = { code: 'baseTooDeep', library, detail: String(STACK_MAX) }; break; }
    const opened = await openLayer(ring, library, { index: options.index });
    if ('fault' in opened) { cut = opened.fault; break; }
    down.push(opened.layer);
  }
  return withFaults(down.reverse(), cut);
}

const withFaults = (layers: readonly Layer[], cut: Fault | null): Stack => ({ layers, top: layers[layers.length - 1]!, cut, faults: [...(cut === null ? [] : [cut]), ...layers.flatMap((l) => l.faults)] });

/** The stack with a newer snapshot of one of its layers. */
export const withLayer = (stack: Stack, layer: Layer): Stack => withFaults(stack.layers.map((l) => (same(l.library, layer.library) ? layer : l)), stack.cut);

/** The layers as the merging reads them. */
export const layersOf = (stack: Pick<Stack, 'layers'>): Layers => stack.layers.map((l) => ({
  id: l.library, world: l.world.data, regions: [...l.regions.values()].map((r) => r.data), chunks: [...l.chunks.values()].map((c) => c.data), skeleton: Object.fromEntries(l.skeleton)
}));

/* -- Content on demand ------------------------------------------------------------------------------------------ */

export interface Part<X> { readonly layer: LayerId; readonly ref: FileRef; readonly value: X }
export interface RegionParts<X> { readonly parts: readonly Part<X>[]; readonly faults: readonly Fault[] }
type Loaded = { readonly value: unknown; readonly faults: readonly Fault[]; readonly size: number } | { readonly fault: Fault };

/** About so many characters of JSON stay in the memory. */
export const MEMORY = 48 * 1024 * 1024;

/**
 * THE PACKS AND REACH FILES OF A WORLD, loaded when somebody asks. The same file is on its way only once; beyond `limit` the one that was
 * not used for the longest time goes (who still holds it keeps it). Files never change, so this outlives a save: `follow` the new stack.
 */
export class Contents {
  private readonly held = new Map<string, Loaded & { readonly size: number }>();
  private readonly coming = new Map<string, Promise<Loaded>>();
  /** Characters of JSON held now. */
  size = 0;

  /** `world`: this stack merged, if somebody has it already; it says where additions to a tower lie that has moved to another region. */
  constructor(private stack: Stack, private readonly limit = MEMORY, private world: World | null = null) {}

  follow(stack: Stack, world: World | null = null): void { this.stack = stack; this.world = world; }

  /** What all layers say in a region, the base first. */
  packs(region: RegionId): Promise<RegionParts<PackFile>> { return this.parts(region, (entry) => entry.packs, readPack); }
  /** Only the packs that hold this tower: on entering it. */
  tower(region: RegionId, tower: string): Promise<RegionParts<PackFile>> { return this.parts(region, (entry) => entry.packs.filter((p) => p.towers.includes(tower)), readPack); }
  reach(region: RegionId): Promise<RegionParts<ReachFile>> { return this.parts(region, (entry) => (entry.reach === undefined ? [] : [entry.reach]), readReach); }

  /** One file of one layer, whoever names it: also an earlier one that an import still keeps. */
  async file<X>(library: LayerId, ref: FileRef, read: (data: unknown, miss: (part: string) => void) => X | null): Promise<{ readonly value: X; readonly faults: readonly Fault[] } | { readonly fault: Fault }> {
    const layer = this.stack.layers.find((l) => same(l.library, library));
    if (layer === undefined) return { fault: { code: 'noAccess', library, file: ref.file } };
    const got = await this.load(layer, ref, layer.world.epoch, read);
    return 'fault' in got ? got : { value: got.value as X, faults: got.faults };
  }

  /** Loaded already, without waiting. */
  has(ref: FileRef): boolean { return this.held.has(ref.file); }

  private async parts<X>(region: RegionId, pick: (entry: RegionEntry) => readonly FileRef[], read: (data: unknown, miss: (part: string) => void) => X | null): Promise<RegionParts<X>> {
    this.world ??= mergeWorld(layersOf(this.stack));
    const wanted = partsOf(this.world, region).flatMap(({ layer: id, entry }) => {
      const layer = this.stack.layers.find((l) => l.library === id)!;
      const epoch = layer.regions.get(entry.own === undefined ? entry.over!.region : `${id}:${entry.own.n}`)?.epoch ?? layer.world.epoch;
      return pick(entry).map((ref) => ({ layer, ref, epoch }));
    });
    const got = await several(wanted, AT_ONCE, (w) => this.load(w.layer, w.ref, w.epoch, read));
    const parts: Part<X>[] = [];
    const faults: Fault[] = [];
    got.forEach((one, at) => {
      if ('fault' in one) { faults.push(one.fault); return; }
      faults.push(...one.faults);
      parts.push({ layer: wanted[at]!.layer.library, ref: wanted[at]!.ref, value: one.value as X });
    });
    return { parts, faults };
  }

  private load<X>(layer: Layer, ref: FileRef, epoch: number, read: (data: unknown, miss: (part: string) => void) => X | null): Promise<Loaded> {
    const had = this.held.get(ref.file);
    if (had !== undefined) { this.held.delete(ref.file); this.held.set(ref.file, had); return Promise.resolve(had); }
    const running = this.coming.get(ref.file);
    if (running !== undefined) return running;
    const mine = readJson(layer.access, ref, read, epoch).then((got) => {
      if (!('fault' in got)) { this.held.set(ref.file, got); this.size += got.size; this.tidy(ref.file); }
      return got;
    }).finally(() => { this.coming.delete(ref.file); });
    this.coming.set(ref.file, mine);
    return mine;
  }

  private tidy(keep: string): void {
    for (const [file, one] of this.held) {
      if (this.size <= this.limit) return;
      if (file === keep) continue;
      this.held.delete(file);
      this.size -= one.size;
    }
  }
}
