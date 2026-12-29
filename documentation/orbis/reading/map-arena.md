# Reading: world map, arena, several worlds — what Orbis can reuse

Read at commit 3e0b9c9e5. Nothing was run; every timing below is quoted from checks or documents. Paths are relative to
`frontend/src/app/cogita/` unless they start with `frontend/`, `documentation/` or `ui/` (= `frontend/src/app/ui/`).
`wm/` = `worldmap/`, `rg/` = `worldmap/regions/`.

## 1. Input contract of the map

Pipeline: `CogitaLibrary` + cards → `WorldInput` → `World` + `Lines` → `RgInput` → `RgMap` → `Island` → `Scene` + `RegionLayer` → canvas / 3D.

| Stage | Type | Built by | Knows the base? |
|---|---|---|---|
| 1 | `WorldInput` `wm/wmTypes.ts:63` (entries with role-typed refs, cards, flows, dependencies) | `worldInputOf(lib, cards)` `wm/wmInput.ts:54` | **yes — the only reader of the store here** |
| 2 | `World` `wmTypes.ts:157` (places, needs, depth, bitset closure), `Lines` `:268` | `readWorld` `wmGraph.ts`, `linesOf`; cached `mapCore.ts:27-43` | no (base vocabulary: entries, cards, flows) |
| 3 | `RgInput` `rg/rgBuild.ts:44-65`: `towers:[{id,label,needs,depth,part?,areas,questions?}]`, `areaLabel`, `hints` | `rgInputOf` `rgBuild.ts:69` | **neutral** |
| 4 | `RgMap` `rgBuild.ts:166` (regions, towers, hex cells, edges) | `regionMapOf` `rgBuild.ts:726` | neutral |
| 5 | `Island` `rg/rgIsland.ts:164` (`pos`, areas, borders, fields, hubs, connectors, roads, trails) | `islandOf(world, lines, input, anchors)` `rgIsland.ts:239` | needs `World` + `Lines` |
| 6 | `Scene` `wm/wmScene.ts:197` (`ScenePlace`: xy, r, colour, sat, missing, total, conquered, level…) | `sceneOf(world, lines, state: WorldState, geometry, opts)` `wmScene.ts:248` | needs `WorldState` (card statistics, `wmState.ts:171`) |
| 6 | `RegionLayer` `rg/rgDraw.ts:100` (areas, edges, heights, badges, dimmed, pickTowers) | `regionLayerOf` `rg/rgView.ts:561` | neutral shapes |
| 7 | 2D `PillarsProps` `wm/WorldPillars.tsx:252` = `scene` + `regions` + palette; 3D `Map3DInput` `map3d/m3Types.ts:273` | `map3DInputOf` `map3d/m3FromRegions.ts:311` | neutral |

- **Border knowledge base ↔ neutral:** `wmInput.ts` (in) and `useMapData.ts` (`MapData`, `useMapData.ts:39`: episodes, worksheets, class
  sessions, `mapHints`, all from `lib.docs`).
- **MapView without a store:** `MapViewProps` (`rg/MapView.tsx:129-230`) has no `lib`. It does require `data: MapData`, `world: World`,
  `lines: Lines`, `state: WorldState`, `model: WorldModel`, `play: PlayHost` (`:119`). So another source is possible only by faking
  `World`/`WorldState`. MapView is 3,608 lines and carries stories, labs, lessons, house, tour, travel book, guardians: not a base for Orbis.
- **Narrowest neutral seam:** feed `Scene` + `RegionLayer` to `WorldPillars`/`MapStage`, or `Map3DInput` to `Map3D`. Both assume every
  tower of the world is in the arrays.

### Sizes and times

| Measure | Value | Source |
|---|---|---|
| island build | 250 ≈ 50 ms, 600 ≈ 154 ms (round 3/4, before fields/labs); limit 600 < 1500 ms | `documentation/archive/map-report-round4.md:107`; `frontend/scripts/app-wm-map-check.mjs:897` |
| height map on a phone-like load | "4.8 s of CPU time for 600 towers", page frozen; made locally only ≤ 150 | `documentation/COGITA-WORLDS.md:550` |
| region split alone | 5,000 < 1500 ms | `app-levels-check.mjs:74` |
| classic layout (not the island) | 5,000 < 2500 ms in a worker | `app-worldmap-check.mjs:125` |
| placement | 86 < 30 ms, 600 < 100 ms (median) | `app-wm-spacing-check.mjs:287-293` |
| fields | 600 < 1500 ms | `app-wm-3d-check.mjs:864` |
| 2D frames | 2,000 towers: drag 9 ms desktop, 26 ms phone ×4; was 172 ms before LOD | `wm/wmLod.ts:17-18` |
| 600 towers frame | 3.4 ms desktop, 29.7 ms at ×6 | `documentation/COGITA.md:2539` |
| 3D | 600 phone tier 124–146k triangles; budget 150 calls / 300k; no real phone tested | `documentation/archive/world-model-and-scenes-report.md:291`; `map3d/m3Lod.ts:64` |
| learner model | 600 towers, 24,000 answers < 1.5 s | `app-wm-measure-check.mjs:602` |
| run over several worlds | longest blocks per 600-tower world: lines 0.7–1.0 s, read 0.3–0.6 s, model 0.4 s | `documentation/COGITA-WORLDS.md:562-565` |

**What breaks at 100,000 towers** (from the code, not measured):
- `wmGraph.ts` closure bitsets: places × ⌈places/32⌉ words = 100k × 3,125 × 4 B ≈ **1.25 GB**.
- `rgFields.ts:232-234`: field grid capped at 900,000 samples ≈ 9 per tower; territories degrade to noise.
- `rgBuild.ts:549` quota 1.45 cells per tower ≈ 145k hex cells with string keys and path arrays; `LEAF_MAX` 15, `PARTS_MAX` 8, `DEPTH_MAX` 5
  (`:192-198`) → 8⁵ × 15 ≈ 490k, so depth suffices, but six given continents must come from hints.
- `islandHash` (`rgIsland.ts:219`) joins one string over all towers on every `islandOf`; build is synchronous on the main thread
  (`step('island')`, `:244`); the cache holds 4 islands (`:248`).
- `WorldPillars.tsx` loops over all `scene.places` per frame (`:960`, `:1133`); shadows are off above 1,500 (`m3Lod.ts:58`).
- `buildModel` over all towers and answers: linear extrapolation of the 600 check gives minutes. The order forbids computing while loading (4.3).

## 2. Placement

- Positions are **computed at run time for the whole island**, never stored (`rgPlace.ts` header `:1-30`, `placeTowers` `:245`;
  `useMapData.ts:141-152`). Only the small `HeightMap.xy` of a group of worlds is stored (`worlds/types.ts`; COGITA-WORLDS.md:140-185).
- Steps: blue-noise sites from hashed candidates (16 per hex cell) → towers per deepest region in prerequisite order take the nearest wished
  site → 36 spring iterations (`SETTLE`) → up to 40 separation rounds (`rgPlace.ts:622`, `:686`). Uses `PointGrid` (`:230`), so near linear.
- Constants: `PLACE_R` 28, `NEAR_D` 4.4 R, `FAR_D` 5 R (`:40-46`).
- **Deterministic**: sorted ids, hashes of ids and positions, no island-hash seeding. It uses `Math.cos/sin/sqrt`, so identity across JS
  engines is claimed, not proved.
- **Not stable when a tower is added.** Territories change with the world (quotas in steps of 6 cells, regions grown round robin:
  `app-wm-spacing-check.mjs:232`), and the app never passes `previous` (`rgIsland.ts:250-255`). Placement alone, territories unchanged:
  5 towers added to 600 move ≤ 10 % (`app-wm-spacing-check.mjs:258-277`). On the whole island the check only requires that placement adds
  little to the territories' own movement.
- Orbis needs stored positions, computed once, updated only where affected (order 4.1), and base towers that stay put in every layer
  (section 5). Today's pipeline cannot promise either.

## 3. The arena

### `Arena` (`wm/play/arena/Arena.tsx`, props `:~96-126`, lazy, three.js inside)
`scope: 'tower' | {sides, star}`, `guardians: ArenaGuardian[]` (state **after** the moment), `asking: id|null`, `moment: ArenaMoment|null`
(`right|wrong|gaveWay`, `since`, `tower`, `putOut?`, `gaveWay?`, `before?`, `spark?`), `won: 0..1`, `dark`, `motion`, `weak?`,
`onSkip?`, `skipAt?`, `onPick?(id)`, `next?`, `height?`, `className?`.
`ArenaGuardian` (`arenaModel.ts:73-104`): `id, name, hue 0..1, shape, lights, taken?, dots?: number[] (0 red … 1 green), warm, grown, gaveWay,
tone?: null|0..1, faded?, sector?, dim?`.

**Yes: the scene takes a neutral list.** A guardian may be a group; nothing in it names towers, cards or the model. The host orders the
questions, sets `asking`, sends a moment, waits `arenaPlan(moment,{weak},motion).total`, then `askMs` (`arenaModel.ts:176`, `:250`).
`won` must be given. Words come from `cogitaArena.*` and speak of the "tower" (`knownKey`, `Arena.tsx:~135`): Orbis needs its own keys.
Tested up to 600 guardians (tiers above 12, targets ≥ 24 px; `documentation/world-map/ARENA.md` §1, `app-wm-arena-check.mjs`).

### `ArenaFlat` (`arena/ArenaFlat.tsx:25`)
`{layout: ArenaLayout, draw: ArenaDraw, dark}` — pure SVG fallback, used by `Arena` itself. `createArenaScene(canvas, onLost)`
(`map3d/gl/arenaScene.ts:250`) takes `ArenaLayout`/`ArenaDraw` only.

### Pure functions, `arenaModel.ts`
`takeMoment:134`, `momentCounts:235`, `arenaPlan:250`, `arenaLayout(scope, members{id,shape,sector}, w, h):564`, `arenaLives:1050`,
`arenaFrame(state, now):1081`, `arenaUntil:1206`, `figureBoxes:1227`, `guardianAt:1260`, `hitCells:1280`, `chipAnchor:1324`,
`project/frameView:341-386`, `ARENA_MS:145`, `ARENA_TOTAL_MAX` 5000.

### `QuestionScreen` (`wm/play/QuestionScreen.tsx`, props from `:~100`)
`figure: ScreenWho{kind,id,lights?,taken?,grown?,tone?}`, `back{word,label}`, `onBack`, `card: Card|null`, `ask` (key per question), `stats?`,
`lib?`, `lang?`, `onAnswered(outcome, given, ms)`, `onNext?`, `nextLabel?`, `line?`, `status?`, `arranged?`, `noCard?`, `who?{title,line}`,
`away?`, `hold?`. **Presentational and reusable**; it needs a `Card` (`cardBasics`) and draws it with `CardFace`. So Orbis questions must be
expressible as `Card`.

### `ChallengeRun` (`ChallengeRun.tsx:~190-240`) and `model/challenge.ts`
Props: `world: ChallengeWorld`, `model: RunModel{world,state,keep}`, `learner` (`record|marks|spacing|holder|keepRun`), `cardsByGroup`, `nameOf`,
`target`, `lib?`, `lang?`, `showMap(moment)`, `onAsk`, `onState`, `onLearn`, `onClose`, `pick?`, `group?`, `onMode?`, `onFinish?`.
**Not reusable for a sequence decided elsewhere**: the order is chosen inside (`startChallenge:503`, `nextAsk:771`, `answerChallenge:827`,
`preferGuardian:782`), with tries, "easier question first", sectors/groups of 12 (`GROUP_MAX:199`), binary covers
(`ChallengeWorld.covers:215`) and towers as guardians (`Guardian:105`). Orbis (4.5: deepest first, influence recomputed per answer, no
tries stated, one round 1 → 2 → 3) needs its own run; copy its rhythm (answer stays until "Dalej", `pending`, moment behind the card).

The duel screen's layout is not in these components: `.rg-duel` markup in `MapView.tsx:2050-2070` with `rg/regions.css`, plus
`TriesBar({left,all,motion})` (neutral), `useDuelFit(ref,on)` (neutral), `GroupBar` (bound to `ChallengeState`).

## 4. Small neutral components

| Need | Use | Where |
|---|---|---|
| 2.5D camera maths | `viewOf, toScr, toGrd, fitViewIn, holdPoint, zoomAnchor` | `wm/wmCamera.ts` |
| 3D camera, flights, pan/zoom/orbit, limits | `clampCam, flightAt, panCam, zoomCam, fitCam, levelOf` | `map3d/m3Camera.ts` |
| two-finger gestures | `twoFinger, twoStarted, mouseOrbit` | `map3d/m3Gesture.ts` |
| 2D gesture wiring | inside `WorldPillars.tsx`; not extractable without work | — |
| hit grid | `pickGrid, pickAt, nameCovered` | `wm/wmPick.ts:31-80` |
| segment grid, line simplification | `laneIndex:164, nearestLane:209, simplify:69, groundView:230` | `wm/wmLod.ts` |
| point grid | `PointGrid` (not exported) | `rg/rgPlace.ts:230` |
| level of detail | `lodOf, minZoom` (`wmLod.ts`); `detailOf, tierOf, BUDGET` (`m3Lod.ts`); names `namesInMiddle, fillOf, levelRegion`, `weakMotion` | `rg/mapFeel.ts:46-133` |
| state colours | `guardianColour(hue,dark,tone)`, `toneHue`, `lifeColour`, `LIFE_*` | `map3d/m3Guardians.ts:161-225` |
| palette, contrast | `oklch, contrast, mix, roleColour`; `mapPalette` (`wmDaylight.ts`) | `wm/wmColors.ts` |
| banners, star | `drawBanner`, `drawStarOpen`; `bannerColour, starOf` | `rg/rgBanner.ts:26-90`, `map3d/m3Banner.ts` |
| knowledge circle | `knowSectors, knowColour` (pure), `KnowCircleSays({circle{firm,due,unknown},level,rules,…})` (keys `cogitaRegions.know.*`) | `map3d/m3Circle.ts`, `rg/KnowCircle.tsx` |
| box/sheet above a thing | `placeAbove:73, leaveAbove:113, declutterAbove:139, dragThrough:38`; `boxAnchor.ts` | `ui/above.ts` |
| fading scroll edges; motion level | `softEdges`; `useMotion` | `ui/softEdges.ts`, `ui/motion.ts` |

## 5. Home and additions

- Statement: the addition alone says it, sealed entry `circle {wider:[homeId]}`, exactly one (`worlds/home.ts:30`, `saveHome:64`). The home
  holds no word of it; additions are found only among readable bases (`additionsOf:36`). `homeChoice:56` **refuses chains** (`adds`, `added`).
- Join: only for a learner who reads both, in the tab, read-only. `homeSource` (`worlds/joined.ts:~57`): both loaded whole, home lent as a
  source, no other knowledge source. `additionPart` (`:~112`) filters the addition (own entries, kinds, templates, flows, stories, labs,
  media; never settings/rules/views) and **cuts** every field by which a home thing would need, contain or prove an addition thing
  (`prerequisite down`, `part`, `structure down`, `covers`). `joinCards`, `JoinedStore`, `JoinedLibrary` (`:~160-300`).
- Records: `JoinedLearner` over one `Learner` per base; `homeGuard.ts` (allow-list, `isHomeKey:65`, `valueGoes:158`) sends to the home only
  what names nothing of the addition. A question of the addition on a home tower does not count for winning it (COGITA-WORLDS.md:593-620).
- Never joined: classes, lessons, contests, page modules, offline for others, export, checks, AI snapshot.
- Other worlds side by side: `@@handle:@name` binds for `prerequisite:up`, `covers`, `needs`; never `down` (`worlds/outerRefs.ts:1-19`).
  `groupLand.ts` draws one small island per world from its stored `HeightMap` + sealed `TowerPicture` — the closest thing today to
  "skeleton only", for hundreds of towers.

**Carries over to layers of any depth?** The principles do: the upper layer alone names its one base; public base never sees above;
answers stay with the owner of the question; allow-list guard; never changing the base. The code does not:
(a) pairwise (`JoinedParts{home,addition}`, two learners, one level, chains refused);
(b) it forbids what section 5 requires — adding covers, entrances, questions and groups to base towers that **count**;
(c) the island is recomputed from the joined input, so base towers move (section 5: they keep their place);
(d) it needs both bases whole (no partial loading);
(e) no warning before deleting or changing in a base that something builds on was found in `worlds/` (`neededBy`, `leadOn.ts:47`,
protects cut worlds only).

## 6. Motion rules (`documentation/COGITA.md:1350-1390`; a movement outside them needs the owner)

| Rule | What | Carrier |
|---|---|---|
| M1 press | gives way | `.mo-press`, `ui/moves.css:29,105` |
| M2 box above | grows from its tip | `.mo-above`, `.wk-above` `moves.css:34,118`; `placeAbove` |
| M3 menu / screen fade | from its button | `.mo-menu`, `.mo-fade` `moves.css:37,121` |
| M4 marker | glides to choice | `.mo-marker` `moves.css:42`; `ui/useMarker.ts`, `ui/Segment.tsx` |
| M5 switch | knob slides | `.mo-knob`; `ui/Switch.tsx` |
| M6 progress | button fills | `.mo-fill`; `ui/WorkButton.tsx` |
| M7 placeholder | content fades in | `.mo-swap`; `ui/Loading.tsx` |
| M8 search | grows from icon | `.mo-search` `moves.css:68` |
| M9 next question | rise/leave/grow/settle | `.mo-next/.mo-gone/.mo-grow/.mo-settle` `moves.css:72-92`; `QuestionScreen.tsx` |
| W1 camera | glide ≤ 900 ms | `WorldPillars.tsx:681`; `flightMs/flightAt` `m3Camera.ts:294-303` |
| W2 guardians gather | walk | `gatherSlots:422, builderSlots:472, placeOnWay:521` `m3Guardians.ts`; arena `askMs` |
| W3 knowledge spreads | light along paths | `runPaths:684, runAt:735` `m3Guardians.ts`; `rightPlan` `mapFeel.ts:84`; `arenaPlan` |
| W4 dot turns green | spark + turn | `arenaPlan`/`arenaFrame`; `.cg-arena-spark`; `TriesBar` |
| W5 stronger | new dot | `arenaPlan` (wrong); `wrongPlanEnd` `mapFeel.ts:97` |
| W6 tower won | bow, sink, flowers | `gaveAt:551, flowersOf:572` `m3Guardians.ts`; `W6_MS` `arenaModel.ts:163` |
| W7 lock → bubble | | `rg/rgGuardians.ts:146` |
| W8 next step | blinking red at one thing | `MapTrace`/`writeTrace` `rg/boxAnchor.ts`, `rg/regions.css` |
| W9 basin fills | water | `rg/basinClock.ts` (`basins2D/3D`); `waterSurface` `arenaModel.ts:915` |
| W10 finished | 12 dots once | `ui/Burst.tsx` `.mo-burst`; `wm/Firework.tsx` |
| W11 a thing travels | board opens | `pages/motion/scene/scheme/engine.ts`, `SchemeStage.tsx` |
| W12 a form moves | diagram moves | `pages/motion/scene/scheme/moves.ts` |

## 7. Recommendation

| Element | Verdict | Reason |
|---|---|---|
| `Arena`, `ArenaFlat`, `arenaModel`, `arenaScene` | **as is** (own host and words) | neutral contract, tested to 600 guardians |
| `QuestionScreen`, `CardFace` | **as is** | presentational; map Orbis questions to `Card` |
| duel layout (`MapView` markup + CSS), `TriesBar`, `useDuelFit` | **wrap**: move layout into its own component | layout is stuck in MapView |
| `ChallengeRun`, `model/challenge.ts`, `GroupBar` | **new** | order 4.4/4.5 has other rules, weighted covers, stored values |
| `wmCamera`, `m3Camera`, `m3Gesture`, `wmPick`, `wmLod` helpers, colours, banner, circle, `ui/above` | **as is** | pure |
| `rgBuild`, `rgPlace`, `rgFields`, `rgIsland` | **new**: hierarchical, incremental, stored positions per region | whole-world, unstable, not viable at 100k |
| `WorldPillars`, `Map3D`/`m3*` | **new 2D canvas first**, built on the pure pieces; 3D later only for one region (≤ a few hundred towers) through `Map3DInput` | both assume all towers present and `Scene`/`RegionLayer`/lines semantics |
| `MapView`, `useMapData`, `wmScene`, `wmState` | **do not use** | bound to base, stories, labs, card statistics |
| `wmGraph`, `model/world.ts`, `towers.ts`, `evidence.ts` | **new** core (keep `knowness.ts`) | bitset closure; binary covers (`COVER_SHARE` `evidence.ts:40`); other tower levels |
| `home.ts`, `joined.ts`, `homeGuard.ts`, `joinedLearner.ts` | **new**, keep the principles and the check ideas | pairwise, forbids required additions |
| `groupLand`/`HeightMap` idea | **take the idea**: stored skeleton + sealed per-learner values | matches order 4.7 |

Shape that fits "about six continents, only a skeleton": store per tower `{id, region, x, y, height}` computed once; per region a ring and
a summary (counts per tower value, earliest dates). Far: draw region shapes and summaries only. Near: towers of the visible regions from a
spatial grid. Place inside one region at a time (the site/spring idea of `rgPlace` works per territory), continents and regions laid out
once and then pinned.

## 8. Traps

1. `rgInputOf` looks neutral but `islandOf` also needs `World` and `Lines`; a neutral source cannot stop at `RgInput`.
2. Positions move today with any edit that changes a quota or the world order; `previous` exists but the app never passes it.
3. The island hash includes question counts (`w`): adding a question rebuilds everything.
4. Today's "height/depth" is the longest chain (`wmTypes.ts:144`, `heightOf` `rgFields.ts:121`); order 4.1 wants the number of different
   towers needed, smallest entrance. Do not reuse.
5. Several entrances (OR prerequisites) exist nowhere: `needs` is one AND list in every stage.
6. Covers today are yes/no and transitive (`model/world.ts:151`); Orbis has shares, multiplied along paths.
7. Tower values and thresholds differ (recommended rules and `WARN_BEFORE` in `model/towers.ts`; a won tower rises/falls differently).
8. `Arena` needs one WebGL context per mount and disposes it; a 3D map plus arena means two contexts on a phone.
9. `ArenaGuardian` arrays are keyed by id order for layout; changing members or sectors re-lays the theatre.
10. An answer must reach a run only after the verdict is painted (`afterPaint`, ARENA.md "He asks next"); keep that in the new run.
11. Words in arena/circle say "tower"; all new text needs en/de/pl (`npm run app:i18n`).
12. Many check scripts import or read source files by path: moving `wm/` files breaks them.
13. `frontend/scripts` checks and backend starts are guarded by a local hook; a glob such as `app-wm-*.mjs` in a shell command is refused.

## Not determined

- Real behaviour above 2,000 towers (2D) and 600 (3D, island); no real phone anywhere.
- Exact `PillarsProps`/`Map3D` handling of an empty `Lines` (a lineless Orbis map through them was not tried).
- Whether `CardFace` covers every question form the order lists (ordering, matching, calculation with steps) — not read.
- Line numbers marked `~` are approximate.
