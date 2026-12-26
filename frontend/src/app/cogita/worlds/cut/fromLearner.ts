/**
 * 2026-12-26 — WHO LEARNS IN A WORLD THAT WAS CUT OUT OF ANOTHER ONE, OR JOINED WITH IT (documentation/COGITA-WORLDS.md, 4d), sees what he won
 * there. The rules are in `from.ts`; here they are bound to `Learner` (`learn.ts` `brings`), to the class view and to the marks of the
 * neighbours.
 *
 * <code>
 *   bringAlong(learner, lib)   before `load`: one ordinary learner of the same person for every library of `settings.from`, only to read — but
 *                              what waited on this device for the old world (offline answers, places, values) still goes there. A world that
 *                              is not cut costs nothing: `comesFrom(lib)` says so without loading this file
 *   …unreachable               `load` fails instead of showing a world without the towers won before: ranks and marks are written from what is seen.
 *                              A device that has learnt here keeps a copy of all of them; what the service refuses (gone, closed) counts as nothing
 *   marks                      a value he deletes here, a card he is asked again: the old world still holds it, so `~gone.<key>` is stored with it
 *   areaProgressOf             the class view: each pupil with what he did before the cut
 *   backHere(lib, learner)     which answers of a neighbour prove nothing here (`from.ts` heldBack), with his model
 * </code>
 * Checked in `scripts/app-worlds-cut-check.mjs` and in a drive through the real service (26 December 2026).
 */

import { WorkspaceError } from '../../../core/session';
import { absorb, areaProgress, EMPTY_PROGRESS, Learner, type Brings, type Holder, type LearnerProgress, type Progress, type Target } from '../../learn';
import type { CogitaLibrary } from '../../store';
import { learnerModel } from '../../worldmap/learnerTowers';
import { linesOf } from '../../worldmap/wmLines';
import { effectiveWorldFor } from '../../worldmap/wmReview';
import { baseWorldOf } from '../heightMap';
import { nameKey } from '../heightRead';
import { farIds, readBefore, readFrom, type BeforeCut, type From } from './before';
import { GONE, growsOnly, heldBack, offKey, unitsIn, withFrom } from './from';

const NOTHING: ReadonlyMap<string, Progress> = new Map();
const refused = (e: WorkspaceError | null): boolean => [403, 404, 410].includes((e as { readonly status?: number } | null)?.status ?? 0);
const timeOf = (at: string): number => { const n = Date.parse(at); return Number.isFinite(n) ? n : 0; };

/** Where a world came from, and what the rules of before still need. */
interface Origin { readonly from: readonly From[]; readonly others: readonly string[]; readonly before: BeforeCut | null; readonly far: (id: string) => boolean }
const ORIGINS = new WeakMap<object, { readonly data: unknown; readonly origin: Origin }>();
export function originOf(lib: CogitaLibrary): Origin {
  const data = lib.settingsEntry()?.data;
  const had = ORIGINS.get(lib);
  if (had !== undefined && had.data === data) return had.origin;
  const from = readFrom(data), before = readBefore(data), far = farIds(before);
  const origin: Origin = {
    from, before, others: [...new Set(from.map((f) => f.id))].filter((id) => id.toLowerCase() !== lib.libraryId.toLowerCase()),
    far
  };
  ORIGINS.set(lib, { data, origin });
  return origin;
}
/** Is a thing of this world, or one the rules of before still read? A part of a base, or one whose sources still load, does not know the rest: everything is kept. */
function hasOf(lib: CogitaLibrary): (id: string) => boolean {
  if (lib.store.partial || !lib.sourcesLoaded()) return () => true;
  const { far } = originOf(lib);
  return (id) => lib.entry(id) !== undefined || far(id);
}

class FromWorlds implements Brings {
  private readonly learners = new Map<string, Learner>();
  /** What the service refuses, or never had. */
  private others: ReadonlyMap<string, Progress> = NOTHING;
  private shown: { readonly of: Progress; readonly with: ReadonlyMap<string, Progress>; readonly from: readonly From[]; readonly revision: number; readonly made: Progress } | null = null;
  private offs: (() => void)[] = [];

  constructor(private readonly lib: CogitaLibrary, private readonly holder: Holder) { this.each(); }

  /** One learner for every world it names now (a second cut may have named another one since). */
  private each(): Learner[] {
    return originOf(this.lib).others.map((id) => {
      let one = this.learners.get(id);
      if (one === undefined) { one = new Learner(id, this.holder, null); this.learners.set(id, one); }
      return one;
    });
  }

  private now(): ReadonlyMap<string, Progress> {
    const { others } = originOf(this.lib);
    if (others.length === this.others.size && others.every((id) => this.others.get(id) === this.learners.get(id)?.progress)) return this.others;
    this.others = new Map(this.each().map((l) => [l.libraryId, l.progress] as const));
    return this.others;
  }

  readonly view = (mine: Progress): Progress => {
    const origin = originOf(this.lib), others = this.now(), s = this.shown;
    if (s !== null && s.of === mine && s.with === others && s.from === origin.from && s.revision === this.lib.revision) return s.made;
    const made = withFrom(mine, { libraryId: this.lib.libraryId, from: origin.from, others, has: hasOf(this.lib), before: origin.before, ...unitsIn(this.lib) });
    this.shown = { of: mine, with: others, from: origin.from, revision: this.lib.revision, made };
    return made;
  };

  /* An answer after the cut is of this world alone: into what is shown, too. Anything older may say more (a copy): reckoned anew. */
  readonly grew = (had: Progress, now: Progress, body: unknown): void => {
    const s = this.shown;
    if (s === null || s.of !== had) return;
    const { from } = originOf(this.lib);
    const since = Math.max(0, ...from.map((f) => timeOf(f.at) || Infinity));
    const { answers = [], snapshots = [], positions = [], runs = [] } = body as { readonly answers?: readonly { at: number }[]; readonly snapshots?: readonly { at: number }[]; readonly positions?: readonly { at: number; flow: string }[]; readonly runs?: readonly unknown[] };
    if ([...answers, ...snapshots, ...positions].some((x) => !(x.at >= since)) || positions.some((p) => p.flow.startsWith('goal:')) || (runs.length > 0 && from.some((f) => f.id === this.lib.libraryId))) return;
    this.shown = { ...s, of: now, made: absorb(s.made, body) };
  };

  readonly marks = (next: Progress, values: Readonly<Record<string, number | null>>, suspend: Readonly<Record<string, boolean>>): Record<string, number> => {
    const seen = this.view(next), out: Record<string, number> = {};
    for (const [k, v] of Object.entries(values)) {
      const is = seen.values[k];
      if (v === null ? is !== undefined : is === undefined || (is !== v && !growsOnly(k))) out[GONE + k] = Date.now();
    }
    for (const [card, on] of Object.entries(suspend)) if (seen.suspended.has(card) !== on) out[GONE + offKey(card)] = Date.now();
    return out;
  };

  readonly load = async (target: Target | null): Promise<void> => {
    await Promise.all(this.each().map(async (one) => {
      one.target = target;
      await one.load();
      if (one.holder.kind !== 'local' && one.seen === '' && !refused(one.missed)) throw one.missed ?? new WorkspaceError('');
    }));
    /* What waited here for the old world, now that it is known where answers go. */
    if (target !== null) for (const one of this.each()) void one.flush().catch(() => undefined);
  };
  readonly loadWhole = async (): Promise<boolean> => (await Promise.all(this.each().map(async (one) => await one.loadWhole() || refused(one.missed)))).every(Boolean);
  readonly keepHere = async (): Promise<boolean> => (await Promise.all(this.each().map(async (one) => await one.keepHere() || refused(one.missed)))).every(Boolean);

  readonly seen = (here: string): string => [here, ...this.each().filter((one) => !refused(one.missed)).map((one) => one.seen)].reduce((a, b) => (a < b ? a : b));

  readonly listen = (changed: (() => void) | null): void => {
    for (const off of this.offs) off();
    this.offs = changed === null ? [] : this.each().map((one) => one.subscribe(changed));
  };
}

/** THE LEARNER OF THIS WORLD BRINGS ALONG what he has where it came from. Before `load`; again: nothing changes. */
export function bringAlong(learner: Learner, lib: CogitaLibrary): void {
  if (learner.brings === null && originOf(lib).from.length > 0) learner.brings = new FromWorlds(lib, learner.holder);
}

/**
 * WHAT SOMEBODY HAS IN THESE WORLDS, AS STORED — and in those they came from: what a trial needs (`tryCut.ts`). Read anew. What the service
 * refuses counts as nothing; what cannot be reached fails: a trial that knows only half would say that nothing changes.
 */
export async function heldOf(libs: readonly CogitaLibrary[], holder: Holder): Promise<ReadonlyMap<string, Progress>> {
  const ids = new Set(libs.flatMap((l) => [l.libraryId, ...originOf(l).others]));
  return new Map(await Promise.all([...ids].map(async (id) => {
    const one = new Learner(id, holder, null);
    if (!await one.loadWhole() && !refused(one.missed)) throw one.missed ?? new WorkspaceError('');
    return [id, one.progress] as const;
  })));
}

/* -- The class view ------------------------------------------------------------------------------------------------------------------ */

/**
 * THE PUPILS OF AN AREA IN THIS WORLD (`learn.ts` areaProgress), each with what he did in the worlds it came from. Who has done nothing here
 * yet is there with what he brings.
 */
export async function areaProgressOf(lib: CogitaLibrary, areaId: string, intake: Uint8Array | null, keyOf?: Parameters<typeof areaProgress>[3]): Promise<LearnerProgress[]> {
  const { from, others, before: rules } = originOf(lib), has = hasOf(lib);
  const own = await areaProgress(areaId, lib.libraryId, intake, keyOf);
  if (others.length === 0 && from.length === 0) return own;
  const before = new Map(await Promise.all(others.map(async (id) => [id, new Map((await areaProgress(areaId, id, intake, keyOf)).map((p) => [p.holder, p] as const))] as const)));
  const people = new Map(own.map((p) => [p.holder, p] as const));
  for (const list of before.values()) for (const p of list.values()) if (!people.has(p.holder)) people.set(p.holder, { ...p, progress: EMPTY_PROGRESS });
  return [...people.values()].map((p) => {
    const theirs = [...before].flatMap(([id, list]) => { const one = list.get(p.holder); return one === undefined ? [] : [[id, one] as const]; });
    return {
      ...p, progress: withFrom(p.progress, { libraryId: lib.libraryId, from, others: new Map(theirs.map(([id, one]) => [id, one.progress] as const)), has, before: rules, ...unitsIn(lib) }),
      lastAt: theirs.reduce((at, [, one]) => (one.lastAt > at ? one.lastAt : at), p.lastAt)
    };
  });
}

/* -- Proofs of the neighbours -------------------------------------------------------------------------------------------------------- */

type Back = ReturnType<typeof heldBack>;
const BACK = new WeakMap<Learner, { readonly revision: number; readonly suspended: ReadonlySet<string>; readonly back: Back }>();
/** WHICH ANSWERS OF A NEIGHBOUR PROVE NOTHING HERE; `undefined`: this world was never cut. Not cheap: ask only when there are proofs. */
export async function backHere(lib: CogitaLibrary, learner: Learner, question: (name: string) => string | undefined): Promise<Back | undefined> {
  const { from, before } = originOf(lib);
  if (from.length === 0 && before === null) return undefined;
  const had = BACK.get(learner);
  if (had !== undefined && had.revision === lib.revision && had.suspended === learner.progress.suspended) return had.back;
  const { cards } = await lib.cards('learn', { quiet: true });
  const { world, flows } = await baseWorldOf(lib);
  /* Of the model only what does not change with an answer is asked. */
  const { model } = learnerModel(lib, { world, lines: linesOf(world, flows) }, cards, learner, effectiveWorldFor(lib, learner), Date.now());
  const sessions = new Set(lib.docs('classsession').map((d) => d.id));
  const back = heldBack({
    from, before, answers: { has: (id) => learner.progress.answers.has(id) }, model, question, isVote: (via) => sessions.has(via),
    namesOf: (id) => { const ref = lib.entry(id)?.data._ref; return [nameKey(id), ...(typeof ref === 'string' && ref !== '' ? [nameKey(`@${ref}`)] : [])]; }
  });
  BACK.set(learner, { revision: lib.revision, suspended: learner.progress.suspended, back });
  return back;
}
