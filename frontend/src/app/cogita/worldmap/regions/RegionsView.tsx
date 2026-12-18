/**
 * 2026-12-17/18 — THE REGIONS VIEW ("regiony (test)"): a second, display-only view of the same world, next to the classic map, so the
 * owner can compare. Chosen in the ☰ menu, kept only in React state (every opening shows the classic map), writes nothing itself —
 * its buttons are the classic map's own actions (`learnerButtons`, `PanelActions`, the existing placement step).
 *
 * Round 3 — ONE ISLAND, ONE CAMERA. The whole world is one island (`rgIsland.ts`: computed once, cached by its input hash) drawn by
 * the classic renderer (`WorldPillars` with a `RegionLayer`, `rgDraw.ts`). Every tower, region, building and road keeps its place.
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
 */

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

import type { T } from '../../../core/i18n';
import { useBackStep } from '../../../chat/backStep';
import { TowerLayers } from '../../worksheet/LayerLinks';
import type { PanelActions } from '../WorldPanels';
import { WorldPillars, type PillarsHandle, type TowerButton } from '../WorldPillars';
import { oklch, type LineColour, type Rgb } from '../wmColors';
import { nodeFocus, routeFocus, type RouteFocus } from '../wmFocus';
import { plan as planRoute } from '../wmPlan';
import { sceneOf, type Scene } from '../wmScene';
import { dueOf, readyNow } from '../wmViews';
import type { WorldState } from '../wmState';
import type { Lines, World } from '../wmTypes';
import { cellAt, leaky, pathTo, type RgRegion } from './rgBuild';
import { viewChecks, type ViewWarning } from './rgChecks';
import type { RegionLayer } from './rgDraw';
import { layersOf, storyPositionOf, type MapLayers } from './rgLayers';
import { LENSES, regionProgress, towerLook, type Lens, type LensLine, type TowerLook } from './rgLenses';
import { towerFocus } from './rgScene';
import { badgeOf, focusLevel, homeRegionOf, islandExtent, itemTowers, regionLayerOf, topIndexOf, viewScene, type LayerItem } from './rgView';
import { shortName, wrapName } from './rgShort';
import type { RegionsData } from './useRegionsData';
import './regions.css';

export interface RegionsViewProps {
  readonly data: RegionsData;
  readonly world: World;
  readonly lines: Lines;
  readonly state: WorldState;
  readonly t: T;
  readonly nameOf: (id: string) => string;
  /** The colours of the lines (the classic map's `useMapLook().colours`). */
  readonly lineColour: ReadonlyMap<string, LineColour>;
  /** The classic pillar width and height scale. */
  readonly pillarWidth: number;
  readonly heightScale: number;
  /** The name of the world (the first crumb). */
  readonly worldName?: string;
  /** The classic map's camera key (the pillars here get their own and never store it). */
  readonly memoryKey?: string;
  /** The buttons over a tower in the classic map (`learnerButtons(...).tower`). */
  readonly buttons: (id: string) => readonly TowerButton[];
  readonly canLearn: boolean;
  readonly act: PanelActions;
  /** The existing placement step ("explore") scoped to these towers; null: not available here. */
  readonly explore: ((towers: readonly string[], title: string) => void) | null;
  readonly goal: string | null;
  readonly levels: number;
  /** Authors only: the region check and „Sprawdzenie widoku". */
  readonly debug: boolean;
  /** Where the learner is in an episode (`positionFor(progress.positions, EPISODE_POSITION(id))`); absent: no learner. */
  readonly storyAt?: (episode: string) => { readonly step?: string; readonly done?: boolean } | undefined;
  /** The way card of a running navigation (the classic map's own). */
  readonly under: ReactNode;
  /** Where the view opens (default: the world, lens "map") — for static renders in checks. */
  readonly initial?: { readonly at?: string; readonly lens?: Lens; readonly choice?: string; readonly regionPanel?: boolean; readonly tower?: string; readonly lead?: boolean; readonly item?: LayerItem; readonly badge?: string };
  /**
   * Round 4 — where a route is played alone ("self") or led in class ("lead"): the existing episode / class session screens
   * (`href('odcinki', id)`, `href('zajecia', id, 'sam')`, `href('zajecia', session)`); null: not available.
   */
  readonly routeLink?: (to: 'self' | 'lead', id: string, lesson: boolean) => string | null;
  /** Writers of the base (the existing role check, `writes`): may mark today's lesson (a highlight, never stored). */
  readonly teacher?: boolean;
  /** For checks: the layer handed to the renderer, each time it changes. */
  readonly onLayer?: (layer: RegionLayer, scene: Scene) => void;
}

/** The region colours (one per top region, in order). */
export const RG_COLOURS: readonly Rgb[] = ['#2a78d6', '#eb6834', '#1baf7a', '#c98500', '#d55181', '#3f8f2a', '#6250d6', '#c94544']
  .map((h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)] as const);
const FALLBACK = oklch(0.5, 0.05, 250);
const EMPTY: ReadonlySet<string> = new Set();

/** A row of a panel that leads somewhere: a lens (and its choice), optionally an item to focus. */
type Pick = { readonly lens: Lens; readonly id: string | null; readonly item?: LayerItem };
type Row = { readonly key: string; readonly text: string; readonly pick: Pick | null };

/** While mounted, "back" (phone / browser) calls `onBack` — one per level opened. */
function LevelBack({ onBack }: { readonly onBack: () => void }) {
  useBackStep(onBack);
  return null;
}

const LENS_OF: Readonly<Record<LayerItem['kind'], Lens>> = { story: 'stories', path: 'paths', lesson: 'lesson', lab: 'map' };
const NO_IDS: ReadonlySet<string> = new Set();
const NO_LEAD: ReadonlyMap<string, string> = new Map();

/** The badge card: which region, where (screen px in the stage) and how it was opened. */
type BadgeAt = { readonly key: string; readonly x: number; readonly y: number; readonly how: 'tap' | 'hover' };

export function RegionsView(p: RegionsViewProps) {
  const { data, world, lines, state, t, nameOf } = p;
  const { island, map } = data;
  const S = island.scale;
  const pillars = useRef<PillarsHandle | null>(null);
  const [at, setAt] = useState<string | null>(p.initial?.at ?? (p.initial?.item === undefined ? null : homeRegionOf(map, data.layers, p.initial.item)));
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
  const badgeLeave = useRef(0);
  const [badgeAt, setBadgeAt] = useState<BadgeAt | null>(p.initial?.badge === undefined ? null : { key: p.initial.badge, x: 120, y: 80, how: 'tap' });
  /** Today's lesson (a writer marks it): a highlight in this session only. */
  const [today, setToday] = useState<string | null>(null);
  /** A focus change that comes with its own flight (an item, a tower): the region's flight is skipped once. */
  const ownFlight = useRef(false);

  /* -- Names, colours, looks ------------------------------------------------------------------------------------------------ */
  const short = (id: string): string => shortName(nameOf(id), data.hints.short.get(id));
  const regionName = (r: RgRegion): string => r.name ?? t('cogitaRegions.region.around', { name: short(r.central) });
  const looks = useMemo(() => {
    const m = new Map<string, TowerLook>();
    for (const id of map.towers.keys()) m.set(id, towerLook(state.places.get(id), dueOf(state, id).length));
    return m;
  }, [map, state]);
  const lookOf = (id: string): TowerLook => looks.get(id) ?? 'new';
  const conquered = (id: string): boolean => state.places.get(id)?.conquered === true;
  const progressOf = (r: RgRegion) => regionProgress(r.towers, lookOf, conquered);
  /* Per tower and per region: the top region (its colour). */
  const topIndex = useMemo(() => topIndexOf(map), [map]);
  const hueOf = (key: string): Rgb => RG_COLOURS[(topIndex.get(key) ?? 0) % RG_COLOURS.length]!;
  const itemName = (id: string): string => data.names.get(id)?.name ?? id;

  /* -- The layers with the learner's state (what is conquered, where in each story) — never moves anything ------------------ */
  const layers: MapLayers = useMemo(() => {
    const storyAt = p.storyAt;
    return layersOf({
      ...data.layerInput, conquered: (id) => state.places.get(id)?.conquered === true,
      ...(storyAt === undefined ? {} : { storyAt: (id: string) => { const ep = data.episodeIns.get(id); return ep === undefined ? undefined : storyPositionOf(ep, storyAt(id)); } })
    });
  }, [data.layerInput, data.episodeIns, state, p.storyAt]);

  /* -- The scene: the classic one on the island's geometry (same heights, discs, roads as the classic map computes) ---------- */
  const extent = useMemo(() => islandExtent(island), [island]);
  const baseScene = useMemo(() => sceneOf(world, lines, state, island.geometry, { placeColour: hueOf, lineColour: p.lineColour, fallback: FALLBACK }), [world, lines, state, island, p.lineColour, topIndex]); // eslint-disable-line react-hooks/exhaustive-deps
  const scene = useMemo(() => viewScene(baseScene, island, extent, lines, tower), [baseScene, tower, island, extent, lines]);

  /* -- Lenses: episodes (and the self-study flows), question paths, lessons, stages -------------------------------------------- */
  type Listed = { readonly id: string; readonly name: string; readonly towers: readonly string[] };
  const lensLists: Readonly<Record<'stories' | 'paths' | 'lesson', readonly Listed[]>> = useMemo(() => ({
    stories: [...layers.stories.map((s) => ({ id: s.id, name: s.name, towers: s.stations.map((x) => x.tower) })), ...data.stories.map((f) => ({ id: f.id, name: f.name, towers: f.stops.map((x) => x.tower) }))],
    paths: layers.paths.map((x) => ({ id: x.id, name: x.name, towers: x.steps })),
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
  const lensId = lens === 'stories' || lens === 'paths' || lens === 'lesson' ? chosenId(lens) : null;
  const flow: LensLine | null = lens === 'stories' ? data.stories.find((x) => x.id === lensId) ?? null : null;
  /* Round 4: at the island nothing below a region is shown — a lens draws its item only inside a focused region. */
  const lensItem: LayerItem | null = lensId === null || flow !== null || at === null ? null
    : lens === 'stories' ? { kind: 'story', id: lensId } : lens === 'paths' ? { kind: 'path', id: lensId }
      : lens === 'lesson' ? (layers.stories.some((s) => s.id === lensId) ? { kind: 'story', id: lensId } : { kind: 'lesson', id: lensId }) : null;
  const item: LayerItem | null = tower !== null ? null : panel ?? lensItem;
  const stageId = lens === 'stage' ? chosenId('stage') : null;
  const stageSet = stageId !== null ? data.tags.below(stageId) : null;

  /* -- Focus: the region, the chosen tower, "lead me here" ------------------------------------------------------------------ */
  const allTowers = useMemo(() => new Set(map.towers.keys()), [map]);
  const order = useMemo(() => new Map(world.order.map((id, i) => [id, i] as const)), [world]);
  const leadFocus = useMemo((): RouteFocus | null => {
    if (tower === null || !lead || !world.places.has(tower)) return null;
    if (state.places.get(tower)?.conquered === true) return nodeFocus(state, lines, tower);
    return routeFocus(planRoute(state, tower), state, lines);
  }, [tower, lead, state, lines, world]);
  const flowSections = useMemo(() => (flow === null ? null : new Set([...lines.sections.values()].filter((s) => s.line === flow.id).map((s) => s.id))), [flow, lines]);
  const focus = useMemo((): RouteFocus | null => {
    if (tower !== null) return leadFocus ?? towerFocus(map, allTowers, tower, false, order);
    if (flowSections !== null && flow !== null) return { missing: new Set(flow.stops.map((s) => s.tower)), passed: EMPTY, remaining: flowSections, done: EMPTY, nodes: EMPTY, gates: EMPTY, current: null, arcs: [] };
    return null;
  }, [tower, leadFocus, map, allTowers, order, flowSections, flow]);
  const route = tower !== null ? (leadFocus === null ? null : [...leadFocus.remaining]) : flowSections === null ? null : [...flowSections];
  const faint = tower !== null && leadFocus !== null ? [...leadFocus.done] : null;

  /* -- What the renderer draws extra: the region layer ---------------------------------------------------------------------- */
  const groundTap = useRef<(x: number, y: number) => void>(() => undefined);
  const buildingTap = useRef<(id: string) => void>(() => undefined);
  const badgeTap = useRef<RegionLayer['onBadge']>(() => undefined);
  const itemKey = item === null ? '' : `${item.kind}:${item.id}`;
  const extraLanes = useMemo(() => (route === null ? null : new Set(route)), [route?.join(' ')]); // eslint-disable-line react-hooks/exhaustive-deps
  const layer = useMemo(() => regionLayerOf({
    island, lines, at, tower, lens, activeLine: flow, isFlow: flow !== null, stageSet, layers, item, conquered, topIndex, hue: hueOf, order,
    lessonIds, extraLanes, goal: p.goal, today, towerLabel: short, onBadge: (k, xy, how) => badgeTap.current?.(k, xy, how),
    progress: (key) => progressOf(map.nodes.get(key)!),
    regionName: (key) => wrapName(regionName(map.nodes.get(key)!)),
    sub: (x) => (x.inStage !== null ? t('cogitaRegions.region.stageShare', { count: x.inStage, total: x.total }) : t('cogitaRegions.region.pct', { pct: x.pct })),
    anchorName: itemName, look: lookOf, ready: (id) => readyNow(state, id),
    onGround: (x, y) => groundTap.current(x, y), onBuilding: (id) => buildingTap.current(id)
  }), [island, map, at, looks, lens, flow, stageSet, tower, lines, state, order, topIndex, layers, itemKey, data.names, t, lessonIds, extraLanes, p.goal, today]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { p.onLayer?.(layer, scene); }, [layer, scene]); // eslint-disable-line react-hooks/exhaustive-deps

  /* -- Moving: the camera glides, nothing is rebuilt ------------------------------------------------------------------------- */
  const cellByKey = useMemo(() => new Map<string, (typeof map.cells)[number]>(map.cells.map((c) => [`${c.q},${c.r}`, c] as const)), [map]);
  const goTo = (key: string | null, open = false) => { setAt(key); setTower(null); setLead(false); setPanel(null); setRegionPanel(open && key !== null); setBadgeAt(null); };
  const boxOf = (key: string | null): readonly [number, number, number, number] => {
    const n = key === null ? null : map.nodes.get(key) ?? null;
    if (n === null) return island.box;
    const pad = 20 * S;
    return [n.box[0] * S - pad, n.box[1] * S - pad, n.box[2] * S + pad, n.box[3] * S + pad];
  };
  const boxAround = (pts: readonly (readonly [number, number])[], R: number): readonly [number, number, number, number] =>
    [Math.min(...pts.map((x) => x[0])) - R, Math.min(...pts.map((x) => x[1])) - R, Math.max(...pts.map((x) => x[0])) + R, Math.max(...pts.map((x) => x[1])) + R];
  /* Before the renderer knows its size, the flight waits there and starts at the target. */
  const fly = (box: readonly [number, number, number, number]) => { pillars.current?.flyTo(box); };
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
    const pts: (readonly [number, number])[] = [q];
    if (leadFocus !== null) for (const id of [...leadFocus.missing, ...leadFocus.passed]) { const r = island.pos.get(id); if (r !== undefined) pts.push(r); }
    fly(boxAround(pts, 150));
  }, [tower, leadFocus]); // eslint-disable-line react-hooks/exhaustive-deps

  /**
   * Opens an item: its lens (labs keep the map), its panel, the camera around it. Round 4: at the island (or outside the item) the
   * focus moves to the top region holding most of its towers — an item is shown only inside a focused region.
   */
  const homeOf = (it: LayerItem): string | null => homeRegionOf(map, layers, it);
  const openItem = (it: LayerItem) => {
    const towersOf = itemTowers(layers, it);
    const inside = node !== null && towersOf.some((id) => node.towers.includes(id));
    if (!inside) { const home = homeOf(it); if (home !== null && home !== at) { ownFlight.current = true; setAt(home); } }
    setBadgeAt(null);
    setTower(null); setLead(false); setRegionPanel(false); setPanel(it);
    const l = LENS_OF[it.kind];
    setLens(l);
    if (l !== 'map') setChoice((c) => ({ ...c, [l]: it.id }));
    flyItem(it);
  };
  const follow = (pk: Pick) => {
    if (pk.item !== undefined) { openItem(pk.item); return; }
    setTower(null); setLead(false); setPanel(null); setLens(pk.lens);
    if (pk.id !== null) setChoice((c) => ({ ...c, [pk.lens]: pk.id! }));
  };
  groundTap.current = (x, y) => {
    if (tower !== null || panel !== null) { setTower(null); setLead(false); setPanel(null); return; }
    const c = cellByKey.get(cellAt(x / S, y / S));
    /* The sea: one level out. */
    if (c === undefined) { if (node !== null) goTo(node.parent); else setRegionPanel(false); return; }
    const i = at === null ? -1 : c.path.indexOf(at);
    if (i >= 0) { const next = c.path[i + 1]; if (next !== undefined) goTo(next); else setRegionPanel(true); return; }
    /* Outside the focus: the region on the tapped side, one below where both paths part. */
    let j = 0;
    while (j < path.length && j < c.path.length && path[j] === c.path[j]) j += 1;
    goTo(c.path[j] ?? c.path[c.path.length - 1] ?? null);
  };
  buildingTap.current = (id) => {
    const b = data.names.get(id);
    if (b !== undefined) openItem({ kind: b.kind, id });
  };
  /** A tower: the focus moves to its region of towers (level 2) when it is not there yet; the camera flies to the tower. */
  const pickTower = (id: string | null) => {
    if (id === null) return;
    const leaf = map.leafOf.get(id) ?? null;
    if (leaf !== null && leaf !== at) { ownFlight.current = true; setAt(leaf); }
    setBadgeAt(null);
    setTower(id); setLead(false); setPanel(null); setRegionPanel(false);
  };
  /* A road at level 2: its self-study flow as the lens line. */
  const pickLane = (sid: string) => {
    const line = lines.sections.get(sid)?.line;
    if (line === undefined || !data.stories.some((x) => x.id === line)) return;
    setTower(null); setLead(false); setPanel(null); setRegionPanel(false); setLens('stories'); setChoice((c) => ({ ...c, stories: line }));
  };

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
    for (const q of layers.paths) { const k = q.steps.indexOf(id); if (k >= 0) rows.push({ key: `q:${q.id}`, text: t('cogitaRegions.station.qpath', { name: q.name, step: k + 1 }), pick: { lens: 'paths', id: q.id, item: { kind: 'path', id: q.id } } }); }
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
    for (const q of layers.paths) if (hit(q.steps, q.id)) rows.push({ key: `q:${q.id}`, text: t('cogitaRegions.building.path', { name: q.name }), pick: { lens: 'paths', id: q.id, item: { kind: 'path', id: q.id } } });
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

  /* „Sprawdzenie widoku" — authors only, computed only while shown. */
  const warnings: readonly ViewWarning[] = useMemo(() => (p.debug ? viewChecks({ ...(data.sourceInput ?? data.layerInput), ...data.checkInput }) : []), [p.debug, data.layerInput, data.checkInput.areaTowers]); // eslint-disable-line react-hooks/exhaustive-deps
  const focusWarning = (w: ViewWarning) => {
    for (const id of w.ids) {
      if (map.towers.has(id)) { pickTower(id); return; }
      const named = data.names.get(id);
      if (named !== undefined) { openItem({ kind: named.kind, id }); return; }
      if (map.nodes.has(id)) { goTo(id, true); return; }
    }
  };

  /*
    Round 4 — THE BADGE CARD: the badge in words, ending with one suggested action (existing functions): win back the fading
    (classic review), check the region (the existing placement step), or go in (the focus).
  */
  badgeTap.current = (key, xy, how) => {
    window.clearTimeout(badgeLeave.current);
    /* The mouse left the badge: the card closes a moment later — unless the pointer went onto the card (it then stays, pinned). */
    if (key === null || xy === null) { if (how === 'hover') badgeLeave.current = window.setTimeout(() => setBadgeAt((b) => (b?.how === 'hover' ? null : b)), 450); return; }
    setBadgeAt((b) => (how === 'hover' && b?.how === 'tap' ? b : { key, x: xy.x, y: xy.y, how }));
  };
  const badgeCard = (() => {
    if (badgeAt === null) return null;
    const r = map.nodes.get(badgeAt.key);
    if (r === undefined) return null;
    const b = badgeOf({ island, layers, look: lookOf, conquered, stageSet }, r.key);
    const name = regionName(r);
    const pr = progressOf(r);
    const met = r.towers.filter((id) => !conquered(id) && lookOf(id) !== 'new').length;
    const fresh = pr.total - pr.done - met;
    const inside = new Set(r.towers);
    const labs = layers.labs.filter((l) => { const lf = island.anchors.get(l.id)?.leaf ?? null; return lf !== null && pathTo(map, lf).includes(r.key); });
    const routes = regionRoutes(r);
    const qpaths = layers.paths.filter((q) => q.steps.some((x) => inside.has(x)));
    const due = fadingCards(r);
    const lines2: string[] = [t('cogitaRegions.badge.summary', { name, done: pr.done, total: pr.total }), t('cogitaRegions.badge.rest', { met, fresh })];
    if (b.fading > 0) lines2.push(t('cogitaRegions.badge.fading', { count: b.fading }));
    for (const l of labs) lines2.push(l.open ? t('cogitaRegions.badge.labOpen', { name: l.name }) : t('cogitaRegions.badge.labClosed', { name: l.name, count: l.missing }));
    if (routes.length > 0) lines2.push(t('cogitaRegions.badge.routes', { list: routes.map((s) => t('cogitaRegions.badge.quoted', { name: s.name })).join(', ') }));
    if (qpaths.length > 0) lines2.push(t('cogitaRegions.badge.paths', { list: qpaths.map((q) => t('cogitaRegions.badge.quoted', { name: q.name })).join(', ') }));
    if (b.stage !== null) lines2.push(t('cogitaRegions.badge.stage', { pct: b.stage }));
    const action = due.length > 0 && p.canLearn
      ? { key: 'review', text: t('cogitaRegions.badge.actReview'), run: () => { setBadgeAt(null); p.act.review(due, t('cogitaRegions.region.reviewTitle', { name })); } }
      : fresh > 0 && p.explore !== null
        ? { key: 'check', text: t('cogitaRegions.badge.actCheck'), run: () => { setBadgeAt(null); p.explore?.(r.towers, t('cogitaRegions.region.checkTitle', { name })); } }
        : { key: 'enter', text: t('cogitaRegions.badge.actEnter'), run: () => goTo(r.key, true) };
    return (
      <div className="rg-badgecard" role="dialog" aria-label={name} ref={(el) => { if (el !== null) el.style.top = `${Math.round(badgeAt.y + 6)}px`; }} onMouseEnter={() => { window.clearTimeout(badgeLeave.current); setBadgeAt((x) => (x === null ? x : { ...x, how: 'tap' })); }} data-rg-badge-card={r.key} data-rg-badge-shares={b.shares.join(',')}>
        {lines2.map((x, i) => <p key={i}>{x}</p>)}
        <div className="rg-actions">
          <button type="button" className="wk-btn" onClick={action.run} data-rg-badge-action={action.key}>{action.text}</button>
          <button type="button" className="rg-close" aria-label={t('common.close')} onClick={() => setBadgeAt(null)}>×</button>
        </div>
      </div>
    );
  })();

  const crumbs = (
    <nav className="rg-crumbs" aria-label={t('cogitaRegions.crumbs.label')} data-rg-level={tower !== null ? 'tower' : node === null ? 'world' : node.children.length > 0 ? 'region' : 'towers'} data-rg-depth={path.length}>
      <button type="button" className={`rg-crumb${at === null && tower === null ? ' is-on' : ''}`} onClick={() => goTo(null)} data-rg-crumb="world">{p.worldName !== undefined && p.worldName !== '' ? p.worldName : t('cogitaRegions.crumbs.world')}</button>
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
  const legendRows: { key: string; icon: ReactNode }[] = [
    { key: 'share', icon: icon(<><path d="M2 6h9v12H2z" className="rg-lg-weak" /><path d="M13 6h9v12h-9z" className="rg-lg-strong" /></>) },
    { key: 'badge', icon: icon(<><path d="M2 9h9v6H2z" className="rg-lg-strong" /><path d="M11 9h6v6h-6z" className="rg-lg-weak" /><path d="M17 9h5v6h-5z" className="rg-lg-line" /></>) },
    { key: 'levels', icon: icon(<><path d="M3 20v-2h3v2M10 20v-8h3v8M17 20V4h3v16" className="rg-lg-line" /></>) },
    { key: 'board', icon: icon(<><path d="M4 5h16v10H4z" className="rg-lg-house" /><path d="M8 15l-2 5M16 15l2 5" className="rg-lg-line" /></>) },
    { key: 'border', icon: icon(<path d="M4 4q8 8 0 16M14 4q8 8 0 16" className="rg-lg-line" />) },
    { key: 'connector', icon: icon(<><path d="M12 2v20" className="rg-lg-dash" /><path d="M5 12h14" className="rg-lg-conn" /></>) },
    { key: 'heightDiscs', icon: icon(<><path d="M5 20V12h5v8M14 20V5h5v15" className="rg-lg-line" /><ellipse cx="7.5" cy="21" rx="4" ry="1.6" className="rg-lg-matt" /></>) },
    { key: 'road', icon: icon(<path d="M3 18C8 6 16 18 21 6" className="rg-lg-line" />) },
    { key: 'route', icon: icon(<><path d="M2 19L9 9l6 6 7-11" className="rg-lg-route" /><path d="M2 22L9 12l6 6 7-11" className="rg-lg-route2" /></>) },
    { key: 'signpost', icon: icon(<><path d="M8 22V3" className="rg-lg-line" /><path d="M8 5h10l3 3-3 3H8z" className="rg-lg-house" /></>) },
    { key: 'roles', icon: icon(<><circle cx="6" cy="12" r="4" className="rg-lg-line" /><circle cx="18" cy="12" r="4" className="rg-lg-warnfill" /></>) },
    { key: 'labMarks', icon: icon(<><path d="M2 8h8v8H2z" className="rg-lg-warnfill" /><path d="M18 6l5 6-5 6-5-6z" className="rg-lg-house" /></>) },
    { key: 'chosen', icon: icon(<ellipse cx="12" cy="14" rx="8" ry="4" className="rg-lg-chosen" />) },
    { key: 'arcs', icon: icon(<><path d="M3 18Q12 2 21 18" className="rg-lg-arc" /><path d="M17 15l4 3 0-5" className="rg-lg-line" /></>) },
    { key: 'lead', icon: icon(<path d="M3 18C8 6 16 18 21 6" className="rg-lg-lead" />) },
    { key: 'goal', icon: icon(<path d="M8 21V4h9l-3 3.5 3 3.5H8" className="rg-lg-goal" />) },
    { key: 'house', icon: icon(<path d="M5 20V12l7-7 7 7v8z" className="rg-lg-house" />) },
    { key: 'gate', icon: icon(<><path d="M5 21V12a7 7 0 0 1 14 0v9z" className="rg-lg-house" /><path d="M12 5V1l5 2-5 2" className="rg-lg-goal" /></>) },
    { key: 'start', icon: icon(<path d="M5 20V12l7-6 7 6v8z" className="rg-lg-inkfill" />) }
  ];
  const legend = (
    <details className="rg-legend" data-rg-legend="">
      <summary>{t('cogitaRegions.legend.title')}</summary>
      <ul>{legendRows.map((r) => <li key={r.key} data-rg-legend-row={r.key}>{r.icon}<span>{t(`cogitaRegions.legend.${r.key}`)}</span></li>)}</ul>
    </details>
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
  const head = (title: string, close: () => void) => (
    <header className="rg-ptop">
      <h3>{title}</h3>
      <button type="button" className="rg-close" aria-label={t('common.close')} onClick={close}>×</button>
    </header>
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
          {self === null ? <button type="button" className="wk-btn" disabled data-rg-play="">{t('cogitaRegions.route.play')}</button>
            : <a className="wk-btn" href={self} data-rg-play={id}>{t('cogitaRegions.route.play')}</a>}
          {leadHref === null ? <button type="button" className="wk-btn wk-btn-line" disabled data-rg-lead-class="">{t('cogitaRegions.route.lead')}</button>
            : <a className="wk-btn wk-btn-line" href={leadHref} data-rg-lead-class={session ?? ''}>{t('cogitaRegions.route.lead')}</a>}
        </div>
        {leadHref === null && <p className="rg-note" data-rg-lead-none="">{t('cogitaRegions.route.leadNone')}</p>}
      </>
    );
  };

  /* The panel of the open item (story, lab, question path, lesson). */
  function itemPanel(it: LayerItem): ReactNode {
    const close = () => setPanel(null);
    if (it.kind === 'story') {
      const s = layers.stories.find((x) => x.id === it.id);
      if (s === undefined) return null;
      const pr = s.progress;
      const atPart = pr?.at === undefined ? null : s.parts.find((x) => x.id === pr.at) ?? null;
      const byRole = (role: string) => s.stations.filter((x) => x.role === role).map((x) => x.tower);
      const required = [...new Set([...s.required, ...byRole('required')])];
      return (
        <section className="rg-panel" aria-label={s.name} data-rg-panel="story" data-rg-item={s.id} data-rg-route-kind={lessonIds.has(s.id) ? 'lesson' : 'episode'}>
          {head(routeTitle(s), close)}
          {s.question !== undefined && <p className="rg-question" data-rg-question="">{s.question}</p>}
          <p className="rg-state">{s.start.kind === 'edge' ? t('cogitaRegions.story.edge') : t('cogitaRegions.story.startAt', { name: short(s.start.tower) })}</p>
          {pr !== undefined && (
            <p className="rg-state" data-rg-story-done={pr.partsDone} data-rg-story-total={pr.partsTotal}>
              {pr.done ? t('cogitaRegions.story.done') : pr.partsDone === 0 && atPart === null ? t('cogitaRegions.story.notStarted') : t('cogitaRegions.story.progress', { done: pr.partsDone, total: pr.partsTotal })}
              {atPart !== null && !pr.done ? ` · ${t('cogitaRegions.story.at', { part: atPart.name })}` : ''}
            </p>
          )}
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
          {routeActions(s.id)}
        </section>
      );
    }
    if (it.kind === 'lab') {
      const l = layers.labs.find((x) => x.id === it.id);
      if (l === undefined) return null;
      return (
        <section className="rg-panel" aria-label={l.name} data-rg-panel="lab" data-rg-item={l.id}>
          {head(t('cogitaRegions.building.lab', { name: l.name }), close)}
          <p className={l.open ? 'rg-state' : 'rg-warnbox'} data-rg-lab-open={l.open ? 'yes' : 'no'}>
            {l.open ? t('cogitaMapView.lab.open') : `${t('cogitaMapView.lab.closed')} · ${t('cogitaMapView.lab.missing', { count: l.missing })}`}
          </p>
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
        </section>
      );
    }
    if (it.kind === 'path') {
      const q = layers.paths.find((x) => x.id === it.id);
      if (q === undefined) return null;
      return (
        <section className="rg-panel" aria-label={q.name} data-rg-panel="path" data-rg-item={q.id}>
          {head(t('cogitaRegions.building.path', { name: q.name }), close)}
          {q.promise !== '' && <p className="rg-question">{q.promise}</p>}
          <h4>{t('cogitaRegions.pathPanel.steps')}</h4>
          {q.steps.length === 0 ? <p className="rg-note">{t('cogitaRegions.building.none')}</p>
            : <ol className="rg-rows">{q.steps.map((id) => towerRow(id, t(`cogitaRegions.look.${lookOf(id)}`)))}</ol>}
          <p className="rg-state" data-rg-path-check={q.check?.kind ?? 'none'}>
            {q.check === null ? t('cogitaRegions.pathPanel.checkNone') : q.check.kind === 'slide' ? t('cogitaRegions.pathPanel.checkSlide') : t('cogitaRegions.pathPanel.checkQuestions', { count: q.check.count })}
          </p>
        </section>
      );
    }
    const l = layers.lessons.find((x) => x.id === it.id);
    if (l === undefined) return null;
    return (
      <section className="rg-panel" aria-label={l.name} data-rg-panel="lesson" data-rg-item={l.id}>
        {head(t('cogitaRegions.building.lesson', { name: l.name }), close)}
        <p className="rg-note">{t('cogitaRegions.lessonPanel.note')}</p>
        <h4>{t('cogitaRegions.lessonPanel.items')}</h4>
        <ol className="rg-parts">
          {l.items.map((x) => <li key={x.id}>{x.towers.length === 0 ? x.label : t('cogitaRegions.lessonPanel.item', { label: x.label, towers: list(x.towers) })}</li>)}
        </ol>
      </section>
    );
  }

  return (
    <div className="rg-view" data-rg-view="" data-rg-regions={map.regions.length} data-rg-sources={map.sources.join(' ')} data-rg-hash={island.hash}>
      {path.map((k) => <LevelBack key={`l:${k}`} onBack={() => goTo(map.nodes.get(k)?.parent ?? null)} />)}
      {tower !== null && <LevelBack key={`t:${tower}`} onBack={() => { setTower(null); setLead(false); fly(boxOf(at)); }} />}
      {panel !== null && tower === null && <LevelBack key={`i:${panel.id}`} onBack={() => setPanel(null)} />}
      {crumbs}
      <div className="rg-stage" data-rg-focus={at ?? ''} data-rg-item={itemKey} data-rg-focus-level={level}>
        <div className="rg-pillars" data-rg-pillars="" data-rg-towers={map.towers.size}>
          <WorldPillars ref={pillars} scene={scene} pillarWidth={p.pillarWidth} heightScale={p.heightScale} t={t} memoryKey={`${p.memoryKey ?? 'world'}:rg`} keepCamera={false}
            regions={layer} chosen={tower} goal={p.goal} focus={focus} route={route} faint={faint} lit={stageSet}
            onPick={pickTower} onPickLane={pickLane}
            towerActions={tower !== null && p.canLearn ? { place: tower, buttons: towerButtons(tower) } : null} />
        </div>
        {badgeCard}
        {p.debug && (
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
            {warnings.length === 0 ? <p data-rg-view-checks="0">{t('cogitaMapView.panel.none')}</p> : (
              <ul className="rg-checks" data-rg-view-checks={warnings.length}>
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
      </div>
      {lensBar}
      {legend}
      {p.under}

      {station !== null && tower !== null && (() => {
        const ps = state.places.get(tower);
        const look = lookOf(tower);
        const btns = p.canLearn ? towerButtons(tower) : [];
        return (
          <section className="rg-panel" aria-label={nameOf(tower)} data-rg-panel="station" data-rg-station={tower}>
            {head(nameOf(tower), () => { setTower(null); setLead(false); })}
            <h4>{t('cogitaRegions.station.title')}</h4>
            {station.length === 0 ? <p className="rg-note">{t('cogitaRegions.station.nothing')}</p> : rowsOf(station, 'data-rg-station-row')}
            <p className="rg-state">
              {t(`cogitaRegions.look.${look}`)}
              {p.levels > 0 && ps !== undefined ? ` · ${t('cogitaRegions.station.level', { level: ps.level, of: p.levels })}` : ''}
              {towerRegion !== null ? ` · ${regionName(towerRegion)}` : ''}
            </p>
            <div className="rg-actions">
              <button type="button" className={`wk-btn${lead ? '' : ' wk-btn-line'}`} aria-pressed={lead} onClick={() => setLead((v) => !v)} data-rg-lead={lead ? 'on' : 'off'}>
                {t(lead ? 'cogitaRegions.station.leadOff' : 'cogitaRegions.station.lead')}
              </button>
              {btns.map((b) => <button key={b.key} type="button" className={`wk-btn${b.line === true ? ' wk-btn-line' : ''}${b.small === true ? ' is-small' : ''}`} title={b.title} onClick={b.onClick} data-rg-action={b.key}>{b.label}</button>)}
            </div>
            <TowerLayers place={tower} />
          </section>
        );
      })()}

      {panel !== null && tower === null && itemPanel(panel)}

      {regionPanel && node !== null && tower === null && panel === null && (() => {
        const pr = progressOf(node);
        const items = regionItems(node);
        const routes = regionRoutes(node);
        const due = fadingCards(node);
        const name = regionName(node);
        return (
          <section className="rg-panel" aria-label={name} data-rg-panel="region" data-rg-region-panel={node.key}>
            {head(name, () => setRegionPanel(false))}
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
            {items.length > 0 && <>
              <h4>{t('cogitaRegions.region.through')}</h4>
              {rowsOf(items, 'data-rg-region-item')}
            </>}
            {node.children.length > 0 && <>
              <h4>{t('cogitaRegions.region.subregions')}</h4>
              <ul className="rg-rows">
                {node.children.map((k) => { const r = map.nodes.get(k)!; const q = progressOf(r); return (
                  <li key={k}><button type="button" className="rg-row" onClick={() => goTo(k, true)} data-rg-subregion={k}>{`${regionName(r)} · ${t('cogitaRegions.region.pct', { pct: q.total === 0 ? 0 : Math.round((q.done / q.total) * 100) })}`}</button></li>
                ); })}
              </ul>
            </>}
            <div className="rg-actions">
              <button type="button" className="wk-btn" disabled={p.explore === null} onClick={() => p.explore?.(node.towers, t('cogitaRegions.region.checkTitle', { name }))} data-rg-check="">{t('cogitaRegions.region.check')}</button>
              <button type="button" className="wk-btn wk-btn-line" disabled={due.length === 0 || !p.canLearn} onClick={() => p.act.review(due, t('cogitaRegions.region.reviewTitle', { name }))} data-rg-review={due.length}>{t('cogitaRegions.region.review')}</button>
              <button type="button" className="wk-btn wk-btn-line" onClick={() => setBadgeAt({ key: node.key, x: 0, y: 8, how: 'tap' })} data-rg-badge-open={node.key}>{t('cogitaRegions.badge.open')}</button>
            </div>
            {p.explore === null && <p className="rg-note">{t('cogitaRegions.region.checkNone')}</p>}
            {due.length === 0 && <p className="rg-note">{t('cogitaRegions.region.reviewNone')}</p>}
          </section>
        );
      })()}
    </div>
  );
}
