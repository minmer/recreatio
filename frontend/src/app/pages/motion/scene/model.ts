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
 *                   "net":    { "type": "source"|"resistor"|"switch"|"lamp"|"ammeter"|"voltmeter", "value": "U", "r": "0.5",
 *                               "a": "minus", "b": "plus" }   the element as a branch of the network kernel (value: EMF,
 *                               resistance or, for a switch, 1 = closed — an expression in the thing)
 *                   "link":   { "sort": "wire"|"pipe"|"bond"|"arrow"|"plus"|"minus"|"relation", "pairs": [["pole", "pole"]] }
 *                             this kind is a CONNECTION: its things join two ports ("a", "b"); pairs = which port sorts it
 *                             may join (none: any)
 *                   "can":    + "connect": true (element: the learner may dock new connections; link: the learner may draw
 *                             it), "drag": true (the learner moves the element; its x, y follow the finger)
 *   world.things[]  "text":   the element's own words (a card, a relation's label)    "a", "b": "id.port" (or "id") — the ends
 *                             of a connection    "x", "y": an author pin
 *   world.space     { "kind": "free"|"ring"|"grid"|"strip"|"levels"|"layers"|"tree"|"radial"|"flow", "box": [x, y, w, h], … }
 *                   (the rest of the object goes to `scene/layout.ts` as options)
 *   world.kernel    { "type": "network", "units": { "through": "A", "across": "V" }, "labels": { "through": "Current" } }  |  { "type": "rules", "transitions": […], "transforms": […],
 *                   "states": { "ok": { "label": "…", "tone": "ok" } } }   results are written back into every thing as
 *                   `through`, `across`, `reading`, `level`, `state` — readable in expressions, rules, goals and the look
 *   world.look      { "flow": { "value": "through", "scale": 1 }, "color": { "value", "min", "max", "scheme", "legend", "on" },
 *                     "width": { "value", "min", "max", "from", "to", "on" }, "number": { "value", "unit", "digits", "on" } }
 *   world.callouts  [{ "id", "to": "r2", "at": [x, y], "text", "blank": true, "show": "step >= 1" }]  leader lines; a blank
 *                   one is a slot for a card
 *   world.cards     [{ "id", "text" }]   name cards the learner drags onto blank callouts
 *   world.history   [{ "value": "a1.reading", "label", "unit" }]   small graphs of values over changes and time
 *   world.steps     [{ "show": [ids], "hide": [ids], "highlight": [ids], "focus": "id" | [ids], "zoom": 2, "say": "…",
 *                     "compare": { "a": { "label", "set": { "U": 6, "s1.closed": 0 } }, "b": { … } } }]
 *   world.allow     + "connect": false (no new connections in this puzzle, even where kinds allow them)
 *   drawing "at"    the scene step to start at (a show step: { "graphic": "@x", "set": { "at": 2 } })
 * </code>
 */

import { isObject, record } from '../../../core/jsonKit';

/** The names a scene writes into every thing (kernel results, place) — readable, never settable by rules. */
export const SCENE_NAMES = ['through', 'across', 'reading', 'level', 'power', 'state', 'x', 'y', 'x2', 'y2'] as const;

export const SCENE_LIMITS = { ports: 8, pairs: 24, callouts: 40, cards: 40, history: 4, steps: 60, ids: 80, text: 120 } as const;

export const LINK_SORTS = ['wire', 'pipe', 'bond', 'arrow', 'plus', 'minus', 'relation'] as const;
export type LinkSort = (typeof LINK_SORTS)[number];

export const NET_TYPES = ['source', 'resistor', 'switch', 'lamp', 'ammeter', 'voltmeter', 'wire', 'currentSource'] as const;
export type NetType = (typeof NET_TYPES)[number];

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

export interface NetRole {
  readonly type: NetType;
  readonly value: string | null;
  readonly r: string | null;
  readonly a: string | null;
  readonly b: string | null;
}

export interface LinkSpec {
  readonly sort: LinkSort;
  /** Allowed pairs of port sorts (either direction); empty: any. */
  readonly pairs: readonly (readonly [string, string])[];
}

/** The scene words on a kind (all optional). */
export interface KindScene {
  readonly ports: readonly PortSpec[];
  readonly port: string;
  readonly box: readonly [number, number];
  readonly net: NetRole | null;
  readonly link: LinkSpec | null;
  readonly connect: boolean;
  readonly drag: boolean;
}

export interface SpaceSpecRead {
  readonly kind: SpaceKindName;
  readonly box: readonly [number, number, number, number] | null;
  /** Everything else of the object, for `layout.ts`. */
  readonly options: Readonly<Record<string, unknown>>;
}

export interface KernelSpec {
  readonly type: 'network' | 'rules';
  readonly units: Readonly<Record<string, string>>;
  /** The author's words for the results in the inspector (`{ "through": "Current" }`) — else the app's words. */
  readonly labels: Readonly<Record<string, string>>;
  /** The rule kernel as `scene/rules.ts` reads it (objects only; the kernel itself is tolerant). */
  readonly rules: { readonly transitions: readonly Record<string, unknown>[]; readonly transforms: readonly Record<string, unknown>[] };
  readonly states: Readonly<Record<string, { readonly label: string; readonly tone: Tone }>>;
}

export const TONES = ['ok', 'warn', 'danger', 'info', 'muted'] as const;
export type Tone = (typeof TONES)[number];

export interface LookMap {
  readonly value: string;
  readonly min: number | null;
  readonly max: number | null;
  /** Which things it applies to: 'links', 'elements', 'all' or kind names. */
  readonly on: readonly string[];
}

export interface LookSpec {
  readonly flow: (LookMap & { readonly scale: number }) | null;
  readonly color: (LookMap & { readonly scheme: 'sequential' | 'diverging'; readonly legend: string }) | null;
  readonly width: (LookMap & { readonly from: number; readonly to: number }) | null;
  readonly number: (LookMap & { readonly unit: string; readonly digits: number }) | null;
}

export interface CalloutSpec {
  readonly id: string;
  readonly to: string;
  readonly at: readonly [number, number] | null;
  readonly text: string;
  readonly blank: boolean;
  readonly show: string | null;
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
}

/** The scene words of a world (null where absent). */
export interface WorldScene {
  readonly space: SpaceSpecRead | null;
  readonly kernel: KernelSpec | null;
  readonly look: LookSpec;
  readonly callouts: readonly CalloutSpec[];
  readonly cards: readonly CardSpec[];
  readonly history: readonly HistorySpec[];
  readonly steps: readonly StepSpec[];
  readonly connect: boolean;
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
  return s === '' || s.length > 400 ? null : s;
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
  const netRaw = record(one.net);
  const type = String(netRaw.type ?? '') as NetType;
  const net: NetRole | null = (NET_TYPES as readonly string[]).includes(type)
    ? { type, value: exprOf(netRaw.value), r: exprOf(netRaw.r), a: nameOf(netRaw.a), b: nameOf(netRaw.b) }
    : null;
  const linkRaw = record(one.link);
  const sort = String(linkRaw.sort ?? '') as LinkSort;
  const link: LinkSpec | null = isObject(one.link) || one.link === true
    ? {
      sort: (LINK_SORTS as readonly string[]).includes(sort) ? sort : 'wire',
      pairs: (Array.isArray(linkRaw.pairs) ? linkRaw.pairs : []).slice(0, SCENE_LIMITS.pairs).flatMap((p): (readonly [string, string])[] =>
        (Array.isArray(p) && p.length === 2 && typeof p[0] === 'string' && typeof p[1] === 'string' ? [[p[0].trim(), p[1].trim()] as const] : []))
    }
    : null;
  const can = record(one.can);
  const box = pair(one.box);
  const port = line(one.port, 32);
  if (ports.length === 0 && net === null && link === null && can.connect !== true && can.drag !== true && box === null && port === '') return null;
  return {
    ports,
    port: port || 'node',
    box: box === null ? [96, 30] : [Math.max(8, Math.min(600, box[0])), Math.max(8, Math.min(400, box[1]))],
    net,
    link,
    connect: can.connect === true,
    drag: can.drag === true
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
  const flow = readMap(isObject(one.flow) ? one.flow : one.flow === true ? { value: 'through' } : null);
  const color = readMap(one.color);
  const width = readMap(one.width);
  const number = readMap(one.number);
  const c = record(one.color);
  const w = record(one.width);
  const n = record(one.number);
  return {
    flow: flow === null ? null : { ...flow, on: isObject(one.flow) && one.flow.on !== undefined ? flow.on : ['links'], scale: Math.max(0.001, Math.min(1000, finite(record(one.flow).scale) ?? 1)) },
    color: color === null ? null : { ...color, scheme: c.scheme === 'diverging' ? 'diverging' : 'sequential', legend: line(c.legend, SCENE_LIMITS.text) },
    width: width === null ? null : { ...width, from: Math.max(0.2, Math.min(40, finite(w.from) ?? 1.5)), to: Math.max(0.2, Math.min(40, finite(w.to) ?? 6)) },
    number: number === null ? null : { ...number, unit: line(n.unit, 16), digits: Math.round(Math.max(0, Math.min(6, finite(n.digits) ?? 2))) }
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
    compare: a !== null && b !== null ? { a, b } : null
  };
}

export function readWorldScene(value: Record<string, unknown>): WorldScene | null {
  const spaceRaw = record(value.space);
  const kind = String(spaceRaw.kind ?? '') as SpaceKindName;
  const space: SpaceSpecRead | null = isObject(value.space) ? (() => {
    const { kind: _k, box: b, ...options } = spaceRaw;
    const box = Array.isArray(b) && b.length === 4 && b.every((x) => finite(x) !== null) ? [b[0], b[1], b[2], b[3]] as [number, number, number, number] : null;
    return { kind: (SPACE_KINDS as readonly string[]).includes(kind) ? kind : 'free', box, options };
  })() : null;
  const k = record(value.kernel);
  const kernel: KernelSpec | null = k.type === 'network' || k.type === 'rules' ? {
    type: k.type,
    units: Object.fromEntries(Object.entries(record(k.units)).slice(0, 8).map(([a, b]) => [a, line(b, 16)])),
    labels: Object.fromEntries(Object.entries(record(k.labels)).slice(0, 8).map(([a, b]) => [a, line(b, 40)]).filter(([, b]) => b !== '')),
    rules: {
      transitions: (Array.isArray(k.transitions) ? k.transitions : []).filter(isObject).slice(0, 40),
      transforms: (Array.isArray(k.transforms) ? k.transforms : []).filter(isObject).slice(0, 40)
    },
    states: Object.fromEntries(Object.entries(record(k.states)).slice(0, 16).flatMap(([name, s]) => {
      const one = record(s);
      const tone = String(one.tone ?? 'info') as Tone;
      return nameOf(name) === null ? [] : [[name, { label: line(one.label, 40) || name, tone: (TONES as readonly string[]).includes(tone) ? tone : 'info' }]];
    }))
  } : null;
  const callouts = (Array.isArray(value.callouts) ? value.callouts : []).slice(0, SCENE_LIMITS.callouts).flatMap((raw, i): CalloutSpec[] => {
    const c = record(raw);
    const to = idOf(c.to);
    if (to === null) return [];
    return [{ id: idOf(c.id) ?? `c${i + 1}`, to, at: pair(c.at), text: line(c.text, SCENE_LIMITS.text), blank: c.blank === true, show: exprOf(c.show) }];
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
  const any = space !== null || kernel !== null || callouts.length > 0 || cards.length > 0 || history.length > 0 || steps.length > 0
    || look.flow !== null || look.color !== null || look.width !== null || look.number !== null;
  if (!any) return null;
  return { space, kernel, look, callouts, cards, history, steps, connect: record(value.allow).connect !== false };
}

/** The scene step a drawing starts at (`"at"` at the top) — 0 when absent. */
export const startStepOf = (v: unknown): number => Math.max(0, Math.min(SCENE_LIMITS.steps - 1, Math.round(finite(v) ?? 0)));
