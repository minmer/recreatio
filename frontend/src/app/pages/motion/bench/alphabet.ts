/**
 * 2026-12-22 — THE ALPHABET (order §4.3): the only basic steps a tool is made of. The list of their names stands in `benchTypes.ts`
 * (`STEP_NAMES`); here they are READ from a kit (a step is plain JSON), told apart and asked what names they read. Nothing else in the
 * code lists actions: a tool is a small sentence of these steps, written in a kit.
 *
 * <code>
 *   object steps   mark connect insert set move remove renew write run   → the object that owns the address (`perform`)
 *   runner step    find                                                    → binds a name to the places an object finds
 *   bench steps    open take check calculate show say                      → the bench itself (`BenchSteps`)
 * </code>
 * Pure; no object, no subject, no tool is known here.
 */

import { isObject } from '../../../core/jsonKit';
import { STEP_NAMES, type Step, type StepName } from './benchTypes';

export { STEP_NAMES, type Step, type StepName };

/** Steps an object performs on its own things. */
export const OBJECT_STEPS: ReadonlySet<StepName> = new Set<StepName>(['mark', 'connect', 'insert', 'set', 'move', 'remove', 'renew', 'write', 'run']);
/** Steps the bench performs (view, shelf, notebook, check, calculator, announcement). */
export const BENCH_STEPS: ReadonlySet<StepName> = new Set<StepName>(['open', 'take', 'check', 'calculate', 'show', 'say']);

const NAMES: ReadonlySet<string> = new Set(STEP_NAMES);
const SHOWS = ['only', 'all', 'layer', 'zoom'] as const;
const RUNS = ['start', 'pause', 'step', 'reset'] as const;

/** Why a written step was not taken (the reader of kits turns it into a note). */
export type StepProblem = 'unknownStep' | 'twoSteps' | 'badStep';

const word = (v: unknown): string | null => (typeof v === 'string' && v.trim() !== '' ? v.trim() : null);
/** A value of `set` / `fields`: an expression; a number or yes/no written plainly becomes its expression. */
const exprText = (v: unknown): string | null => (typeof v === 'number' && Number.isFinite(v) ? String(v) : typeof v === 'boolean' ? (v ? '1' : '0') : word(v));

function exprs(v: unknown): Record<string, string> | null {
  if (!isObject(v)) return null;
  const out: Record<string, string> = {};
  for (const [k, x] of Object.entries(v)) {
    const e = exprText(x);
    if (k.trim() === '' || e === null) return null;
    out[k.trim()] = e;
  }
  return Object.keys(out).length === 0 ? null : out;
}

/** The name of a step (its one key of the alphabet). */
export function stepName(step: Step): StepName {
  for (const k of Object.keys(step)) if (NAMES.has(k)) return k as StepName;
  return 'say';
}

/**
 * ONE STEP FROM A KIT. A step is an object with exactly one key of the alphabet and that step's own keys
 * (`{ "mark": "all", "in": "who" }`). `null` with the problem when it is not one.
 */
export function readStep(raw: unknown): { readonly step: Step } | { readonly problem: StepProblem; readonly name: string } {
  if (!isObject(raw)) return { problem: 'badStep', name: typeof raw === 'string' ? raw : '' };
  const keys = Object.keys(raw).filter((k) => NAMES.has(k));
  if (keys.length === 0) return { problem: 'unknownStep', name: Object.keys(raw)[0] ?? '' };
  if (keys.length > 1) return { problem: 'twoSteps', name: keys.join(' + ') };
  const name = keys[0] as StepName;
  const bad = { problem: 'badStep' as const, name };
  const v = raw[name];
  switch (name) {
    case 'mark': {
      const what = word(v); const into = word(raw.in);
      if (what === null || into === null) return bad;
      const fields = raw.fields === undefined ? null : exprs(raw.fields);
      if (raw.fields !== undefined && fields === null) return bad;
      return { step: { mark: what, in: into, ...(fields === null ? {} : { fields }) } };
    }
    case 'connect': {
      const ends = Array.isArray(v) ? v.map(word) : [];
      if (ends.length !== 2 || ends[0] === null || ends[1] === null) return bad;
      const as = raw.as === undefined ? null : word(raw.as);
      if (raw.as !== undefined && as === null) return bad;
      return { step: { connect: [ends[0], ends[1]], ...(as === null ? {} : { as }) } };
    }
    case 'insert': {
      const what = word(v); const at = raw.at === undefined ? null : word(raw.at);
      if (what === null || (raw.at !== undefined && at === null)) return bad;
      return { step: { insert: what, ...(at === null ? {} : { at }) } };
    }
    case 'set': { const s = exprs(v); return s === null ? bad : { step: { set: s } }; }
    case 'move': { const what = word(v); const to = word(raw.to); const as = word(raw.as); return what === null || to === null ? bad : { step: { move: what, to, ...(as === null ? {} : { as }) } }; }
    case 'remove': { const what = word(v); return what === null ? bad : { step: { remove: what } }; }
    case 'renew': { const what = word(v); return what === null ? bad : { step: { renew: what } }; }
    case 'write': { const what = word(v); const text = word(raw.text); return what === null || text === null ? bad : { step: { write: what, text } }; }
    case 'find': {
      const query = word(v); const as = word(raw.as); const inside = raw.in === undefined ? null : word(raw.in);
      if (query === null || as === null || (raw.in !== undefined && inside === null)) return bad;
      return { step: { find: query, as, ...(inside === null ? {} : { in: inside }) } };
    }
    case 'show': {
      if (!(SHOWS as readonly unknown[]).includes(v)) return bad;
      const what = raw.what === undefined ? null : word(raw.what);
      return { step: { show: v as (typeof SHOWS)[number], ...(what === null ? {} : { what }) } };
    }
    case 'open': { const what = word(v); return what === null ? bad : { step: { open: what } }; }
    case 'take': { const what = word(v); return what === null ? bad : { step: { take: what } }; }
    case 'run': return (RUNS as readonly unknown[]).includes(v) ? { step: { run: v as (typeof RUNS)[number] } } : bad;
    case 'check': return v === true ? { step: { check: true } } : bad;
    case 'calculate': return v === true ? { step: { calculate: true } } : bad;
    case 'say': { const text = word(v); return text === null ? bad : { step: { say: text } }; }
  }
}

/** The head of a dotted name in `set` (`"a.R"` → `a`, `"b.T"` → `b`; a bare value name belongs to `a`). */
export const setTarget = (key: string): string => { const dot = key.indexOf('.'); return dot > 0 ? key.slice(0, dot) : 'a'; };

/**
 * THE NAMES A STEP WORKS ON — the names whose places decide which object performs it (`mark` → its places, `set` → `a`/`b` of its
 * keys …). A bench step works on no name.
 */
export function stepTargets(step: Step): string[] {
  if ('mark' in step) return [step.mark];
  if ('connect' in step) return [step.connect[0], step.connect[1]];
  if ('insert' in step) return step.at === undefined ? [] : [step.at];
  if ('set' in step) return [...new Set(Object.keys(step.set).map(setTarget))];
  if ('move' in step) return [step.move];
  if ('remove' in step) return [step.remove];
  if ('renew' in step) return [step.renew];
  if ('write' in step) return [step.write];
  if ('find' in step) return step.in === undefined ? [] : [step.in];
  return [];
}

/**
 * EVERY NAME A STEP READS (for the import check: a name must be `a`, `b`, a choice of `ask`, or what an earlier `find` called `as`).
 * Only the names standing alone in a step's own keys — the expressions of `set`, `fields`, `find` are checked by compiling them.
 */
export function stepNamesRead(step: Step): string[] {
  if ('mark' in step) return [step.mark, step.in];
  if ('connect' in step) return [step.connect[0], step.connect[1]];
  if ('insert' in step) return [step.insert, ...(step.at === undefined ? [] : [step.at])];
  if ('move' in step) return [step.move, step.to];
  if ('remove' in step) return [step.remove];
  if ('renew' in step) return [step.renew];
  if ('write' in step) return [step.write];
  if ('set' in step) return [...new Set(Object.keys(step.set).map(setTarget))];
  return [];
}

/** The expressions of a step (set values, mark fields, the find query, a write text written as `{…}`). */
export function stepExpressions(step: Step): string[] {
  if ('set' in step) return Object.values(step.set);
  if ('mark' in step) return Object.values(step.fields ?? {});
  if ('find' in step) return [step.find];
  return [];
}
