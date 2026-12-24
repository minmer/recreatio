/**
 * 2026-12-17/18 — THE MAP: the regions of the world drawn as the one map. It writes nothing itself —
 * its buttons are the map's own actions (`learnerButtons`, `PanelActions`, the existing placement step).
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
 * A badge: three shares summing to 100 (never touched · met · conquered) and the situation symbols; tapped or hovered it explains
 * itself in words and offers one action. Breadcrumb, the sea and the phone's back go out the same steps. Pinch and wheel only
 * move the camera — what is shown and tappable follows the focus level alone.
 *
 * 2026-12-18 (r7, Part F phase 2) — the picture is the map's stage (`map3d/MapStage.tsx`): full graphics = the 3D map, simple = the 2D
 * canvas; the light, the graphics choice, the guards and the hand-over live there. This view only says what to show.
 */

import { forwardRef, Fragment, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { setLabApproach, useLabApproach } from '../../../ui/stage/stageSettings';

import type { T } from '../../../core/i18n';
import { useBackStep } from '../../../chat/backStep';
import { TowerLayers } from '../../worksheet/LayerLinks';
import type { PanelActions } from '../WorldPanels';
import type { PlayEvent, TowerButton } from '../WorldPillars';
import { MapStage, type StageHandle } from '../map3d/MapStage';
import type { M3Shield } from '../map3d/m3Types';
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
import { attackableIn, isFading, rankNameKey, ROOT, type StoryOffer } from '../model';
import { RegionPlay, type PlayMode } from '../play/RegionPlay';
import { SituationsBar } from '../play/SituationsBar';
import type { RunLearner } from '../play/AttackRun';
import type { WorldModel } from '../play/useWorldModel';
import type { Card } from '../../cardBasics';
import type { Lang } from '../../lang';
import type { WorldPlayback } from '../wmViews';
import { leaky, pathTo, type RgRegion } from './rgBuild';
import { fieldAt } from './rgFields';
import { viewChecks, type ViewWarning } from './rgChecks';
import { sameTarget, sharesOf, type RegionLayer, type RgTarget, type ScreenBox } from './rgDraw';
import { loseItems, loseText, tipKey, tipPlace, tipPointer, TipSwitch } from './rgTip';
import { outlineOf, type MapOutline } from './rgOutline';
import { HubLegendRows, hubDepth } from './HubLegend';
import { battleOf, fitLine, HINT_MAX, prereqOf, wayOf, type Battle, type Prereq } from './rgEffort';
import { PrereqBar } from './PrereqBar';
import { layersOf, storyPositionOf, storyWaits, type MapLayers, type StoryLayer } from './rgLayers';
import { LENSES, regionProgress, towerLook, type Lens, type LensLine, type TowerLook } from './rgLenses';
import { towerFocus } from './rgScene';
import { badgeOf, chainMarkOf, endTower, focusLevel, groundMeaning, homeRegionOf, islandExtent, itemTowers, regionLayerOf, topIndexOf, viewScene, type LayerItem } from './rgView';
import { shortName, wrapName } from './rgShort';
import type { MapData } from './useMapData';
import { keepTourSeen, MapTour } from './MapTour';
import { HouseArrow } from './HouseArrow';
import { MapSheet, type SheetState } from './MapSheet';
import { dockOf, grew, insetOf, placeOf, WIDE_PX } from './mapInset';
import { NO_INSET, type Inset } from '../map3d/m3Inset';
import './regions.css';

/** What the play side (Trenuj / Atakuj, the situations) needs of the host. */
export interface PlayHost {
  readonly learner: RunLearner;
  readonly cardsByGroup: ReadonlyMap<string, readonly Card[]>;
  readonly lang?: Lang;
  /** Trenuj: open the explanation path of the first of these towers (the host's own way: led to it). */
  readonly onTrain: (towers: readonly string[]) => void;
  /** 2026-12-20 — what of an attack is showing: while its questions cover the map ('run'), the host keeps the map's state still. */
  readonly onMode?: (mode: PlayMode) => void;
}

export interface MapViewProps {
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
  /** The existing placement step ("explore") scoped to these towers; null: not available here. */
  readonly explore: ((towers: readonly string[], title: string) => void) | null;
  readonly goal: string | null;
  readonly levels: number;
  /** Authors only: the region check and „Sprawdzenie mapy". */
  readonly mapCheck: boolean;
  /** Where the learner is in an episode (`positionFor(progress.positions, EPISODE_POSITION(id))`); absent: no learner. */
  readonly storyAt?: (episode: string) => { readonly step?: string; readonly done?: boolean } | undefined;
  /** The way card of a running navigation (the map's own). */
  readonly under: ReactNode;
  /** Where the view opens (default: the world, lens "map") — for static renders in checks. */
  readonly initial?: { readonly at?: string; readonly lens?: Lens; readonly choice?: string; readonly regionPanel?: boolean; readonly tower?: string; readonly lead?: boolean; readonly item?: LayerItem; readonly hint?: RgTarget; readonly legend?: boolean; readonly shields?: readonly { readonly tower: string; readonly events: readonly ('right' | 'wrong' | 'hint')[] }[] };
  /** Round 5: a question's "time" (1 by default) by card key — the minutes of a battle. */
  readonly cardTime?: (card: string) => number;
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
  readonly hiddenLanes?: ReadonlySet<string> | null;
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
  /** More of a tower's station panel (links to other worlds, the stories around it). */
  readonly towerExtra?: (id: string) => ReactNode;
  /** r8 Part 1: the host's own buttons for the top bar's right end (full screen / full page while the map is embedded). */
  readonly corner?: ReactNode;
  /** 2026-12-19 — the world's loading layer: what the stage has drawn (`MapStage.onDrawn`). */
  readonly onDrawn?: (s: { readonly canvas: boolean; readonly gpu: 'off' | 'wait' | 'ready' }) => void;
  /**
   * 2026-12-22 (STAGE, W3/W6/W7) — go INTO a place of the map (a laboratory's bench, a story, a lesson) on the one stage, over the map;
   * false when the host cannot (then the old link of the panel is used).
   */
  readonly enterItem?: (kind: 'lab' | 'story' | 'lesson', id: string, how?: 'walker') => boolean;
  /** 2026-12-22 (RUIN ↔ STAGE seam, L6) — how far each laboratory's building stands (0–10), from the learner; passed to the 3D map. */
  readonly labStages?: ReadonlyMap<string, number>;
}

export interface MapChosen { readonly kind: 'place' | 'section' | 'region' | 'story' | 'lab' | 'lesson'; readonly id: string }

/** What the host shell asks of the map by hand. */
export interface MapViewHandle {
  /** Start the map tour (four steps on the real map). */
  tour: () => void;
  /** Go to a tower / a road / a region (the flight included). */
  show(kind: 'place' | 'section' | 'region', id: string): void;
  /** Glide the camera to a tower or the middle of a road (the guided way). */
  glide(kind: 'place' | 'section', id: string): void;
  /** Where a tower or a road stands on the screen now (viewport px) or null. */
  spot(kind: 'place' | 'section' | 'home', id: string): { readonly x: number; readonly y: number } | null;
  replay(): void;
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
  camera(): { readonly x: number; readonly y: number; readonly dist: number; readonly yaw: number; readonly tilt: number; readonly h?: number } | null;
  /**
   * 2026-12-23 (Z6, C.5.1 "going out is the same way back", C.5.2 "the map stays where it is") — after a place entered with
   * `approach`: the camera goes back to where it stood before the approach. Nothing when the map was moved since.
   */
  retreat(): void;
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

/** Round 5 — the one-line hint: what it is about, where that stands (CSS px in the stage) and its text. */
type Hint = { readonly target: RgTarget; readonly box: ScreenBox; readonly text: string; readonly share?: readonly [number, number, number]; readonly lose?: string; readonly prereq?: Prereq };

/** The legend opens by itself once per page load (kept in memory only — the view writes nothing anywhere). */
let legendShownOnce = false;
/** How long the automatic legend stays (ms). */
const LEGEND_AUTO_MS = 7000;
/** At most so many missing towers named on a waiting story's card. */
const LACKS_SHOWN = 3;
/** 2026-12-24 — how many towers of a story its man's card names ("It goes past: …"). */
const THROUGH_SHOWN = 4;
/** The story's last look at a place (Map3D's STORY_NEAR × 2): the box a panel opened "still" makes room for. */
const STILL_NEAR = 140;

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
  const node = at === null ? null : map.nodes.get(at) ?? null;
  const path = useMemo(() => pathTo(map, at), [map, at]);
  const level = focusLevel(map, at);
  const lessonIds = data.lessonIds ?? NO_IDS;
  const leadBy = data.leadBy ?? NO_LEAD;
  const [hint, setHint] = useState<Hint | null>(null);
  /** Feedback 2026-12-19 (point 9): the story walker tapped or clicked — its card (title, summary, open) beside the tap. */
  const [walkerCard, setWalkerCard] = useState<{ readonly id: string } | null>(null);
  const walkerCardEl = useRef<HTMLDivElement | null>(null);
  const walkerAt = useMemo(() => (walkerCard === null ? null : { id: walkerCard.id, el: walkerCardEl }), [walkerCard]);
  const hintRef = useRef<Hint | null>(null);
  hintRef.current = hint;
  /* 2026-12-19 (owner): the one label is a tooltip next to the pointer — where the pointer is (stage px), the element, the switch. */
  const ptr = useRef<{ x: number; y: number; touch: boolean } | null>(null);
  const tipEl = useRef<HTMLDivElement | null>(null);
  const tip = useRef(new TipSwitch());
  const tipWait = useRef(0);
  /* Round 3 part B: the answers of the attack running now, per tower (the station look draws them as a shield on the map). */
  const [shieldLog, setShieldLog] = useState<ReadonlyMap<string, readonly ('right' | 'wrong' | 'hint')[]>>(() => new Map((p.initial?.shields ?? []).map((x) => [x.tower, x.events] as const)));
  const [legendOpen, setLegendOpen] = useState<'auto' | 'open' | null>(() => {
    if (p.initial?.legend !== undefined) return p.initial.legend ? 'open' : null;
    if (legendShownOnce) return null;
    legendShownOnce = true;
    return 'auto';
  });
  useEffect(() => {
    if (legendOpen !== 'auto') return undefined;
    const tm = window.setTimeout(() => setLegendOpen((x) => (x === 'auto' ? null : x)), LEGEND_AUTO_MS);
    return () => window.clearTimeout(tm);
  }, [legendOpen]);
  /** A situation "gotowe do ataku": this region's panel opens straight in the attack. */
  const [autoAttack, setAutoAttack] = useState<string | null>(null);
  /** Today's lesson (a writer marks it): a highlight in this session only. */
  const [today, setToday] = useState<string | null>(null);
  const [tourAt, setTourAt] = useState<number | null>(null);
  /** A focus change that comes with its own flight (an item, a tower): the region's flight is skipped once. */
  const ownFlight = useRef(false);

  /* -- r8 Part 1: THE STAGE IS THE SCREEN — every control floats on it; the camera keeps the focus out from under them ------------------ */
  const stageRef = useRef<HTMLDivElement | null>(null);
  const [stageW, setStageW] = useState(0);
  const narrow = stageW < WIDE_PX;
  const insetNow = useRef<Inset>(NO_INSET);
  const lastFly = useRef<readonly [number, number, number, number] | null>(null);
  /* 2026-12-23 (Z6) — where the camera stood before an approach (the 3D camera, else the last box of the simple map): `retreat` goes back. */
  const backOut = useRef<{ readonly cam: ReturnType<MapViewHandle['camera']>; readonly box: readonly [number, number, number, number] | null } | null>(null);
  const reflyTimer = useRef(0);
  const [sheetSt, setSheetSt] = useState<{ readonly key: string; readonly s: SheetState } | null>(null);
  const [playMode, setPlayMode] = useState<PlayMode>('panel');
  const [lensOpen, setLensOpen] = useState(false);
  const [debugOpen, setDebugOpen] = useState(false);
  const sheetKeyRef = useRef('');
  const sheetOpenRef = useRef(false);
  /** The attack's own parts: the self-rating and the result want the sheet open; the questions take the whole stage (`MapSheet` `run`). */
  const onPlayMode = (m: PlayMode) => { setPlayMode(m); p.play?.onMode?.(m); if (m === 'self' || m === 'result') setSheetSt({ key: sheetKeyRef.current, s: 'open' }); };
  const collapseSheet = () => setSheetSt({ key: sheetKeyRef.current, s: 'peek' });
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
      /* The model's word: fading = it held once and is about to lapse or has lapsed; conquered; met (an answer or a level); new. */
      m.set(id, mt.peak > 0 && isFading(mt, mdl.now) ? 'fading' : mt.conquered ? 'conquered' : mt.met || mt.level > 0 ? 'met' : 'new');
    }
    return m;
  }, [map, state, mst, mdl]);
  const lookOf = (id: string): TowerLook => looks.get(id) ?? 'new';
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
      ...(storyAt === undefined ? {} : { storyAt: (id: string) => { const ep = data.episodeIns.get(id); return ep === undefined ? undefined : storyPositionOf(ep, storyAt(id)); } })
    });
  }, [data.layerInput, data.episodeIns, state, mst, p.storyAt]);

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
  /* Round 5: the whole way to a chosen tower is always shown (`lead` only fits the camera to it — "Pokaż całą drogę"). */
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
  const route = tower !== null ? (leadFocus === null ? null : [...leadFocus.remaining]) : flowSections === null ? (p.wayRoute == null || p.wayRoute.length === 0 ? null : [...p.wayRoute]) : [...flowSections];
  const faint = tower !== null && leadFocus !== null ? [...leadFocus.done] : null;

  /* -- What the renderer draws extra: the region layer ---------------------------------------------------------------------- */
  const groundTap = useRef<(x: number, y: number) => void>(() => undefined);
  const buildingTap = useRef<(id: string) => void>(() => undefined);
  const pointAt = useRef<NonNullable<RegionLayer['onPoint']>>(() => undefined);
  const pinAt = useRef<NonNullable<RegionLayer['onPin']>>(() => undefined);
  const itemKey = item === null ? '' : `${item.kind}:${item.id}`;
  const extraLanes = useMemo(() => (route === null ? null : new Set(route)), [route?.join(' ')]); // eslint-disable-line react-hooks/exhaustive-deps
  const layer = useMemo(() => regionLayerOf({
    island, lines, at, tower, lens, activeLine: flow, isFlow: flow !== null, stageSet, layers, item, told: walkerCard?.id ?? null, noLearner: !p.canLearn, conquered, topIndex, hue: hueOf, station: stationLook, order,
    lessonIds, extraLanes, goal: p.goal, today, towerLabel: short, onPoint: (tg, box, how) => pointAt.current(tg, box, how), onPin: (x, y, on) => pinAt.current(x, y, on),
    needsOf, buildsOf, begun: begunOf, wayOnGround: tower !== null && !conquered(tower) && (leadFocus?.remaining.size ?? 0) === 0,
    progress: (key) => progressOf(map.nodes.get(key)!),
    regionName: (key) => wrapName(regionName(map.nodes.get(key)!)),
    sub: (x) => (x.inStage !== null ? t('cogitaRegions.region.stageShare', { count: x.inStage, total: x.total }) : t('cogitaRegions.region.pct', { pct: x.pct })),
    anchorName: itemName, look: lookOf, ready: (id) => readyOf(id),
    rankLabel: (key) => { const r = mdl?.reading(key); return r == null ? '' : `${r.rank} · ${r.rankName ?? t(rankNameKey(r.rank))}`; },
    onGround: (x, y) => groundTap.current(x, y), onBuilding: (id) => buildingTap.current(id),
    /* 2026-12-19 (map round 4, §5): whose each field is, in the model's words (held · contested = fading · lost = held once, no longer). */
    ...(mst === null || mdl === null ? {} : { owner: (id: string) => { const mt = mst.towers.get(id); if (mt === undefined) return 'new' as const; if (mt.conquered) return isFading(mt, mdl.now) ? 'contested' as const : 'held' as const; return mt.levels > 0 && mt.peak >= mt.levels ? 'lost' as const : 'new' as const; } })
  }), [island, map, at, looks, mdl, lens, flow, stageSet, tower, lines, state, mst, order, topIndex, layers, itemKey, data.names, t, lessonIds, extraLanes, p.goal, today, leadFocus, walkerCard?.id, p.canLearn]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { p.onLayer?.(layer, scene); }, [layer, scene]); // eslint-disable-line react-hooks/exhaustive-deps
  /* 2026-12-22 (order C.8) — laboratories have no seals any more: the 3D map draws their building from `labStages` (the host's). */

  /* -- Moving: the camera glides, nothing is rebuilt ------------------------------------------------------------------------- */
  const goTo = (key: string | null, open = false) => { setAt(key); setTower(null); setLead(false); setPanel(null); setRegionPanel(open && key !== null); setStartPanel(false); setLane(null); setHint(null); };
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
  const flyItem = (it: LayerItem) => {
    const pts: (readonly [number, number])[] = itemTowers(layers, it).flatMap((id) => { const q = island.pos.get(id); return q === undefined ? [] : [q]; });
    const a = island.anchors.get(it.id);
    if (a !== undefined) pts.push([a.x, a.y]);
    if (pts.length > 0) fly(boxAround(pts, 120));
  };
  const firstFly = useRef(true);
  useEffect(() => {
    if (firstFly.current) {
      firstFly.current = false;
      if (panel !== null && tower === null) { flyItem(panel); return; }
      if (at === null && tower === null) return;
    }
    if (ownFlight.current) { ownFlight.current = false; return; }
    if (tower === null) fly(boxOf(at));
  }, [at]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (tower === null) return;
    const q = island.pos.get(tower);
    if (q === undefined) return;
    /* Round 5: the tower and its direct neighbours ("Pokaż całą drogę" fits the whole way). */
    const pts: (readonly [number, number])[] = [q];
    for (const id of [...needsOf(tower), ...buildsOf(tower)]) { const r = island.pos.get(id); if (r !== undefined) pts.push(r); }
    fly(boxAround(pts, 150));
  }, [tower]); // eslint-disable-line react-hooks/exhaustive-deps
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

  /**
   * Opens an item: its lens (labs keep the map), its panel, the camera around it. Round 4: at the island (or outside the item) the
   * focus moves to the top region holding most of its towers — an item is shown only inside a focused region.
   */
  const homeOf = (it: LayerItem): string | null => homeRegionOf(map, layers, it);
  const openItem = (it: LayerItem, still = false) => {
    const towersOf = itemTowers(layers, it);
    const inside = node !== null && towersOf.some((id) => node.towers.includes(id));
    if (!inside) { const home = homeOf(it); if (home !== null && home !== at) { ownFlight.current = true; setAt(home); } }
    setHint(null); setStartPanel(false); setLane(null);
    setTower(null); setLead(false); setRegionPanel(false); setPanel(it);
    const l = LENS_OF[it.kind];
    setLens(l);
    if (l !== 'map') setChoice((c) => ({ ...c, [l]: it.id }));
    /*
      Still: the camera stands; a panel coming up does not fly back to an older box either. 2026-12-23 (Z6, C.6 on a phone) — but it
      makes room for the thing itself (the box of the story's last look at it): a sheet coming up over it moves the camera until the
      thing stands in the free part. On a phone the half sheet hid the ruin where she waits, and so the building rising when one steps out.
    */
    if (!still) flyItem(it);
    else { const a = island.anchors.get(it.id); lastFly.current = a === undefined ? null : boxAround([[a.x, a.y]], STILL_NEAR); }
  };
  const follow = (pk: Pick) => {
    if (pk.item !== undefined) { openItem(pk.item); return; }
    setTower(null); setLead(false); setPanel(null); setStartPanel(false); setLane(null); setLens(pk.lens);
    if (pk.id !== null) setChoice((c) => ({ ...c, [pk.lens]: pk.id! }));
  };
  /** 2026-12-19 (map round 4) — the field at a ground point: its tower, deepest region and the region path; null: the sea or Start. */
  const groundField = (x: number, y: number): { readonly tower: string; readonly leaf: string; readonly path: readonly string[] } | null => {
    const id = fieldAt(island.fields, x, y);
    const leaf = id === null ? undefined : map.leafOf.get(id);
    return id === null || leaf === undefined ? null : { tower: id, leaf, path: pathTo(map, leaf) };
  };
  /** 2026-12-19 (owner, evening): the sea is never a field, a region or a cell — a tap there is the breadcrumb's step back. */
  const goUp = () => {
    if (tower !== null || panel !== null || startPanel || lane !== null) { setTower(null); setLead(false); setPanel(null); setStartPanel(false); setLane(null); return; }
    if (node !== null) goTo(node.parent); else setRegionPanel(false);
  };
  groundTap.current = (x, y) => {
    const g = groundMeaning(island, at, x, y);
    if (g.kind === 'up') { goUp(); return; }
    if (tower !== null || panel !== null || startPanel || lane !== null) { setTower(null); setLead(false); setPanel(null); setStartPanel(false); setLane(null); return; }
    /* Round 4: the ground is fields — a tap on a field among the towers in focus is a tap on its tower. */
    if (g.kind === 'tower') pickTower(g.id);
    else if (g.kind === 'open') setRegionPanel(true);
    else goTo(g.key);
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
    setHint(null); setStartPanel(false); setLane(null);
    setTower(id); setLead(false); setPanel(null); setRegionPanel(false);
  };
  /* A road at level 2: its self-study flow as the lens line. */
  const pickLane = (sid: string) => {
    if (p.intercept != null) { p.intercept.section?.(sid); return; }
    const line = lines.sections.get(sid)?.line;
    if (line === undefined) return;
    setLane(sid); setStartPanel(false);
    if (!data.stories.some((x) => x.id === line)) return;
    setTower(null); setLead(false); setPanel(null); setRegionPanel(false); setLens('stories'); setChoice((c) => ({ ...c, stories: line }));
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
  /* The tour: each step moves the map itself (the island, a region, a tower that can be started, the legend). */
  const oneRegion = map.regions.length === 1 ? map.regions[0]!.key : null;
  const tourStep = (n: number) => {
    setTourAt(n);
    if (n === 0) { p.tour?.onArrowGone?.(); setLegendOpen(null); goTo(oneRegion); }
    else if (n === 1) { setLegendOpen(null); const r = map.regions[0]; if (r !== undefined) goTo(r.key, true); }
    else if (n === 2) { setLegendOpen(null); const ids = [...map.towers.keys()]; const id = ids.find((x) => readyOf(x)) ?? ids[0]; if (id !== undefined) pickTower(id); }
    else { setTower(null); setLead(false); setLegendOpen('open'); }
  };
  const tourEnd = () => { setTourAt(null); setLegendOpen(null); goTo(oneRegion); if (p.tour !== undefined) keepTourSeen(p.tour.seenKey); };
  /* 2026-12-22 (order A) — no tour by itself: the house holds it; the first touch of the house takes the arrow away. */
  const houseTouched = () => { p.tour?.onArrowGone?.(); };
  /* 2026-12-22 (STAGE, L6) — the one setting of the approach to a laboratory (this device). */
  const labWay = useLabApproach();
  useImperativeHandle(handleRef, () => ({
    approach: (_kind, id) => {
      const a = island.anchors.get(id), el = stageRef.current;
      if (a === undefined) return null;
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
      if (kind === 'place') { if (map.towers.has(id)) pickTower(id); } else if (kind === 'region') { if (map.nodes.has(id)) goTo(id, true); } else { pickLane(id); pillars.current?.glide('section', id); }
    },
    glide: (kind, id) => { lastFly.current = null; pillars.current?.glide(kind, id); },
    spot: (kind, id) => pillars.current?.spot(kind, id) ?? null,
    replay: () => { pillars.current?.replay(); },
    fit: () => { pillars.current?.fit(); },
    downTo: (story) => { lastFly.current = null; return pillars.current?.downTo(story) ?? 0; },
    lead: (story, to) => { lastFly.current = null; return pillars.current?.lead(story, to) ?? 0; },
    skip: () => { pillars.current?.skip(); },
    walkerSpot: (story) => pillars.current?.walkerSpot(story) ?? null,
    camera: () => pillars.current?.camera() ?? null,
    retreat: () => {
      const b = backOut.current;
      backOut.current = null;
      if (b === null) return;
      /* The 3D camera exactly as it stood (a panel coming up again does not fly it anywhere); the simple map: its last box again. */
      lastFly.current = b.cam !== null ? null : b.box;
      if (b.cam !== null) pillars.current?.cameraTo(b.cam);
      else if (b.box !== null) pillars.current?.flyTo(b.box);
    }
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
    functions): win back the fading (classic review), check the region (the existing placement step), or go in (the focus).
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
      ? { key: 'review', text: t('cogitaRegions.badge.actReview'), run: () => p.act.review(due, t('cogitaRegions.region.reviewTitle', { name })) }
      : fresh > 0 && p.explore !== null
        ? { key: 'check', text: t('cogitaRegions.badge.actCheck'), run: () => p.explore?.(r.towers, t('cogitaRegions.region.checkTitle', { name })) }
        : { key: 'enter', text: t('cogitaRegions.badge.actEnter'), run: () => goTo(r.children[0] ?? r.key, true) };
    return { lines: out, action };
  };

  /* -- Round 5: one line on hover, the panel on a click (or a second tap) ----------------------------------------------------- */
  const cardTime = p.cardTime;
  const timeOf = (id: string): number => {
    const cards = world.places.get(id)?.cards ?? [];
    if (cardTime === undefined || cards.length === 0) return 1;
    let sum = 0;
    for (const c of cards) sum += cardTime(c);
    return sum / cards.length;
  };
  const battle = (id: string): Battle => battleOf(id, {
    missing: (x) => state.places.get(x)?.missing ?? 0, discs: baseScene.byId.get(id)?.discs ?? [], time: timeOf,
    smaller: needsOf(id).filter((n) => !conquered(n)).length
  });
  /** Minutes as words: up to two hours in minutes, beyond in whole hours. */
  const timeText = (m: number): string => (m < 120 ? t('cogitaRegions.hint.time.min', { count: m }) : t('cogitaRegions.hint.time.hours', { count: Math.round(m / 60) }));
  /** A line of parts: the first always, the others while the whole stays within HINT_MAX (the name shortened first). */
  const lineOf = (name: string, make: (n: string) => string, extras: readonly string[]): string => {
    let line = fitLine(make, name);
    for (const x of extras) { const next = `${line} · ${x}`; if (next.length <= HINT_MAX) line = next; }
    return line;
  };
  /** The region a point on the ground stands for at this level (what a tap there would open); null: the sea, or towers here. */
  const groundRegion = (x: number, y: number): string | null => {
    const g = groundMeaning(island, at, x, y);
    return g.kind === 'region' ? g.key : null;
  };
  /* 2026-12-19 (owner): towers and lines (lanes, routes, path signs) answer only inside a focused deepest region; above it a tap on
     one drills into the child region it stands in (a line: nothing — the ground under it decides). Evening: at the deepest level a
     tower of ANOTHER region answers too (one click switches region and tower: `pickTower`). */
  const atLeaf = at !== null && (map.nodes.get(at)?.children.length ?? 1) === 0;
  const resolve = (tg: RgTarget): RgTarget | null => {
    if (tg.kind === 'tower' && !atLeaf) { const pth = pathTo(map, map.leafOf.get(tg.id) ?? null); const d = path.length; const k = at !== null && pth.includes(at) ? pth[d] : pth[Math.max(0, d - 1)]; return k === undefined ? null : { kind: 'region', key: k }; }
    if ((tg.kind === 'lane' || tg.kind === 'route') && !atLeaf) return null;
    if (tg.kind !== 'ground') return tg;
    /* Point 9: the 3D stage says water from the rendered ground under the pointer (no region raster past the coast). */
    if (tg.water === true || groundMeaning(island, at, tg.x, tg.y).kind === 'up') return null;
    /* Round 4: a field among the towers in focus stands for its tower (hover and tap as on the tower). */
    const fd = groundField(tg.x, tg.y);
    if (fd !== null && fd.leaf === at) return { kind: 'tower', id: fd.tower };
    const k = groundRegion(tg.x, tg.y);
    return k === null ? null : { kind: 'region', key: k };
  };
  /** Owner 2026-12-20: what a story still lacks (null: it can be understood now, or nobody learns here) — as its man on the map shows. */
  const waitsOf = (s: StoryLayer): Prereq | null => (p.canLearn ? storyWaits(s) : null);
  const hintText = (tg: RgTarget): string | null => {
    switch (tg.kind) {
      case 'region': {
        const r = map.nodes.get(tg.key);
        if (r === undefined) return null;
        const pr = progressOf(r);
        const ready = r.towers.filter((id) => readyOf(id)).length;
        return ready > 0 ? fitLine((n) => t('cogitaRegions.hint.regionReady', { name: n, done: pr.done, total: pr.total, count: ready }), regionName(r))
          : fitLine((n) => t('cogitaRegions.hint.region', { name: n, done: pr.done, total: pr.total }), regionName(r));
      }
      case 'hub': {
        const r = map.nodes.get(tg.key);
        if (r === undefined) return null;
        const pr = progressOf(r);
        return fitLine((n) => t('cogitaRegions.hint.hub', { name: n, done: pr.done, total: pr.total }), regionName(r));
      }
      case 'walker': {
        const st = layers.stories.find((x) => x.id === tg.id);
        return st === undefined ? null : fitLine((n) => t(waitsOf(st) === null ? 'cogitaRegions.walker.label' : 'cogitaRegions.walker.waits', { name: n }), st.name);
      }
      case 'tower': {
        if (conquered(tg.id)) return fitLine((n) => t('cogitaRegions.hint.towerDone', { name: n }), short(tg.id));
        const bt = battle(tg.id);
        const extras = [t('cogitaRegions.hint.minutes', { time: timeText(bt.minutes) })];
        if (readyOf(tg.id)) extras.unshift(t('cogitaRegions.hint.ready'));
        else if (bt.smaller > 0) extras.push(t('cogitaRegions.hint.smaller', { count: bt.smaller }));
        /* Point 6: no battle-size word — the prerequisites bar under the line says how far the way in is. */
        return lineOf(short(tg.id), (n) => t('cogitaRegions.hint.towerQ', { name: n, count: bt.questions }), extras);
      }
      case 'building': {
        const nm = data.names.get(tg.id);
        if (nm === undefined) return null;
        if (nm.kind === 'lab') {
          const l = layers.labs.find((x) => x.id === tg.id);
          if (l === undefined) return null;
          const st = !l.open ? 'closed' : l.uses.length > 0 && l.uses.every((x) => conquered(x)) ? 'mastered' : 'open';
          return fitLine((n) => t(`cogitaRegions.hint.lab.${st}`, { name: n, count: l.missing }), l.name);
        }
        return hintText({ kind: 'route', id: tg.id });
      }
      case 'route': {
        const st = layers.stories.find((x) => x.id === tg.id);
        if (st !== undefined) return fitLine((n) => t(lessonIds.has(st.id) ? 'cogitaRegions.hint.lesson' : 'cogitaRegions.hint.episode', { name: n }), st.question ?? st.name);
        const l = layers.lessons.find((x) => x.id === tg.id);
        return l === undefined ? null : fitLine((n) => t('cogitaRegions.hint.lesson', { name: n }), l.name);
      }
      case 'connector': {
        const c = island.connectors.find((x) => x.key === tg.key);
        if (c === undefined) return null;
        const fwd = c.forward >= c.back;
        const from = map.nodes.get(fwd ? c.a : c.b), to = map.nodes.get(fwd ? c.b : c.a);
        if (from === undefined || to === undefined) return null;
        const count = fwd ? c.forward : c.back;
        const fn = regionName(from), tn = regionName(to);
        const make = (a: string, b: string) => t('cogitaRegions.hint.connector', { count, from: a, to: b });
        const whole = make(fn, tn);
        if (whole.length <= HINT_MAX) return whole;
        return fitLine((n) => make(n, fitLine((m) => m, tn, 22)), fn);
      }
      case 'lane': {
        const line = lines.sections.get(tg.id)?.line;
        const name = line === undefined ? '' : lines.lines.get(line)?.name ?? nameOf(line);
        return fitLine((n) => t('cogitaRegions.hint.road', { name: n }), name);
      }
      case 'start': return t('cogitaRegions.hint.start');
      default: return null;
    }
  };
  /* 2026-12-19 (owner, evening): over a losing tower or area, the second line — time left and what keeps it (`loseText`). */
  const loseOf = (r: RgTarget): string | undefined => {
    if (mst === null || mdl === null) return undefined;
    const ids = r.kind === 'tower' ? [r.id] : r.kind === 'region' || r.kind === 'hub' ? map.nodes.get(r.key)?.towers ?? [] : [];
    return loseText(loseItems(ids, (id) => mst.towers.get(id), mdl.now), mdl.now, t, r.kind === 'tower') ?? undefined;
  };
  /** A region's (or hub's) shares for the tooltip's bar: never touched · met · conquered. */
  const shareOf = (r: RgTarget): readonly [number, number, number] | undefined => {
    if (r.kind !== 'region' && r.kind !== 'hub') return undefined;
    const n = map.nodes.get(r.key);
    if (n === undefined) return undefined;
    const c: [number, number, number] = [0, 0, 0];
    for (const id of n.towers) { if (conquered(id)) c[2] += 1; else if (lookOf(id) === 'new') c[0] += 1; else c[1] += 1; }
    return sharesOf(c);
  };
  /** Point 6: a tower not yet conquered shows its prerequisites bar in the tooltip. */
  const prereqHint = (r: RgTarget): Prereq | undefined => (r.kind === 'walker' ? (() => { const st = layers.stories.find((x) => x.id === r.id); return (st === undefined ? null : waitsOf(st)) ?? undefined; })()
    : r.kind === 'tower' && !conquered(r.id) ? prereqOf(needsOf(r.id), conquered) : undefined);
  /** In a picker, name only what a click would open or toggle at the current level. */
  const pickHintText = (r: RgTarget): string | null => {
    if (r.kind === 'region' || r.kind === 'hub') {
      const region = map.nodes.get(r.key);
      return region === undefined ? null : regionName(region);
    }
    if (r.kind === 'tower' && p.intercept?.place !== undefined) return nameOf(r.id);
    if (r.kind === 'lane' && p.intercept?.section !== undefined) return hintText(r);
    return null;
  };
  /* The tooltip follows what is under the pointer through the switch (hysteresis TIP_HOLD_MS; taps and picks switch at once). */
  const showHint = (tg: RgTarget | null, box: ScreenBox | null, now = false) => {
    const r = tg === null ? null : resolve(tg);
    const text = r === null ? null : p.intercept == null ? hintText(r) : pickHintText(r);
    const key = r === null || text === null || box === null ? '' : tipKey(r);
    window.clearTimeout(tipWait.current);
    const o = now ? { shown: tip.current.force(key), wait: 0 } : tip.current.offer(key, performance.now());
    if (o.wait > 0) { tipWait.current = window.setTimeout(() => showHint(tg, box), o.wait + 1); return; }
    if (o.shown === '' || r === null || text === null || box === null) { if (hintRef.current !== null) setHint(null); return; }
    const was = hintRef.current;
    if (was !== null && sameTarget(was.target, r)) return;
    if (p.intercept != null) { setHint({ target: r, box, text }); return; }
    const lose = loseOf(r), pq = prereqHint(r);
    setHint({ target: r, box, text, ...(shareOf(r) === undefined ? {} : { share: shareOf(r)! }), ...(lose === undefined ? {} : { lose }), ...(pq === undefined ? {} : { prereq: pq }) });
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
  /* Owner 2026-12-20: a walker's card stays over him while the map moves; a click anywhere else closes it (on the map: `pointAt`, so
     that turning or moving the map does not), and so does Escape or another view. */
  useEffect(() => { setWalkerCard(null); }, [at, tower, itemKey]);
  const walkerOpen = walkerCard !== null;
  useEffect(() => {
    if (!walkerOpen) return undefined;
    const away = (e: PointerEvent) => {
      const el = e.target as Element | null;
      if (el === null || walkerCardEl.current?.contains(el) === true || (el.closest('.rg-pillars') !== null && el.tagName === 'CANVAS')) return;
      setWalkerCard(null);
    };
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); setWalkerCard(null); } };
    document.addEventListener('pointerdown', away, true);
    window.addEventListener('keydown', key, true);
    return () => { document.removeEventListener('pointerdown', away, true); window.removeEventListener('keydown', key, true); };
  }, [walkerOpen]);
  /** What a click (or a second tap) does: the panel of the thing — the same functions as before. */
  const act = (tg: RgTarget | null) => {
    if (tg === null) return;
    switch (tg.kind) {
      case 'region': goTo(tg.key, true); return;
      /* 2026-12-19: a hub opens its region's panel (with the hub's things). */
      case 'hub': if (map.nodes.has(tg.key)) goTo(tg.key, true); return;
      case 'tower': pickTower(tg.id); return;
      case 'building': buildingTap.current(tg.id); return;
      case 'route': {
        if (layers.stories.some((x) => x.id === tg.id)) openItem({ kind: 'story', id: tg.id });
        else if (layers.lessons.some((x) => x.id === tg.id)) openItem({ kind: 'lesson', id: tg.id });
        return;
      }
      case 'lane': pickLane(tg.id); return;
      case 'walker': {
        /*
          2026-12-23 (STORY, C.6: "I touch her. The camera goes down to her, she begins to speak") — whose story can be followed goes
          in at once where the host has a stage: the camera goes down to her, her story grows out of her. Who still waits (sits) keeps
          his card: it says what is missing.
        */
        /*
          2026-12-24 (owner: "the first click tells me what his story is and whether I want to start it") — a click on any man opens his
          card first (the story's name, what it asks, „Rozpocznij"); only its button goes in (`enterWalker`).
        */
        setWalkerCard({ id: tg.id });
        return;
      }
      case 'start': houseTouched(); setHint(null); setTower(null); setLead(false); setPanel(null); setRegionPanel(false); setLane(null); setStartPanel(true); return;
      case 'ground': if (tg.water === true) goUp(); else groundTap.current(tg.x, tg.y); return;
      default:
    }
  };
  pointAt.current = (tg, box, how) => {
    if (how === 'hover') { showHint(tg, box, p.intercept != null); return; }
    window.clearTimeout(tipWait.current);
    /* An open sheet folds first (a tap on the map is the way to put it away); the next tap acts. */
    if (sheetOpenRef.current && p.intercept == null) { collapseSheet(); return; }
    const r = tg === null ? null : resolve(tg);
    /* A tower above the deepest level resolves to its region. Navigate without opening the study sheet. */
    if (p.intercept != null) {
      if (r?.kind === 'tower') pickTower(r.id);
      else if (r?.kind === 'lane') pickLane(r.id);
      else if (r?.kind === 'region' || r?.kind === 'hub') {
        if (map.nodes.has(r.key)) goTo(r.key);
      } else if (tg?.kind === 'ground' && (tg.water === true || groundMeaning(island, at, tg.x, tg.y).kind === 'up')) goUp();
      return;
    }
    /* Point 9: a story walker opens its card at once (a tap or a click). */
    if (r !== null && r.kind === 'walker') { tip.current.force(''); setHint(null); act(r); return; }
    setWalkerCard(null);
    /* A finger: the first tap on a thing shows its line, the second (on the same thing) acts. Connectors and Start only explain. */
    if (how === 'touch' && r !== null && hintText(r) !== null && (hintRef.current === null || !sameTarget(hintRef.current.target, r))) { showHint(tg, box, true); return; }
    if (r !== null && r.kind === 'connector') { showHint(tg, box, true); return; }
    tip.current.force('');
    setHint(null);
    act(r ?? tg);
  };
  /* A static hint (checks): placed at the top left. */
  const shownHint: Hint | null = hint ?? (p.initial?.hint === undefined ? null : (() => { const r = resolve(p.initial.hint); const text = r === null ? null : hintText(r); if (r === null || text === null) return null; const lose = loseOf(r); const pq = prereqHint(r); return { target: r, box: [40, 40, 60, 60] as ScreenBox, text, ...(lose === undefined ? {} : { lose }), ...(pq === undefined ? {} : { prereq: pq }) }; })());
  /* Round 3 part B: a shield per attacked tower — as many segments as the battle has questions (at least 2); won once conquered. */
  const shields = useMemo((): M3Shield[] => [...shieldLog].map(([tw, ev]) => ({ key: `${tw}:${ev.length}`, tower: tw, segments: Math.max(2, battle(tw).questions), events: ev, won: conquered(tw) })), [shieldLog]); // eslint-disable-line react-hooks/exhaustive-deps
  /* 2026-12-19 (owner): the thing the tooltip names has its border lit (same switch, so they never disagree). */
  const olKey = hint === null ? '' : tipKey(hint.target);
  const outline = useMemo((): MapOutline | null => (olKey === '' ? null : { key: olKey, lines: outlineOf(island.fields, olKey, (leaf) => pathTo(map, leaf)) }), [olKey, island, map]);
  /* The share bar of a hint: its widths as custom properties (set from a ref, no inline style). */
  const hintShare = shownHint?.share;
  const hintEl = shownHint === null ? null : (
    <div className="rg-hint" role="status" data-rg-hint={shownHint.target.kind} data-rg-hint-key={tipKey(shownHint.target)} data-rg-hint-len={shownHint.text.length}
      ref={(el) => { tipEl.current = el; placeTip(el, shownHint); }}>
      <span>{shownHint.text}</span>
      {shownHint.lose !== undefined && <span className="rg-hint-lose" data-rg-hint-lose="">{shownHint.lose}</span>}
      {shownHint.prereq !== undefined && <PrereqBar prereq={shownHint.prereq} t={t} />}
      {hintShare !== undefined && (
        <span className="rg-hint-bar" aria-hidden="true">
          <i className="is-done" ref={(el) => { el?.style.setProperty('--w', `${hintShare[2]}%`); }} /><i className="is-met" ref={(el) => { el?.style.setProperty('--w', `${hintShare[1]}%`); }} />
        </span>
      )}
    </div>
  );

  /* Point 9: the walker's card — the story's title and summary, one large button to start it (the same way as its route). Map3D places it
     over the walking man in every frame. */
  /* 2026-12-23 (STORY, C.6) — whose story can be followed goes in where the host has a stage: the camera goes down to him, the story grows out of him. */
  const enterWalker = (id: string, ready: boolean) => {
    if (ready && p.enterItem !== undefined) {
      lastFly.current = null;
      pillars.current?.downTo(id);
      if (p.enterItem('story', id, 'walker')) return;
    }
    openItem({ kind: 'story', id });
  };
  const walkerStory = walkerCard === null ? undefined : layers.stories.find((x) => x.id === walkerCard.id);
  /* Owner 2026-12-20: a waiting story says what is missing; its large button leads to the next missing tower (one that can be attacked
     now, else the lowest), the story itself stays open to look at. */
  const walkerWaits = walkerStory === undefined ? null : waitsOf(walkerStory);
  const walkerRoute = walkerStory === undefined ? undefined : layer.wanderers?.find((r) => r.id === walkerStory.id);
  const walkerMark = walkerRoute?.mark === undefined ? null : { mark: walkerRoute.mark, colour: `rgb(${walkerRoute.colour.join(', ')})` };
  const walkerThrough = walkerStory === undefined ? [] : [...new Set(walkerStory.stations.map((s) => s.tower))];
  const lacking = walkerStory === undefined || walkerWaits === null ? [] : [...walkerStory.missing].sort((a, b) => Number(readyOf(b)) - Number(readyOf(a)) || (order.get(a) ?? 0) - (order.get(b) ?? 0));
  const walkerEl = walkerCard === null || walkerStory === undefined ? null : (
    <div className="rg-hint rg-walker-card" role="dialog" aria-label={t('cogitaRegions.walker.label', { name: walkerStory.name })} data-rg-walker={walkerStory.id} data-rg-walker-waits={walkerWaits === null ? undefined : lacking.length} ref={walkerCardEl}>
      {/* 2026-12-24 (owner: "the first click tells me what his story is") — his badge (the same letters and colour as over his head), the name, what it asks, where it goes, how far */}
      <span className="rg-walker-head">
        {walkerMark !== null && <span className="rg-walker-badge" aria-hidden="true" data-rg-walker-mark={walkerMark.mark} ref={(el) => { if (el !== null) el.style.background = walkerMark.colour; }}>{walkerMark.mark}</span>}
        <strong>{walkerStory.name}</strong>
      </span>
      {walkerStory.question !== undefined && walkerStory.question !== walkerStory.name && <span>{walkerStory.question}</span>}
      {walkerThrough.length > 0 && <span className="rg-walker-more" data-rg-walker-through={walkerThrough.length}>{t('cogitaRegions.walker.through', { list: `${list(walkerThrough.slice(0, THROUGH_SHOWN))}${walkerThrough.length > THROUGH_SHOWN ? ' …' : ''}` })}</span>}
      {walkerStory.progress !== undefined && (walkerStory.progress.done || walkerStory.progress.partsDone > 0) && (
        <span className="rg-walker-more" data-rg-walker-walked={walkerStory.progress.done ? 'done' : walkerStory.progress.partsDone}>
          {walkerStory.progress.done ? t('cogitaRegions.walker.finished') : t('cogitaRegions.walker.walked', { done: walkerStory.progress.partsDone, total: walkerStory.progress.partsTotal })}
        </span>
      )}
      {walkerWaits !== null && <>
        <span data-rg-walker-lacks="">{t('cogitaRegions.walker.lacks', { list: `${list(lacking.slice(0, LACKS_SHOWN))}${lacking.length > LACKS_SHOWN ? ' …' : ''}` })}</span>
        <PrereqBar prereq={walkerWaits} t={t} />
      </>}
      <span className="rg-actions">
        {lacking[0] !== undefined && (
          <button type="button" className="wk-btn" data-rg-walker-first={lacking[0]} onClick={() => { setWalkerCard(null); pickTower(lacking[0]!); }}>
            {t('cogitaRegions.walker.first', { name: short(lacking[0]) })}
          </button>
        )}
        <button type="button" className={`wk-btn${walkerWaits === null ? '' : ' wk-btn-line is-small'}`} data-rg-walker-open="" onClick={() => { setWalkerCard(null); enterWalker(walkerStory.id, walkerWaits === null); }}>
          {t(walkerWaits === null ? 'cogitaRegions.walker.start' : 'cogitaRegions.walker.look')}
        </button>
      </span>
    </div>
  );

  const crumbs = (
    <nav className="rg-crumbs" aria-label={t('cogitaRegions.crumbs.label')} data-rg-level={tower !== null ? 'tower' : node === null ? 'world' : node.children.length > 0 ? 'region' : 'towers'} data-rg-depth={path.length}>
      <button type="button" className={`rg-crumb${at === null && tower === null ? ' is-on' : ''}`} onClick={() => (at === null && tower === null ? (setPanel(null), setStartPanel(false), setRegionPanel((v) => !v)) : goTo(null))} data-rg-crumb="world">{p.worldName !== undefined && p.worldName !== '' ? p.worldName : t('cogitaRegions.crumbs.world')}</button>
      {path.map((k, i) => {
        const r = map.nodes.get(k)!;
        const last = i === path.length - 1;
        return (
          <span key={k} className="rg-crumbpart">
            <span className="rg-sep" aria-hidden="true">›</span>
            <button type="button" className={`rg-crumb${last && tower === null ? ' is-on' : ''}`} onClick={() => (last ? (setTower(null), setLead(false), setPanel(null), setRegionPanel(true), fly(boxOf(k))) : goTo(k))} data-rg-crumb={k}>{regionName(r)}</button>
          </span>
        );
      })}
      {tower !== null && <>
        <span className="rg-sep" aria-hidden="true">›</span>
        <span className="rg-crumb is-on" data-rg-crumb="tower">{short(tower)}</span>
      </>}
    </nav>
  );

  const lensBar = (
    <div className="rg-lensbar" data-rg-lens={lens}>
      <div className="rg-lenses" role="group" aria-label={t('cogitaRegions.lens.label')}>
        {LENSES.map((l) => (
          <button key={l} type="button" className={`rg-lens${lens === l ? ' is-on' : ''}${emptyNote(l) !== null ? ' is-empty' : ''}`} aria-pressed={lens === l} onClick={() => { setLens(l); setPanel(null); }} title={emptyNote(l) ?? t(`cogitaRegions.lens.says.${l}`)} data-rg-lens-pick={l}>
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
  const legendRows: { key: string; icon: ReactNode; use?: boolean }[] = [
    { key: 'roleStructure', icon: swatch('structure') },
    { key: 'roleChain', icon: swatch('chain') },
    { key: 'roleKnowledge', icon: swatch('knowledge') },
    { key: 'roleChoice', icon: swatch('choice') },
    { key: 'roleAttention', icon: swatch('attention') },
    { key: 'roleObstacle', icon: swatch('obstacle') },
    /* 2026-12-19 (owner, evening): ownership has its own colours — mine orange-red, losing red; a region's hue never says whose it is. */
    { key: 'roleMine', icon: swatch('mine') },
    { key: 'roleLosing', icon: swatch('losing', '6 3') },
    { key: 'roleClass', icon: swatch('klass'), use: lessonIds.size > 0 || layers.lessons.length > 0 },
    { key: 'roleStory', icon: icon(<><path d="M3 9h18" stroke={rgbCss(roleColour('story', 'dark'))} strokeWidth={4} /><path d="M3 16h18" stroke={rgbCss(roleColour('story2', 'dark'))} strokeWidth={4} /></>), use: hasRoutes },
    { key: 'roleRegion', icon: icon(<><path d="M2 6h10v12H2z" fill={rgbCss(groupTint(0, 0, 'dark'))} /><path d="M12 6h10v12H12z" fill={rgbCss(groupTint(1, 0, 'dark'))} /></>) },
    { key: 'hub', icon: icon(<><circle cx="12" cy="12" r="8" className="rg-lg-line" /><circle cx="12" cy="12" r="3" fill={rgbCss(roleColour('knowledge', 'dark'))} /></>), use: island.hubs.size > 0 },
    /* 2026-12-19 (map round 4): the ground is territory — four states of a field, the frontier, three levels of border. */
    { key: 'ownHeld', icon: icon(<><path d="M3 6h18v12H3z" fill={rgbCss(mixRgb(hueOf(map.regions[0]?.key ?? ''), roleColour('mine', 'dark'), 0.16))} /><path d="M4.5 7.5h15v9h-15z" fill="none" stroke={rgbCss(roleColour('mine', 'dark'))} strokeWidth={3} /></>) },
    { key: 'ownContested', icon: icon(<path d="M3 6h18v12H3z" fill={rgbCss(mixRgb(hueOf(map.regions[0]?.key ?? ''), roleColour('losing', 'dark'), 0.45))} />) },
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
    { key: 'helpers', use: shown.figures, icon: icon(<><circle cx="5" cy="9" r="2.2" className="rg-lg-full" /><path d="M2 17q3-6 6 0z" className="rg-lg-full" /><circle cx="12" cy="9" r="2.2" className="rg-lg-half" /><path d="M9 17q3-6 6 0z" className="rg-lg-half" /><circle cx="19" cy="9" r="2.2" className="rg-lg-line" /><path d="M16 17q3-6 6 0z" className="rg-lg-line" /></>) },
    { key: 'badge', icon: icon(<><path d="M2 9h9v6H2z" className="rg-lg-strong" /><path d="M11 9h6v6h-6z" className="rg-lg-weak" /><path d="M17 9h5v6h-5z" className="rg-lg-line" /></>) },
    { key: 'goal', icon: icon(<path d="M8 21V4h9l-3 3.5 3 3.5H8" className="rg-lg-goal" />) },
    { key: 'start', icon: icon(<path d="M5 20V12l7-6 7 6v8z" className="rg-lg-inkfill" />) }
  ];

  const legend = (
    <section className="rg-legend" aria-label={t('cogitaRegions.legend.title')} data-rg-legend={legendOpen ?? ''} onClick={() => { if (legendOpen === 'auto') setLegendOpen('open'); }}>
      <header className="rg-ptop">
        <h3>{t('cogitaRegions.legend.title')}</h3>
        <button type="button" className="rg-close" aria-label={t('common.close')} onClick={(e) => { e.stopPropagation(); setLegendOpen(null); }}>×</button>
      </header>
      <ul>{legendRows.filter((r) => r.use !== false).map((r) => <Fragment key={r.key}><li data-rg-legend-row={r.key}>{r.icon}<span>{t(`cogitaRegions.legend.${r.key}`)}</span></li>{r.key === 'hub' && <HubLegendRows depth={hubDepth(island)} />}</Fragment>)}</ul>
    </section>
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
          {leadHref === null ? <button type="button" className="wk-btn wk-btn-line" disabled data-rg-lead-class="">{t('cogitaRegions.route.lead')}</button>
            : <a className="wk-btn wk-btn-line" href={leadHref} data-rg-lead-class={session ?? ''}>{t('cogitaRegions.route.lead')}</a>}
        </div>
        {leadHref === null && <p className="rg-note" data-rg-lead-none="">{t('cogitaRegions.route.leadNone')}</p>}
      </>
    );
  };

  /* Trenuj / Atakuj of a region (every level, ROOT included): the model's panel, the self-rating, the attack and its result. */
  const playFor = (key: string, peek: boolean): ReactNode => (mdl === null || p.play == null ? null : (
    <RegionPlay key={`${key}:${autoAttack === key ? 'a' : 'p'}`} model={mdl} region={key} nameOf={playName} hideName peek={peek} onMode={onPlayMode} learner={p.play.learner} cardsByGroup={p.play.cardsByGroup}
      {...(p.play.lang === undefined ? {} : { lang: p.play.lang })} {...(autoAttack === key ? { start: 'attack' as const } : {})}
      onTrain={p.play.onTrain} onClose={() => { setAutoAttack(null); setShieldLog(new Map()); }}
      onAnswer={(tw, right, hinted) => setShieldLog((m) => new Map(m).set(tw, [...(m.get(tw) ?? []), ...(hinted === true ? ['hint' as const] : []), right ? 'right' as const : 'wrong' as const])) } />
  ));
  const stories = useMemo((): StoryOffer[] => layers.stories.map((x) => ({ story: x.id, ...(x.progress?.at === undefined ? {} : { part: x.progress.at }), needs: x.required, done: x.progress?.done === true })), [layers]);
  const sitBar = mdl === null || p.play == null || !p.canLearn ? null : (
    <SituationsBar model={mdl} at={at} stories={stories} nameOf={(id) => (layers.stories.find((x) => x.id === id)?.name ?? playName(id))}
      onDefend={(region, towers) => { const keys = towers.flatMap((id) => state.places.get(id)?.cards ?? []); p.act.review(keys, t('cogitaRegions.region.reviewTitle', { name: playName(region) })); }}
      onAttack={(region) => { setAutoAttack(region); goTo(region, true); }} onStory={(story) => openItem({ kind: 'story', id: story })} />
  );

  /* -- The sheet: one panel for what is focused (a tower, an item, Start, a region, the world) --------------------------------------- */
  const canPlay = mdl !== null && p.play != null;
  /** What the sheet is about, and whether it has anything to show at rest (else it opens at once). */
  const focusKey: { readonly key: string; readonly rests: boolean } | null = p.intercept != null ? null
    : station !== null && tower !== null ? { key: `place:${tower}`, rests: p.canLearn && towerButtons(tower).length > 0 }
      : panel !== null && tower === null ? { key: `${panel.kind}:${panel.id}`, rests: panel.kind === 'story' }
        : startPanel && tower === null && panel === null && !regionPanel ? { key: 'start', rests: true }
          : regionPanel && node !== null && tower === null && panel === null ? { key: `region:${node.key}`, rests: canPlay }
            : canPlay && tower === null && panel === null && !startPanel && (map.nodes.size === 0 || (regionPanel && node === null)) ? { key: 'world', rests: true }
              : null;
  const sheetState: SheetState = focusKey === null ? 'peek' : sheetSt !== null && sheetSt.key === focusKey.key ? sheetSt.s : focusKey.rests ? 'peek' : 'half';
  const running = playMode === 'run' && focusKey !== null;
  sheetKeyRef.current = focusKey?.key ?? '';
  sheetOpenRef.current = focusKey !== null && sheetState !== 'peek' && !running;
  const setSheetState = (s: SheetState) => setSheetSt({ key: sheetKeyRef.current, s });
  const peekNow = sheetState === 'peek';

  /** The station of a tower: its own actions at rest; the battle, the stations it stands in and the way when pulled up. */
  const stationSpec = (id: string, rows: readonly Row[]): SheetSpec => {
    const ps = state.places.get(id);
    const look = lookOf(id);
    const btns = p.canLearn ? towerButtons(id) : [];
    const bt = battle(id);
    const ch = chainMarkOf(island, id, needsOf, buildsOf, conquered, begunOf);
    return {
      key: `place:${id}`, panel: 'station', attrs: { 'data-rg-station': id }, title: nameOf(id),
      badge: <span className="rg-badge" data-rg-look={look}>{t(`cogitaRegions.look.${look}`)}</span>,
      /*
        2026-12-23 (STORY, C6-4 "calm on a phone") — A TOWER'S BUTTONS STAND ONCE: on a narrow map in the sheet at the bottom (in reach of
        the thumb; the buttons over the tower are then left out), on a wide one over the tower (the panel keeps its name and state).
        The same button either way (its data, its preview of the way on hover).
      */
      peek: btns.length === 0 || !narrow ? undefined : (
        <div className="rg-actions rg-peek-actions">
          {btns.map((b) => (
            <button key={b.key} type="button" className={`wk-btn${b.line === true ? ' wk-btn-line' : ''}${b.small === true ? ' is-small' : ''}`} title={b.title}
              onClick={() => { b.peek?.(false); b.onClick(); }} onPointerEnter={() => b.peek?.(true)} onPointerLeave={() => b.peek?.(false)} onFocus={() => b.peek?.(true)} onBlur={() => b.peek?.(false)}
              data-rg-action={b.key} {...Object.fromEntries(Object.entries(b.data ?? {}).map(([k, v]) => [`data-${k}`, v]))}>{b.label}</button>
          ))}
        </div>
      ),
      body: (
        <>
          {/* Round 5: the size of the battle — questions, minutes, the smaller way in; who already helps. */}
          <p className="rg-state" data-rg-battle={bt.size} data-rg-battle-questions={bt.questions} data-rg-battle-minutes={bt.minutes} data-rg-battle-smaller={bt.smaller}>
            {bt.size === 'none' ? t('cogitaRegions.battle.none') : t('cogitaRegions.battle.questions', { count: bt.questions, time: timeText(bt.minutes) })}
            {bt.size !== 'none' && bt.smaller > 0 ? ` ${t('cogitaRegions.battle.smaller', { count: bt.smaller })}` : ''}
          </p>
          {!conquered(id) && <p className="rg-state" data-rg-prereq-row=""><PrereqBar prereq={prereqOf(needsOf(id), conquered)} t={t} /></p>}
          {ch !== null && ch.helpers.length > 0 && <p className="rg-note" data-rg-helpers={`${ch.counts.full},${ch.counts.half},${ch.counts.hollow}`}>{t('cogitaRegions.battle.helpers', { full: ch.counts.full, half: ch.counts.half, hollow: ch.counts.hollow })}</p>}
          <h4>{t('cogitaRegions.station.title')}</h4>
          {rows.length === 0 ? <p className="rg-note">{t('cogitaRegions.station.nothing')}</p> : rowsOf(rows, 'data-rg-station-row')}
          <p className="rg-state">
            {t(`cogitaRegions.look.${look}`)}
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
              <ul className="rg-rows">{l.needs.map((id) => towerRow(id, t(`cogitaRegions.look.${lookOf(id)}`), l.missingTowers.includes(id) ? ' is-missing' : ''))}</ul>
            </>}
            {l.uses.length > 0 && <>
              <h4>{t('cogitaRegions.labPanel.uses')}</h4>
              <ul className="rg-rows">{l.uses.map((id) => towerRow(id, t(`cogitaRegions.look.${lookOf(id)}`)))}</ul>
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
  const startSpec = (): SheetSpec => ({
    key: 'start', panel: 'start', title: t('cogitaWorld.map.start'), close: () => setStartPanel(false),
    peek: (
      <div className="rg-actions">
        {houseButtons().map((b) => <button key={b.key} type="button" className={`wk-btn${b.line === true ? ' wk-btn-line' : ''}${b.small === true ? ' is-small' : ''}`} title={b.title} onClick={b.onClick} data-rg-action={b.key}>{b.label}</button>)}
      </div>
    )
  });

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
      ...(canPlay ? { peek: playFor(r.key, peekNow) } : {}),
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

  const spec: SheetSpec | null = focusKey === null ? null
    : station !== null && tower !== null ? stationSpec(tower, station)
      : panel !== null && tower === null ? itemSpec(panel)
        : focusKey.key === 'start' ? startSpec()
          : focusKey.key === 'world' ? { key: 'world', panel: 'world', title: playName(ROOT), peek: playFor(ROOT, peekNow), close: () => setRegionPanel(false) }
            : node !== null ? regionSpec(node) : null;

  /* Popovers of the top bar fold with Escape and a tap outside (captured: before the full page's own Escape). */
  const popRef = useRef<HTMLDivElement | null>(null);
  const popOpen = lensOpen || debugOpen;
  useEffect(() => {
    if (!popOpen) return undefined;
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); setLensOpen(false); setDebugOpen(false); } };
    const away = (e: PointerEvent) => { const el = e.target instanceof Element ? e.target : null; if (el !== null && el.closest('[data-rg-pop]') === null) { setLensOpen(false); setDebugOpen(false); } };
    window.addEventListener('keydown', key, true);
    document.addEventListener('pointerdown', away, true);
    return () => { window.removeEventListener('keydown', key, true); document.removeEventListener('pointerdown', away, true); };
  }, [popOpen]);

  return (
    <div className="rg-map" data-rg-map="" data-rg-regions={map.regions.length} data-rg-sources={map.sources.join(' ')} data-rg-hash={island.hash}>
      <div ref={stageRef} onPointerMove={onStagePointer} onPointerDown={(e) => { kbdTip.current = false; onStagePointer(e); }} onFocus={onStageFocus} onBlur={onStageBlur} className={`rg-stage${narrow ? ' is-narrow' : ' is-wide'}${p.compact === true ? ' is-compact' : ''}`} data-rg-focus={at ?? ''} data-rg-item={itemKey} data-rg-focus-level={level} data-rg-layout={narrow ? 'narrow' : 'wide'}>
        <div className="rg-pillars" data-rg-pillars="" data-rg-towers={map.towers.size}>
          <MapStage ref={pillars} scene={scene} pillarWidth={p.pillarWidth} heightScale={p.heightScale} t={t} island={island} focusRegion={at} onShown={setShown}
            regions={layer} outline={outline} walkerCard={walkerAt} shields={shields} chosen={tower} goal={p.goal} focus={focus} route={route} faint={faint} lit={stageSet ?? p.modeLit ?? null}
            compact={p.compact === true} full following={p.following === true} follow={p.follow ?? null} {...(p.onCamera === undefined ? {} : { onCamera: p.onCamera })}
            playback={p.playback ?? null} {...(p.onPlayback === undefined ? {} : { onPlayback: p.onPlayback })} hold={p.hold === true} playAfter={p.playAfter ?? 0}
            tasks={p.tasks ?? null} portals={p.portals ?? null} hiddenLanes={p.hiddenLanes ?? null}
            onPick={pickTower} onPickLane={pickLane} {...(p.onDrawn === undefined ? {} : { onDrawn: p.onDrawn })} {...(p.labStages === undefined ? {} : { labStages: p.labStages })}
            towerActions={tower !== null && p.canLearn && p.intercept == null && !(narrow && spec?.key === `place:${tower}`) ? { place: tower, buttons: towerButtons(tower) } : null} />
        </div>

        {/* r8 Part 1: the top bar — the way back (breadcrumb), then the situations, the layer, the legend and the host's buttons. */}
        <header ref={popRef} className="rg-top" data-rg-edge="top" data-rg-top="">
          {/* r7: one back step per DEPTH (keyed by depth, not by region or tower): moving to a sibling region or choosing another tower keeps
              the step — a remount would drop and re-push it, and the browser's late "back" for the dropped step would close the new one. */}
          {path.map((k, i) => <LevelBack key={`l:${i}`} onBack={() => goTo(map.nodes.get(k)?.parent ?? null)} />)}
          {tower !== null && <LevelBack key="t" onBack={() => { setTower(null); setLead(false); fly(boxOf(at)); }} />}
          {panel !== null && tower === null && <LevelBack key="i" onBack={() => setPanel(null)} />}
          {startPanel && <LevelBack key="start" onBack={() => setStartPanel(false)} />}
          {sheetOpenRef.current && <LevelBack key="sheet" onBack={() => setSheetState('peek')} />}
          {crumbs}
          <div className="rg-tools">
            {sitBar}
            <div className="rg-popwrap" data-rg-pop="">
              <button type="button" className={`rg-chip${lens !== 'map' ? ' is-on' : ''}`} aria-expanded={lensOpen} aria-haspopup="true" aria-label={`${t('cogitaRegions.lens.label')}: ${t(`cogitaRegions.lens.${lens}`)}`} onClick={() => { setDebugOpen(false); setLensOpen((v) => !v); }} data-rg-lens-chip="">
                {t(`cogitaRegions.lens.${lens}`)}<span aria-hidden="true"> ▾</span>
              </button>
              <div className="rg-pop rg-lenspop" hidden={!lensOpen}>{lensBar}</div>
            </div>
            {p.mapCheck && (
              <div className="rg-popwrap" data-rg-pop="">
                <button type="button" className={`rg-chip${debugOpen ? ' is-on' : ''}`} aria-expanded={debugOpen} aria-haspopup="true" onClick={() => { setLensOpen(false); setDebugOpen((v) => !v); }} data-rg-debug-chip="">{t('cogitaRegions.debug.title')}</button>
              </div>
            )}
            <button type="button" className={`rg-legendbtn${legendOpen !== null ? ' is-on' : ''}`} aria-label={t('cogitaRegions.legend.title')} aria-expanded={legendOpen !== null} onClick={() => setLegendOpen((x) => (x === null ? 'open' : null))} data-rg-legend-btn="">?</button>
            {p.corner}
          </div>
        </header>
        {hintEl}
        {walkerEl}
        {legendOpen !== null && legend}
        {tourAt !== null && <MapTour at={tourAt} t={t} onAt={tourStep} onClose={tourEnd} />}
        {p.tour?.arrow === true && tourAt === null && !startPanel && <HouseArrow t={t} locate={() => pillars.current?.spot('home', '') ?? null} />}
        {p.mapCheck && (
          <section className="rg-debug" aria-label={t('cogitaRegions.debug.title')} data-rg-debug="" hidden={!debugOpen}>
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
                    <button type="button" className="rg-checkrow" onClick={() => focusWarning(w)} data-rg-warning={w.code}>{w.message}</button>
                    {w.ids.length > 0 && <span className="rg-checkids">{t('cogitaRegions.viewCheck.about', { list: w.ids.slice(0, 6).join(', ') })}</span>}
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}
        {p.under !== null && p.under !== undefined && <div className="rg-under" data-rg-edge="bottom" data-rg-under="">{p.under}</div>}
        {spec !== null && (
          <MapSheet t={t} title={spec.title} panel={spec.panel} {...(spec.attrs === undefined ? {} : { attrs: spec.attrs })} {...(spec.badge === undefined ? {} : { badge: spec.badge })}
            state={sheetState} onState={setSheetState} onClose={spec.close} narrow={narrow} run={running} bare={playMode === 'result' || playMode === 'self'} flat={spec.key === 'start' || (spec.body === undefined && spec.key !== 'world')}
            {...(spec.peek === undefined ? {} : { peek: spec.peek })}>
            {spec.body}
          </MapSheet>
        )}
      </div>
    </div>
  );
});
