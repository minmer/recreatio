/**
 * THE RULE KERNEL (scene module, Part C4.3, minimal) — states with transitions, transformations "from A and B comes
 * C, if …" that create, remove or change elements, and date arithmetic for derivations.
 *
 * One `step`:
 *   1. TRANSITIONS: the first transition in list order whose `from` is the current state (or absent = any state),
 *      whose `to` differs from it, and whose `when` holds, moves the state. At most one per step.
 *   2. TRANSFORMS, in list order, each at most once per step, each seeing what the ones before it did:
 *      `from` lists element ids or kinds (`props.kind`); "alias:entry" binds under another name; a repeated kind
 *      binds as `H`, `H_2`, `H_3`. Candidates are tried in id order (code points), each element bound once. The first
 *      binding whose `when` holds fires. A `make` id that already exists blocks that binding (so a derivation is made
 *      once); `{name}` in a make id is the id bound to `name` (`birth_{c}` → one birth per conception); `#` becomes
 *      the smallest free number (`AgCl#` → `AgCl1`, `AgCl2`, … for repeats).
 *      All values are computed from the state before the transform; then change, remove (`remove` + `consume`),
 *      make are applied.
 *   `run` repeats `step` until nothing fires (or `max` steps).
 *
 * Conditions and `set` values are expressions of the drawing language (`expr.ts`, compiled with `lists: true`):
 *   every element whose id is a name → a record of its props (`cell.temp`, `death.date`), `id` included;
 *   `state` → the current state ('' when none); `count` → a record kind → number of elements (`count.H >= 2`);
 *   bound names override all of these. Booleans become 1/0. A compile error is a problem and counts as false.
 * `dates` compute date props: `{ of: 'binding.prop' | 'YYYY-MM-DD', years?, months?, days? }`.
 *
 * DATES: ISO 'YYYY-MM-DD' (year may be 1–4 digits or negative; written back with 4 digits, '0029-12-25'). Calendar
 * arithmetic is the proleptic Gregorian calendar, integers only (no JS Date: it maps years 0–99 to 1900–1999).
 * addMonths keeps the day and clamps at the month end (Jan 31 + 1 month = Feb 28, or 29 in a leap year).
 * There is no Julian ↔ Gregorian conversion: month arithmetic on a Julian date gives the same day of month,
 * so derivations like "6 April + 9 months = 6 January" hold in either calendar (only Feb 29 may differ).
 * Invalid dates give '' (addMonths, addDays) or NaN (compareDates, dayNumber).
 *
 * Pure: never mutates its input. Checked in scripts/app-scene-kernel-check.mjs.
 */

import { compile, isExprError, isList, isRecord, makeRecord, newEnv, truth, type Val } from '../expr';

export interface RuleState { elements: Record<string, Record<string, unknown>>; state?: string; }
export interface Transition { id?: string; from?: string; to: string; when?: string /* expr over element props */; }
export interface DateCalc { of: string; years?: number; months?: number; days?: number; }
export interface MakeSpec {
  /** New element id; `{name}` = the id bound to `name`, `#` = the smallest free number. */
  id: string;
  /** Literal props (`kind` included). */
  props?: Record<string, unknown>;
  /** Props computed by expressions. */
  set?: Record<string, string>;
  dates?: Record<string, DateCalc>;
}
export interface ChangeSpec {
  /** A bound name or an element id. */
  target: string;
  props?: Record<string, unknown>;
  set?: Record<string, string>;
  dates?: Record<string, DateCalc>;
}
export interface Transform {
  id?: string;
  from: string[] /* element ids or kinds */;
  make?: MakeSpec[];
  /** Bound names or element ids to remove. */
  remove?: string[];
  /** Remove every bound element ("A and B are used up"). */
  consume?: boolean;
  change?: ChangeSpec[];
  when?: string;
}
export interface Rules { transitions?: readonly Transition[]; transforms?: readonly Transform[]; }
export type EvalExpr = (source: string, env: Readonly<Record<string, Val>>) => unknown;
export interface StepResult {
  state: RuleState;
  /** Labels of what fired, in order: a transition's id or 'from->to', a transform's id or 'transform#<index>'. */
  fired: string[];
  /** Expressions that did not compile or throw, dates that were invalid — each counted as false / skipped. */
  problems: string[];
}

/** The default evaluator: the drawing language with records (`a.b`), names missing → 0. */
export const defaultEval: EvalExpr = (source, env) => {
  const e = compile(source, { lists: true });
  if (isExprError(e)) throw new Error(e.error);
  return e.run(Object.assign(newEnv(), env));
};

const MAX_BINDINGS = 10000;
const NAME = /^[\p{L}_][\p{L}\p{N}_]*$/u;

function holds(v: unknown): boolean {
  if (typeof v === 'number' || typeof v === 'string' || isList(v) || isRecord(v)) return truth(v as Val);
  return v === true;
}

function toVal(x: unknown, depth = 0): Val | undefined {
  if (typeof x === 'number') return x;
  if (typeof x === 'string') return x;
  if (typeof x === 'boolean') return x ? 1 : 0;
  if (depth > 8 || x === null || x === undefined) return undefined;
  if (Array.isArray(x)) return x.map((v) => toVal(v, depth + 1) ?? '');
  if (typeof x === 'object') {
    const fields: Record<string, Val> = Object.create(null) as Record<string, Val>;
    for (const [k, v] of Object.entries(x as Record<string, unknown>)) { const c = toVal(v, depth + 1); if (c !== undefined) fields[k] = c; }
    return makeRecord(fields);
  }
  return undefined;
}

function fromVal(v: unknown): unknown {
  if (isList(v)) return v.map(fromVal);
  if (isRecord(v)) return Object.fromEntries(Object.entries(v.fields).map(([k, x]) => [k, fromVal(x)]));
  return v;
}

const recordOf = (id: string, props: Record<string, unknown>): Val => toVal({ ...props, id })!;
const kindOf = (props: Record<string, unknown>): string | undefined => (typeof props.kind === 'string' ? props.kind : undefined);
const byId = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

function baseEnv(st: RuleState): Record<string, Val> {
  const env: Record<string, Val> = Object.create(null) as Record<string, Val>;
  const count: Record<string, Val> = Object.create(null) as Record<string, Val>;
  for (const [id, props] of Object.entries(st.elements)) {
    if (NAME.test(id)) env[id] = recordOf(id, props);
    const k = kindOf(props);
    if (k !== undefined) count[k] = ((count[k] as number | undefined) ?? 0) + 1;
  }
  env.count = makeRecord(count);
  env.state = st.state ?? '';
  return env;
}

interface Ctx { evalExpr: EvalExpr; problems: string[]; }

function test(source: string | undefined, env: Readonly<Record<string, Val>>, label: string, ctx: Ctx): boolean {
  if (source === undefined || source.trim() === '') return true;
  try {
    return holds(ctx.evalExpr(source, env));
  } catch (e) {
    ctx.problems.push(`${label}: ${e instanceof Error ? e.message : String(e)}`);
    return false;
  }
}

/** Binding names and entries: "alias:entry", repeats → name_2, name_3. */
function slots(from: readonly string[]): { name: string; entry: string }[] {
  const seen = new Map<string, number>();
  return from.map((raw) => {
    const at = raw.indexOf(':');
    const entry = at > 0 ? raw.slice(at + 1) : raw;
    const base = at > 0 ? raw.slice(0, at) : raw;
    const n = (seen.get(base) ?? 0) + 1;
    seen.set(base, n);
    return { name: n === 1 ? base : `${base}_${n}`, entry };
  });
}

function resolveDate(calc: DateCalc, env: Readonly<Record<string, Val>>): string {
  let base = calc.of;
  if (parseDate(base) === null) {
    const [head, ...keys] = base.split('.');
    let v: Val | undefined = env[head ?? ''];
    for (const k of keys) v = v !== undefined && isRecord(v) ? v.fields[k] : undefined;
    base = typeof v === 'string' ? v : '';
  }
  let out = addMonths(base, 12 * Math.trunc(fin(calc.years)) + Math.trunc(fin(calc.months)));
  if (out !== '' && calc.days !== undefined) out = addDays(out, Math.trunc(fin(calc.days)));
  return out;
}
const fin = (x: unknown): number => (typeof x === 'number' && Number.isFinite(x) ? x : 0);

/** Literal props, then expressions, then dates — all from `env`. */
function compute(spec: { props?: Record<string, unknown>; set?: Record<string, string>; dates?: Record<string, DateCalc> }, env: Readonly<Record<string, Val>>, label: string, ctx: Ctx): Record<string, unknown> {
  const out: Record<string, unknown> = { ...(spec.props ?? {}) };
  for (const [k, src] of Object.entries(spec.set ?? {})) {
    try { out[k] = fromVal(ctx.evalExpr(src, env)); } catch (e) { ctx.problems.push(`${label}.${k}: ${e instanceof Error ? e.message : String(e)}`); }
  }
  for (const [k, calc] of Object.entries(spec.dates ?? {})) {
    const d = resolveDate(calc, env);
    if (d === '') ctx.problems.push(`${label}.${k}: no date in '${calc.of}'`);
    else out[k] = d;
  }
  return out;
}

function freeId(id: string, taken: Readonly<Record<string, unknown>>): string {
  if (!id.includes('#')) return id;
  for (let n = 1; ; n++) { const c = id.replace('#', String(n)); if (!Object.prototype.hasOwnProperty.call(taken, c)) return c; }
}

/** Tries one transform; returns the new elements or null. */
function tryTransform(t: Transform, label: string, elements: Record<string, Record<string, unknown>>, st: RuleState, ctx: Ctx): Record<string, Record<string, unknown>> | null {
  const want = slots(t.from);
  const ids = Object.keys(elements).sort(byId);
  const candidates = want.map(({ entry }) => (Object.prototype.hasOwnProperty.call(elements, entry) ? [entry] : ids.filter((id) => kindOf(elements[id]!) === entry)));
  if (candidates.some((c) => c.length === 0) && want.length > 0) return null;
  const env0 = baseEnv({ elements, state: st.state });
  const chosen: string[] = [];
  let tries = 0;
  let result: Record<string, Record<string, unknown>> | null = null;
  const attempt = (): boolean => {
    if (++tries > MAX_BINDINGS) { ctx.problems.push(`${label}: too many combinations`); return true; }
    const env: Record<string, Val> = Object.assign(Object.create(null) as Record<string, Val>, env0);
    want.forEach(({ name }, k) => { env[name] = recordOf(chosen[k]!, elements[chosen[k]!]!); });
    const bound = new Map(want.map(({ name }, k) => [name, chosen[k]!]));
    const target = (name: string): string | undefined => bound.get(name) ?? (Object.prototype.hasOwnProperty.call(elements, name) ? name : undefined);
    const taken: Record<string, unknown> = Object.assign(Object.create(null) as Record<string, unknown>, elements);
    const makes: { m: MakeSpec; id: string }[] = [];
    for (const m of t.make ?? []) {
      const named = m.id.replace(/\{([^{}]+)\}/g, (_, name: string) => bound.get(name) ?? name);
      if (!named.includes('#') && Object.prototype.hasOwnProperty.call(taken, named)) return false;
      const id = freeId(named, taken);
      taken[id] = 1;
      makes.push({ m, id });
    }
    if (!test(t.when, env, label, ctx)) return false;
    const next: Record<string, Record<string, unknown>> = { ...elements };
    const changes = (t.change ?? []).map((c) => ({ id: target(c.target), values: compute(c, env, `${label}.change`, ctx) }));
    const made = makes.map(({ m, id }) => ({ id, values: compute(m, env, `${label}.make`, ctx) }));
    for (const { id, values } of changes) if (id !== undefined && next[id] !== undefined) next[id] = { ...next[id], ...values };
    const gone = new Set<string>([...(t.remove ?? []).map(target).filter((x): x is string => x !== undefined), ...(t.consume === true ? chosen : [])]);
    for (const id of gone) delete next[id];
    for (const { id, values } of made) next[id] = values;
    result = next;
    return true;
  };
  const walk = (k: number): boolean => {
    if (k === want.length) return attempt();
    for (const id of candidates[k]!) {
      if (chosen.includes(id)) continue;
      chosen.push(id);
      const stop = walk(k + 1);
      chosen.pop();
      if (stop) return true;
    }
    return false;
  };
  walk(0);
  return result;
}

export function step(state: RuleState, rules: Rules, evalExpr: EvalExpr = defaultEval): StepResult {
  const ctx: Ctx = { evalExpr, problems: [] };
  const fired: string[] = [];
  let st: RuleState = { elements: { ...state.elements }, ...(state.state !== undefined ? { state: state.state } : {}) };
  const env = baseEnv(st);
  for (const tr of rules.transitions ?? []) {
    if (tr.from !== undefined && tr.from !== (st.state ?? '')) continue;
    if (tr.to === st.state) continue;
    const label = tr.id ?? `${tr.from ?? '*'}->${tr.to}`;
    if (!test(tr.when, env, label, ctx)) continue;
    st = { ...st, state: tr.to };
    fired.push(label);
    break;
  }
  (rules.transforms ?? []).forEach((t, k) => {
    const label = t.id ?? `transform#${k}`;
    const next = tryTransform(t, label, st.elements, st, ctx);
    if (next !== null) { st = { ...st, elements: next }; fired.push(label); }
  });
  return { state: st, fired, problems: ctx.problems };
}

/** Steps until nothing fires (stable) or `max` steps. */
export function run(state: RuleState, rules: Rules, evalExpr: EvalExpr = defaultEval, max = 100): StepResult & { steps: number; stable: boolean } {
  let st = state;
  const fired: string[] = [];
  const problems: string[] = [];
  for (let k = 0; k < max; k++) {
    const r = step(st, rules, evalExpr);
    problems.push(...r.problems);
    if (r.fired.length === 0) return { state: r.state, fired, problems, steps: k, stable: true };
    fired.push(...r.fired);
    st = r.state;
  }
  return { state: st, fired, problems, steps: max, stable: false };
}

/* -- Dates: proleptic Gregorian, integers only ------------------------------------------------------------------ */

export interface CivilDate { y: number; m: number; d: number; }

export const isLeapYear = (y: number): boolean => ((y % 4) + 4) % 4 === 0 && (y % 100 !== 0 || ((y % 400) + 400) % 400 === 0);
export const daysInMonth = (y: number, m: number): number => (m === 2 ? (isLeapYear(y) ? 29 : 28) : [4, 6, 9, 11].includes(m) ? 30 : 31);

export function parseDate(s: string): CivilDate | null {
  const hit = /^(-?\d{1,6})-(\d{1,2})-(\d{1,2})$/.exec(typeof s === 'string' ? s.trim() : '');
  if (hit === null) return null;
  const y = Number(hit[1]), m = Number(hit[2]), d = Number(hit[3]);
  if (m < 1 || m > 12 || d < 1 || d > daysInMonth(y, m)) return null;
  return { y, m, d };
}

export function formatDate({ y, m, d }: CivilDate): string {
  const year = `${y < 0 ? '-' : ''}${String(Math.abs(y)).padStart(4, '0')}`;
  return `${year}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

/** Days since 1970-01-01 (H. Hinnant's days_from_civil). NaN for an invalid date. */
export function dayNumber(iso: string): number {
  const c = parseDate(iso);
  if (c === null) return NaN;
  const y = c.m <= 2 ? c.y - 1 : c.y;
  const era = Math.floor(y / 400);
  const yoe = y - era * 400;
  const doy = Math.floor((153 * (c.m + (c.m > 2 ? -3 : 9)) + 2) / 5) + c.d - 1;
  const doe = yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy;
  return era * 146097 + doe - 719468;
}

export function fromDayNumber(n: number): string {
  if (!Number.isFinite(n)) return '';
  const z = Math.trunc(n) + 719468;
  const era = Math.floor(z / 146097);
  const doe = z - era * 146097;
  const yoe = Math.floor((doe - Math.floor(doe / 1460) + Math.floor(doe / 36524) - Math.floor(doe / 146096)) / 365);
  const doy = doe - (365 * yoe + Math.floor(yoe / 4) - Math.floor(yoe / 100));
  const mp = Math.floor((5 * doy + 2) / 153);
  const d = doy - Math.floor((153 * mp + 2) / 5) + 1;
  const m = mp < 10 ? mp + 3 : mp - 9;
  return formatDate({ y: yoe + era * 400 + (m <= 2 ? 1 : 0), m, d });
}

/** '0029-03-25' + 9 → '0029-12-25'; the day clamps at the month end. '' for an invalid date. */
export function addMonths(isoDate: string, months: number): string {
  const c = parseDate(isoDate);
  if (c === null || !Number.isFinite(months)) return '';
  const total = c.y * 12 + (c.m - 1) + Math.trunc(months);
  const y = Math.floor(total / 12);
  const m = total - y * 12 + 1;
  return formatDate({ y, m, d: Math.min(c.d, daysInMonth(y, m)) });
}

export const addYears = (isoDate: string, years: number): string => addMonths(isoDate, 12 * Math.trunc(years));

export function addDays(isoDate: string, days: number): string {
  const n = dayNumber(isoDate);
  return Number.isNaN(n) || !Number.isFinite(days) ? '' : fromDayNumber(n + Math.trunc(days));
}

/** −1, 0, 1 — or NaN when either date is invalid. */
export function compareDates(a: string, b: string): number {
  const x = dayNumber(a), y = dayNumber(b);
  return Number.isNaN(x) || Number.isNaN(y) ? NaN : Math.sign(x - y);
}
