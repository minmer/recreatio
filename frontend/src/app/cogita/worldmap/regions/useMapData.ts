/**
 * 2026-12-17/18 — WHAT THE MAP READS, from what the world already has (the shown world and its lines)
 * and the documents of the base (episodes, worksheets, class sessions, `settings.mapHints`). Computed only while the view is shown;
 * the island itself (`rgIsland.ts`) is cached by the hash of everything that can move anything — never per frame, stored nowhere.
 *
 * Round 3, phase 2: the layers come from the layer model (`rgLayers.ts`): episodes → stories, worksheets → labs,
 * class sessions → lessons, through the adapters (`episodeIn`, `labIn`, `lessonIn`). The input built here has
 * no learner state — the view adds what is conquered and where the learner is in each story (`layersOf` again, cheap); the island
 * takes only the anchors (`MapLayers.anchors`), so learner state never moves anything.
 */

import { useMemo } from 'react';
import { t, useT } from '../../../core/i18n';
import { step } from '../../../core/steps';

import type { Card } from '../../cardBasics';
import { readClassSession, readEpisode } from '../../layers/layers';
import { episodeFlowOf } from '../../episode/episodeLib';
import { isFlowEpisode } from '../../story/storyCore';
import { storyFits, storyUse } from '../../story/storyMode';
import { itemLinks } from '../../classSession/sessionModel';
import { sessionWorldOf } from '../../classSession/sessionWorld';
import type { CogitaLibrary } from '../../store';
import { readWorkspace } from '../../workspace/workspace';
import { worldKitSource } from '../../../pages/motion/bench/worldKits';
import { worldTags } from '../wmTags';
import type { Lines, World } from '../wmTypes';
import { crossText } from '../../worlds/outerRefs';
import { rgInputOf, type RgMap } from './rgBuild';
import type { ViewCheckInput } from './rgChecks';
import { readMapHints, type MapHints } from './rgHints';
import { islandOf, type Island, type LayerAnchor } from './rgIsland';
import { areaTowersOf, islandAnchors } from './rgView';
import { episodeIn, labIn, layersOf, lessonIn, routesInput, type EpisodeIn, type LayersInput, type MapLayers } from './rgLayers';
import { storyLines, type LensLine } from './rgLenses';

/** What a layer item is called and of which kind (panels, legend, buildings). */
export interface LayerName { readonly id: string; readonly kind: LayerAnchor['kind']; readonly name: string }

export interface MapData {
  readonly island: Island;
  readonly map: RgMap;
  readonly hints: MapHints;
  /** The self-study flows (roads), lens "stories" besides the episodes. */
  readonly stories: readonly LensLine[];
  /** The layer model's input without learner state (the view adds `conquered` and `storyAt`) — round 4: lessons read as stories. */
  readonly layerInput: LayersInput;
  /** Round 4: the class sessions among the stories (one route kind) and the input as stored (for „Sprawdzenie mapy").  */
  readonly lessonIds: ReadonlySet<string>;
  readonly sourceInput: LayersInput;
  /** Round 4: per route (episode or lesson) the class session that leads it in class (a lesson leads itself). */
  readonly leadBy: ReadonlyMap<string, string>;
  /** The layers without learner state (what the island was placed from). */
  readonly layers: MapLayers;
  /** The episodes as the layer model reads them (for the learner's position: `storyPositionOf`). */
  readonly episodeIns: ReadonlyMap<string, EpisodeIn>;
  /** Every layer item by id. */
  readonly names: ReadonlyMap<string, LayerName>;
  /** The rest of the input of „Sprawdzenie mapy" (`viewChecks`). */
  readonly checkInput: Pick<ViewCheckInput, 'rawHints' | 'areaTowers' | 'label'>;
  readonly tags: ReturnType<typeof worldTags>;
}

/** The layer data of a base (pure; the check calls it directly): the layer model input without learner state, the layers, names. */
export function layerDataOf(lib: CogitaLibrary, world: World, lines: Lines, cards: readonly Card[], hints: MapHints, teaching?: boolean) {
  const tower = (ref: string): string | null => {
    const r = ref.trim();
    const id = r.startsWith('@') ? lib.byImportRef(r.slice(1), 'entity')?.id ?? null : r;
    return id !== null && world.places.has(id) ? id : null;
  };
  /* 2026-12-24 (GUARDIANS-ORDER §7) — a single question an episode needs ("@question") → its entry id. */
  const refId = (ref: string): string => { const r = ref.trim(); return r.startsWith('@') ? lib.byImportRef(r.slice(1), 'entity')?.id ?? r : r; };
  const docName = new Map<string, string>();
  /* 2026-12-26 (D6) — `teaching` given: only the stories of that mode are on the map (in teacher mode a lesson-only one says so in its
     name); left out (the author's export): all of them. */
  const hidden = new Set<string>();
  const episodes = lib.docs('episode').flatMap((d) => {
    try {
      const read = readEpisode(d.id, d.data);
      let ep = episodeIn(read, tower, refId);
      /* 2026-12-26 — on a flow its place is a step: without them a story left halfway looked never begun (and its person locked again). */
      if (isFlowEpisode(read)) ep = { ...ep, steps: episodeFlowOf(lib, read)?.graph.nodes.length ?? 0 };
      if (teaching !== undefined) {
        const use = storyUse(lib, read);
        if (!storyFits(use, teaching)) hidden.add(ep.id);
        else if (use === 'lesson') ep = { ...ep, name: `${ep.name} · ${t('cogitaEpisode.withTeacher.sign')}` };
      }
      docName.set(ep.id, ep.name);
      return [ep];
    } catch { return []; }
  });
  /* 2026-12-23 (WORKSHEET's seam) — a worksheet that uses a kit of the world is written out with the world's kits (its tasks, its towers). */
  const kits = worldKitSource(lib.docs('kit').map((d) => ({ id: d.id, data: d.data as Record<string, unknown> })));
  const labs = lib.docs('worksheet').flatMap((d) => { try { const lb = labIn(readWorkspace(d.id, d.data, kits), tower); docName.set(lb.id, lb.name); return [lb]; } catch { return []; } });
  const leadBy = new Map<string, string>();
  const lessons = lib.docs('classsession').flatMap((d) => {
    try {
      const s = readClassSession(d.id, d.data);
      const sw = sessionWorldOf(lib, cards, [], d.id);
      docName.set(s.id, s.name);
      leadBy.set(s.id, s.id);
      for (const it of s.items) if (it.kind === 'episode') { const e = sw.episode(it.episode); if (e !== null && !leadBy.has(e.id)) leadBy.set(e.id, s.id); }
      return [lessonIn(s, tower, (it) => itemLinks(it, sw).towers)];
    } catch { return []; }
  });
  const sourceInput: LayersInput = {
    hints, isTower: (id) => world.places.has(id), needs: (id) => world.places.get(id)?.needs ?? [],
    outerNeeds: (id) => (world.places.get(id)?.outer ?? []).map(crossText),
    episodes, labs, lessons
  };
  /* Round 4: lessons and episodes are one route kind in the view. */
  const shownEpisodes = episodes.filter((e) => !hidden.has(e.id));
  const { input: layerInput, lessonIds } = routesInput({ ...sourceInput, episodes: shownEpisodes });
  const layers = layersOf(layerInput);
  const names = new Map<string, LayerName>();
  for (const a of layers.anchors) names.set(a.id, { id: a.id, kind: a.kind, name: docName.get(a.id) ?? a.id });
  return { stories: storyLines(lines, world), layerInput, sourceInput, lessonIds, leadBy, layers, episodeIns: new Map(shownEpisodes.map((e) => [e.id, e] as const)), names, docName, tags: worldTags(world) };
}

/** Everything the view reads, at once (pure; for checks and static renders — the hook below memoizes the same steps). */
export function mapDataOf(lib: CogitaLibrary, world: World, lines: Lines, cards: readonly Card[], teaching?: boolean): MapData {
  const rawHints = lib.settingsEntry()?.data.mapHints;
  const hints = readMapHints(rawHints);
  const { docName, ...shown } = layerDataOf(lib, world, lines, cards, hints, teaching);
  const partOf = (id: string): string | undefined => { const p = lib.entry(id)?.data._part; return typeof p === 'string' && p !== '' ? p : undefined; };
  const input = rgInputOf(world, partOf, hints);
  const island = islandOf(world, lines, input, islandAnchors(shown.layers));
  const label = (id: string): string => docName.get(id) ?? world.entries.get(id)?.label ?? id;
  return { island, map: island.map, hints, ...shown, checkInput: { rawHints, areaTowers: areaTowersOf(input), label } };
}

export function useMapData(o: { readonly lib: CogitaLibrary; readonly world: World; readonly lines: Lines; readonly cards: readonly Card[]; readonly teaching?: boolean }): MapData | null {
  const { lib, world, lines, cards, teaching } = o;
  const { lang } = useT();
  const rev = lib.revision;
  const rawHints = lib.settingsEntry()?.data.mapHints;
  const hintsKey = JSON.stringify(rawHints ?? null);
  const hints = useMemo(() => readMapHints(rawHints), [hintsKey]); // eslint-disable-line react-hooks/exhaustive-deps
  /* A world that cannot be laid out gives null (the host says so and the list of places stays usable) — there is no other map to fall back to. */
  const rest = useMemo(() => {
    try { return step('layers', () => layerDataOf(lib, world, lines, cards, hints, teaching)); } catch { return null; }
  }, [world, lines, cards, hints, rev, teaching, lang]); // eslint-disable-line react-hooks/exhaustive-deps
  const built = useMemo(() => {
    if (rest === null) return null;
    try {
      const partOf = (id: string): string | undefined => { const p = lib.entry(id)?.data._part; return typeof p === 'string' && p !== '' ? p : undefined; };
      const input = rgInputOf(world, partOf, hints);
      return { island: islandOf(world, lines, input, islandAnchors(rest.layers)), areaTowers: areaTowersOf(input) };
    } catch { return null; }
  }, [world, lines, hints, rest]); // eslint-disable-line react-hooks/exhaustive-deps
  if (built === null || rest === null) return null;
  const { docName, ...shown } = rest;
  const label = (id: string): string => docName.get(id) ?? world.entries.get(id)?.label ?? id;
  return { island: built.island, map: built.island.map, hints, ...shown, checkInput: { rawHints, areaTowers: built.areaTowers, label } };
}
