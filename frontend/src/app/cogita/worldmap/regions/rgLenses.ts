/**
 * 2026-12-17 — THE LENSES OF THE MAP. Pure. A lens never moves a tower: it draws lines and highlights over the fixed map
 * (`rgBuild.ts`). One lens at a time.
 * <code>
 *   map      (default) no lines; a chosen tower shows its direct prerequisites and dependents (`rgScene.ts` towerFocus)
 *   stage    the towers of one chosen tag highlighted, the others faded but visible (never hidden)
 *   stories  one chosen episode or story as a metro line through its towers, stations labelled
 *   lesson   one prepared class session (classsession docs) — its route through the towers, independent of a running lesson
 * </code>
 * Plus the look of a tower and a region (conquered / fading / met / not started).
 */

import type { PlaceState } from '../wmState';
import type { Lines, World } from '../wmTypes';

export const LENSES = ['map', 'stage', 'stories', 'lesson'] as const;
export type Lens = (typeof LENSES)[number];

/** A line through towers (a story, an episode, a class session). `mark`: what the stop is (a part number). */
export interface LensLine {
  readonly id: string;
  readonly name: string;
  readonly kind: 'story' | 'episode' | 'session';
  readonly stops: readonly { readonly tower: string; readonly mark?: string }[];
}

const dedupe = (stops: { tower: string; mark?: string }[]): { tower: string; mark?: string }[] => {
  const seen = new Set<string>();
  return stops.filter((s) => (seen.has(s.tower) ? false : (seen.add(s.tower), true)));
};

/** The stories (flows) of the map as lines: their stops in order (`Lines`). Deepenings too. */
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

/** A class session as a line: per item (in order) the towers it links (`sessionModel.itemLinks`), marked with the item number. */
export function sessionLine(id: string, name: string, items: readonly (readonly string[])[], world: World): LensLine {
  const stops: { tower: string; mark?: string }[] = [];
  items.forEach((towers, i) => { for (const t of towers) if (world.places.has(t)) stops.push({ tower: t, mark: String(i + 1) }); });
  return { id, name, kind: 'session', stops: dedupe(stops) };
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
