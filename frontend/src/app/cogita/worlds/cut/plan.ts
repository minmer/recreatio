/**
 * 2026-12-26 — THE PLAN OF CUTTING AND JOINING WORLDS (documentation/COGITA-WORLDS.md, 4d). It changes nothing: it says, entry by entry,
 * what a cut would do. `preview.ts` shows it, `tryCut.ts` tries it in memory, `run.ts` carries it out.
 *
 * The unit is "take one world out of this one": what is chosen goes into a new world, the old one stays and is one of the two; what both
 * need (kinds, templates, looks, tags, graphics …) lies once in a base "… · common", a source of both.
 *
 * ================================================================================================================================
 * THE CONTRACT FOR `run.ts`
 * ================================================================================================================================
 * <code>
 *   const plan = await planCut(lib, choice, { name, at, newIds })     // or planJoin(a, b, …)
 *   plan.refused.length > 0        nothing may be done; the codes say why (`RefusalCode`; the words belong to the screen)
 *   plan.newBases                  [{ id, name, role }] — the libraries to create first, in the same area, WITH THESE IDS
 *   plan.record                    the entry of kind `importlog` in the old base (never given to visitors): { what: 'cut' | 'join', at, choice,
 *                                  newIds, state, here, there, common, probe, had }
 *   plan.moves, plan.parts         the body of POST /workspace/library/move-together
 *       moves   [{ entryId, from, to, version }]        every entry that changes its library; its id, kind, version and seal stay
 *       parts   [{ library, save: [{ id, kind, key?, data, version }], remove: [id] }]
 *               `version` 0: a new entry (a copy, settings); otherwise the version read when the plan was made. AN ENTRY THAT MOVES AND CHANGES IS
 *               IN BOTH LISTS: in `moves`, and in the part of its NEW library with its unchanged version (the service moves first)
 *               `data` is plain here: `LibraryStore.prepareSave` of a store of that library seals it; everything else moves sealed
 * </code>
 * STATES, each step may be repeated, the ids never change (`newIds` out of the record go into the next `planCut`). Carried out in `run.ts`; stored
 * (`record.data.state`) are planned, moved and done: whether the bases exist and the pieces are uploaded is asked anew, not remembered.
 * <code>
 *   planned   the record is stored                                            → create the bases (one that is there already: go on)
 *   made      the bases exist                                                 → seal the parts, upload them in pieces (stage; pieces live one hour)
 *   sealed    everything is uploaded                                          → one commit: move-together with all moves and parts
 *   moved     the commit has happened; it carries the record with this state  → class keys (`base-<id>` for the classes this person leads), index, height maps
 *   done
 * </code>
 *   · `plan.record` is also IN `plan.parts` (state 'moved'): the commit itself says that it happened. Before the commit it is stored on its own;
 *     its row in the part then carries the version of its last save (the only version `run.ts` sets itself).
 *   · The commit answers `stale`: nothing has moved; plan anew with the same `newIds` and go on at `made`. The answer is lost: ask
 *     `GET /library/where` for `plan.probe` — it lies in `plan.there.id` → `moved`; in the old base → send again.
 *   · A record that is not `done` when the base is opened again: the screen offers to go on. Never delete the old base afterwards: its answers
 *     and files are still read (`from`, `library` in a file).
 * WHAT THE PLAN WRITES INTO THE SETTINGS (read by `near.ts`, `from.ts`, `leadOn.ts`):
 * <code>
 *   old world   movedTo [{ id, at }] · worlds, groups, sources (+1) · from [{ id: <itself>, at, was }] for copies made here · before
 *   new world   handle · worlds, groups, sources · from [{ id: <old>, at, was }] and everything the old one named in its `from` · before ·
 *               its share of mapHints, dependencies, ranks, helpers, offline; every other setting as it was
 *   common      commonOf [ids] (that is how the next cut finds it) · worlds · sources · purpose 'work' (never offered as a course)
 *   joined      the one that holds everything: from + { id: <the other>, whole: true } · movedTo of both
 *   … left      the empty one: movedTo [{ id: <the one> }, where its things went before] — readable as long as anybody calls it by its name
 * </code>
 * WHAT A LEARNER NEEDS: `withFrom` and `heldBack` in `from.ts`. What he answered BEFORE the cut is read here as his own, by the same rules as
 * before (the settings `before` keep what those rules can not see here any more); only what he answers AFTERWARDS over there comes as a proof.
 * <code>
 *   from = readFrom(settings), before = readBefore(settings)              of the world he learns in; from.length === 0: nothing of this is needed
 *   others       his progress in every library of `from` (`readOwn`), once per opening; one that can not be read is missing, and is asked again
 *   progress     withFrom(own, { libraryId, from, others, has: (id) => lib.entry(id) !== undefined || far(id) })   far = farIds(before)
 *                anew after every read. THE RESULT IS NEVER STORED BACK: new batches hold only what is new
 *   the model    modelInputOf / fromWorld.ts read `before` from the settings themselves
 *   proofs       collectProofs(into, silent, had, read, heldBack({ from, before, answers: progress.answers, model, question, namesOf, isVote }))
 *                `model` of this world and learner without proofs, `question` = questionNamed (beside.ts), `namesOf` = nameKey of id and lasting
 *                name. In `beside.ts` gather() and in `run.ts` of the pictures; `read` must return id and key of an answer (AnswerRecord)
 *   … read       a neighbour's answers are those of its library AND of every library in ITS `from`, as they are stored (without `was`)
 * </code>
 * ================================================================================================================================
 *
 * Which side a thing is on:
 * <code>
 *   tower                       as chosen
 *   question                    with its tower; of both sides: with the deeper one, a copy on the other
 *   path                        where the towers are that it leads to; of both sides: with most of them, a copy on the other
 *   story, lab, class session   where most of its towers are; equal: it stays
 *   slides, media               with their tower or with what shows them; needed on both sides: a copy (new id, same lasting name)
 *   kinds, templates, tags …    the common base; so does every other entry both sides point to (a person, a place)
 *   feedback, proposals         with their target
 *   what the plan does not know stays, untouched
 * </code>
 * A template never gets a new id, and nothing that moves does. A reference that crosses becomes "@@world:@name" (what has no lasting name gets
 * one); a field "down" cannot cross: it becomes a dependency of the other world. A copy covers its original ("covers"), and the settings say
 * what it was copied from. Pure but for the cards (asynchronous). Checked in `scripts/app-worlds-cut-check.mjs`.
 */

import { newId as mintId } from '../../../core/ids';
import { isObject, trimmed } from '../../../core/jsonKit';
import type { Entry, SaveInput } from '../../../library/libraryStore';
import type { Card } from '../../cardBasics';
import { baseWorldViewOf, PRESET_FIELD } from '../../classes/subWorld';
import type { Flow } from '../../flow';
import { entityOf, isDocKind } from '../../kinds';
import { fieldsOf, type Entity, type FieldDef } from '../../schema';
import { MAX_SOURCES } from '../../sources';
import { WORLD_HANDLE, WORLDS_MAX, type CogitaLibrary, type WorldRef } from '../../store';
import { episodeBindingsOf, episodesOfFlow, isEpisodeFlow } from '../../story/storyCore';
import { tagNetwork, tagSourcesOf } from '../../tags';
import { isClassView } from '../../views';
import { buildModelWorld, modelInputOf, pathTargetsOf, type ModelWorld } from '../../worldmap/model';
import { regionMapOf, rgInputOf, type RgMap } from '../../worldmap/regions/rgBuild';
import { readMapHints } from '../../worldmap/regions/rgHints';
import { linesOf } from '../../worldmap/wmLines';
import type { Lines, World } from '../../worldmap/wmTypes';
import { withGroup } from '../groups';
import { baseWorldOf } from '../heightMap';
import { crossText } from '../outerRefs';
import type { WorldGroup } from '../types';
import { beforeData, farIds, readBefore, readFrom, type BeforeCut, type FarTower, type From } from './before';
import { eachRef, idsAnywhere, isId, mapRefs, ownIdOf, swapIds, type RefAt } from './refs';

/* -- Forms ------------------------------------------------------------------------------------------------------------------------ */

export interface CutChoice {
  /** Name and lasting name of the new world. */
  readonly name: string;
  readonly handle: string;
  /** What goes: everything named by any of these. Parts as the import stamped them; regions by their key ("h:2") or name; tags and towers by id. */
  readonly parts?: readonly string[];
  readonly regions?: readonly string[];
  readonly tags?: readonly string[];
  readonly towers?: readonly string[];
}

/** All ids a plan gives. They are stored with the record: a plan made anew uses the same. */
export interface NewIds {
  readonly there: string;
  readonly common: string;
  readonly group: string;
  readonly record: string;
  /** "settings:there", "copy:<side>:<id>" … → id. */
  readonly made: Readonly<Record<string, string>>;
}

export type RefusalCode =
  /** Only a part of the world is loaded. */ | 'partial'
  /** No tower is chosen. */ | 'nothingChosen'
  /** Every tower is chosen: nothing would stay. */ | 'everythingChosen'
  /** A chosen part, region, tag or tower does not exist (`what`). */ | 'unknownChoice'
  | 'noName' | 'badHandle' | 'handleTaken'
  /** A source of this world could not be opened (`what`): kinds may be missing. */ | 'sourceMissing'
  /** With the common base there would be more than `max` sources. */ | 'sourcesFull'
  /** `worlds` holds `max` names. */ | 'worldsFull'
  | 'groupsFull'
  /** The service takes at most `max` moves, entries, bytes at once. */ | 'tooManyMoves' | 'tooManyEntries' | 'tooBig'
  /** An open world whose owner never confirmed that it is open. */ | 'notSettled'
  /** This person does not write in `what`. */ | 'noWrite'
  /** Joining: two worlds in different areas. */ | 'otherArea'
  /** Joining: one lasting name, two different things (`what`; `clashes` lists them all). */ | 'sameName'
  /** Joining a world with itself, or one that is empty. */ | 'nothingToJoin';
export interface Refusal { readonly code: RefusalCode; readonly what?: string; readonly count?: number; readonly max?: number }

export interface PlanMove { readonly entryId: string; readonly from: string; readonly to: string; readonly version: number }
/** What is written: `version` 0 for a new entry, else the one it was read with. */
export interface PlanSave extends SaveInput { readonly id: string; readonly version: number }
export interface PlanPart { readonly library: string; readonly save: readonly PlanSave[]; readonly remove: readonly string[] }
export interface PlanBase { readonly id: string; readonly name: string }
export interface NewBase extends PlanBase { readonly role: 'world' | 'common' }

export type Side = 'here' | 'there';
export type Home = Side | 'common';

/** A reference that crosses the cut, as the preview names it. */
export interface Crossing { readonly from: string; readonly to: string; /** Where `from` is. */ readonly side: Home; readonly field: string }
export interface Copied { readonly of: string; readonly id: string; readonly kind: string; readonly side: Side; readonly why: 'question' | 'group' | 'path' | 'shown' | 'view' }
/** A story, a laboratory, a class session with towers on both sides. */
export interface Torn { readonly id: string; readonly kind: string; readonly side: Side; readonly here: number; readonly there: number }

export interface PlanLists {
  /** Prerequisites that will run across: `from` needs `to`. */
  readonly needs: readonly Crossing[];
  /** Other references that become links into the other world. */
  readonly links: readonly Crossing[];
  /** Fields "down" that became a dependency of the other world: `to` builds on `from`. */
  readonly turned: readonly Crossing[];
  /** Questions about towers of both sides, and where the one with the old id is. */
  readonly between: readonly { readonly id: string; readonly side: Side }[];
  readonly torn: readonly Torn[];
  /** Pieces of a class session that are in the other world now: they open there, not in the lesson. */
  readonly away: readonly Crossing[];
  readonly copies: readonly Copied[];
  /** What goes into the common base, by kind. */
  readonly common: readonly { readonly kind: string; readonly count: number }[];
  /** Questions that got a "covers" because they ask the same facts (or more than three borders away) as one of the other side. */
  readonly proving: readonly Crossing[];
  /** Cards of templates that prove each other or share a group across the cut: nothing can carry that over. */
  readonly loose: readonly Crossing[];
  /** Entries that got a lasting name. */
  readonly named: readonly string[];
  /** Kinds whose fields may now point outside ("external"). */
  readonly opened: readonly string[];
  /** Entries of kinds the plan does not know, and views that are not the map: they stay. */
  readonly staying: readonly { readonly kind: string; readonly count: number }[];
  /** An id of the other side in a place nobody understands: left as it is. */
  readonly unclear: readonly Crossing[];
  /** Files that stay in the old base and are read from there. */
  readonly files: number;
}

export interface CutPlan {
  readonly what: 'cut';
  readonly refused: readonly Refusal[];
  readonly at: string;
  readonly choice: CutChoice;
  readonly newIds: NewIds;
  readonly here: PlanBase & { readonly handle: string };
  readonly there: PlanBase & { readonly handle: string };
  readonly common: (PlanBase & { readonly isNew: boolean }) | null;
  readonly group: WorldGroup | null;
  readonly newBases: readonly NewBase[];
  readonly moves: readonly PlanMove[];
  readonly parts: readonly PlanPart[];
  readonly record: PlanSave;
  /** One entry that moves: where it lies says whether the commit happened. */
  readonly probe: string | null;
  readonly towers: { readonly here: readonly string[]; readonly there: readonly string[] };
  /** Every own entry of the old base and where it is afterwards. */
  readonly homes: ReadonlyMap<string, Home>;
  readonly lists: PlanLists;
}

export interface PlanOptions {
  /** How the old world is called (its row; the base itself does not know). */
  readonly name: string;
  readonly at?: string;
  readonly newIds?: NewIds;
  /** How the common base is called (the screen says it in the language of the base); absent: "<name> · common". */
  readonly commonName?: string;
  /** Does this person write there? Absent: yes. */
  readonly mayWrite?: (libraryId: string) => boolean;
  /** `false`: an open world whose owner never confirmed the opening (`area_rule_at` empty). */
  readonly settled?: boolean;
}

/** What the service takes at once (`Library.MoveTogether.cs`). */
export const MOVES_MAX = 20_000;
export const ENTRIES_MAX = 20_000;
export const BYTES_MAX = 160 * 1024 * 1024;
/** Mark of a common base in its settings: the worlds it belongs to. */
export const COMMON_OF = 'commonOf';
const IMPORTLOG = 'importlog';

/* -- What a base is, read once -------------------------------------------------------------------------------------------------------- */

export interface ReadWorld {
  readonly lib: CogitaLibrary;
  readonly world: World;
  readonly cards: readonly Card[];
  readonly flows: readonly Flow[];
  readonly lines: Lines;
  /** Path → the towers it leads to. */
  readonly targets: ReadonlyMap<string, readonly string[]>;
  readonly model: ModelWorld;
  /** "covers" between question groups, one step each. */
  readonly direct: ReadonlyMap<string, readonly string[]>;
  readonly regions: RgMap;
}

export async function readForCut(lib: CogitaLibrary): Promise<ReadWorld> {
  const { world, cards, flows } = await baseWorldOf(lib);
  const lines = linesOf(world, flows);
  const partOf = (id: string): string | undefined => { const p = lib.entry(id)?.data._part; return typeof p === 'string' && p !== '' ? p : undefined; };
  const input = modelInputOf({ world, lines, cards });
  return {
    lib, world, cards, flows, lines, targets: pathTargetsOf(lines), model: buildModelWorld(input), direct: input.covers ?? new Map(),
    regions: regionMapOf(rgInputOf(world, partOf, readMapHints(lib.settingsEntry()?.data.mapHints)))
  };
}

/* -- Which side ---------------------------------------------------------------------------------------------------------------------- */

/** Documents that lie once in the common base. */
const COMMON_KINDS: ReadonlySet<string> = new Set(['kind', 'template', 'look', 'rules', 'values', 'graphic', 'kit', 'merge', 'addform', 'reward']);
/** Documents of the base itself: they stay, and are made anew. */
const OWN_KINDS: ReadonlySet<string> = new Set(['settings', 'worldindex', 'worldmap', 'qpath']);
/** What follows the entry it is about. */
const FOLLOWING: ReadonlySet<string> = new Set(['feedback', 'contribution', 'anchor', 'benchshow']);
/** Documents that need what they show in their own world. */
const SHOWING: ReadonlySet<string> = new Set(['flow', 'episode', 'worksheet', 'unit', 'classsession', 'benchshow']);
const LAYERS: ReadonlySet<string> = new Set(['episode', 'worksheet', 'classsession']);

interface Edge { readonly from: Entry; readonly to: string; readonly at: RefAt; readonly field?: FieldDef }

const other = (s: Side): Side => (s === 'here' ? 'there' : 'here');
const refOf = (e: Entry | undefined): string => (typeof e?.data._ref === 'string' ? e.data._ref.replace(/^@/, '') : '');
const rowsIn = (v: unknown): unknown[] => (Array.isArray(v) ? v : v === undefined || v === null ? [] : [v]);
/** The type of the step a reference in a path stands in. */
function stepType(e: Entry, at: RefAt): string {
  if (e.kind !== 'flow') return '';
  let v: unknown = e.data;
  for (const k of at.path) { if (isObject(v) && isObject(v.config) && typeof v.type === 'string') return v.type; v = Array.isArray(v) ? v[k as number] : isObject(v) ? v[k] : undefined; }
  return '';
}
const LINK_MAX = 3;

/* -- Cutting ---------------------------------------------------------------------------------------------------------------------------- */

export async function planCut(lib: CogitaLibrary, choice: CutChoice, options: PlanOptions): Promise<CutPlan> {
  return planCutOf(await readForCut(lib), choice, options);
}

/** The same with a base that is read already (the screen asks again with every tick of a box). */
export function planCutOf(read: ReadWorld, choice: CutChoice, options: PlanOptions): CutPlan {
  const { lib, world, cards, model, targets } = read;
  const { store } = lib;
  const at = options.at ?? new Date().toISOString();
  const refused: Refusal[] = [];
  const refuse = (code: RefusalCode, more: Omit<Refusal, 'code'> = {}) => { if (!refused.some((r) => r.code === code && r.what === more.what)) refused.push({ code, ...more }); };
  const given = options.newIds;
  const made: Record<string, string> = { ...(given?.made ?? {}) };
  const mint = (key: string): string => (made[key] ??= mintId());
  const own = store.all();
  const byId = new Map(own.map((e) => [e.id, e] as const));
  const idOf = ownIdOf(lib);
  const settingsEntry = byId.get(lib.settingsEntry()?.id ?? '');
  const raw: Readonly<Record<string, unknown>> = settingsEntry?.data ?? {};
  const settings = lib.settings();
  if (store.partial) refuse('partial');
  const wanted = new Set(settings.sources.map((s) => s.id));
  for (const s of lib.sourceList()) wanted.delete(s.store.libraryId);
  for (const s of wanted) refuse('sourceMissing', { what: s });
  if (options.settled === false) refuse('notSettled');

  /* -- 1. Names --------------------------------------------------------------------------------------------------------------------- */

  const name = choice.name.replace(/\s+/g, ' ').trim();
  const handle = choice.handle.trim().toLowerCase().replace(/^@+/, '');
  const taken = new Set(settings.worlds.map((w) => w.handle));
  if (name === '') refuse('noName');
  if (!WORLD_HANDLE.test(handle)) refuse('badHandle', { what: choice.handle });
  let myHandle = settings.handle ?? '';
  if (myHandle === '') {
    const base = options.name.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 36) || 'world';
    myHandle = base;
    for (let n = 2; taken.has(myHandle) || myHandle === handle; n += 1) myHandle = `${base}-${n}`;
  }
  if (taken.has(handle) || handle === myHandle) refuse('handleTaken', { what: handle });

  /* -- 2. The towers ------------------------------------------------------------------------------------------------------------------- */

  const isTower = (id: string): boolean => world.places.has(id) && byId.has(id);
  const towers = world.order.filter(isTower);
  const sources = tagSourcesOf(lib.entities(), lib.look);
  const net = tagNetwork(sources, sources.filter((s) => world.places.has(s.id)).map((s) => ({ id: s.id, tags: s.tags })));
  const chosen = new Set<string>();
  const choose = (what: string, ids: Iterable<string>) => { let any = false; for (const id of ids) if (isTower(id)) { chosen.add(id); any = true; } if (!any) refuse('unknownChoice', { what }); };
  for (const id of choice.towers ?? []) choose(id, [idOf(id) ?? id]);
  for (const part of choice.parts ?? []) choose(part, towers.filter((id) => byId.get(id)?.data._part === part));
  for (const r of choice.regions ?? []) choose(r, [...read.regions.nodes.values()].filter((n) => n.key === r || n.name === r).flatMap((n) => n.towers));
  for (const tag of choice.tags ?? []) choose(tag, net.below(idOf(tag) ?? tag));
  if (chosen.size === 0) refuse('nothingChosen');
  else if (chosen.size === towers.length) refuse('everythingChosen');

  /* -- 3. Who names whom ----------------------------------------------------------------------------------------------------------------- */

  const entities = new Map<string, Entity>();
  const out = new Map<string, Edge[]>();
  const into = new Map<string, Edge[]>();
  for (const e of own) {
    const entity = entityOf(e);
    if (entity !== null) entities.set(e.id, entity);
    if (OWN_KINDS.has(e.kind) || (entity === null && !isDocKind(e.kind))) continue;
    const fields = entity === null ? null : new Map(fieldsOf(entity, lib.look).map((f) => [f.key, f] as const));
    const list: Edge[] = [];
    eachRef(e.data, (r) => {
      const to = idOf(r.token, r.key);
      if (to === undefined || to === e.id) return;
      const field = fields?.get(r.field);
      const edge: Edge = { from: e, to, at: r, ...(field === undefined ? {} : { field }) };
      list.push(edge);
      const back = into.get(to);
      if (back === undefined) into.set(to, [edge]); else back.push(edge);
    });
    if (list.length > 0) out.set(e.id, list);
  }
  const edgesOf = (id: string): readonly Edge[] => out.get(id) ?? [];
  const usersOf = (id: string): readonly Edge[] => into.get(id) ?? [];
  const questionKinds = new Set(['question', ...lib.refKinds.filter((k) => k.system === 'question').map((k) => k.id)]);
  const isQuestion = (id: string): boolean => entities.get(id)?.kinds.some((k) => questionKinds.has(k)) === true;
  const ownerOf = (id: string): string | undefined => { const v = byId.get(id)?.data.owner; return isQuestion(id) && typeof v === 'string' && v !== '' ? idOf(v) : undefined; };

  /* -- 4. Homes ---------------------------------------------------------------------------------------------------------------------------- */

  const home = new Map<string, Home>();
  const depth = (id: string): number => world.places.get(id)?.depth ?? 0;
  const sideOfTower = (id: string): Side => (chosen.has(id) ? 'there' : 'here');
  for (const id of towers) home.set(id, sideOfTower(id));
  for (const e of own) {
    if (COMMON_KINDS.has(e.kind)) home.set(e.id, 'common');
    /* 2026-12-27 — boards, their cards and issues are no part of a world that is cut: they stay */
    else if (OWN_KINDS.has(e.kind) || (!isDocKind(e.kind) && !entities.has(e.id)) || e.kind === 'board' || lib.forBoards(entities.get(e.id)?.kinds ?? []) !== null) home.set(e.id, 'here');
    else if (net.tags.has(e.id) && !home.has(e.id)) home.set(e.id, 'common');
  }
  /** Where most of them are; equal: where the deepest is, `null` when that says nothing either. */
  const most = (ids: Iterable<string>, deepest = false): Side | null => {
    let here = 0, there = 0, low = -1, high = -1;
    for (const id of new Set(ids)) { const s = home.get(id); if (s === 'here') { here += 1; low = Math.max(low, depth(id)); } else if (s === 'there') { there += 1; high = Math.max(high, depth(id)); } }
    if (here + there === 0) return null;
    if (here !== there) return here > there ? 'here' : 'there';
    return deepest && high > low ? 'there' : 'here';
  };
  const count = (ids: Iterable<string>): { here: number; there: number } => { const n = { here: 0, there: 0 }; for (const id of new Set(ids)) { const s = home.get(id); if (s === 'here' || s === 'there') n[s] += 1; } return n; };

  /* Paths, then stories, laboratories and lessons. */
  const flowTowers = (id: string): string[] => (targets.get(id) ?? []).filter(isTower);
  const bindings = episodeBindingsOf(lib);
  const layerTowers = new Map<string, string[]>();
  for (const e of own) {
    if (!LAYERS.has(e.kind) || e.kind === 'classsession') continue;
    const all = edgesOf(e.id).filter((x) => isTower(x.to));
    const met = all.filter((x) => x.at.field !== 'needs').map((x) => x.to);
    for (const x of edgesOf(e.id)) if (byId.get(x.to)?.kind === 'flow') met.push(...edgesOf(x.to).filter((y) => isTower(y.to)).map((y) => y.to));
    layerTowers.set(e.id, met.length > 0 ? met : all.map((x) => x.to));
  }
  for (const [id, list] of layerTowers) { const s = most(list); if (s !== null) home.set(id, s); }
  for (const e of own) {
    if (e.kind !== 'classsession') continue;
    const list = edgesOf(e.id).flatMap((x) => (isTower(x.to) ? [x.to] : layerTowers.get(x.to) ?? (byId.get(x.to)?.kind === 'flow' ? flowTowers(x.to) : isQuestion(x.to) ? (world.questionCards.get(x.to) ?? []).flatMap((k) => world.cardPlaces.get(k) ?? []).filter(isTower) : [])));
    layerTowers.set(e.id, list);
    const s = most(list);
    if (s !== null) home.set(e.id, s);
  }
  for (const e of own) {
    if (e.kind !== 'flow') continue;
    const played = isEpisodeFlow(bindings, e.id) ? episodesOfFlow(bindings, e.id).map((x) => home.get(x)).find((x) => x !== undefined) : undefined;
    const s = played ?? most(flowTowers(e.id), true);
    if (s !== null) home.set(e.id, s);
  }
  /* Questions: with their tower (the deeper one), a bound one with its owner. */
  const between: { id: string; side: Side }[] = [];
  const questionTowers = new Map<string, readonly string[]>();
  for (const e of own) {
    if (!isQuestion(e.id) || home.has(e.id)) continue;
    const at_ = [...new Set((world.questionCards.get(e.id) ?? []).flatMap((k) => world.cardPlaces.get(k) ?? []))].filter(isTower);
    questionTowers.set(e.id, at_);
    const owner = ownerOf(e.id);
    const s = owner !== undefined ? home.get(owner) : undefined;
    if (s === 'here' || s === 'there') { home.set(e.id, s); continue; }
    if (at_.length === 0) continue;
    const n = count(at_);
    if (n.here > 0 && n.there > 0) {
      const deep = (side: Side) => Math.max(...at_.filter((t) => home.get(t) === side).map(depth));
      const side: Side = deep('there') > deep('here') ? 'there' : 'here';
      between.push({ id: e.id, side });
      home.set(e.id, side);
    } else home.set(e.id, n.there > 0 ? 'there' : 'here');
  }
  /* The rest follows what it is about, or who uses it. */
  const decide = (e: Entry, last: boolean): Home | null => {
    const known = (ids: readonly string[]) => ids.every((id) => home.has(id));
    if (FOLLOWING.has(e.kind)) { const s = edgesOf(e.id).map((x) => home.get(x.to)).find((x) => x === 'here' || x === 'there'); return s ?? (last ? 'here' : null); }
    if (e.kind === 'view') { const n = count(edgesOf(e.id).map((x) => x.to)); return n.there > 0 && n.here === 0 && !isClassView(e.data) && e.id !== baseWorldViewOf(lib) ? 'there' : 'here'; }
    if (e.kind === 'collection' || e.kind === 'revision') {
      const ids = edgesOf(e.id).map((x) => x.to).filter((id) => home.get(id) !== 'common');
      if (ids.length === 0) return 'common';
      return known(ids) || last ? most(ids) ?? 'here' : null;
    }
    if (e.kind === 'unit') { const ids = edgesOf(e.id).map((x) => x.to); return known(ids) || last ? most(ids) ?? 'here' : null; }
    if (e.kind === 'flow') {
      const ids = [...usersOf(e.id).map((x) => x.from.id), ...edgesOf(e.id).filter((x) => x.at.key !== 'unit').map((x) => x.to)];
      return known(ids) || last ? most(usersOf(e.id).map((x) => x.from.id)) ?? most(ids) ?? 'here' : null;
    }
    if (LAYERS.has(e.kind)) { const ids = edgesOf(e.id).map((x) => x.to); return known(ids) || last ? most(ids) ?? 'here' : null; }
    /* An entry or a medium: a unit goes with its path, a slide with the towers it is about. */
    const users = usersOf(e.id);
    const paths = users.filter((x) => x.from.kind === 'flow' && x.at.key === 'unit').map((x) => x.from.id);
    if (paths.length > 0) return known(paths) || last ? most(paths) ?? 'here' : null;
    const about = edgesOf(e.id).filter((x) => isTower(x.to) && x.at.form === 'value' && x.field?.prerequisite === undefined && x.field?.tag === undefined).map((x) => x.to);
    if (about.length > 0) return most(about, true);
    const by = users.filter((x) => home.get(x.from.id) !== 'common');
    if (!known(by.map((x) => x.from.id)) && !last) return null;
    const n = count(by.map((x) => x.from.id));
    if (n.here > 0 && n.there > 0) return by.some((x) => needs(x)) ? most(by.map((x) => x.from.id)) : 'common';
    if (n.here + n.there > 0) return n.there > 0 ? 'there' : 'here';
    return last ? most(edgesOf(e.id).filter((x) => isTower(x.to)).map((x) => x.to), true) ?? 'here' : null;
  };
  /** Must the target lie in the same world for this to work? Then it is copied; every other reference may point across. */
  function needs(x: Edge): boolean {
    if (isTower(x.to)) return false;
    const target = byId.get(x.to)!;
    if (x.at.form !== 'value') return false;
    if (SHOWING.has(x.from.kind)) {
      if (LAYERS.has(target.kind)) return false;
      if (x.from.kind === 'classsession' && target.kind === 'flow') return false;
      return !(target.kind === 'flow' && stepType(x.from, x.at) === 'detour');
    }
    return entities.has(x.from.id) && (target.kind === 'media' || x.at.field === 'explain');
  }
  for (let round = 0; round < 6; round += 1) {
    let open = 0;
    for (const e of own) {
      if (home.has(e.id)) continue;
      const s = decide(e, round >= 4);
      if (s === null) open += 1; else home.set(e.id, s);
    }
    if (open === 0) break;
  }
  const homeOf = (id: string): Home => home.get(id) ?? 'here';

  /* -- 5. Copies ------------------------------------------------------------------------------------------------------------------------------ */

  const copyId = new Map<string, string>();
  const copies: Copied[] = [];
  const todo: { id: string; side: Side }[] = [];
  const copyTo = (id: string, side: Side, why: Copied['why']) => {
    const h = homeOf(id);
    const k = `${side}|${id}`;
    if (h === side || h === 'common' || copyId.has(k) || !byId.has(id) || isTower(id)) return;
    const c = mint(`copy:${side}:${id}`);
    copyId.set(k, c);
    copies.push({ of: id, id: c, kind: byId.get(id)!.kind, side, why });
    todo.push({ id, side });
  };
  for (const { id, side } of between) copyTo(id, other(side), 'question');
  for (const e of own) {
    if (e.kind !== 'flow' || isEpisodeFlow(bindings, e.id)) continue;
    const n = count(flowTowers(e.id));
    if (n.here > 0 && n.there > 0) copyTo(e.id, other(homeOf(e.id) as Side), 'path');
  }
  /* What is about towers of both sides (a slide, an area that lists them) is there on both. */
  for (const e of own) {
    if (!entities.has(e.id) || isTower(e.id) || isQuestion(e.id) || homeOf(e.id) === 'common') continue;
    const n = count(edgesOf(e.id).filter((x) => isTower(x.to) && x.at.form === 'value' && x.field?.prerequisite === undefined && x.field?.tag === undefined).map((x) => x.to));
    if (n.here > 0 && n.there > 0) copyTo(e.id, other(homeOf(e.id) as Side), 'shown');
  }
  const baseView = baseWorldViewOf(lib);
  for (const e of own) if (e.kind === 'view' && (e.id === baseView || isClassView(e.data) || trimmed(e.data[PRESET_FIELD]) !== '')) copyTo(e.id, 'there', 'view');
  /* Variants of one question on both sides: each side keeps the whole group. */
  const variants = new Map<string, string[]>();
  for (const e of own) { const g = isQuestion(e.id) ? trimmed(e.data.group) : ''; if (g !== '') { const l = variants.get(g); if (l === undefined) variants.set(g, [e.id]); else l.push(e.id); } }
  for (const list of variants.values()) {
    const sides = new Set<Side>(list.flatMap((id): Side[] => { const h = homeOf(id); return h === 'common' ? [] : copyId.has(`${other(h)}|${id}`) ? ['here', 'there'] : [h]; }));
    if (sides.size === 2) for (const id of list) for (const s of ['here', 'there'] as const) copyTo(id, s, 'group');
  }
  for (const e of own) if (SHOWING.has(e.kind) || entities.has(e.id)) { const h = homeOf(e.id); if (h !== 'common') todo.push({ id: e.id, side: h }); }
  while (todo.length > 0) {
    const { id, side } = todo.pop()!;
    for (const x of edgesOf(id)) if (needs(x) && homeOf(x.to) !== side) copyTo(x.to, side, isQuestion(x.to) ? 'shown' : byId.get(x.to)!.kind === 'flow' ? 'path' : 'shown');
  }
  /** The thing as this side knows it: itself, its copy, what lies in the common base — `undefined`: it is only in the other world. */
  const on = (id: string, side: Home): string | undefined => { const h = homeOf(id); return h === side || h === 'common' ? id : side === 'common' ? undefined : copyId.get(`${side}|${id}`); };

  /* -- 6. Entries as they will be ------------------------------------------------------------------------------------------------------------- */

  const hereId = lib.libraryId;
  const thereId = given?.there ?? mintId();
  const oldCommon = lib.sourceList().find((s) => s.store.all().some((e) => e.kind === 'settings' && Array.isArray(e.data[COMMON_OF])));
  const toCommon = own.filter((e) => homeOf(e.id) === 'common');
  const newCommon = given?.common ?? mintId();
  const commonId = oldCommon?.store.libraryId ?? newCommon;
  const common = oldCommon !== undefined || toCommon.length > 0
    ? { id: commonId, name: oldCommon?.name ?? options.commonName ?? `${options.name} · common`, isNew: oldCommon === undefined } : null;
  const handles: Readonly<Record<Side, string>> = { here: myHandle, there: handle };
  const libOf = (h: Home): string => (h === 'here' ? hereId : h === 'there' ? thereId : commonId);

  const L = { needs: [] as Crossing[], links: [] as Crossing[], turned: [] as Crossing[], away: [] as Crossing[], proving: [] as Crossing[], loose: [] as Crossing[], unclear: [] as Crossing[] };
  const naming = new Set<string>();
  const nameOf = (id: string): string => {
    const had = refOf(byId.get(id));
    if (had !== '') return `@${had}`;
    naming.add(id);
    return `@${lastingName(id)}`;
  };
  const cross = (id: string, h: Side): string => crossText({ handle: handles[h], ref: nameOf(id) });
  const external = new Map<string, Set<string>>();
  let files = 0;

  /** The data of an entry on this side. `original`: false for a copy (its crossings are named once, at the original). */
  const rewrite = (e: Entry, side: Home, original: boolean): Record<string, unknown> => {
    const fields = new Map((entities.has(e.id) ? fieldsOf(entities.get(e.id)!, lib.look) : []).map((f) => [f.key, f] as const));
    const data = mapRefs(e.data as Record<string, unknown>, (r) => {
      const id = idOf(r.token, r.key);
      if (id === undefined) return undefined;
      const h = homeOf(id);
      if (h === side) return undefined;
      const here = on(id, side);
      /* "@name" of a copy is right as it stands; one of the common base is not found by its name from another base, only by its id. */
      if (here !== undefined) return isId(r.token) || h === 'common' ? here : undefined;
      if (h === 'common') return undefined;
      const field = fields.get(r.field);
      const say = (list: Crossing[]) => { if (original) list.push({ from: e.id, to: id, side, field: r.field }); };
      if (r.form === 'part') { say(L.unclear); return undefined; }
      if (field?.prerequisite === 'down') { say(L.turned); return null; }
      if (field?.prerequisite === 'up' || (e.kind === 'episode' && r.field === 'needs')) say(L.needs);
      else if (e.kind === 'classsession' && !isTower(id)) say(L.away);
      else say(L.links);
      if (field !== undefined && r.form === 'value' && field.type === 'ref' && field.external !== true && field.prerequisite === undefined && field.structure === undefined && field.part === undefined && field.tag === undefined && !isQuestion(e.id)) {
        for (const k of entities.get(e.id)!.kinds) if (lib.kind(k)?.fields.some((f) => f.key === field.key) === true) { const s = external.get(k) ?? new Set<string>(); s.add(field.key); external.set(k, s); }
      }
      return cross(id, h);
    });
    /* Files stay where they are. */
    if (side === 'here') return data;
    const kept = withLibrary(data, hereId);
    files += kept.count;
    return kept.data;
  };

  const next = new Map<string, { readonly e: Entry; readonly id: string; readonly side: Home; data: Record<string, unknown> }>();
  for (const e of own) {
    const h = homeOf(e.id);
    if (e === settingsEntry) continue;
    const known = !OWN_KINDS.has(e.kind) && (entities.has(e.id) || isDocKind(e.kind));
    next.set(e.id, { e, id: e.id, side: h, data: known ? rewrite(e, h, true) : e.data as Record<string, unknown> });
  }
  for (const c of copies) next.set(c.id, { e: byId.get(c.of)!, id: c.id, side: c.side, data: rewrite(byId.get(c.of)!, c.side, false) });

  /* -- 7. What an answer proves ------------------------------------------------------------------------------------------------------------------ */

  const coversOf = (data: Readonly<Record<string, unknown>>): unknown[] => rowsIn(data.covers);
  const addCover = (id: string, text: string) => {
    const x = next.get(id)!;
    const had = coversOf(x.data);
    if (!had.some((v) => v === text || (isObject(v) && v.value === text))) x.data = { ...x.data, covers: [...had, text] };
  };
  for (const c of copies) {
    if (!isQuestion(c.of)) continue;
    const h = homeOf(c.of) as Side;
    addCover(c.id, cross(c.of, h));
    /* … and the original the copy, where the copy (or its group) stands at a tower. */
    if (c.why === 'question' || c.why === 'group') addCover(c.of, crossText({ handle: handles[c.side], ref: nameOf(c.of) }));
  }
  /* Equal facts, and chains longer than anybody follows across borders: said once, directly. */
  const cardOf = new Map(cards.map((c) => [c.key, c] as const));
  const groupQuestions = new Map<string, Set<string>>();
  for (const [key, g] of model.cardGroup) { const c = cardOf.get(key); const q = c === undefined ? undefined : c.template !== undefined ? c.entity : c.question.split(':')[0]; if (q !== undefined && byId.has(q)) { const s = groupQuestions.get(g) ?? new Set<string>(); s.add(q); groupQuestions.set(g, s); } }
  const direct = new Map<string, readonly string[]>();
  for (const id of entities.keys()) if (isQuestion(id)) { const l = edgesOf(id).filter((x) => x.at.field === 'covers' && x.at.form === 'value').map((x) => x.to); if (l.length > 0) direct.set(id, l); }
  const sideOnly = (id: string): Side | null => { const h = homeOf(id); return h === 'common' || copyId.has(`${other(h)}|${id}`) ? null : h; };
  for (const [g, below] of model.covers) {
    const froms = [...groupQuestions.get(g) ?? []];
    const from = froms[0];
    const s = from === undefined ? null : sideOnly(from);
    if (from === undefined || s === null || below.length === 0) continue;
    const far = below.filter((b) => { const q = [...groupQuestions.get(b) ?? []]; return q.length > 0 && q.every((x) => { const h = sideOnly(x); return h !== null && h !== s; }); });
    if (far.length === 0) continue;
    /* What the fields say by themselves, at most LINK_MAX borders away. */
    const found = new Map<string, number>(froms.map((q) => [q, 0]));
    const stack = [...froms];
    while (stack.length > 0) {
      const q = stack.pop()!;
      for (const t of direct.get(q) ?? []) {
        const n = found.get(q)! + (sideOnly(t) !== null && sideOnly(q) !== null && sideOnly(t) !== sideOnly(q) ? 1 : 0);
        if (n <= LINK_MAX && n < (found.get(t) ?? Infinity)) { found.set(t, n); stack.push(t); }
      }
    }
    for (const b of far) {
      const qs = [...groupQuestions.get(b)!];
      if (qs.some((q) => found.has(q))) continue;
      const crossing: Crossing = { from, to: qs[0]!, side: s, field: 'covers' };
      if (!isQuestion(from) || !isQuestion(qs[0]!)) { L.loose.push(crossing); continue; }
      L.proving.push(crossing);
      addCover(from, cross(qs[0]!, other(s)));
    }
  }
  /* A group of template cards with towers on both sides. */
  for (const g of model.groups.values()) {
    const qs = [...groupQuestions.get(g.id) ?? []].filter((q) => !isQuestion(q));
    const a = qs.find((q) => sideOnly(q) === 'here'), b = qs.find((q) => sideOnly(q) === 'there');
    if (a !== undefined && b !== undefined) L.loose.push({ from: a, to: b, side: 'here', field: 'group' });
  }

  /* -- 8. What the model can no longer see (`from.ts` before) ---------------------------------------------------------------------------------------- */

  const was: Readonly<Record<Side, Record<string, string>>> = { here: {}, there: {} };
  for (const c of copies) was[c.side][c.id] = c.of;
  const swapped = (text: string, side: Side): string => swapIds(text, (id) => { const h = home.get(id); return h === undefined || h === side || h === 'common' ? undefined : copyId.get(`${side}|${id}`); });
  /** The group under the name it has on this side; `null`: it is not there. */
  const groupOn = (g: string, side: Side): string | null => {
    const qs = [...groupQuestions.get(g) ?? []];
    return qs.length > 0 && !qs.some((q) => on(q, side) !== undefined) ? null : swapped(g, side);
  };
  const beforeWas = readBefore(raw);
  const ownBefore: Readonly<Record<Side, Map<string, Set<string>>>> = { here: new Map(), there: new Map() };
  const groupsAt = new Map<string, string[]>();
  for (const g of model.groups.values()) for (const t of g.towers) { const l = groupsAt.get(t); if (l === undefined) groupsAt.set(t, [g.id]); else l.push(g.id); }
  /* The towers the old rules still read there: what built on a tower of this side, and what shares a question with one. And what a question
     there proved here: what was answered until now is read in both worlds as it was read in the one (`from.ts`). */
  const farWas = new Set(beforeWas?.cards.values());
  const coveredBy = new Map<string, Set<string>>();
  for (const [g, below] of [...read.direct, ...beforeWas?.covers ?? []]) for (const b of below) { const s = coveredBy.get(b); if (s === undefined) coveredBy.set(b, new Set([g])); else s.add(g); }
  const farOn = (side: Side): Omit<BeforeCut, 'votes' | 'own'> => {
    const standing = (t: string): boolean => !byId.has(t) || homeOf(t) === side;
    const standsHere = (g: string): boolean => (model.groups.get(g)?.towers ?? []).some(standing);
    const info = (t: string): FarTower | undefined => model.towers.get(t) ?? beforeWas?.towers.get(t);
    const buildsOf = (t: string): string[] => [...new Set([...model.towers.get(t)?.builds ?? [], ...beforeWas?.builds.get(t) ?? [], ...(model.towers.has(t) ? [] : beforeWas?.towers.get(t)?.builds ?? [])])].filter((x) => (info(x)?.groups.length ?? 0) > 0);
    const far = new Map<string, FarTower>();
    const add = (t: string, deep: boolean) => {
      const had = far.get(t);
      if (had !== undefined && (!deep || had.builds.length > 0)) return;
      const builds = deep ? buildsOf(t) : [];
      far.set(t, { groups: info(t)!.groups.map((g) => groupOn(g, side) ?? g), builds });
      for (const b of builds) if (!(model.towers.has(b) && standing(b))) add(b, false);
    };
    const builds = new Map<string, readonly string[]>();
    for (const t of model.order) {
      if (!standing(t)) { if (model.towers.get(t)!.groups.some(standsHere)) add(t, true); continue; }
      const over = buildsOf(t).filter((b) => !(model.towers.has(b) && standing(b)));
      if (over.length > 0) { builds.set(t, over); for (const b of over) add(b, false); }
    }
    for (const [t, x] of beforeWas?.towers ?? []) if (!model.towers.has(t) && x.groups.some((g) => model.groups.has(g) && standsHere(g))) add(t, true);
    /* Backwards from what is here through what is not. */
    const covers = new Map<string, readonly string[]>();
    const seen = new Set<string>(), todo_ = [...model.groups.keys()].filter(standsHere), named = (g: string): string => groupOn(g, side) ?? g;
    const reached = new Set<string>();
    while (todo_.length > 0) {
      const b = todo_.pop()!;
      if (seen.has(b)) continue;
      seen.add(b);
      for (const g of coveredBy.get(b) ?? []) {
        /* A question at no tower proved nothing. */
        if ((standsHere(g) && standsHere(b)) || !(model.groups.has(g) || farWas.has(g))) continue;
        covers.set(named(g), [...new Set([...covers.get(named(g)) ?? [], named(b)])]);
        if (!standsHere(g)) { reached.add(named(g)); todo_.push(g); }
      }
    }
    /* A group that is here is found by its own cards. */
    const wanted = new Set([...reached, ...[...far.values()].flatMap((x) => x.groups)]);
    for (const g of model.groups.values()) if (standsHere(g.id)) wanted.delete(groupOn(g.id, side) ?? g.id);
    const cardsOf = new Map<string, string>();
    for (const [key, g] of [...beforeWas?.cards ?? [], ...model.cardGroup]) { const n = groupOn(g, side) ?? g; if (wanted.has(n) && world.entries.get(cardOf.get(key)?.question ?? '')?.use !== 'lesson') cardsOf.set(swapped(key, side), n); }
    return { towers: far, builds, cards: cardsOf, covers };
  };
  const far: Readonly<Record<Side, Omit<BeforeCut, 'votes' | 'own'>>> = { here: farOn('here'), there: farOn('there') };
  const farGroups: Readonly<Record<Side, ReadonlySet<string>>> = { here: new Set(far.here.cards.values()), there: new Set(far.there.cards.values()) };
  for (const [flow, led] of targets) {
    if (!byId.has(flow)) continue;
    const to = new Set(led);
    for (const g of new Set(led.flatMap((t) => groupsAt.get(t) ?? []))) {
      for (const side of ['here', 'there'] as const) {
        const name_ = groupOn(g, side) ?? (farGroups[side].has(g) ? g : null);
        if (name_ === null) continue;
        const there = !farGroups[side].has(name_) && homeOf(flow) === side && model.groups.get(g)!.towers.some((t) => to.has(t) && (homeOf(t) === side || !byId.has(t)));
        if (!there) { const s = ownBefore[side].get(flow) ?? new Set<string>(); s.add(name_); ownBefore[side].set(flow, s); }
      }
    }
  }
  const sessions = own.filter((e) => e.kind === 'classsession');
  const beforeOn = (side: Side): BeforeCut => {
    const own_ = new Map([...ownBefore[side]].map(([f, g]) => [f, new Set(g)] as const));
    for (const [via, groups] of beforeWas?.own ?? []) for (const g of groups) { const n = groupOn(g, side) ?? g; if (n !== g || model.groups.has(g) || farGroups[side].has(g)) { const s = own_.get(via) ?? new Set<string>(); s.add(n); own_.set(via, s); } }
    return { votes: new Set([...beforeWas?.votes ?? [], ...sessions.filter((e) => homeOf(e.id) !== side).map((e) => e.id)]), own: own_, ...far[side] };
  };

  /* -- 9. Settings -------------------------------------------------------------------------------------------------------------------------------------- */

  const hints = shareHints(raw.mapHints, idOf, on, homeOf, cross, was.there, (key) => read.regions.nodes.get(key)?.towers.some((t) => chosen.has(t)) === true);
  const turnedRows = (side: Side) => L.turned.filter((x) => on(x.to, side) !== undefined && x.side !== side).map((x) => ({ parent: x.side === 'common' ? x.from : cross(x.from, x.side as Side), child: on(x.to, side)!, kind: 'prerequisite' }));
  const depsOn = (side: Side): unknown[] => [
    ...rowsIn(raw.dependencies).flatMap((d): unknown[] => {
      if (!isObject(d)) return side === 'here' ? [d] : [];
      const child = idOf(trimmed(d.child)), parent = idOf(trimmed(d.parent));
      const c = child === undefined ? trimmed(d.child) : on(child, side);
      if (c === undefined || c === '') return [];
      if (child === undefined && side === 'there' && parent !== undefined && on(parent, 'there') === undefined) return [];
      const p = parent === undefined ? trimmed(d.parent) : on(parent, side) ?? cross(parent, homeOf(parent) as Side);
      if (child !== undefined && homeOf(child) !== side && homeOf(child) !== 'common') return [];
      if (parent !== undefined && p.startsWith('@@')) L.needs.push({ from: child ?? c, to: parent, side, field: 'dependencies' });
      return [p === d.parent && c === d.child ? d : { ...d, parent: p, child: c }];
    }),
    ...turnedRows(side)
  ];
  /** Every other setting: what belongs to the other side goes out of its lists. */
  const general = (side: Side): Record<string, unknown> => {
    const { mapHints: _m, dependencies: _d, sources: _s, worlds: _w, groups: _g, from: _f, movedTo: _t, handle: _h, before: _b, ...rest } = raw;
    return mapRefs(rest, (r) => { const id = idOf(r.token, r.key); if (id === undefined) return undefined; const here = on(id, side); return here === undefined ? null : here === id && (isId(r.token) || homeOf(id) === side) ? undefined : here; });
  };
  const hereRef: WorldRef = { id: hereId, handle: myHandle, name: options.name };
  const thereRef: WorldRef = { id: thereId, handle, name: name.slice(0, 120) };
  const worldsHere = [...settings.worlds, thereRef];
  const worldsThere = [hereRef, ...settings.worlds.filter((w) => w.id !== thereId)];
  if (worldsHere.length > WORLDS_MAX || worldsThere.length > WORLDS_MAX) refuse('worldsFull', { count: worldsHere.length, max: WORLDS_MAX });
  const sourceRows = rowsIn(raw.sources);
  const withCommon = common === null || !common.isNew ? sourceRows : [...sourceRows, { id: common.id, kind: 'knowledge', name: common.name }];
  if (withCommon.length > MAX_SOURCES) refuse('sourcesFull', { count: withCommon.length, max: MAX_SOURCES });
  const groupsHad = settings.groups ?? [];
  const group: WorldGroup | null = groupsHad[0] ?? { id: given?.group ?? mintId(), name: options.name.slice(0, 120), at };
  const groups = groupsHad.length > 0 ? groupsHad : withGroup(groupsHad, group) ?? [];
  if (groups.length === 0) refuse('groupsFull');

  /* Where a learner finds what he did: every earlier world too, each with the names things have here. */
  const fromHad = readFrom(raw);
  /* … also of a question over there that proves something here: answered under the name of a copy, before the two were one again. */
  const reads: Readonly<Record<Side, (id: string) => boolean>> = { here: farIds(beforeOn('here')), there: farIds(beforeOn('there')) };
  const chain = ({ whole, ...f }: From, side: Side): From => {
    const w: Record<string, string> = {};
    for (const [now, old] of Object.entries(f.was)) {
      if (!isId(now)) { if (side === 'here') w[now] = old; else for (const [n, o] of Object.entries(was.there)) if (o === now) w[n] = old; continue; }
      const h = home.get(now);
      if (h === undefined || h === side) w[now] = old;
      const c = copyId.get(`${side}|${now}`);
      if (c !== undefined) w[c] = old; else if (h !== undefined && reads[side](now)) w[now] = old;
    }
    return { ...f, was: w, ...(whole === true && side === 'here' ? { whole } : {}) };
  };
  /* A thing that is copied now had its own name in the older worlds, too: what was answered there under it is the copy's as well. */
  const again = (f: From, side: Side): From[] => {
    const w = Object.fromEntries(Object.entries(was[side]).filter(([now]) => isId(now)));
    return f.id === hereId || Object.keys(w).length === 0 ? [] : [{ id: f.id, at: f.at, was: w }];
  };
  const rowsOf = (list: readonly From[]) => list.filter((f, i) => Object.keys(f.was).length > 0 || f.whole === true || !list.some((g, j) => g.id === f.id && (j < i || Object.keys(g.was).length > 0)));
  const fromHere = rowsOf([...fromHad.map((f) => chain(f, 'here')), ...fromHad.flatMap((f) => again(f, 'here')), ...(Object.keys(was.here).length === 0 ? [] : [{ id: hereId, at, was: was.here }])]);
  const fromThere = rowsOf([{ id: hereId, at, was: was.there }, ...fromHad.map((f) => chain(f, 'there')), ...fromHad.flatMap((f) => again(f, 'there'))]);
  const ownCommon = oldCommon?.store.all().find((e) => e.kind === 'settings');

  const full = (o: Record<string, unknown>): Record<string, unknown> => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && !(Array.isArray(v) && v.length === 0)));
  const settingsHere = full({
    ...general('here'), handle: myHandle, ...(raw.mapHints === undefined ? {} : { mapHints: hints.here }), dependencies: depsOn('here'), sources: withCommon, worlds: worldsHere, groups,
    movedTo: [...rowsIn(raw.movedTo), { id: thereId, at }], from: fromHere, before: beforeData(beforeOn('here'))
  });
  const settingsThere = full({
    ...general('there'), handle, ...(raw.mapHints === undefined ? {} : { mapHints: hints.there }), dependencies: depsOn('there'), sources: withCommon, worlds: worldsThere, groups, from: fromThere, before: beforeData(beforeOn('there'))
  });

  /* -- 10. Lasting names, open fields ------------------------------------------------------------------------------------------------------------------- */

  for (const x of [...next.values()]) if (naming.has(x.e.id) && refOf(x.e) === '') x.data = { ...x.data, _ref: lastingName(x.e.id) };
  const opened: string[] = [];
  /** Kinds that lie in the common base since an earlier cut. */
  const also: PlanSave[] = [];
  for (const [kind, keys] of external) {
    const x = next.get(kind);
    const there = x === undefined ? oldCommon?.store.own(kind) : undefined;
    const had = x?.data ?? there?.data;
    if (had === undefined || !Array.isArray(had.fields)) continue;
    opened.push(kind);
    const data = { ...had, fields: had.fields.map((f: unknown) => (isObject(f) && keys.has(String(f.key)) ? { ...f, external: true } : f)) };
    if (x !== undefined) x.data = data;
    else if (there !== undefined) also.push({ id: there.id, kind: there.kind, ...(there.key === undefined ? {} : { key: there.key }), data, version: there.version });
  }
  /* Ids of the other side that no rule reached. */
  for (const x of next.values()) {
    if (x.id !== x.e.id || x.side === 'common' || !(entities.has(x.id) || isDocKind(x.e.kind)) || OWN_KINDS.has(x.e.kind)) continue;
    for (const id of idsAnywhere(x.data)) {
      if (byId.has(id) && on(id, x.side) !== id && !L.unclear.some((u) => u.from === x.id && u.to === id)) L.unclear.push({ from: x.id, to: id, side: x.side, field: '' });
    }
  }

  /* -- 11. Moves and parts ------------------------------------------------------------------------------------------------------------------------------- */

  const moves: PlanMove[] = [];
  const save: Record<Home, PlanSave[]> = { here: [], there: [], common: [] };
  for (const x of next.values()) {
    const { e } = x;
    if (x.id !== e.id) { save[x.side].push({ id: x.id, kind: e.kind, data: x.data, version: 0 }); continue; }
    if (x.side !== 'here') moves.push({ entryId: e.id, from: hereId, to: libOf(x.side), version: e.version });
    if (x.data !== e.data) save[x.side].push({ id: e.id, kind: e.kind, ...(e.key === undefined ? {} : { key: e.key }), data: x.data, version: e.version });
  }
  save.here.push({ id: settingsEntry?.id ?? mint('settings:here'), kind: 'settings', data: settingsHere, version: settingsEntry?.version ?? 0 });
  save.there.push({ id: mint('settings:there'), kind: 'settings', data: settingsThere, version: 0 });
  save.common.push(...also);
  if (common !== null) {
    const had: Readonly<Record<string, unknown>> = ownCommon?.data ?? {};
    const worldsOf = readWorldsOf(had.worlds, [hereRef, thereRef, ...(common.isNew ? settings.worlds : [])]);
    save.common.push({
      id: ownCommon?.id ?? mint('settings:common'), kind: 'settings', version: ownCommon?.version ?? 0,
      data: full({
        ...had, ...(common.isNew ? { purpose: 'work', sources: sourceRows, ...(settings.language === undefined ? {} : { language: settings.language }) } : {}), worlds: worldsOf,
        [COMMON_OF]: [...new Set([...rowsIn(had[COMMON_OF]).filter((x): x is string => typeof x === 'string'), hereId, thereId])]
      })
    });
  }
  const probe = moves.find((m) => m.to === thereId)?.entryId ?? null;
  const newIds: NewIds = { there: thereId, common: newCommon, group: group.id, record: given?.record ?? mintId(), made };
  const hadRecord = byId.get(newIds.record);
  const record: PlanSave = {
    id: newIds.record, kind: IMPORTLOG, version: hadRecord?.version ?? 0,
    data: {
      what: 'cut', at, choice, newIds, state: 'planned', probe, here: hereRef, there: thereRef, common: common === null ? null : { id: common.id, name: common.name },
      /* For taking it back by hand: what of the settings was divided. */
      had: full({ mapHints: raw.mapHints, dependencies: raw.dependencies, ranks: raw.ranks, helpers: raw.helpers, offline: raw.offline })
    }
  };
  save.here.push({ ...record, data: { ...record.data, state: 'moved' } });
  const parts: PlanPart[] = (['here', 'there', 'common'] as const).filter((h) => save[h].length > 0 && (h !== 'common' || common !== null)).map((h) => ({ library: libOf(h), save: save[h], remove: [] }));
  limits(moves, parts, refuse);
  if (options.mayWrite !== undefined) for (const id of [hereId, ...(common !== null && !common.isNew ? [common.id] : [])]) if (!options.mayWrite(id)) refuse('noWrite', { what: id });

  const tally = (list: readonly Entry[]) => { const n = new Map<string, number>(); for (const e of list) n.set(e.kind, (n.get(e.kind) ?? 0) + 1); return [...n].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).map(([kind, c]) => ({ kind, count: c })); };
  const torn = [...layerTowers].flatMap(([id, list]): Torn[] => { const n = count(list); return n.here > 0 && n.there > 0 ? [{ id, kind: byId.get(id)!.kind, side: homeOf(id) as Side, ...n }] : []; });
  return {
    what: 'cut', refused, at, choice: { ...choice, name, handle }, newIds, here: { ...hereRef }, there: { ...thereRef }, common, group,
    newBases: [{ id: thereId, name, role: 'world' }, ...(common?.isNew === true ? [{ id: common.id, name: common.name, role: 'common' as const }] : [])],
    moves, parts, record, probe, homes: home,
    towers: { here: towers.filter((t) => !chosen.has(t)), there: towers.filter((t) => chosen.has(t)) },
    lists: {
      needs: L.needs, links: L.links, turned: L.turned, away: L.away, proving: L.proving, loose: L.loose, unclear: L.unclear, between, torn, copies, common: tally(toCommon), named: [...naming], opened,
      staying: tally(own.filter((e) => (!isDocKind(e.kind) && !entities.has(e.id) && e.kind !== IMPORTLOG) || (e.kind === 'view' && homeOf(e.id) === 'here' && !copyId.has(`there|${e.id}`)))), files
    }
  };
}

/* -- Helpers (also of `join.ts`) ---------------------------------------------------------------------------------------------------------- */

/** A lasting name for an entry that has none: from its id, so it is the same whenever it is asked. */
export const lastingName = (id: string): string => `e/${id.replace(/-/g, '').slice(-16).toLowerCase()}`;

/** `worlds` with these worlds in it: every id and every lasting name once, at most WORLDS_MAX. */
export function readWorldsOf(had: unknown, add: readonly WorldRef[]): WorldRef[] {
  const list = rowsIn(had).filter((w): w is Record<string, unknown> & WorldRef => isObject(w) && typeof w.id === 'string' && typeof w.handle === 'string') as WorldRef[];
  const out: WorldRef[] = [...list];
  for (const w of add) if (out.length < WORLDS_MAX && !out.some((x) => x.id === w.id || x.handle === w.handle)) out.push(w);
  return out;
}

/** Files without a library lie in the base of their entry: when the entry leaves, its files say where they are. */
export function withLibrary(data: Record<string, unknown>, library: string): { readonly data: Record<string, unknown>; readonly count: number } {
  let n = 0;
  const walk = (v: unknown): unknown => {
    if (Array.isArray(v)) { let changed = false; const list = v.map((x) => { const y = walk(x); if (y !== x) changed = true; return y; }); return changed ? list : v; }
    if (!isObject(v)) return v;
    if (isId(v.file) && typeof v.type === 'string') { if (typeof v.library === 'string' && v.library !== '') return v; n += 1; return { ...v, library }; }
    let changed = false;
    const o: Record<string, unknown> = {};
    for (const [k, x] of Object.entries(v)) { const y = walk(x); if (y !== x) changed = true; o[k] = y; }
    return changed ? o : v;
  };
  const made = walk(data) as Record<string, unknown>;
  return { data: made, count: n };
}

/** What the service takes at once. */
export function limits(moves: readonly PlanMove[], parts: readonly PlanPart[], refuse: (code: RefusalCode, more?: Omit<Refusal, 'code'>) => void): void {
  if (moves.length > MOVES_MAX) refuse('tooManyMoves', { count: moves.length, max: MOVES_MAX });
  let bytes = 0;
  for (const p of parts) {
    if (p.save.length > ENTRIES_MAX) refuse('tooManyEntries', { count: p.save.length, max: ENTRIES_MAX });
    /* Sealed text is base64 of about the same bytes. */
    for (const s of p.save) bytes += Math.ceil(JSON.stringify(s.data).length * 1.4) + 200;
  }
  if (bytes > BYTES_MAX) refuse('tooBig', { count: bytes, max: BYTES_MAX });
}

type On = (id: string, side: Home) => string | undefined;

/**
 * THE HINTS OF THE MAP, DIVIDED. The old world keeps every region in its place, what went away as "@@…": the key of a region is its number, and
 * ranks and chapters hang on it. The new one gets the regions it has towers in; `was` says which number each had ("h:0" → "h:3").
 */
function shareHints(raw: unknown, idOf: ReturnType<typeof ownIdOf>, on: On, homeOf: (id: string) => Home, cross: (id: string, h: Side) => string, was: Record<string, string>, lives: (key: string) => boolean): { readonly here: unknown; readonly there: unknown } {
  if (!isObject(raw)) return { here: raw, there: raw };
  const mapped = (v: unknown, side: Side, drop: boolean): unknown => mapRefs({ v }, (r) => {
    const id = idOf(r.token, r.key);
    if (id === undefined) return undefined;
    const here = on(id, side);
    if (here !== undefined) return isId(r.token) || homeOf(id) !== side ? (here === r.token ? undefined : here) : undefined;
    return drop ? null : cross(id, homeOf(id) as Side);
  }).v;
  const stands = (of: unknown, side: Side): boolean => { const id = typeof of === 'string' ? idOf(of) : undefined; return id === undefined ? side === 'here' : on(id, side) !== undefined; };
  const rows = (v: unknown, side: Side) => rowsIn(v).filter((o) => isObject(o) && stands(o.of, side)).map((o) => mapped(o, side, false));
  const hasAny = (r: Record<string, unknown>): boolean => rowsIn(r.towers).length > 0 || rowsIn(r.areas).length > 0 || rowsIn(r.regions).length > 0;
  /** The regions of the new world and their new numbers. */
  const regions = (v: unknown, oldKey: string, newKey: string): unknown[] => {
    const out: unknown[] = [];
    let old = 0;
    for (const r of rowsIn(v).filter(isObject)) {
      if (!hasAny(r)) continue;
      const was_ = `${oldKey}h:${old}`, now = `${newKey}h:${out.length}`;
      old += 1;
      const inner = regions(r.regions, `${was_}/`, `${now}/`);
      const { regions: _r, ...rest } = r;
      /* 2026-12-26 — what a set stands on may stay over here: it is named across, never dropped. */
      const base = r.base === undefined ? {} : { base: mapped(r.base, 'there', false) };
      const one: Record<string, unknown> = { ...(mapped(rest, 'there', true) as Record<string, unknown>), ...base, ...(inner.length === 0 ? {} : { regions: inner }) };
      if (!lives(was_) && rowsIn(one.towers).length === 0 && inner.length === 0) { for (const k of Object.keys(was)) if (k.startsWith(`${now}/`)) delete was[k]; continue; }
      was[now] = was_;
      out.push(one);
    }
    return out;
  };
  const { regions: rs, short, at, stories, labs, ...rest } = raw;
  const list = (side: Side, regionsOf: unknown[]) => {
    const o: Record<string, unknown> = { ...rest, regions: regionsOf, short: rows(short, side), at: rows(at, side), stories: rows(stories, side), labs: rows(labs, side) };
    return Object.fromEntries(Object.entries(o).filter(([k, v]) => !(Array.isArray(v) && v.length === 0) || raw[k] !== undefined && k === 'regions'));
  };
  return { here: list('here', rowsIn(mapped(rs, 'here', false))), there: list('there', regions(rs, '', '')) };
}

export { planJoin, type Clash, type JoinOptions, type JoinPlan } from './join';
