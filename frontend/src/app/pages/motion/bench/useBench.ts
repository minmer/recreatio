/**
 * 2026-12-22 — THE BENCH, AS A CONTROLLER (order §5, §6, §8, §9.1; ledger F1, T4–T10, S1–S3): ONE bench stands, the tasks are laid on
 * it. A change of task changes nothing here — groups, marks, links, positions, the hand and the zoom stay; only `clear()` (a task with
 * `"fresh": true`) empties it.
 *
 *   objects     the things on the bench (a text, a circuit, a program): 1–2 shown, the rest on the shelf
 *   kits        the toolbox, the tools, the marks and the defaults (`BenchKitSet`, read by package KITS)
 *   hand        the tool in the hand (`hand.ts`); the last tool per category and "recently used" are kept per device
 *   groups      the REGISTRY (name, colour, letter): the bench's, not one object's; members stay inside the objects
 *   selection   thing first: the touched things; their properties and options (`object.properties`, `object.options`)
 *   undo        ONE stack for everything: before every tool run (and every direct change, every change of the registry) the
 *               snapshots of all objects and the registry are taken; the run is ONE entry
 *   view        "Only this one", what Find found, the zoom of each object, the layers — never stored, never undone
 *
 * The bench knows no object, no subject and no tool: tools come from kits and are run by the runner (package KITS, `toolRun.ts`); the
 * steps of the bench itself (`open`, `take`, `check`, `calculate`, `show`, `say`) are done here or handed to the one who built it.
 *
 * 2026-12-23 (WB-FRAME-27) — NOTHING THE LEARNER BUILT IS LOST. A state handed in later for the same bench (the host's, read after the
 * first picture; a younger one from another device) is laid on when nothing was changed here since; after a change here the younger
 * of the two by its stamp stays and the other is ONE step of undo away, and the learner is told. Its own state coming back is no news.
 * Another sign is another bench: the work on the objects, the registry, the tasks done and undo all go. An object that comes later
 * gets its stored snapshot; objects not on the bench now keep theirs when it is written; a snapshot this version cannot open stays
 * as it was stored (and that object is not changed here); no more is written than a store reads (`benchLimits.ts`). Every state
 * carries a stamp younger than the one it stands on. `clear()` asks first when there is work, and is one step of undo.
 */

import { useCallback, useEffect, useMemo, useReducer, useRef } from 'react';

import { useT } from '../../../core/i18n';
import { ask } from '../../../ui/dialogs';
import type { KitFunction, Val } from '../expr';
import { BENCH_LIMITS } from './benchLimits';
import type {
  Address, Ask, BenchGroup, BenchGroupsApi, BenchKitSet, BenchMember, BenchObject, BenchStateV2, BenchSteps, BenchView, Step, ToolContext, ToolOutcome, ToolSpec
} from './benchTypes';
import { EMPTY_HAND, escapeLevel, handMemory, handReducer, readHandMemory, sameHeld, withMemory, type HandAction, type HandState, type Held, type Pending } from './hand';
import { askViews, runTool, toolUsable, type AskView } from './toolRun';
import type { BenchLink, VerdictWorld } from './verdict';
import { eachTool, EACH_NAME, furthestOf, takesOf, type EachKind, type TrayEntry } from './ui/trayModel';

/** Runs a tool (package KITS, `toolRun.ts`): the condition, then the steps. */
export interface BenchRunner {
  usable(tool: ToolSpec, ctx: ToolContext): { readonly ok: boolean; readonly why: string };
  run(tool: ToolSpec, ctx: ToolContext): ToolOutcome;
}

/** The one runner of kit tools. */
export const KIT_RUNNER: BenchRunner = { usable: toolUsable, run: runTool };

/** A resource of the shelf that is not an object of the bench (the one who built the bench opens it). */
export interface ShelfExtra {
  readonly id: string;
  readonly label: string;
  readonly icon?: string;
}

/** The tasks as far as the bench needs them: their order (for `from`), the present one, the done ones. */
export interface BenchTasks {
  readonly order: readonly string[];
  readonly current: string | null;
  readonly done: readonly string[];
}

export interface UseBenchOptions {
  /** Every object of the bench (shown and on the shelf). */
  readonly objects: readonly BenchObject[];
  /** The objects shown first (1–2; default: the first). */
  readonly shown?: readonly string[];
  readonly shelf?: readonly ShelfExtra[];
  /**
   * The kits of the bench as its WORLD has them: `benchKitsOfWorld` (worldKits.ts) for a laboratory in a world (the app's originals
   * only for one made before the workbench). Every tool runs against these — its spec from `tools`, its series through
   * `ToolContext.kits`; the frame never reads an original itself (WB-FRAME-26). Kept stable by the host (memoized).
   */
  readonly kits: BenchKitSet;
  readonly tasks?: BenchTasks;
  /** Which bench it is: a stored state is only taken over by the same sign. */
  readonly sign?: string;
  /**
   * The learner's stored state (`benchStore.tsx`): taken at the start and whenever the sign changes — and whenever another one is handed
   * in for the same sign (`useStoredBenchState` reads it again when the learner's progress changes): a younger one is laid on, its own
   * one coming back is no news (WB-FRAME-27).
   */
  readonly state?: BenchStateV2 | null;
  /** Keep the state (after every change of the learner's work): a copy, stamped younger than the state it stands on. */
  readonly onState?: (state: BenchStateV2) => void;
  /** The steps of the bench that belong to the one who built it. */
  readonly steps?: {
    readonly open?: (resource: string) => void;
    readonly take?: (what: string) => void;
    readonly check?: () => void;
    readonly calculate?: () => void;
    readonly say?: (text: string) => void;
  };
  /** The runner of tools (default: the kits' one, `toolRun.ts`). */
  readonly runner?: BenchRunner;
  /** Where this device keeps the last tool per category and "recently used" ('' — nowhere). */
  readonly memory?: string;
  /** What a place hands back after a detour (`keep()`): the hand, the panel, the view, exactly as they were. */
  readonly restore?: BenchKept | null;
}

export type BenchPanel =
  | { readonly kind: 'tray'; readonly category: string; readonly path: readonly string[] }
  | { readonly kind: 'props' }
  | { readonly kind: 'tasks' }
  | { readonly kind: 'shelf'; readonly slot: 0 | 1 }
  | { readonly kind: 'ask' }
  | { readonly kind: 'newGroup'; readonly mark: string; readonly category: string }
  | { readonly kind: 'group'; readonly id: string };

/** The view of the bench a detour hands back. */
export interface BenchKept {
  readonly hand: HandState;
  readonly shown: readonly string[];
  readonly split: number;
  readonly panel: BenchPanel | null;
  readonly selection: readonly Address[];
  readonly zoom: Readonly<Record<string, 0 | 1 | 2>>;
  readonly only: string | null;
  readonly layers: readonly string[];
}

export interface PropsView {
  /** The chip at the lower edge: „R4 · 18 kΩ". */
  readonly chip: string;
  readonly values: readonly { readonly label: string; readonly value: string }[];
  /** The options in the kit's order; `ok`/`why`: usable now. */
  readonly options: readonly { readonly name: string; readonly tool: ToolSpec; readonly ok: boolean; readonly why: string }[];
  readonly count: number;
}

/** The tool on the objects: what it is, what it is bound to (`each`: the group, the link kind, the stock item), its group. */
export interface HandOn {
  readonly tool: ToolSpec;
  readonly choices: Readonly<Record<string, string>> | null;
  readonly group: BenchGroup | null;
}

interface UndoEntry {
  readonly before: ReadonlyMap<string, string>;
  readonly after: ReadonlyMap<string, string>;
  readonly groupsBefore: readonly BenchGroup[];
  readonly groupsAfter: readonly BenchGroup[];
}

const UNDO_MAX = 100;
/** The names of the tools an object's view hands over (`onAsk`): never a kit's (a lasting name has no `ask:`), never remembered. */
const ASK_TOOL = 'ask:';
const ZOOM_START = 1;

/** What the bench knows of its stored state (WB-FRAME-27). */
interface Keeping {
  /** The stamp of the stored state the bench stands on (0: none). */
  base: number;
  /** The stamp of the newest change made here since then (`null`: none — nothing here waits to be written). */
  changed: number | null;
  /** The last stamp given here: each change is younger than the one before it and than the state it stands on. */
  last: number;
  /** id → the snapshot as stored (text) — also of objects not on the bench now, which are written with it again. */
  stored: Map<string, string>;
  /** The objects whose stored snapshot this version cannot open: written as stored, and not changed here. */
  unread: Set<string>;
  /** Prints of the states written here last: one of them coming back is no news. */
  mine: string[];
  /** The state last handed in. */
  seen: BenchStateV2 | null;
  /** The objects that got their stored snapshot (or had none to get). */
  loaded: WeakSet<BenchObject>;
}

const freshKeeping = (seen: BenchStateV2 | null): Keeping => ({ base: 0, changed: null, last: 0, stored: new Map(), unread: new Set(), mine: [], seen, loaded: new WeakSet() });
const MINE_MAX = 8;

/** What a state holds, without its stamp: the snapshots by id, the registry, the tasks done. */
function printOf(texts: ReadonlyMap<string, string>, groups: readonly BenchGroup[], doneIds: readonly string[]): string {
  return JSON.stringify([
    [...texts].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)),
    groups.map((g) => [g.id, g.kind, g.name, g.color, g.letter, g.prepared === true]),
    [...doneIds].sort()
  ]);
}

export interface BenchController {
  readonly objects: ReadonlyMap<string, BenchObject>;
  readonly shown: readonly string[];
  readonly split: number;
  readonly kits: BenchKitSet;
  readonly groups: readonly BenchGroup[];
  readonly groupsApi: BenchGroupsApi;
  readonly hand: HandState;
  /** The tool in the hand as the frame draws it: its label, letter and colour (a group's), its category. */
  readonly held: { readonly held: Held; readonly tool: ToolSpec; readonly label: string; readonly letter: string; readonly color: string | null; readonly group: BenchGroup | null } | null;
  /** The tool the objects draw as the hand: the one held, or the one asking for a place or a second thing (WB-FRAME-19). */
  readonly handOn: HandOn | null;
  readonly selection: readonly Address[];
  readonly panel: BenchPanel | null;
  readonly message: { readonly text: string; readonly n: number } | null;
  readonly canUndo: boolean;
  readonly canRedo: boolean;
  readonly running: ReadonlySet<string>;
  readonly furthest: number;
  readonly tasks: BenchTasks;
  readonly shelf: readonly ShelfExtra[];
  readonly done: readonly string[];
  /** The view one object gets. */
  viewOf(object: string): BenchView;
  readonly only: string | null;
  readonly found: readonly Address[];
  readonly foundAt: number;
  readonly layers: readonly string[];
  /** The pending ask, as the AskRow draws it. */
  readonly asking: { readonly tool: ToolSpec; readonly ask: Ask; readonly index: number; readonly of: number; readonly view: AskView | null } | null;
  readonly waitingSecond: boolean;
  props(): PropsView | null;
  /* actions */
  tapCategory(id: string): void;
  openPanel(panel: BenchPanel | null): void;
  back(): void;
  /** Take an entry of the tray; `fromHigh`: it came from a high tray, which closes when a tool goes into the hand (T2). */
  takeEntry(entry: TrayEntry, fromHigh?: boolean): void;
  usableEntry(entry: TrayEntry): { readonly ok: boolean; readonly why: string };
  runOption(name: string): void;
  answer(value: string | number | boolean | readonly Address[]): void;
  newGroup(mark: string, name: string, category: string): BenchGroup | null;
  /** Rename, recolour or remove groups: ONE entry of undo (the marks of a removed group go with it). */
  changeGroups(fn: (api: BenchGroupsApi) => void): void;
  onApply(at: Address): void;
  onSelect(at: Address | null, add?: boolean): void;
  onSecond(at: Address): void;
  onFollow(at: Address): void;
  onDirect(change: () => boolean): void;
  /** A choice the object's view offers on one of its things: asked in the ask row, run by the runner, ONE entry of undo (WB-FRAME-11). */
  onAsk(at: Address, tool: ToolSpec): void;
  swap(): void;
  drop(): void;
  escape(): boolean;
  undo(): void;
  redo(): void;
  zoom(object: string, by: -1 | 1): void;
  setZoom(object: string, level: 0 | 1 | 2): void;
  lay(id: string, slot?: 0 | 1): void;
  closeSecond(): void;
  setSplit(share: number): void;
  toggleRun(object: string): void;
  clearView(): void;
  stepFound(by: -1 | 1): void;
  setDone(ids: readonly string[]): void;
  /** Empty the bench (a task with `"fresh": true`): asks first when there is work; ONE step of undo. `false`: the learner said no. */
  clear(): Promise<boolean>;
  say(text: string): void;
  keep(): BenchKept;
}

const groupsEqual = (a: readonly BenchGroup[], b: readonly BenchGroup[]): boolean => JSON.stringify(a) === JSON.stringify(b);

/** A letter for a new group: the first letter of its name that is free, else the first free one of the alphabet. */
export function proposeLetter(name: string, used: ReadonlySet<string>): string {
  const letters = [...name.normalize('NFC')].filter((c) => /\p{L}/u.test(c)).map((c) => c.toLocaleUpperCase());
  for (const c of letters) if (!used.has(c)) return c;
  for (let i = 0; i < 26; i += 1) { const c = String.fromCharCode(65 + i); if (!used.has(c)) return c; }
  return letters[0] ?? '?';
}

/** A colour for a new group: the first of the kit's colours no group has, else in turn. */
export function proposeColor(colors: readonly string[], used: readonly string[]): string {
  const free = colors.find((c) => !used.includes(c));
  return free ?? colors[used.length % Math.max(1, colors.length)] ?? 'currentColor';
}

/* -- the bench as a verdict reads it (WB-FRAME-24) ---------------------------------------------------------------------------------- */

const readAll = <T>(objects: Iterable<BenchObject>, read: (x: BenchObject) => readonly T[]): T[] =>
  [...objects].flatMap((x) => { try { return [...read(x)]; } catch { return []; } });

/** The bench part of an answer (`readBenchGiven` of `sceneTask.ts`): the registry, every object's members, the links. The host adds
 *  the calculator's strip (`strip`). */
export function benchGiven(bench: Pick<BenchController, 'objects' | 'groups'>): { readonly groups: readonly BenchGroup[]; readonly members: readonly BenchMember[]; readonly links: readonly BenchLink[] } {
  const all = [...bench.objects.values()];
  return { groups: bench.groups, members: readAll(all, (x) => x.members()), links: readAll(all, (x) => x.links?.() ?? []) };
}

/**
 * THE BENCH AS A VERDICT READS IT (`verdict.ts` `VerdictWorld`): the registry, every object's members and links, the names and functions
 * of all objects merged (the first object's name wins), and the objects' snapshots as what else belongs to the state (its sign). The
 * host adds what belongs to the task: `calc`/`recalc` (the calculator's strip), `measured` (`measuredBy`, made when the task's lines
 * were set) and `ownRuns` (objects that judge their own run, after `setGoals(ownGoalsOf(lines))` and `settled()`).
 */
export function benchWorld(bench: Pick<BenchController, 'objects' | 'groups'>): Pick<VerdictWorld, 'groups' | 'members' | 'links' | 'names' | 'functions' | 'extra'> {
  const all = [...bench.objects.values()];
  const given = benchGiven(bench);
  const names: Record<string, Val> = {};
  const functions = new Map<string, KitFunction>();
  for (const x of all) {
    let env: ReturnType<BenchObject['env']> | null = null;
    try { env = x.env({ groups: bench.groups, members: given.members }); } catch { env = null; }
    if (env === null) continue;
    for (const [k, v] of Object.entries(env.names)) if (!(k in names)) names[k] = v as Val;
    for (const [k, fn] of env.functions) if (!functions.has(k)) functions.set(k, fn as KitFunction);
  }
  const extra = JSON.stringify(all.map((x) => { try { return [x.id, x.snapshot() ?? null]; } catch { return [x.id, null]; } }));
  return { ...given, names, functions, extra };
}

export function useBench(o: UseBenchOptions): BenchController {
  const t = useT();
  const [, bump] = useReducer((x: number) => x + 1, 0);
  const runner = o.runner ?? KIT_RUNNER;
  const opts = useRef(o);
  opts.current = o;
  const objects = useMemo(() => new Map(o.objects.map((x) => [x.id, x] as const)), [o.objects]);
  const objectsRef = useRef(objects);
  objectsRef.current = objects;
  /* the kits' tools, and those an object reads from its own data (a scene's values and actions) that the kits do not name (WB-FRAME-16) */
  const kits = useMemo<BenchKitSet>(() => {
    const extra = new Map<string, ToolSpec>();
    for (const x of o.objects) {
      let list: readonly ToolSpec[] = [];
      try { list = x.tools?.() ?? []; } catch { list = []; }
      for (const tool of list) if (!o.kits.tools.has(tool.id) && !extra.has(tool.id)) extra.set(tool.id, tool);
    }
    return extra.size === 0 ? o.kits : { ...o.kits, tools: new Map([...o.kits.tools, ...extra]) };
  }, [o.kits, o.objects]);
  const kitsRef = useRef(kits);
  kitsRef.current = kits;

  /* -- the state (refs: handlers read it at once; `bump` draws it) -- */
  const restore = o.restore ?? null;
  const hand = useRef<HandState>(restore?.hand ?? EMPTY_HAND);
  const shown = useRef<readonly string[]>(restore?.shown ?? (o.shown !== undefined && o.shown.length > 0 ? o.shown.slice(0, 2) : o.objects.slice(0, 1).map((x) => x.id)));
  const split = useRef(restore?.split ?? 0.5);
  const panel = useRef<BenchPanel | null>(restore?.panel ?? null);
  const panelBefore = useRef<BenchPanel | null>(null);
  const selection = useRef<readonly Address[]>(restore?.selection ?? []);
  const zoomOf = useRef<Record<string, 0 | 1 | 2>>({ ...(restore?.zoom ?? {}) });
  const only = useRef<string | null>(restore?.only ?? null);
  const layers = useRef<readonly string[]>(restore?.layers ?? []);
  const found = useRef<readonly Address[]>([]);
  const foundAt = useRef(0);
  const message = useRef<{ text: string; n: number } | null>(null);
  /** The message that asks for the second thing (its number): taken back once nothing waits for it. */
  const waitSaid = useRef<number | null>(null);
  const registry = useRef<readonly BenchGroup[]>([]);
  const actionGroups = useRef<readonly BenchGroup[] | null>(null);
  const past = useRef<UndoEntry[]>([]);
  const future = useRef<UndoEntry[]>([]);
  const running = useRef<Set<string>>(new Set());
  const done = useRef<readonly string[]>([]);
  /* as written, per object: a new one with the id of an old one has its own (WB-FRAME-27) */
  const initial = useRef(new WeakMap<BenchObject, string>());
  const keeping = useRef<Keeping>(freshKeeping(null));
  const adhoc = useRef<Map<string, ToolSpec>>(new Map());

  const dispatch = useCallback((a: HandAction) => { hand.current = handReducer(hand.current, a); }, []);

  /* -- per device: the last tool per category and "recently used" -- */
  const memoryKey = o.memory ?? '';
  useEffect(() => {
    if (memoryKey === '' || restore !== null) return;
    try { hand.current = withMemory(hand.current, readHandMemory(JSON.parse(localStorage.getItem(`bn-hand:${memoryKey}`) ?? 'null'))); bump(); } catch { /* none */ }
  }, [memoryKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const remember = useCallback(() => {
    if (memoryKey === '') return;
    try { localStorage.setItem(`bn-hand:${memoryKey}`, JSON.stringify(handMemory(hand.current))); } catch { /* only for now */ }
  }, [memoryKey]);

  /* -- the objects as written (for `clear`), then the learner's state -- */
  const snap = (x: BenchObject): string => { try { return JSON.stringify(x.snapshot() ?? null); } catch { return 'null'; } };
  const loadInto = (x: BenchObject, text: string): void => { try { x.load(JSON.parse(text)); } catch { /* a broken snapshot stays out */ } };
  /* taken when an object is first seen, before anything is laid on it */
  for (const x of o.objects) if (!initial.current.has(x)) initial.current.set(x, snap(x));
  const sign = o.sign ?? '';
  const loaded = useRef<string | null>(null);
  /* the groups the author prepared in an object's own kit (a text kit's categories) stand in the registry from the start (no undo) */
  const withPrepared = (list: readonly BenchGroup[]): readonly BenchGroup[] => {
    const have = new Set(list.map((g) => g.id));
    const add: BenchGroup[] = [];
    for (const x of objectsRef.current.values()) {
      let mine: readonly BenchGroup[] = [];
      try { mine = x.prepared?.() ?? []; } catch { mine = []; }
      for (const g of mine) if (!have.has(g.id)) { have.add(g.id); add.push({ ...g, prepared: true }); }
    }
    return add.length === 0 ? list : [...list, ...add].slice(0, BENCH_LIMITS.groups);
  };
  const seedPrepared = (): boolean => {
    const next = withPrepared(registry.current);
    if (next === registry.current) return false;
    registry.current = next;
    return true;
  };
  /* the learner's state: another sign is another bench; for the same sign a state handed in later (WB-FRAME-27) */
  useEffect(() => {
    const s = o.state ?? null;
    if (loaded.current !== sign) {
      const first = loaded.current === null;
      loaded.current = sign;
      takeFresh(s, first);
      bump();
      return;
    }
    if (s === null || s === keeping.current.seen) return;
    arrive(s);
    bump();
  }, [sign, o.state]); // eslint-disable-line react-hooks/exhaustive-deps

  /* objects change by themselves (a running scene): draw again; an object that comes later gets its stored snapshot */
  useEffect(() => {
    const offs = o.objects.map((x) => x.subscribe(() => bump()));
    if (loaded.current !== null) {
      const late = loadLate();
      if (seedPrepared() || late) bump();
    }
    return () => { for (const off of offs) off(); };
  }, [o.objects]); // eslint-disable-line react-hooks/exhaustive-deps
  /* 2026-12-23 (PROGRAM, WB-PROGRAM-13) — each object hears which others lie beside it (a program drives a scene there); `[]`: let go */
  useEffect(() => {
    for (const x of o.objects) { try { x.beside?.(o.objects.filter((y) => y !== x)); } catch { /* not this one */ } }
    return () => { for (const x of o.objects) { try { x.beside?.([]); } catch { /* gone */ } } };
  }, [o.objects]);
  /* shown objects that are gone: out */
  const shownNow = shown.current.filter((id) => objects.has(id));
  if (shownNow.length !== shown.current.length) shown.current = shownNow.length > 0 ? shownNow : o.objects.slice(0, 1).map((x) => x.id);

  /* -- writing (WB-FRAME-27) -- */
  /** A stamp for a change made here: now — and younger than the state the bench stands on and than the change before (a clock behind). */
  const stamp = (): number => {
    const k = keeping.current;
    k.last = Math.max(Date.now(), k.base + 1, k.last + 1);
    return k.last;
  };
  /**
   * The bench as it is written: the objects on it first — one this version cannot open, or whose snapshot fails, as it was stored —
   * then what is kept of objects that are not on it now; never more than a store reads (`BENCH_LIMITS`).
   */
  const gather = (): Map<string, string> => {
    const k = keeping.current;
    const texts = new Map<string, string>();
    for (const [id, x] of objectsRef.current) {
      if (texts.size >= BENCH_LIMITS.objects) break;
      if (id.length > BENCH_LIMITS.id) continue;
      let text: string | null = k.stored.get(id) ?? null;
      if (!k.unread.has(id)) { try { text = JSON.stringify(x.snapshot() ?? null); } catch { /* the stored one stays */ } }
      if (text !== null) texts.set(id, text);
    }
    for (const [id, text] of k.stored) {
      if (texts.size >= BENCH_LIMITS.objects) break;
      if (!objectsRef.current.has(id) && id.length <= BENCH_LIMITS.id && text !== 'null') texts.set(id, text);
    }
    return texts;
  };
  const groupsOut = (): readonly BenchGroup[] => registry.current.slice(0, BENCH_LIMITS.groups);
  const doneOut = (): readonly string[] => done.current.filter((id) => id.length <= BENCH_LIMITS.id).slice(0, BENCH_LIMITS.done);
  const printNow = (): string => printOf(gather(), groupsOut(), doneOut());

  const save = useCallback(() => {
    const k = keeping.current;
    const texts = gather();
    const groups = groupsOut();
    const doneIds = doneOut();
    k.stored = texts;
    k.changed = stamp();
    k.mine = [...k.mine, printOf(texts, groups, doneIds)].slice(-MINE_MAX);
    const put = opts.current.onState;
    if (put === undefined) return;
    /* a copy: what is handed on never changes with the objects afterwards */
    const objects: Record<string, unknown> = {};
    for (const [id, text] of texts) objects[id] = JSON.parse(text) as unknown;
    put({ v: 2, sign: opts.current.sign ?? '', at: k.changed, objects, groups, ...(doneIds.length === 0 ? {} : { done: doneIds }) });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const say = useCallback((text: string) => {
    if (text === '') return;
    message.current = { text, n: (message.current?.n ?? 0) + 1 };
    opts.current.steps?.say?.(text);
    bump();
  }, []);

  /* -- the registry of groups -- */
  const groupsApi = useMemo<BenchGroupsApi>(() => ({
    list: () => registry.current,
    add: (kind, name) => {
      const d = kitsRef.current.defaults;
      if (registry.current.length >= d.groupsMax) throw new Error(t('bench.why.groupsFull', { max: d.groupsMax }));
      const used = new Set(registry.current.map((g) => g.letter));
      let n = registry.current.length + 1;
      while (registry.current.some((g) => g.id === `g${n}`)) n += 1;
      const g: BenchGroup = { id: `g${n}`, kind, name: name.trim().slice(0, 60) || t('bench.groups.unnamed', { n }), color: proposeColor(d.colors, registry.current.map((x) => x.color)), letter: proposeLetter(name, used) };
      registry.current = [...registry.current, g];
      return g;
    },
    rename: (id, name) => { registry.current = registry.current.map((g) => (g.id === id && name.trim() !== '' ? { ...g, name: name.trim().slice(0, 60) } : g)); },
    recolor: (id, color, letter) => { registry.current = registry.current.map((g) => (g.id === id ? { ...g, color, ...(letter === undefined || letter.trim() === '' ? {} : { letter: letter.trim().slice(0, 2).toLocaleUpperCase() }) } : g)); },
    remove: (id) => {
      /* its marks go with it, in every object that can remove (one entry of undo with the registry) — each address says the group, so
       *  that only the mark goes, never the thing it is on (a part of a scene, a line of a program: WB-FRAME-23) */
      for (const x of objectsRef.current.values()) {
        const mine = x.members().filter((m) => m.group === id).map((m): Address => ({ object: m.at.object, at: { ...m.at.at, group: id } }));
        if (mine.length > 0 && x.steps.has('remove')) x.perform({ remove: 'a' }, { a: mine });
      }
      registry.current = registry.current.filter((g) => g.id !== id);
      dispatch({ type: 'forget', gone: (h) => h.bound !== null && h.bound[EACH_NAME.groups] === id });
      if (only.current === id) only.current = null;
    }
  }), [t, dispatch]);

  /* -- undo: snapshots of everything before; one entry per action -- */
  const snapshotAll = (): Map<string, string> => new Map([...objectsRef.current].map(([id, x]) => [id, snap(x)]));
  const record = (before: Map<string, string>, groupsBefore: readonly BenchGroup[]): boolean => {
    const after = snapshotAll();
    const b = new Map<string, string>();
    const a = new Map<string, string>();
    for (const [id, text] of after) if (before.get(id) !== text) { b.set(id, before.get(id) ?? 'null'); a.set(id, text); }
    if (b.size === 0 && groupsEqual(groupsBefore, registry.current)) return false;
    past.current = [...past.current, { before: b, after: a, groupsBefore, groupsAfter: registry.current }].slice(-UNDO_MAX);
    future.current = [];
    return true;
  };
  /* `stepping`: a step of undo or redo — an object whose stored work this version cannot open stays as it is (that work is kept as
   *  stored); taking back what was just done takes back everything */
  const apply = (states: ReadonlyMap<string, string>, groups: readonly BenchGroup[], stepping = false) => {
    for (const [id, text] of states) { const x = objectsRef.current.get(id); if (x !== undefined && !(stepping && keeping.current.unread.has(id))) loadInto(x, text); }
    registry.current = groups;
    const known = new Set(groups.map((g) => g.id));
    dispatch({ type: 'forget', gone: (h) => h.bound !== null && h.bound[EACH_NAME.groups] !== undefined && !known.has(h.bound[EACH_NAME.groups]!) });
    if (only.current !== null && !known.has(only.current)) only.current = null;
  };
  const undo = useCallback(() => {
    const e = past.current[past.current.length - 1];
    if (e === undefined) return;
    past.current = past.current.slice(0, -1);
    future.current = [...future.current, e];
    apply(e.before, e.groupsBefore, true);
    dispatch({ type: 'end' });
    save(); bump();
  }, [save, dispatch]); // eslint-disable-line react-hooks/exhaustive-deps
  const redo = useCallback(() => {
    const e = future.current[future.current.length - 1];
    if (e === undefined) return;
    future.current = future.current.slice(0, -1);
    past.current = [...past.current, e];
    apply(e.after, e.groupsAfter, true);
    save(); bump();
  }, [save]); // eslint-disable-line react-hooks/exhaustive-deps

  /* -- what is kept: laid on, come later, handed in again (WB-FRAME-27) -- */
  /** Lay a stored snapshot on an object. One this version cannot open stays as it was stored, the object as written — the learner hears it once. */
  const takeInto = (x: BenchObject, text: string): boolean => {
    const k = keeping.current;
    try {
      x.load(JSON.parse(text));
      k.unread.delete(x.id);
      return true;
    } catch {
      const was = initial.current.get(x);
      if (was !== undefined) loadInto(x, was);
      if (!k.unread.has(x.id)) say(t('bench.keep.unread', { name: x.name }));
      k.unread.add(x.id);
      return false;
    }
  };
  /** An object gets its stored snapshot once — one that comes later too (a new instance, one laid on later, an id that came with its source). */
  const loadStored = (x: BenchObject): boolean => {
    const k = keeping.current;
    if (k.loaded.has(x)) return false;
    k.loaded.add(x);
    const text = k.stored.get(x.id);
    return text !== undefined && text !== 'null' && takeInto(x, text);
  };
  const loadLate = (): boolean => {
    let any = false;
    for (const x of objectsRef.current.values()) if (loadStored(x)) any = true;
    return any;
  };
  /** An object whose stored work this version cannot open, changed by what was just done (it is not changed here). */
  const unreadTouched = (before: ReadonlyMap<string, string>): BenchObject | null => {
    for (const id of keeping.current.unread) {
      const x = objectsRef.current.get(id);
      if (x !== undefined && before.has(id) && before.get(id) !== snap(x)) return x;
    }
    return null;
  };
  /**
   * Another bench (another sign): what belonged to the one before goes — the work on the objects, the registry, the tasks done, undo —
   * and this one's stored state is laid on. The view stays, but nothing that pointed into the work before. At the start nothing goes
   * (a detour hands the view back, `restore`).
   */
  const takeFresh = (s: BenchStateV2 | null, first: boolean) => {
    keeping.current = freshKeeping(s);
    const k = keeping.current;
    if (!first) {
      for (const x of objectsRef.current.values()) { const was = initial.current.get(x); if (was !== undefined && snap(x) !== was) loadInto(x, was); }
      past.current = []; future.current = []; actionGroups.current = null;
      selection.current = []; found.current = []; foundAt.current = 0; only.current = null;
      if (hand.current.pending !== null) { dispatch({ type: 'end' }); backToPanel(); }
      dispatch({ type: 'forget', gone: (h) => h.bound !== null && h.bound[EACH_NAME.groups] !== undefined });
      if (panel.current?.kind === 'props' || panel.current?.kind === 'group' || panel.current?.kind === 'newGroup') panel.current = null;
    }
    registry.current = [];
    done.current = [];
    if (s !== null && s.v === 2 && s.sign === sign) {
      for (const [id, shot] of Object.entries(s.objects)) if (id.length <= BENCH_LIMITS.id && shot !== null && shot !== undefined) k.stored.set(id, JSON.stringify(shot));
      registry.current = s.groups.slice(0, BENCH_LIMITS.groups);
      done.current = [...new Set(s.done ?? [])];
      k.base = s.at;
    }
    loadLate();
    seedPrepared();
  };
  /**
   * A state handed in later for this bench: the same as the bench, or one it wrote itself, is no news; one not younger than what the
   * bench stands on is not either. A younger one is laid on when nothing was changed here since; after a change here the younger of the
   * two by its stamp stays, and the other is ONE step of undo away (the learner is told). The tasks done stay done either way.
   */
  const arrive = (s: BenchStateV2) => {
    const k = keeping.current;
    k.seen = s;
    if (s.v !== 2 || s.sign !== sign) return;
    loadLate();
    const theirs = new Map<string, string>();
    for (const [id, shot] of Object.entries(s.objects)) if (id.length <= BENCH_LIMITS.id) theirs.set(id, JSON.stringify(shot ?? null));
    const print = printOf(theirs, s.groups, s.done ?? []);
    if (print === printNow()) { k.base = Math.max(k.base, s.at); k.changed = null; return; }
    if (k.mine.includes(print)) { k.base = Math.max(k.base, s.at); return; }
    if (s.at <= k.base) return;
    k.base = s.at;
    const before = snapshotAll();
    const groupsBefore = registry.current;
    const theirDone = new Set(s.done ?? []);
    done.current = [...new Set([...done.current, ...theirDone])];
    const known = (id: string) => { const there = theirs.get(id); return there !== undefined && there !== 'null'; };
    if (k.changed === null || s.at > k.changed) {
      /* theirs is the younger: laid on; what was here is one step of undo (none when nothing was ever done here) */
      const waits = k.changed !== null;
      for (const [id, text] of theirs) if (text !== 'null' && !objectsRef.current.has(id)) k.stored.set(id, text);
      for (const x of objectsRef.current.values()) {
        const text = theirs.get(x.id);
        /* an object theirs knows nothing of stays as it is here */
        if (text === undefined || text === 'null') continue;
        k.stored.set(x.id, text);
        if (k.unread.has(x.id) || text !== before.get(x.id)) takeInto(x, text);
      }
      apply(new Map(), withPrepared(s.groups.slice(0, BENCH_LIMITS.groups)));
      if (hand.current.pending !== null) { dispatch({ type: 'end' }); backToPanel(); }
      selection.current = []; found.current = []; foundAt.current = 0;
      if (panel.current?.kind === 'props' || panel.current?.kind === 'group') panel.current = null;
      k.changed = null;
      if ((past.current.length > 0 || future.current.length > 0) && record(before, groupsBefore)) say(t('bench.keep.took'));
      /* written anew: a write of the older work may still wait; and what was here that theirs has not (work on an object it does not
       *  know, an object kept from before, a task done) must not be lost */
      const extra = [...objectsRef.current.values()].some((x) => !known(x.id) && snap(x) !== initial.current.get(x))
        || [...k.stored.keys()].some((id) => !objectsRef.current.has(id) && !known(id))
        || done.current.some((id) => !theirDone.has(id));
      if (waits || extra) save();
      return;
    }
    /* the work here is the younger: it stays; theirs is one step of undo away */
    for (const [id, text] of theirs) if (text !== 'null' && !objectsRef.current.has(id) && !k.stored.has(id)) k.stored.set(id, text);
    const b = new Map<string, string>();
    const a = new Map<string, string>();
    for (const [id, here] of before) {
      const there = theirs.get(id);
      if (there === undefined || there === 'null' || there === here || k.unread.has(id)) continue;
      b.set(id, there);
      a.set(id, here);
    }
    const groupsTheirs = withPrepared(s.groups.slice(0, BENCH_LIMITS.groups));
    if (b.size > 0 || !groupsEqual(groupsTheirs, registry.current)) {
      past.current = [...past.current, { before: b, after: a, groupsBefore: groupsTheirs, groupsAfter: registry.current }].slice(-UNDO_MAX);
      future.current = [];
      say(t('bench.keep.kept'));
    }
    /* written again, after theirs: the store keeps the younger as well */
    save();
  };

  /* -- the view -- */
  /* the level an object opens at is its own (a circuit: everything; a text: reading), until the learner changes it (WB-FRAME-18) */
  const zoomLevel = (id: string): 0 | 1 | 2 => zoomOf.current[id] ?? objectsRef.current.get(id)?.zoomStart ?? ZOOM_START;
  const viewOf = useCallback((id: string): BenchView => {
    const members = [...objectsRef.current.values()].flatMap((x) => x.members());
    return { groups: registry.current, members, only: only.current, found: found.current.filter((a) => a.object === id), zoom: zoomLevel(id), layers: layers.current, ghost: null };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const reveal = (at: Address) => { const x = objectsRef.current.get(at.object); try { x?.reveal(at); } catch { /* not there */ } };

  /* -- laying objects: the first stays; the second is laid beside or replaced; each keeps its place -- */
  const lay = useCallback((id: string, slot: 0 | 1 = 1) => {
    if (!objectsRef.current.has(id)) { opts.current.steps?.open?.(id); return; }
    const now = shown.current;
    if (now.includes(id)) return;
    shown.current = slot === 0 ? [id, ...now.slice(1)] : [now[0] ?? id, id];
    bump();
  }, []);

  const benchSteps = useMemo<BenchSteps>(() => ({
    open: (resource) => lay(resource, 1),
    take: (what) => opts.current.steps?.take?.(what),
    check: () => opts.current.steps?.check?.(),
    calculate: () => opts.current.steps?.calculate?.(),
    show: (step, names) => {
      const what = step.what === undefined ? undefined : names[step.what];
      if (step.show === 'only') {
        const g = typeof what === 'string' ? what : null;
        only.current = g === null || only.current === g ? null : g;
      } else if (step.show === 'all') {
        only.current = null;
        if (Array.isArray(what)) {
          found.current = (what as Address[]).filter((a) => typeof a === 'object' && a !== null && typeof a.object === 'string');
          foundAt.current = 0;
          if (found.current[0] !== undefined) reveal(found.current[0]);
        }
      } else if (step.show === 'layer') {
        if (typeof what === 'string') layers.current = layers.current.includes(what) ? layers.current.filter((l) => l !== what) : [...layers.current, what];
      } else if (step.show === 'zoom') {
        const level = typeof what === 'number' ? what : Number(what);
        const a = names.a;
        const target = Array.isArray(a) && a.length > 0 ? (a[0] as Address).object : shown.current[0];
        if (target !== undefined && Number.isFinite(level)) zoomOf.current = { ...zoomOf.current, [target]: Math.max(0, Math.min(2, Math.round(level))) as 0 | 1 | 2 };
      }
      bump();
    },
    say: (text) => say(text)
  }), [lay, say]); // eslint-disable-line react-hooks/exhaustive-deps

  const ctxFor = (a: readonly Address[], b: readonly Address[], choices: Pending['choices']): ToolContext => ({
    objects: objectsRef.current, a, b, choices, groups: groupsApi, view: viewOf(a[0]?.object ?? shown.current[0] ?? ''), bench: benchSteps, kits: kitsRef.current
  });

  /* -- which tool a held name stands for (an `each` entry is a tool of the frame, bound to its value) -- */
  const resolve = (held: Held): ToolSpec | null => {
    if (held.tool.startsWith(ASK_TOOL)) return adhoc.current.get(held.tool) ?? null;
    if (held.tool.startsWith('each:')) {
      const each = held.tool.slice(5) as EachKind;
      const id = held.bound?.[EACH_NAME[each]] ?? '';
      const all = [...objectsRef.current.values()];
      if (each === 'groups') {
        const g = registry.current.find((x) => x.id === id);
        return g === undefined ? null : eachTool('groups', g.name, 'group', takesOf(kitsRef.current, g.kind));
      }
      const list = each === 'linkKinds' ? all.flatMap((x) => x.linkKinds()) : each === 'layers' ? all.flatMap((x) => x.layers()) : all.flatMap((x) => x.stock());
      const it = list.find((x) => x.id === id);
      return it === undefined ? null : eachTool(each, it.label, each === 'linkKinds' ? 'link' : each === 'layers' ? 'layers' : 'blocks', []);
    }
    return kitsRef.current.tools.get(held.tool) ?? null;
  };

  /** What an object that changed in this entry of undo made last (`lastMade`). */
  const madeIn = (e: UndoEntry | undefined): Address | null => {
    for (const id of e === undefined ? [] : [...e.after.keys()]) {
      let made: Address | null = null;
      try { made = objectsRef.current.get(id)?.lastMade?.() ?? null; } catch { made = null; }
      if (made !== null) return made;
    }
    return null;
  };

  /* -- running a tool: (the second thing) → the choices → the steps, ONE entry of undo -- */
  const execute = (tool: ToolSpec, p: Pending): boolean => {
    const ctx = ctxFor(p.a, p.b, p.choices);
    const can = runner.usable(tool, ctx);
    const groupsBefore = actionGroups.current ?? registry.current;
    actionGroups.current = null;
    if (!can.ok) { registry.current = groupsBefore; say(can.why || t('bench.why.notHere')); return false; }
    const before = snapshotAll();
    let out: ToolOutcome;
    try { out = runner.run(tool, ctx); } catch (e) { out = { ok: false, why: e instanceof Error ? e.message : t('bench.why.notHere'), say: '', changed: [] }; }
    if (!out.ok) {
      /* all or nothing */
      apply(before, groupsBefore);
      say(out.why || t('bench.why.notHere'));
      return false;
    }
    const locked = unreadTouched(before);
    if (locked !== null) { apply(before, groupsBefore); say(t('bench.keep.unread', { name: locked.name })); return false; }
    const changed = record(before, groupsBefore);
    /* thing first after laying something: the thing just made is touched (its properties and options at once, WB-FRAME-17) */
    if (changed && tool.do.some((s) => 'insert' in s)) {
      const made = madeIn(past.current[past.current.length - 1]);
      if (made !== null) selection.current = [made];
    }
    if (!p.held.tool.startsWith(ASK_TOOL)) dispatch({ type: 'used', held: p.held });
    if (!tool.keep && sameHeld(hand.current.held, p.held)) dispatch({ type: 'drop' });
    remember();
    if (out.say !== '') say(out.say);
    if (changed) save();
    return true;
  };

  const backToPanel = () => {
    if (panel.current?.kind === 'ask' || panel.current?.kind === 'newGroup') panel.current = panelBefore.current;
    panelBefore.current = null;
  };

  const proceed = (p: Pending): void => {
    const tool = resolve(p.held);
    if (tool === null) { dispatch({ type: 'end' }); say(t('bench.why.gone')); bump(); return; }
    if (tool.with !== null && p.a.length > 0 && p.b.length === 0) {
      dispatch({ type: 'begin', pending: { ...p, wait: 'second' } });
      say(t('bench.say.second'));
      waitSaid.current = message.current?.n ?? null;
      bump();
      return;
    }
    const open = tool.ask.findIndex((a) => !(a.name in p.choices));
    if (open >= 0) {
      dispatch({ type: 'begin', pending: { ...p, wait: 'ask', ask: open } });
      if (panel.current?.kind !== 'ask') { panelBefore.current = panel.current; panel.current = { kind: 'ask' }; }
      if (tool.ask[open]?.place === true) say(t('bench.say.place'));
      bump();
      return;
    }
    dispatch({ type: 'end' });
    backToPanel();
    execute(tool, p);
    bump();
  };

  const start = (held: Held, a: readonly Address[]) => proceed({ held, a, b: [], wait: 'ask', ask: 0, choices: { ...(held.bound ?? {}) } });

  /* -- actions -- */
  const openPanel = useCallback((next: BenchPanel | null) => {
    if (hand.current.pending !== null && panel.current?.kind === 'ask' && next?.kind !== 'ask') { dispatch({ type: 'end' }); panelBefore.current = null; }
    panel.current = next;
    bump();
  }, [dispatch]);

  const tapCategory = useCallback((id: string) => {
    const now = panel.current;
    if (now?.kind === 'tray' && now.category === id) { panel.current = null; bump(); return; }
    if (hand.current.pending !== null) dispatch({ type: 'end' });
    panel.current = { kind: 'tray', category: id, path: [] };
    const last = hand.current.last[id];
    if (last !== undefined && resolve(last) !== null) { dispatch({ type: 'take', held: last }); remember(); }
    bump();
  }, [dispatch, remember]); // eslint-disable-line react-hooks/exhaustive-deps

  const usableEntry = useCallback((entry: TrayEntry): { ok: boolean; why: string } => {
    if (entry.kind === 'each' && entry.left !== null && entry.left <= 0) return { ok: false, why: t('bench.why.noneLeft') };
    if (entry.kind === 'new') return registry.current.length >= kitsRef.current.defaults.groupsMax ? { ok: false, why: t('bench.why.groupsFull', { max: kitsRef.current.defaults.groupsMax }) } : { ok: true, why: '' };
    if (entry.kind !== 'tool') return { ok: true, why: '' };
    /* a tool that runs on the bench itself is asked now; a tool for the hand when it is applied */
    if (entry.tool.on.length > 0 || entry.tool.with !== null) return { ok: true, why: '' };
    try { return runner.usable(entry.tool, ctxFor(selection.current, [], {})); } catch { return { ok: true, why: '' }; }
  }, [t]); // eslint-disable-line react-hooks/exhaustive-deps

  const takeEntry = useCallback((entry: TrayEntry, fromHigh = false) => {
    const now = panel.current;
    if (entry.kind === 'group') {
      if (now?.kind === 'tray') panel.current = { ...now, path: [...now.path, entry.id] };
      bump();
      return;
    }
    if (entry.kind === 'heading' || entry.kind === 'missing') return;
    const can = usableEntry(entry);
    if (!can.ok) { say(can.why); return; }
    if (entry.kind === 'new') {
      panelBefore.current = now;
      panel.current = { kind: 'newGroup', mark: entry.name, category: now?.kind === 'tray' ? now.category : '' };
      bump();
      return;
    }
    const toHand = entry.kind === 'each' ? entry.each !== 'layers' : entry.tool.on.length > 0 || entry.tool.with !== null;
    if (toHand) {
      dispatch({ type: 'take', held: entry.held });
      remember();
      /* a high tray closes when something is taken, so that the object is free again; a low one stays (order §6.2) */
      if (fromHigh && now?.kind === 'tray') panel.current = null;
      bump();
      return;
    }
    start(entry.held, selection.current);
  }, [dispatch, remember, say, usableEntry]); // eslint-disable-line react-hooks/exhaustive-deps

  const newGroup = useCallback((mark: string, name: string, category: string): BenchGroup | null => {
    const before = registry.current;
    let g: BenchGroup;
    try { g = groupsApi.add(mark, name); } catch (e) { say(e instanceof Error ? e.message : ''); return null; }
    const pending = hand.current.pending;
    if (pending !== null && panel.current?.kind === 'ask') {
      /* a new group made inside a choice: part of that tool's ONE entry of undo */
      actionGroups.current = actionGroups.current ?? before;
      return g;
    }
    record(new Map(), before);
    save();
    dispatch({ type: 'take', held: { tool: 'each:groups', category, bound: { [EACH_NAME.groups]: g.id } } });
    remember();
    backToPanel();
    bump();
    return g;
  }, [groupsApi, dispatch, remember, save, say]); // eslint-disable-line react-hooks/exhaustive-deps

  const changeGroups = useCallback((fn: (api: BenchGroupsApi) => void) => {
    const before = snapshotAll();
    const groupsBefore = registry.current;
    try { fn(groupsApi); } catch (e) { say(e instanceof Error ? e.message : ''); }
    const locked = unreadTouched(before);
    if (locked !== null) { apply(before, groupsBefore); say(t('bench.keep.unread', { name: locked.name })); bump(); return; }
    if (record(before, groupsBefore)) save();
    const now = panel.current;
    if (now?.kind === 'group' && !registry.current.some((g) => g.id === now.id)) panel.current = null;
    bump();
  }, [groupsApi, save, say]); // eslint-disable-line react-hooks/exhaustive-deps

  const answer = useCallback((value: string | number | boolean | readonly Address[]) => {
    const p = hand.current.pending;
    if (p === null || p.wait !== 'ask') return;
    const tool = resolve(p.held);
    const ask = tool?.ask[p.ask];
    if (tool === null || ask === undefined) { dispatch({ type: 'end' }); backToPanel(); bump(); return; }
    proceed({ ...p, choices: { ...p.choices, [ask.name]: value } });
  }, [dispatch]); // eslint-disable-line react-hooks/exhaustive-deps

  const onApply = useCallback((at: Address) => {
    const p = hand.current.pending;
    if (p !== null && p.wait === 'second') { proceed({ ...p, b: [at] }); return; }
    if (p !== null && p.wait === 'ask') {
      const ask = resolve(p.held)?.ask[p.ask];
      if (ask?.place === true) { answer([at]); return; }
    }
    const held = hand.current.held;
    if (held === null) { onSelectInner(at, false); return; }
    start(held, [at]);
  }, [answer]); // eslint-disable-line react-hooks/exhaustive-deps

  const onSelectInner = (at: Address | null, add: boolean) => {
    const p = hand.current.pending;
    if (at !== null && p !== null && p.wait === 'second') { proceed({ ...p, b: [at] }); return; }
    if (at !== null && p !== null && p.wait === 'ask' && resolve(p.held)?.ask[p.ask]?.place === true) { answer([at]); return; }
    const key = (x: Address) => `${x.object}|${JSON.stringify(x.at)}`;
    if (at === null) selection.current = [];
    else if (add) selection.current = selection.current.some((x) => key(x) === key(at)) ? selection.current.filter((x) => key(x) !== key(at)) : [...selection.current, at];
    else selection.current = [at];
    if (selection.current.length === 0 && panel.current?.kind === 'props') panel.current = null;
    /* the properties stand where the tray was: an open props panel follows the touched thing */
    bump();
  };
  const onSelect = useCallback((at: Address | null, add = false) => onSelectInner(at, add), []); // eslint-disable-line react-hooks/exhaustive-deps
  const onSecond = useCallback((at: Address) => onApply(at), [onApply]);

  const onFollow = useCallback((at: Address) => {
    if (!objectsRef.current.has(at.object)) return;
    if (!shown.current.includes(at.object)) lay(at.object, 1);
    /* after the other object is laid out */
    window.setTimeout(() => reveal(at), 0);
    bump();
  }, [lay]); // eslint-disable-line react-hooks/exhaustive-deps

  const onDirect = useCallback((change: () => boolean) => {
    const before = snapshotAll();
    let did = false;
    try { did = change(); } catch { did = false; }
    if (!did) { apply(before, registry.current); return; }
    const locked = unreadTouched(before);
    if (locked !== null) { apply(before, registry.current); say(t('bench.keep.unread', { name: locked.name })); bump(); return; }
    if (record(before, registry.current)) save();
    bump();
  }, [save, say, t]); // eslint-disable-line react-hooks/exhaustive-deps

  const onAsk = useCallback((at: Address, tool: ToolSpec) => {
    if (!objectsRef.current.has(at.object)) return;
    const name = `${ASK_TOOL}${at.object}|${tool.id}`;
    adhoc.current.set(name, { ...tool, keep: false });
    if (hand.current.pending !== null) { dispatch({ type: 'end' }); backToPanel(); }
    selection.current = [at];
    start({ tool: name, category: '', bound: null }, [at]);
  }, [dispatch]); // eslint-disable-line react-hooks/exhaustive-deps

  const runOption = useCallback((name: string) => {
    const tool = kitsRef.current.tools.get(name);
    if (tool === undefined) { say(t('bench.why.gone')); return; }
    start({ tool: name, category: '', bound: null }, selection.current);
  }, [say, t]); // eslint-disable-line react-hooks/exhaustive-deps

  const swap = useCallback(() => { dispatch({ type: 'swap' }); remember(); bump(); }, [dispatch, remember]);
  const drop = useCallback(() => { dispatch({ type: 'drop' }); bump(); }, [dispatch]);

  const escape = useCallback((): boolean => {
    const level = escapeLevel(hand.current, selection.current.length > 0, panel.current !== null);
    if (level === null) return false;
    if (level === 'pending') { dispatch({ type: 'end' }); backToPanel(); }
    else if (level === 'tool') dispatch({ type: 'drop' });
    else if (level === 'selection') { selection.current = []; if (panel.current?.kind === 'props') panel.current = null; }
    else panel.current = panel.current?.kind === 'tray' && panel.current.path.length > 0 ? { ...panel.current, path: panel.current.path.slice(0, -1) } : null;
    bump();
    return true;
  }, [dispatch]); // eslint-disable-line react-hooks/exhaustive-deps

  /** Back of the stage: an open panel first (a third level one step), then nothing. */
  const back = useCallback(() => {
    const now = panel.current;
    if (now === null) return;
    if (now.kind === 'ask' || now.kind === 'newGroup') { dispatch({ type: 'end' }); backToPanel(); }
    else if (now.kind === 'tray' && now.path.length > 0) panel.current = { ...now, path: now.path.slice(0, -1) };
    else panel.current = null;
    bump();
  }, [dispatch]); // eslint-disable-line react-hooks/exhaustive-deps

  const setZoom = useCallback((id: string, level: 0 | 1 | 2) => {
    zoomOf.current = { ...zoomOf.current, [id]: level };
    bump();
  }, []);
  const zoom = useCallback((id: string, by: -1 | 1) => setZoom(id, Math.max(0, Math.min(2, zoomLevel(id) + by)) as 0 | 1 | 2), [setZoom]); // eslint-disable-line react-hooks/exhaustive-deps
  const closeSecond = useCallback(() => { shown.current = shown.current.slice(0, 1); bump(); }, []);
  const setSplit = useCallback((share: number) => { split.current = Math.max(0.2, Math.min(0.8, share)); bump(); }, []);
  const toggleRun = useCallback((id: string) => {
    const x = objectsRef.current.get(id);
    if (x === undefined || !x.runs) return;
    const on = isRunning(x);
    const step: Step = { run: on ? 'pause' : 'start' };
    if (x.perform(step, {})) { if (on) running.current.delete(id); else running.current.add(id); }
    bump();
  }, []);
  /* -- what runs: the object's own word when it has one (a run that ends by itself), else what its button did last -- */
  function isRunning(x: BenchObject): boolean {
    if (typeof x.running === 'function') { try { return x.running(); } catch { return false; } }
    return running.current.has(x.id);
  }
  const clearView = useCallback(() => { only.current = null; found.current = []; foundAt.current = 0; bump(); }, []);
  const stepFound = useCallback((by: -1 | 1) => {
    const n = found.current.length;
    if (n === 0) return;
    foundAt.current = (foundAt.current + by + n) % n;
    reveal(found.current[foundAt.current]!);
    bump();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const setDone = useCallback((ids: readonly string[]) => {
    const next = [...new Set([...done.current, ...ids])];
    if (next.length === done.current.length) return;
    done.current = next;
    save(); bump();
  }, [save]);
  /* emptying: asked first when there is work (an object not as written, a group of the learner's, work this version cannot open);
   *  ONE step of undo, and the learner hears that undo brings it back (WB-FRAME-27) */
  const clear = useCallback(async (): Promise<boolean> => {
    const k = keeping.current;
    const unread = k.unread.size > 0;
    const work = unread || registry.current.some((g) => g.prepared !== true)
      || [...objectsRef.current.values()].some((x) => { const was = initial.current.get(x); return was !== undefined && snap(x) !== was; });
    if (work && !(await ask({ title: t('bench.keep.clearTitle'), body: t('bench.keep.clearBody'), confirm: t('bench.keep.clearYes'), danger: true }))) return false;
    const before = snapshotAll();
    const groupsBefore = registry.current;
    k.unread.clear();
    for (const x of objectsRef.current.values()) { const was = initial.current.get(x); if (was !== undefined) loadInto(x, was); }
    registry.current = [];
    seedPrepared();
    dispatch({ type: 'forget', gone: (h) => h.bound !== null && h.bound[EACH_NAME.groups] !== undefined && !registry.current.some((g) => g.id === h.bound![EACH_NAME.groups]) });
    if (hand.current.pending !== null) { dispatch({ type: 'end' }); backToPanel(); }
    only.current = null; found.current = []; selection.current = [];
    const changed = record(before, groupsBefore);
    if (changed || unread) { save(); say(t('bench.keep.cleared')); }
    bump();
    return true;
  }, [dispatch, save, say, t]); // eslint-disable-line react-hooks/exhaustive-deps

  const keep = useCallback((): BenchKept => ({
    hand: hand.current, shown: shown.current, split: split.current, panel: panel.current, selection: selection.current, zoom: zoomOf.current, only: only.current, layers: layers.current
  }), []);

  /* -- what the frame draws -- */
  const h = hand.current.held;
  const heldTool = h === null ? null : resolve(h);
  const heldGroup = h?.bound?.[EACH_NAME.groups] === undefined ? null : registry.current.find((g) => g.id === h.bound![EACH_NAME.groups]) ?? null;
  const p = hand.current.pending;
  const pTool = p === null ? null : resolve(p.held);
  /* what the pending choice offers now, worked out by the kits (limits and first values may be expressions: `a.r`) */
  let askView: AskView | null = null;
  if (p !== null && p.wait === 'ask' && pTool !== null && pTool.ask[p.ask] !== undefined) {
    try { askView = askViews(pTool, ctxFor(p.a, p.b, p.choices))[p.ask] ?? null; } catch { askView = null; }
  }
  const asking = p !== null && p.wait === 'ask' && pTool !== null && pTool.ask[p.ask] !== undefined ? { tool: pTool, ask: pTool.ask[p.ask]!, index: p.ask, of: pTool.ask.length, view: askView } : null;
  /* the tool as the hand on the objects: the one held — or, while a place or the second thing is asked, the one asking, with the
   *  choices made so far (the stock item, the link kind), so that the object lights where THAT may go (WB-FRAME-19) */
  const onObject = p !== null && pTool !== null && (p.wait === 'second' || pTool.ask[p.ask]?.place === true);
  let handOn: HandOn | null = null;
  if (onObject && p !== null && pTool !== null) {
    const choices: Record<string, string> = {};
    for (const [k, v] of Object.entries(p.choices)) if (typeof v === 'string') choices[k] = v; else if (typeof v === 'number') choices[k] = String(v);
    const gid = choices[EACH_NAME.groups];
    handOn = { tool: pTool, choices, group: gid === undefined ? null : registry.current.find((g) => g.id === gid) ?? null };
  } else if (h !== null && heldTool !== null) handOn = { tool: heldTool, choices: h.bound, group: heldGroup };

  const props = useCallback((): PropsView | null => {
    const sel = selection.current;
    if (sel.length === 0) return null;
    const first = sel[0]!;
    const x = objectsRef.current.get(first.object);
    if (x === undefined) return null;
    let values: readonly { label: string; value: string }[] = [];
    let words = '';
    try { values = x.properties(first); words = x.words(first); } catch { /* gone */ }
    const lists = sel.map((a) => { try { return objectsRef.current.get(a.object)?.options(a) ?? []; } catch { return []; } });
    const common = (lists[0] ?? []).filter((n) => lists.every((l) => l.includes(n)));
    const options = common.flatMap((name) => {
      const tool = kitsRef.current.tools.get(name);
      if (tool === undefined) return [];
      let can = { ok: true, why: '' };
      try { can = runner.usable(tool, ctxFor(sel, [], {})); } catch { /* asked when used */ }
      return [{ name, tool, ok: can.ok, why: can.why }];
    });
    const head = values[0];
    /* the first value, unless the words already say it (a line of a program is its words) */
    const chip = sel.length > 1 ? t('bench.props.several', { name: words, count: sel.length - 1 }) : head === undefined || head.value === '' || words.includes(head.value) ? words : `${words} · ${head.value}`;
    return { chip, values: sel.length > 1 ? [] : values, options, count: sel.length };
  }, [t]); // eslint-disable-line react-hooks/exhaustive-deps

  /*
    2026-12-23 (Z6) — "Now touch the second thing" is taken back as soon as nothing waits for a second thing (the wire is made, the
    tool put away): the running app showed it standing for seconds over a circuit that was already closed and working.
  */
  if (waitSaid.current !== null && !(p !== null && p.wait === 'second')) {
    if (message.current?.n === waitSaid.current) message.current = null;
    waitSaid.current = null;
  }
  const tasks = o.tasks ?? { order: [], current: null, done: [] };
  return {
    objects, shown: shown.current, split: split.current, kits, groups: registry.current, groupsApi, hand: hand.current,
    held: h === null || heldTool === null ? null : {
      held: h, tool: heldTool, label: heldGroup?.name ?? heldTool.label, letter: heldGroup?.letter ?? (heldTool.label.trim()[0] ?? '?').toLocaleUpperCase(), color: heldGroup?.color ?? null, group: heldGroup
    },
    handOn,
    selection: selection.current, panel: panel.current, message: message.current, canUndo: past.current.length > 0, canRedo: future.current.length > 0,
    running: new Set([...objects.values()].filter((x) => x.runs && isRunning(x)).map((x) => x.id)), furthest: furthestOf(tasks.order, tasks.current, [...tasks.done, ...done.current]), tasks, shelf: o.shelf ?? [], done: done.current,
    viewOf, only: only.current, found: found.current, foundAt: foundAt.current, layers: layers.current, asking, waitingSecond: p !== null && p.wait === 'second',
    props, tapCategory, openPanel, back, takeEntry, usableEntry, runOption, answer, newGroup, changeGroups, onApply, onSelect, onSecond, onFollow, onDirect, onAsk, swap, drop, escape,
    undo, redo, zoom, setZoom, lay, closeSecond, setSplit, toggleRun, clearView, stepFound, setDone, clear, say, keep
  };
}


