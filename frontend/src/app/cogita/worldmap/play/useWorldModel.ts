/**
 * 2026-12-18 — `useWorldModel`: THE WORLD MODEL FOR THE MAP HOST. One line in the host:
 * <code>
 *   const model = useWorldModel({ world, lines, cards, map: rgData?.map ?? null, settings: lib.settingsEntry()?.data, lang: L, learner,
 *     byRef: (r) => lib.byImportRef(r.slice(1), 'entity')?.id ?? null, rules: rulesOf(eff), setting: eff, isVote, classOnly, fortresses, stories });
 * </code>
 * Builds the model world once per world load (towers, nested regions, core towers), keeps the learner's state current (`ModelKeeper`:
 * build from all answers, apply only new ones on each learner change, `advance` on a minute tick so a warning or a fall shows without
 * an answer), reads every region (`readRegions`), and stores what the ranks need (`~rank.<region>`, `.since`) through
 * `learner.keepModelValues` — only once the learner's progress is there (`ready`), never in a render.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { step } from '../../../core/steps';

import type { Card } from '../../cardBasics';
import type { Spacing } from '../../knowness';
import { useProgress } from '../../useProgress';
import { winLevelOf, type RunRecord } from '../wmRuns';
import type { Lines, World } from '../wmTypes';
import type { RgMap } from '../regions/rgBuild';
import {
  buildModelWorld, byItself, challengeWorldOf, DEFAULT_RULES, fadingIn, gaveSignature, guardiansOf, keptMarks, lifeOf, MEASURE_SINCE_KEY, measureDayOf, personAsks, spacingBefore, spacingSign, SPACING_USED_KEY, towerWrites, withMarks, standingGuardians, storyTalk, STREAK_N, streakStep, toStore,
  modelInputOf, pathsOf, readModelSettings, situationsOf, trainingOf,
  type ChallengeWorld, type FortressIn, type LevelRuleIn, type ModelState, type ModelWorld, type PersonNeeds, type Situation, type StandingGuardian,
  type StoryOffer, type Talk, type Training, type WorldModelSettings
} from '../model';
import { fortressStates, labRegionStates, learnerOptions, ModelKeeper, readRegions, writesOf, type AnswerLike, type Beside, type FortressStates, type LabRegionIn, type LevelSetting, type RegionReading } from './playModel';

/** What the hook needs of the learner: `Learner` fits (`keepModelValues` is the engine's writer for the `~rank.`/`~streak.`/`~gave.`/… values). */
export interface ModelLearner {
  readonly progress: { readonly answers: ReadonlyMap<string, AnswerLike>; readonly values: Readonly<Record<string, number>>; readonly suspended: ReadonlySet<string>; readonly runs?: ReadonlyMap<string, RunRecord> };
  /** The learner's own spacing of the reviews (`knowness.ts`): the one measure of the towers, too. */
  readonly spacing?: Spacing;
  /** 2026-12-26 — what other worlds say about them here (`worlds/beside.ts`); who changes it tells the listeners. */
  readonly beside?: Beside | null;
  subscribe(listener: () => void): () => void;
  /** `null` deletes a value (only marks of the host, `model/marks.ts`). */
  keepModelValues?(changes: Readonly<Record<string, number | null>>): Promise<void>;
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
  /** 2026-12-26 — the level setting in force (`EffectiveWorld`): from which level on a tower is won, and what credits and stored runs
   *  stand for. Absent: won from level 1 of `rules`. */
  readonly setting?: LevelSetting;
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
  /** 2026-12-26 — only a part of the world is shown (a class's sub-world, a world loaded in parts): its marks are only added (`marks.ts`). */
  readonly part?: boolean;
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
  /** The towers of a region that warn (they fall when nothing is repeated). */
  fading(region: string): string[];
  /** At most three, about the parts of `at` (null: the whole world). */
  situations(at: string | null, stories?: readonly StoryOffer[]): Situation[];
  /** The friendly streak (days with a counted answer, rest days do not break it; 0 none). */
  readonly streak: number;
  /** 2026-12-26 — won, and also without what other worlds prove here: only that may count for something the class sees (badges). */
  wonHere(tower: string): boolean;
  /** Store learner values (`~gave.`, `~chapter.`, …); never throws. */
  keep(changes: Readonly<Record<string, number | null>>): Promise<void>;
  /* -- 2026-12-24 (guardians order) ------------------------------------------------------------------------------------------- */
  /** What a challenge needs (`ChallengeRun world`): the model world with its covers. */
  readonly challengeWorld: ChallengeWorld | null;
  /** A tower's life now (the missing question groups, one light each). */
  lifeOf(tower: string): readonly string[];
  /** 2026-12-26 — the guardians of `towers`, one at every tower with questions (`challenge.ts` StandingGuardian: phase, dots, tone, warns). */
  guardians(towers: readonly string[]): readonly StandingGuardian[];
  /** Only those of towers that are not won (never, or fallen). */
  standing(towers: readonly string[]): readonly StandingGuardian[];
  /** What a person still asks (`personAsks`). */
  personAsks(needs: PersonNeeds): readonly string[];
  /** The person's mark and what he asks (`storyTalk`): needs null → open to everybody. */
  storyTalk(needs: PersonNeeds | null, begun?: boolean): { readonly talk: Talk; readonly asks: readonly string[]; readonly outer?: readonly string[] };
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
  /* 2026-12-26 — what other worlds say, with the same pause as the progress: covered, the map stays as it was shown. */
  const besideShown = useRef<{ readonly of: ModelLearner | null; readonly says: Beside | undefined }>({ of: null, says: undefined });
  if ((!hold && active) || besideShown.current.of !== learner) besideShown.current = { of: learner, says: learner?.beside ?? undefined };
  const beside = besideShown.current.says;
  const ms = useMemo(() => readModelSettings(i.settings).value, [i.settings]);
  const core = useMemo(() => ms.ranks.core.map((r) => i.byRef?.(r) ?? r), [ms, i.byRef]);
  const suspendedSize = progress?.suspended.size ?? 0;
  const win = i.setting === undefined ? undefined : winLevelOf(i.setting);
  const mw = useMemo(() => {
    if (!active) return null;
    const sus = progress?.suspended;
    return step('model', () => buildModelWorld(modelInputOf({
      world: i.world, lines: i.lines, cards: i.cards, map: i.map, core, ...(i.rules === undefined ? {} : { rules: i.rules }), ...(win === undefined ? {} : { win }),
      ...(sus === undefined || sus.size === 0 ? {} : { suspended: (k: string) => sus.has(k) })
    })));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the world is rebuilt when its inputs change, not with every learner tick
  }, [active, i.world, i.lines, i.cards, i.map, core, i.rules, win, suspendedSize]);

  /* And once a minute (a warning, a fall shows without an answer). */
  const [minute, setMinute] = useState(0);
  useEffect(() => {
    if (!active || hold) return undefined;
    const id = window.setInterval(() => { if (document.visibilityState !== 'hidden') setMinute((n) => n + 1); }, MINUTE);
    return () => window.clearInterval(id);
  }, [active, hold]);

  const answers = progress?.answers ?? EMPTY_ANSWERS;
  const values = progress?.values ?? EMPTY_VALUES;
  /*
   * 2026-12-26 — THE DAY OF THE CHANGE (`MEASURE_SINCE_KEY`): what the old rules had won before it stays won (`model/legacy.ts`), from
   * then on only knowness decides. Stored once (the earliest stays); until it is stored, the moment this map first opened.
   */
  const openedAt = useRef(Date.now());
  const rulesIn = i.rules ?? DEFAULT_RULES;
  const settingSig = JSON.stringify(i.setting === undefined ? [rulesIn.length, rulesIn, 1] : [i.setting.levels, i.setting.rules, i.setting.openAt]);
  const spacing = learner?.spacing;
  const own = useMemo(() => {
    const [levels, rules, openAt] = JSON.parse(settingSig) as [LevelSetting['levels'], LevelSetting['rules'], LevelSetting['openAt']];
    return learnerOptions({
      values, opened: openedAt.current, setting: { levels, rules, openAt }, ...(beside?.proven === undefined ? {} : { proven: beside.proven, answers }),
      ...(progress?.runs === undefined ? {} : { runs: progress.runs.values() }), ...(spacing === undefined ? {} : { spacing })
    });
  }, [values, progress?.runs, settingSig, spacing?.first, spacing?.growth, beside?.proven, beside?.proven === undefined ? null : answers]); // eslint-disable-line react-hooks/exhaustive-deps -- the spacing by its numbers
  const ownSig = JSON.stringify([own.since, own.guardians, own.spacing?.first ?? 0, own.spacing?.growth ?? 0, [...(own.credits ?? [])]]);
  const keeper = useMemo(
    () => (mw === null ? null : new ModelKeeper(mw, {
      ...(i.isVote === undefined ? {} : { isVote: i.isVote }), ...(i.isTask === undefined ? {} : { isTask: i.isTask }),
      ...(i.classOnly === undefined ? {} : { classOnly: i.classOnly }), ...(i.seen === undefined ? {} : { seen: i.seen }), ...own
    })),
    [mw, i.isVote, i.isTask, i.classOnly, i.seen, ownSig] // eslint-disable-line react-hooks/exhaustive-deps -- `own` by content (its marks come with `sync`)
  );
  /*
   * 2026-12-26 — ANOTHER SPACING than the one the towers were last computed with (`~spacing.used`): what was won until now holds at least a
   * day (`model/marks.ts` keptMarks) — computed once, used at once, stored below.
   */
  const sign = spacing === undefined ? null : spacingSign(spacing);
  const signStored = values[SPACING_USED_KEY];
  const held = useMemo(() => {
    const was = mw === null || progress === null || spacing === undefined ? null : spacingBefore(values, spacing);
    if (was === null) return null;
    const how = {
      ...(i.isVote === undefined ? {} : { isVote: i.isVote }), ...(i.isTask === undefined ? {} : { isTask: i.isTask }),
      ...(i.classOnly === undefined ? {} : { classOnly: i.classOnly }), ...own
    };
    /* `own`: what of them may be stored (`marks.ts`: nothing another world proved). */
    const at = Date.now(), mine = keptMarks(mw!, answers.values(), at, how, was);
    return { own: mine, all: beside?.proven === undefined ? mine : keptMarks(mw!, answers.values(), at, { ...how, proven: beside.proven }, was) };
  }, [mw, learner, progress === null, sign, signStored]); // eslint-disable-line react-hooks/exhaustive-deps -- once per change of the spacing, not per answer
  /* The marks (`~gave.<run>.<tower>`): a guardian that gave way in the arena wins his tower at that moment; the host's own (`marks.ts`). */
  const gaveNow = withMarks(own.gave, held?.all ?? null);
  const gaveSig = gaveSignature(gaveNow);
  const gave = useMemo(() => gaveNow, [gaveSig]); // eslint-disable-line react-hooks/exhaustive-deps -- by content
  const now = useMemo(() => Date.now(), [keeper, progress, minute]); // eslint-disable-line react-hooks/exhaustive-deps -- the clock moves with the ticks
  const state = useMemo(() => (keeper === null ? null : step('answers', () => keeper.sync(answers, now, gave, beside))), [keeper, answers, answers.size, now, gave, beside]);
  /* 2026-12-26 — this world without what others prove here: only that is stored, because a class opens the learner values (`model/marks.ts`). */
  const alone = useMemo(() => (mw === null || state === null ? null : byItself(mw, state, withMarks(own.gave, held?.own ?? null))), [mw, state, gaveSig]); // eslint-disable-line react-hooks/exhaustive-deps -- the marks by content
  const aloneNow = useRef(alone);
  aloneNow.current = alone;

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
  const keep = useCallback(async (asked: Readonly<Record<string, number | null>>): Promise<void> => {
    const changes = mw === null ? asked : toStore(mw, aloneNow.current, asked);
    if (learner?.keepModelValues === undefined || Object.keys(changes).length === 0) return;
    try { await learner.keepModelValues(changes); } catch { /* the next change tries again */ }
  }, [learner, mw]);

  /*
   * WHAT THE TOWERS NEED STORED, all in one write, when the learner's progress is there (never in a render): the day of the change (once), the
   * spacing they are computed with and what it must not take away, and a mark for each tower won (or seen fallen) without one — also for
   * those found so at the first state (`model/marks.ts`). Usually nothing. Only the open map writes: who asks without it reads.
   */
  const marked = useRef<{ readonly of: ModelLearner | null; readonly sig: string; readonly looked: number }>({ of: null, sig: '', looked: 0 });
  useEffect(() => {
    if (!ready || progress === null || mw === null || state === null) return;
    const last = marked.current.of === learner ? marked.current : { of: learner, sig: '', looked: 0 };
    const refresh = Math.abs(now - last.looked) >= 60 * MINUTE;
    const out: Record<string, number | null> = {};
    const day = measureDayOf(values, openedAt.current);
    if (day !== null) out[MEASURE_SINCE_KEY] = day;
    Object.assign(out, towerWrites({ world: mw, state, values, sign, held: held?.own ?? null, refresh, part: i.part === true, alone, ends: beside?.ready === true }));
    const sig = Object.keys(out).sort().join('|');
    marked.current = { of: learner, sig, looked: refresh ? now : last.looked };
    if (sig !== '' && sig !== last.sig) void keep(out);
  }, [ready, progress, mw, state, values, now, sign, held, learner, keep, i.part, alone, beside?.ready]);

  /* Store the held rank and the start of a wobble — in an effect, once per distinct change. */
  const wrote = useRef('');
  useEffect(() => {
    if (!ready) return;
    /* The ranks this world says by itself (`alone`). */
    const w = writesOf(alone === null || mw === null ? regions : readRegions({ world: mw, state: alone.state, ranks: ms.ranks, values, now, lang: i.lang, ...(fortressBy === null ? {} : { fortress: fortressBy }) }));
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
    fading: (k) => (mw === null || state === null ? [] : fadingIn(mw, state, k)),
    situations: (at, stories) => (mw === null || state === null ? [] : situationsOf({ world: mw, state, at, rank: (k) => regions.get(k)?.view ?? null, ...(stories ?? i.stories) === undefined ? {} : { stories: (stories ?? i.stories)! } })),
    streak: values[STREAK_N] ?? 0,
    wonHere: (tower) => (alone?.leaning.has(tower) === true ? alone.state : state)?.towers.get(tower)?.phase === 'won',
    keep,
    challengeWorld: cw,
    lifeOf: (tower) => (cw === null || state === null ? [] : lifeOf(cw, state, tower)),
    guardians: (towers) => (cw === null || state === null ? [] : guardiansOf(cw, state, towers)),
    standing: (towers) => (cw === null || state === null ? [] : standingGuardians(cw, state, towers)),
    personAsks: (needs) => (cw === null || state === null ? [] : personAsks(cw, state, needs)),
    storyTalk: (needs, begun) => (cw === null || state === null ? { talk: 'bubble', asks: [] } : storyTalk(cw, state, needs, { begun: begun === true }))
  }), [ready, mw, state, ms, now, values, regions, fort, paths, keep, i.stories, cw, alone]);
}
