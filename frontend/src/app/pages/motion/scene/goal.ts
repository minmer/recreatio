/**
 * 2026-12-21 — THE GOAL OF A SCENE TASK, LINE BY LINE (A4, B3). `"goal"` is one condition, or a list of lines that are joined
 * by `&&`:
 * <code>
 *   "goal": "between(period(led1.i), 0.8, 1.2) && !happened(any(things, damaged))"
 *   "goal": [{ "when": "between(period(led1.i), 0.8, 1.2)", "label": "miga raz na sekundę" }, { "when": "!happened(any(things, damaged))" }]
 * </code>
 * Grading stays one condition over a fresh run (`sceneTask.ts`); this file only cuts it into lines and says what a line asks
 * (`clauseOf`) so that the checklist of the workbench (`GoalList.tsx`) can mark each one while the scene runs. Pure.
 */

import { appLang } from '../../../core/i18n';
import type { GoalLevel, GoalLine, TargetPlace } from '../bench/benchTypes';
import { MEASURES } from './measure';

export interface GoalPart {
  /** The condition of this line. */
  readonly when: string;
  /** The author's words for it ('' — the app says it from the condition). */
  readonly label: string;
}

const str = (v: unknown, max: number): string => (typeof v === 'string' ? v.trim().slice(0, max) : '');

/** Where a text is at the top level (not inside brackets or quotes): the places of `sep`. */
function topLevel(s: string, sep: string): number[] {
  const at: number[] = [];
  let depth = 0;
  let quote = '';
  for (let i = 0; i < s.length; i += 1) {
    const c = s[i]!;
    if (quote !== '') { if (c === quote) quote = ''; continue; }
    if (c === '"' || c === "'") quote = c;
    else if (c === '(' || c === '[' || c === '{') depth += 1;
    else if (c === ')' || c === ']' || c === '}') depth -= 1;
    else if (depth === 0 && s.startsWith(sep, i)) { at.push(i); i += sep.length - 1; }
  }
  return at;
}

/** A text cut at `sep` where it stands at the top level. */
export function splitTop(s: string, sep: string): string[] {
  const out: string[] = [];
  let from = 0;
  for (const i of topLevel(s, sep)) { out.push(s.slice(from, i)); from = i + sep.length; }
  out.push(s.slice(from));
  return out.map((x) => x.trim()).filter((x) => x !== '');
}

/** Without brackets that hold the whole text. */
export function unwrap(s: string): string {
  let x = s.trim();
  while (x.startsWith('(') && x.endsWith(')')) {
    let depth = 0;
    let whole = true;
    for (let i = 0; i < x.length - 1; i += 1) {
      if (x[i] === '(') depth += 1; else if (x[i] === ')') depth -= 1;
      if (depth === 0) { whole = false; break; }
    }
    if (!whole) break;
    x = x.slice(1, -1).trim();
  }
  return x;
}

/** THE GOAL AS ONE CONDITION AND AS LINES — `text` null: none. A text is cut at its `&&`; a list is joined by them. */
export function readGoal(value: unknown): { readonly text: string | null; readonly parts: readonly GoalPart[] } {
  /* 2026-12-22 (order §7.3) — a goal with levels, points, `close`, `about` or bench functions: the run's own condition is what can be
     asked of the run (the `must` lines without bench functions, and no `never` line true); the rest is judged by `bench/verdict.ts`. */
  if (isExtendedGoal(value)) {
    const lines = readGoalLines(value);
    return { text: programGoal(lines), parts: lines.filter((l) => l.level !== 'never' && !usesBench(l.when) && (l.about === null || !usesBench(l.about))).map((l) => ({ when: l.about === null ? l.when : `(${l.about}) && (${l.when})`, label: l.label })) };
  }
  if (typeof value === 'string') {
    const text = str(value, 1000).replace(/^=\s*/, '');
    if (text === '') return { text: null, parts: [] };
    return { text, parts: splitTop(unwrap(text), '&&').map((when) => ({ when: unwrap(when), label: '' })) };
  }
  if (!Array.isArray(value)) return { text: null, parts: [] };
  const parts = value.slice(0, 24).flatMap((raw): GoalPart[] => {
    if (typeof raw === 'string') { const when = str(raw, 600).replace(/^=\s*/, ''); return when === '' ? [] : [{ when, label: '' }]; }
    if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return [];
    const o = raw as Record<string, unknown>;
    const when = str(o.when, 600).replace(/^=\s*/, '');
    return when === '' ? [] : [{ when, label: str(o.label, 120) }];
  });
  if (parts.length === 0) return { text: null, parts: [] };
  return { text: parts.length === 1 ? parts[0]!.when : parts.map((p) => `(${p.when})`).join(' && '), parts };
}

/* -- 2026-12-22: the lines of a goal with levels and points (order §7.3, `bench/verdict.ts`) ---------------------------------- */

/**
 * The functions a goal line may call on a bench, besides those of its objects (`segments`, `links` … of a text; the scene's names):
 * the learner's groups and the author's targets (`verdict.ts`), and the calculator's lines.
 */
export const BENCH_FUNCTIONS = ['groups', 'members', 'made', 'found', 'nearly', 'places', 'missing', 'groupOf', 'ordered', 'linked', 'lines', 'appears', 'wrongStep'] as const;
/** Functions that JUDGE (a text, a calculation): a line that reads them ticks only at Check unless it says `"live": true`. */
const JUDGING = ['members', 'made', 'found', 'nearly', 'missing', 'groupOf', 'ordered', 'linked', 'lines', 'appears', 'wrongStep', 'segments', 'links', 'stones', 'words'] as const;
const calls = (names: readonly string[]): RegExp => new RegExp(`(^|[^\\p{L}\\p{N}_.])(${names.join('|')})\\s*\\(`, 'u');
const BENCH_CALL = calls(BENCH_FUNCTIONS);
const JUDGING_CALL = calls(JUDGING);
/** Without what stands in quotes (a group's name may be „found"). */
const code = (s: string): string => s.replace(/'[^']*'|"[^"]*"/g, "''");

/** Does an expression call a function of the bench (it cannot be asked of a run alone)? */
export const usesBench = (source: string): boolean => BENCH_CALL.test(code(source));
/** Is a line a judgement (of a text, of a calculation) rather than something measured? Its default `live` is then no. */
export const judges = (line: Pick<GoalLine, 'when' | 'close' | 'about'>): boolean => [line.when, line.close ?? '', line.about ?? ''].some((s) => JUDGING_CALL.test(code(s)));
/** Does the line tick by itself while one works (`live`, else its default)? */
export const isLive = (line: GoalLine): boolean => line.live ?? !judges(line);

const LINE_KEYS = ['id', 'about', 'close', 'closePoints', 'level', 'points', 'live', 'say'] as const;
const LEVELS: readonly GoalLevel[] = ['must', 'should', 'bonus', 'never'];

/** Words as a kit writes them (a string, or `{ "en", "de", "pl" }`), in the app's language. */
function wordsOf(v: unknown, max: number): string {
  if (typeof v === 'string') return v.trim().slice(0, max);
  if (typeof v !== 'object' || v === null || Array.isArray(v)) return '';
  const o = v as Record<string, unknown>;
  const lang = appLang();
  const pick = o[lang] ?? o.en ?? Object.values(o).find((x) => typeof x === 'string');
  return typeof pick === 'string' ? pick.trim().slice(0, max) : '';
}

/** Is this goal written with the keys of §7.3 (or with a function of the bench)? Then it is judged line by line (`verdict.ts`). */
export function isExtendedGoal(value: unknown): boolean {
  if (typeof value === 'string') return usesBench(value);
  if (!Array.isArray(value)) return false;
  return value.some((raw) => (typeof raw === 'string' ? usesBench(raw)
    : typeof raw === 'object' && raw !== null && !Array.isArray(raw) && (LINE_KEYS.some((k) => k in raw) || usesBench(str((raw as Record<string, unknown>).when, 600)))));
}

/** A place of a target as an author writes it (`{ "text", "loc", "words" }`, `{ "part" }`, `{ "line" }`) — `null`: not one. */
export function readTargetPlace(raw: unknown, i: number): TargetPlace | null {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return null;
  const o = raw as Record<string, unknown>;
  const words = Array.isArray(o.words) && o.words.length === 2 && o.words.every((n) => typeof n === 'number' && Number.isInteger(n) && n >= 1) ? [o.words[0] as number, o.words[1] as number] as const : undefined;
  const place: TargetPlace = {
    id: str(o.id, 40) || `p${i + 1}`,
    ...(str(o.text, 40) === '' ? {} : { text: str(o.text, 40) }), ...(str(o.loc, 60) === '' ? {} : { loc: str(o.loc, 60) }), ...(words === undefined ? {} : { words }),
    ...(str(o.part, 40) === '' ? {} : { part: str(o.part, 40) }), ...(str(o.line, 40) === '' ? {} : { line: str(o.line, 40) }), ...(o.whole === true ? { whole: true } : {})
  };
  return place.text === undefined && place.part === undefined && place.line === undefined ? null : place;
}

/**
 * THE LINES OF A GOAL (order §7.3): a text (cut at its `&&`), or a list of strings and of
 * `{ id, label, about, when, close, closePoints, level, points, live, say }`. Old `{ when, label }` lines mean `must` with one point.
 */
export function readGoalLines(value: unknown): GoalLine[] {
  const raw: unknown[] = typeof value === 'string' ? splitTop(unwrap(str(value, 1000).replace(/^=\s*/, '')), '&&') : Array.isArray(value) ? value.slice(0, 24) : [];
  const out: GoalLine[] = [];
  for (const [i, item] of raw.entries()) {
    const o: Record<string, unknown> = typeof item === 'string' ? { when: item } : typeof item === 'object' && item !== null && !Array.isArray(item) ? item as Record<string, unknown> : {};
    const when = unwrap(str(o.when, 600).replace(/^=\s*/, ''));
    if (when === '') continue;
    const level = LEVELS.includes(o.level as GoalLevel) ? o.level as GoalLevel : 'must';
    const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(1000, v)) : null);
    const say = (Array.isArray(o.say) ? o.say : o.say === undefined ? [] : [o.say]).slice(0, 6).flatMap((s, j): GoalLine['say'][number][] => {
      if (typeof s === 'string' || (typeof s === 'object' && s !== null && !Array.isArray(s) && !('text' in s) && !('place' in s))) { const text = wordsOf(s, 300); return text === '' ? [] : [{ text }]; }
      if (typeof s !== 'object' || s === null || Array.isArray(s)) return [];
      const r = s as Record<string, unknown>;
      if (r.place !== undefined) { const place = readTargetPlace(r.place, j); return place === null ? [] : [{ place }]; }
      const text = wordsOf(r.text, 300);
      return text === '' ? [] : [{ text }];
    });
    let id = str(o.id, 40) || `g${i + 1}`;
    while (out.some((l) => l.id === id)) id = `${id}_`;
    out.push({
      id, label: wordsOf(o.label, 160), about: str(o.about, 600).replace(/^=\s*/, '') || null, when,
      close: str(o.close, 600).replace(/^=\s*/, '') || null, closePoints: num(o.closePoints),
      level, points: num(o.points) ?? (level === 'never' ? 0 : 1), live: typeof o.live === 'boolean' ? o.live : null, say
    });
  }
  return out;
}

/**
 * WHAT A RUN ALONE CAN BE ASKED: the `must` lines that call no bench function (with their `about`), and no `never` line true — joined
 * by `&&`. `null`: nothing (every line is judged on the bench).
 */
export function programGoal(lines: readonly GoalLine[]): string | null {
  const parts = lines.flatMap((l): string[] => {
    if (usesBench(l.when) || (l.about !== null && usesBench(l.about))) return [];
    if (l.level === 'never') return [`!(${l.when})`];
    if (l.level !== 'must') return [];
    return [l.about === null ? `(${l.when})` : `(${l.about}) && (${l.when})`];
  });
  return parts.length === 0 ? null : parts.join(' && ');
}

/* -- what a line asks ------------------------------------------------------------------------------------------------------ */

/** A value that is measured: `period(led1.i)` → measure "period" of "led1.i" (`measure` null: the value as it is). */
export interface Measured {
  /** The whole expression (it is computed for „now"). */
  readonly source: string;
  readonly measure: string | null;
  /** What is measured: "led1.i" → thing led1, name i (`null`: something else). */
  readonly thing: string | null;
  readonly name: string | null;
  /** The text of what is measured when it is not one name of one part. */
  readonly inner: string;
  /** `above(x, level)`: the level. */
  readonly level: number | null;
}

export type Clause =
  | { readonly kind: 'range'; readonly what: Measured; readonly lo: number; readonly hi: number }
  | { readonly kind: 'compare'; readonly what: Measured; readonly op: '<' | '<=' | '>' | '>=' | '==' | '!='; readonly value: number }
  | { readonly kind: 'near'; readonly what: Measured; readonly value: number; readonly tolerance: number }
  /** Nothing (`who` null), or this part, or no part of this kind was damaged. */
  | { readonly kind: 'noDamage'; readonly who: string | null }
  | { readonly kind: 'raw' };

const NUMBER = /^[-+]?(\d+(\.\d*)?|\.\d+)(e[-+]?\d+)?$/i;
const num = (s: string): number | null => (NUMBER.test(s.trim()) ? Number(s.trim()) : null);
const CALL_START = /^([\p{L}_][\p{L}\p{N}_]*)\s*\(/u;
const DOTTED = /^([\p{L}_][\p{L}\p{N}_-]*)\.([\p{L}_][\p{L}\p{N}_]*)$/u;

/** A call that is the whole text: its name and arguments (`null`: not a call). */
function callOf(s: string): { readonly name: string; readonly args: readonly string[] } | null {
  const x = unwrap(s);
  const m = CALL_START.exec(x);
  if (m === null || !x.endsWith(')')) return null;
  const open = m[0].length - 1;
  let depth = 0;
  for (let i = open; i < x.length; i += 1) {
    if (x[i] === '(') depth += 1;
    else if (x[i] === ')') { depth -= 1; if (depth === 0 && i < x.length - 1) return null; }
  }
  return { name: m[1]!, args: splitTop(x.slice(open + 1, -1), ',') };
}

/** What is measured in an expression: a look back over one value (`period(led1.i)`), or a value. */
export function measuredOf(source: string): Measured {
  const x = unwrap(source);
  const call = callOf(x);
  const measure = call !== null && call.name in MEASURES && call.args.length === MEASURES[call.name] && call.name !== 'happened' ? call.name : null;
  const inner = measure === null ? x : unwrap(call!.args[0]!);
  const dotted = DOTTED.exec(inner);
  return {
    source: x, measure, thing: dotted?.[1] ?? null, name: dotted?.[2] ?? null, inner,
    level: measure === 'above' ? num(call!.args[1]!) : null
  };
}

const FLIP: Readonly<Record<string, '<' | '<=' | '>' | '>='>> = { '<': '>', '<=': '>=', '>': '<', '>=': '<=' };

/** WHAT ONE LINE ASKS — for the words of the checklist; anything else stays a condition (`raw`). */
export function clauseOf(when: string): Clause {
  const x = unwrap(when);
  if (x.startsWith('!')) {
    const inner = unwrap(x.slice(1));
    const call = callOf(inner);
    const said = call !== null && call.name === 'happened' && call.args.length === 1 ? unwrap(call.args[0]!) : inner;
    const any = callOf(said);
    if (any !== null && (any.name === 'any' || any.name === 'all') && any.args.length === 2 && any.args[1]!.trim() === 'damaged') {
      const of = any.args[0]!.trim();
      return { kind: 'noDamage', who: of === 'things' ? null : of };
    }
    const one = DOTTED.exec(said);
    if (one !== null && one[2] === 'damaged') return { kind: 'noDamage', who: one[1]! };
    if (said === 'damaged') return { kind: 'noDamage', who: null };
    return { kind: 'raw' };
  }
  const call = callOf(x);
  if (call !== null && call.name === 'between' && call.args.length === 3) {
    const lo = num(call.args[1]!);
    const hi = num(call.args[2]!);
    if (lo !== null && hi !== null) return { kind: 'range', what: measuredOf(call.args[0]!), lo: Math.min(lo, hi), hi: Math.max(lo, hi) };
  }
  for (const op of ['<=', '>=', '==', '!=', '<', '>'] as const) {
    const at = topLevel(x, op).filter((i) => !(op === '<' || op === '>') || (x[i + 1] !== '=' && x[i - 1] !== '<' && x[i - 1] !== '>'));
    if (at.length !== 1) continue;
    const left = x.slice(0, at[0]).trim();
    const right = x.slice(at[0]! + op.length).trim();
    if (right.startsWith('=')) continue;
    const r = num(right);
    const l = num(left);
    /* abs(x - 5) < 0.1 */
    const abs = callOf(left);
    if (r !== null && abs !== null && abs.name === 'abs' && abs.args.length === 1 && (op === '<' || op === '<=')) {
      const parts = splitTop(abs.args[0]!, '-');
      const v = parts.length === 2 ? num(parts[1]!) : null;
      if (v !== null) return { kind: 'near', what: measuredOf(parts[0]!), value: v, tolerance: r };
    }
    if (r !== null && l === null) return { kind: 'compare', what: measuredOf(left), op, value: r };
    if (l !== null && r === null) return { kind: 'compare', what: measuredOf(right), op: op === '==' || op === '!=' ? op : FLIP[op]!, value: l };
    return { kind: 'raw' };
  }
  return { kind: 'raw' };
}

/**
 * Words that say something about the WHOLE run (a period, the time high, an average): until the run has gone on long enough a
 * line with them is „measuring" even when it holds — two zeros make "high ≥ 2·low" true at the first moment.
 */
const WHOLE = ['period', 'freq', 'high', 'low', 'above', 'avg', 'rms'] as const;
export function needsWhole(when: string): boolean {
  return WHOLE.some((m) => new RegExp(`(^|[^\\p{L}\\p{N}_.])${m}\\s*\\(`, 'u').test(when));
}

/** Words that look back over time: while they have not seen enough, a line that is not yet true is „measuring", not wrong. */
export function looksBack(when: string): boolean {
  return Object.keys(MEASURES).some((m) => m !== 'now' && new RegExp(`(^|[^\\p{L}\\p{N}_.])${m}\\s*\\(`, 'u').test(when));
}
