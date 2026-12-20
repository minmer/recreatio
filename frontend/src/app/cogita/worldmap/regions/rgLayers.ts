/**
 * 2026-12-18 — THE LAYERS OF THE MAP, as one model the renderer consumes. Pure (no React, no store, no DOM).
 *
 * What stands on the map besides the towers, from what the base already has plus the optional `settings.mapHints` (`rgHints.ts`):
 * <code>
 *   stories   an episode as a route: leading question, colour, start (a tower or the edge), ordered stations (the towers its segments
 *             link, then its own towers, then the towers its hint gives a role), checkpoints, parts (segments), the knowledge role of
 *             every tower (required | refreshed | taught | story), what the learner still lacks, how far he is
 *   labs      a worksheet as a building: anchor (`at`, else the centre of its towers), needed vs used towers, method, open / closed
 *   paths     a question path as signposts: anchor tower, steps, promise, closing check
 *   lessons   a prepared class session as a route: its items in order with their towers (independent of a running lesson)
 *   anchors   one generic list { id, kind, towers, at? } for the layout
 * </code>
 * Without hints every episode is a route whose linked towers are all "taught" (the required ones derived from the prerequisites);
 * every worksheet a lab that needs the towers of its "review" phases. Learner state is optional: without it nothing is conquered.
 * Nothing here changes learner data or conquest.
 */

import type { ClassSession, Episode } from '../../layers/layers';
import type { Workspace } from '../../workspace/workspace';
import type { QPath } from '../wmPaths';
import { EDGE, NO_HINTS, type MapHints, type OpenRule, type StoryHint } from './rgHints';

/* -- Input ------------------------------------------------------------------------------------------------------------------- */

/** An episode, reduced to what the map needs (`episodeIn`). Tower ids are already resolved. */
export interface EpisodeIn {
  readonly id: string;
  readonly name: string;
  /** Segments in order (a flow episode: its parts, or none). */
  readonly parts: readonly { readonly id: string; readonly name: string; readonly towers: readonly string[] }[];
  readonly checkpoints: readonly { readonly id: string; readonly name?: string; readonly after?: string }[];
  /** Its own towers (and those of its markers), after the parts. */
  readonly towers: readonly string[];
}

/** A worksheet (lab), reduced (`labIn`). */
export interface LabIn {
  readonly id: string;
  readonly name: string;
  /** Every tower it links (tasks, methods), in order. */
  readonly towers: readonly string[];
  /** The towers of its "review" phases — the default of what it needs. */
  readonly review: readonly string[];
  /** The names of its methods — the default of what it trains. */
  readonly methods: readonly string[];
}

/** A question path, reduced (`pathIn`). */
export interface PathIn {
  readonly id: string;
  readonly name: string;
  readonly promise: string;
  /** Its steps as towers, in order (place steps; flow steps as the towers their sections lead to — `qpathLine`). */
  readonly steps: readonly string[];
  /** Its anchors that are towers. */
  readonly anchors: readonly string[];
  /** Steps the map cannot place on a tower here (flows not resolved, episodes, worksheets) — they still make the path exist. */
  readonly otherSteps?: number;
  readonly check: { readonly kind: 'questions'; readonly count: number } | { readonly kind: 'slide' } | null;
}

/** A class session, reduced (`lessonIn`). */
export interface LessonIn {
  readonly id: string;
  readonly name: string;
  readonly items: readonly { readonly id: string; readonly label: string; readonly towers: readonly string[] }[];
}

/** Where a learner is in an episode (`FlowPosition` at `episode:<id>`: step `<segment>@<sec>`, `done`). */
export interface StoryPosition {
  readonly part?: string;
  readonly done?: boolean;
}

export interface LayersInput {
  /** `readMapHints(settings.mapHints)` — ids resolved. */
  readonly hints?: MapHints;
  /** A tower of the shown world (`world.places.has`). */
  readonly isTower: (id: string) => boolean;
  /** Its direct prerequisites (`world.places.get(id)?.needs`). */
  readonly needs: (tower: string) => readonly string[];
  readonly episodes?: readonly EpisodeIn[];
  readonly labs?: readonly LabIn[];
  readonly paths?: readonly PathIn[];
  readonly lessons?: readonly LessonIn[];
  /** Learner state (`WorldState.places.get(t)?.conquered`); without it nothing counts as conquered. */
  readonly conquered?: (tower: string) => boolean;
  /** Learner position per episode (`positionFor(progress.positions, EPISODE_POSITION(id))` → `storyPositionOf`). */
  readonly storyAt?: (episode: string) => StoryPosition | undefined;
}

/* -- Model ------------------------------------------------------------------------------------------------------------------- */

export type TowerRole = 'required' | 'refreshed' | 'taught' | 'story';

export interface Station {
  readonly tower: string;
  readonly role: TowerRole;
  /** The part (segment) that links it first. */
  readonly part?: string;
}

export interface StoryLayer {
  readonly id: string;
  readonly name: string;
  readonly question?: string;
  readonly colour?: string;
  readonly start: { readonly kind: 'tower'; readonly tower: string } | { readonly kind: 'edge' };
  /** Where its sign stands (`at`), else at its start tower. */
  readonly at?: string;
  readonly stations: readonly Station[];
  readonly parts: readonly { readonly id: string; readonly name: string; readonly towers: readonly string[] }[];
  /** `station`: the index of the last station of the part it follows (−1: before the first; absent: by time only). */
  readonly checkpoints: readonly { readonly id: string; readonly name?: string; readonly after?: string; readonly station?: number }[];
  /** Every tower of the story with its role (required towers included). */
  readonly roles: ReadonlyMap<string, TowerRole>;
  readonly required: readonly string[];
  /** `required` was derived from the prerequisites (no "required" in the hint). */
  readonly derived: boolean;
  /** Required towers the learner has not conquered (all of them without learner state). */
  readonly missing: readonly string[];
  /** Refreshed towers the learner lacks — re-explained briefly on the way. */
  readonly refresh: readonly string[];
  readonly progress?: { readonly partsDone: number; readonly partsTotal: number; readonly done: boolean; readonly at?: string };
}

export type LabAnchor = { readonly kind: 'at'; readonly tower: string } | { readonly kind: 'centre'; readonly towers: readonly string[] };

export interface LabLayer {
  readonly id: string;
  readonly name: string;
  readonly anchor: LabAnchor;
  readonly needs: readonly string[];
  readonly uses: readonly string[];
  readonly method?: string;
  readonly rule: OpenRule;
  readonly open: boolean;
  /** How many more needed towers must be conquered ("brakuje 3 wież"). */
  readonly missing: number;
  /** The needed towers not conquered yet. */
  readonly missingTowers: readonly string[];
}

export interface PathLayer {
  readonly id: string;
  readonly name: string;
  readonly promise: string;
  readonly anchor?: string;
  readonly steps: readonly string[];
  readonly check: PathIn['check'];
}

export interface LessonLayer {
  readonly id: string;
  readonly name: string;
  readonly items: readonly { readonly id: string; readonly label: string; readonly towers: readonly string[] }[];
  readonly towers: readonly string[];
  readonly at?: string;
}

/** The generic anchor list the layout takes. */
export interface LayerAnchor {
  readonly id: string;
  readonly kind: 'lab' | 'story' | 'path' | 'lesson';
  readonly towers: readonly string[];
  readonly at?: string;
  /** 2026-12-19 — the towers that decide its home hub (a lab: what it needs; a story: its taught towers; default: `towers`). */
  readonly core?: readonly string[];
  /** 2026-12-19 — `at` comes from the hints (it stands at that tower, never in a hub). */
  readonly pinned?: boolean;
  /** 2026-12-19 — a story's start tower named in its hint (it decides the home hub). */
  readonly start?: string;
}

export interface MapLayers {
  readonly stories: readonly StoryLayer[];
  readonly labs: readonly LabLayer[];
  readonly paths: readonly PathLayer[];
  readonly lessons: readonly LessonLayer[];
  readonly anchors: readonly LayerAnchor[];
}

/* -- Building ---------------------------------------------------------------------------------------------------------------- */

const uniq = (xs: readonly string[]): string[] => [...new Set(xs)];

/** How many needed towers a rule asks for. */
export function neededCount(rule: OpenRule, needs: number): number {
  if (rule === 'always') return 0;
  if (rule === 'any') return Math.min(1, needs);
  if (rule === 'all') return needs;
  return Math.min(rule.atLeast, needs);
}

/** The role of a tower in a story: the first role list naming it, else taught. */
function roleIn(hint: StoryHint | undefined, tower: string): TowerRole {
  if (hint === undefined) return 'taught';
  if (hint.required?.includes(tower) === true) return 'required';
  if (hint.refreshed.includes(tower)) return 'refreshed';
  if (hint.taught.includes(tower)) return 'taught';
  if (hint.story.includes(tower)) return 'story';
  return 'taught';
}

export function storyOf(input: LayersInput, ep: EpisodeIn): StoryLayer | null {
  const hints = input.hints ?? NO_HINTS;
  const { isTower } = input;
  const hint = hints.stories.get(ep.id);
  const partOf = new Map<string, string>();
  const linked: string[] = [];
  for (const p of ep.parts) for (const t of p.towers) if (isTower(t)) { if (!partOf.has(t)) partOf.set(t, p.id); linked.push(t); }
  for (const t of ep.towers) if (isTower(t)) linked.push(t);
  /* Towers the hint gives a role (not required) belong to the story too — after the linked ones, in the order listed. */
  const extra = hint === undefined ? [] : [...hint.refreshed, ...hint.taught, ...hint.story].filter(isTower);
  const stationTowers = uniq([...linked, ...extra]);
  if (stationTowers.length === 0) return null;
  const stations: Station[] = stationTowers.map((tower) => ({ tower, role: roleIn(hint, tower), ...(partOf.has(tower) ? { part: partOf.get(tower)! } : {}) }));
  const inStory = new Set(stationTowers);
  const derived = hint?.required === undefined;
  const required = derived
    ? uniq(stations.filter((s) => s.role === 'taught' || s.role === 'refreshed').flatMap((s) => input.needs(s.tower)).filter((t) => isTower(t) && !inStory.has(t)))
    : hint!.required!.filter(isTower);
  const roles = new Map<string, TowerRole>();
  for (const t of required) roles.set(t, 'required');
  for (const s of stations) roles.set(s.tower, s.role);
  const conquered = input.conquered ?? (() => false);
  const start = hint?.start === EDGE ? { kind: 'edge' as const } : { kind: 'tower' as const, tower: hint?.start !== undefined && isTower(hint.start) ? hint.start : stations[0]!.tower };
  const lastOf = new Map<string, number>();
  stations.forEach((s, i) => { if (s.part !== undefined) lastOf.set(s.part, i); });
  /* A part without a station of its own: its checkpoint stands after the last station of an earlier part. */
  let running = -1;
  const partEnd = new Map<string, number>();
  for (const p of ep.parts) { running = Math.max(running, lastOf.get(p.id) ?? -1); partEnd.set(p.id, running); }
  const at = hints.at.get(ep.id);
  const pos = input.storyAt?.(ep.id);
  const partIndex = pos?.part === undefined ? -1 : ep.parts.findIndex((p) => p.id === pos.part);
  const progress = pos === undefined ? undefined : pos.done === true
    ? { partsDone: ep.parts.length, partsTotal: ep.parts.length, done: true }
    : partIndex < 0 ? undefined : {
      partsDone: partIndex, partsTotal: ep.parts.length, done: false,
      ...(() => { const t = ep.parts[partIndex]!.towers.find(isTower); return t === undefined ? {} : { at: t }; })()
    };
  return {
    id: ep.id, name: ep.name, ...(hint?.question === undefined ? {} : { question: hint.question }), ...(hint?.colour === undefined ? {} : { colour: hint.colour }),
    start, ...(at !== undefined && isTower(at) ? { at } : start.kind === 'tower' ? { at: start.tower } : {}),
    stations, parts: ep.parts.map((p) => ({ id: p.id, name: p.name, towers: uniq(p.towers.filter(isTower)) })),
    checkpoints: ep.checkpoints.map((c) => ({
      id: c.id, ...(c.name === undefined ? {} : { name: c.name }), ...(c.after === undefined ? {} : { after: c.after }),
      ...(c.after !== undefined && partEnd.has(c.after) ? { station: partEnd.get(c.after)! } : {})
    })),
    roles, required, derived,
    missing: required.filter((t) => !conquered(t)),
    refresh: stations.filter((s) => s.role === 'refreshed' && !conquered(s.tower)).map((s) => s.tower),
    ...(progress === undefined ? {} : { progress })
  };
}

/**
 * Owner 2026-12-20 — can the story be understood now? Null: yes (every required tower conquered, or the story already finished);
 * else how many of its required towers are conquered. Towers only refreshed on the way do not hold it up (they are re-explained).
 */
export function storyWaits(s: Pick<StoryLayer, 'required' | 'missing' | 'progress'>): { readonly done: number; readonly total: number } | null {
  if (s.missing.length === 0 || s.progress?.done === true) return null;
  return { done: s.required.length - s.missing.length, total: s.required.length };
}

export function labOf(input: LayersInput, lab: LabIn): LabLayer | null {
  const hints = input.hints ?? NO_HINTS;
  const { isTower } = input;
  const hint = hints.labs.get(lab.id);
  const needs = uniq((hint?.needs ?? lab.review).filter(isTower));
  const needSet = new Set(needs);
  const uses = uniq((hint?.uses ?? lab.towers.filter((t) => !needSet.has(t))).filter(isTower));
  const at = hints.at.get(lab.id);
  const around = uniq([...needs, ...uses]);
  const anchor: LabAnchor | null = at !== undefined && isTower(at) ? { kind: 'at', tower: at } : around.length > 0 ? { kind: 'centre', towers: around } : null;
  if (anchor === null) return null;
  const conquered = input.conquered ?? (() => false);
  const rule = hint?.open ?? 'all';
  const missingTowers = needs.filter((t) => !conquered(t));
  const missing = Math.max(0, neededCount(rule, needs.length) - (needs.length - missingTowers.length));
  const method = hint?.method ?? (lab.methods.filter((m) => m.trim() !== '').join(', ') || undefined);
  return { id: lab.id, name: lab.name, anchor, needs, uses, ...(method === undefined ? {} : { method }), rule, open: missing === 0, missing, missingTowers };
}

export function pathOf(input: LayersInput, p: PathIn): PathLayer | null {
  const hints = input.hints ?? NO_HINTS;
  const { isTower } = input;
  const steps = uniq(p.steps.filter(isTower));
  const at = hints.at.get(p.id);
  const anchor = at !== undefined && isTower(at) ? at : p.anchors.find(isTower) ?? steps[0];
  if (anchor === undefined && steps.length === 0) return null;
  return { id: p.id, name: p.name, promise: p.promise, ...(anchor === undefined ? {} : { anchor }), steps, check: p.check };
}

export function lessonOf(input: LayersInput, s: LessonIn): LessonLayer | null {
  const hints = input.hints ?? NO_HINTS;
  const { isTower } = input;
  const items = s.items.map((it) => ({ id: it.id, label: it.label, towers: uniq(it.towers.filter(isTower)) }));
  const towers = uniq(items.flatMap((it) => it.towers));
  if (towers.length === 0) return null;
  const at = hints.at.get(s.id);
  return { id: s.id, name: s.name, items, towers, ...(at !== undefined && isTower(at) ? { at } : {}) };
}

/** Everything that stands on the map besides the towers. Elements that cannot be placed are left out (`rgChecks.ts` says why). */
export function layersOf(input: LayersInput): MapLayers {
  const stories = (input.episodes ?? []).map((e) => storyOf(input, e)).filter((x): x is StoryLayer => x !== null);
  const labs = (input.labs ?? []).map((l) => labOf(input, l)).filter((x): x is LabLayer => x !== null);
  const paths = (input.paths ?? []).map((p) => pathOf(input, p)).filter((x): x is PathLayer => x !== null);
  const lessons = (input.lessons ?? []).map((s) => lessonOf(input, s)).filter((x): x is LessonLayer => x !== null);
  const anchors: LayerAnchor[] = [
    ...labs.map((l): LayerAnchor => ({ id: l.id, kind: 'lab', towers: uniq([...l.needs, ...l.uses]), ...(l.needs.length > 0 ? { core: l.needs } : {}), ...(l.anchor.kind === 'at' ? { at: l.anchor.tower } : {}) })),
    ...stories.map((s): LayerAnchor => ({ id: s.id, kind: 'story', towers: s.stations.map((x) => x.tower), ...(() => { const c = s.stations.filter((x) => x.role === 'taught').map((x) => x.tower); return c.length > 0 && c.length < s.stations.length ? { core: c } : {}; })(), ...(s.at === undefined ? {} : { at: s.at }) })),
    ...paths.map((p): LayerAnchor => ({ id: p.id, kind: 'path', towers: p.steps, ...(p.anchor === undefined ? {} : { at: p.anchor }) })),
    ...lessons.map((l): LayerAnchor => ({ id: l.id, kind: 'lesson', towers: l.towers, ...(l.at === undefined ? {} : { at: l.at }) }))
  ];
  /* 2026-12-19 — `at` given in the hints pins a thing to its tower (no hub); a story's own start tower decides its home hub. */
  const hints = input.hints ?? NO_HINTS;
  const pinned = anchors.map((a): LayerAnchor => {
    const at = hints.at.get(a.id);
    const start = a.kind === 'story' ? hints.stories.get(a.id)?.start : undefined;
    return { ...a, ...(at !== undefined && input.isTower(at) ? { pinned: true } : {}), ...(start !== undefined && start !== EDGE && input.isTower(start) ? { start } : {}) };
  });
  return { stories, labs, paths, lessons, anchors: pinned };
}

/* -- Adapters from the stored documents (phase 2 wires them in `useMapData.ts`; the import uses them too) ---------------- */

/** `tower`: a stored reference → a tower id (or `null`); the same resolver `episodeLine` takes. */
export type TowerOf = (ref: string) => string | null;
const mapped = (refs: readonly string[], tower: TowerOf): string[] => refs.map(tower).filter((x): x is string => x !== null);

export function episodeIn(ep: Episode, tower: TowerOf): EpisodeIn {
  return {
    id: ep.id, name: ep.name,
    parts: ep.segments.map((s) => ({ id: s.id, name: s.name, towers: mapped(s.links.towers, tower) })),
    checkpoints: ep.checkpoints.map((c) => ({ id: c.id, ...(c.name === undefined ? {} : { name: c.name }), ...(c.after === undefined ? {} : { after: c.after }) })),
    towers: uniq([...mapped(ep.towers, tower), ...ep.markers.flatMap((m) => mapped(m.links.towers, tower))])
  };
}

export function labIn(ws: Workspace, tower: TowerOf): LabIn {
  const tasks = ws.phases.flatMap((p) => p.tasks.flatMap((k) => k.links.towers));
  return {
    id: ws.id, name: ws.name,
    towers: uniq(mapped([...tasks, ...ws.methods.flatMap((m) => m.towers)], tower)),
    review: uniq(mapped(ws.phases.filter((p) => p.purpose === 'review').flatMap((p) => p.tasks.flatMap((k) => k.links.towers)), tower)),
    methods: ws.methods.map((m) => m.name)
  };
}

/** `steps`: the towers of the path in order (the view: `qpathLine(...).stops`; without the map's lines: its place steps). */
export function pathIn(p: QPath, tower: TowerOf, steps?: readonly string[]): PathIn {
  const places = p.steps.flatMap((s) => (s.kind === 'place' ? [s.place] : []));
  const flows = p.steps.length - places.length;
  return {
    id: p.id, name: p.title, promise: p.promise,
    steps: steps === undefined ? mapped(places, tower) : [...steps],
    anchors: mapped(p.anchors.flatMap((a) => (a.kind === 'place' ? [a.place] : [])), tower),
    otherSteps: (steps === undefined ? flows : 0) + (p.layerSteps?.length ?? 0),
    check: p.check === null ? null : p.check.kind === 'questions' ? { kind: 'questions', count: p.check.questions.length } : { kind: 'slide' }
  };
}

/** `itemTowers`: per item the towers it brings (the view: `itemLinks(it, sessionWorld).towers`; without it: the item's own links). */
export function lessonIn(s: ClassSession, tower: TowerOf, itemTowers?: (item: ClassSession['items'][number]) => readonly string[]): LessonIn {
  return {
    id: s.id, name: s.name,
    items: s.items.map((it) => ({ id: it.id, label: it.note ?? it.id, towers: uniq(mapped(itemTowers === undefined ? it.links.towers : itemTowers(it), tower)) }))
  };
}

/** A stored episode position step (`<segment>@<sec>` or a story spot) → the part id, if it names one of the episode's segments. */
export function storyPositionOf(ep: Pick<EpisodeIn, 'parts'>, pos: { readonly step?: string; readonly done?: boolean } | undefined): StoryPosition | undefined {
  if (pos === undefined) return undefined;
  const seg = (pos.step ?? '').split('@')[0] ?? '';
  const part = ep.parts.some((p) => p.id === seg) ? seg : undefined;
  return { ...(part === undefined ? {} : { part }), ...(pos.done === true ? { done: true } : {}) };
}

/**
 * Round 4 (2026-12-18) — ONE ROUTE KIND: a class session read as an episode (its items as the parts, in order), so lessons and
 * episodes are drawn, hinted (`mapHints.stories[].of` may name a class session), listed and opened alike in the map.
 * The stored documents stay what they are; only the view reads them as one kind.
 */
export function lessonAsEpisode(l: LessonIn): EpisodeIn {
  return { id: l.id, name: l.name, parts: l.items.map((it) => ({ id: it.id, name: it.label, towers: it.towers })), checkpoints: [], towers: [] };
}

/** The layer input as the map reads it: lessons among the stories (`lessonAsEpisode`); `lessonIds` says which ones. */
export function routesInput(input: LayersInput): { readonly input: LayersInput; readonly lessonIds: ReadonlySet<string> } {
  const lessons = input.lessons ?? [];
  return { input: { ...input, episodes: [...(input.episodes ?? []), ...lessons.map(lessonAsEpisode)], lessons: [] }, lessonIds: new Set(lessons.map((l) => l.id)) };
}
