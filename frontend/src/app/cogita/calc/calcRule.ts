/**
 * 2026-12-22 — WHICH CALCULATOR A FIELD GETS (WORKBENCH-ORDER.md §10.3). Pure.
 *
 * <code>
 *   "calculator": true                     the keys of the laboratory or the base, else "school" as the world has it
 *   "calculator": "basic"                  a key set by its name — a set of the world (kit of kind "calculator") before the original
 *   "calculator": { "keys": "school", "also": ["sin", "log"], "constants": [{ "name": "g", "value": 9.81, "unit": "m/s²" }] }
 *   "calculator": false                    mental arithmetic
 * </code>
 *
 * It may stand on a question, a task, a laboratory, a worksheet or the settings of a base: THE NEAREST WINS, and what is written goes
 * before the rule. Nothing written anywhere: whenever a number is asked for (a question of form `number`, a gap whose answer is a
 * number, a number field on a bench or in a lesson) the calculator is there, otherwise not — the same everywhere, also in contests.
 */

import basic from './keys/basic.json';
import school from './keys/school.json';
import science from './keys/science.json';
import { CALC_KEYS, isCalcKey, type CalcConstant, type CalcKey } from './calcEdit';
import type { CalcLang } from './calcModel';

export type CalcSetting = boolean | string | { readonly keys?: string; readonly also?: readonly string[]; readonly constants?: readonly CalcConstant[] };

const isObj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);

function readConstants(raw: unknown): CalcConstant[] {
  if (!Array.isArray(raw)) return [];
  const out: CalcConstant[] = [];
  for (const one of raw) {
    if (!isObj(one) || typeof one.name !== 'string' || one.name.trim() === '' || typeof one.value !== 'number' || !Number.isFinite(one.value)) continue;
    out.push({ name: one.name.trim().slice(0, 12), value: one.value, ...(typeof one.unit === 'string' && one.unit !== '' ? { unit: one.unit.slice(0, 20) } : {}) });
  }
  return out.slice(0, 12);
}

/** What is written — `undefined`: nothing (the rule decides). */
export function readCalcSetting(raw: unknown): CalcSetting | undefined {
  if (raw === true || raw === 'true') return true;
  if (raw === false || raw === 'false') return false;
  if (typeof raw === 'string') return raw.trim() === '' ? undefined : raw.trim();
  if (isObj(raw)) {
    const keys = typeof raw.keys === 'string' && raw.keys.trim() !== '' ? raw.keys.trim() : undefined;
    const also = Array.isArray(raw.also) ? raw.also.filter((x): x is string => typeof x === 'string') : [];
    const constants = readConstants(raw.constants);
    return { ...(keys === undefined ? {} : { keys }), ...(also.length > 0 ? { also } : {}), ...(constants.length > 0 ? { constants } : {}) };
  }
  return undefined;
}

/** Words as a kit writes them. */
type Words = string | { readonly en?: string; readonly de?: string; readonly pl?: string };

/** A key set (an original of the app, or a kit of kind `calculator` in the world). */
export interface CalcKeySet {
  readonly ref: string;
  readonly name: Words;
  readonly keys: ReadonlySet<CalcKey>;
  readonly constants: readonly CalcConstant[];
  readonly angle: 'deg' | 'rad';
  /** Keys it names that no calculator has (the import check says them). */
  readonly unknown: readonly string[];
}

export const wordsIn = (w: Words, lang: CalcLang): string => (typeof w === 'string' ? w : w[lang] ?? w.en ?? w.pl ?? w.de ?? '');

/** A key set as written — null when it is none. */
export function readKeySet(raw: unknown): CalcKeySet | null {
  if (!isObj(raw) || !Array.isArray(raw.keys)) return null;
  const named = raw.keys.filter((x): x is string => typeof x === 'string');
  const name: Words = typeof raw.name === 'string' || isObj(raw.name) ? (raw.name as Words) : typeof raw.ref === 'string' ? raw.ref : '';
  return {
    ref: typeof raw.ref === 'string' ? raw.ref : '', name, keys: new Set(named.filter(isCalcKey)), constants: readConstants(raw.constants),
    angle: raw.angle === 'rad' ? 'rad' : 'deg', unknown: named.filter((k) => !isCalcKey(k))
  };
}

/** The originals of the app — copied into a world like kits; a world's set of the same name goes first. */
export const SHIPPED_KEY_SETS: ReadonlyMap<string, CalcKeySet> = new Map(
  [basic, school, science].map((raw) => readKeySet(raw)).filter((k): k is CalcKeySet => k !== null).map((k) => [k.ref, k])
);
export const SHIPPED_KEY_SET_DOCS: readonly Readonly<Record<string, unknown>>[] = [basic, school, science];

/** Finds a key set of the world by its lasting name (a kit of kind `calculator`); `undefined`: the world has none. */
export type KeySetLookup = (name: string) => unknown;

/** A key set by its name: the world's first, then the original. */
export function keySetNamed(name: string, lookup?: KeySetLookup): CalcKeySet | null {
  const own = lookup?.(name);
  const read = own === undefined ? null : readKeySet(own);
  if (read !== null) return read;
  return SHIPPED_KEY_SETS.get(name.replace(/^@/, '')) ?? null;
}

const SCHOOL = (lookup?: KeySetLookup): CalcKeySet => keySetNamed('school', lookup) ?? SHIPPED_KEY_SETS.get('school')!;

/** The levels a setting may stand on, nearest first. */
export const CALC_LEVELS = ['question', 'task', 'lab', 'worksheet', 'base'] as const;
export type CalcLevel = (typeof CALC_LEVELS)[number];

export interface CalcLayer {
  readonly level: CalcLevel;
  /** As written (`readCalcSetting` reads it). */
  readonly calculator?: unknown;
}

export interface CalcDecision {
  readonly on: boolean;
  readonly keys: CalcKeySet;
  /** Where it was decided: the level whose setting counted, or the rule ("a number is asked for"). */
  readonly from: CalcLevel | 'rule';
  /** A key set named that exists nowhere (the screen falls back to "school"). */
  readonly missing: string | null;
}

function withExtras(base: CalcKeySet, also: readonly string[], constants: readonly CalcConstant[]): CalcKeySet {
  if (also.length === 0 && constants.length === 0) return base;
  const keys = new Set(base.keys);
  for (const k of also) if (isCalcKey(k)) keys.add(k);
  return { ...base, keys, constants: [...base.constants, ...constants.filter((c) => !base.constants.some((b) => b.name === c.name))], unknown: [...base.unknown, ...also.filter((k) => !isCalcKey(k))] };
}

/**
 * THE DECISION for one field: the layers (any order — sorted by level, nearest first; on one level the first given wins), whether a
 * number is asked for, and where the world's key sets are found.
 */
export function decideCalc(layers: readonly CalcLayer[], asks: boolean, lookup?: KeySetLookup): CalcDecision {
  const rank = (l: CalcLevel): number => CALC_LEVELS.indexOf(l);
  const written = layers
    .map((l, i) => ({ level: l.level, i, setting: readCalcSetting(l.calculator) }))
    .filter((l): l is { level: CalcLevel; i: number; setting: CalcSetting } => l.setting !== undefined)
    .sort((a, b) => rank(a.level) - rank(b.level) || a.i - b.i);
  const first = written[0];
  if (first === undefined) return { on: asks, keys: SCHOOL(lookup), from: 'rule', missing: null };
  if (first.setting === false) return { on: false, keys: SCHOOL(lookup), from: first.level, missing: null };
  /* the keys named further out (for `true` and for an object without its own `keys`) */
  const outer = (): { keys: CalcKeySet; missing: string | null } => {
    for (const w of written.slice(1)) {
      const s = w.setting;
      const name = typeof s === 'string' ? s : typeof s === 'object' ? s.keys : undefined;
      if (name === undefined) continue;
      const found = keySetNamed(name, lookup);
      return found === null ? { keys: SCHOOL(lookup), missing: name } : { keys: found, missing: null };
    }
    return { keys: SCHOOL(lookup), missing: null };
  };
  const s = first.setting;
  if (s === true) { const o = outer(); return { on: true, keys: o.keys, from: first.level, missing: o.missing }; }
  if (typeof s === 'string') {
    const found = keySetNamed(s, lookup);
    return { on: true, keys: found ?? SCHOOL(lookup), from: first.level, missing: found === null ? s : null };
  }
  const base = s.keys === undefined ? outer() : (() => { const f = keySetNamed(s.keys!, lookup); return f === null ? { keys: SCHOOL(lookup), missing: s.keys! } : { keys: f, missing: null }; })();
  return { on: true, keys: withExtras(base.keys, s.also ?? [], s.constants ?? []), from: first.level, missing: base.missing };
}

/* -- is a number asked for? --------------------------------------------------------------------------------------------------- */

const NUMBER = /^\s*[-−+]?(\d+([.,]\d*)?|[.,]\d+)(\s*[·×*]\s*10\s*\^?\s*[-−]?\d+)?\s*$/;
/** Is this answer a number ("12", "0,25", "−3.5")? */
export const isNumberAnswer = (text: string): boolean => NUMBER.test(text);

/** The answer of a card, as far as the rule needs it (`AnswerSpec` of `cardBasics.ts`). */
interface AnswerLike {
  readonly form: string;
  readonly accepted?: readonly string[];
  readonly gaps?: readonly { readonly accepted: readonly string[]; readonly choices?: readonly string[] }[];
}

/** Does this question ask for a number: form `number`, or a gap whose answer is a number (a gap to choose from does not)? */
export function cardAsksNumber(answer: AnswerLike): boolean {
  if (answer.form === 'number') return true;
  if (answer.form !== 'gap') return false;
  if (answer.gaps !== undefined) return answer.gaps.some((g) => (g.choices === undefined || g.choices.length === 0) && isNumberAnswer(g.accepted[0] ?? ''));
  return isNumberAnswer(answer.accepted?.[0] ?? '');
}

/** Is gap `i` a number field (typed, its answer a number)? */
export const gapAsksNumber = (gap: { readonly accepted: readonly string[]; readonly choices?: readonly string[] }): boolean =>
  (gap.choices === undefined || gap.choices.length === 0) && isNumberAnswer(gap.accepted[0] ?? '');

/**
 * 2026-12-27 (owner: "the learner must see at once whether a task is to be estimated, calculated in the head, or done with the
 * calculator") — THE QUESTION'S `"mode"`: a small label beside the answer. It also says whether the calculator is there when the
 * question does not say `"calculator"` itself; without a mode: no label, the calculator as ever.
 */
export const QUESTION_MODES = ['estimate', 'mental', 'calculator'] as const;
export type QuestionMode = (typeof QUESTION_MODES)[number];
export const readQuestionMode = (raw: unknown): QuestionMode | undefined => QUESTION_MODES.find((m) => m === raw);

/** What a question says about its calculator: `"calculator"` as written, else what its mode means; `undefined`: nothing. */
export function calcOfQuestion(data: Readonly<Record<string, unknown>>): unknown {
  if (data.calculator !== undefined && data.calculator !== null && data.calculator !== '') return data.calculator;
  const mode = readQuestionMode(data.mode);
  return mode === undefined ? undefined : mode === 'calculator';
}

/** The key `calculator` a card carries (cards.ts copies it from the question). */
export const ownCalcOf = (card: object): unknown => (card as { readonly calculator?: unknown }).calculator;

/** The keys in the order of the keypad (the key set says which, the calculator says where). */
export const keysInOrder = (keys: ReadonlySet<CalcKey>): CalcKey[] => CALC_KEYS.filter((k) => keys.has(k));

/**
 * 2026-12-24 (SCREEN-ORDER §6) — ONE CALCULATOR FOR SEVERAL TASKS AT ONCE: all open tasks of a bench count at the same time, so its
 * calculator offers the UNION of their keys and constants. Nothing written on any: `undefined` (the rule decides). Every one `false`:
 * `false`. A `true` among them keeps the rule's keys and adds the others' (`also`).
 */
export function unionCalcSettings(raws: readonly unknown[], lookup?: KeySetLookup): CalcSetting | undefined {
  const settings = raws.map(readCalcSetting).filter((s): s is CalcSetting => s !== undefined);
  if (settings.length === 0) return undefined;
  if (settings.length === 1) return settings[0];
  const on = settings.filter((s) => s !== false);
  if (on.length === 0) return false;
  const keys = new Set<string>();
  const constants: CalcConstant[] = [];
  let base: string | undefined;
  let ruled = false;
  for (const s of on) {
    if (s === true) { ruled = true; continue; }
    const name = typeof s === 'string' ? s : s.keys;
    const set = name === undefined ? null : keySetNamed(name, lookup);
    if (name !== undefined && base === undefined && set !== null) base = name;
    for (const k of set?.keys ?? []) keys.add(k);
    if (typeof s === 'object') {
      for (const k of s.also ?? []) keys.add(k);
      for (const c of s.constants ?? []) if (!constants.some((x) => x.name === c.name)) constants.push(c);
    }
    for (const c of set?.constants ?? []) if (!constants.some((x) => x.name === c.name)) constants.push(c);
  }
  return { ...(ruled || base === undefined ? {} : { keys: base }), also: [...keys], ...(constants.length === 0 ? {} : { constants: constants.slice(0, 12) }) };
}
