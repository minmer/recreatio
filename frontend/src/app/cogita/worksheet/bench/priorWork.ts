/**
 * 2026-12-26 (night order, part 2 point 16) — WHAT LIES READY WHEN A TASK IS DONE AGAIN. A repeat begins on an empty bench; a task that
 * builds on earlier ones finds their right results there — and nothing of its own old work. No React.
 *
 * <code>
 *   which tasks     everything the task needs, through all steps (`tasksBefore`; a finding stands for its task)
 *   marks, links    the learner's own on the shared bench, only what those tasks used there (their claims, `taskWorld.ts`): the places
 *                   found right — else their whole groups — else everything but what this task used
 *   scene, program  as it stood when this task opened (kept then, `keepWas`) — else the author's solution of an earlier task — else as
 *                   written
 *   last of all     the whole shared bench; then nothing
 *   which counts    the first of these on which most of the earlier tasks hold and THIS task does not hold yet: a repeat is never done
 *                   before it began (`layReady`); what could not be laid ready is named (`missing`)
 * </code>
 */

import type { Address, BenchGroup, BenchObject, BenchStateV2 } from '../../../pages/motion/bench/benchTypes';
import { joinClaims, NO_CLAIM, type TaskClaim } from '../../../pages/motion/bench/taskWorld';
import type { Workspace } from '../../workspace/workspace';
import { resolveNeed } from '../../workspace/workspaceGraph';

/** Every task `id` builds on, through all steps, in the order of the worksheet. */
export function tasksBefore(ws: Workspace, id: string): string[] {
  const all = ws.phases.flatMap((p) => p.tasks);
  const out = new Set<string>();
  const walk = (at: string) => {
    for (const n of all.find((k) => k.id === at)?.needs ?? []) {
      const r = resolveNeed(ws, n);
      const before = r.kind === 'task' ? r.id : r.kind === 'finding' ? r.task : null;
      if (before !== null && before !== undefined && before !== id && !out.has(before)) { out.add(before); walk(before); }
    }
  };
  walk(id);
  return all.map((k) => k.id).filter((k) => out.has(k));
}

/** The work of a bench as plain JSON: the objects' own snapshots and the registry. */
export interface BenchShot {
  readonly objects: Readonly<Record<string, unknown>>;
  readonly groups: readonly BenchGroup[];
}

const copy = (v: unknown): unknown => JSON.parse(JSON.stringify(v ?? null)) as unknown;
export function shotOf(objects: Iterable<BenchObject>, groups: readonly BenchGroup[]): BenchShot {
  const out: Record<string, unknown> = {};
  for (const x of objects) { try { out[x.id] = copy(x.snapshot()); } catch { /* this one cannot be read: as written */ } }
  return { objects: out, groups: groups.map((g) => ({ ...g })) };
}

/** Lay a shot on the objects; an object it says nothing of gets `rest` (as written). */
export function layShot(objects: Iterable<BenchObject>, shot: BenchShot, rest: Readonly<Record<string, unknown>>): void {
  for (const x of objects) {
    const s = shot.objects[x.id] ?? rest[x.id];
    if (s !== undefined && s !== null) { try { x.load(copy(s)); } catch { /* stays as it is */ } }
  }
}

/** A mark (with its group) or a link (without) by its place. */
export const addressKey = (a: Address, group = ''): string => `${group}|${JSON.stringify(a)}`;

/** The marks and links on the objects as they lie there now (read while they stand as written: what the author gave). */
export function givenWork(objects: Iterable<BenchObject>): ReadonlySet<string> {
  const out = new Set<string>();
  for (const x of objects) {
    for (const m of x.members()) out.add(addressKey(m.at, m.group));
    for (const l of x.links?.() ?? []) if (l.at !== undefined) out.add(addressKey(l.at));
  }
  return out;
}

/**
 * Take away from the objects, as they lie there now, every mark and link that is not to be kept (each object does it with its own step
 * `remove`, as when a group is removed on the bench), and the marks without a group. What the author gave (`given`) always stays.
 */
export function keepOnly(objects: Iterable<BenchObject>, mark: (at: Address, group: string) => boolean, link: (at: Address) => boolean, given: ReadonlySet<string> = new Set()): void {
  for (const x of objects) {
    if (!x.steps.has('remove')) continue;
    const drop = (list: readonly Address[]) => { if (list.length > 0) { try { x.perform({ remove: 'a' }, { a: list }); } catch { /* stays */ } } };
    drop((x.links?.() ?? []).flatMap((l) => (l.at === undefined || given.has(addressKey(l.at)) || link(l.at) ? [] : [l.at])));
    drop(x.members().filter((m) => !given.has(addressKey(m.at, m.group)) && !mark(m.at, m.group)).map((m): Address => ({ object: m.at.object, at: { ...m.at.at, group: m.group } })));
    drop(x.loose?.() ?? []);
  }
}

/** One thing that could lie ready, and how it stands there. */
export interface ReadyWork {
  readonly shot: BenchShot;
  /** How many of the earlier tasks hold on it. */
  readonly holds: number;
  /** Does the task itself already hold on it (then it is no beginning)? */
  readonly solved: boolean;
}

/** The one that lies ready: the most earlier tasks, the first of equals, never one that is already the solution. */
export function bestReady(list: readonly ReadyWork[]): ReadyWork | null {
  let best: ReadyWork | null = null;
  for (const w of list) if (!w.solved && (best === null || w.holds > best.holds)) best = w;
  return best;
}

/** How a task stands on what lies on the objects now. */
export interface TaskOn {
  /** What its targets use (`claimOf`). */
  readonly claim: TaskClaim;
  /** The marks that serve its places (`addressKey`). */
  readonly right: ReadonlySet<string>;
  readonly holds: boolean;
}

export interface ReadyIn {
  readonly objects: readonly BenchObject[];
  /** The objects as written, and what the author marked on them. */
  readonly written: Readonly<Record<string, unknown>>;
  readonly given: ReadonlySet<string>;
  /** The learner's shared bench. */
  readonly shared: BenchShot;
  /** What is built (a scene, a program), as it lies ready; `undefined`: a text — it lies there with its marks. */
  readonly built: (object: string) => unknown;
  readonly needed: readonly string[];
  readonly task: string;
  /** Judge a task on what lies there now. */
  readonly judge: (task: string, groups: readonly BenchGroup[]) => TaskOn;
  /** May the whole shared bench lie there (never where the task itself built something: its work would be in it)? */
  readonly whole: boolean;
  /** The links that serve `mine` and not `others`, on what lies there now. */
  readonly links: (mine: TaskClaim, others: TaskClaim, groups: readonly BenchGroup[]) => readonly Address[];
}

/**
 * COMPOSE WHAT LIES READY on the objects themselves (nobody else could judge it) — the one who asks lays them back afterwards.
 * `missing`: the earlier tasks whose result does not lie there.
 */
export function layReady(i: ReadyIn): { readonly shot: BenchShot; readonly missing: readonly string[] } {
  const nothing: BenchShot = { objects: i.written, groups: [] };
  if (i.needed.length === 0) return { shot: nothing, missing: [] };
  layShot(i.objects, i.shared, i.written);
  const on = new Map([...i.needed, i.task].map((id) => [id, i.judge(id, i.shared.groups)] as const));
  const theirs = joinClaims(i.needed.map((id) => on.get(id)!.claim));
  const mine = on.get(i.task)!;
  const right = new Set(i.needed.flatMap((id) => [...on.get(id)!.right]));
  const linked = new Set(i.links(theirs, NO_CLAIM, i.shared.groups).map((a) => addressKey(a)));
  const own = new Set(i.links(mine.claim, theirs, i.shared.groups).map((a) => addressKey(a)));
  const ready = new Map(i.objects.flatMap((x) => { const b = i.built(x.id); return b === undefined || b === null ? [] : [[x.id, b] as const]; }));
  const base: BenchShot = { objects: { ...i.shared.objects, ...Object.fromEntries(ready) }, groups: i.shared.groups };
  const cut = (mark: (at: Address, group: string) => boolean, link: (at: Address) => boolean): BenchShot => {
    layShot(i.objects, base, i.written);
    keepOnly(i.objects, mark, link, i.given);
    const used = new Set(i.objects.flatMap((x) => x.members().map((m) => m.group)));
    return shotOf(i.objects, i.shared.groups.filter((g) => g.prepared === true || used.has(g.id)));
  };
  const ways: readonly (() => BenchShot)[] = [
    () => cut((at, g) => right.has(addressKey(at, g)), (at) => linked.has(addressKey(at))),
    () => cut((_at, g) => theirs.groups.has(g), (at) => linked.has(addressKey(at))),
    () => cut((at, g) => !(mine.claim.groups.has(g) && !theirs.groups.has(g)) && !(mine.right.has(addressKey(at, g)) && !right.has(addressKey(at, g))), (at) => !own.has(addressKey(at))),
    ...(i.whole ? [() => { layShot(i.objects, i.shared, i.written); return i.shared; }] : []),
    () => { layShot(i.objects, nothing, i.written); return nothing; }
  ];
  let lost: readonly string[] = i.needed;
  const works: ReadyWork[] = [];
  for (const way of ways) {
    const shot = way();
    const open = i.needed.filter((id) => !i.judge(id, shot.groups).holds);
    const w: ReadyWork = { shot, holds: i.needed.length - open.length, solved: i.judge(i.task, shot.groups).holds };
    works.push(w);
    if (bestReady(works) === w) lost = open;
    if (!w.solved && open.length === 0) break;
  }
  return { shot: bestReady(works)?.shot ?? nothing, missing: lost };
}

/* -- a scene as it stood when a task opened ---------------------------------------------------------------------------------------- */

/** The place of these copies, beside the bench of the worksheet (`benchStore.tsx`: sealed with the learner's progress like the bench). */
export const WAS_BENCH = '~bench:~was';
/** All copies of one worksheet together take at most so much room; the oldest go first (a solution or the shared bench takes their place). */
export const WAS_MAX = 16_000;

interface Was { readonly at: number; readonly for: readonly string[]; readonly objects: Readonly<Record<string, unknown>> }
const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

function readWas(state: BenchStateV2 | null): Was[] {
  const raw = state?.objects.was;
  return !Array.isArray(raw) ? [] : raw.flatMap((x): Was[] => (isRecord(x) && Array.isArray(x.for) && isRecord(x.objects) && typeof x.at === 'number'
    ? [{ at: x.at, for: x.for.filter((y): y is string => typeof y === 'string'), objects: x.objects }] : []));
}

/** The objects as they stood when `task` opened (`null`: not kept). */
export const wasFor = (state: BenchStateV2 | null, task: string): Readonly<Record<string, unknown>> | null => readWas(state).find((w) => w.for.includes(task))?.objects ?? null;

/** Keep the objects as they stand now for the tasks that open now (only the first time a task opens). `null`: nothing new to keep. */
export function keepWas(state: BenchStateV2 | null, sign: string, opened: readonly string[], objects: Readonly<Record<string, unknown>>, now: number): BenchStateV2 | null {
  const list = readWas(state);
  const fresh = opened.filter((id) => !list.some((w) => w.for.includes(id)));
  if (fresh.length === 0 || Object.keys(objects).length === 0) return null;
  const next: Was[] = [...list, { at: now, for: fresh, objects }];
  while (next.length > 0 && JSON.stringify(next).length > WAS_MAX) next.shift();
  return next.length === 0 ? null : { v: 2, sign, at: now, objects: { was: next }, groups: [] };
}
