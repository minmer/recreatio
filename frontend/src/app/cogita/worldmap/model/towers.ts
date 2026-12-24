/**
 * 2026-12-18 — A TOWER FROM FRESH EVIDENCE (world model, spec Part B3). Pure.
 * <code>
 *   per group   e = 0 when its latest counting answer is wrong; else the best of
 *                 direct   1 when the group has fresh evidence that meets the level's attempts rule (a covered record included:
 *                          `evidence.ts` — it is fresh for a shorter time)
 *                 sample   LEGACY: the tower's sample: SAMPLE_STEP × groups with a fresh attack / placement answer given before the
 *                          cut-over (`legacyUntil`, at most SAMPLE_CAP) — the old attack asked one or two questions per tower and
 *                          two right answers held it. 2026-12-24 (guardians order §5): new answers never sample
 *                 derived  LEGACY: DERIVED_WEIGHT × the best legacy share (pieces given before the cut-over, never derived) of a
 *                          tower that DIRECTLY builds on this one (one level only). 2026-12-24: new answers never derive — towers
 *                          won by derivation before keep it while those pieces stay fresh (a review refreshes them, a wrong answer
 *                          ends them); no new tower is won by derivation
 *                 credit   a level reached before the model (placement credit, stored runs — `Credit`): per group the share of
 *                          that level while fresh; it counts even for a group whose wrong answer came BEFORE the credit
 *   share      the mean of e over the tower's groups
 *   level       the existing rules (`wmRuns.ts` RECOMMENDED_LEVELS: level 1 from 75 % any try, level 2 from 90 % with one
 *               correction), applied to the share in order; conquered = the last level (with 0 levels: one rule, knownShare)
 *   validUntil  the first moment a piece of evidence expires and the level drops (levels only fall with time: binary search)
 *   peak        the level with every unvoided piece of evidence counted as fresh — faded = peak > level
 * </code>
 * Under the old rules derived evidence reached 90 % only when a dependant was fully known (a won battle conquered the towers directly
 * below); after a held attack (share 0,9) the towers below reached level 1 (0,81). That still holds for answers before the cut-over.
 */

import { freshAt, type GroupState } from './evidence';

export type Attempts = 'any' | 'one' | 'first';
export interface LevelRuleIn {
  /** 0–100. */
  readonly pct: number;
  readonly attempts: Attempts;
}

/** The recommended rules of every new base (`wmRuns.ts` RECOMMENDED_LEVELS). */
export const DEFAULT_RULES: readonly LevelRuleIn[] = [{ pct: 75, attempts: 'any' }, { pct: 90, attempts: 'one' }];

export const DERIVED_WEIGHT = 0.9;
export const SAMPLE_STEP = 0.45;
export const SAMPLE_CAP = 0.9;
/** Fading (defence) starts at most this long before the level drops … */
export const FADING_SOON = 2 * 86_400_000;
/** … and only in the last quarter of the time the expiring evidence was held (a tower just won is never fading). */
export const FADING_SHARE = 0.25;

export const fitsAttempts = (tries: number, a: Attempts): boolean => a === 'any' || (a === 'one' ? tries <= 2 : tries === 1);

/**
 * A level the learner already reached before the world model (spec A6: nothing done is lost by the switch) — a placement credit
 * (`~placed.<tower>`) or the level of stored runs (`wmRuns.ts` levelOf). `fromWorld.ts` `creditsOf` reads them.
 */
export interface Credit {
  /** When it was given (ms). */
  readonly at: number;
  /** The level it stands for (1 … the world's levels). */
  readonly level: number;
  readonly from: 'placed' | 'run';
}

/**
 * A credit as a tower reads it: evidence for every group at `at`, weighed `share` (just enough for its level under every rule up
 * to it), fresh per group until `until[i]` (like an answer at `at`: the group's due, at least the fresh floor). A later wrong answer
 * of a group voids it for that group; an earlier one does not (the credit came later). Never derived to prerequisites.
 */
export interface TowerCredit {
  readonly at: number;
  readonly share: number;
  readonly until: readonly number[];
}

/** The share a credit of `level` gives: the highest pct of the rules up to that level (all of them pass). */
export function creditShare(rules: readonly LevelRuleIn[], level: number): number {
  const l = Math.max(1, Math.min(rules.length, Math.round(level)));
  let pct = 0;
  for (let i = 0; i < l; i += 1) pct = Math.max(pct, rules[i]!.pct);
  return rules.length === 0 ? 1 : Math.min(1, pct / 100);
}

/** What a tower's computation reads: its own groups, per direct dependant that dependant's groups, and its credits. */
export interface TowerInput {
  readonly groups: readonly GroupState[];
  readonly dependants: readonly (readonly GroupState[])[];
  readonly credits?: readonly TowerCredit[];
}

/** The best credit of group `i` at `t`. */
function creditAt(input: TowerInput, i: number, t: number, always: boolean): number {
  const cs = input.credits;
  if (cs === undefined || cs.length === 0) return 0;
  const g = input.groups[i]!;
  let best = 0;
  for (const c of cs) if (c.share > best && !(g.wrongNow && g.wrongAt > c.at) && (always || (c.until[i] ?? 0) > t)) best = c.share;
  return best;
}

/** The sample of a tower at `t` under one attempts rule. */
function sampleAt(groups: readonly GroupState[], t: number, a: Attempts, always: boolean): number {
  let n = 0;
  for (const g of groups) if (!g.wrongNow && g.sample !== null && (always || g.sample.freshUntil > t) && fitsAttempts(g.sample.tries, a)) n += 1;
  return Math.min(SAMPLE_CAP, SAMPLE_STEP * n);
}

const directAt = (g: GroupState, t: number, a: Attempts, always: boolean): number => (freshAt(g, t, always) && fitsAttempts(g.evidence!.tries, a) ? 1 : 0);

/** The own share of a tower (direct + sample, no derived). Empty: 1. */
export function ownShareAt(groups: readonly GroupState[], t: number, a: Attempts, always = false): number {
  if (groups.length === 0) return 1;
  const s = sampleAt(groups, t, a, always);
  let sum = 0;
  for (const g of groups) if (!g.wrongNow) sum += Math.max(directAt(g, t, a, always), s);
  return sum / groups.length;
}

/** 2026-12-24 — the legacy share of a tower (what derived evidence reads): pieces given before the cut-over only. Empty: 0. */
export function legacyShareAt(groups: readonly GroupState[], t: number, a: Attempts, always = false): number {
  if (groups.length === 0) return 0;
  const s = sampleAt(groups, t, a, always);
  let sum = 0;
  for (const g of groups) {
    if (g.wrongNow) continue;
    const l = g.legacy;
    sum += Math.max(l !== null && (always || l.freshUntil > t) && fitsAttempts(l.tries, a) ? 1 : 0, s);
  }
  return sum / groups.length;
}

/** The derived floor from the direct dependants — legacy pieces only (new answers never derive). */
export function derivedAt(input: TowerInput, t: number, a: Attempts, always = false): number {
  let best = 0;
  for (const d of input.dependants) if (d.length > 0) best = Math.max(best, legacyShareAt(d, t, a, always));
  return DERIVED_WEIGHT * best;
}

export function shareAt(input: TowerInput, t: number, a: Attempts, always = false): number {
  const { groups } = input;
  if (groups.length === 0) return 1;
  const floor = Math.max(sampleAt(groups, t, a, always), derivedAt(input, t, a, always));
  let sum = 0;
  for (let i = 0; i < groups.length; i += 1) {
    const g = groups[i]!;
    const c = creditAt(input, i, t, always);
    sum += g.wrongNow ? c : Math.max(directAt(g, t, a, always), floor, c);
  }
  return sum / groups.length;
}

export function levelAt(input: TowerInput, rules: readonly LevelRuleIn[], t: number, always = false): number {
  if (input.groups.length === 0) return rules.length;
  let level = 0;
  for (const r of rules) {
    if (shareAt(input, t, r.attempts, always) * 100 >= r.pct - 1e-9) level += 1; else break;
  }
  return level;
}

export interface TowerState {
  readonly id: string;
  readonly level: number;
  /** How many levels the world has (conquered = level ≥ levels). */
  readonly levels: number;
  readonly conquered: boolean;
  /** The share now (any attempt), 0–1. */
  readonly share: number;
  /** Direct + sample only, and the derived floor, now (any attempt). */
  readonly own: number;
  readonly derived: number;
  readonly groups: number;
  readonly fresh: number;
  readonly wrong: number;
  /** Any group answered (also on the own path) — "odkryte". */
  readonly met: boolean;
  readonly peak: number;
  readonly faded: boolean;
  /** The level holds until then (`null`: level 0, or nothing that can expire). */
  readonly validUntil: number | null;
  /** When the evidence that expires at `validUntil` was given (the earliest of it; `null` with no validUntil). */
  readonly heldSince: number | null;
}

/** Every piece of evidence read by this tower that expires after `now`: [until, given at]. */
function piecesAfter(input: TowerInput, now: number): [number, number][] {
  const out: [number, number][] = [];
  const add = (gs: readonly GroupState[], own: boolean) => {
    for (const g of gs) {
      if (own && g.evidence !== null && g.freshUntil > now) out.push([g.freshUntil, g.evidence.at]);
      if (!own && g.legacy !== null && g.legacy.freshUntil > now) out.push([g.legacy.freshUntil, g.legacy.at]);
      if (g.sample !== null && g.sample.freshUntil > now) out.push([g.sample.freshUntil, g.sample.at]);
    }
  };
  add(input.groups, true);
  for (const d of input.dependants) add(d, false);
  for (const c of input.credits ?? []) for (const u of c.until) if (u > now) out.push([u, c.at]);
  return out;
}

/** The whole state of a tower at `now`. `met`: also seen elsewhere (`ModelOptions.seen`). */
export function towerStateOf(id: string, input: TowerInput, rules: readonly LevelRuleIn[], now: number, seen = false): TowerState {
  const levels = rules.length;
  const level = levelAt(input, rules, now);
  const peak = Math.max(level, levelAt(input, rules, now, true));
  let validUntil: number | null = null;
  let heldSince: number | null = null;
  if (level > 0 && input.groups.length > 0) {
    const pieces = piecesAfter(input, now);
    const ev = [...new Set(pieces.map((p) => p[0]))].sort((a, b) => a - b);
    /* The level only falls with time: the first event at which it is lower. */
    let lo = 0, hi = ev.length - 1, found = -1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (levelAt(input, rules, ev[mid]!) < level) { found = mid; hi = mid - 1; } else lo = mid + 1;
    }
    validUntil = found < 0 ? null : ev[found]!;
    if (validUntil !== null) for (const [u, at] of pieces) if (u === validUntil && (heldSince === null || at < heldSince)) heldSince = at;
  }
  let fresh = 0, wrong = 0, met = seen;
  for (const g of input.groups) { if (freshAt(g, now)) fresh += 1; if (g.wrongNow) wrong += 1; if (g.answered) met = true; }
  return {
    id, level, levels, conquered: level >= levels, share: shareAt(input, now, 'any'), own: ownShareAt(input.groups, now, 'any'), derived: derivedAt(input, now, 'any'),
    groups: input.groups.length, fresh, wrong, met: met || level > 0 || peak > 0, peak, faded: peak > level, validUntil, heldSince
  };
}

/**
 * FADING — the one rule for the map, the regions' counts and the defence situation: already faded, or its level drops soon AND it
 * was held for a while: less than `soon` left and less than FADING_SHARE of the time since the expiring evidence was given. A tower
 * just won (an attack, a battle: evidence of the last minutes, fresh for a day) is not fading until the last quarter of that day.
 */
export function isFading(t: TowerState, now: number, soon = FADING_SOON): boolean {
  if (t.faded) return true;
  if (t.validUntil === null) return false;
  const left = t.validUntil - now;
  const span = t.heldSince === null ? Infinity : t.validUntil - t.heldSince;
  return left < Math.min(soon, FADING_SHARE * span);
}

/** How many towers of a region are fading now (`isFading`; the map's count). */
export const fadingCount = (towers: Iterable<TowerState | undefined>, now: number, soon = FADING_SOON): number => {
  let n = 0;
  for (const t of towers) if (t !== undefined && t.peak > 0 && isFading(t, now, soon)) n += 1;
  return n;
};

/**
 * A short signature of what a tower gives its prerequisites (derived — legacy pieces only): when it is unchanged, they need no
 * recompute. New answers change it only when they void a legacy piece or move its freshness (a review of an old answer).
 */
export function ownSignature(groups: readonly GroupState[]): string {
  /* A wrong group without evidence only matters while the tower has a sample (which would otherwise count for it). */
  const sampled = groups.some((g) => g.sample !== null);
  return groups.map((g) => `${sampled && g.wrongNow ? 'w' : ''}${g.legacy === null ? '' : `${g.legacy.tries}@${g.legacy.freshUntil}`}${g.sample === null ? '' : `s${g.sample.tries}@${g.sample.freshUntil}`}`).join('|');
}
