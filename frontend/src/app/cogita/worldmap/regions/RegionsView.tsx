/**
 * 2026-12-17 — THE REGIONS VIEW ("regiony (test)"): a second, display-only view of the same world, next to the classic map, so the
 * owner can compare. Chosen in the ☰ menu, kept only in React state (every opening shows the classic map), writes nothing itself —
 * its buttons are the classic map's own actions (`learnerButtons`, `PanelActions`, the existing placement step).
 *
 * <code>
 *   World    regions as areas with name and % conquered (colour stronger the more is conquered), labs as small buildings,
 *            stories as lines only in the stories lens; no single towers
 *   Region   its towers (by look: conquered · fading · met · new), lines only for the active lens, neighbours faded with names
 *   Tower    the station panel "Tu się zatrzymują": what passes through, each row switches to its lens; state, level, actions
 * </code>
 * Tap / pinch / wheel move between the levels; the breadcrumb goes back. At most five labels on a screen (`labelled`).
 * The model is `rgBuild.ts` (layout), `rgLenses.ts` (lenses, look); what it reads `useRegionsData.ts`.
 */

import { useEffect, useMemo, useRef, useState, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent, type ReactNode, type WheelEvent as ReactWheelEvent } from 'react';

import type { T } from '../../../core/i18n';
import { TowerLayers } from '../../worksheet/LayerLinks';
import type { PanelActions } from '../WorldPanels';
import type { TowerButton } from '../WorldPillars';
import { dueOf, readyNow } from '../wmViews';
import type { WorldState } from '../wmState';
import type { Lines, World } from '../wmTypes';
import { CELL, cellAt, cellCorners, cellKeyOf, leaky, type RgRegion } from './rgBuild';
import { LENSES, labelled, mapEdges, regionProgress, towerLook, type Lens, type LensLine, type TowerLook } from './rgLenses';
import { shortName } from './rgShort';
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
  readonly initial?: { readonly region?: string; readonly lens?: Lens; readonly choice?: string; readonly regionPanel?: boolean };
}

const PAD = CELL * 1.5;
const grow = (b: Box, p: number): Box => [b[0] - p, b[1] - p, b[2] + p, b[3] + p];
const hexPath = (q: number, r: number, k = 1): string => `M${cellCorners(q, r, k).map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join('L')}Z`;
const reduced = (): boolean => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;

type Pick = { readonly lens: Lens; readonly id: string };

export function RegionsView(p: RegionsViewProps) {
  const { data, world, lines, state, t, nameOf } = p;
  const { map } = data;
  const [region, setRegion] = useState<string | null>(p.initial?.region ?? null);
  const [tower, setTower] = useState<string | null>(null);
  const [regionPanel, setRegionPanel] = useState(p.initial?.regionPanel === true);
  const [lens, setLens] = useState<Lens>(p.initial?.lens ?? 'map');
  const [choice, setChoice] = useState<Partial<Record<Lens, string>>>(p.initial?.lens !== undefined && p.initial.choice !== undefined ? { [p.initial.lens]: p.initial.choice } : {});
  const [hover, setHover] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const level: 'world' | 'region' = region === null ? 'world' : 'region';

  /* -- Names, colours, looks ------------------------------------------------------------------------------------------------ */
  const regionIndex = useMemo(() => new Map(map.regions.map((r, i) => [r.key, i] as const)), [map]);
  const byKey = useMemo(() => new Map(map.regions.map((r) => [r.key, r] as const)), [map]);
  const short = (id: string): string => shortName(nameOf(id), data.hints.short.get(id));
  const regionName = (r: RgRegion): string => (r.name !== null ? shortName(r.name, undefined, 24) : t('cogitaRegions.region.around', { name: short(r.central) }));
  const looks = useMemo(() => {
    const m = new Map<string, TowerLook>();
    for (const id of map.towers.keys()) m.set(id, towerLook(state.places.get(id), dueOf(state, id).length));
    return m;
  }, [map, state]);
  const lookOf = (id: string): TowerLook => looks.get(id) ?? 'new';
  const progress = useMemo(() => new Map(map.regions.map((r) => [r.key, regionProgress(r.towers, lookOf, (id) => state.places.get(id)?.conquered === true)] as const)), [map, looks, state]); // eslint-disable-line react-hooks/exhaustive-deps
  const colour = (key: string): string => `is-c${(regionIndex.get(key) ?? 0) % 8}`;

  /* -- Lenses ---------------------------------------------------------------------------------------------------------------- */
  const lensLines: Readonly<Record<'stories' | 'paths' | 'lesson', readonly LensLine[]>> = { stories: [...data.episodes, ...data.stories], paths: data.qpaths, lesson: data.sessions };
  const tagList = data.tags.order.filter((id) => data.tags.below(id).size > 0);
  const chosenId = (l: Lens): string | null => {
    const want = choice[l];
    if (l === 'stage') return want !== undefined && data.tags.tags.has(want) ? want : tagList[0] ?? null;
    if (l === 'map') return null;
    const list = lensLines[l];
    const had = list.find((x) => x.id === want);
    if (had !== undefined) return had.id;
    /* Without a choice: the line with most stops in the shown region (in the world: the longest). */
    const here = region === null ? null : new Set(byKey.get(region)?.towers ?? []);
    const score = (x: LensLine) => (here === null ? x.stops.length : x.stops.filter((st) => here.has(st.tower)).length);
    return [...list].sort((a, b) => score(b) - score(a))[0]?.id ?? null;
  };
  const activeLine: LensLine | null = lens === 'stories' || lens === 'paths' || lens === 'lesson' ? lensLines[lens].find((x) => x.id === chosenId(lens)) ?? null : null;
  const stageSet = lens === 'stage' && chosenId('stage') !== null ? data.tags.below(chosenId('stage')!) : null;
  const switchTo = (pk: Pick) => { setLens(pk.lens); setChoice((c) => ({ ...c, [pk.lens]: pk.id })); };

  /* -- The view box: fitted to the level, animated, never per frame otherwise ------------------------------------------------- */
  const target: Box = region !== null && byKey.has(region) ? grow(byKey.get(region)!.box, PAD) : grow(map.box, PAD);
  const [vb, setVb] = useState<Box>(target);
  const vbRef = useRef<Box>(vb);
  vbRef.current = vb;
  const targetKey = target.map((x) => Math.round(x)).join(',');
  useEffect(() => {
    const from = vbRef.current;
    if (reduced()) { setVb(target); return undefined; }
    const t0 = performance.now();
    let raf = 0;
    const step = (now: number) => {
      const k = Math.min(1, (now - t0) / 280);
      const e = k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2;
      setVb(from.map((v, i) => v + (target[i]! - v) * e) as unknown as Box);
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [targetKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [size, setSize] = useState<{ w: number; h: number }>({ w: 390, h: 520 });
  useEffect(() => {
    const el = svgRef.current;
    if (el === null || typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(() => { const r = el.getBoundingClientRect(); if (r.width > 0 && r.height > 0) setSize({ w: r.width, h: r.height }); });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const vw = vb[2] - vb[0], vh = vb[3] - vb[1];
  /* World units per screen pixel: text and strokes keep their screen size at every zoom. */
  const px = Math.max(vw / size.w, vh / size.h);

  /* -- Moving between levels ----------------------------------------------------------------------------------------------- */
  const cellRegion = useMemo(() => new Map(map.cells.map((c) => [cellKeyOf(c), c.region] as const)), [map]);
  const enter = (key: string | null, panel = false) => { setRegion(key); setTower(null); setRegionPanel(panel && key !== null); setNote(null); };
  const toWorld = (x: number, y: number): [number, number] | null => {
    const el = svgRef.current;
    const m = el?.getScreenCTM();
    if (el === null || m == null) return null;
    const pt = el.createSVGPoint();
    pt.x = x; pt.y = y;
    const w = pt.matrixTransform(m.inverse());
    return [w.x, w.y];
  };
  const regionAtScreen = (x: number, y: number): string | null => { const w = toWorld(x, y); return w === null ? null : cellRegion.get(cellAt(w[0], w[1])) ?? null; };
  const lastZoom = useRef(0);
  const zoom = (dir: 1 | -1, x: number, y: number) => {
    const now = Date.now();
    if (now - lastZoom.current < 450) return;
    lastZoom.current = now;
    if (dir > 0 && level === 'world') { const k = regionAtScreen(x, y); if (k !== null) enter(k); }
    else if (dir < 0) { if (tower !== null) setTower(null); else if (region !== null) enter(null); }
  };
  const onWheel = (e: ReactWheelEvent<SVGSVGElement>) => { if (Math.abs(e.deltaY) < 4) return; zoom(e.deltaY < 0 ? 1 : -1, e.clientX, e.clientY); };
  /* Pinch: two pointers; the ratio of their distance decides once per gesture. */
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
    const k = regionAtScreen(e.clientX, e.clientY);
    if (level === 'world') { if (k !== null) enter(k); return; }
    if (k !== null && k !== region) { enter(k); return; }
    setTower(null);
    setRegionPanel(false);
  };

  /* -- What is drawn ---------------------------------------------------------------------------------------------------------- */
  const regionPaths = useMemo(() => {
    const out = new Map<string, string>();
    for (const c of map.cells) out.set(c.region, `${out.get(c.region) ?? ''}${hexPath(c.q, c.r, 1.02)}`);
    return out;
  }, [map]);
  const borderPath = useMemo(() => map.borders.map(([x1, y1, x2, y2]) => `M${x1.toFixed(1)},${y1.toFixed(1)}L${x2.toFixed(1)},${y2.toFixed(1)}`).join(''), [map]);
  const pos = (id: string): [number, number] | null => { const tw = map.towers.get(id); return tw === undefined ? null : [tw.x, tw.y]; };
  const linePath = (l: LensLine): string => l.stops.map((s, i) => { const xy = pos(s.tower); return xy === null ? '' : `${i === 0 ? 'M' : 'L'}${xy[0].toFixed(1)},${xy[1].toFixed(1)}`; }).join('');
  const focus = region === null ? null : byKey.get(region) ?? null;
  const inRegion = useMemo(() => new Set(focus?.towers ?? []), [focus]);
  const next = focus === null ? null : world.order.find((id) => inRegion.has(id) && readyNow(state, id)) ?? null;
  const stations = activeLine === null ? [] : activeLine.stops.map((s) => s.tower).filter((id) => inRegion.has(id));
  const labels = new Set(focus === null ? [] : labelled({ towers: focus.towers, goal: p.goal, next, fading: progress.get(focus.key)?.fading ?? [], stations }));
  if (hover !== null) labels.add(hover);
  if (tower !== null) labels.add(tower);
  const edges = lens === 'map' && focus !== null ? mapEdges(map, world, focus.key) : [];
  const crossStubs: [string, string, number, number][] = [];
  for (const [a, b, cross] of edges) {
    if (!cross || focus === null) continue;
    const [mine, other] = inRegion.has(a) ? [a, b] : [b, a];
    const pm = pos(mine), po = pos(other), ro = map.regionOf.get(other) ?? '';
    if (pm === null || po === null || crossStubs.some((x) => x[0] === mine && x[1] === ro)) continue;
    const d = Math.hypot(po[0] - pm[0], po[1] - pm[1]) || 1;
    crossStubs.push([mine, ro, pm[0] + ((po[0] - pm[0]) / d) * CELL * 1.4, pm[1] + ((po[1] - pm[1]) / d) * CELL * 1.4]);
  }
  const fs = 13 * px;
  /* A neighbour's name stays inside the screen (its centre may be far outside at region zoom). */
  const nameAt = (r: RgRegion): [number, number] => {
    if (level === 'world') return [r.centre[0], r.centre[1]];
    const half = (regionName(r).length * fs * 0.55) / 2 + 4 * px;
    const clamp = (v: number, lo: number, hi: number) => (lo > hi ? (lo + hi) / 2 : Math.max(lo, Math.min(hi, v)));
    return [clamp(r.centre[0], vb[0] + half, vb[2] - half), clamp(r.centre[1], vb[1] + fs * 1.4, vb[3] - fs * 0.6)];
  };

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

  const regionLabs = (key: string) => data.labs.filter((lb) => map.regionOf.get(lb.tower) === key);
  const regionEpisodes = (key: string) => data.episodes.filter((l) => l.stops.some((s) => map.regionOf.get(s.tower) === key));
  const fadingCards = (key: string): string[] => [...new Set((progress.get(key)?.fading ?? []).flatMap((id) => dueOf(state, id)))];

  const crumbs = (
    <nav className="rg-crumbs" aria-label={t('cogitaRegions.crumbs.label')} data-rg-level={tower !== null ? 'tower' : level}>
      <button type="button" className={`rg-crumb${level === 'world' ? ' is-on' : ''}`} onClick={() => enter(null)} data-rg-crumb="world">{t('cogitaRegions.crumbs.world')}</button>
      {focus !== null && <>
        <span className="rg-sep" aria-hidden="true">›</span>
        <button type="button" className={`rg-crumb${tower === null ? ' is-on' : ''}`} onClick={() => { setTower(null); setRegionPanel(true); }} data-rg-crumb="region">{regionName(focus)}</button>
      </>}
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
    </div>
  );

  const towerButtons = (id: string) => p.buttons(id).filter((b) => b.key !== 'more');

  return (
    <div className="rg-view" data-rg-view="" data-rg-regions={map.regions.length} data-rg-sources={map.sources.join(' ')}>
      {crumbs}
      <div className="rg-stage">
        <svg ref={svgRef} className={`rg-svg is-${level}`} viewBox={`${vb[0]} ${vb[1]} ${vw} ${vh}`} preserveAspectRatio="xMidYMid meet"
          role="img" aria-label={t('cogitaRegions.map.label')} onWheel={onWheel} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} onClick={onTapGround}>
          {/* Regions as areas: stronger the more is conquered (world); calm at region zoom. */}
          {map.regions.map((r) => {
            const pr = progress.get(r.key)!;
            const share = pr.total === 0 ? 0 : pr.done / pr.total;
            const fill = level === 'world' ? 0.12 + 0.55 * share : r.key === region ? 0.1 : 0.05;
            return <path key={r.key} className={`rg-area ${colour(r.key)}${level === 'region' && r.key !== region ? ' is-faded' : ''}`} d={regionPaths.get(r.key) ?? ''} fillOpacity={fill} data-rg-region={r.key} />;
          })}
          <path className="rg-borders" d={borderPath} strokeWidth={1.4 * px} />
          {/* Start. */}
          <g className="rg-start" transform={`translate(${map.start[0]},${map.start[1]})`} data-rg-start="">
            <circle r={7 * px} />
            {level === 'world' && <text y={-11 * px} fontSize={fs * 0.9} textAnchor="middle">{t('cogitaRegions.map.start')}</text>}
          </g>
          {/* Lens "map": prerequisites inside the region, crossings dashed. */}
          {edges.filter(([, , cross]) => !cross).map(([a, b]) => {
            const pa = pos(a), pb = pos(b);
            return pa === null || pb === null ? null : <line key={`${a}>${b}`} className="rg-edge" x1={pa[0]} y1={pa[1]} x2={pb[0]} y2={pb[1]} strokeWidth={1.2 * px} />;
          })}
          {/* Crossings: a short dashed stub from the border tower towards the neighbour (one per tower and neighbour region). */}
          {crossStubs.map(([id, other, x2, y2]) => { const pa = pos(id)!; return <line key={`${id}>${other}`} className="rg-edge is-cross" x1={pa[0]} y1={pa[1]} x2={x2} y2={y2} strokeWidth={1.4 * px} strokeDasharray={`${3 * px} ${2.5 * px}`} />; })}
          {/* Stories lens at world zoom: every line faint, the chosen one strong. */}
          {lens === 'stories' && level === 'world' && lensLines.stories.filter((l) => l.id !== activeLine?.id).map((l) => <path key={l.id} className="rg-line is-faint" d={linePath(l)} strokeWidth={1.5 * px} />)}
          {activeLine !== null && <path className={`rg-line is-${activeLine.kind}`} d={linePath(activeLine)} strokeWidth={4 * px} data-rg-line={activeLine.id} />}
          {/* Labs: small buildings at their tower. */}
          {data.labs.map((lb) => {
            const xy = pos(lb.tower);
            if (xy === null || (level === 'region' && map.regionOf.get(lb.tower) !== region)) return null;
            const s = 6 * px;
            return <path key={lb.id} className="rg-lab" d={`M${xy[0] + 9 * px},${xy[1] - 9 * px}m${-s},0l${s},${-s}l${s},${s}v${s * 1.4}h${-2 * s}z`} data-rg-lab={lb.id}><title>{lb.name}</title></path>;
          })}
          {/* Towers: only at region zoom (the focused region). */}
          {focus !== null && focus.towers.map((id) => {
            const tw = map.towers.get(id)!;
            const look = lookOf(id);
            const dim = stageSet !== null && !stageSet.has(id) ? ' is-dim' : activeLine !== null && !activeLine.stops.some((s) => s.tower === id) ? ' is-dim' : '';
            const r = (look === 'new' ? 4.5 : 9) * px;
            return (
              <g key={id} className={`rg-tower is-${look} ${colour(focus.key)}${dim}${tower === id ? ' is-chosen' : ''}`} transform={`translate(${tw.x},${tw.y})`}
                role="button" tabIndex={0} aria-label={`${nameOf(id)} — ${t(`cogitaRegions.look.${look}`)}`}
                onClick={(e) => { e.preventDefault(); e.stopPropagation(); setTower(id); setRegionPanel(false); }}
                onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setTower(id); } }}
                onPointerEnter={() => setHover(id)} onPointerLeave={() => setHover((h) => (h === id ? null : h))}
                data-rg-tower={id} data-rg-look={look} data-rg-role={tw.role}>
                <circle className="rg-hit" r={16 * px} />
                <circle className="rg-dot" r={r} strokeWidth={look === 'met' ? 2.5 * px : 0} />
                {look === 'conquered' && <path className="rg-flag" d={`M${2 * px},${-r}v${-9 * px}l${6 * px},${2.5 * px}l${-6 * px},${2.5 * px}`} strokeWidth={1.2 * px} />}
                {p.goal === id && <circle className="rg-goal" r={r + 4 * px} strokeWidth={1.5 * px} />}
                {labels.has(id) && <text className="rg-label" y={r + 13 * px} fontSize={fs} textAnchor="middle" strokeWidth={3 * px}>{short(id)}</text>}
              </g>
            );
          })}
          {/* Region names: all at world zoom (with %), the neighbours faded at region zoom. */}
          {map.regions.map((r) => {
            if (level === 'region' && r.key === region) return null;
            const pr = progress.get(r.key)!;
            const pct = pr.total === 0 ? 0 : Math.round((100 * pr.done) / pr.total);
            return (
              <g key={r.key} className={`rg-rname${level === 'region' ? ' is-faded' : ''}`} transform={`translate(${nameAt(r)[0]},${nameAt(r)[1]})`} role="button" tabIndex={0}
                aria-label={t('cogitaRegions.region.open', { name: regionName(r) })}
                onClick={(e) => { e.preventDefault(); e.stopPropagation(); enter(r.key, true); }}
                onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); enter(r.key, true); } }} data-rg-region-name={r.key}>
                <text fontSize={fs * (level === 'world' ? 1.1 : 0.95)} textAnchor="middle" strokeWidth={3 * px}>{regionName(r)}</text>
                {level === 'world' && <text y={fs * 1.25} fontSize={fs * 0.9} textAnchor="middle" strokeWidth={3 * px} className="rg-pct">{t('cogitaRegions.region.pct', { pct })}</text>}
              </g>
            );
          })}
        </svg>
        {p.debug && (
          <section className="rg-debug" aria-label={t('cogitaRegions.debug.title')} data-rg-debug="">
            <h4>{t('cogitaRegions.debug.title')}</h4>
            <p>{t('cogitaRegions.debug.sources', { list: map.sources.map((s) => t(`cogitaRegions.debug.source.${s}`)).join(' › ') })}</p>
            <p>{t('cogitaRegions.debug.time', { regions: map.ms.regions.toFixed(1), layout: map.ms.layout.toFixed(1) })}</p>
            <ul>
              {map.regions.map((r) => (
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
      {note !== null && <p className="wk-note" role="status" data-rg-note="">{note}</p>}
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
              {focus !== null ? ` · ${regionName(focus)}` : ''}
            </p>
            {btns.length > 0 && (
              <div className="rg-actions">
                {btns.map((b) => <button key={b.key} type="button" className={`wk-btn${b.line === true ? ' wk-btn-line' : ''}${b.small === true ? ' is-small' : ''}`} title={b.title} onClick={b.onClick} data-rg-action={b.key}>{b.label}</button>)}
              </div>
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

      {regionPanel && focus !== null && tower === null && (() => {
        const pr = progress.get(focus.key)!;
        const labs = regionLabs(focus.key);
        const eps = regionEpisodes(focus.key);
        const due = fadingCards(focus.key);
        const name = regionName(focus);
        return (
          <section className="rg-panel" aria-label={name} data-rg-panel="region" data-rg-region-panel={focus.key}>
            <header className="rg-ptop">
              <h3>{focus.name ?? name}</h3>
              <button type="button" className="rg-close" aria-label={t('common.close')} onClick={() => setRegionPanel(false)}>×</button>
            </header>
            <p className="rg-state" data-rg-done={pr.done} data-rg-total={pr.total}>{t('cogitaRegions.region.conquered', { done: pr.done, total: pr.total })}</p>
            {pr.fading.length > 0 && <p className="rg-state" data-rg-fading={pr.fading.length}>{t('cogitaRegions.region.fading', { count: pr.fading.length })}</p>}
            {(labs.length > 0 || eps.length > 0) && (
              <ul className="rg-rows">
                {labs.map((lb) => <li key={lb.id}><span>{t('cogitaRegions.region.lab', { name: lb.name })}</span></li>)}
                {eps.map((l) => <li key={l.id}><button type="button" className="rg-row" onClick={() => switchTo({ lens: 'stories', id: l.id })}>{t('cogitaRegions.region.episode', { name: l.name })}</button></li>)}
              </ul>
            )}
            <div className="rg-actions">
              <button type="button" className="wk-btn" disabled={p.explore === null} onClick={() => p.explore?.(focus.towers, t('cogitaRegions.region.checkTitle', { name }))} data-rg-check="">{t('cogitaRegions.region.check')}</button>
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
