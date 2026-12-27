/**
 * 2026-12-24 — THE GUARDIANS OF KNOWLEDGE: A CHALLENGE (documentation/world-map/GUARDIANS-ORDER.md §4, §5). Pure: no React, no
 * texts, no clock of its own. Checked in `scripts/app-wm-challenge-check.mjs`. It replaces the attack and the battle (`attack.ts`,
 * deleted).
 * <code>
 *   target     a region (all its guardians), one tower, or a tower with its foundation (he and every unconquered tower he stands on,
 *              through unconquered ones)
 *   all        2026-12-25 (owner: "I asked you to have all the guardians for all the towers when I have a region … still I see only 6
 *              guardians") — EVERY guardian of the target stands from the start (`guardians`, `towers`); there is no hidden cut any
 *              more (the old STAGE_MAX stages are gone). At a won tower nobody asks — unless the learner goes to this one tower for
 *              the questions still unknown there
 *   sectors    where they stand in the arena: one sector per DIRECT sub-region of the target, in their order (inside it its towers
 *              depth first: leaf region by leaf region, then the towers standing in a region itself), then the target's own towers (one
 *              more sector); a region without sub-regions: one sector; a tower with its foundation: one sector (the tower first, then its
 *              foundation by distance); a repetition round at the house or a region: by the same walk
 *   groups     (owner: "let the user make this decision … I can select which batch I want as the beginning") — the sectors in their
 *              order, a sector of more than GROUP_MAX split into equal numbered parts (`part` of `parts`). The learner chooses at the
 *              start (`chooseMode`): 'all' — everybody may ask; 'groups' — only the ACTIVE group asks, the others wait (they still
 *              stand, and what is answered counts at them too). A switch (`queueGroup`) waits in `queued` until the screen goes on
 *              (`takeQueued`: after "Dalej", never while a question is open); a group whose guardians all came over passes on to the
 *              queued one, else to the next open one in order (`groupDone`)
 *   life       2026-12-26 (owner) — a guardian's lights (the red dots) = his tower's question groups that are not known now (under 10 %,
 *              `evidence.ts` knownAt), even when the last answer to them was right; known ones are green dots and are not asked, also
 *              when they are due (`lifeOf`); groups that cover each other (the same fact) are one light
 *   right      puts out the light of the question at every standing guardian that has it — waiting ones too — and of every group it
 *              covers (`covers`, transitive); it stays out until the round ends, however long that takes. At the asking guardian without
 *              such a light: one warm light. A waiting guardian whose
 *              last light goes out comes over like any other
 *   wrong      the question stays (its light comes back at every standing guardian that holds it), the asking guardian gets one
 *              more, warm light when it was lit already — one mistake, one red dot — (at most as many warm lights as his tower has groups) and grows a little (GROW_MAX). Then an easier
 *              question: one this question covers, else one from the tower's foundation (nearest first; a waiting guardian, or a tower
 *              outside the run, may ask it as a guest — never one that is won: only guardians of towers never won or fallen help), then
 *              the same guardian again. 2026-12-27 (owner: "NO other guardian joins") — a challenge of ONE tower (target `tower`): the
 *              easier question only from this tower's own, lit there; the step down to other towers belongs to the tower with its
 *              foundation, a region and the world
 *   order      a tapped guardian (`preferGuardian`; one of a waiting group queues his group) asks next; else after a wrong answer the
 *              easier one, then the guardians to come back to; else, among those who may ask, the question that puts out the most
 *              lights at once (at every standing guardian) — ties: the deeper tower (greater depth), the world's order (the run's
 *              `towers`), at his tower new questions before ones answered wrongly. A guardian whose groups ran out while he still has
 *              warm lights asks the wrongly answered ones again (then any of his tower's). Set-aside questions (`skipAsk`) come last
 *   change     2026-12-27 (owner: "so that there's always a change of the question") — the same question never comes twice in a row while
 *              there is another one: a guardian with extra (warm) lights and only the question just asked puts a filler in between — a
 *              question of his tower that is not open: first one not asked in this round, among those the least known (`fillersOf`). A
 *              right answer puts out one of the warm lights (rule `right`), then the open question comes again. In a repetition round only
 *              what was learnt before. Without a filler another guardian of the round asks first (not in a repetition round of one tower, nor at
 *              a tower conquered before it); only when nobody else has anything the same question comes again
 *   mixed      2026-12-27 (owner: "all guardians visible at once, questions mixed") — a repetition round is never split into groups: all its
 *              guardians stand and ask in a random order across them (`mixedOf`: the more a guardian still has, the likelier he is next),
 *              never the same one twice in a row while another one has a question — also after a wrong answer (it comes back later).
 *              What is due beyond one round (`repeatRound`) waits: the most urgent first
 *   end        none of its own: no number of questions, no limit of mistakes, no clock (a late answer is never wrong — `ms` only
 *              sums up the learner's own time). It is done when every guardian gave way, or the learner retreats
 *   tries      2026-12-25 (owner): the learner's tries = the distinct questions missing at the start (`triesAt`); every wrong
 *              answer takes one (`wrongs`). None left (`triesSpent`): the screen ends the challenge calmly, exactly like a retreat.
 *              It changes nothing of what is asked or what counts
 *   repeat     2026-12-25 (owner: "a repetition should be a contest with the guardians … only the guardians come who have something to
 *              repeat") — target `repeat`: the towers given with the questions due for review there (the map's own rule, wmViews
 *              `dueOf`, mapped to groups by the host); every tower with something due stands, conquered or not; his lights = those
 *              groups only (`lifeIn`). An easier question after a wrong answer comes only from the same tower, from what is lit
 *              there (2026-12-26, owner: never a guardian of another tower — the same in a run at a tower already conquered). The answers are ordinary review answers (`VIA.repeat`: source `review`),
 *              so nothing is written when he "gives way" — his lights are out: everything due at his tower is repeated
 *   gave way   no light left: his tower is the learner's — `gaveWayWrites` stores `~gave.<run>.<tower>` = that moment, and at that
 *              moment the tower is won with every level (`towers.ts` marks), also when a round took so long that some of its questions
 *              sank below 10 % again. He stays on the learner's side until the round ends; the tower falls later like any other
 *   star       2026-12-27 (owner: "there was everything right in this round" — and the star stayed empty) — his lights are out, no question of
 *              his tower was answered wrongly in this round, and all the others were known at its start: the tower is fully won, like by
 *              "Conquer fully" (`flawlessRuns`, a stored run). In a repetition round, too
 *   retreat    what is won stays won; the right answers of the round count like any others (2026-12-26: a broken-off round, too — with
 *              enough questions known at once the tower is won by itself); at most two "close" lines; what to learn: exactly what
 *              was missing
 * </code>
 * The machine and the model agree: a guardian without lights has every group known before the run or answered right in it since the
 * last wrong answer, and his mark wins the tower. Checked with random answers.
 */

import type { RunRecord } from '../wmRuns';
import { gradeOf } from '../../knowness';
import { challengeRunOf, knownAt, knownessIn } from './evidence';
import { toneOf, toneOfGroup, type TowerPhase, type TowerState } from './towers';
import { coverClosure, gaveKey, type ModelState, type ModelWorld } from './world';

/* -- Shapes ------------------------------------------------------------------------------------------------------------------- */

/** What starts a challenge (§4). */
export type ChallengeTarget =
  | { readonly kind: 'region'; readonly region: string }
  | { readonly kind: 'tower'; readonly tower: string }
  | { readonly kind: 'foundation'; readonly tower: string }
  | RepeatTarget;

/**
 * 2026-12-25 — a repetition round in the arena: `at` the place it starts from (the house: everything due in the world; a region; one
 * tower), `key` that place (ROOT for the house), `due` per tower the question groups due for review there (only towers with some).
 */
export interface RepeatTarget {
  readonly kind: 'repeat';
  readonly at: 'home' | 'region' | 'tower';
  readonly key: string;
  readonly due: ReadonlyMap<string, readonly string[]>;
}

/** One light above a guardian: a missing question group; `warm` = won back by a wrong answer. */
export interface Light { readonly group: string; readonly warm: boolean }

export interface Guardian {
  readonly tower: string;
  /** What is still missing (the life). */
  readonly lights: readonly Light[];
  /** 0 … GROW_MAX (wrong answers make him grow a little). */
  readonly grown: number;
  /** No lights left: his tower is the learner's (stays so). */
  readonly gaveWay: boolean;
}

export interface Gathering { readonly center: 'region' | 'tower'; readonly key: string }

/** 2026-12-25 — a sector of the arena: one sub-region (or the region's own towers, or the whole target) — neighbouring plinths. */
export interface ChallengeSector { readonly key: string; readonly towers: readonly string[] }

/** 2026-12-25 — a group of the run (the learner's batch): a sector, or one equal part of a sector larger than GROUP_MAX. */
export interface ChallengeGroup {
  /** The sector's key (a region; the target's tower or place). */
  readonly key: string;
  /** Its towers, in the run's order. */
  readonly towers: readonly string[];
  /** Its number when its sector was split (1 …), else 0; how many parts that sector has (1: not split). */
  readonly part: number;
  readonly parts: number;
  /** Its sector (`ChallengeState.sectors`). */
  readonly sector: number;
}

/** 2026-12-25 — everybody may ask, or only the active group. */
export type ChallengeMode = 'all' | 'groups';

export interface ChallengeState {
  /** The run id; answers are recorded with via = VIA.challenge(id). */
  readonly id: string;
  readonly target: ChallengeTarget;
  /** 2026-12-25 — every tower of the run (every guardian stands from the start), sector by sector: the arena's order. */
  readonly towers: readonly string[];
  /** Where they stand: one sector per sub-region (in the world's order). */
  readonly sectors: readonly ChallengeSector[];
  /** The learner's batches: the sectors, a large one split into equal parts. */
  readonly groups: readonly ChallengeGroup[];
  /** Tower → his group (`groups`). */
  readonly groupOf: ReadonlyMap<string, number>;
  /** 'all': everybody may ask; 'groups': only the active group (`active`). */
  readonly mode: ChallengeMode;
  readonly active: number;
  /** A group the learner switched to while a question was open: it becomes active when the screen goes on (`takeQueued`). */
  readonly queued: number | null;
  /** Every guardian of the run (those who gave way included). */
  readonly guardians: ReadonlyMap<string, Guardian>;
  /** Where the run gathers (a region key or a tower id). */
  readonly gathering: Gathering;
  /** A guardian the learner tapped: he asks next. */
  readonly prefer: string | null;
  /** After a wrong answer: the next question is an easier one for this. */
  readonly after: { readonly kind: 'easier'; readonly tower: string; readonly group: string } | null;
  readonly asked: number;
  readonly startedAt: number;
  /** The learner's own answering time (shown at the end; nothing depends on it). */
  readonly ms: number;
  /** Every guardian gave way. */
  readonly done: boolean;
  /* -- 2026-12-24: beyond the contract (read-only for the screens) -- */
  /** The model at the start: every life is read from it. */
  readonly base: ModelState;
  /** Groups proven in this run (answered right, or covered) and not answered wrongly since. */
  readonly proven: ReadonlySet<string>;
  /** Per tower the groups answered wrongly at it in this run (also a guest tower outside the run). */
  readonly missed: ReadonlyMap<string, readonly string[]>;
  /** Guardians who ask again after the easier question (the last first). */
  readonly returnTo: readonly string[];
  /** Towers whose guardian gave way, in that order. */
  readonly won: readonly string[];
  /** Per tower how many of its lights went out in this run. */
  readonly outs: ReadonlyMap<string, number>;
  /** `tower|group` set aside (`skipAsk`): asked last. */
  readonly skipped: ReadonlySet<string>;
  /** The latest moment the machine was told (`answerChallenge` now). */
  readonly lastAt: number;
  /* -- 2026-12-25 (owner, documentation/world-map/ARENA.md): the learner's tries -- */
  /** The learner's tries at the start: the distinct questions (groups, one per fact) missing at every guardian of the run. */
  readonly tries: number;
  /** Wrong answers in this run (guest questions too): each takes one of the tries. */
  readonly wrongs: number;
  /** 2026-12-27 — the groups asked in this run, in order (answered or set aside; the last one is not asked again at once). */
  readonly trail: readonly string[];
  /** 2026-12-27 — who asked last (null: nobody yet): in a repetition round another one is next. */
  readonly lastTower: string | null;
}

/** The fixed limit of a guardian's growth. */
export const GROW_MAX = 3;
/** 2026-12-25 — a group the learner may choose holds at most this many guardians (a larger sector is split into equal parts). It
 *  never limits who stands in the arena: everybody does. */
export const GROUP_MAX = 12;
/**
 * 2026-12-27 — a repetition round OF THE WHOLE WORLD (the start, the menu, "next") asks at most this many questions of at most this many
 * guardians. The owner, the same day: "if we have a repetition of an area, then all of the questions should be repeated" — a region's and
 * a tower's round has no limit, and this one was 24 questions of 12 guardians before.
 */
export const REPEAT_QUESTIONS = 60;
export const REPEAT_GUARDIANS = 24;
/** Guardians to come back to after easier questions: at most this many remembered. */
const RETURN_MAX = 12;
/** A guardian with at most this many lights left, some of them put out in this run, was close (retreat). */
export const CLOSE_LIGHTS = 3;
/** At most this many "close" lines. */
export const CLOSE_LINES = 2;

/** Everything a challenge needs to know about the world beyond ModelWorld. */
export interface ChallengeWorld {
  readonly model: ModelWorld;
  /** Group → the groups a right answer to it also proves (`covers`, transitive, without loops, never from tower prerequisites). */
  readonly covers: ReadonlyMap<string, readonly string[]>;
}

/** The challenge world of a model world (its covers: the questions' `covers` and the same facts, `fromWorld.ts` coversIn). */
export const challengeWorldOf = (model: ModelWorld): ChallengeWorld => ({ model, covers: model.covers });

/** Covers followed through every step without loops: `direct` (one step) together with the model's own. */
export function coversOf(model: ModelWorld, direct: ReadonlyMap<string, readonly string[]>): ReadonlyMap<string, readonly string[]> {
  const merged = new Map<string, string[]>();
  for (const src of [model.covers, direct]) for (const [g, l] of src) merged.set(g, [...new Set([...(merged.get(g) ?? []), ...l])]);
  return coverClosure(merged, (g) => model.groups.has(g));
}

/* -- Helpers ------------------------------------------------------------------------------------------------------------------ */

const SETS = new WeakMap<ReadonlyMap<string, readonly string[]>, Map<string, ReadonlySet<string>>>();
const EMPTY: ReadonlySet<string> = new Set();
/** The groups `g` covers, as a set (cached per covers map). */
function coverSet(w: ChallengeWorld, g: string): ReadonlySet<string> {
  let by = SETS.get(w.covers);
  if (by === undefined) { by = new Map(); SETS.set(w.covers, by); }
  let s = by.get(g);
  if (s === undefined) { const l = w.covers.get(g); s = l === undefined || l.length === 0 ? EMPTY : new Set(l); by.set(g, s); }
  return s;
}
const coversList = (w: ChallengeWorld, g: string): readonly string[] => w.covers.get(g) ?? [];
/** Two groups that cover each other (the same fact): one light. */
const same = (w: ChallengeWorld, a: string, b: string): boolean => coverSet(w, a).has(b) && coverSet(w, b).has(a);

const groupsOf = (w: ChallengeWorld, tower: string): readonly string[] => w.model.towers.get(tower)?.groups ?? [];
const depthOf = (w: ChallengeWorld, tower: string): number => w.model.towers.get(tower)?.depth ?? 0;
const uniq = <T>(xs: readonly T[]): T[] => [...new Set(xs)];
const hash = (s: string): number => { let h = 0x811c9dc5; for (let i = 0; i < s.length; i += 1) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); } return h >>> 0; };

/** One light per group of `list`; groups covering each other (the same fact) count once. */
function oneEach(w: ChallengeWorld, list: readonly string[]): string[] {
  const out: string[] = [];
  for (const g of list) if (!out.some((k) => k === g || same(w, k, g))) out.push(g);
  return out;
}

/* -- Life --------------------------------------------------------------------------------------------------------------------- */

/** The life of a tower now: its question groups that are not known (what a challenge would ask; the red dots). */
export const lifeOf = (w: ChallengeWorld, state: ModelState, tower: string): readonly string[] =>
  oneEach(w, groupsOf(w, tower).filter((g) => !knownAt(state.groups.get(g), state.now)));

/** 2026-12-25 — a guardian's life in a run: in a repetition round the groups due at his tower (of his own groups), else `lifeOf`. */
function lifeIn(w: ChallengeWorld, target: ChallengeTarget, state: ModelState, tower: string): readonly string[] {
  if (target.kind !== 'repeat') return lifeOf(w, state, tower);
  const own = groupsOf(w, tower);
  return oneEach(w, uniq((target.due.get(tower) ?? []).filter((g) => own.includes(g))));
}

/**
 * 2026-12-26 — THE GREEN DOTS of a guardian in a round: the questions known at the start (the same fact once) and those put out since.
 * In a repetition round only the latter (there the dots are what was due). His red dots are his `lights`; a guest of another tower
 * (an easier question) shows his tower as it stands.
 */
export function takenOf(w: ChallengeWorld, cs: Pick<ChallengeState, 'target' | 'base' | 'outs'>, tower: string): number {
  const known = cs.target.kind === 'repeat' ? 0 : Math.max(0, oneEach(w, groupsOf(w, tower)).length - lifeOf(w, cs.base, tower).length);
  return known + (cs.outs.get(tower) ?? 0);
}

/**
 * 2026-12-26 (the owner: "if there is a tower with questions to repeat there should be the possibility to repeat them") — WHAT A WON TOWER HAS
 * TO REPEAT NOW, asked at the tower itself (its box, its page), from the one measure and the same numbers as its circle: every question
 * group due (10 – 100 %), also one won without an answer (a credit, a covered question) and one the paths count as known through what
 * builds on it; and every group sunk below 10 % that the learner has answered. What was never known stays for "conquer fully". Not won:
 * nothing here (the map's review rule speaks, `wmViews.dueOf`). 2026-12-27 (the owner: 11, 1, 9 and 12 questions at four towers, and their
 * region offered 1) — a region and the whole world ask by this same rule: their number is the sum of their towers'.
 */
export function repeatAt(state: ModelState, w: ChallengeWorld, tower: string): readonly string[] {
  const now = state.now;
  if (state.towers.get(tower)?.conquered !== true) return [];
  return groupsOf(w, tower).filter((g) => {
    const s = state.groups.get(g);
    if (s === undefined || (s.held !== null && s.held.firmUntil > now)) return false;
    return s.answered || knownAt(s, now);
  });
}

/**
 * 2026-12-26 (the owner: "the colour … is referring to the knowness and is gradual from red by yellow to green") — THE DOTS OF A GUARDIAN IN A
 * REPETITION, as many as his lights and what was put out: first the questions due at the start, the best known first — each in the
 * colour of how well it is known (0 red … 1 green, without steps; answered right in this round: 1, answered wrong: 0); then what came
 * back with wrong answers (put out: 1, held: 0). Each keeps its place through the round. `null`: a conquest (his dots are red and green).
 */
export function repeatDots(w: ChallengeWorld, cs: Pick<ChallengeState, 'target' | 'base' | 'outs' | 'guardians' | 'missed'>, tower: string): readonly number[] | null {
  const g = cs.guardians.get(tower);
  if (cs.target.kind !== 'repeat' || g === undefined) return null;
  const now = cs.base.now, wrong = new Set([...cs.missed.values()].flat());
  const tone = (k: string): number => (wrong.has(k) ? 0 : toneOfGroup(cs.base.groups.get(k)?.held, now));
  const held = g.lights.filter((l) => !l.warm).map((l) => l.group);
  const due = lifeIn(w, cs.target, cs.base, tower).map((k) => ({ k, at: toneOfGroup(cs.base.groups.get(k)?.held, now) })).sort((a, b) => b.at - a.at).map((x) => x.k);
  const dots = due.map((k) => (held.includes(k) ? tone(k) : 1));
  for (const k of held) if (!due.includes(k)) dots.push(tone(k));
  const out = Math.max(0, (cs.outs.get(tower) ?? 0) - due.filter((k) => !held.includes(k)).length);
  for (let i = 0; i < out; i += 1) dots.push(1);
  for (const l of g.lights) if (l.warm) dots.push(0);
  return dots;
}

/** 2026-12-25 — how many questions a repetition round of these due groups asks at least (the same fact once). */
export function repeatCount(w: ChallengeWorld, due: ReadonlyMap<string, readonly string[]>): number {
  return oneEach(w, uniq([...due].flatMap(([t, gs]) => gs.filter((g) => groupsOf(w, t).includes(g))))).length;
}

/**
 * 2026-12-27 (the owner: "it collects everything due for review … most urgent first when there are too many for one session") — WHAT ONE
 * REPETITION ROUND OF THE WHOLE WORLD TAKES of all that is due: everything while it fits (REPEAT_QUESTIONS questions, REPEAT_GUARDIANS guardians); else the least
 * known questions first (the same fact once), the guardians they stand at, in their order. What stays is still due and comes next time.
 */
export function repeatRound(w: ChallengeWorld, state: ModelState, due: ReadonlyMap<string, readonly string[]>): ReadonlyMap<string, readonly string[]> {
  if (due.size <= REPEAT_GUARDIANS && repeatCount(w, due) <= REPEAT_QUESTIONS) return due;
  const all: { tower: string; group: string; at: number; n: number }[] = [];
  for (const [tower, gs] of due) for (const group of gs) if (groupsOf(w, tower).includes(group)) all.push({ tower, group, at: knownessIn(state.groups.get(group)?.held, state.now), n: all.length });
  all.sort((a, b) => a.at - b.at || a.n - b.n);
  const towers = new Set<string>(), facts: string[] = [], taken = new Set<string>();
  for (const x of all) {
    const known = facts.some((f) => f === x.group || same(w, f, x.group));
    if (!known && facts.length >= REPEAT_QUESTIONS) continue;
    if (!towers.has(x.tower) && towers.size >= REPEAT_GUARDIANS) continue;
    towers.add(x.tower);
    if (!known) facts.push(x.group);
    taken.add(`${x.tower}|${x.group}`);
  }
  const out = new Map<string, readonly string[]>();
  for (const [tower, gs] of due) { const l = gs.filter((g) => taken.has(`${tower}|${g}`)); if (l.length > 0) out.set(tower, l); }
  return out;
}

/**
 * 2026-12-26 (owner: "a Guardian at every tower") — A TOWER'S GUARDIAN ON THE MAP (no challenge). Never won: he stands pale with the
 * dots of the arena over his head; won: he holds the banner, coloured by `tone`; fallen: he stands full red, with his dots.
 */
export interface StandingGuardian {
  readonly tower: string;
  readonly phase: TowerPhase;
  /** His dots: questions (the same fact once) not known now — red — and known now (≥ 10 %) — green. */
  readonly lights: number;
  readonly known: number;
  /** `guardianTone`: null pale, else 1 green … 0 red. */
  readonly tone: number | null;
  /** The tower warns now (the slow amber pulse). */
  readonly warns: boolean;
  /** phase 'fallen'. */
  readonly faded: boolean;
}

/**
 * A GUARDIAN'S COLOUR (owner 2026-12-25: "a consequence of how good I know his tower"; on the map and in the arena): null = pale, his
 * tower was never won; else `towers.ts` toneOf — 1 green … 0 red without steps, a fallen tower 0. Pure.
 */
export const guardianTone = (t: TowerState | undefined, now: number): number | null => (t === undefined ? null : toneOf(t, now));

/** 2026-12-26 — the guardians of `towers` outside a challenge: one at every tower that has questions, won ones too. */
export function guardiansOf(w: ChallengeWorld, state: ModelState, towers: readonly string[]): StandingGuardian[] {
  const out: StandingGuardian[] = [];
  for (const id of towers) {
    const t = state.towers.get(id);
    if (t === undefined || t.groups === 0) continue;
    const lights = lifeOf(w, state, id).length;
    out.push({ tower: id, phase: t.phase, lights, known: Math.max(0, oneEach(w, groupsOf(w, id)).length - lights), tone: toneOf(t, state.now), warns: t.warns, faded: t.faded });
  }
  return out;
}

/** Only those who can be challenged as a region's guardians: their towers are not won (never, or fallen). */
export const standingGuardians = (w: ChallengeWorld, state: ModelState, towers: readonly string[]): StandingGuardian[] =>
  guardiansOf(w, state, towers).filter((g) => g.phase !== 'won');

/* -- Sectors and groups (2026-12-25: every guardian stands; the learner chooses all at once or in groups) ------------------------ */

/** Equal parts of at most `max` (30 → 10 + 10 + 10): the groups the learner may choose (never a limit of who stands). */
function split<T>(list: readonly T[], max: number): T[][] {
  if (list.length <= max) return list.length === 0 ? [] : [list.slice()];
  const parts = Math.ceil(list.length / max);
  const size = Math.ceil(list.length / parts);
  const out: T[][] = [];
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size));
  return out;
}

/** The arena's sectors of a target: sub-region by sub-region (leaf regions depth first in their order, then a region's own towers). */
function sectorsOf(w: ChallengeWorld, state: ModelState, target: ChallengeTarget): ChallengeSector[] {
  const open = (id: string) => state.towers.get(id)?.conquered === false && groupsOf(w, id).length > 0;
  const sectors: ChallengeSector[] = [];
  const push = (ids: readonly string[], key: string) => { if (ids.length > 0) sectors.push({ key, towers: ids.slice() }); };
  /* A region's towers depth first: leaf region by leaf region in their order, then the towers standing in a region itself (`take`
     says who stands; `seen` keeps each tower once). */
  const walk = (key: string, take: (id: string) => boolean, guard: number, seen: Set<string>, out: string[]): void => {
    const world = w.model, r = world.regions.get(key);
    if (r === undefined) return;
    const kids = guard < 32 ? r.children.filter((c) => world.regions.has(c)) : [];
    const inKids = new Set<string>();
    for (const c of kids) { walk(c, take, guard + 1, seen, out); for (const t of world.regions.get(c)!.towers) inKids.add(t); }
    for (const t of r.towers) if (!inKids.has(t) && !seen.has(t) && take(t)) { seen.add(t); out.push(t); }
  };
  /* 2026-12-25 (owner: "for every tower a separate guardian"; GUARDIANS-ORDER §4: "one sector per sub-region") — one sector per
     DIRECT sub-region of the target (its towers depth first), then the target's own towers as one more sector; none: one sector. */
  const bySub = (key: string, take: (id: string) => boolean, seen: Set<string>): void => {
    const world = w.model, r = world.regions.get(key);
    if (r === undefined) return;
    for (const c of r.children.filter((x) => world.regions.has(x))) { const out: string[] = []; walk(c, take, 1, seen, out); push(out, c); }
    push(r.towers.filter((t) => !seen.has(t) && take(t)).map((t) => { seen.add(t); return t; }), key);
  };
  if (target.kind === 'repeat') {
    /* Every tower with something due (conquered or not), in the world's order; at the house or a region by its sub-regions. */
    const order = w.model.order;
    const ids = [...target.due.keys()].filter((t) => lifeIn(w, target, state, t).length > 0)
      .sort((a, b) => (order.indexOf(a) - order.indexOf(b)) || (a < b ? -1 : a > b ? 1 : 0));
    if (target.at === 'tower' || !w.model.regions.has(target.key)) push(ids, target.key);
    else {
      const due = new Set(ids), seen = new Set<string>();
      bySub(target.key, (t) => due.has(t), seen);
      push(ids.filter((t) => !seen.has(t)), target.key);
    }
  } else if (target.kind === 'region') {
    bySub(target.region, open, new Set());
  } else if (target.kind === 'tower') {
    /* 2026-12-26 — also a won tower with questions still unknown (won from 75 %): the learner goes there for the rest. */
    if (open(target.tower) || lifeOf(w, state, target.tower).length > 0) push([target.tower], target.tower);
  } else {
    /* He first, then the unconquered towers he stands on (through unconquered ones), nearest first, the deeper first at one distance. */
    const seen = new Set<string>([target.tower]);
    const out: string[] = open(target.tower) ? [target.tower] : [];
    let ring = [target.tower];
    for (let guard = 0; guard < 256 && ring.length > 0; guard += 1) {
      const next: string[] = [];
      for (const id of ring) for (const n of w.model.towers.get(id)?.needs ?? []) {
        if (seen.has(n)) continue;
        seen.add(n);
        if (open(n)) next.push(n);
      }
      next.sort((a, b) => depthOf(w, b) - depthOf(w, a) || (w.model.order.indexOf(a) - w.model.order.indexOf(b)));
      out.push(...next);
      ring = next;
    }
    push(out, target.tower);
  }
  return sectors;
}

/** The learner's groups: every sector in its order, one of more than GROUP_MAX split into equal numbered parts. */
export function groupsOfSectors(sectors: readonly ChallengeSector[]): ChallengeGroup[] {
  const out: ChallengeGroup[] = [];
  sectors.forEach((s, sector) => {
    const parts = split(s.towers, GROUP_MAX);
    parts.forEach((towers, i) => out.push({ key: s.key, towers, part: parts.length > 1 ? i + 1 : 0, parts: parts.length, sector }));
  });
  return out;
}

const fallbackCenter = (target: ChallengeTarget): Gathering => (target.kind === 'region' ? { center: 'region', key: target.region }
  : target.kind === 'repeat' ? { center: target.at === 'tower' ? 'tower' : 'region', key: target.key } : { center: 'tower', key: target.tower });

/** What the run answered wrongly and has not answered right since. */
function stillWrong(cs: Pick<ChallengeState, 'missed' | 'proven'>): Set<string> {
  const out = new Set<string>();
  for (const l of cs.missed.values()) for (const g of l) if (!cs.proven.has(g)) out.add(g);
  return out;
}

/** A guardian still standing with something to ask (not come over). */
const isLive = (cs: Pick<ChallengeState, 'guardians'>, tower: string): boolean => {
  const g = cs.guardians.get(tower);
  return g !== undefined && !g.gaveWay && g.lights.length > 0;
};
/** Every guardian of group `i` came over (or it does not exist). */
export const groupOver = (cs: Pick<ChallengeState, 'groups' | 'guardians'>, i: number): boolean =>
  (cs.groups[i]?.towers ?? []).every((t) => !isLive(cs, t));
/** The next group after `from` (in order, round) with somebody still standing; `from` itself last; −1: none. */
function nextOpen(cs: Pick<ChallengeState, 'groups' | 'guardians'>, from: number): number {
  const n = cs.groups.length;
  for (let k = 1; k <= n; k += 1) { const i = (((from + k) % n) + n) % n; if (!groupOver(cs, i)) return i; }
  return -1;
}
/** The group that asks now (groups mode): the active one, or — when it is over — the next open one. */
function askingGroup(cs: Pick<ChallengeState, 'groups' | 'guardians' | 'active'>): number {
  return groupOver(cs, cs.active) ? nextOpen(cs, cs.active) : cs.active;
}
/** Whether `tower` may ask now: everybody in 'all', only the asking group in 'groups'. */
const inPool = (cs: ChallengeState, tower: string): boolean => cs.mode === 'all' || cs.groupOf.get(tower) === askingGroup(cs);

export function startChallenge(w: ChallengeWorld, state: ModelState, target: ChallengeTarget, now: number, id: string): ChallengeState {
  const sectors = sectorsOf(w, state, target);
  const towers = sectors.flatMap((s) => s.towers);
  /* 2026-12-27 (owner) — a repetition is never split: everybody stands and may ask. */
  const groups: ChallengeGroup[] = target.kind !== 'repeat' ? groupsOfSectors(sectors) : towers.length === 0 ? [] : [{ key: target.key, towers, part: 0, parts: 1, sector: 0 }];
  const groupOf = new Map<string, number>();
  groups.forEach((g, i) => { for (const t of g.towers) groupOf.set(t, i); });
  /* Every guardian stands from the start; one without lights (nothing missing) comes over at once. */
  const guardians = new Map<string, Guardian>();
  const won: string[] = [];
  for (const tower of towers) {
    const lights = lifeIn(w, target, state, tower).map((group) => ({ group, warm: false }));
    guardians.set(tower, { tower, lights, grown: 0, gaveWay: lights.length === 0 });
    if (lights.length === 0) won.push(tower);
  }
  const s0: ChallengeState = {
    id, target, towers, sectors, groups, groupOf, mode: groups.length > 1 ? 'groups' : 'all', active: 0, queued: null, guardians,
    gathering: fallbackCenter(target), prefer: null, after: null, asked: 0, startedAt: now, ms: 0, done: false, base: state, proven: new Set(),
    missed: new Map(), returnTo: [], won, outs: new Map(), skipped: new Set(), lastAt: now, tries: triesAt(w, state, target, towers), wrongs: 0, trail: [], lastTower: null
  };
  const first = groupOver(s0, 0) ? nextOpen(s0, 0) : 0;
  return { ...s0, active: Math.max(0, first), done: towers.every((t) => !isLive(s0, t)) };
}

/**
 * 2026-12-25 — the learner's choice at the start (or later): everybody at once, or in groups beginning with `group` (an open one;
 * else the first open one). Nothing that was answered changes; what waited for the old group (an easier question, those to come back
 * to) is let go, a tapped guardian stays only when he may ask now.
 */
export function chooseMode(cs: ChallengeState, mode: ChallengeMode, group = cs.active): ChallengeState {
  const g = Number.isInteger(group) && group >= 0 && group < cs.groups.length && !groupOver(cs, group) ? group : Math.max(0, nextOpen(cs, group - 1));
  const s: ChallengeState = { ...cs, mode: mode === 'groups' && cs.groups.length > 1 ? 'groups' : 'all', active: g, queued: null };
  return { ...s, after: null, returnTo: [], prefer: s.prefer !== null && inPool(s, s.prefer) ? s.prefer : null };
}

/** The active group becomes `group` now (the screen calls it only when no question is open; `takeQueued`). */
export function switchGroup(cs: ChallengeState, group: number): ChallengeState {
  if (cs.mode !== 'groups' || !Number.isInteger(group) || group < 0 || group >= cs.groups.length || groupOver(cs, group)) return cs.queued === null ? cs : { ...cs, queued: null };
  if (group === askingGroup(cs)) return { ...cs, active: group, queued: null };
  return chooseMode(cs, 'groups', group);
}

/** A switch while a question is open: the group waits in `queued` (the screen shows it as "next"); the same group again: no switch. */
export function queueGroup(cs: ChallengeState, group: number): ChallengeState {
  if (cs.mode !== 'groups' || !Number.isInteger(group) || group < 0 || group >= cs.groups.length || groupOver(cs, group)) return cs;
  if (group === askingGroup(cs)) return cs.queued === null ? cs : { ...cs, queued: null, prefer: cs.prefer !== null && inPool(cs, cs.prefer) ? cs.prefer : null };
  return { ...cs, queued: group };
}

/** The screen goes on (after "Dalej", a moment, the start): a queued group becomes active. */
export const takeQueued = (cs: ChallengeState): ChallengeState => (cs.queued === null ? cs : switchGroup(cs, cs.queued));

/** 2026-12-25 — how many guardians still stand in group `i` (and in the run: `i` absent). */
export const standingIn = (cs: Pick<ChallengeState, 'groups' | 'guardians' | 'towers'>, i?: number): number =>
  (i === undefined ? cs.towers : cs.groups[i]?.towers ?? []).filter((t) => isLive(cs, t)).length;

/* -- Tries (2026-12-25) ------------------------------------------------------------------------------------------------------- */

/** The distinct questions missing at the start across every tower of the run (a group shared by towers, or the same fact, once). */
function triesAt(w: ChallengeWorld, state: ModelState, target: ChallengeTarget, towers: readonly string[]): number {
  return oneEach(w, uniq(towers.flatMap((t) => lifeIn(w, target, state, t)))).length;
}

/** What is left of the learner's tries (never below 0). Nothing asked or counted depends on it — only when the challenge ends. */
export const triesLeft = (cs: Pick<ChallengeState, 'tries' | 'wrongs'>): number => Math.max(0, cs.tries - cs.wrongs);

/** No tries left (and the challenge is not done): the screen ends the challenge calmly, as a retreat. */
export const triesSpent = (cs: Pick<ChallengeState, 'tries' | 'wrongs' | 'done'>): boolean => !cs.done && cs.tries > 0 && cs.wrongs >= cs.tries;

/* -- Who asks next ------------------------------------------------------------------------------------------------------------ */

/** He stands, has lights, and may ask now (everybody in 'all'; the asking group in 'groups'). */
const isActive = (cs: ChallengeState, tower: string): boolean => isLive(cs, tower) && inPool(cs, tower);
/** Who may ask now, in the run's order. */
const activeOf = (cs: ChallengeState): Guardian[] => (cs.done ? [] : cs.towers.filter((t) => isActive(cs, t)).map((t) => cs.guardians.get(t)!));
/** Every guardian still standing (waiting ones too): what an answer reaches. */
const liveOf = (cs: ChallengeState): Guardian[] => (cs.done ? [] : cs.towers.filter((t) => isLive(cs, t)).map((t) => cs.guardians.get(t)!));
/** The run's order as an index (the tie-break), cached per run. */
const ORDER = new WeakMap<readonly string[], ReadonlyMap<string, number>>();
const orderOf = (cs: ChallengeState): ReadonlyMap<string, number> => {
  let m = ORDER.get(cs.towers);
  if (m === undefined) { m = new Map(cs.towers.map((t, i) => [t, i] as const)); ORDER.set(cs.towers, m); }
  return m;
};

/** Per group the standing guardians with a light for it (not warm) — waiting ones too: a right answer puts theirs out as well. */
function litBy(cs: ChallengeState): Map<string, string[]> {
  const out = new Map<string, string[]>();
  for (const g of liveOf(cs)) for (const l of g.lights) if (!l.warm) { const x = out.get(l.group) ?? []; if (!x.includes(g.tower)) x.push(g.tower); out.set(l.group, x); }
  return out;
}

/** How many lights a right answer to `group` asked at `tower` puts out (at every standing guardian). */
function lightsOutOf(w: ChallengeWorld, cs: ChallengeState, lit: ReadonlyMap<string, readonly string[]>, tower: string, group: string): number {
  const hit = new Set<string>();
  for (const g of [group, ...coversList(w, group)]) for (const t of lit.get(g) ?? []) hit.add(`${t}|${g}`);
  const own = cs.guardians.get(tower);
  if (own !== undefined && isLive(cs, tower) && !hit.has(`${tower}|${group}`) && own.lights.some((l) => l.warm)) hit.add(`${tower}|~warm`);
  return hit.size;
}

type Phase = 'prefer' | 'easier' | 'again' | 'best';
/** `repeats`: the question just asked, once more. */
interface Plan { readonly tower: string; readonly group: string; readonly lightsOut: number; readonly phase: Phase; readonly repeats?: boolean }

/** What a guardian may ask: his lights (new before wrongly answered); with only warm lights the wrongly answered, then any of his. */
function candidatesOf(w: ChallengeWorld, cs: ChallengeState, g: Guardian): { group: string; tier: number }[] {
  const missed = new Set(cs.missed.get(g.tower) ?? []);
  const base = uniq(g.lights.filter((l) => !l.warm).map((l) => l.group));
  if (base.length > 0) return base.map((group) => ({ group, tier: missed.has(group) ? 2 : 1 }));
  const again = [...missed].filter((x) => groupsOf(w, g.tower).includes(x));
  if (again.length > 0) return again.map((group) => ({ group, tier: 3 }));
  return groupsOf(w, g.tower).map((group) => ({ group, tier: 4 }));
}

/** The question asked last (or the same fact): not again at once. */
const justAsked = (w: ChallengeWorld, cs: ChallengeState, group: string): boolean => {
  const last = cs.trail[cs.trail.length - 1];
  return last !== undefined && (last === group || same(w, last, group));
};

/**
 * 2026-12-27 (the owner: "if one question is the only question that is false … the remaining dots can be answered by other questions, the less
 * known questions from this group, so that there is every time a change") — what a guardian asks in between when everything he may ask is the
 * question just asked: other questions of his tower, as long as he has a warm light one of them can put out. In a repetition round only
 * questions learnt before (nothing new comes there).
 */
function fillersOf(w: ChallengeWorld, cs: ChallengeState, g: Guardian, open: readonly string[]): string[] {
  if (!g.lights.some((l) => l.warm) || !open.every((x) => justAsked(w, cs, x))) return [];
  const learnt = (x: string): boolean => { const s = cs.base.groups.get(x); return cs.proven.has(x) || s?.answered === true || knownAt(s, cs.base.now); };
  return groupsOf(w, g.tower).filter((x) => !open.includes(x) && !justAsked(w, cs, x) && (cs.target.kind !== 'repeat' || learnt(x)));
}

function bestOf(w: ChallengeWorld, cs: ChallengeState, lit: ReadonlyMap<string, readonly string[]>, gs: readonly Guardian[], phase: Phase): Plan | null {
  let best: { plan: Plan; key: readonly number[] } | null = null;
  const order = orderOf(cs);
  for (const g of gs) {
    const own = groupsOf(w, g.tower);
    const open = candidatesOf(w, cs, g);
    const fillers = fillersOf(w, cs, g, open.map((c) => c.group));
    for (const c of [...open.map((x) => ({ ...x, filler: false })), ...fillers.map((group) => ({ group, tier: 0, filler: true }))]) {
      const out = lightsOutOf(w, cs, lit, g.tower, c.group);
      const repeats = !c.filler && justAsked(w, cs, c.group);
      /* An open question, else one in between, else the same once more; those in between: not asked yet, then the least known. */
      const key = [
        cs.skipped.has(`${g.tower}|${c.group}`) ? 1 : 0, repeats ? 2 : c.filler ? 1 : 0, c.filler ? 0 : -out, -depthOf(w, g.tower), order.get(g.tower) ?? -1, c.tier,
        c.filler ? cs.trail.filter((x) => x === c.group).length : 0, c.filler ? knownessIn(cs.base.groups.get(c.group)?.held, cs.base.now) : 0,
        own.indexOf(c.group), hash(`${cs.id}|${c.group}|${cs.asked}`) % 1000
      ];
      if (best === null || less(key, best.key)) best = { plan: { tower: g.tower, group: c.group, lightsOut: out, phase, repeats }, key };
    }
  }
  return best?.plan ?? null;
}
const less = (a: readonly number[], b: readonly number[]): boolean => { for (let i = 0; i < a.length; i += 1) if (a[i] !== b[i]) return a[i]! < b[i]!; return false; };

/** 0 … 1 from a text, evenly (the round's own chance: the same state always answers the same). */
function chance(s: string): number {
  let h = hash(s);
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b); h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/**
 * 2026-12-27 (owner: "questions come in random order across the guardians: any of them may ask next … avoid the same guardian twice in a row
 * when another still has questions") — who asks next in a repetition round of several guardians: one of those who did not ask last, by
 * chance, the likelier the more questions he still has (so nobody is left over with many at the end). A question set aside (or the one just
 * asked) waits while anybody has another one.
 */
function mixedOf(w: ChallengeWorld, cs: ChallengeState, lit: ReadonlyMap<string, readonly string[]>, act: readonly Guardian[]): Plan | null {
  const all = act.flatMap((g) => { const p = bestOf(w, cs, lit, [g], 'best'); return p === null ? [] : [{ g, p }]; });
  const good = all.filter((x) => x.p.repeats !== true && !cs.skipped.has(`${x.p.tower}|${x.p.group}`));
  const pool = [good.filter((x) => x.g.tower !== cs.lastTower), good, all.filter((x) => x.g.tower !== cs.lastTower), all].find((l) => l.length > 0);
  if (pool === undefined) return null;
  let best = pool[0]!, most = -1;
  for (const x of pool) {
    const at = chance(`${cs.id}|${cs.trail.length}|${x.g.tower}`) ** (1 / Math.max(1, x.g.lights.length));
    if (at > most) { most = at; best = x; }
  }
  return best.p;
}

/** 2026-12-26 (owner: "only guardians of towers never won or fallen help") — whether `tower` was not won when the run began. */
const helps = (cs: ChallengeState, tower: string): boolean => cs.base.towers.get(tower)?.conquered !== true;

/** A tower holding `group`: a standing guardian with its light first (one who may ask now before a waiting one, then the deeper),
 *  else the first tower of the world holding it that is not won. */
function holderOf(w: ChallengeWorld, cs: ChallengeState, lit: ReadonlyMap<string, readonly string[]>, group: string): string | null {
  const l = lit.get(group);
  if (l !== undefined && l.length > 0) return [...l].sort((a, b) => (inPool(cs, a) ? 0 : 1) - (inPool(cs, b) ? 0 : 1) || depthOf(w, b) - depthOf(w, a))[0]!;
  return w.model.groups.get(group)?.towers.find((t) => helps(cs, t)) ?? null;
}

/**
 * After a wrong answer: an easier question — one this question covers (nearest first; with a light at a guardian before one that is
 * merely not known yet), else one from the tower's foundation (nearest distance first; there a light at a guardian before a guest
 * question of a tower outside the run). Never one proven or answered wrongly in this run, never one already known before it, never
 * at a won tower.
 */
function easierOf(w: ChallengeWorld, cs: ChallengeState, lit: ReadonlyMap<string, readonly string[]>, tower: string, group: string): Plan | null {
  const wrongOnce = new Set<string>();
  for (const l of cs.missed.values()) for (const g of l) wrongOnce.add(g);
  const ok = (g: string, t: string) => g !== group && !cs.proven.has(g) && !wrongOnce.has(g) && !cs.skipped.has(`${t}|${g}`);
  const unknown = (g: string) => !knownAt(cs.base.groups.get(g), cs.base.now);
  const plan = (t: string, g: string): Plan => ({ tower: t, group: g, lightsOut: lightsOutOf(w, cs, lit, t, g), phase: 'easier' });
  const covered = coversList(w, group);
  /*
    2026-12-26 (owner: "if tower is already conquered, then there shouldn't be a guardian of another tower that is helping") — in a
    repetition round, and in a run at a tower already conquered before it, nobody of another tower comes: an easier question only from
    this tower's own, lit here; else the same guardian asks again. 2026-12-27 (owner: "when the learner challenges one specific guardian …
    no other guardian joins") — nor in a challenge of one tower: the way down is "in a cascade" (target `foundation`), a region, the world.
  */
  if (cs.target.kind === 'repeat' || cs.target.kind === 'tower' || cs.base.towers.get(tower)?.conquered === true) {
    const own = covered.find((c) => groupsOf(w, tower).includes(c) && (lit.get(c) ?? []).includes(tower) && ok(c, tower));
    return own === undefined ? null : plan(tower, own);
  }
  for (const c of covered) { const t = holderOf(w, cs, lit, c); if (t !== null && (lit.get(c)?.length ?? 0) > 0 && ok(c, t)) return plan(t, c); }
  for (const c of covered) { const t = holderOf(w, cs, lit, c); if (t !== null && unknown(c) && ok(c, t)) return plan(t, c); }
  const seen = new Set<string>([tower]);
  let ring = [tower];
  for (let guard = 0; guard < 256 && ring.length > 0; guard += 1) {
    const next: string[] = [];
    for (const id of ring) for (const n of w.model.towers.get(id)?.needs ?? []) if (!seen.has(n)) { seen.add(n); next.push(n); }
    next.sort((x, y) => depthOf(w, y) - depthOf(w, x) || (x < y ? -1 : 1));
    let bestLit: Plan | null = null;
    for (const t of next) for (const g of groupsOf(w, t)) {
      if (!(lit.get(g) ?? []).includes(t) || !ok(g, t)) continue;
      const p = plan(t, g);
      if (bestLit === null || p.lightsOut > bestLit.lightsOut) bestLit = p;
    }
    if (bestLit !== null) return bestLit;
    for (const t of next) if (helps(cs, t)) for (const g of groupsOf(w, t)) if (unknown(g) && ok(g, t)) return plan(t, g);
    ring = next;
  }
  return null;
}

function planOf(w: ChallengeWorld, cs: ChallengeState): Plan | null {
  const act = activeOf(cs);
  if (act.length === 0) return null;
  const lit = litBy(cs);
  if (cs.prefer !== null) {
    const g = act.find((x) => x.tower === cs.prefer);
    const p = g === undefined ? null : bestOf(w, cs, lit, [g], 'prefer');
    if (p !== null) return p;
  }
  if (cs.target.kind === 'repeat' && act.length > 1) return mixedOf(w, cs, lit, act);
  if (cs.after !== null) {
    const e = easierOf(w, cs, lit, cs.after.tower, cs.after.group);
    if (e !== null) return e;
  }
  for (let i = cs.returnTo.length - 1; i >= 0; i -= 1) {
    const g = act.find((x) => x.tower === cs.returnTo[i]);
    const p = g === undefined ? null : bestOf(w, cs, lit, [g], 'again');
    if (p === null) continue;
    /* The same question at once: somebody else of the round first, if he has another one (he stays in `returnTo`). */
    const other = p.repeats === true && cs.target.kind !== 'repeat' && helps(cs, p.tower) ? bestOf(w, cs, lit, act, 'best') : null;
    return other !== null && other.repeats !== true ? other : p;
  }
  return bestOf(w, cs, lit, act, 'best');
}

/**
 * Who asks next and what: a tapped guardian first; after a wrong answer an easier one (one this question covers, else one from the
 * tower's foundation), then the same guardian again; else the question that puts out the most lights at once (ties: the deeper
 * tower); a guardian whose groups ran out while he has warm lights asks the wrongly answered ones again — never the same question twice
 * in a row while he has another one (`fillersOf`). Null only when done.
 */
export function nextAsk(w: ChallengeWorld, cs: ChallengeState): { readonly tower: string; readonly group: string; readonly lightsOut: number; readonly easier?: string } | null {
  const p = planOf(w, cs);
  /* 2026-12-26 (the owner: "how is it possible that after a wrong question a new guardian came?") — an easier question says after whose
     question it comes (`easier`): the screen tells it, and that he asks again afterwards. */
  return p === null ? null : { tower: p.tower, group: p.group, lightsOut: p.lightsOut, ...(p.phase === 'easier' && cs.after !== null ? { easier: cs.after.tower } : {}) };
}

/**
 * A tapped guardian (still standing) asks next. 2026-12-25 — one of a waiting group (groups mode) brings his group with him: it waits
 * in `queued` (it becomes active when the screen goes on, `takeQueued`), then he asks first.
 */
export function preferGuardian(cs: ChallengeState, tower: string): ChallengeState {
  if (!isLive(cs, tower) || cs.done) return cs;
  if (inPool(cs, tower)) return { ...cs, prefer: tower, ...(cs.queued !== null ? { queued: null } : {}) };
  const g = cs.groupOf.get(tower);
  return g === undefined ? cs : { ...cs, prefer: tower, queued: g };
}

/**
 * 2026-12-26 (owner: a guardian always asks the same question, also after the learner went to others and came back) — may a question
 * he asked before and that was never answered still be asked: he still stands and it was not answered right meanwhile (at another
 * guardian, or by a question covering it) — or it is one of those he may ask now. A guest: as long as it was not answered right.
 */
export function stillAsks(w: ChallengeWorld, cs: ChallengeState, ask: { readonly tower: string; readonly group: string }): boolean {
  const g = cs.guardians.get(ask.tower);
  if (g === undefined) return !cs.proven.has(ask.group);
  if (g.gaveWay) return false;
  const open = candidatesOf(w, cs, g).map((c) => c.group);
  return !cs.proven.has(ask.group) || open.includes(ask.group) || fillersOf(w, cs, g, open).includes(ask.group);
}

/** 2026-12-24 — set a question aside (a skip: nothing counts, nothing changes); it comes again only when nothing else is left. */
export function skipAsk(w: ChallengeWorld, cs: ChallengeState, ask: { readonly tower: string; readonly group: string }): ChallengeState {
  const plan = planOf(w, cs);
  const phase: Phase | null = plan !== null && plan.tower === ask.tower && plan.group === ask.group ? plan.phase : null;
  const skipped = new Set(cs.skipped);
  skipped.add(`${ask.tower}|${ask.group}`);
  const returnTo = cs.returnTo.slice();
  if (phase === 'again') { const i = returnTo.lastIndexOf(ask.tower); if (i >= 0) returnTo.splice(i, 1); }
  return { ...cs, skipped, returnTo, trail: [...cs.trail, ask.group], lastTower: ask.tower, after: phase === 'easier' ? null : cs.after, prefer: cs.prefer === ask.tower ? null : cs.prefer };
}

/* -- Answering ---------------------------------------------------------------------------------------------------------------- */

export interface AnswerEffect {
  readonly right: boolean;
  /** Also at other guardians (shared groups, covers). */
  readonly putOut: readonly { readonly tower: string; readonly group: string }[];
  /** Towers whose guardian gave way now (waiting ones too: what was answered counts at them). */
  readonly gaveWay: readonly string[];
  /** The guardian that grew (wrong answer). */
  readonly grew: string | null;
  /** 2026-12-25 — groups mode: the asking group is over (the queued group, else the next open one asks now; or everything is done). */
  readonly groupDone: boolean;
}

export function answerChallenge(
  w: ChallengeWorld, cs: ChallengeState, ask: { readonly tower: string; readonly group: string }, right: boolean, ms: number, now: number
): { readonly state: ChallengeState; readonly effect: AnswerEffect } {
  if (cs.done) return { state: cs, effect: { right, putOut: [], gaveWay: [], grew: null, groupDone: false } };
  const plan = planOf(w, cs);
  const phase: Phase = plan !== null && plan.tower === ask.tower && plan.group === ask.group ? plan.phase : 'best';
  const guardians = new Map(cs.guardians);
  const proven = new Set(cs.proven);
  const missed = new Map(cs.missed);
  const outs = new Map(cs.outs);
  const putOut: { tower: string; group: string }[] = [];
  /* Everybody standing — a waiting group too: the same question counts wherever it stands. */
  const act = liveOf(cs);
  const asking = cs.mode === 'groups' ? askingGroup(cs) : -1;
  let grew: string | null = null;
  if (right) {
    const targets = new Set([ask.group, ...coversList(w, ask.group)]);
    for (const g of act) {
      let lights = g.lights;
      const gone = lights.filter((l) => !l.warm && targets.has(l.group));
      lights = lights.filter((l) => l.warm || !targets.has(l.group));
      for (const l of gone) putOut.push({ tower: g.tower, group: l.group });
      /* At the asking guardian without such a light: one warm light goes out. */
      if (g.tower === ask.tower && !gone.some((l) => l.group === ask.group || same(w, l.group, ask.group))) {
        let at = lights.findIndex((l) => l.warm && l.group === ask.group);
        if (at < 0) at = lights.findIndex((l) => l.warm);
        if (at >= 0) { putOut.push({ tower: g.tower, group: lights[at]!.group }); lights = lights.filter((_, j) => j !== at); }
      }
      const n = g.lights.length - lights.length;
      if (n > 0) { outs.set(g.tower, (outs.get(g.tower) ?? 0) + n); guardians.set(g.tower, { ...g, lights }); }
    }
    for (const t of targets) proven.add(t);
  } else {
    /* The question stays: its light comes back at every standing guardian holding it; the asking one gets a warm light and grows.
       2026-12-27 — one mistake is one more red dot at him: a light that came back is that dot (a question in between, or asked again). */
    for (const g of act) {
      if (!groupsOf(w, g.tower).includes(ask.group)) continue;
      let lights = g.lights;
      const back = !lights.some((l) => !l.warm && (l.group === ask.group || same(w, l.group, ask.group)));
      if (back) lights = [...lights, { group: ask.group, warm: false }];
      let grown = g.grown;
      if (g.tower === ask.tower) {
        const warm = lights.filter((l) => l.warm).length;
        if (!back && warm < Math.max(1, groupsOf(w, g.tower).length)) lights = [...lights, { group: ask.group, warm: true }];
        grown = Math.min(GROW_MAX, grown + 1);
        grew = g.tower;
      }
      guardians.set(g.tower, { ...g, lights, grown });
    }
    proven.delete(ask.group);
    missed.set(ask.tower, uniq([...(missed.get(ask.tower) ?? []), ask.group]));
  }
  /* Who gave way now. */
  const gaveNow: string[] = [];
  for (const g of act) { const n = guardians.get(g.tower)!; if (n.lights.length === 0 && !n.gaveWay) { guardians.set(g.tower, { ...n, gaveWay: true }); gaveNow.push(g.tower); } }
  /* Who asks next: the easier one is used; the guardian asked again leaves the list; after a wrong answer an easier one, then him. */
  let after = cs.after;
  let returnTo = cs.returnTo.slice();
  if (phase === 'easier') after = null;
  if (phase === 'again') { const i = returnTo.lastIndexOf(ask.tower); if (i >= 0) returnTo.splice(i, 1); }
  if (!right) {
    after = { kind: 'easier', tower: ask.tower, group: ask.group };
    if (phase !== 'again' && isActive({ ...cs, guardians }, ask.tower) && returnTo[returnTo.length - 1] !== ask.tower) returnTo.push(ask.tower);
  }
  returnTo = returnTo.filter((t) => !(guardians.get(t)?.gaveWay ?? true)).slice(-RETURN_MAX);
  const prefer = cs.prefer === ask.tower || (cs.prefer !== null && (guardians.get(cs.prefer)?.gaveWay ?? true)) ? null : cs.prefer;
  let state: ChallengeState = {
    ...cs, guardians, proven, missed, outs, after, returnTo, prefer, asked: cs.asked + 1, wrongs: cs.wrongs + (right ? 0 : 1), trail: [...cs.trail, ask.group], lastTower: ask.tower, ms: cs.ms + Math.max(0, Number.isFinite(ms) ? ms : 0),
    lastAt: Math.max(cs.lastAt, Number.isFinite(now) ? now : cs.lastAt), won: uniq([...cs.won, ...gaveNow])
  };
  const done = state.towers.every((t) => !isLive(state, t));
  /* Groups mode: the asking group is over — the queued group asks now, else the next open one in order (what waited for the old
     group lets go; a tapped guardian stays when he belongs to the new one). */
  const groupDone = asking >= 0 && groupOver(state, asking);
  if (groupDone && !done) {
    const q = state.queued !== null && !groupOver(state, state.queued) ? state.queued : null;
    state = chooseMode({ ...state, queued: null }, 'groups', q ?? nextOpen(state, asking));
  }
  if (done) state = { ...state, done: true, queued: null };
  return { state, effect: { right, putOut, gaveWay: gaveNow, grew, groupDone } };
}

/* -- Retreat and the marks ---------------------------------------------------------------------------------------------------- */

export interface RetreatResult {
  /** Towers whose guardian gave way (they stay the learner's). */
  readonly won: readonly string[];
  /** What was close (at most CLOSE_LINES): "Isaak: Es fehlte nur 1 Frage." */
  readonly close: readonly { readonly tower: string; readonly missing: number }[];
  /** The towers to learn: exactly the ones still missing something (the close ones first). */
  readonly learn: readonly string[];
  /** 2026-12-24 — exactly what was missing: the groups of those towers still lit or answered wrongly (and wrong guest questions). */
  readonly groups: readonly string[];
}

/** Retreat (or the end): what is won stays won, every right answer counts; at most two "close" lines; what to learn. */
export function retreat(w: ChallengeWorld, cs: ChallengeState): RetreatResult {
  /* 2026-12-25 — everybody stood in the arena from the start (a waiting group too). */
  const reached = cs.towers;
  const left = reached.filter((t) => { const g = cs.guardians.get(t); return g !== undefined && !g.gaveWay && g.lights.length > 0; });
  const lightsOf = (t: string) => cs.guardians.get(t)?.lights.length ?? 0;
  const close = left.filter((t) => (cs.outs.get(t) ?? 0) > 0 && lightsOf(t) <= CLOSE_LIGHTS)
    .sort((a, b) => lightsOf(a) - lightsOf(b) || depthOf(w, b) - depthOf(w, a) || reached.indexOf(a) - reached.indexOf(b))
    .slice(0, CLOSE_LINES).map((tower) => ({ tower, missing: lightsOf(tower) }));
  const closeSet = new Set(close.map((c) => c.tower));
  const wrong = stillWrong(cs);
  const guests = [...cs.missed.keys()].filter((t) => !reached.includes(t) && (cs.missed.get(t) ?? []).some((g) => wrong.has(g)));
  const learn = uniq([...close.map((c) => c.tower), ...left.filter((t) => !closeSet.has(t)).sort((a, b) => lightsOf(a) - lightsOf(b) || reached.indexOf(a) - reached.indexOf(b)), ...guests]);
  const groups = uniq(learn.flatMap((t) => [
    ...(cs.guardians.get(t)?.lights ?? []).filter((l) => !l.warm).map((l) => l.group),
    ...(cs.missed.get(t) ?? []).filter((g) => wrong.has(g))
  ]));
  return { won: cs.won.slice(), close, learn, groups };
}

/**
 * Learner values to keep when a guardian gives way (`learner.keepModelValues`): `~gave.<run>.<tower>` = that moment: his tower is
 * won then (`towers.ts` marks). Never taken back; the earliest moment stays.
 */
export function gaveWayWrites(cs: ChallengeState, towers: readonly string[], now: number): Readonly<Record<string, number>> {
  const at = Math.max(1, Math.floor(Math.max(Number.isFinite(now) ? now : 0, cs.lastAt)));
  const out: Record<string, number> = {};
  for (const t of towers) out[gaveKey(cs.id, t)] = at;
  return out;
}

/** 2026-12-27 — no mistake at this tower in the round, and nothing of it unknown (header, `star`). */
function flawlessAt(w: ChallengeWorld, cs: ChallengeState, tower: string): boolean {
  if (cs.guardians.get(tower)?.gaveWay !== true) return false;
  const missed = new Set([...cs.missed.values()].flat());
  return groupsOf(w, tower).every((g) => !missed.has(g) && (cs.proven.has(g) || knownAt(cs.base.groups.get(g), cs.base.now)));
}

/** The runs to store (`learner.keepRun`) for those of `towers` that gave way without a mistake: every question right the first time. */
export function flawlessRuns(w: ChallengeWorld, cs: ChallengeState, towers: readonly string[], now: number, newId: () => string, participants: readonly string[] = []): RunRecord[] {
  const at = Math.max(1, Math.floor(Math.max(Number.isFinite(now) ? now : 0, cs.lastAt)));
  return towers.filter((t) => flawlessAt(w, cs, t)).map((place) => {
    const cards = oneEach(w, groupsOf(w, place)).length;
    return { id: newId(), place, participants, startedAt: Math.min(cs.startedAt, at), finishedAt: at, cards, firstTry: cards, afterCorrection: 0, attempts: cs.outs.get(place) ?? 0 };
  });
}

/**
 * ROUNDS BEFORE THAT DAY stored only their mark (`~gave.<run>.<tower>`) and their answers: the towers whose guardian gave way in a round with
 * no wrong answer to one of the tower's cards. A round whose answers are not here says nothing.
 */
export function flawlessBefore(
  gave: ReadonlyMap<string, ReadonlyMap<string, number>>, answers: Iterable<{ readonly key: string; readonly correctness: number; readonly via?: string }>, cardsOf: (tower: string) => readonly string[] | undefined
): Set<string> {
  const out = new Set<string>();
  if (gave.size === 0) return out;
  const rounds = new Map<string, Set<string>>();
  for (const a of answers) {
    const run = challengeRunOf(a.via);
    if (run === null || !gave.has(run)) continue;
    const wrong = rounds.get(run) ?? new Set<string>();
    if (gradeOf(a.correctness) !== 'correct') wrong.add(a.key);
    rounds.set(run, wrong);
  }
  for (const [run, wrong] of rounds) for (const tower of gave.get(run)!.keys()) {
    const cards = cardsOf(tower);
    if (cards !== undefined && !cards.some((k) => wrong.has(k))) out.add(tower);
  }
  return out;
}
