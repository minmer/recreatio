/**
 * ORBIS — THE WORLD AS ONE SEES IT: the opened layer and every layer beneath it, merged (order section 5). Types only; the
 * merging is in `stack.ts`. Nothing here is stored. Whoever merges a base alone gets no trace of what lies above it.
 */

import type {
  BridgeContent, ChunkEntry, Circle, EntranceContent, FilterEntry, GroupContent, PackFile, PictureContent, QuestionContent, ReachFile, RegionEntry, SkeletonFile, Slide, StoryEntry, Words, WorldEntry
} from '../content/content';
import type { Filter } from '../core/filters';
import type { GroupId, LayerId, Question, QuestionId, Reach, RegionId, Tower, TowerId } from '../core/types';

/**
 * One layer as the store opened it, without content packs.
 *
 * The rows of a region of a LOWER layer hold two sorts of towers: those this layer adds to the region (its own ids), and towers
 * from beneath to which it adds something. Such a row says only what is added: `ways` and `groups` with this layer's numbers;
 * `height` is the one in this world (this is where a different height lies, because it is needed on opening); the rest is empty.
 */
export interface OpenLayer {
  readonly id: LayerId;
  readonly world: WorldEntry;
  readonly regions: readonly RegionEntry[];
  readonly chunks: readonly ChunkEntry[];
  /** The skeleton files of all chunks, merged. Region id → rows. */
  readonly skeleton: SkeletonFile['regions'];
  /** Left out: it has none. */
  readonly filters?: readonly { readonly id: string; readonly entry: FilterEntry }[];
  readonly stories?: readonly { readonly id: string; readonly entry: StoryEntry }[];
}

/** `RegionEntry.over` as the merging reads it: `land` = further circles this layer needed in a lower region that was full. */
export interface OverRegion { readonly region: RegionId; readonly land?: readonly Circle[] }

/** From the base (first) to the opened layer (last). */
export type Layers = readonly OpenLayer[];

export interface WorldTower extends Tower {
  readonly layer: LayerId;
  readonly name: string;
  readonly title: Words;
  readonly x: number;
  readonly y: number;
  /** In this world; may differ from the one in the base alone. */
  readonly height: number;
  readonly minutes: number;
}

export interface WorldRegion {
  readonly id: RegionId;
  readonly layer: LayerId;
  readonly name: string;
  readonly parent: RegionId | null;
  readonly order: number;
  readonly title: Words;
  readonly question: Words;
  readonly land: readonly Circle[];
  /** Regions directly in it, in the author's order. */
  readonly regions: readonly RegionId[];
  readonly towers: readonly TowerId[];
  /** How far it is shown from where it is stored, because a base took the place (`place/aside.ts`). Never in a base. */
  readonly aside?: { readonly x: number; readonly y: number };
}

/** Something an upper layer built on that is no longer there, or changed since that layer last looked. */
export interface Problem {
  readonly code: 'missing-region' | 'missing-tower' | 'missing-group' | 'no-entrance' | 'base-changed' | 'base-missing'
    /** Entrances of this layer that close a circle of prerequisites (possible after a change below), or a region within itself: left out. */
    | 'circle'
    /** The same id a second time in this layer: only the first counts. */
    | 'twice';
  /** The layer whose author has to do something, and the thing of that layer it is about (tower, region or question id). */
  readonly layer: LayerId;
  readonly at: string;
  /** What `at` is; region and tower ids look alike (`<layer>:<n>`). */
  readonly of: 'layer' | 'region' | 'tower' | 'question';
  /** What is missing. */
  readonly target: string;
  /** Only a consequence of another problem in this list: it goes when that one is solved. */
  readonly follows?: true;
  /** `circle`: each needs the next, the last one the first. */
  readonly ring?: readonly TowerId[];
}

export interface WorldFilter extends Filter {
  readonly layer: LayerId;
  readonly name: string;
  readonly title: Words;
  readonly for: Words;
  /** In which words the curriculum and the subject are shown. */
  readonly track?: { readonly curriculum: Words; readonly subject: Words };
  readonly since?: number;
}

/** A story of any layer. `id`: of its entry. */
export interface WorldStory extends StoryEntry { readonly id: string; readonly layer: LayerId }

export interface World {
  /** The opened layer: under this id the wins are stored. */
  readonly id: LayerId;
  readonly title: Words;
  readonly language: string;
  readonly layers: Layers;
  /**
   * So many layers from the base up have stored values that hold together (`firm.ts`). Less than all: a layer beneath has changed, then the
   * heights here are computed on merging, and the finished covers by whoever needs them (`afresh.ts`).
   */
  readonly firm: number;
  readonly regions: ReadonlyMap<RegionId, WorldRegion>;
  readonly top: readonly RegionId[];
  readonly towers: ReadonlyMap<TowerId, WorldTower>;
  /** Which towers need this one, across all entrances. */
  readonly above: ReadonlyMap<TowerId, readonly TowerId[]>;
  readonly problems: readonly Problem[];
  /** What can be chosen here: the filters of all layers, those of the base first (`core/filters.ts`). Usually none. */
  readonly filters: readonly WorldFilter[];
  /** The stories of all layers, those of the base first. What they name and is not there any more is passed over. */
  readonly stories: readonly WorldStory[];
  /**
   * Additions kept under another region than the one their tower stands in now, because the base moved the tower: which entries to
   * open for a region besides its own (`partsOf` in `stack.ts` gives all of them).
   */
  readonly elsewhere: ReadonlyMap<RegionId, readonly { readonly layer: LayerId; readonly region: RegionId }[]>;
}

/** Numbers are unique per layer only, so in a merged tower every part says where it comes from. */
export interface From { readonly layer: LayerId }
/** One tower with what all layers say about it, the base first. */
export interface WorldTowerContent {
  readonly id: TowerId;
  readonly name: string;
  readonly title: Words;
  readonly slides: readonly (Slide & From)[];
  /** `id` as in `Tower.entrances`. */
  readonly entrances: readonly (EntranceContent & From & { readonly id: string })[];
  /** In the order of `Tower.groups`. */
  readonly groups: readonly (GroupContent & From & { readonly id: GroupId })[];
  /** As stored, for asking; for computing take `RegionContent.questions`. */
  readonly questions: readonly (QuestionContent & From & { readonly id: QuestionId })[];
  readonly bridges: readonly (BridgeContent & From)[];
  /** From all layers, the upper ones last; `content/says.ts` names them. */
  readonly pictures: readonly (PictureContent & From)[];
  readonly rests: readonly ({ readonly on: string; readonly place?: string; readonly role?: string } & From)[];
}

/** Everything of one region, from all layers: what the arena, a tower or the tree needs of it. */
export interface RegionContent {
  readonly id: RegionId;
  readonly towers: ReadonlyMap<TowerId, WorldTowerContent>;
  /** Every question that stands in this region, ready for the core. */
  readonly questions: ReadonlyMap<QuestionId, Question & { readonly reach: Reach }>;
  readonly byGroup: ReadonlyMap<GroupId, readonly QuestionId[]>;
  /** Groups of towers of this region without a question of their own tower (its question fell away with something below). */
  readonly silent: readonly GroupId[];
  /** What fell away in this region; `World.problems` cannot know it, because it does not see questions. */
  readonly problems: readonly Problem[];
}
/** The files of one region of one layer, as `mergeRegion` takes them; several of one layer are possible (`partsOf`). */
export interface RegionFiles { readonly layer: LayerId; readonly packs: readonly PackFile[]; readonly reach?: ReachFile }
