/**
 * 2026-12-18 — „SPRAWDZENIE WIDOKU": WHY SOMETHING DOES NOT APPEAR IN THE REGIONS VIEW. Pure; the texts come from
 * `locales/<lang>/cogitaMapView.json` (`check.*`). The same function feeds the author-only panel inside the view and the import
 * (`rgImport.ts` → `planImport` warnings). Nothing here blocks anything.
 * <code>
 *   unknownRef      a reference in mapHints (any depth, with its path) names nothing of the right kind in this world
 *   regionEmpty     a region whose towers and areas hold no tower of the map (not drawn)
 *   towerTwice      a tower listed directly in two regions at the same depth (the first listing wins)
 *   regionLoose     a region (≥ 5 towers) whose towers hardly need each other: under 0.2 prerequisites per tower stay inside it
 *                   (2026-12-18: no longer "under 80 % stay inside" — a prerequisite into an EARLIER sibling region is the normal
 *                   build of a subject and is never reported)
 *   regionLater     a tower that needs a tower of a LATER sibling region (the list order is the order of the build)
 *   regionCycle     sibling regions that need each other in a circle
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

export const VIEW_CHECKS = ['unknownRef', 'regionEmpty', 'towerTwice', 'regionLoose', 'regionLater', 'regionCycle', 'storyNoTowers', 'storyRoleTwice', 'storySideNeeded', 'labNoPlace', 'pathNoTowers', 'lessonNoTowers'] as const;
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

/** A region is loose when fewer than this many prerequisites per tower stay inside it (and it holds at least LOOSE_MIN_TOWERS towers). */
export const LOOSE_PER_TOWER = 0.2;
const LOOSE_MIN_TOWERS = 5;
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
  /* A region whose towers hardly need each other: under LOOSE_PER_TOWER prerequisites inside per tower (from LOOSE_MIN_TOWERS towers). */
  nodes.forEach((n, i) => {
    const inside = under[i]!;
    if (inside.size < LOOSE_MIN_TOWERS) return;
    let edges = 0;
    for (const tower of inside) for (const p of input.needs(tower)) if (inside.has(p)) edges += 1;
    if (edges / inside.size >= LOOSE_PER_TOWER) return;
    add('regionLoose', { name: n.hint.name, towers: inside.size, edges }, [...inside], n.path);
  });
  /*
    Order between sibling regions (the order of the list is the order of the build). A prerequisite into an EARLIER sibling is the normal
    build of a subject — never reported. Reported: a prerequisite into a LATER sibling, and regions that need each other in a circle.
  */
  const groups = new Map<number, number[]>();
  nodes.forEach((n, i) => groups.set(n.parent, [...(groups.get(n.parent) ?? []), i]));
  for (const sib of groups.values()) {
    if (sib.length < 2) continue;
    const towerAt = new Map<string, number>();
    for (const s of sib) for (const tw of under[s]!) if (!towerAt.has(tw)) towerAt.set(tw, s);
    /* needs[a][b]: the towers of sibling a that need a tower of sibling b. */
    const needs = new Map<string, string[]>();
    for (const a of sib) {
      for (const tw of under[a]!) {
        for (const p of input.needs(tw)) {
          const b = towerAt.get(p);
          if (b !== undefined && b !== a) needs.set(`${a}>${b}`, [...(needs.get(`${a}>${b}`) ?? []), tw]);
        }
      }
    }
    if (needs.size === 0) continue;
    const reach = new Set<string>(needs.keys());
    for (const k of sib) for (const a of sib) for (const b of sib) if (a !== b && reach.has(`${a}>${k}`) && reach.has(`${k}>${b}`)) reach.add(`${a}>${b}`);
    const cyclic = (a: number, b: number): boolean => reach.has(`${a}>${b}`) && reach.has(`${b}>${a}`);
    const done = new Set<number>();
    for (const a of sib) {
      if (done.has(a)) continue;
      const ring = sib.filter((b) => b === a || cyclic(a, b));
      if (ring.length < 2) continue;
      for (const b of ring) done.add(b);
      add('regionCycle', { list: ring.map((b) => `"${nodes[b]!.hint.name}"`).join(', ') }, uniq(ring.flatMap((b) => [...under[b]!])), nodes[ring[0]!]!.path);
    }
    for (const a of sib) {
      for (const b of sib) {
        const pulled = needs.get(`${a}>${b}`);
        if (pulled === undefined || sib.indexOf(b) < sib.indexOf(a) || cyclic(a, b)) continue;
        add('regionLater', { name: nodes[a]!.hint.name, later: nodes[b]!.hint.name, list: list(uniq(pulled)) }, uniq(pulled), nodes[a]!.path);
      }
    }
  }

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
