/**
 * 2026-12-18 — „SPRAWDZENIE MAPY": WHY SOMETHING DOES NOT APPEAR IN THE MAP. Pure; the texts come from
 * `locales/<lang>/cogitaMapView.json` (`check.*`). The same function feeds the author-only panel inside the view and the import
 * (`rgImport.ts` → `planImport` warnings). Nothing here blocks anything.
 * <code>
 *   unknownRef      a reference in mapHints (any depth, with its path) names nothing of the right kind in this world
 *   regionEmpty     a region whose towers and areas hold no tower of the map (not drawn)
 *   towerTwice      a tower listed directly in two regions at the same depth (the first listing wins)
 *   regionLoose     a region (≥ 5 towers) whose towers hardly need each other: under 0.2 prerequisites per tower stay inside it
 *                   (2026-12-18: no longer "under 80 % stay inside" — a prerequisite into an EARLIER sibling region is the normal
 *                   build of a subject and is never reported; 2026-12-19: no order or acyclicity
 *                   between sibling regions is checked — regions are thematic groups, prerequisites cross them both ways)
 *   storyNoTowers   an episode that links no tower of the map (no route)
 *   storyRoleTwice  a tower in two role lists of one story (the first role wins: required › refreshed › taught › story)
 *   storySideNeeded a "story" (side knowledge) tower that a taught or refreshed tower of the same story needs
 *   labNoPlace      a lab (worksheet) with no tower and no "at" (no building)
 *   lessonNoTowers  a class session whose items link no tower (no route)
 *   hubTwice        2026-12-19 — a thing (path, episode, lesson) listed in the hubs of two regions (the first listing wins)
 *   hubLab          2026-12-23 — a laboratory listed in a hub: it never stands there any more (WB-RUIN-15); the warning says where
 *                   it stands instead (beside its "at" tower, else among the towers it needs, else among those it uses — `rgPlace.ts`)
 * </code>
 */

import { t } from '../../../core/i18n';
import { isCross } from '../../worlds/outerRefs';
import { hintRefs, HINT_DEPTH, NO_HINTS, ROLE_KEYS, type HintWant, type MapHints, type RegionHint } from './rgHints';
import { defaultHub, hintKey, hubPlanOf, WORLD_HUB, type HubAnchor } from './rgHubs';
import { layersOf, routesInput, storyOf, type LabIn, type LayersInput } from './rgLayers';

export const VIEW_CHECKS = ['unknownRef', 'regionEmpty', 'towerTwice', 'regionLoose', 'storyNoTowers', 'storyRoleTwice', 'storySideNeeded', 'labNoPlace', 'lessonNoTowers', 'hubTwice', 'hubLab'] as const;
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
  /** 2026-12-19 — what a hub's intro may name (a flow or slides); `undefined`: not checked. */
  readonly isIntro?: (id: string) => boolean;
}

/** A region is loose when fewer than this many prerequisites per tower stay inside it (and it holds at least LOOSE_MIN_TOWERS towers). */
export const LOOSE_PER_TOWER = 0.2;
const LOOSE_MIN_TOWERS = 5;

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
  episode: 'cogitaMapView.want.episode', route: 'cogitaMapView.want.route', worksheet: 'cogitaMapView.want.worksheet', placed: 'cogitaMapView.want.placed', flow: 'cogitaMapView.want.flow'
};

/** 2026-12-23 — where a laboratory stands, without and with its region named (`hubLab`). */
const STANDS_KEY = {
  at: ['cogitaMapView.labWhere.at', 'cogitaMapView.labWhere.atIn'],
  needs: ['cogitaMapView.labWhere.needs', 'cogitaMapView.labWhere.needsIn'],
  uses: ['cogitaMapView.labWhere.uses', 'cogitaMapView.labWhere.usesIn']
} as const;
/** How many tower names a message lists before "…". */
const NAMES_SHOWN = 3;

/** Its towers went to another world by a cut. */
const wentAway = (r: RegionHint): boolean => r.towers.some(isCross) || r.areas.some(isCross) || r.regions.some(wentAway);

export function viewChecks(input: ViewCheckInput): ViewWarning[] {
  const out: ViewWarning[] = [];
  const hints = input.hints ?? NO_HINTS;
  const name = input.label ?? ((id: string) => id);
  const add = (code: ViewCheckCode, params: Record<string, string | number>, ids: readonly string[], path?: string) =>
    out.push({ code, message: t(`cogitaMapView.check.${code}`, path === undefined ? params : { ...params, path }), ...(path === undefined ? {} : { path }), ids });

  /* -- References ------------------------------------------------------------------------------------------------------------ */
  const episodes = new Set((input.episodes ?? []).map((e) => e.id));
  const labs = new Set((input.labs ?? []).map((e) => e.id));
  const lessons = new Set((input.lessons ?? []).map((l) => l.id));
  const placed = new Set([...episodes, ...labs, ...(input.lessons ?? []).map((l) => l.id)]);
  const isArea = (id: string) => input.areaTowers?.(id) !== undefined;
  const fits: Readonly<Record<HintWant, (id: string) => boolean>> = {
    tower: input.isTower, area: isArea, towerOrArea: (id) => input.isTower(id) || isArea(id),
    episode: (id) => episodes.has(id), route: (id) => episodes.has(id) || lessons.has(id), worksheet: (id) => labs.has(id), placed: (id) => placed.has(id), flow: input.isIntro ?? (() => true)
  };
  for (const r of hintRefs(input.rawHints)) {
    /* 2026-12-26 — what went to another world by a cut keeps its place in the list: the number of a region is its key (`worlds/cut/plan.ts`). */
    if (isCross(r.ref)) continue;
    if (!fits[r.want](r.ref)) add('unknownRef', { ref: name(r.ref), want: t(WANT_KEY[r.want]) }, [r.ref], r.path);
  }

  /* -- Regions ------------------------------------------------------------------------------------------------------------- */
  const nodes = regionNodes(hints, input);
  const deepest = deepestOf(nodes);
  /* All towers under a node (its own deepest ones and those of its sub-regions). */
  const under = nodes.map(() => new Set<string>());
  for (const [tower, i] of deepest) for (let n = i; n >= 0; n = nodes[n]!.parent) under[n]!.add(tower);
  nodes.forEach((n, i) => { if (under[i]!.size === 0 && n.own.length === 0 && !wentAway(n.hint)) add('regionEmpty', { name: n.hint.name }, [], n.path); });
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
  /*
    2026-12-23 — WHERE A LABORATORY STANDS (`rgPlace.ts`), for the warning `hubLab`: beside its "at" tower; else in the top region
    holding most of the towers it needs, there in the deepest region holding most; else the same by the towers it uses. The region
    is named only when the hints give every one of those towers a region and leave no tie (the island settles a tie by heights
    and keys only it knows); otherwise the message names the towers.
  */
  const topNode = (i: number): number => { let k = i; while (nodes[k]!.parent >= 0) k = nodes[k]!.parent; return k; };
  const most = (ks: readonly number[]): number | null => {
    const count = new Map<number, number>();
    for (const k of ks) count.set(k, (count.get(k) ?? 0) + 1);
    const best = Math.max(...count.values());
    const won = [...count].filter(([, c]) => c === best);
    return won.length === 1 ? won[0]![0] : null;
  };
  const regionOf = (towers: readonly string[]): string | null => {
    const at = towers.map((tw) => deepest.get(tw));
    if (at.length === 0 || at.some((i) => i === undefined)) return null;
    const leaves = at as number[];
    const home = most(leaves.map(topNode));
    const leaf = home === null ? null : most(leaves.filter((i) => topNode(i) === home));
    return leaf === null ? null : nodes[leaf]!.hint.name;
  };
  const listed = (ids: readonly string[]): string => ids.slice(0, NAMES_SHOWN).map(name).join(', ') + (ids.length > NAMES_SHOWN ? ', …' : '');
  const standsOf = (lab: LabIn): string => {
    const hint = hints.labs.get(lab.id);
    const at = hints.at.get(lab.id);
    const needs = uniq((hint?.needs ?? lab.review).filter(input.isTower));
    const needSet = new Set(needs);
    const uses = uniq((hint?.uses ?? lab.towers.filter((tw) => !needSet.has(tw))).filter(input.isTower));
    const [kind, towers] = at !== undefined && input.isTower(at) ? ['at', [at]] as const : needs.length > 0 ? ['needs', needs] as const : uses.length > 0 ? ['uses', uses] as const : [null, []] as const;
    if (kind === null) return t('cogitaMapView.labWhere.none');
    const region = regionOf(towers);
    const params = { tower: name(towers[0]!), towers: listed(towers) };
    return region === null ? t(STANDS_KEY[kind][0], params) : t(STANDS_KEY[kind][1], { ...params, region });
  };
  const labById = new Map((input.labs ?? []).map((l) => [l.id, l] as const));
  /* 2026-12-19 — the same thing in the hubs of two regions (the first listing wins, `rgHubs.ts`); 2026-12-23: a laboratory listed in
     a hub stands among its towers instead, each listing says so (`hubLab`, never `hubTwice`). */
  const hubFirst = new Map<string, string>();
  for (const n of nodes) {
    (n.hint.hub?.things ?? []).forEach((th, j) => {
      const where = `${n.path}.hub.things[${j}]`;
      const lab = labById.get(th);
      if (lab !== undefined) { add('hubLab', { thing: name(th), stands: standsOf(lab) }, [th], where); return; }
      const had = hubFirst.get(th);
      if (had === undefined) hubFirst.set(th, where);
      else add('hubTwice', { thing: name(th), first: had }, [th], where);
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

  /* -- Labs, lessons ------------------------------------------------------------------------------------------------------ */
  for (const lab of input.labs ?? []) {
    const hint = hints.labs.get(lab.id);
    const at = hints.at.get(lab.id);
    const any = [...(hint?.needs ?? lab.review), ...(hint?.uses ?? lab.towers)].some(input.isTower);
    if (!any && !(at !== undefined && input.isTower(at))) add('labNoPlace', { name: lab.name }, [lab.id]);
  }
  for (const s of input.lessons ?? []) if (!s.items.some((it) => it.towers.some(input.isTower))) add('lessonNoTowers', { name: s.name }, [s.id]);
  return out;
}

/** A region of the hints that no learner meets with a question. */
export interface QuietRegion { readonly name: string; readonly path: string }

/**
 * 2026-12-26 (world check `region.noQuestion`) — THE REGIONS WITHOUT A QUESTION. A region is a chapter; its question is its own
 * ("question" in the hints), else the one of its first story (`mapHints.stories[].question`) — the same rule as the map
 * (`model/chapters.ts`: the stories of a region are those whose hub or tower is there, listed ones first, then by id). A region that
 * is not drawn (no tower) is not asked for one.
 */
export function regionsWithoutQuestion(input: ViewCheckInput): QuietRegion[] {
  const hints = input.hints ?? NO_HINTS;
  const nodes = regionNodes(hints, input);
  if (nodes.length === 0) return [];
  const keyOf = (n: Node): string => hintKey([...n.path.matchAll(/\[(\d+)\]/g)].map((m) => Number(m[1])));
  const keys = nodes.map(keyOf);
  const tree = new Map(nodes.map((n, i) => [keys[i]!, { parent: n.parent < 0 ? null : keys[n.parent]! }] as const));
  const leafOf = new Map([...deepestOf(nodes)].map(([tower, i]) => [tower, keys[i]!] as const));
  const drawn = new Set<string>();
  for (const key of leafOf.values()) for (let k: string | null = key; k !== null && !drawn.has(k); k = tree.get(k)?.parent ?? null) drawn.add(k);
  const layers = layersOf(routesInput({ ...input, hints }).input);
  const questionOf = new Map(layers.stories.map((s) => [s.id, s.question ?? ''] as const));
  const anchors: readonly HubAnchor[] = layers.anchors.filter((a) => a.kind === 'story');
  const plan = hubPlanOf({ nodes: tree, leafOf, hints, anchors });
  const first = new Map<string, string>();
  const put = (id: string, hub: string): void => { if (hub !== WORLD_HUB && !first.has(hub)) first.set(hub, id); };
  for (const [id, hub] of plan.of) put(id, hub);
  for (const a of [...anchors].sort((x, y) => (x.id < y.id ? -1 : 1))) if (!plan.of.has(a.id)) put(a.id, (a.at === undefined ? undefined : leafOf.get(a.at)) ?? defaultHub({ nodes: tree, leafOf }, a));
  return nodes.flatMap((n, i) => {
    const key = keys[i]!;
    if (!drawn.has(key) || (n.hint.question ?? '') !== '') return [];
    const story = first.get(key);
    return story !== undefined && (questionOf.get(story) ?? '').trim() !== '' ? [] : [{ name: n.hint.name, path: n.path }];
  });
}
