/**
 * 2026-12-26 — THE PLAN OF JOINING TWO WORLDS (documentation/COGITA-WORLDS.md, 4d): everything of `b` goes into `a`; `b` stays as an empty base
 * that says where its things went (its answers and files are still read). The contract for `run.ts` stands in `plan.ts`: the same moves and
 * parts, the same record (here in `a`), the same states.
 *
 * <code>
 *   copies        made by a cut (`from[].was`) fall together again: the original stays, its copy is removed, answers to either count for it; so do
 *                 two copies of one thing that lives in a third world. What either of them covers in other worlds, the one that stays covers
 *   "@@b:@name"   becomes a plain reference; what `b` called a third world by another name is renamed; what was cut off from `b` since is
 *                 named where it is now (`movedTo`), and `a` says so, too: who calls it by the name of either still finds it
 *   lasting names one name for two different things stops the join; so does a copy that was changed since: `clashes` lists them all
 *   map           `a` keeps its regions (and their numbers: ranks hang on them); those of `b` go into the ones of the same name, or behind them
 *   settings      of `a`; lists (offline, helpers, core towers, dependencies, sources, worlds) united
 *   common base   stays the source it is
 * </code>
 */

import { newId as mintId } from '../../../core/ids';
import { isObject, trimmed } from '../../../core/jsonKit';
import type { Entry } from '../../../library/libraryStore';
import { baseWorldViewOf } from '../../classes/subWorld';
import { entityOf, isDocKind } from '../../kinds';
import { MAX_SOURCES } from '../../sources';
import { WORLDS_MAX, type CogitaLibrary, type WorldRef } from '../../store';
import { baseWorldOf } from '../heightMap';
import type { CameFrom } from '../near';
import { crossOf, crossText, targetWorld } from '../outerRefs';
import { unitOf } from '../../variants';
import { beforeData, ECHO, readBefore, readFrom, type FarTower, type From } from './before';
import { COMMON_OF, limits, withLibrary, type NewIds, type PlanBase, type PlanMove, type PlanPart, type PlanSave, type Refusal, type RefusalCode } from './plan';
import { idsAnywhere, isId, mapRefs, ownIdOf, swapIds } from './refs';

/** `apart` of two worlds that never were one. */
const NEVER_ONE = new Date(0).toISOString();

export interface JoinOptions {
  /** How the two are called (their rows). */
  readonly nameA: string;
  readonly nameB: string;
  readonly at?: string;
  readonly newIds?: NewIds;
  readonly mayWrite?: (libraryId: string) => boolean;
}

export interface Clash {
  readonly name: string;
  readonly kind: string;
  readonly a: string;
  readonly b: string;
  /** `name`: two things under one lasting name · `copy`: a copy of the cut that is no longer the same as its original. */
  readonly why: 'name' | 'copy';
}

export interface JoinPlan {
  readonly what: 'join';
  readonly refused: readonly Refusal[];
  readonly at: string;
  readonly newIds: NewIds;
  readonly into: PlanBase & { readonly handle: string };
  readonly gone: PlanBase & { readonly handle: string };
  readonly newBases: readonly [];
  readonly moves: readonly PlanMove[];
  readonly parts: readonly PlanPart[];
  readonly record: PlanSave;
  readonly probe: string | null;
  readonly clashes: readonly Clash[];
  /** Every entry of `b` this plan has seen: what is not among them came later (`run.ts`). */
  readonly read: ReadonlySet<string>;
  readonly towers: { readonly a: number; readonly b: number };
  readonly lists: {
    /** Copies that fall together with their originals: copy → original. */
    readonly together: readonly (readonly [string, string])[];
    /** References between the two that become plain ones. */
    readonly healed: number;
    /** What stays in `b` (kinds nobody knows, a second map, a second view of a class). */
    readonly staying: readonly { readonly kind: string; readonly count: number }[];
  };
}

const OWN_KINDS: ReadonlySet<string> = new Set(['settings', 'worldindex', 'worldmap', 'qpath']);
const rowsIn = (v: unknown): unknown[] => (Array.isArray(v) ? v : v === undefined || v === null ? [] : [v]);
const same = (x: unknown, y: unknown): boolean => {
  if (x === y) return true;
  if (Array.isArray(x)) return Array.isArray(y) && x.length === y.length && x.every((v, i) => same(v, y[i]));
  if (!isObject(x) || !isObject(y)) return false;
  const a = Object.keys(x).filter((k) => x[k] !== undefined), b = Object.keys(y).filter((k) => y[k] !== undefined);
  return a.length === b.length && a.every((k) => same(x[k], y[k]));
};
const hasRegion = (r: Record<string, unknown>): boolean => rowsIn(r.towers).length > 0 || rowsIn(r.areas).length > 0 || rowsIn(r.regions).length > 0;

export async function planJoin(a: CogitaLibrary, b: CogitaLibrary, options: JoinOptions): Promise<JoinPlan> {
  const at = options.at ?? new Date().toISOString();
  const refused: Refusal[] = [];
  const refuse = (code: RefusalCode, more: Omit<Refusal, 'code'> = {}) => { if (!refused.some((r) => r.code === code && r.what === more.what)) refused.push({ code, ...more }); };
  const given = options.newIds;
  const made: Record<string, string> = { ...(given?.made ?? {}) };
  const mint = (key: string): string => (made[key] ??= mintId());
  const aId = a.libraryId, bId = b.libraryId;
  if (aId === bId) refuse('nothingToJoin');
  if (a.store.partial || b.store.partial) refuse('partial');
  if (a.areaId !== b.areaId) refuse('otherArea');
  for (const w of [a, b]) for (const s of w.settings().sources) if (!w.sourceList().some((x) => x.store.libraryId === s.id)) refuse('sourceMissing', { what: s.id });

  const worldA = (await baseWorldOf(a)).world, worldB = (await baseWorldOf(b)).world;
  const towersOf = (w: typeof worldA, l: CogitaLibrary) => w.order.filter((id) => w.places.has(id) && l.isOwn(id)).length;
  const ownA = a.store.all(), ownB = aId === bId ? [] : b.store.all();
  const byA = new Map(ownA.map((e) => [e.id, e] as const)), byB = new Map(ownB.map((e) => [e.id, e] as const));
  const settingsA = byA.get(a.settingsEntry()?.id ?? ''), settingsB = byB.get(b.settingsEntry()?.id ?? '');
  const rawA: Readonly<Record<string, unknown>> = settingsA?.data ?? {}, rawB: Readonly<Record<string, unknown>> = settingsB?.data ?? {};
  const setA = a.settings(), setB = b.settings();
  const idA = ownIdOf(a), idB = ownIdOf(b);
  const known = (e: Entry): boolean => !OWN_KINDS.has(e.kind) && (isDocKind(e.kind) || entityOf(e) !== null);

  /* -- 1. Copies of a cut and their originals ------------------------------------------------------------------------------------------ */

  const kept = new Map<string, string>();
  const fromA = readFrom(rawA), fromB = readFrom(rawB);
  for (const [rows, mine, theirs] of [[fromA, byA, byB], [fromB, byB, byA]] as const) {
    for (const f of rows) if (f.id === aId || f.id === bId) for (const [now, old] of Object.entries(f.was)) if (mine.has(now) && theirs.has(old) && !kept.has(now) && kept.get(old) !== now) kept.set(now, old);
  }
  /* Two copies of something that is in neither of the two. */
  const madeOf = (rows: readonly CameFrom[], mine: ReadonlyMap<string, Entry>): Map<string, string> => {
    const out = new Map<string, string>();
    for (const f of rows) for (const [now, old] of Object.entries(f.was)) if (mine.has(now) && !kept.has(now) && !byA.has(old) && !byB.has(old) && !out.has(old)) out.set(old, now);
    return out;
  };
  const copiesA = madeOf(fromA, byA), madeOfBoth = new Set<string>();
  for (const [old, now] of madeOf(fromB, byB)) { const twin = copiesA.get(old); if (twin !== undefined && twin !== now && !kept.has(now)) { kept.set(now, twin); madeOfBoth.add(now); } }
  const keep = (id: string): string => { let x = id; for (let n = 0; n < 20 && kept.has(x); n += 1) x = kept.get(x)!; return x; };
  const lives = (id: string): boolean => byA.has(id) || byB.has(id);

  /* -- 2. References in the words of the joined world ------------------------------------------------------------------------------------ */

  const handleA = setA.handle ?? '', handleB = setB.handle ?? '';
  const worlds: WorldRef[] = setA.worlds.filter((w) => w.id !== bId);
  for (const w of setB.worlds) {
    if (w.id === aId || w.id === bId || worlds.some((x) => x.id === w.id)) continue;
    let handle = w.handle;
    for (let n = 2; handle === handleA || worlds.some((x) => x.handle === handle); n += 1) handle = `${w.handle.slice(0, 36)}-${n}`;
    worlds.push({ ...w, handle });
  }
  if (worlds.length > WORLDS_MAX) refuse('worldsFull', { count: worlds.length, max: WORLDS_MAX });
  /* Where else things of the two went before. */
  const away = [...new Set([...rowsIn(rawA.movedTo), ...rowsIn(rawB.movedTo)].map((x) => (isObject(x) ? x.id : x)).filter((x): x is string => typeof x === 'string' && x !== aId && x !== bId))];
  /* Worlds that were joined into one of the two before: whoever names them means what is here now. */
  const husks: ReadonlySet<string> = new Set([...fromA, ...fromB].flatMap((f) => (f.whole === true && f.id !== aId && f.id !== bId ? [f.id] : [])));
  const family: ReadonlySet<string> = new Set([aId, bId, ...away, ...husks]);
  const husksNamed = new Set<string>();
  const elsewhere = away.length === 1 ? worlds.find((w) => w.id === away[0]) : undefined;
  let rowB: WorldRef | undefined;
  /** What neither of the two holds any more: named where it can only be, else at the empty base, which knows the way. */
  const gone_ = (ref: string): string | undefined => {
    if (elsewhere !== undefined) return crossText({ handle: elsewhere.handle, ref });
    rowB ??= setA.worlds.find((w) => w.id === bId) ?? (handleB === '' || handleB === handleA || worlds.some((w) => w.handle === handleB) ? undefined : { id: bId, handle: handleB, name: options.nameB });
    return rowB === undefined ? undefined : crossText({ handle: rowB.handle, ref });
  };
  let healed = 0;
  /** A reference as an entry of `a` or `b` wrote it. `self`: the entry (a "covers" of itself goes). */
  const mapped = <T>(data: T, inA: boolean, self?: string): T => mapRefs(data, (r) => {
    const cross = r.token.startsWith('@@') ? crossOf(r.token) : null;
    if (cross === null) {
      const id = (inA ? idA : idB)(r.token, r.key);
      const to = id === undefined ? undefined : keep(id);
      return to === undefined || to === id ? undefined : to;
    }
    const mine = inA ? { libraryId: aId, handle: setA.handle, worlds: setA.worlds } : { libraryId: bId, handle: setB.handle, worlds: setB.worlds };
    const world = targetWorld(mine, cross.handle);
    if (world === aId || world === bId || (world !== null && husks.has(world))) {
      const id = (world === bId ? idB : idA)(cross.ref, r.key) ?? (world === bId ? idA : idB)(cross.ref, r.key);
      if (id === undefined) husksNamed.add(world);
      if (id === undefined) { const now = away.length === 0 ? undefined : gone_(cross.ref); return now === r.token ? undefined : now; }
      healed += 1;
      const to = keep(id);
      /* In a text the name stays a name. */
      return to === self ? null : r.form === 'markup' && to === id && cross.ref.startsWith('@') ? cross.ref : to;
    }
    const now = worlds.find((w) => w.id === world);
    return now === undefined || now.handle === cross.handle ? undefined : crossText({ handle: now.handle, ref: cross.ref });
  });
  const rewrite = (e: Entry, inA: boolean): Record<string, unknown> => {
    const was = e.data as Record<string, unknown>;
    let data = mapped(was, inA, keep(e.id));
    if (Array.isArray(data.covers) && data.covers.length === 0 && !(Array.isArray(was.covers) && was.covers.length === 0)) { const { covers: _c, ...rest } = data; data = rest; }
    if (!inA) data = homeFiles(withLibrary(data, bId).data, aId);
    return data;
  };

  /* -- 3. What clashes ----------------------------------------------------------------------------------------------------------------------- */

  const clashes: Clash[] = [];
  const nameOf = (e: Entry | undefined): string => (typeof e?.data._ref === 'string' ? e.data._ref.replace(/^@/, '') : '');
  const sortOf = (e: Entry) => (isDocKind(e.kind) ? e.kind : 'entity');
  const joined = new Map<string, Record<string, unknown>>();
  for (const e of ownA) if (known(e)) joined.set(e.id, rewrite(e, true));
  for (const e of ownB) if (known(e)) joined.set(e.id, rewrite(e, false));
  const free = healed;
  /** For comparing: every reference by its id, whichever way it was written; one to a third part of the same world by its name alone. "covers" across is no part of it. */
  const canon = (id: string): Record<string, unknown> => {
    const { covers, ...data } = joined.get(id)!;
    const inside = rowsIn(covers).filter((x) => typeof x !== 'string' || !x.startsWith('@@'));
    return plain(mapRefs({ ...data, covers: inside }, (r) => {
      const cross = r.token.startsWith('@@') ? crossOf(r.token) : null;
      if (cross !== null) return family.has(worlds.find((w) => w.handle === cross.handle)?.id ?? bId) ? crossText({ handle: 'same', ref: cross.ref }) : undefined;
      const x = isId(r.token) ? undefined : (byA.has(id) ? idA(r.token, r.key) ?? idB(r.token, r.key) : idB(r.token, r.key) ?? idA(r.token, r.key));
      return x === undefined ? undefined : keep(x);
    }), aId);
  };
  const mapA = baseWorldViewOf(a), mapB = baseWorldViewOf(b);
  for (const [copy] of kept) {
    const original = keep(copy);
    const c = byA.get(copy) ?? byB.get(copy)!, o = byA.get(original) ?? byB.get(original)!;
    if (c.kind === 'view' || same(canon(copy), canon(original))) continue;
    clashes.push({ name: nameOf(o) || nameOf(c), kind: sortOf(o), a: byA.has(copy) ? copy : original, b: byA.has(copy) ? original : copy, why: 'copy' });
  }
  for (const e of ownB) {
    if (!known(e) || kept.has(e.id)) continue;
    for (const name of [nameOf(e), ...rowsIn(e.data._refs).filter((x): x is string => typeof x === 'string')]) {
      if (name === '') continue;
      const there = a.byImportRef(name, sortOf(e));
      if (there !== undefined && !kept.has(there.id) && there.id !== e.id) { clashes.push({ name, kind: sortOf(e), a: there.id, b: e.id, why: 'name' }); break; }
    }
  }
  for (const [copy] of kept) {
    const data = joined.get(copy), original = keep(copy), had = joined.get(original);
    if (data === undefined || had === undefined) continue;
    const across = rowsIn(data.covers).filter((x) => typeof x === 'string' && x.startsWith('@@') && !rowsIn(had.covers).includes(x));
    if (across.length > 0) joined.set(original, { ...had, covers: [...rowsIn(had.covers), ...across] });
  }
  if (clashes.length > 0) refuse('sameName', { count: clashes.length, what: clashes[0]!.name });

  /* -- 4. What goes and what stays -------------------------------------------------------------------------------------------------------------- */

  const staying: Entry[] = [];
  const goes: Entry[] = [];
  const classes = new Set(ownA.filter((e) => e.kind === 'view' && !kept.has(e.id)).map((e) => trimmed(e.data.forClass)).filter((x) => x !== ''));
  for (const e of ownB) {
    if (kept.has(e.id) || OWN_KINDS.has(e.kind) || e.kind === 'importlog') continue;
    if (!known(e) || (e.id === mapB && mapA !== null && keep(mapA) !== e.id) || (e.kind === 'view' && classes.has(trimmed(e.data.forClass)))) staying.push(e); else goes.push(e);
  }
  if (goes.length === 0) refuse('nothingToJoin');
  const moves: PlanMove[] = goes.map((e) => ({ entryId: e.id, from: bId, to: aId, version: e.version }));
  const saveA: PlanSave[] = [];
  const row = (e: Entry, data: Record<string, unknown>): PlanSave => ({ id: e.id, kind: e.kind, ...(e.key === undefined ? {} : { key: e.key }), data, version: e.version });
  /* The map of `a` shows the kinds of towers of `b`, too. */
  const kindsB = mapB === null ? [] : rowsIn(joined.get(mapB)?.steps).filter((s): s is Record<string, unknown> => isObject(s) && s.type === 'source.kind');
  for (const e of [...ownA, ...goes]) {
    if (!known(e) || kept.has(e.id)) continue;
    let data = joined.get(e.id)!;
    if (e.id === (mapA === null ? null : keep(mapA)) && kindsB.length > 0) {
      const steps = rowsIn(data.steps);
      const kindIn = (s: unknown) => (isObject(s) && s.type === 'source.kind' && isObject(s.config) ? trimmed(s.config.kind) : '');
      const more = kindsB.filter((s) => !steps.some((x) => kindIn(x) === kindIn(s)));
      if (more.length > 0 && steps.some((s) => kindIn(s) !== '')) data = { ...data, steps: [...steps, ...more] };
    }
    if (data !== e.data) saveA.push(row(e, data));
  }

  /* -- 5. Settings ------------------------------------------------------------------------------------------------------------------------------- */

  const sources = [...rowsIn(rawA.sources)];
  for (const s of rowsIn(rawB.sources)) if (isObject(s) && s.id !== aId && !sources.some((x) => isObject(x) && x.id === s.id)) sources.push(s);
  if (sources.length > MAX_SOURCES) refuse('sourcesFull', { count: sources.length, max: MAX_SOURCES });
  const regionsB: Record<string, string> = {};
  const hints = joinHints(mapped(rawA.mapHints, true), mapped(rawB.mapHints, false), regionsB);
  const deps: unknown[] = [];
  for (const d of [...rowsIn(mapped(rawA.dependencies, true)), ...rowsIn(mapped(rawB.dependencies, false))]) if (!deps.some((x) => same(x, d) || (isObject(x) && isObject(d) && x.parent === d.parent && x.child === d.child && (x.kind ?? 'prerequisite') === (d.kind ?? 'prerequisite')))) deps.push(d);
  const generalOf = (raw: Readonly<Record<string, unknown>>, inA: boolean): Record<string, unknown> => {
    const { mapHints: _m, dependencies: _d, sources: _s, worlds: _w, groups: _g, from: _f, movedTo: _t, handle: _h, before: _b, ...rest } = raw;
    return mapped(rest, inA);
  };
  const general = united(generalOf(rawA, true), generalOf(rawB, false));

  /* Where a learner finds what he did. */
  const wasB: Record<string, string> = {}, wasA: Record<string, string> = {};
  for (const copy of kept.keys()) { const o = keep(copy); if (byB.has(copy)) wasB[o] = copy; else wasA[o] = copy; }
  const older = (f: From, inA: boolean): From[] => {
    const was: Record<string, string> = {};
    for (const [now, old] of Object.entries(f.was)) {
      if (!isId(now)) { if (inA) was[now] = old; else if (f.id !== aId) for (const [n, o] of Object.entries(regionsB)) if (o === now) was[n] = old; continue; }
      const to = keep(now);
      if (to !== old && lives(to)) was[to] = old;
    }
    return Object.keys(was).length > 0 || (f.id !== aId && f.id !== bId) ? [{ ...f, was }] : [];
  };
  /*
   * Since when the two of a pair were two (`from.ts` apart): a copy is as old as the last cut that names it. The two worlds: since the last cut
   * between them; two that never were one: since ever.
   */
  const madeAt = new Map<string, string>();
  for (const f of [...fromA, ...fromB]) for (const now of Object.keys(f.was)) if (f.at > (madeAt.get(now) ?? '')) madeAt.set(now, f.at);
  const sinceOf = (copy: string): string => { const mine = madeAt.get(copy) ?? '', its = madeOfBoth.has(copy) ? madeAt.get(kept.get(copy)!) ?? '' : ''; return its !== '' && its < mine ? its : mine; };
  const pairs = (list: Readonly<Record<string, string>>, id: string, until: string, side: 'a' | 'b'): From[] => {
    const by = new Map<string, Record<string, string>>();
    for (const [now, copy] of Object.entries(list)) { const since = sinceOf(copy), l = by.get(since) ?? {}; l[now] = copy; by.set(since, l); }
    return [...by].sort((m, n) => (m[0] < n[0] ? -1 : 1)).map(([since, l]) => ({ id, at: until, was: l, apart: since === '' ? NEVER_ONE : since, side }));
  };
  /* A copy that goes had its own name in the older worlds, too (`plan.ts` again). */
  const again = (f: From, inA: boolean): From[] =>
    f.id === aId || f.id === bId ? [] : pairs(Object.fromEntries([...kept.keys()].filter((copy) => (inA ? byA : byB).has(copy)).map((copy) => [keep(copy), copy])), f.id, f.at, inA ? 'a' : 'b');
  const parted = [...fromA.filter((f) => f.id === bId), ...fromB.filter((f) => f.id === aId)].map((f) => f.at).concat([...kept.keys()].map(sinceOf)).sort().pop() ?? '';
  const from: From[] = [
    { id: bId, at, was: regionsB, whole: true, apart: parted === '' ? NEVER_ONE : parted }, ...pairs(wasB, bId, at, 'b'), ...pairs(wasA, aId, at, 'a'),
    ...fromA.flatMap((f) => older(f, true)), ...fromB.flatMap((f) => older(f, false)), ...fromA.flatMap((f) => again(f, true)), ...fromB.flatMap((f) => again(f, false))
  ];
  const beforeA = readBefore(rawA), beforeB = readBefore(rawB);
  const own = new Map<string, Set<string>>();
  for (const x of [beforeA, beforeB]) for (const [via, groups] of x?.own ?? []) if (!lives(via) || kept.has(via)) { const s = own.get(via) ?? new Set<string>(); for (const g of groups) s.add(swapIds(g, (id) => (kept.has(id) ? keep(id) : undefined))); own.set(via, s); }
  /* What the old rules read of towers that are not back. */
  const towers = new Map<string, FarTower>(), builds = new Map<string, readonly string[]>(), cards = new Map<string, string>(), covers = new Map<string, readonly string[]>();
  const swap = (text: string): string => swapIds(text, (id) => (kept.has(id) ? keep(id) : undefined));
  for (const x of [beforeA, beforeB]) {
    for (const [t, far] of x?.towers ?? []) if (!lives(t)) towers.set(t, { groups: [...new Set([...towers.get(t)?.groups ?? [], ...far.groups.map(swap)])], builds: [...new Set([...towers.get(t)?.builds ?? [], ...far.builds])] });
    for (const [t, l] of x?.builds ?? []) { const over = [...new Set([...builds.get(t) ?? [], ...l.filter((b) => !lives(b))])]; if (over.length > 0) builds.set(t, over); }
    for (const [key, g] of x?.cards ?? []) if (key.startsWith(ECHO) || ![...idsAnywhere(key)].some(lives)) cards.set(swap(key), swap(g));
    const left = new Set([...x?.cards ?? []].filter(([key]) => key.startsWith(ECHO) || ![...idsAnywhere(key)].some(lives)).map(([, g]) => g));
    for (const [g, l] of x?.covers ?? []) { const more = left.has(g) ? l : l.filter((b) => left.has(b)); if (more.length > 0) covers.set(swap(g), [...new Set([...covers.get(swap(g)) ?? [], ...more.map(swap)])]); }
  }
  /* What a right answer proved across the border, also on the other side of a question of both (`before.ts` ECHO). */
  const onA = new Set([...byA.keys()].map(keep)), onB = new Set([...byB.keys()].map(keep)), twins = new Set([...kept.keys()].map(keep));
  const leads = new Map<string, Set<string>>();
  for (const e of [...ownA, ...ownB]) if (e.kind === 'entity') for (const x of rowsIn(joined.get(e.id)?.covers)) if (typeof x === 'string' && isId(x)) { const q = keep(e.id), s = leads.get(q) ?? new Set<string>(); s.add(keep(x)); leads.set(q, s); }
  const unitsOf = new Map<string, Map<string, string>>();
  for (const l of [a, b]) for (const c of (await l.cards('learn')).cards) { const q = keep(c.question), m = unitsOf.get(q) ?? new Map<string, string>(); for (const key of [c.key, ...(c.bound ?? []).map((x) => x.key)]) m.set(swap(key), swap(unitOf(c))); unitsOf.set(q, m); }
  for (const [q, its] of unitsOf) {
    const seen = new Set<string>(twins.has(q) ? [q] : []), walk = [...leads.get(q) ?? []];
    while (walk.length > 0) { const x = walk.pop()!; if (seen.has(x)) continue; seen.add(x); walk.push(...leads.get(x) ?? []); }
    if (![...seen].some((x) => (onA.has(x) && !onA.has(q)) || (onB.has(x) && !onB.has(q)) || (x === q && twins.has(q)))) continue;
    const proves = [...new Set([...seen].flatMap((x) => [...unitsOf.get(x)?.values() ?? []]))];
    for (const [key, g] of its) { cards.set(ECHO + key, ECHO + g); covers.set(ECHO + g, [...new Set([...covers.get(ECHO + g) ?? [], ...proves])]); }
  }
  const before = beforeData({ votes: new Set([...beforeA?.votes ?? [], ...beforeB?.votes ?? []].filter((v) => !lives(v))), own, towers, builds, cards, covers });

  const full = (o: Record<string, unknown>): Record<string, unknown> => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && !(Array.isArray(v) && v.length === 0)));
  const wentTo = (rows: readonly unknown[], not: readonly unknown[]): unknown[] => { const idOf = (x: unknown) => (isObject(x) ? x.id : x); return rows.filter((x, i) => !not.includes(idOf(x)) && rows.findIndex((y) => idOf(y) === idOf(x)) === i); };
  const movedTo = wentTo([...rowsIn(rawA.movedTo), ...rowsIn(rawB.movedTo)], [aId, bId]);
  if (rowB !== undefined) worlds.push(rowB);
  saveA.push({
    id: settingsA?.id ?? mint('settings:a'), kind: 'settings', version: settingsA?.version ?? 0,
    data: full({ ...general, ...(handleA === '' ? {} : { handle: handleA }), mapHints: hints, dependencies: deps, sources, worlds: worlds.filter((w) => !husks.has(w.id) || husksNamed.has(w.id)), groups: rowsIn(rawA.groups).length > 0 ? rawA.groups : rawB.groups, movedTo, from, before })
  });
  const { mapHints: _m, dependencies: _d, groups: _g, ...restB } = rawB;
  const saveB: PlanSave[] = [{ id: settingsB?.id ?? mint('settings:b'), kind: 'settings', version: settingsB?.version ?? 0, data: full({ ...restB, movedTo: [{ id: aId, at }, ...wentTo(rowsIn(rawB.movedTo), [aId, bId])] }) }];

  /* The common base calls the towers of `b` by the name of `a` now. */
  const saveCommon = new Map<string, PlanSave[]>();
  for (const s of a.sourceList()) {
    const entries = s.store.all();
    const settings = entries.find((e) => e.kind === 'settings');
    if (settings === undefined || !Array.isArray(settings.data[COMMON_OF]) || !b.sourceList().some((x) => x.store.libraryId === s.store.libraryId)) continue;
    const its = { libraryId: s.store.libraryId, worlds: rowsIn(settings.data.worlds).filter((w): w is Record<string, unknown> & WorldRef => isObject(w) && typeof w.id === 'string' && typeof w.handle === 'string') };
    const hA = its.worlds.find((w) => w.id === aId)?.handle;
    if (hA === undefined) continue;
    const list: PlanSave[] = [];
    for (const e of entries) {
      if (e === settings || !known(e)) continue;
      const data = mapRefs(e.data as Record<string, unknown>, (r) => { const c = r.token.startsWith('@@') ? crossOf(r.token) : null; return c !== null && targetWorld(its, c.handle) === bId ? crossText({ handle: hA, ref: c.ref }) : undefined; });
      if (data !== e.data) list.push(row(e, data));
    }
    if (list.length > 0) saveCommon.set(s.store.libraryId, list);
  }

  /* -- 6. The plan --------------------------------------------------------------------------------------------------------------------------------------- */

  const probe = moves[0]?.entryId ?? null;
  const newIds: NewIds = { there: aId, common: '', group: '', record: given?.record ?? mintId(), made };
  const into = { id: aId, name: options.nameA, handle: handleA }, gone = { id: bId, name: options.nameB, handle: handleB };
  const record: PlanSave = { id: newIds.record, kind: 'importlog', version: byA.get(newIds.record)?.version ?? 0, data: { what: 'join', at, newIds, state: 'planned', probe, into, gone, had: full({ mapHints: rawB.mapHints, dependencies: rawB.dependencies, groups: rawB.groups }) } };
  saveA.push({ ...record, data: { ...record.data, state: 'moved' } });
  const removed = [...kept.keys()];
  const parts: PlanPart[] = [
    { library: aId, save: saveA, remove: removed.filter((id) => byA.has(id)) }, { library: bId, save: saveB, remove: removed.filter((id) => byB.has(id)) },
    ...[...saveCommon].map(([library, save]) => ({ library, save, remove: [] }))
  ];
  limits(moves, parts, refuse);
  if (options.mayWrite !== undefined) for (const p of parts) if (!options.mayWrite(p.library)) refuse('noWrite', { what: p.library });
  const tally = new Map<string, number>();
  for (const e of staying) tally.set(e.kind, (tally.get(e.kind) ?? 0) + 1);
  return {
    what: 'join', refused, at, newIds, into, gone, newBases: [], moves, parts, record, probe, clashes, read: new Set(byB.keys()), towers: { a: towersOf(worldA, a), b: towersOf(worldB, b) },
    lists: { together: removed.map((id) => [id, keep(id)] as const), healed: free, staying: [...tally].map(([kind, count]) => ({ kind, count })) }
  };
}

/** Files that lie in the base their entry comes to need no address. */
export function homeFiles(data: Record<string, unknown>, library: string): Record<string, unknown> {
  const walk = (v: unknown): unknown => {
    if (Array.isArray(v)) { let changed = false; const l = v.map((x) => { const y = walk(x); if (y !== x) changed = true; return y; }); return changed ? l : v; }
    if (!isObject(v)) return v;
    if (isId(v.file) && v.library === library) { const { library: _l, ...rest } = v; return rest; }
    let changed = false;
    const o: Record<string, unknown> = {};
    for (const [k, x] of Object.entries(v)) { const y = walk(x); if (y !== x) changed = true; o[k] = y; }
    return changed ? o : v;
  };
  return walk(data) as Record<string, unknown>;
}

/** The data without the marks of the app, for comparing a copy with its original. */
function plain(data: Record<string, unknown>, library: string): Record<string, unknown> {
  return homeFiles(Object.fromEntries(Object.entries(data).filter(([k]) => !k.startsWith('_') || k === '_kinds')), library);
}

/** Settings of both: what `a` says wins; lists of ids are united, lists of named things by their name. */
function united(a: Record<string, unknown>, b: Record<string, unknown>): Record<string, unknown> {
  const both = (x: unknown, y: unknown): unknown => {
    if (x === undefined) return y;
    if (Array.isArray(x) && Array.isArray(y)) {
      const out = [...x];
      for (const v of y) {
        const i = out.findIndex((o) => same(o, v) || (isObject(o) && isObject(v) && typeof o.name === 'string' && o.name === v.name));
        if (i < 0) out.push(v); else if (isObject(out[i]) && isObject(v)) out[i] = both(out[i], v);
      }
      return out.length === x.length && out.every((v, i) => v === x[i]) ? x : out;
    }
    if (isObject(x) && isObject(y)) { const o: Record<string, unknown> = { ...x }; for (const k of Object.keys(y)) o[k] = both(x[k], y[k]); return o; }
    return x;
  };
  /* Only what holds things of the base; a rule of `a` is not mixed with one of `b`. */
  const LISTS = ['offline', 'helpers', 'ranks', 'tags', 'figures'];
  const out: Record<string, unknown> = { ...b, ...a };
  for (const k of LISTS) { const v = both(a[k], b[k]); if (v !== undefined) out[k] = v; }
  return out;
}

/** The hints of both maps; `was`: the number a region has now → the one it had in `b`. */
function joinHints(a: unknown, b: unknown, was: Record<string, string>): unknown {
  if (!isObject(b)) return a;
  if (!isObject(a)) { rowsIn(b.regions).filter(isObject).filter(hasRegion).forEach((_, i) => { was[`h:${i}`] = `h:${i}`; }); return b; }
  const listed = new Set<string>();
  const collect = (list: unknown) => { for (const r of rowsIn(list).filter(isObject)) { for (const x of rowsIn(r.towers)) if (typeof x === 'string') listed.add(x); collect(r.regions); } };
  collect(a.regions);
  const nameIn = (r: Record<string, unknown>) => trimmed(r.name).toLowerCase();
  const merge = (la: unknown, lb: unknown, keyA: string, keyB: string): unknown[] => {
    const out = rowsIn(la).slice();
    const numbered = () => out.filter((r): r is Record<string, unknown> => isObject(r) && hasRegion(r));
    let n = 0;
    for (const r of rowsIn(lb).filter(isObject)) {
      if (!hasRegion(r)) continue;
      const old = `${keyB}h:${n}`;
      n += 1;
      const i = nameIn(r) === '' ? -1 : out.findIndex((x) => isObject(x) && nameIn(x) === nameIn(r));
      if (i < 0) {
        const towers = rowsIn(r.towers).filter((x) => typeof x !== 'string' || !listed.has(x));
        const one = towers.length === rowsIn(r.towers).length ? r : { ...r, towers };
        out.push(one);
        if (hasRegion(one)) was[`${keyA}h:${numbered().length - 1}`] = old;
        continue;
      }
      const had = out[i] as Record<string, unknown>;
      const now = `${keyA}h:${numbered().indexOf(had)}`;
      if (hasRegion(had)) was[now] = old;
      const inner = merge(had.regions, r.regions, `${now}/`, `${old}/`);
      const more = rowsIn(r.towers).filter((x) => typeof x === 'string' && !listed.has(x));
      const things = isObject(had.hub) && isObject(r.hub) ? rowsIn(r.hub.things).filter((x) => !rowsIn((had.hub as Record<string, unknown>).things).includes(x)) : [];
      if (more.length === 0 && things.length === 0 && inner.length === rowsIn(had.regions).length && inner.every((x, k) => x === rowsIn(had.regions)[k])) continue;
      out[i] = { ...had, ...(more.length === 0 ? {} : { towers: [...rowsIn(had.towers), ...more] }), ...(inner.length === 0 ? {} : { regions: inner }), ...(things.length === 0 ? {} : { hub: { ...(had.hub as Record<string, unknown>), things: [...rowsIn((had.hub as Record<string, unknown>).things), ...things] } }) };
    }
    return out;
  };
  const rows = (k: string) => { const x = rowsIn(a[k]); const y = rowsIn(b[k]).filter((o) => isObject(o) && !x.some((p) => isObject(p) && p.of === o.of)); return y.length === 0 ? a[k] : [...x, ...y]; };
  const o: Record<string, unknown> = { ...b, ...a, regions: merge(a.regions, b.regions, '', ''), short: rows('short'), at: rows('at'), stories: rows('stories'), labs: rows('labs') };
  return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined));
}
