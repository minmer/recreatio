/**
 * 2026-12-18 — THE SCENE MODULE, READ (Part C of the owner's spec; format in documentation/scene-module-format.md).
 *
 * A scene is not a second engine: it is the `world` of a drawing (`liveModel.ts`) with six more words. Elements are the
 * things of the world (kinds, props, let, shapes, can, lock — as before); what is new is read here, tolerantly (what does
 * not fit falls away, nothing throws). This file is part of the public chunk (the tolerant reader) — keep it small.
 *
 * <code>
 *   world.kinds[]   "ports":  [{ "name": "plus", "x": 0, "y": -14, "sort": "pole", "max": 2 }]   docking points (x, y from the
 *                             element's position); an element WITHOUT ports acts as one port (concept maps) of sort "port"
 *                   "port":   "concept"            the sort of that single port (default "node")
 *                   "box":    [96, 30]             size of the default card (an element without shapes is drawn as a card)
 *                   "model", "states", "slot", "fields", "check"   how it behaves, what state it is in, what can lie in it,
 *                               what can be written into it, whether it is right (`unitModel.ts`)
 *                   "caption": "{R} Ω"   words under the element, always readable
 *                   "link":   { "sort": "wire"|"pipe"|"bond"|"arrow"|"plus"|"minus"|"relation", "pairs": [["pole", "pole"]], "corners": true }
 *                             this kind is a CONNECTION: its things join two ports ("a", "b"); pairs = which port sorts it
 *                             may join (none: any); corners: at right angles, like a circuit diagram
 *                   "can":    + "connect": true (element: the learner may dock new connections; link: the learner may draw
 *                             it), "drag": true (the learner moves the element; its x, y follow the finger),
 *                             "turn": true (… turns it by a quarter)
 *   world.things[]  "text":   the element's own words (a card, a relation's label)    "a", "b": "id.port" (or "id") — the ends
 *                             of a connection    "x", "y": an author pin    "turn": 90   turned (its ports and shapes)
 *                   "tray", "place", "accept", "check", "fields"   lies in the box of parts, in a place; what is right
 *   world.kits      ["electronics", { … }]   the kits that say how parts behave (`kits.ts`); with them "parts", "wanted",
 *                   "order", "marks", "scopes", "time" (`unitModel.ts`, `marks.ts`)
 *   world.space     { "kind": "free"|"ring"|"grid"|"strip"|"levels"|"layers"|"tree"|"radial"|"flow", "box": [x, y, w, h], … }
 *                   (the rest of the object goes to `scene/layout.ts` as options)
 *   world.kernel    the older short form: { "type": "network", "units", "labels" } (with "net" on the kinds) is the kit
 *                   „network", { "type": "rules", "transitions", "transforms", "states" } rules of the world itself. Results
 *                   are written into every thing as `through`, `across`, `reading`, `level`, `power`, `state`
 *   world.look      { "flow": { "value": "through", "scale": 1 }, "color": { "value", "min", "max", "scheme", "legend", "on" },
 *                     "width": { "value", "min", "max", "from", "to", "on" }, "number": { "value", "unit", "digits", "on" } }
 *   world.callouts  [{ "id", "to": "r2", "at": [x, y], "text", "blank": true, "show": "step >= 1" }]  leader lines; a blank
 *                   one is a slot for a card
 *   world.cards     [{ "id", "text" }]   name cards the learner drags onto blank callouts
 *   world.history   [{ "value": "a1.reading", "label", "unit" }]   small graphs of values over changes and time
 *   world.steps     [{ "show": [ids], "hide": [ids], "highlight": [ids], "focus": "id" | [ids], "zoom": 2, "say": "…",
 *                     "do": { "connect", "put", "write", "set", "act" … }, "pace": 0.2, "run": true,
 *                     "compare": { "a": { "label", "set": { "U": 6, "s1.closed": 0 } }, "b": { … } } }]
 *                   do: what the teacher does in this step (the words of `deeds.ts`); pace: slow motion (0.2) or faster; run:
 *                   time goes on or stands still (false)
 *   world.allow     + "connect": false (no new connections in this puzzle, even where kinds allow them)
 *   drawing "at"    the scene step to start at (a show step: { "graphic": "@x", "set": { "at": 2 } })
 * </code>
 */

import { isObject, record } from '../../../core/jsonKit';
import { readTextWorld, type TextWorld } from '../text/textModel';
import { readSolved, type SolvedSpec } from './deeds';
import { readKindLook, readPictureLook, readWays, readZoom, type KindLook, type PictureLook, type WaySpec, type ZoomSpec } from './sceneLook';
import {
  readFields, readModel, readParts, readScopes, readSlot, readStateWords, readTime, readUnit, readWanted, MARK_MODES, said,
  type FieldSpec, type MarkMode, type ModelSpec, type PartSpec, type ScopeSpec, type SlotSpec, type StateWordSpec, type TimeSpec, type Tone, type UnitSpec, type WantedSpec
} from './unitModel';

/**
 * The names a scene writes into every thing (results, place, state) — readable, never settable by rules. `text`: its words. `damaged`: 1 when
 * it is in a state a kit calls damage; `filled`: how many things lie in it; `placed`: 1 when it lies in a place; `nright`, `nwrong`, `nopen`, `nchecks` (of the
 * whole scene): how many places, fields, parts and connections are right, wrong, not yet done — and how many there are.
 */
export const SCENE_NAMES = ['through', 'across', 'reading', 'level', 'power', 'state', 'x', 'y', 'x2', 'y2', 'text', 'damaged', 'filled', 'placed', 'nright', 'nwrong', 'nopen', 'nchecks'] as const;

/** … of them the results: a kit that calls a value of its own like this would have it overwritten at every step. */
export const SCENE_RESULTS: ReadonlySet<string> = new Set(['through', 'across', 'reading', 'level', 'power', 'state', 'damaged', 'filled', 'placed', 'nright', 'nwrong', 'nopen', 'nchecks']);

export const SCENE_LIMITS = { ports: 8, pairs: 24, callouts: 40, cards: 40, history: 4, steps: 60, ids: 80, text: 120 } as const;

export const LINK_SORTS = ['wire', 'pipe', 'bond', 'arrow', 'plus', 'minus', 'relation'] as const;
export type LinkSort = (typeof LINK_SORTS)[number];

export const SPACE_KINDS = ['free', 'ring', 'grid', 'strip', 'levels', 'layers', 'tree', 'radial', 'flow'] as const;
export type SpaceKindName = (typeof SPACE_KINDS)[number];

export interface PortSpec {
  readonly name: string;
  readonly x: number;
  readonly y: number;
  readonly sort: string;
  /** How many connections the port takes (0: any). */
  readonly max: number;
}

export interface LinkSpec {
  readonly sort: LinkSort;
  /** Allowed pairs of port sorts (either direction); empty: any. */
  readonly pairs: readonly (readonly [string, string])[];
  /** 2026-12-20 — drawn at right angles, around the parts (a circuit diagram) — else straight. */
  readonly corners: boolean;
}

/** The scene words on a kind (all optional). */
export interface KindScene {
  readonly ports: readonly PortSpec[];
  readonly port: string;
  readonly box: readonly [number, number];
  readonly link: LinkSpec | null;
  readonly connect: boolean;
  readonly drag: boolean;
  readonly turn: boolean;
  /** How it behaves (its equations) — `null`: it does nothing by itself (a connection then is an ideal one). */
  readonly model: ModelSpec | null;
  readonly states: readonly StateWordSpec[];
  readonly slot: SlotSpec | null;
  readonly fields: readonly FieldSpec[];
  readonly check: string | null;
  readonly caption: string;
  /** 2026-12-23 — its shape, tone, icon, size in words, the zoom level it appears at (`sceneLook.ts`) — `null`: as before. */
  readonly look: KindLook | null;
  /** 2026-12-23 — an image thing (its `src` on the thing) — `null`: not one. */
  readonly picture: PictureLook | null;
}

export interface SpaceSpecRead {
  readonly kind: SpaceKindName;
  readonly box: readonly [number, number, number, number] | null;
  /** Everything else of the object, for `layout.ts`. */
  readonly options: Readonly<Record<string, unknown>>;
}

export interface LookMap {
  readonly value: string;
  readonly min: number | null;
  readonly max: number | null;
  /** Which things it applies to: 'links', 'elements', 'all' or kind names. */
  readonly on: readonly string[];
}

/** Which value goes into which form — several per form (each kit its own): the first that applies to a thing counts. */
export interface LookSpec {
  readonly flow: readonly (LookMap & { readonly scale: number })[];
  readonly color: readonly (LookMap & { readonly scheme: 'sequential' | 'diverging'; readonly legend: string })[];
  readonly width: readonly (LookMap & { readonly from: number; readonly to: number })[];
  readonly number: readonly (LookMap & { readonly unit: string; readonly digits: number })[];
}

export interface CalloutSpec {
  readonly id: string;
  readonly to: string;
  readonly at: readonly [number, number] | null;
  readonly text: string;
  readonly blank: boolean;
  readonly show: string | null;
  /** 2026-12-20 — the cards that are right on a blank one (empty: not checked here). */
  readonly accept: readonly string[];
}

export interface CardSpec {
  readonly id: string;
  readonly text: string;
}

export interface HistorySpec {
  readonly value: string;
  readonly label: string;
  readonly unit: string;
}

export interface CompareSide {
  readonly label: string;
  readonly set: Readonly<Record<string, number>>;
}

export interface StepSpec {
  readonly show: readonly string[] | null;
  readonly hide: readonly string[];
  readonly highlight: readonly string[];
  readonly focus: readonly string[];
  readonly zoom: number;
  readonly say: string;
  readonly compare: { readonly a: CompareSide; readonly b: CompareSide } | null;
  /** 2026-12-20 — what is done in this step with the parts; how fast time goes; whether it goes. */
  readonly deeds: SolvedSpec | null;
  readonly pace: number | null;
  readonly run: boolean | null;
}

/** The scene words of a world (null where absent). */
export interface WorldScene {
  readonly space: SpaceSpecRead | null;
  /** What the parts compute with (the kits, put together) — `null`: the scene computes nothing. */
  readonly unit: UnitSpec | null;
  readonly look: LookSpec;
  readonly callouts: readonly CalloutSpec[];
  readonly cards: readonly CardSpec[];
  readonly history: readonly HistorySpec[];
  readonly steps: readonly StepSpec[];
  readonly connect: boolean;
  readonly parts: readonly PartSpec[];
  readonly wanted: readonly WantedSpec[];
  /** The right order of the elements (ids) — `cyclic`: a ring may begin with any of them. Empty: not checked. */
  readonly order: readonly string[];
  readonly cyclic: boolean;
  /** When right and wrong are shown — `null`: as fits the use (after „Check"; in a question with the answer). */
  readonly marks: MarkMode | null;
  readonly scopes: readonly ScopeSpec[];
  readonly time: TimeSpec | null;
  /** 2026-12-21 — a text lab: the texts of the world and its text kit (`text/textModel.ts`) — `null`/absent: none. */
  readonly text?: TextWorld | null;
  /** 2026-12-23 — words by zoom level, ordered ways through the things, the reader zooms and pans (`sceneLook.ts`). */
  readonly zoom?: ZoomSpec | null;
  readonly ways?: readonly WaySpec[];
  readonly roam?: boolean;
}

/* -- tolerant helpers ------------------------------------------------------------------------------------------------- */

const finite = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const line = (v: unknown, max: number): string => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const NAME = /^[\p{L}_][\p{L}\p{N}_]*$/u;
const ID = /^[\p{L}_][\p{L}\p{N}_-]{0,31}$/u;
const nameOf = (v: unknown): string | null => (typeof v === 'string' && NAME.test(v.trim()) && v.trim().length <= 32 ? v.trim() : null);
const idOf = (v: unknown): string | null => (typeof v === 'string' && ID.test(v.trim()) ? v.trim() : null);
const exprOf = (v: unknown): string | null => {
  if (typeof v === 'number') return Number.isFinite(v) ? String(v) : null;
  if (typeof v !== 'string') return null;
  const s = v.trim().replace(/^=\s*/, '');
  return s === '' || s.length > 1200 ? null : s;
};
const ids = (v: unknown): string[] => {
  const list = Array.isArray(v) ? v : typeof v === 'string' ? [v] : [];
  return [...new Set(list.map(idOf).filter((x): x is string => x !== null))].slice(0, SCENE_LIMITS.ids);
};
const pair = (v: unknown): readonly [number, number] | null =>
  (Array.isArray(v) && v.length === 2 && finite(v[0]) !== null && finite(v[1]) !== null ? [v[0] as number, v[1] as number] : null);

/** A port reference "id.port" or "id" → [id, port] ('' = the element itself). */
export function portRef(v: unknown): readonly [string, string] | null {
  if (typeof v !== 'string') return null;
  const s = v.trim();
  const dot = s.indexOf('.');
  const id = idOf(dot < 0 ? s : s.slice(0, dot));
  if (id === null) return null;
  if (dot < 0) return [id, ''];
  const port = nameOf(s.slice(dot + 1));
  return port === null ? null : [id, port];
}

/* -- kinds -------------------------------------------------------------------------------------------------------------- */

export function readKindScene(one: Record<string, unknown>): KindScene | null {
  const seen = new Set<string>();
  const ports: PortSpec[] = [];
  for (const raw of (Array.isArray(one.ports) ? one.ports : []).slice(0, SCENE_LIMITS.ports)) {
    const p = record(raw);
    const name = nameOf(p.name);
    if (name === null || seen.has(name)) continue;
    seen.add(name);
    ports.push({ name, x: finite(p.x) ?? 0, y: finite(p.y) ?? 0, sort: line(p.sort, 32) || 'node', max: Math.max(0, Math.round(finite(p.max) ?? 0)) });
  }
  const linkRaw = record(one.link);
  const sort = String(linkRaw.sort ?? '') as LinkSort;
  const link: LinkSpec | null = isObject(one.link) || one.link === true
    ? {
      sort: (LINK_SORTS as readonly string[]).includes(sort) ? sort : 'wire',
      pairs: (Array.isArray(linkRaw.pairs) ? linkRaw.pairs : []).slice(0, SCENE_LIMITS.pairs).flatMap((p): (readonly [string, string])[] =>
        (Array.isArray(p) && p.length === 2 && typeof p[0] === 'string' && typeof p[1] === 'string' ? [[p[0].trim(), p[1].trim()] as const] : [])),
      corners: linkRaw.corners === true
    }
    : null;
  const can = record(one.can);
  const box = pair(one.box);
  const port = line(one.port, 32);
  const model = readModel(one.model);
  const states = readStateWords(one.states);
  const slot = readSlot(one.slot);
  const fields = readFields(one.fields);
  const check = exprOf(one.check);
  const caption = said(one.caption, 80);
  const look = readKindLook(one);
  const picture = readPictureLook(one);
  if (ports.length === 0 && model === null && states.length === 0 && slot === null && fields.length === 0 && check === null && caption === ''
    && link === null && can.connect !== true && can.drag !== true && box === null && port === '' && look === null && picture === null) return null;
  return {
    ports,
    port: port || 'node',
    box: box === null ? [96, 30] : [Math.max(8, Math.min(600, box[0])), Math.max(8, Math.min(400, box[1]))],
    link,
    connect: can.connect === true,
    drag: can.drag === true,
    turn: can.turn === true,
    model, states, slot, fields, check, caption, look, picture
  };
}

/* -- the world ----------------------------------------------------------------------------------------------------------- */

function readMap(v: unknown): LookMap | null {
  if (!isObject(v)) return null;
  const value = exprOf(v.value);
  if (value === null) return null;
  const on = Array.isArray(v.on) ? v.on.map((x) => line(x, 32)).filter((x) => x !== '') : typeof v.on === 'string' && v.on.trim() !== '' ? [v.on.trim()] : ['all'];
  return { value, min: finite(v.min), max: finite(v.max), on };
}

function readLook(v: unknown): LookSpec {
  const one = record(v);
  const all = (key: string): unknown[] => (Array.isArray(one[key]) ? one[key].slice(0, 12) : one[key] === undefined ? [] : [one[key]]);
  const read = <T>(key: string, make: (map: LookMap, raw: Record<string, unknown>) => T, short: unknown = null): T[] =>
    all(key).flatMap((raw) => { const x = raw === true ? short : raw; const map = readMap(x); return map === null ? [] : [make(map, record(x))]; });
  return {
    flow: read('flow', (map, raw) => ({ ...map, on: raw.on === undefined ? ['links'] : map.on, scale: Math.max(0.001, Math.min(1e6, finite(raw.scale) ?? 1)) }), { value: 'through' }),
    color: read('color', (map, raw) => ({ ...map, scheme: raw.scheme === 'diverging' ? 'diverging' as const : 'sequential' as const, legend: said(raw.legend, SCENE_LIMITS.text) })),
    width: read('width', (map, raw) => ({ ...map, from: Math.max(0.2, Math.min(40, finite(raw.from) ?? 1.5)), to: Math.max(0.2, Math.min(40, finite(raw.to) ?? 6)) })),
    number: read('number', (map, raw) => ({ ...map, unit: line(raw.unit, 16), digits: Math.round(Math.max(0, Math.min(6, finite(raw.digits) ?? 2))) }))
  };
}

function readStep(v: unknown): StepSpec | null {
  if (!isObject(v)) return null;
  const cmp = record(v.compare);
  const side = (s: unknown): CompareSide | null => {
    if (!isObject(s)) return null;
    const set: Record<string, number> = {};
    for (const [k, x] of Object.entries(record(s.set)).slice(0, 24)) {
      const n = finite(x);
      if (n !== null && /^[\p{L}_][\p{L}\p{N}_-]*(?:\.[\p{L}_][\p{L}\p{N}_]*)?$/u.test(k)) set[k] = n;
    }
    return { label: line(s.label, SCENE_LIMITS.text), set };
  };
  const a = side(cmp.a);
  const b = side(cmp.b);
  const focus = ids(v.focus);
  return {
    show: v.show === undefined ? null : ids(v.show),
    hide: ids(v.hide),
    highlight: ids(v.highlight),
    focus,
    zoom: Math.max(0.5, Math.min(12, finite(v.zoom) ?? (focus.length === 1 ? 2 : 1))),
    say: line(v.say, 300),
    compare: a !== null && b !== null ? { a, b } : null,
    deeds: readSolved(v.do),
    pace: finite(v.pace) === null ? null : Math.max(0.01, Math.min(20, v.pace as number)),
    run: typeof v.run === 'boolean' ? v.run : null
  };
}

export type { Tone };

export function readWorldScene(value: Record<string, unknown>): WorldScene | null {
  const spaceRaw = record(value.space);
  const kind = String(spaceRaw.kind ?? '') as SpaceKindName;
  const space: SpaceSpecRead | null = isObject(value.space) ? (() => {
    const { kind: _k, box: b, ...options } = spaceRaw;
    const box = Array.isArray(b) && b.length === 4 && b.every((x) => finite(x) !== null) ? [b[0], b[1], b[2], b[3]] as [number, number, number, number] : null;
    return { kind: (SPACE_KINDS as readonly string[]).includes(kind) ? kind : 'free', box, options };
  })() : null;
  const unit = readUnit(value);
  const callouts = (Array.isArray(value.callouts) ? value.callouts : []).slice(0, SCENE_LIMITS.callouts).flatMap((raw, i): CalloutSpec[] => {
    const c = record(raw);
    const to = idOf(c.to);
    if (to === null) return [];
    return [{ id: idOf(c.id) ?? `c${i + 1}`, to, at: pair(c.at), text: line(c.text, SCENE_LIMITS.text), blank: c.blank === true, show: exprOf(c.show), accept: ids(c.accept) }];
  });
  const cards = (Array.isArray(value.cards) ? value.cards : []).slice(0, SCENE_LIMITS.cards).flatMap((raw, i): CardSpec[] => {
    const c = record(raw);
    const text = line(c.text, SCENE_LIMITS.text);
    return text === '' ? [] : [{ id: idOf(c.id) ?? `k${i + 1}`, text }];
  });
  const history = (Array.isArray(value.history) ? value.history : []).slice(0, SCENE_LIMITS.history).flatMap((raw): HistorySpec[] => {
    const h = record(raw);
    const v = exprOf(h.value);
    return v === null ? [] : [{ value: v, label: line(h.label, 60), unit: line(h.unit, 16) }];
  });
  const steps = (Array.isArray(value.steps) ? value.steps : []).slice(0, SCENE_LIMITS.steps).map(readStep).filter((s): s is StepSpec => s !== null);
  const look = readLook(value.look);
  const parts = readParts(value.parts);
  const wanted = readWanted(value.wanted);
  const order = Array.isArray(value.order) ? ids(value.order) : [];
  const scopes = readScopes(value.scopes);
  const time = readTime(value.time);
  const text = readTextWorld(value);
  const zoom = readZoom(value.zoom);
  const ways = readWays(value.ways);
  const roam = value.roam === true;
  const any = text !== null || zoom !== null || ways.length > 0 || roam || space !== null || unit !== null || callouts.length + cards.length + history.length + steps.length + parts.length + wanted.length + order.length + scopes.length > 0 || time !== null
    || look.flow.length + look.color.length + look.width.length + look.number.length > 0;
  if (!any) return null;
  const marks = (MARK_MODES as readonly unknown[]).includes(value.marks) ? value.marks as MarkMode : null;
  return {
    space, unit, look, callouts, cards, history, steps, connect: record(value.allow).connect !== false, parts, wanted, order, cyclic: value.cyclic === true, marks, scopes, time,
    ...(text === null ? {} : { text }), ...(zoom === null ? {} : { zoom }), ...(ways.length === 0 ? {} : { ways }), ...(roam ? { roam } : {})
  };
}

/** The scene step a drawing starts at (`"at"` at the top) — 0 when absent. */
export const startStepOf = (v: unknown): number => Math.max(0, Math.min(SCENE_LIMITS.steps - 1, Math.round(finite(v) ?? 0)));
