/**
 * 2026-12-24 — THE GUARDIANS OF KNOWLEDGE: A CHALLENGE (documentation/world-map/GUARDIANS-ORDER.md §4, §5). Pure: no React, no
 * texts, no clock of its own. Checked in `scripts/app-wm-challenge-check.mjs`. It replaces the attack and the battle (`attack.ts`,
 * deleted).
 * <code>
 *   target     a region (all its guardians, sub-region by sub-region), one tower, or a tower with its foundation (he and every
 *              unconquered tower he stands on, through unconquered ones)
 *   stages     a region of regions goes leaf region by leaf region, depth first in their order, then the towers standing in the
 *              region itself; a stage with more than STAGE_MAX guardians is split into equal parts (in the world's order) — never a
 *              crowd. A foundation splits the same way, the tower first, then its foundation by distance. Won towers have no guardian
 *   life       a guardian's lights = his tower's question groups without fresh evidence that fits the strictest attempts rule
 *              (`lifeOf`; review, laboratory, … answers before are not asked again); groups that cover each other (the same fact)
 *              are one light. At a later stage also without what this run proved, and with what it answered wrongly
 *   right      puts out the light of the question at every guardian of the stage that has it, and of every group it covers
 *              (`covers`, transitive) — at other guardians too. At the asking guardian without such a light: one warm light
 *   wrong      the question stays (its light comes back at every guardian of the stage that holds it), the asking guardian gets one
 *              more, warm light (at most as many warm lights as his tower has groups) and grows a little (GROW_MAX). Then an easier
 *              question: one this question covers, else one from the tower's foundation (nearest first; a tower outside the run may
 *              ask it as a guest), then the same guardian again
 *   order      a tapped guardian (`preferGuardian`) asks next; else after a wrong answer the easier one, then the guardians to come
 *              back to; else the question that puts out the most lights at once — ties: the deeper tower (greater depth), the
 *              world's order (so one guardian at a time, unless a question elsewhere puts out more), at his tower new questions
 *              before ones answered wrongly. A guardian whose groups ran out while he still has warm lights asks the wrongly
 *              answered ones again (then any of his tower's). Set-aside questions (`skipAsk`) come last
 *   end        none of its own: no number of questions, no limit of mistakes, no clock (a late answer is never wrong — `ms` only
 *              sums up the learner's own time). It is done when every guardian of every stage gave way, or the learner retreats
 *   tries      2026-12-25 (owner): the learner's tries = the distinct questions missing at the start (`triesAt`); every wrong
 *              answer takes one (`wrongs`). None left (`triesSpent`): the screen ends the challenge calmly, exactly like a retreat.
 *              It changes nothing of what is asked or what counts
 *   repeat     2026-12-25 (owner: "a repetition should be a contest with the guardians … only the guardians come who have something to
 *              repeat") — target `repeat`: the towers given with the questions due for review there (the map's own rule, wmViews
 *              `dueOf`, mapped to groups by the host); every tower with something due stands, conquered or not; his lights = those
 *              groups only (`lifeIn`). An easier question after a wrong answer comes only from what is lit in the round (never a new
 *              question from the foundation, never a guest). The answers are ordinary review answers (`VIA.repeat`: source `review`),
 *              so nothing is written when he "gives way" — his lights are out: everything due at his tower is repeated
 *   gave way   no light left: his tower is the learner's — `gaveWayWrites` stores `~gave.<run>.<tower>` = that moment, and only then
 *              the run's answers count for that tower (`evidence.ts`: up to that moment). Nothing later in the run undoes it
 *   retreat    what is won stays won; every other guardian is as before (the run's answers are trials: they move the review clock,
 *              people know them, they are no evidence); at most two "close" lines; what to learn: exactly what was missing
 * </code>
 * The machine and the model agree: a tower whose guardian gave way at moment m has every group fresh before the run (and not answered
 * wrongly in it) or answered right in the run with its latest answer up to m right — so the model, counting the run's answers up to m,
 * conquers it. Checked with random answers.
 */

import { freshAt, type GroupState } from './evidence';
import { fitsAttempts, type Attempts, type LevelRuleIn, type TowerState } from './towers';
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

export interface ChallengeState {
  /** The run id; answers are recorded with via = VIA.challenge(id). */
  readonly id: string;
  readonly target: ChallengeTarget;
  /** Towers per stage (≤ STAGE_MAX each). */
  readonly stages: readonly (readonly string[])[];
  readonly stage: number;
  /** The guardians of the CURRENT stage and those that gave way before. */
  readonly guardians: ReadonlyMap<string, Guardian>;
  /** Where the current stage gathers (a region key or a tower id). */
  readonly gathering: Gathering;
  /** A guardian the learner tapped: he asks next. */
  readonly prefer: string | null;
  /** After a wrong answer: the next question is an easier one for this. */
  readonly after: { readonly kind: 'easier'; readonly tower: string; readonly group: string } | null;
  readonly asked: number;
  readonly startedAt: number;
  /** The learner's own answering time (shown at the end; nothing depends on it). */
  readonly ms: number;
  /** Every guardian of every stage gave way. */
  readonly done: boolean;
  /* -- 2026-12-24: beyond the contract (read-only for the screens) -- */
  /** The model at the start: every life is read from it. */
  readonly base: ModelState;
  /** Where each stage gathers. */
  readonly centers: readonly Gathering[];
  /** Groups proven in this run (answered right, or covered) and not answered wrongly since. */
  readonly proven: ReadonlySet<string>;
  /** Per tower the groups answered wrongly at it in this run (also a guest tower outside the run). */
  readonly missed: ReadonlyMap<string, readonly string[]>;
  /** Guardians who ask again after the easier question (the last first). */
  readonly returnTo: readonly string[];
  /** Towers whose guardian gave way, in that order (every stage). */
  readonly won: readonly string[];
  /** Per tower how many of its lights went out in this run. */
  readonly outs: ReadonlyMap<string, number>;
  /** `tower|group` set aside (`skipAsk`): asked last. */
  readonly skipped: ReadonlySet<string>;
  /** The latest moment the machine was told (`answerChallenge` now). */
  readonly lastAt: number;
  /* -- 2026-12-25 (owner, documentation/world-map/ARENA.md): the learner's tries -- */
  /** The learner's tries at the start: the distinct questions (groups, one per fact) missing at every guardian of every stage. */
  readonly tries: number;
  /** Wrong answers in this run (guest questions too): each takes one of the tries. */
  readonly wrongs: number;
}

/** The fixed limit of a guardian's growth. */
export const GROW_MAX = 3;
/** Never more than this many guardians at once. */
export const STAGE_MAX = 12;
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

/** The strictest attempts rule of the world's levels (a group is proven when it fits it). */
export function strictestAttempts(rules: readonly LevelRuleIn[]): Attempts {
  if (rules.some((r) => r.attempts === 'first')) return 'first';
  return rules.some((r) => r.attempts === 'one') ? 'one' : 'any';
}

/** Fresh evidence that fits the strictest attempts rule. */
function provenIn(g: GroupState | undefined, t: number, a: Attempts): boolean {
  return g !== undefined && freshAt(g, t) && g.evidence !== null && fitsAttempts(g.evidence.tries, a);
}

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

/** The life of a tower now: its question groups without fresh evidence (what a challenge would ask). */
export function lifeOf(w: ChallengeWorld, state: ModelState, tower: string): readonly string[] {
  const a = strictestAttempts(w.model.rules);
  return oneEach(w, groupsOf(w, tower).filter((g) => !provenIn(state.groups.get(g), state.now, a)));
}

/** 2026-12-25 — a guardian's life in a run: in a repetition round the groups due at his tower (of his own groups), else `lifeOf`. */
function lifeIn(w: ChallengeWorld, target: ChallengeTarget, state: ModelState, tower: string): readonly string[] {
  if (target.kind !== 'repeat') return lifeOf(w, state, tower);
  const own = groupsOf(w, tower);
  return oneEach(w, uniq((target.due.get(tower) ?? []).filter((g) => own.includes(g))));
}

/** 2026-12-25 — how many questions a repetition round of these due groups asks at least (the same fact once). */
export function repeatCount(w: ChallengeWorld, due: ReadonlyMap<string, readonly string[]>): number {
  return oneEach(w, uniq([...due].flatMap(([t, gs]) => gs.filter((g) => groupsOf(w, t).includes(g))))).length;
}

/**
 * A guardian standing on the map (no challenge): one per tower that is not won — his lights, whether his tower faded, and (2026-12-25,
 * owner: the dots show how many lives are left and how many are taken) `known`: his tower's questions (one per fact) already answered
 * with fresh evidence — the map draws them as light green dots before his light red ones.
 */
export interface StandingGuardian { readonly tower: string; readonly lights: number; readonly faded: boolean; readonly known: number }

/**
 * 2026-12-25 (owner: "normally they are white, but when … I had conquered them, he gets a colour … green, yellow, orange or red, every
 * gradient between, a consequence of how good I know his tower"; "the red ones stay red also during the contest") — A GUARDIAN'S TONE:
 * null = white (his tower was never conquered); 0 … 1 = conquered once, by how well it is known now. Conquered: 0.3 + 0.7 × the share of
 * its holding time still left (`validUntil` against `heldSince`, the same clock as `isFading`): just won 1 (green), half-way 0.65
 * (yellow), near its end 0.3 (orange-red); nothing that expires: 1. Conquered once but passed (`peak` reached every level, `level` no
 * longer): 0.3 × the share of its questions still fresh — red, a little warmer while some of it is still fresh. Pure.
 */
export function guardianTone(t: TowerState | undefined, now: number): number | null {
  if (t === undefined || t.levels <= 0 || t.peak < t.levels) return null;
  const clamp = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);
  if (!t.conquered) return 0.3 * (t.groups > 0 ? clamp(t.fresh / t.groups) : 0);
  if (t.validUntil === null || t.heldSince === null || !(t.validUntil > t.heldSince)) return 1;
  return 0.3 + 0.7 * clamp((t.validUntil - now) / (t.validUntil - t.heldSince));
}

/** The guardians of `towers` outside a challenge (only towers that are not conquered; the map draws them inside a region). */
export function standingGuardians(w: ChallengeWorld, state: ModelState, towers: readonly string[]): StandingGuardian[] {
  const out: StandingGuardian[] = [];
  for (const id of towers) {
    const t = state.towers.get(id);
    if (t === undefined || t.conquered) continue;
    const lights = lifeOf(w, state, id).length;
    if (lights > 0) out.push({ tower: id, lights, faded: t.faded, known: Math.max(0, oneEach(w, groupsOf(w, id)).length - lights) });
  }
  return out;
}

/* -- Stages ------------------------------------------------------------------------------------------------------------------- */

/** Equal parts of at most `max` (30 → 10 + 10 + 10). */
function split<T>(list: readonly T[], max: number): T[][] {
  if (list.length <= max) return list.length === 0 ? [] : [list.slice()];
  const parts = Math.ceil(list.length / max);
  const size = Math.ceil(list.length / parts);
  const out: T[][] = [];
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size));
  return out;
}

function stagesOf(w: ChallengeWorld, state: ModelState, target: ChallengeTarget): { stages: string[][]; centers: Gathering[] } {
  const open = (id: string) => state.towers.get(id)?.conquered === false && groupsOf(w, id).length > 0;
  const stages: string[][] = [];
  const centers: Gathering[] = [];
  const push = (ids: readonly string[], at: Gathering) => { for (const part of split(ids, STAGE_MAX)) { stages.push(part); centers.push(at); } };
  if (target.kind === 'repeat') {
    /* Every tower with something due (conquered or not), in the world's order. */
    const order = w.model.order;
    const ids = [...target.due.keys()].filter((t) => lifeIn(w, target, state, t).length > 0)
      .sort((a, b) => (order.indexOf(a) - order.indexOf(b)) || (a < b ? -1 : a > b ? 1 : 0));
    push(ids, { center: target.at === 'tower' ? 'tower' : 'region', key: target.key });
  } else if (target.kind === 'region') {
    const world = w.model;
    const walk = (key: string, guard: number) => {
      const r = world.regions.get(key);
      if (r === undefined) return;
      const kids = guard < 32 ? r.children.filter((c) => world.regions.has(c)) : [];
      const inKids = new Set<string>();
      for (const c of kids) { walk(c, guard + 1); for (const t of world.regions.get(c)!.towers) inKids.add(t); }
      push(r.towers.filter((t) => !inKids.has(t) && open(t)), { center: 'region', key });
    };
    walk(target.region, 0);
  } else if (target.kind === 'tower') {
    if (open(target.tower)) push([target.tower], { center: 'tower', key: target.tower });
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
    push(out, { center: 'tower', key: target.tower });
  }
  return { stages, centers };
}

const fallbackCenter = (target: ChallengeTarget): Gathering => (target.kind === 'region' ? { center: 'region', key: target.region }
  : target.kind === 'repeat' ? { center: target.at === 'tower' ? 'tower' : 'region', key: target.key } : { center: 'tower', key: target.tower });

/** What the run answered wrongly and has not answered right since. */
function stillWrong(cs: Pick<ChallengeState, 'missed' | 'proven'>): Set<string> {
  const out = new Set<string>();
  for (const l of cs.missed.values()) for (const g of l) if (!cs.proven.has(g)) out.add(g);
  return out;
}

/** Enter stage `from` (or the first later one where somebody still has lights); towers without lights give way at once. */
function enterStage(w: ChallengeWorld, cs: ChallengeState, from: number): { state: ChallengeState; gaveWay: string[] } {
  const guardians = new Map<string, Guardian>();
  for (const [k, g] of cs.guardians) if (g.gaveWay) guardians.set(k, g);
  const wrong = stillWrong(cs);
  const gave: string[] = [];
  let s = from;
  for (; s < cs.stages.length; s += 1) {
    const here = cs.stages[s]!.map((tower): Guardian => {
      const base = lifeIn(w, cs.target, cs.base, tower);
      const again = groupsOf(w, tower).filter((g) => wrong.has(g) && !base.includes(g));
      const lights = oneEach(w, [...base, ...again]).filter((g) => !cs.proven.has(g)).map((group) => ({ group, warm: false }));
      return { tower, lights, grown: 0, gaveWay: lights.length === 0 };
    });
    for (const g of here) { guardians.set(g.tower, g); if (g.gaveWay) gave.push(g.tower); }
    if (here.some((g) => !g.gaveWay)) break;
  }
  const done = s >= cs.stages.length;
  const stage = Math.max(0, Math.min(s, cs.stages.length - 1));
  return {
    state: {
      ...cs, stage, guardians, gathering: cs.centers[stage] ?? fallbackCenter(cs.target), prefer: null, after: null, returnTo: [], done,
      won: uniq([...cs.won, ...gave])
    },
    gaveWay: gave
  };
}

export function startChallenge(w: ChallengeWorld, state: ModelState, target: ChallengeTarget, now: number, id: string): ChallengeState {
  const { stages, centers } = stagesOf(w, state, target);
  const s0: ChallengeState = {
    id, target, stages, stage: 0, guardians: new Map(), gathering: centers[0] ?? fallbackCenter(target), prefer: null, after: null, asked: 0,
    startedAt: now, ms: 0, done: stages.length === 0, base: state, centers, proven: new Set(), missed: new Map(), returnTo: [], won: [],
    outs: new Map(), skipped: new Set(), lastAt: now, tries: triesAt(w, state, target, stages), wrongs: 0
  };
  return stages.length === 0 ? s0 : enterStage(w, s0, 0).state;
}

/* -- Tries (2026-12-25) ------------------------------------------------------------------------------------------------------- */

/** The distinct questions missing at the start across every tower of every stage (a group shared by towers, or the same fact, once). */
function triesAt(w: ChallengeWorld, state: ModelState, target: ChallengeTarget, stages: readonly (readonly string[])[]): number {
  return oneEach(w, uniq(stages.flat().flatMap((t) => lifeIn(w, target, state, t)))).length;
}

/** What is left of the learner's tries (never below 0). Nothing asked or counted depends on it — only when the challenge ends. */
export const triesLeft = (cs: Pick<ChallengeState, 'tries' | 'wrongs'>): number => Math.max(0, cs.tries - cs.wrongs);

/** No tries left (and the challenge is not done): the screen ends the challenge calmly, as a retreat. */
export const triesSpent = (cs: Pick<ChallengeState, 'tries' | 'wrongs' | 'done'>): boolean => !cs.done && cs.tries > 0 && cs.wrongs >= cs.tries;

/* -- Who asks next ------------------------------------------------------------------------------------------------------------ */

const isActive = (cs: ChallengeState, tower: string): boolean => {
  const g = cs.guardians.get(tower);
  return g !== undefined && !g.gaveWay && g.lights.length > 0 && (cs.stages[cs.stage] ?? []).includes(tower);
};
const activeOf = (cs: ChallengeState): Guardian[] => (cs.done ? [] : (cs.stages[cs.stage] ?? []).filter((t) => isActive(cs, t)).map((t) => cs.guardians.get(t)!));

/** Per group the active guardians with a light for it (not warm). */
function litBy(cs: ChallengeState): Map<string, string[]> {
  const out = new Map<string, string[]>();
  for (const g of activeOf(cs)) for (const l of g.lights) if (!l.warm) { const x = out.get(l.group) ?? []; if (!x.includes(g.tower)) x.push(g.tower); out.set(l.group, x); }
  return out;
}

/** How many lights a right answer to `group` asked at `tower` puts out (at every guardian of the stage). */
function lightsOutOf(w: ChallengeWorld, cs: ChallengeState, lit: ReadonlyMap<string, readonly string[]>, tower: string, group: string): number {
  const hit = new Set<string>();
  for (const g of [group, ...coversList(w, group)]) for (const t of lit.get(g) ?? []) hit.add(`${t}|${g}`);
  const own = cs.guardians.get(tower);
  if (own !== undefined && isActive(cs, tower) && !hit.has(`${tower}|${group}`) && own.lights.some((l) => l.warm)) hit.add(`${tower}|~warm`);
  return hit.size;
}

type Phase = 'prefer' | 'easier' | 'again' | 'best';
interface Plan { readonly tower: string; readonly group: string; readonly lightsOut: number; readonly phase: Phase }

/** What a guardian may ask: his lights (new before wrongly answered); with only warm lights the wrongly answered, then any of his. */
function candidatesOf(w: ChallengeWorld, cs: ChallengeState, g: Guardian): { group: string; tier: number }[] {
  const missed = new Set(cs.missed.get(g.tower) ?? []);
  const base = uniq(g.lights.filter((l) => !l.warm).map((l) => l.group));
  if (base.length > 0) return base.map((group) => ({ group, tier: missed.has(group) ? 2 : 1 }));
  const again = [...missed].filter((x) => groupsOf(w, g.tower).includes(x));
  if (again.length > 0) return again.map((group) => ({ group, tier: 3 }));
  return groupsOf(w, g.tower).map((group) => ({ group, tier: 4 }));
}

function bestOf(w: ChallengeWorld, cs: ChallengeState, lit: ReadonlyMap<string, readonly string[]>, gs: readonly Guardian[], phase: Phase): Plan | null {
  let best: { plan: Plan; key: readonly number[] } | null = null;
  const stage = cs.stages[cs.stage] ?? [];
  for (const g of gs) {
    const own = groupsOf(w, g.tower);
    for (const c of candidatesOf(w, cs, g)) {
      const out = lightsOutOf(w, cs, lit, g.tower, c.group);
      const key = [cs.skipped.has(`${g.tower}|${c.group}`) ? 1 : 0, -out, -depthOf(w, g.tower), stage.indexOf(g.tower), c.tier, own.indexOf(c.group), hash(`${cs.id}|${c.group}|${cs.asked}`) % 1000];
      if (best === null || less(key, best.key)) best = { plan: { tower: g.tower, group: c.group, lightsOut: out, phase }, key };
    }
  }
  return best?.plan ?? null;
}
const less = (a: readonly number[], b: readonly number[]): boolean => { for (let i = 0; i < a.length; i += 1) if (a[i] !== b[i]) return a[i]! < b[i]!; return false; };

/** A tower holding `group`: an active guardian with its light first, else the first tower of the world holding it. */
function holderOf(w: ChallengeWorld, lit: ReadonlyMap<string, readonly string[]>, group: string): string | null {
  const l = lit.get(group);
  if (l !== undefined && l.length > 0) return [...l].sort((a, b) => depthOf(w, b) - depthOf(w, a))[0]!;
  return w.model.groups.get(group)?.towers[0] ?? null;
}

/**
 * After a wrong answer: an easier question — one this question covers (nearest first; with a light at a guardian before one that is
 * merely not known yet), else one from the tower's foundation (nearest distance first; there a light at a guardian before a guest
 * question of a tower outside the run). Never one proven or answered wrongly in this run, never one already fresh before it.
 */
function easierOf(w: ChallengeWorld, cs: ChallengeState, lit: ReadonlyMap<string, readonly string[]>, tower: string, group: string): Plan | null {
  const wrongOnce = new Set<string>();
  for (const l of cs.missed.values()) for (const g of l) wrongOnce.add(g);
  const a = strictestAttempts(w.model.rules);
  const ok = (g: string, t: string) => g !== group && !cs.proven.has(g) && !wrongOnce.has(g) && !cs.skipped.has(`${t}|${g}`);
  const unknown = (g: string) => !provenIn(cs.base.groups.get(g), cs.base.now, a);
  const plan = (t: string, g: string): Plan => ({ tower: t, group: g, lightsOut: lightsOutOf(w, cs, lit, t, g), phase: 'easier' });
  /* 2026-12-25 — a repetition asks only what is due: an easier question only among the lit ones (no new question, no guest). */
  const repeat = cs.target.kind === 'repeat';
  const covered = coversList(w, group);
  for (const c of covered) { const t = holderOf(w, lit, c); if (t !== null && (lit.get(c)?.length ?? 0) > 0 && ok(c, t)) return plan(t, c); }
  if (!repeat) for (const c of covered) { const t = holderOf(w, lit, c); if (t !== null && unknown(c) && ok(c, t)) return plan(t, c); }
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
    if (!repeat) for (const t of next) for (const g of groupsOf(w, t)) if (unknown(g) && ok(g, t)) return plan(t, g);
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
  if (cs.after !== null) {
    const e = easierOf(w, cs, lit, cs.after.tower, cs.after.group);
    if (e !== null) return e;
  }
  for (let i = cs.returnTo.length - 1; i >= 0; i -= 1) {
    const g = act.find((x) => x.tower === cs.returnTo[i]);
    const p = g === undefined ? null : bestOf(w, cs, lit, [g], 'again');
    if (p !== null) return p;
  }
  return bestOf(w, cs, lit, act, 'best');
}

/**
 * Who asks next and what: a tapped guardian first; after a wrong answer an easier one (one this question covers, else one from the
 * tower's foundation), then the same guardian again; else the question that puts out the most lights at once (ties: the deeper
 * tower); a guardian whose groups ran out while he has warm lights asks the wrongly answered ones again. Null only when done.
 */
export function nextAsk(w: ChallengeWorld, cs: ChallengeState): { readonly tower: string; readonly group: string; readonly lightsOut: number } | null {
  const p = planOf(w, cs);
  return p === null ? null : { tower: p.tower, group: p.group, lightsOut: p.lightsOut };
}

/** A tapped guardian (of the current stage, still standing) asks next. */
export function preferGuardian(cs: ChallengeState, tower: string): ChallengeState {
  return isActive(cs, tower) ? { ...cs, prefer: tower } : cs;
}

/** 2026-12-24 — set a question aside (a skip: nothing counts, nothing changes); it comes again only when nothing else is left. */
export function skipAsk(w: ChallengeWorld, cs: ChallengeState, ask: { readonly tower: string; readonly group: string }): ChallengeState {
  const plan = planOf(w, cs);
  const phase: Phase | null = plan !== null && plan.tower === ask.tower && plan.group === ask.group ? plan.phase : null;
  const skipped = new Set(cs.skipped);
  skipped.add(`${ask.tower}|${ask.group}`);
  const returnTo = cs.returnTo.slice();
  if (phase === 'again') { const i = returnTo.lastIndexOf(ask.tower); if (i >= 0) returnTo.splice(i, 1); }
  return { ...cs, skipped, returnTo, after: phase === 'easier' ? null : cs.after, prefer: cs.prefer === ask.tower ? null : cs.prefer };
}

/* -- Answering ---------------------------------------------------------------------------------------------------------------- */

export interface AnswerEffect {
  readonly right: boolean;
  /** Also at other guardians (shared groups, covers). */
  readonly putOut: readonly { readonly tower: string; readonly group: string }[];
  /** Towers whose guardian gave way now (also those of a next stage that had nothing left). */
  readonly gaveWay: readonly string[];
  /** The guardian that grew (wrong answer). */
  readonly grew: string | null;
  /** The current stage is over (the next sub-region gathers, or everything is done). */
  readonly stageDone: boolean;
}

export function answerChallenge(
  w: ChallengeWorld, cs: ChallengeState, ask: { readonly tower: string; readonly group: string }, right: boolean, ms: number, now: number
): { readonly state: ChallengeState; readonly effect: AnswerEffect } {
  if (cs.done) return { state: cs, effect: { right, putOut: [], gaveWay: [], grew: null, stageDone: false } };
  const plan = planOf(w, cs);
  const phase: Phase = plan !== null && plan.tower === ask.tower && plan.group === ask.group ? plan.phase : 'best';
  const guardians = new Map(cs.guardians);
  const proven = new Set(cs.proven);
  const missed = new Map(cs.missed);
  const outs = new Map(cs.outs);
  const putOut: { tower: string; group: string }[] = [];
  const act = activeOf(cs);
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
    /* The question stays: its light comes back at every guardian of the stage holding it; the asking one gets a warm light and grows. */
    for (const g of act) {
      if (!groupsOf(w, g.tower).includes(ask.group)) continue;
      let lights = g.lights;
      if (!lights.some((l) => !l.warm && (l.group === ask.group || same(w, l.group, ask.group)))) lights = [...lights, { group: ask.group, warm: false }];
      let grown = g.grown;
      if (g.tower === ask.tower) {
        const warm = lights.filter((l) => l.warm).length;
        if (warm < Math.max(1, groupsOf(w, g.tower).length)) lights = [...lights, { group: ask.group, warm: true }];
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
  returnTo = returnTo.filter((t) => !(guardians.get(t)?.gaveWay ?? true)).slice(-STAGE_MAX);
  const prefer = cs.prefer === ask.tower || (cs.prefer !== null && (guardians.get(cs.prefer)?.gaveWay ?? true)) ? null : cs.prefer;
  let state: ChallengeState = {
    ...cs, guardians, proven, missed, outs, after, returnTo, prefer, asked: cs.asked + 1, wrongs: cs.wrongs + (right ? 0 : 1), ms: cs.ms + Math.max(0, Number.isFinite(ms) ? ms : 0),
    lastAt: Math.max(cs.lastAt, Number.isFinite(now) ? now : cs.lastAt), won: uniq([...cs.won, ...gaveNow])
  };
  const stageDone = (state.stages[state.stage] ?? []).every((t) => state.guardians.get(t)?.gaveWay === true);
  let gaveWay = gaveNow;
  if (stageDone) {
    const e = enterStage(w, state, state.stage + 1);
    state = e.state;
    gaveWay = [...gaveNow, ...e.gaveWay];
  }
  return { state, effect: { right, putOut, gaveWay, grew, stageDone } };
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

/** Retreat (or the end): what is won stays won; the others are as before; at most two "close" lines; what to learn. */
export function retreat(w: ChallengeWorld, cs: ChallengeState): RetreatResult {
  const reached = cs.stages.slice(0, cs.stage + 1).flat();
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
 * Learner values to keep when a guardian gives way (`learner.keepModelValues`): `~gave.<run>.<tower>` = that moment — the only
 * thing that lets this run's answers count for that tower (up to that moment). Never taken back; the earliest moment stays.
 */
export function gaveWayWrites(cs: ChallengeState, towers: readonly string[], now: number): Readonly<Record<string, number>> {
  const at = Math.max(1, Math.floor(Math.max(Number.isFinite(now) ? now : 0, cs.lastAt)));
  const out: Record<string, number> = {};
  for (const t of towers) out[gaveKey(cs.id, t)] = at;
  return out;
}
