/**
 * 2026-12-22 — TEMPLATES LIVE IN THE WORLD (order §4.5–§4.6; ledger K5, K7, K13, K16, K17). A laboratory uses the kits of its Cogita
 * world, never the JSON that lies in the app's code:
 *
 * <code>
 *   take       the import says { "take": "bench-text" } (or "electronics", or { "take": …, "as": "@my/text" }): a COPY of the app's original
 *              goes into the world with "basedOn": { "kit", "version" } — and what that original names (bench-base) too; a kit the world
 *              already has (by name, or a copy of the same original) is used, never doubled
 *   lookup     the world's kits by their lasting name; the app's originals only for a laboratory whose world has no bench kit at all
 *              (every laboratory made before the workbench, DECISIONS WB-0-4)
 *   newer      the app's original changed since the copy was taken: SAID, with the difference (`kitDiff.ts`), never taken over by itself
 *   narrowing  a laboratory may narrow a kit of its world (`limit`: values, parts, what is fixed, hidden, offered) but never change how
 *              it works: a kind written again, an equation, a state, a rule, an action — refused with a sentence
 * </code>
 * Pure.
 */

import { t } from '../../../core/i18n';
import { isObject, record } from '../../../core/jsonKit';
import { kitDiff, type KitChange } from '../scene/kitDiff';
import { kitLookup } from '../scene/kitRefs';
import { BENCH_KINDS, canon, kitNeeds, kitParts, readBenchKits, type BenchLayer, type KitSource, type ReadKits } from './benchKits';
import type { StepName } from './benchTypes';
import { fallbackOriginals, original, versionText } from './originals';

type Raw = Record<string, unknown>;
/** A kit document of the world: its id (a doc of kind `kit`) and its data. */
export interface WorldKitDoc { readonly id?: string; readonly data: Raw }

const text = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');
const refOf = (d: Raw): string => canon(d.ref ?? d._ref);

/* -- take: originals into the world --------------------------------------------------------------------------------------------- */

export interface TakeResult {
  /** The copies to put into the world (in the order they are needed: what a kit names before it). */
  readonly take: readonly Raw[];
  /** What the world already had (by name or as a copy of the same original): nothing doubled. */
  readonly had: readonly string[];
  /** Names the app has no original of. */
  readonly unknown: readonly string[];
}

/** Is this entry of `"kits"` a wish to take an original (`{ "take": "<name>" }`)? */
export const isTake = (v: unknown): v is Raw => isObject(v) && typeof v.take === 'string' && v.take.trim() !== '';

/**
 * THE COPIES AN IMPORT TAKES. `wanted`: the `take` entries; `world`: the kits the world has (and those the same import brings written
 * out). A copy gets `basedOn` (the original and its version) and keeps the original's name unless `as` gives another.
 */
export function takeOriginals(wanted: readonly Raw[], world: readonly Raw[]): TakeResult {
  const have = new Set(world.map(refOf).filter((r) => r !== ''));
  const copied = new Set(world.flatMap((d) => (isObject(d.basedOn) ? [canon(d.basedOn.kit)] : [])));
  const take: Raw[] = [];
  const had: string[] = [];
  const unknown: string[] = [];
  const add = (name: string, as: string, stack: readonly string[]): void => {
    const n = canon(name);
    const into = canon(as) || n;
    if (stack.includes(n)) return;
    if (have.has(into) || (as === '' && copied.has(n))) { if (stack.length === 0) had.push(into); return; }
    const doc = original(n);
    if (doc === null) { unknown.push(name); return; }
    for (const need of kitNeeds(doc)) add(need, '', [...stack, n]);
    const copy = JSON.parse(JSON.stringify(doc)) as Raw;
    take.push({ ...copy, ref: as === '' ? text(doc.ref) || n : as, basedOn: { kit: n, version: versionText(doc.version) } });
    have.add(into);
    copied.add(n);
  };
  for (const w of wanted) add(text(w.take), text(w.as), []);
  return { take, had, unknown };
}

/* -- the lookup a bench uses -------------------------------------------------------------------------------------------------- */

/** Does this document hold a bench kit (tools, toolbox, marks, checks, lab, program, calculator)? */
export const isBenchKit = (doc: Raw): boolean => kitParts(doc).some((p) => (BENCH_KINDS as readonly string[]).includes(p.kind));

/** Does the world have any bench kit? (Without one, a laboratory is one of before the workbench.) */
export const worldHasBenchKits = (docs: readonly WorldKitDoc[]): boolean => docs.some((d) => isBenchKit(d.data));

/**
 * THE KITS A BENCH FINDS: the world's, by lasting name. `legacy` (a world without bench kits): then — and only then — the app's
 * originals are found too, so that an old laboratory keeps its tools.
 */
export function worldKitSource(docs: readonly WorldKitDoc[], legacy = !worldHasBenchKits(docs)): KitSource {
  const own = kitLookup(docs.map((d) => ({ ...(d.id === undefined ? {} : { id: d.id }), data: d.data })));
  return (name) => own(name) ?? (legacy ? original(name) : null);
}

export interface WorldBenchInput {
  /** The kit documents of the world (doc kind `kit`). */
  readonly docs: readonly WorldKitDoc[];
  /** The kits the laboratory names (its bench's `kits`, its `toolbox`); empty: the world's toolbox kits in their order. */
  readonly kits?: readonly unknown[];
  readonly layers?: readonly BenchLayer[];
  readonly scenes?: readonly unknown[];
  readonly steps?: ReadonlySet<StepName>;
  /** The sorts of the objects on the bench (as their makers are registered: `kitTrials.ts`) — for the fallback of an old laboratory. */
  readonly sorts?: readonly string[];
  readonly lang?: string;
}

/**
 * 2026-12-24 (SCREEN-ORDER §10.1) — WHAT A TOOLBOX OF THE WORLD IS FOR: the sorts of objects (`text`, `scene`, `program`) it was made
 * for, read from its data alone — the original it is a copy of (`basedOn.kit`, or its own name), the kits its toolbox `extend`s (through
 * the world's kits, to an original the base's `"fallback"` names for a sort), and the `on` of its trials. Empty: it says nothing (a
 * toolbox of its own, or one for every sort like `bench-base`).
 */
export function toolboxSorts(doc: Raw, docs: readonly WorldKitDoc[] = []): string[] { return toolboxReach(doc, docs).sorts; }

/** What a toolbox reaches: the sorts it is for, and every kit it names on the way (its own name, its original, what it extends). */
function toolboxReach(doc: Raw, docs: readonly WorldKitDoc[]): { readonly sorts: string[]; readonly names: ReadonlySet<string> } {
  const table = record(original('bench-base')?.fallback);
  const sortOf = new Map<string, string>();
  for (const [sort, names] of Object.entries(table)) for (const n of Array.isArray(names) ? names : [names]) if (typeof n === 'string' && canon(n) !== '' && !sortOf.has(canon(n))) sortOf.set(canon(n), sort);
  const byRef = new Map<string, Raw>();
  for (const d of docs) { const r = refOf(d.data); if (r !== '' && !byRef.has(r)) byRef.set(r, d.data); }
  const sorts: string[] = [];
  const add = (x: string) => { if (x !== '' && x !== 'any' && !sorts.includes(x)) sorts.push(x); };
  const seen = new Set<string>();
  const walk = (d: Raw, depth: number): void => {
    const names = [refOf(d), canon(record(d.basedOn).kit), ...kitParts(d).filter((p) => p.kind === 'toolbox').flatMap((p) => (Array.isArray(p.data.extend) ? p.data.extend : [p.data.extend]).map(canon))];
    for (const t of Array.isArray(d.trials) ? d.trials : []) add(text(record(t).on));
    for (const n of names) {
      if (n === '' || seen.has(n)) continue;
      seen.add(n);
      const sort = sortOf.get(n);
      if (sort !== undefined) add(sort);
      const next = byRef.get(n);
      if (next !== undefined && next !== d && depth < 8) walk(next, depth + 1);
    }
  };
  walk(doc, 0);
  return { sorts, names: seen };
}

/**
 * THE KITS OF A BENCH IN ITS WORLD (`readBenchKits` with the world's lookup). A world without any bench kit falls back to the
 * originals the base names for the sorts of objects on the bench (`bench-base` "fallback") — `fallback: true` says so.
 *
 * 2026-12-24 (SCREEN-ORDER §10.1) — a laboratory that names no kits gets the toolboxes of its world MADE FOR the sorts of objects on its
 * bench (`toolboxSorts`), in the order of the sorts (one built on another before it: the author's own before the copy it extends), and
 * the world's toolboxes that say nothing about it after them (never one that is only the base of another, like `bench-base`); a toolbox
 * made for another sort only is never taken. When the world has none for its sorts and none that says nothing, the app's originals for its sorts
 * (the world's own copies first). A laboratory that names kits gets exactly those, as before.
 */
export function benchKitsOfWorld(input: WorldBenchInput): ReadKits & { readonly fallback: boolean } {
  const legacy = !worldHasBenchKits(input.docs);
  let lookup = worldKitSource(input.docs, legacy);
  let named: readonly unknown[];
  if (input.kits !== undefined && input.kits.length > 0) named = input.kits;
  else if (legacy) named = fallbackOriginals(input.sorts ?? []);
  else {
    const boxes = input.docs.filter((d) => kitParts(d.data).some((p) => p.kind === 'toolbox')).map((d) => d.data);
    const sorts = (input.sorts ?? []).map((s) => s.trim()).filter((s) => s !== '');
    if (sorts.length === 0) named = boxes;
    else {
      const meant = boxes.map((b) => { const r = toolboxReach(b, input.docs); return { b, ref: refOf(b), for: r.sorts, reach: r.names }; });
      /* what another toolbox of the world builds on (`extend`) is its base, not a toolbox of its own */
      const based = (m: (typeof meant)[number]) => m.ref !== '' && meant.some((o) => o !== m && o.reach.has(m.ref));
      /* of those for a sort, the one built on another first (the author's own over the copy it extends) */
      const fit = sorts.flatMap((x) => meant.filter((m) => m.for.includes(x)).sort((a, b) => Number(a.ref !== '' && b.reach.has(a.ref)) - Number(b.ref !== '' && a.reach.has(b.ref))))
        .map((m) => m.b).filter((b, i, xs) => xs.indexOf(b) === i);
      const silent = meant.filter((m) => m.for.length === 0 && !based(m)).map((m) => m.b);
      if (fit.length + silent.length > 0) named = [...fit, ...silent];
      else { named = fallbackOriginals(sorts); lookup = worldKitSource(input.docs, true); }
    }
  }
  const set = readBenchKits({ kits: named, lookup, ...(input.layers === undefined ? {} : { layers: input.layers }), ...(input.scenes === undefined ? {} : { scenes: input.scenes }), ...(input.steps === undefined ? {} : { steps: input.steps }), ...(input.lang === undefined ? {} : { lang: input.lang }) });
  return { ...set, fallback: legacy };
}

/* -- a newer original ------------------------------------------------------------------------------------------------------------- */

export interface NewerOriginal {
  /** The world's kit (its lasting name). */
  readonly kit: string;
  readonly original: string;
  readonly was: string;
  readonly now: string;
  readonly changes: readonly KitChange[];
}

/** THE KITS OF THE WORLD WHOSE ORIGINAL IS NEWER — reported, never taken over by itself. */
export function newerOriginals(docs: readonly WorldKitDoc[]): NewerOriginal[] {
  const out: NewerOriginal[] = [];
  for (const d of docs) {
    const based = record(d.data.basedOn);
    const name = canon(based.kit);
    const app = name === '' ? null : original(name);
    if (app === null) continue;
    const was = versionText(based.version);
    const now = versionText(app.version);
    if (was === now) continue;
    out.push({ kit: refOf(d.data) || name, original: name, was, now, changes: kitDiff(d.data, app) });
  }
  return out;
}

/* -- a laboratory only narrows ----------------------------------------------------------------------------------------------------- */

/** What a laboratory may say about a kind of a world kit in `extend`: words and taking abilities away (`can`). */
const NARROW_KEYS: ReadonlySet<string> = new Set(['kind', 'label', 'about', 'can']);
/** Keys of a world that change how things work. */
const BEHAVIOUR_KEYS = ['rules', 'actions', 'unit', 'kernel'] as const;

/** The names of the kinds the kits of the world bring (a laboratory may not write them again). `lookup`: the world's own kits only. */
function kindsOfKits(names: readonly string[], lookup: KitSource): Map<string, string> {
  const out = new Map<string, string>();
  for (const n of names) {
    const kit = lookup(n);
    if (kit === null) continue;
    for (const k of Array.isArray(kit.kinds) ? kit.kinds : []) { const name = text(record(k).name); if (name !== '') out.set(name, n); }
  }
  return out;
}

/**
 * WHAT A LABORATORY'S DRAWING CHANGES ABOUT THE KITS OF ITS WORLD — each a sentence (the import refuses them). `lookup` finds the
 * world's own kits only (`worldKitSource(docs, false)`): a drawing that names the app's kits directly (the old way, no copy in the world)
 * or no kit is not concerned. `limit` is allowed.
 */
export function narrowingProblems(drawing: unknown, lookup: KitSource, where: string): string[] {
  let d = drawing;
  if (typeof d === 'string') { if (!d.includes('"kits"')) return []; try { d = JSON.parse(d) as unknown; } catch { return []; } }
  if (!isObject(d) || !isObject(d.world)) return [];
  const world = d.world;
  const names = (Array.isArray(world.kits) ? world.kits : world.kits === undefined ? [] : [world.kits]).filter((k): k is string => typeof k === 'string');
  const kinds = kindsOfKits(names, lookup);
  if (kinds.size === 0) return [];
  const out: string[] = [];
  const say = (kit: string, what: string, how: string) => out.push(t('benchKits.narrow.refused', { where, kit, what, how }));
  for (const e of Array.isArray(world.extend) ? world.extend : []) {
    const kind = text(record(e).kind);
    const kit = kinds.get(kind);
    if (kit === undefined) continue;
    for (const [k, v] of Object.entries(record(e))) {
      if (!NARROW_KEYS.has(k)) { say(kit, kind, k); continue; }
      if (k === 'can') for (const [c, x] of Object.entries(record(v))) if (x === true || (Array.isArray(x) && x.length > 0)) say(kit, kind, `can.${c}`);
    }
  }
  for (const k of Array.isArray(world.kinds) ? world.kinds : []) {
    const kind = text(record(k).name);
    const kit = kinds.get(kind);
    if (kit !== undefined) say(kit, kind, 'kinds');
  }
  for (const key of BEHAVIOUR_KEYS) {
    const v = world[key];
    if (v === undefined || v === null || (Array.isArray(v) && v.length === 0) || (isObject(v) && Object.keys(v).length === 0)) continue;
    say(names.find((n) => lookup(n) !== null) ?? '', key, key);
  }
  return [...new Set(out)];
}
