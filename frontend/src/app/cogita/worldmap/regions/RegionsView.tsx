/**
 * 2026-12-17/18 — THE REGIONS VIEW ("regiony (test)"): a second, display-only view of the same world, next to the classic map, so the
 * owner can compare. Chosen in the ☰ menu, kept only in React state (every opening shows the classic map), writes nothing itself —
 * its buttons are the classic map's own actions (`learnerButtons`, `PanelActions`, the existing placement step).
 *
 * <code>
 *   World     the top regions as contiguous territories with name and % conquered, Start between them, one connector per pair of
 *             neighbouring regions (thicker = more prerequisites cross), labs and episodes as small marks
 *   Region    its parts (sub-regions) the same way, the neighbours faded with their names; deeper as long as there are parts
 *   Towers    the deepest region: its towers as the classic pillars (`WorldPillars` + `rgScene.ts`), names on top, no lines until a
 *             tower is chosen (then its direct prerequisites and dependents as arcs), neighbours as dashed outlines with names
 *   Tower     the station panel "Tu się zatrzymują": what passes through, each row switches to its lens; state, level, actions
 * </code>
 * Tap / pinch / wheel and the breadcrumb move between the levels; the phone's / browser's back goes one level out (`useBackStep`).
 * Lenses never move a tower; on the territories they only mark the parts a line passes, lines are drawn only between towers.
 */

import { useEffect, useMemo, useRef, useState, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent, type ReactNode, type WheelEvent as ReactWheelEvent } from 'react';

import type { T } from '../../../core/i18n';
import { useBackStep } from '../../../chat/backStep';
import { TowerLayers } from '../../worksheet/LayerLinks';
import type { PanelActions } from '../WorldPanels';
import { WorldPillars, type TowerButton } from '../WorldPillars';
import type { Rgb } from '../wmColors';
import { dueOf, readyNow } from '../wmViews';
import type { WorldState } from '../wmState';
import type { Lines, World } from '../wmTypes';
import { CELL, bordersAt, cellAt, cellCorners, cellKeyOf, connectorsAt, leaky, partOfCell, partsAt, pathTo, type RgRegion } from './rgBuild';
import { LENSES, regionProgress, towerLook, type Lens, type LensLine, type TowerLook } from './rgLenses';
import { leafScene, lineFocus, outlineOf, overlaps, planLabels, textBox, towerFocus, towerPrio, PILLAR_R, type LabelItem } from './rgScene';
import { shortName, wrapName } from './rgShort';
import type { RegionsData } from './useRegionsData';
import './regions.css';

type Box = readonly [number, number, number, number];

export interface RegionsViewProps {
  readonly data: RegionsData;
  readonly world: World;
  readonly lines: Lines;
  readonly state: WorldState;
  readonly t: T;
  readonly nameOf: (id: string) => string;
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
  readonly initial?: { readonly at?: string; readonly lens?: Lens; readonly choice?: string; readonly regionPanel?: boolean; readonly tower?: string };
}

/** The region colours (light; regions.css has the same list for the territories). */
const COLOURS: readonly Rgb[] = ['#2a78d6', '#eb6834', '#1baf7a', '#c98500', '#d55181', '#3f8f2a', '#6250d6', '#c94544']
  .map((h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)] as const);

const PAD = CELL * 1.5;
const grow = (b: Box, p: number): Box => [b[0] - p, b[1] - p, b[2] + p, b[3] + p];
const hexPath = (q: number, r: number, k = 1): string => `M${cellCorners(q, r, k).map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join('L')}Z`;
const reduced = (): boolean => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;
const ANIM_MS = 320;

type Pick = { readonly lens: Lens; readonly id: string };

/** While mounted, "back" (phone / browser) calls `onBack` — one per level opened. */
function LevelBack({ onBack }: { readonly onBack: () => void }) {
  useBackStep(onBack);
  return null;
}

export function RegionsView(p: RegionsViewProps) {
  const { data, world, lines, state, t, nameOf } = p;
  const { map } = data;
  const [at, setAt] = useState<string | null>(p.initial?.at ?? null);
  const [tower, setTower] = useState<string | null>(p.initial?.tower ?? null);
  const [regionPanel, setRegionPanel] = useState(p.initial?.regionPanel === true);
  const [lens, setLens] = useState<Lens>(p.initial?.lens ?? 'map');
  const [choice, setChoice] = useState<Partial<Record<Lens, string>>>(p.initial?.lens !== undefined && p.initial.choice !== undefined ? { [p.initial.lens]: p.initial.choice } : {});
  const [way, setWay] = useState(false);
  const node = at === null ? null : map.nodes.get(at) ?? null;
  const level: 'world' | 'region' | 'towers' = node === null ? 'world' : node.children.length > 0 ? 'region' : 'towers';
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
  /* A part's colour: its place among its siblings (top regions among the top regions). */
  const colourIndex = (key: string): number => {
    const n = map.nodes.get(key);
    if (n === undefined) return 0;
    const sibs = n.parent === null ? map.regions.map((r) => r.key) : map.nodes.get(n.parent)?.children ?? [];
    return Math.max(0, sibs.indexOf(key)) % COLOURS.length;
  };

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
  const stageSet = lens === 'stage' && chosenId('stage') !== null ? data.tags.below(chosenId('stage')!) : null;
  const switchTo = (pk: Pick) => { setLens(pk.lens); setChoice((c) => ({ ...c, [pk.lens]: pk.id })); };
  /* What a lens marks on the territories: the parts its towers lie in. */
  const lensTowers: ReadonlySet<string> | null = activeLine !== null ? new Set(activeLine.stops.map((s) => s.tower)) : stageSet;

  /* -- The view box: fitted to the level, animated ------------------------------------------------------------------------------ */
  const target: Box = node !== null ? grow(node.box, PAD) : grow(map.box, PAD);
  const [vb, setVb] = useState<Box>(target);
  const [arrived, setArrived] = useState(true);
  const vbRef = useRef<Box>(vb);
  vbRef.current = vb;
  const targetKey = target.map((x) => Math.round(x)).join(',');
  useEffect(() => {
    const from = vbRef.current;
    if (reduced() || from.every((v, i) => Math.abs(v - target[i]!) < 0.5)) { setVb(target); setArrived(true); return undefined; }
    setArrived(false);
    const t0 = performance.now();
    let raf = 0;
    const step = (now: number) => {
      const k = Math.min(1, (now - t0) / ANIM_MS);
      const e = k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2;
      setVb(from.map((v, i) => v + (target[i]! - v) * e) as unknown as Box);
      if (k < 1) raf = requestAnimationFrame(step); else setArrived(true);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [targetKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const svgRef = useRef<SVGSVGElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const [size, setSize] = useState<{ w: number; h: number }>({ w: 390, h: 520 });
  useEffect(() => {
    const el = stageRef.current;
    if (el === null || typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(() => { const r = el.getBoundingClientRect(); if (r.width > 0 && r.height > 0) setSize({ w: r.width, h: r.height }); });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const vw = vb[2] - vb[0], vh = vb[3] - vb[1];
  /* World units per screen pixel: text and strokes keep their screen size at every zoom. */
  const px = Math.max(vw / size.w, vh / size.h);

  /* -- Moving between levels ----------------------------------------------------------------------------------------------- */
  const cellByKey = useMemo(() => new Map(map.cells.map((c) => [cellKeyOf(c), c] as const)), [map]);
  const goTo = (key: string | null, panel = false) => { setAt(key); setTower(null); setWay(false); setRegionPanel(panel && key !== null); };
  const toWorld = (x: number, y: number): [number, number] | null => {
    const el = svgRef.current;
    const m = el?.getScreenCTM();
    if (el === null || m == null) return null;
    const pt = el.createSVGPoint();
    pt.x = x; pt.y = y;
    const w = pt.matrixTransform(m.inverse());
    return [w.x, w.y];
  };
  /* The part of the shown level under a screen point; outside the shown region: the top region there. */
  const partAtScreen = (x: number, y: number): { part: string | null; top: string | null } => {
    const w = toWorld(x, y);
    const c = w === null ? undefined : cellByKey.get(cellAt(w[0], w[1]));
    if (c === undefined) return { part: null, top: null };
    return { part: partOfCell(map, c, at), top: c.path[0] ?? c.region };
  };
  const up = () => { if (tower !== null) setTower(null); else if (node !== null) goTo(node.parent); };
  const lastZoom = useRef(0);
  const zoom = (dir: 1 | -1, x: number, y: number) => {
    const now = Date.now();
    if (now - lastZoom.current < 450) return;
    lastZoom.current = now;
    if (dir > 0 && level !== 'towers') { const k = partAtScreen(x, y).part; if (k !== null) goTo(k); }
    else if (dir < 0) up();
  };
  const onWheel = (e: ReactWheelEvent<SVGSVGElement>) => { if (Math.abs(e.deltaY) < 4) return; zoom(e.deltaY < 0 ? 1 : -1, e.clientX, e.clientY); };
  const pointers = useRef(new Map<number, [number, number]>());
  const pinch = useRef<{ d0: number; done: boolean } | null>(null);
  const onDown = (e: ReactPointerEvent<SVGSVGElement>) => {
    pointers.current.set(e.pointerId, [e.clientX, e.clientY]);
    if (pointers.current.size === 2) { const [a, b] = [...pointers.current.values()]; pinch.current = { d0: Math.hypot(a![0] - b![0], a![1] - b![1]), done: false }; }
  };
  const onMove = (e: ReactPointerEvent<SVGSVGElement>) => {
    if (!pointers.current.has(e.pointerId)) return;
    pointers.current.set(e.pointerId, [e.clientX, e.clientY]);
    const pc = pinch.current;
    if (pc === null || pc.done || pointers.current.size !== 2) return;
    const [a, b] = [...pointers.current.values()];
    const d = Math.hypot(a![0] - b![0], a![1] - b![1]);
    if (pc.d0 > 0 && (d / pc.d0 > 1.25 || d / pc.d0 < 0.8)) { pc.done = true; zoom(d > pc.d0 ? 1 : -1, (a![0] + b![0]) / 2, (a![1] + b![1]) / 2); }
  };
  const onUp = (e: ReactPointerEvent<SVGSVGElement>) => { pointers.current.delete(e.pointerId); if (pointers.current.size < 2) pinch.current = null; };
  const onTapGround = (e: ReactMouseEvent<SVGSVGElement>) => {
    if (e.defaultPrevented) return;
    const hit = partAtScreen(e.clientX, e.clientY);
    if (hit.part !== null) { goTo(hit.part); return; }
    /* Outside the shown region: the neighbour's top region. */
    if (hit.top !== null && hit.top !== path[0]) { goTo(hit.top); return; }
    setRegionPanel(false);
  };

  /* -- Territories (world and region levels) --------------------------------------------------------------------------------- */
  const parts = useMemo(() => partsAt(map, at), [map, at]);
  const cellPaths = useMemo(() => {
    const inside = new Map<string, string>();
    const outside = new Map<string, string>();
    for (const c of map.cells) {
      const part = partOfCell(map, c, at);
      if (part !== null) inside.set(part, `${inside.get(part) ?? ''}${hexPath(c.q, c.r, 1.02)}`);
      else outside.set(c.region, `${outside.get(c.region) ?? ''}${hexPath(c.q, c.r, 1.02)}`);
    }
    return { inside, outside };
  }, [map, at]);
  const borderPath = useMemo(() => bordersAt(map, at).map(([x1, y1, x2, y2]) => `M${x1.toFixed(1)},${y1.toFixed(1)}L${x2.toFixed(1)},${y2.toFixed(1)}`).join(''), [map, at]);
  const outerBorder = useMemo(() => (at === null ? '' : map.borders.map(([x1, y1, x2, y2]) => `M${x1.toFixed(1)},${y1.toFixed(1)}L${x2.toFixed(1)},${y2.toFixed(1)}`).join('')), [map, at]);
  const connectors = useMemo(() => connectorsAt(map, at), [map, at]);
  const fs = 13 * px;
  /* The names of the shown parts (two lines when needed, never cut) and of the neighbours around; none overlaps another. */
  const neighbours: RgRegion[] = useMemo(() => {
    if (node === null) return [];
    const sibs = node.parent === null ? map.regions.filter((r) => r.key !== node.key) : partsAt(map, node.parent).filter((r) => r.key !== node.key);
    const tops = node.parent === null ? [] : map.regions.filter((r) => r.key !== path[0]);
    return [...sibs, ...tops];
  }, [map, node, path]);
  const nameItems = (): { items: LabelItem[]; anchor: Map<string, [number, number]>; lines: Map<string, string[]> } => {
    const items: LabelItem[] = [];
    const anchor = new Map<string, [number, number]>();
    const linesOf = new Map<string, string[]>();
    const clamp = (v: number, lo: number, hi: number) => (lo > hi ? (lo + hi) / 2 : Math.max(lo, Math.min(hi, v)));
    parts.forEach((r, i) => {
      const ls = wrapName(regionName(r));
      const rows = ls.length + 1;
      const box = textBox(ls.reduce((a, b) => (a.length >= b.length ? a : b), ''), fs * 1.05, 1);
      linesOf.set(r.key, ls);
      anchor.set(r.key, [r.centre[0], r.centre[1]]);
      items.push({ id: r.key, x: r.centre[0], y: r.centre[1] + (fs * 1.15 * (rows - 1)) / 2 - fs * 0.4, w: box.w, h: fs * 1.15 * rows, prio: i * 0.001 });
    });
    for (const r of neighbours) {
      const ls = wrapName(regionName(r));
      const box = textBox(ls.reduce((a, b) => (a.length >= b.length ? a : b), ''), fs * 0.95, 1);
      const h = fs * 1.1 * ls.length;
      const x = clamp(r.centre[0], vb[0] + box.w / 2 + 4 * px, vb[2] - box.w / 2 - 4 * px), y = clamp(r.centre[1], vb[1] + h / 2 + 4 * px, vb[3] - h / 2 - 4 * px);
      linesOf.set(r.key, ls);
      anchor.set(r.key, [x, y]);
      items.push({ id: r.key, x, y, w: box.w, h, prio: 5 });
    }
    return { items, anchor, lines: linesOf };
  };
  const names = level === 'towers' ? null : nameItems();
  const keptNames = names === null ? new Set<string>() : planLabels(names.items);
  /* A lab never stands on a name: where a kept name covers it at this zoom, it waits for the next level. */
  const nameBoxes = names === null ? [] : names.items.filter((it) => keptNames.has(it.id)).map((it) => [it.x - it.w / 2, it.y - it.h / 2, it.x + it.w / 2, it.y + it.h / 2] as const);
  const labFree = (x: number, y: number): boolean => !nameBoxes.some((b) => overlaps(b, [x - 7 * px, y - 13 * px, x + 7 * px, y + 1 * px]));

  /* -- The deepest level: the towers as pillars ------------------------------------------------------------------------------- */
  const leafIds = useMemo(() => (level === 'towers' && node !== null ? node.towers.filter((id) => map.leafOf.get(id) === node.key) : []), [level, node, map]);
  const inLeaf = useMemo(() => new Set(leafIds), [leafIds]);
  const next = useMemo(() => leafIds.find((id) => readyNow(state, id)) ?? null, [leafIds, state]);
  const order = useMemo(() => new Map(world.order.map((id, i) => [id, i] as const)), [world]);
  const leaf = useMemo(() => {
    if (level !== 'towers' || node === null) return null;
    const fading = new Set(leafIds.filter((id) => lookOf(id) === 'fading'));
    const fsW = PILLAR_R * 0.34;
    const items: LabelItem[] = leafIds.map((id) => {
      const tw = map.towers.get(id)!;
      const b = textBox(short(id), fsW, 2);
      return { id, x: tw.x, y: tw.y, w: Math.min(b.w, PILLAR_R * 1.8), h: b.h, prio: towerPrio(id, { chosen: tower, next, fading }) };
    });
    const labels = planLabels(items);
    const labsHere = data.labs.filter((lb) => inLeaf.has(lb.tower)).map((lb) => data.spots.get(lb.id)).filter((sp): sp is NonNullable<typeof sp> => sp != null);
    const ls = leafScene({
      world, lines, state, map, leaf: node.key, colour: COLOURS[colourIndex(node.key)]!, look: lookOf, short, labels, levels: p.levels,
      labs: labsHere.map((sp) => ({ x: sp.x, y: sp.y })), neighbourName: (k) => { const r = map.nodes.get(k); return r === undefined ? '' : regionName(r); }
    });
    /* Neighbour names never on a tower name: estimated at the fitted scale. */
    const unitPx = size.w / Math.max(1, node.box[2] - node.box[0] + PILLAR_R * 4);
    const nItems: LabelItem[] = ls.outlines.map((o) => ({ id: `~${o.key}`, x: o.label.x, y: o.label.y - 9 / unitPx, w: (o.name.length * 7 + 12) / unitPx, h: 18 / unitPx, prio: 5 }));
    const kept = planLabels([...items.filter((it) => labels.has(it.id)), ...nItems]);
    return { ...ls, outlines: ls.outlines.filter((o) => kept.has(`~${o.key}`)), labels };
  }, [level, node, leafIds, tower, next, looks, data, size.w, state]); // eslint-disable-line react-hooks/exhaustive-deps
  const focus = useMemo(() => {
    if (level !== 'towers') return null;
    if (tower !== null && inLeaf.has(tower)) return towerFocus(map, inLeaf, tower, way, order);
    if (activeLine !== null) return lineFocus(activeLine, inLeaf);
    return null;
  }, [level, tower, inLeaf, way, activeLine, map, order]);
  const lit = level === 'towers' && stageSet !== null ? new Set(leafIds.filter((id) => stageSet.has(id))) : null;

  /* -- Panels --------------------------------------------------------------------------------------------------------------- */
  const station = tower === null ? null : stationOf(tower);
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
  const lensItems = (l: Lens): { id: string; name: string }[] => (l === 'stage' ? tagList.map((id) => ({ id, name: data.tags.tags.get(id)?.label ?? id })) : l === 'map' ? [] : lensLines[l].map((x) => ({ id: x.id, name: x.name })));
  const emptyNote = (l: Lens): string | null => (l === 'map' || lensItems(l).length > 0 ? null : t(`cogitaRegions.lens.none.${l}`));
  const notHere = level === 'towers' && activeLine !== null && !activeLine.stops.some((s) => inLeaf.has(s.tower));

  const regionLabs = (r: RgRegion) => { const inside = new Set(r.towers); return data.labs.filter((lb) => inside.has(lb.tower)); };
  const fadingCards = (r: RgRegion): string[] => [...new Set(progressOf(r).fading.flatMap((id) => dueOf(state, id)))];

  const crumbs = (
    <nav className="rg-crumbs" aria-label={t('cogitaRegions.crumbs.label')} data-rg-level={tower !== null ? 'tower' : level} data-rg-depth={path.length}>
      <button type="button" className={`rg-crumb${at === null ? ' is-on' : ''}`} onClick={() => goTo(null)} data-rg-crumb="world">{p.worldName !== undefined && p.worldName !== '' ? p.worldName : t('cogitaRegions.crumbs.world')}</button>
      {path.map((k, i) => {
        const r = map.nodes.get(k)!;
        const last = i === path.length - 1;
        return (
          <span key={k} className="rg-crumbpart">
            <span className="rg-sep" aria-hidden="true">›</span>
            <button type="button" className={`rg-crumb${last && tower === null ? ' is-on' : ''}`} onClick={() => (last ? (setTower(null), setRegionPanel(true)) : goTo(k))} data-rg-crumb={k}>{regionName(r)}</button>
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
          <button key={l} type="button" className={`rg-lens${lens === l ? ' is-on' : ''}${emptyNote(l) !== null ? ' is-empty' : ''}`} aria-pressed={lens === l} onClick={() => setLens(l)} title={emptyNote(l) ?? t(`cogitaRegions.lens.says.${l}`)} data-rg-lens-pick={l}>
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
      {notHere && <p className="rg-note" data-rg-lens-nothere="">{t('cogitaRegions.lens.notHere')}</p>}
    </div>
  );

  /* The legend: every mark that can appear at this level. */
  const legendRows: { key: string; icon: ReactNode }[] = level === 'towers'
    ? [
      { key: 'conquered', icon: <svg viewBox="0 0 24 24" aria-hidden="true"><ellipse cx="12" cy="17" rx="8" ry="4" className="rg-lg-fill" /><path d="M14 15V4l6 2.5-6 2.5" className="rg-lg-flag" /></svg> },
      { key: 'fading', icon: <svg viewBox="0 0 24 24" aria-hidden="true"><ellipse cx="12" cy="14" rx="8" ry="4" className="rg-lg-matt" /></svg> },
      { key: 'met', icon: <svg viewBox="0 0 24 24" aria-hidden="true"><ellipse cx="12" cy="14" rx="8" ry="4" className="rg-lg-matt rg-lg-outline" /></svg> },
      { key: 'new', icon: <svg viewBox="0 0 24 24" aria-hidden="true"><ellipse cx="12" cy="14" rx="8" ry="4" className="rg-lg-light" /></svg> },
      { key: 'height', icon: <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 20V12h5v8M14 20V5h5v15" className="rg-lg-line" /></svg> },
      { key: 'chosen', icon: <svg viewBox="0 0 24 24" aria-hidden="true"><ellipse cx="12" cy="14" rx="8" ry="4" className="rg-lg-chosen" /></svg> },
      { key: 'goal', icon: <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 21V4h9l-3 3.5 3 3.5H8" className="rg-lg-goal" /></svg> },
      { key: 'arcs', icon: <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 18Q12 2 21 18" className="rg-lg-arc" /><path d="M17 15l4 3 0-5" className="rg-lg-line" /></svg> },
      { key: 'side', icon: <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 12l-8-5v10z" className="rg-lg-ink" /></svg> },
      { key: 'house', icon: <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 20V12l7-7 7 7v8z" className="rg-lg-house" /></svg> },
      { key: 'outline', icon: <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6h18v12H3z" className="rg-lg-dash" /></svg> }
    ]
    : [
      { key: 'share', icon: <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 6h9v12H2z" className="rg-lg-weak" /><path d="M13 6h9v12h-9z" className="rg-lg-strong" /></svg> },
      { key: 'connector', icon: <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2v20" className="rg-lg-dash" /><path d="M5 12h14" className="rg-lg-conn" /></svg> },
      { key: 'house', icon: <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 20V12l7-7 7 7v8z" className="rg-lg-house" /></svg> },
      ...(lensTowers !== null ? [{ key: 'lensPart', icon: <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6h18v12H3z" className="rg-lg-lens" /></svg> }] : []),
      ...(level === 'world' ? [{ key: 'start', icon: <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="5" className="rg-lg-inkfill" /></svg> }] : [])
    ];
  const legend = (
    <details className="rg-legend" data-rg-legend={level}>
      <summary>{t('cogitaRegions.legend.title')}</summary>
      <ul>{legendRows.map((r) => <li key={r.key} data-rg-legend-row={r.key}>{r.icon}<span>{t(`cogitaRegions.legend.${r.key}`)}</span></li>)}</ul>
    </details>
  );

  const towerButtons = (id: string) => p.buttons(id).filter((b) => b.key !== 'more');
  const showPillars = level === 'towers' && leaf !== null && arrived;

  return (
    <div className="rg-view" data-rg-view="" data-rg-regions={map.regions.length} data-rg-sources={map.sources.join(' ')}>
      {path.map((k) => <LevelBack key={`l:${k}`} onBack={() => goTo(map.nodes.get(k)?.parent ?? null)} />)}
      {tower !== null && <LevelBack key={`t:${tower}`} onBack={() => setTower(null)} />}
      {crumbs}
      <div ref={stageRef} className="rg-stage">
        <svg ref={svgRef} className={`rg-svg is-${level}${showPillars ? ' is-under' : ''}`} viewBox={`${vb[0]} ${vb[1]} ${vw} ${vh}`} preserveAspectRatio="xMidYMid meet"
          role="img" aria-label={t('cogitaRegions.map.label')} onWheel={onWheel} onClick={onTapGround} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} data-rg-svg={level}>
          {/* Outside the shown region: the other land, faded. */}
          {[...cellPaths.outside].map(([k, d]) => <path key={`o:${k}`} className={`rg-area is-c${map.regions.findIndex((r) => r.key === k) % COLOURS.length} is-faded`} d={d} fillOpacity={0.06} />)}
          {at !== null && <path className="rg-borders is-faint" d={outerBorder} strokeWidth={1 * px} />}
          {/* The shown parts: stronger the more is conquered; a lens marks the parts its towers lie in. */}
          {parts.map((r) => {
            const pr = progressOf(r);
            const share = pr.total === 0 ? 0 : pr.done / pr.total;
            const marked = lensTowers !== null && r.towers.some((id) => lensTowers.has(id));
            return <path key={r.key} className={`rg-area is-c${colourIndex(r.key)}${lensTowers !== null && !marked ? ' is-dim' : ''}`} d={cellPaths.inside.get(r.key) ?? ''} fillOpacity={0.12 + 0.5 * share} data-rg-region={r.key} data-rg-lens-part={marked ? '' : undefined} />;
          })}
          <path className="rg-borders" d={borderPath} strokeWidth={1.4 * px} />
          {/* A lens: the outline of each part its towers lie in. */}
          {lensTowers !== null && parts.filter((r) => r.towers.some((id) => lensTowers.has(id))).map((r) => {
            const pts = outlineOf(map.cells.filter((c) => partOfCell(map, c, at) === r.key));
            let d = '';
            for (let i = 0; i < pts.length; i += 2) d += `${i === 0 ? 'M' : 'L'}${pts[i]!.toFixed(1)},${pts[i + 1]!.toFixed(1)}`;
            return <path key={`lens:${r.key}`} className="rg-lensline" d={`${d}Z`} strokeWidth={2.6 * px} data-rg-lens-outline={r.key} />;
          })}
          {/* One connector per pair of neighbouring parts, across their border: thicker when more prerequisites cross. */}
          {connectors.map((c) => {
            const l = CELL * 0.7, ux = Math.cos(c.angle) * l, uy = Math.sin(c.angle) * l;
            return (
              <line key={`${c.a}|${c.b}`} className="rg-conn" x1={c.x - ux} y1={c.y - uy} x2={c.x + ux} y2={c.y + uy} strokeWidth={(1.6 + 1.3 * Math.sqrt(c.weight)) * px} data-rg-connector={c.weight}>
                <title>{t('cogitaRegions.region.connector', { a: regionName(map.nodes.get(c.a)!), b: regionName(map.nodes.get(c.b)!), count: c.weight })}</title>
              </line>
            );
          })}
          {/* Start, between the top regions. */}
          {level === 'world' && (
            <g className="rg-start" transform={`translate(${map.start[0]},${map.start[1]})`} data-rg-start="">
              <circle r={7 * px} />
              <text y={-11 * px} fontSize={fs * 0.9} textAnchor="middle" strokeWidth={3 * px}>{t('cogitaRegions.map.start')}</text>
            </g>
          )}
          {/* Labs and episodes: a small house where they stand (inside their region, never on a border or a name). */}
          {data.labs.map((lb) => {
            const sp = data.spots.get(lb.id);
            if (sp == null || (node !== null && !node.towers.includes(lb.tower)) || !labFree(sp.x, sp.y)) return null;
            const s = 6 * px;
            return <path key={lb.id} className={`rg-lab is-${lb.kind}`} d={`M${sp.x - s},${sp.y}v${-s * 0.9}l${s},${-s * 0.8}l${s},${s * 0.8}v${s * 0.9}z`} strokeWidth={1.2 * px} data-rg-lab={lb.id}><title>{t(`cogitaRegions.region.${lb.kind}`, { name: lb.name })}</title></path>;
          })}
          {/* Names: the shown parts (with %), then the neighbours faded — never overlapping (`planLabels`). */}
          {names !== null && [...parts, ...neighbours].map((r) => {
            if (!keptNames.has(r.key)) return null;
            const mine = parts.includes(r);
            const [x, y] = names.anchor.get(r.key)!;
            const ls = names.lines.get(r.key)!;
            const pr = progressOf(r);
            const pct = pr.total === 0 ? 0 : Math.round((100 * pr.done) / pr.total);
            const f = fs * (mine ? 1.05 : 0.95);
            return (
              <g key={`n:${r.key}`} className={`rg-rname${mine ? '' : ' is-faded'}`} transform={`translate(${x},${y})`} role="button" tabIndex={0}
                aria-label={t('cogitaRegions.region.open', { name: regionName(r) })}
                onClick={(e) => { e.preventDefault(); e.stopPropagation(); goTo(r.key, true); }}
                onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); goTo(r.key, true); } }} data-rg-region-name={r.key} data-rg-name-lines={ls.length}>
                <text fontSize={f} textAnchor="middle" strokeWidth={3 * px}>
                  {ls.map((line, i) => <tspan key={i} x={0} dy={i === 0 ? 0 : f * 1.15}>{line}</tspan>)}
                </text>
                {mine && <text y={f * 1.15 * ls.length} fontSize={fs * 0.9} textAnchor="middle" strokeWidth={3 * px} className="rg-pct">{t('cogitaRegions.region.pct', { pct })}</text>}
              </g>
            );
          })}
        </svg>
        {showPillars && leaf !== null && node !== null && (
          <div className="rg-pillars" data-rg-pillars={node.key} data-rg-labels={leaf.labels.size} data-rg-towers={leafIds.length}>
            <WorldPillars key={node.key} scene={leaf.scene} pillarWidth={0.9} heightScale={1} t={t} memoryKey={`${p.memoryKey ?? 'world'}:rg:${node.key}`} keepCamera={false}
              plainLook={leaf.plain} outlines={leaf.outlines} chosen={tower} goal={p.goal !== null && inLeaf.has(p.goal) ? p.goal : null} focus={focus} lit={lit}
              onPick={(id) => { setTower(id); setRegionPanel(false); }} onPlain={() => goTo(node.parent)}
              towerActions={tower !== null && p.canLearn ? { place: tower, buttons: towerButtons(tower) } : null} />
          </div>
        )}
        {p.debug && (
          <section className="rg-debug" aria-label={t('cogitaRegions.debug.title')} data-rg-debug="">
            <h4>{t('cogitaRegions.debug.title')}</h4>
            <p>{t('cogitaRegions.debug.sources', { list: map.sources.map((s) => t(`cogitaRegions.debug.source.${s}`)).join(' › ') })}</p>
            <p>{t('cogitaRegions.debug.time', { regions: map.ms.regions.toFixed(1), layout: map.ms.layout.toFixed(1) })}</p>
            <ul>
              {(level === 'towers' && node !== null ? [node] : parts).map((r) => (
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
              <button type="button" className="rg-close" aria-label={t('common.close')} onClick={() => setTower(null)}>×</button>
            </header>
            <p className="rg-state">
              {t(`cogitaRegions.look.${look}`)}
              {p.levels > 0 && ps !== undefined ? ` · ${t('cogitaRegions.station.level', { level: ps.level, of: p.levels })}` : ''}
              {node !== null ? ` · ${regionName(node)}` : ''}
            </p>
            {btns.length > 0 && (
              <div className="rg-actions">
                {btns.map((b) => <button key={b.key} type="button" className={`wk-btn${b.line === true ? ' wk-btn-line' : ''}${b.small === true ? ' is-small' : ''}`} title={b.title} onClick={b.onClick} data-rg-action={b.key}>{b.label}</button>)}
              </div>
            )}
            {level === 'towers' && (
              <label className="rg-way">
                <input type="checkbox" checked={way} onChange={(e) => setWay(e.target.checked)} data-rg-way="" />
                <span>{t('cogitaRegions.station.way')}</span>
              </label>
            )}
            <h4>{t('cogitaRegions.station.title')}</h4>
            {station.length === 0 ? <p className="rg-note">{t('cogitaRegions.station.nothing')}</p> : (
              <ul className="rg-rows">
                {station.map((row) => (
                  <li key={row.key}>
                    {row.pick === null ? <span>{row.text}</span>
                      : <button type="button" className="rg-row" onClick={() => switchTo(row.pick!)} data-rg-row={row.key}>{row.text}</button>}
                  </li>
                ))}
              </ul>
            )}
            <TowerLayers place={tower} />
          </section>
        );
      })()}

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
                {labs.map((lb) => <li key={lb.id}>{lb.kind === 'episode'
                  ? <button type="button" className="rg-row" onClick={() => switchTo({ lens: 'stories', id: lb.id })}>{t('cogitaRegions.region.episode', { name: lb.name })}</button>
                  : <span>{t('cogitaRegions.region.lab', { name: lb.name })}</span>}</li>)}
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
