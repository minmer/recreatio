/**
 * ORBIS — WHAT IS STORED (documentation/orbis/ARCHITECTURE.md, "Storage"). Types and constants only.
 *
 * A collection of kind `orbis` is one LAYER. It holds few and small sealed entries (the index, saved in one transaction) and
 * sealed, gzipped files (the content, written once under a new id, never changed). An index entry names its files with
 * their hash, so an unchanged file is neither written nor loaded again.
 *
 *   orbis-world    one     what the world is, on which base it lies, the counters
 *   orbis-region   many    one per region, also one per region of a lower layer to which this layer adds something
 *   orbis-chunk    few     where the skeleton of up to CHUNK_TOWERS towers lies
 *   orbis-import   few     what the last imports changed (undo); never sent to visitors
 *   orbis-filter   few     one per filter: which part of the world somebody can choose (`core/filters.ts`). A program from before the filters
 *                          does not know the kind: it opens the layer for learning and saves nothing on it
 *   orbis-story    few     one per story (`StoryEntry`); its steps are a sealed file, its sounds and pictures are files of their own. As with filters:
 *                          an earlier program opens the layer for learning and saves nothing on it
 *
 * Numbers `n` are given once and never again (`World.next`): ids are built from them (`core/ids.ts`), names may change.
 */

import type { GroupId, LayerId, TowerId } from '../core/types';

export const WORLD_KIND = 'orbis-world';
export const REGION_KIND = 'orbis-region';
export const CHUNK_KIND = 'orbis-chunk';
export const IMPORT_KIND = 'orbis-import';
export const FILTER_KIND = 'orbis-filter';
export const STORY_KIND = 'orbis-story';
/** Where a layer was taken from: an earlier world (`transfer/keep.ts`). */
export const ORIGIN_KIND = 'orbis-origin';

/** Towers in one content file, towers in one skeleton file (a chunk above it takes no new region). */
export const PACK_TOWERS = 100;
export const CHUNK_TOWERS = 4000;

/** A word in the language of the world, or in several: `{ en: "…", de: "…" }`. */
export type Words = string | Readonly<Record<string, string>>;

/** A sealed file: its id, the SHA-256 (hex) of the plain JSON text, the bytes as stored. */
export interface FileRef { readonly file: string; readonly hash: string; readonly bytes: number }

/** The library of a shelf nobody has chosen a collection for yet: an author writes it, the app keeps it until somebody chooses. */
export const NO_LIBRARY = '00000000-0000-4000-8000-000000000000';

/* -- The index: entries ----------------------------------------------------------------------------------- */

export interface WorldEntry {
  readonly v: 1;
  /** Short name for references from layers above: `physics:inertia`. Letters, digits, `-`. */
  readonly handle: string;
  readonly title: Words;
  readonly language: string;
  readonly audience: string;
  readonly viewpoint: string;
  /**
   * The one layer this one lies on; missing: it is a base. `state`: which state of the base this layer last checked itself against; `on`: with
   * it the states of ALL layers beneath (ids in lower case), for which its heights and finished covers hold (`world/firm.ts`).
   */
  readonly base?: { readonly library: LayerId; readonly state: number; readonly on?: Readonly<Record<LayerId, number>> };
  /** Every reference into a Lexicon or the Bibliotheca names one of these: `lex:term`. `library` may still be `NO_LIBRARY`. */
  readonly shelves: readonly { readonly name: string; readonly library: string; readonly part: 'lexicon' | 'bibliotheca' }[];
  /** How far apart repetitions lie for everybody who learns here; `locked`: the learner cannot choose. Missing: as in the app. */
  readonly spacing?: { readonly first: number; readonly growth: number; readonly locked: boolean };
  /**
   * How deep a region is drawn as one city in the town view: 1 a region directly in the world, 2 one inside it, and so on. Missing: the app chooses
   * (`ui/town/cities.ts`). Only for the picture.
   */
  readonly cityLevel?: number;
  /** The places of the houses in the town view, kept by whoever may change the world (`ui/town/kept.ts`, `store/town.ts`). Missing: worked out for the picture. */
  readonly town?: TownHead & { /** The places before they were laid anew: the way back. */ readonly was?: TownHead };
  /** Counts up with every save of content; the `state` an import document names. */
  readonly state: number;
  /**
   * The next free numbers. `inner` serves every group, question, slide, entrance and bridge of the layer. They never fall, not even
   * when an import is taken back: a number given twice would hang old answers on a new question.
   */
  readonly next: { readonly tower: number; readonly region: number; readonly inner: number };
  /**
   * After a restored backup (DECISIONS D84). `lost`: the highest state somebody saw and gave up knowingly. `restored`: that one or the state the
   * service had reached by then, whichever is higher; a device that stands at or below it follows by itself. `next` lies above all their numbers.
   */
  readonly restored?: number;
  readonly lost?: number;
  /** New with every save: two states with the same number are not taken for the same. */
  readonly stamp?: string;
  /** Made from an earlier world: the way from there for whoever learned there, ids only (`transfer/origin.ts`, DECISIONS D89). */
  readonly came?: FileRef & { readonly from: LayerId };
}

/** Places of houses: for which depth of a city, which arrangement, and the files with them. Never part of an import: taking one back moves no house. */
export interface TownHead { readonly level: number; readonly variant: number; readonly scale: number; readonly seat: string; readonly at: string; readonly parts: readonly FileRef[] }

/** A region of this layer: `<layer>:<n>`. The world itself is no entry; `parent: null` lies directly in it. */
export interface RegionEntry {
  readonly v: 1;
  /** `own`: the region is this layer's. `over`: additions to the region of a lower layer; title, place … stay empty. */
  readonly own?: {
    readonly n: number;
    readonly name: string;
    readonly parent: string | null;
    readonly order: number;
    readonly title: Words;
    readonly question: Words;
    /** Where it lies on the map: circles in world units, given once; more room is a further circle, none ever moves. */
    readonly land: readonly Circle[];
    readonly chunk: string;
  };
  /** `land`: further circles this layer needed there, because the region was full. */
  readonly over?: { readonly region: string; readonly land?: readonly Circle[] };
  /** How many towers this layer says something about here: its own and those of a lower layer it adds to. */
  readonly towers: number;
  readonly packs: readonly (FileRef & { readonly towers: readonly TowerId[] })[];
  /** The computed lists (`ReachFile`). */
  readonly reach?: FileRef;
  /** Regions whose towers or groups this one refers to, and the other way round only within the layer: what to compute again. */
  readonly uses: readonly string[];
}

export interface Circle { readonly x: number; readonly y: number; readonly r: number }

/*
 * Every stored entry also says `of`: the id of its collection, in lower case, inside the seal. The store writes and demands it
 * (`store/save.ts`, `store/layer.ts`); nobody else sees it, so it stands in none of these types.
 */
export interface ChunkEntry extends FileRef { readonly v: 1; readonly regions: readonly string[]; readonly towers: number }

/** What a filter names, by id. In the entry an id of the layer itself begins with `:` (`store/readFilter.ts`). */
export interface FilterThings {
  readonly regions: readonly string[];
  readonly towers: readonly string[];
  readonly groups: readonly string[];
  readonly questions: readonly string[];
}
export interface Named { readonly name: string; readonly title: Words }
/**
 * A FILTER of this layer. Its id is the id of its entry. The membership stands here and nowhere else.
 * With `curriculum`, `subject` and `class` it is a step of a track; without them an extra.
 */
export interface FilterEntry extends FilterThings {
  readonly v: 1;
  readonly name: string;
  readonly title: Words;
  /** One sentence: for whom. */
  readonly for: Words;
  readonly curriculum?: Named;
  readonly subject?: Named;
  readonly class?: number;
  /** The first calendar year of the school year from which on this class follows this curriculum. */
  readonly since?: number;
  readonly except: FilterThings;
  /**
   * Computed at import (`core/filters.ts`, `groupsAsked`): groups that are there although not named, because a question of theirs is on; and named
   * ones of which no independent question is.
   */
  readonly more?: readonly string[];
  readonly less?: readonly string[];
}

/* -- Stories: what they are stands in the index, their steps in a file (`content/story.ts` walks them) ---------- */

/** A sound, a film or a picture of a story. `package`: its path in a ZIP. Without `file` it is named and still missing. */
export interface StoryMedia extends Partial<FileRef> {
  readonly name: string;
  readonly package: string;
  readonly mime: string;
  readonly title?: Words;
  /** Seconds, as the author says them. */
  readonly duration?: number;
}
export interface StoryThings { readonly towers: readonly TowerId[]; readonly groups: readonly GroupId[] }
/** A STORY of this layer. Its id is the id of its entry. It stands beside the towers and belongs to what it names; it asks their questions. */
export interface StoryEntry {
  readonly v: 1;
  readonly name: string;
  readonly title: Words;
  /** One or two sentences: what it is about. */
  readonly says: Words;
  readonly regions: readonly string[];
  readonly towers: readonly TowerId[];
  readonly groups: readonly GroupId[];
  /** What somebody should know before, and what the story brings in. Neither locks anything. */
  readonly needs: StoryThings;
  readonly introduces: StoryThings;
  readonly minutes: number;
  /** How many steps, whether somebody speaks or a film runs, and which questions are asked: to be said without opening the file. */
  readonly steps: number;
  readonly sound?: true;
  readonly questions: readonly string[];
  readonly content: FileRef;
  readonly media: readonly StoryMedia[];
}

/** Values a story keeps while it runs. */
export type StoryValue = string | number | boolean;
/**
 * One condition; where a list stands, all of them must hold.
 * `value`: a value of the story `is`, `atLeast`, `atMost` · `step`: how a question or choice went (`right`, `wrong`, `partial`, the name of an
 * option) · `visited`: a step was seen · `group`: how well it is known, 0 to 1 · `tower`: it is won · `any`: one of these · `not`: none of these.
 */
export type StoryWhen =
  | { readonly value: string; readonly is?: StoryValue; readonly atLeast?: number; readonly atMost?: number }
  | { readonly step: string; readonly is: string }
  | { readonly visited: string; readonly is?: boolean }
  | { readonly group: GroupId; readonly atLeast?: number; readonly atMost?: number }
  | { readonly tower: TowerId; readonly won?: boolean }
  | { readonly any: readonly StoryWhen[] }
  | { readonly not: readonly StoryWhen[] };

export interface StoryOption {
  /** Kept with the learner: which way was taken. */
  readonly name: string;
  readonly text: Words;
  readonly to: string | null;
  readonly when?: readonly StoryWhen[];
  readonly set?: Readonly<Record<string, StoryValue>>;
  readonly add?: Readonly<Record<string, number>>;
}
export const STEP_TYPES = ['show', 'line', 'question', 'choice', 'condition', 'set', 'end'] as const;
export type StepType = (typeof STEP_TYPES)[number];
/** One step. Everywhere `null` as the next one means: the story ends. */
export interface StoryStep {
  readonly name: string;
  readonly type: StepType;
  readonly title?: Words;
  /** Markup as on a slide. Of a question: what is said before it is asked. */
  readonly text?: Words;
  readonly speaker?: Words;
  readonly drawing?: unknown;
  /** Names of media of the story. `music` goes on over the steps until another one, or `null`, comes. */
  readonly image?: string;
  readonly alt?: Words;
  readonly audio?: string;
  readonly video?: string;
  readonly music?: string | null;
  /** Only this piece of the audio, in seconds. */
  readonly piece?: readonly [number, number];
  /** Which words are spoken when; seconds of the audio file. */
  readonly sync?: readonly { readonly t: readonly [number, number]; readonly text: string }[];
  /** A good place to stop: the story does not go on by itself from here. */
  readonly rest?: Words;
  /** A question of a tower. `predict`: only a guess, nothing is counted. */
  readonly question?: string;
  readonly predict?: true;
  readonly options?: readonly StoryOption[];
  /** A way that was taken cannot be taken again. */
  readonly once?: true;
  readonly when?: readonly StoryWhen[];
  readonly yes?: string | null;
  readonly no?: string | null;
  readonly set?: Readonly<Record<string, StoryValue>>;
  readonly add?: Readonly<Record<string, number>>;
  readonly next?: string | null;
  /** After a question; missing: `next`. */
  readonly right?: string | null;
  readonly wrong?: string | null;
  readonly partial?: string | null;
}
export interface StoryFile {
  readonly v: 1;
  readonly start: string;
  /** Seconds between what was spoken and the next step, where nothing spoken follows at once. */
  readonly pause?: number;
  readonly steps: readonly StoryStep[];
}

/** Taking an import back: the entries as they stood before (`null`: they did not exist), and the state it led to. */
export interface ImportEntry {
  readonly v: 1;
  readonly at: string;
  readonly what: string;
  readonly from: number;
  readonly to: number;
  readonly before: readonly { readonly id: string; readonly kind: string; readonly version?: number; readonly data: unknown }[];
  /** `before` as a sealed file, when it would be too long for an entry. */
  readonly rest?: FileRef;
  /** Files only the earlier state needs; deleted when this entry goes (the last `UNDO_KEPT` are kept). */
  readonly files: readonly string[];
}
export const UNDO_KEPT = 3;

/* -- The skeleton: always loaded -------------------------------------------------------------------------- */

/** One tower in the skeleton file, as a row to keep 100,000 of them small. */
export interface SkeletonRow {
  readonly id: TowerId;
  readonly name: string;
  readonly title: Words;
  /** `[entrance number, needed towers…]` for every entrance. */
  readonly ways: readonly (readonly [number, ...TowerId[]])[];
  /** The numbers of its groups (own layer), in the author's order. */
  readonly groups: readonly number[];
  readonly x: number;
  readonly y: number;
  readonly height: number;
  readonly minutes: number;
}
export interface SkeletonFile { readonly v: 1; readonly regions: Readonly<Record<string, readonly SkeletonRow[]>> }

/* -- The content: loaded on entering ---------------------------------------------------------------------- */

/**
 * One sentence of a slide that is told, and what happens in the picture with it. The words and the names are those of
 * every board that is built up (`pages/motion/scene/scheme/standing.ts`): an item, `item/element`, `l:connection`.
 * `above`: it is lifted into the picture, to the end of the slide or for so many sentences (itself counted).
 */
export interface Saying {
  readonly text: Words;
  readonly show?: readonly string[];
  readonly hide?: readonly string[];
  readonly back?: readonly string[];
  readonly highlight?: readonly string[];
  readonly above?: true | number;
}
/** A picture several slides of a tower use: written once, named by them. `board`: structure only, never positions. */
export interface PictureContent { readonly n: number; readonly name: string; readonly board: Readonly<Record<string, unknown>> }

/** A picture on a slide: a sealed file of the collection, or a drawing/graphic as JSON (`cogita/SlideDrawing.tsx`). */
export interface Slide {
  readonly n: number;
  readonly name: string;
  /** Markup of the app (`library/libraryMarkup.ts`). References: `[[word|lex:term]]`, `![quote|bib:entry, place]`. */
  readonly text: Words;
  /** Groups of its tower it belongs to: where only a part of the tower is chosen it is shown if one of them is there. Left out: to everybody. */
  readonly groups?: readonly GroupId[];
  readonly drawing?: unknown;
  /** `hash`: where the file came with an import, so that the same one is not stored twice. */
  readonly image?: { readonly file: string; readonly mime: string; readonly alt: Words; readonly hash?: string };
  /** Somebody reads the slide, or it is about something one hears. The slide can be read without it. */
  readonly audio?: Sound;
  /** The sentences, where the slide is told. `text` is then made from them (`content/says.ts`) and never written by hand. */
  readonly says?: readonly Saying[];
  /** What the sentences speak about: a picture of the tower by name (this layer's first, then those beneath), or one of its own. */
  readonly picture?: string | { readonly board: Readonly<Record<string, unknown>> };
}

export interface EntranceContent { readonly n: number; readonly name: string; readonly title?: Words; readonly needs: readonly TowerId[]; readonly slides: readonly Slide[] }
export interface GroupContent { readonly n: number; readonly name: string; readonly title: Words }
/** Voluntary slides that connect this tower with another one; they bring no questions. */
export interface BridgeContent { readonly n: number; readonly name: string; readonly to: TowerId; readonly slides: readonly Slide[] }

export interface QuestionContent {
  readonly n: number;
  readonly name: string;
  /** Group ids: direct ones also in several towers. */
  readonly direct: readonly string[];
  readonly covers: readonly (readonly [group: string, share: number])[];
  /** `answer` as `questions/answerKey.ts` gives it; the losses by group id, 0 to 1. */
  readonly mistakes: readonly { readonly answer: string; readonly loss: Readonly<Record<string, number>> }[];
  /** The question itself, as the question types of the app read it (`cogita/questionTypes.ts`): `{ form, prompt, … }`. */
  readonly ask: Readonly<Record<string, unknown>>;
  /** What is played with it. Without `aloud` the answer needs it (`needsEar`): then whoever cannot listen now passes the question over. */
  readonly audio?: Sound & { readonly aloud?: true };
}
/** It cannot be answered without hearing it. */
export const needsEar = (q: Pick<QuestionContent, 'audio'>): boolean => q.audio !== undefined && q.audio.aloud !== true;

/** A SOUND of a slide or a question. `package`: its path in a ZIP. Without `file` it is named and still missing. `words`: what is heard, for reading. */
export interface Sound extends Partial<FileRef> { readonly package: string; readonly mime: string; readonly words?: Words }

/** Everything of one tower that one layer says. In an `over` pack only what that layer adds. */
export interface TowerContent {
  readonly id: TowerId;
  readonly name?: string;
  readonly title?: Words;
  readonly slides: readonly Slide[];
  readonly entrances: readonly EntranceContent[];
  readonly groups: readonly GroupContent[];
  readonly questions: readonly QuestionContent[];
  readonly bridges: readonly BridgeContent[];
  readonly pictures?: readonly PictureContent[];
  /** What the tower rests on: entries of a Lexicon (terms, thoughts), passages of the Bibliotheca. */
  readonly rests?: readonly { readonly on: string; readonly place?: string; readonly role?: string }[];
}
export interface PackFile { readonly v: 1; readonly towers: readonly TowerContent[] }

/* -- What is computed for everybody ----------------------------------------------------------------------- */

export interface ReachFile {
  readonly v: 1;
  /** Finished covers of the questions that stand in this region. */
  readonly reach: Readonly<Record<string, readonly (readonly [group: string, share: number])[]>>;
  /** What all independent questions of a group cover in common (order 4.2): what counts further from it. */
  readonly common: Readonly<Record<string, readonly (readonly [group: string, share: number])[]>>;
  /**
   * Only in an `over` region: values of base things that are different in this world, because this layer adds an entrance or
   * a question to them. Their place on the map never changes.
   */
  readonly heights?: Readonly<Record<TowerId, number>>;
}
