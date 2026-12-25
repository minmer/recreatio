# MOTION-ORDER: report (2026-12-25)

Answer to [MOTION-ORDER.md](MOTION-ORDER.md), §8. It also covers the owner's feedback during the order: the map items P1–P6
(including the guardians' arena) and the story player items S1–S6. Nothing is committed. The changes are on `main`, uncommitted;
part of them was already in the owner's commits `06f91a85f` and `75eeafe4e`.

Browser checks ran in headless Edge (SwiftShader for WebGL), at 390×844 with touch and at 1280×800 with a mouse, with
Animacje set to full, reduced and off, unless a line says otherwise. "Check" names a script in `frontend/scripts/`.

## 1. In short

- Every movement now follows one of M1–M9 or W1–W9. The times and curves stand in one place: `ui/moves.css` for controls,
  `regions/mapFeel.ts` (`W_MS`) and the guardian modules for the world. `npm run app:style` counts what goes against them.
- The world draws **no frame at rest and none during a question**: 0 `requestAnimationFrame` calls in 2 s at rest
  (2D and 3D, both sizes) and 0 in 1.5 s during a question.
- After a right answer, the moment between questions plays in the **guardians' arena** (owner item P6). The map stays still
  underneath.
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
| **M9** next question | The next question gets `.mo-next` (fades in from 6 px below, 180 ms); the first question stays still. After an answer only the colour of the answers changes, in 120 ms. | `play/QuestionScreen.tsx`, `RevisionRun.tsx`, `ReviewStep.tsx`, `LabQuestionBench.tsx`, `cogita.css` | Progress agent: 136/136 (option boxes identical before, during and after the answer; transition only on colours). **Also:** the old Prompt-17 reveal (shake, tick drawing, staggered pop) is removed, and the answer's percentage no longer counts up (§5: no run-up counters). |

## 3. The world, W1 to W9

| Rule | Done | Where | Checked how |
|---|---|---|---|
| **W1** camera | 700 ms nearby, at most 900 ms. A touch stops it where it is. One tap on a moment now also ends a running glide. | `map3d/m3Camera.ts`, `WorldPillars.tsx` (glide), `MapStage.tsx` | Overlay and map checks. Motion check 9 found a glide still drawing under the first question; fixed (the skip finishes the glide). |
| **W2** gather | 400 ms down, at most 1.7 s walking, 120 ms between guardians, at most 3.3 s in all. | `map3d/m3Guardians.ts` | Guardians check. **Fixed on the way:** a skipped gathering kept the frame loop running for up to 3 s (no visible change); `guardiansUntil` now respects the skip. |
| **W3** light along a path | 1000 ms per path, whatever its length. | map: `m3Guardians.ts` / `rgGuardians.ts`; arena: `arenaModel.ts` | Arena check (plan 600/1000 ms); motion check 7. |
| **W4** light goes out | 600 ms, grows to 2.4× and fades. | both | Arena check: 2.4× and gone at 600 ms. |
| **W5** wrong answer | The guardian grows 13 %, at most 160 %, in 600 ms, and gets one warm light. | both | Arena check: 100/113/126/139/152/160/160 %, equal to the map's `growthOf`. |
| **W6** gives way | Bows and fades in 800 ms; 200 ms later the tower (arena: the plinth) sinks for 900 ms and the land changes with it; then flowers in 600 ms. | `map3d/m3Anim.ts`, `m3Guardians.ts`, arena | Arena check (sinking starts only after 200 ms; 5 flowers). |
| **W7** lock → speech bubble | The lock fades out in 120 ms, then the bubble grows 0.6 → 1 in 220 ms. Seen for the first time, it stands at once. | `regions/rgGuardians.ts` (`TalkTrack`), used by `Map3D.tsx` and `WorldPillars.tsx` | Renderer check; frames end when the change is done. |
| **W8** breathing light | A CSS light breathes 50 ↔ 100 % in 2.4 s (`.mo-glow`) at the next step: under the house arrow and under the invitation. It is a page element, so the map draws no frame for it. Off: it stands at 75 %. | `ui/moves.css`, `regions/HouseArrow.tsx`, `MapView.tsx` | Motion check 9 (0 map frames at rest while it breathes). |
| **W9** basin | Water rises once, 800 ms, after W6. Map: a water disc on the centre's core. Arena: the basin in front of the guardians; its water *area* is the share won. | `regions/basinClock.ts`, `map3d/gl/models/hub.ts`, `rgDraw.ts`, arena | Arena check (water rises once, to 1/12 then 2/12). |

**The order after a right answer** (W1, W4 at the asker, W3, W4 at the others, W6, W9, M9): `mapFeel.ts` `rightPlan` on
the map, `arenaPlan` in the arena; same times. Motion check 7 measured from the tap to the next question, through the
arena: a plain right answer takes 614–760 ms; one whose light also runs to the towers it covers takes about 2.27 s; one
where a guardian gives way takes about 3.2 s. All stay under the limits of 1.5 s and 5 s. With one tap in every step the run is
never slower, ends on the same next question, and leaves the same learner values (times of "first seen" excluded).

**Weak device** (under 30 fps, `weakMotion()`): on the map W3, the flowers and W9 are left out. See deviations for the
arena.

## 4. The owner's feedback during the order

**Map (P1–P6)**
- **P1:** the box of a tower shows its name and three symbol tiles: Conquer (a flag), Lead me (a path), Teach me (a book). "⋯" (More)
  sits in its head.
  - Lead me only appears when towers beneath can be added. The tile filled with colour is the recommended way.
  - Checked: motion check "the tower box" (≥ 2 tiles and ⋯ in the head).
- **P2:** paths are soft "propositions" while nothing is chosen (`PATH_SOFT` 0.55, a feathered ribbon in 3D). They are clear
  only when a thing is chosen. Checked: paths-look check.
- **P3:** close up, the name of the tower nearest the middle stands above it, only at rest and with nothing chosen.
  Checked: motion check, both sizes.
- **P4:** the next step invites: a small pill "Here: your next tower" (or a story or lab for you…) with a breathing light, and
  a tap opens its box.
  - The pill hides while a box is open, so it never covers the box's buttons.
  - Checked: motion check (the text, the light, a tap opens the right box).
- **P5:** a chosen thing stays chosen while one zooms; one tap beside it lets it go. After that the zoom leads the level
  again, but only if one zoomed or pushed the map while it was chosen. Letting go never changes the level by itself.
  - Checked: motion check; overlay check ("one tap on tower c12 opens its box again", fixed).
- **P6, the guardians' arena:** an answer's moment (right, wrong, gives way) plays in a band in the middle of the stage among
  the guardians of the stage that was asked, over the still map with a light veil. The gathering and the pause stay on
  the map.
  - Each guardian stands on a plinth in the outline of his region's centre (triangle, square, pentagon … as on the map).
    The floor of a region's challenge has its centre's outline; a tower's floor is round.
  - The arena fades in and out (M3). A tap on it skips to the end, like a tap anywhere.
  - It is lazy: three.js loads only when a challenge starts. Without WebGL it draws the same picture as flat SVG (fading only).
  - Built by the arena agent in `play/arena/` (arena check 87/87, no overlaps for 1–40 guardians, 0 frames at rest,
    one WebGL context per mount, freed on unmount). Wired by me in `regions/MapView.tsx`.
  - Checked: motion check, "the answers' moments play in the arena" (all samples, both sizes, with and without covers),
    and the overlay check's challenge runs.

**Story player (S1–S6, the story agent)**
- **S1:** the "next" button sits at the bottom (sticky): 34 px from the bottom edge at 1280 and 20 px at 390.
- **S2:** "start from the beginning" is ↺ in the top bar. The ⋯ entry and the restart below the story are gone.
- **S3:** a speed choice (0.75–2×) is kept per device, with the pitch preserved.
- **S4:** the bar shows only play/pause, −10 s, the time and the speed, and only when the story has sound. Read/listen modes
  are gone; pause means reading in silence.
- **S5:** the next clip is loaded ahead and starts 1 s before the current one ends. The old one fades out under it.
  - Measured: 870–986 ms of overlap, 0 ms of silence. The slide turns in the same 20 ms sample as the new clip starts.
- **S6:** no gap above the top bar once scrolled (0 px in all 7 cases; before: 16 px in the world).
- **Checks:** story checks listen 62/0, media 100/0, story 51, end 33/0, world-stage 73/0.

**Common goal:** `documentation/common-goal/cogita-summary.md` (the English summary for the main part) and `cogita.md`
(the full answer).

## 5. Commands run (in `frontend/`)

| Command | Result |
|---|---|
| `npx tsc --noEmit -p .` | exit 0 |
| `npm run app:i18n` | ok: 30 775 keys × 3 languages, "hard-coded text left: 1" (not from this order) |
| `npm run app:style` | one FAIL, as before the order: `wk-hint` 557 > 553 (from other work, not this order). The motion counts are 0 / 5 / 44 / 254 against the hand-set limits 0 / 5 / 53 / 274. |
| `node scripts/app-wm-motion-check.mjs` | 151/151 |
| `node scripts/app-wm-overlay-check.mjs` | 1297/1297 |
| `node scripts/app-wm-arena-check.mjs` | 87/87 (arena agent) |
| `npm run app:check` | APPCHECK |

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
3. **The ambient loops are frozen:** water shimmer and gem spin. The only loops left are M6 without a number and W8 (§1.6, and zero
   frames at rest).
4. **The 2D counters stand at once**, and so does the answer's percentage (§5: no run-up counters).
5. **The land tint keeps its 700 ms** (`TINT_MS`) while the tower sinks for 900 ms; the flag rises with the flowers.
6. **W9 on the map is a water disc on the centre's core.** In 3D with "reduced" the water stands at once (it cannot fade).
7. **The arena replaces the map for answers:** right, wrong and gives way no longer move the map's camera (W1). W1 stays for opening
   boxes, the gathering and the pause, so that one thing moves at a time.
8. **The weak-device rule is not applied inside the arena** (it always plays W3, the flowers and W9 when motion is full). The arena
   renders only on change and its WebGL context is separate from the map's, but on a slow phone this may be too much.
9. **The arena shows one stage** (at most 12 guardians, the stage that was asked), not the whole centre.
10. **The map menu's switches no longer close the menu.** One can flip several.
11. **The style baseline** got the four motion counts by hand, with the counts from before the order (0 / 5 / 53 / 274). The current counts
    are lower. They were missing from the committed baseline, and with a key missing the check rewrites the whole baseline by itself.
12. **The story**:
    - The next clip starts 1 s early even when an episode has its own pause between slides; the pause still applies at the end and
      after very short clips.
    - The last second of a clip fades under the next voice.
    - The story agent wrote a new sound engine (`story/storySound.ts`); `media/storyAudio.ts` is no longer used by the app.

## 8. Movements that may disturb more than they help

- **The arena after every answer.**
  - A plain right answer costs about 0.6 s, one that covers other towers about 2.3 s, and one where a guardian gives way about 3.2 s.
  - Over a challenge of 30 questions that adds up, even though one tap skips it.
  - If it feels slow, I would show the arena only when a light spreads or a guardian gives way, and let a plain right answer
    go straight to the next question (the colour change of M9 is enough there).
- **The breathing light (W8)** at the next step never stops while the map is open. It is calm and costs the map nothing, but in
  a long reading at the map it stays in the corner of the eye.
- **The story's overlap:** speech that ends on a word loses its last syllable under the next voice.

## 9. Questions for you

1. **Arena:**
   - Should every answer go to the arena, or only those where something spreads or someone gives way (§8)?
   - Should it show only the asked stage (now) or all of a centre's guardians, smaller?
   - Should the basin show the share of the stage (now) or of the whole centre?
2. **Arena shapes:** a plinth has the outline of its region's centre, as on the map. In the current worlds every tower sits in a
   region of towers, so all plinths are triangles; other shapes appear only when a centre holds towers directly. Did you mean
   "one shape per sub-region of the centre" (triangle, square, pentagon … by sub-region)? That would be a small change in
   `MapView.tsx`.
3. **Segment marker (M4):** should it be a square fill or a pill? And the line under the bar moves with it; is that acceptable?
4. **A focus bug in the chat's ⋮ menu (PopMenu) with the keyboard, older than this order:** fix it?
5. **The done tick of M6** ignores taps for 900 ms. Keep that, or let a tap start again?
6. **`wk-hint` 557 > 553** comes from other work. Bring it down, or raise the baseline (yours to decide)?
7. **Story:** is the 1 s overlap right even where an episode set its own pause? Is the fade of the last second acceptable?
8. **Leftovers I did not touch:**
   - Delete `media/storyAudio.ts`, or move its helpers?
   - Remove the hidden restart link in `episode/EpisodePlayer.tsx`?
   - Fix the per-option feedback in `CardFace.tsx`, which can push later options down after an answer?
