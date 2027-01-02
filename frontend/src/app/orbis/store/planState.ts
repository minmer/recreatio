/**
 * ORBIS STORE — THE PRESENT, AS THE IMPORT AND THE EXPORT READ IT (`import/state.ts`): an opened stack with its files. What cannot be read whole
 * stops the plan, because an import writes whole packs anew and would lose what it did not see.
 */

import { isObject } from '../../core/jsonKit';
import type { FileRef, RegionEntry } from '../content/content';
import type { LayerId } from '../core/types';
import { Unread, type Files, type PlanState } from '../import/state';
import { mergeWorld } from '../world/stack';
import { buildsOn } from '../world/uses';
import type { World } from '../world/world';
import { faultText } from './faults';
import type { Layer } from './layer';
import { readByEverybody } from './openness';
import { Contents, layersOf, type Stack } from './openStack';
import { readBefore, type Miss } from './read';
import { readPack, readReach, readSkeleton } from './readContent';
import { readStoryFile } from './readStory';

const READ: { readonly [S in keyof Files]: (data: unknown, miss: Miss) => Files[S] | null } = {
  pack: readPack, reach: readReach, skeleton: readSkeleton, story: readStoryFile, before: (d, miss) => (isObject(d) ? { before: readBefore(d.before, miss) } : null)
};

/**
 * `others`: every other Orbis layer this author can read (`openLayer` with `index: true` is enough), to say what builds on a thing that goes.
 * Without it the plan says that nobody looked. `world`: already merged from this stack, if somebody has it.
 */
export function planState(stack: Stack, contents: Contents, others?: () => Promise<readonly Layer[]>, world?: World): PlanState {
  const { top } = stack;
  const layers = layersOf(stack);
  const reader = (from: Contents) => async <S extends keyof Files>(layer: LayerId, ref: FileRef, sort: S): Promise<Files[S]> => {
    const got = await from.file<Files[S]>(layer, ref, READ[sort]);
    if ('fault' in got) throw new Unread(faultText(got.fault));
    if (got.faults.length > 0) throw new Unread(faultText(got.faults[0]!));
    return got.value;
  };
  const file = reader(contents);
  return {
    world: world ?? mergeWorld(layers), own: { world: top.world, regions: top.regions, chunks: top.chunks, filters: top.filters, stories: top.stories, imports: top.imports }, file, readByAll: readByEverybody,
    ...(others === undefined ? {} : {
      above: async (targets) => {
        const more = (await others()).filter((l) => !stack.layers.some((s) => s.library === l.library));
        if (more.length === 0) return [];
        const theirs = reader(new Contents({ layers: more, top: more[0]!, cut: null, faults: [] }));
        const load = (layer: LayerId, entry: RegionEntry) => Promise.all(entry.packs.map((ref) => (stack.layers.some((s) => s.library === layer) ? file : theirs)(layer, ref, 'pack')));
        return (await buildsOn([...layers, ...layersOf({ layers: more })], targets, load)).filter((b) => b.layer !== top.library);
      }
    })
  };
}
