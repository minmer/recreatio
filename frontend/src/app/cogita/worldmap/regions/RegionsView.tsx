/**
 * 2026-12-17/18 — THE REGIONS VIEW ("regiony (test)"): a second, display-only view of the same world, next to the classic map, so the
 * owner can compare. Chosen in the ☰ menu, kept only in React state (every opening shows the classic map), writes nothing itself —
 * its buttons are the classic map's own actions (`learnerButtons`, `PanelActions`, the existing placement step).
 *
 * Round 3 — ONE ISLAND, ONE CAMERA. The whole world is one island (`rgIsland.ts`: computed once, cached by its input hash) drawn by
 * the classic renderer (`WorldPillars` with a `RegionLayer`, `rgDraw.ts`). Every tower, region, building and road keeps its place;
 * choosing a region, a tower or a lens only moves the camera (an animated glide) and changes what is strong and what is faded:
 * <code>
 *   far      the region territories with name and % conquered, one connector per neighbouring pair, Start with its roads, the
 *            roads between regions, buildings and gates
 *   middle   the sub-regions with names; every tower as a small pillar in its place; the focused region full colour, others greyer
 *   near     the classic pillars — height and discs exactly as the classic map computes them (`sceneOf`), short names (at most
 *            five per screen), the roads (flows) of the area
 *   tower    its direct prerequisites and dependents as arcs, the rest faded; "Lead me here": the classic route (`wmPlan`) as the
 *            one bright line; its help detours only now
 * </code>
 * Tap / breadcrumb / the phone's back move the focus in and out (the camera glides there); pinch and wheel zoom continuously.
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
import type { RegionLayer } from './rgDraw';
import { LENSES, regionProgress, towerLook, type Lens, type LensLine, type TowerLook } from './rgLenses';
import { towerFocus } from './rgScene';
import { islandExtent, regionLayerOf, topIndexOf, viewScene } from './rgView';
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
  readonly debug: boolean;
  /** The way card of a running navigation (the classic map's own). */
  readonly under: ReactNode;
  /** Where the view opens (default: the world, lens "map") — for static renders in checks. */
  readonly initial?: { readonly at?: string; readonly lens?: Lens; readonly choice?: string; readonly regionPanel?: boolean; readonly tower?: string; readonly lead?: boolean };
  /** For checks: the layer handed to the renderer, each time it changes. */
  readonly onLayer?: (layer: RegionLayer, scene: Scene) => void;
}

/** The region colours (one per top region, in order). */
export const RG_COLOURS: readonly Rgb[] = ['#2a78d6', '#eb6834', '#1baf7a', '#c98500', '#d55181', '#3f8f2a', '#6250d6', '#c94544']
  .map((h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)] as const);
const FALLBACK = oklch(0.5, 0.05, 250);
const EMPTY: ReadonlySet<string> = new Set();

type Pick = { readonly lens: Lens; readonly id: string };

/** While mounted, "back" (phone / browser) calls `onBack` — one per level opened. */
function LevelBack({ onBack }: { readonly onBack: () => void }) {
  useBackStep(onBack);
  return null;
}


export function RegionsView(p: RegionsViewProps) {
  const { data, world, lines, state, t, nameOf } = p;
  const { island, map } = data;
  const S = island.scale;
  const pillars = useRef<PillarsHandle | null>(null);
  const [at, setAt] = useState<string | null>(p.initial?.at ?? null);
  const [tower, setTower] = useState<string | null>(p.initial?.tower ?? null);
  const [lead, setLead] = useState(p.initial?.lead === true);
  const [regionPanel, setRegionPanel] = useState(p.initial?.regionPanel === true);
  const [building, setBuilding] = useState<string | null>(null);
  const [lens, setLens] = useState<Lens>(p.initial?.lens ?? 'map');
  const [choice, setChoice] = useState<Partial<Record<Lens, string>>>(p.initial?.lens !== undefined && p.initial.choice !== undefined ? { [p.initial.lens]: p.initial.choice } : {});
  const node = at === null ? null : map.nodes.get(at) ?? null;
  const path = useMemo(() => pathTo(map, at), [map, at]);

  /* -- Names, colours, looks ------------------------------------------------------------------------------------------------ */
  const short = (id: string): string => shortName(nameOf(id), data.hints.short.get(id));
  const regionName = (r: RgRegion): string => r.name ?? t('cogitaRegions.region.around', { name: short(r.central) });
  const looks = useMemo(() => {
    const m = new Map<string, TowerLook>();
    for (const id of map.towers.keys()) m.set(id, towerLook(state.places.get(id), dueOf(state, id).length));
    return m;
  }, [map, state]);
  const lookOf = (id: string): TowerLook => looks.get(id) ?? 'new';
  const progressOf = (r: RgRegion) => regionProgress(r.towers, lookOf, (id) => state.places.get(id)?.conquered === true);
  /* Per tower and per region: the top region (its colour). */
  const topIndex = useMemo(() => topIndexOf(map), [map]);
  const hueOf = (key: string): Rgb => RG_COLOURS[(topIndex.get(key) ?? 0) % RG_COLOURS.length]!;
  const labName = useMemo(() => new Map(data.labs.map((l) => [l.id, l] as const)), [data.labs]);

  /* -- The scene: the classic one on the island's geometry (same heights, discs, roads as the classic map computes) ---------- */
  const extent = useMemo(() => islandExtent(island), [island]);
  const baseScene = useMemo(() => sceneOf(world, lines, state, island.geometry, { placeColour: hueOf, lineColour: p.lineColour, fallback: FALLBACK }), [world, lines, state, island, p.lineColour, topIndex]); // eslint-disable-line react-hooks/exhaustive-deps
  const scene = useMemo(() => viewScene(baseScene, island, extent, lines, tower), [baseScene, tower, island, extent, lines]);

  /* -- Lenses ---------------------------------------------------------------------------------------------------------------- */
  const lensLines: Readonly<Record<'stories' | 'paths' | 'lesson', readonly LensLine[]>> = { stories: [...data.episodes, ...data.stories], paths: data.qpaths, lesson: data.sessions };
  const tagList = data.tags.order.filter((id) => data.tags.below(id).size > 0);
  const shownTowers = useMemo(() => new Set(node?.towers ?? map.towers.keys()), [node, map]);
  const chosenId = (l: Lens): string | null => {
    const want = choice[l];
    if (l === 'stage') return want !== undefined && data.tags.tags.has(want) ? want : tagList[0] ?? null;
    if (l === 'map') return null;
    const list = lensLines[l];
    const had = list.find((x) => x.id === want);
    if (had !== undefined) return had.id;
    const score = (x: LensLine) => x.stops.filter((st) => shownTowers.has(st.tower)).length;
    return [...list].sort((a, b) => score(b) - score(a))[0]?.id ?? null;
  };
  const activeLine: LensLine | null = lens === 'stories' || lens === 'paths' || lens === 'lesson' ? lensLines[lens].find((x) => x.id === chosenId(lens)) ?? null : null;
  const isFlow = activeLine !== null && data.stories.some((x) => x.id === activeLine.id);
  const stageId = lens === 'stage' ? chosenId('stage') : null;
  const stageSet = stageId !== null ? data.tags.below(stageId) : null;
  const switchTo = (pk: Pick) => { setLens(pk.lens); setChoice((c) => ({ ...c, [pk.lens]: pk.id })); };

  /* -- Focus: the region, the chosen tower, "lead me here" ------------------------------------------------------------------ */
  const allTowers = useMemo(() => new Set(map.towers.keys()), [map]);
  const order = useMemo(() => new Map(world.order.map((id, i) => [id, i] as const)), [world]);
  const leadFocus = useMemo((): RouteFocus | null => {
    if (tower === null || !lead || !world.places.has(tower)) return null;
    if (state.places.get(tower)?.conquered === true) return nodeFocus(state, lines, tower);
    return routeFocus(planRoute(state, tower), state, lines);
  }, [tower, lead, state, lines, world]);
  const flowSections = useMemo(() => (activeLine === null || !isFlow ? null : new Set([...lines.sections.values()].filter((s) => s.line === activeLine.id).map((s) => s.id))), [activeLine, isFlow, lines]);
  const focus = useMemo((): RouteFocus | null => {
    if (tower !== null) return leadFocus ?? towerFocus(map, allTowers, tower, false, order);
    if (flowSections !== null && activeLine !== null) return { missing: new Set(activeLine.stops.map((s) => s.tower)), passed: EMPTY, remaining: flowSections, done: EMPTY, nodes: EMPTY, gates: EMPTY, current: null, arcs: [] };
    return null;
  }, [tower, leadFocus, map, allTowers, order, flowSections, activeLine]);
  const route = tower !== null ? (leadFocus === null ? null : [...leadFocus.remaining]) : flowSections === null ? null : [...flowSections];
  const faint = tower !== null && leadFocus !== null ? [...leadFocus.done] : null;

  /* -- What the renderer draws extra: the region layer ---------------------------------------------------------------------- */
  const groundTap = useRef<(x: number, y: number) => void>(() => undefined);
  const buildingTap = useRef<(id: string) => void>(() => undefined);
  const layer = useMemo(() => regionLayerOf({
    island, lines, at, tower, lens, activeLine, isFlow, stageSet, topIndex, hue: hueOf, order,
    progress: (key) => progressOf(map.nodes.get(key)!),
    regionName: (key) => wrapName(regionName(map.nodes.get(key)!)),
    sub: (x) => (x.inStage !== null ? t('cogitaRegions.region.stageShare', { count: x.inStage, total: x.total }) : t('cogitaRegions.region.pct', { pct: x.pct })),
    anchorName: (id) => labName.get(id)?.name ?? id, look: lookOf, ready: (id) => readyNow(state, id),
    onGround: (x, y) => groundTap.current(x, y), onBuilding: (id) => buildingTap.current(id)
  }), [island, map, at, looks, lens, activeLine, isFlow, stageSet, tower, lines, state, order, topIndex, labName, t]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { p.onLayer?.(layer, scene); }, [layer, scene]); // eslint-disable-line react-hooks/exhaustive-deps

  /* -- Moving: the camera glides, nothing is rebuilt ------------------------------------------------------------------------- */
  const cellByKey = useMemo(() => new Map<string, (typeof map.cells)[number]>(map.cells.map((c) => [`${c.q},${c.r}`, c] as const)), [map]);
  const goTo = (key: string | null, panel = false) => { setAt(key); setTower(null); setLead(false); setBuilding(null); setRegionPanel(panel && key !== null); };
  const boxOf = (key: string | null): readonly [number, number, number, number] => {
    const n = key === null ? null : map.nodes.get(key) ?? null;
    if (n === null) return island.box;
    const pad = 20 * S;
    return [n.box[0] * S - pad, n.box[1] * S - pad, n.box[2] * S + pad, n.box[3] * S + pad];
  };
  /* Before the renderer knows its size, the flight waits there and starts at the target. */
  const fly = (box: readonly [number, number, number, number]) => { pillars.current?.flyTo(box); };
  const firstFly = useRef(true);
  useEffect(() => {
    if (firstFly.current) { firstFly.current = false; if (at === null && tower === null) return; }
    if (tower === null) fly(boxOf(at));
  }, [at]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (tower === null) return;
    const q = island.pos.get(tower);
    if (q === undefined) return;
    const pts: (readonly [number, number])[] = [q];
    if (leadFocus !== null) for (const id of [...leadFocus.missing, ...leadFocus.passed]) { const r = island.pos.get(id); if (r !== undefined) pts.push(r); }
    const R = 150;
    fly([Math.min(...pts.map((x) => x[0])) - R, Math.min(...pts.map((x) => x[1])) - R, Math.max(...pts.map((x) => x[0])) + R, Math.max(...pts.map((x) => x[1])) + R]);
  }, [tower, leadFocus]); // eslint-disable-line react-hooks/exhaustive-deps

  groundTap.current = (x, y) => {
    if (tower !== null || building !== null) { setTower(null); setLead(false); setBuilding(null); return; }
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
    const b = labName.get(id);
    setTower(null); setLead(false); setRegionPanel(false); setBuilding(id);
    if (b === undefined) return;
    if (b.kind === 'story' && lensLines.stories.some((x) => x.id === id)) switchTo({ lens: 'stories', id });
    if (b.kind === 'path') switchTo({ lens: 'paths', id });
    if (b.kind === 'lesson') switchTo({ lens: 'lesson', id });
  };
  const pickTower = (id: string | null) => {
    if (id === null) return;
    setTower(id); setLead(false); setBuilding(null); setRegionPanel(false);
  };

  /* -- Panels --------------------------------------------------------------------------------------------------------------- */
  function stationOf(id: string) {
    const rows: { key: string; text: string; pick: Pick | null }[] = [];
    for (const s of lines.sections.values()) {
      if (s.to !== id || s.kind === 'return') continue;
      const name = lines.lines.get(s.line)?.name ?? nameOf(s.line);
      rows.push({ key: `s:${s.id}`, text: t('cogitaRegions.station.story', { name, from: s.from === s.to ? '—' : nameOf(s.from) }), pick: lensLines.stories.some((x) => x.id === s.line) ? { lens: 'stories', id: s.line } : null });
    }
    for (const l of data.episodes) { const st = l.stops.find((x) => x.tower === id); if (st !== undefined) rows.push({ key: `e:${l.id}`, text: st.mark === undefined ? t('cogitaRegions.station.episodeWhole', { name: l.name }) : t('cogitaRegions.station.episode', { name: l.name, part: st.mark }), pick: { lens: 'stories', id: l.id } }); }
    for (const l of data.qpaths) { const st = l.stops.find((x) => x.tower === id); if (st !== undefined) rows.push({ key: `q:${l.id}`, text: t('cogitaRegions.station.qpath', { name: l.name, step: st.mark ?? '' }), pick: { lens: 'paths', id: l.id } }); }
    for (const tg of data.tags.towerTags(id)) rows.push({ key: `t:${tg}`, text: t('cogitaRegions.station.tag', { name: data.tags.tags.get(tg)?.label ?? tg }), pick: { lens: 'stage', id: tg } });
    for (const l of data.sessions) { const st = l.stops.find((x) => x.tower === id); if (st !== undefined) rows.push({ key: `c:${l.id}`, text: t('cogitaRegions.station.session', { name: l.name, item: st.mark ?? '' }), pick: { lens: 'lesson', id: l.id } }); }
    return rows;
  }
  const station = tower === null ? null : stationOf(tower);
  const lensItems = (l: Lens): { id: string; name: string }[] => (l === 'stage' ? tagList.map((id) => ({ id, name: data.tags.tags.get(id)?.label ?? id })) : l === 'map' ? [] : lensLines[l].map((x) => ({ id: x.id, name: x.name })));
  const emptyNote = (l: Lens): string | null => (l === 'map' || lensItems(l).length > 0 ? null : t(`cogitaRegions.lens.none.${l}`));
  const regionLabs = (r: RgRegion) => { const inside = new Set(r.towers); return data.labs.filter((lb) => island.anchors.get(lb.id)?.tower != null && inside.has(island.anchors.get(lb.id)!.tower!)); };
  const fadingCards = (r: RgRegion): string[] => [...new Set(progressOf(r).fading.flatMap((id) => dueOf(state, id)))];
  const towerRegion = tower === null ? null : map.nodes.get(map.leafOf.get(tower) ?? '') ?? null;

  const crumbs = (
    <nav className="rg-crumbs" aria-label={t('cogitaRegions.crumbs.label')} data-rg-level={tower !== null ? 'tower' : node === null ? 'world' : node.children.length > 0 ? 'region' : 'towers'} data-rg-depth={path.length}>
      <button type="button" className={`rg-crumb${at === null && tower === null ? ' is-on' : ''}`} onClick={() => goTo(null)} data-rg-crumb="world">{p.worldName !== undefined && p.worldName !== '' ? p.worldName : t('cogitaRegions.crumbs.world')}</button>
      {path.map((k, i) => {
        const r = map.nodes.get(k)!;
        const last = i === path.length - 1;
        return (
          <span key={k} className="rg-crumbpart">
            <span className="rg-sep" aria-hidden="true">›</span>
            <button type="button" className={`rg-crumb${last && tower === null ? ' is-on' : ''}`} onClick={() => (last ? (setTower(null), setLead(false), setRegionPanel(true), fly(boxOf(k))) : goTo(k))} data-rg-crumb={k}>{regionName(r)}</button>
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
          <button key={l} type="button" className={`rg-lens${lens === l ? ' is-on' : ''}${emptyNote(l) !== null ? ' is-empty' : ''}`} aria-pressed={lens === l} onClick={() => { setLens(l); setBuilding(null); }} title={emptyNote(l) ?? t(`cogitaRegions.lens.says.${l}`)} data-rg-lens-pick={l}>
            {t(`cogitaRegions.lens.${l}`)}
          </button>
        ))}
      </div>
      {emptyNote(lens) !== null
        ? <p className="rg-note" data-rg-lens-empty={lens}>{emptyNote(lens)}</p>
        : lens !== 'map' && (
          <label className="rg-choice">
            <span className="rg-hidden">{t('cogitaRegions.lens.choose')}</span>
            <select value={chosenId(lens) ?? ''} onChange={(e) => setChoice((c) => ({ ...c, [lens]: e.target.value }))} data-rg-choice={lens}>
              {lensItems(lens).map((it) => <option key={it.id} value={it.id}>{it.name}</option>)}
            </select>
          </label>
        )}
    </div>
  );

  /* The legend: every mark of the map (one map, so one list). */
  const icon = (d: ReactNode) => <svg viewBox="0 0 24 24" aria-hidden="true">{d}</svg>;
  const legendRows: { key: string; icon: ReactNode }[] = [
    { key: 'share', icon: icon(<><path d="M2 6h9v12H2z" className="rg-lg-weak" /><path d="M13 6h9v12h-9z" className="rg-lg-strong" /></>) },
    { key: 'border', icon: icon(<path d="M4 4q8 8 0 16M14 4q8 8 0 16" className="rg-lg-line" />) },
    { key: 'connector', icon: icon(<><path d="M12 2v20" className="rg-lg-dash" /><path d="M5 12h14" className="rg-lg-conn" /></>) },
    { key: 'heightDiscs', icon: icon(<><path d="M5 20V12h5v8M14 20V5h5v15" className="rg-lg-line" /><ellipse cx="7.5" cy="21" rx="4" ry="1.6" className="rg-lg-matt" /></>) },
    { key: 'road', icon: icon(<path d="M3 18C8 6 16 18 21 6" className="rg-lg-line" />) },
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
  const shownBuilding = building === null ? null : labName.get(building) ?? null;

  return (
    <div className="rg-view" data-rg-view="" data-rg-regions={map.regions.length} data-rg-sources={map.sources.join(' ')} data-rg-hash={island.hash}>
      {path.map((k) => <LevelBack key={`l:${k}`} onBack={() => goTo(map.nodes.get(k)?.parent ?? null)} />)}
      {tower !== null && <LevelBack key={`t:${tower}`} onBack={() => { setTower(null); setLead(false); fly(boxOf(at)); }} />}
      {crumbs}
      <div className="rg-stage" data-rg-focus={at ?? ''}>
        <div className="rg-pillars" data-rg-pillars="" data-rg-towers={map.towers.size}>
          <WorldPillars ref={pillars} scene={scene} pillarWidth={p.pillarWidth} heightScale={p.heightScale} t={t} memoryKey={`${p.memoryKey ?? 'world'}:rg`} keepCamera={false}
            regions={layer} chosen={tower} goal={p.goal} focus={focus} route={route} faint={faint} lit={stageSet}
            onPick={pickTower}
            towerActions={tower !== null && p.canLearn ? { place: tower, buttons: towerButtons(tower) } : null} />
        </div>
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
            <header className="rg-ptop">
              <h3>{nameOf(tower)}</h3>
              <button type="button" className="rg-close" aria-label={t('common.close')} onClick={() => { setTower(null); setLead(false); }}>×</button>
            </header>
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
            <h4>{t('cogitaRegions.station.title')}</h4>
            {station.length === 0 ? <p className="rg-note">{t('cogitaRegions.station.nothing')}</p> : (
              <ul className="rg-rows">
                {station.map((row) => (
                  <li key={row.key}>
                    {row.pick === null ? <span>{row.text}</span>
                      : <button type="button" className="rg-row" onClick={() => { switchTo(row.pick!); setTower(null); setLead(false); }} data-rg-row={row.key}>{row.text}</button>}
                  </li>
                ))}
              </ul>
            )}
            <TowerLayers place={tower} />
          </section>
        );
      })()}

      {shownBuilding !== null && tower === null && (
        <section className="rg-panel" aria-label={shownBuilding.name} data-rg-panel="building" data-rg-building={shownBuilding.id}>
          <header className="rg-ptop">
            <h3>{t(`cogitaRegions.building.${shownBuilding.kind}`, { name: shownBuilding.name })}</h3>
            <button type="button" className="rg-close" aria-label={t('common.close')} onClick={() => setBuilding(null)}>×</button>
          </header>
          {shownBuilding.towers.length === 0 ? <p className="rg-note">{t('cogitaRegions.building.none')}</p> : (
            <>
              <h4>{t('cogitaRegions.building.towers')}</h4>
              <ul className="rg-rows">
                {[...new Set(shownBuilding.towers)].slice(0, 24).map((id) => (
                  <li key={id}><button type="button" className="rg-row" onClick={() => pickTower(id)} data-rg-building-tower={id}>{`${short(id)} · ${t(`cogitaRegions.look.${lookOf(id)}`)}`}</button></li>
                ))}
              </ul>
            </>
          )}
        </section>
      )}

      {regionPanel && node !== null && tower === null && (() => {
        const pr = progressOf(node);
        const labs = regionLabs(node);
        const due = fadingCards(node);
        const name = regionName(node);
        return (
          <section className="rg-panel" aria-label={name} data-rg-panel="region" data-rg-region-panel={node.key}>
            <header className="rg-ptop">
              <h3>{name}</h3>
              <button type="button" className="rg-close" aria-label={t('common.close')} onClick={() => setRegionPanel(false)}>×</button>
            </header>
            <p className="rg-state" data-rg-done={pr.done} data-rg-total={pr.total}>{t('cogitaRegions.region.conquered', { done: pr.done, total: pr.total })}</p>
            {pr.fading.length > 0 && <p className="rg-state" data-rg-fading={pr.fading.length}>{t('cogitaRegions.region.fading', { count: pr.fading.length })}</p>}
            {labs.length > 0 && (
              <ul className="rg-rows">
                {labs.map((lb) => <li key={lb.id}><button type="button" className="rg-row" onClick={() => buildingTap.current(lb.id)}>{t(`cogitaRegions.building.${lb.kind}`, { name: lb.name })}</button></li>)}
              </ul>
            )}
            <div className="rg-actions">
              <button type="button" className="wk-btn" disabled={p.explore === null} onClick={() => p.explore?.(node.towers, t('cogitaRegions.region.checkTitle', { name }))} data-rg-check="">{t('cogitaRegions.region.check')}</button>
              <button type="button" className="wk-btn wk-btn-line" disabled={due.length === 0 || !p.canLearn} onClick={() => p.act.review(due, t('cogitaRegions.region.reviewTitle', { name }))} data-rg-review={due.length}>{t('cogitaRegions.region.review')}</button>
            </div>
            {p.explore === null && <p className="rg-note">{t('cogitaRegions.region.checkNone')}</p>}
            {due.length === 0 && <p className="rg-note">{t('cogitaRegions.region.reviewNone')}</p>}
          </section>
        );
      })()}
    </div>
  );
}
