/**
 * ORBIS IMPORT — WHAT THE IMPORT NEEDS TO KNOW OF THE PRESENT, handed in by whoever opened the world (`store/planState.ts` does it for an
 * opened stack; `emptyState` stands for a world nobody has opened). Nothing here reads anything itself.
 */

import { NO_LIBRARY } from '../content/content';
import type { ChunkEntry, FileRef, FilterEntry, ImportEntry, PackFile, ReachFile, RegionEntry, SkeletonFile, StoryEntry, StoryFile, WorldEntry } from '../content/content';
import type { LayerId, RegionId } from '../core/types';
import { mergeWorld } from '../world/stack';
import type { Building, Targets } from '../world/uses';
import type { World } from '../world/world';

export interface Kept<X> { readonly id: string; readonly data: X }
/** The index entries of the opened layer. A `Layer` of the store is one. */
export interface OwnIndex {
  readonly world: Kept<WorldEntry>;
  /** By region id: its own ones and those of lower layers it adds to. */
  readonly regions: ReadonlyMap<RegionId, Kept<RegionEntry>>;
  /** By entry id, which is what `RegionEntry.own.chunk` names. */
  readonly chunks: ReadonlyMap<string, Kept<ChunkEntry>>;
  /** By entry id, in the order of their making. */
  readonly filters: ReadonlyMap<string, Kept<FilterEntry>>;
  readonly stories: ReadonlyMap<string, Kept<StoryEntry>>;
  /** The newest first. */
  readonly imports: readonly Kept<ImportEntry>[];
}
export interface Files { readonly pack: PackFile; readonly reach: ReachFile; readonly skeleton: SkeletonFile; readonly story: StoryFile; readonly before: { readonly before: ImportEntry['before'] } }

export interface PlanState {
  /** The opened layer on top of everything beneath it. */
  readonly world: World;
  readonly own: OwnIndex;
  /** One content file of a layer. Throws when it cannot be read: then nothing is planned, because what is not seen could get lost. */
  readonly file: <S extends keyof Files>(layer: LayerId, ref: FileRef, sort: S) => Promise<Files[S]>;
  /** What other layers of the author build on these towers, groups and regions (`world/uses.ts`). Missing: nobody looked, and that is said. */
  readonly above?: (targets: Targets) => Promise<readonly Building[]>;
  /** Is this collection (the opened layer too) read by everybody? `undefined`, or the function missing: not known, and then nothing is refused. */
  readonly readByAll?: (library: string) => boolean | undefined;
}

/** What a layer that everybody reads must not lead into (D70). */
export const hiddenFrom = (state: PlanState, library: string): boolean => state.readByAll?.(state.world.id) === true && library !== NO_LIBRARY && state.readByAll(library) === false;

/** A new world without anything in it. */
export function emptyState(handle: string, language = 'en', library: LayerId = 'new', readByAll?: PlanState['readByAll']): PlanState {
  const data: WorldEntry = { v: 1, handle, title: '', language, audience: '', viewpoint: '', shelves: [], state: 0, next: { tower: 1, region: 1, inner: 1 } };
  return {
    world: mergeWorld([{ id: library, world: data, regions: [], chunks: [], skeleton: {} }]),
    own: { world: { id: 'world', data }, regions: new Map(), chunks: new Map(), filters: new Map(), stories: new Map(), imports: [] },
    file: () => Promise.reject(new Error('Orbis: an empty world has no files.')), above: () => Promise.resolve([]),
    ...(readByAll === undefined ? {} : { readByAll })
  };
}

/** Thrown by `PlanState.file` when a content file cannot be read: the plan says so. Everything else that is thrown is a fault of the program. */
export class Unread extends Error {}
