/**
 * 2026-12-18 — THE LAYERS OF THE MAP, as one model the renderer consumes. Pure (no React, no store, no DOM).
 *
 * What stands on the map besides the towers, from what the base already has plus the optional `settings.mapHints` (`rgHints.ts`):
 * <code>
 *   stories   an episode as a route: leading question, colour, start (a tower or the edge), ordered stations (the towers its segments
 *             link, then its own towers, then the towers its hint gives a role), checkpoints, parts (segments), the knowledge role of
 *             every tower (required | refreshed | taught | story), what the learner still lacks, how far he is
 *   labs      a worksheet as a building: anchor (`at`, else the centre of its towers), needed vs used towers, method, open / closed
 *   lessons   a prepared class session as a route: its items in order with their towers (independent of a running lesson)
 *   anchors   one generic list { id, kind, towers, at? } for the layout
 * </code>
 * 2026-12-20: what an episode needs and introduces is stated in the episode itself ("needs", "introduces"); those win over the hints.
 * Without either every episode is a route whose linked towers are all "taught" (the required ones derived from the prerequisites);
 * every worksheet a lab that needs the towers of its "review" phases. Learner state is optional: without it nothing is conquered.
 * Nothing here changes learner data or conquest.
 * 2026-12-26 (documentation/COGITA-WORLDS.md, 4c): what a story or a laboratory needs in ANOTHER world ("@@mathe:@…") goes the same way as
 * its towers (`outer`): stated by the episode, else by the hint, else derived from its towers. Only what is certainly missing there
 * holds it up; what this learner cannot read is not in the layers at all.
 */

import type { ClassSession, Episode } from '../../layers/layers';
import type { Workspace } from '../../workspace/workspace';
import { crossOf, crossText } from '../../worlds/outerRefs';
import type { OuterNeed } from '../../worlds/outerNeeds';
import type { OuterState } from '../../worlds/types';
import { EDGE, NO_HINTS, type MapHints, type OpenRule, type StoryHint } from './rgHints';

/* -- Input ------------------------------------------------------------------------------------------------------------------- */

/** An episode, reduced to what the map needs (`episodeIn`). Tower ids are already resolved. */
export interface EpisodeIn {
  readonly id: string;
  readonly name: string;
  /** Segments in order (a flow episode: its parts, or none). */
  readonly parts: readonly { readonly id: string; readonly name: string; readonly towers: readonly string[] }[];
  readonly checkpoints: readonly { readonly id: string; readonly name?: string; readonly after?: string }[];
  /** Its own towers (and those of its markers, and the ones it introduces), after the parts. */
  readonly towers: readonly string[];
  /** 2026-12-20 — the episode's own "needs" (towers known before; [] = nothing, open to everyone) and "introduces"; absent: not stated. They win over the map hint. */
  readonly needs?: readonly string[];
  readonly introduces?: readonly string[];
  /**
   * 2026-12-24 (GUARDIANS-ORDER §7) — the episode's own "needs" as the person asks them: towers resolved, single questions kept as they
   * are stored (`model/person.ts` personNeedsOf → personAsks); absent: not stated. And what the person says with the lock (`before`)
   * and afterwards (`welcome`).
   */
  readonly needRefs?: readonly string[];
  /** 2026-12-26 — those of its own "needs" that lie in another world ("@@mathe:@…"); absent: none. */
  readonly outer?: readonly string[];
  readonly before?: string;
  readonly welcome?: string;
  /** 2026-12-26 — a story played on a flow: how many steps it has (its place names a step, not a part); absent: a story of parts. */
  readonly steps?: number;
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
  /** 2026-12-26 — what its "review" phases link in another world ("@@mathe:@…"); absent: nothing. */
  readonly outer?: readonly string[];
}

/** A class session, reduced (`lessonIn`). */
export interface LessonIn {
  readonly id: string;
  readonly name: string;
  readonly items: readonly { readonly id: string; readonly label: string; readonly towers: readonly string[] }[];
}

/** Where a learner is in an episode (`FlowPosition` at `episode:<id>`: step `<segment>@<sec>`, `done`). */
export interface StoryPosition {
  /** The part the learner is in; at the end of one: the next one. A story on a flow: its step. */
  readonly part?: string;
  /** A story on a flow: how many of its steps lie behind the learner. */
  readonly walked?: number;
  /** When the place was kept (ms): of several stories begun the one left last goes on first. */
  readonly when?: number;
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
  readonly lessons?: readonly LessonIn[];
  /** Learner state (`WorldState.places.get(t)?.conquered`); without it nothing counts as conquered. */
  readonly conquered?: (tower: string) => boolean;
  /** 2026-12-26 — what a tower needs in other worlds ("@@…", `ModelTower.outer`); absent: nothing. */
  readonly outerNeeds?: (tower: string) => readonly string[];
  /** 2026-12-26 — what this learner has there (`worlds/outerNeeds.ts` outerStateIn; `by`: the tower here that needs it). Absent: nothing of another world stands in the layers. */
  readonly outer?: (ref: string, by?: string) => OuterState;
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
  /** `required` was derived from the prerequisites (neither "needs" in the episode nor "required" in the hint). */
  readonly derived: boolean;
  /** Required towers the learner has not conquered (all of them without learner state). */
  readonly missing: readonly string[];
  /** 2026-12-26 — what it needs in another world, with this learner's state; absent: nothing (or nothing he can read). */
  readonly outer?: readonly OuterNeed[];
  /** Refreshed towers the learner lacks — re-explained briefly on the way. */
  readonly refresh: readonly string[];
  /** `at`: the part the learner is in (a story on a flow: the step). 2026-12-26 — on a flow the steps are its parts: a story left halfway is begun, whichever kind it is. */
  readonly progress?: { readonly partsDone: number; readonly partsTotal: number; readonly done: boolean; readonly at?: string; readonly when?: number };
  /** 2026-12-26 — its own "needs" of this world as its person asks them (`EpisodeIn.needRefs`; those of another world: `outer`), for whoever asks whether it is open (`model/nextStepInput.ts`). */
  readonly needRefs?: readonly string[];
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
  /** How many more needed towers must be conquered ("brakuje 3 wież"), here and in other worlds. */
  readonly missing: number;
  /** The needed towers not conquered yet. */
  readonly missingTowers: readonly string[];
  /** 2026-12-26 — what it needs in another world, with this learner's state; absent: nothing (or nothing he can read). */
  readonly outer?: readonly OuterNeed[];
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
  readonly kind: 'lab' | 'story' | 'lesson';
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
  readonly lessons: readonly LessonLayer[];
  readonly anchors: readonly LayerAnchor[];
}

/* -- Building ---------------------------------------------------------------------------------------------------------------- */

const uniq = (xs: readonly string[]): string[] => [...new Set(xs)];

/** The references into another world of a list, each once, as they are compared ("@@mathe:@…"). */
const outerOf = (refs: readonly string[]): string[] => uniq(refs.map(crossOf).filter((x) => x !== null).map(crossText));
/** … with this learner's state; one reference needed by several towers: what holds one of them up counts. What he cannot read is left out. */
function outerNeeded(input: LayersInput, refs: readonly { readonly ref: string; readonly by?: string }[]): { readonly outer?: readonly OuterNeed[] } {
  const look = input.outer;
  if (look === undefined || refs.length === 0) return {};
  const out = new Map<string, OuterNeed>();
  for (const { ref, by } of refs) {
    const state = look(ref, by);
    if (state !== 'away' && (!out.has(ref) || state === 'lacks')) out.set(ref, { ref, state });
  }
  return out.size === 0 ? {} : { outer: [...out.values()] };
}
const lacking = (outer: readonly OuterNeed[] | undefined): number => (outer ?? []).filter((x) => x.state === 'lacks').length;

/** How many needed towers a rule asks for. */
export function neededCount(rule: OpenRule, needs: number): number {
  if (rule === 'always') return 0;
  if (rule === 'any') return Math.min(1, needs);
  if (rule === 'all') return needs;
  return Math.min(rule.atLeast, needs);
}

/**
 * The role of a tower in a story. 2026-12-20: what the episode itself states decides — what it introduces is taught, what it needs is
 * required; once it says what it introduces, every other linked tower belongs to the story only (or is refreshed, when the map hint says
 * so). Else the first role list of the hint naming it, else taught.
 */
function roleIn(hint: StoryHint | undefined, tower: string, ep: Pick<EpisodeIn, 'needs' | 'introduces'>): TowerRole {
  if (ep.introduces?.includes(tower) === true) return 'taught';
  if (ep.needs?.includes(tower) === true) return 'required';
  if (ep.introduces !== undefined) return hint?.refreshed.includes(tower) === true ? 'refreshed' : 'story';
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
  for (const t of [...ep.towers, ...(ep.introduces ?? [])]) if (isTower(t)) linked.push(t);
  /* Towers the hint gives a role (not required) belong to the story too — after the linked ones, in the order listed. */
  const extra = hint === undefined ? [] : [...hint.refreshed, ...hint.taught, ...hint.story].filter(isTower);
  const stationTowers = uniq([...linked, ...extra]);
  if (stationTowers.length === 0) return null;
  const stations: Station[] = stationTowers.map((tower) => ({ tower, role: roleIn(hint, tower, ep), ...(partOf.has(tower) ? { part: partOf.get(tower)! } : {}) }));
  const inStory = new Set(stationTowers);
  const stated = ep.needs ?? hint?.required;
  const derived = stated === undefined;
  const required = derived
    ? uniq(stations.filter((s) => s.role === 'taught' || s.role === 'refreshed').flatMap((s) => input.needs(s.tower)).filter((t) => isTower(t) && !inStory.has(t)))
    : uniq(stated.filter(isTower));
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
  const total = ep.steps ?? ep.parts.length;
  const when = pos?.when === undefined ? {} : { when: pos.when };
  const progress = pos === undefined ? undefined : pos.done === true ? { partsDone: total, partsTotal: total, done: true }
    : ep.steps !== undefined ? (pos.part === undefined ? undefined : { partsDone: Math.min(total, pos.walked ?? 0), partsTotal: total, done: false, at: pos.part, ...when })
      : partIndex < 0 ? undefined : { partsDone: partIndex, partsTotal: total, done: false, at: ep.parts[partIndex]!.id, ...when };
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
    ...outerNeeded(input, derived
      ? stations.filter((s) => s.role === 'taught' || s.role === 'refreshed').flatMap((s) => outerOf(input.outerNeeds?.(s.tower) ?? []).map((ref) => ({ ref, by: s.tower })))
      : (ep.needs !== undefined ? ep.outer ?? [] : outerOf(hint?.required ?? [])).map((ref) => ({ ref }))),
    refresh: stations.filter((s) => s.role === 'refreshed' && !conquered(s.tower)).map((s) => s.tower),
    ...(progress === undefined ? {} : { progress }), ...(ep.needRefs === undefined ? {} : { needRefs: ep.needRefs.filter((x) => !x.startsWith('@@')) })
  };
}

/**
 * Owner 2026-12-20 — can the story be understood now? Null: yes (every required tower conquered, or the story already finished);
 * else how many of its required towers are conquered. Towers only refreshed on the way do not hold it up (they are re-explained).
 * 2026-12-26 — what it needs in another world counts with them, as far as it is known.
 */
export function storyWaits(s: Pick<StoryLayer, 'required' | 'missing' | 'progress' | 'outer'>): { readonly done: number; readonly total: number } | null {
  const lacks = lacking(s.outer), has = (s.outer ?? []).filter((x) => x.state === 'has').length;
  if ((s.missing.length === 0 && lacks === 0) || s.progress?.done === true) return null;
  return { done: s.required.length - s.missing.length + has, total: s.required.length + has + lacks };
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
  /* 2026-12-26 — what it needs in another world counts like a tower here; not looked at yet: it holds nobody up. */
  const { outer } = outerNeeded(input, outerOf(hint?.needs ?? lab.outer ?? []).map((ref) => ({ ref })));
  const all = needs.length + (outer?.length ?? 0);
  const missing = Math.max(0, neededCount(rule, all) - (all - missingTowers.length - lacking(outer)));
  const method = hint?.method ?? (lab.methods.filter((m) => m.trim() !== '').join(', ') || undefined);
  return { id: lab.id, name: lab.name, anchor, needs, uses, ...(method === undefined ? {} : { method }), rule, open: missing === 0, missing, missingTowers, ...(outer === undefined ? {} : { outer }) };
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
  const lessons = (input.lessons ?? []).map((s) => lessonOf(input, s)).filter((x): x is LessonLayer => x !== null);
  const anchors: LayerAnchor[] = [
    ...labs.map((l): LayerAnchor => ({ id: l.id, kind: 'lab', towers: uniq([...l.needs, ...l.uses]), ...(l.needs.length > 0 ? { core: l.needs } : {}), ...(l.anchor.kind === 'at' ? { at: l.anchor.tower } : {}) })),
    ...stories.map((s): LayerAnchor => ({ id: s.id, kind: 'story', towers: s.stations.map((x) => x.tower), ...(() => { const c = s.stations.filter((x) => x.role === 'taught').map((x) => x.tower); return c.length > 0 && c.length < s.stations.length ? { core: c } : {}; })(), ...(s.at === undefined ? {} : { at: s.at }) })),
    ...lessons.map((l): LayerAnchor => ({ id: l.id, kind: 'lesson', towers: l.towers, ...(l.at === undefined ? {} : { at: l.at }) }))
  ];
  /* 2026-12-19 — `at` given in the hints pins a thing to its tower (no hub); a story's own start tower decides its home hub. */
  const hints = input.hints ?? NO_HINTS;
  const pinned = anchors.map((a): LayerAnchor => {
    const at = hints.at.get(a.id);
    const start = a.kind === 'story' ? hints.stories.get(a.id)?.start : undefined;
    return { ...a, ...(at !== undefined && input.isTower(at) ? { pinned: true } : {}), ...(start !== undefined && start !== EDGE && input.isTower(start) ? { start } : {}) };
  });
  return { stories, labs, lessons, anchors: pinned };
}

/* -- Adapters from the stored documents (phase 2 wires them in `useMapData.ts`; the import uses them too) ---------------- */

/** `tower`: a stored reference → a tower id (or `null`); the same resolver `episodeLine` takes. */
export type TowerOf = (ref: string) => string | null;
const mapped = (refs: readonly string[], tower: TowerOf): string[] => refs.map(tower).filter((x): x is string => x !== null);

/** `refId` (2026-12-24): a stored reference → the id of what it names (towers and single questions of `needs`); absent: as stored. */
export function episodeIn(ep: Episode, tower: TowerOf, refId: (ref: string) => string = (r) => r): EpisodeIn {
  return {
    id: ep.id, name: ep.name,
    parts: ep.segments.map((s) => ({ id: s.id, name: s.name, towers: mapped(s.links.towers, tower) })),
    checkpoints: ep.checkpoints.map((c) => ({ id: c.id, ...(c.name === undefined ? {} : { name: c.name }), ...(c.after === undefined ? {} : { after: c.after }) })),
    towers: uniq([...mapped(ep.towers, tower), ...ep.markers.flatMap((m) => mapped(m.links.towers, tower)), ...mapped(ep.introduces ?? [], tower)]),
    ...(ep.needs === undefined ? {} : { needs: mapped(ep.needs, tower) }), ...(ep.introduces === undefined ? {} : { introduces: mapped(ep.introduces, tower) }),
    ...(ep.needs === undefined ? {} : { needRefs: uniq(ep.needs.map((r) => { const far = crossOf(r); return far !== null ? crossText(far) : tower(r) ?? refId(r); })) }),
    ...(ep.needs === undefined || outerOf(ep.needs).length === 0 ? {} : { outer: outerOf(ep.needs) }),
    ...(ep.before === undefined ? {} : { before: ep.before }), ...(ep.welcome === undefined ? {} : { welcome: ep.welcome })
  };
}

export function labIn(ws: Workspace, tower: TowerOf): LabIn {
  const tasks = ws.phases.flatMap((p) => p.tasks.flatMap((k) => k.links.towers));
  const review = ws.phases.filter((p) => p.purpose === 'review').flatMap((p) => p.tasks.flatMap((k) => k.links.towers));
  const outer = outerOf(review);
  return {
    id: ws.id, name: ws.name,
    towers: uniq(mapped([...tasks, ...ws.methods.flatMap((m) => m.towers)], tower)),
    review: uniq(mapped(review, tower)),
    methods: ws.methods.map((m) => m.name), ...(outer.length === 0 ? {} : { outer })
  };
}

/** `itemTowers`: per item the towers it brings (the view: `itemLinks(it, sessionWorld).towers`; without it: the item's own links). */
export function lessonIn(s: ClassSession, tower: TowerOf, itemTowers?: (item: ClassSession['items'][number]) => readonly string[]): LessonIn {
  return {
    id: s.id, name: s.name,
    items: s.items.map((it) => ({ id: it.id, label: it.note ?? it.id, towers: uniq(mapped(itemTowers === undefined ? it.links.towers : itemTowers(it), tower)) }))
  };
}

/**
 * A stored episode position step (`<segment>@<sec>`) → the part id, if it names one of the episode's segments; `<segment>@end`: this part is
 * heard, the learner stands before the next one (2026-12-26). A story on a flow (`steps`): its step, and how many lie behind.
 */
export function storyPositionOf(ep: Pick<EpisodeIn, 'parts' | 'steps'>, pos: { readonly step?: string; readonly done?: boolean; readonly visited?: readonly string[]; readonly at?: number } | undefined): StoryPosition | undefined {
  if (pos === undefined) return undefined;
  const [seg = '', sec = ''] = (pos.step ?? '').split('@');
  const i = ep.parts.findIndex((p) => p.id === seg);
  const part = ep.steps !== undefined ? (seg === '' ? undefined : seg) : i < 0 ? undefined : (sec === 'end' ? ep.parts[i + 1] : undefined)?.id ?? seg;
  return {
    ...(part === undefined ? {} : { part, ...(ep.steps === undefined ? {} : { walked: Math.max(0, (pos.visited?.length ?? 0) - 1) }), ...(pos.at === undefined ? {} : { when: pos.at }) }),
    ...(pos.done === true ? { done: true } : {})
  };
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
