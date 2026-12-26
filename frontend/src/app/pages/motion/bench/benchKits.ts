/**
 * 2026-12-22 — THE KITS OF A BENCH, READ (order §4, WORKBENCH.md §2; ledger K1–K8). A kit is a JSON document of the world: a toolbox,
 * tools, marks, checks, a program's statements, a whole method (`lab`), a key set of the calculator — one kind, or several in one
 * document (`"kits": [ … ]` inside, each with the document's name). The scene kits (`electronics` and its copies) and the text kits are
 * read too: their kinds and link kinds carry `options`, a kind without `options` gets them from its `can` by the rule `fromCan` of a
 * tools kit, and every `action` of a scene kit is a tool of the same name.
 *
 * <code>
 *   names       a tool, a mark, a check: "<kit>#<id>" — "@lab/tools#give"; a bare id is looked for in its own kit, then in the kits
 *               that kit extends, then anywhere (the nearest kit first)
 *   extend      "bench-base" — the kit of the same kind it changes: same id → changed, new → added, { "id", "remove": true } → gone;
 *               a toolbox may say "order": [ category ids ]
 *   use/params  "use": "<kit>", "params": { … } — that kit with {name} put in; the document's own keys over it
 *   version, basedOn   what it was copied from (`worldKits.ts`, `kitDiff.ts`)
 *   defaults    numbers that are a matter of taste (`BenchDefaults`): bench-base, then any kit, then laboratory → worksheet → task
 *   about       2026-12-26 — of a tool: one sentence, what it does and what it is for (a standard tool has the app's, `toolAbout.ts`)
 * </code>
 * Nearest wins: the kits of the world → the laboratory → the worksheet → the task. A task never changes the toolbox; which of its tools
 * stand in the box now follows the open tasks (`toolsNeeded.ts`), and a tool in the hand is never taken away. No kit says anything about
 * rows, positions or screen sizes: such keys are refused with a note.
 * Pure; the bench reads the result (`BenchKitSet`), the import check reads its notes.
 */

import { isObject, record } from '../../../core/jsonKit';
import { compile, isExprError, type KitFunction } from '../expr';
import { kitLang } from '../scene/contentLang';
import { inWords } from '../scene/kits';
import { OBJECT_STEPS, readStep, stepExpressions, stepName, stepNamesRead } from './alphabet';
import type {
  Ask, BenchDefaults, BenchKitSet, MarkField, MarkKind, Step, StepName, ToolCategory, ToolNode, Toolbox, ToolSpec
} from './benchTypes';
import { originalDefaults, versionText } from './originals';

type Raw = Record<string, unknown>;

/** The kinds of bench kits (order §4.4). A document without one is a scene kit (or a text kit: `"kind": "text"`). */
export const BENCH_KINDS = ['tools', 'toolbox', 'marks', 'checks', 'lab', 'program', 'calculator'] as const;
export type BenchKind = (typeof BENCH_KINDS)[number];

/** A kit of the world by its lasting name (`worldKits.ts`); `null`: there is none. */
export type KitSource = (name: string) => Raw | null;

export interface KitNote { readonly code: string; readonly kit: string; readonly name: string }

const LIMIT = { categories: 5, depth: 3, flat: 12, chain: 8, tools: 400, series: 64 } as const;
/** Keys that would say where something stands or how big it is — never in a kit (K8). */
const LAYOUT_KEYS: ReadonlySet<string> = new Set(['row', 'rows', 'column', 'columns', 'col', 'cols', 'position', 'pos', 'x', 'y', 'left', 'top', 'right', 'bottom',
  'width', 'height', 'w', 'h', 'px', 'size', 'screen', 'phone', 'mobile', 'tablet', 'desktop', 'wide', 'narrow', 'layout', 'grid', 'landscape', 'portrait', 'span']);
/** Inside a laboratory these keys hold material (a drawing, a text): no layout rule there. */
const MATERIAL_KEYS: ReadonlySet<string> = new Set(['drawing', 'world', 'objects', 'text', 'texts', 'scene', 'targets', 'params', 'samples', 'solved', 'trials']);
/** Keys whose content the author names (the fields of a mark, the values a step sets, parameters, series, samples, the trials and a
 *  program's runs with their values): their names are content, never layout (a field may well be called "size", a value "x"). */
const NAMED_KEYS: ReadonlySet<string> = new Set(['fields', 'set', 'params', 'series', 'samples', 'limit', 'choose', 'trials', 'runs']);
const CHOOSE_FROM: ReadonlySet<string> = new Set(['groups', 'linkKinds', 'stock', 'shelf']);
const EACH: ReadonlySet<string> = new Set(['groups', 'linkKinds', 'layers', 'stock']);
/** Names a step may use as they are written (a literal): a link kind, a place to move to, a resource, a view. */
const LITERAL_OK = (step: Step, name: string): boolean =>
  ('connect' in step && step.as === name) || ('move' in step && step.to === name) || 'open' in step || 'take' in step || 'show' in step;

const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const text = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');
const strings = (v: unknown): string[] => (typeof v === 'string' ? [v.trim()] : list(v).map(text)).filter((x) => x !== '');

/** The lasting name of a kit in one spelling: without "@", in small letters. */
export const canon = (ref: unknown): string => (typeof ref === 'string' ? ref.trim().replace(/^@+/, '').toLowerCase() : '');
/** The lasting name of a thing of a kit: "<kit>#<id>". */
export const lastingName = (ref: string, id: string): string => `${canon(ref)}#${id}`;
/** "<kit>#<id>" → its kit and id; a bare id has no kit. */
export function splitName(name: string): { readonly ref: string | null; readonly id: string } {
  const at = name.lastIndexOf('#');
  return at < 0 ? { ref: null, id: name.trim() } : { ref: canon(name.slice(0, at)), id: name.slice(at + 1).trim() };
}
/** The kit a thing's lasting name belongs to ('' for a bare id). */
export const kitOfName = (name: string): string => splitName(name).ref ?? '';

/** A thing of a map by a name written anywhere: a lasting name, or a bare id (the first in the map's order). */
export function findNamed<T>(map: ReadonlyMap<string, T>, name: string): T | undefined {
  const { ref, id } = splitName(name);
  if (ref !== null) return map.get(`${ref}#${id}`);
  for (const [k, v] of map) if (splitName(k).id === id) return v;
  return undefined;
}

/* -- documents and their parts ------------------------------------------------------------------------------------------------ */

/** One kind of one kit document (a document may hold several, `"kits": [ … ]`). */
export interface KitPart {
  readonly ref: string;
  readonly kind: string;
  readonly data: Raw;
  /** The whole document (its `defaults`, `series`, `trials`, `version`, `basedOn`). */
  readonly top: Raw;
}

/** The kinds a document holds: its own (a scene kit has none: `scene`), and those of `"kits"` inside, each with the document's name. */
export function kitParts(doc: Raw): KitPart[] {
  const ref = canon(doc.ref ?? doc._ref);
  const own = text(doc.kind);
  const inner = list(doc.kits).filter(isObject);
  const out: KitPart[] = [];
  if (own !== '' || inner.length === 0) out.push({ ref, kind: own === '' ? 'scene' : own, data: doc, top: doc });
  for (const k of inner) {
    const kind = text(k.kind);
    if (kind !== '') out.push({ ref: canon(k.ref) || ref, kind, data: k, top: doc });
  }
  return out;
}

/**
 * The parts of one kind that the bench's kits carry for an object (`bench-text`'s `text` part: what is offered on the words, pieces,
 * verses, marks and links of a text), put into a drawing's world after its own kits: the world's own text kit names first, and what
 * it leaves out comes from the bench's kits — never from the text model's defaults. Whoever makes a text object for a bench passes
 * its drawing through this (the import dialog's maker in `cogita/kitReview.ts` does).
 */
export function withBenchParts(raw: unknown, kits: Pick<ReadKits, 'docs'>, kind: string): unknown {
  if (!isObject(raw) || !isObject(raw.world)) return raw;
  const parts = kits.docs.flatMap((d) => kitParts(d).filter((p) => p.kind === kind).map((p) => ({ ...p.data, ref: p.ref })));
  if (parts.length === 0) return raw;
  const own = Array.isArray(raw.world.kits) ? raw.world.kits : raw.world.kits === undefined ? [] : [raw.world.kits];
  return { ...raw, world: { ...raw.world, kits: [...own, ...parts] } };
}

/** The kits a document names itself (what it extends, what it uses): they come before it. */
export function kitNeeds(doc: Raw): string[] {
  const out: string[] = [];
  const add = (v: unknown) => { for (const s of strings(v)) if (!out.includes(canon(s))) out.push(canon(s)); };
  for (const p of kitParts(doc)) {
    if (p.kind !== 'scene') add(p.data.extend);
    add(p.data.use);
  }
  add(doc.use);
  return out.filter((n) => n !== '' && n !== canon(doc.ref ?? doc._ref));
}

/** `{name}` and `{name.key}` in every string of a value, keys included (`"set": {"a.{prop}": "v"}`), from the parameters (a whole
    string `{name}` takes the value itself; a key always stays a string). */
export function withParams(value: unknown, params: Readonly<Record<string, unknown>>): unknown {
  const look = (path: string): unknown => {
    const [head, ...rest] = path.split('.');
    let v: unknown = params[head!];
    for (const k of rest) v = isObject(v) ? v[k] : undefined;
    return v;
  };
  const inText = (s: string): string => s.replace(/\{([\w.]+)\}/g, (m, p: string) => { const x = look(p); return typeof x === 'string' || typeof x === 'number' ? String(x) : m; });
  const walk = (v: unknown): unknown => {
    if (typeof v === 'string') {
      const whole = /^\{([\w.]+)\}$/.exec(v);
      if (whole !== null && look(whole[1]!) !== undefined) return look(whole[1]!);
      return inText(v);
    }
    if (Array.isArray(v)) return v.map(walk);
    if (isObject(v)) return Object.fromEntries(Object.entries(v).map(([k, x]) => [inText(k), walk(x)]));
    return v;
  };
  return walk(value);
}

/** Keys about rows, positions or sizes, refused (K8): the value without them, and their paths. */
export function withoutLayout(value: unknown, path = '', material = false): { readonly value: unknown; readonly refused: readonly string[] } {
  const refused: string[] = [];
  const walk = (v: unknown, at: string, deep: number): unknown => {
    if (deep > 24) return v;
    if (Array.isArray(v)) return v.map((x, i) => walk(x, `${at}[${i}]`, deep + 1));
    if (!isObject(v)) return v;
    const out: Raw = {};
    for (const [k, x] of Object.entries(v)) {
      if ((material && MATERIAL_KEYS.has(k)) || NAMED_KEYS.has(k)) { out[k] = x; continue; }
      if (LAYOUT_KEYS.has(k)) { refused.push(at === '' ? k : `${at}.${k}`); continue; }
      out[k] = walk(x, at === '' ? k : `${at}.${k}`, deep + 1);
    }
    return out;
  };
  return { value: walk(value, path, 0), refused };
}

/* -- tools ----------------------------------------------------------------------------------------------------------------------- */

/** A number, or an expression written as text ('' or anything else: none). */
const numOrExpr = (v: unknown): number | string | undefined => {
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  if (typeof v !== 'string' || v.trim() === '') return undefined;
  const n = Number(v.trim());
  return Number.isFinite(n) ? n : v.trim();
};

function readAsk(raw: unknown, note: (code: string, name: string) => void): Ask | null {
  const a = record(raw);
  const name = text(a.name);
  if (name === '') { note('askNoName', ''); return null; }
  let choose: Ask['choose'];
  if (typeof a.choose === 'string') {
    if (!CHOOSE_FROM.has(a.choose)) note('badChoice', `${name}: ${a.choose}`);
    else choose = a.choose as Ask['choose'];
  } else if (Array.isArray(a.choose)) {
    const items = a.choose.flatMap((x) => {
      if (typeof x === 'string' && x.trim() !== '') return [{ id: x.trim(), label: x.trim() }];
      const r = record(x); const id = text(r.id);
      return id === '' ? [] : [{ id, label: text(r.label) || id }];
    });
    if (items.length === 0) note('badChoice', name); else choose = items;
  }
  const kinds = [choose !== undefined, a.number === true, a.text === true, a.place === true, a.yes === true].filter(Boolean).length;
  if (kinds !== 1) { note('askWhat', name); return null; }
  const min = numOrExpr(a.min); const max = numOrExpr(a.max); const value = numOrExpr(a.value);
  return {
    name, label: text(a.label) || name,
    ...(choose === undefined ? {} : { choose }), ...(a.new === true ? { new: true } : {}),
    ...(a.number === true ? { number: true } : {}), ...(text(a.unit) === '' ? {} : { unit: text(a.unit) }), ...(text(a.from) === '' ? {} : { from: text(a.from) }),
    ...(min === undefined ? {} : { min }), ...(max === undefined ? {} : { max }), ...(typeof a.step === 'number' && a.step > 0 ? { step: a.step } : {}),
    ...(value === undefined ? {} : { value }),
    ...(a.text === true ? { text: true } : {}), ...(a.place === true ? { place: true } : {}), ...(a.yes === true ? { yes: true } : {})
  };
}

/** Does an expression read at all? (Any name is allowed — the object brings its own; a function it calls is allowed too.) */
function exprProblem(source: string): string | null {
  const called = new Map<string, KitFunction>();
  for (const m of source.matchAll(/([A-Za-z_]\w*)\s*\(/g)) called.set(m[1]!, { min: 0, max: 16, run: () => 0 });
  /* `known`: past the compiler's cache, so that these stand-in functions never answer for anyone else. */
  const e = compile(source, { known: () => true, lists: true, functions: called });
  return isExprError(e) ? e.error : null;
}

/** ONE TOOL FROM A KIT. Its lasting name is "<kit>#<id>". */
export function readTool(raw: unknown, kit: string, note: (code: string, name: string) => void): ToolSpec | null {
  const r = record(raw);
  const id = text(r.id) || text(r.name);
  if (id === '') { note('toolNoId', ''); return null; }
  const where = `${id}`;
  const ask = list(r.ask === undefined ? [] : Array.isArray(r.ask) ? r.ask : [r.ask]).map((a) => readAsk(a, (c, n) => note(c, `${where}: ${n}`))).filter((a): a is Ask => a !== null);
  const steps: Step[] = [];
  let refused = false;
  for (const s of list(r.do === undefined ? [] : Array.isArray(r.do) ? r.do : [r.do])) {
    const read = readStep(s);
    if ('problem' in read) { note(read.problem, `${where}: ${read.name}`); refused = true; continue; }
    steps.push(read.step);
  }
  if (steps.length === 0 && !refused) note('toolNoSteps', where);
  /* a tool with a step that cannot be read would do something other than written: it is left out (the note says why) */
  if (steps.length === 0 || refused) return null;
  /* the names a step reads: `a`, `b`, a choice, or what an earlier `find` called `as` */
  const known = new Set(['a', 'b', ...ask.map((a) => a.name)]);
  for (const s of steps) {
    for (const n of stepNamesRead(s)) if (!known.has(n) && !LITERAL_OK(s, n)) note('unknownName', `${where}: ${n}`);
    for (const e of stepExpressions(s)) { const p = exprProblem(e); if (p !== null) note('badExpression', `${where}: ${e} — ${p}`); }
    if ('find' in s) known.add(s.as);
  }
  const when = text(r.when);
  if (when !== '') { const p = exprProblem(when); if (p !== null) note('badExpression', `${where}: ${when} — ${p}`); }
  const first = steps[0] === undefined ? '' : stepName(steps[0]);
  return {
    id: `${canon(kit)}#${id}`, label: text(r.label) || id, icon: text(r.icon) || 'tool',
    on: strings(r.on), with: r.with === undefined || r.with === null ? null : strings(r.with),
    when: when === '' ? null : when, why: text(r.why), ask, do: steps,
    keep: typeof r.keep === 'boolean' ? r.keep : first === 'mark' || first === 'connect',
    say: text(r.say), ...(text(r.about) === '' ? {} : { about: text(r.about) }), kit: canon(kit)
  };
}

/**
 * A scene kit's action (`actions.ts`) as a tool of the same name: ONE step `move` with `as` naming the action — the scene performs it
 * with its own engine (its condition, the amount, what goes from one part to the other, renew/remove, its sentence), and it is written
 * down in the scene's deeds so that an answer can be played again (DECISIONS WB-SCENE-3).
 */
export function actionTool(raw: unknown, kit: string, note: (code: string, name: string) => void): ToolSpec | null {
  const r = record(raw);
  const name = text(r.name);
  if (name === '') return null;
  const ask = isObject(r.ask) ? r.ask : null;
  const two = r.with !== undefined && r.with !== null;
  return readTool({
    id: name, label: r.label, about: r.about, icon: 'action', on: r.on, ...(two ? { with: r.with } : {}),
    ask: ask === null ? [] : [{ ...ask, number: true }], do: [{ move: 'a', to: two ? 'b' : 'a', as: name }], keep: false
  }, kit, note);
}

/* -- toolbox ------------------------------------------------------------------------------------------------------------------- */

interface Resolver {
  tool(name: string, chain: readonly string[]): string | null;
  mark(name: string, chain: readonly string[]): string | null;
}

function readNodes(raw: readonly unknown[], depth: number, chain: readonly string[], kit: string, r: Resolver, note: (code: string, name: string) => void): ToolNode[] {
  const out: ToolNode[] = [];
  for (const x of raw) {
    if (typeof x === 'string') {
      const hit = r.tool(x, chain);
      if (hit === null) note('unknownTool', x);
      out.push({ tool: hit ?? x });
      continue;
    }
    const n = record(x);
    if (typeof n.tool === 'string') { const hit = r.tool(n.tool, chain); if (hit === null) note('unknownTool', n.tool); out.push({ tool: hit ?? n.tool }); continue; }
    if (typeof n.heading === 'string' && n.heading.trim() !== '') { out.push({ heading: n.heading.trim() }); continue; }
    if (typeof n.each === 'string') { if (EACH.has(n.each)) out.push({ each: n.each as 'groups' }); else note('badEach', n.each); continue; }
    if (typeof n.new === 'string') { const hit = r.mark(n.new, chain); if (hit === null) note('unknownMark', n.new); out.push({ new: hit ?? n.new }); continue; }
    if (Array.isArray(n.nodes ?? n.tools)) {
      const id = text(n.id) || `g${out.length + 1}`;
      if (depth >= LIMIT.depth - 1) { note('fourthLevel', `${kit}: ${id}`); continue; }
      const nodes = readNodes(list(n.nodes ?? n.tools), depth + 1, chain, kit, r, note);
      const tools = nodes.filter((y) => 'tool' in y).length;
      if (nodes.length === 1 && tools === 1) note('lonelyGroup', `${kit}: ${id}`);
      out.push({ id, label: text(n.label) || id, icon: text(n.icon) || 'group', ...(text(n.from) === '' ? {} : { from: text(n.from) }), nodes });
      continue;
    }
    note('badNode', JSON.stringify(x).slice(0, 60));
  }
  const flat = out.filter((y) => 'tool' in y || 'each' in y).length;
  if (flat > LIMIT.flat && !out.some((y) => 'heading' in y)) note('noHeadings', `${kit}: ${flat}`);
  return out;
}

/* -- defaults -------------------------------------------------------------------------------------------------------------------- */

const HELP_STEPS = ['place', 'find', 'hint', 'show'] as const;
const DEFAULT_RANGES: Readonly<Record<string, readonly [number, number]>> = {
  trayMax: [0.15, 0.8], groupsMax: [1, 24], fit: [0.05, 1], slack: [0, 20], closeShare: [0, 1], searchAllFrom: [1, 500], searchFrom: [1, 200],
  offerHelpAfter: [0, 50], objectMin: [0.2, 0.95], objectMinCalc: [0.15, 0.95], optionsShown: [1, 12],
  /* SCREEN §7, §9 (2026-12-24): the box at most this share of the height; values on the measurement line */
  boxMax: [0.2, 0.8], measuresShown: [1, 6]
};

/** One layer of defaults over the ones before (a value outside its range is refused with a note). */
export function overDefaults(base: BenchDefaults, raw: unknown, where: string, note: (code: string, name: string) => void): BenchDefaults {
  if (!isObject(raw)) return base;
  const out: Record<string, unknown> = { ...base };
  for (const [k, v] of Object.entries(raw)) {
    const range = DEFAULT_RANGES[k];
    if (range !== undefined) {
      if (typeof v === 'number' && Number.isFinite(v) && v >= range[0] && v <= range[1]) out[k] = v;
      else note('badDefault', `${where}: ${k}`);
    } else if (k === 'dropWhenDone') {
      /* SCREEN §7: a task done puts the tool away (false: the tool stays in the hand) */
      if (typeof v === 'boolean') out.dropWhenDone = v; else note('badDefault', `${where}: ${k}`);
    } else if (k === 'help') {
      const steps = strings(v).filter((s): s is (typeof HELP_STEPS)[number] => (HELP_STEPS as readonly string[]).includes(s));
      if (steps.length > 0) out.help = steps; else note('badDefault', `${where}: ${k}`);
    } else if (k === 'colors') {
      const c = strings(v).filter((s) => s.length <= 40);
      if (c.length > 0) out.colors = c; else note('badDefault', `${where}: ${k}`);
    } else note('unknownDefault', `${where}: ${k}`);
  }
  return out as unknown as BenchDefaults;
}

/** A series of standard values over its decades (1 m … 1 G), in order. */
export function seriesValues(base: readonly number[]): number[] {
  const steps = base.filter((v) => Number.isFinite(v) && v >= 1 && v < 10).slice(0, LIMIT.series).sort((a, b) => a - b);
  const out: number[] = [];
  for (let e = -3; e <= 9; e += 1) for (const v of steps) out.push(Number((v * 10 ** e).toPrecision(6)));
  return out;
}

/* -- reading the kits of one bench ---------------------------------------------------------------------------------------------- */

export type LayerLevel = 'world' | 'lab' | 'worksheet' | 'task';

/** A laboratory, a worksheet or a task: the kits it names or writes, the toolbox it chooses, its defaults (nearest wins). */
export interface BenchLayer {
  readonly level: LayerLevel;
  readonly name: string;
  readonly kits?: readonly unknown[];
  readonly toolbox?: unknown;
  readonly defaults?: unknown;
}

export interface ReadKitsInput {
  /** The kits of the world the bench names (names or documents), in their order: the first that has a toolbox gives it. */
  readonly kits: readonly unknown[];
  /** The world's kits by lasting name (what a kit extends or names is found here). */
  readonly lookup: KitSource;
  readonly layers?: readonly BenchLayer[];
  /** Scene worlds or scene kits on the bench (merged, `scene/kits.ts`): their kinds' options and their actions. */
  readonly scenes?: readonly unknown[];
  /** What the objects on the bench can perform: a tool with another step gets a note. */
  readonly steps?: ReadonlySet<StepName>;
  readonly lang?: string;
}

export interface ReadKits extends BenchKitSet {
  readonly options: ReadonlyMap<string, readonly string[]>;
  readonly series: ReadonlyMap<string, readonly number[]>;
  readonly keySets: ReadonlyMap<string, Readonly<Record<string, unknown>>>;
  /** The `lab` kits (whole methods) by their lasting name (`labKits.ts`). */
  readonly labs: ReadonlyMap<string, Raw>;
  /** The documents read, the farthest first (their trials: `kitTrials.ts`). */
  readonly docs: readonly Raw[];
}

interface Loaded { readonly doc: Raw; readonly named: boolean; readonly level: LayerLevel }

const EMPTY_TOOLBOX: Toolbox = { ref: '', categories: [] };

/**
 * THE KITS OF ONE BENCH, put together. Never throws: what does not fit is a note (`notes`), and the learner still gets every tool that
 * could be read.
 */
export function readBenchKits(input: ReadKitsInput): ReadKits {
  const lang = input.lang ?? kitLang();
  const notes: KitNote[] = [];
  const noteIn = (kit: string) => (code: string, name: string) => { if (notes.length < 400) notes.push({ code, kit, name }); };

  /* 1. the documents, what they need first (circles refused) */
  const loaded: Loaded[] = [];
  const byRef = new Map<string, Raw>();
  const load = (entry: unknown, named: boolean, level: LayerLevel, stack: readonly string[]): void => {
    let doc: Raw | null = null;
    if (typeof entry === 'string') {
      const name = canon(entry);
      if (name === '') return;
      if (stack.includes(name)) { noteIn(stack[stack.length - 1] ?? name)('circle', [...stack, name].join(' → ')); return; }
      if (byRef.has(name)) return;
      doc = input.lookup(entry);
      if (doc === null) { noteIn(stack[stack.length - 1] ?? '')('unknownKit', entry); return; }
    } else if (isObject(entry)) doc = entry;
    if (doc === null) return;
    const ref = canon(doc.ref ?? doc._ref);
    if (ref !== '' && byRef.has(ref)) return;
    if (stack.length >= LIMIT.chain) { noteIn(ref)('tooDeep', [...stack, ref].join(' → ')); return; }
    const here = ref === '' ? stack : [...stack, ref];
    for (const need of kitNeeds(doc)) {
      if (here.includes(need)) { noteIn(ref)('circle', [...here, need].join(' → ')); continue; }
      load(need, false, level, here);
    }
    let made = doc;
    const use = text(doc.use);
    if (use !== '' && byRef.has(canon(use))) {
      const { use: _u, params, ...own } = doc;
      made = { ...record(withParams(byRef.get(canon(use)), record(params))), ...own, basedOn: doc.basedOn ?? { kit: canon(use), version: versionText(byRef.get(canon(use))!.version) } };
      if (ref !== '') made = { ...made, ref: doc.ref ?? doc._ref };
    }
    const words = inWords(made, lang) as Raw;
    if (ref !== '') byRef.set(ref, words);
    loaded.push({ doc: words, named, level });
  };
  for (const k of input.kits) load(k, true, 'world', []);
  for (const layer of input.layers ?? []) for (const k of layer.kits ?? []) load(k, true, layer.level, []);

  /* 2. the parts, by kit and kind; layout keys refused */
  const parts: KitPart[] = [];
  for (const l of loaded) for (const p of kitParts(l.doc)) {
    /* a kind that is not the bench's belongs to an object (the parts of a scene, the categories of a text …): passed on as it is */
    if (!(BENCH_KINDS as readonly string[]).includes(p.kind)) { parts.push(p); continue; }
    const { value, refused } = withoutLayout(p.data, '', p.kind === 'lab');
    for (const k of refused) noteIn(p.ref)('layoutKey', k);
    parts.push({ ...p, data: value as Raw });
  }
  const partsOf = (ref: string, kind: string) => parts.filter((p) => p.ref === ref && p.kind === kind);
  /** A kit and what it extends, nearest first (the order names are looked for in). */
  const chainOf = (ref: string, kind: string, seen: string[] = []): string[] => {
    if (seen.includes(ref) || seen.length > LIMIT.chain) return [];
    const out = [ref];
    for (const p of partsOf(ref, kind)) for (const base of strings(p.data.extend)) out.push(...chainOf(canon(base), kind, [...seen, ref]).filter((r) => !out.includes(r)));
    return out;
  };
  /** The entries of a kind of kit with what it extends: same id changed, new added, `remove` gone. */
  const entriesOf = (ref: string, kind: string, key: string, seen: string[] = []): Raw[] => {
    if (seen.includes(ref) || seen.length > LIMIT.chain) return [];
    let out: Raw[] = [];
    for (const p of partsOf(ref, kind)) {
      for (const base of strings(p.data.extend)) for (const e of entriesOf(canon(base), kind, key, [...seen, ref])) {
        const at = out.findIndex((x) => text(x.id) === text(e.id));
        if (at < 0) out.push(e); else out[at] = e;
      }
      for (const raw of list(p.data[key]).filter(isObject)) {
        const id = text(raw.id) || text(raw.name);
        const at = out.findIndex((x) => (text(x.id) || text(x.name)) === id);
        if (raw.remove === true) { if (at >= 0) out = out.filter((_, i) => i !== at); continue; }
        if (at < 0) out.push(raw); else out[at] = { ...out[at], ...raw };
      }
    }
    return out;
  };
  const refsOf = (kind: string): string[] => [...new Set(parts.filter((p) => p.kind === kind).map((p) => p.ref))];

  /* 3. tools: tools kits, scene actions, templates over the scene kinds */
  const tools = new Map<string, ToolSpec>();
  const put = (t: ToolSpec | null) => { if (t !== null && tools.size < LIMIT.tools) tools.set(t.id, t); };
  const templates: { ref: string; raw: Raw }[] = [];
  let fromCan: { ref: string; rule: Raw[] } | null = null;
  for (const ref of refsOf('tools')) {
    for (const raw of entriesOf(ref, 'tools', 'tools')) {
      if (text(raw.for) !== '' || Array.isArray(raw.for)) { templates.push({ ref, raw }); continue; }
      put(readTool(raw, ref, noteIn(ref)));
    }
    for (const p of partsOf(ref, 'tools')) if (Array.isArray(p.data.fromCan)) fromCan = { ref, rule: p.data.fromCan.filter(isObject) };
  }
  const sceneKits: { ref: string; kinds: Raw[]; actions: Raw[]; box: Raw[]; world: boolean }[] = [
    ...parts.filter((p) => p.kind === 'scene').map((p) => ({ ref: p.ref || 'scene', kinds: list(p.data.kinds).filter(isObject), actions: list(p.data.actions).filter(isObject), box: list(p.data.parts).filter(isObject), world: false })),
    ...(input.scenes ?? []).filter(isObject).map((s) => {
      const w = inWords(s, lang) as Raw;
      return { ref: canon(w.ref) || 'scene', kinds: list(w.kinds).filter(isObject), actions: [...list(w.actions), ...list(record(w.unit).actions)].filter(isObject), box: list(w.parts).filter(isObject), world: true };
    })
  ];
  for (const s of sceneKits) for (const a of s.actions) put(actionTool(a, s.ref, noteIn(s.ref)));
  /* the values a box offers for a kind's value (`parts: [{ "kind", "prop", "values", "times" }]`): the boxes of the scene worlds on
     the bench, else those of the kits — every value times every factor, in order */
  const boxValues = (kname: string, prop: string): number[] => {
    const fits = (s: { box: Raw[] }) => s.box.filter((b) => text(b.kind) === kname && text(b.prop) === prop);
    const worlds = sceneKits.filter((s) => s.world).flatMap(fits);
    const out = new Set<number>();
    for (const b of worlds.length > 0 ? worlds : sceneKits.flatMap(fits)) {
      const times = list(b.times).filter((x): x is number => typeof x === 'number' && Number.isFinite(x));
      for (const v of list(b.values)) if (typeof v === 'number' && Number.isFinite(v)) for (const f of times.length === 0 ? [1] : times) out.add(Number((v * f).toPrecision(12)));
    }
    return [...out].sort((x, y) => x - y);
  };
  /* a template becomes one tool per kind and value: "for": "edit" — a value its `can.edit` lets one set; "for": "box" — a value the
     box offers (and `can.edit` does not), stepped through as the series `box_<kind>_<prop>` (the parameter `series`, empty for
     "edit"); "for": ["edit", "box"] both, under one name `<id>.<kind>.<prop>` (two entries of one id in a kit are one entry) */
  const editTools = new Map<string, string[]>();
  const boxSeries = new Map<string, number[]>();
  const fromTemplate = new Set<string>();
  for (const tpl of templates) {
    const fors = Array.isArray(tpl.raw.for) ? strings(tpl.raw.for) : [text(tpl.raw.for)];
    if (fors.length === 0 || fors.some((w) => w !== 'edit' && w !== 'box')) { noteIn(tpl.ref)('badTemplate', text(tpl.raw.id)); continue; }
    for (const what of [...new Set(fors)]) for (const s of sceneKits) for (const kind of s.kinds) {
      const kname = text(kind.name);
      const edit = strings(record(kind.can).edit);
      const props = what === 'edit' ? edit
        : [...new Set(sceneKits.flatMap((x) => x.box).filter((b) => text(b.kind) === kname).map((b) => text(b.prop)))].filter((p) => p !== '' && !edit.includes(p));
      for (const prop of props) {
        const values = what === 'box' ? boxValues(kname, prop) : [];
        if (what === 'box' && values.length === 0) continue;
        const series = what === 'box' ? `box_${kname}_${prop}`.replace(/\W/g, '_') : '';
        const spec = list(kind.props).filter(isObject).find((p) => text(p.name) === prop) ?? {};
        const params = {
          kind: kname, prop, label: text(spec.label) || prop, unit: text(spec.unit), series,
          min: what === 'box' ? values[0]! : typeof spec.min === 'number' ? spec.min : '', max: what === 'box' ? values[values.length - 1]! : typeof spec.max === 'number' ? spec.max : ''
        };
        const filled = record(withParams(tpl.raw, params));
        const tool = readTool({ ...filled, id: `${text(tpl.raw.id)}.${kname}.${prop}`, for: undefined }, tpl.ref, noteIn(tpl.ref));
        if (tool === null) continue;
        /* a tool the kits write out under that name wins; of the filled ones the last (a scene world's kinds, with its `limit`) */
        if (!tools.has(tool.id) || fromTemplate.has(tool.id)) { put(tool); fromTemplate.add(tool.id); }
        if (what === 'box') boxSeries.set(series, values);
        else if (!(editTools.get(kname) ?? []).includes(tool.id)) editTools.set(kname, [...(editTools.get(kname) ?? []), tool.id]);
      }
    }
  }

  const toolByName = (name: string, chain: readonly string[]): string | null => {
    const { ref, id } = splitName(name);
    if (ref !== null) {
      for (const r of [ref, ...chainOf(ref, 'tools').slice(1)]) if (tools.has(`${r}#${id}`)) return `${r}#${id}`;
      return null;
    }
    for (const r of chain) if (tools.has(`${r}#${id}`)) return `${r}#${id}`;
    const all = [...tools.keys()].filter((k) => splitName(k).id === id);
    return all.length === 0 ? null : all[all.length - 1]!;
  };

  /* 4. marks */
  const marks = new Map<string, MarkKind>();
  for (const ref of refsOf('marks')) for (const raw of entriesOf(ref, 'marks', 'marks')) {
    const id = text(raw.id);
    if (id === '') { noteIn(ref)('markNoId', ''); continue; }
    const look = record(raw.look);
    const chain = [ref, ...chainOf(ref, 'marks').slice(1), ...refsOf('tools')];
    const options = strings(raw.options).map((o) => { const hit = toolByName(o, chain); if (hit === null) noteIn(ref)('unknownTool', `${id}: ${o}`); return hit ?? o; });
    const fields = list(raw.fields).filter(isObject).flatMap((f): MarkField[] => {
      const name = text(f.name);
      if (name === '') return [];
      const choose = Array.isArray(f.choose) ? f.choose.flatMap((c) => { const r = record(c); const cid = typeof c === 'string' ? c : text(r.id); return cid === '' ? [] : [{ id: cid, label: text(r.label) || cid }]; }) : undefined;
      return [{ name, label: text(f.label) || name, ...(choose === undefined ? {} : { choose }), ...(f.text === true ? { text: true } : {}) }];
    });
    /* a kit that extends another and writes a mark of the same id changes THAT mark: it keeps the farthest lasting name (nearest wins) */
    const key = [...chainOf(ref, 'marks').slice(1)].reverse().map((r) => `${r}#${id}`).find((k) => marks.has(k)) ?? `${ref}#${id}`;
    marks.set(key, {
      ref: key, id, label: text(raw.label) || id, takes: strings(raw.takes),
      look: { fill: look.fill !== false, line: look.line === true, frame: look.frame === true, badge: look.badge === 'none' ? 'none' : 'letter', strike: look.strike === true },
      named: raw.named === 'author' ? 'author' : 'learner', overlap: raw.overlap !== false,
      max: typeof raw.max === 'number' && raw.max >= 1 ? Math.min(24, Math.round(raw.max)) : 12, fields, options
    });
  }
  const markByName = (name: string, chain: readonly string[]): string | null => {
    const { ref, id } = splitName(name);
    if (ref !== null) return marks.has(`${ref}#${id}`) ? `${ref}#${id}` : null;
    for (const r of chain) if (marks.has(`${r}#${id}`)) return `${r}#${id}`;
    const all = [...marks.keys()].filter((k) => splitName(k).id === id);
    return all.length === 0 ? null : all[all.length - 1]!;
  };

  /* 5. options of kinds of parts, link kinds of texts */
  const options = new Map<string, string[]>();
  for (const s of sceneKits) for (const kind of s.kinds) {
    const kname = text(kind.name);
    if (kname === '' || options.has(kname)) continue;
    const chain = [s.ref, ...refsOf('tools')];
    if (Array.isArray(kind.options)) {
      options.set(kname, strings(kind.options).map((o) => { const hit = toolByName(o, chain); if (hit === null) noteIn(s.ref)('unknownTool', `${kname}: ${o}`); return hit ?? o; }));
      continue;
    }
    if (fromCan === null) continue;
    const can = record(kind.can);
    const isLink = isObject(kind.link);
    /* a kind that can be damaged: one of its states says `damage` (a burnt resistor is renewed) */
    const damage = [...list(kind.states), ...list(record(kind.scene).states)].some((x) => isObject(x) && x.damage === true);
    const out: string[] = [];
    for (const rule of fromCan.rule) {
      if (typeof rule.link === 'boolean' && rule.link !== isLink) continue;
      if (typeof rule.damage === 'boolean' && rule.damage !== damage) continue;
      if (rule.actions === true) { for (const a of s.actions) if (strings(a.on).includes(kname)) { const hit = toolByName(`${s.ref}#${text(a.name)}`, chain); if (hit !== null) out.push(hit); } continue; }
      const c = text(rule.can);
      if (c === 'edit') { out.push(...(editTools.get(kname) ?? [])); continue; }
      if (c !== '' && can[c] !== true) continue;
      const hit = toolByName(text(rule.tool), [fromCan.ref, ...chain]);
      if (hit === null) noteIn(fromCan.ref)('unknownTool', text(rule.tool)); else out.push(hit);
    }
    options.set(kname, [...new Set(out)]);
  }
  for (const p of parts.filter((x) => Array.isArray(x.data.linkKinds))) for (const lk of list(p.data.linkKinds).filter(isObject)) {
    const id = text(lk.id);
    if (id === '' || !Array.isArray(lk.options) || options.has(id)) continue;
    options.set(id, strings(lk.options).map((o) => toolByName(o, [p.ref, ...refsOf('tools')]) ?? o));
  }

  /* 6. the toolbox: chosen by the laboratory or worksheet (nearest); else the first named kit that has one */
  let chosen: unknown = null;
  let chosenAt = '';
  for (const layer of input.layers ?? []) {
    if (layer.toolbox === undefined) continue;
    if (layer.level === 'task') { noteIn(layer.name)('taskToolbox', layer.name); continue; }
    chosen = layer.toolbox; chosenAt = layer.name;
  }
  const boxes = refsOf('toolbox');
  let boxRef = '';
  if (typeof chosen === 'string') { boxRef = canon(chosen); if (!boxes.includes(boxRef)) { noteIn(chosenAt)('unknownToolbox', chosen); boxRef = ''; } }
  if (boxRef === '' && !isObject(chosen)) {
    const named = loaded.filter((l) => l.named).map((l) => canon(l.doc.ref ?? l.doc._ref));
    boxRef = named.find((r) => boxes.includes(r)) ?? boxes[boxes.length - 1] ?? '';
  }
  const resolver: Resolver = { tool: toolByName, mark: markByName };
  let toolbox: Toolbox = EMPTY_TOOLBOX;
  const readBox = (ref: string, inline: Raw | null): Toolbox => {
    const chain = inline !== null ? [...strings(inline.extend).map(canon).flatMap((r) => chainOf(r, 'toolbox'))] : chainOf(ref, 'toolbox');
    const toolChain = [ref, ...chain, ...refsOf('tools')].filter((r, i, a) => r !== '' && a.indexOf(r) === i);
    const markChain = [ref, ...chain, ...refsOf('marks')].filter((r, i, a) => r !== '' && a.indexOf(r) === i);
    let cats: Raw[] = [];
    const layersOf = (r: string, seen: string[]): Raw[] => (seen.includes(r) ? [] : partsOf(r, 'toolbox').map((p) => p.data));
    /* 2026-12-23 — `tools` is another word for `nodes`: one word on both sides, so that an extension's own list replaces the original's */
    const asNodes = (c: Raw): Raw => (c.nodes !== undefined || c.tools === undefined ? c : Object.fromEntries([...Object.entries(c).filter(([k]) => k !== 'tools'), ['nodes', c.tools]]));
    const merge = (data: Raw, seen: string[]): void => {
      for (const base of strings(data.extend)) for (const d of layersOf(canon(base), seen)) merge(d, [...seen, canon(base)]);
      for (const raw of list(data.categories).filter(isObject)) {
        const c = asNodes(raw);
        const at = cats.findIndex((x) => text(x.id) === text(c.id));
        if (c.remove === true) { if (at >= 0) cats = cats.filter((_, i) => i !== at); continue; }
        if (at < 0) cats.push(c); else cats[at] = { ...cats[at], ...c };
      }
      const order = strings(data.order);
      if (order.length > 0) cats = order.flatMap((id) => cats.filter((c) => text(c.id) === id));
    };
    if (inline !== null) {
      const { value, refused } = withoutLayout(inWords(inline, lang));
      for (const k of refused) noteIn(chosenAt)('layoutKey', k);
      merge(value as Raw, []);
    } else for (const d of layersOf(ref, [])) merge(d, [ref]);
    if (cats.length > LIMIT.categories) noteIn(ref || chosenAt)('sixCategories', cats.slice(LIMIT.categories).map((c) => text(c.id)).join(', '));
    const kit = ref || chosenAt;
    const categories: ToolCategory[] = cats.slice(0, LIMIT.categories).map((c, i) => {
      const id = text(c.id) || `c${i + 1}`;
      return {
        id, label: text(c.label) || id, icon: text(c.icon) || 'tool', ...(text(c.from) === '' ? {} : { from: text(c.from) }),
        nodes: readNodes(list(c.nodes ?? c.tools), 0, [...toolChain, ...markChain.filter((m) => !toolChain.includes(m))], kit, {
          tool: (n) => resolver.tool(n, toolChain), mark: (n) => resolver.mark(n, markChain)
        }, noteIn(kit))
      };
    });
    return { ref: kit, categories };
  };
  if (isObject(chosen)) toolbox = readBox('', chosen);
  else if (boxRef !== '') toolbox = readBox(boxRef, null);
  else noteIn('')('noToolbox', '');

  /* 7. a step no object on this bench can perform (only for tools one can reach) */
  if (input.steps !== undefined) {
    const reach = new Set<string>();
    const walk = (nodes: readonly ToolNode[]) => { for (const n of nodes) { if ('tool' in n) reach.add(n.tool); if ('nodes' in n) walk(n.nodes); } };
    for (const c of toolbox.categories) walk(c.nodes);
    for (const m of marks.values()) for (const o of m.options) reach.add(o);
    for (const o of options.values()) for (const x of o) reach.add(x);
    for (const name of reach) {
      const tool = tools.get(name);
      if (tool === undefined) continue;
      for (const s of tool.do) { const step = stepName(s); if (OBJECT_STEPS.has(step) && !input.steps.has(step)) noteIn(tool.kit)('stepNotPerformed', `${name}: ${step}`); }
    }
  }

  /* 8. checks, statements, key sets, labs: by their lasting names */
  const named = (kind: BenchKind, key: string): Map<string, Raw> => {
    const out = new Map<string, Raw>();
    for (const ref of refsOf(kind)) for (const raw of entriesOf(ref, kind, key)) { const id = text(raw.id) || text(raw.name); if (id !== '') out.set(`${ref}#${id}`, raw); else noteIn(ref)('noId', kind); }
    return out;
  };
  const checks = named('checks', 'checks');
  const statements = named('program', 'statements');
  const whole = (kind: BenchKind): Map<string, Raw> => new Map(refsOf(kind).map((ref) => [ref, Object.assign({}, ...partsOf(ref, kind).map((p) => p.data)) as Raw]));
  const keySets = whole('calculator');
  const labs = whole('lab');

  /* 9. defaults: the original's numbers where nothing in the world says one, then the kits (farthest first), then the layers */
  let defaults = originalDefaults();
  let any = false;
  for (const l of loaded) if (isObject(l.doc.defaults) && l.level === 'world') { defaults = overDefaults(defaults, l.doc.defaults, canon(l.doc.ref ?? l.doc._ref), noteIn(canon(l.doc.ref))); any = true; }
  if (!any) noteIn('')('noDefaults', '');
  for (const l of loaded) if (isObject(l.doc.defaults) && l.level !== 'world') defaults = overDefaults(defaults, l.doc.defaults, canon(l.doc.ref ?? l.doc._ref), noteIn(canon(l.doc.ref)));
  for (const layer of input.layers ?? []) defaults = overDefaults(defaults, layer.defaults, layer.name, noteIn(layer.name));

  /* 10. series (nearest wins) */
  const series = new Map<string, number[]>();
  for (const l of loaded) for (const [name, v] of Object.entries(record(l.doc.series))) {
    const values = list(v).filter((x): x is number => typeof x === 'number');
    if (/^[A-Za-z_]\w*$/.test(name) && values.length > 0) series.set(name, seriesValues(values)); else noteIn(canon(l.doc.ref))('badSeries', name);
  }
  /* the values of the boxes, for the tools filled from a "box" template (a series of the same name in a kit wins) */
  for (const [name, values] of boxSeries) if (!series.has(name)) series.set(name, values);

  return { toolbox, tools, marks, defaults, checks, statements, notes, options, series, keySets, labs, docs: loaded.map((l) => l.doc) };
}

/** The options of a thing: of its kind (scene kinds, link kinds), else of its kind of mark. */
export function kindOptions(set: Pick<ReadKits, 'options' | 'marks'>, kind: string): readonly string[] {
  return set.options.get(kind) ?? findNamed(set.marks, kind)?.options ?? [];
}
