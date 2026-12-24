/**
 * 2026-12-18 — THE WORLD MODEL (spec Part B: documentation/cogita-world-concept.md). Pure TypeScript, no React, no texts; checked
 * in `scripts/app-world-model-check.mjs`. One measure — evidence per question group — and everything else derived from it.
 *
 * HOW TO WIRE IT (the map, e.g. WorldLandscape / the map):
 * <code>
 *   1 once per base     const input = modelInputOf({ world, lines, cards, map: rgData?.map ?? null, suspended, core, rules: rulesOf(eff) })
 *                       const mw = buildModelWorld(input)                       (memo on world, lines, cards, map, settings)
 *                       const { value: ms } = readModelSettings(lib.settingsEntry()?.data)
 *   2 per learner       const credits = creditsOf({ values: progress.values, runs: progress.runs.values(), effective: eff })
 *                       let st = buildModel(mw, progress.answers.values(), Date.now(), { isVote, classOnly, seen, credits,
 *                         gave: gaveOf(values), legacyUntil: values[RULES_SINCE_KEY] })   (2026-12-24, guardians order §5)
 *                       a new ~gave.* value: st = applyGave(mw, st, gaveOf(values))
 *                       then on each new answer:  st = applyAnswers(mw, st, [answer])      (st.touched says what changed)
 *                       a new ~placed.* value or stored run: st = applyCredits(mw, st, creditsOf(...) for those towers)
 *                       on opening / every few minutes: st = advance(mw, st, Date.now())
 *   3 read              st.towers.get(id)          level, conquered, faded, validUntil, met, share
 *                       st.regions.get(key)        never / met / conquered effort, share, counts
 *                       attackableIn(mw, st, key)  readRank(mw, st, key, ms.ranks, fortress) → rankStep(key, reading.rank,
 *                       readStoredRank(values, key), now, ms.ranks.graceDays) → shown rank + `write` (learner values to store)
 *                       trainingOf(mw, st, reading)   situationsOf({ world: mw, state: st, at, now, rank, stories })
 *   4 a challenge       (2026-12-24, guardians order §4/§5 — `challenge.ts`) const cw = challengeWorldOf(mw)
 *                       standingGuardians(cw, st, towers) / lifeOf(cw, st, tower) — the lights above the guardians' heads
 *                       let cs = startChallenge(cw, st, target, now, runId) → nextAsk(cw, cs) → (UI asks a card of ask.group,
 *                       records it with via VIA.challenge(runId)) → answerChallenge(cw, cs, ask, right, ms, now) →
 *                       keepModelValues(gaveWayWrites(state, effect.gaveWay, now)) … preferGuardian (a tap) · skipAsk · retreat
 *                       (it replaces the attack, the battle, the prediction and the self-rating — `attack.ts` is deleted)
 *   5 people            (§7 — `person.ts`) storyTalk(cw, st, personNeedsOf(episode.needs, derivedTowers, isTower), { begun })
 *                       → 'bubble' | 'lock' and what he asks; answers via VIA.talk(story, id)
 * </code>
 * Stored additively (learner values, numbers only; write them with `learner.keepModelValues(write)`; `keepValues` skips "~" keys):
 *   ~rank.<region>, ~rank.<region>.since (wobble) · ~streak.day, ~streak.n (friendly streak) · ~labstage.<laboratory>
 *   (2026-12-22, order C.8: the highest stage 0–10 a laboratory reached — it never decays;
 *   `labStagesFor` gives it with the `write`) · ~chapter.<region> (2026-12-24, map use order §6: the moment a region's chapter was
 *   first conquered — never taken back; `chapterWrites`) · ~gave.<run>.<tower> (2026-12-24, guardians order §5: the moment a
 *   guardian gave way in that run — only up to it the run's answers count for that tower; `gaveWayWrites`) · ~rules.since (the
 *   learner's cut-over to the guardian rules: answers before it keep sampling and derived evidence; written once by
 *   useWorldModel, the earliest stays) · nothing else: towers, regions, ranks and situations are computed.
 */

export * from './evidence';
export * from './towers';
export * from './world';
export * from './settings';
export * from './ranks';
export * from './advice';
export * from './fromWorld';
export * from './extras';
export * from './labStage';
export * from './chapters';
export * from './nextStep';
export * from './challenge';
export * from './person';
