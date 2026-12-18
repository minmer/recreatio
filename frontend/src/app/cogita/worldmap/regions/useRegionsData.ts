/**
 * 2026-12-17/18 — WHAT THE REGIONS VIEW READS, from what the classic map already has (the shown world, its lines, the question paths)
 * and the documents of the base (episodes, worksheets, class sessions, `settings.mapHints`). Computed only while the view is shown;
 * the island itself (`rgIsland.ts`) is cached by the hash of everything that can move anything — never per frame, stored nowhere.
 *
 * Round 3: the layer anchors (`LayerAnchor`) come from the worksheets (lab), episodes (story), question paths (path) and class sessions
 * (lesson), placed by `mapHints.at` — phase 2 replaces this list with the layer model (`rgLayers.ts`).
 */

import { useMemo } from 'react';

import type { Card } from '../../cardBasics';
import { readClassSession, readEpisode } from '../../layers/layers';
import { itemLinks } from '../../classSession/sessionModel';
import { sessionWorldOf } from '../../classSession/sessionWorld';
import type { CogitaLibrary } from '../../store';
import { readWorkspace } from '../../workspace/workspace';
import { sheetTowers } from '../../worksheet/worksheetModel';
import type { QPath } from '../wmPaths';
import { worldTags } from '../wmTags';
import type { Lines, World } from '../wmTypes';
import { rgInputOf, type RgMap } from './rgBuild';
import { readMapHints, type MapHints } from './rgHints';
import { islandOf, type Island, type LayerAnchor } from './rgIsland';
import { episodeLine, qpathLine, sessionLine, storyLines, type LensLine } from './rgLenses';

/** Anything of a layer standing on the map, with its name (for panels and the legend). */
export interface Lab { readonly id: string; readonly kind: LayerAnchor['kind']; readonly name: string; readonly towers: readonly string[] }

export interface RegionsData {
  readonly island: Island;
  readonly map: RgMap;
  readonly hints: MapHints;
  readonly stories: readonly LensLine[];
  readonly episodes: readonly LensLine[];
  readonly qpaths: readonly LensLine[];
  readonly sessions: readonly LensLine[];
  /** Every layer anchor with its name (the island has where it stands: `island.anchors`). */
  readonly labs: readonly Lab[];
  readonly tags: ReturnType<typeof worldTags>;
}

/** The anchors of the current data (phase 1): worksheets, episodes, question paths, class sessions; `at` from `mapHints.at`. */
export function anchorsOf(labs: readonly Lab[], at: ReadonlyMap<string, string>): LayerAnchor[] {
  return labs.map((l) => { const a = at.get(l.id); return a === undefined ? { id: l.id, kind: l.kind, towers: l.towers } : { id: l.id, kind: l.kind, towers: l.towers, at: a }; });
}

export function useRegionsData(o: { readonly active: boolean; readonly lib: CogitaLibrary; readonly world: World; readonly lines: Lines; readonly cards: readonly Card[]; readonly paths: readonly QPath[] }): RegionsData | null {
  const { active, lib, world, lines, cards, paths } = o;
  const rev = lib.revision;
  const hintsKey = JSON.stringify(lib.settingsEntry()?.data.mapHints ?? null);
  const hints = useMemo(() => readMapHints(lib.settingsEntry()?.data.mapHints), [hintsKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const rest = useMemo(() => {
    if (!active) return null;
    const tower = (ref: string): string | null => {
      const r = ref.trim();
      const id = r.startsWith('@') ? lib.byImportRef(r.slice(1), 'entity')?.id ?? null : r;
      return id !== null && world.places.has(id) ? id : null;
    };
    const episodes = lib.docs('episode').map((d) => episodeLine(readEpisode(d.id, d.data), tower)).filter((l) => l.stops.length > 0);
    const labs: Lab[] = lib.docs('worksheet').flatMap((d): Lab[] => {
      const w = readWorkspace(d.id, d.data);
      const towers = sheetTowers(w).map(tower).filter((x): x is string => x !== null);
      return towers.length === 0 && !hints.at.has(d.id) ? [] : [{ id: d.id, kind: 'lab', name: w.name, towers }];
    });
    const sessions = lib.docs('classsession').flatMap((d): LensLine[] => {
      try {
        const s = readClassSession(d.id, d.data);
        const sw = sessionWorldOf(lib, cards, [], d.id);
        const line = sessionLine(s.id, s.name, s.items.map((it) => itemLinks(it, sw).towers), world);
        return line.stops.length === 0 ? [] : [line];
      } catch { return []; }
    });
    const qpaths = paths.map((p) => qpathLine(p, lines, world)).filter((l) => l.stops.length > 0);
    for (const ep of episodes) labs.push({ id: ep.id, kind: 'story', name: ep.name, towers: ep.stops.map((x) => x.tower) });
    for (const q of qpaths) labs.push({ id: q.id, kind: 'path', name: q.name, towers: q.stops.map((x) => x.tower) });
    for (const s of sessions) labs.push({ id: s.id, kind: 'lesson', name: s.name, towers: s.stops.map((x) => x.tower) });
    return { stories: storyLines(lines, world), episodes, labs, sessions, qpaths, tags: worldTags(world) };
  }, [active, world, lines, cards, paths, hints, rev]); // eslint-disable-line react-hooks/exhaustive-deps
  const island = useMemo(() => {
    if (!active || rest === null) return null;
    const partOf = (id: string): string | undefined => { const p = lib.entry(id)?.data._part; return typeof p === 'string' && p !== '' ? p : undefined; };
    return islandOf(world, lines, rgInputOf(world, partOf, hints), anchorsOf(rest.labs, hints.at));
  }, [active, world, lines, hints, rest]); // eslint-disable-line react-hooks/exhaustive-deps
  return island === null || rest === null ? null : { island, map: island.map, hints, ...rest };
}
