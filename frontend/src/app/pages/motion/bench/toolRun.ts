/**
 * 2026-12-22 — RUNNING A TOOL (order §4.2, §6.8; ledger K2, K3, T9, T10). One function for every tool of every kit, on every object:
 * what it works on (`on`, `with`, through `object.kindsAt`) → its condition (`when`, `why`) → its choices (`ask`) → its steps in order
 * (`do`) → what is announced (`say`). `find` binds a name to the places the objects find; `mark connect insert set move remove renew
 * write run` go to the object that owns the address (`perform`); `open take check calculate show say` go to the bench. A step the
 * object cannot perform is an error with a sentence, never a silent nothing.
 *
 * The bench (package FRAME) takes the snapshots of the objects and the groups before a run and makes the whole run ONE entry of undo;
 * when a run stops half way (`ok: false`), it loads them back. Pure: no screen, no object, no subject, no tool is known here.
 *
 * Expressions (`when`, an `ask`'s limits and first value, `say`) read: `a` and `b` (the touched things: their kind, kinds, count, object
 * and the values the object gives, `valuesAt`), the choices by their names, the series of the kits (`E12`), and what the object's
 * goal env has (`env`).
 */

import { t } from '../../../core/i18n';
import { isObject } from '../../../core/jsonKit';
import { compile, compileText, isExprError, makeRecord, newEnv, toNum, truth, type Env, type Expr, type ExprError, type KitFunction, type Val } from '../expr';
import { BENCH_STEPS, stepName, stepTargets } from './alphabet';
import type { Address, Ask, BenchObject, Step, ToolContext, ToolOutcome, ToolSpec } from './benchTypes';

type Names = Record<string, readonly Address[] | number | string>;

/** Is this a list of places (and not a number, a word)? */
export const isAddresses = (v: unknown): v is readonly Address[] =>
  Array.isArray(v) && v.every((x) => isObject(x) && typeof x.object === 'string' && isObject(x.at));

/** A value as the expressions know it (numbers, words, lists, records); anything else is left out. */
function toVal(v: unknown, deep = 0): Val | undefined {
  if (typeof v === 'number') return Number.isFinite(v) ? v : undefined;
  if (typeof v === 'string') return v;
  if (typeof v === 'boolean') return v ? 1 : 0;
  if (deep > 4) return undefined;
  if (Array.isArray(v)) return v.map((x) => toVal(x, deep + 1)).filter((x): x is Val => x !== undefined);
  if (isObject(v)) {
    if ((v as { $record?: unknown }).$record === true) return v as unknown as Val;
    const fields: Record<string, Val> = {};
    for (const [k, x] of Object.entries(v)) { const y = toVal(x, deep + 1); if (y !== undefined) fields[k] = y; }
    return makeRecord(fields);
  }
  return undefined;
}

/** A touched thing as a record: its kind(s), how many are touched, its object, and what the object says its values are. */
function thingOf(at: readonly Address[], objects: ReadonlyMap<string, BenchObject>): Val | undefined {
  const first = at[0];
  if (first === undefined) return undefined;
  const object = objects.get(first.object);
  if (object === undefined) return undefined;
  const kinds = object.kindsAt(first);
  const fields: Record<string, Val> = { kind: kinds[0] ?? '', kinds: [...kinds], count: at.length, object: object.id };
  for (const [k, v] of Object.entries(object.valuesAt?.(first) ?? {})) if (typeof v === 'number' || typeof v === 'string') fields[k] = v;
  return makeRecord(fields);
}

/** The objects a tool works with: those of the touched things, else every object of the bench. */
function objectsOf(addresses: readonly Address[], ctx: Pick<ToolContext, 'objects'>): BenchObject[] {
  const own = [...new Set(addresses.map((a) => a.object))].map((id) => ctx.objects.get(id)).filter((o): o is BenchObject => o !== undefined);
  return own.length > 0 ? own : [...ctx.objects.values()];
}

/** The functions an expression may call: the object's (from its goal env), and the bench's own `groups()`. */
function functionsOf(ctx: ToolContext): Map<string, KitFunction> {
  const out = new Map<string, KitFunction>();
  for (const o of objectsOf(ctx.a, ctx)) {
    for (const [name, f] of o.env(ctx.view).functions) {
      if (out.has(name)) continue;
      if (isObject(f) && typeof (f as { run?: unknown }).run === 'function') out.set(name, f as unknown as KitFunction);
      else if (typeof f === 'function') out.set(name, { min: 0, max: 16, live: true, run: (args) => toVal((f as (...a: readonly Val[]) => unknown)(...args)) ?? 0 });
    }
  }
  if (!out.has('groups')) out.set('groups', { min: 0, max: 0, live: true, run: () => ctx.groups.list().map((g) => g.id) });
  return out;
}

/** THE NAMES OF A TOOL'S EXPRESSIONS: the object's goal env, the series, `a`, `b`, the choices. */
export function toolEnv(ctx: ToolContext, names: Readonly<Record<string, unknown>> = ctx.choices): Env {
  const env = newEnv();
  for (const o of [...objectsOf(ctx.a, ctx)].reverse()) for (const [k, v] of Object.entries(o.env(ctx.view).names)) { const x = toVal(v); if (x !== undefined) env[k] = x; }
  for (const [k, v] of ctx.kits?.series ?? []) env[k] = [...v];
  for (const [k, v] of Object.entries(names)) {
    if (isAddresses(v)) { const thing = thingOf(v, ctx.objects); if (thing !== undefined) env[k] = thing; continue; }
    const x = toVal(v); if (x !== undefined) env[k] = x;
  }
  const a = thingOf(ctx.a, ctx.objects); if (a !== undefined) env.a = a;
  const b = thingOf(ctx.b, ctx.objects); if (b !== undefined) env.b = b;
  return env;
}

/** Every name may be read (the object's, the choices'); with `known` the compiler never answers from its cache, whose entries keep the
 *  functions of the first object they were compiled for. */
const ANY_NAME = (): boolean => true;
const compiled = (source: string, ctx: ToolContext): Expr | ExprError => compile(source, { known: ANY_NAME, lists: true, functions: functionsOf(ctx) });
/** An expression of a tool, worked out ('' when it does not read). */
export function toolValue(source: string, ctx: ToolContext, names?: Readonly<Record<string, unknown>>): Val {
  const e = compiled(source, ctx);
  return isExprError(e) ? '' : e.run(toolEnv(ctx, names));
}
const readsTouched = (source: string): boolean => /(^|[^\w.])[ab]\.\w/.test(source) || /(^|[^\w.])[ab]([^\w.]|$)/.test(source);
const fits = (kinds: readonly string[], want: readonly string[]): boolean => (want.includes('*') ? kinds.length > 0 : kinds.some((k) => want.includes(k)));

/**
 * CAN IT BE USED NOW? A tool that waits in the hand for places (`keep`) can be taken with nothing touched; a tool that changes a
 * thing needs it first. Unusable tools stay visible with their sentence (`why`, the kit's or the frame's).
 */
export function toolUsable(tool: ToolSpec, ctx: ToolContext): { readonly ok: boolean; readonly why: string } {
  const no = (why: string) => ({ ok: false, why });
  if (tool.on.length > 0) {
    if (ctx.a.length === 0 && !tool.keep) return no(t('benchKits.run.chooseFirst'));
    for (const at of ctx.a) {
      const o = ctx.objects.get(at.object);
      if (o === undefined || !fits(o.kindsAt(at), tool.on)) return no(t('benchKits.run.notHere', { tool: tool.label }));
    }
  }
  if (tool.with !== null && tool.with.length > 0) for (const at of ctx.b) {
    const o = ctx.objects.get(at.object);
    if (o === undefined || !fits(o.kindsAt(at), tool.with)) return no(t('benchKits.run.notHere', { tool: tool.label }));
  }
  const objects = objectsOf(ctx.a, ctx);
  if (objects.length === 0) return no(t('benchKits.run.noObject'));
  for (const s of tool.do) {
    const name = stepName(s);
    if (name === 'find' || BENCH_STEPS.has(name)) continue;
    if (!objects.some((o) => o.steps.has(name))) return no(t('benchKits.run.cannot', { object: objects[0]!.name, step: t(`benchKits.step.${name}`) }));
  }
  for (const ask of tool.ask) {
    if (ask.choose === 'stock') {
      const stock = objects.flatMap((o) => o.stock());
      if (stock.length > 0 && stock.every((x) => x.left !== null && x.left <= 0)) return no(t('benchKits.run.noneLeft'));
      if (stock.length === 0) return no(t('benchKits.run.noStock'));
    }
    if (ask.choose === 'groups' && ask.new !== true && ctx.groups.list().length === 0) return no(t('benchKits.run.noGroup'));
    if (ask.choose === 'linkKinds' && objects.every((o) => o.linkKinds().length === 0)) return no(t('benchKits.run.noLinkKinds'));
  }
  if (tool.when !== null && (ctx.a.length > 0 || !readsTouched(tool.when))) {
    const e = compiled(tool.when, ctx);
    if (isExprError(e)) return no(t('benchKits.run.badWhen', { error: e.error }));
    if (!truth(e.run(toolEnv(ctx)))) return no(tool.why || t('benchKits.run.notNow'));
  }
  return { ok: true, why: '' };
}

/* -- the choices --------------------------------------------------------------------------------------------------------------- */

export interface AskView {
  readonly ask: Ask;
  /** The entries to choose from (groups, link kinds, stock with what is left, the shelf, a written list). */
  readonly options: readonly { readonly id: string; readonly label: string; readonly left?: number | null }[] | null;
  /** A number: its limits, step, first value and unit worked out; the standard values between the limits (`from`). */
  readonly number: { readonly min: number; readonly max: number; readonly step: number; readonly value: number; readonly unit: string; readonly series: readonly number[] | null } | null;
}

const num = (v: number | string | undefined, ctx: ToolContext, or: number): number => {
  if (v === undefined) return or;
  const n = typeof v === 'number' ? v : toNum(toolValue(v, ctx));
  return Number.isFinite(n) ? n : or;
};

/** WHAT EACH CHOICE OFFERS NOW — drawn by the one component of all choices (package FRAME, `AskRow`). `shelf`: the bench's shelf. */
export function askViews(tool: ToolSpec, ctx: ToolContext, shelf: readonly { readonly id: string; readonly label: string }[] = []): AskView[] {
  const objects = objectsOf(ctx.a, ctx);
  return tool.ask.map((ask): AskView => {
    if (ask.choose !== undefined) {
      const options = ask.choose === 'groups' ? ctx.groups.list().map((g) => ({ id: g.id, label: g.name }))
        : ask.choose === 'linkKinds' ? objects.flatMap((o) => o.linkKinds()).filter((x, i, all) => all.findIndex((y) => y.id === x.id) === i)
          : ask.choose === 'stock' ? objects.flatMap((o) => o.stock()).map((x) => ({ id: x.id, label: x.label, left: x.left }))
            : ask.choose === 'shelf' ? [...shelf]
              : [...ask.choose];
      return { ask, options, number: null };
    }
    if (ask.number === true) {
      const min = num(ask.min, ctx, -Infinity);
      const max = num(ask.max, ctx, Infinity);
      const all = ask.from === undefined ? null : ctx.kits?.series?.get(ask.from) ?? null;
      const series = all === null ? null : all.filter((v) => v >= min && v <= max);
      const first = num(ask.value, ctx, Number.isFinite(min) ? min : 0);
      const value = Math.min(max, Math.max(min, first));
      const step = ask.step ?? (Number.isFinite(max - min) && max > min ? (max - min) / 100 : 1);
      return { ask, options: null, number: { min, max, step, value, unit: ask.unit ?? '', series } };
    }
    return { ask, options: null, number: null };
  });
}

/* -- running ---------------------------------------------------------------------------------------------------------------------- */

/** The objects that perform an object step: those owning its places (a link: the owner of its first end). */
function performers(step: Step, names: Names, ctx: ToolContext): BenchObject[] {
  const targets = stepTargets(step);
  const places = (name: string): readonly Address[] => { const v = names[name]; return isAddresses(v) ? v : []; };
  const own = 'connect' in step ? places(step.connect[0]).slice(0, 1) : targets.flatMap(places);
  const ids = [...new Set(own.map((a) => a.object))];
  if (ids.length > 0) return ids.map((id) => ctx.objects.get(id)).filter((o): o is BenchObject => o !== undefined);
  const name = stepName(step);
  if (targets.length > 0 && !('insert' in step)) return [];
  const all = [...ctx.objects.values()].filter((o) => o.steps.has(name));
  if (name === 'run') return all.filter((o) => o.runs);
  return all.slice(0, 1);
}

/** A sentence of a tool (`say`, a `say` step) with its `{expressions}` worked out. */
function sentence(source: string, ctx: ToolContext, names: Names): string {
  if (source === '') return '';
  const e = compileText(source, { known: ANY_NAME, lists: true, functions: functionsOf(ctx) });
  return isExprError(e) ? source : String(e.run(toolEnv(ctx, names)));
}

/**
 * RUN A TOOL: one run is one entry of undo (the bench took the snapshots before). Every `ask` must be answered (`ctx.choices`); a tool
 * with `with` needs its second thing (`ctx.b`).
 */
export function runTool(tool: ToolSpec, ctx: ToolContext): ToolOutcome {
  const usable = toolUsable(tool, ctx);
  if (!usable.ok) return { ok: false, why: usable.why, say: '', changed: [] };
  if (tool.on.length > 0 && ctx.a.length === 0) return { ok: false, why: t('benchKits.run.chooseFirst'), say: '', changed: [] };
  if (tool.with !== null && ctx.b.length === 0) return { ok: false, why: t('benchKits.run.second'), say: '', changed: [] };
  for (const ask of tool.ask) if (ctx.choices[ask.name] === undefined) return { ok: false, why: t('benchKits.run.choose', { label: ask.label }), say: '', changed: [] };
  const names: Names = { a: ctx.a, b: ctx.b };
  for (const [k, v] of Object.entries(ctx.choices)) names[k] = typeof v === 'boolean' ? (v ? 1 : 0) : v;
  const changed = new Set<string>();
  const stop = (why: string): ToolOutcome => ({ ok: false, why, say: '', changed: [...changed] });
  for (const step of tool.do) {
    const name = stepName(step);
    const word = t(`benchKits.step.${name}`);
    if ('find' in step) {
      const inside = step.in === undefined ? [...ctx.objects.values()] : objectsOf(isAddresses(names[step.in]) ? names[step.in] as readonly Address[] : [], ctx);
      names[step.as] = inside.flatMap((o) => o.find(step.find, names));
      continue;
    }
    if (BENCH_STEPS.has(name)) {
      const value = (n: string): string => { const v = names[n]; return typeof v === 'string' || typeof v === 'number' ? String(v) : n; };
      if ('open' in step) ctx.bench.open(value(step.open));
      else if ('take' in step) ctx.bench.take(value(step.take));
      else if ('check' in step) ctx.bench.check();
      else if ('calculate' in step) ctx.bench.calculate();
      else if ('show' in step) ctx.bench.show(step, names);
      else if ('say' in step) ctx.bench.say(sentence(step.say, ctx, names));
      continue;
    }
    if ('mark' in step) {
      const group = names[step.in];
      if (typeof group !== 'string' || !ctx.groups.list().some((g) => g.id === group)) return stop(t('benchKits.run.noSuchGroup'));
    }
    const who = performers(step, names, ctx);
    if (who.length === 0) {
      /* a `find` that found nothing: nothing to do here, and that is no error */
      const empty = stepTargets(step).some((n) => isAddresses(names[n]) && (names[n] as readonly Address[]).length === 0);
      if (empty) continue;
      return stop(t('benchKits.run.nowhere', { step: word }));
    }
    for (const o of who) {
      if (!o.steps.has(name)) return stop(t('benchKits.run.cannot', { object: o.name, step: word }));
      if (!o.perform(step, names)) return stop(t('benchKits.run.failed', { object: o.name, step: word }));
      changed.add(o.id);
    }
  }
  return { ok: true, why: '', say: sentence(tool.say, ctx, names), changed: [...changed] };
}
