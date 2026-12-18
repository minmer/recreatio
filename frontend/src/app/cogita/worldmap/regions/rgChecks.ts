/**
 * 2026-12-18 — „SPRAWDZENIE WIDOKU": WHY SOMETHING DOES NOT APPEAR IN THE REGIONS VIEW. Pure; the texts come from
 * `locales/<lang>/cogitaMapView.json` (`check.*`). The same function feeds the author-only panel inside the view and the import
 * (`rgImport.ts` → `planImport` warnings). Nothing here blocks anything.
 * <code>
 *   unknownRef      a reference in mapHints (any depth, with its path) names nothing of the right kind in this world
 *   regionEmpty     a region whose towers and areas hold no tower of the map (not drawn)
 *   towerTwice      a tower listed directly in two regions at the same depth (the first listing wins)
 *   regionLoose     a region whose towers barely need each other: under 80 % of their prerequisites stay inside (≥ 3 counted);
 *                   names the towers that pull outward. A sub-region counts only prerequisites inside its parent.
 *   storyNoTowers   an episode that links no tower of the map (no route)
 *   storyRoleTwice  a tower in two role lists of one story (the first role wins: required › refreshed › taught › story)
 *   storySideNeeded a "story" (side knowledge) tower that a taught or refreshed tower of the same story needs
 *   labNoPlace      a lab (worksheet) with no tower and no "at" (no building)
 *   pathNoTowers    a question path with no tower step and no tower anchor (no signpost)
 *   lessonNoTowers  a class session whose items link no tower (no route)
 * </code>
 */

import { t } from '../../../core/i18n';
import { hintRefs, HINT_DEPTH, NO_HINTS, ROLE_KEYS, type HintWant, type MapHints, type RegionHint } from './rgHints';
import { storyOf, type LayersInput } from './rgLayers';

export const VIEW_CHECKS = ['unknownRef', 'regionEmpty', 'towerTwice', 'regionLoose', 'storyNoTowers', 'storyRoleTwice', 'storySideNeeded', 'labNoPlace', 'pathNoTowers', 'lessonNoTowers'] as const;
export type ViewCheckCode = (typeof VIEW_CHECKS)[number];

export interface ViewWarning {
  readonly code: ViewCheckCode;
  /** One sentence for the author (translated). */
  readonly message: string;
  /** Where in `mapHints` (`mapHints.regions[0].regions[2].towers[1]`), when it is about a hint. */
  readonly path?: string;
  /** What it is about (ids of towers, documents) — the import reports only what its plan touches. */
  readonly ids: readonly string[];
}

export interface ViewCheckInput extends LayersInput {
  /** `settings.mapHints` as stored (ids) — for the paths of unknown references. */
  readonly rawHints?: unknown;
  /** The towers of an area (a block, all parts, nested too); `undefined`: not an area. */
  readonly areaTowers?: (area: string) => readonly string[] | undefined;
  /** How a tower or document is named in a message (the lasting name "@…" or its label). */
  readonly label?: (id: string) => string;
}

/** Below this share of prerequisites inside, a region is loose. */
export const COHESION = 0.8;
/** Fewer counted prerequisites than this: no judgement. */
const COHESION_MIN = 3;
const NAMED_MAX = 6;

const uniq = (xs: readonly string[]): string[] => [...new Set(xs)];

/** One region of the hints with its path and depth, and the towers it lists itself (towers + all towers of its areas). */
interface Node { readonly hint: RegionHint; readonly path: string; readonly depth: number; readonly parent: number; readonly own: readonly string[] }

function regionNodes(hints: MapHints, input: ViewCheckInput): Node[] {
  const out: Node[] = [];
  const walk = (list: readonly RegionHint[], where: string, depth: number, parent: number) => list.forEach((r, i) => {
    const path = `${where}[${i}]`;
    const own = uniq([...r.towers.filter(input.isTower), ...r.areas.flatMap((a) => (input.areaTowers?.(a) ?? []).filter(input.isTower))]);
    out.push({ hint: r, path, depth, parent, own });
    const me = out.length - 1;
    if (depth < HINT_DEPTH) walk(r.regions, `${path}.regions`, depth + 1, me);
  });
  walk(hints.regions, 'mapHints.regions', 1, -1);
  return out;
}

/** Each tower's region (index into the nodes): the deepest listing wins, then the first in list order. */
function deepestOf(nodes: readonly Node[]): Map<string, number> {
  const at = new Map<string, number>();
  nodes.forEach((n, i) => { for (const t of n.own) { const had = at.get(t); if (had === undefined || nodes[had]!.depth < n.depth) at.set(t, i); } });
  return at;
}

const WANT_KEY: Readonly<Record<HintWant, string>> = {
  tower: 'cogitaMapView.want.tower', area: 'cogitaMapView.want.area', towerOrArea: 'cogitaMapView.want.towerOrArea',
  episode: 'cogitaMapView.want.episode', route: 'cogitaMapView.want.route', worksheet: 'cogitaMapView.want.worksheet', placed: 'cogitaMapView.want.placed'
};

export function viewChecks(input: ViewCheckInput): ViewWarning[] {
  const out: ViewWarning[] = [];
  const hints = input.hints ?? NO_HINTS;
  const name = input.label ?? ((id: string) => id);
  const list = (ids: readonly string[]): string => (ids.length <= NAMED_MAX ? ids.map(name).join(', ') : t('cogitaMapView.more', { list: ids.slice(0, NAMED_MAX).map(name).join(', '), count: ids.length - NAMED_MAX }));
  const add = (code: ViewCheckCode, params: Record<string, string | number>, ids: readonly string[], path?: string) =>
    out.push({ code, message: t(`cogitaMapView.check.${code}`, path === undefined ? params : { ...params, path }), ...(path === undefined ? {} : { path }), ids });

  /* -- References ------------------------------------------------------------------------------------------------------------ */
  const episodes = new Set((input.episodes ?? []).map((e) => e.id));
  const labs = new Set((input.labs ?? []).map((e) => e.id));
  const lessons = new Set((input.lessons ?? []).map((l) => l.id));
  const placed = new Set([...episodes, ...labs, ...(input.paths ?? []).map((p) => p.id), ...(input.lessons ?? []).map((l) => l.id)]);
  const isArea = (id: string) => input.areaTowers?.(id) !== undefined;
  const fits: Readonly<Record<HintWant, (id: string) => boolean>> = {
    tower: input.isTower, area: isArea, towerOrArea: (id) => input.isTower(id) || isArea(id),
    episode: (id) => episodes.has(id), route: (id) => episodes.has(id) || lessons.has(id), worksheet: (id) => labs.has(id), placed: (id) => placed.has(id)
  };
  for (const r of hintRefs(input.rawHints)) {
    if (!fits[r.want](r.ref)) add('unknownRef', { ref: name(r.ref), want: t(WANT_KEY[r.want]) }, [r.ref], r.path);
  }

  /* -- Regions ------------------------------------------------------------------------------------------------------------- */
  const nodes = regionNodes(hints, input);
  const deepest = deepestOf(nodes);
  /* All towers under a node (its own deepest ones and those of its sub-regions). */
  const under = nodes.map(() => new Set<string>());
  for (const [tower, i] of deepest) for (let n = i; n >= 0; n = nodes[n]!.parent) under[n]!.add(tower);
  nodes.forEach((n, i) => { if (under[i]!.size === 0 && n.own.length === 0) add('regionEmpty', { name: n.hint.name }, [], n.path); });
  /* The same tower directly in two regions of the same depth. */
  const direct = new Map<string, { depth: number; path: string }>();
  for (const n of nodes) {
    n.hint.towers.forEach((tw, j) => {
      if (!input.isTower(tw)) return;
      const key = `${n.depth}|${tw}`;
      const had = direct.get(key);
      if (had === undefined) direct.set(key, { depth: n.depth, path: `${n.path}.towers[${j}]` });
      else add('towerTwice', { tower: name(tw), first: had.path }, [tw], `${n.path}.towers[${j}]`);
    });
  }
  nodes.forEach((n, i) => {
    const inside = under[i]!;
    const scope = n.parent < 0 ? null : under[n.parent]!;
    let total = 0;
    let kept = 0;
    const pulling = new Map<string, number>();
    for (const tower of inside) {
      for (const p of input.needs(tower)) {
        if (!input.isTower(p) || (scope !== null && !scope.has(p))) continue;
        total += 1;
        if (inside.has(p)) kept += 1;
        else pulling.set(tower, (pulling.get(tower) ?? 0) + 1);
      }
    }
    if (total < COHESION_MIN || kept / total >= COHESION) return;
    const towers = [...pulling.entries()].sort((a, b) => b[1] - a[1] || (name(a[0]) < name(b[0]) ? -1 : 1)).map(([x]) => x);
    add('regionLoose', { name: n.hint.name, pct: Math.round((kept / total) * 100), list: list(towers) }, towers, n.path);
  });

  /* -- Stories ------------------------------------------------------------------------------------------------------------- */
  for (const ep of input.episodes ?? []) {
    const story = storyOf(input, ep);
    if (story === null) { add('storyNoTowers', { name: ep.name }, [ep.id]); continue; }
    const hint = hints.stories.get(ep.id);
    if (hint === undefined) continue;
    const seen = new Map<string, string>();
    for (const role of ROLE_KEYS) {
      for (const tw of (role === 'required' ? hint.required ?? [] : hint[role]).filter(input.isTower)) {
        const first = seen.get(tw);
        if (first === undefined) seen.set(tw, role);
        else add('storyRoleTwice', { name: ep.name, tower: name(tw), first: t(`cogitaMapView.role.${first}`), second: t(`cogitaMapView.role.${role}`) }, [ep.id, tw]);
      }
    }
    const side = new Set(story.stations.filter((s) => s.role === 'story').map((s) => s.tower));
    for (const s of story.stations) {
      if (s.role !== 'taught' && s.role !== 'refreshed') continue;
      for (const p of input.needs(s.tower)) if (side.has(p)) add('storySideNeeded', { name: ep.name, side: name(p), tower: name(s.tower) }, [ep.id, p]);
    }
  }

  /* -- Labs, paths, lessons ------------------------------------------------------------------------------------------------ */
  for (const lab of input.labs ?? []) {
    const hint = hints.labs.get(lab.id);
    const at = hints.at.get(lab.id);
    const any = [...(hint?.needs ?? lab.review), ...(hint?.uses ?? lab.towers)].some(input.isTower);
    if (!any && !(at !== undefined && input.isTower(at))) add('labNoPlace', { name: lab.name }, [lab.id]);
  }
  for (const p of input.paths ?? []) {
    const at = hints.at.get(p.id);
    if (p.steps.some(input.isTower) || p.anchors.some(input.isTower) || (at !== undefined && input.isTower(at)) || (p.otherSteps ?? 0) > 0) continue;
    add('pathNoTowers', { name: p.name }, [p.id]);
  }
  for (const s of input.lessons ?? []) if (!s.items.some((it) => it.towers.some(input.isTower))) add('lessonNoTowers', { name: s.name }, [s.id]);
  return out;
}
