/**
 * 2026-12-26 — WHAT THE SCREEN SHOWS BEFORE A CUT (documentation/COGITA-WORLDS.md, 4d): out of a plan, nothing but data — ids, counts and
 * codes; every word belongs to the screen.
 *
 * <code>
 *   previewCut(lib, plan, { nears, held })     both worlds, the common base, what crosses, what is copied, how many entries change, who else
 *                                              names what moves, the findings of `worldChecks` that were not there before, and the trial
 *   previewJoin(a, b, plan, { nears, held })   the same for joining: what falls together, what clashes, what stays
 * </code>
 * WHAT IT CANNOT KNOW (`UNKNOWN`, the screen says it): additions and worlds this person may not read, and what they name here; the progress of
 * anybody else, and who is learning right now; answers given without a network and not sent yet; links from pages, texts and messages (they
 * go on by `movedTo`). The trial holds for whoever is looking; the check (`scripts/app-worlds-cut-check.mjs`) holds it for everybody.
 */

import { worldChecks, type WorldFinding } from '../../worldChecks';
import type { CogitaLibrary } from '../../store';
import { nameKey } from '../heightRead';
import { additionsOf } from '../home';
import type { Near } from '../near';
import { crossOf, targetWorld } from '../outerRefs';
import type { CutPlan, JoinPlan, PlanLists, PlanMove, PlanPart, Refusal } from './plan';
import { tryPlan, type Held, type Trial } from './tryCut';

export const UNKNOWN = ['otherAdditions', 'otherWorlds', 'otherLearners', 'whoLearns', 'unsentAnswers', 'linksOutside'] as const;

export interface PreviewWorld {
  readonly id: string;
  readonly name: string;
  readonly handle: string;
  readonly towers: readonly string[];
  readonly questions: number;
  readonly paths: number;
  readonly stories: readonly string[];
  readonly labs: readonly string[];
  readonly sessions: number;
}

/** Another world that names something that moves: it goes on working (`movedTo`), its author may write the new name. */
export interface Naming { readonly id: string; readonly name: string; /** What moves and is named there. */ readonly things: readonly string[] }

export interface Entries {
  /** They change their library, sealed as they are. */
  readonly moved: number;
  /** Written anew (sealed again), moved or not. */
  readonly changed: number;
  /** Did not exist before. */
  readonly made: number;
  readonly removed: number;
}

/** What `worldChecks` says now and did not say before. */
export interface FreshFindings { readonly world: string; readonly before: number; readonly after: number; readonly fresh: readonly WorldFinding[] }

export interface CutPreview {
  readonly refused: readonly Refusal[];
  readonly here: PreviewWorld;
  readonly there: PreviewWorld;
  readonly common: { readonly id: string; readonly name: string; readonly isNew: boolean; readonly kinds: PlanLists['common'] } | null;
  readonly lists: PlanLists;
  readonly entries: Entries;
  /** Additions to the old world that this person reads, and what of theirs belongs to the new one now. They stay additions of the old. */
  readonly additions: readonly Naming[];
  readonly neighbours: readonly Naming[];
  readonly unknown: typeof UNKNOWN;
  /** Absent for a plan that is refused. */
  readonly findings?: readonly FreshFindings[];
  readonly trial?: Trial;
}

export interface PreviewOptions {
  /** What this person's other worlds say (`near.ts` allNears). */
  readonly nears?: readonly Near[];
  /** The own progress of whoever is looking, as stored, by library: with it the plan is tried. */
  readonly held?: Held;
  readonly now?: number;
  /** `false`: only what the plan itself says — no trial, no findings (they take the most time). */
  readonly trial?: boolean;
}

const entriesOf = (plan: { readonly moves: readonly PlanMove[]; readonly parts: readonly PlanPart[] }): Entries => {
  const saves = plan.parts.flatMap((p) => p.save);
  const made = saves.filter((s) => s.version === 0).length;
  return { moved: plan.moves.length, changed: saves.length - made, made, removed: plan.parts.reduce((n, p) => n + p.remove.length, 0) };
};

/** Which of `nears` name one of `ids` of the world `of` (by id or lasting name). */
function namingOf(lib: CogitaLibrary, ids: ReadonlySet<string>, nears: Iterable<Near>): Naming[] {
  const byName = new Map<string, string>();
  for (const id of ids) { byName.set(nameKey(id), id); const ref = lib.entry(id)?.data._ref; if (typeof ref === 'string' && ref !== '') byName.set(nameKey(ref.startsWith('@') ? ref : `@${ref}`), id); }
  const out: Naming[] = [];
  for (const n of nears) {
    if (n.libraryId === lib.libraryId || n.map === null) continue;
    const things = new Set<string>();
    for (const text of [...n.map.outer.map((o) => o[1]), ...n.map.proves.flatMap((p) => p[1]), ...n.map.asks]) {
      const c = crossOf(text);
      const id = c === null || targetWorld(n, c.handle) !== lib.libraryId ? undefined : byName.get(nameKey(c.ref));
      if (id !== undefined) things.add(id);
    }
    if (things.size > 0) out.push({ id: n.libraryId, name: n.name, things: [...things] });
  }
  return out;
}

const signOf = (f: WorldFinding, of: ReadonlyMap<string, string>): string => { const id = (x: { readonly id: string } | undefined) => (x === undefined ? '' : of.get(x.id) ?? x.id); return `${f.code}|${id(f.entity)}|${id(f.tower)}|${id(f.path)}|${f.step ?? ''}`; };
const checked = async (lib: CogitaLibrary): Promise<readonly WorldFinding[]> => worldChecks(lib, { cards: (await lib.cards('learn')).cards }).findings;
/** The findings of these worlds after a plan that none of `before` had. `copies` (copy → original): what was wrong with the original is not new. */
export async function freshFindings(before: readonly CogitaLibrary[], after: readonly CogitaLibrary[], copies: ReadonlyMap<string, string> = new Map()): Promise<FreshFindings[]> {
  const had = new Map<string, readonly WorldFinding[]>();
  for (const l of before) had.set(l.libraryId, await checked(l));
  const known = new Set([...had.values()].flat().map((f) => signOf(f, copies)));
  const out: FreshFindings[] = [];
  for (const l of after) {
    const all = await checked(l);
    out.push({ world: l.libraryId, before: had.get(l.libraryId)?.length ?? 0, after: all.length, fresh: all.filter((f) => !known.has(signOf(f, copies))) });
  }
  return out;
}

export async function previewCut(lib: CogitaLibrary, plan: CutPlan, options: PreviewOptions = {}): Promise<CutPreview> {
  const questions = new Set(lib.entities().filter((e) => e.kinds.some((k) => k === 'question' || lib.kind(k)?.system === 'question')).map((e) => e.id));
  const world = (side: 'here' | 'there'): PreviewWorld => {
    const ids = [...plan.homes].filter(([, h]) => h === side).map(([id]) => id);
    const copied = plan.lists.copies.filter((c) => c.side === side);
    const of = (kind: string) => ids.filter((id) => lib.store.own(id)?.kind === kind);
    return {
      ...plan[side], towers: plan.towers[side], questions: ids.filter((id) => questions.has(id)).length + copied.filter((c) => questions.has(c.of)).length,
      paths: of('flow').length + copied.filter((c) => c.kind === 'flow').length, stories: of('episode'), labs: of('worksheet'), sessions: of('classsession').length
    };
  };
  const gone = new Set([...plan.homes].filter(([, h]) => h === 'there').map(([id]) => id));
  const nears = options.nears ?? [];
  const additions = new Set(additionsOf(lib.libraryId, nears).map((n) => n.libraryId));
  const naming = namingOf(lib, gone, nears);
  const trial = plan.refused.length > 0 || options.trial === false ? null : await tryPlan([lib], plan, options.held === undefined ? [] : [options.held], options.now);
  return {
    refused: plan.refused, here: world('here'), there: world('there'), common: plan.common === null ? null : { ...plan.common, kinds: plan.lists.common }, lists: plan.lists, entries: entriesOf(plan),
    additions: naming.filter((n) => additions.has(n.id)), neighbours: naming.filter((n) => !additions.has(n.id)), unknown: UNKNOWN,
    ...(trial === null ? {} : { trial, findings: await freshFindings([lib], [plan.here.id, plan.there.id].flatMap((id) => trial.libs.get(id) ?? []), new Map(plan.lists.copies.map((c) => [c.id, c.of] as const))) })
  };
}

export interface JoinPreview {
  readonly refused: readonly Refusal[];
  /** One lasting name, two different things: nothing is joined until this list is empty. */
  readonly clashes: JoinPlan['clashes'];
  readonly into: JoinPlan['into'];
  readonly gone: JoinPlan['gone'];
  readonly towers: JoinPlan['towers'];
  readonly lists: JoinPlan['lists'];
  readonly entries: Entries;
  readonly additions: readonly Naming[];
  readonly neighbours: readonly Naming[];
  readonly unknown: typeof UNKNOWN;
  readonly findings?: readonly FreshFindings[];
  readonly trial?: Trial;
}

export async function previewJoin(a: CogitaLibrary, b: CogitaLibrary, plan: JoinPlan, options: PreviewOptions = {}): Promise<JoinPreview> {
  const nears = (options.nears ?? []).filter((n) => n.libraryId !== a.libraryId && n.libraryId !== b.libraryId);
  const additions = new Set(additionsOf(b.libraryId, nears).map((n) => n.libraryId));
  const naming = namingOf(b, new Set(plan.moves.map((m) => m.entryId)), nears);
  const trial = plan.refused.length > 0 || options.trial === false ? null : await tryPlan([a, b], plan, options.held === undefined ? [] : [options.held], options.now);
  return {
    refused: plan.refused, clashes: plan.clashes, into: plan.into, gone: plan.gone, towers: plan.towers, lists: plan.lists, entries: entriesOf(plan),
    additions: naming.filter((n) => additions.has(n.id)), neighbours: naming.filter((n) => !additions.has(n.id)), unknown: UNKNOWN,
    ...(trial === null ? {} : { trial, findings: await freshFindings([a, b], [...(trial.libs.get(a.libraryId) === undefined ? [] : [trial.libs.get(a.libraryId)!])]) })
  };
}
