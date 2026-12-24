/**
 * 2026-12-18 — `useWorldModel`: THE WORLD MODEL FOR THE MAP HOST. One line in the host:
 * <code>
 *   const model = useWorldModel({ world, lines, cards, map: rgData?.map ?? null, settings: lib.settingsEntry()?.data, lang: L, learner,
 *     byRef: (r) => lib.byImportRef(r.slice(1), 'entity')?.id ?? null, rules: rulesOf(eff), isVote, classOnly, fortresses, stories });
 * </code>
 * Builds the model world once per world load (towers, nested regions, core towers), keeps the learner's state current (`ModelKeeper`:
 * build from all answers, apply only new ones on each learner change, `advance` on a minute tick so fading shows without an
 * answer), reads every region (`readRegions`), and stores what the ranks need (`~rank.<region>`, `.since`) through
 * `learner.keepModelValues` — only once the learner's progress is there (`ready`), never in a render.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import type { Card } from '../../cardBasics';
import { useProgress } from '../../useProgress';
import type { Lines, World } from '../wmTypes';
import type { RgMap } from '../regions/rgBuild';
import {
  buildModelWorld, challengeWorldOf, fadingIn, gaveOf, gaveSignature, lifeOf, personAsks, RULES_SINCE_KEY, standingGuardians, storyTalk, STREAK_N, streakStep,
  modelInputOf, pathsOf, readModelSettings, situationsOf, trainingOf,
  type ChallengeWorld, type FortressIn, type LevelRuleIn, type ModelState, type ModelWorld, type PersonNeeds, type Situation, type StandingGuardian,
  type StoryOffer, type Talk, type Training, type WorldModelSettings
} from '../model';
import { fortressStates, labRegionStates, ModelKeeper, readRegions, writesOf, type AnswerLike, type FortressStates, type LabRegionIn, type RegionReading } from './playModel';

/** What the hook needs of the learner: `Learner` fits (`keepModelValues` is the engine's writer for the `~rank.`/`~streak.`/`~gave.`/… values). */
export interface ModelLearner {
  readonly progress: { readonly answers: ReadonlyMap<string, AnswerLike>; readonly values: Readonly<Record<string, number>>; readonly suspended: ReadonlySet<string> };
  subscribe(listener: () => void): () => void;
  keepModelValues?(changes: Readonly<Record<string, number>>): Promise<void>;
}

export interface WorldModelInput {
  readonly world: World;
  readonly lines: Lines;
  /** 2026-12-24 — with their facts when known (the same fact counts as one: `fromWorld.ts` coversIn). */
  readonly cards: readonly (Pick<Card, 'key' | 'group' | 'time' | 'bound'> & Partial<Pick<Card, 'facts'>>)[];
  /** The map's map (`regionsData.map`); null: the world is one region. */
  readonly map: RgMap | null;
  /** The base's settings document data (`lib.settingsEntry()?.data`). */
  readonly settings: unknown;
  /** The language of the base (for the world's own rank names). */
  readonly lang: string;
  readonly learner: ModelLearner | null;
  /** Resolves a `settings.ranks.core` reference ("@name" or an id) to a tower id. */
  readonly byRef?: (ref: string) => string | null;
  readonly rules?: readonly LevelRuleIn[];
  readonly isVote?: (via: string) => boolean;
  readonly isTask?: (via: string) => boolean;
  readonly classOnly?: (card: string) => boolean;
  readonly seen?: (tower: string) => boolean;
  readonly fortresses?: readonly FortressIn[];
  /**
   * 2026-12-23 (order C.8) — the laboratories with the towers they need and their stage (kept, never lower): Meister asks that a
   * region's laboratories stand finished. When given it is what the ranks read (the fortresses' defenders no longer count).
   */
  readonly labs?: readonly LabRegionIn[];
  readonly stories?: readonly StoryOffer[];
  /** Compute only while true (default true). */
  readonly active?: boolean;
  /** 2026-12-20 — the map is covered (questions, a story): the state stays as it was shown; everything is applied at once when it ends. */
  readonly hold?: boolean;
}

export interface WorldModel {
  /** The model exists and the learner's answers are in (rank writes only then). */
  readonly ready: boolean;
  readonly world: ModelWorld | null;
  readonly state: ModelState | null;
  readonly settings: WorldModelSettings;
  readonly now: number;
  readonly learnerValues: Readonly<Record<string, number>>;
  readonly regions: ReadonlyMap<string, RegionReading>;
  readonly fortresses: FortressStates | null;
  reading(region: string): RegionReading | null;
  training(region: string): Training | null;
  /** Faded or fading towers of a region (what a defence round refreshes). */
  fading(region: string): string[];
  /** At most three, about the parts of `at` (null: the whole world). */
  situations(at: string | null, stories?: readonly StoryOffer[]): Situation[];
  /** The friendly streak (days with a counted answer, rest days do not break it; 0 none). */
  readonly streak: number;
  /** Store learner values (`~gave.`, `~chapter.`, …); never throws. */
  keep(changes: Readonly<Record<string, number>>): Promise<void>;
  /* -- 2026-12-24 (guardians order) ------------------------------------------------------------------------------------------- */
  /** What a challenge needs (`ChallengeRun world`): the model world with its covers. */
  readonly challengeWorld: ChallengeWorld | null;
  /** A tower's life now (the missing question groups, one light each). */
  lifeOf(tower: string): readonly string[];
  /** The guardians standing on `towers` (not won): lights and faded — what the map draws inside a region. */
  standing(towers: readonly string[]): readonly StandingGuardian[];
  /** What a person still asks (`personAsks`). */
  personAsks(needs: PersonNeeds): readonly string[];
  /** The person's mark and what he asks (`storyTalk`): needs null → open to everybody. */
  storyTalk(needs: PersonNeeds | null, begun?: boolean): { readonly talk: Talk; readonly asks: readonly string[] };
}

const EMPTY_VALUES: Readonly<Record<string, number>> = {};
const EMPTY_ANSWERS: ReadonlyMap<string, AnswerLike> = new Map();
const MINUTE = 60_000;

export function useWorldModel(i: WorldModelInput): WorldModel {
  const active = i.active !== false;
  const { learner } = i;
  const hold = i.hold === true;
  /* Every learner change redraws (not while covered). */
  const progress = useProgress(learner, hold || !active);
  const ms = useMemo(() => readModelSettings(i.settings).value, [i.settings]);
  const core = useMemo(() => ms.ranks.core.map((r) => i.byRef?.(r) ?? r), [ms, i.byRef]);
  const suspendedSize = progress?.suspended.size ?? 0;
  const mw = useMemo(() => {
    if (!active) return null;
    const sus = progress?.suspended;
    return buildModelWorld(modelInputOf({
      world: i.world, lines: i.lines, cards: i.cards, map: i.map, core, ...(i.rules === undefined ? {} : { rules: i.rules }),
      ...(sus === undefined || sus.size === 0 ? {} : { suspended: (k: string) => sus.has(k) })
    }));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the world is rebuilt when its inputs change, not with every learner tick
  }, [active, i.world, i.lines, i.cards, i.map, core, i.rules, suspendedSize]);

  /* And once a minute (fading shows without an answer). */
  const [minute, setMinute] = useState(0);
  useEffect(() => {
    if (!active || hold) return undefined;
    const id = window.setInterval(() => { if (document.visibilityState !== 'hidden') setMinute((n) => n + 1); }, MINUTE);
    return () => window.clearInterval(id);
  }, [active, hold]);

  const answers = progress?.answers ?? EMPTY_ANSWERS;
  const values = progress?.values ?? EMPTY_VALUES;
  /*
   * 2026-12-24 (guardians order §5) — the learner's cut-over to the guardian rules: answers before it keep the old sampling and
   * derived evidence (towers won then stay won), answers after never sample or derive. Stored once (`RULES_SINCE_KEY`, the earliest
   * stays); until it is stored, the moment this map first opened.
   */
  const openedAt = useRef(Date.now());
  const storedSince = values[RULES_SINCE_KEY];
  const legacyUntil = typeof storedSince === 'number' && Number.isFinite(storedSince) && storedSince > 0 ? storedSince : openedAt.current;
  const keeper = useMemo(
    () => (mw === null ? null : new ModelKeeper(mw, {
      ...(i.isVote === undefined ? {} : { isVote: i.isVote }), ...(i.isTask === undefined ? {} : { isTask: i.isTask }),
      ...(i.classOnly === undefined ? {} : { classOnly: i.classOnly }), ...(i.seen === undefined ? {} : { seen: i.seen }), legacyUntil
    })),
    [mw, i.isVote, i.isTask, i.classOnly, i.seen, legacyUntil]
  );
  /* 2026-12-24 — the marks of challenge runs (`~gave.<run>.<tower>`): a guardian that gave way lets that run's answers count there. */
  const gaveSig = gaveSignature(gaveOf(values));
  const gave = useMemo(() => gaveOf(values), [gaveSig]); // eslint-disable-line react-hooks/exhaustive-deps -- by content
  const now = useMemo(() => Date.now(), [keeper, progress, minute]); // eslint-disable-line react-hooks/exhaustive-deps -- the clock moves with the ticks
  const state = useMemo(() => (keeper === null ? null : keeper.sync(answers, now, gave)), [keeper, answers, answers.size, now, gave]);

  const fort = useMemo(() => (mw === null || state === null || i.fortresses === undefined ? null : fortressStates(mw, state, i.fortresses)), [mw, state, i.fortresses]);
  /* 2026-12-23 (C.8) — the laboratories' stages, when the host gives them, decide the regions' "laboratories finished" */
  const labsKey = i.labs === undefined ? '' : JSON.stringify(i.labs.map((l) => [l.id, l.stage, l.needs]));
  const labRegions = useMemo(() => (mw === null || i.labs === undefined ? null : labRegionStates(mw, i.labs)), [mw, labsKey]); // eslint-disable-line react-hooks/exhaustive-deps -- by content
  const fortressBy = labRegions ?? fort?.byRegion ?? null;
  const regions = useMemo(
    () => (mw === null || state === null ? new Map<string, RegionReading>() : readRegions({ world: mw, state, ranks: ms.ranks, values, now, lang: i.lang, ...(fortressBy === null ? {} : { fortress: fortressBy }) })),
    [mw, state, ms, values, now, i.lang, fortressBy]
  );

  const ready = mw !== null && state !== null && learner !== null;
  const keep = useCallback(async (changes: Readonly<Record<string, number>>): Promise<void> => {
    if (learner?.keepModelValues === undefined || Object.keys(changes).length === 0) return;
    try { await learner.keepModelValues(changes); } catch { /* the next change tries again */ }
  }, [learner]);

  /* 2026-12-24 — the cut-over is stored once, when the learner's progress is there (never in a render). */
  const sinceWritten = useRef(false);
  useEffect(() => {
    if (!ready || sinceWritten.current || progress === null || (typeof storedSince === 'number' && storedSince > 0)) return;
    sinceWritten.current = true;
    void keep({ [RULES_SINCE_KEY]: Math.floor(openedAt.current) });
  }, [ready, progress, storedSince, keep]);

  /* Store the held rank and the start of a wobble — in an effect, once per distinct change. */
  const wrote = useRef('');
  useEffect(() => {
    if (!ready) return;
    const w = writesOf(regions);
    if (w === null) return;
    const sig = JSON.stringify(w);
    if (sig === wrote.current) return;
    wrote.current = sig;
    void keep(w);
  }, [ready, regions, keep]);

  /* The friendly streak: once per day, when a new answer with a counting source reached the model (not on the first build). */
  const applied = useRef<{ readonly of: ModelKeeper | null; n: number }>({ of: null, n: 0 });
  useEffect(() => {
    if (!ready || keeper === null) return;
    if (applied.current.of !== keeper) applied.current = { of: keeper, n: 0 };
    if (keeper.counted > applied.current.n) {
      applied.current.n = keeper.counted;
      const step = streakStep(values, Date.now(), -new Date().getTimezoneOffset());
      if (step.write !== null) void keep(step.write);
    }
  }, [ready, keeper, state, values, keep]);

  const paths = useMemo(() => (mw === null ? null : pathsOf(mw)), [mw]);
  const cw = useMemo(() => (mw === null ? null : challengeWorldOf(mw)), [mw]);
  return useMemo<WorldModel>(() => ({
    ready, world: mw, state, settings: ms, now, learnerValues: values, regions, fortresses: fort,
    reading: (k) => regions.get(k) ?? null,
    training: (k) => { const r = regions.get(k); return mw === null || state === null || r === undefined || paths === null ? null : trainingOf(mw, state, r.detail, paths); },
    fading: (k) => (mw === null || state === null ? [] : fadingIn(mw, state, k, now)),
    situations: (at, stories) => (mw === null || state === null ? [] : situationsOf({ world: mw, state, at, now, rank: (k) => regions.get(k)?.view ?? null, ...(stories ?? i.stories) === undefined ? {} : { stories: (stories ?? i.stories)! } })),
    streak: values[STREAK_N] ?? 0,
    keep,
    challengeWorld: cw,
    lifeOf: (tower) => (cw === null || state === null ? [] : lifeOf(cw, state, tower)),
    standing: (towers) => (cw === null || state === null ? [] : standingGuardians(cw, state, towers)),
    personAsks: (needs) => (cw === null || state === null ? [] : personAsks(cw, state, needs)),
    storyTalk: (needs, begun) => (cw === null || state === null ? { talk: 'bubble', asks: [] } : storyTalk(cw, state, needs, { begun: begun === true }))
  }), [ready, mw, state, ms, now, values, regions, fort, paths, keep, i.stories, cw]);
}
