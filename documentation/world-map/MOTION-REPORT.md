# MOTION-ORDER: report (2026-12-25)

Answer to [MOTION-ORDER.md](MOTION-ORDER.md), §8. It also covers the owner's feedback during the order: the map items P1–P6
(including the guardians' arena), the story player items S1–S6 and the owner's wishes of 2026-12-25 (names, paths, closed things,
ways, the arena screen, a resting island). Nothing is committed by me. The changes are on `main`, uncommitted; part of them is
already in the owner's commits (`06f91a85f`, `75eeafe4e`, and the "FIxed minor issues" commits up to `296ea5ec1`).

Browser checks ran in headless Edge (SwiftShader for WebGL), at 390×844 with touch and at 1280×800 with a mouse, with
Animacje set to full, reduced and off, unless a line says otherwise. "Check" names a script in `frontend/scripts/`.

## 1. In short

- Every movement now follows one of M1–M9 or W1–W9. The times and curves stand in one place: `ui/moves.css` for controls,
  `regions/mapFeel.ts` (`W_MS`) and the guardian modules for the world. `npm run app:style` counts what goes against them.
- The world draws **no frame at rest and none during a question**: 0 `requestAnimationFrame` calls in 2 s at rest
  (2D and 3D, both sizes) and 0 in 1.5 s during a question. The one exception: inside a region of towers a story's people walk
  (in 3D); at the island they stand.
- A challenge plays on its own **arena screen** (owner item P6, rebuilt by the owner's wishes of 2026-12-25, see §4 and
  [ARENA.md](ARENA.md)). The map stays still underneath.
- `app-wm-motion-check.mjs` (new) passes 151 of 151 checks. `app-wm-overlay-check.mjs` passes 1297 of 1297. The full
  `npm run app:check` result is in §5.

## 2. Controls, M1 to M9

| Rule | Done | Where | Checked how |
|---|---|---|---|
| **M1** press | Buttons with a surface, round buttons and tool tiles shrink to 0.98 in 120 ms while pressed. A link inside a sentence stays still. | `ui/moves.css` (`.mo-press` and the list under "where the rules apply"); `.wk-btn` keeps its colour transitions plus `scale`. | Controls agent's harness (106/106). The overlay check measures that no box or button changes size. |
| **M2** box from the tip of its pointer | Two elements: the outer `.wk-above` is placed by `placeAbove`; the inner `.wk-above-box.mo-above` grows from 0.94. Its `transform-origin` is the pointer's tip. Closing leaves a still copy that fades for 140 ms (`leaveAbove`). | `ui/kit.css`, `ui/above.ts`, `regions/MapView.tsx`, the bench (`Workbench.tsx`) | Motion check 1: the animation stopped at 0, 60 and 219 ms puts the tip 0.35–0.45 px from its thing; while the map is pushed, ≤ 0.51 px (2D and 3D, both sizes). Check 2: five towers tapped quickly give exactly one box each time, never a fading copy between them. **Fixed on the way:** the pointer stood 1 px beside and 1 px above its thing (it was measured inside the box's border). |
| **M3** menus grow from their button; a Modal only fades | `.mo-menu` on the ⋮ menu of the chat (`ChatKit` PopMenu), the "?" panel and the travel book (each with its own origin). `Modal` uses `.mo-fade`. A panel opened with the keyboard does not grow. | `ui/moves.css`, `regions/regions.css`, `ui/Modal` (controls agent) | Check 8: with "reduced" the book has no scale; with "off" it has no animation at all. |
| **M4** clip-path marker | One marker slides under the chosen segment of a bar. | `ui/useMarker.ts` (new), `Segment`, 19 screens with bars | Controls agent: 106/106 checks, 0 px size change on all bar screens (forms, library, liturgy, Cogita and others). |
| **M5** Switch | A real switch for on/off settings. | `ui/Switch.tsx` (new): map menu (map check, figures), the book's full screen, films in WorldOnDevice, music in the story's "Aa" menu | Map and overlay checks; progress agent's harness for WorldOnDevice. |
| **M6** WorkButton | One button with four states: ready, running (shown only after 300 ms, then at least 400 ms), done (tick 900 ms), failed (says so; a tap tries again). A real count fills left to right; without a count, the calm loop. It never changes size. | `ui/WorkButton.tsx` (new): JSON import (`JsonPanel`, with real counts), the entry editor's save, WorldOnDevice | Progress agent: 306/306 checks (times, no size change, `aria-busy`, live text, retry). |
| **M7** loading shapes | The placeholder has the shape of what comes: lines, question, story, list, card or lab. It shows after 200 ms and, once seen, stays at least 300 ms; the content fades in over it in the same cell. | `ui/Loading.tsx`, `ui/swap.tsx`; RevisionRun, LearnView lists, the worksheet bench, lab questions | Progress agent: CLS 0.00000 in all 48 runs. The placeholder's height equals the content's height (the real revision card: 419.6 = 419.6 px). The old shimmer loop is removed. |
| **M8** search in the travel book's head | The magnifier opens the field and the cursor is in it in the same tap. Search ignores diacritics (ł, ß, ø …); at most 8 results; names that start with the text first, then regions before towers, stories and labs. A tap on a result goes there and opens its box. Escape closes the search first, then the book. | `regions/MapView.tsx` (`foldName`, `findIndex`, `findOpen`), `regions.css` | Motion check 6, world of 600 towers: focus after the one tap; "tluszcze" finds "Tłuszcze"; "temat 1" gives exactly 8; a result opens its box. **Fixed on the way:** only top-level regions were searchable, and in embedded mode the host's full-screen buttons lay over the field (now hidden while the book is open). |
| **M9** next question | The next question gets `.mo-next` (fades in from 6 px below, 180 ms); the first question stays still. After an answer only the colour of the answers changes, in 120 ms. 2026-12-25 (owner: "think about short, quick animation, how the card … is appearing and disappearing"; "the growing of the card"): in a challenge or a talk the old card leaves where it stood — a still, inert copy taken in the "Dalej" tap fades out rising 6 px (`.mo-gone`, 140 ms) over the new one, which can be answered at once and takes the focus; when the answer is revealed the card grows: what was added is uncovered downwards (`.mo-grow`, clip-path, 180 ms, measured before the picture); a screen centred beside the arena that the size change moves settles from where it stood (`.mo-settle`, translate, 180 ms). Reduced: fades only; off: at once, no copy. | `play/QuestionScreen.tsx`, `RevisionRun.tsx`, `ReviewStep.tsx`, `LabQuestionBench.tsx`, `cogita.css`; 2026-12-25 `ui/moves.css` (`.mo-gone`, `.mo-grow`, `.mo-settle`) | Progress agent: 136/136 (option boxes identical before, during and after the answer; transition only on colours). **Also:** the old Prompt-17 reveal (shake, tick drawing, staggered pop) is removed, and the answer's percentage no longer counts up (§5: no run-up counters). |

## 3. The world, W1 to W9

| Rule | Done | Where | Checked how |
|---|---|---|---|
| **W1** camera | 700 ms nearby, at most 900 ms. A touch stops it where it is. One tap on a moment now also ends a running glide. | `map3d/m3Camera.ts`, `WorldPillars.tsx` (glide), `MapStage.tsx` | Overlay and map checks. Motion check 9 found a glide still drawing under the first question; fixed (the skip finishes the glide). |
| **W2** gather | Map: 400 ms down, at most 1.7 s walking, 120 ms between guardians, at most 3.3 s in all. Arena (since 2026-12-25): the asker walks from his plinth to the centre in 400 ms; the one before walks back in 300 ms and the next sets off after 150 ms. A challenge no longer gathers on the map (the arena screen fades in instead). | `map3d/m3Guardians.ts`, `play/arena/arenaModel.ts` | Guardians check, arena check. **Fixed on the way:** a skipped gathering kept the frame loop running for up to 3 s (no visible change); `guardiansUntil` now respects the skip. |
| **W3** light along a path | 1000 ms per path, whatever its length. | map: `m3Guardians.ts` / `rgGuardians.ts`; arena: `arenaModel.ts` | Arena check (plan 600/1000 ms); motion check 7. |
| **W4** light goes out | 600 ms, grows to 2.4× and fades. Arena (owner, 2026-12-25): first a dot in the answer's colour flies in 350 ms from the chosen option or the verdict to the asker's dot (the spark); the dot then turns light red → light green, grows to 1.4× and settles in 600 ms. No spark with Animacje off, reduced or a weak device. | both | Arena check: spark from the option to his dot, ≤ 500 ms, 12 px; 1.4× at 180 ms, settled at 600 ms. |
| **W5** wrong answer | The guardian grows 13 %, at most 160 %, in 600 ms, and gets one warm light. Arena (owner, 2026-12-25): after the spark (350 ms, partly coloured) the new light red dot grows in from 0.6×. | both | Arena check: 100/113/126/139/152/160/160 %, equal to the map's `growthOf`; the spark lands on the new dot. |
| **W6** gives way | Bows and fades in 800 ms; 200 ms later the tower (arena: the plinth) sinks for 900 ms and the land changes with it; then flowers in 600 ms. | `map3d/m3Anim.ts`, `m3Guardians.ts`, arena | Arena check (sinking starts only after 200 ms; 5 flowers). |
| **W7** lock → speech bubble | The lock fades out in 120 ms, then the bubble grows 0.6 → 1 in 220 ms. Seen for the first time, it stands at once. | `regions/rgGuardians.ts` (`TalkTrack`), used by `Map3D.tsx` and `WorldPillars.tsx` | Renderer check; frames end when the change is done. |
| **W8** blinking red (changed 2026-12-25; was a breathing light 50 ↔ 100 % in 2.4 s) | The one next step blinks red, 60 % → 100 % and back in 1.2 s (`.mo-glow`, only on the red core; until the owner's second look the whole trace went down to 25 % and read white on the map): the path or the tower that is the way's next step, a step picked in the strip, or the ring round the house while no step is chosen. One thing at a time. A red core with a dark edge and a thin white halo that stay, so it reads on every ground by day and by night and is red in every phase. It is a page overlay (`.rg-blink`, an SVG the renderer re-draws after each of its own frames), so the map draws no frame for it. Reduced or off: steady at 100 %. | `ui/moves.css`, `regions/boxAnchor.ts` (`MapTrace`), `MapView.tsx`, `Map3D.tsx`, `WorldPillars.tsx` | Home check (contrast on every ground in every light, the low point still red, 0 map frames in 2 s while it blinks, a picked step is what blinks, steady when reduced or off); motion check 9. |
| **W9** basin | Water rises once, 800 ms, after W6. Map: a water disc on the centre's core. Arena: the basin in front of the guardians; its water *area* is the share won. | `regions/basinClock.ts`, `map3d/gl/models/hub.ts`, `rgDraw.ts`, arena | Arena check (water rises once, to 1/12 then 2/12). |

**The order after a right answer** (W4 at the asker, W3, W4 at the others, W6, W9, then W2 for the next asker and M9):
`mapFeel.ts` `rightPlan` on the map, `arenaPlan` in the arena; same times. Since 2026-12-25 the card keeps its verdict until
"Dalej", and the reaction starts with that tap. 2026-12-25 (owner: "the animation with the dot in the arena should be parallel to the
appearing of the new card"): the next question no longer waits for the reaction — it stands within one frame of "Dalej" while the
spark flies and the reaction, W6 and the next asker's W2 play behind it in the arena (only the round's end still waits, the card held).
Motion check 7 measures from "Dalej": a plain right answer and the next asker take
350 (spark) + 600 + 550 = 1500 ms (1150 ms without the spark); with everything (light along paths, a guardian who comes over, the basin) about 4.15 s, never more than 5 s
(`ARENA_TOTAL_MAX`). With one tap in every step the run is never slower, ends on the same next question, and leaves the same
learner values (times of "first seen" excluded).

**Weak device** (under 30 fps, `weakMotion()`), **reduced motion** and the flat arena without WebGL: W3, the flowers and W9 are
left out; with "reduced" W4 and W6 are fades (2 s in all).

## 4. The owner's feedback during the order

**Map (P1–P6)**
- **P1:** the box of a tower shows its name and three symbol tiles: Conquer (a flag), Lead me (a path), Teach me (a book). "⋯" (More)
  sits in its head.
  - Lead me only appears when towers beneath can be added. The tile filled with colour is the recommended way.
  - Checked: motion check "the tower box" (≥ 2 tiles and ⋯ in the head).
  - Since then another session reworks the tower box (the full name, the tiles "only this one" / "with what lies beneath" /
    "Teach me", the "More" page). The map check's "tower box … one line" item belongs to that work.
- **P2:** paths are soft "propositions" while nothing is chosen (`PATH_SOFT` 0.55, a feathered ribbon in 3D). They are clear
  only when a thing is chosen. Checked: paths-look check. Replaced on 2026-12-25 by the trodden paths (below).
- **P3:** close up, the name of the tower nearest the middle stood above it. Replaced on 2026-12-25 by the names in the middle
  (below).
- **P4:** the next step invites: a small pill "Here: your next tower" (or a story or lab for you…) with a breathing light, and
  a tap opens its box. Since 2026-12-25 the pill stands at the house (a tap opens the three choices) and the light is the blinking
  red trace (W8); while a way has a next step, that step blinks instead and there is no pill.
  - The pill hides while a box is open, so it never covers the box's buttons.
  - Checked: motion check (the text, the light, a tap opens the right box).
- **P5:** a chosen thing stays chosen while one zooms; one tap beside it lets it go. After that the zoom leads the level
  again, but only if one zoomed or pushed the map while it was chosen. Letting go never changes the level by itself.
  - Checked: motion check; overlay check ("one tap on tower c12 opens its box again", fixed).
- **P6, the guardians' arena:** first built as a band in the middle of the map for an answer's moment; rebuilt on 2026-12-25
  as the challenge's own screen (below).
  - Each guardian stands on a plinth in the outline of his region's centre (triangle, square, pentagon … as on the map).
    The floor of a region's challenge has its centre's outline; a tower's floor is round.
  - It is lazy: three.js loads only when a challenge starts, from `map3d/gl/arenaScene.ts` (moved there: only `map3d/gl/` may
    import three; the service's import-check bundle replaces it with a stub). Without WebGL it draws the same picture as flat SVG.
  - Arena check 102/102 (no overlaps for 1–40 guardians, 0 frames at rest, one WebGL context per mount, freed on unmount).

**The owner's wishes of 2026-12-25 (after the order)**
- **Names in the middle:** close up, the towers around the middle of the view name themselves (at most 8 on a wide screen, 5
  on a phone, nearest first); zoomed out, the regions do. A name never covers another name, the open box or the invitation
  (`mapFeel.namesInMiddle`, `ui/above.ts` `declutterAbove`). Checked: motion check, both sizes, 2D and 3D.
- **Trodden paths:** sand-coloured, frayed paths; paths running side by side become one trunk drawn once; paths fade away
  from where one looks. Story routes bend gently, never over a foreign tower, and share trunks too. See [PATHS.md](PATHS.md).
  Checked: paths-look 77/0, map and 3D checks.
- **A closed story or laboratory** keeps its symbol and gets a lock badge; its box says which towers open it, with "Show me
  the way". See map-decisions.md. Checked: map check (`closed:` items).
- **The way strip** starts at the left; a tapped step is ringed on the map with its way; go, skip or save; saved ways live in the
  travel book's "Next" section (since the house became three choices, below); the house's Learn follows the best next thing of
  them. See [WAYS.md](WAYS.md). Checked: ways check.
- **The house as three choices** (WAYS.md §6): a tap on the house shows at most three tiles, Learn / Listen / Lab, and no
  line above them. The house picks each one itself: Learn = the way's next step, else the class's step, else what fades, else the
  first ready tower; Listen = the first story to hear; Lab = the first laboratory. A kind with nothing to offer is left out. One
  tap glides there (W1) and starts it. When all is done: "Hear again" and "Workshop". Guests keep their single line. The removed
  rows (saved ways, repeating the world, roads, review) are in the travel book; repeating a region or tower is in its box; "I know
  this" is the region's challenge; the guide is "?".
- **The one next step blinks red** (W8, changed): the next path or tower of the way, else the house. See the W8 row above.
- **An arrow to the house:** while the house is off screen, a round button at the screen's edge points to it (keyboard reachable,
  44 px, never over the bottom bar or an open box); a tap glides home and opens the three choices.
- **Learning a whole region:** "learn" on a region gives one way that conquers all its unconquered towers, sub-regions included,
  foundation first (`advice.wholeOf`, planner option `all`, kept in the way and in saved ways). Checked: home check.
- **The arena screen:** a challenge fades in (M3) over the still map; the asker walks to the centre (W2), the card keeps its
  verdict until "Dalej", then the next question comes at once while the reaction plays in the arena (M9 swap, the spark from
  the old card's option); hover or tap shows who he is and how many questions wait; the learner's tries
  (distinct missing questions) at the foot, a wrong answer takes one and gives the asker strength; a guardian whose lights are out
  comes over (no fight words). Colours: white = never conquered, then green → yellow → orange → red by how much of the holding time
  is left, kept for the whole round. Repetition rounds with only the guardians who have something due, at home, per region and per
  tower. Stories fade in and out and the speaker stays where she stands. See [ARENA.md](ARENA.md). Checked: challenge-screen
  220/0, challenge 108/0, guardians 102/0, arena 175/0, overlay 1331/0, motion 223/223 (2026-12-25, after the parallel card, M9 swap, grow and settle).
- **Dots over every guardian (owner, 2026-12-25):** one row of dots; light red = a life he still has, light green = a life
  taken (on the map: the questions the learner knows, `StandingGuardian.known`; in the arena: taken in this challenge, W3
  included). One dot size per arena; the colours are set once beside `guardianColour` (`LIFE_LEFT`, `LIFE_TAKEN`, a ring by day).
  In the arena a dot is never under 8 px on the screen and wraps into at most 2 rows; a longer life makes every guardian of that
  arena show one segmented bar (the same frame over everybody, one segment per question; W4 grows a segment's height only). Nobody
  stands behind the centre, so the asker's dots lie over no other guardian. After "Dalej" a spark flies from the chosen option or
  the verdict to the asker's dot (W4/W5 above); the card stays seen and held while it flies (no line beside it).
- **‹ Map instead of the circle (owner, 2026-12-25):** the button top left ends a challenge as a retreat with nothing lost and
  goes straight to the map; in a talk it means "later"; Escape does the same. The pause panel is gone.
- **Double click on a guardian (owner, 2026-12-25):** while more than one guardian still has lives, a double click or double
  tap on one who has not come over makes him ask next; the keyboard way is his chip's button "Let him ask next". The open question
  never changes (owner: "the question should be the same"): he asks after its answer and "Dalej", meanwhile a still word "Next"
  stands over him (no movement); during a moment the moment ends with him.
- **The whole island stands still:** above a region of towers the people stand. Their spot is a pure function of a walking clock
  (`m3Walkers.ts` `WalkClock`) that stops at the island and runs on from the same moment closer up, so zooming never makes anyone
  jump. The map asks for no frames while it is held: 0 frames in 2 s at rest at the island with people (before 3–7, software GL),
  2D and 3D, both sizes. Pan and zoom there are as fast as before. **Fixed on the way:** a camera flight started while a rest frame
  was pending froze until the next touch (`Map3D` `kick`); "show the region", search results and "show the whole way" often left
  the camera where it was. And the paused 2D map under the 3D one no longer asks for frames. See map-decisions.md. Checked: motion
  check 195/195 (new item 9).

**Story player (S1–S6, the story agent)**
- **S1:** the "next" button sits at the bottom (sticky): 34 px from the bottom edge at 1280 and 20 px at 390.
- **S2:** "start from the beginning" is ↺ in the top bar. The ⋯ entry and the restart below the story are gone.
- **S3:** a speed choice (0.75–2×) is kept per device, with the pitch preserved.
- **S4:** the bar shows only play/pause, −10 s, the time and the speed, and only when the story has sound. Read/listen modes
  are gone; pause means reading in silence.
- **S5:** the next clip is loaded ahead and starts 0.4 s before the current one ends (the owner, 2026-12-25; it was 1 s). The old
  one fades out under it. One constant, `OVERLAP` in `cogita/story/listenModel.ts`.
  - Measured with 1 s: 870–986 ms of overlap, 0 ms of silence. The slide turns in the same 20 ms sample as the new clip starts.
- **S6:** no gap above the top bar once scrolled (0 px in all 7 cases; before: 16 px in the world).
- **Checks:** story checks listen 62/0, media 100/0, story 51, end 33/0, world-stage 73/0.

**Common goal:** `documentation/common-goal/cogita-summary.md` (the English summary for the main part) and `cogita.md`
(the full answer).

## 5. Commands run (in `frontend/`)

Final run on 2026-12-25, after the owner's wishes:

| Command | Result |
|---|---|
| `npx tsc --noEmit -p .` | 1 error, in `forms/FormOffice.tsx` (another session's work in progress); none in Cogita |
| `npm run app:i18n` | ok: 31 362 keys × 3 languages, "hard-coded text left: 1" (not from this order) |
| `npm run app:style` | 3 FAILs, none from this order (no added font-size, `wk-hint` or inline style in its diff): font-size 13 > 12, `wk-hint` 557 > 553, inline style 89 > 88. The motion counts are 0 / 5 / 44 / 254 against the hand-set limits 0 / 5 / 53 / 274. |
| `node scripts/app-wm-motion-check.mjs` | 195/195 (alone) |
| `node scripts/app-wm-overlay-check.mjs` | passed in the full run (it now waits until a box stands still before measuring it) |
| `npm run app:check` | 233 of 245 files pass. Alone, these pass as well: wm-motion 195/195, wm-loading 71/0, wm-model 141/0, levels 22/22, scene-screen 45/45, work-overview 49/49 (timings under the load of the parallel run). Left: wm-map "tower box … one line" (the other session's tower box); wm-3d "coast 600" (3.26), wm-spacing stability and time, json-check "animation: scene" — all three fail on `06f91a85` too; cogita-check, the two AI guides (`wywod-guide.mjs`, `ksiazka-guide.mjs`) no longer match the Library's descriptions (Library side); style (above). |

**Check scripts brought to the new intended behaviour** (each says why in a comment): bench-frame (M2 ghosts are `inert`), guardians
(W timings, colours), lab-stage (`cogitaArena` words), 3D r9 (path strength), challenge-screen (`CIRCLE_GROW` 4, no fight words,
tries), motion (names, arena from "Dalej", island at rest), overlay (arena screen, repetition, box at rest), map (routes on trunks,
`closed:`), feedback2, station base re-pinned (ribbon triangles of the bundled paths), world-stage-drive (the speaker stays). The
import-check bundle stubs the arena scene (`no-arena-gl`); `ImportCheck.js` is generated again.

**Chat, calendar and forms (§7):**
- Forms (FormFlow, FormOffice) were among the 19 bar screens the controls agent measured: 0 px size change.
- The chat only got M3 on its ⋮ menu and lost its message pop animation.
- The calendar was **not** measured on its own. No calendar file changed. The shared changes (M1 press, the Modal fade)
  use only `scale` and `opacity`, which never change a layout box.

## 6. What I could not check

- No real phone, no Firefox (your browser), no real GPU: WebGL ran on SwiftShader. The arena's pixel-ratio-2 look is not seen.
- The arena inside the real app with real data: only in the harness world (5 guardians per stage).
- The weak-device path (under 30 fps) was not driven on a slow device.
- The progress agent could not open these in their real screens (they need the backend):
  - the entry editor's save;
  - the JSON import inside Cogita;
  - WorldOnDevice.
  - They use the same WorkButton the harness checked.
- The story on iOS Safari and in the Android WebView: a second audio element started from a timer may be refused there. Then
  the existing "tap to listen" shows once.
- The calendar (see §5).

## 7. Where I deviated, and why

1. **A fresh box swallows the tap that opened it** instead of pausing. A click that opened a box could otherwise press the button that
   appeared under the finger.
2. **Nothing moves on hover**, and the hover hint has no animation (§1).
3. **The ambient loops are frozen:** water shimmer and gem spin, and (since 2026-12-25) the people at the island. The only loops left
   are M6 without a number, W8, and the people walking inside a region of towers (§1.6, and zero frames at rest at the island).
4. **The 2D counters stand at once**, and so does the answer's percentage (§5: no run-up counters).
5. **The land tint keeps its 700 ms** (`TINT_MS`) while the tower sinks for 900 ms; the flag rises with the flowers.
6. **W9 on the map is a water disc on the centre's core.** In 3D with "reduced" the water stands at once (it cannot fade).
7. **The arena replaces the map for a challenge:** no camera flight and no gathering on the map; the arena screen fades in. W1 stays
   for opening boxes, so that one thing moves at a time.
8. **The weak-device rule now holds in the arena too** (W3, the flowers and W9 are left out on a weak device, with "reduced" and in
   the flat picture).
9. **The arena shows one stage** (at most 12 guardians, the stage that was asked), not the whole centre.
10. **The map menu's switches no longer close the menu.** One can flip several.
11. **The style baseline** got the four motion counts by hand, with the counts from before the order (0 / 5 / 53 / 274). The current counts
    are lower. They were missing from the committed baseline, and with a key missing the check rewrites the whole baseline by itself.
12. **The story**:
    - The next clip starts 0.4 s early even when an episode has its own pause between slides; the pause still applies at the end and
      after very short clips.
    - The last 0.4 s of a clip fade under the next voice.
    - The story agent wrote a new sound engine (`story/storySound.ts`); `media/storyAudio.ts` is no longer used by the app.

## 8. Movements that may disturb more than they help

- **The reaction after every "Dalej".**
  - A plain right answer and the next asker cost about 1.5 s (with the spark), one with everything up to 4.15 s.
  - Over a challenge of 30 questions that adds up, even though one tap skips it.
  - If it feels slow, the next asker could already walk while the reaction of a plain right answer plays.
- **The blinking red (W8)** at the next step never stops while the map is open and nothing covers it. It costs the map nothing
  and the owner asked for it to be clear, but in a long reading at the map it stays in the corner of the eye; Animacje
  "reduced" or "off" makes it steady.
- **The story's overlap:** speech that ends on a word loses its last syllable under the next voice.

## 9. Questions for you

1. **Arena:**
   - Should it show only the asked stage (now) or all of a centre's guardians, smaller?
   - Should the basin show the share of the stage (now) or of the whole centre?
2. **Arena shapes:** a plinth has the outline of its region's centre, as on the map. In the current worlds every tower sits in a
   region of towers, so all plinths are triangles; other shapes appear only when a centre holds towers directly. Did you mean
   "one shape per sub-region of the centre" (triangle, square, pentagon … by sub-region)? That would be a small change in
   `MapView.tsx`.
3. **Segment marker (M4):** should it be a square fill or a pill? And the line under the bar moves with it; is that acceptable?
4. **A focus bug in the chat's ⋮ menu (PopMenu) with the keyboard, older than this order:** fix it?
5. **The done tick of M6** ignores taps for 900 ms. Keep that, or let a tap start again?
6. **The style counts over their limits** (`wk-hint` 557 > 553, font-size 13 > 12, inline style 89 > 88) come from other work.
   Bring them down, or raise the baseline (yours to decide)?
7. **Story:** the overlap is 0.4 s since 2026-12-25 (the owner). Still open: is it right even where an episode set its own pause?
8. **Leftovers I did not touch:**
   - Delete `media/storyAudio.ts`, or move its helpers?
   - Remove the hidden restart link in `episode/EpisodePlayer.tsx`?
   - Fix the per-option feedback in `CardFace.tsx`, which can push later options down after an answer?
