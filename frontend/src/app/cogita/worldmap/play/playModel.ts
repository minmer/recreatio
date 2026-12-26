/**
 * 2026-12-18 — THE PLAY SIDE OF THE WORLD MODEL (spec Part B2–B5, B8): pure functions and one small class between the engine
 * (`../model/`) and the components in this folder. No React, no texts. Checked in `scripts/app-world-play-check.mjs`.
 * <code>
 *   learnerOptions  2026-12-26 — what of a learner the model reads besides the answers: his spacing, the day of the change, his credits and
 *                   stored runs, the marks of the arena. The one place for the map and for everybody who asks without the map
 *   ModelKeeper     keeps the learner's ModelState current: build once from all answers, then apply only the answers that are new
 *                   (`sync`), then `advance` (knowness sinks, warnings, falls). A removed answer → one rebuild
 *   readRegions     per region at every level: rank (shown, with wobble), the three-part share (nieodkryte / odkryte / opanowane),
 *                   attackable, fading (towers that warn), fortress — and the learner values `rankStep` wants stored (`write`). (2026-12-24: the
 *                   self-rating is gone with the attack — the guardians order drops it)
 *   fortressStates  the fortress views of the labs and the state of the region each belongs to (the lowest region holding all
 *                   its towers)
 *   labRegionStates 2026-12-23 — the same regions from the laboratories' stages: 'solved' when all of a region stand finished (C.8)
 *   groupCards      group → its cards (variants), for the questions of a challenge or a talk
 * </code>
 */

import type { Card } from '../../cardBasics';
import type { Spacing } from '../../knowness';
import { unitOf } from '../../variants';
import {
  advance, applyAnswers, applyGave, applyOuter, applyProven, COUNTING, attackableIn, buildModel, creditsOf, fadingIn, fortressOf, gaveOf, gaveSignature, rankName, rankStep, readRank, readStoredRank, rulesSinceOf, sinceWithProofs,
  ROOT, type AnswerIn, type FortressIn, type FortressState, type FortressView, type Gave, type ModelOptions, type ModelState, type ModelWorld, type OuterLook, type Proven,
  type Rank, type RankReading, type RankSettings, type RankView
} from '../model';
import { LAB_STAGES } from '../model/labStage';
import type { LevelRule, RunRecord } from '../wmRuns';

/* -- What of a learner the model reads ------------------------------------------------------------------------------------------- */

/** The level setting in force (`wmRuns.ts` EffectiveWorld fits): what a credit and a stored run stand for. */
export interface LevelSetting { readonly levels: number; readonly rules: readonly LevelRule[]; readonly openAt: number | null }

export interface LearnerOptionsIn {
  readonly values: Readonly<Record<string, number>> | undefined;
  readonly runs?: Iterable<RunRecord>;
  readonly spacing?: Spacing;
  readonly setting: LevelSetting;
  /** When the learner's world was opened now: his day of the change until it is stored (`MEASURE_SINCE_KEY`). */
  readonly opened: number;
  /** 2026-12-26 — what other worlds prove here, and the learner's own answers: only for his day of the change (`fromWorld.ts` sinceWithProofs). */
  readonly proven?: Proven;
  readonly answers?: ReadonlyMap<string, { readonly at: number }>;
}

/**
 * 2026-12-26 — WHAT OTHER WORLDS SAY ABOUT THIS LEARNER HERE (`worlds/beside.ts` collects it and keeps it at the learner, `Learner.beside`):
 * the map and everybody who asks without the map read it from there. Absent: nothing is known of other worlds, and nothing holds anybody up.
 */
export interface Beside { readonly proven?: Proven; readonly outer?: OuterLook; /** They were all asked once. */ readonly ready?: boolean }

export function learnerOptions(i: LearnerOptionsIn): Pick<ModelOptions, 'since' | 'guardians' | 'credits' | 'gave' | 'spacing' | 'byCards'> {
  const values = i.values ?? {};
  const day = rulesSinceOf(values, i.opened);
  const credits = creditsOf({ values, ...(i.runs === undefined ? {} : { runs: i.runs }), effective: i.setting });
  const since = sinceWithProofs(day.since, i.proven, i.answers?.values() ?? [], credits);
  return {
    since, guardians: Math.min(day.guardians, since), gave: gaveOf(values), credits,
    ...(i.setting.levels > 0 ? {} : { byCards: true }), ...(i.spacing === undefined ? {} : { spacing: i.spacing })
  };
}

/* -- Keeping the state current -------------------------------------------------------------------------------------------------- */

/** What of a stored answer the model reads (`AnswerRecord` fits). */
export interface AnswerLike { readonly key: string; readonly at: number; readonly correctness: number; readonly via?: string; readonly ms?: number }

const asIn = (a: AnswerLike): AnswerIn => ({ key: a.key, at: a.at, correctness: a.correctness, ...(a.via === undefined ? {} : { via: a.via }), ...(a.ms === undefined ? {} : { ms: a.ms }) });

/** More new answers than this at once (a sync after a long absence): one rebuild is cheaper than applying them. */
export const REBUILD_AT = 400;

export class ModelKeeper {
  private st: ModelState | null = null;
  private readonly seen = new Set<string>();
  /** How many full builds and incremental applications happened (for the check). */
  builds = 0;
  applied = 0;
  /** How many applied answers have a counting source (not own path, vote or ignored): what the streak counts. */
  counted = 0;

  constructor(readonly world: ModelWorld, private readonly options: ModelOptions = {}) {}

  get state(): ModelState | null { return this.st; }

  /**
   * Bring the state up to the learner's answers (by id) and to `now`. Cheap when nothing is new. `gave`: the marks of challenge runs
   * (`gaveOf(values)`); a change recomputes only the towers it names (`applyGave`). `beside` (2026-12-26): what other worlds say.
   */
  sync(answers: ReadonlyMap<string, AnswerLike>, now: number, gave?: Gave, beside?: Beside): ModelState {
    const { proven, outer } = beside ?? {};
    const fresh: AnswerLike[] = [];
    const ids: string[] = [];
    if (this.st !== null && answers.size >= this.seen.size) {
      for (const [id, a] of answers) if (!this.seen.has(id)) { fresh.push(a); ids.push(id); }
    }
    const removed = this.st !== null && answers.size < this.seen.size;
    if (this.st === null || removed || fresh.length > REBUILD_AT) {
      this.seen.clear();
      for (const id of answers.keys()) this.seen.add(id);
      this.st = buildModel(this.world, [...answers.values()].map(asIn), now, {
        ...this.options, ...(gave === undefined ? {} : { gave }), ...(proven === undefined ? {} : { proven }), ...(outer === undefined ? {} : { outer })
      });
      this.builds += 1;
      return this.st;
    }
    if (gave !== undefined && gaveSignature(gave) !== gaveSignature(this.st.options.gave)) this.st = applyGave(this.world, this.st, gave, Math.max(now, this.st.now));
    if (proven !== this.st.options.proven) this.st = applyProven(this.world, this.st, proven, Math.max(now, this.st.now));
    this.st = applyOuter(this.st, outer);
    if (fresh.length > 0) {
      for (const id of ids) this.seen.add(id);
      this.st = applyAnswers(this.world, this.st, fresh.map(asIn), Math.max(now, this.st.now));
      this.applied += fresh.length;
      for (const a of fresh) {
        const g = this.world.cardGroup.get(a.key);
        const c = g === undefined ? undefined : this.st.answers.get(g)?.find((x) => x.at === a.at && x.via === (a.via ?? ''));
        if (c !== undefined && COUNTING.has(c.source)) this.counted += 1;
      }
    }
    if (now > this.st.now) this.st = advance(this.world, this.st, now);
    return this.st;
  }
}

/* -- Fortresses ------------------------------------------------------------------------------------------------------------------ */

/** The lowest region that holds every tower the lab needs (ROOT without towers). */
export function fortressRegion(world: ModelWorld, lab: FortressIn): string {
  const paths = [...new Set(lab.needs)].filter((t) => world.towers.has(t)).map((t) => world.towers.get(t)!.path);
  if (paths.length === 0) return ROOT;
  let at = ROOT;
  for (let i = 0; i < paths[0]!.length; i += 1) {
    const k = paths[0]![i]!;
    if (paths.every((p) => p[i] === k)) at = k; else break;
  }
  return at;
}

export interface FortressStates {
  readonly views: readonly FortressView[];
  /** A region with fortresses: 'solved' when all of them are, else 'open'. Others are absent ('none'). */
  readonly byRegion: ReadonlyMap<string, FortressState>;
}

export function fortressStates(world: ModelWorld, state: ModelState, labs: readonly FortressIn[]): FortressStates {
  const views = labs.map((lab) => fortressOf(world, state, lab));
  const byRegion = new Map<string, FortressState>();
  labs.forEach((lab, i) => {
    const k = fortressRegion(world, lab);
    const was = byRegion.get(k);
    byRegion.set(k, views[i]!.solved && was !== 'open' ? 'solved' : 'open');
  });
  return { views, byRegion };
}

/** 2026-12-23 (order C.8) — a laboratory as the ranks read it: the towers it needs and the stage it stands at (kept: never lower). */
export interface LabRegionIn {
  readonly id: string;
  readonly needs: readonly string[];
  readonly stage: number;
}

/**
 * 2026-12-23 (order C.8: "the rank Meister still asks that the laboratories of the region are finished") — the state of every region
 * that has laboratories, for `readRank`: 'solved' when each of them stands finished (stage 10), else 'open'; a region without one is
 * absent ('none': Meister needs none there). A laboratory belongs to the lowest region holding every tower it needs, as a fortress
 * did. The stage never falls back, so a finished laboratory never takes Meister away again.
 */
export function labRegionStates(world: ModelWorld, labs: readonly LabRegionIn[]): ReadonlyMap<string, FortressState> {
  const byRegion = new Map<string, FortressState>();
  for (const lab of labs) {
    const k = fortressRegion(world, { id: lab.id, needs: lab.needs, tasks: [] });
    byRegion.set(k, lab.stage >= LAB_STAGES && byRegion.get(k) !== 'open' ? 'solved' : 'open');
  }
  return byRegion;
}

/* -- Regions --------------------------------------------------------------------------------------------------------------------- */

export interface RegionReading {
  readonly key: string;
  /** The rank shown (the held one while it wobbles). */
  readonly rank: Rank;
  readonly computed: Rank;
  readonly wobbling: boolean;
  readonly dropsAt: number | null;
  /** The world's own name of the shown rank in the current language; null: the default (`rankNameKey(rank)`). */
  readonly rankName: string | null;
  /** conquered / effort (0–1). */
  readonly share: number;
  /** The three parts of the effort, summing to 1 (an empty region: all "nieodkryte"). */
  readonly parts: { readonly never: number; readonly met: number; readonly conquered: number };
  readonly towers: number;
  readonly conqueredTowers: number;
  readonly attackable: number;
  /** How many towers warn (won, and they will fall when nothing is repeated). */
  readonly fading: number;
  readonly fortress: FortressState;
  /** For `trainingOf` and the rank details. */
  readonly detail: RankReading;
  readonly view: RankView;
}

export interface ReadInput {
  readonly world: ModelWorld;
  readonly state: ModelState;
  readonly ranks: RankSettings;
  readonly values: Readonly<Record<string, number>> | undefined;
  readonly now: number;
  readonly lang: string;
  readonly fortress?: ReadonlyMap<string, FortressState>;
}

export function readRegion(i: ReadInput, key: string): RegionReading | null {
  const rs = i.state.regions.get(key);
  if (rs === undefined) return null;
  const fortress = i.fortress?.get(key) ?? 'none';
  const detail = readRank(i.world, i.state, key, i.ranks, fortress);
  const view = rankStep(key, detail.rank, readStoredRank(i.values, key), i.now, i.ranks.graceDays);
  const e = rs.effort;
  const parts = e > 0 ? { never: rs.never / e, met: rs.met / e, conquered: rs.conquered / e } : { never: 1, met: 0, conquered: 0 };
  return {
    key, rank: view.rank, computed: view.computed, wobbling: view.wobbling, dropsAt: view.dropsAt, rankName: rankName(i.ranks.names, view.rank, i.lang),
    share: rs.share, parts, towers: rs.towers, conqueredTowers: rs.conqueredTowers, attackable: attackableIn(i.world, i.state, key).length,
    fading: fadingIn(i.world, i.state, key).length, fortress, detail, view
  };
}

export function readRegions(i: ReadInput): Map<string, RegionReading> {
  const out = new Map<string, RegionReading>();
  for (const key of i.world.regions.keys()) { const r = readRegion(i, key); if (r !== null) out.set(key, r); }
  return out;
}

/** All learner values the readings want stored now (rank held / wobble start), merged; null: nothing. */
export function writesOf(regions: ReadonlyMap<string, RegionReading>): Record<string, number> | null {
  const out: Record<string, number> = {};
  for (const r of regions.values()) if (r.view.write !== null) Object.assign(out, r.view.write);
  return Object.keys(out).length === 0 ? null : out;
}

/* -- Cards of a group ------------------------------------------------------------------------------------------------------------ */

/** Group → its cards (the variants of one question group; a card without a group is its own). */
export function groupCards<C extends Pick<Card, 'key' | 'group'>>(cards: readonly C[]): Map<string, C[]> {
  const out = new Map<string, C[]>();
  for (const c of cards) {
    const g = unitOf(c);
    const l = out.get(g) ?? [];
    l.push(c);
    out.set(g, l);
  }
  return out;
}
