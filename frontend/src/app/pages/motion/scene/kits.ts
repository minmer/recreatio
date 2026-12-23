/**
 * 2026-12-20 — KITS: every behaviour of a scene is data. A kit is a JSON document with kinds of parts, what flows between
 * them, how they behave (equations, states, curves from datasheets), rules between whole parts, actions (pour, burn,
 * replace) and its sources. A world names the kits it uses; this file puts them together into ONE world before anything
 * is read — from there on nobody knows where a kind came from.
 *
 * <code>
 *   "world": { "kits": ["electronics", { …a kit written here… }], "extend": [{ "kind": "resistor", "ports": [ … ] }],
 *              "kinds": [ … own kinds … ], … }
 * </code>
 *
 * The kits that come with the app (`kits/*.json`) are documents like any other: to be read, copied and changed. A kit of
 * a knowledge base (`"@base/kit"`) is put in where the scene is built (`cogita/store.ts`: `withKits`) — here it is already
 * an object. What goes first: the world's own words, then the kits in their order; a name that comes twice is kept once
 * and reported (`mergeKits().problems`).
 *
 * The old short forms are only another way of writing the same: `"kernel": { "type": "network" }` with `"net"` on a kind
 * means the kit „network", `"kernel": { "type": "rules" }` the rules of the world itself.
 */

import { appLang } from '../../../core/i18n';
import { isObject, record } from '../../../core/jsonKit';
import { kitLang } from './contentLang';
import { mergeTextKits } from '../text/textModel';
import board from './kits/board.json';
import concepts from './kits/concepts.json';
import electronics from './kits/electronics.json';
import heat from './kits/heat.json';
import network from './kits/network.json';
import solutions from './kits/solutions.json';
import sermon from './kits/sermon.json';

type Doc = Record<string, unknown>;

/** The kits that come with the app, by name. */
export const SHIPPED_KITS: Readonly<Record<string, Doc>> = { board, concepts, electronics, heat, network, sermon, solutions };

export interface KitNote {
  readonly code: 'unknown' | 'twice' | 'noKind' | 'noModel';
  /** The kit (or the place) and the name it is about. */
  readonly kit: string;
  readonly name: string;
}

const LANGS = new Set(['en', 'de', 'pl']);
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const text = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');

/** Words in several languages (`{ "pl": "…", "de": "…" }`) become the word of the app's language — everywhere in a kit. */
export function inWords(v: unknown, lang: string = appLang()): unknown {
  if (Array.isArray(v)) return v.map((x) => inWords(x, lang));
  if (!isObject(v)) return v;
  const keys = Object.keys(v);
  if (keys.length > 0 && keys.every((k) => LANGS.has(k) && typeof v[k] === 'string')) return v[lang] ?? v.en ?? v[keys[0]!];
  return Object.fromEntries(keys.map((k) => [k, inWords(v[k], lang)]));
}

/** Two lists of named things: the later one changes what has the same name and adds the rest. */
function byName(a: unknown, b: unknown): unknown[] {
  const out = [...list(a)];
  for (const x of list(b)) {
    const name = text(record(x).name);
    const at = name === '' ? -1 : out.findIndex((y) => text(record(y).name) === name);
    if (at < 0) out.push(x); else out[at] = { ...record(out[at]), ...record(x) };
  }
  return out;
}

const NAMED = ['ports', 'props', 'let', 'state', 'states', 'fields'] as const;
const ADDED = ['readouts', 'events', 'shapes'] as const;

/** A kind with more to it (`extend`): ports, values, states by name; readouts, events, shapes added; a behaviour completed. */
function extended(kind: Doc, more: Doc): Doc {
  const out: Doc = { ...kind };
  for (const [key, v] of Object.entries(more)) {
    if (key === 'kind') continue;
    if ((NAMED as readonly string[]).includes(key)) out[key] = byName(kind[key], v);
    else if ((ADDED as readonly string[]).includes(key)) out[key] = [...list(kind[key]), ...list(v)];
    else if (key === 'model' && isObject(v) && isObject(kind.model)) {
      const own = kind.model;
      out.model = { ...own, ...v, branches: [...list(own.branches), ...list(v.branches)], unknowns: [...list(own.unknowns), ...list(v.unknowns)], equations: [...list(own.equations), ...list(v.equations)], params: { ...record(own.params), ...record(v.params) } };
    } else if (key === 'can' || key === 'link') out[key] = { ...record(kind[key]), ...record(v) };
    else out[key] = v;
  }
  return out;
}

/** `"net"` of a kind — the short form for a behaviour of the kit „network". */
function netModel(kind: Doc): Doc | null {
  const net = record(kind.net);
  const type = text(net.type);
  if (record(network.models)[type] === undefined) return null;
  const own = type === 'source' || type === 'currentSource' || type === 'switch' ? net.value : net.value ?? net.r;
  if (type === 'wire' && own === undefined && isObject(kind.link)) return null;
  const ports = list(kind.ports).map((p) => text(record(p).name));
  const a = text(net.a) || (kind.link === undefined ? ports[0] : '') || 'a';
  const b = text(net.b) || (kind.link === undefined ? ports[1] : '') || 'b';
  return { use: type, params: { ...(own === undefined ? {} : { value: own }), ...(net.r === undefined ? {} : { r: net.r }) }, ports: { a, b } };
}

/** A behaviour taken over by name (`"use": "resistor"`), with the kind's own values in its place. */
function withModel(model: Doc, models: Doc): Doc | null {
  const name = text(model.use);
  if (name === '') return model;
  const shared = models[name];
  if (!isObject(shared)) return null;
  const { use: _use, ...own } = model;
  return { ...shared, ...own, params: { ...record(shared.params), ...record(own.params) } };
}

export interface Merged {
  readonly world: Doc;
  readonly notes: readonly KitNote[];
}

/** Does this world compute with kits (or with the old short forms)? */
const usesKits = (world: Doc): boolean => world.kits !== undefined || world.unit !== undefined || world.extend !== undefined || isObject(world.kernel);

/**
 * A WORLD WITH ITS KITS PUT IN: their kinds before its own, and everything they compute with as `unit` (`unitModel.ts`).
 * A world without kits comes back as it is.
 */
export function mergeKits(value: unknown): Merged {
  if (!isObject(value) || !usesKits(value)) return { world: record(value), notes: [] };
  const notes: KitNote[] = [];
  const world = value;
  /* 2026-12-21 (A8) — the words of the kits in the language of the content (a course sets "lang"), else in the app's. */
  const lang = LANGS.has(text(world.lang)) ? text(world.lang) : kitLang();
  const kernel = record(world.kernel);
  const kits: { name: string; kit: Doc }[] = [];
  const ask = (name: string) => {
    const kit = Object.prototype.hasOwnProperty.call(SHIPPED_KITS, name) ? SHIPPED_KITS[name] : undefined;
    if (kit === undefined) notes.push({ code: 'unknown', kit: name, name });
    else if (!kits.some((k) => k.name === name)) kits.push({ name, kit: inWords(kit, lang) as Doc });
  };
  for (const raw of (Array.isArray(world.kits) ? world.kits : world.kits === undefined ? [] : [world.kits]).slice(0, 8)) {
    if (typeof raw === 'string') ask(raw.trim());
    else if (isObject(raw)) kits.push({ name: text(raw.ref) || text(raw.name) || `${kits.length + 1}`, kit: inWords(raw, lang) as Doc });
  }
  if (kernel.type === 'network') ask('network'); // i18n-ignore: the name of a kit

  const own = inWords(isObject(world.unit) ? world.unit : {}, lang) as Doc;
  const unit: Doc = {};
  const named = (key: 'domains' | 'models' | 'states') => {
    const out: Doc = { ...record(own[key]), ...(key === 'states' ? record(inWords(kernel.states, lang)) : {}) };
    for (const { name: kit, kit: k } of kits) for (const [name, v] of Object.entries(record(k[key]))) {
      if (!(name in out)) out[name] = v;
      else if (JSON.stringify(out[name]) !== JSON.stringify(v)) notes.push({ code: 'twice', kit, name });
    }
    return out;
  };
  const listed = (key: 'constants' | 'functions' | 'curves') => {
    const out = [...list(own[key])];
    for (const { name: kit, kit: k } of kits) for (const x of list(k[key])) {
      const name = text(record(x).name);
      const had = out.find((y) => text(record(y).name) === name);
      if (had === undefined) out.push(x);
      else if (JSON.stringify(had) !== JSON.stringify(x)) notes.push({ code: 'twice', kit, name });
    }
    return out;
  };
  unit.domains = named('domains');
  unit.states = named('states');
  unit.constants = listed('constants');
  unit.functions = listed('functions');
  unit.curves = listed('curves');
  const models = named('models');
  unit.actions = [...list(own.actions), ...list(inWords(world.actions, lang)), ...kits.flatMap((k) => list(k.kit.actions))];
  const rules = [own.rules, world.rules, kernel.type === 'rules' ? kernel : null, ...kits.map((k) => k.kit.rules)].map(record);
  unit.rules = { transitions: rules.flatMap((r) => list(r.transitions)), transforms: rules.flatMap((r) => list(r.transforms)) };
  unit.units = { ...Object.assign({}, ...kits.map((k) => record(k.kit.units)).reverse()), ...record(kernel.units), ...record(own.units) };
  unit.labels = { ...Object.assign({}, ...kits.map((k) => record(k.kit.labels)).reverse()), ...record(kernel.labels), ...record(own.labels) };

  /* The kinds: the world's own go before a kit's of the same name; then what is added to them. */
  const kinds = new Map<string, Doc>();
  for (const raw of list(inWords(world.kinds, lang))) { const k = record(raw); const name = text(k.name); if (name !== '' && !kinds.has(name)) kinds.set(name, k); }
  const mine = new Set(kinds.keys());
  const order: string[] = [];
  for (const { name: kit, kit: k } of kits) for (const raw of list(k.kinds)) {
    const one = record(raw);
    const name = text(one.name);
    if (name === '') continue;
    if (!kinds.has(name)) { kinds.set(name, one); order.push(name); } else if (!mine.has(name)) notes.push({ code: 'twice', kit, name });
  }
  for (const { name: kit, more } of [...kits.map((k) => ({ name: k.name, more: list(k.kit.extend) })), { name: '', more: list(inWords(world.extend, lang)) }]) for (const raw of more) {
    const one = record(raw);
    const name = text(one.kind);
    const had = kinds.get(name);
    /* A kit may add to the kinds of another kit that is not there (heat for electronics) — that says nothing. */
    if (had === undefined) { if (kit === '') notes.push({ code: 'noKind', kit, name }); continue; }
    kinds.set(name, extended(had, one));
  }
  const limit = record(world.limit);
  for (const name of Object.keys(limit)) if (name !== 'parts' && !kinds.has(name)) notes.push({ code: 'noKind', kit: '', name });
  const done = [...order, ...mine].map((name): Doc => {
    const k = limitedKind(kinds.get(name)!, limit[name]);
    const model = isObject(k.model) ? k.model : kernel.type === 'network' || isObject(k.net) ? netModel(k) : null;
    if (model === null) return k;
    const made = withModel(model, models);
    if (made === null) { notes.push({ code: 'noModel', kit: name, name: text(model.use) }); const { model: _m, ...rest } = k; return rest; }
    return { ...k, model: made };
  });

  /* 2026-12-21 (A2, B2) — where a part comes from: its kit (name, version, the copy it was made from, sources) and its own "about". */
  unit.kits = kits.map(({ name, kit: k }) => ({
    name, label: text(k.name) || name, version: text(k.version), ...(isObject(k.basedOn) ? { basedOn: k.basedOn } : {}),
    sources: list(k.sources).slice(0, 40), kinds: list(k.kinds).map((x) => text(record(x).name)).filter((n) => n !== '')
  }));
  unit.about = Object.fromEntries(done.flatMap((k) => (text(k.about) === '' ? [] : [[text(k.name), text(k.about)]])));

  /* The look: the world's own first, then the kits' (the first that fits a part counts); the parts of the box on request. */
  const look: Doc = {};
  for (const key of ['flow', 'color', 'width', 'number'] as const) {
    const all = [record(world.look)[key], ...kits.map((k) => record(k.kit.look)[key])].flatMap((v) => (Array.isArray(v) ? v : v === undefined || v === null ? [] : [v]));
    if (all.length > 0) look[key] = all;
  }
  const { kits: _k, extend: _e, kernel: _n, actions: _a, rules: _r, limit: _l, ...rest } = world;
  /* 2026-12-21 — the kits of a text lab ("kind": "text"): what one may do with the texts of the world (`text/textModel.ts`). */
  const textKit = mergeTextKits(kits.map((k) => k.kit));
  return {
    world: {
      ...rest, kinds: done, unit, look, ...(textKit === null ? {} : { textKit }),
      ...(world.parts === true ? { parts: limitedParts(kits.flatMap((k) => list(k.kit.parts)), limit) } : {}),
      ...(world.time === undefined ? ((t) => (t === undefined ? {} : { time: t }))(kits.map((k) => k.kit.time).find((t) => t !== undefined)) : {})
    },
    notes
  };
}

/**
 * 2026-12-22 (KITS, K16) — A LABORATORY ONLY NARROWS: `"limit": { "<kind>": { "<prop>": { "min", "max", "values" }, "edit": [ … ] },
 * "parts": [ "<kind>", … ] }`. A limit can make a range smaller, take values out, take props out of `can.edit` and kinds out of the box —
 * never widen anything, never change how a kind works (that is a change of the kit, `bench/worldKits.ts` refuses it).
 */
function limitedKind(kind: Doc, raw: unknown): Doc {
  if (!isObject(raw)) return kind;
  const props = list(kind.props).map((p0) => {
    const p = record(p0);
    const l = record(raw[text(p.name)]);
    if (Object.keys(l).length === 0) return p0;
    const min = typeof l.min === 'number' && Number.isFinite(l.min) ? Math.max(l.min, typeof p.min === 'number' ? p.min : -Infinity) : p.min;
    const max = typeof l.max === 'number' && Number.isFinite(l.max) ? Math.min(l.max, typeof p.max === 'number' ? p.max : Infinity) : p.max;
    return { ...p, ...(min === undefined ? {} : { min }), ...(max === undefined ? {} : { max }) };
  });
  const can = record(kind.can);
  const edit = Array.isArray(raw.edit) && Array.isArray(can.edit) ? can.edit.filter((x) => (raw.edit as unknown[]).includes(x)) : can.edit;
  return { ...kind, props, ...(isObject(kind.can) ? { can: { ...can, ...(edit === undefined ? {} : { edit }) } } : {}) };
}

/** The box under a limit: only the kinds named in `parts` (if it says so), only the values inside the limits of their prop. */
function limitedParts(parts: readonly unknown[], limit: Doc): unknown[] {
  const only = Array.isArray(limit.parts) ? new Set(limit.parts.filter((x): x is string => typeof x === 'string')) : null;
  return parts.filter((p) => only === null || only.has(text(record(p).kind))).map((p0) => {
    const p = record(p0);
    const l = record(record(limit[text(p.kind)])[text(p.prop)]);
    if (Object.keys(l).length === 0 || !Array.isArray(p.values)) return p0;
    const times = Array.isArray(p.times) ? p.times.filter((x): x is number => typeof x === 'number') : [1];
    const keep = (v: number) => times.some((m) => (typeof l.min !== 'number' || v * m >= l.min) && (typeof l.max !== 'number' || v * m <= l.max))
      && (!Array.isArray(l.values) || times.some((m) => (l.values as unknown[]).includes(v * m)));
    return { ...p, values: p.values.filter((v): v is number => typeof v === 'number' && keep(v)) };
  });
}
