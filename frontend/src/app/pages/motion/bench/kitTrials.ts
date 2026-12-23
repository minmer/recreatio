/**
 * 2026-12-22 — A KIT PROVES ITSELF (order §4.5–§4.6; ledger K10, K14, K15). Three runs without a screen:
 *
 * <code>
 *   trials    a kit carries small trials with what must come out; they run when it is brought in or changed:
 *               { "name", "on": <object>, "do": [ { "tool", "at"?, "b"?, "choose"?, "new"?, "again"? } ], "undo"?: true, "expect"?: "<expr>",
 *                 "kits"?: [<kits read beside this one for the trial, e.g. the statements of "program-base">] }
 *             "on": a sort of object ("text", "scene", "program", "any": every sort there is a maker for) — its small sample object —
 *             or { "<sort>": <that object written out> }. A scene kit's trial runs its scene instead:
 *               { "name", "on": { "drawing" | "world": … }, "seconds": 3, "expect": "<goal>" }   (`scene/trial.ts`)
 *             A part of a kind that must wait for a run (a program's `runs`) is run by the package that owns that kind, registered
 *             with `registerKitRuns` (`program`: `programRun.kitTrials`); without one its runs are "not tried".
 *   tries     the import check in the browser tries EVERY tool of a laboratory's toolbox and options on its objects, and every entry
 *             of its `each` nodes (a group, a link kind, a layer, a stock item — the tray's own tools): does it find a place to work
 *             on, can each choice be made, do the steps run, does undo bring everything back?
 *   replay    a kit of the world is changed: its trials, then every `solved` of the laboratories of this world that use it, with the
 *             new kit — what no longer works out is named before the change is taken over
 * </code>
 * The objects are made by the packages that own them, through a maker registered by its sort (`registerObjectMaker`); without a maker
 * a trial is "not tried" and says why — never passed.
 */

import { t } from '../../../core/i18n';
import { isObject, record } from '../../../core/jsonKit';
import { drawingOf } from '../drawing';
import { compile, isExprError, isList, isRecord, makeRecord, newEnv, truth, type KitFunction, type Val } from '../expr';
import { kitLang } from '../scene/contentLang';
import { withKits } from '../scene/kitRefs';
import { inWords } from '../scene/kits';
import { readSolved } from '../scene/solved';
import { readTrial, tryScene } from '../scene/trial';
import { canon, findNamed, kitParts, readBenchKits, type KitSource, type ReadKits } from './benchKits';
import { original } from './originals';
import type { Address, BenchGroup, BenchGroupsApi, BenchObject, BenchSteps, BenchView, ToolContext, ToolSpec } from './benchTypes';
import { askViews, isAddresses, runTool, toolUsable } from './toolRun';
import { allTools, type TrayEntry } from './ui/trayModel';

type Raw = Record<string, unknown>;

/* -- the makers of objects ---------------------------------------------------------------------------------------------------- */

/** Makes an object of one sort from its written form (with the kits of the bench); may give a small sample of that sort itself. */
export interface ObjectMaker {
  readonly make: (spec: unknown, kits: ReadKits) => BenchObject | null;
  readonly sample?: () => unknown;
}
const MAKERS = new Map<string, ObjectMaker>();

/** A package that owns a sort of object registers how one is made (text, scene, program …). */
export function registerObjectMaker(sort: string, maker: ObjectMaker): void { MAKERS.set(sort, maker); }
export const objectSorts = (): string[] => [...MAKERS.keys()];
export const makerOf = (sort: string): ObjectMaker | undefined => MAKERS.get(sort);

/** The runs of a kit part of one kind, as written (with its `ref`), by the package that owns the kind: one `{ name, ok, why }` each. */
export type KitRuns = (part: Readonly<Record<string, unknown>>, lang: string) => readonly { readonly name: string; readonly ok: boolean; readonly why: string }[];
const RUNS = new Map<string, KitRuns>();

/** A package whose kits carry runs that wait for a run (a program's `runs`) registers who runs them. */
export function registerKitRuns(kind: string, runs: KitRuns): void { RUNS.set(kind, runs); }

/**
 * The small sample object of a sort: written in a kit (`"samples": { "<sort>": … }` — the world's first, then the original base), else
 * the maker's own.
 */
export function sampleOf(sort: string, kits: Pick<ReadKits, 'docs'>): unknown {
  for (const d of [...kits.docs].reverse()) { const s = record(d.samples)[sort]; if (s !== undefined) return s; }
  const own = record(original('bench-base')?.samples)[sort];
  return own !== undefined ? own : MAKERS.get(sort)?.sample?.();
}

/** The objects a trial is about: `{ sort, object }` per sort ("any": every sort with a maker). */
function objectsFor(on: unknown, kits: ReadKits): { sort: string; object: BenchObject | null; why: string }[] {
  if (typeof on === 'string') {
    const sorts = on === 'any' ? objectSorts() : [on];
    if (sorts.length === 0) return [{ sort: on, object: null, why: t('benchKits.trial.noMaker', { sort: on }) }];
    return sorts.map((sort) => {
      const m = MAKERS.get(sort);
      if (m === undefined) return { sort, object: null, why: t('benchKits.trial.noMaker', { sort }) };
      const sample = sampleOf(sort, kits);
      if (sample === undefined) return { sort, object: null, why: t('benchKits.trial.noSample', { sort }) };
      return { sort, object: m.make(sample, kits), why: '' };
    });
  }
  if (isObject(on)) {
    const sort = Object.keys(on).find((k) => MAKERS.has(k));
    if (sort === undefined) return [{ sort: Object.keys(on)[0] ?? '', object: null, why: t('benchKits.trial.noMaker', { sort: Object.keys(on)[0] ?? '—' }) }];
    return [{ sort, object: MAKERS.get(sort)!.make(on[sort], kits), why: '' }];
  }
  return [{ sort: '', object: null, why: t('benchKits.trial.noObject') }];
}

/* -- a bench without a screen ----------------------------------------------------------------------------------------------- */

/** The groups of a bench without a screen (the registry the frame keeps), with colours and letters proposed from the defaults. */
export function memoryGroups(colors: readonly string[]): BenchGroupsApi & { snapshot(): BenchGroup[]; load(g: readonly BenchGroup[]): void } {
  let groups: BenchGroup[] = [];
  let n = 0;
  return {
    list: () => groups,
    add: (kind, name) => {
      n += 1;
      const g: BenchGroup = { id: `g${n}`, kind, name, color: colors[(n - 1) % Math.max(1, colors.length)] ?? 'accent', letter: (name.trim()[0] ?? String(n)).toUpperCase() };
      groups = [...groups, g];
      return g;
    },
    rename: (id, name) => { groups = groups.map((g) => (g.id === id ? { ...g, name } : g)); },
    recolor: (id, color, letter) => { groups = groups.map((g) => (g.id === id ? { ...g, color, ...(letter === undefined ? {} : { letter }) } : g)); },
    remove: (id) => { groups = groups.filter((g) => g.id !== id); },
    snapshot: () => groups.map((g) => ({ ...g })),
    load: (g) => { groups = g.map((x) => ({ ...x })); }
  };
}

/** The bench's own steps, written down (a trial and a try only see that they happened). */
function quietBench(log: string[]): BenchSteps {
  return {
    open: (r) => { log.push(`open:${r}`); }, take: (w) => { log.push(`take:${w}`); }, check: () => { log.push('check'); },
    calculate: () => { log.push('calculate'); }, show: (s) => { log.push(`show:${s.show}`); }, say: (x) => { log.push(`say:${x}`); }
  };
}

const viewOf = (groups: readonly BenchGroup[], objects: readonly BenchObject[]): BenchView => ({
  groups, members: objects.flatMap((o) => o.members()), only: null, found: [], zoom: 1, layers: [], ghost: null
});

/** Everything on the bench as it is (to see that undo brings it back). */
const stateOf = (objects: readonly BenchObject[], groups: { snapshot(): BenchGroup[] }): string => JSON.stringify({ o: objects.map((o) => o.snapshot()), g: groups.snapshot() });

/** Every place an object can find, and its marks, once each. */
export function everyPlace(o: BenchObject): Address[] {
  const seen = new Set<string>();
  const out: Address[] = [];
  const add = (at: Address) => { const k = JSON.stringify(at); if (!seen.has(k)) { seen.add(k); out.push(at); } };
  /* "1" is every place (the contract); "it == it" every thing whose record is there, for an object that reads it */
  for (const q of ['1', 'it == it']) {
    let hits: readonly Address[] = [];
    try { hits = o.find(q); } catch { hits = []; }
    hits.forEach(add);
  }
  const kindsOf = (at: Address): readonly string[] => { try { return o.kindsAt(at); } catch { return []; } };
  for (const m of o.members()) {
    add(m.at);
    /* the mark itself: a text's member is it; a scene's or a program's is the place, and the mark is that place with its group */
    if (!kindsOf(m.at).includes('mark')) {
      const mark: Address = { object: m.at.object, at: { ...m.at.at, group: m.group } };
      if (kindsOf(mark).includes('mark')) add(mark);
    }
  }
  return out;
}

/** The places of the objects a tool can work on. */
function placesFor(tool: ToolSpec, objects: readonly BenchObject[], ctx: (a: readonly Address[]) => ToolContext): Address[] {
  return objects.flatMap(everyPlace).filter((at) => toolUsable(tool, ctx([at])).ok);
}

export interface ToolTry {
  readonly tool: string;
  readonly label: string;
  /** How many places it found to work on (`null`: it works on the bench itself). */
  readonly places: number | null;
  readonly choices: boolean;
  readonly ran: boolean;
  readonly undo: boolean;
  /** What went wrong, in a sentence ('' when everything worked). */
  readonly why: string;
  /** 2026-12-23 — not tried: the bench starts empty (a text the learner writes) and nothing on it gives the tool a place yet — no fault. */
  readonly idle?: true;
  /** 2026-12-23 (Z6, WB-0-24) — with `idle`: places of its kind are there, but the tool's own condition (`when`) says no to each of
   *  them on the sample (Split needs a mark of more than one word; the trial's first mark is one word) — the kit's own sentence, no fault. */
  readonly wait?: string;
}

/** A choice given in a trial: a word or number as it is; an object (an address inside the object, `{ "point": [x, y] }`) as a place. */
function givenChoice(want: unknown, object: string): string | number | boolean | readonly Address[] | undefined {
  if (typeof want === 'string' || typeof want === 'number' || typeof want === 'boolean') return want;
  if (isObject(want)) return [{ object, at: want as Address['at'] }];
  return undefined;
}

/** The answers a try gives a tool's choices: the first of each, a new group, a sample text, the value it proposes. */
function autoChoices(tool: ToolSpec, ctx: ToolContext, groups: BenchGroupsApi, markKind: string, other: Address | null, given: Raw = {}, fresh: readonly string[] = [], shelf: readonly { id: string; label: string }[] = []): { choices: Record<string, string | number | boolean | readonly Address[]>; missing: string } {
  const choices: Record<string, string | number | boolean | readonly Address[]> = {};
  const object = ctx.a[0]?.object ?? [...ctx.objects.keys()][0] ?? '';
  for (const v of askViews(tool, ctx, shelf)) {
    const name = v.ask.name;
    const want = givenChoice(given[name], object);
    if (want !== undefined) { choices[name] = want; continue; }
    /* a choice among groups that may make a new one, or when there is none yet: the try makes one, as a learner would */
    if (fresh.includes(name) || (v.ask.choose === 'groups' && (v.ask.new === true || (v.options?.length ?? 0) === 0))) { choices[name] = groups.add(markKind, `${t('benchKits.trial.group')} ${groups.list().length + 1}`).id; continue; }
    if (v.options !== null) {
      const first = v.options.find((o) => o.left === undefined || o.left === null || o.left > 0);
      if (first === undefined) return { choices, missing: v.ask.label };
      choices[name] = first.id;
    } else if (v.number !== null) choices[name] = v.number.series?.[0] ?? v.number.value;
    else if (v.ask.text === true) choices[name] = t('benchKits.trial.sampleText');
    else if (v.ask.place === true) { if (other === null) return { choices, missing: v.ask.label }; choices[name] = [other]; }
    else if (v.ask.yes === true) choices[name] = true;
  }
  return { choices, missing: '' };
}

/** The first kind of mark of the kits (a new group in a try is of this kind). */
const firstMark = (kits: ReadKits): string => [...kits.marks.keys()][0] ?? '';

/** The tools one can reach on this bench: the toolbox (however deep) and the options of marks and kinds, in that order. */
export function reachableTools(kits: ReadKits): string[] {
  const out: string[] = [];
  const walk = (nodes: readonly unknown[]) => { for (const n of nodes) { const r = record(n); if (typeof r.tool === 'string') out.push(r.tool); if (Array.isArray(r.nodes)) walk(r.nodes); } };
  for (const c of kits.toolbox.categories) walk(c.nodes);
  for (const m of kits.marks.values()) out.push(...m.options);
  for (const o of kits.options.values()) out.push(...o);
  return [...new Set(out)];
}

/** Tools an object brings itself (made from its own data, like the values and actions of a scene's kit) — optional for an object. */
const ownTools = (o: BenchObject): readonly ToolSpec[] => {
  const f = (o as { tools?: unknown }).tools;
  if (typeof f !== 'function') return [];
  try { const r = (f as () => unknown).call(o); return Array.isArray(r) ? r as ToolSpec[] : []; } catch { return []; }
};

/** At most so many places are asked for their options (a long text has thousands of words; the options repeat). */
const OPTION_PLACES = 60;
/** At most so many places are tried for one tool until it works at one. */
const PLACES_TRIED = 4;
/** At most so many entries of one kind of `each` are tried (they are one tool over another value: a box of forty parts repeats). */
const EACH_TRIED = 12;

type EachEntry = Extract<TrayEntry, { kind: 'each' }>;

/** The value an entry of the tray is bound to (the group, the link kind, the layer, the stock item). */
const boundOf = (e: EachEntry): string => Object.values(e.held.bound ?? {})[0] ?? '';

/**
 * The `each` entries of the toolbox, as the tray makes them (`ui/trayModel.ts`: one per group, link kind, layer and stock item, each a
 * tool of ONE basic step over its value) — every node, whatever task it appears at, each value once, at most `EACH_TRIED` of one kind.
 */
function eachEntries(kits: ReadKits, objects: readonly BenchObject[], groups: readonly BenchGroup[]): EachEntry[] {
  const all = allTools(kits.toolbox.categories, { kits, groups, objects, layersOn: [], order: [], furthest: 0, words: { newGroup: (x) => x } });
  const seen = new Set<string>();
  const per = new Map<string, number>();
  return all.filter((e): e is EachEntry => {
    if (e.kind !== 'each') return false;
    const key = `${e.held.tool}:${boundOf(e)}`;
    const n = per.get(e.each) ?? 0;
    if (seen.has(key) || n >= EACH_TRIED) return false;
    seen.add(key);
    per.set(e.each, n + 1);
    return true;
  });
}

/**
 * TRY EVERY TOOL (K10, in the browser and in the checks): on the laboratory's objects, each tool once — a place it can work on, its
 * choices, its steps, then undo. Tools are those of the toolbox, the options of the marks and kinds, and what the objects offer at
 * their places; then every entry of the toolbox's `each` nodes, as the tray runs it with its value: a group's at the places its kind
 * takes, a link kind between two places, a layer on the bench itself, a stock item where its object lays it (nothing touched, else one
 * of that object's places). Before the tries one mark is made (with the first tool that marks), so that the tools on marks and the
 * group's entry find one. Nothing stays changed: every try is undone, and at the end the objects are as they came.
 */
export function tryTools(kits: ReadKits, objects: readonly BenchObject[]): ToolTry[] {
  const groups = memoryGroups(kits.defaults.colors);
  const log: string[] = [];
  const map = new Map(objects.map((o) => [o.id, o]));
  const shelf = objects.map((o) => ({ id: o.id, label: o.name }));
  const tools = new Map<string, ToolSpec>(kits.tools);
  for (const o of objects) for (const x of ownTools(o)) if (!tools.has(x.id)) tools.set(x.id, x);
  const ctxFor = (a: readonly Address[], b: readonly Address[] = [], choices: ToolContext['choices'] = {}): ToolContext => ({
    objects: map, a, b, choices, groups, view: viewOf(groups.list(), objects), bench: quietBench(log), kits: { ...kits, tools }
  });
  const mark = firstMark(kits);
  const first = objects.map((o) => o.snapshot());
  /* a bench that starts empty (a text the learner writes) gives no tool a place: such tools are not tried, never "failed" */
  const bare = objects.every((o) => everyPlace(o).length === 0);
  const names = reachableTools(kits);
  /* an option may name a tool by its bare id (`markIn`): the lasting name it stands for */
  const lasting = (n: string): string => (tools.has(n) ? n : findNamed(tools, n)?.id ?? n);
  /* 2026-12-23 — what an object offers but this bench has no tool for is left out, as the bench leaves it out (useBench `props`): a
     scene offers bench-scene's tools whether or not the world takes that kit — no "no tool is called …" for that. */
  for (const o of objects) for (const at of everyPlace(o).slice(0, OPTION_PLACES)) for (const n of o.options(at).map(lasting)) if (tools.has(n) && !names.includes(n)) names.push(n);

  /* one mark first (the tools on marks need one); it stays for all tries and goes at the end */
  for (const marker of [...names.map((n) => tools.get(n)), ...tools.values()].filter((x): x is ToolSpec => x !== undefined && x.do.length > 0 && 'mark' in x.do[0]! && x.on.length > 0)) {
    const [at, second] = placesFor(marker, objects, (a) => ctxFor(a));
    if (at === undefined) continue;
    const b = marker.with === null || second === undefined ? [] : [second];
    const { choices } = autoChoices(marker, ctxFor([at], b), groups, mark, null, {}, [], shelf);
    if (runTool(marker, ctxFor([at], b, choices)).ok) break;
  }
  /** One try: the choices (`bound`: the value an entry of the tray gives), the steps, then undo — nothing stays changed. */
  const attempt = (tool: ToolSpec, base: Pick<ToolTry, 'tool' | 'label' | 'places'>, a: readonly Address[], b: readonly Address[], other: Address | null, bound: Readonly<Record<string, string>> = {}): ToolTry => {
    const before = stateOf(objects, groups);
    const snaps = objects.map((o) => o.snapshot());
    const groupsBefore = groups.snapshot();
    const restore = () => { objects.forEach((o, i) => o.load(snaps[i])); groups.load(groupsBefore); };
    const usable = toolUsable(tool, ctxFor(a, b, bound));
    if (!usable.ok) { restore(); return { ...base, choices: false, ran: false, undo: true, why: usable.why }; }
    const { choices, missing } = autoChoices(tool, ctxFor(a, b, bound), groups, mark, other, {}, [], shelf);
    if (missing !== '') { restore(); return { ...base, choices: false, ran: false, undo: true, why: t('benchKits.trial.noChoice', { label: missing }) }; }
    const ran = runTool(tool, ctxFor(a, b, { ...bound, ...choices }));
    restore();
    const undo = stateOf(objects, groups) === before;
    return { ...base, choices: true, ran: ran.ok, undo, why: ran.ok ? (undo ? '' : t('benchKits.trial.undoFailed')) : ran.why };
  };
  /** Where it works: the first few places are tried (a line at the top cannot move up, the next one can) — else the first refusal. */
  const firstRun = (tries: readonly (() => ToolTry)[], none: ToolTry): ToolTry => {
    let told: ToolTry | null = null;
    for (const one of tries) {
      const r = one();
      if (r.ran) return r;
      told ??= r;
    }
    return told ?? none;
  };
  const same = (x: Address, y: Address | undefined): boolean => JSON.stringify(x) === JSON.stringify(y);
  const nowhere = (base: Pick<ToolTry, 'tool' | 'label' | 'places'>): ToolTry =>
    (bare ? { ...base, choices: false, ran: false, undo: true, why: '', idle: true } : { ...base, choices: false, ran: false, undo: true, why: t('benchKits.trial.nowhere') });

  const out = names.map((name): ToolTry => {
    const tool = tools.get(name);
    if (tool === undefined) return { tool: name, label: name, places: null, choices: false, ran: false, undo: false, why: t('benchKits.trial.unknownTool', { name }) };
    const places = tool.on.length > 0 ? placesFor(tool, objects, (a) => ctxFor(a)) : null;
    const base = { tool: name, label: tool.label, places: places?.length ?? null };
    /* WB-0-24 — no place passes the tool's own condition, yet places of its kind are there: not tried, with the kit's own sentence */
    if (places !== null && places.length === 0 && tool.when !== null && placesFor({ ...tool, when: null }, objects, (a) => ctxFor(a)).length > 0) {
      return { ...base, choices: false, ran: false, undo: true, why: '', idle: true, wait: tool.why || t('benchKits.run.notNow') };
    }
    /* at one place: the second thing, the choices, the steps, then undo */
    return firstRun((places === null ? [[]] : places.slice(0, PLACES_TRIED).map((p) => [p])).map((a) => () => {
      const others = (tool.with !== null ? objects.flatMap(everyPlace) : places ?? []).filter((x) => !same(x, a[0]));
      const b = tool.with === null ? [] : others.filter((x) => toolUsable({ ...tool, on: tool.with ?? [] }, ctxFor([x])).ok).slice(0, 1);
      return attempt(tool, base, a, b, others[0] ?? null);
    }), nowhere(base));
  });

  /* the entries of the toolbox's `each` nodes, after the first mark (a group's entry is that group), each run as the tray runs it */
  const categoryOf = (e: EachEntry): string => kits.toolbox.categories.find((c) => c.id === e.held.category)?.label ?? e.held.category;
  for (const e of eachEntries(kits, objects, groups.list())) {
    const { tool } = e;
    const bound = e.held.bound ?? {};
    const label = t('benchKits.trial.eachEntry', { entry: e.label, category: categoryOf(e) });
    const name = `${tool.id}:${boundOf(e)}`;
    if (e.each === 'layers') { out.push(attempt(tool, { tool: name, label, places: null }, [], [], null, bound)); continue; }
    if (e.each === 'groups') {
      /* into the group: at the places its kind of mark takes (the first one may be in it already: the next one is not) */
      const places = placesFor(tool, objects, (a) => ctxFor(a, [], bound));
      const base = { tool: name, label, places: places.length };
      out.push(firstRun(places.slice(0, PLACES_TRIED).map((p) => () => attempt(tool, base, [p], [], null, bound)), nowhere(base)));
      continue;
    }
    if (e.each === 'linkKinds') {
      /* a link of this kind between two places (the first few, each with the next few) */
      const all = objects.flatMap(everyPlace);
      const base = { tool: name, label, places: all.length };
      const pairs = all.slice(0, PLACES_TRIED).flatMap((a) => all.filter((x) => !same(x, a)).slice(0, PLACES_TRIED).map((b) => () => attempt(tool, base, [a], [b], null, bound)));
      out.push(firstRun(pairs, nowhere(base)));
      continue;
    }
    /* a stock item: with nothing touched where the step lands on its own object (it lays it itself), else at a place of that object
       — places that take something first */
    const owner = objects.find((o) => o.stock().some((s) => s.id === boundOf(e))) ?? objects[0];
    if (owner === undefined) { out.push(nowhere({ tool: name, label, places: 0 })); continue; }
    const kindsOf = (at: Address): readonly string[] => { try { return owner.kindsAt(at); } catch { return []; } };
    /* the places the object names for this item first (WB-SCENE-15: a name card's blanks, a free point — never built here) */
    const named = ((): readonly Address[] => { try { return owner.insertPlaces?.(boundOf(e)) ?? []; } catch { return []; } })();
    const own = [...named, ...everyPlace(owner).filter((at) => !named.some((x) => same(x, at)))];
    const places = [...named, ...own.slice(named.length).filter((at) => kindsOf(at).includes('place')), ...own.slice(named.length).filter((at) => !kindsOf(at).includes('place'))].slice(0, PLACES_TRIED);
    const itself = objects.find((o) => o.steps.has('insert')) === owner;
    out.push(firstRun([
      ...(itself ? [() => attempt(tool, { tool: name, label, places: null }, [], [], null, bound)] : []),
      ...places.map((p) => () => attempt(tool, { tool: name, label, places: own.length }, [p], [], null, bound))
    ], nowhere({ tool: name, label, places: own.length })));
  }
  objects.forEach((o, i) => o.load(first[i]));
  return out;
}

/* -- the trials of a kit ------------------------------------------------------------------------------------------------------ */

export interface TrialResult {
  readonly kit: string;
  readonly name: string;
  /** The sort of object it ran on ('' for a scene run). */
  readonly sort: string;
  /** `null`: not tried (no maker for that sort, nothing to run). */
  readonly ok: boolean | null;
  readonly why: string;
}

/** The names a trial's expectation reads: the object's goal env, `groups()` and `members()` of the bench. */
function expectHolds(source: string, objects: readonly BenchObject[], groups: BenchGroupsApi): boolean | string {
  const view = viewOf(groups.list(), objects);
  const env = newEnv();
  const functions = new Map<string, KitFunction>();
  for (const o of objects) {
    const e = o.env(view);
    for (const [k, v] of Object.entries(e.names)) if (typeof v === 'number' || typeof v === 'string' || isList(v) || isRecord(v)) env[k] = v as Val;
    for (const [k, f] of e.functions) if (isObject(f) && typeof (f as { run?: unknown }).run === 'function') functions.set(k, f as unknown as KitFunction);
  }
  functions.set('groups', { min: 0, max: 0, live: true, run: () => groups.list().map((g) => g.name) as Val[] });
  functions.set('members', { min: 0, max: 0, live: true, run: () => objects.reduce((n, o) => n + o.members().length, 0) });
  /* every name is the objects' own (a program's variable `e` or `max` is that variable, not the constant or the function); with
     functions given, `compile` never takes the source from its cache (expr.ts, 2026-12-23) */
  const e = compile(source, { known: () => true, lists: true, functions });
  if (isExprError(e)) return e.error;
  return truth(e.run(Object.assign(env, { bench: makeRecord({ objects: objects.length }) })));
}

/** One bench trial on one object. */
function benchTrial(trial: Raw, kit: string, kits: ReadKits, sort: string, object: BenchObject): TrialResult {
  const name = typeof trial.name === 'string' ? trial.name : '';
  const fail = (why: string): TrialResult => ({ kit, name, sort, ok: false, why });
  const groups = memoryGroups(kits.defaults.colors);
  const log: string[] = [];
  const objects = [object];
  const map = new Map([[object.id, object]]);
  const ctxFor = (a: readonly Address[], b: readonly Address[] = [], choices: ToolContext['choices'] = {}): ToolContext => ({
    objects: map, a, b, choices, groups, view: viewOf(groups.list(), objects), bench: quietBench(log), kits
  });
  const start = stateOf(objects, groups);
  const snap = object.snapshot();
  let last: readonly Address[] = [];
  for (const raw of Array.isArray(trial.do) ? trial.do : []) {
    const d = record(raw);
    const toolName = typeof d.tool === 'string' ? d.tool : '';
    const tool = kits.tools.get(`${canon(kit)}#${toolName}`) ?? findNamed(kits.tools, toolName);
    if (tool === undefined) return fail(t('benchKits.trial.unknownTool', { name: toolName }));
    const find = (q: unknown): Address[] => (typeof q === 'string' && q.trim() !== '' ? [...object.find(q)] : []);
    let a: readonly Address[] = d.again === true ? last : find(d.at);
    if (a.length === 0 && tool.on.length > 0) a = placesFor(tool, objects, (x) => ctxFor(x)).slice(0, 1);
    if (a.length === 0 && tool.on.length > 0) return fail(t('benchKits.trial.nowhereFor', { tool: tool.label }));
    const b = tool.with === null ? [] : find(d.b).slice(0, 1);
    const other = placesFor({ ...tool, on: ['*'], keep: true }, objects, (x) => ctxFor(x)).find((x) => JSON.stringify(x) !== JSON.stringify(a[0])) ?? null;
    const fresh = typeof d.new === 'string' ? [d.new] : [];
    const { choices, missing } = autoChoices(tool, ctxFor(a, b), groups, firstMark(kits), other, record(d.choose), fresh, [{ id: object.id, label: object.name }]);
    if (missing !== '') return fail(t('benchKits.trial.noChoice', { label: missing }));
    const out = runTool(tool, ctxFor(a, b, choices));
    if (!out.ok) return fail(out.why);
    last = a;
  }
  if (typeof trial.expect === 'string' && trial.expect.trim() !== '') {
    const holds = expectHolds(trial.expect, objects, groups);
    if (typeof holds === 'string') return fail(t('benchKits.trial.badExpect', { error: holds }));
    if (!holds) return fail(t('benchKits.trial.expectMissed', { expect: trial.expect }));
  }
  if (trial.undo === true) {
    object.load(snap);
    groups.load([]);
    if (stateOf(objects, groups) !== start) return fail(t('benchKits.trial.undoFailed'));
  }
  return { kit, name, sort, ok: true, why: '' };
}

/** One scene trial: the scene with this kit in it, run for so many seconds; the expectation is its goal. */
function sceneTrial(trial: Raw, kit: Raw, lookup: KitSource): TrialResult {
  const name = typeof trial.name === 'string' ? trial.name : '';
  const ref = canon(kit.ref ?? kit._ref);
  const on = record(trial.on);
  const raw = isObject(on.drawing) ? on.drawing : { size: [400, 300], elements: [{ type: 'world' }], world: on.world };
  const drawing = withKits(raw, (n) => (canon(n) === ref ? { ...kit, ref } : lookup(n)));
  const live = drawingOf(drawing).live;
  const goal = typeof trial.expect === 'string' && trial.expect.trim() !== '' ? trial.expect.trim() : null;
  const ask = readTrial({ seconds: trial.seconds, after: trial.after, goal }, { goal, solved: null, run: 3, after: 0 });
  if (live === null || ask === null) return { kit: ref, name, sort: '', ok: false, why: t('benchKits.trial.noScene') };
  const report = tryScene(live, {}, ask, 6000);
  if (report === null) return { kit: ref, name, sort: '', ok: false, why: t('benchKits.trial.noScene') };
  if (report.begin.goal !== true) return { kit: ref, name, sort: '', ok: false, why: [t('benchKits.trial.expectMissed', { expect: goal ?? '' }), ...report.problems].join(' ') };
  return { kit: ref, name, sort: '', ok: true, why: '' };
}

/** The runs of the parts of a document that wait for a run (`registerKitRuns`), on the parts as written. */
function partRuns(doc: Raw, lang: string): TrialResult[] {
  const out: TrialResult[] = [];
  for (const p of kitParts(doc)) {
    if (!Array.isArray(p.data.runs) || p.data.runs.length === 0) continue;
    const runs = RUNS.get(p.kind);
    if (runs === undefined) { out.push({ kit: p.ref, name: '', sort: p.kind, ok: null, why: t('benchKits.trial.noRuns', { kind: p.kind }) }); continue; }
    const own = [p.data.ref, doc.ref, doc._ref].find((x): x is string => typeof x === 'string' && x.trim() !== '') ?? p.ref;
    for (const r of runs({ ...p.data, kind: p.kind, ref: own }, lang)) out.push({ kit: p.ref, name: r.name, sort: p.kind, ok: r.ok, why: r.why });
  }
  return out;
}

/** THE TRIALS OF ONE KIT DOCUMENT, with the world's other kits (`lookup`): first the runs of its parts that wait for a run, then its trials. */
export function runKitTrials(doc: Raw, lookup: KitSource, lang?: string): TrialResult[] {
  const kit = inWords(doc, lang) as Raw;
  const ref = canon(kit.ref ?? kit._ref);
  const out: TrialResult[] = partRuns(doc, lang ?? kitLang());
  const trials = (Array.isArray(kit.trials) ? kit.trials : []).filter(isObject).slice(0, 24);
  if (trials.length === 0) return out;
  const own = (n: string) => (canon(n) === ref ? kit : lookup(n));
  const read = (beside: readonly string[]): ReadKits => readBenchKits({ kits: [kit, ...beside], lookup: own, ...(lang === undefined ? {} : { lang }) });
  const kitsOf = new Map<string, ReadKits>([['', read([])]]);
  for (const trial of trials) {
    const on = record(trial.on);
    if (trial.do === undefined && (isObject(on.drawing) || isObject(on.world))) { out.push(sceneTrial(trial, kit, lookup)); continue; }
    /* the kits a trial reads beside this one (the statements of a program …): each must be there */
    const beside = (Array.isArray(trial.kits) ? trial.kits : typeof trial.kits === 'string' ? [trial.kits] : []).filter((x): x is string => typeof x === 'string' && x.trim() !== '');
    const absent = beside.find((n) => !isObject(own(n)));
    if (absent !== undefined) { out.push({ kit: ref, name: typeof trial.name === 'string' ? trial.name : '', sort: '', ok: false, why: t('benchKits.trial.unknownKit', { name: absent }) }); continue; }
    const key = beside.map(canon).join(' ');
    if (!kitsOf.has(key)) kitsOf.set(key, read(beside));
    const kits = kitsOf.get(key)!;
    for (const { sort, object, why } of objectsFor(trial.on, kits)) {
      if (object === null) { out.push({ kit: ref, name: typeof trial.name === 'string' ? trial.name : '', sort, ok: null, why: why || t('benchKits.trial.noObject') }); continue; }
      try { out.push(benchTrial(trial, ref, kits, sort, object)); } finally { object.dispose?.(); }
    }
  }
  return out;
}

/* -- a change of a world kit: the laboratories of the world that use it ------------------------------------------------------- */

export interface LabReplay {
  /** The laboratory (a question's title or id). */
  readonly lab: string;
  readonly ok: boolean;
  readonly why: string;
}

/** A laboratory of the world: its name, its drawing, its `sceneTask` (`solved`, `goal`, `run`), and the whole question if there is one. */
export interface WorldLab { readonly name: string; readonly drawing: unknown; readonly sceneTask: unknown; readonly data?: Readonly<Record<string, unknown>> }

/** Does a drawing name this kit? */
export function namesKit(drawing: unknown, kit: string): boolean {
  let d = drawing;
  if (typeof d === 'string') { if (!d.includes('"kits"')) return false; try { d = JSON.parse(d) as unknown; } catch { return false; } }
  const world = record(record(d).world);
  const asked = Array.isArray(world.kits) ? world.kits : world.kits === undefined ? [] : [world.kits];
  return asked.some((k) => typeof k === 'string' && canon(k) === canon(kit));
}

/** How a laboratory is judged again: with the drawing and the kits put in (`put`). The default runs its `solved` (`scene/trial.ts`). */
export type LabJudge = (lab: WorldLab, put: <T>(drawing: T) => T) => { readonly ok: boolean | null; readonly why: string };

const sceneJudge: LabJudge = (lab, put) => {
  const task = record(lab.sceneTask);
  if (!isObject(task.solved)) return { ok: null, why: '' };
  const raw = typeof lab.drawing === 'string' ? (() => { try { return JSON.parse(lab.drawing) as unknown; } catch { return null; } })() : lab.drawing;
  const live = drawingOf(put(raw)).live;
  const goal = typeof task.goal === 'string' ? task.goal : null;
  const solved = readSolved(task.solved);
  const ask = readTrial({ seconds: task.run, after: task.after }, { goal, solved, run: typeof task.run === 'number' ? task.run : 3, after: typeof task.after === 'number' ? task.after : 0 });
  if (live === null || ask === null) return { ok: false, why: t('benchKits.trial.noScene') };
  const report = tryScene(live, {}, ask, 6000);
  const ok = report !== null && report.reachable !== false;
  return { ok, why: ok ? '' : (report?.problems ?? []).join(' ') || t('benchKits.trial.labBroken') };
};

/**
 * K15 — THE LABORATORIES OF THE WORLD WITH THE CHANGED KIT: every one that names it and has a `solved` (or `samples`, through
 * `judge`) is judged again with the new kit; what no longer works out is named. Labs without anything to replay are left out.
 */
export function replayWorld(kit: Raw, labs: readonly WorldLab[], lookup: KitSource, judge: LabJudge = sceneJudge): LabReplay[] {
  const ref = canon(kit.ref ?? kit._ref);
  const put = <T>(drawing: T): T => withKits(drawing, (n) => (canon(n) === ref ? { ...kit, ref } : lookup(n)));
  const out: LabReplay[] = [];
  for (const lab of labs) {
    if (!namesKit(lab.drawing, ref)) continue;
    const { ok, why } = judge(lab, put);
    if (ok !== null) out.push({ lab: lab.name, ok, why });
  }
  return out;
}

/** The places in a value (a choice of kind place) — for the dialog's words. */
export const placesIn = (v: unknown): number => (isAddresses(v) ? v.length : 0);
