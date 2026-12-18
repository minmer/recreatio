/**
 * 2026-12-17 — WHAT THE REGIONS VIEW READS, from what the classic map already has (the shown world, its lines, the question paths)
 * and the documents of the base (episodes, worksheets, class sessions, `settings.mapHints`). Computed only while the view is shown,
 * once per world / base revision — never per frame — and stored nowhere.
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
import { labSpots, regionMapOf, rgInputOf, type RgMap } from './rgBuild';
import { readMapHints, type MapHints } from './rgHints';
import { episodeLine, qpathLine, sessionLine, storyLines, type LensLine } from './rgLenses';

/** A lab (worksheet) or an episode standing on the map: at `mapHints.at`, else at the first tower it links. */
export interface Lab { readonly id: string; readonly kind: 'lab' | 'episode'; readonly name: string; readonly tower: string; readonly towers: readonly string[] }

export type Spot = { readonly x: number; readonly y: number; readonly q: number; readonly r: number } | null;

export interface RegionsData {
  readonly map: RgMap;
  readonly hints: MapHints;
  readonly stories: readonly LensLine[];
  readonly episodes: readonly LensLine[];
  readonly qpaths: readonly LensLine[];
  readonly sessions: readonly LensLine[];
  readonly labs: readonly Lab[];
  /** Where each lab / episode stands (`labSpots`): inside its tower's deepest region, never on a border or a name. */
  readonly spots: ReadonlyMap<string, Spot>;
  readonly tags: ReturnType<typeof worldTags>;
}

export function useRegionsData(o: { readonly active: boolean; readonly lib: CogitaLibrary; readonly world: World; readonly lines: Lines; readonly cards: readonly Card[]; readonly paths: readonly QPath[] }): RegionsData | null {
  const { active, lib, world, lines, cards, paths } = o;
  const rev = lib.revision;
  const hintsKey = JSON.stringify(lib.settingsEntry()?.data.mapHints ?? null);
  const hints = useMemo(() => readMapHints(lib.settingsEntry()?.data.mapHints), [hintsKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const map = useMemo(() => {
    if (!active) return null;
    const partOf = (id: string): string | undefined => { const p = lib.entry(id)?.data._part; return typeof p === 'string' && p !== '' ? p : undefined; };
    return regionMapOf(rgInputOf(world, partOf, hints));
  }, [active, world, hints]); // eslint-disable-line react-hooks/exhaustive-deps
  const rest = useMemo(() => {
    if (!active) return null;
    const tower = (ref: string): string | null => {
      const r = ref.trim();
      const id = r.startsWith('@') ? lib.byImportRef(r.slice(1), 'entity')?.id ?? null : r;
      return id !== null && world.places.has(id) ? id : null;
    };
    const episodes = lib.docs('episode').map((d) => episodeLine(readEpisode(d.id, d.data), tower)).filter((l) => l.stops.length > 0);
    const labs = lib.docs('worksheet').flatMap((d): Lab[] => {
      const w = readWorkspace(d.id, d.data);
      const towers = sheetTowers(w).map(tower).filter((x): x is string => x !== null);
      const at = hints.at.get(d.id);
      const place = at !== undefined && world.places.has(at) ? at : towers[0];
      return place === undefined ? [] : [{ id: d.id, kind: 'lab' as const, name: w.name, tower: place, towers }];
    });
    for (const ep of episodes) {
      const at = hints.at.get(ep.id);
      const place = at !== undefined && world.places.has(at) ? at : ep.stops[0]?.tower;
      if (place !== undefined) labs.push({ id: ep.id, kind: 'episode', name: ep.name, tower: place, towers: ep.stops.map((x) => x.tower) });
    }
    const sessions = lib.docs('classsession').flatMap((d): LensLine[] => {
      try {
        const s = readClassSession(d.id, d.data);
        const sw = sessionWorldOf(lib, cards, [], d.id);
        const line = sessionLine(s.id, s.name, s.items.map((it) => itemLinks(it, sw).towers), world);
        return line.stops.length === 0 ? [] : [line];
      } catch { return []; }
    });
    return {
      stories: storyLines(lines, world), episodes, labs, sessions,
      qpaths: paths.map((p) => qpathLine(p, lines, world)).filter((l) => l.stops.length > 0),
      tags: worldTags(world)
    };
  }, [active, world, lines, cards, paths, hints, rev]); // eslint-disable-line react-hooks/exhaustive-deps
  const spots = useMemo(() => (map === null || rest === null ? new Map<string, Spot>() : labSpots(map, rest.labs)), [map, rest]);
  return map === null || rest === null ? null : { map, hints, ...rest, spots };
}
