/**
 * 2026-12-20 — THE COMPUTATION UNIT OF A SCENE, READ. The app knows parts with properties and ports, connections, space,
 * time, one solver and one visual language; everything about a subject is written in KITS (`kits.ts`) and read here,
 * tolerantly (what does not fit falls away, nothing throws). Guide for authors: templates/cogita/zestawy-AI.md.
 *
 * <code>
 *   a kit, a world   "domains":   { "electric": { "across": { "name": "v", "unit": "V", "label" }, "through": { "name": "i",
 *                                   "unit": "A" }, "sorts": ["pole"], "relative": true } }
 *                                   what flows between parts and what drives it: joined ports share `across`, the flows at a
 *                                   joint add up to 0; relative: only differences matter (one joint is the zero)
 *                    "constants", "functions", "curves"   see `curves.ts`
 *                    "models":    { "name": model }        a behaviour several kinds use
 *                    "actions":   [{ "name", "label", "on": [kinds], "with": [kinds], "when", "ask", "move", "set", "do" }]
 *                    "states":    { "word": { "label", "tone", "damage" } }
 *                    "parts":     [{ "kind", "set", "text", "count", "prop", "values", "times" }]   the box of parts
 *   kind             "model":     { "use", "params", "ports", "branches": [{ "from", "to", "through", "across", "closes" }], "unknowns":
 *                                   [{ "name", "start", "scale" }], "equations": ["u = R*i"], "reference", "ground", "reading" }
 *                    "states":    [{ "name", "label", "tone", "when", "for", "stays", "damage", "quiet", "say" }]
 *                                   quiet: the picture shows it (a lamp that shines) — the word stands only beside the part's values
 *                    "slot":      { "accepts": [kinds], "max": 1, "label", "at": [0, -14] }      a place other things can lie in
 *                    "fields":    [{ "name", "type": "text"|"number"|"date"|"choice", "label", "options", "at", "width" }]
 *                    "check":     "expression"             right or wrong for every thing of this kind
 *   thing            "lock": true, "connect": true        fixed as it is — but the learner may dock connections to it
 *                    "tray", "place", "accept", "check", "fields": { name: { "value", "given", "accept", "check", "tolerance" } }
 *   world            "wanted", "marks", "scopes", "time", "parts"
 * </code>
 */

import { appLang } from '../../../core/i18n';
import { isObject, record } from '../../../core/jsonKit';
import { readThingLook, type ThingLook } from './sceneLook';

export const UNIT_LIMITS = {
  kits: 8, domains: 6, constants: 40, functions: 40, curves: 24, points: 200, models: 40, branches: 4, unknowns: 12, equations: 16,
  states: 8, fields: 8, options: 20, actions: 24, parts: 40, values: 60, wanted: 60, scopes: 3, traces: 6, accept: 24, sources: 60
} as const;

export const TONES = ['ok', 'warn', 'danger', 'info', 'muted'] as const;
export type Tone = (typeof TONES)[number];

export interface DomainSpec {
  readonly name: string;
  readonly across: { readonly name: string; readonly label: string; readonly unit: string; readonly start: number };
  /** `null`: nothing flows — joined ports only share a value. */
  readonly through: { readonly name: string; readonly label: string; readonly unit: string; readonly scale: number } | null;
  readonly sorts: readonly string[];
  readonly relative: boolean;
}

export interface ConstantSpec { readonly name: string; readonly value: number; readonly unit: string }
export interface FunctionSpec { readonly name: string; readonly args: readonly string[]; readonly value: string }
export interface CurveSpec { readonly name: string; readonly points: readonly (readonly [number, number])[]; readonly log: boolean; readonly flat: boolean }

interface BranchSpec {
  readonly from: string;
  readonly to: string;
  readonly through: string;
  readonly across: string;
  /** Does this way close a loop (an open switch does not; a voltmeter hardly)? `null`: yes. */
  readonly closes: string | null;
}

interface UnknownSpec { readonly name: string; readonly start: string; readonly scale: number; readonly label: string; readonly unit: string }

export interface ModelSpec {
  readonly branches: readonly BranchSpec[];
  readonly unknowns: readonly UnknownSpec[];
  /** "left = right" — kept as the two sides. */
  readonly equations: readonly { readonly left: string; readonly right: string }[];
  /** The port that is the zero of its net when nothing else is (a battery's minus). */
  readonly reference: string | null;
  /** The port that always is the zero (a ground symbol). */
  readonly ground: string | null;
  readonly reading: string | null;
}

export interface StateWordSpec {
  readonly name: string;
  readonly label: string;
  readonly tone: Tone;
  readonly when: string | null;
  readonly for: number;
  readonly stays: boolean;
  readonly damage: boolean;
  /** Not shown as a word at the part (a lamp that is on shows that by itself). */
  readonly quiet: boolean;
  readonly say: string;
}

export interface SlotSpec {
  readonly accepts: readonly string[];
  readonly max: number;
  readonly label: string;
  /** Where in the place the things lie (from its middle). */
  readonly at: readonly [number, number];
}

export const FIELD_TYPES = ['text', 'number', 'date', 'choice'] as const;
export type FieldType = (typeof FIELD_TYPES)[number];
export interface FieldSpec {
  readonly name: string;
  readonly type: FieldType;
  readonly label: string;
  readonly options: readonly string[];
  readonly at: readonly [number, number] | null;
  readonly width: number;
  readonly unit: string;
  readonly check: string | null;
}

export interface ActionSpec {
  readonly name: string;
  readonly label: string;
  readonly on: readonly string[];
  /** Two parts: the first is put on (poured into) the second — `null`: one part alone. */
  readonly with: readonly string[] | null;
  readonly when: string | null;
  readonly ask: { readonly name: string; readonly label: string; readonly unit: string; readonly min: string; readonly max: string; readonly value: string; readonly step: number | null } | null;
  /** Amounts that go from `a` to `b` in the same share. */
  readonly move: { readonly share: string; readonly props: readonly string[] } | null;
  readonly set: Readonly<Record<string, string>>;
  readonly do: 'renew' | 'remove' | null;
  readonly say: string;
}

export interface PartSpec {
  readonly kind: string;
  readonly label: string;
  readonly text: string;
  readonly set: Readonly<Record<string, number>>;
  readonly data: Readonly<Record<string, string>>;
  /** How many of them there are (0: any number). */
  readonly count: number;
  /** The property the learner picks a value for, and the values (`values` × `times`). */
  readonly prop: string | null;
  readonly values: readonly number[];
}

export interface WantedSpec { readonly a: string; readonly b: string; readonly kind: string | null; readonly sort: string | null }

export interface ScopeSpec {
  readonly label: string;
  readonly window: number;
  readonly unit: string;
  readonly min: number | null;
  readonly max: number | null;
  readonly traces: readonly { readonly value: string; readonly label: string }[];
}

export const MARK_MODES = ['off', 'live', 'check', 'submit'] as const;
export type MarkMode = (typeof MARK_MODES)[number];

export interface TimeSpec { readonly step: number; readonly speed: number; readonly auto: boolean; readonly max: number }

export interface UnitSpec {
  readonly domains: readonly DomainSpec[];
  readonly constants: readonly ConstantSpec[];
  readonly functions: readonly FunctionSpec[];
  readonly curves: readonly CurveSpec[];
  readonly actions: readonly ActionSpec[];
  /** The rules between whole elements as `rules.ts` reads them (objects only; they are read tolerantly there). */
  readonly rules: { readonly transitions: readonly Record<string, unknown>[]; readonly transforms: readonly Record<string, unknown>[] };
  readonly states: Readonly<Record<string, { readonly label: string; readonly tone: Tone; readonly damage: boolean }>>;
  /** The author's units and words for `through`, `across` … in the inspector. */
  readonly units: Readonly<Record<string, string>>;
  readonly labels: Readonly<Record<string, string>>;
  /** 2026-12-21 (A2) — the kits the parts come from (put in by `kits.ts`), and what a kind says about itself ("about"). */
  readonly kits: readonly KitInfo[];
  readonly about: Readonly<Record<string, string>>;
}

/** A source of a kit: what was taken from where — `verified: false` is a teaching assumption. */
export interface KitSource { readonly what: string; readonly value: string; readonly source: string; readonly url: string; readonly verified: boolean }
export interface KitInfo {
  readonly name: string;
  readonly label: string;
  /** 2026-12-21 (B2) — the date of this version; the kit it was copied from (`{ "kit", "version" }`). */
  readonly version: string;
  readonly basedOn: { readonly kit: string; readonly version: string } | null;
  readonly sources: readonly KitSource[];
  readonly kinds: readonly string[];
}

function readKitInfos(v: unknown): KitInfo[] {
  return list(v, UNIT_LIMITS.kits).filter(isObject).map((k) => {
    const based = record(k.basedOn);
    const word = (x: unknown, n: number): string => (typeof x === 'string' ? x.trim().slice(0, n) : typeof x === 'number' ? String(x) : '');
    return {
      name: word(k.name, 80), label: word(k.label, 80) || word(k.name, 80), version: word(k.version, 20),
      basedOn: word(based.kit, 80) === '' ? null : { kit: word(based.kit, 80), version: word(based.version, 20) },
      sources: list(k.sources, 40).filter(isObject).map((s) => ({ what: word(s.what, 200), value: word(s.value, 200), source: word(s.source, 300), url: word(s.url, 300), verified: s.verified !== false })),
      kinds: list(k.kinds, 60).map((x) => word(x, 40)).filter((x) => x !== '')
    };
  });
}

/** What the thing of a scene says besides its kind (`liveModel.ts` readThing). */
export interface ThingScene {
  readonly tray: boolean;
  readonly place: string | null;
  /** Ids (or texts) that are right in this place; an empty list: it must stay empty — `null`: not checked this way. */
  readonly accept: readonly string[] | null;
  readonly check: string | null;
  readonly fields: Readonly<Record<string, ThingField>>;
  /** With `"lock": true`: the part stays as it is — and connections may be docked to it all the same. */
  readonly connect: boolean;
  /** 2026-12-23 — its words per zoom level, a second line, a picture (`sceneLook.ts`) — absent: as before. */
  readonly look?: ThingLook | null;
}

export interface ThingField {
  readonly value: string;
  /** The author wrote it: the learner cannot change it, it is not checked. */
  readonly given: boolean;
  readonly accept: readonly string[] | null;
  readonly check: string | null;
  readonly tolerance: number;
}

/* -- tolerant helpers -------------------------------------------------------------------------------------------------- */

const NAME = /^[\p{L}_][\p{L}\p{N}_]*$/u;
const ID = /^[\p{L}_][\p{L}\p{N}_-]{0,31}$/u;
/** Names the program writes itself — a kit cannot define them (short ones like i, u, n it can: they are the part's own). */
const TAKEN: ReadonlySet<string> = new Set(['t', 'time', 'step', 'px', 'py', 'edits', 'nthings', 'held', 'tries', 'isroot', 'depth', 'index', 'selected', 'nchildren', 'can', 'children', 'descendants', 'siblings', 'others', 'things', 'parent', 'root', 'outer', 'self', 'state', 'filled', 'x', 'y']);

const finite = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const list = (v: unknown, max: number): unknown[] => (Array.isArray(v) ? v.slice(0, max) : []);
export const unitName = (v: unknown): string | null => (typeof v === 'string' && NAME.test(v.trim()) && v.trim().length <= 32 && !TAKEN.has(v.trim()) ? v.trim() : null);
const wordName = (v: unknown): string | null => (typeof v === 'string' && NAME.test(v.trim()) && v.trim().length <= 32 ? v.trim() : null);
const idOf = (v: unknown): string | null => (typeof v === 'string' && ID.test(v.trim()) ? v.trim() : null);
export const exprText = (v: unknown): string | null => {
  if (typeof v === 'number') return Number.isFinite(v) ? String(v) : null;
  if (typeof v === 'boolean') return v ? '1' : '0';
  if (typeof v !== 'string') return null;
  const s = v.trim().replace(/^=\s*/, '');
  return s === '' || s.length > 1200 ? null : s;
};
const names = (v: unknown, max: number): string[] => [...new Set((typeof v === 'string' ? [v] : list(v, max)).map(wordName).filter((x): x is string => x !== null))];
const toneOf = (v: unknown, fallback: Tone): Tone => ((TONES as readonly unknown[]).includes(v) ? v as Tone : fallback);

/** A word for people: a text — or one per language (`{ "pl": "…", "de": "…", "en": "…" }`), as the kits that come with the app have. */
export function said(v: unknown, max = 80): string {
  if (typeof v === 'string') return v.trim().slice(0, max);
  if (!isObject(v)) return '';
  const own = v[appLang()];
  const any = typeof own === 'string' ? own : Object.values(v).find((x) => typeof x === 'string');
  return typeof any === 'string' ? any.trim().slice(0, max) : '';
}

/** "u = R*i" → its two sides (a single `=`, not `==`, `<=` …); without `=`: the expression is 0. */
export function sides(source: string): { left: string; right: string } {
  let quote = '';
  for (let i = 0; i < source.length; i += 1) {
    const c = source[i]!;
    if (quote !== '') { if (c === quote) quote = ''; continue; }
    if (c === "'" || c === '"') { quote = c; continue; }
    if (c !== '=') continue;
    if (source[i + 1] === '=') { i += 1; continue; }
    if ('<>!='.includes(source[i - 1] ?? ' ')) continue;
    return { left: source.slice(0, i).trim(), right: source.slice(i + 1).trim() || '0' };
  }
  return { left: source.trim(), right: '0' };
}

/* -- the unit ------------------------------------------------------------------------------------------------------------ */

const quantity = (v: unknown, fallback: string) => {
  const q = typeof v === 'string' ? { name: v } as Record<string, unknown> : record(v);
  return { name: wordName(q.name) ?? fallback, label: said(q.label, 40), unit: said(q.unit, 16), start: finite(q.start) ?? 0, scale: Math.abs(finite(q.scale) ?? 0) };
};

export function readDomains(v: unknown): DomainSpec[] {
  return Object.entries(record(v)).slice(0, UNIT_LIMITS.domains).flatMap(([name, raw]): DomainSpec[] => {
    if (wordName(name) === null || !isObject(raw)) return [];
    const across = quantity(raw.across, 'v');
    const through = raw.through === undefined || raw.through === null ? null : quantity(raw.through, 'i');
    return [{
      name, across: { name: across.name, label: across.label, unit: across.unit, start: across.start },
      through: through === null ? null : { name: through.name, label: through.label, unit: through.unit, scale: through.scale || 1e-3 },
      sorts: list(raw.sorts, 12).filter((s): s is string => typeof s === 'string' && s.trim() !== '').map((s) => s.trim()),
      relative: raw.relative === true
    }];
  });
}

const readConstants = (v: unknown): ConstantSpec[] => list(v, UNIT_LIMITS.constants).flatMap((raw): ConstantSpec[] => {
  const c = record(raw);
  const name = unitName(c.name);
  const value = finite(c.value);
  return name === null || value === null ? [] : [{ name, value, unit: said(c.unit, 16) }];
});

const readFunctions = (v: unknown): FunctionSpec[] => list(v, UNIT_LIMITS.functions).flatMap((raw): FunctionSpec[] => {
  const f = record(raw);
  const name = wordName(f.name);
  const value = exprText(f.value);
  const args = list(f.args, 8).map(wordName);
  return name === null || value === null || args.some((a) => a === null) ? [] : [{ name, args: args as string[], value }];
});

const readCurves = (v: unknown): CurveSpec[] => list(v, UNIT_LIMITS.curves).flatMap((raw): CurveSpec[] => {
  const c = record(raw);
  const name = wordName(c.name);
  const points = list(c.points, UNIT_LIMITS.points).flatMap((p): [number, number][] => (Array.isArray(p) && finite(p[0]) !== null && finite(p[1]) !== null ? [[p[0] as number, p[1] as number]] : []))
    .sort((a, b) => a[0] - b[0]).filter((p, i, all) => i === 0 || p[0] > all[i - 1]![0]);
  return name === null || points.length === 0 ? [] : [{ name, points, log: c.between === 'log', flat: c.beyond === 'flat' }];
});

/**
 * A BEHAVIOUR of a kind. With `params` the equations are written once and used with other values: every name in `params`
 * stands for an expression of the part, `ports` says which port of this kind is meant (`{ "a": "minus" }`) — both are
 * put in here, so from now on the equations only name what the part itself has.
 */
export function readModel(v: unknown): ModelSpec | null {
  if (!isObject(v)) return null;
  const params: Record<string, string> = {};
  for (const [k, x] of Object.entries(record(v.params)).slice(0, 16)) { const e = exprText(x); if (wordName(k) !== null && e !== null) params[k] = e; }
  const ports: Record<string, string> = {};
  for (const [k, x] of Object.entries(record(v.ports)).slice(0, 8)) { const to = wordName(x); if (wordName(k) !== null && to !== null) ports[k] = to; }
  const portOf = (x: unknown): string | null => { const name = wordName(x); return name === null ? null : ports[name] ?? name; };
  const put = (x: unknown): string | null => { const e = exprText(x); return e === null ? null : putIn(e, params, ports); };
  const branches = list(v.branches ?? (isObject(v.branch) ? [v.branch] : []), UNIT_LIMITS.branches).flatMap((raw, i): BranchSpec[] => {
    const b = record(raw);
    const from = portOf(b.from);
    const to = portOf(b.to);
    if (from === null || to === null) return [];
    return [{ from, to, through: unitName(b.through) ?? (i === 0 ? 'through' : `through${i + 1}`), across: unitName(b.across) ?? (i === 0 ? 'across' : `across${i + 1}`), closes: put(b.closes) }];
  });
  const unknowns = list(v.unknowns, UNIT_LIMITS.unknowns).flatMap((raw): UnknownSpec[] => {
    const u = typeof raw === 'string' ? { name: raw } as Record<string, unknown> : record(raw);
    const name = unitName(u.name);
    return name === null ? [] : [{ name, start: put(u.start) ?? '0', scale: Math.abs(finite(u.scale) ?? 1) || 1, label: said(u.label, 40), unit: said(u.unit, 16) }];
  });
  const equations = list(v.equations, UNIT_LIMITS.equations).flatMap((raw) => {
    const e = typeof raw === 'string' && raw.trim() !== '' && raw.length <= 1200 ? sides(putIn(raw, params, ports)) : null;
    return e === null || e.left === '' ? [] : [e];
  });
  if (branches.length === 0 && unknowns.length === 0 && equations.length === 0 && v.ground === undefined) return null;
  return { branches, unknowns, equations, reference: portOf(v.reference), ground: portOf(v.ground), reading: put(v.reading) };
}

/** The values of `params` and the ports of this kind in an expression — names only, never inside quotes or after a dot. */
function putIn(source: string, params: Readonly<Record<string, string>>, ports: Readonly<Record<string, string>>): string {
  return source.replace(/'[^']*'|"[^"]*"|[\p{L}_][\p{L}\p{N}_]*(?:\.[\p{L}_][\p{L}\p{N}_]*)*/gu, (word) => {
    if (word[0] === "'" || word[0] === '"') return word;
    const dot = word.indexOf('.');
    if (dot > 0) { const port = ports[word.slice(0, dot)]; return port === undefined ? word : `${port}${word.slice(dot)}`; }
    return Object.prototype.hasOwnProperty.call(params, word) ? `(${params[word]})` : word;
  });
}

export function readStateWords(v: unknown): StateWordSpec[] {
  return list(v, UNIT_LIMITS.states).flatMap((raw): StateWordSpec[] => {
    const s = record(raw);
    const name = wordName(s.name);
    if (name === null) return [];
    return [{ name, label: said(s.label, 60) || name, tone: toneOf(s.tone, s.damage === true ? 'danger' : 'info'), when: exprText(s.when), for: Math.max(0, finite(s.for) ?? 0), stays: s.stays === true || s.damage === true, damage: s.damage === true, quiet: s.quiet === true, say: said(s.say, 300) }];
  });
}

export function readSlot(v: unknown): SlotSpec | null {
  if (v === true) return { accepts: [], max: 1, label: '', at: [0, 0] };
  if (!isObject(v)) return null;
  const at = Array.isArray(v.at) ? [finite(v.at[0]) ?? 0, finite(v.at[1]) ?? 0] as const : [0, 0] as const;
  return { accepts: names(v.accepts, 12), max: Math.max(1, Math.min(40, Math.round(finite(v.max) ?? 1))), label: said(v.label, 60), at };
}

export function readFields(v: unknown): FieldSpec[] {
  const seen = new Set<string>();
  return list(v, UNIT_LIMITS.fields).flatMap((raw): FieldSpec[] => {
    const f = record(raw);
    const name = unitName(f.name);
    if (name === null || seen.has(name)) return [];
    seen.add(name);
    const type = (FIELD_TYPES as readonly unknown[]).includes(f.type) ? f.type as FieldType : 'text';
    const options = list(f.options, UNIT_LIMITS.options).map((o) => said(o, 80)).filter((o) => o !== '');
    const at = Array.isArray(f.at) && finite(f.at[0]) !== null && finite(f.at[1]) !== null ? [f.at[0] as number, f.at[1] as number] as const : null;
    return [{ name, type: type === 'choice' && options.length < 2 ? 'text' : type, label: said(f.label, 60), options, at, width: Math.max(20, Math.min(400, finite(f.width) ?? 84)), unit: said(f.unit, 16), check: exprText(f.check) }];
  });
}

const readActions = (v: unknown): ActionSpec[] => list(v, UNIT_LIMITS.actions).flatMap((raw): ActionSpec[] => {
  const a = record(raw);
  const name = wordName(a.name);
  const on = names(a.on, 12);
  if (name === null || on.length === 0) return [];
  const askRaw = record(a.ask);
  const askName = unitName(askRaw.name);
  const moveRaw = record(a.move);
  const share = exprText(moveRaw.share);
  const set: Record<string, string> = {};
  for (const [k, x] of Object.entries(record(a.set)).slice(0, 24)) { const e = exprText(x); if (e !== null && /^(?:[ab]\.)?[\p{L}_][\p{L}\p{N}_]*$/u.test(k)) set[k] = e; }
  return [{
    name, label: said(a.label, 40) || name, on, with: a.with === undefined ? null : names(a.with, 12), when: exprText(a.when),
    ask: askName === null ? null : { name: askName, label: said(askRaw.label, 60) || askName, unit: said(askRaw.unit, 16), min: exprText(askRaw.min) ?? '0', max: exprText(askRaw.max) ?? '1', value: exprText(askRaw.value) ?? exprText(askRaw.max) ?? '1', step: finite(askRaw.step) },
    move: share === null ? null : { share, props: names(moveRaw.props, 24) },
    set, do: a.do === 'renew' || a.do === 'remove' ? a.do : null, say: said(a.say, 300)
  }];
});

export function readParts(v: unknown): PartSpec[] {
  return list(v, UNIT_LIMITS.parts).flatMap((raw): PartSpec[] => {
    const p = typeof raw === 'string' ? { kind: raw } as Record<string, unknown> : record(raw);
    const kind = wordName(p.kind);
    if (kind === null) return [];
    const set: Record<string, number> = {};
    for (const [k, x] of Object.entries(record(p.set)).slice(0, 16)) { const n = finite(x); if (n !== null && wordName(k) !== null) set[k] = n; }
    const data: Record<string, string> = {};
    for (const [k, x] of Object.entries(record(p.data)).slice(0, 12)) if (wordName(k) !== null && (typeof x === 'string' || typeof x === 'number')) data[k] = String(x).slice(0, 120);
    const base = list(p.values, UNIT_LIMITS.values).map(finite).filter((x): x is number => x !== null);
    const times = list(p.times, 12).map(finite).filter((x): x is number => x !== null && x > 0);
    const values = (times.length === 0 ? base : times.flatMap((k) => base.map((x) => Number((x * k).toPrecision(12))))).slice(0, UNIT_LIMITS.values * 4);
    const prop = wordName(p.prop);
    return [{ kind, label: said(p.label, 60), text: said(p.text, 60), set, data, count: Math.max(0, Math.round(finite(p.count) ?? 0)), prop: values.length === 0 ? null : prop, values }];
  });
}

const READ_PORT = /^[\p{L}_][\p{L}\p{N}_-]{0,31}(?:\.[\p{L}_][\p{L}\p{N}_]*)?$/u;
export const readWanted = (v: unknown): WantedSpec[] => list(v, UNIT_LIMITS.wanted).flatMap((raw): WantedSpec[] => {
  const w = record(raw);
  if (typeof w.a !== 'string' || typeof w.b !== 'string' || !READ_PORT.test(w.a.trim()) || !READ_PORT.test(w.b.trim())) return [];
  return [{ a: w.a.trim(), b: w.b.trim(), kind: wordName(w.kind), sort: typeof w.sort === 'string' ? w.sort.trim() : null }];
});

export const readScopes = (v: unknown): ScopeSpec[] => (isObject(v) ? [v] : list(v, UNIT_LIMITS.scopes)).flatMap((raw): ScopeSpec[] => {
  const s = record(raw);
  const traces = list(s.traces, UNIT_LIMITS.traces).flatMap((one) => { const x = record(one); const value = exprText(x.value); return value === null ? [] : [{ value, label: said(x.label, 40) || value }]; });
  return traces.length === 0 ? [] : [{ label: said(s.label, 60), window: Math.max(0.01, Math.min(600, finite(s.window) ?? 5)), unit: said(s.unit, 16), min: finite(s.min), max: finite(s.max), traces }];
});

export function readTime(v: unknown): TimeSpec | null {
  if (v !== true && !isObject(v)) return null;
  const one = record(v);
  return {
    step: Math.max(0.0002, Math.min(0.05, finite(one.step) ?? 0.005)), speed: Math.max(0.01, Math.min(50, finite(one.speed) ?? 1)),
    auto: one.auto === true || v === true, max: Math.max(0.1, Math.min(3600, finite(one.max) ?? 600))
  };
}

const strings = (v: unknown, max: number, length: number): Record<string, string> =>
  Object.fromEntries(Object.entries(record(v)).slice(0, max).map(([k, x]) => [k, said(x, length)]).filter(([, x]) => x !== ''));

/** The unit of a (merged) world — `null`: the scene computes nothing. */
export function readUnit(world: Record<string, unknown>): UnitSpec | null {
  const one = record(world.unit);
  const rules = record(one.rules);
  const objects = (v: unknown): Record<string, unknown>[] => list(v, 60).filter(isObject);
  const states: Record<string, { label: string; tone: Tone; damage: boolean }> = {};
  for (const [name, raw] of Object.entries(record(one.states)).slice(0, 40)) {
    const s = record(raw);
    if (wordName(name) !== null) states[name] = { label: said(s.label, 60) || name, tone: toneOf(s.tone, s.damage === true ? 'danger' : 'info'), damage: s.damage === true };
  }
  const unit: UnitSpec = {
    domains: readDomains(one.domains), constants: readConstants(one.constants), functions: readFunctions(one.functions), curves: readCurves(one.curves),
    actions: readActions(one.actions), rules: { transitions: objects(rules.transitions), transforms: objects(rules.transforms) }, states,
    units: strings(one.units, 8, 16), labels: strings(one.labels, 8, 40),
    kits: readKitInfos(one.kits), about: strings(one.about, 60, 600)
  };
  const any = unit.domains.length + unit.actions.length + unit.rules.transitions.length + unit.rules.transforms.length + Object.keys(states).length + unit.constants.length + unit.functions.length + unit.curves.length > 0;
  return any || isObject(world.unit) ? unit : null;
}

/* -- a thing --------------------------------------------------------------------------------------------------------------- */

const acceptOf = (v: unknown): string[] | null => (v === undefined || v === null ? null : (Array.isArray(v) ? v : [v]).slice(0, UNIT_LIMITS.accept).filter((x): x is string | number => typeof x === 'string' || typeof x === 'number').map((x) => String(x).trim()));

export function readThingScene(one: Record<string, unknown>): ThingScene | null {
  const fields: Record<string, ThingField> = {};
  for (const [name, raw] of Object.entries(record(one.fields)).slice(0, UNIT_LIMITS.fields)) {
    if (unitName(name) === null) continue;
    const f = isObject(raw) ? raw : { accept: raw } as Record<string, unknown>;
    const value = typeof f.value === 'number' || typeof f.value === 'string' ? String(f.value).slice(0, 120) : '';
    fields[name] = { value, given: f.given === true || (value !== '' && f.given !== false && f.accept === undefined && f.check === undefined), accept: acceptOf(f.accept), check: exprText(f.check), tolerance: Math.abs(finite(f.tolerance) ?? 0) };
  }
  const tray = one.tray === true;
  const place = idOf(one.place);
  const accept = acceptOf(one.accept);
  const check = exprText(one.check);
  const connect = one.connect === true;
  const look = readThingLook(one);
  if (!tray && !connect && place === null && accept === null && check === null && Object.keys(fields).length === 0 && look === null) return null;
  return { tray, place, accept, check, fields, connect, ...(look === null ? {} : { look }) };
}
