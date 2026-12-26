/**
 * 2026-12-26 — A PLAN, TRIED IN MEMORY (documentation/COGITA-WORLDS.md, 4d): the moves and parts are applied to copies of the open bases as the
 * service would do it, the worlds are read again, and for every learner given everything is compared — tower by tower, place by place, value by
 * value. Nothing is sent, nothing of the open bases changes.
 *
 * <code>
 *   applyPlan      the bases after the plan (`Map` library id → base with its sources); a version that no longer fits: `StaleError`, as the service says "stale"
 *   standingOf     what one learner has in some worlds side by side: his progress in each (`from.ts` withFrom), what they prove to each other, his towers
 *   compare        the same learner before and after: what differs
 *   tryPlan        all of it for a cut or a join: for the preview (with the progress of whoever is looking) and for the check
 * </code>
 * A learner is a map library id → his progress as stored there. Towers are the same when won, level, known questions and the time they fall (to two
 * seconds: a proof of another world carries whole seconds) are. When two worlds are JOINED, more of any of these is no difference either: what
 * was answered in both since the cut adds up. Checked in `scripts/app-worlds-cut-check.mjs`.
 */

import { cleanData, type Entry } from '../../../library/libraryStore';
import type { Card } from '../../cardBasics';
import { gradeOf } from '../../knowness';
import { EMPTY_PROGRESS, type Progress } from '../../learn';
import { MemoryStore } from '../../memoryBase';
import { spacingFor } from '../../spacing';
import { CogitaLibrary, readSettings, type Source } from '../../store';
import { PICTURE_FLOW, type HeightMap } from '../types';
import { learnerModel } from '../../worldmap/learnerTowers';
import { needsMet, type ModelState, type ModelWorld } from '../../worldmap/model';
import type { Island } from '../../worldmap/regions/rgIsland';
import { linesOf } from '../../worldmap/wmLines';
import type { Lines, World } from '../../worldmap/wmTypes';
import { effectiveWorldFor } from '../../worldmap/wmReview';
import { baseWorldOf, buildHeightMap } from '../heightMap';
import { nameKey } from '../heightRead';
import { readNear, type Near } from '../near';
import { crossOf, targetWorld } from '../outerRefs';
import { collectProofs, provenOf, provingInto } from '../proofs';
import { farIds, GONE, unitsIn, heldBack, mergedValue, readBefore, readFrom, withFrom } from './from';
import type { CutPlan, JoinPlan } from './plan';
import { idsAnywhere } from './refs';

/** What a plan is, for trying it. */
export type AnyPlan = Pick<CutPlan | JoinPlan, 'moves' | 'parts' | 'at'>;

export class StaleError extends Error {
  constructor(readonly entryId: string) { super(`stale: ${entryId}`); }
}

/** The bases after the plan: every library it touches, copied, and with its sources open. `libs`: the open bases (their sources come along). */
export function applyPlan(libs: readonly CogitaLibrary[], plan: AnyPlan): ReadonlyMap<string, CogitaLibrary> {
  const sources = new Map<string, Source>();
  const areas = new Map<string, string>();
  for (const l of libs) { areas.set(l.libraryId, l.areaId); for (const s of l.sourceList()) { sources.set(s.store.libraryId, s); areas.set(s.store.libraryId, s.store.areaId); } }
  const area = libs[0]!.areaId;
  const now = new Map<string, Map<string, Entry>>();
  const open = (id: string): Map<string, Entry> => {
    let m = now.get(id);
    if (m === undefined) {
      const store = libs.find((l) => l.libraryId === id)?.store ?? sources.get(id)?.store;
      m = new Map((store?.all() ?? []).map((e) => [e.id, e] as const));
      now.set(id, m);
    }
    return m;
  };
  for (const l of libs) open(l.libraryId);
  for (const m of plan.moves) {
    const from = open(m.from), e = from.get(m.entryId);
    if (e === undefined || e.version !== m.version) throw new StaleError(m.entryId);
    from.delete(m.entryId);
    open(m.to).set(m.entryId, { ...e, libraryId: m.to });
  }
  for (const p of plan.parts) {
    const store = open(p.library);
    for (const s of p.save) {
      const had = store.get(s.id);
      if ((had?.version ?? 0) !== s.version) throw new StaleError(s.id);
      const key = s.key ?? had?.key;
      store.set(s.id, {
        libraryId: p.library, id: s.id, kind: s.kind, ...(key === undefined ? {} : { key }), data: cleanData(s.data, s.kind), version: s.version + 1, epoch: had?.epoch ?? 1,
        createdAt: had?.createdAt ?? plan.at, updatedAt: plan.at, publishedAt: had?.publishedAt ?? null, publishedAs: had?.publishedAs ?? null
      });
    }
    for (const id of p.remove) if (!store.delete(id)) throw new StaleError(id);
  }
  const stores = new Map<string, MemoryStore>();
  for (const [id, entries] of now) { const s = new MemoryStore(id, areas.get(id) ?? area, true); s.adopt(entries.values()); stores.set(id, s); }
  return new Map([...stores].map(([id, store]) => {
    const lib = new CogitaLibrary(store, false);
    const settings = readSettings(store.all().find((e) => e.kind === 'settings')?.data);
    lib.setSources(settings.sources.flatMap((ref): Source[] => {
      const mine = stores.get(ref.id);
      const had = sources.get(ref.id);
      return mine !== undefined ? [{ store: mine, kind: had?.kind ?? ref.kind, name: had?.name ?? ref.name }] : had !== undefined ? [had] : [];
    }));
    return [id, lib] as const;
  }));
}

/* -- One learner in worlds side by side ---------------------------------------------------------------------------------------------- */

/** His own progress as stored, by library. */
export type Held = ReadonlyMap<string, Progress>;

interface Still {
  readonly lib: CogitaLibrary;
  readonly world: World;
  readonly lines: Lines;
  readonly cards: readonly Card[];
  readonly near: Near;
  readonly has: (id: string) => boolean;
  /** The name of a question here → its id. */
  readonly question: (name: string) => string | undefined;
}

/* A height map without a map: names, needs and proofs; no places, no outlines (the island costs more than all the rest). */
const NO_ISLAND = { pos: new Map(), map: { nodes: new Map() }, fields: { arcs: [], leaf: [] } } as unknown as Island;
const STILL = new WeakMap<CogitaLibrary, { readonly revision: number; readonly still: Promise<Still> }>();

function stillOf(lib: CogitaLibrary): Promise<Still> {
  const had = STILL.get(lib);
  if (had !== undefined && had.revision === lib.revision) return had.still;
  const still = (async (): Promise<Still> => {
    const { world, cards, flows, stamp } = await baseWorldOf(lib);
    const entries = lib.store.all();
    const map: HeightMap = buildHeightMap(lib, world, NO_ISLAND, stamp);
    const row = { libraryId: lib.libraryId, areaId: lib.areaId, name: lib.libraryId, open: false };
    const names = new Map<string, string>();
    for (const id of world.questionCards.keys()) { const q = id.split(':')[0]!; const ref = lib.entry(q)?.data._ref; names.set(nameKey(q), q); if (typeof ref === 'string' && lib.isOwn(q)) names.set(nameKey(`@${ref}`), q); }
    return {
      lib, world, cards, lines: linesOf(world, flows), near: { ...readNear(row, entries.filter((e) => e.kind !== 'worldmap')), map },
      has: (id) => lib.entry(id) !== undefined, question: (name) => names.get(name)
    };
  })();
  STILL.set(lib, { revision: lib.revision, still });
  return still;
}

export interface Standing {
  readonly lib: CogitaLibrary;
  readonly progress: Progress;
  readonly model: ModelWorld;
  readonly state: ModelState;
  /** Everything before the tower is won, here and in the other worlds. */
  readonly open: (tower: string) => boolean;
}

/** WHAT HE HAS in these worlds, each with what the others prove there. Common bases are no worlds: only what has towers. */
export async function standingOf(libs: Iterable<CogitaLibrary>, held: Held, now: number): Promise<Standing[]> {
  const all = (await Promise.all([...libs].map(stillOf))).filter((s) => [...s.world.places.keys()].some((id) => s.lib.isOwn(id)) || s.near.movedTo.length > 0);
  const nears = all.map((s) => s.near);
  const out: Standing[] = [];
  const byLib = new Map(all.map((s) => [s.near.libraryId, s] as const));
  /* What an answer there proves is asked of the answers as they are stored: of this world and of those it came from (`plan.ts`, contract). */
  const answersOf = (id: string) => {
    const from = byLib.get(id)?.near.from ?? [];
    return [...new Map([id, ...from.map((f) => f.id)].flatMap((x) => [...held.get(x)?.answers ?? []])).values()];
  };
  const states = new Map<string, ModelState>();
  for (const s of all) {
    const id = s.near.libraryId;
    if (s.world.places.size === 0) continue;
    const settings = s.lib.settingsEntry()?.data;
    const from = readFrom(settings), before = readBefore(settings), far = farIds(before);
    const sessions = new Set(s.lib.docs('classsession').map((d) => d.id));
    const progress = withFrom(held.get(id) ?? EMPTY_PROGRESS, { libraryId: id, from, others: held, has: (x) => s.has(x) || far(x), before, ...unitsIn(s.lib) });
    const proving = provingInto(id, nears);
    const eff = effectiveWorldFor(s.lib, { progress });
    const base = learnerModel(s.lib, s, s.cards, { progress, spacing: spacingFor(s.lib, { progress }) }, eff, now);
    const back = heldBack({
      from, before, answers: progress.answers, model: base.model, question: s.question, isVote: (via) => sessions.has(via),
      namesOf: (x) => { const ref = s.lib.entry(x)?.data._ref; return [nameKey(x), ...(typeof ref === 'string' ? [nameKey(`@${ref}`)] : [])]; }
    });
    const { proofs } = await collectProofs(proving, () => false, null, (x) => Promise.resolve({ answers: answersOf(x), now: '' }), back);
    const proven = provenOf(proofs, s.question);
    const { model, state } = proven.size === 0 ? base : learnerModel(s.lib, s, s.cards, { progress, spacing: spacingFor(s.lib, { progress }), beside: { proven } }, eff, now);
    states.set(id, state);
    out.push({ lib: s.lib, progress, model, state, open: (tower) => needsMet(model, { ...state, options: { ...state.options, outer } }, tower) });
  }
  /** What stands in another world, also where that one was cut since. */
  function outerFrom(home: Near, text: string): boolean | undefined {
    const ref = crossOf(text);
    const first = ref === null ? null : targetWorld(home, ref.handle);
    if (ref === null || first === null) return undefined;
    const todo = [first], seen = new Set<string>();
    while (todo.length > 0) {
      const id = todo.pop()!;
      const w = byLib.get(id);
      if (w === undefined || seen.has(id)) continue;
      seen.add(id);
      const name = ref.ref.startsWith('@') ? w.lib.byImportRef(ref.ref, 'entity')?.id : ref.ref;
      if (name !== undefined && w.world.places.has(name) && w.lib.isOwn(name)) return states.get(id)?.towers.get(name)?.conquered === true;
      todo.push(...w.near.movedTo);
    }
    return undefined;
  }
  function outer(text: string, _now: number, by?: string): 'has' | 'lacks' | 'unknown' {
    const home = by === undefined ? undefined : all.find((s) => s.lib.isOwn(by));
    const won = home === undefined ? undefined : outerFrom(home.near, text);
    return won === undefined ? 'unknown' : won ? 'has' : 'lacks';
  }
  return out;
}

/* -- Comparing --------------------------------------------------------------------------------------------------------------------------- */

export interface Difference {
  readonly what: 'tower' | 'won' | 'level' | 'known' | 'falls' | 'open' | 'place' | 'value' | 'suspended' | 'answers';
  /** The tower, the path, the key of the value or card. */
  readonly of: string;
  readonly before?: string | number | boolean | null;
  readonly after?: string | number | boolean | null;
}

/** To two seconds, or to a millionth of the time it still holds. */
const near = (a: number | null, b: number | null, now: number): boolean => a === b || (a !== null && b !== null && Math.abs(a - b) <= Math.max(2000, Math.abs(a - now) * 1e-6));
const show = (p: { readonly step: string; readonly visited: readonly string[]; readonly done?: boolean }): string => `${p.step}|${p.visited.length}|${p.done === true}`;

/** Before and after. `renamed`: an id that fell together with another one (joining: copy → original). `gains`: more than before is no difference. */
export function compare(before: readonly Standing[], after: readonly Standing[], now: number, renamed: (id: string) => string = (id) => id, gains = false): Difference[] {
  const out: Difference[] = [];
  const home = new Map<string, Standing>();
  for (const s of after) for (const id of s.model.order) if (s.lib.isOwn(id)) home.set(id, s);
  /*
   * Of two worlds that came from one, the word about a thing has the one where it stands: the other still holds what was said there before the cut
   * ("suspended", though it was asked again since). Of a copy that falls together with its original: the original — but a card that was left out
   * on one of the two sides stays left out (`from.ts`): its towers over there have one card less to know, and none is lost.
   */
  const ownerOf = (id: string | undefined): Standing | undefined => (id === undefined ? undefined : before.find((s) => s.lib.isOwn(id)));
  const hasWord = (b: Standing, id: string | undefined, nowId: string | undefined, said: (p: Progress) => boolean): boolean => {
    const owner = ownerOf(id), first = nowId === undefined || nowId === id ? undefined : ownerOf(nowId);
    return (owner === undefined || b.lib.isOwn(id!)) && (first === undefined || said(first.progress));
  };
  const fewer = new Set<string>();
  for (const b of before) for (const k of b.progress.suspended) {
    const key = k.replace(/[0-9a-f-]{36}/gi, renamed), first = key === k ? undefined : ownerOf([...idsAnywhere(key)].pop());
    if (first !== undefined && first !== b && !first.progress.suspended.has(key)) for (const id of first.model.groups.get(first.model.cardGroup.get(key) ?? '')?.towers ?? []) fewer.add(id);
  }
  const anywhere = (id: string): Standing[] => { const l = home.get(id); return l !== undefined ? [l] : after.filter((s) => s.lib.isOwn(id)); };
  for (const b of before) {
    for (const id of b.model.order) {
      if (!b.lib.isOwn(id)) continue;
      const a = home.get(id);
      const x = b.state.towers.get(id)!, y = a?.state.towers.get(id);
      if (a === undefined || y === undefined) { out.push({ what: 'tower', of: id }); continue; }
      if (fewer.has(id) && (y.conquered || !x.conquered)) continue;
      const more = gains && y.conquered;
      if (!more && (x.conquered !== y.conquered || x.phase !== y.phase)) out.push({ what: 'won', of: id, before: x.phase, after: y.phase });
      if (gains ? y.level < x.level : x.level !== y.level) out.push({ what: 'level', of: id, before: x.level, after: y.level });
      if ((gains ? y.known < x.known : x.known !== y.known) || x.groups !== y.groups) out.push({ what: 'known', of: id, before: `${x.known}/${x.groups}`, after: `${y.known}/${y.groups}` });
      if (!near(x.fallsAt, y.fallsAt, now) && !(more && (y.fallsAt === null || !x.conquered || (x.fallsAt !== null && y.fallsAt > x.fallsAt)))) out.push({ what: 'falls', of: id, before: x.fallsAt, after: y.fallsAt });
      const o = b.open(id), p = a.open(id);
      if (o !== p && !(gains && p)) out.push({ what: 'open', of: id, before: o, after: p });
    }
    /* Places: where the path, the story is now; the younger one of two that fell together counts. */
    for (const p of b.progress.positions.values()) {
      if (p.flow === PICTURE_FLOW || p.flow.startsWith('goal:')) continue;
      const flow = p.flow.replace(/[0-9a-f-]{36}/gi, renamed);
      const ids = [...idsAnywhere(flow)];
      const where = ids.length === 0 ? after : anywhere(ids[0]!);
      if (where.length === 0) continue;
      const q = where.map((s) => s.progress.positions.get(flow)).find((z) => z !== undefined);
      if (q === undefined || q.at < p.at || (q.at === p.at && show(q) !== show(p))) out.push({ what: 'place', of: p.flow, before: show(p), after: q === undefined ? null : show(q) });
    }
    /* Values that name something: where it is now. A region is told by its number (`from.ts`): not here. */
    for (const [k, v] of Object.entries(b.progress.values)) {
      if (/^~(rank|chapter)\.h:/.test(k) || k.startsWith(GONE)) continue;
      const key = k.replace(/[0-9a-f-]{36}/gi, renamed);
      const ids = [...idsAnywhere(key)];
      if (!hasWord(b, [...idsAnywhere(k)][0], ids[0], (p) => p.values[key] !== undefined)) continue;
      for (const s of ids.length === 0 ? [] : anywhere(ids[0]!)) {
        const w = s.progress.values[key];
        if (w !== v && !(key !== k && w !== undefined)) out.push({ what: 'value', of: k, before: v, after: w ?? null });
      }
    }
    for (const k of b.progress.suspended) {
      const key = k.replace(/[0-9a-f-]{36}/gi, renamed);
      const id = [...idsAnywhere(key)].pop();
      if (!hasWord(b, [...idsAnywhere(k)].pop(), undefined, () => true)) continue;
      for (const s of id === undefined ? after : anywhere(id)) if (!s.progress.suspended.has(key)) out.push({ what: 'suspended', of: k });
    }
    /* The record of a copy ("<id>~<tag>", `from.ts`) is the answer it was made of. */
    const bare = (id: string): string => id.replace(/(~[0-9a-f]{1,8})+$/i, '');
    const kept = new Set(after.flatMap((s) => [...s.progress.answers.keys()].map(bare)));
    let lost = 0;
    /* A mistake on a card that was two is left out when it is one again (`from.ts` apart). */
    for (const [id, a] of b.progress.answers) if (!kept.has(bare(id)) && !(gains && gradeOf(a.correctness) !== 'correct')) lost += 1;
    if (lost > 0) out.push({ what: 'answers', of: b.lib.libraryId, before: b.progress.answers.size, after: b.progress.answers.size - lost });
  }
  /* Values of a world as a whole (the first award, a counter): in every world that comes from it; of two that were joined as `from.ts` puts them together. */
  for (const s of after) {
    const mine = s.lib.libraryId, from = new Set(readFrom(s.lib.settingsEntry()?.data).map((f) => f.id));
    const was = new Map<string, number>();
    /* What was deleted here stays deleted, whatever the others hold (`~gone.`, `from.ts`). */
    const deleted = (b: Standing, k: string): boolean => k.startsWith(GONE) || (b.lib.libraryId !== mine && before.some((x) => x.lib.libraryId === mine && x.progress.values[GONE + k] !== undefined));
    for (const b of [...before.filter((x) => x.lib.libraryId === mine), ...before.filter((x) => x.lib.libraryId !== mine && from.has(x.lib.libraryId))]) {
      for (const [k, v] of Object.entries(b.progress.values)) if (idsAnywhere(k).size === 0 && !/^~(rank|chapter)\.h:/.test(k) && !deleted(b, k)) { const had = was.get(k); was.set(k, had === undefined ? v : mergedValue(k, had, v)); }
    }
    for (const [k, v] of was) if (s.progress.values[k] !== v) out.push({ what: 'value', of: k, before: v, after: s.progress.values[k] ?? null });
  }
  return out;
}

export interface Trial {
  /** The bases after it, by library id. */
  readonly libs: ReadonlyMap<string, CogitaLibrary>;
  /** Per learner what differs; all empty: nobody notices anything. */
  readonly differences: readonly (readonly Difference[])[];
  readonly same: boolean;
}

/** THE TRIAL of a cut (`libs`: the one open base) or of a join (both), for these learners. A plan that is refused is not tried. */
export async function tryPlan(libs: readonly CogitaLibrary[], plan: AnyPlan & Pick<CutPlan | JoinPlan, 'refused' | 'what'>, learners: readonly Held[], now = Date.now()): Promise<Trial | null> {
  if (plan.refused.length > 0) return null;
  const after = applyPlan(libs, plan);
  const renamed = new Map(plan.what === 'join' ? (plan as unknown as JoinPlan).lists.together : []);
  const differences: Difference[][] = [];
  for (const held of learners) differences.push(compare(await standingOf(libs, held, now), await standingOf(after.values(), held, now), now, (id) => renamed.get(id) ?? id, plan.what === 'join'));
  return { libs: after, differences, same: differences.every((d) => d.length === 0) };
}
