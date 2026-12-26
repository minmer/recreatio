/**
 * 2026-12-17 — OPTIONAL HINTS FOR THE MAP (`settings.mapHints`, one key in the base's settings). Pure.
 *
 * Purely additive: a world without them renders as usual; nothing else reads them. Imported like every other
 * settings key ("@name" references are resolved by the import), exported again by `get_knowledge_setup`.
 * <code>
 *   "mapHints": {
 *     "regions": [ { "name": "Budowa atomu", "towers": ["@atom", "@elektron"], "areas": ["@dzial-atom"] } ],
 *     "short":   [ { "of": "@wlasciwosci-substancji", "name": "Właściwości" } ],
 *     "at":      [ { "of": "@arkusz-ph", "tower": "@kwasy" } ],
 *     "stories": [ { "of": "@odcinek", "question": "…?", "colour": "#c0392b", "start": "edge",
 *                    "required": ["@a"], "refreshed": ["@b"], "taught": ["@c"], "story": ["@d"] } ],
 *     "labs":    [ { "of": "@arkusz", "needs": ["@a"], "uses": ["@b"], "method": "Miareczkowanie", "open": "all" } ]
 *   }
 * </code>
 *   regions  (nested: a region may hold "regions" of its own; a tower or area belongs to the DEEPEST region listing it)
 *            an explicit region per tower ("towers") and/or per area ("areas": a block entry — all its parts, also of nested
 *            blocks); the order of the list is the order hint (earlier = closer to Start when prerequisites do not decide)
 *   short    a short map name per tower (wins over the derived one, `rgShort.ts`)
 *   at       where a lab (worksheet), an episode or a lesson (class session) stands on the map: at this tower
 *            (default: lab / lesson — the centre of the towers it links; episode — its start)
 *   stories  2026-12-18 — an episode as a route: its leading question, colour, start ("edge" or a tower) and the knowledge role of
 *            its towers (`rgLayers.ts`): required (needed before, not explained), refreshed (re-explained briefly only when the
 *            learner lacks it), taught (the core; its questions count for the groups — the default of every linked tower), story
 *            (side knowledge, never a prerequisite). Without "required" the required towers are derived: the direct prerequisites
 *            of the taught and refreshed towers that the episode does not link. Round 4 (2026-12-18): "of" may also name a class
 *            session (classsession) — lessons and episodes are one route kind in the map.
 *   labs     2026-12-18 — a worksheet as a building: the towers it needs (default: the towers of its "review" phases) versus the towers
 *            it uses (default: all other towers it links), the method or skill it trains (default: the names of its "methods"), and
 *            the rule when it is open: "all" (default) | "any" | "always" | a number n (at least n of the needed towers conquered).
 *   regions[].hub  2026-12-19 (map round 3) — the region's hub, a PLACE in the middle of its territory (no prerequisites, never
 *            conquered): { "intro": "@flow", "things": ["@path", "@episode", "@lesson"] } — "at" in bulk with the hub as the place;
 *            a thing listed in two hubs stands in the first. Without it every thing goes to a hub by default (`rgHubs.ts`).
 *            2026-12-23 (WB-RUIN-15): a laboratory never stands at a hub — listed here it stays among its towers (`rgPlace.ts`), and
 *            the check `hubLab` says where
 *   regions[].question  2026-12-24 (map use order §6) — one short sentence (at most 200 characters): what the region, read as a
 *            chapter, wants to know. Shown in the region's box and in the choice of the next region. Absent: the question of the story
 *            that forms the region's chapter (`stories[].question`), else no question — the app never invents one (`model/chapters.ts`).
 *   regions[].build  2026-12-26 — how the region is built: "chain" (each tower needs the one before) or "set" (they stand side by side on a
 *            shared foundation); regions[].base: the foundation of a set, one or more towers, also outside the region. Without "build" the
 *            form is detected (`rgForm.ts`) — then "base" says nothing.
 *   look     2026-12-19 — "station" (the abstract research-station look) or absent (today's landscape). Hubs and their clearings
 *            exist only when the world names a hub or a look: a world without either renders exactly as before.
 */

export const HINT_KEYS = ['regions', 'short', 'at', 'stories', 'labs', 'look'] as const;
const REGION_KEYS = ['name', 'question', 'towers', 'areas', 'regions', 'hub', 'build', 'base'];
/** 2026-12-26 — how a region may say it is built. */
const BUILDS = ['chain', 'set'] as const;
/** 2026-12-19 (map round 3) — the keys of a region's hub. */
const HUB_KEYS = ['intro', 'things'];
/** The looks a world may ask for (absent: today's landscape). */
export const LOOKS = ['station'] as const;
export type MapLook = (typeof LOOKS)[number];
/** How deep hints may nest (deeper lists are ignored). */
export const HINT_DEPTH = 4;
const SHORT_KEYS = ['of', 'name'];
const AT_KEYS = ['of', 'tower'];
const STORY_KEYS = ['of', 'question', 'colour', 'color', 'start', 'required', 'refreshed', 'taught', 'story'];
const LAB_KEYS = ['of', 'needs', 'uses', 'method', 'open'];
/** The four knowledge roles a story may give its towers, in the order a tower is looked up (the first list naming it wins). */
export const ROLE_KEYS = ['required', 'refreshed', 'taught', 'story'] as const;
/** The word for "the route comes in from the edge of the map" (instead of a tower). */
export const EDGE = 'edge';

export interface RegionHint {
  readonly name: string;
  readonly towers: readonly string[];
  readonly areas: readonly string[];
  /** Regions inside this one (deepest listing wins). */
  readonly regions: readonly RegionHint[];
  /** 2026-12-19 — the region's hub: what applies to the whole region (episodes, class sessions; never a laboratory) and its intro flow. */
  readonly hub?: HubHint;
  /** 2026-12-24 — the region's question as a chapter (one short sentence, trimmed, at most 200 characters). */
  readonly question?: string;
  /** 2026-12-26 — how it is built; absent: detected (`rgForm.ts`). */
  readonly build?: (typeof BUILDS)[number];
  /** 2026-12-26 — what a set stands on (towers, also outside the region). */
  readonly base?: readonly string[];
}

/** A region's hub (`regions[].hub`): `at` in bulk with the hub as the place. */
export interface HubHint {
  readonly intro?: string;
  readonly things: readonly string[];
}

/** When a lab is open: all needed towers conquered, any one, always, or at least n of them. */
export type OpenRule = 'all' | 'any' | 'always' | { readonly atLeast: number };

export interface StoryHint {
  readonly of: string;
  /** The leading question of the route. */
  readonly question?: string;
  /** "#rgb" / "#rrggbb". */
  readonly colour?: string;
  /** A tower or `EDGE`; default: the first station. */
  readonly start?: string;
  /** `undefined`: derived (the direct prerequisites of taught / refreshed towers outside the episode). */
  readonly required?: readonly string[];
  readonly refreshed: readonly string[];
  readonly taught: readonly string[];
  readonly story: readonly string[];
}

export interface LabHint {
  readonly of: string;
  /** `undefined`: the towers of the worksheet's "review" phases. */
  readonly needs?: readonly string[];
  /** `undefined`: every other tower the worksheet links. */
  readonly uses?: readonly string[];
  readonly method?: string;
  readonly open: OpenRule;
}

export interface MapHints {
  readonly regions: readonly RegionHint[];
  readonly short: ReadonlyMap<string, string>;
  readonly at: ReadonlyMap<string, string>;
  /** Per episode id (first listing wins). */
  readonly stories: ReadonlyMap<string, StoryHint>;
  /** Per worksheet id (first listing wins). */
  readonly labs: ReadonlyMap<string, LabHint>;
  /** 2026-12-19 — the look of the map (`undefined`: today's landscape). */
  readonly look?: MapLook;
}

export const NO_HINTS: MapHints = { regions: [], short: new Map(), at: new Map(), stories: new Map(), labs: new Map() };

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const str = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');
const strs = (v: unknown): string[] => (Array.isArray(v) ? v.map(str).filter((x) => x !== '') : str(v) === '' ? [] : [str(v)]);
const list = (v: unknown): Record<string, unknown>[] => (Array.isArray(v) ? v.filter(isObject) : []);
const uniq = (xs: readonly string[]): string[] => [...new Set(xs)];

const COLOUR = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;
/** A colour as written ("#rgb" / "#rrggbb"), else `undefined`. */
export const readColour = (v: unknown): string | undefined => (COLOUR.test(str(v)) ? str(v).toLowerCase() : undefined);

/** "all" | "any" | "always" | n ≥ 1 (also "3") → the rule; anything else: `null` (the reader falls back to "all"). */
export function readOpenRule(v: unknown): OpenRule | null {
  if (v === undefined) return 'all';
  const s = str(v).toLowerCase();
  if (s === 'all' || s === 'any' || s === 'always') return s;
  const n = typeof v === 'number' ? v : /^\d+$/.test(s) ? Number(s) : NaN;
  return Number.isInteger(n) && n >= 1 ? { atLeast: n } : null;
}

/** "chain" | "set" (any case), else `undefined` (detected). */
const readBuild = (v: unknown): RegionHint['build'] => BUILDS.find((b) => b === str(v).toLowerCase());

/** Reads `settings.mapHints` (anything else: no hints). Limits: 60 regions, names 60 characters. */
export function readMapHints(raw: unknown): MapHints {
  if (!isObject(raw)) return NO_HINTS;
  let budget = 200;
  const read = (v: unknown, depth: number): RegionHint[] => (depth > HINT_DEPTH ? [] : list(v).slice(0, 60).map((o, i): RegionHint => {
    budget -= 1;
    const hub = isObject(o.hub) ? { ...(str(o.hub.intro) === '' ? {} : { intro: str(o.hub.intro) }), things: uniq(strs(o.hub.things)).slice(0, 40) } : undefined;
    const question = str(o.question).slice(0, 200);
    const build = readBuild(o.build);
    const base = uniq(strs(o.base));
    return { name: str(o.name).slice(0, 60) || `#${i + 1}`, towers: strs(o.towers), areas: strs(o.areas), regions: budget > 0 ? read(o.regions, depth + 1) : [], ...(hub === undefined ? {} : { hub }), ...(question === '' ? {} : { question }), ...(build === undefined ? {} : { build }), ...(base.length === 0 ? {} : { base }) };
  }).filter((r) => r.towers.length > 0 || r.areas.length > 0 || r.regions.length > 0));
  const regions = read(raw.regions, 1);
  const short = new Map<string, string>();
  for (const o of list(raw.short)) { const of = str(o.of), name = str(o.name); if (of !== '' && name !== '' && !short.has(of)) short.set(of, name.slice(0, 40)); }
  const at = new Map<string, string>();
  for (const o of list(raw.at)) { const of = str(o.of), tower = str(o.tower); if (of !== '' && tower !== '' && !at.has(of)) at.set(of, tower); }
  const stories = new Map<string, StoryHint>();
  for (const o of list(raw.stories)) {
    const of = str(o.of);
    if (of === '' || stories.has(of)) continue;
    const question = str(o.question).slice(0, 200);
    const colour = readColour(o.colour ?? o.color);
    const start = str(o.start);
    stories.set(of, {
      of, ...(question === '' ? {} : { question }), ...(colour === undefined ? {} : { colour }), ...(start === '' ? {} : { start: start.toLowerCase() === EDGE ? EDGE : start }),
      ...(o.required === undefined ? {} : { required: uniq(strs(o.required)) }),
      refreshed: uniq(strs(o.refreshed)), taught: uniq(strs(o.taught)), story: uniq(strs(o.story))
    });
  }
  const labs = new Map<string, LabHint>();
  for (const o of list(raw.labs)) {
    const of = str(o.of);
    if (of === '' || labs.has(of)) continue;
    const method = str(o.method).slice(0, 80);
    labs.set(of, {
      of, ...(o.needs === undefined ? {} : { needs: uniq(strs(o.needs)) }), ...(o.uses === undefined ? {} : { uses: uniq(strs(o.uses)) }),
      ...(method === '' ? {} : { method }), open: readOpenRule(o.open) ?? 'all'
    });
  }
  const look = (LOOKS as readonly string[]).includes(str(raw.look).toLowerCase()) ? str(raw.look).toLowerCase() as MapLook : undefined;
  return { regions, short, at, stories, labs, ...(look === undefined ? {} : { look }) };
}

/** What the import says about `mapHints` (unknown keys, values it cannot read) — the caller translates (`cogitaData.import.mapHints.*`). */
export type HintProblem =
  | { readonly kind: 'notObject' }
  | { readonly kind: 'unknownKey'; readonly key: string; readonly where: string }
  | { readonly kind: 'badValue'; readonly key: string; readonly where: string; readonly value: string };

export function mapHintsProblems(raw: unknown): HintProblem[] {
  if (raw === undefined) return [];
  if (!isObject(raw)) return [{ kind: 'notObject' }];
  const out: HintProblem[] = [];
  for (const k of Object.keys(raw)) if (!(HINT_KEYS as readonly string[]).includes(k)) out.push({ kind: 'unknownKey', key: k, where: 'mapHints' });
  const each = (name: string, keys: readonly string[]) => list(raw[name]).forEach((o, i) => { for (const k of Object.keys(o)) if (!keys.includes(k)) out.push({ kind: 'unknownKey', key: k, where: `mapHints.${name}[${i}]` }); });
  const shown = (v: unknown): string => (typeof v === 'string' ? v : JSON.stringify(v) ?? String(v)).slice(0, 40);
  const nested = (v: unknown, where: string, depth: number): void => list(v).forEach((o, i) => {
    for (const k of Object.keys(o)) if (!REGION_KEYS.includes(k)) out.push({ kind: 'unknownKey', key: k, where: `${where}[${i}]` });
    if (o.hub !== undefined && !isObject(o.hub)) out.push({ kind: 'badValue', key: 'hub', where: `${where}[${i}]`, value: JSON.stringify(o.hub).slice(0, 40) });
    if (isObject(o.hub)) for (const k of Object.keys(o.hub)) if (!HUB_KEYS.includes(k)) out.push({ kind: 'unknownKey', key: k, where: `${where}[${i}].hub` });
    if (o.question !== undefined && (typeof o.question !== 'string' || o.question.trim().length > 200)) out.push({ kind: 'badValue', key: 'question', where: `${where}[${i}]`, value: (typeof o.question === 'string' ? o.question : JSON.stringify(o.question) ?? '').slice(0, 40) });
    if (o.build !== undefined && readBuild(o.build) === undefined) out.push({ kind: 'badValue', key: 'build', where: `${where}[${i}]`, value: shown(o.build) });
    if (o.base !== undefined && !(typeof o.base === 'string' || (Array.isArray(o.base) && o.base.every((x) => typeof x === 'string')))) out.push({ kind: 'badValue', key: 'base', where: `${where}[${i}]`, value: shown(o.base) });
    if (depth < HINT_DEPTH) nested(o.regions, `${where}[${i}].regions`, depth + 1);
  });
  nested(raw.regions, 'mapHints.regions', 1);
  each('short', SHORT_KEYS);
  each('at', AT_KEYS);
  each('stories', STORY_KEYS);
  each('labs', LAB_KEYS);
  list(raw.stories).forEach((o, i) => {
    for (const key of ['colour', 'color']) if (o[key] !== undefined && readColour(o[key]) === undefined) out.push({ kind: 'badValue', key, where: `mapHints.stories[${i}]`, value: shown(o[key]) });
  });
  if (raw.look !== undefined && !(LOOKS as readonly string[]).includes(str(raw.look).toLowerCase())) out.push({ kind: 'badValue', key: 'look', where: 'mapHints', value: shown(raw.look) });
  list(raw.labs).forEach((o, i) => { if (readOpenRule(o.open) === null) out.push({ kind: 'badValue', key: 'open', where: `mapHints.labs[${i}]`, value: shown(o.open) }); });
  return out;
}

/** What a reference in `mapHints` must name. */
export type HintWant = 'tower' | 'area' | 'towerOrArea' | 'episode' | 'route' | 'worksheet' | 'placed' | 'flow';

/** One reference in `mapHints`, with its path (`mapHints.regions[0].regions[2].towers[1]`) and what it must name. */
export interface HintRef {
  readonly path: string;
  readonly ref: string;
  readonly want: HintWant;
}

/**
 * Every reference in (raw or resolved) `mapHints`, at every depth: region towers / areas / base, `short.of` (a tower or an area — both have
 * names on the map), `at.of` (a lab, an episode or a lesson — `placed`), `at.tower`, `stories[].of` (an episode or a class session — one route kind, round 4),
 * its `start` (a tower, unless "edge") and the four role lists, `labs[].of` (a worksheet), its `needs` and `uses`.
 */
export function hintRefs(raw: unknown): HintRef[] {
  if (!isObject(raw)) return [];
  const out: HintRef[] = [];
  const many = (v: unknown, where: string, want: HintWant) => {
    if (Array.isArray(v)) v.forEach((x, i) => { if (str(x) !== '') out.push({ path: `${where}[${i}]`, ref: str(x), want }); });
    else if (str(v) !== '') out.push({ path: where, ref: str(v), want });
  };
  const one = (v: unknown, where: string, want: HintWant) => { if (str(v) !== '') out.push({ path: where, ref: str(v), want }); };
  const nested = (v: unknown, where: string, depth: number): void => list(v).forEach((o, i) => {
    many(o.towers, `${where}[${i}].towers`, 'tower');
    many(o.areas, `${where}[${i}].areas`, 'area');
    many(o.base, `${where}[${i}].base`, 'tower');
    if (isObject(o.hub)) { many(o.hub.things, `${where}[${i}].hub.things`, 'placed'); one(o.hub.intro, `${where}[${i}].hub.intro`, 'flow'); }
    if (depth < HINT_DEPTH) nested(o.regions, `${where}[${i}].regions`, depth + 1);
  });
  nested(raw.regions, 'mapHints.regions', 1);
  list(raw.short).forEach((o, i) => one(o.of, `mapHints.short[${i}].of`, 'towerOrArea'));
  list(raw.at).forEach((o, i) => { one(o.of, `mapHints.at[${i}].of`, 'placed'); one(o.tower, `mapHints.at[${i}].tower`, 'tower'); });
  list(raw.stories).forEach((o, i) => {
    one(o.of, `mapHints.stories[${i}].of`, 'route');
    if (str(o.start).toLowerCase() !== EDGE) one(o.start, `mapHints.stories[${i}].start`, 'tower');
    for (const k of ROLE_KEYS) many(o[k], `mapHints.stories[${i}].${k}`, 'tower');
  });
  list(raw.labs).forEach((o, i) => {
    one(o.of, `mapHints.labs[${i}].of`, 'worksheet');
    many(o.needs, `mapHints.labs[${i}].needs`, 'tower');
    many(o.uses, `mapHints.labs[${i}].uses`, 'tower');
  });
  return out;
}
