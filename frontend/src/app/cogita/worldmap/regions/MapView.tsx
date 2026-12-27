/**
 * 2026-12-17/18 — THE MAP: the regions of the world drawn as the one map. It writes nothing itself —
 * its buttons are the map's own actions (`learnerButtons`, `PanelActions`, the challenges in the arena).
 *
 * Round 3 — ONE ISLAND, ONE CAMERA. The whole world is one island (`rgIsland.ts`: computed once, cached by its input hash) drawn by
 * the renderer (`WorldPillars` with a `RegionLayer`, `rgDraw.ts`). Every tower, region, building and road keeps its place.
 *
 * Round 4 — THREE FOCUS LEVELS (`rgView.focusLevel`), one camera; each step is a camera glide plus animation, never a rebuild:
 * <code>
 *   0 island   regions with name and badge, Start, one connector per neighbouring pair; towers flat stubs without names; no roads,
 *              junctions, symbols or routes. Only regions can be tapped (→ 1, or → 2 for a region of towers).
 *   1 region   a region whose parts are regions: the camera eases in, neighbours dimmed; its sub-regions with name and badge; its
 *              towers grow to medium (staggered), at most five named (next, fading, goal); its layers as flat symbols, the routes
 *              (episodes and lessons — one kind) through it as thin lines. Sub-regions and symbols can be tapped; towers cannot.
 *   2 towers   a region whose parts are towers: towers at full height with discs and short names, siblings medium and dimmed; the
 *              roads of the region and leaving it; labs as low buildings. Towers, roads and symbols can be tapped.
 * </code>
 * 2026-12-24 (documentation/world-map/MAP-USE-ORDER.md) — HOW PEOPLE USE THE MAP, replacing the sheet, the header row and the
 * situations: <code>
 *   the box      one box above its thing (`boxNow`; the picture places it in every frame, `boxAnchor.ts`, never clamped): the house,
 *                a region (its hub), a tower, a laboratory, a person, a path — a name, one line, at most three buttons; "More" is a
 *                page with one way back; an attack takes the whole stage. One tap opens, the same tap closes, nothing is swallowed
 *   the circle   the only control at the top: its ring shows the steps of the region one is in (a region is a chapter,
 *                `model/chapters.ts`); a tap opens the travel book (next step, the region, all regions, what was won, settings)
 *   next step    `model/nextStep.ts`: exactly one; its thing glows and carries the arrow; its box opens when the map opens
 *   zoom         the level follows what one looks at (`mapFeel.ts`): checked at rest, with hysteresis; the camera never moves for it.
 *                A tower large enough on the screen is hit at any level; a tap never zooms out
 *   paths        targets only from a chosen tower, and only its own (`pathPick`); hovering only names a thing
 * </code>
 *
 * 2026-12-18 (r7, Part F phase 2) — the picture is the map's stage (`map3d/MapStage.tsx`): full graphics = the 3D map, simple = the 2D
 * canvas; the light, the graphics choice, the guards and the hand-over live there. This view only says what to show.
 */

import { forwardRef, Fragment, lazy, Suspense, useContext, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { setLabApproach, useLabApproach } from '../../../ui/stage/stageSettings';
import { canBrowserFull, holdBare, leaveEntry, stageBack, stageEntries, toggleBrowserFull } from '../../../ui/stage/stageStore';
import { Switch } from '../../../ui/Switch';
import { hourOf, keptLight, MAP_LIGHTS, mapPalette, type MapLight } from '../wmDaylight';
import { useMotion } from '../../../ui/motion';

import type { T } from '../../../core/i18n';
import { Icon } from '../../../ui/icons';
import { LevelMark } from '../../../ui/LevelMark';
import { CalcDockSlot } from '../../calc/calcHost';
import { MapPartOf, MapStays } from '../mapCore';
import { GraphicsPick } from '../MapMenu';
import { useBackStep } from '../../../chat/backStep';
import { TowerLayers } from '../../worksheet/LayerLinks';
import type { PanelActions } from '../WorldPanels';
import type { PlayEvent, TowerButton } from '../WorldPillars';
import { MapStage, type StageHandle } from '../map3d/MapStage';
import { guardianColour, guardianMarkOf, hueOf as guardianHue, LIFE_LEFT, LIFE_RING_DAY, LIFE_TAKEN } from '../map3d/m3Guardians';
import { arenaPlan, askMs, type ArenaBefore, type ArenaGuardian, type ArenaMoment, type ArenaScope } from '../play/arena/arenaModel';
import { hubShape, type HubRank } from './hubShape';
import type { SharedCam } from '../../follow/followModel';
import { groupTint, mix as mixRgb, oklch, rgbCss, roleColour, type LineColour, type Rgb, type Role } from '../wmColors';
/** 2026-12-19 (§4) — the knowledge colour (dark value): tower fill by state. */
const KNOWLEDGE: Rgb = roleColour('knowledge', 'dark');
import { nodeFocus, routeFocus, type RouteFocus } from '../wmFocus';
import { plan as planRoute } from '../wmPlan';
import { sceneOf, type Scene } from '../wmScene';
import { dueOf, readyNow } from '../wmViews';
import type { WorldState } from '../wmState';
import { HOME, type Lines, type World } from '../wmTypes';
import { attackableIn, chapterHomes, chaptersOf, chapterStepOf, chapterWrites, FADING_OFFER_KEY, LAB_STAGES, needsMet, nextStepInputOf, nextStepOf, offerDayOf, rankNameKey, ROOT, storyEndingWaits, wholeOf, type Chapter, type Goal, type NextStep } from '../model';
import { ChallengeMoment, ChallengeRun, toneIn, type MapMoment, type MomentEnd, type PlayMode, type RunLearner } from '../play/ChallengeRun';
import { WARN_BEFORE, type TowerCircle } from '../model/towers';
import { useDuelFit } from '../play/duelFit';
import { GroupBar } from '../play/GroupBar';
import { TriesBar } from '../play/TriesBar';
import { challengeBox, challengeNeed, missingLine, personBox, type BoxButton } from '../play/challengeBox';
import { PersonTalk } from '../play/PersonTalk';
import { guardianTone, lifeOf as lifeOfTower, repeatAt, repeatCount, repeatDots, repeatRound, takenOf, triesLeft, type ChallengeMode, type ChallengeState, type ChallengeTarget, type RepeatTarget } from '../model/challenge';
import { personNeedsOf, type PersonNeeds } from '../model/person';
import type { WorldModel } from '../play/useWorldModel';
import type { Card } from '../../cardBasics';
import type { Lang } from '../../lang';
import type { WorldPlayback } from '../wmViews';
import { leaky, pathTo, type RgRegion } from './rgBuild';
import { basinStart } from './basinClock';
import { fieldAt } from './rgFields';
import { viewChecks, type ViewWarning } from './rgChecks';
import { sameTarget, type GuardianGather, type GuardianGaveWay, type GuardianMark, type RegionLayer, type RgTarget, type ScreenBox, type WalkerTalk } from './rgDraw';
import { tipKey, tipPlace, tipPointer, TipSwitch } from './rgTip';
import { outlineOf, type MapOutline } from './rgOutline';
import { HubLegendRows, hubDepth } from './HubLegend';
import { battleOf, chainOf, prereqOf, wayOf, type Battle } from './rgEffort';
import { KnowCircleSays } from './KnowCircle';
import { knowColour, knowSectors } from '../map3d/m3Circle';
import { PrereqBar } from './PrereqBar';
import { hasNeeded, neededIn, outerStateIn } from '../../worlds/outerNeeds';
import { layersOf, storyPositionOf, type MapLayers, type StoryLayer } from './rgLayers';
import { LENSES, regionProgress, towerLook, type Lens, type LensLine, type TowerLook } from './rgLenses';
import { towerFocus } from './rgScene';
import { badgeOf, chainMarkOf, endTower, focusLevel, groundMeaning, homeRegionOf, islandAnchors, islandExtent, itemTowers, regionLayerOf, topIndexOf, viewScene, type LayerItem } from './rgView';
import { shortName, wrapName } from './rgShort';
import type { MapData } from './useMapData';
import { keepTourSeen, MapTour, TOUR_STEPS } from './MapTour';
import { HomeEdge, HouseArrow } from './HouseArrow';
import { anchorKey, lacksOver, traceKey, tracePath, type BoxAnchor, type MapBoxAt, type MapTrace, type TraceTarget } from './boxAnchor';
import { hubArea } from './rgIsland';
import { starOf } from '../map3d/m3Banner';
import { BOX_FRESH_MS, fillOf, levelRegion, NAME_SHARE, NAME_SHARE_REGIONS, NAMES_NARROW, NAMES_WIDE, namesInMiddle, SETTLE_MS, tapSlop, TOWER_HIT_PX, weakMotion, type GroundView } from './mapFeel';
import { dragThrough, dropLeaving, leaveAbove } from '../../../ui/above';
import { softEdges } from '../../../ui/softEdges';
import { keepPageStill } from '../../../ui/pageZoom';
import { dockOf, grew, insetOf, placeOf, WIDE_PX } from './mapInset';
import { NO_INSET, type Inset } from '../map3d/m3Inset';
import './regions.css';

/* P6 (owner 2026-12-24) — the guardians' arena: three.js and its scene only when a challenge runs (the model above is pure). */
const Arena = lazy(() => import('../play/arena/Arena'));

/** What the play side (Kennenlernen / Herausfordern, a person's questions) needs of the host. */
/** How a step of the host ended in the arena. */
export type ArenaEndHandler = (how: 'done' | 'left' | 'learn', towers: readonly string[]) => void;

export interface PlayHost {
  readonly learner: RunLearner;
  readonly cardsByGroup: ReadonlyMap<string, readonly Card[]>;
  readonly lang?: Lang;
  /** Kennenlernen: open the explanation path of the first of these towers (the host's own way: led to it). */
  readonly onTrain: (towers: readonly string[]) => void;
  /** 2026-12-20 — what of a challenge is showing: while its questions cover the map ('run'), the host keeps the map's state still. */
  readonly onMode?: (mode: PlayMode) => void;
}

export interface MapViewProps {
  /** 2026-12-26 — this path was left in the middle: its box offers to go on there, or from its beginning. */
  readonly pathPaused?: (section: string) => boolean;
  /** 2026-12-26 (COGITA-ORDER D1, D2) — the path left in the middle last (the next step offers it), what the learner chose as their goal, and how
      they choose it; absent: no learner here. */
  readonly lastPath?: string | null;
  readonly learnGoal?: Goal | null;
  readonly onLearnGoal?: (goal: Goal | null) => void;
  readonly data: MapData;
  /** The world model: the one source of what is conquered, fading, ready and of every rank (B3); absent: the classic state. */
  readonly model?: WorldModel | null;
  readonly play?: PlayHost | null;
  readonly world: World;
  readonly lines: Lines;
  readonly state: WorldState;
  readonly t: T;
  readonly nameOf: (id: string) => string;
  /** The colours of the lines (the map's `useMapLook().colours`). */
  readonly lineColour: ReadonlyMap<string, LineColour>;
  /** The classic pillar width and height scale. */
  readonly pillarWidth: number;
  readonly heightScale: number;
  /** The name of the world (the first crumb). */
  readonly worldName?: string;
  /** The buttons over a tower (`learnerButtons(...).tower`). */
  readonly buttons: (id: string) => readonly TowerButton[];
  readonly canLearn: boolean;
  /** 2026-12-22 (order A) — the tour never starts by itself; `arrow`: a new person sees an arrow to the house (`tourArrow.ts`). */
  readonly tour?: { readonly arrow: boolean; readonly seenKey: string; readonly onArrowGone?: () => void };
  readonly act: PanelActions;
  readonly goal: string | null;
  readonly levels: number;
  /** Authors only: the region check and „Sprawdzenie mapy". */
  readonly mapCheck: boolean;
  /** Where the learner is in an episode (`positionFor(progress.positions, EPISODE_POSITION(id))`); absent: no learner. */
  readonly storyAt?: (episode: string) => { readonly step?: string; readonly done?: boolean } | undefined;
  /** The way card of a running navigation (the map's own). */
  readonly under: ReactNode;
  /** Where the view opens (default: the world, lens "map") — for static renders in checks. */
  readonly initial?: { readonly at?: string; readonly lens?: Lens; readonly choice?: string; readonly regionPanel?: boolean; readonly tower?: string; readonly lead?: boolean; readonly item?: LayerItem; readonly hint?: RgTarget; readonly legend?: boolean; readonly more?: boolean; readonly help?: boolean };
  /**
   * Round 4 — where a route is played alone ("self") or led in class ("lead"): the existing episode / class session screens
   * (`href('odcinki', id)`, `href('zajecia', id, 'sam')`, `href('zajecia', session)`); null: not available.
   */
  readonly routeLink?: (to: 'self' | 'lead', id: string, lesson: boolean) => string | null;
  /** Writers of the base (the existing role check, `writes`): may mark today's lesson (a highlight, never stored). */
  readonly teacher?: boolean;
  /** For checks: the layer handed to the renderer, each time it changes. */
  readonly onLayer?: (layer: RegionLayer, scene: Scene) => void;
  /* -- Hooks of the host shell (Part A): all optional, pass-throughs to the painter or small additions --------------------------- */
  readonly compact?: boolean;
  readonly full?: boolean;
  /** The camera comes from outside (a followed teacher): nothing can be operated; `onCamera` reports the own camera (leading). */
  readonly follow?: SharedCam | null;
  readonly following?: boolean;
  readonly onCamera?: (cam: SharedCam) => void;
  /** What changed since the last showing (conquest feedback), held under a finish sheet, played after `playAfter` ms. */
  readonly playback?: WorldPlayback | null;
  readonly onPlayback?: (e: PlayEvent) => void;
  readonly hold?: boolean;
  readonly playAfter?: number;
  /** Towers with an open class task (a pennant), links to other worlds per tower, roads the class does not see. */
  readonly tasks?: ReadonlySet<string> | null;
  readonly portals?: ReadonlyMap<string, number> | null;
  /** The mode view (known / to discover / due / gaps): only these towers lit, unless a stage lens lights its own. */
  readonly modeLit?: ReadonlySet<string> | null;
  /** During class or contest selection the map navigates regions, but only towers and roads go to the picker. */
  readonly intercept?: { readonly place?: (id: string) => void; readonly section?: (id: string) => void } | null;
  /** What is chosen now (a tower, a road, a region, an item), reported on every change; null: nothing. */
  readonly onChoose?: (chosen: MapChosen | null) => void;
  /** Applied once per `at`: the map goes where a followed teacher is (region, tower, item). Unknown kinds are ignored. */
  readonly focusOn?: { readonly kind: string; readonly id: string; readonly at: number } | null;
  /** The roads of a running guided way (shown as the route while nothing else is chosen). */
  readonly wayRoute?: readonly string[] | null;
  /** 2026-12-25 — a step of the guided way picked in its strip, or a saved way opened in the house: marked, framed, its way shown. */
  readonly wayPick?: MapWayPick | null;
  /** 2026-12-25 — the saved ways: the travel book lists them (the host's `home`); the best next thing among them is the house's „Learn". */
  readonly ways?: MapWays | null;
  /** 2026-12-25 (W8) — the running way's next step (`wmWays.stepThing`): it blinks red on the map; null: no way runs (the house blinks). */
  readonly wayStep?: { readonly place: string | null; readonly section: string | null } | null;
  /** More of a tower's station panel (links to other worlds, the stories around it). */
  readonly towerExtra?: (id: string) => ReactNode;
  /** 2026-12-26 — what a thing needs in another world ("@@…"), with the way there and back (`OuterNeeds.tsx`); absent: nobody learns here. */
  readonly outerNeeds?: ((kind: 'tower' | 'story' | 'lesson' | 'lab', id: string, refs: readonly string[]) => ReactNode) | undefined;
  /** r8 Part 1: the host's own buttons for the top bar's right end (full screen / full page while the map is embedded). */
  readonly corner?: ReactNode;
  /** 2026-12-19 — the world's loading layer: what the stage has drawn (`MapStage.onDrawn`). */
  readonly onDrawn?: (s: { readonly canvas: boolean; readonly gpu: 'off' | 'wait' | 'ready' }) => void;
  /**
   * 2026-12-22 (STAGE, W3/W6/W7) — go INTO a place of the map (a laboratory's bench, a story, a lesson) on the one stage, over the map;
   * false when the host cannot (then the old link of the panel is used).
   */
  readonly enterItem?: (kind: 'lab' | 'story' | 'lesson', id: string, how?: 'walker') => boolean;
  /** 2026-12-26 (COGITA-ORDER F7) — who teaches here: "Teach this story" at its person and its house (prepare it and start it with a class). */
  readonly teachStory?: (id: string) => void;
  /** 2026-12-22 (RUIN ↔ STAGE seam, L6) — how far each laboratory's building stands (0–10), from the learner; passed to the 3D map. */
  readonly labStages?: ReadonlyMap<string, number>;
  /** 2026-12-26 — of a finished laboratory: its level, the one of its weakest task (1 done · 2 without help · 3 without mistakes). */
  readonly labLevels?: ReadonlyMap<string, number>;
  /** 2026-12-24 (MAP-USE-ORDER §4) — the host's own settings, shown in the travel book (its menu, points, replay); `close` closes the book. */
  readonly book?: (close: () => void) => ReactNode;
}

export interface MapChosen { readonly kind: 'place' | 'section' | 'region' | 'story' | 'lab' | 'lesson'; readonly id: string }

/**
 * 2026-12-25 (the owner: "I must really see the selected path or the selected tower") — WHAT THE WAY SHOWS ON THE MAP: its roads up to
 * the step (`route`, the gold edge of the shown way), the step's tower ringed (`place`) and its road chosen (`section`); the camera
 * frames them in the free part of the stage (above the strip). `house`: a saved way opened in the house's box — the box stays open
 * and the house is framed with it.
 */
export interface MapWayPick {
  readonly key: string; readonly route: readonly string[]; readonly place: string | null; readonly section: string | null; readonly house?: boolean;
  /** 2026-12-25 — the picked step's short name, held on the map at the thing while it is picked (a story: its line; else its tower). */
  readonly name?: string;
}
/**
 * 2026-12-25 (the owner: "the home is the place where the arrow shows me: here you have something to do") — THE SAVED WAYS ON THE
 * MAP: `home` stands in the house's box; `next` (the best next thing among them, `wmWays.bestWayNext`) takes the invitation of the next
 * step — after a teacher's task, before everything else. Its `key` is a box key (`place:<tower>`, `start`), `open` shows the way in
 * its strip with the step picked, `go` begins the step.
 */
export interface MapWays {
  readonly home: ReactNode;
  readonly next: { readonly key: string; readonly reason: string; readonly label: string; readonly open: () => void; readonly go: () => void; readonly target?: string; readonly step?: string } | null;
  /** 2026-12-25 — the other accepted ways with a next step (the one used last first): rows under the house's Learn. */
  readonly others?: readonly { readonly target: string; readonly key: string; readonly step: string; readonly go: () => void }[];
}

/** What the host shell asks of the map by hand. */
export interface MapViewHandle {
  /** The map is dark now (night light or its hour): the arena over it is, too. */
  night(): boolean;
  /** Start the map tour (four steps on the real map). */
  tour: () => void;
  /** Go to a tower / a road / a region (the flight included). */
  show(kind: 'place' | 'section' | 'region', id: string): void;
  /** Glide the camera to a tower or the middle of a road (the guided way). */
  glide(kind: 'place' | 'section', id: string): void;
  /** Where a tower or a road stands on the screen now (viewport px) or null. */
  spot(kind: 'place' | 'section' | 'home', id: string): { readonly x: number; readonly y: number } | null;
  replay(): void;
  /** The whole world, as the map opens; what was chosen is let go. */
  fit(): void;
  /**
   * 2026-12-22 (STAGE, L6) — the calm approach: the camera goes close to a laboratory (or another thing of the map) before it is entered.
   * 2026-12-23 (STORY): where the thing lands on the screen (viewport px; the place grows out of it), null when it is not on the map.
   */
  approach(kind: 'lab' | 'story' | 'lesson', id: string): { readonly x: number; readonly y: number } | null;
  /**
   * 2026-12-22 (STAGE, W16) — show a thing of the map with its panel (where a place opened by its address lies). 2026-12-23 (STORY,
   * W20) `still`: the panel only — the camera stands where it stands (a story that ended there: the thing offers itself).
   */
  open(kind: 'lab' | 'story' | 'lesson', id: string, still?: boolean): void;
  /**
   * 2026-12-23 (STORY, C.6) — the story's camera and her: down to her (ms of the flight), one leg with her to a scene's tower (ms; the
   * camera travels with her), a tap ends what moves, where she stands on the screen, the camera now (checks).
   */
  downTo(story: string): number;
  lead(story: string | null, to: string | null): number;
  skip(): void;
  walkerSpot(story: string): { readonly x: number; readonly y: number } | null;
  /** 2026-12-24 (GUARDIANS-ORDER §6) — where a guardian stands on the screen now (viewport px, the middle of his figure); null: not drawn. */
  guardianSpot(tower: string): { readonly x: number; readonly y: number } | null;
  camera(): { readonly x: number; readonly y: number; readonly dist: number; readonly yaw: number; readonly tilt: number; readonly h?: number } | null;
  /**
   * 2026-12-23 (Z6, C.5.1 "going out is the same way back", C.5.2 "the map stays where it is") — after a place entered with
   * `approach`: the camera goes back to where it stood before the approach. Nothing when the map was moved since.
   */
  retreat(): void;
  /** 2026-12-24 (§7) — after something finished: the box of the new next step opens. */
  showNext(): void;
  /** 2026-12-26 — nothing chosen: every box above a thing closes (a step of the way begins). */
  clear(): void;
  /**
   * 2026-12-26 (owner: "give the repetition and conquering of a tower the same layout as the arena layout") — a step of the host begun in
   * the arena: a tower conquered, or these cards repeated (`towers`: where they are asked; the rest at their own towers). `onEnd` hears
   * how it ended once the map is back: 'done' closes at once (no end page: the host goes on), 'learn' with the towers to learn first.
   * False: nothing here can ask it (the host uses its own run).
   */
  conquer(tower: string, onEnd?: ArenaEndHandler): boolean;
  repeat(cards: readonly string[], towers: readonly string[], onEnd?: ArenaEndHandler): boolean;
  /** 2026-12-26 (COGITA-ORDER D1, `?go=review:`) — the short round of a region (ROOT: of the world) begins; false: nothing is due there now. */
  round(region: string): boolean;
  /** §8.1 — what the ending of this story waits for, in words; null: it does not wait. */
  storyWaits(story: string): string | null;
}

/** The region colours (one per top region, in order). */
export const RG_COLOURS: readonly Rgb[] = ['#2a78d6', '#eb6834', '#1baf7a', '#c98500', '#d55181', '#3f8f2a', '#6250d6', '#c94544']
  .map((h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)] as const);
const FALLBACK = oklch(0.5, 0.05, 250);
const EMPTY: ReadonlySet<string> = new Set();

/** A row of a panel that leads somewhere: a lens (and its choice), optionally an item to focus. */
type Pick = { readonly lens: Lens; readonly id: string | null; readonly item?: LayerItem };
type Row = { readonly key: string; readonly text: string; readonly pick: Pick | null };

/** Static renders (checks) have no layout effects. */
const useIsoLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect;

/** While mounted, "back" (phone / browser) calls `onBack` — one per level opened. */
function LevelBack({ onBack }: { readonly onBack: () => void }) {
  useBackStep(onBack);
  return null;
}

const LENS_OF: Readonly<Record<LayerItem['kind'], Lens>> = { story: 'stories', lesson: 'lesson', lab: 'map' };
const NO_IDS: ReadonlySet<string> = new Set();
/** No names in the middle of the picture. */
const NO_NAME_KEYS: readonly string[] = [];
const NO_LEAD: ReadonlyMap<string, string> = new Map();

/** What the sheet is about: one shape for every panel (station, item, region, Start, world). */
interface SheetSpec {
  readonly key: string;
  readonly panel: string;
  readonly attrs?: Readonly<Record<string, string | number>>;
  readonly title: string;
  readonly badge?: ReactNode;
  /** At rest (the main actions); absent: the sheet opens at once. */
  readonly peek?: ReactNode;
  readonly body?: ReactNode;
  readonly close: () => void;
}

/** Round 5 — the one-line hint (2026-12-24: hovering with a mouse only names the thing): what, where (CSS px in the stage), its name. */
type Hint = { readonly target: RgTarget; readonly box: ScreenBox; readonly text: string };

/** At most so many missing towers named in a waiting story's box. */
const LACKS_SHOWN = 3;
/** 2026-12-25 — at most so many towers named in the box of a story or laboratory not open yet (all of them on its page, "⋯"). */
const CLOSED_SHOWN = 4;
/** A button of the box above the thing (at least 44 × 44 px, `regions.css`). */
/** 2026-12-24 (GUARDIANS-ORDER §6) — a moment of a challenge shown now (`since`: performance.now() at its start). */
/** 2026-12-25 — `endAt`: when it is over by itself. */
interface MomentNow { readonly m: MapMoment; readonly since: number; readonly resolve: (e: MomentEnd | void) => void; endAt?: number }
/**
 * 2026-12-25 (owner: "this should be the main background during the conquering … full screen"; documentation/world-map/ARENA.md) —
 * THE CHALLENGE SCREEN's arena: its guardians (2026-12-25, owner: "all the guardians for all the towers" — every guardian of the run,
 * in its sectors, from the start; and a guest who asks an easier question), who stands at the centre, the moment that plays (every
 * guardian it touches as he was before it), the host's last skip, and whether the night's colours hold.
 */
interface Duel { readonly scope: ArenaScope; readonly members: readonly string[]; readonly asking: string | null; readonly am: ArenaMoment | null; readonly skipAt: number; readonly dark: boolean }
/** The guardians step into a new arena (it fades in, the line is read): full motion · reduced or off (ms). */
const GATHER_MS = { full: 1200, still: 900 } as const;
/** With "Animations: off" nothing moves: an answer's reaction is one change, its line stands this long (ms). */
const STILL_MS = { right: 600, wrong: 600, gaveWay: 700 } as const;
/** A CSS time of ui/moves.css in ms (0 with "Animations: off"). */
function cssMs(name: string): number {
  if (typeof document === 'undefined') return 0;
  const raw = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  const n = parseFloat(raw);
  if (!Number.isFinite(n)) return 0;
  return raw.endsWith('ms') ? n : raw.endsWith('s') ? n * 1000 : n;
}
type BoxBtn = { readonly key: string; readonly label: string; readonly run: () => void; readonly line?: boolean; readonly title?: string; readonly data?: Readonly<Record<string, string>>; readonly peek?: (on: boolean) => void; readonly icon?: TileIcon; readonly sub?: string };
/**
 * 2026-12-24 (the owner) — THE THREE WAYS AS SYMBOLS: a tower's (and a region's) box shows its name and at most three clear tiles —
 * Conquer (a flag: the guardian asks now), Lead me (a way: first the towers it stands on, then this one), Teach me (a book: learn it
 * first). "More" is only "⋯" in the head.
 * 2026-12-25 (the owner) — the two ways to conquer say which they are: "Zdobądź · tylko ta wieża" and "Zdobądź kaskadowo · z wieżami
 * pod nią" (the challenge with its foundation — it was called "Lead me", which it is not); each tile has its short second line.
 */
type TileIcon = 'conquer' | 'cascade' | 'teach' | 'learn' | 'listen' | 'lab' | 'repeat';
const TILE_OF: Readonly<Record<string, TileIcon>> = { challenge: 'conquer', withFoundation: 'cascade', getToKnow: 'teach' };
function TileMark({ icon }: { icon: TileIcon }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" data-rg-tile-icon={icon}>
      {icon === 'conquer' && <><path d="M6 21V4" /><path d="M6 4h11l-2.5 4L17 12H6" /></>}
      {icon === 'cascade' && <><path d="M9 12V3" /><path d="M9 3h7l-1.8 2.5L16 8H9" /><path d="M3 21h18" /><path d="M5 21v-3h4v-3h6v3h4v3" /></>}
      {icon === 'teach' && <><path d="M3 6c3-1.5 6-1.5 9 0v13c-3-1.5-6-1.5-9 0z" /><path d="M21 6c-3-1.5-6-1.5-9 0v13c3-1.5 6-1.5 9 0z" /></>}
      {icon === 'learn' && <><path d="M3 21c3-1 5-4 8-5s5 0 7-2" /><path d="M15 13V3" /><path d="M15 3h6l-1.5 2.5L21 8h-6" /></>}
      {icon === 'listen' && <><path d="M4 15v-3a8 8 0 0 1 16 0v3" /><path d="M4 14h3v6H5.5A1.5 1.5 0 0 1 4 18.5z" /><path d="M20 14h-3v6h1.5a1.5 1.5 0 0 0 1.5-1.5z" /></>}
      {icon === 'lab' && <><path d="M9 3h6" /><path d="M10 3v6l-5.5 9.5A1.7 1.7 0 0 0 6 21h12a1.7 1.7 0 0 0 1.5-2.5L14 9V3" /><path d="M7 15h10" /></>}
      {icon === 'repeat' && <><path d="M20 11a8 8 0 0 0-14.3-4L4 9" /><path d="M4 4v5h5" /><path d="M4 13a8 8 0 0 0 14.3 4L20 15" /><path d="M20 20v-5h-5" /></>}
    </svg>
  );
}
/** One button of a box: a tile with its symbol, its word and a short second line, or a plain button. */
const boxButton = (b: BoxBtn): ReactNode => (
  <button key={b.key} type="button" className={`wk-btn${b.line === true ? ' wk-btn-line' : ''}${b.icon !== undefined ? ' rg-tile' : ''}`} title={b.title} onClick={b.run}
    {...(b.peek === undefined ? {} : { onPointerEnter: () => b.peek?.(true), onPointerLeave: () => b.peek?.(false), onFocus: () => b.peek?.(true), onBlur: () => b.peek?.(false) })}
    data-rg-action={b.key} {...Object.fromEntries(Object.entries(b.data ?? {}).map(([k, v]) => [`data-${k}`, v]))}>{b.icon !== undefined && <TileMark icon={b.icon} />}{b.icon !== undefined ? <span className="rg-tile-word">{b.label}{b.sub !== undefined && <small className="rg-tile-sub">{b.sub}</small>}</span> : b.label}</button>
);
/** What the box above a thing shows: a name, one line, at most three buttons (⋯ at the top opens `more` as a page). */
interface BoxSpec {
  readonly key: string;
  readonly kind: string;
  readonly anchor: BoxAnchor;
  readonly title: string;
  readonly mark?: ReactNode;
  readonly line?: string | null;
  readonly extra?: ReactNode;
  readonly buttons: readonly BoxBtn[];
  /** 2026-12-25 — a quiet row under the tiles (the repetition round's entry), so the tiles stay the box's first thing. */
  readonly after?: ReactNode;
  readonly more?: SheetSpec | null;
  readonly attrs?: Readonly<Record<string, string | number>>;
  /** 2026-12-25 — the buttons as full-width rows one under the other, as many as given (the house). */
  readonly rows?: true;
  readonly close: () => void;
}
/** The next step as the map shows it: its thing (box key), why, about how long, its one button, how to open its box. */
type NextThing = { readonly key: string; readonly reason: string; readonly go: BoxBtn | null; readonly select: () => void; readonly auto?: false };
/** 2026-12-25 (W8) — the red ring of the next step is this much wider than the ring of a chosen thing (it stands outside it). */
const TRACE_RING = 1.25;
/** The box key of a next step's thing (the house for a choice). */
const nextKeyOf = (n: NextStep | null): string | null => {
  if (n === null) return null;
  switch (n.kind) {
    case 'teacher': return `place:${n.tower}`;
    case 'resume': return n.what === 'path' ? `section:${n.id}` : `${n.what}:${n.id}`;
    case 'fading': return `region:${n.region}`;
    case 'choose': return 'start';
    default:
      if (n.step.kind === 'towers') return n.tower !== undefined ? `place:${n.tower}` : `region:${n.region}`;
      if (n.step.kind === 'lab') return n.step.lab === undefined ? `region:${n.region}` : `lab:${n.step.lab}`;
      return n.step.story === undefined ? `region:${n.region}` : `story:${n.step.story}`;
  }
};
/** 2026-12-24 (MOTION-ORDER M8) — a name as the search compares it: no case, no diacritics ("lodz" finds "Łódź"). */
const foldName = (s: string): string => s.normalize('NFD').replace(/\p{M}+/gu, '').toLowerCase().replace(/ł/g, 'l').replace(/ß/g, 'ss').replace(/ø/g, 'o').replace(/æ/g, 'ae').replace(/œ/g, 'oe').replace(/đ/g, 'd'); // i18n-ignore (data: letters for comparing, not words)
/** The unfolded house shows this many of each group at first (all groups in sight); a quiet row shows the rest. */
const HOME_SHOWN = 4;
/** The search's results: at most this many. */
const FIND_MAX = 8;
type FindKind = 'region' | 'tower' | 'story' | 'lab';
/** What the invitation over the next step names (its words: cogitaRegions.invite.*). */
type InviteKind = 'start' | 'teacher' | 'resumeStory' | 'resumePath' | 'resumeLab' | 'fading' | 'tower' | 'region' | 'lab' | 'story';
const inviteKind = (n: NextStep | null): InviteKind => {
  if (n === null) return 'region';
  switch (n.kind) {
    case 'teacher': return 'teacher';
    case 'resume': return n.what === 'story' ? 'resumeStory' : n.what === 'path' ? 'resumePath' : 'resumeLab';
    case 'fading': return 'fading';
    case 'choose': return 'start';
    default:
      if (n.step.kind === 'towers') return n.tower !== undefined ? 'tower' : 'region';
      if (n.step.kind === 'lab') return n.step.lab === undefined ? 'region' : 'lab';
      return n.step.story === undefined ? 'region' : 'story';
  }
};
/** The story's last look at a place (Map3D's STORY_NEAR × 2): the box a panel opened "still" makes room for. */
const STILL_NEAR = 140;
/**
 * 2026-12-24 (browser check) — a finger's tap on the map ends a moment on its lift; the click the browser sends after it would land on
 * the question that has the screen again (an answer chosen by mistake). That one click is swallowed (within GHOST_MS).
 */
const GHOST_MS = 450;
const swallowGhostClick = (): void => {
  const stop = (e: MouseEvent): void => { e.stopPropagation(); e.preventDefault(); window.removeEventListener('click', stop, true); };
  window.addEventListener('click', stop, true);
  window.setTimeout(() => window.removeEventListener('click', stop, true), GHOST_MS);
};

export const MapView = forwardRef<MapViewHandle, MapViewProps>(function MapView(p, handleRef) {
  const { data, world, lines, state, t, nameOf } = p;
  const { island, map } = data;
  const S = island.scale;
  const pillars = useRef<StageHandle | null>(null);
  /* What the picture shows (the legend leaves out the figure rows when no figures are drawn). */
  const [shown, setShown] = useState<{ readonly renderer: 'gpu' | 'canvas'; readonly figures: boolean }>({ renderer: 'canvas', figures: false });
  /* A world that is one region (small, no hints) opens inside it: the world is the region. */
  const [at, setAt] = useState<string | null>(p.initial?.at ?? (p.initial?.item === undefined ? (map.regions.length === 1 ? map.regions[0]!.key : null) : homeRegionOf(map, data.layers, p.initial.item)));
  const [startPanel, setStartPanel] = useState(false);
  /* 2026-12-26 — the house's box unfolded to everything possible now; it always opens with its two */
  const [homeOpen, setHomeOpen] = useState(false);
  const [homeWhole, setHomeWhole] = useState<ReadonlySet<string>>(new Set());
  useEffect(() => { if (!startPanel) { setHomeOpen(false); setHomeWhole(new Set()); } }, [startPanel]);
  const [lane, setLane] = useState<string | null>(null);
  const [tower, setTower] = useState<string | null>(p.initial?.tower ?? null);
  const [lead, setLead] = useState(p.initial?.lead === true);
  const [regionPanel, setRegionPanel] = useState(p.initial?.regionPanel === true);
  /** The layer item whose panel is open (a building, a station row, a region row, „Szczegóły"). */
  const [panel, setPanel] = useState<LayerItem | null>(p.initial?.item ?? null);
  const [lens, setLens] = useState<Lens>(p.initial?.lens ?? (p.initial?.item !== undefined ? LENS_OF[p.initial.item.kind] : 'map'));
  const [choice, setChoice] = useState<Partial<Record<Lens, string>>>(
    p.initial?.lens !== undefined && p.initial.choice !== undefined ? { [p.initial.lens]: p.initial.choice }
      : p.initial?.item !== undefined ? { [LENS_OF[p.initial.item.kind]]: p.initial.item.id } : {});
  /*
    2026-12-26 (the owner: "these paths connected to a story are visible … I hadn't selected a person, a story") — a lens that only came
    with an item's box goes with it: the box closed, the map is the plain map again. Only a lens set by hand (or by the page) stays.
  */
  const itemLens = useRef(p.initial?.item !== undefined && p.initial.lens === undefined);
  useEffect(() => { if (panel === null && itemLens.current) { itemLens.current = false; setLens('map'); } }, [panel]);
  const node = at === null ? null : map.nodes.get(at) ?? null;
  const path = useMemo(() => pathTo(map, at), [map, at]);
  const level = focusLevel(map, at);
  const lessonIds = data.lessonIds ?? NO_IDS;
  const leadBy = data.leadBy ?? NO_LEAD;
  const [hint, setHint] = useState<Hint | null>(null);
  /** 2026-12-25 — the things in the middle of the picture that name themselves at rest (`place:<id>` / `region:<key>`, nearest first). */
  const [centreNames, setCentreNames] = useState<readonly string[]>(NO_NAME_KEYS);
  /** Feedback 2026-12-19 (point 9): the story walker tapped or clicked — 2026-12-24: her box above her head. */
  const [walkerCard, setWalkerCard] = useState<{ readonly id: string } | null>(null);
  const hintRef = useRef<Hint | null>(null);
  hintRef.current = hint;
  /* 2026-12-19 (owner): the one label is a tooltip next to the pointer — where the pointer is (stage px), the element, the switch. */
  const ptr = useRef<{ x: number; y: number; touch: boolean } | null>(null);
  const tipEl = useRef<HTMLDivElement | null>(null);
  const tip = useRef(new TipSwitch());
  const tipWait = useRef(0);
  /** 2026-12-24 (MAP-USE-ORDER §3, §4) — the long content of the open box as a page, the travel book, a challenge over the whole stage, „Something else", the conquest shown once. */
  /* The box key whose "More" page is open; `initial.more` (static renders in checks): the page of whatever box opens first ('*'). */
  const [more, setMore] = useState<string | null>(p.initial?.more === true ? '*' : null);
  const [book, setBook] = useState(p.initial?.legend === true);
  /* 2026-12-24 (GUARDIANS-ORDER §9) — "?" at the top right: always closed at first, opens only on a tap (`initial.help` for static renders). */
  const [help, setHelp] = useState(p.initial?.help === true);
  /* The light as the travel book shows it (the stage keeps it; read when the book opens). */
  const [lightNow, setLightNow] = useState<MapLight | null>(null);
  /*
    2026-12-24 (GUARDIANS-ORDER §4–§7) — A CHALLENGE OF THE GUARDIANS, OR A PERSON WHO ASKS FIRST: the question has the whole screen
    (ChallengeRun / PersonTalk); the map shows what an answer did for a moment (`moment`) while the questions stay mounted, unseen.
  */
  const [challenge, setChallenge] = useState<ChallengeTarget | null>(null);
  /** 2026-12-26 — the playback shown to its end (its id): from then on the map is the learner's own again (`playing`). */
  const [playedOut, setPlayedOut] = useState<number | null>(null);
  const onPlayback = (e: PlayEvent): void => { if (e.kind === 'start') setPlayedOut(null); else if (e.kind === 'end') setPlayedOut(e.id); p.onPlayback?.(e); };
  /** The challenge as the model has it now (the map draws its guardians from it). */
  const [chState, setChState] = useState<ChallengeState | null>(null);
  const chStateRef = useRef<ChallengeState | null>(null);
  /** The challenge as it was before the latest answer was taken on ("Dalej"): the arena's "before". */
  const prevCs = useRef<ChallengeState | null>(null);
  /** 2026-12-25 — the last guardian picked in the arena (`n` counts the picks: ChallengeRun's `pick`). */
  const [pickReq, setPickReq] = useState<{ readonly tower: string; readonly n: number } | null>(null);
  /** 2026-12-25 (owner: "the question should be the same") — the one picked while a question is open: he asks after it (a still mark). */
  const [nextPick, setNextPick] = useState<string | null>(null);
  /** 2026-12-25 (GUARDIANS-ORDER §4) — a group chosen in the group bar while a question is open (`n` counts: ChallengeRun's `group`),
   *  and the group marked "next" meanwhile (also a waiting guardian's, picked). */
  const [groupReq, setGroupReq] = useState<{ readonly index: number; readonly n: number } | null>(null);
  const [groupNext, setGroupNext] = useState<number | null>(null);
  /** 2026-12-25 — the start's choice as the learner sets it: the arena shows it (lit and dimmed groups) before "Start". */
  const [choiceView, setChoiceView] = useState<{ readonly mode: ChallengeMode; readonly group: number } | null>(null);
  const onRunState = (s: ChallengeState): void => { prevCs.current = chStateRef.current; chStateRef.current = s; setChState(s); };
  const [moment, setMoment] = useState<MomentNow | null>(null);
  /* 2026-12-25 — the challenge screen's arena; the screen fades out (M3) before it goes. */
  const [duel, setDuelNow] = useState<Duel | null>(null);
  const duelRef = useRef<Duel | null>(null);
  const setDuel = (d: Duel | null): void => { duelRef.current = d; setDuelNow(d); };
  const [duelLeaving, setDuelLeaving] = useState(false);
  /** The round's end page stands (ChallengeRun mode 'result'): the last asker walks back to his plinth (W2). */
  const [duelOver, setDuelOver] = useState(false);
  const leavingRef = useRef(false);
  /** The next guardian walks to the centre: resolved when he stands there (or on a tap). */
  const askWait = useRef<{ readonly resolve: () => void; tm: number } | null>(null);
  const momentRef = useRef<MomentNow | null>(null);
  /** Where the current stage gathers — the same start and the same members for the whole stage (a new start: they walk again). */
  const [gatherAt, setGatherAt] = useState<GuardianGather | null>(null);
  /** Who gave way in this run (he bows and goes, his tower sinks, flowers come up there), until the run closes. */
  const [gaveLog, setGaveLog] = useState<readonly GuardianGaveWay[]>([]);
  const gaveLogRef = useRef(gaveLog);
  gaveLogRef.current = gaveLog;
  /* MOTION-ORDER W9 — the towers just won and when the basin of their region starts to rise (after W6). */
  const [basinAt, setBasinAt] = useState<{ readonly towers: readonly string[]; readonly since: number } | null>(null);
  useEffect(() => { if (basinAt !== null) basinStart(basinAt.since); }, [basinAt]);
  const [talk, setTalk] = useState<{ readonly id: string; readonly asks: readonly string[] } | null>(null);
  /** The questions have the screen: no box, no "?", no travel book, no arrow. */
  const covering = challenge !== null || talk !== null;
  const motion = useMotion();
  const [conquest, setConquest] = useState<string | null>(null);
  /** The next flight to a region goes there whatever the zoom (going out: the sea, back, the travel book). */
  const flyAlways = useRef(false);
  /** Today's lesson (a writer marks it): a highlight in this session only. */
  const [today, setToday] = useState<string | null>(null);
  const [tourAt, setTourAt] = useState<number | null>(null);
  /** A focus change that comes with its own flight (an item, a tower): the region's flight is skipped once. */
  const ownFlight = useRef(false);

  /* -- r8 Part 1: THE STAGE IS THE SCREEN — every control floats on it; the camera keeps the focus out from under them ------------------ */
  const stageRef = useRef<HTMLDivElement | null>(null);
  /* 2026-12-26 — a pinch or Ctrl + wheel over a box, a name or a button never zooms the page (also a map inside a page). */
  useEffect(() => (stageRef.current === null ? undefined : keepPageStill(stageRef.current)), []);
  const [stageW, setStageW] = useState(0);
  const narrow = stageW < WIDE_PX;
  const insetNow = useRef<Inset>(NO_INSET);
  const lastFly = useRef<readonly [number, number, number, number] | null>(null);
  /* 2026-12-23 (Z6) — where the camera stood before an approach (the 3D camera, else the last box of the simple map): `retreat` goes back. */
  const backOut = useRef<{ readonly cam: ReturnType<MapViewHandle['camera']>; readonly box: readonly [number, number, number, number] | null } | null>(null);
  const reflyTimer = useRef(0);
  /** The challenge's own parts (the questions cover the map): the host keeps the map's state still meanwhile. */
  const onPlayMode = (m: PlayMode) => { setDuelOver(m === 'result'); p.play?.onMode?.(m); };
  const measure = () => {
    const el = stageRef.current;
    if (el === null) return;
    const where = placeOf(el);
    el.style.setProperty('--rg-tl', `${where.left}px`);
    el.style.setProperty('--rg-tt', `${where.top}px`);
    el.style.setProperty('--rg-stage-h', `${where.h}px`);
    setStageW((w) => (w === where.w ? w : where.w));
    const I = insetOf(el);
    const D = dockOf(el);
    el.style.setProperty('--rg-dock-b', `${D.bottom}px`);
    el.style.setProperty('--rg-dock-r', `${D.right}px`);
    const was = insetNow.current;
    if (I.top === was.top && I.right === was.right && I.bottom === was.bottom && I.left === was.left) return;
    insetNow.current = I;
    el.style.setProperty('--rg-inset-t', `${I.top}px`);
    el.style.setProperty('--rg-inset-r', `${I.right}px`);
    el.style.setProperty('--rg-inset-b', `${I.bottom}px`);
    el.style.setProperty('--rg-inset-l', `${I.left}px`);
    pillars.current?.setInset(I);
    /* The sheet came up (or the bar grew): the camera makes room, so what the panel is about stays in the free part. */
    if (grew(was, I) && lastFly.current !== null) {
      window.clearTimeout(reflyTimer.current);
      reflyTimer.current = window.setTimeout(() => { if (lastFly.current !== null) pillars.current?.flyTo(lastFly.current); }, 160);
    }
  };
  useIsoLayoutEffect(() => { measure(); });
  useEffect(() => {
    const el = stageRef.current;
    if (el === null || typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(() => measure());
    ro.observe(el);
    const ctl = el.closest('.cg-wm-main')?.querySelector(':scope > .cg-wm-controls');
    if (ctl != null) ro.observe(ctl);
    return () => { ro.disconnect(); window.clearTimeout(reflyTimer.current); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  /* -- Names, colours, looks ------------------------------------------------------------------------------------------------ */
  const short = (id: string): string => shortName(nameOf(id), data.hints.short.get(id));
  const regionName = (r: RgRegion): string => r.name ?? t('cogitaRegions.region.around', { name: short(r.central) });
  const mdl = p.model != null && p.model.ready ? p.model : null;
  const mst = mdl?.state ?? null;
  const readySet = useMemo(() => (mdl === null || mdl.world === null || mst === null ? null : new Set(attackableIn(mdl.world, mst, ROOT))), [mdl, mst]);
  const readyOf = (id: string): boolean => (readySet !== null ? readySet.has(id) : readyNow(state, id));
  const playName = (id: string): string => { if (id === ROOT) return p.worldName ?? ''; const r = map.nodes.get(id); return r !== undefined ? regionName(r) : nameOf(id); };
  const looks = useMemo(() => {
    const m = new Map<string, TowerLook>();
    for (const id of map.towers.keys()) {
      const mt = mst?.towers.get(id);
      if (mt === undefined || mdl === null) { m.set(id, towerLook(state.places.get(id), dueOf(state, id).length)); continue; }
      /* The model's word: fading = won and about to fall, or fallen; conquered; met (an answer or a level); new. */
      m.set(id, mt.warns || mt.faded ? 'fading' : mt.conquered ? 'conquered' : mt.met || mt.level > 0 ? 'met' : 'new');
    }
    return m;
  }, [map, state, mst, mdl]);
  const lookOf = (id: string): TowerLook => looks.get(id) ?? 'new';
  /** 2026-12-26 — the look in words: one that has fallen is not "time to review" any more but no longer the learner's. */
  const lookSays = (id: string): string => { const mt = mst?.towers.get(id); return mt?.faded === true && !mt.conquered ? t('cogitaRegions.look.fallen') : t(`cogitaRegions.look.${lookOf(id)}`); };
  const conquered = (id: string): boolean => mst?.towers.get(id)?.conquered ?? state.places.get(id)?.conquered === true;
  const progressOf = (r: RgRegion) => regionProgress(r.towers, lookOf, conquered);
  /* Per tower and per region: the top region (its colour). */
  const topIndex = useMemo(() => topIndexOf(map), [map]);
  /* 2026-12-19 (§4): a region's ground tint is its group's (four desaturated tints by top region); its parts vary in lightness only. */
  const tintStep = useMemo(() => { const m = new Map<string, number>(); for (const n of map.nodes.values()) { const sib = n.parent === null ? [] : map.nodes.get(n.parent)?.children ?? []; const i = sib.indexOf(n.key); m.set(n.key, i < 0 ? 0 : (i % 3) - 1); } return m; }, [map]);
  /* 2026-12-19 (owner: "the colours of the region are completely gone") — the quiet group tints belong to the "station" look only. */
  const stationLook = island.look === 'station';
  const hueOf = (key: string): Rgb => (stationLook ? groupTint(topIndex.get(key) ?? 0, tintStep.get(key) ?? 0, 'dark') : RG_COLOURS[(topIndex.get(key) ?? 0) % RG_COLOURS.length]!);
  /* Tower fill follows state in the knowledge colour (the scene washes it by what is known), never the region. */
  const towerColour = (): Rgb => KNOWLEDGE;
  const itemName = (id: string): string => data.names.get(id)?.name ?? id;

  /* -- The layers with the learner's state (what is conquered, where in each story) — never moves anything ------------------ */
  const layers: MapLayers = useMemo(() => {
    const storyAt = p.storyAt;
    return layersOf({
      ...data.layerInput, conquered: (id) => mst?.towers.get(id)?.conquered ?? state.places.get(id)?.conquered === true,
      ...(mst === null ? {} : { outer: (ref: string, by?: string) => outerStateIn(mst, ref, by) }),
      ...(storyAt === undefined ? {} : { storyAt: (id: string) => { const ep = data.episodeIns.get(id); return ep === undefined ? undefined : storyPositionOf(ep, storyAt(id)); } })
    });
  }, [data.layerInput, data.episodeIns, state, mst, p.storyAt]);

  /* -- 2026-12-24 (MAP-USE-ORDER §6, §7) — every region a chapter; exactly one next step ------------------------------------------ */
  const labStageOf = (id: string): number => p.labStages?.get(id) ?? 0;
  const thingAnchors = useMemo(() => islandAnchors(data.layers), [data.layers]);
  const homes = useMemo(() => chapterHomes({ nodes: map.nodes, leafOf: map.leafOf, hints: data.hints, anchors: thingAnchors }), [map, data.hints, thingAnchors]);
  const chapters = useMemo((): ReadonlyMap<string, Chapter> | null => (mdl === null || mdl.world === null ? null : chaptersOf({
    world: mdl.world, conquered, ...(mst === null ? {} : { outer: (ref: string, by: string) => hasNeeded(mst, by)(ref) }),
    stories: layers.stories.map((s) => ({ id: s.id, ...(s.question === undefined ? {} : { question: s.question }), parts: s.parts, ...(s.progress === undefined ? {} : { progress: s.progress }) })),
    labs: layers.labs.map((l) => ({ id: l.id, stage: labStageOf(l.id) })), home: homes, questionOf: (k) => map.nodes.get(k)?.question, values: mdl.learnerValues
  })), [mdl, mst, state, layers, homes, p.labStages, map]); // eslint-disable-line react-hooks/exhaustive-deps
  /* Fading is offered at most once a day (this device): the day read once — the offer shown now stays until it is done. */
  const offerKey = FADING_OFFER_KEY(p.tour?.seenKey ?? 'map');
  const [fadingDay] = useState(() => { try { return Number(window.localStorage.getItem(offerKey) ?? '0'); } catch { return 0; } });
  const markFading = () => { try { window.localStorage.setItem(offerKey, String(offerDayOf(Date.now()))); } catch { /* private mode: offered again */ } };
  const nextIn = useMemo(() => (chapters === null || mdl === null || mdl.world === null || mst === null || !p.canLearn ? null : nextStepInputOf({
    mdl: { world: mdl.world, state: mst, now: mdl.now, training: (k) => mdl.training(k) }, chapters, stories: layers.stories, labs: layers.labs, labStages: p.labStages ?? null,
    path: p.lastPath ?? null, tasks: p.tasks ?? null, fadingDay, goal: p.learnGoal ?? null, at
  })), [chapters, mdl, mst, p.canLearn, p.tasks, layers, at, fadingDay, p.labStages, p.lastPath, p.learnGoal]); // eslint-disable-line react-hooks/exhaustive-deps
  const next = useMemo((): NextStep | null => (nextIn === null ? null : nextStepOf(nextIn)), [nextIn]);
  /** Whether the learner's progress is known here at all (no model: the map says nothing about what is next, never "all done"). */
  const nextKnown = chapters !== null && mdl !== null && mdl.world !== null && mst !== null && p.canLearn;
  /** §8.1 — the ending of a chapter's story waits for its towers and its laboratory (null: it does not wait). */
  const endingWaitsOf = (story: string) => (chapters === null ? null : storyEndingWaits(chapters.get(homes.get(story) ?? ''), story));

  /* -- The scene: on the island's geometry (same heights, discs, roads as the world's own scene computes) ---------- */
  const extent = useMemo(() => islandExtent(island), [island]);
  const baseScene = useMemo(() => sceneOf(world, lines, state, island.geometry, { placeColour: towerColour, lineColour: p.lineColour, fallback: FALLBACK }), [world, lines, state, island, p.lineColour, topIndex]); // eslint-disable-line react-hooks/exhaustive-deps
  const scene = useMemo(() => viewScene(baseScene, island, extent, lines, tower), [baseScene, tower, island, extent, lines]);

  /* -- Lenses: episodes (and the self-study flows), lessons, stages ----------------------------------------------------------- */
  type Listed = { readonly id: string; readonly name: string; readonly towers: readonly string[] };
  const lensLists: Readonly<Record<'stories' | 'lesson', readonly Listed[]>> = useMemo(() => ({
    stories: [...layers.stories.map((s) => ({ id: s.id, name: s.name, towers: s.stations.map((x) => x.tower) })), ...data.stories.map((f) => ({ id: f.id, name: f.name, towers: f.stops.map((x) => x.tower) }))],
    lesson: [...layers.stories.filter((s) => lessonIds.has(s.id)).map((s) => ({ id: s.id, name: s.name, towers: s.stations.map((x) => x.tower) })), ...layers.lessons.map((x) => ({ id: x.id, name: x.name, towers: x.towers }))]
  }), [layers, data.stories, lessonIds]);
  const tagList = data.tags.order.filter((id) => data.tags.below(id).size > 0);
  const shownTowers = useMemo(() => new Set(node?.towers ?? map.towers.keys()), [node, map]);
  const chosenId = (l: Lens): string | null => {
    const want = choice[l];
    if (l === 'stage') return want !== undefined && data.tags.tags.has(want) ? want : tagList[0] ?? null;
    if (l === 'map') return null;
    const list = lensLists[l];
    const had = list.find((x) => x.id === want);
    if (had !== undefined) return had.id;
    const score = (x: Listed) => x.towers.filter((id) => shownTowers.has(id)).length;
    return [...list].sort((a, b) => score(b) - score(a))[0]?.id ?? null;
  };
  const lensId = lens === 'stories' || lens === 'lesson' ? chosenId(lens) : null;
  const flow: LensLine | null = lens === 'stories' ? data.stories.find((x) => x.id === lensId) ?? null : null;
  /* Round 4: at the island nothing below a region is shown — a lens draws its item only inside a focused region. */
  const lensItem: LayerItem | null = lensId === null || flow !== null || at === null ? null
    : lens === 'stories' ? { kind: 'story', id: lensId }
      : lens === 'lesson' ? (layers.stories.some((s) => s.id === lensId) ? { kind: 'story', id: lensId } : { kind: 'lesson', id: lensId }) : null;
  const item: LayerItem | null = tower !== null ? null : panel ?? lensItem;
  const stageId = lens === 'stage' ? chosenId('stage') : null;
  const stageSet = stageId !== null ? data.tags.below(stageId) : null;

  /* -- Focus: the region, the chosen tower, "lead me here" ------------------------------------------------------------------ */
  const allTowers = useMemo(() => new Set(map.towers.keys()), [map]);
  const order = useMemo(() => new Map(world.order.map((id, i) => [id, i] as const)), [world]);
  /* The way to a chosen tower: coloured on the grass once it is asked for (`lead`: "Pokaż całą drogę", which also fits the camera to it). */
  const leadFocus = useMemo((): RouteFocus | null => {
    if (tower === null || !world.places.has(tower)) return null;
    if (state.places.get(tower)?.conquered === true) return nodeFocus(state, lines, tower);
    return routeFocus(planRoute(state, tower), state, lines);
  }, [tower, state, lines, world]);
  const needsOf = (id: string): readonly string[] => world.places.get(id)?.needs ?? [];
  const buildsOf = (id: string): readonly string[] => world.places.get(id)?.builds ?? [];
  const begunOf = (id: string): boolean => lookOf(id) !== 'new';
  /* The chosen tower's foundation and dependants (stay lit; the renderer draws the links and the helpers). */
  const chainKeep = useMemo((): ReadonlySet<string> | null => {
    if (tower === null) return null;
    const m = chainMarkOf(island, tower, needsOf, buildsOf, conquered, begunOf);
    if (m === null) return null;
    const keep = new Set<string>([tower, ...buildsOf(tower)]);
    const stack = [tower];
    while (stack.length > 0) { const at = stack.pop()!; for (const n of needsOf(at)) if (!keep.has(n)) { keep.add(n); stack.push(n); } }
    return keep;
  }, [tower, island, world, state]); // eslint-disable-line react-hooks/exhaustive-deps
  const flowSections = useMemo(() => (flow === null ? null : new Set([...lines.sections.values()].filter((s) => s.line === flow.id).map((s) => s.id))), [flow, lines]);
  const focus = useMemo((): RouteFocus | null => {
    if (tower !== null) {
      const base = leadFocus ?? towerFocus(map, allTowers, tower, false, order);
      /* Round 5: no arcs in the air (the foundation lies on the ground, drawn by the region layer). */
      return { ...base, missing: new Set([...base.missing, ...(chainKeep ?? [])]), arcs: [], gates: EMPTY };
    }
    if (flowSections !== null && flow !== null) return { missing: new Set(flow.stops.map((s) => s.tower)), passed: EMPTY, remaining: flowSections, done: EMPTY, nodes: EMPTY, gates: EMPTY, current: null, arcs: [] };
    return null;
  }, [tower, leadFocus, map, allTowers, order, flowSections, flow, chainKeep]);
  /* 2026-12-25 — a picked step of the way (or a saved way opened in the house): its way up to it, while no tower is chosen. */
  const wp = p.wayPick ?? null;
  /* 2026-12-27 (the owner: "there should be only the aim …, not the whole road up to the aim") — while Start's choices are open no running way lies on the ground (a saved way opened there still does). */
  const shownWay = wp !== null && wp.route.length > 0 ? wp.route : startPanel ? null : p.wayRoute;
  /*
    2026-12-26 (the owner: "if a path is selected to get to a tower, then it's shown. But in other situations, path isn't shown") — only a
    CHOSEN way has its colour on the grass: the one asked for ("show the way", `lead`), else the picked step's or the running way's.
    A tower merely tapped, a self-study flow, a story colour none. A first tower's way is its road from Start (`start:<tower>`). The station
    look keeps its lines.
  */
  const startRoads = (ids: Iterable<string>): string[] => [...ids].map((id) => `start:${id}`).filter((k) => island.roads.some((r) => r.key === k));
  const route = ((): readonly string[] | null => {
    if (stationLook) { const l = tower !== null ? leadFocus?.remaining ?? EMPTY : flowSections ?? shownWay ?? EMPTY; return [...l].length === 0 ? null : [...l]; }
    if (tower !== null && lead && leadFocus !== null) { const l = [...leadFocus.remaining, ...startRoads([...leadFocus.missing, tower])]; if (l.length > 0) return l; }
    if (shownWay == null) return null;
    const step = wp ?? p.wayStep ?? null, l = [...shownWay, ...(step?.place == null ? [] : startRoads([step.place]))];
    return l.length === 0 ? null : l;
  })();

  /* -- What the renderer draws extra: the region layer ---------------------------------------------------------------------- */
  const groundTap = useRef<(x: number, y: number) => void>(() => undefined);
  const buildingTap = useRef<(id: string) => void>(() => undefined);
  const pointAt = useRef<NonNullable<RegionLayer['onPoint']>>(() => undefined);
  const pinAt = useRef<NonNullable<RegionLayer['onPin']>>(() => undefined);
  const itemKey = item === null ? '' : `${item.kind}:${item.id}`;
  const extraLanes = useMemo(() => (route === null ? null : new Set(route)), [route?.join(' ')]); // eslint-disable-line react-hooks/exhaustive-deps
  const baseLayer = useMemo(() => regionLayerOf({
    island, lines, at, tower, centreChosen: regionPanel,
    lens, activeLine: flow, isFlow: flow !== null, stageSet, layers, item, told: walkerCard?.id ?? null, noLearner: !p.canLearn, conquered, topIndex, hue: hueOf, station: stationLook, order,
    lessonIds, extraLanes, goal: p.goal, today, towerLabel: short, onPoint: (tg, box, how) => pointAt.current(tg, box, how), onPin: (x, y, on) => pinAt.current(x, y, on),
    needsOf, buildsOf, begun: begunOf, wayOnGround: tower !== null && !conquered(tower) && (leadFocus?.remaining.size ?? 0) === 0,
    progress: (key) => progressOf(map.nodes.get(key)!),
    regionName: (key) => wrapName(regionName(map.nodes.get(key)!)),
    sub: (x) => (x.inStage !== null ? t('cogitaRegions.region.stageShare', { count: x.inStage, total: x.total }) : t('cogitaRegions.region.pct', { pct: x.pct })),
    anchorName: itemName, look: lookOf, ready: (id) => readyOf(id),
    rankLabel: (key) => { const r = mdl?.reading(key); return r == null ? '' : `${r.rank} · ${r.rankName ?? t(rankNameKey(r.rank))}`; },
    onGround: (x, y) => groundTap.current(x, y), onBuilding: (id) => buildingTap.current(id),
    /* 2026-12-19 (map round 4, §5): whose each field is, in the model's words (held · contested = it warns · lost = fallen). */
    ...(mst === null || mdl === null ? {} : { owner: (id: string) => { const mt = mst.towers.get(id); if (mt === undefined) return 'new' as const; if (mt.conquered) return mt.warns ? 'contested' as const : 'held' as const; return mt.faded ? 'lost' as const : 'new' as const; } })
  }), [island, map, at, looks, mdl, lens, flow, stageSet, tower, lines, state, mst, order, topIndex, layers, itemKey, data.names, t, lessonIds, extraLanes, p.goal, today, leadFocus, walkerCard?.id, p.canLearn, regionPanel]); // eslint-disable-line react-hooks/exhaustive-deps
  /* 2026-12-22 (order C.8) — laboratories have no seals any more: the 3D map draws their building from `labStages` (the host's). */

  /* -- Moving: the camera glides, nothing is rebuilt ------------------------------------------------------------------------- */
  const goTo = (key: string | null, open = false) => { setAt(key); setTower(null); setLead(false); setPanel(null); setRegionPanel(open && key !== null); setStartPanel(false); setLane(null); setWalkerCard(null); setHint(null); };
  const boxOf = (key: string | null): readonly [number, number, number, number] => {
    const n = key === null ? null : map.nodes.get(key) ?? null;
    if (n === null) return island.box;
    const pad = 20 * S;
    return [n.box[0] * S - pad, n.box[1] * S - pad, n.box[2] * S + pad, n.box[3] * S + pad];
  };
  const boxAround = (pts: readonly (readonly [number, number])[], R: number): readonly [number, number, number, number] =>
    [Math.min(...pts.map((x) => x[0])) - R, Math.min(...pts.map((x) => x[1])) - R, Math.max(...pts.map((x) => x[0])) + R, Math.max(...pts.map((x) => x[1])) + R];
  /* Before the renderer knows its size, the flight waits there and starts at the target. */
  const fly = (box: readonly [number, number, number, number]) => { backOut.current = null; lastFly.current = box; pillars.current?.flyTo(box); };
  /**
   * 2026-12-24 (MAP-USE-ORDER §4) — A TAP NEVER ZOOMS OUT: far away (the thing tiny in the picture) the camera goes closer; in the
   * middle part of the picture it stays; otherwise it slides there, the zoom kept.
   */
  const nearTo = (q: readonly [number, number], around: readonly string[], R = 150) => {
    const pts: (readonly [number, number])[] = [q];
    for (const id of around) { const r = island.pos.get(id); if (r !== undefined) pts.push(r); }
    const b = boxAround(pts, R);
    const v = pillars.current?.view() ?? null;
    if (v === null) { fly(b); return; }
    const vw = v.x1 - v.x0, vh = v.y1 - v.y0;
    if (vw > (b[2] - b[0]) * 1.6 && vh > (b[3] - b[1]) * 1.6) { fly(b); return; }
    const mx = vw * 0.22, my = vh * 0.22;
    if (q[0] > v.x0 + mx && q[0] < v.x1 - mx && q[1] > v.y0 + my && q[1] < v.y1 - my) return;
    backOut.current = null; lastFly.current = null;
    pillars.current?.slideTo(q[0], q[1]);
  };
  /**
   * 2026-12-24 (GUARDIANS §7, found in the browser check) — the tower a story's person stands beside when she does not walk: the first
   * tower of her way (`m3Walkers.walkersOf`; the simple map draws her there). Her box hangs above her, so the camera takes her in too.
   */
  const personTower = (id: string): string | null => {
    const r = layer.wanderers?.find((w) => w.id === id);
    if (r === undefined) return null;
    const at = new Map<string, string>();
    for (const [tid, q] of island.pos) at.set(`${Math.round(q[0])},${Math.round(q[1])}`, tid);
    for (let i = 0; i + 1 < r.points.length; i += 2) { const tid = at.get(`${Math.round(r.points[i]!)},${Math.round(r.points[i + 1]!)}`); if (tid !== undefined) return tid; }
    return null;
  };
  /** 2026-12-27 — where a story is on the ground: at its person (3D: where she is now; the simple map: her first tower); a lesson at its board. */
  const storyAt = (id: string): { readonly x: number; readonly y: number } | null => {
    if (stationLook || lessonIds.has(id)) return island.anchors.get(id) ?? null;
    const q = pillars.current?.personAt(id) ?? null;
    if (q !== null) return q;
    const tw = personTower(id), at = tw === null ? undefined : island.pos.get(tw);
    return at === undefined ? island.anchors.get(id) ?? null : { x: at[0], y: at[1] };
  };
  const flyItem = (it: LayerItem) => {
    const a = it.kind === 'story' ? storyAt(it.id) ?? undefined : island.anchors.get(it.id);
    const her = it.kind === 'story' && stationLook ? personTower(it.id) : null;
    if (a !== undefined) { nearTo([a.x, a.y], her === null ? [] : [her], 120); return; }
    const pts: (readonly [number, number])[] = itemTowers(layers, it).flatMap((id) => { const q = island.pos.get(id); return q === undefined ? [] : [q]; });
    if (pts.length > 0) fly(boxAround(pts, 120));
  };

  /* -- 2026-12-24 (MAP-USE-ORDER §3, §5, §7) — what the picture draws for the box: the mark on the ground, the paths that answer, pale regions, the next thing -- */
  const hubSpot = (key: string): { readonly x: number; readonly y: number; readonly r: number } => {
    const h = island.hubs.get(key);
    if (h !== undefined) return { x: h.x, y: h.y, r: h.r };
    const b = boxOf(key);
    return { x: (b[0] + b[2]) / 2, y: (b[1] + b[3]) / 2, r: 30 * S };
  };
  /** Where a thing of a box key stands on the ground (its mark's middle and radius). */
  const spotOfKey = (key: string | null): { readonly x: number; readonly y: number; readonly r: number } | null => {
    if (key === null) return null;
    const cut = key.indexOf(':');
    const kind = cut < 0 ? key : key.slice(0, cut), id = cut < 0 ? '' : key.slice(cut + 1);
    if (kind === 'start' || (kind === 'region' && id === ROOT)) return { x: island.home[0], y: island.home[1], r: 24 * S };
    if (kind === 'place') { const q = island.pos.get(id); return q === undefined ? null : { x: q[0], y: q[1], r: 32 * S }; }
    if (kind === 'region') return map.nodes.has(id) ? hubSpot(id) : null;
    /* 2026-12-27 — a story has no sign on the ground (its person walks): no ring where nobody stands. */
    if (kind === 'story' && !stationLook && !lessonIds.has(id)) return null;
    const a = island.anchors.get(id);
    return a === undefined ? null : { x: a.x, y: a.y, r: 22 * S };
  };
  const openKey: string | null = conquest !== null ? `region:${conquest}` : lane !== null ? null : tower !== null ? `place:${tower}`
    : panel !== null ? `${panel.kind}:${panel.id}` : walkerCard !== null ? `story:${walkerCard.id}` : startPanel ? 'start' : regionPanel && node !== null ? `region:${node.key}` : null;
  /** 2026-12-24 (the owner) — something is chosen (its box open): it stays chosen while one zooms; the zoom leads the levels without. */
  const chosenHeld = openKey !== null || lane !== null || wp !== null;
  /* 2026-12-25 — the best next thing among the saved ways takes the invitation (only a teacher's task comes before it). */
  const wayFirst = p.canLearn && p.ways?.next != null && next?.kind !== 'teacher' ? p.ways.next : null;
  /* A new person sees only the arrow to the house; a teacher's lead, a picker and following show no next step. 2026-12-25 (the owner:
     "clicking on the home … this should be the normal situation") — the invitation stands at the HOUSE (its three choices) while no
     way runs; a running way's step blinks instead (W8, `trace` below) and its strip speaks for it. */
  const nextKey = p.tour?.arrow === true || p.intercept != null || p.following === true || !p.canLearn || (p.wayStep ?? null) !== null ? null : 'start';
  /* 2026-12-25 — a picked step of the way: its tower ringed on the ground (no box above it — the strip's buttons speak for it). */
  const groundMark = spotOfKey(openKey) ?? (wp !== null && wp.house !== true && wp.place !== null ? spotOfKey(`place:${wp.place}`) : null);
  /** §5 — paths answer only from a chosen tower, and only its own (in, out, through a fork); a class picker: the roads of the region in focus. */
  const pathPick = useMemo((): ReadonlySet<string> => {
    const out = new Set<string>();
    if (p.intercept?.section !== undefined && node !== null && node.children.length === 0) {
      const inside = new Set(node.towers);
      for (const s of lines.sections.values()) if (inside.has(endTower(lines, s.from)) || inside.has(endTower(lines, s.to))) out.add(s.id);
      return out;
    }
    if (tower === null) return out;
    for (const s of lines.sections.values()) if (endTower(lines, s.from) === tower || endTower(lines, s.to) === tower) out.add(s.id);
    for (const st of layers.stories) if (st.stations.some((x) => x.tower === tower)) out.add(st.id);
    return out;
  }, [tower, lines, layers, p.intercept, node]);
  /** §6 — regions whose foundations are still missing are drawn paler (never locked). */
  const paleSet = useMemo((): ReadonlySet<string> => new Set(chapters === null ? [] : [...chapters.values()].filter((c) => c.foundationsMissing && !c.conquered).map((c) => c.region)), [chapters]);
  /* -- 2026-12-24 (GUARDIANS-ORDER §3, §4, §6, §7) — the guardians of knowledge and the signs over the people ----------------------- */
  const cw = mdl?.challengeWorld ?? null;
  /*
    2026-12-26 — A PLAYBACK IS OVER WHEN IT HAS BEEN SHOWN: the host keeps the last one (its "again" button), so `p.playback` stays set long
    after its end. Until then everything that waits for its end (the guardians, the people's locks, the red trace of the next step, the
    way home) stayed away for the rest of the visit after every return that had something to show.
  */
  const playing = p.playback != null && p.playback.id !== playedOut;
  /** The learner's own map: no class picker, not following a teacher. */
  const learnMap = cw !== null && mst !== null && mdl !== null && p.canLearn && p.intercept == null && p.following !== true;
  /** No guardians for a class picker, while following a teacher or during a playback (only the learner's own map has them). */
  const ownMap = learnMap && !playing;
  const storyNeeds = (s: StoryLayer): PersonNeeds | null => personNeedsOf(data.episodeIns.get(s.id)?.needRefs, s.required, (id) => world.places.has(id), (s.outer ?? []).map((x) => x.ref));
  const storyBegun = (s: StoryLayer): boolean => (s.progress?.partsDone ?? 0) > 0 || s.progress?.done === true || s.progress?.at !== undefined;
  /** What a story's person asks before one can talk to him (null: nobody learns here — everything open). */
  const talkOf = (s: StoryLayer): { readonly talk: WalkerTalk; readonly asks: readonly string[]; /** what is missing in another world: named, never asked */ readonly outer?: readonly string[] } | null =>
    (!learnMap || mdl === null ? null : mdl.storyTalk(storyNeeds(s), storyBegun(s))); /* 2026-12-26 — also while the map plays its beginning: a closed story's box never says "Listen" */
  const talks = useMemo((): ReadonlyMap<string, WalkerTalk> | null => {
    if (!ownMap) return null;
    return new Map(layers.stories.map((s) => [s.id, talkOf(s)?.talk ?? 'bubble'] as const));
  }, [ownMap, mdl, mst, layers, data.episodeIns]); // eslint-disable-line react-hooks/exhaustive-deps
  /* A person with a lock waits (sits); with a speech bubble she walks. */
  const wanderers = useMemo(() => (talks === null || baseLayer.wanderers === undefined ? baseLayer.wanderers : baseLayer.wanderers.map((w) => {
    const tk = talks.get(w.id);
    if (tk === undefined) return w;
    const { waits, ...rest } = w;
    return { ...rest, talk: tk, region: homes.get(w.id) ?? null, ...(tk === 'lock' ? { waits: waits ?? { done: 0, total: 1 } } : {}) };
  })), [talks, baseLayer.wanderers, homes]);
  /*
    2026-12-25 (owner: "a sign that it's closed") — THE STORIES AND LABORATORIES NOT OPEN YET as the learner meets them: on his own map a
    story by her person's lock (GUARDIANS-ORDER §7) in place of the map's rule; a laboratory while it misses needed towers and nothing of
    it is built yet (one he builds on is his). Each keeps its own symbol with a small lock; its box says what opens it (`closedPart`).
  */
  /* The same set while its members stay (a new one would draw the map again: no frames at rest). */
  const closedWas = useRef<ReadonlySet<string> | undefined>(undefined);
  const closedNow = useMemo((): ReadonlySet<string> | undefined => {
    const base = baseLayer.closed;
    if (base === undefined) return closedWas.current = undefined;
    const labIds = new Set(layers.labs.map((l) => l.id));
    const out = new Set<string>();
    for (const id of base) if (labIds.has(id) ? labStageOf(id) === 0 : talks === null) out.add(id);
    if (talks !== null) for (const [id, tk] of talks) if (tk === 'lock') out.add(id);
    const was = closedWas.current;
    if (was !== undefined && was.size === out.size && [...out].every((id) => was.has(id))) return was;
    return closedWas.current = out;
  }, [baseLayer.closed, talks, layers, p.labStages]); // eslint-disable-line react-hooks/exhaustive-deps
  /*
    2026-12-26 (the owner: "one on every tower as soon as single towers can be seen, without choosing one") — THE GUARDIANS OF ALL TOWERS OF
    THE MAP, whatever is entered or chosen; how much of each shows (a figure, a dot, nothing; nobody on the overview of the whole world)
    is decided by the size on the screen where they are drawn (`m3Guardians.guardLod`). Pale while his tower was never won; won: he holds
    its banner, green … red without steps by how well it is known, no dots (the circle on the tower says it); fallen: full red. The dots
    are the arena's: green what is known (from 10 %), red everything else.
  */
  const guardStand = useMemo((): readonly GuardianMark[] | undefined => (!ownMap || mdl === null || mst === null ? undefined
    : mdl.guardians([...map.towers.keys()]).map(guardianMarkOf)), [ownMap, mdl, mst, map]);
  /*
    2026-12-26 (the owner: "the Guardians of the towers beneath it come down and gather to help") — WHO COMES TO WHAT IS CHOSEN: to a chosen
    tower the guardians of the towers beneath it that a challenge with its foundation takes on (never won or fallen, through such
    ones); to a chosen centre (its box open) all of its region who may. One known question group keeps a won tower's guardian at home.
    His own stays on the chosen tower. They step down and walk there (W2); reduced motion: they stand there.
    2026-12-26, 08:55 (the owner: "only after touching or clicking, not by zooming into a region") — nobody comes by a zoom or because the
    level under the picture changes, only to a chosen tower or centre; while they are away nobody stands on their towers, and when the
    choice ends they walk home, or on to the next chosen thing (`GuardianFrame`).
  */
  const helpKey = tower !== null ? `place:${tower}` : regionPanel && node !== null ? `region:${node.key}` : null;
  const helpers = useMemo((): readonly string[] => {
    if (!ownMap || mdl === null || mst === null || cw === null || helpKey === null) return NO_NAME_KEYS;
    if (tower !== null) return mst.towers.get(tower)?.conquered === true ? NO_NAME_KEYS : challengeNeed(cw, mst, { kind: 'foundation', tower }).towers.filter((id) => id !== tower && map.towers.has(id));
    return node === null ? NO_NAME_KEYS : mdl.standing(node.towers).map((s) => s.tower);
  }, [ownMap, mdl, mst, cw, helpKey, map]); // eslint-disable-line react-hooks/exhaustive-deps
  const helpIds = helpers.join(' ');
  /** Their walk begins once, when the thing is chosen (not again with every answer counted). */
  const helpSince = useRef<{ readonly key: string; readonly at: number } | null>(null);
  const helpGather = useMemo((): GuardianGather | null => {
    if (helpKey === null || helpers.length === 0) { helpSince.current = null; return null; }
    if (helpSince.current?.key !== helpKey) helpSince.current = { key: helpKey, at: performance.now() };
    const q = tower !== null ? island.pos.get(tower) : undefined;
    const at = q !== undefined ? { x: q[0], y: q[1] } : hubSpot(node?.key ?? '');
    return { x: at.x, y: at.y, members: helpers, since: helpSince.current.at, ...(tower === null ? {} : { near: needsOf(tower) }) };
  }, [helpKey, helpIds, island]); // eslint-disable-line react-hooks/exhaustive-deps
  /* 2026-12-25 — a challenge has its own screen (the arena over the whole map): the map below stands still, without guardians. */
  const guardMarks = useMemo((): readonly GuardianMark[] | undefined => {
    if (guardStand === undefined || challenge !== null) return guardStand === undefined ? undefined : [];
    if (helpGather === null) return guardStand;
    const come = new Set(helpGather.members);
    return guardStand.map((g) => (come.has(g.tower) ? { ...g, state: 'gathered' as const } : g));
  }, [guardStand, challenge, helpGather]);
  /** 2026-12-26 — the knowledge circle of every won tower (`map3d/m3Circle.ts`). */
  const circles = useMemo((): ReadonlyMap<string, TowerCircle> | undefined => (!learnMap || mst === null ? undefined
    : new Map([...mst.towers].filter(([, x]) => x.conquered && x.groups > 0).map(([id, x]) => [id, x.circle] as const))), [learnMap, mst]);
  /* 2026-12-25 (the conquered look) — each conquered tower's held tone (the guardians' scale: 1 just won … 0.3 due), its banner's colour. */
  const heldTones = useMemo((): ReadonlyMap<string, number> | undefined => {
    if (!learnMap || mst === null) return undefined;
    const out = new Map<string, number>();
    for (const [id, ts] of mst.towers) { const tone = guardianTone(ts, mst.now); if (tone !== null) out.set(id, tone); }
    return out;
  }, [learnMap, mst]);
  /* 2026-12-25 — the arena's guardians: its stage as the challenge has it now (taken on with "Dalej"), each in his colour (white: his
     tower was never conquered; green … red: conquered, by how well it is known — a red one stays red; one who came over: green). */
  const choosing = moment?.m.choose;
  /* 2026-12-26 — his green dots: known at the start (from 10 %) or answered right in this round. */
  const takenIn = (cs: ChallengeState, id: string): number => (mdl?.challengeWorld == null ? cs.outs.get(id) ?? 0 : takenOf(mdl.challengeWorld, cs, id));
  /* 2026-12-26 — in a repetition each dot in the colour of how well its question is known now (red … green, no steps). */
  const dotsIn = (cs: ChallengeState, id: string): { readonly dots?: readonly number[] } => { const dots = mdl?.challengeWorld == null ? null : repeatDots(mdl.challengeWorld, cs, id); return dots === null ? {} : { dots }; };
  const arenaGuards = useMemo((): readonly ArenaGuardian[] => {
    if (duel === null || chState === null || mdl === null) return [];
    const rk = (key: string | undefined): HubRank => (key === undefined ? 0 : island.hubs.get(key)?.rank ?? 0);
    /* 2026-12-25 — each in his sector (his sub-region); in groups mode the ones whose group waits paler (the start's choice: as the
       learner sets it). */
    const view = choosing === undefined ? null : choiceView ?? { mode: choosing.mode, group: choosing.group };
    const mode = view?.mode ?? chState.mode, active = view?.group ?? chState.active;
    return duel.members.map((id): ArenaGuardian => {
      const g = chState.guardians.get(id), sh = hubShape(rk(map.leafOf.get(id) ?? undefined));
      const lights = g !== undefined ? g.lights.length : mdl.standing([id])[0]?.lights ?? 0;
      const gi = chState.groupOf.get(id);
      return {
        id, name: short(id), hue: guardianHue({ tower: id, hue: Number.NaN }), shape: { sides: sh.sides, star: sh.star }, lights, warm: g?.lights.filter((l) => l.warm).length ?? 0,
        taken: takenIn(chState, id), ...dotsIn(chState, id), grown: g?.grown ?? 0, gaveWay: g?.gaveWay === true, tone: g?.gaveWay === true && chState.target.kind !== 'repeat' ? 1 : toneIn(chState, id), faded: mst?.towers.get(id)?.faded === true,
        sector: gi === undefined ? 0 : chState.groups[gi]?.sector ?? 0, ...(mode === 'groups' && gi !== undefined && gi !== active && g?.gaveWay !== true ? { dim: true } : {})
      };
    });
  }, [duel?.members, chState, mdl, mst, choosing, choiceView]); // eslint-disable-line react-hooks/exhaustive-deps
  const arenaWon = arenaGuards.length === 0 ? 0 : arenaGuards.filter((g) => g.gaveWay).length / arenaGuards.length;
  /* 2026-12-25 — a picked step's tower (or the target of a saved way opened in the house) is drawn as a chosen tower is (its
     foundation, the rest paler; where no road of the way leads there, the way along the foundation on the ground) — only without its
     box: the strip's buttons (or the house's) speak for it. */
  const pickPlace = wp !== null && tower === null && wp.place !== null && island.pos.has(wp.place) ? wp.place : null;
  const pickRoads = (wp?.route.length ?? 0) > 0;
  const pickChain = useMemo(() => {
    if (pickPlace === null || baseLayer.chain !== null) return null;
    const chain = chainMarkOf(island, pickPlace, needsOf, buildsOf, conquered, begunOf, !pickRoads && !conquered(pickPlace));
    if (chain === null) return null;
    const keep = new Set<string>([pickPlace, ...chainOf(pickPlace, needsOf, buildsOf).below, ...buildsOf(pickPlace)]);
    return { chain, dimmed: new Set([...map.towers.keys()].filter((id) => !keep.has(id))) };
  }, [pickPlace, pickRoads, baseLayer.chain, island, map, mst, state]); // eslint-disable-line react-hooks/exhaustive-deps
  const layer = useMemo((): RegionLayer => ({
    ...baseLayer, ...(pickChain === null ? {} : { chain: pickChain.chain, dimmed: pickChain.dimmed }),
    pathPick, chosenPath: lane ?? (wp !== null && wp.house !== true ? wp.section : null), mark: groundMark, pale: paleSet,
    /* while a step of the way is picked, its ring is the one ring on the ground (the next thing's light waits) */
    /* 2026-12-25 (W8) — the red trace over the map is the one mark of the next step: no soft glow on the ground any more */
    next: null,
    ...(wanderers === undefined ? {} : { wanderers }), ...(guardMarks === undefined ? {} : { guardians: guardMarks }),
    ...(closedNow === undefined ? {} : { closed: closedNow }), ...(heldTones === undefined ? {} : { held: heldTones }), ...(circles === undefined ? {} : { circles }),
    /* 2026-12-26 — on a map with guardians they come themselves: no other men of the same towers (nor the wall they build), whatever is
       chosen or in the middle of the picture — nobody is there twice. The station draws no guardians: its men come to what is chosen. */
    ...(guardStand === undefined || stationLook ? {} : { muster: null, ...(pickChain !== null ? { chain: { ...pickChain.chain, helpers: [] } } : baseLayer.chain === null ? {} : { chain: { ...baseLayer.chain, helpers: [] } }) }),
    gather: challenge !== null ? gatherAt : helpGather, lightRun: null, gaveWay: challenge !== null ? gaveLog : []
  }), [baseLayer, pickChain, pathPick, lane, wp?.key, wp?.section, wp?.house, groundMark?.x, groundMark?.y, groundMark?.r, paleSet, wanderers, guardMarks, challenge, gatherAt, gaveLog, closedNow, heldTones, circles, helpGather, guardStand === undefined, stationLook]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { p.onLayer?.(layer, scene); }, [layer, scene]); // eslint-disable-line react-hooks/exhaustive-deps
  const firstFly = useRef(true);
  useEffect(() => {
    if (firstFly.current) {
      firstFly.current = false;
      if (panel !== null && tower === null) { flyItem(panel); return; }
      if (at === null && tower === null) return;
    }
    if (ownFlight.current) { ownFlight.current = false; flyAlways.current = false; return; }
    const always = flyAlways.current;
    flyAlways.current = false;
    if (tower !== null) return;
    const b = boxOf(at);
    /* 2026-12-24 (§4) — already closer than this region's overview: the camera stays (going out — the sea, back, the book — flies out). */
    const v = always ? null : pillars.current?.view() ?? null;
    if (v !== null && v.x1 - v.x0 < b[2] - b[0] && v.y1 - v.y0 < b[3] - b[1]) return;
    fly(b);
  }, [at]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (tower === null) return;
    const q = island.pos.get(tower);
    if (q === undefined) return;
    /* Round 5: the tower and its direct neighbours — 2026-12-24: only closer, never further out (`nearTo`). */
    nearTo(q, [...needsOf(tower), ...buildsOf(tower)]);
  }, [tower]); // eslint-disable-line react-hooks/exhaustive-deps
  /*
    2026-12-25 (the owner: "I must really see the selected path or the selected tower") — A PICKED STEP OF THE WAY: no box covers it
    (the strip's buttons speak for it), the view stands in the region where it lies (its roads are drawn there: the region the step's
    towers share, else the top region of its tower) and the camera frames it in the free part of the stage above the strip (W1: `fly`
    fits into the inset the strip makes). A saved way opened in the house: only the marks — the house's box hangs above the house, so
    the camera stays (a flight would carry the box out of the picture). Letting go takes the marks away; the camera stays where it is.
  */
  const wayPickKey = wp?.key ?? '';
  useEffect(() => {
    if (wp === null || wp.house === true) return;
    closeBox();
    const ids: string[] = wp.place === null ? [] : [wp.place];
    const sc = wp.section === null ? undefined : lines.sections.get(wp.section);
    if (sc !== undefined) for (const end of [sc.from, sc.to]) ids.push(endTower(lines, end));
    const pts: (readonly [number, number])[] = ids.flatMap((id) => { const q = island.pos.get(id); return q === undefined ? [] : [q]; });
    if (sc !== undefined && (sc.from === HOME || !island.pos.has(endTower(lines, sc.from)))) pts.push(island.home);
    /* a tower: with what it stands on directly and is not yet held (its foundation drawn below it), as a chosen tower is framed */
    if (wp.place !== null) for (const n of needsOf(wp.place)) { const q = conquered(n) ? undefined : island.pos.get(n); if (q !== undefined) pts.push(q); }
    const paths = ids.flatMap((id) => { const l = map.leafOf.get(id); return l === undefined ? [] : [pathTo(map, l)]; });
    let shared: string | null = null;
    for (let i = 0; paths.length > 0 && i < paths[0]!.length; i += 1) { const k = paths[0]![i]!; if (paths.every((x) => x[i] === k)) shared = k; else break; }
    const region = shared ?? paths[0]?.[0] ?? null;
    if (region !== null && region !== at && map.nodes.has(region)) { ownFlight.current = true; setAt(region); }
    if (pts.length > 0) fly(boxAround(pts, 150));
  }, [wayPickKey]); // eslint-disable-line react-hooks/exhaustive-deps
  /** Round 5 — "Pokaż całą drogę": the camera fits the whole way to the tower, across every region (from what is known, or Start). */
  const showWay = () => {
    if (tower === null) return;
    const pts: (readonly [number, number])[] = [];
    const q = island.pos.get(tower);
    if (q !== undefined) pts.push(q);
    const remaining = leadFocus?.remaining ?? new Set<string>();
    for (const sid of remaining) {
      const sc = lines.sections.get(sid);
      if (sc === undefined) continue;
      for (const end of [sc.from, sc.to]) { const id = endTower(lines, end); const r = island.pos.get(id); if (r !== undefined) pts.push(r); else if (id.startsWith('~') || !world.places.has(id)) pts.push(island.home); }
    }
    for (const id of leadFocus?.missing ?? []) { const r = island.pos.get(id); if (r !== undefined) pts.push(r); }
    /* No road leads there: the one way along the foundation (its towers, and Start where it begins). */
    if (remaining.size === 0) { const w = wayOf(tower, needsOf, conquered); for (const id of w.ids) { const r = island.pos.get(id); if (r !== undefined) pts.push(r); } if (w.fromStart) pts.push(island.home); }
    setLead(true);
    if (pts.length > 0) fly(boxAround(pts, 120));
  };
  /* 2026-12-25 — "Show me the way" from a story or laboratory not open yet: its first missing tower is chosen (its whole way lies on the
     ground), then the camera takes in that way ("Pokaż całą drogę") once the tower is the chosen one. */
  const leadAfter = useRef<string | null>(null);
  useEffect(() => { if (tower !== null && leadAfter.current === tower) { leadAfter.current = null; showWay(); } }, [tower]); // eslint-disable-line react-hooks/exhaustive-deps
  const leadTo = (id: string) => { if (tower === id) { showWay(); return; } leadAfter.current = id; pickTower(id); };
  /**
   * 2026-12-25 (owner: "you can click on it and get all the information needed to conquer it") — the part of the box of a story or
   * laboratory not open yet: closed for now, the towers that open it (each shows and selects its tower) and the way to the first one.
   * 2026-12-27 — a story's stand on its page (⋯): its box has its two buttons.
   * `count`: how many of them must still be conquered (a laboratory's rule may ask fewer than all). `far` (2026-12-26): what is needed in
   * another world, with the way there.
   */
  const closedPart = (kind: 'story' | 'lab', id: string, towers: readonly string[], count = towers.length, far: ReactNode = null): ReactNode => (
    <div className="rg-box-closed" data-rg-closed={kind} data-rg-closed-id={id}>
      <p className="wk-above-line rg-box-note">
        {towers.length === 0 ? t('cogitaRegions.closed.story') : t('cogitaRegions.closed.labTowers', { count })}
      </p>
      {towers.length > 0 && (
        <ul className="rg-box-rows" data-rg-closed-towers={towers.length}>
          {towers.slice(0, CLOSED_SHOWN).map((tw) => <li key={tw}><button type="button" className="rg-row" onClick={() => pickTower(tw)} data-rg-closed-tower={tw}>{short(tw)}</button></li>)}
          {towers.length > CLOSED_SHOWN && <li className="rg-box-note" data-rg-closed-more={towers.length - CLOSED_SHOWN}>{t('cogitaRegions.closed.more', { count: towers.length - CLOSED_SHOWN })}</li>}
          {p.canLearn && <li><button type="button" className="rg-row is-on" onClick={() => leadTo(towers[0]!)} data-rg-closed-way={towers[0]}>{t('cogitaRegions.closed.way', { name: short(towers[0]!) })}</button></li>}
        </ul>
      )}
      {far}
    </div>
  );
  /** 2026-12-26 — what a story or laboratory needs in another world (nothing: null). */
  const farOf = (kind: 'story' | 'lab', x: { readonly id: string; readonly outer?: StoryLayer['outer'] }): ReactNode => (x.outer === undefined ? null : p.outerNeeds?.(kind === 'story' && lessonIds.has(x.id) ? 'lesson' : kind, x.id, x.outer.map((o) => o.ref)) ?? null);
  /** … a tower that is not won. */
  const farOfTower = (id: string, lacking = false): ReactNode => {
    const refs = conquered(id) || mst === null ? undefined : mdl?.world?.towers.get(id)?.outer;
    return refs === undefined || (lacking && refs.every((r) => outerStateIn(mst, r, id) !== 'lacks')) ? null : p.outerNeeds?.('tower', id, refs) ?? null;
  };

  /**
   * Opens an item: its lens (labs keep the map), its panel, the camera around it. Round 4: at the island (or outside the item) the
   * focus moves to the top region holding most of its towers — an item is shown only inside a focused region.
   */
  const homeOf = (it: LayerItem): string | null => homeRegionOf(map, layers, it);
  const openItem = (it: LayerItem, still = false) => {
    const towersOf = itemTowers(layers, it);
    const inside = node !== null && towersOf.some((id) => node.towers.includes(id));
    if (!inside) { const home = homeOf(it); if (home !== null && home !== at) { ownFlight.current = true; setAt(home); } }
    setHint(null); setStartPanel(false); setLane(null); setWalkerCard(null);
    setTower(null); setLead(false); setRegionPanel(false); setPanel(it);
    const l = LENS_OF[it.kind];
    setLens(l);
    itemLens.current = l !== 'map';
    if (l !== 'map') setChoice((c) => ({ ...c, [l]: it.id }));
    /*
      Still: the camera stands; a panel coming up does not fly back to an older box either. 2026-12-23 (Z6, C.6 on a phone) — but it
      makes room for the thing itself (the box of the story's last look at it): a sheet coming up over it moves the camera until the
      thing stands in the free part. On a phone the half sheet hid the ruin where she waits, and so the building rising when one steps out.
    */
    if (!still) flyItem(it);
    else { const a = it.kind === 'story' ? storyAt(it.id) ?? undefined : island.anchors.get(it.id); lastFly.current = a === undefined ? null : boxAround([[a.x, a.y]], STILL_NEAR); }
  };
  const follow = (pk: Pick) => {
    if (pk.item !== undefined) { openItem(pk.item); return; }
    setTower(null); setLead(false); setPanel(null); setStartPanel(false); setLane(null); setWalkerCard(null); setLens(pk.lens); itemLens.current = false;
    if (pk.id !== null) setChoice((c) => ({ ...c, [pk.lens]: pk.id! }));
  };
  /** 2026-12-19 (map round 4) — the field at a ground point: its tower, deepest region and the region path; null: the sea or Start. */
  const groundField = (x: number, y: number): { readonly tower: string; readonly leaf: string; readonly path: readonly string[] } | null => {
    const id = fieldAt(island.fields, x, y);
    const leaf = id === null ? undefined : map.leafOf.get(id);
    return id === null || leaf === undefined ? null : { tower: id, leaf, path: pathTo(map, leaf) };
  };
  /** 2026-12-19 (owner, evening): the sea is never a field, a region or a cell — a tap there is the breadcrumb's step back. */
  const closeBox = () => { setTower(null); setLead(false); setPanel(null); setStartPanel(false); setLane(null); setWalkerCard(null); setRegionPanel(false); };
  const goUp = () => {
    if (tower !== null || panel !== null || startPanel || lane !== null || walkerCard !== null || conquest !== null) { closeBox(); setConquest(null); return; }
    if (node !== null) { flyAlways.current = true; goTo(node.parent); } else setRegionPanel(false);
  };
  /* 2026-12-24 (§3) — a tap on the ground goes straight to what is there (an open box never swallows it). */
  groundTap.current = (x, y) => {
    const g = groundMeaning(island, at, x, y);
    /* 2026-12-24 (the owner) — something chosen: one tap beside it only lets it go (the zoom leads the levels again after it). */
    if ((openKey !== null || lane !== null) && g.kind !== 'tower') { closeBox(); setConquest(null); return; }
    if (g.kind === 'up') { goUp(); return; }
    /* Round 4: the ground is fields — a tap on a field among the towers in focus is a tap on its tower. */
    if (g.kind === 'tower') { if (tower === g.id && lane === null) { setTower(null); setLead(false); } else pickTower(g.id); }
    else if (g.kind === 'open') { const was = regionPanel && openKey === `region:${node?.key ?? ''}`; closeBox(); setRegionPanel(!was); }
    else goTo(g.key, true);
  };
  buildingTap.current = (id) => {
    if (p.intercept != null) return;
    const b = data.names.get(id);
    if (b !== undefined) openItem({ kind: b.kind, id });
  };
  /** A tower: the focus moves to its region of towers (level 2) when it is not there yet; the camera flies to the tower. */
  const pickTower = (id: string | null) => {
    if (id === null) return;
    if (p.intercept != null) { p.intercept.place?.(id); return; }
    const leaf = map.leafOf.get(id) ?? null;
    if (leaf !== null && leaf !== at) { ownFlight.current = true; setAt(leaf); }
    setHint(null); setStartPanel(false); setLane(null); setWalkerCard(null); setConquest(null);
    setTower(id); setLead(false); setPanel(null); setRegionPanel(false);
  };
  /* A path (§5): its box above its middle — the layer and the lens stay as they are; the tower stays chosen. */
  const pickLane = (sid: string) => {
    if (p.intercept != null) { p.intercept.section?.(sid); return; }
    if (!lines.sections.has(sid)) return;
    setLane((x) => (x === sid ? null : sid)); setStartPanel(false); setWalkerCard(null);
  };

  /* -- The shell's hooks: what is chosen goes out, a followed teacher's choice comes in, the shell may steer the camera ------------------ */
  const chosenNow: MapChosen | null = tower !== null ? { kind: 'place', id: tower }
    : panel !== null ? { kind: panel.kind, id: panel.id }
      : lane !== null ? { kind: 'section', id: lane }
        : regionPanel && at !== null ? { kind: 'region', id: at } : null;
  const chosenKey = chosenNow === null ? '' : `${chosenNow.kind}:${chosenNow.id}`;
  const onChoose = useRef(p.onChoose);
  onChoose.current = p.onChoose;
  const chosenSent = useRef('');
  useEffect(() => {
    if (chosenSent.current === chosenKey) return;
    chosenSent.current = chosenKey;
    onChoose.current?.(chosenNow);
  }, [chosenKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const focusAt = p.focusOn?.at ?? 0;
  useEffect(() => {
    const f = p.focusOn;
    if (f == null) return;
    if (f.kind === 'region' && map.nodes.has(f.id)) goTo(f.id, true);
    else if (f.kind === 'place' && map.towers.has(f.id)) pickTower(f.id);
    else if ((f.kind === 'story' || f.kind === 'lab' || f.kind === 'lesson') && data.names.has(f.id)) openItem({ kind: f.kind, id: f.id });
  }, [focusAt]); // eslint-disable-line react-hooks/exhaustive-deps
  /* The tour: each step moves the map itself (the island, a region, a tower that can be started, a guardian, the region's challenge,
     a person, the signs behind "?"). */
  const oneRegion = map.regions.length === 1 ? map.regions[0]!.key : null;
  /** A region of towers where guardians stand (a tower not won yet), else the first one. */
  const guardRegion = (): string | null => {
    const leaves = [...map.nodes.values()].filter((r) => r.children.length === 0);
    return (leaves.find((r) => r.towers.some((id) => !conquered(id))) ?? leaves[0])?.key ?? null;
  };
  const tourStep = (n: number) => {
    setTourAt(n); setBook(false); setMore(null); setHelp(false);
    const step = TOUR_STEPS[n] ?? 'legend';
    if (step === 'island') { p.tour?.onArrowGone?.(); goTo(oneRegion); }
    else if (step === 'region') { const r = map.regions[0]; if (r !== undefined) goTo(r.key, true); }
    else if (step === 'tower') { const ids = [...map.towers.keys()]; const id = ids.find((x) => readyOf(x)) ?? ids[0]; if (id !== undefined) pickTower(id); }
    else if (step === 'guardian') { const k = guardRegion(); const id = k === null ? undefined : map.nodes.get(k)?.towers.find((x) => !conquered(x)); if (id !== undefined) pickTower(id); else if (k !== null) goTo(k); }
    else if (step === 'challenge') { const k = guardRegion(); if (k !== null) goTo(k, true); }
    else if (step === 'person') { const s = layers.stories[0]; if (s !== undefined) openStory(s.id); else { setTower(null); setLead(false); setRegionPanel(false); } }
    /* The last step: "?" at the top right opens the signs. */
    else { setTower(null); setLead(false); setRegionPanel(false); setWalkerCard(null); setPanel(null); setHelp(true); }
  };
  const tourEnd = () => { setTourAt(null); setBook(false); goTo(oneRegion); if (p.tour !== undefined) keepTourSeen(p.tour.seenKey); };
  /* 2026-12-22 (order A) — no tour by itself: the house holds it; the first touch of the house takes the arrow away. */
  const houseTouched = () => { p.tour?.onArrowGone?.(); };
  /* 2026-12-22 (STAGE, L6) — the one setting of the approach to a laboratory (this device). */
  const labWay = useLabApproach();
  useImperativeHandle(handleRef, () => ({
    approach: (kind, id) => {
      const a = kind === 'story' ? storyAt(id) : island.anchors.get(id) ?? null, el = stageRef.current;
      if (a === null) return null;
      const before = { cam: pillars.current?.camera() ?? null, box: lastFly.current };
      fly(boxAround([[a.x, a.y]], 40));
      backOut.current = before;
      if (el === null) return null;
      /* The flight fits its box into the free part of the map (without the panels): the thing lands in its middle. */
      const r = el.getBoundingClientRect(), I = insetNow.current;
      return { x: r.left + I.left + (r.width - I.left - I.right) / 2, y: r.top + I.top + (r.height - I.top - I.bottom) / 2 };
    },
    open: (kind, id, still = false) => { if (data.names.has(id)) openItem({ kind, id }, still); },
    tour: () => tourStep(0),
    show: (kind, id) => {
      if (kind === 'place') { if (map.towers.has(id)) pickTower(id); } else if (kind === 'region') { if (map.nodes.has(id)) { flyAlways.current = true; goTo(id, true); } } else { pickLane(id); pillars.current?.glide('section', id); }
    },
    glide: (kind, id) => { lastFly.current = null; pillars.current?.glide(kind, id); },
    spot: (kind, id) => pillars.current?.spot(kind, id) ?? null,
    replay: () => { pillars.current?.replay(); },
    fit: () => { goTo(oneRegion); fly(boxOf(oneRegion)); nameSoon(); },
    downTo: (story) => { lastFly.current = null; return pillars.current?.downTo(story) ?? 0; },
    lead: (story, to) => { lastFly.current = null; return pillars.current?.lead(story, to) ?? 0; },
    skip: () => { pillars.current?.skip(); },
    walkerSpot: (story) => pillars.current?.walkerSpot(story) ?? null,
    guardianSpot: (tower) => pillars.current?.guardianSpot(tower) ?? null,
    camera: () => pillars.current?.camera() ?? null,
    retreat: () => {
      const b = backOut.current;
      backOut.current = null;
      if (b === null) return;
      /* The 3D camera exactly as it stood (a panel coming up again does not fly it anywhere); the simple map: its last box again. */
      lastFly.current = b.cam !== null ? null : b.box;
      if (b.cam !== null) pillars.current?.cameraTo(b.cam);
      else if (b.box !== null) pillars.current?.flyTo(b.box);
    },
    showNext: () => openNext(),
    clear: () => { setTower(null); setLead(false); setLane(null); setPanel(null); setRegionPanel(false); setStartPanel(false); setWalkerCard(null); setMore(null); },
    night: () => nightNow(),
    conquer: (id, onEnd) => {
      if (!canPlay || !p.canLearn || cw === null || mst === null || lifeOfTower(cw, mst, id).length === 0) return false;
      startChallenge({ kind: 'tower', tower: id }, onEnd ?? null);
      return true;
    },
    repeat: (cards, towers, onEnd) => {
      const due = repeatOf(cards, towers);
      if (!canPlay || !p.canLearn || cw === null || due.size === 0) return false;
      const only = due.size === 1 ? [...due.keys()][0]! : null;
      /* a step of a way takes all of its cards; asked for without one: one round, the most urgent first */
      startChallenge({ kind: 'repeat', at: only === null ? 'home' : 'tower', key: only ?? ROOT, due: onEnd === undefined ? roundOf(due) : due }, onEnd ?? null);
      return true;
    },
    round: (region) => {
      const due = repeatDue(region === ROOT ? mdl?.world?.order ?? [] : map.nodes.get(region)?.towers ?? []);
      if (!canPlay || !p.canLearn || cw === null || due.size === 0) return false;
      markFading();
      startChallenge({ kind: 'repeat', at: region === ROOT ? 'home' : 'region', key: region, due: region === ROOT ? roundOf(due) : due });
      return true;
    },
    storyWaits: (story) => { const w = endingWaitsOf(story); return w === null ? null : waitText(w); }
  }));

  /* -- Panels --------------------------------------------------------------------------------------------------------------- */
  const roleText = (r: string) => t(`cogitaMapView.role.${r}`);
  function stationOf(id: string): Row[] {
    const rows: Row[] = [];
    for (const s of lines.sections.values()) {
      if (s.to !== id || s.kind === 'return') continue;
      const name = lines.lines.get(s.line)?.name ?? nameOf(s.line);
      rows.push({ key: `s:${s.id}`, text: t('cogitaRegions.station.story', { name, from: s.from === s.to ? '—' : nameOf(s.from) }), pick: data.stories.some((x) => x.id === s.line) ? { lens: 'stories', id: s.line } : null });
    }
    for (const s of layers.stories) {
      const role = s.roles.get(id);
      if (role === undefined) continue;
      const st = s.stations.find((x) => x.tower === id);
      const part = st?.part === undefined ? -1 : s.parts.findIndex((x) => x.id === st.part);
      rows.push({
        key: `e:${s.id}`, pick: { lens: 'stories', id: s.id, item: { kind: 'story', id: s.id } },
        text: part < 0 ? t('cogitaRegions.station.episodeWhole', { name: s.name, role: roleText(role) }) : t('cogitaRegions.station.episode', { name: s.name, part: part + 1, role: roleText(role) })
      });
    }
    for (const l of layers.labs) {
      const role = l.needs.includes(id) ? 'need' : l.uses.includes(id) ? 'use' : null;
      if (role !== null) rows.push({ key: `l:${l.id}`, text: t('cogitaRegions.station.lab', { name: l.name, role: t(`cogitaRegions.labRole.${role}`) }), pick: { lens: 'map', id: null, item: { kind: 'lab', id: l.id } } });
    }
    for (const tg of data.tags.towerTags(id)) rows.push({ key: `t:${tg}`, text: t('cogitaRegions.station.tag', { name: data.tags.tags.get(tg)?.label ?? tg }), pick: { lens: 'stage', id: tg } });
    for (const l of layers.lessons) { const k = l.items.findIndex((it) => it.towers.includes(id)); if (k >= 0) rows.push({ key: `c:${l.id}`, text: t('cogitaRegions.station.session', { name: l.name, item: k + 1 }), pick: { lens: 'lesson', id: l.id, item: { kind: 'lesson', id: l.id } } }); }
    return rows;
  }
  const station = tower === null ? null : stationOf(tower);
  const lensItems = (l: Lens): { id: string; name: string }[] => (l === 'stage' ? tagList.map((id) => ({ id, name: data.tags.tags.get(id)?.label ?? id })) : l === 'map' ? [] : lensLists[l].map((x) => ({ id: x.id, name: x.name })));
  const emptyNote = (l: Lens): string | null => (l === 'map' || lensItems(l).length > 0 ? null : t(`cogitaRegions.lens.none.${l}`));
  /** The items whose towers or anchor lie in a region. */
  const regionItems = (r: RgRegion): Row[] => {
    const inside = new Set(r.towers);
    const hit = (towers: readonly string[], id: string) => towers.some((x) => inside.has(x)) || (island.anchors.get(id)?.tower ?? null) !== null && inside.has(island.anchors.get(id)!.tower!);
    const rows: Row[] = [];
    for (const l of layers.labs) if (hit([...l.needs, ...l.uses], l.id)) rows.push({ key: `l:${l.id}`, text: t('cogitaRegions.building.lab', { name: l.name }), pick: { lens: 'map', id: null, item: { kind: 'lab', id: l.id } } });
    for (const l of layers.lessons) if (hit(l.towers, l.id)) rows.push({ key: `c:${l.id}`, text: t('cogitaRegions.building.lesson', { name: l.name }), pick: { lens: 'lesson', id: l.id, item: { kind: 'lesson', id: l.id } } });
    return rows;
  };
  /** Round 4: the routes (episodes and lessons, one kind) through a region. */
  const regionRoutes = (r: RgRegion) => {
    const inside = new Set(r.towers);
    return layers.stories.filter((s) => s.stations.some((x) => inside.has(x.tower)) || s.required.some((x) => inside.has(x)));
  };
  const routeTitle = (s: { readonly id: string; readonly name: string }) => t(lessonIds.has(s.id) ? 'cogitaRegions.building.lesson' : 'cogitaRegions.building.story', { name: s.name });
  const fadingCards = (r: RgRegion): string[] => [...new Set(progressOf(r).fading.flatMap((id) => dueOf(state, id)))];
  const towerRegion = tower === null ? null : map.nodes.get(map.leafOf.get(tower) ?? '') ?? null;
  const list = (ids: readonly string[]) => ids.map(short).join(', ');

  /* „Sprawdzenie mapy" — authors only, computed only while shown. */
  const warnings: readonly ViewWarning[] = useMemo(() => (p.mapCheck ? viewChecks({ ...(data.sourceInput ?? data.layerInput), ...data.checkInput }) : []), [p.mapCheck, data.layerInput, data.checkInput.areaTowers]); // eslint-disable-line react-hooks/exhaustive-deps
  const focusWarning = (w: ViewWarning) => {
    for (const id of w.ids) {
      if (map.towers.has(id)) { pickTower(id); return; }
      const named = data.names.get(id);
      if (named !== undefined) { openItem({ kind: named.kind, id }); return; }
      if (map.nodes.has(id)) { goTo(id, true); return; }
    }
  };

  /*
    Round 5 — THE REGION IN WORDS (its panel's head): the badge said in sentences, ending with one suggested action (existing
    functions): win back the fading (classic review), conquer the region (2026-12-26: its
    challenge in the arena; it stands where the placement test stood), or go in (the focus).
  */
  const regionWords = (r: RgRegion): { readonly lines: string[]; readonly action: { key: string; text: string; run: () => void } } => {
    const b = badgeOf({ island, layers, look: lookOf, conquered, stageSet, ready: (id) => readyOf(id) }, r.key);
    const name = regionName(r);
    const pr = progressOf(r);
    const met = r.towers.filter((id) => !conquered(id) && lookOf(id) !== 'new').length;
    const fresh = pr.total - pr.done - met;
    const labs = layers.labs.filter((l) => { const lf = island.anchors.get(l.id)?.leaf ?? null; return lf !== null && pathTo(map, lf).includes(r.key); });
    const routes = regionRoutes(r);
    const due = fadingCards(r);
    const out: string[] = [t('cogitaRegions.badge.summary', { name, done: pr.done, total: pr.total }), t('cogitaRegions.badge.rest', { met, fresh })];
    if (b.ready > 0) out.push(t('cogitaRegions.badge.ready', { count: b.ready }));
    if (b.fading > 0) out.push(t('cogitaRegions.badge.fading', { count: b.fading }));
    for (const l of labs) out.push(l.open ? t('cogitaRegions.badge.labOpen', { name: l.name }) : t('cogitaRegions.badge.labClosed', { name: l.name, count: l.missing }));
    if (routes.length > 0) out.push(t('cogitaRegions.badge.routes', { list: routes.map((x) => t('cogitaRegions.badge.quoted', { name: x.name })).join(', ') }));
    if (b.stage !== null) out.push(t('cogitaRegions.badge.stage', { pct: b.stage }));
    const action = due.length > 0 && p.canLearn
      ? { key: 'review', text: t('cogitaRegions.badge.actReview'), run: () => { if (!repeatHere(r.key, r.towers)) p.act.review(due, t('cogitaRegions.region.reviewTitle', { name })); } }
      : fresh > 0 && canPlay && p.canLearn
        ? { key: 'conquer', text: t('cogitaRegions.badge.actConquer'), run: () => startChallenge({ kind: 'region', region: r.key }) }
        : { key: 'enter', text: t('cogitaRegions.badge.actEnter'), run: () => goTo(r.children[0] ?? r.key, true) };
    return { lines: out, action };
  };

  /* -- Round 5: one line on hover, the panel on a click (or a second tap) ----------------------------------------------------- */
  const battle = (id: string): Battle => battleOf(id, {
    missing: (x) => state.places.get(x)?.missing ?? 0, discs: baseScene.byId.get(id)?.discs ?? [],
    smaller: needsOf(id).filter((n) => !conquered(n)).length
  });

  /** The region a point on the ground stands for at this level (what a tap there would open); null: the sea, or towers here. */
  const groundRegion = (x: number, y: number): string | null => {
    const g = groundMeaning(island, at, x, y);
    return g.kind === 'region' ? g.key : null;
  };
  /* 2026-12-19 (owner): towers and lines (lanes, routes, path signs) answer only inside a focused deepest region; above it a tap on
     one drills into the child region it stands in (a line: nothing — the ground under it decides). Evening: at the deepest level a
     tower of ANOTHER region answers too (one click switches region and tower: `pickTower`). */
  const atLeaf = at !== null && (map.nodes.get(at)?.children.length ?? 1) === 0;
  const resolve = (tg: RgTarget, box?: ScreenBox | null): RgTarget | null => {
    /* 2026-12-24 (§4) — what one sees and can hit is what one gets: a tower large enough on the screen is the tower at any level. */
    if (tg.kind === 'tower' && !atLeaf && !(box != null && box[2] - box[0] >= TOWER_HIT_PX)) { const pth = pathTo(map, map.leafOf.get(tg.id) ?? null); const d = path.length; const k = at !== null && pth.includes(at) ? pth[d] : pth[Math.max(0, d - 1)]; return k === undefined ? null : { kind: 'region', key: k }; }
    /* §5 — a path answers only from a chosen tower, and only that tower's own (`pathPick`); connectors never. */
    if ((tg.kind === 'lane' || tg.kind === 'route') && !(layer.pathPick?.has(tg.id) ?? false)) return null;
    if (tg.kind === 'connector') return null;
    if (tg.kind !== 'ground') return tg;
    /* Point 9: the 3D stage says water from the rendered ground under the pointer (no region raster past the coast). */
    if (tg.water === true || groundMeaning(island, at, tg.x, tg.y).kind === 'up') return null;
    /* Round 4: a field among the towers in focus stands for its tower (hover and tap as on the tower). */
    const fd = groundField(tg.x, tg.y);
    if (fd !== null && fd.leaf === at) return { kind: 'tower', id: fd.tower };
    const k = groundRegion(tg.x, tg.y);
    return k === null ? null : { kind: 'region', key: k };
  };

  /** 2026-12-24 (MAP-USE-ORDER §3) — hovering with a mouse only names a thing (nothing a finger could not get). */
  const hintText = (tg: RgTarget): string | null => {
    switch (tg.kind) {
      case 'region': case 'hub': { const r = map.nodes.get(tg.key); return r === undefined ? null : regionName(r); }
      case 'walker': case 'route': return layers.stories.find((x) => x.id === tg.id)?.name ?? layers.lessons.find((x) => x.id === tg.id)?.name ?? null;
      case 'tower': return short(tg.id);
      case 'guardian': return `${short(tg.id)} · ${t('cogitaChallenge.word.guardian')}`;
      /* 2026-12-26 (owner: "I don't understand these houses and arches") — the kind first: a laboratory, a story's gate, a lesson. */
      case 'building': {
        const d = data.names.get(tg.id);
        return d === undefined ? null : t(`cogitaRegions.building.${d.kind}`, { name: d.name });
      }
      case 'lane': { const line = lines.sections.get(tg.id)?.line; return line === undefined ? null : lines.lines.get(line)?.name ?? nameOf(line); }
      case 'start': return t('cogitaWorld.map.start');
      default: return null;
    }
  };
  /* The tooltip follows what is under the pointer through the switch (hysteresis TIP_HOLD_MS; taps and picks switch at once). */
  const showHint = (tg: RgTarget | null, box: ScreenBox | null, now = false) => {
    const r = tg === null ? null : resolve(tg, box);
    const text = r === null ? null : hintText(r);
    const key = r === null || text === null || box === null ? '' : tipKey(r);
    window.clearTimeout(tipWait.current);
    const o = now ? { shown: tip.current.force(key), wait: 0 } : tip.current.offer(key, performance.now());
    if (o.wait > 0) { tipWait.current = window.setTimeout(() => showHint(tg, box), o.wait + 1); return; }
    if (o.shown === '' || r === null || text === null || box === null) { if (hintRef.current !== null) setHint(null); return; }
    const was = hintRef.current;
    if (was !== null && sameTarget(was.target, r)) return;
    setHint({ target: r, box, text });
  };
  /** Places the tooltip next to the pointer (transform only: no reflow, no jump); without a pointer (checks) beside the thing. */
  const placeTip = (el: HTMLDivElement | null, h0: Hint | null) => {
    if (el === null || h0 === null) return;
    const stage = el.parentElement;
    const W = stage?.clientWidth ?? 400, H = stage?.clientHeight ?? 400;
    const w = el.offsetWidth, h = el.offsetHeight;
    const pt = ptr.current;
    let left: number, top: number;
    if (pt !== null) [left, top] = tipPlace(pt.x, pt.y, w, h, W, H, pt.touch);
    else {
      const [x0, y0, x1, y1] = h0.box;
      left = x1 + 10; top = (y0 + y1) / 2 - h / 2;
      if (left + w > W - 4) left = x0 - 10 - w;
      left = Math.max(4, Math.min(W - w - 4, left)); top = Math.max(4, Math.min(H - h - 4, top));
    }
    el.style.transform = `translate(${Math.round(left)}px, ${Math.round(top)}px)`;
    el.dataset.rgHintX = String(Math.round(left)); el.dataset.rgHintY = String(Math.round(top));
    el.dataset.rgHintPx = pt === null ? '' : `${Math.round(pt.x)},${Math.round(pt.y)}`;
  };
  /** The pointer over the stage (any map: 2D or 3D): remembered, and the tooltip follows it. */
  const onStagePointer = (e: React.PointerEvent<HTMLDivElement>) => {
    const rc = e.currentTarget.getBoundingClientRect();
    /* Point 5 (rgTip.tipPointer): a finger moving (a pan) never drags the tooltip — it stays with the tapped thing. */
    ptr.current = tipPointer(ptr.current, { kind: e.type === 'pointerdown' ? 'down' : 'move', x: e.clientX - rc.left, y: e.clientY - rc.top, touch: e.pointerType !== 'mouse' });
    if (e.pointerType === 'mouse' || e.type === 'pointerdown') tipEl.current?.style.removeProperty('visibility');
    placeTip(tipEl.current, hintRef.current);
  };
  /* Point 5: the 3D map reports where the tapped thing stands now; the touch tooltip moves with it (and hides when it leaves). */
  pinAt.current = (x, y, on) => {
    ptr.current = tipPointer(ptr.current, { kind: 'pin', x, y, touch: true });
    const el = tipEl.current;
    if (el !== null) el.style.visibility = on ? '' : 'hidden';
    placeTip(el, hintRef.current);
  };
  /*
    2026-12-19 (owner, accessibility): keyboard focus on the map shows the tooltip too — of what the keyboard stands on: the chosen
    tower, else the focused region's hub, else Start — beside the middle of the map (the same one label; leaving the map hides it).
  */
  const kbdTip = useRef(false);
  const kbdTarget = (): RgTarget => (tower !== null ? { kind: 'tower', id: tower } : at !== null ? { kind: 'hub', key: at } : { kind: 'start' });
  const showKbdTip = (stage: HTMLElement, el: HTMLElement) => {
    const rc = stage.getBoundingClientRect(), ec = el.getBoundingClientRect();
    const x = ec.left - rc.left + ec.width / 2, y = ec.top - rc.top + ec.height / 2;
    ptr.current = { x, y, touch: false };
    kbdTip.current = true;
    showHint(kbdTarget(), [x - 1, y - 1, x + 1, y + 1], true);
  };
  const onStageFocus = (e: React.FocusEvent<HTMLDivElement>) => {
    const el = e.target as HTMLElement;
    if (el.tagName !== 'CANVAS' || !el.matches(':focus-visible')) return;
    showKbdTip(e.currentTarget, el);
  };
  const onStageBlur = (e: React.FocusEvent<HTMLDivElement>) => {
    if (!kbdTip.current || e.currentTarget.contains(e.relatedTarget as Node | null)) return;
    kbdTip.current = false;
    showHint(null, null, true);
  };
  useEffect(() => {
    const el = document.activeElement as HTMLElement | null, stage = stageRef.current;
    if (kbdTip.current && el !== null && stage !== null && el.tagName === 'CANVAS' && stage.contains(el)) showKbdTip(stage, el);
  }, [at, tower]); // eslint-disable-line react-hooks/exhaustive-deps

  /** 2026-12-24 (MAP-USE-ORDER §3) — one tap: the box of the thing; the same thing again closes it; a tap is never swallowed. */
  const act = (tg: RgTarget | null) => {
    if (tg === null) return;
    setConquest(null);
    switch (tg.kind) {
      case 'region': case 'hub': {
        if (!map.nodes.has(tg.key)) return;
        if (openKey === `region:${tg.key}` && at === tg.key) { setRegionPanel(false); return; }
        goTo(tg.key, true); return;
      }
      case 'tower': case 'guardian': if (tower === tg.id && lane === null) { setTower(null); setLead(false); return; } pickTower(tg.id); return;
      case 'building': if (panel?.id === tg.id && tower === null) { setPanel(null); return; } buildingTap.current(tg.id); return;
      case 'route': {
        if (panel?.id === tg.id && tower === null) { setPanel(null); return; }
        if (layers.stories.some((x) => x.id === tg.id)) openItem({ kind: 'story', id: tg.id });
        else if (layers.lessons.some((x) => x.id === tg.id)) openItem({ kind: 'lesson', id: tg.id });
        return;
      }
      case 'lane': pickLane(tg.id); return;
      case 'walker': {
        /* 2026-12-24 (owner) — the first tap on a person: her box above her head (the story's question, „Listen"); its button goes in. */
        if (walkerCard?.id === tg.id) { setWalkerCard(null); return; }
        setTower(null); setLead(false); setPanel(null); setStartPanel(false); setRegionPanel(false); setLane(null);
        setWalkerCard({ id: tg.id });
        return;
      }
      case 'start': {
        houseTouched();
        if (startPanel) { setStartPanel(false); return; }
        setHint(null); setTower(null); setLead(false); setPanel(null); setRegionPanel(false); setLane(null); setWalkerCard(null); setStartPanel(true);
        return;
      }
      case 'ground': if (tg.water === true) goUp(); else groundTap.current(tg.x, tg.y); return;
      default:
    }
  };
  pointAt.current = (tg, box, how) => {
    /* GUARDIANS-ORDER §4, §6 — while the questions have the screen the map only shows: a tap ends the moment shown (it stands at its
       end); a tapped guardian asks next. */
    if (covering) {
      const cur = momentRef.current;
      if (how === 'hover' || cur === null) return;
      if (tg?.kind === 'guardian' && cur.m.state.guardians.get(tg.id)?.gaveWay === false) {
        if (how === 'touch') swallowGhostClick();
        endMoment({ prefer: tg.id }, true);
        return;
      }
      if (how === 'touch') swallowGhostClick();
      endMoment('continue', true);
      return;
    }
    if (how === 'hover') { showHint(tg, box, p.intercept != null); return; }
    window.clearTimeout(tipWait.current);
    tip.current.force('');
    setHint(null);
    const r = tg === null ? null : resolve(tg, box);
    /* A picker for a class: the map navigates regions, only towers and roads go to the picker (a path never wins over them). */
    if (p.intercept != null) {
      if (r?.kind === 'tower') pickTower(r.id);
      else if (r?.kind === 'lane') pickLane(r.id);
      else if (r?.kind === 'region' || r?.kind === 'hub') {
        if (map.nodes.has(r.key)) goTo(r.key);
      } else if (tg?.kind === 'ground' && (tg.water === true || groundMeaning(island, at, tg.x, tg.y).kind === 'up')) goUp();
      return;
    }
    /* A finger and a mouse do the same: one tap, the box of the thing (`how` only says how precise the pointer was). */
    act(r ?? (tg !== null && (tg.kind === 'lane' || tg.kind === 'route' || tg.kind === 'connector') ? null : tg));
  };
  /* A static hint (checks): placed at the top left. */
  const shownHint: Hint | null = hint ?? (p.initial?.hint === undefined ? null : (() => { const r = resolve(p.initial.hint); const text = r === null ? null : hintText(r); if (r === null || text === null) return null; return { target: r, box: [40, 40, 60, 60] as ScreenBox, text }; })());

  /* 2026-12-19 (owner): the thing the tooltip names has its border lit (same switch, so they never disagree). */
  const olKey = hint === null ? '' : tipKey(hint.target);
  const outline = useMemo((): MapOutline | null => (olKey === '' ? null : { key: olKey, lines: outlineOf(island.fields, olKey, (leaf) => pathTo(map, leaf)) }), [olKey, island, map]);

  const hintEl = shownHint === null ? null : (
    <div className="rg-hint" role="status" data-rg-hint={shownHint.target.kind} data-rg-hint-key={tipKey(shownHint.target)} data-rg-hint-len={shownHint.text.length}
      ref={(el) => { tipEl.current = el; placeTip(el, shownHint); }}>
      <span>{shownHint.text}</span>

    </div>
  );

  /* Point 9: the walker's card — the story's title and summary, one large button to start it (the same way as its route). Map3D places it
     over the walking man in every frame. */
  /* 2026-12-23 (STORY, C.6) — whose story can be followed goes in where the host has a stage: the camera goes down to him, the story grows out of him. */
  const enterWalker = (id: string, ready: boolean) => {
    if (ready && p.enterItem !== undefined) {
      /* 2026-12-25 (owner: "the speaker … should stay at the same place, not travel through the map"; ARENA.md) — no camera down to
         her: the map fades out, the story fades in, she stands where she stood. */
      lastFly.current = null;
      if (p.enterItem('story', id, 'walker')) return;
    }
    openItem({ kind: 'story', id });
  };
  const lensBar = (
    <div className="rg-lensbar" data-rg-lens={lens}>
      <div className="rg-lenses" role="group" aria-label={t('cogitaRegions.lens.label')}>
        {LENSES.map((l) => (
          <button key={l} type="button" className={`rg-lens${lens === l ? ' is-on' : ''}${emptyNote(l) !== null ? ' is-empty' : ''}`} aria-pressed={lens === l} onClick={() => { itemLens.current = false; setLens(l); setPanel(null); }} title={emptyNote(l) ?? t(`cogitaRegions.lens.says.${l}`)} data-rg-lens-pick={l}>
            {t(`cogitaRegions.lens.${l}`)}
          </button>
        ))}
      </div>
      {emptyNote(lens) !== null
        ? <p className="rg-note" data-rg-lens-empty={lens}>{emptyNote(lens)}</p>
        : lens !== 'map' && (
          <div className="rg-choicebar">
            <label className="rg-choice">
              <span className="rg-hidden">{t('cogitaRegions.lens.choose')}</span>
              <select value={chosenId(lens) ?? ''} onChange={(e) => { setChoice((c) => ({ ...c, [lens]: e.target.value })); setPanel(null); }} data-rg-choice={lens}>
                {lensItems(lens).map((it) => <option key={it.id} value={it.id}>{it.name}</option>)}
              </select>
            </label>
            {lensItem !== null && <button type="button" className="wk-btn wk-btn-line" onClick={() => openItem(lensItem)} data-rg-details={lensItem.id}>{t('cogitaRegions.lens.details')}</button>}
          </div>
        )}
    </div>
  );

  /* The legend: every mark of the map (one map, so one list). */
  const icon = (d: ReactNode) => <svg viewBox="0 0 24 24" aria-hidden="true">{d}</svg>;
  /* Round 5: every mark and line in use, one row each (rows of layers this world has not are left out). */
  const hasRoutes = layers.stories.length > 0 || layers.lessons.length > 0;
  /* 2026-12-19 (map round 3, §4) — the legend is the role table: one line per role (its colour and line style), then the shapes. */
  const swatch = (role: Role, dash?: string) => icon(<path d="M3 12h18" fill="none" stroke={rgbCss(roleColour(role, 'dark'))} strokeWidth={4} strokeLinecap={dash === undefined ? 'butt' : 'round'} {...(dash === undefined ? {} : { strokeDasharray: dash })} />);
  /* GUARDIANS-ORDER §9 — the guardians, their lights and the signs over the people first: what is really on the map now. */
  const gc = guardianColour(0.5, false);
  const legendRows: { key: string; icon: ReactNode; use?: boolean }[] = [
    { key: 'guardian', use: ownMap, icon: icon(<><circle cx="12" cy="6.5" r="3" fill={rgbCss(gc.head)} stroke={rgbCss(LIFE_RING_DAY)} /><path d="M7 21q0-11 5-11t5 11z" fill={rgbCss(gc.body)} stroke={rgbCss(LIFE_RING_DAY)} /></>) },
    { key: 'lights', use: ownMap, icon: icon(<><circle cx="5" cy="12" r="2.6" fill={rgbCss(LIFE_TAKEN)} stroke={rgbCss(LIFE_RING_DAY)} /><circle cx="12" cy="12" r="2.6" fill={rgbCss(LIFE_LEFT)} stroke={rgbCss(LIFE_RING_DAY)} /><circle cx="19" cy="12" r="2.6" fill={rgbCss(LIFE_LEFT)} stroke={rgbCss(LIFE_RING_DAY)} /></>) },
    /* 2026-12-26 — the knowledge circle on a won tower (`m3Circle.ts`). */
    { key: 'circle', use: ownMap, icon: icon(knowSectors({ firm: 5, due: 4, unknown: 3 }).map((s) => { const at = (a: number) => `${(12 + 9 * Math.sin(a)).toFixed(2)} ${(12 - 9 * Math.cos(a)).toFixed(2)}`; return <path key={s.part} d={`M12 12L${at(s.a0)}A9 9 0 0 1 ${at(s.a1)}Z`} fill={rgbCss(knowColour(s.part, false))} />; })) },
    /* 2026-12-26 — the star over a won tower's banner: gold, fully won; empty, not fully yet (`m3Banner.starOf`). */
    { key: 'star', use: ownMap, icon: icon([6.5, 17.5].map((cx, k) => <path key={cx} d={`M${Array.from({ length: 10 }, (_, i) => { const a = (i * Math.PI) / 5, r = i % 2 === 0 ? 5.2 : 2.3; return `${(cx + r * Math.sin(a)).toFixed(2)} ${(12 - r * Math.cos(a)).toFixed(2)}`; }).join('L')}Z`} {...(k === 0 ? { fill: rgbCss(roleColour('choice', 'dark')) } : { className: 'rg-lg-line' })} />)) },
    { key: 'gather', use: ownMap && !stationLook, icon: icon(<><circle cx="12" cy="12" r="3.5" className="rg-lg-line" />{[0, 1, 2, 3, 4].map((i) => <circle key={i} cx={(12 + 8.5 * Math.sin((i * 2 * Math.PI) / 5)).toFixed(2)} cy={(12 - 8.5 * Math.cos((i * 2 * Math.PI) / 5)).toFixed(2)} r="2.1" fill={rgbCss(gc.head)} stroke={rgbCss(LIFE_RING_DAY)} />)}</>) },
    { key: 'talkBubble', use: ownMap && layers.stories.length > 0, icon: icon(<path d="M4 5h16v10H10l-4 4v-4H4z" className="rg-lg-line" />) },
    { key: 'talkLock', use: ownMap && layers.stories.length > 0, icon: icon(<><path d="M8 11V8a4 4 0 0 1 8 0v3" className="rg-lg-line" /><path d="M6 11h12v9H6z" className="rg-lg-inkfill" /></>) },
    /* 2026-12-26 (owner: "I don't understand these houses and arches") */
    { key: 'building', use: layers.labs.length > 0, icon: icon(<><path d="M5 20V11l7-6 7 6v9z" className="rg-lg-line" /><path d="M10 20v-5h4v5" className="rg-lg-line" /></>) },
    /* 2026-12-27 — only the station look still draws a story's gate */
    { key: 'gate', use: stationLook && layers.stories.length > 0, icon: icon(<path d="M5 20v-8a7 7 0 0 1 14 0v8" stroke={rgbCss(roleColour('story', 'dark'))} strokeWidth={3} fill="none" />) },
    { key: 'board', use: layers.lessons.length > 0, icon: icon(<path d="M4 5h16v10H4zM12 15v6" className="rg-lg-line" />) },
    { key: 'roleStructure', icon: swatch('structure') },
    { key: 'roleChain', icon: swatch('chain') },
    { key: 'roleKnowledge', icon: swatch('knowledge') },
    { key: 'roleChoice', icon: swatch('choice') },
    { key: 'roleAttention', icon: swatch('attention') },
    { key: 'roleObstacle', icon: swatch('obstacle') },
    /* 2026-12-19 (owner, evening): ownership has its own colours — mine orange-red, losing red; a region's hue never says whose it is. */
    { key: 'roleMine', icon: swatch('mine') },
    { key: 'roleLosing', icon: swatch('losing') },
    { key: 'roleClass', icon: swatch('klass'), use: lessonIds.size > 0 || layers.lessons.length > 0 },
    { key: 'roleStory', icon: icon(<><path d="M3 9h18" stroke={rgbCss(roleColour('story', 'dark'))} strokeWidth={4} /><path d="M3 16h18" stroke={rgbCss(roleColour('story2', 'dark'))} strokeWidth={4} /></>), use: hasRoutes },
    { key: 'roleRegion', icon: icon(<><path d="M2 6h10v12H2z" fill={rgbCss(groupTint(0, 0, 'dark'))} /><path d="M12 6h10v12H12z" fill={rgbCss(groupTint(1, 0, 'dark'))} /></>) },
    { key: 'hub', icon: icon(<><circle cx="12" cy="12" r="8" className="rg-lg-line" /><circle cx="12" cy="12" r="3" fill={rgbCss(roleColour('knowledge', 'dark'))} /></>), use: island.hubs.size > 0 },
    /* 2026-12-19 (map round 4): the ground is territory — four states of a field, the frontier, three levels of border. */
    { key: 'ownHeld', icon: icon(<><path d="M3 6h18v12H3z" fill={rgbCss(mixRgb(hueOf(map.regions[0]?.key ?? ''), roleColour('mine', 'dark'), 0.16))} /><path d="M4.5 7.5h15v9h-15z" fill="none" stroke={rgbCss(roleColour('mine', 'dark'))} strokeWidth={3} /></>) },
    { key: 'ownContested', icon: icon(<path d="M3 6h18v12H3z" fill={rgbCss(mixRgb(hueOf(map.regions[0]?.key ?? ''), roleColour('attention', 'dark'), 0.45))} />) },
    { key: 'ownLost', icon: icon(<path d="M4 7h16v10H4z" fill={rgbCss(mixRgb(hueOf(map.regions[0]?.key ?? ''), [128, 128, 128], 0.7))} stroke={rgbCss(roleColour('losing', 'dark'))} strokeWidth={2} />) },
    { key: 'ownNew', icon: icon(<path d="M3 6h18v12H3z" fill={rgbCss(hueOf(map.regions[0]?.key ?? ''))} />) },
    { key: 'frontier', icon: icon(<path d="M2 16q5-9 10-4t10-6" stroke={rgbCss(roleColour('mine', 'dark'))} strokeWidth={3.5} fill="none" />) },
    { key: 'borderGroup', icon: icon(<path d="M3 12h18" className="rg-lg-line is-group" />) },
    { key: 'borderRegion', icon: icon(<path d="M3 12h18" className="rg-lg-line is-region" />) },
    { key: 'borderField', icon: icon(<path d="M3 12h18" className="rg-lg-line is-field" />) },
    { key: 'heightDiscs', icon: icon(<><path d="M7 21V6h10v15" className="rg-lg-line" /><path d="M7 17h10M7 13h10" className="rg-lg-line" /></>) },
    { key: 'relief', icon: icon(<><path d="M2 20l6-9 4 5 3-4 7 8z" className="rg-lg-hill" /><path d="M5 18q3-5 7-2" className="rg-lg-line" /></>) },
    { key: 'ready', icon: icon(<><ellipse cx="12" cy="12" rx="8" ry="4" className="rg-lg-weak" /><circle cx="12" cy="12" r="3" className="rg-lg-ready" /></>) },
    { key: 'storyMen', use: layers.stories.length > 0 && !stationLook, icon: icon(<><circle cx="6" cy="7" r="2.4" className="rg-lg-full" /><path d="M3 17q3-9 6 0z" className="rg-lg-full" /><circle cx="16" cy="11" r="2.4" className="rg-lg-half" /><path d="M13 19v-2q3-6 5 0h4v2z" className="rg-lg-half" /></>) },
    { key: 'helpers', use: shown.figures && (!ownMap || stationLook), icon: icon(<><circle cx="5" cy="9" r="2.2" className="rg-lg-full" /><path d="M2 17q3-6 6 0z" className="rg-lg-full" /><circle cx="12" cy="9" r="2.2" className="rg-lg-half" /><path d="M9 17q3-6 6 0z" className="rg-lg-half" /><circle cx="19" cy="9" r="2.2" className="rg-lg-line" /><path d="M16 17q3-6 6 0z" className="rg-lg-line" /></>) },
    { key: 'badge', icon: icon(<><path d="M2 9h9v6H2z" className="rg-lg-strong" /><path d="M11 9h6v6h-6z" className="rg-lg-weak" /><path d="M17 9h5v6h-5z" className="rg-lg-line" /></>) },
    { key: 'goal', icon: icon(<path d="M8 21V4h9l-3 3.5 3 3.5H8" className="rg-lg-goal" />) },
    { key: 'start', icon: icon(<path d="M5 20V12l7-6 7 6v8z" className="rg-lg-inkfill" />) }
  ];

  /* 2026-12-24 — the legend is a section of the travel book (never a popover over the map). */
  const legend = (
    <ul className="rg-legendlist" data-rg-legend="open">{legendRows.filter((r) => r.use !== false).map((r) => <Fragment key={r.key}><li data-rg-legend-row={r.key}>{r.icon}<span>{t(`cogitaRegions.legend.${r.key}`)}</span></li>{r.key === 'hub' && <HubLegendRows depth={hubDepth(island)} />}</Fragment>)}</ul>
  );

  const towerButtons = (id: string) => p.buttons(id).filter((b) => b.key !== 'more');
  const towerRow = (id: string, extra: string, cls = '') => (
    <li key={id}><button type="button" className={`rg-row${cls}`} onClick={() => pickTower(id)} data-rg-item-tower={id}>{`${short(id)} · ${extra}`}</button></li>
  );
  const rowsOf = (rows: readonly Row[], attr: string) => (
    <ul className="rg-rows">
      {rows.map((row) => (
        <li key={row.key}>
          {row.pick === null ? <span>{row.text}</span>
            : <button type="button" className="rg-row" onClick={() => follow(row.pick!)} data-rg-row={row.key} {...{ [attr]: '' }}>{row.text}</button>}
        </li>
      ))}
    </ul>
  );
  /** Round 4: "Zagraj sam" (the existing episode / class session screen) and "Prowadź lekcję" (a class session that leads it). */
  const routeActions = (id: string): ReactNode => {
    const lesson = lessonIds.has(id);
    const self = p.routeLink?.('self', id, lesson) ?? null;
    const session = leadBy.get(id) ?? null;
    const leadHref = session === null ? null : p.routeLink?.('lead', session, true) ?? null;
    return (
      <>
        <div className="rg-actions">
          {/* 2026-12-22 (STAGE) — on the map: the story or the lesson as a place over the map (the map waits under it). */}
          {p.enterItem !== undefined ? (
            <button type="button" className="wk-btn" onClick={() => { if (p.enterItem?.(lesson ? 'lesson' : 'story', id) !== true && self !== null) window.location.hash = self.slice(1); }} data-rg-play={id} data-rg-enter={lesson ? 'lesson' : 'story'}>{t('cogitaRegions.route.play')}</button>
          ) : self === null ? <button type="button" className="wk-btn" disabled data-rg-play="">{t('cogitaRegions.route.play')}</button>
            : <a className="wk-btn" href={self} data-rg-play={id}>{t('cogitaRegions.route.play')}</a>}
          {p.teachStory !== undefined && !lesson ? <button type="button" className="wk-btn wk-btn-line" onClick={() => p.teachStory?.(id)} data-rg-teach={id}>{t('cogitaFollow.teach')}</button>
            : leadHref === null ? <button type="button" className="wk-btn wk-btn-line" disabled data-rg-lead-class="">{t('cogitaRegions.route.lead')}</button>
            : <a className="wk-btn wk-btn-line" href={leadHref} data-rg-lead-class={session ?? ''}>{t('cogitaRegions.route.lead')}</a>}
        </div>
        {leadHref === null && (p.teachStory === undefined || lesson) && <p className="rg-note" data-rg-lead-none="">{t('cogitaRegions.route.leadNone')}</p>}
      </>
    );
  };

  /* -- 2026-12-24 (GUARDIANS-ORDER §4–§6) — A CHALLENGE: one tap starts it; it ends by itself, on a retreat or with the tries spent --
     2026-12-25 (owner; documentation/world-map/ARENA.md): its own screen — the arena over the whole map (it fades in, M3), the question
     card in front of it; the map below stands still (no camera, no gathering on the map: the fade replaces W2). */
  const canPlay = mdl !== null && mdl.challengeWorld !== null && p.play != null;
  /*
    2026-12-25 (owner: "a repetition should be a contest with the guardians that are asking me … only the guardians come who have
    something to repeat"; "the repetition is also possible for every region, or for every tower itself … in the contest place";
    documentation/world-map/ARENA.md) — A REPETITION ROUND: what is due at these towers, as question groups per tower. 2026-12-26 (owner:
    "if there is a tower with questions to repeat there should be the possibility to repeat them") — at a won tower the
    measure says it (`model/challenge.repeatAt`, the same numbers as its knowledge circle). Before, its box counted by the map's rule and
    offered nothing where the due questions were spared or never asked. 2026-12-27 (the owner: "all of the questions that aren't really
    known … we only get 1 question to repeat … fix that") — a region and the whole world ask their won towers by this same rule, so their
    number is the sum of their towers'. At a tower not won: the map's rule (wmViews `dueOf`: what was answered there and is due). The round is the arena's (`ChallengeTarget`
    'repeat'); the house, a region's box, a tower's box and its page offer it.
  */
  const repeatDue = (towers: readonly string[]): ReadonlyMap<string, readonly string[]> => {
    const out = new Map<string, readonly string[]>();
    const mw = mdl?.world;
    if (mw == null) return out;
    for (const id of towers) {
      const has = mw.towers.get(id)?.groups;
      if (has === undefined || has.length === 0) continue;
      const gs = cw !== null && mst !== null && mst.towers.get(id)?.conquered === true ? repeatAt(mst, cw, id)
        : [...new Set(dueOf(state, id).map((k) => mw.cardGroup.get(k) ?? k))].filter((g) => has.includes(g));
      if (gs.length > 0) out.set(id, gs);
    }
    return out;
  };
  /** 2026-12-27 — what one round OF THE WHOLE WORLD takes of it: everything, or the most urgent first (`repeatRound`); a region's and a tower's takes all. */
  const roundOf = (due: ReadonlyMap<string, readonly string[]>): ReadonlyMap<string, readonly string[]> => (cw === null || mst === null ? due : repeatRound(cw, mst, due));
  /** 2026-12-27 — the repetition of these towers as a round in the arena; false: nothing due there, or no arena. */
  const repeatHere = (region: string, towers: readonly string[]): boolean => {
    const due = repeatDue(towers);
    if (!canPlay || !p.canLearn || cw === null || due.size === 0) return false;
    startChallenge({ kind: 'repeat', at: region === ROOT ? 'home' : 'region', key: region, due: region === ROOT ? roundOf(due) : due });
    return true;
  };
  /** 2026-12-26 — these cards as a repetition round: each question group once, at one of `towers` that holds it, else at its first tower. */
  const repeatOf = (cards: readonly string[], towers: readonly string[]): ReadonlyMap<string, readonly string[]> => {
    const mw = mdl?.world;
    const out = new Map<string, string[]>();
    if (mw == null) return out;
    const first = new Map<string, string>();
    for (const id of [...towers, ...mw.order]) for (const g of mw.towers.get(id)?.groups ?? []) if (!first.has(g)) first.set(g, id);
    for (const g of new Set(cards.map((k) => mw.cardGroup.get(k) ?? k))) {
      const at = first.get(g);
      if (at !== undefined) out.set(at, [...(out.get(at) ?? []), g]);
    }
    return out;
  };
  /** The small entry "Repeat in the arena · N" (a row of the box, beside its tiles); nothing when nothing is due there. */
  const repeatBtn = (id: string): BoxBtn | null => {
    if (!canPlay || !p.canLearn || cw === null) return null;
    const due = repeatDue([id]);
    const n = due.size === 0 ? 0 : repeatCount(cw, due);
    return n === 0 ? null : { key: 'repeat', label: t('cogitaWorld.panel.reviewN', { count: n }), title: t('cogitaChallenge.repeat.says'), run: () => startChallenge({ kind: 'repeat', at: 'tower', key: id, due }), data: { 'rg-repeat': 'tower', 'rg-repeat-count': String(n) } };
  };
  const repeatRow = (at: RepeatTarget['at'], key: string, towers: readonly string[]): ReactNode => {
    if (!canPlay || !p.canLearn || cw === null) return null;
    const due = at === 'home' ? roundOf(repeatDue(towers)) : repeatDue(towers);
    const n = due.size === 0 ? 0 : repeatCount(cw, due);
    if (n === 0) return null;
    return (
      <ul className="rg-box-rows rg-repeat" data-rg-repeat-rows="">
        <li>
          <button type="button" className="rg-row" title={t('cogitaChallenge.repeat.says')} onClick={() => startChallenge({ kind: 'repeat', at, key, due })} data-rg-repeat={at} data-rg-repeat-count={n}>
            {t('cogitaChallenge.repeat.row', { count: n })}
          </button>
        </li>
      </ul>
    );
  };
  /** 2026-12-26 (COGITA-ORDER D2) — "Make this my goal" in the box of a region that is not conquered; again: let go of it. */
  const goalRow = (key: string): ReactNode => {
    if (p.onLearnGoal === undefined || !p.canLearn || p.following === true || chapters?.get(key)?.conquered !== false) return null;
    const on = p.learnGoal?.kind === 'region' && p.learnGoal.id === key;
    return (
      <ul className="rg-box-rows" data-rg-goal-rows="">
        <li><button type="button" className={`rg-row${on ? ' is-on' : ''}`} title={on ? t('cogitaNext.goal.letGo') : t('cogitaNext.goal.says')} onClick={() => p.onLearnGoal?.(on ? null : { kind: 'region', id: key })} data-rg-goal={on ? 'on' : 'off'}>{on ? t('cogitaNext.goal.is') : t('cogitaNext.goal.set')}</button></li>
      </ul>
    );
  };
  /** The host's step in the arena: who hears how it ended (`MapViewHandle.conquer` / `repeat`); null: a challenge of the map's own. */
  const hostEnd = useRef<ArenaEndHandler | null>(null);
  const startChallenge = (target: ChallengeTarget, onEnd: ArenaEndHandler | null = null) => {
    if (!canPlay || !p.canLearn) return;
    hostEnd.current = onEnd;
    setHint(null); setTower(null); setLead(false); setLane(null); setPanel(null); setRegionPanel(false); setStartPanel(false); setWalkerCard(null); setConquest(null);
    setMore(null); setBook(false); setHelp(false); setTalk(null);
    setGatherAt(null); setGaveLog([]); setBasinAt(null); setChState(null); chStateRef.current = null; prevCs.current = null; setDuel(null); setDuelLeaving(false); leavingRef.current = false;
    setGroupNext(null); setChoiceView(null);
    void import('../play/arena/Arena');
    setDuelOver(false);
    setChallenge(target);
  };
  const momentTm = useRef(0);
  /* MOTION-ORDER §4 "one tap anywhere jumps to the final state and to the next question": a tap in the answer's reaction also ends
     the coming over that follows it, the next arena's stepping in and the next guardian's walk to the centre. */
  const skipChain = useRef(false);
  const skipDuel = (at = performance.now()): void => { const d = duelRef.current; if (d !== null) setDuel({ ...d, skipAt: at }); };
  const endAsk = (): void => { const w = askWait.current; if (w === null) return; askWait.current = null; window.clearTimeout(w.tm); w.resolve(); };
  const endMoment = (e: MomentEnd | void, skip = false) => {
    const cur = momentRef.current;
    if (cur === null) return;
    momentRef.current = null;
    window.clearTimeout(momentTm.current);
    if (skip) { skipChain.current = cur.m.kind === 'right' || cur.m.kind === 'wrong' || cur.m.kind === 'gaveWay'; skipDuel(); }
    /* 2026-12-25 — behind the card (the next question is up) the next one's walk to the centre follows the reaction: a tap ends it too. */
    if (skip && cur.m.behind === true) endAsk();
    setMoment(null);
    cur.resolve(e);
  };
  useEffect(() => {
    if (moment === null || moment.endAt === undefined) return undefined;
    const ms = Math.max(0, moment.endAt - performance.now());
    momentTm.current = window.setTimeout(() => { if (momentRef.current === moment) endMoment('continue'); }, ms);
    return () => window.clearTimeout(momentTm.current);
  }, [moment]); // eslint-disable-line react-hooks/exhaustive-deps
  const duelScope = (): ArenaScope => {
    const tg = challenge;
    /* a repetition at the house: the world's star; of a region: its own shape; of a tower: a tower's arena */
    if (tg !== null && tg.kind === 'repeat' && tg.at !== 'tower') { const h = hubShape(tg.at === 'home' ? 'world' : island.hubs.get(tg.key)?.rank ?? 0); return { sides: h.sides, star: h.star }; }
    if (tg === null || tg.kind !== 'region') return 'tower';
    const h = hubShape(tg.region === ROOT ? 'world' : island.hubs.get(tg.region)?.rank ?? 0);
    return { sides: h.sides, star: h.star };
  };
  /** A guardian as the arena shows him before the answer was taken on. */
  const beforeOf = (cs: ChallengeState | null, id: string): ArenaBefore | null => {
    const g = cs?.guardians.get(id);
    if (cs == null || g === undefined) return null;
    return { lights: g.lights.length, taken: takenIn(cs, id), ...dotsIn(cs, id), warm: g.lights.filter((l) => l.warm).length, grown: g.grown, gaveWay: g.gaveWay, tone: g.gaveWay && cs.target.kind !== 'repeat' ? 1 : toneIn(cs, id) };
  };
  /** The host's side of a moment (`ChallengeRun showMap`): the arena shows it until its time is over or a tap ends it. */
  const nightNow = (): boolean => mapPalette(pillars.current?.light() ?? keptLight(), hourOf(new Date())).dark;
  const showMoment = (m: MapMoment): Promise<MomentEnd | void> => new Promise((resolve) => {
    const since = performance.now();
    const cur: MomentNow = { m, since, resolve };
    momentRef.current?.resolve(undefined);
    momentRef.current = cur;
    const cs = m.state, d = duelRef.current;
    const chain = skipChain.current;
    skipChain.current = false;
    const weak = weakMotion();
    if (m.kind === 'gather') {
      /* 2026-12-25 — every guardian of the run steps into the arena once (it fades in, nobody at its centre yet; the whole screen fades
         in over the map); a later gathering (the next group asks) only shows its line. The start's choice waits for the learner (no
         timer, a tap on the arena does not end it). */
      const dark = d?.dark ?? nightNow();
      if (d === null) setDuel({ scope: duelScope(), members: [...cs.towers], asking: null, am: null, skipAt: chain ? since : -Infinity, dark });
      if (m.choose !== undefined) { setChoiceView({ mode: m.choose.mode, group: m.choose.group }); setMoment(cur); return; }
      cur.endAt = chain ? since : since + (motion === 'full' ? GATHER_MS.full : GATHER_MS.still);
      skipChain.current = chain;
      setMoment(cur);
      return;
    }
    if (d === null) { cur.endAt = since; setMoment(cur); return; }
    const inside = (id: string) => d.members.includes(id);
    const falls = (m.effect?.gaveWay ?? []).filter(inside);
    if (m.kind === 'gaveWay') {
      /* They came over in the right answer's picture: what is left of it, with its own line (after a tap: at once). */
      const am = d.am;
      const followsRight = am !== null && am.kind === 'right' && falls.every((id) => am.gaveWay?.includes(id) === true);
      if (followsRight) cur.endAt = chain ? since : Math.max(since, am.since + arenaPlan(am, { weak }, motion).total);
      else {
        const before: Record<string, ArenaBefore> = {};
        for (const id of falls) { const b = beforeOf(prevCs.current, id); if (b !== null) before[id] = b; }
        const nm: ArenaMoment | null = falls.length === 0 ? null : { kind: 'gaveWay', since, tower: falls[0]!, gaveWay: falls, before };
        if (nm !== null) setDuel({ ...d, am: nm, ...(chain ? { skipAt: since } : {}) });
        cur.endAt = chain ? since : since + (motion === 'off' ? STILL_MS.gaveWay : arenaPlan(nm, { weak }, motion).total);
      }
      skipChain.current = chain;
      setMoment(cur);
      return;
    }
    /* right / wrong: the reaction of the one who asked (and of everybody the answer reached), from the state before it. */
    const tower = m.tower;
    const touched = [...new Set([...(tower === undefined ? [] : [tower]), ...(m.effect?.putOut ?? []).map((x) => x.tower), ...falls])].filter(inside);
    const before: Record<string, ArenaBefore> = {};
    for (const id of touched) { const b = beforeOf(prevCs.current, id); if (b !== null) before[id] = b; }
    const am: ArenaMoment | null = tower === undefined || !inside(tower) ? null
      : m.kind === 'right' ? { kind: 'right', since, tower, putOut: (m.effect?.putOut ?? []).map((x) => x.tower).filter(inside), ...(falls.length > 0 ? { gaveWay: falls } : {}), before, ...(m.spark === undefined ? {} : { spark: m.spark }) }
        : { kind: 'wrong', since, tower, before, ...(m.spark === undefined ? {} : { spark: m.spark }) };
    const pl = arenaPlan(am, { weak }, motion);
    setDuel({ ...d, am });
    /* The answer's moment ends where coming over begins (that is its own moment, with its own line). */
    const w6 = pl.steps.find((x) => x.rule === 'W6')?.at;
    cur.endAt = since + (motion === 'off' ? STILL_MS[m.kind] : m.kind === 'right' && w6 !== undefined ? w6 : pl.total);
    setMoment(cur);
  });
  /** The next guardian walks to the centre (`ChallengeRun onAsk`); a guest (an easier question of a tower outside the stage) steps
   *  in beside them first. Resolves when he stands there (after a tap at once). */
  const onAsk = (tower: string): Promise<void> => new Promise((resolve) => {
    const d = duelRef.current;
    const chain = skipChain.current;
    skipChain.current = false;
    endAsk();
    if (d === null) { resolve(); return; }
    const members = d.members.includes(tower) ? d.members : [...d.members, tower];
    const fromStands = d.asking !== null && d.asking !== tower && members.includes(d.asking);
    const now = performance.now();
    setNextPick(null); setGroupNext(null);
    setDuel({ ...d, members, asking: tower, ...(chain ? { skipAt: now } : {}) });
    const w = { resolve, tm: 0 };
    askWait.current = w;
    /* 2026-12-25 — named while the answer's reaction still plays (its question is already up): the arena lets him walk after it, so
       his walk ends that much later. */
    const am = d.am, lead = am !== null && am.since > d.skipAt ? Math.max(0, am.since + arenaPlan(am, { weak: weakMotion() }, motion).total - now) : 0;
    w.tm = window.setTimeout(() => { if (askWait.current === w) endAsk(); }, chain ? 0 : lead + askMs(fromStands, motion));
  });
  /** A tap on the arena's floor: the reaction (or the walk to the centre) stands at its end. */
  const arenaTap = (): void => {
    const cur = momentRef.current;
    if (cur !== null) { if (cur.m.choose === undefined) endMoment('continue', true); return; }
    if (askWait.current !== null) { skipDuel(); endAsk(); }
  };
  /** 2026-12-25 (owner: "a double click on the guardian … should give a question from this guardian") — a guardian picked in the
   *  arena (a double click / tap, or his chip's button) asks next: a moment showing ends with him, else the run takes him. */
  const arenaPick = (id: string): void => {
    /* A moment behind the card is one while a question is open: 2026-12-26 he asks at once, the open question waits at its guardian. */
    if (momentRef.current !== null && momentRef.current.m.behind !== true) { endMoment({ prefer: id }, true); return; }
    /* 2026-12-25 — a waiting guardian: his group asks after the open question (its segment marked "next"). */
    const cs = chStateRef.current, gi = cs?.groupOf.get(id);
    setGroupNext(cs != null && cs.mode === 'groups' && gi !== undefined && gi !== cs.active ? gi : null);
    setNextPick(id);
    setPickReq((q) => ({ tower: id, n: (q?.n ?? 0) + 1 }));
  };
  /** 2026-12-25 (GUARDIANS-ORDER §4) — a group chosen in the group bar: during a moment at once (the moment ends with it); while a
   *  question is open after its answer and "Dalej" (its segment marked "next"; the asking group again takes the switch back). */
  const arenaGroup = (i: number): void => {
    const cur = momentRef.current;
    if (cur !== null && cur.m.behind !== true) { if (cur.m.choose === undefined) endMoment({ group: i }, true); return; }
    const cs = chStateRef.current;
    setGroupNext(cs !== null && i === cs.active ? null : i);
    setGroupReq((q) => ({ index: i, n: (q?.n ?? 0) + 1 }));
  };
  const closeChallenge = (then?: () => void, how: 'done' | 'left' | 'learn' = 'left', towers: readonly string[] = []) => {
    if (leavingRef.current) return;
    const tell = hostEnd.current;
    hostEnd.current = null;
    const cur = momentRef.current;
    momentRef.current = null;
    window.clearTimeout(momentTm.current);
    cur?.resolve('retreat');
    endAsk();
    const done = () => {
      leavingRef.current = false;
      setMoment(null); setChallenge(null); setChState(null); setNextPick(null); setGroupNext(null); setChoiceView(null); chStateRef.current = null; prevCs.current = null; setGatherAt(null); setGaveLog([]); setBasinAt(null); setDuel(null); setDuelLeaving(false);
      if (tell !== null) tell(how, towers); else if (then !== undefined) then(); else window.setTimeout(() => openNextRef.current(true), 0);
    };
    /* M3 — the screen fades out over the map (with "Animations: off" it is gone at once). */
    const ms = motion === 'off' ? 0 : cssMs('--mo-close');
    if (ms <= 0) { done(); return; }
    leavingRef.current = true;
    setDuelLeaving(true);
    window.setTimeout(done, ms);
  };
  const targetName = (c: ChallengeTarget): string => (c.kind === 'region' ? playName(c.region)
    : c.kind === 'repeat' ? (c.at === 'home' ? (p.worldName !== undefined && p.worldName !== '' ? p.worldName : t('cogitaWorld.map.start')) : c.at === 'region' ? playName(c.key) : short(c.key)) : short(c.tower));
  const runName = (id: string): string => (id === ROOT ? (p.worldName !== undefined && p.worldName !== '' ? p.worldName : t('cogitaWorld.map.start')) : map.nodes.has(id) ? playName(id) : short(id));
  /* 2026-12-25 — the group bar: from the first question on (the start's choice shows the groups itself), when there was a choice. */
  const duelEl = useRef<HTMLElement>(null);
  const groupsBar = chState !== null && duel !== null && choosing === undefined && chState.groups.length > 1 && !duelOver;
  const triesNow = chState === null ? null : { left: triesLeft(chState), all: chState.tries };
  const challengeEl = challenge === null || !canPlay || mdl === null || mdl.world === null || mst === null || cw === null || p.play == null ? null : (
    <section ref={duelEl} className={`rg-page rg-duel mo-fade${duel?.dark === true ? ' is-dark' : ''}${duelLeaving ? ' is-leaving' : ''}`} role="dialog" aria-label={t(challenge.kind === 'repeat' ? 'cogitaChallenge.repeat.title' : 'cogitaChallenge.ask.region', { name: targetName(challenge) })}
      data-rg-challenge={challenge.kind === 'region' ? challenge.region : challenge.kind === 'repeat' ? challenge.key : challenge.tower} data-rg-challenge-kind={challenge.kind} data-rg-duel={moment?.m.kind ?? (duel?.asking == null ? 'wait' : 'ask')}>
      <div className={groupsBar ? 'rg-duel-arena has-groups' : 'rg-duel-arena'} data-rg-arena={duel === null ? '' : 'on'}>
        {groupsBar && <GroupBar cs={chState} nameOf={runName} next={groupNext ?? chState.queued} onPick={arenaGroup} />}
        {duel !== null && (
          <Suspense fallback={null}>
            <Arena key="arena" className="mo-fade" scope={duel.scope} guardians={arenaGuards} asking={duelOver ? null : duel.asking} moment={duel.am} won={arenaWon} dark={duel.dark}
              motion={motion} weak={weakMotion()} skipAt={duel.skipAt} onSkip={arenaTap} onPick={arenaPick} next={duelOver ? null : nextPick} />
          </Suspense>
        )}
        {/* 2026-12-27 (owner) — the calculator of the question stands in the arena's place while it is open (regions.css). */}
        <CalcDockSlot column />
        {/* 2026-12-25 (owner: the dot's animation parallel to the new card) — a moment behind the card: its line at the arena's foot
            (the answer's own reaction for screen readers only), never where the card stands. */}
        {((triesNow !== null && triesNow.all > 0) || moment?.m.behind === true) && (
          <div className="rg-duel-foot">
            {moment !== null && moment.m.behind === true && <div className={moment.m.kind === 'right' || moment.m.kind === 'wrong' ? 'rg-duel-line is-quiet' : 'rg-duel-note'} data-rg-moment={moment.m.kind}><ChallengeMoment moment={moment.m} onEnd={(e) => endMoment(e, e === 'continue')} /></div>}
            {triesNow !== null && triesNow.all > 0 && <TriesBar left={triesNow.left} all={triesNow.all} motion={motion} />}
          </div>
        )}
      </div>
      <div ref={softEdges} className="rg-run rg-duel-card wk-edges">
        {moment !== null && moment.m.behind !== true && <div className={moment.m.kind === 'right' || moment.m.kind === 'wrong' ? 'rg-duel-line is-quiet' : 'rg-duel-line'} data-rg-moment={moment.m.kind}><ChallengeMoment moment={moment.m} onEnd={(e) => endMoment(e, e === 'continue')} quiet={moment.m.kind === 'right' || moment.m.kind === 'wrong'} onChoice={(mode, group) => setChoiceView({ mode, group })} /></div>}
        <ChallengeRun world={cw} model={{ world: mdl.world, state: mst, keep: mdl.keep }} learner={p.play.learner} cardsByGroup={p.play.cardsByGroup} nameOf={runName}
          target={challenge} {...(p.play.lang === undefined ? {} : { lang: p.play.lang })} onMode={onPlayMode} showMap={showMoment} onAsk={onAsk} onState={onRunState} {...(pickReq === null ? {} : { pick: pickReq })} {...(groupReq === null ? {} : { group: groupReq })}
          onLearn={(towers) => { const go = p.play?.onTrain; closeChallenge(() => { if (go !== undefined && towers.length > 0) go(towers); }, 'learn', towers); }} onClose={() => closeChallenge()}
          onFinish={(how) => { if (how !== 'done' || hostEnd.current === null) return false; closeChallenge(undefined, 'done'); return true; }} />
      </div>
    </section>
  );
  useDuelFit(duelEl, challengeEl !== null);
  /** What a person asks: the towers holding those questions, to get to know (the first one's explanation path). */
  const learnAsks = (asks: readonly string[]) => {
    const w = mdl?.world;
    if (w == null) return;
    const set = new Set(asks);
    const towers = [...w.towers].filter(([, x]) => x.groups.some((g) => set.has(g))).map(([id]) => id);
    if (towers.length > 0) p.play?.onTrain(towers);
  };
  const talkEl = talk === null || p.play == null || cw === null ? null : (() => {
    const s = layers.stories.find((x) => x.id === talk.id);
    const ep = data.episodeIns.get(talk.id);
    const route = layer.wanderers?.find((w) => w.id === talk.id);
    const pl = p.play;
    return (
      <section className="rg-page rg-run" role="dialog" aria-label={s?.name ?? ''} data-rg-talk-run={talk.id}>
        <div className="rg-talk-calc"><CalcDockSlot column /></div>
        <PersonTalk id={talk.id} name={s?.name ?? ''} asks={talk.asks} covers={cw.covers} {...(ep?.welcome === undefined ? {} : { welcome: ep.welcome })}
          {...(route === undefined ? {} : { colour: rgbCss(route.colour) })} learner={pl.learner} cardsByGroup={pl.cardsByGroup} {...(pl.lang === undefined ? {} : { lang: pl.lang })}
          {...(s === undefined || (talkOf(s)?.outer ?? []).length === 0 ? {} : { elsewhere: farOf('story', s) })}
          onDone={() => { const id = talk.id; setTalk(null); storyGo(id, true); }} onClose={() => setTalk(null)} />
      </section>
    );
  })();
  /** A box's challenge buttons (`challengeBox` / `personBox`) as buttons of the box. */
  const boxBtnOf = (b: BoxButton, run: () => void, data: Readonly<Record<string, string>>): BoxBtn => ({ key: b.key, label: b.label, run, ...(b.line === true ? { line: true } : {}), data });
  /** The challenge's buttons as the three tiles (short word, the long one as its title); `main`: the filled one (else the first). */
  const tilesOf = (bs: readonly BoxBtn[], region: boolean, main?: string): BoxBtn[] => {
    const first = main !== undefined && bs.some((b) => b.key === main) ? main : bs[0]?.key;
    return bs.map((b) => {
      const icon = TILE_OF[b.key];
      if (icon === undefined) return b;
      const word = icon === 'conquer' ? 'tileConquer' : icon === 'cascade' ? 'tileCascade' : 'tileTeach';
      const says = icon === 'conquer' ? (region ? 'tileConquerRegion' : 'tileConquerSays') : icon === 'cascade' ? 'tileCascadeSays' : 'tileTeachSays';
      const second = icon === 'conquer' ? (region ? 'tileConquerRegionSub' : 'tileConquerSub') : icon === 'cascade' ? 'tileCascadeSub' : 'tileTeachSub';
      const { line: _was, ...rest } = b;
      void _was;
      return { ...rest, icon, label: t(`cogitaChallenge.box.${word}`), sub: t(`cogitaChallenge.box.${second}`), title: t(`cogitaChallenge.box.${says}`), ...(b.key === first ? {} : { line: true }) };
    });
  };

  /* -- The sheet: one panel for what is focused (a tower, an item, Start, a region, the world) --------------------------------------- */

  /** 2026-12-26 — a tower's knowledge circle in numbers, the levels it holds and its star (`KnowCircle.tsx`); without the learner's model nothing. */
  const knowSays = (id: string): ReactNode => {
    const ts = learnMap ? mst?.towers.get(id) : undefined;
    if (ts === undefined || ts.groups === 0 || !ts.met) return null;
    /* The dots over his head count a fact once, however many questions ask it; the circle counts every question: where the two numbers
       differ (a tower not won: his dots are to be seen) one line says why. */
    const g = ts.conquered ? undefined : mdl?.guardians([id])[0];
    const star = starOf({ conquered: ts.conquered, perfect: state.places.get(id)?.perfect === true, levels: p.levels, total: ts.groups });
    const warns = !ts.warns || mst === null ? null : ts.fallsAt !== null && ts.fallsAt - mst.now < WARN_BEFORE ? 'day' : 'later';
    return <KnowCircleSays circle={ts.circle} level={ts.level} rules={mdl?.world?.rules ?? []} star={star} warns={warns} {...(g !== undefined && g.lights + g.known < ts.groups ? { dots: g.lights + g.known } : {})} />;
  };
  /** A box's button on a page. */
  const pageBtn = (b: BoxBtn): ReactNode => (
    <button key={b.key} type="button" className={`wk-btn${b.line === true ? ' wk-btn-line' : ''}`} title={b.title} onClick={b.run} data-rg-action={b.key} {...Object.fromEntries(Object.entries(b.data ?? {}).map(([k, v]) => [`data-${k}`, v]))}>{b.label}</button>
  );
  /** The station of a tower: its own actions at rest; the battle, the stations it stands in and the way when pulled up. */
  const stationSpec = (id: string, rows: readonly Row[]): SheetSpec => {
    const ps = state.places.get(id);
    const look = lookOf(id);
    const bt = battle(id);
    const ch = chainMarkOf(island, id, needsOf, buildsOf, conquered, begunOf);
    return {
      key: `place:${id}`, panel: 'station', attrs: { 'data-rg-station': id }, title: nameOf(id),
      badge: <span className="rg-badge" data-rg-look={look}>{lookSays(id)}</span>,
      /*
        2026-12-23 (STORY, C6-4 "calm on a phone") — A TOWER'S BUTTONS STAND ONCE: on a narrow map in the sheet at the bottom (in reach of
        the thumb; the buttons over the tower are then left out), on a wide one over the tower (the panel keeps its name and state).
        The same button either way (its data, its preview of the way on hover).
      */
      body: (
        <>
          {knowSays(id)}
          {/* GUARDIANS-ORDER §4 — the three ways to challenge him (only him · with his foundation) and Kennenlernen. */}
          {/* 2026-12-25 — what the box no longer says (it shows only the name): how many questions are still missing. */}
          {(() => { const ch = conquered(id) ? null : towerChallenge(id); return ch === null ? null : <p className="rg-state" data-rg-missing-line={ch.life}>{ch.life === 0 ? t('cogitaChallenge.box.none') : missingLine(t, ch.life)}</p>; })()}
          {(() => { const ch = conquered(id) ? null : towerChallenge(id); return ch === null || ch.all.length === 0 ? null : (
            <div className="rg-actions" data-rg-station-challenge={ch.life}>{ch.all.map(pageBtn)}</div>
          ); })()}
          {/* 2026-12-26 — a won tower: what its box offers (repeat what is due, conquer fully). */}
          {(() => { const own = conquered(id) ? wonBtns(id) : []; return own.length === 0 ? null : <div className="rg-actions" data-rg-station-won="">{own.map(pageBtn)}</div>; })()}
          {/* Round 5: the size — questions, the smaller way in; who already helps. 2026-12-26 (owner): no minutes anywhere; "time" works in the background. */}
          <p className="rg-state" data-rg-battle={bt.size} data-rg-battle-questions={bt.questions} data-rg-battle-smaller={bt.smaller}>
            {bt.size === 'none' ? t('cogitaRegions.battle.none') : t('cogitaRegions.battle.questions', { count: bt.questions })}
            {bt.size !== 'none' && bt.smaller > 0 ? ` ${t('cogitaRegions.battle.smaller', { count: bt.smaller })}` : ''}
          </p>
          {!conquered(id) && <p className="rg-state" data-rg-prereq-row=""><PrereqBar prereq={mst === null || mdl?.world == null ? prereqOf(needsOf(id), conquered) : prereqOf(neededIn(mdl.world, mst, id), hasNeeded(mst, id))} t={t} /></p>}
          {farOfTower(id)}
          {ch !== null && ch.helpers.length > 0 && <p className="rg-note" data-rg-helpers={`${ch.counts.full},${ch.counts.half},${ch.counts.hollow}`}>{t('cogitaRegions.battle.helpers', { full: ch.counts.full, half: ch.counts.half, hollow: ch.counts.hollow })}</p>}
          <h4>{t('cogitaRegions.station.title')}</h4>
          {rows.length === 0 ? <p className="rg-note">{t('cogitaRegions.station.nothing')}</p> : rowsOf(rows, 'data-rg-station-row')}
          <p className="rg-state">
            {lookSays(id)}
            {p.levels > 0 && ps !== undefined ? ` · ${t('cogitaRegions.station.level', { level: ps.level, of: p.levels })}` : ''}
            {towerRegion !== null ? ` · ${regionName(towerRegion)}` : ''}
          </p>
          <div className="rg-actions">
            <button type="button" className={`wk-btn${lead ? '' : ' wk-btn-line'}`} onClick={showWay} data-rg-lead={lead ? 'on' : 'off'} data-rg-way="">
              {t('cogitaRegions.station.wayAll')}
            </button>
          </div>
          <TowerLayers place={id} />
          {p.towerExtra?.(id)}
        </>
      ),
      close: () => { setTower(null); setLead(false); }
    };
  };

  /** The open item (story, lab, lesson): the route's actions at rest, the rest when pulled up. */
  const itemSpec = (it: LayerItem): SheetSpec | null => {
    const close = () => setPanel(null);
    if (it.kind === 'story') {
      const s = layers.stories.find((x) => x.id === it.id);
      if (s === undefined) return null;
      const pr = s.progress;
      const atPart = pr?.at === undefined ? null : s.parts.find((x) => x.id === pr.at) ?? null;
      const byRole = (role: string) => s.stations.filter((x) => x.role === role).map((x) => x.tower);
      const required = [...new Set([...s.required, ...byRole('required')])];
      return {
        key: `story:${s.id}`, panel: 'story', attrs: { 'data-rg-item': s.id, 'data-rg-route-kind': lessonIds.has(s.id) ? 'lesson' : 'episode' }, title: routeTitle(s), close,
        peek: routeActions(s.id),
        body: (
          <>
            {s.question !== undefined && <p className="rg-question" data-rg-question="">{s.question}</p>}
            <p className="rg-state">{s.start.kind === 'edge' ? t('cogitaRegions.story.edge') : t('cogitaRegions.story.startAt', { name: short(s.start.tower) })}</p>
            {pr !== undefined && (
              <p className="rg-state" data-rg-story-done={pr.partsDone} data-rg-story-total={pr.partsTotal}>
                {pr.done ? t('cogitaRegions.story.done') : pr.partsDone === 0 && atPart === null ? t('cogitaRegions.story.notStarted') : t('cogitaRegions.story.progress', { done: pr.partsDone, total: pr.partsTotal })}
                {atPart !== null && !pr.done ? ` · ${t('cogitaRegions.story.at', { part: atPart.name })}` : ''}
              </p>
            )}
            {!s.derived && required.length === 0 && <p className="rg-note" data-rg-for-all="">{t('cogitaEpisode.facts.forAll')}</p>}
            {s.missing.length > 0 && <p className="rg-warnbox" role="note" data-rg-missing={s.missing.length}>{t('cogitaRegions.story.missing', { list: list(s.missing) })}</p>}
            {farOf('story', s)}
            {s.refresh.length > 0 && <p className="rg-note">{t('cogitaRegions.story.refresh', { list: list(s.refresh) })}</p>}
            {s.parts.length > 0 && <>
              <h4>{t('cogitaRegions.story.parts')}</h4>
              <ol className="rg-parts">
                {s.parts.map((x, k) => <li key={x.id} className={pr !== undefined && k < pr.partsDone ? 'is-done' : atPart?.id === x.id ? 'is-at' : ''}>{x.name}</li>)}
              </ol>
            </>}
            <h4>{t('cogitaRegions.story.towers')}</h4>
            {s.stations.length === 0 && required.length === 0 ? <p className="rg-note">{t('cogitaRegions.story.none')}</p> : (
              <ul className="rg-rows">
                {required.map((id) => towerRow(id, roleText('required'), s.missing.includes(id) ? ' is-missing' : ''))}
                {s.stations.filter((x) => x.role !== 'required').map((x) => towerRow(x.tower, roleText(x.role)))}
              </ul>
            )}
          </>
        )
      };
    }
    if (it.kind === 'lab') {
      const l = layers.labs.find((x) => x.id === it.id);
      if (l === undefined) return null;
      return {
        key: `lab:${l.id}`, panel: 'lab', attrs: { 'data-rg-item': l.id }, title: t('cogitaRegions.building.lab', { name: l.name }), close,
        body: (
          <>
            <p className={l.open ? 'rg-state' : 'rg-warnbox'} data-rg-lab-open={l.open ? 'yes' : 'no'}>
              {l.open ? t('cogitaMapView.lab.open') : `${t('cogitaMapView.lab.closed')} · ${t('cogitaMapView.lab.missing', { count: l.missing })}`}
            </p>
            {/*
              2026-12-22 (STAGE, L9 + L6) — GOING IN IS ALWAYS POSSIBLE: a missing tower never locks the laboratory; the panel says what
              would help (the towers it needs that are not conquered yet). The one setting of the approach stands beside it.
            */}
            {p.enterItem !== undefined && (
              <div className="rg-actions rg-lab-way" data-rg-lab-way="">
                <button type="button" className="wk-btn" onClick={() => { p.enterItem?.('lab', l.id); }} data-rg-lab-enter={l.id}>{t('stage.lab.enter')}</button>
                <p className="rg-note" data-rg-lab-helps={l.missingTowers.length}>
                  {l.missingTowers.length > 0 ? t('stage.lab.helps', { list: l.missingTowers.slice(0, 3).map((id) => nameOf(id)).join(', ') }) : t('stage.lab.ready')}
                  {' '}{t('stage.lab.always')}
                </p>
                <label className="rg-lab-approach" title={t('stage.lab.approachSays')}>
                  <input type="checkbox" checked={labWay === 'approach'} onChange={(e) => setLabApproach(e.currentTarget.checked ? 'approach' : 'soft')} data-rg-lab-approach={labWay} />
                  <span>{t('stage.lab.approach')}</span>
                </label>
              </div>
            )}
            {l.method !== undefined && <p className="rg-state">{t('cogitaRegions.labPanel.method', { name: l.method })}</p>}
            {l.needs.length > 0 && <>
              <h4>{t('cogitaRegions.labPanel.needs')}</h4>
              <ul className="rg-rows">{l.needs.map((id) => towerRow(id, lookSays(id), l.missingTowers.includes(id) ? ' is-missing' : ''))}</ul>
            </>}
            {farOf('lab', l)}
            {l.uses.length > 0 && <>
              <h4>{t('cogitaRegions.labPanel.uses')}</h4>
              <ul className="rg-rows">{l.uses.map((id) => towerRow(id, lookSays(id)))}</ul>
            </>}
            {l.needs.length === 0 && l.uses.length === 0 && <p className="rg-note">{t('cogitaRegions.building.none')}</p>}
          </>
        )
      };
    }
    const l = layers.lessons.find((x) => x.id === it.id);
    if (l === undefined) return null;
    return {
      key: `lesson:${l.id}`, panel: 'lesson', attrs: { 'data-rg-item': l.id }, title: t('cogitaRegions.building.lesson', { name: l.name }), close,
      body: (
        <>
          <p className="rg-note">{t('cogitaRegions.lessonPanel.note')}</p>
          <h4>{t('cogitaRegions.lessonPanel.items')}</h4>
          <ol className="rg-parts">
            {l.items.map((x) => <li key={x.id}>{x.towers.length === 0 ? x.label : t('cogitaRegions.lessonPanel.item', { label: x.label, towers: list(x.towers) })}</li>)}
          </ol>
        </>
      )
    };
  };

  /** The house's buttons: the learner's (roads, repeat, the tour), and the tour for everybody (also without an account or a link). */
  const houseButtons = (): readonly { readonly key: string; readonly label: string; readonly line?: boolean; readonly small?: boolean; readonly title?: string; readonly onClick: () => void }[] => {
    const own = p.canLearn ? towerButtons(HOME) : [];
    return own.some((b) => b.key === 'tour') ? own : [...own, { key: 'tour', label: t('cogitaWorld.tour.start'), line: true, onClick: () => tourStep(0) }];
  };

  /** A region: its name and badge, Trenuj / Atakuj at rest; the badge in words, the routes, the items and the sub-regions when pulled up. */
  const regionSpec = (r: RgRegion): SheetSpec => {
    const pr = progressOf(r);
    const items = regionItems(r);
    const routes = regionRoutes(r);
    const name = regionName(r);
    const words = regionWords(r);
    return {
      key: `region:${r.key}`, panel: 'region', attrs: { 'data-rg-region-panel': r.key }, title: name, close: () => setRegionPanel(false),
      ...(canPlay ? {} : { badge: <span className="rg-badge" data-rg-badge-pct={pr.total === 0 ? 0 : Math.round((pr.done / pr.total) * 100)}>{t('cogitaRegions.region.pct', { pct: pr.total === 0 ? 0 : Math.round((pr.done / pr.total) * 100) })}</span> }),

      body: (
        <>
          {/* Round 5: the badge in words, with one suggested action (the hover shows one line only). */}
          <div className="rg-words" data-rg-badge-card={r.key} data-rg-badge-shares={badgeOf({ island, layers, look: lookOf, conquered, stageSet }, r.key).shares.join(',')}>
            {words.lines.map((x, i) => <p key={i}>{x}</p>)}
            <button type="button" className="wk-btn" onClick={words.action.run} data-rg-badge-action={words.action.key}>{words.action.text}</button>
          </div>
          <p className="rg-state" data-rg-done={pr.done} data-rg-total={pr.total}>{t('cogitaRegions.region.conquered', { done: pr.done, total: pr.total })}</p>
          {pr.fading.length > 0 && <p className="rg-state" data-rg-fading={pr.fading.length}>{t('cogitaRegions.region.fading', { count: pr.fading.length })}</p>}
          <h4>{t('cogitaRegions.region.routes')}</h4>
          {routes.length === 0 ? <p className="rg-note">{t('cogitaRegions.region.routesNone')}</p> : (
            <ul className="rg-rows" data-rg-routes={routes.length}>
              {routes.map((s) => (
                <li key={s.id} className={today === s.id ? 'is-today' : ''}>
                  <button type="button" className="rg-row" onClick={() => openItem({ kind: 'story', id: s.id })} data-rg-route={s.id} data-rg-route-kind={lessonIds.has(s.id) ? 'lesson' : 'episode'}>
                    {`${routeTitle(s)}${today === s.id ? ` · ${t('cogitaRegions.region.today')}` : ''}`}
                  </button>
                  {p.teacher === true && (
                    <button type="button" className={`wk-btn is-small${today === s.id ? '' : ' wk-btn-line'}`} aria-pressed={today === s.id} onClick={() => setToday((x) => (x === s.id ? null : s.id))} data-rg-today={s.id}>
                      {t(today === s.id ? 'cogitaRegions.region.todayOff' : 'cogitaRegions.region.todayOn')}
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
          {(() => {
            /* 2026-12-19 (map round 3): what stands at the region's hub — labs, stories, lessons, its intro. */
            const hb = island.hubs.get(r.key);
            if (hb === undefined || hb.slots.length === 0) return null;
            return <>
              <h4>{t('cogitaRegions.region.hub')}</h4>
              <ul className="rg-rows" data-rg-hub-things={hb.slots.length}>
                {hb.slots.map((sl) => (
                  <li key={sl.id}>
                    {sl.kind === 'intro' ? <span className="rg-note">{t('cogitaRegions.region.hubIntro', { name: itemName(sl.id) })}</span>
                      : <button type="button" className="rg-row" onClick={() => buildingTap.current(sl.id)} data-rg-hub-thing={sl.id}>{t(`cogitaRegions.region.hubKind.${lessonIds.has(sl.id) ? 'lesson' : sl.kind}`, { name: itemName(sl.id) })}</button>}
                  </li>
                ))}
              </ul>
            </>;
          })()}
          {items.length > 0 && <>
            <h4>{t('cogitaRegions.region.through')}</h4>
            {rowsOf(items, 'data-rg-region-item')}
          </>}
          {r.children.length > 0 && <>
            <h4>{t('cogitaRegions.region.subregions')}</h4>
            <ul className="rg-rows">
              {r.children.map((k) => { const c = map.nodes.get(k)!; const q = progressOf(c); return (
                <li key={k}><button type="button" className="rg-row" onClick={() => goTo(k, true)} data-rg-subregion={k}>{`${regionName(c)} · ${t('cogitaRegions.region.pct', { pct: q.total === 0 ? 0 : Math.round((q.done / q.total) * 100) })}`}</button></li>
              ); })}
            </ul>
          </>}
        </>
      )
    };
  };

  /* -- 2026-12-24 (MAP-USE-ORDER §3, §7) — THE BOX ABOVE THE THING and THE NEXT STEP ----------------------------------------------- */
  /* GUARDIANS-ORDER §4: „conquer at once" is the challenge of the tower now (where the model is there). */
  const towerBtns = (id: string): BoxBtn[] => (p.canLearn ? towerButtons(id) : []).filter((b) => !(canPlay && b.key === 'conquer')).map((b) => ({
    key: b.key, label: b.label, run: () => { b.peek?.(false); b.onClick(); },
    ...(b.line === true ? { line: true } : {}), ...(b.title === undefined ? {} : { title: b.title }), ...(b.data === undefined ? {} : { data: b.data }), ...(b.peek === undefined ? {} : { peek: b.peek })
  }));
  /**
   * 2026-12-26 (the owner: "there should be the information, whether it is fully conquered … and the button to conquer fully — but there
   * shouldn't be these next steps and the available paths shown") — A WON TOWER'S OWN BUTTONS: repeat what is due (first, with how many),
   * conquer it fully while its star is empty, then what else the host offers at this very tower. Never a way on: the next step and the
   * roads stand at the centre, in the menu and on the map itself.
   */
  const wonBtns = (id: string): BoxBtn[] => {
    const again = repeatBtn(id);
    const at = (b: BoxBtn): number => (b.key === 'review' ? 0 : b.key === 'full' ? 1 : 2);
    /* where the arena can ask, its number is the circle's: no second entry with another one */
    const arena = canPlay && p.canLearn && cw !== null;
    const host = towerBtns(id).filter((b) => b.key !== 'tour' && !b.key.startsWith('r:') && (!arena || b.key !== 'review')).sort((a, b) => at(a) - at(b));
    return [...(again === null ? [] : [again]), ...host].map((b, i) => (i === 0 && b.key === 'full' ? { ...b, line: false } : b));
  };
  /**
   * GUARDIANS-ORDER §3, §4 — a tower's life now and the buttons of its challenge: with unconquered towers beneath it that a challenge
   * "with foundation" would add, that one stands first in the box ("only him" on the tower's page); Kennenlernen always beside it.
   */
  const towerChallenge = (id: string): { readonly life: number; readonly buttons: readonly BoxBtn[]; readonly all: readonly BoxBtn[] } | null => {
    if (!canPlay || !p.canLearn || cw === null || mst === null || mdl === null) return null;
    const below = challengeNeed(cw, mst, { kind: 'foundation', tower: id }).towers.filter((x) => x !== id).length;
    const says = challengeBox(t, challengeNeed(cw, mst, { kind: 'tower', tower: id }), 'tower', below);
    const explore = towerBtns(id).find((b) => b.key === 'explore');
    const all = says.buttons.map((b) => boxBtnOf(b,
      b.key === 'challenge' ? () => startChallenge({ kind: 'tower', tower: id }) : b.key === 'withFoundation' ? () => startChallenge({ kind: 'foundation', tower: id }) : () => { if (explore !== undefined) explore.run(); else p.play?.onTrain([id]); },
      { [`rg-${b.key === 'getToKnow' ? 'train' : b.key === 'withFoundation' ? 'foundation' : 'challenge'}`]: id }));
    /* the owner (2026-12-24): all three ways beside each other — Conquer · Lead me (only with towers beneath it to add) · Teach me */
    return { life: mdl.lifeOf(id).length, buttons: all, all };
  };
  /** Listen: a person with a lock first asks (his box above him); `asked`: he just had his answers. */
  const storyGo = (id: string, asked = false) => {
    const s = layers.stories.find((x) => x.id === id);
    if (s !== undefined && (!asked || (talkOf(s)?.outer ?? []).length > 0) && talkOf(s)?.talk === 'lock') { openStory(id); return; }
    setWalkerCard(null); enterWalker(id, true);
  };
  const labGo = (id: string) => { if (p.enterItem?.('lab', id) !== true) openItem({ kind: 'lab', id }); };
  /* 2026-12-25 (owner: "learn a whole region … all of the towers are known after that") — every unconquered tower of it (`wholeOf`). */
  const regionTrain = (key: string) => { const w = mdl?.world ?? null; const tr = w === null || mst === null ? mdl?.training(key) : wholeOf(w, mst, key); if (tr != null && tr.towers.length > 0) p.play?.onTrain(tr.towers); };
  /** A story's box: above its person when she walks on the map, else above its sign. */
  const openStory = (id: string) => {
    if (layer.wanderers?.some((w) => w.id === id) === true) {
      setTower(null); setLead(false); setPanel(null); setStartPanel(false); setRegionPanel(false); setLane(null);
      setWalkerCard({ id });
      const a = storyAt(id);
      if (a !== null) nearTo([a.x, a.y], [], 120);
    } else openItem({ kind: 'story', id });
  };
  const openStart = () => { setTower(null); setLead(false); setPanel(null); setRegionPanel(false); setLane(null); setWalkerCard(null); setStartPanel(true); };
  const waitText = (w: { readonly towers: readonly string[]; readonly parts: readonly string[]; readonly lab: string | null }): string =>
    t('cogitaRegions.box.endingWaits', { list: [...w.towers.map(short), ...w.parts.map(playName), ...(w.lab === null ? [] : [itemName(w.lab)])].slice(0, LACKS_SHOWN).join(', ') });
  const stepText = (c: Chapter | undefined): string | null => {
    const s = c?.steps.find((x) => x.state === 'now');
    if (s === undefined) return c?.conquered === true ? t('cogitaRegions.box.regionDone') : null;
    return t(`cogitaRegions.step.${s.kind}`, { count: s.towers?.length ?? s.parts?.length ?? 0 });
  };
  /** The next step as the map shows it (the same words in the house, its glowing thing and the travel book). */
  const thingOfNext = (n: NextStep | null): NextThing | null => {
    if (n === null) return null;
    const key = nextKeyOf(n);
    if (key === null) return null;
    const storyName = (id: string) => layers.stories.find((x) => x.id === id)?.name ?? itemName(id);
    const listen = (id: string): BoxBtn => ({ key: 'listen', label: t('cogitaRegions.box.listen'), run: () => storyGo(id), data: { 'rg-next-go': 'listen' } });
    const enter = (id: string): BoxBtn => ({ key: 'enter', label: t('stage.lab.enter'), run: () => labGo(id), data: { 'rg-next-go': 'enter' } });
    const towerThing = (id: string, reason: string): NextThing => {
      const b = towerBtns(id).find((x) => x.key !== 'tour');
      return { key, reason, go: b === undefined ? null : { ...b, data: { ...(b.data ?? {}), 'rg-next-go': b.key } }, select: () => pickTower(id) };
    };
    switch (n.kind) {
      case 'teacher': return towerThing(n.tower, t('cogitaRegions.next.teacher', { name: short(n.tower) }));
      case 'resume':
        /* A story that is the goal comes first also when it is not begun (`nextStepInput.ts`). */
        if (n.what === 'story') return { key, reason: t((layers.stories.find((s) => s.id === n.id)?.progress?.partsDone ?? 0) !== 0 ? 'cogitaRegions.next.resumeStory' : 'cogitaNext.goalStory', { name: storyName(n.id) }), go: listen(n.id), select: () => openStory(n.id) };
        if (n.what === 'path') {
          const to = lines.sections.get(n.id)?.to;
          return {
            key, reason: to !== undefined && world.places.has(to) ? t('cogitaNext.path', { name: short(to) }) : t('cogitaNext.pathOpen'),
            go: { key: 'travel', label: t('cogitaNext.go.path'), run: () => { setLane(null); p.act.travel(n.id); }, data: { 'rg-next-go': 'path' } }, select: () => { if (lane !== n.id) pickLane(n.id); }
          };
        }
        return { key, reason: t('cogitaRegions.next.resumeLab', { name: itemName(n.id), stage: labStageOf(n.id), of: LAB_STAGES }), go: enter(n.id), select: () => openItem({ kind: 'lab', id: n.id }) };
      case 'fading': {
        const name = playName(n.region);
        const cards = [...new Set(n.towers.flatMap((id) => { const due = dueOf(state, id); return due.length > 0 ? due : state.places.get(id)?.cards ?? []; }))].filter((k) => state.asked(k));
        /* 2026-12-26 (owner) — never answered there (a credit that faded): nothing to repeat, the tower itself is the step */
        if (cards.length === 0 && n.towers.length > 0 && !(canPlay && repeatDue(n.towers).size > 0)) return towerThing(n.towers[0]!, t('cogitaRegions.next.fading', { name, count: n.towers.length }));
        return {
          key, reason: t('cogitaRegions.next.fading', { name, count: n.towers.length }),
          /* 2026-12-27 — the arena round of these towers, by the same rule as their boxes; without the arena the cards alone */
          go: { key: 'review', label: t('cogitaRegions.badge.actReview'), run: () => { markFading(); if (!repeatHere(n.region, n.towers)) p.act.review(cards, t('cogitaRegions.region.reviewTitle', { name })); }, data: { 'rg-next-go': 'review' } },
          select: () => { markFading(); if (map.nodes.has(n.region)) goTo(n.region, true); }
        };
      }
      case 'choose': return { key, reason: t('cogitaRegions.next.choose'), go: null, select: openStart };
      default: {
        const st = n.step;
        /* 2026-12-26 — the thing itself is still closed: the tower that opens it, or the region where one sees what it waits for (`learnNext/nextWords.ts` says the same). */
        const thingName = (id: string) => (layers.stories.some((x) => x.id === id) ? storyName(id) : itemName(id));
        if (n.waits !== undefined) return { key, reason: t('cogitaNext.waits', { thing: thingName(n.waits) }), go: null, select: () => (map.nodes.has(n.region) ? goTo(n.region, true) : openStart()) };
        if (n.opens !== undefined && n.tower !== undefined) return towerThing(n.tower, t('cogitaNext.opens', { thing: thingName(n.opens), name: short(n.tower) }));
        if (st.kind === 'towers') {
          if (n.tower !== undefined && mdl?.world != null && mst !== null && mdl.world.towers.has(n.tower) && !needsMet(mdl.world, mst, n.tower)) return towerThing(n.tower, t('cogitaNext.waits', { thing: short(n.tower) }));
          if (n.tower !== undefined) return towerThing(n.tower, t('cogitaRegions.next.towers', { region: playName(n.region), name: short(n.tower) }));
          return { key, reason: t('cogitaRegions.next.towersRegion', { name: playName(n.region) }), go: canPlay && p.canLearn ? { key: 'getToKnow', label: t('cogitaChallenge.box.getToKnow'), run: () => regionTrain(n.region) } : null, select: () => (map.nodes.has(n.region) ? goTo(n.region, true) : openStart()) };
        }
        if (st.kind === 'lab' && st.lab !== undefined) { const lab = st.lab; return { key, reason: t('cogitaRegions.next.lab', { name: itemName(lab), stage: labStageOf(lab), of: LAB_STAGES }), go: enter(lab), select: () => openItem({ kind: 'lab', id: lab }) }; }
        if (st.story !== undefined) { const sid = st.story; return { key, reason: t(st.kind === 'answer' ? 'cogitaRegions.next.answer' : 'cogitaRegions.next.question', { name: storyName(sid) }), go: listen(sid), select: () => openStory(sid) }; }
        return { key, reason: t('cogitaRegions.next.towersRegion', { name: playName(n.region) }), go: null, select: () => (map.nodes.has(n.region) ? goTo(n.region, true) : openStart()) };
      }
    }
  };
  /* 2026-12-25 — a saved way's next thing: a tap on the invitation shows the way in its strip (never by itself: no `auto`). */
  const nt: NextThing | null = wayFirst !== null
    ? { key: wayFirst.key, reason: wayFirst.reason, go: { key: 'way', label: wayFirst.label, run: wayFirst.go, data: { 'rg-next-go': 'way' } }, select: wayFirst.open, auto: false }
    : thingOfNext(next);
  const isNext = (key: string) => nt !== null && nextKey !== null && nt.key === key;
  const reasonLine = (key: string): string | null => (isNext(key) && nt !== null ? nt.reason : null);
  const nextGo = (key: string): BoxBtn[] => (isNext(key) && nt?.go != null ? [nt.go] : []);
  /** The first existing step of a region (the house's „Begin" and its choice). */
  const beginRegion = (k: string) => {
    /* 2026-12-26 — the same rule as the world's next step (`chapterStepOf`): never a story or a laboratory that is still closed. */
    const step = nextIn === null ? null : chapterStepOf(nextIn, k);
    if (step === null) { if (map.nodes.has(k)) goTo(k, true); return; }
    const th = thingOfNext(step);
    setStartPanel(false);
    if (th?.go != null) th.go.run(); else th?.select();
  };
  /** How many regions build on this one (their towers need its towers) — "a way" of a conquest. */
  const wayCount = (key: string): number => {
    const inside = new Set(key === ROOT ? [] : map.nodes.get(key)?.towers ?? []);
    if (inside.size === 0) return 0;
    let n = 0;
    for (const r of map.nodes.values()) if (r.children.length === 0 && r.key !== key && !pathTo(map, r.key).includes(key) && r.towers.some((id) => needsOf(id).some((x) => inside.has(x)))) n += 1;
    return n;
  };
  const pointAnchor = (s: { readonly x: number; readonly y: number }): BoxAnchor => ({ kind: 'point', x: s.x, y: s.y });
  const regionAnchor = (key: string): BoxAnchor => (key === ROOT || !map.nodes.has(key) ? { kind: 'home' } : pointAnchor(hubSpot(key)));
  /** A story's box (its person when she walks, else its sign). */
  const storyBox = (id: string, person: boolean): BoxSpec | null => {
    const s = layers.stories.find((x) => x.id === id);
    if (s === undefined) return null;
    const key = `story:${id}`;
    const route = layer.wanderers?.find((w) => w.id === id);
    const a = island.anchors.get(id);
    const xy: readonly [number, number] = a === undefined ? island.home : [a.x, a.y];
    const ending = endingWaitsOf(id);
    /* GUARDIANS-ORDER §7 — he speaks himself: with a lock his `before` and his questions (only what is not known), else his story. */
    const tk = talkOf(s);
    const ep = data.episodeIns.get(id);
    const says = tk === null ? null : personBox(t, { name: s.name, before: ep?.before ?? null, welcome: ep?.welcome ?? null, asks: tk.asks, elsewhere: (tk.outer ?? []).length > 0 });
    const lock = says !== null && says.talk === 'lock' && tk !== null;
    /* 2026-12-25 (owner) — not open yet: what opens it (his needed towers not conquered; by the map's rule its required ones). */
    const shut = closedNow?.has(id) === true;
    const opens = !shut ? [] : lock ? (storyNeeds(s)?.towers ?? []).filter((x) => !conquered(x)) : s.missing;
    const teachBtn: readonly BoxBtn[] = p.teachStory === undefined || lessonIds.has(id) ? [] : [{ key: 'teach', label: t('cogitaFollow.teach'), run: () => p.teachStory?.(id), data: { 'rg-teach': id } }];
    /*
      2026-12-27 (the owner: "two things. The first, highlighted: learn, to get all the infos. The second: answer n questions to get it") —
      what is not available yet offers these two; what it waits for stands on its page (⋯ at the top, as everywhere).
    */
    const lack = lock || !shut || !p.canLearn || p.play == null ? [] : opens;
    const learnBtn: readonly BoxBtn[] = lack.length === 0 ? [] : [{ key: 'getToKnow', label: t('cogitaChallenge.person.learnAll'), run: () => p.play?.onTrain(lack), data: { 'rg-talk-getToKnow': id } }];
    const listenBtn: BoxBtn = { key: 'listen', label: t('cogitaChallenge.person.listen'), run: () => storyGo(id), data: { 'rg-walker-open': '' }, ...(teachBtn.length + learnBtn.length === 0 ? {} : { line: true }) };
    return {
      key, kind: person ? 'person' : 'story', anchor: route !== undefined ? { kind: 'walker', id, x: xy[0], y: xy[1] } : pointAnchor({ x: xy[0], y: xy[1] }), title: s.name,
      line: lock ? says.line : reasonLine(key) ?? (s.question !== undefined && s.question !== s.name ? s.question : null),
      extra: shut ? (lock || opens.length > 0 ? farOf('story', s) : closedPart('story', id, [], 0, farOf('story', s))) : ending === null || lock ? null : <p className="wk-above-line rg-box-note" data-rg-story-ending="">{waitText(ending)}</p>,
      buttons: [...teachBtn, ...(lock && tk !== null ? says.buttons.map((b) => boxBtnOf(b, b.key === 'answer' ? () => { setWalkerCard(null); setPanel(null); setTalk({ id, asks: tk.asks }); } : () => learnAsks(tk.asks), { [`rg-talk-${b.key}`]: id }))
        : [...learnBtn, learnBtn.length === 0 && isNext(key) && nt?.go != null ? nt.go : listenBtn])],
      more: itemSpec({ kind: 'story', id }), attrs: { 'data-rg-walker': id, 'data-rg-talk': tk?.talk ?? 'open', ...(lock && tk !== null ? { 'data-rg-talk-asks': tk.asks.length } : {}) },
      close: () => { setWalkerCard(null); setPanel(null); }
    };
  };
  const boxNow = (): BoxSpec | null => {
    if (p.intercept != null || covering) return null;
    /* §6 — a region conquered: the three things it brings, once, above its centre. */
    if (conquest !== null) {
      const c = chapters?.get(conquest);
      const name = playName(conquest);
      const workshops = (c?.labs ?? []).filter((id) => labStageOf(id) >= LAB_STAGES);
      const ways = wayCount(conquest);
      const won = [
        ...(c?.story === undefined ? [] : [{ key: 'answer', text: t('cogitaRegions.box.wonAnswer', { name: itemName(c.story) }) }]),
        ...workshops.map((id) => ({ key: `workshop:${id}`, text: t('cogitaRegions.box.wonWorkshop', { name: itemName(id) }) })),
        ...(ways > 0 ? [{ key: 'way', text: t('cogitaRegions.box.wonWay', { count: ways }) }] : [])
      ];
      const wonList = won.length === 0 ? null : <ul className="rg-box-list" data-rg-conquest={conquest}>{won.map((x) => (
          <li key={x.key} data-rg-won={x.key.split(':')[0]}>{x.text}</li>
        ))}</ul>;
      return {
        key: `conquest:${conquest}`, kind: 'conquest', anchor: regionAnchor(conquest), title: t('cogitaRegions.box.conquered', { name }),
        line: c?.question === undefined ? null : t('cogitaRegions.box.answerOf', { question: c.question }),
        extra: wonList,
        buttons: [{ key: 'next', label: t('cogitaRegions.box.nextStep'), run: () => { setConquest(null); openNextRef.current(); } }],
        attrs: { 'data-rg-conquered': conquest }, close: () => setConquest(null)
      };
    }
    /* §5 — a path of the chosen tower: where it leads; „Go". */
    if (lane !== null) {
      const sc = lines.sections.get(lane);
      if (sc !== undefined) {
        const from = endTower(lines, sc.from), to = endTower(lines, sc.to);
        const a = island.pos.get(from) ?? island.home, b = island.pos.get(to) ?? island.home;
        return {
          key: `section:${lane}`, kind: 'path', anchor: { kind: 'lane', id: lane, x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2 }, title: lines.lines.get(sc.line)?.name ?? nameOf(sc.line),
          line: world.places.has(to) ? t('cogitaRegions.box.pathTo', { name: short(to) }) : t('cogitaRegions.box.pathStart'),
          /* 2026-12-26 (owner: "the paths between towers should have the possibility to return to the moment where something was paused") */
          buttons: !p.canLearn ? [] : p.pathPaused?.(lane) === true ? [
            { key: 'go', label: t('cogitaRegions.box.resume'), run: () => { setLane(null); p.act.travel(lane); }, data: { 'rg-path-go': lane, 'rg-path-resume': '' } },
            { key: 'start', label: t('cogitaRegions.box.fromStart'), line: true, run: () => { setLane(null); p.act.travel(lane, 'start'); }, data: { 'rg-path-start': lane } }
          ] : [{ key: 'go', label: t('cogitaRegions.box.go'), run: () => { setLane(null); p.act.travel(lane); }, data: { 'rg-path-go': lane } }],
          attrs: { 'data-rg-path': lane }, close: () => setLane(null)
        };
      }
    }
    if (tower !== null && station !== null) {
      const key = `place:${tower}`;
      const look = lookOf(tower);
      const done = conquered(tower);
      const ch = done ? null : towerChallenge(tower);
      /*
        2026-12-25 (the owner) — THE BOX IS THE NAME AND THE WAYS: the whole name (two lines if it must), no line under it. How many
        questions are missing, what comes first and the rest stand on the tower's page — "⋯" grows this box into it.
      */
      return {
        key, kind: 'tower', anchor: { kind: 'tower', id: tower }, title: nameOf(tower), mark: <span className="rg-badge" data-rg-look={look} aria-hidden="true" />,
        line: null,
        /* 2026-12-26 — a won tower says its knowledge circle in numbers, which levels it holds (its pie stands on its top) and whether it is
           fully won; its buttons are its own (`wonBtns`): no next step and no road here. */
        extra: done ? knowSays(tower) : farOfTower(tower, true),
        /* 2026-12-27 (owner) — one under the other: Teach me (the path that explains it, the filled one), in a cascade, only this tower */
        ...(ch === null ? {} : { rows: true as const }),
        buttons: ch !== null ? tilesOf(ch.buttons, false) : done ? wonBtns(tower).slice(0, 2)
          : [...nextGo(key), ...towerBtns(tower)].filter((b, i, all) => b.key !== 'tour' && all.findIndex((x) => x.key === b.key) === i).slice(0, 2),
        after: ch !== null ? repeatRow('tower', tower, [tower]) : null,
        more: stationSpec(tower, station), attrs: { 'data-rg-box-tower': tower, ...(ch === null ? {} : { 'data-rg-missing': ch.life }) }, close: () => { setTower(null); setLead(false); }
      };
    }
    if (panel !== null) {
      if (panel.kind === 'story') return storyBox(panel.id, false);
      const a = island.anchors.get(panel.id);
      const xy: readonly [number, number] = a === undefined ? island.home : [a.x, a.y];
      if (panel.kind === 'lab') {
        const l = layers.labs.find((x) => x.id === panel.id);
        if (l === undefined) return null;
        const key = `lab:${l.id}`, stage = labStageOf(l.id), level = p.labLevels?.get(l.id) ?? 0;
        const own = stage >= LAB_STAGES ? t('cogitaRegions.box.workshop') : stage === 0 && l.missingTowers.length > 0 ? t('stage.lab.helps', { list: l.missingTowers.slice(0, 2).map(short).join(', ') }) : t('cogitaRegions.box.labStage', { n: stage, of: LAB_STAGES });
        /* 2026-12-25 (owner) — not open yet: closed for now and the towers that open it; going in stays possible (STAGE L9), quieter. */
        const shut = closedNow?.has(l.id) === true;
        return {
          key, kind: 'lab', anchor: { kind: 'lab', id: l.id, x: xy[0], y: xy[1] }, title: l.name, line: stage >= LAB_STAGES ? own : reasonLine(key) ?? (shut ? null : own),
          /* 2026-12-26 (owner) — a finished laboratory is recognised at once: the same ✓ as on the map */
          ...(stage >= LAB_STAGES ? { mark: <span className="rg-box-done" aria-hidden="true" data-rg-lab-done="">✓</span> } : {}),
          ...(shut ? { extra: closedPart('lab', l.id, l.missingTowers, Math.min(l.missing, l.missingTowers.length), farOf('lab', l)) } : stage >= LAB_STAGES && level > 0 ? {
            extra: <p className="wk-above-line rg-box-note" data-rg-lab-level={level}>{t('bench.level.lab')} <LevelMark level={level} label={t(`bench.level.l${level}`)} shown /></p>
          } : {}),
          buttons: p.enterItem === undefined ? [] : [{ key: 'enter', label: t('stage.lab.enter'), run: () => labGo(l.id), data: { 'rg-lab-enter': l.id }, ...(shut ? { line: true } : {}) }],
          more: itemSpec(panel), attrs: { 'data-rg-lab-box': l.id }, close: () => setPanel(null)
        };
      }
      const ls = layers.lessons.find((x) => x.id === panel.id);
      if (ls === undefined) return null;
      const self = p.routeLink?.('self', ls.id, true) ?? null;
      return {
        key: `lesson:${ls.id}`, kind: 'lesson', anchor: pointAnchor({ x: xy[0], y: xy[1] }), title: ls.name, line: null,
        buttons: p.enterItem === undefined && self === null ? [] : [{ key: 'play', label: t('cogitaRegions.route.play'), run: () => { if (p.enterItem?.('lesson', ls.id) !== true && self !== null) window.location.hash = self.slice(1); }, data: { 'rg-play': ls.id } }],
        more: itemSpec(panel), attrs: { 'data-rg-lesson-box': ls.id }, close: () => setPanel(null)
      };
    }
    if (walkerCard !== null) return storyBox(walkerCard.id, true);
    if (startPanel) return houseBox();
    if (regionPanel && node !== null) {
      const key = `region:${node.key}`;
      const c = chapters?.get(node.key);
      /* GUARDIANS-ORDER §4 — before the start the box says honestly how much is still new; „Kennenlernen" always beside it. */
      const target: ChallengeTarget = { kind: 'region', region: node.key };
      const says = canPlay && p.canLearn && cw !== null && mst !== null ? challengeBox(t, challengeNeed(cw, mst, target), 'region') : null;
      const repeatEl = repeatRow('region', node.key, node.towers);
      return {
        key, kind: 'region', anchor: regionAnchor(node.key), title: regionName(node), line: reasonLine(key) ?? c?.question ?? stepText(c),
        /* 2026-12-25 (owner: "this whole text should be erased") — no honest line and no "foundations missing" line any more: the buttons say it. */
        extra: null,
        after: <>{repeatEl}{goalRow(node.key)}</>,
        /* §3 + GUARDIANS §4: Herausfordern · Kennenlernen · More. */
        buttons: says === null ? [] : tilesOf(says.buttons.map((b) => boxBtnOf(b, b.key === 'getToKnow' ? () => regionTrain(node.key) : () => startChallenge(target), { [`rg-${b.key === 'getToKnow' ? 'train' : 'challenge'}`]: node.key })), true),
        more: regionSpec(node), attrs: { 'data-rg-region-box': node.key }, close: () => setRegionPanel(false)
      };
    }
    return null;
  };
  /*
    §7 — 2026-12-25 (the owner: "clicking on the home base, there should be a short information with 3 possibilities. So without a text
    at the top … If there's something to learn, then propose what to learn. If there's something to hear, then click on it to hear it.
    Or if there is something to a laboratory … the home is selecting on his own what to do") — THE HOUSE IS AT MOST THREE CHOICES, in
    this order: LEARN (the house's own pick of the first path or tower to conquer: the best saved way's next step; else the map's next
    step while it is learning — a teacher's tower, the repetition of a fading region, a chapter's tower or its whole region; else the
    first tower ready), LISTEN (the first story to hear now), LABORATORY (the first open one). A kind with nothing to offer is left out;
    the one the map's next step is about is filled. One tap leads there (the camera glides, W1) and starts it as "Continue" did. The
    saved ways and the house's own rows stand in the travel book; the repetition in every region's and tower's box.
    2026-12-27 (the owner: "pressing Start offers Powtórka directly, as a top-level choice") — while something is due anywhere in the world, the
    repetition stands beside them as its own choice (`homeRepeat`: one round of everything due, the most urgent first); Learn then
    offers something to learn, never a fading region's repetition.
    2026-12-26 (the owner: "it is enough to show the two things … Maybe there should be a button at the top where expanded, and then I
    can see what are the possible things to hear … to learn, or the laboratories that are available … And here should be also the
    repetition") — THE HOUSE SHOWS TWO: Learn and Listen (the laboratory only where one of them has nothing). The button at its top
    unfolds everything possible now in four groups; an empty group is left out. Their order (the owner, 08:55): to learn, to hear,
    laboratories, repetition.
  */
  type HomeKind = 'learn' | 'listen' | 'lab' | 'repeat';
  type HomeGroup = { readonly key: 'learn' | 'listen' | 'labs' | 'repeat'; readonly rows: readonly BoxBtn[] };
  /* 2026-12-25 (the owner: "three parts, one under the other") — rows with their full text: no native tooltip over the box. */
  const homeTile = (kind: HomeKind, word: string, name: string, to: string, says: string, run: () => void): BoxBtn => ({
    key: `home-${kind}`, label: t(`cogitaRegions.home.${word}`), sub: name, icon: kind,
    run: () => { setStartPanel(false); run(); }, data: { 'rg-home-choice': kind, 'rg-home-to': to, 'rg-home-says': says, ...(kind === 'learn' ? { 'rg-house-go': to } : {}) }
  });
  const glideToKey = (key: string) => { const sp = spotOfKey(key); if (sp !== null) nearTo([sp.x, sp.y], [], 150); };
  const nextGoes = () => { if (nt === null) return; if (nt.go !== null) nt.go.run(); else nt.select(); };
  /** The first tower ready to conquer (foundation first: depth, then the world's order) and its first way (as its box offers it). */
  const firstReady = (): string | null => {
    const mw = mdl?.world;
    if (readySet === null || mw == null) return null;
    const order = mw.order;
    return [...readySet].filter((id) => map.towers.has(id)).sort((a, b) => (mw.towers.get(a)?.depth ?? 0) - (mw.towers.get(b)?.depth ?? 0) || order.indexOf(a) - order.indexOf(b))[0] ?? null;
  };
  const towerGo = (id: string) => { const b = towerBtns(id).find((x) => x.key !== 'tour'); if (b !== undefined) b.run(); else pickTower(id); };
  /** Everything due in the whole world as one round: how many questions it asks, of how many due; null: nothing is due. */
  const homeDue = (): { readonly due: ReadonlyMap<string, readonly string[]>; readonly n: number; readonly all: number } | null => {
    if (!canPlay || !p.canLearn || cw === null) return null;
    const whole = repeatDue(mdl?.world?.order ?? []), due = roundOf(whole);
    const n = due.size === 0 ? 0 : repeatCount(cw, due);
    return n === 0 ? null : { due, n, all: due === whole ? n : repeatCount(cw, whole) };
  };
  const homeRepeat = (): BoxBtn | null => {
    const d = homeDue();
    if (d === null) return null;
    const b = homeTile('repeat', 'review', d.all > d.n ? t('cogitaChallenge.repeat.countOf', { n: d.n, count: d.all }) : t('cogitaChallenge.repeat.count', { count: d.n }), 'repeat', 'repeat',
      () => { markFading(); startChallenge({ kind: 'repeat', at: 'home', key: ROOT, due: d.due }); });
    return { ...b, data: { ...b.data, 'rg-repeat': 'home', 'rg-repeat-count': String(d.n), 'rg-repeat-all': String(d.all) } };
  };
  const homeLearn = (whole = false): BoxBtn | null => {
    if (wayFirst !== null) {
      /* 2026-12-25 (the owner: "accept this way … and after that, it's available") — an accepted way leads Learn: its goal.
         2026-12-27 (the owner: "only the aim …, not the whole road up to the aim") — nothing of the steps before it. */
      const w = wayFirst;
      return homeTile('learn', 'learn', w.target !== undefined && world.places.has(w.target) ? short(w.target) : '', w.key, 'way', () => { glideToKey(w.key); w.go(); });
    }
    const n = next;
    if (n !== null && nt !== null) {
      if (n.kind === 'teacher') return homeTile('learn', 'learn', short(n.tower), `place:${n.tower}`, 'teacher', () => { glideToKey(`place:${n.tower}`); nextGoes(); });
      /* `whole`: the repetition of everything due stands beside it as its own choice */
      if (!whole && n.kind === 'fading' && nt.go?.key === 'review') {
        const due = repeatDue(n.towers), name = playName(n.region) || t('cogitaRegions.book.world');
        if (canPlay && cw !== null && due.size > 0) return homeTile('learn', 'repeat', name, `region:${n.region}`, 'repeat', () => { markFading(); startChallenge({ kind: 'repeat', at: n.region === ROOT ? 'home' : 'region', key: n.region, due: n.region === ROOT ? roundOf(due) : due }); });
        return homeTile('learn', 'repeat', name, `region:${n.region}`, 'review', nextGoes);
      }
      if (n.kind === 'resume' && n.what === 'path') {
        const to = lines.sections.get(n.id)?.to;
        return homeTile('learn', 'learn', to !== undefined && world.places.has(to) ? short(to) : t('cogitaNext.go.path'), `section:${n.id}`, 'path', nextGoes);
      }
      if (n.kind === 'choose') {
        const k = n.regions[0];
        const now = k === undefined ? undefined : chapters?.get(k)?.steps.find((x) => x.state === 'now');
        if (k !== undefined && now?.kind === 'towers') return homeTile('learn', 'learn', playName(k), `region:${k}`, 'region', () => { glideToKey(`region:${k}`); beginRegion(k); });
      }
      if (n.kind === 'chapter' && n.step.kind === 'towers') {
        const to = n.tower !== undefined ? `place:${n.tower}` : `region:${n.region}`;
        return homeTile('learn', 'learn', n.tower !== undefined ? short(n.tower) : playName(n.region), to, n.tower !== undefined ? 'tower' : 'region', () => { glideToKey(to); nextGoes(); });
      }
    }
    const id = firstReady();
    return id === null ? null : homeTile('learn', 'learn', short(id), `place:${id}`, 'ready', () => { glideToKey(`place:${id}`); towerGo(id); });
  };
  const homeListen = (allDone: boolean): BoxBtn | null => {
    const n = next;
    let id: string | null = n?.kind === 'resume' && n.what === 'story' ? n.id : n?.kind === 'chapter' && n.step.kind !== 'towers' && n.step.kind !== 'lab' && n.step.story !== undefined ? n.step.story : null;
    /* to hear now: not finished, not closed, nobody asking first, and (begun) not waiting for its ending */
    const open = (s: StoryLayer) => s.progress?.done !== true && closedNow?.has(s.id) !== true && talkOf(s)?.talk !== 'lock' && !(storyBegun(s) && endingWaitsOf(s.id) !== null);
    if (id === null) id = (layers.stories.find((s) => storyBegun(s) && open(s)) ?? layers.stories.find(open))?.id ?? null;
    if (id !== null) { const sid = id; return homeTile('listen', 'listen', layers.stories.find((x) => x.id === sid)?.name ?? itemName(sid), `story:${sid}`, 'story', () => storyGo(sid)); }
    const again = allDone ? layers.stories.find((s) => s.progress?.done === true) : undefined;
    return again === undefined ? null : homeTile('listen', 'again', again.name, `story:${again.id}`, 'again', () => storyGo(again.id));
  };
  const homeLab = (allDone: boolean): BoxBtn | null => {
    const n = next;
    let id: string | null = n?.kind === 'resume' && n.what === 'lab' ? n.id : n?.kind === 'chapter' && n.step.kind === 'lab' && n.step.lab !== undefined ? n.step.lab : null;
    const open = (l: { readonly id: string }) => closedNow?.has(l.id) !== true && labStageOf(l.id) < LAB_STAGES;
    if (id === null) id = (layers.labs.find((l) => labStageOf(l.id) > 0 && open(l)) ?? layers.labs.find(open))?.id ?? null;
    if (id !== null) { const lid = id; return homeTile('lab', 'lab', layers.labs.find((x) => x.id === lid)?.name ?? itemName(lid), `lab:${lid}`, 'lab', () => labGo(lid)); }
    const ws = allDone ? layers.labs.find((l) => labStageOf(l.id) >= LAB_STAGES) : undefined;
    return ws === undefined ? null : homeTile('lab', 'workshop', ws.name, `lab:${ws.id}`, 'workshop', () => labGo(ws.id));
  };
  /** The kind the map's next step is about (its tile is the filled one). */
  const homePick = (): HomeKind | null => {
    const n = next;
    if (wayFirst !== null || n === null) return wayFirst !== null ? 'learn' : null;
    if (n.kind === 'resume') return n.what === 'story' ? 'listen' : n.what === 'path' ? 'learn' : 'lab';
    if (n.kind === 'chapter') return n.step.kind === 'towers' ? 'learn' : n.step.kind === 'lab' ? 'lab' : 'listen';
    return n.kind === 'fading' && homeDue() !== null ? 'repeat' : 'learn';
  };
  /** Up to two more accepted ways, as rows under Learn (their goal). */
  const homeWays = (): BoxBtn[] => (p.canLearn ? p.ways?.others ?? [] : []).filter((o) => o.target !== wayFirst?.target && world.places.has(o.target)).slice(0, 2).map((o) => ({
    key: `home-way:${o.target}`, label: t('cogitaRegions.home.wayOther', { target: short(o.target) }), icon: 'learn', line: true,
    run: () => { setStartPanel(false); glideToKey(o.key); o.go(); }, data: { 'rg-home-sub': o.target, 'rg-home-to': o.key }
  }));
  const allDoneNow = (): boolean => nextKnown && next === null && wayFirst === null;
  const homeChoices = (): BoxBtn[] => {
    const allDone = allDoneNow();
    const again = homeRepeat();
    const two = [allDone ? null : homeLearn(again !== null), homeListen(allDone)].filter((b): b is BoxBtn => b !== null);
    const lab = two.length < 2 ? homeLab(allDone) : null;
    const list = [...two, ...(lab === null ? [] : [lab]), ...(again === null ? [] : [again])];
    const pick = homePick();
    const main = list.find((b) => b.key === `home-${pick ?? ''}`)?.key ?? list[0]?.key;
    return list.map((b) => (b.key === main ? b : { ...b, line: true }));
  };
  /** Everything possible now, in groups (the unfolded house); a row says its name, below it what it is or how far one is. */
  const homeAll = (): readonly HomeGroup[] => {
    const allDone = allDoneNow();
    const row = (b: BoxBtn, label: string, sub?: string): BoxBtn => ({ ...b, key: `all:${b.data?.['rg-home-to'] ?? b.key}`, label, line: true, ...(sub === undefined ? { sub: undefined } : { sub }), data: { ...(b.data ?? {}), 'rg-home-row': b.icon ?? '' } });
    const openStory = (s: StoryLayer) => s.progress?.done !== true && closedNow?.has(s.id) !== true && talkOf(s)?.talk !== 'lock' && !(storyBegun(s) && endingWaitsOf(s.id) !== null);
    const fresh = layers.stories.filter(openStory);
    const listen = [...fresh.filter(storyBegun), ...fresh.filter((s) => !storyBegun(s)), ...(fresh.length === 0 ? layers.stories.filter((s) => s.progress?.done === true) : [])]
      .map((s) => row(homeTile('listen', 'listen', s.name, `story:${s.id}`, 'story', () => storyGo(s.id)), s.name, storyBegun(s) && openStory(s) ? t('cogitaRegions.box.resume') : fresh.length === 0 ? t('cogitaRegions.home.again') : undefined));
    const again = homeRepeat();
    const first = allDone ? null : homeLearn(again !== null);
    const repeats = first?.label === t('cogitaRegions.home.repeat');
    const mw = mdl?.world, order = mw?.order ?? [];
    const ready = readySet === null || mw == null ? [] : [...readySet].filter((id) => map.towers.has(id)).sort((a, b) => (mw.towers.get(a)?.depth ?? 0) - (mw.towers.get(b)?.depth ?? 0) || order.indexOf(a) - order.indexOf(b));
    const taken = new Set([first?.data?.['rg-home-to'] ?? '', wayFirst?.target === undefined ? '' : `place:${wayFirst.target}`]);
    const learn = [
      ...(first === null || repeats ? [] : [row(first, first.sub ?? first.label, t('cogitaRegions.box.nextStep'))]),
      ...homeWays().map((b) => row(b, b.label, b.sub)),
      ...ready.filter((id) => !taken.has(`place:${id}`)).map((id) => row(homeTile('learn', 'learn', short(id), `place:${id}`, 'ready', () => { glideToKey(`place:${id}`); towerGo(id); }), short(id)))
    ];
    /* 2026-12-26 (the owner: the arena at every size, "whole world"; it replaces the placement test) — the last row of "to learn" that shows
       at once (never behind "more"): the challenge of the whole world, as long as a tower's guardian would come. */
    if (canPlay && p.canLearn && mst !== null && order.some((id) => mst.towers.get(id)?.conquered === false)) {
      learn.splice(HOME_SHOWN - 1, 0, row({ key: 'home-world', label: '', icon: 'conquer', run: () => { setStartPanel(false); startChallenge({ kind: 'region', region: ROOT }); }, data: { 'rg-home-to': 'world', 'rg-challenge': ROOT } }, t('cogitaRegions.home.conquerWorld'), t('cogitaRegions.home.conquerWorldSub')));
    }
    const labs = layers.labs.filter((l) => closedNow?.has(l.id) !== true).sort((a, b) => Number(labStageOf(a.id) >= LAB_STAGES) - Number(labStageOf(b.id) >= LAB_STAGES))
      .map((l) => { const n = labStageOf(l.id); return row(homeTile('lab', 'lab', l.name, `lab:${l.id}`, n >= LAB_STAGES ? 'workshop' : 'lab', () => labGo(l.id)), l.name, n >= LAB_STAGES ? `✓ ${t('cogitaRegions.box.workshop')}` : t('cogitaRegions.box.labStage', { n, of: LAB_STAGES })); });
    const repeat: BoxBtn[] = again !== null ? [row(again, t('cogitaRegions.home.review'), again.sub)]
      : first !== null && repeats ? [row(first, first.sub ?? first.label)] : [];
    return ([{ key: 'learn', rows: learn }, { key: 'listen', rows: listen }, { key: 'labs', rows: labs }, { key: 'repeat', rows: repeat }] as const).filter((g) => g.rows.length > 0);
  };
  const houseBox = (): BoxSpec => {
    const begun = [...looks.values()].some((x) => x !== 'new');
    const base = {
      key: 'start', kind: 'world', anchor: { kind: 'home' } as BoxAnchor, title: p.worldName !== undefined && p.worldName !== '' ? p.worldName : t('cogitaWorld.map.start'),
      attrs: { 'data-rg-house': begun ? 'begun' : 'new' }, close: () => setStartPanel(false)
    };
    if (!p.canLearn) return { ...base, line: t('cogitaRegions.box.worldGuest'), buttons: [] };
    const tiles = homeChoices(), groups = homeAll();
    /* the button at the top: only where the two are not all there is */
    const more = groups.reduce((n, g) => n + g.rows.length, 0) > tiles.length;
    const top = !more ? {} : { rows: true as const, extra: (
      <button type="button" className="rg-row rg-home-more" aria-expanded={homeOpen} onClick={() => setHomeOpen((x) => !x)} data-rg-home-more="">
        <span>{t(homeOpen ? 'cogitaRegions.home.less' : 'cogitaRegions.home.all')}</span><Icon name={homeOpen ? 'up' : 'down'} />
      </button>
    ) };
    if (more && homeOpen) return { ...base, ...top, line: null, buttons: [], attrs: { ...base.attrs, 'data-rg-home-open': groups.length }, after: (
      <div ref={softEdges} className="rg-home-all wk-edges" onWheel={(e) => e.stopPropagation()} data-rg-home-all="">
        {groups.map((g) => (
          <section key={g.key} data-rg-home-group={g.key} aria-label={t(`cogitaRegions.home.group.${g.key}`)}>
            <h4>{t(`cogitaRegions.home.group.${g.key}`)}</h4>
            <div className="wk-above-actions rg-box-tiles">{(homeWhole.has(g.key) || g.rows.length <= HOME_SHOWN + 1 ? g.rows : g.rows.slice(0, HOME_SHOWN)).map(boxButton)}</div>
            {!homeWhole.has(g.key) && g.rows.length > HOME_SHOWN + 1 && (
              <button type="button" className="rg-row" onClick={() => setHomeWhole((s) => new Set([...s, g.key]))} data-rg-home-rest={g.rows.length - HOME_SHOWN}>{t('cogitaRegions.home.rest', { count: g.rows.length - HOME_SHOWN })}</button>
            )}
          </section>
        ))}
      </div>
    ) };
    /* nothing to choose: the one line (all done, or still loading: nothing) */
    if (tiles.length === 0) return { ...base, ...top, line: nextKnown && next === null ? t('cogitaRegions.box.allDone') : null, buttons: [] };
    return { ...base, ...top, line: null, buttons: tiles, rows: true, attrs: { ...base.attrs, 'data-rg-home-choices': tiles.length } };
  };
  const box = boxNow();
  const boxEl = useRef<HTMLDivElement | null>(null);
  const boxAnchorKey = box === null ? '' : anchorKey(box.anchor);
  /*
    2026-12-26 (the owner: "the panel should be higher. Not directly on the center, so the center is fully available to see it") — how far
    round the middle of Start, a centre or a tower the ground stays free under the box and the invitation: its rings and signs.
  */
  const clearOf = (a: BoxAnchor, key: string): BoxAnchor => {
    const hub = a.kind === 'point' && /^(region|conquest):/.test(key) ? island.hubs.get(key.slice(key.indexOf(':') + 1)) : undefined;
    const clear = a.kind === 'home' ? 24 * S * TRACE_RING : a.kind === 'tower' ? 32 * S : hub === undefined ? 0 : hubArea(hub);
    return clear > 0 && (a.kind === 'home' || a.kind === 'tower' || a.kind === 'point') ? { ...a, clear } : a;
  };
  const boxAt = useMemo((): MapBoxAt | null => (box === null ? null : { anchor: clearOf(box.anchor, box.key), el: boxEl }), [boxAnchorKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const boxKey = box?.key ?? '';
  /*
    §4 — the finger that opened a box never presses its button. 2026-12-24 (MOTION-ORDER M2: "a tap on a button works from the first
    frame") — no longer a pause for every press: only the click of the press that OPENED the box is swallowed (a click on the box
    without a press inside it since it opened); a new press works at once. After BOX_FRESH_MS everything counts again; keyboard clicks
    (detail 0) always count.
  */
  const pressedIn = useRef(true);
  useEffect(() => {
    if (boxKey === '') return undefined;
    pressedIn.current = false;
    const tm = window.setTimeout(() => { pressedIn.current = true; }, BOX_FRESH_MS);
    return () => window.clearTimeout(tm);
  }, [boxKey]);
  const boxPressIn = () => { pressedIn.current = true; };
  const boxClickIn = (e: React.MouseEvent) => { if (!pressedIn.current && e.detail !== 0) { e.preventDefault(); e.stopPropagation(); } };
  /*
    MOTION-ORDER M2 — the box grows out of the tip of its pointer (the inner `.mo-above`, keyed by the box: a new box grows anew). From one
    thing to the next the old box is gone at once: the outer element stays, and while the renderer has not yet put it over the new
    thing (its anchor changed) it is hidden — never the new words at the old place. Closing to nothing leaves a fading copy (ui/above.ts).
  */
  const lastAnchor = useRef('');
  useIsoLayoutEffect(() => {
    const el = boxEl.current;
    if (el !== null && boxKey !== '') dropLeaving();
    if (el !== null && lastAnchor.current !== '' && lastAnchor.current !== boxAnchorKey) { el.style.visibility = 'hidden'; delete el.dataset.aboveLacks; delete el.dataset.aboveStay; }
    lastAnchor.current = boxAnchorKey;
  }, [boxKey, boxAnchorKey]);
  /* The copy fades only over the open map: not when a question, a person's talk, a page or the travel book takes the stage. */
  const mayLeave = useRef(true);
  mayLeave.current = !covering && more === null && !book;
  const boxRef = useMemo(() => (el: HTMLDivElement | null) => {
    if (el === null && boxEl.current !== null && mayLeave.current) leaveAbove(boxEl.current, boxEl.current.parentElement);
    boxEl.current = el;
  }, []);
  /*
    §3 "the camera may glide once": when the camera has come to rest and the new box would stand under the circle or "?" (or above the
    stage), the picture glides down just so far that it is clear — once per box, the zoom kept. A box whose thing is off screen goes along.
    2026-12-26 — "clear" is also: above the rings of its thing (`hangOver` says what it lacks), the whole centre or tower in the picture.
  */
  useEffect(() => {
    if (boxKey === '' || p.following === true || p.hold === true) return undefined;
    let raf = 0, tries = 0, was = '', still = 0, stays = 0;
    /* From its opening until the camera has made room, the box waits whole at the picture's upper edge (`hangOver`), so that it stands still
       under the finger; then it hangs over its thing as always. */
    const el = boxEl.current;
    const free = (ms: number) => {
      window.clearTimeout(stays);
      stays = window.setTimeout(() => { if (el !== null) delete el.dataset.aboveStay; pillars.current?.placeBoxes(); }, ms);
    };
    const check = () => {
      const st = stageRef.current;
      if (el === null || el !== boxEl.current || st === null) return;
      if (pillars.current?.moving() === true && tries < 90) { tries += 1; raf = requestAnimationFrame(check); return; }
      /* 2026-12-26 — the simple map draws its last step a frame or two after its time is over: what the box lacks is read when it stands. */
      const here = `${el.dataset.aboveX},${el.dataset.aboveY},${el.dataset.aboveLacks ?? ''}`;
      still = here === was ? still + 1 : 0; was = here;
      if (still < 3 && tries < 120 && pillars.current?.camera() === null) { tries += 1; raf = requestAnimationFrame(check); return; }
      free(0);
      const s = st.getBoundingClientRect(), b = el.getBoundingClientRect();
      if (b.width < 2 || b.bottom < s.top || b.top > s.bottom) return;
      let top = s.top + 4;
      for (const c of st.querySelectorAll('.rg-ring, .rg-help, .rg-out')) { const r = c.getBoundingClientRect(); if (r.width > 0 && r.right > b.left && r.left < b.right) top = Math.max(top, r.bottom + 8); }
      const lacks = lacksOver(el), dy = Math.max(0, top - b.top, lacks);
      /* 2026-12-26 — cut off at a side (a person at the edge of a phone's picture): just so far that it is whole. */
      const dx = b.left < s.left ? s.left + 8 - b.left : b.right > s.right ? s.right - 8 - b.right : 0;
      if (dy <= 1 && dx === 0) return;
      /* The ground its thing begins at goes to the box's foot (seen from the side, a step at the top of the picture is a longer way). */
      const ground = (x: number, y: number) => pillars.current?.groundAt(x, y) ?? null;
      const fx = Math.min(s.width, Math.max(0, b.left + b.width / 2 - s.left)), fy = Math.min(s.height, Math.max(0, b.bottom - s.top - lacks));
      const mid = ground(s.width / 2, s.height / 2), from = ground(fx, fy), to = ground(fx + dx, fy + dy);
      const g = mid !== null && from !== null && to !== null ? [mid[0] + from[0] - to[0], mid[1] + from[1] - to[1]] as const : ground(s.width / 2 - dx, s.height / 2 - dy);
      if (g === null) return;
      if (lacks > 0) free(1000);
      pillars.current?.slideTo(g[0], g[1]);
    };
    if (el !== null) el.dataset.aboveStay = '';
    raf = requestAnimationFrame(() => { raf = requestAnimationFrame(check); });
    /* 2026-12-26 — what a thing needs in another world is known a moment later (`farOf`): the box grows upwards, and is looked at again;
       so it is when the map has played its beginning (`playing`: until then the camera and the people still move). A box that changes its
       size (the centre's list unfolded: "the center is fully available to see it") first stands over its thing again, then is looked at. */
    let tall = el?.offsetHeight ?? 0;
    const grows = el === null || typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => {
      const h = el.offsetHeight;
      if (h === tall) return;
      const more = h > tall + 8;
      tall = h;
      if (more) { window.clearTimeout(stays); el.dataset.aboveStay = ''; }
      pillars.current?.placeBoxes();
      if (!more) return;
      tries = 0; was = '';
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => { raf = requestAnimationFrame(check); });
    });
    if (el !== null) grows?.observe(el);
    return () => { cancelAnimationFrame(raf); grows?.disconnect(); window.clearTimeout(stays); if (el !== null) delete el.dataset.aboveStay; };
  }, [boxKey, playing]); // eslint-disable-line react-hooks/exhaustive-deps
  const moreSpec = box !== null && (more === box.key || more === '*') ? box.more ?? null : null;
  /*
    2026-12-25 (the owner) — "⋯" LETS THE BOX GROW INTO THE PAGE: the page opens out of the box's own rectangle to the whole map, and
    "back" lets it shrink into the box again, which stands there as before. Without motion it just opens and closes.
  */
  const moreEl = useRef<HTMLElement | null>(null);
  const moreFrom = useRef<DOMRect | null>(null);
  const moreShutting = useRef(false);
  const clipOf = (r: DOMRect, host: DOMRect): string =>
    `inset(${Math.max(0, r.top - host.top)}px ${Math.max(0, host.right - r.right)}px ${Math.max(0, host.bottom - r.bottom)}px ${Math.max(0, r.left - host.left)}px round 14px)`;
  const openMore = (key: string) => { moreFrom.current = boxEl.current?.getBoundingClientRect() ?? null; moreShutting.current = false; setMore(key); };
  const closeMore = () => {
    const el = moreEl.current, from = boxEl.current?.getBoundingClientRect() ?? moreFrom.current;
    if (moreShutting.current) return;
    if (el === null || from == null || from.width < 2 || motion !== 'full' || typeof el.animate !== 'function') { setMore(null); return; }
    moreShutting.current = true;
    const host = el.getBoundingClientRect();
    const run = el.animate([{ clipPath: 'inset(0px 0px 0px 0px round 0px)', opacity: 1 }, { clipPath: clipOf(from, host), opacity: 0.4 }], { duration: 240, easing: 'cubic-bezier(0.4, 0, 0.7, 0.2)', fill: 'forwards' });
    void run.finished.catch(() => undefined).then(() => { moreShutting.current = false; setMore(null); });
  };
  const moreKey = moreSpec === null ? '' : moreSpec.key;
  useLayoutEffect(() => {
    const el = moreEl.current, from = moreFrom.current;
    moreFrom.current = null;
    if (moreKey === '' || el === null || from === null || from.width < 2 || motion !== 'full' || typeof el.animate !== 'function') return;
    const host = el.getBoundingClientRect();
    el.animate([{ clipPath: clipOf(from, host), opacity: 0.4 }, { clipPath: 'inset(0px 0px 0px 0px round 0px)', opacity: 1 }], { duration: 300, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' });
    el.querySelector('.rg-page-body')?.animate([{ opacity: 0 }, { opacity: 0, offset: 0.4 }, { opacity: 1 }], { duration: 300 });
  }, [moreKey]); // eslint-disable-line react-hooks/exhaustive-deps
  /* The next thing carries the arrow while its own box is closed. */
  const anchorOfKey = (key: string): BoxAnchor | null => {
    const cut = key.indexOf(':');
    const kind = cut < 0 ? key : key.slice(0, cut), id = cut < 0 ? '' : key.slice(cut + 1);
    if (kind === 'start') return { kind: 'home' };
    if (kind === 'place') return map.towers.has(id) ? { kind: 'tower', id } : null;
    if (kind === 'region') return regionAnchor(id);
    const a = island.anchors.get(id);
    if (a === undefined) return null;
    if (kind === 'lab') return { kind: 'lab', id, x: a.x, y: a.y };
    return layer.wanderers?.some((w) => w.id === id) === true ? { kind: 'walker', id, x: a.x, y: a.y } : pointAnchor(a);
  };
  const arrowKey = nextKey !== null && box?.key !== nextKey && !book && moreSpec === null && !covering && (wp === null || wp.house === true) ? nextKey : null;
  const arrowEl = useRef<HTMLDivElement | null>(null);
  /* The names in the middle (see `nameIn`): hidden while something is chosen or covers the map; never on the thing of the arrow. */
  const nameRefs = useRef(new Map<string, { current: HTMLDivElement | null }>());
  const nameRef = (k: string): { current: HTMLDivElement | null } => { let r = nameRefs.current.get(k); if (r === undefined) { r = { current: null }; nameRefs.current.set(k, r); } return r; };
  const namesShown = !chosenHeld && !covering && !book && moreSpec === null
    ? centreNames.filter((k) => k !== arrowKey && (k.startsWith('place:') ? map.towers.has(k.slice(6)) : map.nodes.has(k.slice(7))))
    : NO_NAME_KEYS;
  const namesKey = namesShown.join(' ');
  /* 2026-12-25 (the owner: "when I have clicked a tower or a path, then the name of the path or towers should be displayed") — the step
     picked in the strip names itself at its thing while it is picked: a tower above the tower, a story at the middle of its path. */
  const pickName = wp === null || wp.house === true || wp.name === undefined || wp.name === '' || covering || book || moreSpec !== null ? null : wp.name;
  const pickAnchor = ((): BoxAnchor | null => {
    if (pickName === null || wp === null) return null;
    const sc = wp.section === null ? undefined : lines.sections.get(wp.section);
    if (sc !== undefined) {
      const a = island.pos.get(endTower(lines, sc.from)) ?? island.home, b = island.pos.get(endTower(lines, sc.to)) ?? island.home;
      return { kind: 'lane', id: sc.id, x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2 };
    }
    return wp.place !== null && map.towers.has(wp.place) ? { kind: 'tower', id: wp.place } : null;
  })();
  const pickNameKey = pickAnchor === null ? '' : `${wp?.key ?? ''}|${anchorKey(pickAnchor)}`;
  const namesAt = useMemo((): readonly MapBoxAt[] => [
    ...(pickAnchor === null ? [] : [{ anchor: pickAnchor, el: nameRef('pick') }]),
    ...namesShown.flatMap((k) => { const a = anchorOfKey(k); return a === null ? [] : [{ anchor: a, el: nameRef(k) }]; })
  ], [namesKey, pickNameKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const arrowAt = useMemo((): MapBoxAt | null => { const a = arrowKey === null ? null : anchorOfKey(arrowKey); return a === null || arrowKey === null ? null : { anchor: clearOf(a, arrowKey), el: arrowEl }; }, [arrowKey]); // eslint-disable-line react-hooks/exhaustive-deps
  /*
    2026-12-25 (W8, the owner: "the highlighting of the path or the tower, that is one step, should be more clear … a blinking red") —
    ONE THING BLINKS RED: the step picked in the strip, else the running way's next step — a ring at the foot of its tower (2026-12-27, the
    owner: "when I select the path, itself should be shown … red blinking. So not only the tower" — a step along a path, and a path chosen on
    the map: the path from end to end and the ring at the tower it leads to); with no step chosen, the house (not while its own box is open). The picture writes the outline after every drawn frame
    (`MapTrace`); the blink is the page's (.mo-glow), so the map itself stands still. Never while something covers the map.
  */
  const traceEl = useRef<HTMLDivElement | null>(null);
  const stepNow = wp !== null && wp.house !== true ? { place: wp.place, section: wp.section } : lane !== null ? { place: null, section: lane } : p.wayStep ?? null;
  const traceTarget = ((): TraceTarget | null => {
    if (covering || book || moreSpec !== null || p.intercept != null || p.following === true || playing || tourAt !== null) return null;
    if (stepNow !== null) {
      const sc = stepNow.section === null ? undefined : lines.sections.get(stepNow.section);
      const q = (sc === undefined ? undefined : island.pos.get(endTower(lines, sc.to))) ?? (stepNow.place === null ? undefined : island.pos.get(stepNow.place));
      if (q === undefined) return null;
      const ring = { x: q[0], y: q[1], r: 32 * S * TRACE_RING };
      const ln = sc === undefined ? undefined : scene.lanes.find((l) => l.section === sc.id || l.sections.includes(sc.id));
      return ln === undefined ? { kind: 'ring', ...ring } : { kind: 'path', id: sc!.id, points: tracePath(ln.points, [ring, { x: ln.from[0], y: ln.from[1], r: ln.fromR }, { x: ln.to[0], y: ln.to[1], r: ln.toR }]), ...ring };
    }
    return !p.canLearn || startPanel ? null : { kind: 'ring', x: island.home[0], y: island.home[1], r: 24 * S * TRACE_RING };
  })();
  const traceId = traceTarget === null ? '' : traceKey({ target: traceTarget, el: traceEl });
  const traceAt = useMemo((): MapTrace | null => (traceTarget === null ? null : { target: traceTarget, el: traceEl }), [traceId]); // eslint-disable-line react-hooks/exhaustive-deps
  /*
    2026-12-25 (the owner: "there should be an arrow showing to the home base") — where the house is in client px for the edge arrow
    (`HomeEdge`): on screen the picture says it; off screen it is reckoned from three ground points of the picture (its own direction).
  */
  const homeWhere = (): { readonly x: number; readonly y: number } | null => {
    const st = stageRef.current, ph = pillars.current;
    if (st === null || ph == null) return null;
    const on = ph.spot('home', '');
    if (on !== null) return on;
    const r = st.getBoundingClientRect(), cx = r.width / 2, cy = r.height / 2, k = 60;
    const g0 = ph.groundAt(cx, cy), gx = ph.groundAt(cx + k, cy), gy = ph.groundAt(cx, cy + k);
    if (g0 == null || gx == null || gy == null) return null;
    const a = (gx[0] - g0[0]) / k, b = (gy[0] - g0[0]) / k, c = (gx[1] - g0[1]) / k, d = (gy[1] - g0[1]) / k, det = a * d - b * c;
    if (Math.abs(det) < 1e-12) return null;
    const hx = island.home[0] - g0[0], hy = island.home[1] - g0[1];
    return { x: r.left + cx + (d * hx - b * hy) / det, y: r.top + cy + (a * hy - c * hx) / det };
  };
  const goHome = () => { setMore(null); setBook(false); glideToKey('start'); openStart(); };

  /* §7 — on opening, the next step's box is open (not for a new person: only the house's arrow; not while a teacher leads). */
  /* 2026-12-25 (the owner: "clicking on the home … It's blinking, then here you can do something") — the next step's box is the HOUSE:
     a tap on the invitation, the edge arrow or „Next step" glides home (W1) and opens its three choices. Nothing opens by itself any
     more (`auto`): on opening and after something finished, the house — or a running way's step — only blinks. */
  const openNext = (auto = false) => { if (auto || !p.canLearn) return; setMore(null); setBook(false); glideToKey('start'); openStart(); };
  /* 2026-12-24 (the owner: "come here, I have something for you") — what waits at the next step, in a few words. 2026-12-26 (the owner: "it
     should be shorter, only 'Here'") — on the map it says the one word; these are its name for a screen reader. */
  const inviteText = (n: NextStep | null): string => {
    switch (inviteKind(n)) {
      case 'start': return t('cogitaRegions.invite.start');
      case 'teacher': return t('cogitaRegions.invite.teacher');
      case 'resumeStory': return t('cogitaRegions.invite.resumeStory');
      case 'resumePath': return t('cogitaRegions.invite.resumePath');
      case 'resumeLab': return t('cogitaRegions.invite.resumeLab');
      case 'fading': return t('cogitaRegions.invite.fading');
      case 'tower': return t('cogitaRegions.invite.tower');
      case 'lab': return t('cogitaRegions.invite.lab');
      case 'story': return t('cogitaRegions.invite.story');
      default: return t('cogitaRegions.invite.region');
    }
  };
  const openNextRef = useRef(openNext);
  openNextRef.current = openNext;
  /* §6 — a region conquered now: its box once, the moment kept for good (additively, never taken back). */
  const depthOf = (k: string): number => (k === ROOT ? 0 : pathTo(map, k).length);
  const freshKey = chapters === null || !p.canLearn || p.intercept != null || p.following === true ? null
    : [...chapters.values()].filter((c) => c.fresh).sort((a, b) => depthOf(b.region) - depthOf(a.region))[0]?.region ?? null;
  /* Chapters already conquered when the map first knows the learner (before this rule existed, or on another device) are kept
     silently: the conquest box belongs to the moment the learner sees, never to a stack of old ones on opening. */
  const atLoad = useRef<ReadonlySet<string> | null>(null);
  useEffect(() => {
    if (atLoad.current !== null || chapters === null || mdl === null || !p.canLearn) return;
    atLoad.current = new Set([...chapters.values()].filter((c) => c.fresh).map((c) => c.region));
    if (atLoad.current.size > 0) void mdl.keep(chapterWrites(chapters, mdl.learnerValues, Date.now()));
  }, [chapters, mdl, p.canLearn]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (freshKey === null || conquest !== null || covering || p.hold === true || chapters === null || mdl === null) return;
    if (atLoad.current === null || atLoad.current.has(freshKey)) return;
    setConquest(freshKey);
    void mdl.keep(chapterWrites(chapters, mdl.learnerValues, Date.now()));
  }, [freshKey, covering, p.hold]); // eslint-disable-line react-hooks/exhaustive-deps
  /* Escape closes what is open, the innermost first (a challenge and a talk close themselves). */
  useEffect(() => {
    if (box === null && moreSpec === null && !book && !help) return undefined;
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || covering) return;
      e.stopPropagation();
      if (help) setHelp(false); else if (moreSpec !== null) closeMore(); else if (find !== null) findShut(); else if (book) setBook(false); else box?.close();
    };
    window.addEventListener('keydown', key, true);
    return () => window.removeEventListener('keydown', key, true);
  });

  /* -- §4 ZOOM LEADS INTO THE LEVELS: at rest after a drag, a pinch or the wheel, the view follows what one looks at --------------- */
  const press = useRef<{ readonly x: number; readonly y: number; readonly ids: Set<number>; moved: boolean; readonly type: string } | null>(null);
  const settleTm = useRef(0);
  const settleRef = useRef<() => void>(() => undefined);
  const settleSoon = () => { window.clearTimeout(settleTm.current); settleTm.current = window.setTimeout(() => settleRef.current(), SETTLE_MS); };
  useEffect(() => () => window.clearTimeout(settleTm.current), []);
  /*
    2026-12-24/25 (the owner: "the small info with the name … for most of the towers in the centre, or the regions in the centre, so that
    I see: here is what I'm searching for") — at rest the things in the middle of the picture name themselves: close up among towers (the
    view stands in the deepest region under its middle) the towers there, further out the regions one level below the one the view stands
    in (`namesInMiddle`, mapFeel.ts; the pictures drop one that would cover a nearer one). No movement: a name is there or not.
  */
  const nameIn = (v: GroundView, target: string | null): void => {
    const fid = fieldAt(island.fields, v.cx, v.cy);
    const leaf = fid === null ? undefined : map.leafOf.get(fid);
    const max = (stageRef.current?.clientWidth ?? 1024) >= 600 ? NAMES_WIDE : NAMES_NARROW;
    const cands: { key: string; x: number; y: number }[] = [];
    const close = leaf !== undefined && target !== null && leaf === target;
    if (close) {
      for (const [id, xy] of island.pos) if (map.towers.has(id)) cands.push({ key: `place:${id}`, x: xy[0], y: xy[1] });
    } else {
      const kids = target === null ? map.regions.map((r) => r.key) : map.nodes.get(target)?.children ?? [];
      for (const k of kids) { const h = hubSpot(k); cands.push({ key: `region:${k}`, x: h.x, y: h.y }); }
    }
    const now = namesInMiddle(v, cands, max, close ? NAME_SHARE : NAME_SHARE_REGIONS);
    setCentreNames((was) => (was.length === now.length && was.every((k, i) => k === now[i]) ? was : now));
  };
  /* …also when the map comes to rest without a gesture (the first picture, a flight, a level chosen elsewhere). */
  const nameTm = useRef(0);
  const nameSoon = (): void => {
    window.clearTimeout(nameTm.current);
    nameTm.current = window.setTimeout(() => { const st = pillars.current; if (st === null) return; if (st.moving()) { nameSoon(); return; } const v = st.view(); if (v !== null) nameIn(v, at); }, SETTLE_MS);
  };
  useEffect(() => { nameSoon(); }, [at, island.hash, chosenHeld, covering, book]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => window.clearTimeout(nameTm.current), []);
  settleRef.current = () => {
    const st = pillars.current;
    if (st === null || p.following === true || p.hold === true || tourAt !== null || covering || book) return;
    /* 2026-12-24 (the owner) — what is chosen stays chosen, however near or far one goes: the zoom leads only with nothing chosen. */
    if (chosenHeld) { zoomedWhileChosen.current = true; return; }
    if (st.moving()) { settleSoon(); return; }
    const v = st.view();
    if (v === null) return;
    const fid = fieldAt(island.fields, v.cx, v.cy);
    const leaf = fid === null ? undefined : map.leafOf.get(fid);
    const pth = leaf === undefined ? [] : pathTo(map, leaf);
    const depth = path.length;
    const target = levelRegion(pth, (k) => fillOf(v, boxOf(k)), (k) => pth.indexOf(k) < depth) ?? oneRegion;
    nameIn(v, target);
    if (target === at) return;
    /* The camera never moves for this; a box stays while its thing can still be chosen there. */
    ownFlight.current = true;
    setAt(target);
    setRegionPanel(false);
    if (tower !== null && (target === null || !pathTo(map, map.leafOf.get(tower) ?? null).includes(target))) { setTower(null); setLead(false); setLane(null); }
  };
  /* …and once it is let go, the level follows the view where one looks now — only if one zoomed or pushed the map meanwhile
     (letting go never changes the level by itself). */
  const chosenWas = useRef(chosenHeld);
  const zoomedWhileChosen = useRef(false);
  useEffect(() => {
    if (chosenWas.current && !chosenHeld && zoomedWhileChosen.current) settleSoon();
    if (!chosenHeld) zoomedWhileChosen.current = false;
    chosenWas.current = chosenHeld;
  }, [chosenHeld]); // eslint-disable-line react-hooks/exhaustive-deps
  const onPress = (e: React.PointerEvent<HTMLDivElement>) => {
    const pr = press.current;
    if (pr === null) press.current = { x: e.clientX, y: e.clientY, ids: new Set([e.pointerId]), moved: false, type: e.pointerType };
    else if (!pr.ids.has(e.pointerId)) { pr.ids.add(e.pointerId); pr.moved = true; }
  };
  const onPressMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const pr = press.current;
    if (pr !== null && !pr.moved && pr.ids.has(e.pointerId) && Math.hypot(e.clientX - pr.x, e.clientY - pr.y) >= tapSlop(pr.type)) pr.moved = true;
  };
  const onPressEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    const pr = press.current;
    if (pr === null) return;
    pr.ids.delete(e.pointerId);
    if (pr.ids.size > 0) return;
    press.current = null;
    if (pr.moved) settleSoon();
  };
  /** The canvas that takes the pointer now (a drag that starts on a box moves the world: `dragThrough`). */
  const canvasNow = (): HTMLElement | null => {
    const el = stageRef.current;
    if (el === null) return null;
    return (shown.renderer === 'gpu' ? el.querySelector<HTMLElement>('.m3-overlay') : null) ?? el.querySelector<HTMLElement>('[data-world-canvas]');
  };
  const pressBox = useMemo(() => dragThrough(canvasNow), [shown.renderer]); // eslint-disable-line react-hooks/exhaustive-deps
  /* A wheel over the box zooms the world as anywhere else (the box never scrolls itself; a page does). */
  const wheelThrough = (e: React.WheelEvent<HTMLDivElement>) => {
    const to = canvasNow();
    if (to === null) return;
    to.dispatchEvent(new WheelEvent('wheel', { bubbles: true, cancelable: true, clientX: e.clientX, clientY: e.clientY, deltaX: e.deltaX, deltaY: e.deltaY, deltaMode: e.deltaMode, ctrlKey: e.ctrlKey, shiftKey: e.shiftKey, altKey: e.altKey, metaKey: e.metaKey }));
  };

  /* -- §4 THE CIRCLE AT THE TOP LEFT and THE TRAVEL BOOK --------------------------------------------------------------------------- */
  const ringChapter = ((): Chapter | null => {
    let k: string | null = at;
    for (let g = 0; k !== null && g < 32; g += 1) { const c = chapters?.get(k); if (c !== undefined && c.steps.length > 0) return c; k = map.nodes.get(k)?.parent ?? null; }
    return chapters?.get(ROOT) ?? null;
  })();
  const ringSteps = ringChapter?.steps ?? [];
  const arcOf = (i: number, n: number): string => {
    const gap = n > 1 ? 14 : 0, R = 17;
    const a0 = ((-90 + (i * 360) / n + gap / 2) * Math.PI) / 180, a1 = ((-90 + ((i + 1) * 360) / n - gap / 2) * Math.PI) / 180;
    const big = a1 - a0 > Math.PI ? 1 : 0;
    return `M ${(22 + R * Math.cos(a0)).toFixed(2)} ${(22 + R * Math.sin(a0)).toFixed(2)} A ${R} ${R} 0 ${big} 1 ${(22 + R * Math.cos(a1)).toFixed(2)} ${(22 + R * Math.sin(a1)).toFixed(2)}`;
  };
  const closeBook = () => { setBook(false); setFind(null); };
  const [screenFull, setScreenFull] = useState(() => typeof document !== 'undefined' && document.fullscreenElement != null);
  useEffect(() => {
    const on = () => setScreenFull(document.fullscreenElement != null);
    document.addEventListener('fullscreenchange', on);
    return () => document.removeEventListener('fullscreenchange', on);
  }, []);
  /* -- 2026-12-24 (MOTION-ORDER M3, M8) — the travel book grows out of its circle, "?" out of its button; the search in the book's head */
  const [find, setFind] = useState<string | null>(null);
  const findWrap = useRef<HTMLDivElement | null>(null);
  const findInput = useRef<HTMLInputElement | null>(null);
  /** Opened by the keyboard (a click without a pointer): nothing moves (MOTION-ORDER §1). */
  const openedByKeys = useRef({ book: false, help: false, find: false });
  const findIndex = useMemo(() => {
    const out: { readonly kind: FindKind; readonly id: string; readonly name: string; readonly fold: string }[] = [];
    const add = (kind: FindKind, id: string, name: string) => { if (name.trim() !== '') out.push({ kind, id, name, fold: foldName(name) }); };
    for (const key of map.nodes.keys()) add('region', key, playName(key));
    for (const id of map.towers.keys()) add('tower', id, short(id));
    for (const s of layers.stories) add('story', s.id, s.name);
    for (const l of layers.labs) add('lab', l.id, l.name);
    return out;
  }, [map, layers]); // eslint-disable-line react-hooks/exhaustive-deps
  const findHits = useMemo(() => {
    const q = foldName((find ?? '').trim());
    if (q === '') return [];
    const order: Readonly<Record<FindKind, number>> = { region: 0, tower: 1, story: 2, lab: 3 };
    return findIndex.filter((x) => x.fold.includes(q))
      .sort((a, b) => Number(!a.fold.startsWith(q)) - Number(!b.fold.startsWith(q)) || order[a.kind] - order[b.kind] || a.name.length - b.name.length || a.name.localeCompare(b.name))
      .slice(0, FIND_MAX);
  }, [find, findIndex]);
  /** M8: the cursor is in the field in the same tap (else the phone's keyboard does not open) — the field is shown and focused here, not after a render. */
  const findOpen = (e: React.MouseEvent<HTMLButtonElement>) => {
    openedByKeys.current.find = e.detail === 0;
    const w = findWrap.current;
    if (w !== null) { w.classList.toggle('is-keys', e.detail === 0); w.classList.remove('is-shut'); }
    findInput.current?.focus();
    setFind('');
  };
  const findShut = () => { findInput.current?.blur(); setFind(null); };
  /** A result: the book closes, the map goes there and opens its box. */
  const findGo = (h: { readonly kind: FindKind; readonly id: string }) => {
    closeBook(); flyAlways.current = true;
    if (h.kind === 'tower') pickTower(h.id);
    else if (h.kind === 'region') goTo(h.id, true);
    else if (h.kind === 'story') openStory(h.id);
    else openItem({ kind: 'lab', id: h.id });
  };
  /* The map on the stage (the world screen): the stage's header row goes away — the travel book has "Leave the world" and full screen. */
  const stageLayer = stageRef.current?.closest('[data-stage-layer]') ?? null;
  const inStage = stageLayer !== null;
  /* 2026-12-25 (Cogita package 4) — the map's stage entry when its way out goes back to the page it was opened from (`leavesBack`). */
  const backEntry = inStage ? stageEntries().find((e) => e.layer === stageLayer && e.spec.leavesBack === true) : undefined;
  /*
    2026-12-26 (owner: "there should be also the possibility of an X to go out from the world map … part of something greater … a button
    to return") — THE WAY OUT ALWAYS STANDS ON THE MAP, beside "?": × and where it leads, on a phone and on a computer. One press leaves
    the whole map, however deep one is in it (Back and Esc still go one step at a time). Under an open page of the map it waits: that
    page has its own way back (the travel book: "Leave the world").
  */
  const partOf = useContext(MapPartOf);
  /* 2026-12-27 (owner) — a page that is only this map: nothing to go back to, no way out here. */
  const stays = useContext(MapStays);
  const mapPlace = inStage ? stageEntries().find((e) => e.layer === stageLayer) : undefined;
  const outEl = mapPlace === undefined || stays || book || moreSpec !== null ? null : (
    <button type="button" className="rg-out" onClick={() => leaveEntry(mapPlace.key)} data-rg-out={backEntry === undefined ? 'part' : 'back'}>
      <span aria-hidden="true">×</span><span className="rg-out-word">{backEntry !== undefined ? t('stage.backPrevious') : partOf ?? t('stage.back')}</span>
    </button>
  );
  useEffect(() => holdBare(stageRef.current), [stageLayer]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (book) setLightNow(pillars.current?.light() ?? null); }, [book]);
  /* "?" closes on a tap anywhere else. */
  useEffect(() => {
    if (!help) return undefined;
    const away = (e: PointerEvent) => { const el = e.target instanceof Element ? e.target : null; if (el?.closest('.rg-helppop, .rg-help') == null) setHelp(false); };
    window.addEventListener('pointerdown', away, true);
    return () => window.removeEventListener('pointerdown', away, true);
  }, [help]);
  const helpEl = (
    <>
      {outEl}
      <button type="button" className={`rg-help${help ? ' is-on' : ''}`} aria-expanded={help} aria-label={t(help ? 'cogitaRegions.help.close' : 'cogitaRegions.help.open')} title={t(help ? 'cogitaRegions.help.close' : 'cogitaRegions.help.open')}
        onClick={(e) => { openedByKeys.current.help = e.detail === 0; setBook(false); setFind(null); setMore(null); setHelp((v) => !v); }} data-rg-help={help ? 'open' : ''}>?</button>
      {help && (
        <section ref={softEdges} className={`rg-helppop wk-edges${openedByKeys.current.help ? '' : ' mo-menu'}`} role="dialog" aria-label={t('cogitaRegions.help.title')} data-rg-help-pop="">
          <button type="button" className="wk-btn" onClick={() => { setHelp(false); tourStep(0); }} data-rg-help-tour="">{t('cogitaRegions.help.tour')}</button>
          <h4>{t('cogitaRegions.legend.title')}</h4>
          {legend}
        </section>
      )}
    </>
  );
  const ring = (
    <button type="button" className={`rg-ring${book ? ' is-on' : ''}`} aria-expanded={book} aria-label={t(book ? 'cogitaRegions.book.close' : 'cogitaRegions.book.open')} title={t(book ? 'cogitaRegions.book.close' : 'cogitaRegions.book.open')}
      onClick={(e) => { openedByKeys.current.book = e.detail === 0; setMore(null); setFind(null); setBook((v) => !v); }} data-rg-ring={ringSteps.map((s) => s.state).join(',')} data-rg-ring-region={ringChapter?.region ?? ''}>
      <svg viewBox="0 0 44 44" aria-hidden="true">
        {ringSteps.length <= 1
          ? <circle cx="22" cy="22" r="17" className={`rg-ring-${ringSteps[0]?.state ?? 'later'}`} />
          : ringSteps.map((s, i) => <path key={i} d={arcOf(i, ringSteps.length)} className={`rg-ring-${s.state}`} />)}
        {book ? <path d="M16 16l12 12M28 16L16 28" className="rg-ring-ink" /> : <path d="M15 16h14M15 22h14M15 28h14" className="rg-ring-ink" />}
      </svg>
    </button>
  );
  const treeOf = (keys: readonly string[]): ReactNode => (
    <ul className="rg-tree">
      {keys.map((k) => {
        const r = map.nodes.get(k);
        if (r === undefined) return null;
        const c = chapters?.get(k);
        return (
          <li key={k}>
            <button type="button" className={`rg-row${at === k ? ' is-on' : ''}`} onClick={() => { closeBook(); flyAlways.current = true; goTo(k, true); }} data-rg-tree={k} data-rg-tree-done={c?.conquered === true ? 'yes' : 'no'}>
              {c?.conquered === true ? `${regionName(r)} · ${t('cogitaRegions.book.conqueredMark')}` : regionName(r)}
            </button>
            {r.children.length > 0 && treeOf(r.children)}
          </li>
        );
      })}
    </ul>
  );
  const ringRegion = ringChapter?.region ?? ROOT;
  const ringReading = mdl?.reading(ringRegion) ?? null;
  const wonAnswers = chapters === null ? [] : [...chapters.values()].filter((c) => c.conquered && (c.question !== undefined || c.story !== undefined));
  const workshopsWon = layers.labs.filter((l) => labStageOf(l.id) >= LAB_STAGES);
  const debugEl = !p.mapCheck ? null : (
    <section className="rg-debug" aria-label={t('cogitaRegions.debug.title')} data-rg-debug="">
      <h4>{t('cogitaRegions.debug.title')}</h4>
      <p>{t('cogitaRegions.debug.sources', { list: map.sources.map((s) => t(`cogitaRegions.debug.source.${s}`)).join(' › ') })}</p>
      <p>{t('cogitaRegions.debug.island', { regions: island.ms.regions.toFixed(1), layout: island.ms.layout.toFixed(1), geometry: island.ms.geometry.toFixed(1), hash: island.hash.slice(0, 8) })}</p>
      <ul>
        {(node === null ? map.regions : node.children.length > 0 ? node.children.map((k) => map.nodes.get(k)!) : [node]).map((r) => (
          <li key={r.key} className={leaky(r) ? 'is-warn' : ''} data-rg-debug-region={r.key} data-rg-inside={Math.round(r.inside * 100)}>
            {t('cogitaRegions.debug.region', { name: regionName(r), towers: r.towers.length, pct: Math.round(r.inside * 100), source: t(`cogitaRegions.debug.source.${r.source}`) })}
            {leaky(r) && <span className="rg-warn"> {t('cogitaRegions.debug.pulling', { list: r.pulling.slice(0, 4).map(([id, n]) => `${nameOf(id)} (${n})`).join(', ') })}</span>}
          </li>
        ))}
      </ul>
      <h4>{t('cogitaMapView.panel.title')}</h4>
      <p>{t('cogitaMapView.panel.intro')}</p>
      {warnings.length === 0 ? <p data-rg-map-checks="0">{t('cogitaMapView.panel.none')}</p> : (
        <ul className="rg-checks" data-rg-map-checks={warnings.length}>
          {warnings.map((w, i) => (
            <li key={`${w.code}:${i}`}>
              <button type="button" className="rg-checkrow" onClick={() => { closeBook(); focusWarning(w); }} data-rg-warning={w.code}>{w.message}</button>
              {w.ids.length > 0 && <span className="rg-checkids">{t('cogitaRegions.viewCheck.about', { list: w.ids.slice(0, 6).join(', ') })}</span>}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
  const houseRows = book && p.canLearn ? houseButtons().filter((b) => b.key !== 'tour') : [];
  const bookEl = !book ? null : (
    <section className={`rg-page rg-book${openedByKeys.current.book ? '' : ' mo-menu'}`} role="dialog" aria-label={t('cogitaRegions.book.title')} data-rg-book="">
      <header className={`rg-page-head rg-book-head${find !== null ? ' is-finding' : ''}`}>
        <h2>{t('cogitaRegions.book.title')}</h2>
        <div className="rg-find" role="search">
          <div ref={findWrap} className={`rg-find-field mo-search${find === null ? ' is-shut' : ''}${openedByKeys.current.find ? ' is-keys' : ''}`}>
            <input ref={findInput} type="search" className="rg-find-input" value={find ?? ''} tabIndex={find === null ? -1 : 0} autoComplete="off" enterKeyHint="go"
              placeholder={t('cogitaRegions.find.placeholder')} aria-label={t('cogitaRegions.find.label')} onChange={(e) => setFind(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter' && findHits[0] !== undefined) findGo(findHits[0]); }} data-rg-find-input="" />
            <button type="button" className="rg-find-shut" tabIndex={find === null ? -1 : 0} aria-label={t('cogitaRegions.find.close')} title={t('cogitaRegions.find.close')} onClick={findShut} data-rg-find-shut="">×</button>
          </div>
          {find === null && (
            <button type="button" className="rg-find-open" aria-label={t('cogitaRegions.find.open')} title={t('cogitaRegions.find.open')} onClick={findOpen} data-rg-find-open="">
              <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6" /><path d="M15 15l5 5" /></svg>
            </button>
          )}
        </div>
      </header>
      {find !== null && find.trim() !== '' && (
        <ul className="rg-find-hits" aria-label={t('cogitaRegions.find.label')} data-rg-find-hits={findHits.length}>
          {findHits.length === 0 ? <li className="rg-note" data-rg-find-none="">{t('cogitaRegions.find.none')}</li> : findHits.map((h) => (
            <li key={`${h.kind}:${h.id}`}>
              <button type="button" className="rg-row rg-find-hit" onClick={() => findGo(h)} data-rg-find-hit={`${h.kind}:${h.id}`}>
                <span className="rg-find-name">{h.name}</span>
                <span className="rg-find-kind">{h.kind === 'region' ? t('cogitaRegions.find.region') : h.kind === 'tower' ? t('cogitaRegions.find.tower') : h.kind === 'story' ? t('cogitaRegions.find.story') : t('cogitaRegions.find.lab')}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <div ref={softEdges} className="rg-page-body wk-edges">
        <section className="rg-book-sec" data-rg-book-sec="graphics">
          <h3>{t('cogitaWorld.graphics.title')}</h3>
          <GraphicsPick t={t} onPicked={closeBook} />
        </section>
        <section className="rg-book-sec" data-rg-book-sec="next">
          <h3>{t('cogitaRegions.book.next')}</h3>
          {!p.canLearn ? <p className="rg-note">{t('cogitaRegions.box.worldGuest')}</p> : !nextKnown ? null : nt === null ? <p className="rg-note">{t('cogitaRegions.box.allDone')}</p> : <>
            <p data-rg-book-next={nt.key}>{nt.reason}</p>
            <div className="rg-actions">
              {nt.go !== null && <button type="button" className="wk-btn" onClick={() => { closeBook(); nt.go?.run(); }} data-rg-book-go="">{nt.go.label}</button>}
              <button type="button" className="wk-btn wk-btn-line" onClick={() => { closeBook(); flyAlways.current = true; nt.select(); }} data-rg-book-show="">{t('cogitaRegions.book.show')}</button>
            </div>
          </>}
          {/* 2026-12-25 (the house is three choices) — what the house listed stands here: the saved ways, the repetition of everything due,
              the house's own rows (roads from it, a review); going to one closes the book. */}
          {p.canLearn && (
            <div className="rg-book-home" onClickCapture={(e) => { if ((e.target as HTMLElement).closest('[data-world-home-way-go]') !== null) closeBook(); }} data-rg-book-home="">
              {p.ways?.home}
              {repeatRow('home', ROOT, mdl?.world?.order ?? [])}
              {houseRows.length > 0 && (
                <ul className="rg-box-rows" data-rg-book-home-rows={houseRows.length}>
                  {houseRows.map((b) => <li key={b.key}><button type="button" className="rg-row" title={b.title} onClick={() => { if (b.key !== 'at') closeBook(); b.onClick(); }} data-rg-book-home-row={b.key}>{b.label}</button></li>)}
                </ul>
              )}
            </div>
          )}
        </section>
        <section className="rg-book-sec" data-rg-book-sec="region">
          <h3>{ringRegion === ROOT ? playName(ROOT) || t('cogitaRegions.book.world') : playName(ringRegion)}</h3>
          {ringChapter?.question !== undefined && <p className="rg-question">{ringChapter.question}</p>}
          {ringSteps.length > 0 && (
            <ol className="rg-steps">
              {ringSteps.map((s, i) => <li key={i} className={`is-${s.state}`} data-rg-step={s.kind} data-rg-step-state={s.state}>{`${t(`cogitaRegions.step.${s.kind}`, { count: s.towers?.length ?? s.parts?.length ?? 0 })} · ${t(`cogitaRegions.stepState.${s.state}`)}`}</li>)}
            </ol>
          )}
          {/* §8.3 — ranks are shown only here; on the map only the steps. */}
          {ringReading !== null && <p className="rg-state" data-rg-book-rank={ringReading.rank}>{t('cogitaRegions.book.rank', { rank: `${ringReading.rank} · ${ringReading.rankName ?? t(rankNameKey(ringReading.rank))}` })}</p>}
          {canPlay && p.canLearn && (
            <div className="rg-actions">
              <button type="button" className="wk-btn" onClick={() => { closeBook(); startChallenge({ kind: 'region', region: ringRegion }); }} data-rg-book-challenge="">{t('cogitaChallenge.box.challenge')}</button>
              <button type="button" className="wk-btn wk-btn-line" onClick={() => { closeBook(); regionTrain(ringRegion); }} data-rg-book-train="">{t('cogitaChallenge.box.getToKnow')}</button>
            </div>
          )}
        </section>
        <section className="rg-book-sec" data-rg-book-sec="tree">
          <h3>{t('cogitaRegions.book.tree')}</h3>
          <button type="button" className={`rg-row${at === null ? ' is-on' : ''}`} onClick={() => { closeBook(); flyAlways.current = true; goTo(oneRegion); }} data-rg-tree="">{playName(ROOT) || t('cogitaRegions.book.world')}</button>
          {treeOf(map.regions.map((r) => r.key))}
        </section>
        <section className="rg-book-sec" data-rg-book-sec="won">
          <h3>{t('cogitaRegions.book.won')}</h3>
          {wonAnswers.length === 0 && workshopsWon.length === 0 ? <p className="rg-note">{t('cogitaRegions.book.wonNone')}</p> : <>
            {wonAnswers.length > 0 && <>
              <h4>{t('cogitaRegions.book.answers')}</h4>
              <ul className="rg-rows">
                {wonAnswers.map((c) => (
                  <li key={c.region} data-rg-book-answer={c.region}>
                    {c.story !== undefined
                      ? <button type="button" className="rg-row" onClick={() => { closeBook(); storyGo(c.story!); }}>{c.question === undefined ? itemName(c.story) : `${c.question} — ${itemName(c.story)}`}</button>
                      : <span>{`${playName(c.region)}: ${c.question ?? ''}`}</span>}
                  </li>
                ))}
              </ul>
            </>}
            {workshopsWon.length > 0 && <>
              <h4>{t('cogitaRegions.book.workshops')}</h4>
              <ul className="rg-rows">{workshopsWon.map((l) => <li key={l.id}><button type="button" className="rg-row" onClick={() => { closeBook(); labGo(l.id); }} data-rg-book-workshop={l.id}>{l.name}</button></li>)}</ul>
            </>}
          </>}
        </section>
        {/* GUARDIANS-ORDER §9 — what stood in the bars above the map: the view (layers, other maps, graphics, the light, the whole world, full screen), then "Leave the world". */}
        <section className="rg-book-sec" data-rg-book-sec="settings">
          <h3>{t('cogitaRegions.book.view')}</h3>
          {lensBar}
          {p.book?.(closeBook)}
          <h4>{t('cogitaWorld.map.lightLabel')}</h4>
          <div className="rg-actions rg-lights" role="radiogroup" aria-label={t('cogitaWorld.map.lightLabel')} data-rg-book-light={lightNow ?? ''}>
            {MAP_LIGHTS.filter((l) => l === 'day' || l === 'light' || l === 'dark').map((l) => (
              <button key={l} type="button" role="radio" aria-checked={l === lightNow} className={`wk-btn${l === lightNow ? '' : ' wk-btn-line'}`}
                onClick={() => { pillars.current?.setLight(l); setLightNow(l); }} data-rg-book-light-choose={l}>{t(`cogitaWorld.map.light.${l}`)}</button>
            ))}
          </div>
          <div className="rg-actions">
            <button type="button" className="wk-btn wk-btn-line" onClick={() => { closeBook(); goTo(null); pillars.current?.fit(); }} data-rg-book-whole="">{t('cogitaWorld.map.whole')}</button>
            {!inStage && p.corner}
          </div>
          {/* 2026-12-24 (MOTION-ORDER M5) — full screen is on or off: the one switch. */}
          {inStage && canBrowserFull() && <Switch on={screenFull} onChange={() => toggleBrowserFull()} label={t('cogitaRegions.book.screen')} attrs={{ 'data-rg-book-screen': screenFull ? 'on' : 'off' }} />}
          {debugEl}
          {/* 2026-12-25 (Cogita package 4) — opened from a page with the way back in its address: back to that page, the whole world at once (its levels and box too). */}
          {inStage && !stays && <div className="rg-actions rg-book-leave"><button type="button" className="wk-btn wk-btn-line" onClick={() => { closeBook(); if (backEntry !== undefined) leaveEntry(backEntry.key); else stageBack(); }} data-rg-book-leave={backEntry === undefined ? '' : 'back'}>{t(backEntry === undefined ? 'stage.leaveWorld' : 'stage.backPrevious')}</button></div>}
        </section>
      </div>
    </section>
  );

  const boxButtons: readonly BoxBtn[] = box === null ? [] : box.rows === true ? box.buttons : box.buttons.slice(0, 3);
  /* the owner (2026-12-24): "More" is only its symbol in the head; 2026-12-27 ("the 3 dot at the top, as everywhere else") — on every box, a story's too */
  const boxTiles = boxButtons.some((b) => b.icon !== undefined);
  return (
    <div className="rg-map" data-rg-map="" data-rg-regions={map.regions.length} data-rg-sources={map.sources.join(' ')} data-rg-hash={island.hash}>
      <div ref={stageRef} onPointerMove={(e) => { onStagePointer(e); onPressMove(e); }} onPointerDown={(e) => { kbdTip.current = false; onStagePointer(e); onPress(e); }} onPointerUp={onPressEnd} onPointerCancel={onPressEnd} onWheel={() => settleSoon()}
        onFocus={onStageFocus} onBlur={onStageBlur} className={`rg-stage${narrow ? ' is-narrow' : ' is-wide'}${p.compact === true ? ' is-compact' : ''}`} data-rg-focus={at ?? ''} data-rg-item={itemKey} data-rg-focus-level={level}
        data-rg-level={tower !== null ? 'tower' : node === null ? 'world' : node.children.length > 0 ? 'region' : 'towers'} data-rg-depth={path.length} data-rg-layout={narrow ? 'narrow' : 'wide'} data-rg-next={nextKey ?? ''} data-rg-open={box?.key ?? ''}>
        <div className="rg-pillars" data-rg-pillars="" data-rg-towers={map.towers.size}>
          <MapStage ref={pillars} scene={scene} pillarWidth={p.pillarWidth} heightScale={p.heightScale} t={t} island={island} focusRegion={at} onShown={setShown}
            regions={layer} outline={outline} box={boxAt} arrow={arrowAt} trace={traceAt} names={namesAt} chosen={tower} goal={p.goal} focus={focus} route={route} lit={stageSet ?? p.modeLit ?? null}
            compact={p.compact === true} full following={p.following === true} follow={p.follow ?? null} {...(p.onCamera === undefined ? {} : { onCamera: p.onCamera })}
            playback={p.playback ?? null} onPlayback={onPlayback} hold={p.hold === true} playAfter={p.playAfter ?? 0}
            tasks={p.tasks ?? null} portals={p.portals ?? null}
            onPick={pickTower} onPickLane={pickLane} tools={false} {...(p.onDrawn === undefined ? {} : { onDrawn: p.onDrawn })} {...(p.labStages === undefined ? {} : { labStages: p.labStages })} />
        </div>
        {traceAt !== null && (
          <div ref={traceEl} className={`rg-blink is-${traceAt.target.kind}`} aria-hidden="true" data-rg-blink={traceId} data-rg-blink-home={stepNow === null ? '1' : ''}>
            <svg><path className="rg-blink-halo" /><path className="rg-blink-edge" /><path className="rg-blink-line mo-glow" /></svg>
          </div>
        )}
        {/* r7: one back step per DEPTH (keyed by depth, not by region or tower): moving to a sibling region or choosing another tower keeps
            the step — a remount would drop and re-push it, and the browser's late "back" for the dropped step would close the new one. */}
        {path.map((k, i) => <LevelBack key={`l:${i}`} onBack={() => { flyAlways.current = true; goTo(map.nodes.get(k)?.parent ?? null); }} />)}
        {tower !== null && <LevelBack key="t" onBack={() => { setTower(null); setLead(false); fly(boxOf(at)); }} />}
        {panel !== null && tower === null && <LevelBack key="i" onBack={() => setPanel(null)} />}
        {(startPanel || walkerCard !== null || lane !== null || conquest !== null) && <LevelBack key="b" onBack={() => box?.close()} />}
        {moreSpec !== null && <LevelBack key="m" onBack={closeMore} />}
        {challenge !== null && <LevelBack key="c" onBack={() => closeChallenge()} />}
        {talk !== null && <LevelBack key="p" onBack={() => setTalk(null)} />}
        {book && <LevelBack key="k" onBack={closeBook} />}
        {hintEl}
        {box !== null && (
          <div ref={boxRef} className={`wk-above rg-box is-${box.kind}${box.rows === true ? ' is-rows' : ''}`} role="dialog" aria-label={box.title} data-rg-box={box.kind} data-rg-box-key={box.key} onPointerDown={pressBox} onPointerDownCapture={boxPressIn} onClickCapture={boxClickIn} onWheel={wheelThrough} {...(box.attrs ?? {})}>
           <div key={box.key} className="wk-above-box mo-above">
            <div className="wk-above-head">
              {box.mark}
              <strong className="wk-above-title">{box.title}</strong>
              {box.rows !== true && box.more != null && <button type="button" className="rg-box-close rg-box-more" aria-label={t('cogitaRegions.box.more')} title={t('cogitaRegions.box.more')} onClick={() => openMore(box.key)} data-rg-action="more" data-rg-more={box.key}>⋯</button>}
              <button type="button" className="rg-box-close" aria-label={t('common.close')} onClick={box.close} data-rg-box-close="">×</button>
            </div>
            {box.line != null && box.line !== '' && <p className="wk-above-line" data-rg-box-line="">{box.line}</p>}
            {box.extra}
            {boxButtons.length > 0 && (
              <div className={`wk-above-actions${boxTiles ? ' rg-box-tiles' : ''}`}>
                {boxButtons.map(boxButton)}
              </div>
            )}
            {box.after}
           </div>
          </div>
        )}
        {arrowAt !== null && (
          <div ref={arrowEl} className="wk-above rg-next-arrow" data-rg-next-arrow={arrowKey ?? ''} onWheel={wheelThrough}>
            {/* while another thing's box is open only the light stays: the box's buttons are never covered */}
            {box === null && (
              <button type="button" className="rg-next-invite" onClick={() => openNext()} title={nt?.reason} aria-label={wayFirst !== null ? t('cogitaRegions.invite.way') : inviteText(next)} data-rg-next-invite={wayFirst !== null ? 'way' : inviteKind(next)}>
                {t('cogitaRegions.invite.here')}
              </button>
            )}
          </div>
        )}
        {pickAnchor !== null && pickName !== null && (
          <div key={`pick:${pickNameKey}`} ref={(e) => { nameRef('pick').current = e; }} className="wk-above rg-centre-name is-picked" aria-hidden="true" data-rg-name-chip="pick" data-rg-pick-name={wp?.key ?? ''}>
            <span className="rg-centre-name-text">{pickName}</span>
          </div>
        )}
        {namesShown.map((k) => {
          const place = k.startsWith('place:'), id = k.slice(place ? 6 : 7), r = place ? undefined : map.nodes.get(id);
          return (
            <div key={k} ref={(e) => { nameRef(k).current = e; }} className={`wk-above rg-centre-name${place ? '' : ' is-region'}`} aria-hidden="true" data-rg-name-chip={k}
              {...(place ? { 'data-rg-centre-name': id } : { 'data-rg-centre-region': id })}>
              <span className="rg-centre-name-text">{place ? short(id) : r === undefined ? '' : regionName(r)}</span>
            </div>
          );
        })}
        {p.tour?.arrow === true && tourAt === null && !startPanel && !covering && <HouseArrow t={t} locate={() => pillars.current?.spot('home', '') ?? null} />}
        {!covering && !book && moreSpec === null && !startPanel && tourAt === null && p.intercept == null && p.following !== true && !playing && <HomeEdge t={t} locate={homeWhere} onGo={goHome} />}
        {p.under !== null && p.under !== undefined && <div className="rg-under" data-rg-edge="bottom" data-rg-under="">{p.under}</div>}
        {moreSpec !== null && (
          <section ref={moreEl} className="rg-page rg-more" role="dialog" aria-label={moreSpec.title} data-rg-more={moreSpec.panel} {...(moreSpec.attrs ?? {})}>
            <header className="rg-page-head">
              <button type="button" className="wk-btn wk-btn-line rg-back" onClick={closeMore} data-rg-more-back="">{`‹ ${t('cogitaRegions.box.back')}`}</button>
              <h2>{moreSpec.title}</h2>
              {moreSpec.badge}
            </header>
            <div ref={softEdges} className="rg-page-body wk-edges">{moreSpec.peek}{moreSpec.body}</div>
          </section>
        )}
        {bookEl}
        {challengeEl}
        {talkEl}
        {/* GUARDIANS-ORDER §9 — two buttons on the map: the circle (the travel book) and "?" (the help); none while a question has the screen. */}
        {!covering && ring}
        {!covering && helpEl}
        {tourAt !== null && <MapTour at={tourAt} t={t} onAt={tourStep} onClose={tourEnd} />}
      </div>
    </div>
  );
});
