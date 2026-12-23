/**
 * 2026-12-22 — THE PROGRAM AS A THING ON THE BENCH (WORKBENCH-ORDER.md §8.1, story 2.3): a list of LINES, each a statement of a
 * `"kind": "program"` kit — words with places for values, and what it does, described like a tool (§4.2), never programmed:
 *
 * <code>
 *   { "id": "wait", "label": { "en": "wait … s" }, "words": { "en": "wait {s}" }, "icon": "clock",
 *     "ask": [{ "name": "s", "label": { "en": "Seconds" }, "number": true, "unit": "s", "min": 0, "max": 600, "step": 0.5, "value": 1 }],
 *     "do":  [{ "wait": "s" }] }
 * </code>
 *
 * The steps a statement may do are the program's own small alphabet (`PROGRAM_STEPS`): `set` a target `to` a value, `wait`
 * seconds, wait `until` a condition, `repeat` n times / `always`, `if` … `otherwise` … `end`, `say`. Values and conditions are
 * expressions (`expr.ts`) over the names of the statement's places: a place that chooses a target stands for that target's value
 * now. No word of any statement stands in the code: everything a learner reads comes from the kit or from `program.json`.
 *
 * Pure: no React, no clock. `programRun.ts` runs it, `programObject.ts` makes it a `BenchObject`.
 */

import type { KitWords } from '../bench/benchTypes';

/* -- what a kit says ---------------------------------------------------------------------------------------------------- */

/** The program's alphabet: what a statement can do. A closed list (order §4.3 for the program); everything else is a kit. */
export const PROGRAM_STEPS = ['set', 'wait', 'until', 'repeat', 'if', 'otherwise', 'end', 'say'] as const;
export type ProgramStepName = (typeof PROGRAM_STEPS)[number];

export type ProgramStep =
  | { readonly set: string; readonly to: string }
  | { readonly wait: string }
  | { readonly until: string }
  | { readonly repeat: string }
  | { readonly if: string }
  | { readonly otherwise: true }
  | { readonly end: true }
  | { readonly say: string };

/** A place of a statement: what can be chosen there. Drawn by one choice (chips, a list, a number with its unit). */
export interface StatementPlace {
  readonly name: string;
  readonly label: string;
  /** `targets`: the things the program controls; `values`: the named values of the target chosen in the place `of`; `conditions`: the object's named conditions; a written list. */
  readonly choose: 'targets' | 'values' | 'conditions' | readonly { readonly id: string; readonly label: string }[] | null;
  readonly of: string | null;
  readonly number: boolean;
  readonly unit: string;
  readonly min: number | null;
  readonly max: number | null;
  readonly step: number | null;
  /** The first value of a new line (a number or an id) — `null`: the first choice. */
  readonly value: number | string | null;
}

export interface Statement {
  /** The lasting name: `"<kit ref>#<id>"`. */
  readonly id: string;
  /** The bare id inside its kit (the kind of a line: `kindsAt`). */
  readonly own: string;
  readonly kit: string;
  /** For the stock: „wait … s". */
  readonly label: string;
  /** For a line: „wait {s}" — `{name}` is a place; a number place shows its own unit („2 s"), so the words never repeat it. */
  readonly words: string;
  readonly icon: string;
  readonly places: readonly StatementPlace[];
  readonly do: readonly ProgramStep[];
  /** The tools offered on a touched line of this statement (lasting names), in the kit's order. */
  readonly options: readonly string[];
  /** Shapes of the block structure, from `do`. */
  readonly opens: boolean;
  readonly closes: boolean;
  readonly splits: boolean;
}

/* -- words ------------------------------------------------------------------------------------------------------------- */

/** A kit's words in the reader's language (`{ "en", "de", "pl" }` or a plain string). */
export function wordsIn(w: unknown, lang: string): string {
  if (typeof w === 'string') return w.trim();
  if (typeof w !== 'object' || w === null || Array.isArray(w)) return '';
  const o = w as Record<string, unknown>;
  const pick = o[lang] ?? o.en ?? Object.values(o).find((x) => typeof x === 'string');
  return typeof pick === 'string' ? pick.trim() : '';
}

const str = (v: unknown, max = 200): string => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const rec = (v: unknown): Record<string, unknown> => (typeof v === 'object' && v !== null && !Array.isArray(v) ? v as Record<string, unknown> : {});
const SAFE = /^[\p{L}_][\p{L}\p{N}_]*$/u;

function readStep(raw: unknown): ProgramStep | null {
  const o = rec(raw);
  if (typeof o.set === 'string' && typeof o.to === 'string') return { set: o.set, to: o.to };
  if (typeof o.wait === 'string' || typeof o.wait === 'number') return { wait: String(o.wait) };
  if (typeof o.until === 'string') return { until: o.until };
  if (typeof o.repeat === 'string' || typeof o.repeat === 'number') return { repeat: String(o.repeat) };
  if (typeof o.if === 'string') return { if: o.if };
  if (o.otherwise === true) return { otherwise: true };
  if (o.end === true) return { end: true };
  if (typeof o.say === 'string') return { say: o.say };
  return null;
}

function readPlace(raw: unknown, lang: string): StatementPlace | null {
  const o = rec(raw);
  const name = str(o.name, 40);
  if (!SAFE.test(name)) return null;
  const choose = o.choose === 'targets' || o.choose === 'values' || o.choose === 'conditions'
    ? o.choose
    : Array.isArray(o.choose) ? o.choose.map(rec).map((x) => ({ id: str(x.id, 60), label: wordsIn(x.label, lang) || str(x.id, 60) })).filter((x) => x.id !== '') : null;
  const value = typeof o.value === 'number' || typeof o.value === 'string' ? o.value : null;
  return {
    name, label: wordsIn(o.label, lang) || name, choose, of: str(o.of, 40) || null, number: o.number === true || (choose === null && o.text !== true),
    unit: wordsIn(o.unit, lang), min: num(o.min), max: num(o.max), step: num(o.step), value
  };
}

/** One statement of a `program` kit, in the reader's language (`null`: not a statement). `kit`: the kit's lasting name. */
export function readStatement(raw: unknown, kit: string, lang: string): Statement | null {
  const o = rec(raw);
  const own = str(o.id, 60);
  if (own === '') return null;
  const places = (Array.isArray(o.ask) ? o.ask : []).map((p) => readPlace(p, lang)).filter((p): p is StatementPlace => p !== null).slice(0, 6);
  const steps = (Array.isArray(o.do) ? o.do : []).map(readStep).filter((s): s is ProgramStep => s !== null).slice(0, 8);
  const words = wordsIn(o.words, lang) || wordsIn(o.label, lang) || own;
  const label = wordsIn(o.label, lang) || words.replace(/\{[^}]+\}/g, '…');
  return {
    id: own.includes('#') ? own : `${kit}#${own}`, own: own.includes('#') ? own.slice(own.indexOf('#') + 1) : own, kit, label, words,
    icon: str(o.icon, 30) || 'blocks', places, do: steps,
    options: (Array.isArray(o.options) ? o.options : []).filter((x): x is string => typeof x === 'string').slice(0, 12),
    opens: steps.some((s) => 'repeat' in s || 'if' in s), closes: steps.some((s) => 'end' in s), splits: steps.some((s) => 'otherwise' in s)
  };
}

/** The statements of one or more `program` kits (raw documents: `{ ref, kind: "program", statements: [...] }`), by lasting name. */
export function readProgramKits(kits: readonly unknown[], lang: string): Map<string, Statement> {
  const out = new Map<string, Statement>();
  for (const k of kits) {
    const o = rec(k);
    const ref = str(o.ref, 120);
    if (ref === '' || (o.kind !== undefined && o.kind !== 'program')) continue;
    for (const s of Array.isArray(o.statements) ? o.statements : []) {
      const made = readStatement(s, ref, lang);
      if (made !== null && !out.has(made.id)) out.set(made.id, made);
    }
  }
  return out;
}

/** The statements as package KITS hands them over (`BenchKitSet.statements`: lasting name → the raw record). */
export function statementsFrom(map: ReadonlyMap<string, Readonly<Record<string, unknown>>>, lang: string): Map<string, Statement> {
  const out = new Map<string, Statement>();
  for (const [id, raw] of map) {
    const kit = id.includes('#') ? id.slice(0, id.indexOf('#')) : str(rec(raw).kit, 120);
    const made = readStatement({ ...raw, id }, kit, lang);
    if (made !== null) out.set(made.id, made);
  }
  return out;
}

/* -- what a program controls ------------------------------------------------------------------------------------------- */

export interface NamedValue { readonly value: number; readonly label: string; readonly color: string }

/** A thing the program can set: a value of a part of the scene (`cars.light`), or an entry of the small table. */
export interface ProgramTarget {
  readonly id: string;
  readonly label: string;
  readonly values: readonly NamedValue[];
  readonly unit: string;
  readonly min: number | null;
  readonly max: number | null;
  readonly step: number | null;
  readonly start: number;
}

export interface ProgramCondition { readonly id: string; readonly label: string; readonly when: string }

/** A moment of a trial run: what happens by itself (a pedestrian presses the button at 10 s). */
export interface ProgramEvent { readonly at: number; readonly set: Readonly<Record<string, number>> }

/** A goal line as the program judges it over a run (the same language as `scene/goal.ts`, order §7.3). */
export interface ProgramGoal { readonly id: string; readonly label: string; readonly when: string; readonly close: string | null }

/** What the author writes for a program object (`"program": { … }` of a bench object or a question). */
export interface ProgramSpec {
  /** The scene it controls (a drawing with a world) — `null`: it writes into the table. */
  readonly drawing: unknown;
  /** Without a scene: the entries of the small table. */
  readonly table: readonly ProgramTarget[];
  /**
   * 2026-12-23 (WB-PROGRAM-13) — a program with neither a scene nor a table of its own drives a scene lying beside it on the bench
   * (`BenchObject.driven`): the one named here (its object id or name), else the first one. `null`: the first one.
   */
  readonly drive: string | null;
  /** Only these values of the scene's parts (`id.prop`) — empty: every value of every part. */
  readonly controls: readonly string[];
  /** Named values of a part's value (`"cars.light"` or a kind's prop `"ampel.light"`): what the choice shows instead of a number. */
  readonly named: Readonly<Record<string, readonly NamedValue[]>>;
  readonly conditions: readonly ProgramCondition[];
  readonly events: readonly ProgramEvent[];
  readonly goal: readonly ProgramGoal[];
  /** The lines it starts with (a task may give a half program). */
  readonly lines: readonly ProgramLine[];
  /** A fresh run: so many seconds of the scene's time, in steps of `dt`, at most `steps` statements. */
  readonly seconds: number;
  readonly dt: number;
  readonly steps: number;
  /** The link kinds between lines. */
  readonly linkKinds: readonly { readonly id: string; readonly label: string }[];
}

const PALETTE = new Set(['red', 'yellow', 'green', 'blue', 'grey', 'white', 'orange']);

function readNamed(raw: unknown, lang: string): NamedValue[] {
  return (Array.isArray(raw) ? raw : []).map(rec).flatMap((x) => {
    const value = num(x.value);
    return value === null ? [] : [{ value, label: wordsIn(x.label, lang) || String(value), color: PALETTE.has(str(x.color, 12)) ? str(x.color, 12) : '' }];
  }).slice(0, 12);
}

/** The program spec from loose JSON — tolerant, every key optional. */
export function readProgramSpec(raw: unknown, lang: string): ProgramSpec {
  const o = rec(raw);
  const table = (Array.isArray(o.table) ? o.table : []).map(rec).flatMap((x): ProgramTarget[] => {
    const id = str(x.name, 40);
    if (!SAFE.test(id)) return [];
    return [{ id, label: wordsIn(x.label, lang) || id, values: readNamed(x.values, lang), unit: wordsIn(x.unit, lang), min: num(x.min), max: num(x.max), step: num(x.step), start: num(x.value) ?? 0 }];
  }).slice(0, 16);
  const named: Record<string, NamedValue[]> = {};
  for (const [k, v] of Object.entries(rec(o.named))) named[k] = readNamed(v, lang);
  const goals = (Array.isArray(o.goal) ? o.goal : []).map(rec).map((g, i): ProgramGoal => ({
    id: str(g.id, 40) || `g${i + 1}`, label: wordsIn(g.label, lang), when: str(g.when, 600), close: str(g.close, 600) || null
  })).filter((g) => g.when !== '').slice(0, 24);
  return {
    drawing: o.drawing ?? null, table,
    drive: str(o.drive, 80) || null,
    controls: (Array.isArray(o.controls) ? o.controls : []).filter((x): x is string => typeof x === 'string').slice(0, 40),
    named,
    conditions: (Array.isArray(o.conditions) ? o.conditions : []).map(rec).map((c) => ({ id: str(c.id, 40), label: wordsIn(c.label, lang), when: str(c.when, 600) })).filter((c) => c.id !== '' && c.when !== ''),
    events: (Array.isArray(o.events) ? o.events : []).map(rec).flatMap((e) => {
      const at = num(e.at);
      const set: Record<string, number> = {};
      for (const [k, v] of Object.entries(rec(e.set))) if (typeof v === 'number' && Number.isFinite(v)) set[k] = v;
      return at === null ? [] : [{ at, set }];
    }).slice(0, 40),
    goal: goals,
    lines: readLines(o.lines),
    seconds: Math.max(1, Math.min(600, num(o.seconds) ?? 30)),
    dt: Math.max(0.01, Math.min(1, num(o.dt) ?? 0.1)),
    steps: Math.max(10, Math.min(1_000_000, Math.round(num(o.steps) ?? 100_000))),
    linkKinds: (Array.isArray(o.linkKinds) ? o.linkKinds : []).map(rec).map((x) => ({ id: str(x.id, 40), label: wordsIn(x.label, lang) || str(x.id, 40) })).filter((x) => x.id !== '')
  };
}

/* -- the learner's lines ----------------------------------------------------------------------------------------------- */

/** One line: a statement with the values of its places, and a note. */
export interface ProgramLine {
  readonly id: string;
  /** The statement's lasting name. */
  readonly st: string;
  readonly v: Readonly<Record<string, number | string>>;
  readonly note?: string;
}

/** A line in a group (groups belong to the bench: `BenchGroup`), and a link between two lines. */
export interface LineMark { readonly group: string; readonly line: string; readonly fields?: Readonly<Record<string, string>> }
export interface LineLink { readonly id: string; readonly a: string; readonly b: string; readonly kind: string }

/** What a program object stores (with the bench, version 1). */
export interface ProgramState {
  readonly v: 1;
  readonly lines: readonly ProgramLine[];
  readonly marks: readonly LineMark[];
  readonly links: readonly LineLink[];
}

export const MAX_LINES = 200;

export function readLines(raw: unknown): ProgramLine[] {
  const seen = new Set<string>();
  return (Array.isArray(raw) ? raw : []).map(rec).flatMap((x, i): ProgramLine[] => {
    /* 2026-12-23 — a statement written as a reference ("@lab/lights#on") is its lasting name */
    const st = str(x.st, 160).replace(/^@/, '');
    if (st === '') return [];
    let id = str(x.id, 40) || `l${i + 1}`;
    while (seen.has(id)) id = `${id}x`;
    seen.add(id);
    const v: Record<string, number | string> = {};
    for (const [k, val] of Object.entries(rec(x.v))) if ((typeof val === 'number' && Number.isFinite(val)) || typeof val === 'string') v[k.slice(0, 40)] = typeof val === 'string' ? val.slice(0, 120) : val;
    const note = str(x.note, 400);
    return [{ id, st, v, ...(note === '' ? {} : { note }) }];
  }).slice(0, MAX_LINES);
}

/** A stored state, read tolerantly (an unknown shape is an empty program). */
export function readProgramState(raw: unknown): ProgramState {
  const o = rec(raw);
  const lines = readLines(o.lines);
  const ids = new Set(lines.map((l) => l.id));
  return {
    v: 1, lines,
    marks: (Array.isArray(o.marks) ? o.marks : []).map(rec).flatMap((m) => {
      const group = str(m.group, 60);
      const line = str(m.line, 40);
      if (group === '' || !ids.has(line)) return [];
      const fields: Record<string, string> = {};
      for (const [k, v] of Object.entries(rec(m.fields))) if (typeof v === 'string') fields[k.slice(0, 40)] = v.slice(0, 200);
      return [{ group, line, ...(Object.keys(fields).length === 0 ? {} : { fields }) }];
    }),
    links: (Array.isArray(o.links) ? o.links : []).map(rec).flatMap((l) => {
      const a = str(l.a, 40);
      const b = str(l.b, 40);
      return ids.has(a) && ids.has(b) && a !== b ? [{ id: str(l.id, 40) || `k${a}${b}`, a, b, kind: str(l.kind, 40) }] : [];
    })
  };
}

/** A new line of a statement, with the first values of its places. */
export function newLine(st: Statement, id: string, targets: readonly ProgramTarget[], conditions: readonly ProgramCondition[]): ProgramLine {
  const v: Record<string, number | string> = {};
  for (const p of st.places) {
    if (p.value !== null) { v[p.name] = p.value; continue; }
    if (p.choose === 'targets') { if (targets[0] !== undefined) v[p.name] = targets[0].id; continue; }
    if (p.choose === 'conditions') { if (conditions[0] !== undefined) v[p.name] = conditions[0].id; continue; }
    if (p.choose === 'values') {
      const of = p.of === null ? undefined : targets.find((t) => t.id === v[p.of!]);
      v[p.name] = of?.values[0]?.value ?? of?.start ?? 0;
      continue;
    }
    if (Array.isArray(p.choose)) { const first = (p.choose as readonly { id: string }[])[0]; if (first !== undefined) v[p.name] = first.id; continue; }
    v[p.name] = p.min ?? 0;
  }
  return { id, st: st.id, v };
}

/* -- the shape of the blocks ------------------------------------------------------------------------------------------- */

export interface LineShape {
  /** How deep the line stands (0: top). */
  readonly depth: number;
  /** For an opening line: the index of its `end` (`lines.length`: not closed); for `otherwise`/`end`: the index of the opening line. */
  readonly match: number;
  /** For an opening line: the index of its `otherwise` (-1: none). */
  readonly split: number;
  /** What is wrong with this line: an `end` without a block, an `otherwise` outside an `if`, a block not closed, a statement not in the kits. */
  readonly problem: 'lonelyEnd' | 'lonelyOtherwise' | 'notClosed' | 'unknown' | null;
}

/** The blocks: which line opens, splits and closes which — and what does not fit (it is shown, never refused). */
export function shapeOf(lines: readonly ProgramLine[], statements: ReadonlyMap<string, Statement>): LineShape[] {
  const out: { depth: number; match: number; split: number; problem: LineShape['problem'] }[] = lines.map(() => ({ depth: 0, match: -1, split: -1, problem: null }));
  const open: number[] = [];
  lines.forEach((l, i) => {
    const st = statements.get(l.st);
    const me = out[i]!;
    if (st === undefined) { me.depth = open.length; me.problem = 'unknown'; return; }
    if (st.closes) {
      const at = open.pop();
      me.depth = open.length;
      if (at === undefined) { me.problem = 'lonelyEnd'; return; }
      out[at]!.match = i;
      me.match = at;
      return;
    }
    if (st.splits) {
      const at = open[open.length - 1];
      me.depth = Math.max(0, open.length - 1);
      const ifs = at !== undefined && (statements.get(lines[at]!.st)?.do.some((s) => 'if' in s) ?? false);
      if (at === undefined || !ifs || out[at]!.split >= 0) { me.problem = 'lonelyOtherwise'; return; }
      out[at]!.split = i;
      me.match = at;
      return;
    }
    me.depth = open.length;
    if (st.opens) open.push(i);
  });
  for (const at of open) { out[at]!.match = lines.length; out[at]!.problem = 'notClosed'; }
  return out;
}

/* -- the words of a line ----------------------------------------------------------------------------------------------- */

export type WordPiece = { readonly text: string } | { readonly place: StatementPlace; readonly shown: string };

/** What a value of a place shows: the target's name, the named value, the number with its unit, the condition's name. */
export function placeShown(p: StatementPlace, line: ProgramLine, targets: readonly ProgramTarget[], conditions: readonly ProgramCondition[], fmtNum: (n: number) => string): string {
  const v = line.v[p.name];
  if (v === undefined) return '…';
  if (p.choose === 'targets') return targets.find((t) => t.id === v)?.label ?? String(v);
  if (p.choose === 'conditions') return conditions.find((c) => c.id === v)?.label ?? String(v);
  if (Array.isArray(p.choose)) return (p.choose as readonly { id: string; label: string }[]).find((c) => c.id === v)?.label ?? String(v);
  if (p.choose === 'values' && typeof v === 'number') {
    const of = p.of === null ? undefined : targets.find((t) => t.id === line.v[p.of!]);
    const named = of?.values.find((x) => x.value === v);
    if (named !== undefined) return named.label;
    return `${fmtNum(v)}${of?.unit ? ` ${of.unit}` : ''}`;
  }
  return typeof v === 'number' ? `${fmtNum(v)}${p.unit === '' ? '' : ` ${p.unit}`}` : v;
}

/** The words of a line in pieces: text, and the places with what they show. */
export function piecesOf(line: ProgramLine, st: Statement, targets: readonly ProgramTarget[], conditions: readonly ProgramCondition[], fmtNum: (n: number) => string): WordPiece[] {
  const out: WordPiece[] = [];
  const re = /\{([^}]+)\}/g;
  let from = 0;
  /* the unit a place just showed ("2 s"): words that say it again right after the place ("wait {s} s") do not repeat it */
  let shownUnit = '';
  const text = (s: string): void => {
    let x = s;
    if (shownUnit !== '') {
      const esc = shownUnit.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      x = x.replace(new RegExp(`^\\s*${esc}(?=$|[\\s.,;:!?)])`), '');
    }
    shownUnit = '';
    if (x !== '') out.push({ text: x });
  };
  for (let m = re.exec(st.words); m !== null; m = re.exec(st.words)) {
    if (m.index > from) text(st.words.slice(from, m.index));
    const place = st.places.find((p) => p.name === m![1]);
    if (place === undefined) { out.push({ text: m[0] }); shownUnit = ''; }
    else {
      const shown = placeShown(place, line, targets, conditions, fmtNum);
      out.push({ place, shown });
      const unit = numberLimits(place, line, targets).unit;
      shownUnit = unit !== '' && shown.endsWith(` ${unit}`) ? unit : '';
    }
    from = m.index + m[0].length;
  }
  if (from < st.words.length) text(st.words.slice(from));
  /* A place the words forget still shows. */
  for (const p of st.places) if (!out.some((x) => 'place' in x && x.place.name === p.name)) out.push({ text: ' ' }, { place: p, shown: placeShown(p, line, targets, conditions, fmtNum) });
  return out;
}

/** The words of a line as one text (for the screen reader, Find, the chip). */
export const lineText = (pieces: readonly WordPiece[]): string => pieces.map((x) => ('text' in x ? x.text : x.shown)).join('').replace(/\s+/g, ' ').trim();

/** The words of a place's possible choices (for one choice drawn by the frame or by the view). */
export function choicesOf(p: StatementPlace, line: ProgramLine, targets: readonly ProgramTarget[], conditions: readonly ProgramCondition[]): { readonly id: string | number; readonly label: string; readonly color?: string }[] | null {
  if (p.choose === 'targets') return targets.map((t) => ({ id: t.id, label: t.label }));
  if (p.choose === 'conditions') return conditions.map((c) => ({ id: c.id, label: c.label }));
  if (Array.isArray(p.choose)) return (p.choose as readonly { id: string; label: string }[]).map((c) => ({ id: c.id, label: c.label }));
  if (p.choose === 'values') {
    const of = p.of === null ? undefined : targets.find((t) => t.id === line.v[p.of!]);
    if (of !== undefined && of.values.length > 0) return of.values.map((x) => ({ id: x.value, label: x.label, ...(x.color === '' ? {} : { color: x.color }) }));
  }
  return null;
}

/** The limits of a number place: its own, or (for `values` without names) the target's. */
export function numberLimits(p: StatementPlace, line: ProgramLine, targets: readonly ProgramTarget[]): { readonly min: number | null; readonly max: number | null; readonly step: number | null; readonly unit: string } {
  const of = p.choose === 'values' && p.of !== null ? targets.find((t) => t.id === line.v[p.of!]) : undefined;
  return of === undefined ? { min: p.min, max: p.max, step: p.step, unit: p.unit } : { min: of.min, max: of.max, step: of.step, unit: of.unit };
}

/** Words of a kit as the bench reads them (re-exported for the object). */
export type { KitWords };
