/**
 * 2026-12-22 — THE CONTRACT OF THE WORKBENCH (documentation/cogita-workspaces/WORKBENCH-ORDER.md §4–§9, WORKBENCH.md). Types only, no
 * runtime: every package of the order builds against these names. The bench knows no object, no subject and no tool — it reads
 * tools, toolboxes, marks and checks from KITS (JSON in the world), and the objects (a text, a scene, a program) say which basic steps
 * they can perform. Nothing in `pages/motion/bench/` may test what an object is (`kind === 'text'`), what a category is
 * (`category.id === 'group'`) or what a tool is (`tool.id === 'give'`): `app-bench-check` searches for it.
 *
 * Change these types only together with every package that uses them (write the change into DECISIONS.md).
 */

import type { ComponentType } from 'react';

/* -- words and addresses ------------------------------------------------------------------------------------------------------- */

/** Words as a kit writes them: a string, or `{ "en", "de", "pl" }`. After reading (`inWords`) a plain string in the reader's language. */
export type KitWords = string | { readonly en?: string; readonly de?: string; readonly pl?: string };

/**
 * A PLACE IN AN OBJECT. `at` belongs to the object and is plain JSON (it is stored with the bench):
 *   text     { "t": "<text id>", "a": <first word, from 0>, "b": <last word> }   a word, a phrase, a verse (a range of words)
 *            { "mark": "<segment id>" }                                           a mark (a coloured piece)
 *            { "link": "<link id>" }
 *   scene    { "part": "<thing id>" }, { "part": "<id>", "port": "<port>" }, { "link": "<edge id>" }
 *   program  { "line": "<line id>" }
 * The bench never looks inside `at`; it only hands addresses back to the object they came from.
 */
export interface Address {
  readonly object: string;
  readonly at: Readonly<Record<string, unknown>>;
}

/* -- the alphabet (order §4.3): the ONLY list of actions in the code ------------------------------------------------------------ */

export const STEP_NAMES = ['mark', 'connect', 'insert', 'set', 'move', 'remove', 'renew', 'write', 'find', 'show', 'open', 'take', 'run', 'check', 'calculate', 'say'] as const;
export type StepName = (typeof STEP_NAMES)[number];

/**
 * One step of a tool. Names in a step (`"a"`, `"b"`, `"all"`, `"who"`) are the touched thing (`a`), the second thing (`b`), the
 * choices of `ask` by their `name`, and what an earlier `find` called `as`. Values in `set` and `fields` are expressions (`expr.ts`)
 * over these names.
 */
export type Step =
  | { readonly mark: string; readonly in: string; readonly fields?: Readonly<Record<string, string>> }   // put the addresses `mark` into the group `in`
  | { readonly connect: readonly [string, string]; readonly as?: string }                                 // a link (of a link kind `as`, an ask name or a literal id)
  | { readonly insert: string; readonly at?: string }                                                      // a thing of the stock (ask name) at a place (ask name of kind `place`)
  | { readonly set: Readonly<Record<string, string>> }                                                     // "a.R": "R"
  | { readonly move: string; readonly to: string; readonly as?: string }                                     // as: which action of a kit (WB-SCENE-3)
  | { readonly remove: string }
  | { readonly renew: string }
  | { readonly write: string; readonly text: string }                                                      // a note on the thing(s)
  | { readonly find: string; readonly as: string; readonly in?: string }                                   // an expression over `it` (and `a`)
  | { readonly show: 'only' | 'all' | 'layer' | 'zoom'; readonly what?: string }                           // view only, never stored, no undo
  | { readonly open: string }                                                                               // lay a resource of the shelf beside
  | { readonly take: string }                                                                               // into the notebook
  | { readonly run: 'start' | 'pause' | 'step' | 'reset' }
  | { readonly check: true }
  | { readonly calculate: true }
  | { readonly say: string };

/* -- tools (order §4.2) --------------------------------------------------------------------------------------------------------- */

/** What is up for choice when a tool is used. Drawn by ONE component for all tools (`AskRow`). */
export interface Ask {
  readonly name: string;
  readonly label: string;
  /** A choice: from the bench's groups, the link kinds, the stock (parts, blocks), the shelf, or a written list. */
  readonly choose?: 'groups' | 'linkKinds' | 'stock' | 'shelf' | readonly { readonly id: string; readonly label: string }[];
  /** With `choose`: the learner may add one (a new group). */
  readonly new?: boolean;
  /** A number, with its unit, limits (numbers or expressions), a series to step through (`E12`), its first value (expression). */
  readonly number?: boolean;
  readonly unit?: string;
  readonly from?: string;
  readonly min?: number | string;
  readonly max?: number | string;
  readonly step?: number;
  readonly value?: number | string;
  readonly text?: boolean;
  /** Tap somewhere on the object. */
  readonly place?: boolean;
  readonly yes?: boolean;
}

export interface ToolSpec {
  /** The lasting name: `"<kit ref>#<id>"` (a bare id inside its own kit). */
  readonly id: string;
  readonly label: string;
  readonly icon: string;
  /** What it works on: kinds of places (`word`, `phrase`, `verse`, `line`), kinds of parts, `mark`, `link`; empty: on the bench itself. */
  readonly on: readonly string[];
  /** The second thing, if it needs one. */
  readonly with: readonly string[] | null;
  /** The condition (expression) and the sentence when it does not hold. */
  readonly when: string | null;
  readonly why: string;
  readonly ask: readonly Ask[];
  readonly do: readonly Step[];
  /** Stays in the hand after use (default: yes when its first step marks or connects, else no). */
  readonly keep: boolean;
  readonly say: string;
  /** 2026-12-26 — one sentence: what it does and what it is for (else the app's own, `toolAbout.ts`). */
  readonly about?: string;
  /** The kit it comes from (for the import check and the trials). */
  readonly kit: string;
}

/* -- the toolbox (order §6) ----------------------------------------------------------------------------------------------------- */

/** A node of the toolbox: a tool, a group of nodes (a third level), a heading, or one of the entries the bench fills in itself. */
export type ToolNode =
  | { readonly tool: string }                                                                  // a tool by its lasting name
  | { readonly id: string; readonly label: string; readonly icon: string; readonly from?: string; readonly nodes: readonly ToolNode[] }   // a group
  | { readonly heading: string }
  | { readonly each: 'groups' | 'linkKinds' | 'layers' | 'stock' }                             // one entry per group / link kind / layer / stock item
  | { readonly new: string };                                                                  // "+ New group" of a kind of mark (its lasting name)

export interface ToolCategory {
  readonly id: string;
  readonly label: string;
  readonly icon: string;
  /** There while an open task stands at this one (its id) or after it (2026-12-26: it goes again with the last task that needs it, `toolsNeeded.ts`). */
  readonly from?: string;
  readonly nodes: readonly ToolNode[];
}

/** At most five categories; the import check refuses a sixth. */
export interface Toolbox {
  readonly ref: string;
  readonly categories: readonly ToolCategory[];
}

/* -- marks and groups (order §6.6) ---------------------------------------------------------------------------------------------- */

export interface MarkField {
  readonly name: string;
  readonly label: string;
  readonly choose?: readonly { readonly id: string; readonly label: string }[];
  readonly text?: boolean;
}

/** A way of marking, from a `marks` kit. */
export interface MarkKind {
  readonly ref: string;
  readonly id: string;
  readonly label: string;
  /** What it takes: kinds of places or of parts (`word`, `phrase`, `verse`, `resistor`, `line`, `part` = any part). */
  readonly takes: readonly string[];
  readonly look: { readonly fill: boolean; readonly line: boolean; readonly frame: boolean; readonly badge: 'letter' | 'none'; readonly strike: boolean };
  /** Who names the groups: the learner (the normal case) or the author (prepared groups only). */
  readonly named: 'learner' | 'author';
  readonly overlap: boolean;
  readonly max: number;
  readonly fields: readonly MarkField[];
  /** The tools offered on a touched mark (lasting names), in this order — never reordered by use. */
  readonly options: readonly string[];
}

/**
 * A group on the bench (made by the learner, or prepared by the author). The REGISTRY of groups (name, colour, letter) belongs to the
 * bench, not to one object; WHICH places belong to a group is kept by each object with its own pieces (a text's segments, a scene's
 * parts, a program's lines) and read through `BenchObject.members()` — one truth, undone with the object's snapshot.
 */
export interface BenchGroup {
  readonly id: string;
  readonly kind: string;
  readonly name: string;
  readonly color: string;
  readonly letter: string;
  /** Prepared by the author (cannot be renamed away from its target meaning; still matched by content). */
  readonly prepared?: boolean;
}

/** A member of a group: an address in any object, with the mark's own fields. */
export interface BenchMember {
  readonly group: string;
  readonly at: Address;
  readonly fields?: Readonly<Record<string, string>>;
}

/* -- constraints (order §7) ----------------------------------------------------------------------------------------------------- */

export type Verdict = 'right' | 'close' | 'wrong' | 'notYet' | 'notJudged';
export type GoalLevel = 'must' | 'should' | 'bonus' | 'never';

/** A place of a target, written as a segment address (`text`, `loc`, `words` from 1) or a part (`part`). */
export interface TargetPlace {
  readonly id: string;
  readonly text?: string;
  readonly loc?: string;
  readonly words?: readonly [number, number];
  readonly part?: string;
  readonly line?: string;
  readonly whole?: boolean;
}

export interface Target {
  readonly id: string;
  readonly places: readonly TargetPlace[];
  readonly also: readonly TargetPlace[];
  readonly not: readonly TargetPlace[];
  readonly fit: number;
  readonly slack: number;
}

export interface GoalLine {
  readonly id: string;
  readonly label: string;
  readonly about: string | null;
  readonly when: string;
  readonly close: string | null;
  readonly closePoints: number | null;
  readonly level: GoalLevel;
  readonly points: number;
  /** `null`: the default (measured things yes, judgements of a text no). */
  readonly live: boolean | null;
  readonly say: readonly ({ readonly text: string } | { readonly place: TargetPlace })[];
}

export interface LineVerdict {
  readonly id: string;
  readonly verdict: Verdict;
  readonly points: number;
  readonly of: number;
  /** The sentence to show (an author's `say` step, or a default from the locale files). */
  readonly message: string;
  /** The state this verdict belongs to (when the bench changed since, the line is grey). */
  readonly state: string;
}

/* -- the calculator's lines, as constraints may read them (order §10.6) ------------------------------------------------------- */

export interface CalcLineView {
  readonly n: number;
  readonly name: string;
  /** The line as written, with its links shown as ①… */
  readonly shown: string;
  readonly value: number | null;
  readonly error: string | null;
  /** The numbers of the lines it uses. */
  readonly uses: readonly number[];
  /**
   * 2026-12-22 (WB-VERDICT) — the line as an expression of `expr.ts` (numbers with a point, per cent written out, its links as names
   * `L1`, `L2` …): with it a constraint computes the lines again with one value replaced, and recognises a consequential error.
   */
  readonly expr?: string;
}

/* -- the objects (order §6.8) --------------------------------------------------------------------------------------------------- */

/** What the bench shows on its objects: the view, never stored. */
export interface BenchView {
  readonly groups: readonly BenchGroup[];
  readonly members: readonly BenchMember[];
  /** "Only this one": the group shown, the rest pale. */
  readonly only: string | null;
  /** What Find found (highlighted, can be jumped to). */
  readonly found: readonly Address[];
  /** 0 overview · 1 reading/area · 2 close/part. */
  readonly zoom: 0 | 1 | 2;
  /** The layers switched on (rule layers of a text, measurements of a scene). */
  readonly layers: readonly string[];
  /** A solution laid over the learner's work after the task (`ghost`). */
  readonly ghost: unknown;
  /**
   * 2026-12-24 (SCREEN §8) — the work of tasks that are DONE (and of no open task): drawn pale, so that the open work stands out.
   * `groups`: ids of the registry (their marks); `links`: the links' own addresses (`{ object, at: { link } }`). Optional.
   */
  readonly pale?: { readonly groups: readonly string[]; readonly links: readonly Address[] };
}

/** 2026-12-24 (SCREEN §3) — a corner of the object covered by one of the bench's floating circles: its width and height in px. */
export interface CornerBox { readonly w: number; readonly h: number }

/**
 * 2026-12-24 (SCREEN §3) — THE CORNERS THE BENCH COVERS (from the object's own edges, px): top left the task circle, top right the line
 * of measurements, bottom left undo (and run), bottom right the tool circle. Content must not START under them: a text begins beside
 * or below the top-left one and can be scrolled clear of the lower ones (padding at the end); a scene is fitted around them.
 */
export interface BenchCorners {
  readonly tl: CornerBox;
  readonly tr: CornerBox;
  readonly bl: CornerBox;
  readonly br: CornerBox;
}

/** What a tool in hand does to the gestures on the object. */
export interface HandOnObject {
  readonly tool: ToolSpec;
  /** The kinds of places it takes (from `on`): a drag sideways marks when one of them is a range (`word`, `phrase`, `verse`, `line`). */
  readonly takes: readonly string[];
  /** For a marking tool: the colour/letter to draw while dragging. */
  readonly group: BenchGroup | null;
  /** 2026-12-22 (WB-SCENE-4) — what the tool in the hand is bound to (an entry of `each`: the stock item, the link kind), so the object
   *  can light the places THAT thing may go. Optional: without it the object lights the places of any of its stock. */
  readonly choices?: Readonly<Record<string, string>>;
}

/** 2026-12-26 — the smooth zoom of an object: one step nearer or farther, whether there is one, and when that changes. */
export interface ObjectZoom {
  readonly by: (step: 1 | -1) => void;
  readonly can: (step: 1 | -1) => boolean;
  readonly subscribe: (listener: () => void) => () => void;
}

export interface ObjectViewProps {
  readonly object: BenchObject;
  readonly view: BenchView;
  readonly hand: HandOnObject | null;
  readonly selected: readonly Address[];
  readonly locked: boolean;
  /** The tool in hand is applied here (a tap, a drag, a key). */
  readonly onApply: (at: Address) => void;
  /** Thing first: something is touched with nothing in hand (null: nothing). */
  readonly onSelect: (at: Address | null, add?: boolean) => void;
  /** A second end of a two-thing tool (connect) was chosen in this object. */
  readonly onSecond?: (at: Address) => void;
  /** A link number was tapped: the bench brings the other object to the other end. `at` is the address of the OTHER end (the object
   *  knows its link); the bench reveals it in its object, laying that object beside when it lies on the shelf. */
  readonly onFollow?: (at: Address) => void;
  /** 2026-12-22 (FRAME) — a change the object's own gesture makes (a handle of a mark pulled): the bench takes the snapshots before,
   *  calls `change` (true: something changed) and makes it ONE entry of undo, like a tool run. Without it the object may not change itself. */
  readonly onDirect?: (change: () => boolean) => void;
  /** 2026-12-22 (TEXT, WB-TEXT-9) — the object's own gesture asks for a zoom level (two fingers, Ctrl+wheel, a key): the bench keeps
   *  it as for its ± buttons (`setZoom`). Without it the view keeps its own level until the bench's changes. */
  readonly onZoom?: (level: 0 | 1 | 2) => void;
  /** 2026-12-22 (FRAME, WB-FRAME-11) — a choice the object's own view offers on one of its things (a value place of a program line):
   *  the bench selects `at`, asks the tool's `ask` in its one ask row and runs the tool with the kits' runner — ONE entry of undo.
   *  The tool is the object's, never stored or offered in the toolbox. Optional. */
  readonly onAsk?: (at: Address, tool: ToolSpec) => void;
  /** The size of the place the object has, in px (never the window). */
  readonly size: { readonly width: number; readonly height: number };
  /** 2026-12-24 (SCREEN §3) — the corners the bench's circles cover. Optional (absent: none). */
  readonly corners?: BenchCorners;
}

/**
 * 2026-12-24 (SCREEN §8) — HOW AN OBJECT TREATS A TAP ON A LINK (a link of a text, a wire of a scene): it SELECTS it (`onSelect`), whatever
 * tool is in the hand, unless the tool's `on` takes `link` (then `onApply`). Its hit area is at least 24 px wide, the selected one is
 * drawn thicker; every link has its own address (`{ link: <id> }`), also when several start at one word or point.
 */
export const LINK_KIND = 'link';

/** 2026-12-24 (SCREEN §9) — one value an object measures now (the narrow line at the top right shows at most three). */
export interface MeasureValue {
  readonly id: string;
  readonly label: string;
  /** As shown, with its unit („0,72 V"). */
  readonly value: string;
}

/** 2026-12-24 (SCREEN §9) — what an object itself reports now (a short circuit): the message line shows it first when `danger`. */
export interface ObjectNotice {
  readonly text: string;
  readonly danger: boolean;
}

/** An object on the bench: a text, a circuit, a program. */
export interface BenchObject {
  readonly id: string;
  readonly name: string;
  /** Which letters of the alphabet it can perform. */
  readonly steps: ReadonlySet<StepName>;
  /** Perform one step; `names` are the addresses (and values) the tool's names stand for. Returns false when it could not. */
  perform(step: Step, names: Readonly<Record<string, readonly Address[] | number | string>>): boolean;
  /** What kinds of thing stand at an address: `word`, `phrase`, `verse`, `mark`, `link`, `resistor`, `part`, `line` … */
  kindsAt(at: Address): readonly string[];
  /** The tools (lasting names) offered on a touched thing, from its kind (`options` of the kind, of the mark kind, of the link kind). */
  options(at: Address): readonly string[];
  /** Read-only values of a thing for its properties (`R4 · 18 kΩ`): label → shown value; the first is the chip. */
  properties(at: Address): readonly { readonly label: string; readonly value: string }[];
  /** 2026-12-22 (KITS, WB-KITS-1) — `names`: the tool's names (`a`, the choices) the query may read (`it.form == a.form`); `"1"` finds
   *  every place (the import check tries the tools on them). */
  find(query: string, names?: Readonly<Record<string, readonly Address[] | number | string>>): readonly Address[];
  /** 2026-12-22 (KITS, WB-KITS-1) — the values of a thing for a tool's expressions (`a.R`, `a.rot`, `a.form`, `a.words`); optional. */
  valuesAt?(at: Address): Readonly<Record<string, number | string>>;
  reveal(at: Address): void;
  /** The stock of things one can insert (parts of a box, blocks of a program), for `choose: "stock"`. */
  stock(): readonly { readonly id: string; readonly label: string; readonly icon?: string; readonly left: number | null }[];
  /** 2026-12-23 (SCENE, WB-SCENE-15) — where a thing of its stock can be laid without a touch (a name card's blank callouts, the free
   *  places that take a part, a free point): the import check tries a stock item there; the bench never builds an object's addresses.
   *  Optional: without it a stock item is tried with nothing touched and at the places `find("1")` gives. */
  insertPlaces?(stockId: string): readonly Address[];
  /** The link kinds it knows, for `choose: "linkKinds"`. */
  linkKinds(): readonly { readonly id: string; readonly label: string }[];
  /** The rule layers / measurements it can show. */
  layers(): readonly { readonly id: string; readonly label: string }[];
  /** The members of the bench's groups in this object (its marks), with their fields. */
  members(): readonly BenchMember[];
  /** 2026-12-26 — the pieces the learner marked and gave no group, as addresses (a verdict says "Right place, group missing").
   *  Optional: an object whose marks always have a group gives none. */
  loose?(): readonly Address[];
  /** 2026-12-22 (FRAME, WB-FRAME-24) — the links the learner drew, both ends as addresses (in this object or across), for a verdict's
   *  `linked(a, b, kind)` and the answer. Optional: an object without links gives none. */
  links?(): readonly { readonly kind: string; readonly a: Address; readonly b: Address; /** 2026-12-24 (SCREEN §8) — the link's own address. */ readonly at?: Address }[];
  /** Words for a screen reader and the chips: „Łk 4,28: all were filled…", „R4", „line 3". */
  words(at: Address): string;
  /** The values a goal line may use (`expr.ts` env and functions), with the bench's groups given to it. */
  env(view: Pick<BenchView, 'groups' | 'members'>): { readonly names: Readonly<Record<string, unknown>>; readonly functions: ReadonlyMap<string, unknown> };
  /** Its own state as plain JSON (stored with the bench), and back. */
  snapshot(): unknown;
  load(state: unknown): void;
  /** Does it run in time (run/pause in its header)? */
  readonly runs: boolean;
  /** 2026-12-22 (FRAME, WB-FRAME-12) — does it run NOW (a run that ends by itself shows ▶ again; a run a tool started shows ⏸)?
   *  Optional: without it the header shows what its own button did last. */
  running?(): boolean;
  subscribe(listener: () => void): () => void;
  /** Its view on the bench. It fills `size`, scrolls and zooms by itself. */
  readonly View: ComponentType<ObjectViewProps>;
  /** 2026-12-22 (TEXT, WB-TEXT-9) — groups the author prepared in the object's own kit (a text kit's categories): the bench seeds its
   *  registry with those it does not have yet. Optional. */
  prepared?(): readonly BenchGroup[];
  /** 2026-12-22 (FRAME, WB-FRAME-16) — tools the object reads from its own data (a scene kit's values of a kind, also those chosen from
   *  the box, and its actions): the bench adds those the kits do not name to the kits' tools (the kits' own tool wins). Optional. */
  tools?(): readonly ToolSpec[];
  /** 2026-12-22 (FRAME, WB-FRAME-17) — the thing the last `insert` made: after a tool that inserted, the bench touches it (thing first:
   *  its properties and options at once). Optional. */
  lastMade?(): Address | null;
  /** 2026-12-22 (FRAME, WB-FRAME-18) — the zoom level it opens at (a circuit: 0, everything; a text: 1, reading — the default). */
  readonly zoomStart?: 0 | 1 | 2;
  /** 2026-12-26 — it zooms SMOOTHLY by itself (a text: the size of its letters): the bench shows − and + instead of the three levels. */
  readonly zooms?: ObjectZoom;
  /** 2026-12-26 — where the object keeps its view (the size of the letters, how its sheets lie) for the session: told by the bench
   *  before it is drawn. View only: never in `snapshot`. Optional. */
  keepView?(key: string): void;
  /**
   * 2026-12-24 (SCREEN §7) — where a thing stands on the screen (viewport px), so that the bench keeps the one box clear of it and pulses
   * it once ("Show on the bench"). `null`: not drawn now. Optional.
   */
  rectOf?(at: Address): { readonly x: number; readonly y: number; readonly w: number; readonly h: number } | null;
  /** 2026-12-24 (SCREEN §9) — what it measures now (a scene's meters): the bench shows at most three in one line. Optional. */
  measures?(): readonly MeasureValue[];
  /** 2026-12-24 (SCREEN §9) — the whole measurements (table and diagram), drawn by the bench in its one box. Optional. */
  readonly MeasureView?: ComponentType<{ readonly object: BenchObject; readonly size: { readonly width: number; readonly height: number } }>;
  /** 2026-12-24 (SCREEN §9) — what it reports now (`subscribe` tells when it changes); never drawn over the object itself. Optional. */
  notice?(): ObjectNotice | null;
  /** 2026-12-25 — how the tool in the hand is used on it, when that differs from the bench's sentence ("…: tap where it goes"): a text
   *  says that a finger drags from the first word to the last and two fingers scroll. Read only while a tool is held. Optional. */
  toolLine?(): string | null;
  /** 2026-12-23 (PROGRAM, WB-PROGRAM-13) — what a program beside it may drive (a scene's parts): `null` or absent: nothing. */
  driven?(): DrivenObject | null;
  /** 2026-12-23 (PROGRAM, WB-PROGRAM-13) — the other objects on the bench, told by the bench whenever they change (`[]`: it lets go);
   *  a program takes the first it may drive. Optional. */
  beside?(others: readonly BenchObject[]): void;
  dispose?(): void;
}

/** 2026-12-23 (PROGRAM, WB-PROGRAM-13) — one value of a part a program may set (`"<part>.<value>"`), as it stands now. */
export interface DrivenValue {
  readonly id: string;
  /** The part's kind (names written by kind: `lamp.on`). */
  readonly kind: string;
  /** The part in the learner's words („Lampa czerwona"; with the value's name when a part has several). */
  readonly label: string;
  readonly unit: string;
  readonly min: number | null;
  readonly max: number | null;
  readonly step: number | null;
  /** Its value in the learner's own state (never one a program shows). */
  readonly value: number;
}

/** 2026-12-23 (PROGRAM, WB-PROGRAM-13) — an object a program beside it drives: a scene with parts. */
export interface DrivenObject {
  /** The values a program may set, as the scene stands now (the parts the learner laid included). */
  parts(): readonly DrivenValue[];
  /** The scene as it stands now, as plain data a fresh run copies (also in a worker): the drawing's `live` and the learner's world shot. */
  drawing(): { readonly live: unknown; readonly shot: unknown };
  /** A program's playback shown on the parts (never the learner's work: no undo, not in the snapshot); `null`: its own state again. */
  show(values: Readonly<Record<string, number>> | null): void;
}

/* -- the bench state as stored (benchStore.tsx, version 2) ----------------------------------------------------------------------- */

export interface BenchStateV2 {
  readonly v: 2;
  readonly sign: string;
  readonly at: number;
  /** Per object its own snapshot. */
  readonly objects: Readonly<Record<string, unknown>>;
  /** The registry of groups (the members are inside the objects' snapshots). */
  readonly groups: readonly BenchGroup[];
  /** The tasks done on this bench (ids) — done stays done. */
  readonly done?: readonly string[];
}

/* -- defaults that are a matter of taste: they live in bench-base (a kit), never in a component --------------------------------- */

export interface BenchDefaults {
  /** Highest share of the height a high tray takes. */
  readonly trayMax: number;
  readonly groupsMax: number;
  readonly fit: number;
  readonly slack: number;
  /** Share of the points for a `close` line. */
  readonly closeShare: number;
  /** The steps of help, in order. */
  readonly help: readonly ('place' | 'find' | 'hint' | 'show')[];
  /** From how many tools a search searches all categories. */
  readonly searchAllFrom: number;
  /** From how many entries a tray gets a search and "recently used". */
  readonly searchFrom: number;
  /** Checks without progress before help step 1 is offered quietly. */
  readonly offerHelpAfter: number;
  /** The share of the height the object keeps with a panel open / with the calculator open. */
  readonly objectMin: number;
  readonly objectMinCalc: number;
  /** The visible options of a touched thing before "More". */
  readonly optionsShown: number;
  /** The colours proposed for new groups, in order (design tokens or CSS colours). */
  readonly colors: readonly string[];
  /** 2026-12-24 (SCREEN §7) — the tool goes out of the hand by itself when a task becomes done (default true). */
  readonly dropWhenDone?: boolean;
  /** 2026-12-24 (SCREEN §7) — the highest share of the height the one box takes (default 0.45). */
  readonly boxMax?: number;
  /** 2026-12-24 (SCREEN §9) — how many measured values the line at the top right shows (default 3). */
  readonly measuresShown?: number;
}

/* -- running a tool (toolRun.ts, package KITS) and the kits read for one bench (benchKits.ts) ------------------------------------ */

/** The bench's registry of groups, as a tool step changes it. */
export interface BenchGroupsApi {
  list(): readonly BenchGroup[];
  /** A new group of a kind of mark; colour and letter are proposed (`BenchDefaults.colors`), the name can change at any time. */
  add(kind: string, name: string): BenchGroup;
  rename(id: string, name: string): void;
  recolor(id: string, color: string, letter?: string): void;
  remove(id: string): void;
}

/** What the bench itself does for the steps that are not an object's (`open`, `take`, `check`, `calculate`, `show`, `say`). */
export interface BenchSteps {
  open(resource: string): void;
  take(what: string): void;
  check(): void;
  calculate(): void;
  show(step: Extract<Step, { readonly show: unknown }>, names: Readonly<Record<string, unknown>>): void;
  say(text: string): void;
}

export interface ToolContext {
  readonly objects: ReadonlyMap<string, BenchObject>;
  /** The touched or selected thing(s) — `a` in the tool's names. */
  readonly a: readonly Address[];
  /** The second thing of a two-thing tool — `b`. */
  readonly b: readonly Address[];
  /** The answers to the tool's `ask`, by name (a group id, a number, a text, a place, yes/no). */
  readonly choices: Readonly<Record<string, string | number | boolean | readonly Address[]>>;
  readonly groups: BenchGroupsApi;
  readonly view: BenchView;
  readonly bench: BenchSteps;
  /** 2026-12-22 (KITS, WB-KITS-1) — the kits of the bench: their series (`E12`) are names in a tool's expressions; optional. */
  readonly kits?: BenchKitSet;
}

export interface ToolOutcome {
  readonly ok: boolean;
  /** Why it could not (the kit's `why`, or a sentence of the frame). */
  readonly why: string;
  /** What is announced afterwards (the kit's `say`, worked out). */
  readonly say: string;
  /** The objects that changed (the bench took their snapshots before: one entry of undo for all). */
  readonly changed: readonly string[];
}

/** The kits of one bench, read and put together (nearest wins: kit of the world → laboratory → worksheet → task). */
export interface BenchKitSet {
  readonly toolbox: Toolbox;
  readonly tools: ReadonlyMap<string, ToolSpec>;
  readonly marks: ReadonlyMap<string, MarkKind>;
  readonly defaults: BenchDefaults;
  /** The constraints of `checks` kits by their lasting name (read by the verdicts, `verdict.ts`). */
  readonly checks: ReadonlyMap<string, Readonly<Record<string, unknown>>>;
  /** The statements of `program` kits by their lasting name (read by the program object). */
  readonly statements: ReadonlyMap<string, Readonly<Record<string, unknown>>>;
  /** What did not fit: unknown names, circles, a sixth category, a fourth level, a step no object can perform … */
  readonly notes: readonly { readonly code: string; readonly kit: string; readonly name: string }[];
  /** 2026-12-22 (KITS, WB-KITS-1) — the options of a kind of part / link kind written in a kit, or made from its `can` and the kit's
   *  actions by the rule `fromCan` of a tools kit (lasting names of tools, in the kit's order). By the kind's name. */
  readonly options?: ReadonlyMap<string, readonly string[]>;
  /** Series of standard values (`E12`), each over its decades: `ask.from` steps through them, expressions read them by name. */
  readonly series?: ReadonlyMap<string, readonly number[]>;
  /** The key sets of the calculator (`"kind": "calculator"` kits) by their lasting name — read by package CALC. */
  readonly keySets?: ReadonlyMap<string, Readonly<Record<string, unknown>>>;
}
