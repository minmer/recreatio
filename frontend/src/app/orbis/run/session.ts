/**
 * ORBIS — THE SESSION: one learner in one opened world. The only thing the screens talk to; it joins the store
 * (`store/`), the merged world (`world/`) and the rules (`core/`). No React here; `useSession.ts` is the hook.
 *
 * CONTRACT for the screens. The class behind it is built in `openSession.ts`; nothing in `ui/` imports `store/` or `core/`
 * for anything but types and constants.
 *
 * Order 4.3 and 4.7: opening shows the kept values at once and computes nothing before the first picture; after an answer the
 * towers in sight are computed at once, the others in the background.
 */

import type { BridgeContent, EntranceContent, GroupContent, QuestionContent, Slide } from '../content/content';
import type { Answer, GroupId, GroupState, LayerId, Level, Place, QuestionId, RegionId, TowerId, TowerState, WinLevel } from '../core/types';
import type { Tree } from '../core/tree';
import type { Spacing } from '../../cogita/knowness';
import type { Stack } from '../store/openStack';
import type { TownPlaces } from '../store/town';
import type { Brought } from './brought';
import type { PutOff } from './later';
import type { Stories } from './stories';
import type { Chosen } from './chosen';
import type { Needs } from './ways';
import type { World } from '../world/world';

/** A sentence for the person, already in their language, and whether trying again makes sense. */
export interface Trouble { readonly text: string; readonly again: boolean; /** Not for this browser, or not there at all: nobody can say which. */ readonly closed?: boolean }

/** What the map colours a tower by. `care`: 0 nothing to do, 1 due for repetition, 2 warning (all groups below 30 percent). */
export interface TowerLook {
  readonly level: Level;
  readonly care: 0 | 1 | 2;
  /** Every question of its own fell away with something beneath: nothing to ask here any more (`orbisRun.quiet`). It neither falls nor is due. */
  readonly quiet?: true;
}

/** Summed up for the map from afar and the panel of a region, all regions beneath it included. */
export interface RegionLook {
  readonly towers: number;
  readonly won: number;
  readonly due: number;
  readonly warn: number;
  readonly fallen: number;
  /** Only where a part of the world is chosen: towers nobody chose that a chosen one needs. They are in `due`, `warn` and `fallen` too. */
  readonly along?: { readonly towers: number; readonly won: number };
}

/** A slide and the layer that says it: its `lex:` is a shelf of that layer or of one beneath it. */
export type LayerSlide = Slide & { readonly layer: LayerId };

/** A tower as its page shows it: from all layers, the entrance already chosen by what the learner has. */
export interface TowerPage {
  readonly tower: TowerId;
  /** The one with the fewest missing towers; the learner does not choose. */
  readonly entrance: EntranceContent;
  /** Needed by that entrance and not yet at level 1. */
  readonly missing: readonly TowerId[];
  /** Slides of the entrance, then the core slides. */
  readonly slides: readonly LayerSlide[];
  readonly groups: readonly (GroupContent & { readonly id: GroupId; readonly state: GroupState | null })[];
  /** Not seen yet first; voluntary, without questions. */
  readonly bridges: readonly (BridgeContent & { readonly id: string; readonly seen: boolean; readonly slides: readonly LayerSlide[] })[];
  /** Quiet check questions while explaining (`way: 'path'`): they do not count for winning this tower. */
  readonly practice: readonly QuestionId[];
  /** Only where a part of the world is chosen: so many questions wait because they need something that is neither chosen nor known (D96). */
  readonly later?: number;
}

/** One question to be put, and what a right answer to it would bring. */
export interface Turn {
  readonly question: QuestionId;
  readonly content: QuestionContent;
  /** Stable for this turn: shuffling options, random numbers. */
  readonly seed: string;
  readonly place: Place;
  /** Sum of what a right answer adds to all groups it touches; 0.6 = 60 points. */
  readonly influence: number;
  readonly groups: readonly { readonly id: GroupId; readonly tower: TowerId; readonly share: number }[];
}

/** What happened through one answer: for the calm sentence after it. */
export interface Outcome {
  readonly answer: Answer;
  readonly won: readonly { readonly tower: TowerId; readonly level: WinLevel; readonly by: 'arena' | 'moment' }[];
  readonly groups: readonly { readonly id: GroupId; readonly before: number; readonly after: number }[];
}

export interface Given { readonly right: number; readonly key?: string }

/** Any sequence of questions. `next` may have to load a region first. */
export interface Run {
  readonly kind: 'tower' | 'arena' | 'repeat' | 'tree-repeat';
  readonly at: TowerId | RegionId | null;
  /** How many are left if everything is right (order 4.6). For the arena an estimate that falls. */
  readonly left: number;
  readonly asked: number;
  next(): Promise<Turn | null>;
  answer(turn: Turn, given: Given): Promise<Outcome>;
  /** "Ask me in three hours", on this device (`later.ts`): no answer. `sound`: everything that needs hearing. */
  skip(turn: Turn, sound?: boolean): void;
  /** Per tower concerned: how the round stands. For the end of a run and the picture of the arena. */
  standing(): readonly { readonly tower: TowerId; readonly right: number; readonly of: number; readonly level: Level }[];
}

/** One tower in the tree: ask, explain, once more (order 4.6). */
export type TreeAction =
  | { readonly do: 'ask'; readonly turn: Turn }
  | { readonly do: 'explain'; readonly page: TowerPage }
  | { readonly do: 'on'; readonly tower: TowerId };
export interface TreeVisit {
  readonly tower: TowerId;
  step(): Promise<TreeAction>;
  answer(turn: Turn, given: Given): Promise<Outcome>;
  /** As in a `Run`. */
  skip(turn: Turn, sound?: boolean): void;
  /** "I don't know this yet": straight to the explanation. */
  unknown(): void;
  explained(): void;
}

export type SavedGoal = { readonly kind: 'tower' | 'region'; readonly id: string };

export interface Session {
  readonly world: World;
  /** May this person change the opened layer? */
  readonly writes: boolean;
  /** Things the author of the opened layer should look at are in `world.problems`. */
  readonly trouble: Trouble | null;
  /** Files or entries of the world that could not be read: towers may be missing that are there. Left out or `null`: everything was read. */
  readonly unread?: Trouble | null;
  /** The service has an older state of a layer than this device: somebody has to decide (`ui/OlderState.tsx`). Left out: no. */
  readonly older?: Stack | null;
  /** Where the houses stand in the town view (`store/town.ts`). Left out: worked out for the picture. */
  readonly town?: TownPlaces;
  /**
   * The base has changed since the opened layer was checked against it, or the spacing was changed: the values are being computed anew
   * (`orbisRun.computing`). Until then no tower is shown lower and none is won by the moment.
   */
  readonly computing: boolean;
  /** How far apart repetitions lie: the learner's own choice for this world, else the author's, else the app's. */
  readonly spacing: { readonly spacing: Spacing; readonly from: 'own' | 'area' | 'default'; readonly changeable: boolean };
  /** `null`: no choice of one's own. */
  setSpacing(own: Spacing | null): void;
  /** Answers not sent yet (offline). */
  readonly waiting: number;

  tower(id: TowerId): TowerState;
  look(id: TowerId): TowerLook;
  region(id: RegionId | null): RegionLook;
  /** What a tower stands on, by the entrance its page shows, and what of it is missing (`ways.ts`). */
  needs(id: TowerId): Needs;
  /** One can begin with it: so many towers it stands on. `null`: something is missing. */
  free(id: TowerId): number | null;
  /** Knowness of a group now, 0 to 1; `null` as long as its region is not loaded. */
  group(id: GroupId): number | null;

  /** What the map shows now: computed before everything else, and at once after an answer. */
  sight(ids: Iterable<TowerId>): void;

  page(id: TowerId): Promise<TowerPage>;
  question(id: QuestionId): Promise<QuestionContent>;
  seenBridge(id: string): void;
  /** A practice question of a tower as a turn. `null`: it cannot be shown, go on with the next. */
  practiceTurn(tower: TowerId, question: QuestionId): Promise<Turn | null>;
  /** An answer on the learning path of a tower. */
  practise(tower: TowerId, turn: Turn, given: Given): Promise<Outcome>;

  /** A question asked outside a run or the tree (practice, a story) is put off (`Run.skip`). */
  skip(turn: Turn, sound?: boolean): void;
  /** What is put off on this device now; `null`: nothing. */
  readonly putOff: PutOff | null;
  /** Ask all of it again now. */
  askNow(): void;

  startTower(id: TowerId): Promise<Run>;
  startArena(region: RegionId): Promise<Run>;
  /** Only groups asked before. `null`: the whole world. */
  /** `of`: the ids of towers and regions look alike; left out, a tower goes first. */
  startRepeat(at: TowerId | RegionId | null, of?: 'tower' | 'region'): Promise<Run>;
  /** How many questions that would be, all right; 0: nothing is due. */
  countRepeat(at: TowerId | RegionId | null, of?: 'tower' | 'region'): Promise<number>;

  /** Goals are kept with the learner, for this world. */
  readonly goals: readonly SavedGoal[];
  setGoals(goals: readonly SavedGoal[]): void;
  tree(): Promise<Tree>;
  visit(tower: TowerId): Promise<TreeVisit>;
  /** On opening the tree and after half an hour, between two towers. `null`: nothing to repeat. */
  treeRepeat(): Promise<Run | null>;
  /** Half an hour has passed since `treeRepeat` was asked last. */
  readonly timeForTreeRepeat: boolean;

  /** Which part of the world this learner has chosen, and what there is to choose (`chosen.ts`). Nothing chosen: everything here is as in a world without filters. Left out: nothing can be chosen here. */
  readonly chosen?: Chosen;

  /** The stories of this world, and where this learner stands in them (`stories.ts`). Left out: there are none. */
  readonly stories?: Stories;

  /** Where one was last: the map's camera and the open tower or region. */
  place(): string | null;
  keepPlace(place: string): void;

  /** A picture or a sound of a slide or a question, as an address this tab can show or play. */
  picture(file: string, mime: string): Promise<string>;
  /** Tells about new values, trouble, sent answers. `revision` counts up with every change. */
  readonly revision: number;
  subscribe(heard: () => void): () => void;
  /** After a trouble that may pass, or when the network is back. */
  retry(): Promise<void>;
  /** Answers given in this browser before signing in, for this world: `takeAlong` brings them into the account. */
  readonly here: number;
  takeAlong(): Promise<void>;
  /** Progress from the earlier world this one was made from. Left out or `null`: it was not made from one. */
  readonly brought?: Brought | null;
  /** Somebody learns here with a personal link: whose it is; `null`: not with one. `notMe`: said, then the world is opened anew. */
  readonly byLink?: { readonly name: string | null } | null;
  notMe?(): void;
  /**
   * Nobody is signed in and no personal link or place learns here: what is learned stays in this tab for this visit. `link`: the world opened by a link
   * that several may hold, given to this area; whoever says who they are learns for good (`ui/Visit.tsx`). `null`: not a visit.
   */
  readonly guest?: { readonly link: string | null } | null;
  /** What a visit left in this tab becomes this learner's. `false`: not now, it is still there. */
  takeVisit?(): Promise<boolean>;
  /** Sends what waits and lets everything go. */
  close(): void;
}
