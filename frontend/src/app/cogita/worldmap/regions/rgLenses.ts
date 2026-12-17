/**
 * 2026-12-17 — THE LENSES OF THE REGIONS VIEW. Pure. A lens never moves a tower: it draws lines and highlights over the fixed map
 * (`rgBuild.ts`). One lens at a time.
 * <code>
 *   map      (default) prerequisites inside the visible region + the border crossings to its neighbours, nothing else
 *   stage    the towers of one chosen tag highlighted, the others faded but visible (never hidden)
 *   stories  one chosen episode or story as a metro line through its towers, stations labelled
 *   paths    one question path (`paths`, wmPaths.ts) as signposts and steps
 *   lesson   one prepared class session (classsession docs) — its route through the towers, independent of a running lesson
 * </code>
 * Plus the look of a tower and a region (conquered / fading / met / not started), and which few towers carry a label.
 */

import type { PlaceState } from '../wmState';
import type { Lines, World } from '../wmTypes';
import { flowSections, type QPath } from '../wmPaths';
import type { RgMap } from './rgBuild';

export const LENSES = ['map', 'stage', 'stories', 'paths', 'lesson'] as const;
export type Lens = (typeof LENSES)[number];

/** A line through towers (a story, an episode, a question path, a class session). `mark`: what the stop is (a part number). */
export interface LensLine {
  readonly id: string;
  readonly name: string;
  readonly kind: 'story' | 'episode' | 'qpath' | 'session';
  readonly stops: readonly { readonly tower: string; readonly mark?: string }[];
}

const dedupe = (stops: { tower: string; mark?: string }[]): { tower: string; mark?: string }[] => {
  const seen = new Set<string>();
  return stops.filter((s) => (seen.has(s.tower) ? false : (seen.add(s.tower), true)));
};

/** The stories (flows) of the classic map as lines: their stops in order (`Lines`). Deepenings too. */
export function storyLines(lines: Lines, world: World): LensLine[] {
  return [...lines.lines.values()]
    .map((l): LensLine => ({ id: l.id, name: l.name, kind: 'story', stops: dedupe(l.stops.filter((s) => world.places.has(s)).map((tower, i) => ({ tower, mark: String(i + 1) }))) }))
    .filter((l) => l.stops.length > 0);
}

/** An episode (`episode` doc) as a line: its segments in order (each tower marked with its segment number), then its own towers. */
export function episodeLine(ep: { readonly id: string; readonly name: string; readonly towers: readonly string[]; readonly segments: readonly { readonly links: { readonly towers: readonly string[] } }[] }, tower: (ref: string) => string | null): LensLine {
  const stops: { tower: string; mark?: string }[] = [];
  ep.segments.forEach((s, i) => { for (const r of s.links.towers) { const t = tower(r); if (t !== null) stops.push({ tower: t, mark: String(i + 1) }); } });
  for (const r of ep.towers) { const t = tower(r); if (t !== null) stops.push({ tower: t }); }
  return { id: ep.id, name: ep.name, kind: 'episode', stops: dedupe(stops) };
}

/** A question path as a line: a tower step is its tower, a flow step the towers its sections lead to (from `from` on). */
export function qpathLine(path: QPath, lines: Lines, world: World): LensLine {
  const stops: { tower: string; mark?: string }[] = [];
  path.steps.forEach((s, i) => {
    const mark = String(i + 1);
    if (s.kind === 'place') { if (world.places.has(s.place)) stops.push({ tower: s.place, mark }); return; }
    for (const sid of flowSections(lines, s.flow, s.from)) { const to = lines.sections.get(sid)?.to; if (to !== undefined && world.places.has(to)) stops.push({ tower: to, mark }); }
  });
  return { id: path.id, name: path.title, kind: 'qpath', stops: dedupe(stops) };
}

/** A class session as a line: per item (in order) the towers it links (`sessionModel.itemLinks`), marked with the item number. */
export function sessionLine(id: string, name: string, items: readonly (readonly string[])[], world: World): LensLine {
  const stops: { tower: string; mark?: string }[] = [];
  items.forEach((towers, i) => { for (const t of towers) if (world.places.has(t)) stops.push({ tower: t, mark: String(i + 1) }); });
  return { id, name, kind: 'session', stops: dedupe(stops) };
}

/** Lens "map": the prerequisite edges inside a region and those crossing its border ([from, to, crossing]). */
export function mapEdges(map: RgMap, world: World, region: string): [string, string, boolean][] {
  const out: [string, string, boolean][] = [];
  for (const t of map.regions.find((r) => r.key === region)?.towers ?? []) {
    for (const n of world.places.get(t)?.needs ?? []) if (map.towers.has(n)) out.push([n, t, map.regionOf.get(n) !== region]);
    for (const b of world.places.get(t)?.builds ?? []) if (map.towers.has(b) && map.regionOf.get(b) !== region) out.push([t, b, true]);
  }
  return out;
}

/* -- Look ---------------------------------------------------------------------------------------------------------------------- */

export type TowerLook = 'conquered' | 'fading' | 'met' | 'new';

/**
 * Conquered (full colour + small flag) · fading (has cards to review now, `dueOf`: matt colour) · met but not conquered (outline) ·
 * not started (a small light dot). No height, nothing for missing cards.
 */
export function towerLook(ps: Pick<PlaceState, 'conquered' | 'learning' | 'saturation'> | undefined, due: number): TowerLook {
  if (ps === undefined) return 'new';
  if (due > 0) return 'fading';
  if (ps.conquered) return 'conquered';
  return ps.learning > 0 || ps.saturation !== 'never' ? 'met' : 'new';
}

export interface RegionProgress { readonly done: number; readonly total: number; readonly fading: readonly string[] }

export function regionProgress(towers: readonly string[], look: (id: string) => TowerLook, conquered: (id: string) => boolean): RegionProgress {
  return { done: towers.filter(conquered).length, total: towers.length, fading: towers.filter((t) => look(t) === 'fading') };
}

/** At most this many labels on one screen. */
export const LABEL_MAX = 5;

/**
 * Which towers of the region carry a label (others only on tap/hover): the goal, the next tower, fading towers, the stations of the
 * active line — in this order, at most LABEL_MAX.
 */
export function labelled(o: { readonly towers: readonly string[]; readonly goal: string | null; readonly next: string | null; readonly fading: readonly string[]; readonly stations: readonly string[] }): string[] {
  const inside = new Set(o.towers);
  const out: string[] = [];
  const add = (id: string | null) => { if (id !== null && inside.has(id) && !out.includes(id) && out.length < LABEL_MAX) out.push(id); };
  add(o.goal);
  add(o.next);
  for (const f of o.fading.slice(0, 2)) add(f);
  for (const s of o.stations) add(s);
  return out;
}
