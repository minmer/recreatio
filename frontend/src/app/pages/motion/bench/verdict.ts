/**
 * 2026-12-22 — FREE TO SELECT, HONEST TO JUDGE (order §7; WORKBENCH.md §2 `verdict.ts`). Pure, without React, and without knowing
 * what an object is: it reads the learner's groups and their members (`BenchObject.members()`), the names and functions of the
 * objects (`BenchObject.env()`), and the author's TARGETS and goal LINES, and says per line right · close · wrong · not yet, per
 * marked piece also „not judged", the points ("7 of 8 · +1") and the ONE message of a Check.
 *
 * <code>
 *   targets   { "listeners": { "label", "places": [{ "id", "text", "loc", "words": [a, b] } | { "part" } | { "line" }],
 *                              "also": […], "not": [{ …, "why" }], "fit": 0.6, "slack": 2, "whole": false } }
 *   goal      [{ "id", "label", "about", "when", "close", "closePoints", "level": must|should|bonus|never, "points", "live", "say" }]
 *   check     { "use": "every-place", "params": { "of": "listeners" }, "fit": 0.5, "points": 4 }   a constraint of a `checks` kit
 *
 *   in a line:  groups() · members(g) · made(t) · found(t) · nearly(t) · places(t) · missing(t) · groupOf(t) · ordered(t)
 *               linked(a, b, kind) · lines() · appears(value[, tol]) · wrongStep(step1, step2, …, result)
 * </code>
 *
 * Groups are matched to targets BY CONTENT, never by name: the assignment with the best total overlap (exact, ≤ 12 groups); no group
 * serves two targets; a group that lies wholly in a target another group already serves is its PARTNER (one target split in two —
 * counted together, with a kind remark instead of a failure). A verdict belongs to a STATE (`state`): after a change the line is grey.
 * A line an object judged over its own run (a program's goal lines over time, `ownRuns`) is taken from that run, never asked against
 * the values at the end.
 */

import { appLang, t } from '../../../core/i18n';
import { compile, fieldOf, isExprError, isList, makeRecord, toNum, truth, type Env, type Expr, type KitFunction, type Val, type ValRecord } from '../expr';
import { isLive, readGoalLines, readTargetPlace, usesBench } from '../scene/goal';
import type { Address, BenchGroup, BenchMember, CalcLineView, GoalLevel, GoalLine, LineVerdict, Target, TargetPlace, Verdict } from './benchTypes';
export type { GoalLine } from './benchTypes';
import { comparePlace, positionIn, touches, common, type PlaceComparison, type Span } from './places';

/* -- the defaults (a kit, `bench-base`, gives them; these stand only where no kit is given) --------------------------------------- */

export interface VerdictDefaults {
  readonly fit: number;
  readonly slack: number;
  readonly closeShare: number;
}
/** Used only when the bench gives no `bench-base` (a test, an old question outside a laboratory) — the kit's numbers go first. */
export const VERDICT_FALLBACK: VerdictDefaults = { fit: 0.6, slack: 2, closeShare: 0.5 };

/* -- targets ------------------------------------------------------------------------------------------------------------------ */

export interface ReadTarget extends Target {
  /** The author's name for it (words of the kit), '' — then its id. */
  readonly label: string;
  /** Why a `not` place is a misunderstanding (by the place's id). */
  readonly why: Readonly<Record<string, string>>;
  /** Every place of the target counts as found when it is taken as its whole verse. */
  readonly whole: boolean;
}

const str = (v: unknown, max = 80): string => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);

function wordsIn(v: unknown, max: number): string {
  if (typeof v === 'string') return v.trim().slice(0, max);
  if (!isObj(v)) return '';
  const pick = v[appLang()] ?? v.en ?? Object.values(v).find((x) => typeof x === 'string');
  return typeof pick === 'string' ? pick.trim().slice(0, max) : '';
}

/** THE TARGETS of a task: an object by id, or a list with ids. Places without anything to find fall away. */
export function readTargets(raw: unknown, defaults: VerdictDefaults = VERDICT_FALLBACK): ReadTarget[] {
  const entries: [string, unknown][] = Array.isArray(raw) ? raw.map((x, i) => [str(isObj(x) ? x.id : '', 40) || `t${i + 1}`, x]) : isObj(raw) ? Object.entries(raw) : [];
  const out: ReadTarget[] = [];
  for (const [id, value] of entries.slice(0, 24)) {
    if (!isObj(value) || id === '' || out.some((x) => x.id === id)) continue;
    const places = (list: unknown): TargetPlace[] => (Array.isArray(list) ? list : []).slice(0, 60).flatMap((p, i) => { const x = readTargetPlace(p, i); return x === null ? [] : [x]; });
    const why: Record<string, string> = {};
    for (const [i, p] of (Array.isArray(value.not) ? value.not : []).slice(0, 60).entries()) {
      const place = readTargetPlace(p, i);
      const said = isObj(p) ? wordsIn(p.why, 200) : '';
      if (place !== null && said !== '') why[place.id] = said;
    }
    const fit = num(value.fit);
    const slack = num(value.slack);
    const target: ReadTarget = {
      id, label: wordsIn(value.label, 80), places: places(value.places), also: places(value.also), not: places(value.not), why,
      fit: fit === null ? defaults.fit : Math.max(0.05, Math.min(1, fit)), slack: slack === null ? defaults.slack : Math.max(0, Math.min(20, Math.round(slack))),
      whole: value.whole === true
    };
    if (target.places.length > 0) out.push(target);
  }
  return out;
}

/* -- the world a verdict reads --------------------------------------------------------------------------------------------------- */

export interface BenchLink { readonly kind: string; readonly a: Address; readonly b: Address }

/** What a verdict reads from the bench — all of it through the objects' own words (`members`, `env`), never their insides. */
export interface VerdictWorld {
  readonly groups: readonly BenchGroup[];
  readonly members: readonly BenchMember[];
  /** Links between things (both ends as addresses) — for `linked()`. */
  readonly links?: readonly BenchLink[];
  /** 2026-12-26 — pieces the learner marked without a group (`BenchObject.loose`): never judged, but a goal says "Right place, group missing". */
  readonly loose?: readonly Address[];
  /** The names and functions of the objects (merged `env()`); a text gives `words(text, loc)`, which places a target's words. */
  readonly names: Readonly<Record<string, Val>>;
  readonly functions: ReadonlyMap<string, KitFunction>;
  /** The calculator's lines (`lines()`, `appears`, `wrongStep`), and the calculator computing them again with one value replaced. */
  readonly calc?: readonly CalcLineView[];
  readonly recalc?: Recalc;
  /** The kit works by verses: a whole verse around a place counts as found. */
  readonly byUnit?: boolean;
  /** Where a place / a piece lies (default: `wordPlaces` — words through `words()`, parts and lines by their id). */
  readonly place?: (p: TargetPlace) => Span | null;
  readonly piece?: (at: Address) => Span | null;
  /** A line the bench measures itself (a running scene's look-back words, `measuredBy`): its truth — `null`: ask the expression here. */
  readonly measured?: (source: string) => boolean | null;
  /**
   * Lines an object judged ITSELF over its own run (WB-PROGRAM-7: a program's goal lines over time — `never both green`, `at least
   * 5 s` — which the values at the end cannot answer): their `when` and `close` are taken from there (`ownRunOf`).
   */
  readonly ownRuns?: readonly OwnRun[];
  /** Something else that belongs to the judged state (a scene's built parts, the objects' snapshots): part of the state's sign. */
  readonly extra?: string;
}

/* -- lines an object judges over its own run (WB-PROGRAM-7) ---------------------------------------------------------------------- */

/** A goal line as an object that runs judges it (`ProgramGoal`). */
export interface OwnGoal { readonly id: string; readonly label: string; readonly when: string; readonly close: string | null }
/** What its run said of the line (`GoalResult`): `null` — it could not read it (then the line is asked here). */
export interface OwnResult { readonly id: string; readonly holds: boolean | null; readonly close: boolean | null }
export interface OwnRun { readonly goals: readonly OwnGoal[]; readonly results: readonly OwnResult[] }

/** An object that judges goal lines over its own run (a program object: `goals()`, `report()`), by its shape alone. */
export interface OwnRunner {
  goals(): readonly OwnGoal[];
  report(): { readonly goals: readonly OwnResult[] } | null;
}

export const isOwnRunner = (o: unknown): o is OwnRunner => typeof o === 'object' && o !== null && typeof (o as OwnRunner).goals === 'function' && typeof (o as OwnRunner).report === 'function';

/** What such an object judged in its last run — for `VerdictWorld.ownRuns` (wait for its run first: `settled()`). */
export const ownRunOf = (o: OwnRunner): OwnRun => ({ goals: o.goals(), results: o.report()?.goals ?? [] });

/**
 * THE LINES OF A TASK THAT AN OBJECT RUNNING OVER TIME CAN JUDGE (to hand over with `setGoals`): every line whose `when` calls no
 * function of the bench, with its `close` when that calls none either. The level stays with the verdict (a `never` line is handed
 * over as written — the verdict makes its truth a fault).
 */
export function ownGoalsOf(lines: readonly GoalLine[]): OwnGoal[] {
  return lines.filter((l) => !usesBench(l.when)).map((l) => ({ id: l.id, label: l.label, when: l.when, close: l.close !== null && !usesBench(l.close) ? l.close : null }));
}

/* -- lines a running scene computes itself (its look-back words, its group functions) --------------------------------------------- */

/** An object that computes a goal line itself (a scene: `period`, `max`, `happened` over its running time) — by its shape alone. */
export interface LineMaker { line(when: string): { readonly run: () => Val } | null }

export const isLineMaker = (o: unknown): o is LineMaker => typeof o === 'object' && o !== null && typeof (o as LineMaker).line === 'function';

/** What an object gives a goal line (`BenchObject.env()`): its names and its functions. */
export interface ObjectEnv { readonly names: Readonly<Record<string, unknown>>; readonly functions: ReadonlyMap<string, unknown> }
/** An object that says its names (`BenchObject.env`), by its shape alone. */
interface EnvGiver { env(view: Pick<VerdictWorld, 'groups' | 'members'>): ObjectEnv }
const isEnvGiver = (o: unknown): o is EnvGiver => typeof o === 'object' && o !== null && typeof (o as EnvGiver).env === 'function';

/** What a source reads: the names it starts from (`led1` of `led1.i`, never what stands in quotes or after a dot) and the functions it calls. */
export function sourceWords(source: string): { readonly names: readonly string[]; readonly calls: readonly string[] } {
  const bare = source.replace(/'[^']*'|"[^"]*"/g, "''");
  const names: string[] = [];
  const calls: string[] = [];
  for (const m of bare.matchAll(/(?<![\p{L}\p{N}_.$])([\p{L}_$][\p{L}\p{N}_$]*)(?=(\s*\()?)/gu)) {
    const word = m[1]!;
    const into = m[2] === undefined ? names : calls;
    if (!into.includes(word)) into.push(word);
  }
  return { names, calls };
}

/**
 * THE LINES A SCENE MEASURES ITSELF, as `VerdictWorld.measured`: every `when`, `close` and `about` without a function of the bench is
 * compiled ONCE, now — so that what looks back follows the scene's run from here on; call it when the lines are set, before the scene
 * runs on, and keep it. A line no object can compile is asked by the verdict.
 *
 * 2026-12-24 (SCREEN-ORDER §10.3) — by THE OBJECT WHOSE NAMES THE LINE USES, not the first that compiles it (a scene compiles any line,
 * with 0 for a name it does not know): `objects` are all objects of the bench (those that are no `LineMaker` only say whose names and
 * functions are whose, through `env`). An object does not take a line that reads a name or calls a function another object has and it
 * has not; of those that may, the one that has the most of its names wins (the first on a tie). A line that reads names of two objects
 * (`led1.on && led2.on` across two scenes) is taken by none — the verdict asks it of the merged names (`mergeEnvs`). `view`: the bench's
 * groups for `env` (asked after the lines are compiled, so that a scene's group functions keep the groups they were compiled with).
 */
export function measuredBy(objects: readonly object[], lines: readonly GoalLine[], view: Pick<VerdictWorld, 'groups' | 'members'> = { groups: [], members: [] }): (source: string) => boolean | null {
  const makers = objects.filter(isLineMaker);
  const candidates = new Map<string, { readonly maker: LineMaker; readonly run: () => Val }[]>();
  for (const l of lines) for (const source of [l.when, l.close, l.about]) {
    if (source === null || candidates.has(source) || usesBench(source)) continue;
    const can: { readonly maker: LineMaker; readonly run: () => Val }[] = [];
    for (const maker of makers) {
      let made: { readonly run: () => Val } | null = null;
      try { made = maker.line(source); } catch { made = null; }
      if (made !== null) can.push({ maker, run: made.run });
    }
    candidates.set(source, can);
  }
  /* whose names and functions are whose (only when it matters: two objects that say their names) */
  const givers = objects.filter(isEnvGiver);
  const known = new Map<object, { readonly names: ReadonlySet<string>; readonly calls: ReadonlySet<string> }>();
  if (givers.length > 1) for (const g of givers) {
    let env: ObjectEnv | null = null;
    try { env = g.env(view); } catch { env = null; }
    known.set(g, { names: new Set(env === null ? [] : Object.keys(env.names)), calls: new Set(env === null ? [] : [...env.functions.keys()]) });
  }
  const compiled = new Map<string, () => Val>();
  for (const [source, can] of candidates) {
    if (can.length === 0) continue;
    if (known.size === 0) { compiled.set(source, can[0]!.run); continue; }
    const words = sourceWords(source);
    let best: { readonly run: () => Val; readonly score: number } | null = null;
    for (const c of can) {
      const own = known.get(c.maker) ?? { names: new Set<string>(), calls: new Set<string>() };
      const others = [...known].filter(([o]) => o !== c.maker).map(([, k]) => k);
      const foreign = words.names.some((n) => !own.names.has(n) && others.some((k) => k.names.has(n)))
        || words.calls.some((f) => !own.calls.has(f) && others.some((k) => k.calls.has(f)));
      if (foreign) continue;
      const score = words.names.filter((n) => own.names.has(n)).length;
      if (best === null || score > best.score) best = { run: c.run, score };
    }
    if (best !== null) compiled.set(source, best.run);
  }
  return (source) => {
    const run = compiled.get(source);
    if (run === undefined) return null;
    try { return truth(run()); } catch { return null; }
  };
}

/* -- the names and functions of several objects, merged (SCREEN-ORDER §10.3) ------------------------------------------------------- */

/** Is an answer empty (nothing found: 0, '', an empty list)? */
const emptyVal = (v: Val): boolean => v === 0 || v === '' || (isList(v) && v.length === 0);
/** One value as a key (two objects of one family give the same records: counted once). */
const valKey = (v: Val): string => { try { return JSON.stringify(v); } catch { return String(v); } };

/**
 * THE NAMES AND FUNCTIONS OF ALL OBJECTS OF A BENCH, MERGED — for `VerdictWorld.names` / `.functions` (`benchWorld`). A name two objects
 * give: the first object's, except two lists, which are put together. A function two objects give asks EVERY object: lists are put
 * together (a record two objects give alike counted once: `segments()`, `links()`, `words(t)` of the text that has `t`, `members(g)` over
 * a text and a scene), else the first answer that is not empty (not 0, '' or an empty list), else the first answer. A function only one
 * object gives is that object's, as it is. An object whose function fails is left out of that answer.
 */
export function mergeEnvs(envs: readonly (ObjectEnv | null | undefined)[]): { readonly names: Record<string, Val>; readonly functions: Map<string, KitFunction> } {
  const names: Record<string, Val> = {};
  const all = new Map<string, KitFunction[]>();
  for (const env of envs) {
    if (env == null) continue;
    for (const [k, v] of Object.entries(env.names)) {
      if (!(k in names)) { names[k] = v as Val; continue; }
      const was = names[k]!;
      if (isList(was) && isList(v)) { const seen = new Set(was.map(valKey)); names[k] = [...was, ...(v as Val[]).filter((x) => !seen.has(valKey(x)))]; }
    }
    for (const [k, fn] of env.functions) {
      if (typeof fn !== 'object' || fn === null || typeof (fn as KitFunction).run !== 'function') continue;
      const list = all.get(k) ?? [];
      if (!list.includes(fn as KitFunction)) list.push(fn as KitFunction);
      all.set(k, list);
    }
  }
  const functions = new Map<string, KitFunction>();
  for (const [k, fns] of all) {
    if (fns.length === 1) { functions.set(k, fns[0]!); continue; }
    functions.set(k, {
      min: Math.min(...fns.map((f) => f.min)),
      max: Math.max(...fns.map((f) => f.max)),
      ...(fns.some((f) => f.live === true) ? { live: true } : {}),
      run: (args) => {
        const said: Val[] = [];
        let failed: unknown = null;
        for (const f of fns) {
          if (args.length < f.min || args.length > f.max) continue;
          try { said.push(f.run(args)); } catch (e) { failed = e; }
        }
        if (said.length === 0) { if (failed !== null) throw failed; return 0; }
        if (said.every(isList)) {
          const out: Val[] = [];
          const seen = new Set<string>();
          for (const l of said as Val[][]) for (const x of l) { const key = valKey(x); if (!seen.has(key)) { seen.add(key); out.push(x); } }
          return out;
        }
        return said.find((v) => !emptyVal(v)) ?? said[0]!;
      }
    });
  }
  return { names, functions };
}

const sourceKey = (s: string): string => s.replace(/^=\s*/, '').replace(/\s+/g, ' ').trim();

/** A source's truth from the objects' own runs — `null`: none of them judged it. */
function ownTruth(runs: readonly OwnRun[] | undefined, source: string): boolean | null {
  if (runs === undefined || runs.length === 0) return null;
  const key = sourceKey(source);
  for (const r of runs) {
    for (const g of r.goals) {
      const res = r.results.find((x) => x.id === g.id);
      if (res === undefined) continue;
      if (sourceKey(g.when) === key && res.holds !== null) return res.holds;
      if (g.close !== null && sourceKey(g.close) === key && res.close !== null) return res.close;
    }
  }
  return null;
}

/**
 * PLACES IN WORDS, generically: a text's place through the goal function `words(text, loc)` of the objects (records with `w`, the
 * word in the whole text, `loc` and `n`); a member `{ t, a, b }` is words `a`…`b` of text `t`; parts and lines are one unit each.
 */
export function wordPlaces(functions: ReadonlyMap<string, KitFunction>): { readonly place: (p: TargetPlace) => Span | null; readonly piece: (at: Address) => Span | null } {
  const words = functions.get('words');
  const sizes = new Map<string, number>();
  const run = (text: string, loc: string): readonly Val[] => {
    if (words === undefined) return [];
    const v = words.run([text, loc]);
    return isList(v) ? v : [];
  };
  const sizeOf = (text: string): number => {
    let n = sizes.get(text);
    if (n === undefined) { n = run(text, '').length; sizes.set(text, n); }
    return n;
  };
  const w = (r: Val | undefined): number => (r === undefined ? NaN : toNum(fieldOf(r, 'w')));
  return {
    place: (p) => {
      if (p.part !== undefined) return { key: `part:${p.part}`, a: 0, b: 0 };
      if (p.line !== undefined) return { key: `line:${p.line}`, a: 0, b: 0 };
      if (p.text === undefined) return null;
      const recs = run(p.text, p.loc ?? '');
      if (recs.length === 0) return null;
      const first = recs[0]!;
      const last = recs[recs.length - 1]!;
      let a = w(first);
      let b = w(last);
      if (p.words !== undefined) {
        const firstLoc = fieldOf(first, 'loc');
        const lastLoc = fieldOf(last, 'loc');
        a = w(recs.find((r) => fieldOf(r, 'loc') === firstLoc && toNum(fieldOf(r, 'n')) === p.words![0]));
        b = w(recs.find((r) => fieldOf(r, 'loc') === lastLoc && toNum(fieldOf(r, 'n')) === p.words![1]));
      }
      if (!Number.isFinite(a) || !Number.isFinite(b) || b < a) return null;
      return { key: `text:${p.text}`, a, b, unit: [w(first), w(last)], size: sizeOf(p.text) };
    },
    piece: (at) => {
      const x = at.at;
      if (typeof x.t === 'string' && typeof x.a === 'number' && typeof x.b === 'number') return { key: `text:${x.t}`, a: Math.min(x.a, x.b), b: Math.max(x.a, x.b), size: sizeOf(x.t) };
      if (typeof x.part === 'string') return { key: `part:${x.part}`, a: 0, b: 0 };
      if (typeof x.line === 'string') return { key: `line:${x.line}`, a: 0, b: 0 };
      return null;
    }
  };
}

/* -- results --------------------------------------------------------------------------------------------------------------------- */

export interface PlaceResult {
  readonly id: string;
  readonly match: 'found' | 'close' | 'none';
  readonly comparison: PlaceComparison | null;
  /** Where it lies in its run (for "near the end"); the span is never shown as words. */
  readonly span: Span | null;
}

export interface TargetResult {
  readonly id: string;
  readonly label: string;
  /** The group that serves it (matched by content), and the groups it was split into besides. */
  readonly group: string | null;
  readonly partners: readonly string[];
  readonly places: readonly PlaceResult[];
  readonly found: number;
  readonly nearly: number;
  /** `not` places touched — the group is close, never right (rule 5), with the reason. */
  readonly touchedNot: readonly { readonly place: string; readonly why: string }[];
  /** The served members, in the object's order, fall on the places in the places' order. */
  readonly ordered: boolean;
}

export interface PieceVerdict {
  readonly at: Address;
  readonly group: string;
  readonly verdict: Verdict;
  /** The target and place it was compared with ('' none). */
  readonly target: string;
  readonly place: string;
  /** right/close on its target's place · `also` · in another target's place · in a `not` place · nothing speaks about it */
  readonly why: 'place' | 'also' | 'other' | 'not' | 'none';
}

/** What a calculation's lines say about a chain of steps (`wrongStep`). */
export interface CalcDiagnosis {
  /** How many steps, in order from the first, appear in the lines. */
  readonly right: number;
  readonly steps: number;
  /** The line (its number) that alone was wrong — everything after it follows from it; 0: none; -1: not recognised. */
  readonly wrongLine: number;
  /** Why a consequential error could not be recognised ('' none). */
  readonly reason: '' | 'noLines' | 'noFormula' | 'notFound';
}

/** 2026-12-26 (owner) — a marked piece lies right, but it is in no group, or in the group of something else. */
export type Stray = 'noGroup' | 'otherGroup';

export interface LineResult extends LineVerdict {
  readonly level: GoalLevel;
  readonly label: string;
  readonly live: boolean;
  /** The targets the line read (for its message), and what it read of the calculator. */
  readonly targets: readonly string[];
  readonly calc: CalcDiagnosis | null;
  /** 2026-12-26 — why a line that needs a group is not right although the place is (`null`: nothing to say). Changes no verdict and no point. */
  readonly stray: Stray | null;
}

export interface Score {
  /** Points of `must` and `should` lines got, of all of them (the full score); bonus apart — never in the denominator. */
  readonly points: number;
  readonly of: number;
  readonly bonus: number;
  readonly bonusOf: number;
}

export interface Judgement {
  readonly lines: readonly LineResult[];
  readonly targets: ReadonlyMap<string, TargetResult>;
  readonly pieces: readonly PieceVerdict[];
  readonly score: Score;
  /** Every `must` line right and no `never` line true. */
  readonly done: boolean;
  /** The state this judgement belongs to. */
  readonly state: string;
  /** The groups judged (the registry, and any a member named). */
  readonly groups: readonly BenchGroup[];
}

/* -- the state's sign ---------------------------------------------------------------------------------------------------------- */

function hash(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i += 1) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(36);
}

const sortKeys = (v: unknown): unknown => (Array.isArray(v) ? v.map(sortKeys) : isObj(v) ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, sortKeys(v[k])])) : v);

/** THE SIGN OF A STATE: the groups, the members, the links, the calculator's values and what else belongs to it — order does not matter. */
export function stateSign(world: Pick<VerdictWorld, 'groups' | 'members' | 'links' | 'calc' | 'extra' | 'ownRuns'>): string {
  const members = world.members.map((m) => JSON.stringify(sortKeys([m.group, m.at.object, m.at.at, m.fields ?? null]))).sort();
  const links = (world.links ?? []).map((l) => JSON.stringify(sortKeys([l.kind, l.a, l.b]))).sort();
  const calc = (world.calc ?? []).map((l) => `${l.n}:${l.value ?? l.error ?? ''}`);
  const own = (world.ownRuns ?? []).map((r) => r.results.map((g) => [g.id, g.holds, g.close]));
  return hash(JSON.stringify([world.groups.map((g) => g.id).sort(), members, links, calc, world.extra ?? '', ...(own.length === 0 ? [] : [own])]));
}

/** Is a verdict older than the state now (the line goes grey, "changed since the last check")? */
export const isStale = (verdict: Pick<LineVerdict, 'state'>, stateNow: string): boolean => verdict.state !== stateNow;

/* -- matching groups to targets ------------------------------------------------------------------------------------------------- */

interface Piece { readonly member: BenchMember; readonly span: Span }

/**
 * THE BEST TOTAL OVERLAP: each target gets at most one group, each group at most one target, the sum of the overlaps as high as it
 * can be. Exact (a walk over the subsets of the groups, ≤ 12 of them); a tie goes to the earlier group.
 */
export function assignGroups(score: readonly (readonly number[])[]): (number | null)[] {
  const targets = score[0]?.length ?? 0;
  const groups = Math.min(score.length, 12);
  if (targets === 0) return [];
  /* best[t][mask]: the best sum for targets t… with the groups of `mask` still free */
  const memo = new Map<number, { value: number; pick: number | null }>();
  const best = (ti: number, used: number): number => {
    if (ti >= targets) return 0;
    const key = ti * 4096 + used;
    const hit = memo.get(key);
    if (hit !== undefined) return hit.value;
    let value = best(ti + 1, used);
    let pick: number | null = null;
    for (let g = 0; g < groups; g += 1) {
      if ((used & (1 << g)) !== 0 || score[g]![ti]! <= 0) continue;
      const v = score[g]![ti]! + best(ti + 1, used | (1 << g));
      if (v > value + 1e-12) { value = v; pick = g; }
    }
    memo.set(key, { value, pick });
    return value;
  };
  best(0, 0);
  const out: (number | null)[] = [];
  let used = 0;
  for (let ti = 0; ti < targets; ti += 1) {
    const pick = memo.get(ti * 4096 + used)?.pick ?? null;
    out.push(pick);
    if (pick !== null) used |= 1 << pick;
  }
  return out;
}

/* -- the calculator's lines --------------------------------------------------------------------------------------------------- */

const near = (x: number, v: number, tol: number | null): boolean => Math.abs(x - v) <= (tol ?? Math.max(1e-9, Math.abs(v) * 1e-3));

/** Does a line hold this value? */
export function appearsIn(lines: readonly CalcLineView[], v: number, tol: number | null = null): number {
  return lines.find((l) => l.value !== null && Number.isFinite(l.value) && near(l.value, v, tol))?.n ?? 0;
}

/**
 * The lines computed again with one line's value replaced: the lines that use it (also through others) by their formula (`expr`,
 * links as `L<n>`). Gives the new values of the replaced line and of every line that follows from it; `null`: a formula is missing.
 */
function recompute(lines: readonly CalcLineView[], line: number, value: number): Map<number, number> | null {
  const values = new Map<number, number>();
  for (const l of lines) values.set(l.n, l.n === line ? value : l.value ?? NaN);
  const changed = new Map<number, number>([[line, value]]);
  /* in the order of computation: a line after every line it uses */
  const left = [...lines].filter((l) => l.n !== line);
  for (let guard = 0; guard <= lines.length && left.length > 0; guard += 1) {
    for (let i = 0; i < left.length; i += 1) {
      const l = left[i]!;
      if (l.uses.some((u) => left.some((x) => x.n === u))) continue;
      left.splice(i, 1); i -= 1;
      if (!l.uses.some((u) => changed.has(u))) continue;
      if (l.expr === undefined || l.expr === '') return null;
      const e = compile(l.expr, { known: () => true });
      if (isExprError(e)) return null;
      const env: Env = Object.create(null) as Env;
      for (const [n, v] of values) env[`L${n}`] = v;
      const v = toNum(e.run(env));
      values.set(l.n, v);
      changed.set(l.n, v);
    }
  }
  return changed;
}

/** The lines computed again by the calculator itself with line `n` given `value` (`calcLinesWith`, cogita/calc/calcModel.ts). */
export type Recalc = (n: number, value: number) => readonly CalcLineView[];

/** What changed when line `n` was given another value: the lines (other than `n`) whose value is now another one. */
function changedBy(before: readonly CalcLineView[], after: readonly CalcLineView[], n: number): Map<number, number> {
  const out = new Map<number, number>();
  for (const l of after) {
    if (l.n === n || l.value === null || !Number.isFinite(l.value)) continue;
    const was = before.find((x) => x.n === l.n)?.value ?? null;
    if (was === null || Math.abs(was - l.value) > 1e-12 * Math.max(1, Math.abs(l.value))) out.set(l.n, l.value);
  }
  return out;
}

/**
 * A CHAIN OF STEPS in the calculation (the last is the result): how many steps from the first appear, and — when one is missing —
 * the one line which, given the right value, makes everything AFTER it right (a consequential error: only that step was wrong; the
 * line itself never counts as what follows). The lines are computed again by the calculator (`recalc`), else by their `expr`.
 */
export function calcChain(lines: readonly CalcLineView[], steps: readonly number[], tol: number | null = null, recalc?: Recalc): CalcDiagnosis {
  const n = steps.length;
  if (lines.length === 0) return { right: 0, steps: n, wrongLine: -1, reason: 'noLines' };
  let right = 0;
  while (right < n && appearsIn(lines, steps[right]!, tol) > 0) right += 1;
  if (right === n) return { right, steps: n, wrongLine: 0, reason: '' };
  const expected = steps[right]!;
  const result = steps[n - 1]!;
  let formula = true;
  for (const l of lines) {
    /* the right value put into this line: does the result then follow (in this line or one that uses it)? */
    if (l.value !== null && near(l.value, expected, tol)) continue;
    const changed = recalc !== undefined ? changedBy(lines, recalc(l.n, expected), l.n) : recompute(lines, l.n, expected);
    if (changed === null) { formula = false; continue; }
    if ([...changed].some(([k, v]) => k !== l.n && Number.isFinite(v) && near(v, result, tol))) return { right, steps: n, wrongLine: l.n, reason: '' };
  }
  return { right, steps: n, wrongLine: -1, reason: formula ? 'notFound' : 'noFormula' };
}

/* -- judging ----------------------------------------------------------------------------------------------------------------------- */

export interface JudgeInput {
  readonly lines: readonly GoalLine[];
  readonly targets: readonly ReadTarget[];
  readonly world: VerdictWorld;
  readonly defaults?: VerdictDefaults;
}

const lineOrder: Readonly<Record<GoalLevel, number>> = { never: 0, must: 1, should: 2, bonus: 3 };

/** JUDGE the bench: targets matched, every line with its verdict and points, every marked piece, the score. */
export function judge(input: JudgeInput): Judgement {
  const { world } = input;
  const defaults = input.defaults ?? VERDICT_FALLBACK;
  const generic = wordPlaces(world.functions);
  const placeOf = world.place ?? generic.place;
  const pieceOf = world.piece ?? generic.piece;
  const spans = new Map<string, Span | null>();
  const placeSpan = (target: string, kind: string, p: TargetPlace): Span | null => {
    const key = `${target}|${kind}|${p.id}`;
    if (!spans.has(key)) spans.set(key, placeOf(p));
    return spans.get(key)!;
  };
  /* the groups: the registry, and any group a member names that it does not know */
  const groups: BenchGroup[] = [...world.groups];
  for (const m of world.members) if (!groups.some((g) => g.id === m.group)) groups.push({ id: m.group, kind: '', name: m.group, color: '', letter: '' });
  const pieces: Piece[] = world.members.flatMap((member) => { const span = pieceOf(member.at); return span === null ? [] : [{ member, span }]; });
  const piecesOf = (g: string): Piece[] => pieces.filter((p) => p.member.group === g);
  const ruleOf = (tg: ReadTarget, p: TargetPlace) => ({ fit: tg.fit, slack: tg.slack, whole: tg.whole || p.whole === true || world.byUnit === true });
  const compareAt = (tg: ReadTarget, p: TargetPlace, piece: Piece): PlaceComparison | null => {
    const span = placeSpan(tg.id, 'p', p);
    return span === null ? null : comparePlace(span, piece.span, ruleOf(tg, p));
  };
  const targets = input.targets;
  /* the overlap of each group with each target */
  const usable = groups.slice(0, 12);
  const overlapOf = usable.map((g) => targets.map((tg) => tg.places.reduce((s, p) => s + Math.max(0, ...piecesOf(g.id).map((pc) => {
    const c = compareAt(tg, p, pc);
    return c === null || c.match === 'none' ? 0 : c.overlap;
  })), 0)));
  const assigned = assignGroups(overlapOf);
  const served = new Map<string, string>();
  assigned.forEach((g, ti) => { if (g !== null) served.set(usable[g]!.id, targets[ti]!.id); });
  /* partners: a group nobody assigned whose pieces lie (at least half of them) in the places of one target */
  const partners = new Map<string, string[]>();
  for (const g of groups) {
    if (served.has(g.id)) continue;
    const mine = piecesOf(g.id);
    if (mine.length === 0) continue;
    const counts = targets.map((tg) => mine.filter((pc) => tg.places.some((p) => (compareAt(tg, p, pc)?.match ?? 'none') !== 'none')).length);
    const best = counts.reduce((bi, c, i) => (c > counts[bi]! ? i : bi), 0);
    const tg = targets[best];
    if (tg !== undefined && counts[best]! * 2 >= mine.length && counts[best]! > 0 && assigned[best] !== null) partners.set(tg.id, [...(partners.get(tg.id) ?? []), g.id]);
  }
  const results = new Map<string, TargetResult>();
  targets.forEach((tg, ti) => {
    const gi = assigned[ti];
    const group = gi === null || gi === undefined ? null : usable[gi]!.id;
    const mates = partners.get(tg.id) ?? [];
    const mine = [group, ...mates].flatMap((g) => (g === null ? [] : piecesOf(g)));
    const places: PlaceResult[] = tg.places.map((p) => {
      let best: PlaceComparison | null = null;
      for (const pc of mine) {
        const c = compareAt(tg, p, pc);
        if (c === null) continue;
        const rank = (x: PlaceComparison) => (x.match === 'found' ? 2 : x.match === 'close' ? 1 : 0) + x.overlap / 10;
        if (best === null || rank(c) > rank(best)) best = c;
      }
      return { id: p.id, match: best?.match ?? 'none', comparison: best, span: placeSpan(tg.id, 'p', p) };
    });
    const touchedNot = tg.not.flatMap((p) => {
      const span = placeSpan(tg.id, 'n', p);
      return span !== null && mine.some((pc) => touches(span, pc.span, tg.slack)) ? [{ place: p.id, why: tg.why[p.id] ?? '' }] : [];
    });
    /* in order: the served pieces, as the object gives them, fall on the places in their order */
    const hit = (group === null ? [] : piecesOf(group)).map((pc) => tg.places.findIndex((p) => (compareAt(tg, p, pc)?.match ?? 'none') !== 'none')).filter((i) => i >= 0);
    results.set(tg.id, {
      id: tg.id, label: tg.label, group, partners: mates, places,
      found: places.filter((p) => p.match === 'found').length, nearly: places.filter((p) => p.match === 'close').length,
      touchedNot, ordered: hit.every((x, i) => i === 0 || x >= hit[i - 1]!)
    });
  });
  /*
    2026-12-26 (owner) — RIGHT PLACE, GROUP MISSING OR WRONG: a place nothing serves yet, although a marked piece lies exactly there — in no
    group (`loose`), or in a group that is something else's. The other group counts only when the piece is not at home there (words may
    rightly belong to two groups), so nobody is told that a right piece is wrong.
  */
  const loose = (world.loose ?? []).flatMap((at) => { const s = pieceOf(at); return s === null ? [] : [s]; });
  const homeOf = (group: string): string | undefined => served.get(group) ?? [...partners.entries()].find(([, gs]) => gs.includes(group))?.[0];
  const atHome = (tg: ReadTarget, pc: Piece): boolean => tg.places.some((p) => (compareAt(tg, p, pc)?.match ?? 'none') !== 'none')
    || tg.also.some((p) => { const s = placeSpan(tg.id, 'a', p); return s !== null && common(s, pc.span) > 0; });
  const strayOf = (id: string): Stray | null => {
    const tg = targets.find((x) => x.id === id);
    const r = results.get(id);
    if (tg === undefined || r === undefined) return null;
    const open = tg.places.filter((_, i) => r.places[i]!.match === 'none');
    const lies = (p: TargetPlace, span: Span): boolean => { const ps = placeSpan(tg.id, 'p', p); return ps !== null && comparePlace(ps, span, ruleOf(tg, p)).match === 'found'; };
    if (open.some((p) => loose.some((s) => lies(p, s)))) return 'noGroup';
    const elsewhere = (pc: Piece): boolean => {
      const home = targets.find((x) => x.id === homeOf(pc.member.group));
      return home === undefined ? r.group !== null : home.id !== tg.id && !atHome(home, pc);
    };
    return open.some((p) => pieces.some((pc) => lies(p, pc.span) && elsewhere(pc))) ? 'otherGroup' : null;
  };
  /* every piece: on a place of its own target, allowed (`also`), on another's place, in a `not` place, or not judged */
  const pieceVerdicts: PieceVerdict[] = pieces.map((pc) => {
    const own = served.get(pc.member.group) ?? [...partners.entries()].find(([, gs]) => gs.includes(pc.member.group))?.[0] ?? null;
    let other: { target: string; place: string } | null = null;
    for (const tg of targets) {
      for (const p of tg.places) {
        const c = compareAt(tg, p, pc);
        if (c === null || c.match === 'none') continue;
        if (tg.id === own) return { at: pc.member.at, group: pc.member.group, verdict: c.match === 'found' ? 'right' : 'close', target: tg.id, place: p.id, why: 'place' };
        other ??= { target: tg.id, place: p.id };
      }
    }
    const ownTarget = targets.find((x) => x.id === own);
    if (ownTarget !== undefined) {
      const not = ownTarget.not.find((p) => { const s = placeSpan(ownTarget.id, 'n', p); return s !== null && touches(s, pc.span, ownTarget.slack); });
      if (not !== undefined) return { at: pc.member.at, group: pc.member.group, verdict: 'wrong', target: ownTarget.id, place: not.id, why: 'not' };
    }
    if (other !== null) return { at: pc.member.at, group: pc.member.group, verdict: 'wrong', target: other.target, place: other.place, why: 'other' };
    if (ownTarget !== undefined && ownTarget.also.some((p) => { const s = placeSpan(ownTarget.id, 'a', p); return s !== null && common(s, pc.span) > 0; })) {
      return { at: pc.member.at, group: pc.member.group, verdict: 'right', target: ownTarget.id, place: '', why: 'also' };
    }
    return { at: pc.member.at, group: pc.member.group, verdict: 'notJudged', target: own ?? '', place: '', why: 'none' };
  });

  /* -- the functions of a line ------------------------------------------------------------------------------------------------- */
  let reads = new Set<string>();
  /* the targets read by a function that asks for a group (not `places`, not `linked`) */
  let grouped = new Set<string>();
  let calcRead: CalcDiagnosis | null = null;
  let calcAsked = false;
  const lines = world.calc ?? [];
  const targetArg = (v: Val | undefined): TargetResult | undefined => { const id = typeof v === 'string' ? v : ''; reads.add(id); grouped.add(id); return results.get(id); };
  const groupArg = (v: Val | undefined): BenchGroup | undefined => { const s = typeof v === 'string' ? v : ''; return groups.find((g) => g.id === s) ?? groups.find((g) => g.name.toLocaleLowerCase() === s.toLocaleLowerCase()); };
  const memberRecord = (pc: Piece): ValRecord => {
    const fields: Record<string, Val> = { group: pc.member.group, object: pc.member.at.object, key: pc.span.key, a: pc.span.a, b: pc.span.b, words: pc.span.b - pc.span.a + 1 };
    for (const [k, v] of Object.entries(pc.member.at.at)) if ((typeof v === 'string' || typeof v === 'number') && !(k in fields)) fields[k] = v;
    for (const [k, v] of Object.entries(pc.member.fields ?? {})) if (!(k in fields)) fields[k] = v;
    return makeRecord(fields);
  };
  const lineRecord = (l: CalcLineView): ValRecord => makeRecord({ n: l.n, name: l.name, shown: l.shown, value: l.value ?? NaN, error: l.error ?? '', uses: [...l.uses] });
  const bench = new Map<string, KitFunction>([
    ['groups', { min: 0, max: 0, live: true, run: () => groups.map((g) => makeRecord({ id: g.id, name: g.name, letter: g.letter, kind: g.kind, members: piecesOf(g.id).length })) }],
    ['members', { min: 1, max: 1, live: true, run: ([g]) => { const x = groupArg(g); return x === undefined ? [] : piecesOf(x.id).map(memberRecord); } }],
    ['made', { min: 1, max: 1, live: true, run: ([x]) => (targetArg(x)?.group != null ? 1 : 0) }],
    ['found', { min: 1, max: 1, live: true, run: ([x]) => targetArg(x)?.found ?? 0 }],
    ['nearly', { min: 1, max: 1, live: true, run: ([x]) => targetArg(x)?.nearly ?? 0 }],
    ['places', { min: 1, max: 1, live: true, run: ([x]) => { reads.add(String(x)); return results.get(String(x))?.places.length ?? 0; } }],
    ['missing', { min: 1, max: 1, live: true, run: ([x]) => { const r = targetArg(x); return r === undefined ? 0 : r.places.length - r.found; } }],
    ['groupOf', { min: 1, max: 1, live: true, run: ([x]) => { const r = targetArg(x); return r?.group == null ? '' : groups.find((g) => g.id === r.group)?.name ?? ''; } }],
    ['ordered', { min: 1, max: 1, live: true, run: ([x]) => (targetArg(x)?.ordered === true ? 1 : 0) }],
    ['linked', { min: 2, max: 3, live: true, run: ([x, y, kind]) => {
      const a = targets.find((tg) => tg.id === x); const b = targets.find((tg) => tg.id === y);
      reads.add(String(x)); reads.add(String(y));
      if (a === undefined || b === undefined) return 0;
      const inside = (tg: ReadTarget, at: Address): boolean => { const s = pieceOf(at); return s !== null && tg.places.some((p) => { const ps = placeSpan(tg.id, 'p', p); return ps !== null && comparePlace(ps, s, ruleOf(tg, p)).match !== 'none'; }); };
      return (world.links ?? []).filter((l) => (typeof kind !== 'string' || kind === '' || l.kind === kind) && ((inside(a, l.a) && inside(b, l.b)) || (inside(a, l.b) && inside(b, l.a)))).length;
    } }],
    ['lines', { min: 0, max: 0, live: true, run: () => { calcAsked = true; return lines.map(lineRecord); } }],
    ['appears', { min: 1, max: 2, live: true, run: ([v, tol]) => { calcAsked = true; return appearsIn(lines, toNum(v as Val), tol === undefined ? null : toNum(tol)) > 0 ? 1 : 0; } }],
    ['wrongStep', { min: 1, max: 16, live: true, run: (args) => {
      calcAsked = true;
      const steps = args.flatMap((a) => (isList(a) ? a : [a])).map((a) => toNum(a)).filter((x) => Number.isFinite(x));
      const d = calcChain(lines, steps, null, world.recalc);
      calcRead = d;
      return d.wrongLine;
    } }]
  ]);
  /* the objects' own `groups()` and `members(g)` go first (a text's records, a scene's parts — what their authors write for); the
     bench's stand where no object has them; every other function of the bench is the bench's */
  const functions = new Map<string, KitFunction>(world.functions);
  for (const [name, f] of bench) if (!((name === 'groups' || name === 'members') && functions.has(name))) functions.set(name, f);
  const env = world.names as Env;
  const compiled = new Map<string, Expr | null>();
  const ask = (source: string): boolean => {
    /* what an object judged over its own run goes first (WB-PROGRAM-7), then what the bench measured, then the expression here */
    const own = usesBench(source) ? null : ownTruth(world.ownRuns, source);
    if (own !== null) return own;
    const measured = world.measured?.(source) ?? null;
    if (measured !== null && !usesBench(source)) return measured;
    let e = compiled.get(source);
    if (e === undefined) {
      const made = compile(source, { known: () => true, functions, lists: true });
      e = isExprError(made) ? null : made;
      compiled.set(source, e);
    }
    if (e === null) return false;
    try { return truth(e.run(env)); } catch { return false; }
  };

  const state = stateSign(world);
  const untouched = world.members.length === 0 && lines.length === 0 && (world.links ?? []).length === 0;
  const share = Math.max(0, Math.min(1, defaults.closeShare));
  const judged: LineResult[] = input.lines.map((line) => {
    reads = new Set(); grouped = new Set(); calcRead = null; calcAsked = false;
    const about = line.about === null || ask(line.about);
    const holds = about && ask(line.when);
    const nearly = about && !holds && line.close !== null && ask(line.close);
    const read = [...reads].filter((id) => results.has(id));
    const readTargets = read.map((id) => results.get(id)!);
    /* nothing made that the line reads: its targets unmade, no calculation, or a bench line on a bench where nothing is marked yet */
    const nothing = (readTargets.length > 0 && readTargets.every((r) => r.group === null)) || (calcAsked && lines.length === 0) || (untouched && usesBench(line.when));
    const touchedNot = readTargets.some((r) => r.touchedNot.length > 0);
    let verdict: Verdict;
    if (!about) verdict = 'notYet';
    else if (line.level === 'never') verdict = holds ? 'wrong' : 'right';
    else if (holds) verdict = touchedNot ? 'close' : 'right';
    else if (nearly) verdict = 'close';
    /* a bonus not got is open, never a fault (order §7.3: no reproach for what was not asked) */
    else verdict = nothing || line.level === 'bonus' ? 'notYet' : 'wrong';
    const of = line.level === 'never' ? 0 : line.points;
    const points = verdict === 'right' ? of : verdict === 'close' && line.level !== 'never' ? line.closePoints ?? of * share : 0;
    /* also when the line does not apply yet (`about: made(x)`): it read the target whose group is missing */
    const stray = line.level === 'never' || verdict === 'right' ? null
      : [...grouped].map(strayOf).reduce((was: Stray | null, x) => (was === 'noGroup' ? was : x ?? was), null);
    return {
      id: line.id, stray, verdict, points: Math.min(points, of), of, message: '', state, level: line.level, label: line.label,
      live: isLive(line), targets: read, calc: calcRead ?? (calcAsked ? { right: 0, steps: 0, wrongLine: lines.length === 0 ? -1 : 0, reason: lines.length === 0 ? 'noLines' as const : '' as const } : null)
    };
  });
  const counted = judged.filter((l) => l.level === 'must' || l.level === 'should');
  const bonus = judged.filter((l) => l.level === 'bonus');
  const score: Score = {
    points: counted.reduce((s, l) => s + l.points, 0), of: counted.reduce((s, l) => s + l.of, 0),
    bonus: bonus.reduce((s, l) => s + l.points, 0), bonusOf: bonus.reduce((s, l) => s + l.of, 0)
  };
  const done = judged.every((l) => (l.level === 'must' ? l.verdict === 'right' : l.level === 'never' ? l.verdict !== 'wrong' : true));
  const withMessages = judged.map((l) => ({ ...l, message: lineMessage(l, results, pieceVerdicts, groups, 0, input.lines.find((x) => x.id === l.id)!, null).text }));
  return { lines: withMessages, targets: results, pieces: pieceVerdicts, score, done, state, groups };
}

/* -- words ----------------------------------------------------------------------------------------------------------------------- */

/** "7 of 8 · +1" — bonus beside, never in the denominator; without bonus got, nothing about it. */
export function scoreText(s: Score): string {
  const main = t('benchVerdict.score.of', { points: round(s.points), of: round(s.of) });
  return s.bonus > 0 ? t('benchVerdict.score.withBonus', { main, bonus: round(s.bonus) }) : main;
}
const round = (x: number): string => String(Math.round(x * 100) / 100).replace('.', t('benchVerdict.decimal'));

const POSITION = ['start', 'middle', 'end'] as const;

/** The sentences a comparison gives about one target, most specific first (never the words of the solution). */
function targetSentences(r: TargetResult, pieces: readonly PieceVerdict[], groups: readonly BenchGroup[]): string[] {
  const out: string[] = [];
  const nameOf = (g: string): string => groups.find((x) => x.id === g)?.name ?? g;
  if (r.group !== null && r.partners.length > 0) out.push(t('benchVerdict.say.split', { a: nameOf(r.group), b: r.partners.map(nameOf).join(', ') }));
  for (const n of r.touchedNot) out.push(n.why !== '' ? n.why : t('benchVerdict.say.notHere'));
  if (pieces.some((p) => p.why === 'other' && (p.group === r.group || r.partners.includes(p.group)))) out.push(t('benchVerdict.say.other'));
  for (const p of r.places) {
    const c = p.comparison;
    if (p.match !== 'close' || c === null) continue;
    if (c.wholeUnit) out.push(t('benchVerdict.say.whichWords'));
    else if (c.extraStart > 0 && c.extraStart >= c.extraEnd && c.missingEnd === 0) out.push(t('benchVerdict.say.tooManyStart', { count: c.extraStart }));
    else if (c.extraEnd > 0 && c.missingStart === 0) out.push(t('benchVerdict.say.tooManyEnd', { count: c.extraEnd }));
    else if (c.missingStart > 0 && c.missingStart >= c.missingEnd) out.push(t('benchVerdict.say.missingStart', { count: c.missingStart }));
    else if (c.missingEnd > 0) out.push(t('benchVerdict.say.missingEnd', { count: c.missingEnd }));
    else out.push(t('benchVerdict.say.nearly'));
  }
  const missing = r.places.filter((p) => p.match === 'none').length;
  if (missing > 0) out.push(t('benchVerdict.say.missing', { count: missing }));
  return out;
}

/** Where the first place that is not yet found lies ("near the end") — `null`: not known. */
function whereMissing(r: TargetResult): { readonly text: string; readonly place: string } | null {
  const p = r.places.find((x) => x.match === 'none') ?? r.places.find((x) => x.match === 'close');
  if (p === undefined || p.span === null) return null;
  const at = positionIn(p.span);
  return at === null ? null : { text: t(`benchVerdict.say.where.${POSITION[at]}`), place: p.id };
}

export interface LineMessage {
  /** The first sentence (a count, the state of the line). */
  readonly main: string;
  /** The help of this step: the author's `say`, else a sentence from the comparison ('' none). */
  readonly detail: string;
  /** Help step "the place": the object moves there (never shown as words). */
  readonly reveal: TargetPlace | null;
  readonly text: string;
}

/** The words of one line at a step of help (0: the first Check; one step more only after a change). */
function lineMessage(l: LineResult, results: ReadonlyMap<string, TargetResult>, pieces: readonly PieceVerdict[], groups: readonly BenchGroup[], step: number, line: GoalLine, targets: readonly ReadTarget[] | null): LineMessage {
  const r = l.targets.map((id) => results.get(id)).find((x) => x !== undefined) ?? null;
  const label = l.label !== '' ? l.label : r !== null ? (r.label || r.id) : '';
  const name = r?.group != null ? groups.find((g) => g.id === r.group)?.name ?? label : label;
  let main: string;
  if (l.verdict === 'right') main = label === '' ? t('benchVerdict.line.right') : t('benchVerdict.line.rightLabel', { label });
  /* 2026-12-26 — the place is right: said first, instead of "nothing to judge yet" or a count */
  else if (l.stray !== null) main = label === '' ? t(`benchVerdict.stray.${l.stray}`) : t(`benchVerdict.stray.${l.stray}Label`, { label });
  else if (l.verdict === 'notYet') main = label === '' ? t('benchVerdict.line.notYet') : t('benchVerdict.line.notYetLabel', { label });
  else if (r !== null && r.group !== null) main = t('benchVerdict.line.places', { name, found: r.found, count: r.places.length });
  else if (l.level === 'never') main = label === '' ? t('benchVerdict.line.never') : t('benchVerdict.line.neverLabel', { label });
  else if (l.verdict === 'close') main = label === '' ? t('benchVerdict.line.close') : t('benchVerdict.line.closeLabel', { label });
  else main = label === '' ? t('benchVerdict.line.wrong') : t('benchVerdict.line.wrongLabel', { label });
  /* the steps of help: the author's, else the comparison's sentence, then where, then the place itself */
  const own = line.say;
  let detail = '';
  let reveal: TargetPlace | null = null;
  if (l.verdict !== 'right' && l.verdict !== 'notYet') {
    if (own.length > 0) {
      const s = own[Math.min(step, own.length - 1)]!;
      if ('text' in s) detail = s.text; else { reveal = s.place; detail = t('benchVerdict.say.look'); }
    } else if (l.calc !== null) {
      detail = calcSentence(l.calc);
    } else if (r !== null) {
      const sentences = targetSentences(r, pieces, groups);
      const where = whereMissing(r);
      if (step <= 0) detail = sentences[0] ?? '';
      else if (step === 1 || targets === null) detail = where === null ? sentences[0] ?? '' : where.text;
      else {
        const tg = targets.find((x) => x.id === r.id);
        reveal = where === null || tg === undefined ? null : tg.places.find((p) => p.id === where.place) ?? null;
        detail = reveal === null ? where?.text ?? sentences[0] ?? '' : t('benchVerdict.say.look');
      }
    }
  } else if (l.verdict === 'right' && r !== null && r.partners.length > 0) {
    detail = targetSentences(r, pieces, groups)[0] ?? '';
  }
  return { main, detail, reveal, text: detail === '' ? main : t('benchVerdict.join', { a: main, b: detail }) };
}

function calcSentence(d: CalcDiagnosis): string {
  if (d.reason === 'noLines') return t('benchVerdict.calc.noLines');
  if (d.wrongLine > 0) return t('benchVerdict.calc.consequential', { line: d.wrongLine });
  if (d.steps > 0 && d.right > 0 && d.right < d.steps) return t('benchVerdict.calc.firstRight', { count: d.right, next: d.right + 1 });
  if (d.steps > 0 && d.right === 0) return t('benchVerdict.calc.firstStep');
  return '';
}

/* -- Check ----------------------------------------------------------------------------------------------------------------------- */

export interface CheckMemory {
  /** The state of the last Check. */
  readonly state: string | null;
  /** Per line the step of help reached. */
  readonly steps: Readonly<Record<string, number>>;
  /** How many Checks — recorded, never shown as blame. */
  readonly checks: number;
  readonly last: CheckMessage | null;
}

export const NO_CHECK: CheckMemory = { state: null, steps: {}, checks: 0, last: null };

export interface CheckMessage {
  /** The line the message is about ('' : everything is right). */
  readonly line: string;
  readonly verdict: Verdict;
  readonly level: GoalLevel | null;
  /** What is already right (labels, in the author's order) — said first. */
  readonly right: readonly string[];
  readonly rightText: string;
  readonly main: string;
  readonly detail: string;
  /** A piece nothing speaks about: "I cannot judge this one…" (with the piece, so the bench can point at it). */
  readonly aside: string;
  readonly asidePiece: Address | null;
  readonly reveal: TargetPlace | null;
  readonly done: boolean;
  /** After the end only: there was more to see (a bonus not got) — never before, never as a reproach. */
  readonly more: boolean;
  readonly step: number;
}

/** The message as one text: first what is right, then the one thing to look at, then the aside. */
export const checkText = (m: CheckMessage): string => [m.rightText, m.main, m.detail, m.aside].filter((x) => x !== '').join(' ');

/**
 * ONE CHECK: the most important line that is not right — a `never` that holds, then `must`, then `should` — and what is right before
 * it. The help of `say` goes one step further only when the bench changed since the last Check; Check without a change says the same.
 */
export function check(memory: CheckMemory, judgement: Judgement, lines: readonly GoalLine[], targets: readonly ReadTarget[]): { readonly memory: CheckMemory; readonly message: CheckMessage } {
  if (memory.last !== null && memory.state === judgement.state) return { memory: { ...memory, checks: memory.checks + 1 }, message: memory.last };
  const changed = memory.state !== null && memory.state !== judgement.state;
  const ordered = judgement.lines.map((l, i) => ({ l, i })).sort((x, y) => lineOrder[x.l.level] - lineOrder[y.l.level] || x.i - y.i).map((x) => x.l);
  const open = ordered.find((l) => (l.level === 'never' ? l.verdict === 'wrong' : (l.level === 'must' || l.level === 'should') && l.verdict !== 'right'));
  const right = judgement.lines.filter((l) => l.level !== 'never' && l.verdict === 'right' && l.label !== '').map((l) => l.label);
  const rightCount = judgement.lines.filter((l) => (l.level === 'must' || l.level === 'should') && l.verdict === 'right').length;
  const all = judgement.lines.filter((l) => l.level === 'must' || l.level === 'should').length;
  const allGroups = judgement.groups;
  const aside = judgement.pieces.find((p) => p.verdict === 'notJudged') ?? null;
  const steps: Record<string, number> = { ...memory.steps };
  let message: CheckMessage;
  if (open === undefined) {
    const more = judgement.done && judgement.score.bonusOf > 0 && judgement.score.bonus < judgement.score.bonusOf;
    message = {
      line: '', verdict: 'right', level: null, right, rightText: '', main: t('benchVerdict.check.allRight'), detail: more ? t('benchVerdict.check.more') : '',
      aside: aside === null ? '' : t('benchVerdict.say.notJudged'), asidePiece: aside?.at ?? null, reveal: null, done: judgement.done, more, step: 0
    };
  } else {
    const had = steps[open.id];
    const step = had === undefined ? 0 : changed ? had + 1 : had;
    steps[open.id] = step;
    const spec = lines.find((x) => x.id === open.id)!;
    const said = lineMessage(open, judgement.targets, judgement.pieces, allGroups, step, spec, targets);
    message = {
      line: open.id, verdict: open.verdict, level: open.level, right,
      rightText: rightCount > 0 ? t('benchVerdict.check.rightCount', { count: rightCount, all }) : '',
      main: said.main, detail: said.detail, aside: aside === null ? '' : t('benchVerdict.say.notJudged'), asidePiece: aside?.at ?? null,
      reveal: said.reveal, done: false, more: false, step
    };
  }
  return { memory: { state: judgement.state, steps, checks: memory.checks + 1, last: message }, message };
}

/* -- constraints from a `checks` kit (order §7.7) ---------------------------------------------------------------------------------- */

export interface CheckUse {
  readonly use: string;
  readonly params: Readonly<Record<string, unknown>>;
  readonly fit: number | null;
  readonly slack: number | null;
  readonly points: number | null;
  readonly level: GoalLevel | null;
  readonly label: unknown;
  readonly id: string;
}

/** `{ "use": "every-place", "params": { "of": "listeners" }, "fit": 0.5, "points": 4 }` (or a list of them). */
export function readCheckUses(raw: unknown): CheckUse[] {
  return (Array.isArray(raw) ? raw : raw === undefined || raw === null ? [] : [raw]).slice(0, 24).flatMap((x, i): CheckUse[] => {
    if (!isObj(x) || str(x.use, 120) === '') return [];
    const level = ['must', 'should', 'bonus', 'never'].includes(x.level as string) ? x.level as GoalLevel : null;
    return [{ use: str(x.use, 120), params: isObj(x.params) ? x.params : {}, fit: num(x.fit), slack: num(x.slack), points: num(x.points), level, label: x.label, id: str(x.id, 40) || `c${i + 1}` }];
  });
}

/** The constraints of `checks` kit documents by their lasting names (`<ref>#<id>`, and the bare id). */
export function checksOf(docs: readonly Readonly<Record<string, unknown>>[]): Map<string, Readonly<Record<string, unknown>>> {
  const out = new Map<string, Readonly<Record<string, unknown>>>();
  for (const doc of docs) {
    const ref = str(doc.ref, 120);
    for (const c of Array.isArray(doc.checks) ? doc.checks : []) {
      if (!isObj(c) || str(c.id, 60) === '') continue;
      if (ref !== '') out.set(`${ref}#${str(c.id, 60)}`, c);
      if (!out.has(str(c.id, 60))) out.set(str(c.id, 60), c);
    }
  }
  return out;
}

/** A value of a parameter as it is written into an expression (a list: its items with commas; a text: as it stands). */
const asSource = (v: unknown): string => (Array.isArray(v) ? v.map(asSource).join(', ') : typeof v === 'number' ? String(v) : typeof v === 'string' ? v : '');

/**
 * A CONSTRAINT USED BY NAME → goal lines and the margins of its target: `{name}` in its lines stands for the parameter (written into
 * expressions as it stands; in words a target's label). `null` when the constraint is unknown or a parameter is missing (with why).
 */
export function expandCheck(use: CheckUse, checks: ReadonlyMap<string, Readonly<Record<string, unknown>>>, targets: readonly ReadTarget[] = []): { readonly lines: GoalLine[]; readonly targets: ReadTarget[]; readonly problem: string } {
  const spec = checks.get(use.use) ?? [...checks.entries()].find(([k]) => k.endsWith(`#${use.use}`))?.[1];
  if (spec === undefined) return { lines: [], targets: [...targets], problem: `unknown:${use.use}` };
  const params = (Array.isArray(spec.params) ? spec.params : []).filter(isObj);
  const values: Record<string, unknown> = {};
  for (const p of params) {
    const name = str(p.name, 40);
    const given = use.params[name] ?? p.default;
    if (given === undefined) return { lines: [], targets: [...targets], problem: `param:${use.use}.${name}` };
    values[name] = given;
  }
  const targetParams = params.filter((p) => p.type === 'target').map((p) => asSource(values[str(p.name, 40)]));
  const fill = (s: string, words: boolean): string => s.replace(/\{(\w+)\}/g, (all, name: string) => {
    if (!(name in values)) return all;
    const v = asSource(values[name]);
    if (words) { const tg = targets.find((x) => x.id === v); if (tg !== undefined && tg.label !== '') return tg.label; }
    return v;
  });
  const deep = (v: unknown, words: boolean): unknown => (typeof v === 'string' ? fill(v, words) : Array.isArray(v) ? v.map((x) => deep(x, words)) : isObj(v) ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, deep(x, words || k === 'label' || k === 'say' || k === 'text')])) : v);
  const raws = (Array.isArray(spec.lines) ? spec.lines : []).filter(isObj).map((l, i) => {
    const x = deep(wordsDeep(l), false) as Record<string, unknown>;
    return {
      ...x, id: str(x.id, 40) !== '' ? `${use.id}.${str(x.id, 40)}` : (spec.lines as unknown[]).length === 1 ? use.id : `${use.id}.${i + 1}`,
      ...(use.label === undefined ? {} : { label: use.label }), ...(use.points === null ? {} : { points: use.points }), ...(use.level === null ? {} : { level: use.level })
    };
  });
  const lines = readGoalLines(raws);
  const margins = targets.map((tg) => (targetParams.includes(tg.id) ? { ...tg, ...(use.fit === null ? {} : { fit: Math.max(0.05, Math.min(1, use.fit)) }), ...(use.slack === null ? {} : { slack: Math.max(0, Math.round(use.slack)) }) } : tg));
  return { lines, targets: margins, problem: '' };
}

/** Words of a kit (`{ en, de, pl }`) inside a line, in the app's language. */
function wordsDeep(v: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, x] of Object.entries(v)) out[k] = (k === 'label' || k === 'text') && isObj(x) ? wordsIn(x, 300) : k === 'say' && Array.isArray(x) ? x.map((s) => (isObj(s) && !('text' in s) && !('place' in s) ? wordsIn(s, 300) : isObj(s) && isObj(s.text) ? { ...s, text: wordsIn(s.text, 300) } : s)) : x;
  return out;
}

/* -- samples (order §7.6) --------------------------------------------------------------------------------------------------------- */

export interface Sample {
  readonly name: string;
  /** The state, as the object that replays it reads it (`text`: segments as in `solved.text`; `world`; or groups + members). */
  readonly state: Readonly<Record<string, unknown>>;
  /** Target or line id → the verdict expected. */
  readonly expect: Readonly<Record<string, Verdict>>;
}

const VERDICTS: readonly Verdict[] = ['right', 'close', 'wrong', 'notYet', 'notJudged'];
const verdictOf = (v: unknown): Verdict | null => { const s = str(v, 20).replace(/[\s_-]+(\w)/g, (_m, c: string) => c.toUpperCase()); return VERDICTS.includes(s as Verdict) ? s as Verdict : null; };

export function readSamples(raw: unknown): Sample[] {
  return (Array.isArray(raw) ? raw : []).slice(0, 24).flatMap((x, i): Sample[] => {
    if (!isObj(x) || !isObj(x.expect)) return [];
    const expect: Record<string, Verdict> = {};
    for (const [k, v] of Object.entries(x.expect)) { const verdict = verdictOf(v); if (verdict !== null) expect[k] = verdict; }
    const { expect: _e, name, ...state } = x;
    return Object.keys(expect).length === 0 ? [] : [{ name: str(name, 60) || `#${i + 1}`, state, expect }];
  });
}

/** A target's own verdict (as samples name it): right when every place is found and no `not` touched, close when something is. */
export function targetVerdict(r: TargetResult | undefined): Verdict {
  if (r === undefined || r.group === null) return 'notYet';
  if (r.found === r.places.length && r.touchedNot.length === 0) return 'right';
  return r.found + r.nearly > 0 ? 'close' : 'wrong';
}

/** What a judgement says for a sample's key: a target's verdict, else a line's. */
export function verdictFor(j: Judgement, key: string): Verdict | null {
  if (j.targets.has(key)) return targetVerdict(j.targets.get(key));
  return j.lines.find((l) => l.id === key)?.verdict ?? null;
}

export interface SampleNote {
  readonly code: 'mismatch' | 'noNearSample' | 'solvedNotFull';
  readonly name: string;
  readonly detail: string;
}

/**
 * THE AUTHOR'S TRIALS of the constraints: every sample gives what it expects; every target has a sample that is only nearly right
 * (that is where unfair constraints hide); `solved` reaches the full score.
 */
export function sampleNotes(targets: readonly ReadTarget[], samples: readonly Sample[], judged: readonly Judgement[], solved: Judgement | null): SampleNote[] {
  const out: SampleNote[] = [];
  samples.forEach((s, i) => {
    const j = judged[i];
    if (j === undefined) return;
    for (const [key, want] of Object.entries(s.expect)) {
      const got = verdictFor(j, key);
      if (got !== want) out.push({ code: 'mismatch', name: s.name, detail: `${key}: ${want} ≠ ${got ?? '—'}` });
    }
  });
  for (const tg of targets) if (!samples.some((s) => s.expect[tg.id] === 'close')) out.push({ code: 'noNearSample', name: tg.id, detail: '' });
  if (solved !== null && (solved.score.points < solved.score.of - 1e-9 || !solved.done)) out.push({ code: 'solvedNotFull', name: 'solved', detail: `${solved.score.points}/${solved.score.of}` });
  return out;
}

/* -- the record of a Check for the criteria (order §7.5) ----------------------------------------------------------------------------- */

/** What a Check leaves for the assessment (`workspaceEvidence.ts`): per line its verdict, the points, the bonus. */
export interface VerdictRecord {
  readonly lines: Readonly<Record<string, Verdict>>;
  readonly points: number;
  readonly of: number;
  readonly bonus: number;
  readonly done: boolean;
  readonly state: string;
}

export const verdictRecord = (j: Judgement): VerdictRecord => ({
  lines: Object.fromEntries(j.lines.map((l) => [l.id, l.verdict])), points: j.score.points, of: j.score.of, bonus: j.score.bonus, done: j.done, state: j.state
});

export function readVerdictRecord(raw: unknown): VerdictRecord | null {
  let v: unknown = raw;
  if (typeof raw === 'string') { try { v = JSON.parse(raw); } catch { return null; } }
  if (!isObj(v) || !isObj(v.lines)) return null;
  const lines: Record<string, Verdict> = {};
  for (const [k, x] of Object.entries(v.lines)) { const verdict = verdictOf(x); if (verdict !== null) lines[k] = verdict; }
  return { lines, points: num(v.points) ?? 0, of: num(v.of) ?? 0, bonus: num(v.bonus) ?? 0, done: v.done === true, state: str(v.state, 40) };
}

/**
 * TWO RECORDS OF ONE QUESTION MEET (order §9.1, "done stays done"): a Check after a change, a second device, a copy read twice. What
 * was reached stays — a line once right stays right, close stays at least close, the points and the bonus are the larger, done stays
 * done; how many points there are (`of`) and the state the record belongs to come from the younger one (`now`).
 */
export function keptRecord(before: VerdictRecord | null, now: VerdictRecord): VerdictRecord {
  if (before === null) return now;
  const lines: Record<string, Verdict> = { ...now.lines };
  for (const [k, v] of Object.entries(before.lines)) if (v === 'right' || (v === 'close' && now.lines[k] !== 'right')) lines[k] = v;
  return { lines, points: Math.max(before.points, now.points), of: now.of, bonus: Math.max(before.bonus, now.bonus), done: before.done || now.done, state: now.state };
}

/** One copy of a record as it lies in the learner's place (`ws:x|~goal:<question>|<ms>|<text>`, `workspaceState.ts`). */
export interface RecordCopy {
  readonly text: string;
  readonly at: number;
}

/**
 * ALL COPIES OF ONE RECORD TOGETHER (WB-VERDICT-15) — every Check on every device leaves one, and the place keeps them all (`chapters`
 * only grow). They are merged oldest first through `keptRecord`, ties in the order of their text, so every device gets the same record
 * whatever arrived first, and a stale device's weaker Check never undoes what another one reached. A copy that cannot be read is
 * passed over: it never replaces a readable one. `null`: none can be read.
 */
export function mergedRecord(copies: readonly RecordCopy[]): { readonly record: VerdictRecord; readonly at: number } | null {
  const sorted = copies.slice().sort((a, b) => a.at - b.at || (a.text < b.text ? -1 : a.text > b.text ? 1 : 0));
  let record: VerdictRecord | null = null;
  let at = 0;
  for (const c of sorted) {
    const r = readVerdictRecord(c.text);
    if (r === null) continue;
    record = keptRecord(record, r);
    at = c.at;
  }
  return record === null ? null : { record, at };
}

/**
 * A RECORD AS A TEXT OF AT MOST `max` CHARACTERS (WB-VERDICT-15) — an own text of a workspace is kept up to `TEXT_MAX` and cut behind
 * it, so the record is made shorter before, never cut inside its JSON. First goes what no criterion reads: the lines neither right nor
 * close (a missing line is "not right"); then the state sign (it only greys the checklist); then the close lines (only `verdict:
 * "close"` reads them); last the right lines. Each from the end, where the lines that only earlier Checks had stand. The points, the
 * bonus and done always stay (they alone are far below any limit used).
 */
export function recordText(r: VerdictRecord, max: number): string {
  const entries = Object.entries(r.lines);
  const STATE = -1;
  const rank = (v: Verdict): number => (v === 'right' ? 2 : v === 'close' ? 1 : 0);
  const ranked = (k: number): number[] => entries.flatMap(([, v], i) => (rank(v) === k ? [i] : [])).reverse();
  const order = [...ranked(0), STATE, ...ranked(1), ...ranked(2)];
  const text = (dropped: number): string => {
    const gone = new Set(order.slice(0, dropped));
    return JSON.stringify({
      lines: Object.fromEntries(entries.filter((_, i) => !gone.has(i))), points: r.points, of: r.of, bonus: r.bonus, done: r.done,
      ...(gone.has(STATE) ? {} : { state: r.state })
    });
  };
  const all = text(0);
  if (all.length <= max) return all;
  /* dropping more never makes it longer: the fewest that make it fit */
  let lo = 1;
  let hi = order.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (text(mid).length <= max) hi = mid; else lo = mid + 1;
  }
  return text(lo);
}

/* -- what a checklist shows (GoalList) ----------------------------------------------------------------------------------------------- */

export interface ShownLine {
  readonly line: GoalLine;
  /** Right now (a live line) or at the last Check (a judgement) — `null`: not checked yet. */
  readonly verdict: Verdict | null;
  readonly points: number;
  readonly of: number;
  readonly live: boolean;
  /** Judged at a Check, and the bench changed since: grey, "changed since the last check". */
  readonly stale: boolean;
  /**
   * 2026-12-26 — "Right place, group missing / wrong group", from the bench as it is NOW (also for a judgement not checked yet: the goal
   * must not stay empty; a mark without a group does not wait for a Check). It says nothing about the verdict.
   */
  readonly stray: Stray | null;
}

/**
 * THE CHECKLIST: a line that is measured (`live`) ticks from the judgement of now; a judgement (of a text, of a calculation) shows
 * the last Check — grey once the bench changed since. The score adds up what is shown; bonus beside.
 */
export function shownLines(lines: readonly GoalLine[], now: Judgement | null, checked: Judgement | null, stateNow: string | null = now?.state ?? null): { readonly lines: readonly ShownLine[]; readonly score: Score } {
  const shown = lines.map((line): ShownLine => {
    const live = isLive(line);
    const from = live ? now : checked;
    const v = from?.lines.find((l) => l.id === line.id) ?? null;
    const of = line.level === 'never' ? 0 : line.points;
    return { line, verdict: v?.verdict ?? null, points: v?.points ?? 0, of, live, stale: !live && v !== null && stateNow !== null && isStale(v, stateNow),
      stray: (now ?? checked)?.lines.find((l) => l.id === line.id)?.stray ?? null };
  });
  const counted = shown.filter((s) => s.line.level === 'must' || s.line.level === 'should');
  const bonus = shown.filter((s) => s.line.level === 'bonus');
  return {
    lines: shown,
    score: { points: counted.reduce((s, l) => s + l.points, 0), of: counted.reduce((s, l) => s + l.of, 0), bonus: bonus.reduce((s, l) => s + l.points, 0), bonusOf: bonus.reduce((s, l) => s + l.of, 0) }
  };
}
